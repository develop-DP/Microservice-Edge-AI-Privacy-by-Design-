package com.loyaltyswitch.edgeAI.service;

import com.github.tomakehurst.wiremock.WireMockServer;
import com.github.tomakehurst.wiremock.core.WireMockConfiguration;
import com.loyaltyswitch.edgeAI.domain.model.CulturalContext;
import com.loyaltyswitch.edgeAI.domain.model.Sector;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.EnumSource;
import org.springframework.web.client.RestClient;

import java.util.List;

import static com.github.tomakehurst.wiremock.client.WireMock.*;
import static org.assertj.core.api.Assertions.assertThat;

class RagContextServiceTest {

    static WireMockServer wireMock;
    private RagContextService ragContextService;

    @BeforeAll
    static void startWireMock() {
        wireMock = new WireMockServer(WireMockConfiguration.wireMockConfig().dynamicPort());
        wireMock.start();
    }

    @AfterAll
    static void stopWireMock() {
        wireMock.stop();
    }

    @BeforeEach
    void setUp() {
        wireMock.resetAll();
        // Factory HTTP/1.1 explicite : le client par défaut peut négocier HTTP/2
        // avec WireMock et échouer en RST_STREAM selon l'environnement.
        RestClient restClient = RestClient.builder()
                .requestFactory(new org.springframework.http.client.SimpleClientHttpRequestFactory())
                .baseUrl("http://localhost:" + wireMock.port())
                .build();
        FewShotLibrary library = new FewShotLibrary(new com.fasterxml.jackson.databind.ObjectMapper());
        library.load();
        ragContextService = new RagContextService(restClient, library);
    }

    @Test
    void resolveTone_isNeutral_whenNoActiveEvents() {
        assertThat(ragContextService.resolveTone(List.of())).isEqualTo("NEUTRAL");
    }

    @Test
    void resolveTone_returnsEventTone_whenEventPresent() {
        assertThat(ragContextService.resolveTone(List.of(ctx("TONTINE", "FESTIVE")))).isEqualTo("FESTIVE");
    }

    @Test
    void retrieveContext_returnsChunks_whenAiResponds() {
        wireMock.stubFor(post(urlEqualTo("/rag/query"))
                .willReturn(okJson("""
                        {"context_chunks":["chunk-a","chunk-b"],"retrieved_count":2}
                        """)));

        assertThat(ragContextService.retrieveContext(Sector.RETAIL, "fr"))
                .containsExactly("chunk-a", "chunk-b");
    }

    @Test
    void retrieveContext_returnsEmpty_whenAiDown() {
        wireMock.stubFor(post(urlEqualTo("/rag/query"))
                .willReturn(serverError()));

        assertThat(ragContextService.retrieveContext(Sector.HEALTH, "fr")).isEmpty();
    }

    @Test
    void buildEnrichedPrompt_containsRequiredTemplateVariables() {
        String prompt = ragContextService.buildEnrichedPrompt(
                Sector.TRANSPORT, "fr", List.of(), 0.7, List.of(), "");
        assertThat(prompt).contains("[CIVILITE]", "[SOLDE_POINTS]", "[NOM_SECTEUR]");
    }

    @Test
    void buildEnrichedPrompt_instructsNoPii() {
        String prompt = ragContextService.buildEnrichedPrompt(
                Sector.RETAIL, "fr", List.of(), 0.5, List.of(), "");
        assertThat(prompt.toLowerCase()).contains("donnée personnelle");
    }

    @ParameterizedTest
    @EnumSource(Sector.class)
    void buildEnrichedPrompt_worksForAllSectors(Sector sector) {
        String prompt = ragContextService.buildEnrichedPrompt(
                sector, "fr", List.of(), 0.6, List.of(), "");
        assertThat(prompt).isNotBlank().contains(sector.name());
    }

    @Test
    void buildEnrichedPrompt_containsEventHint_whenEventPresent() {
        String prompt = ragContextService.buildEnrichedPrompt(
                Sector.RETAIL, "camfranglais", List.of(ctx("PAYDAY", "URGENT")), 0.9, List.of(), "");
        assertThat(prompt).contains("PAYDAY");
    }

    @Test
    void buildEnrichedPrompt_includesRagChunks() {
        String prompt = ragContextService.buildEnrichedPrompt(
                Sector.RETAIL, "fr", List.of(), 0.5, List.of("lexique-tontine"), "");
        assertThat(prompt).contains("lexique-tontine");
        assertThat(prompt).contains("Contexte culturel / ethno:");
    }

    @Test
    void buildEnrichedPrompt_labelsExamples_forPidgin() {
        String prompt = ragContextService.buildEnrichedPrompt(
                Sector.RETAIL, "pidgin", List.of(), 0.5,
                List.of("How you dey? Points don full.", "Bus dey go — use points."), "");
        assertThat(prompt).contains("Contexte lexique:");
        assertThat(prompt).contains("How you dey?");
        assertThat(prompt).contains("Langue: pidgin");
        assertThat(prompt).contains("few-shot");
    }

    @Test
    void buildEnrichedPrompt_labelsExamples_forCamfranglais() {
        String prompt = ragContextService.buildEnrichedPrompt(
                Sector.HEALTH, "camfranglais", List.of(), 0.6,
                List.of("Weh, tes points dey ready.", "Body fine? Go check."), "");
        assertThat(prompt).contains("Contexte lexique:");
        assertThat(prompt).contains("Weh, tes points");
        assertThat(prompt).contains("few-shot");
    }

    @Test
    void buildEnrichedPrompt_includesUserProfile_whenProvided() {
        String prompt = ragContextService.buildEnrichedPrompt(
                Sector.RETAIL, "fr", List.of(), 0.5, List.of(),
                "segment=AT_RISK, solde=HIGH, recence=LAPSED");
        assertThat(prompt).contains("Profil (Zero-PII):");
        assertThat(prompt).contains("segment=AT_RISK", "solde=HIGH", "recence=LAPSED");
        assertThat(prompt).contains("Adapte le ton");
    }

    @Test
    void buildEnrichedPrompt_omitsProfileLine_whenBlank() {
        String prompt = ragContextService.buildEnrichedPrompt(
                Sector.RETAIL, "fr", List.of(), 0.5, List.of(), "   ");
        assertThat(prompt).doesNotContain("Profil (Zero-PII):");
    }

    @Test
    void buildEnrichedPrompt_compact_skipsFewShotsAndRag() {
        String prompt = ragContextService.buildEnrichedPrompt(
                Sector.HEALTH, "camfranglais", List.of(), 0.7,
                List.of("lexique-long-qui-doit-disparaitre"),
                "segment=VIP, solde=HIGH, options_recommandees=[A | B | C]",
                true, Sector.RETAIL, null, null);
        assertThat(prompt).doesNotContain("few-shot");
        assertThat(prompt).doesNotContain("lexique-long");
        assertThat(prompt).doesNotContain("Contexte culturel");
        assertThat(prompt).contains("SMS fidélité Zero-PII");
        assertThat(prompt).contains("Langue:camfranglais");
        assertThat(prompt).contains("Cross: RETAIL→HEALTH");
        assertThat(prompt).contains("Profil:");
        assertThat(prompt.length()).isLessThan(700);
    }

    @Test
    void mergeSituational_funeral_winsToneOverFestival() {
        CulturalContext festival = ctx("FESTIVAL", "FESTIVE");
        List<CulturalContext> merged = RagContextService.mergeSituationalEvent(
                List.of(festival), "FUNERAL", "CM");
        assertThat(RagContextService.resolvePrimaryEventForShots(merged)).isEqualTo("FUNERAL");
        assertThat(ragContextService.resolveTone(merged)).isEqualTo("EMPATHETIC");
        assertThat(RagContextService.formatActiveEvents(merged)).startsWith("FUNERAL");
    }

    @Test
    void mergeSituational_funeral_alone_whenNoCalendar() {
        List<CulturalContext> merged = RagContextService.mergeSituationalEvent(
                List.of(), "FUNERAL", "CM");
        assertThat(merged).hasSize(1);
        assertThat(merged.get(0).getEventName()).containsIgnoringCase("imprévu");
        assertThat(ragContextService.resolveTone(merged)).isEqualTo("EMPATHETIC");
    }

    private CulturalContext ctx(String eventType, String tone) {
        CulturalContext c = new CulturalContext();
        c.setEventType(eventType);
        c.setToneVector(tone);
        return c;
    }
}
