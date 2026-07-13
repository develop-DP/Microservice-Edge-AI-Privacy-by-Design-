package com.loyaltyswitch.edgeAI.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.loyaltyswitch.edgeAI.domain.model.CulturalContext;
import com.loyaltyswitch.edgeAI.domain.model.Sector;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.EnumSource;

import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

class RagContextServiceTest {

    private RagContextService ragContextService;

    @BeforeEach
    void setUp() throws Exception {
        ragContextService = new RagContextService(new ObjectMapper());
        ragContextService.loadLexicon();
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
    void buildEnrichedPrompt_containsRequiredTemplateVariables() {
        // Pilier B CDC : les variables [CIVILITE], [SOLDE_POINTS], [NOM_SECTEUR] doivent être présentes
        String prompt = ragContextService.buildEnrichedPrompt(Sector.TRANSPORT, "fr", List.of(), 0.7);
        assertThat(prompt).contains("[CIVILITE]", "[SOLDE_POINTS]", "[NOM_SECTEUR]");
    }

    @Test
    void buildEnrichedPrompt_instructsNoPii() {
        // Pilier B CDC : le prompt doit explicitement interdire les données personnelles
        String prompt = ragContextService.buildEnrichedPrompt(Sector.RETAIL, "fr", List.of(), 0.5);
        assertThat(prompt.toLowerCase()).contains("donnée personnelle");
    }

    @ParameterizedTest
    @EnumSource(Sector.class)
    void buildEnrichedPrompt_worksForAllSectors(Sector sector) {
        // Pilier C CDC : agnosticisme multi-secteurs RETAIL / HEALTH / TRANSPORT
        String prompt = ragContextService.buildEnrichedPrompt(sector, "fr", List.of(), 0.6);
        assertThat(prompt).isNotBlank().contains(sector.name());
    }

    @Test
    void buildEnrichedPrompt_containsEventHint_whenEventPresent() {
        // Pilier D CDC : contexte calendaire injecté dans le prompt
        String prompt = ragContextService.buildEnrichedPrompt(
                Sector.RETAIL, "camfranglais", List.of(ctx("PAYDAY", "URGENT")), 0.9);
        assertThat(prompt).contains("PAYDAY");
    }

    @Test
    void buildEnrichedPrompt_usesCamfranglaisPhrase_forLocalLanguage() {
        // Pilier D CDC : bimodalité linguistique Camfranglais/Pidgin
        String promptFr   = ragContextService.buildEnrichedPrompt(Sector.RETAIL, "fr",           List.of(), 0.5);
        String promptCamf = ragContextService.buildEnrichedPrompt(Sector.RETAIL, "camfranglais", List.of(), 0.5);
        assertThat(promptCamf).isNotEqualTo(promptFr);
    }

    @Test
    void buildEnrichedPrompt_usesPidginPhrase_forPidginLanguage() {
        String promptFr    = ragContextService.buildEnrichedPrompt(Sector.HEALTH, "fr",     List.of(), 0.5);
        String promptPidgin = ragContextService.buildEnrichedPrompt(Sector.HEALTH, "pidgin", List.of(), 0.5);
        assertThat(promptPidgin).isNotEqualTo(promptFr);
    }

    private CulturalContext ctx(String eventType, String tone) {
        CulturalContext c = new CulturalContext();
        c.setEventType(eventType);
        c.setToneVector(tone);
        return c;
    }
}
