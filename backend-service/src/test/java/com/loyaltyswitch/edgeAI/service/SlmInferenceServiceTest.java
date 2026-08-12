package com.loyaltyswitch.edgeAI.service;

import com.github.tomakehurst.wiremock.WireMockServer;
import com.github.tomakehurst.wiremock.core.WireMockConfiguration;
import com.loyaltyswitch.edgeAI.config.AiInferenceProperties;
import io.micrometer.core.instrument.Counter;
import io.micrometer.core.instrument.simple.SimpleMeterRegistry;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import org.springframework.web.client.RestClient;

import static com.github.tomakehurst.wiremock.client.WireMock.*;
import static org.assertj.core.api.Assertions.assertThat;

class SlmInferenceServiceTest {

    static WireMockServer wireMock;
    static SlmInferenceService service;

    @BeforeAll
    static void setUp() {
        wireMock = new WireMockServer(WireMockConfiguration.wireMockConfig().dynamicPort());
        wireMock.start();

        Counter counter = Counter.builder("test.slm.fallback").register(new SimpleMeterRegistry());
        AiInferenceProperties retryProperties = new AiInferenceProperties();
        retryProperties.setMaxRetries(1);
        retryProperties.setInitialBackoffMs(10);
        retryProperties.setMaxBackoffMs(20);
        // Factory HTTP/1.1 explicite : le client par défaut peut négocier HTTP/2
        // avec WireMock et échouer en RST_STREAM selon l'environnement.
        RestClient restClient = RestClient.builder()
                .requestFactory(new org.springframework.http.client.SimpleClientHttpRequestFactory())
                .baseUrl("http://localhost:" + wireMock.port())
                .build();
        service = new SlmInferenceService(restClient, counter, retryProperties, new AiServiceStatusTracker());
    }

    @AfterAll
    static void tearDown() {
        wireMock.stop();
    }

    @org.junit.jupiter.api.BeforeEach
    void resetWireMock() {
        // Isole stubs, scénarios et journal des requêtes entre les tests
        // (indispensable pour les verify(n, ...) déterministes).
        wireMock.resetAll();
    }

    @Test
    void generate_returnsText_whenAiServiceResponds() {
        wireMock.stubFor(post(urlEqualTo("/generate"))
                .willReturn(okJson("""
                        {"text":"[CIVILITE], vos [SOLDE_POINTS] points chez [NOM_SECTEUR]!",
                         "tokens_used":18,"inference_ms":450}
                        """)));

        String result = service.generate("test prompt");
        assertThat(result).contains("[CIVILITE]", "[SOLDE_POINTS]", "[NOM_SECTEUR]");
    }

    @Test
    void generate_returnsFallback_whenAiServiceDown() {
        wireMock.stubFor(post(urlEqualTo("/generate"))
                .willReturn(serverError()));

        String result = service.generate("test prompt");
        assertThat(result).contains("[CIVILITE]", "[SOLDE_POINTS]", "[NOM_SECTEUR]");
    }

    @Test
    void generate_retriesAndRecovers_afterTransientFailure() {
        wireMock.stubFor(post(urlEqualTo("/generate"))
                .inScenario("retry")
                .whenScenarioStateIs(com.github.tomakehurst.wiremock.stubbing.Scenario.STARTED)
                .willReturn(serverError())
                .willSetStateTo("second"));
        wireMock.stubFor(post(urlEqualTo("/generate"))
                .inScenario("retry")
                .whenScenarioStateIs("second")
                .willReturn(okJson("""
                        {"text":"[CIVILITE], vos [SOLDE_POINTS] points chez [NOM_SECTEUR]!",
                         "tokens_used":12,"inference_ms":300}
                        """)));

        String result = service.generate("test prompt");
        assertThat(result).contains("[CIVILITE]", "[SOLDE_POINTS]", "[NOM_SECTEUR]");
        wireMock.verify(2, postRequestedFor(urlEqualTo("/generate")));
    }

    @Test
    void generate_sendsTemperatureAndTopP() {
        wireMock.stubFor(post(urlEqualTo("/generate"))
                .willReturn(okJson("""
                        {"text":"[CIVILITE], vos [SOLDE_POINTS] points chez [NOM_SECTEUR]!",
                         "tokens_used":18,"inference_ms":450}
                        """)));

        String result = service.generate("test prompt", 48, 0.8, 0.95);
        assertThat(result).contains("[CIVILITE]");
        wireMock.verify(postRequestedFor(urlEqualTo("/generate"))
                .withRequestBody(matchingJsonPath("$.temperature", equalTo("0.8")))
                .withRequestBody(matchingJsonPath("$.top_p", equalTo("0.95")))
                .withRequestBody(matchingJsonPath("$.max_tokens", equalTo("48"))));
    }

    @Test
    void generate_returnsFallback_whenAiServiceUnreachable() {
        Counter counter = Counter.builder("test.slm.fallback.down").register(new SimpleMeterRegistry());
        var factory = new org.springframework.http.client.SimpleClientHttpRequestFactory();
        factory.setConnectTimeout(java.time.Duration.ofMillis(200));
        factory.setReadTimeout(java.time.Duration.ofMillis(200));
        RestClient unreachable = RestClient.builder()
                .baseUrl("http://127.0.0.1:1")
                .requestFactory(factory)
                .build();
        AiInferenceProperties retryProperties = new AiInferenceProperties();
        retryProperties.setMaxRetries(0);
        SlmInferenceService downService = new SlmInferenceService(
                unreachable, counter, retryProperties, new AiServiceStatusTracker());

        String result = downService.generate("test prompt");
        assertThat(result).contains("[CIVILITE]", "[SOLDE_POINTS]", "[NOM_SECTEUR]");
    }
}
