package com.loyaltyswitch.edgeAI.service;

import com.github.tomakehurst.wiremock.WireMockServer;
import com.github.tomakehurst.wiremock.core.WireMockConfiguration;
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
        RestClient restClient = RestClient.builder()
                .baseUrl("http://localhost:" + wireMock.port())
                .build();
        service = new SlmInferenceService(restClient, counter);
    }

    @AfterAll
    static void tearDown() {
        wireMock.stop();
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
    void generate_returnsFallback_whenAiServiceTimeout() {
        wireMock.stubFor(post(urlEqualTo("/generate"))
                .willReturn(aResponse().withFixedDelay(60_000)));

        // RestClient throws on connection error — fallback expected
        String result = service.generate("test prompt");
        assertThat(result).isNotBlank();
    }
}
