package com.loyaltyswitch.edgeAI.api;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.loyaltyswitch.edgeAI.TestcontainersConfiguration;
import com.loyaltyswitch.edgeAI.api.dto.IncentiveRequest;
import com.loyaltyswitch.edgeAI.domain.model.AgeBucket;
import com.loyaltyswitch.edgeAI.domain.model.Sector;
import com.loyaltyswitch.edgeAI.domain.model.Sex;
import com.loyaltyswitch.edgeAI.service.SlmInferenceService;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.EnumSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@AutoConfigureMockMvc
@Import(TestcontainersConfiguration.class)
@ActiveProfiles("test")
class IncentiveControllerIT {

    @Autowired private MockMvc       mockMvc;
    @Autowired private ObjectMapper  objectMapper;
    @MockBean  private SlmInferenceService slmInferenceService;

    // ── Pilier B : Zero-PII ───────────────────────────────────────────────────

    @Test
    void response_containsNoRealPii_onlyTemplateVariables() throws Exception {
        when(slmInferenceService.generate(anyString()))
                .thenReturn("[CIVILITE], vos [SOLDE_POINTS] points chez [NOM_SECTEUR]!");

        MvcResult result = mockMvc.perform(post("/api/v1/incentive")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(validRequest(Sector.RETAIL, "fr"))))
                .andExpect(status().isOk())
                .andReturn();

        String body = result.getResponse().getContentAsString();
        // Le corps ne doit jamais contenir l'UUID réel ni aucune PII
        assertThat(body).doesNotContain("550e8400-e29b-41d4-a716-446655440000");
        assertThat(body).contains("[CIVILITE]", "[SOLDE_POINTS]", "[NOM_SECTEUR]");
    }

    // ── Pilier A : Latence < 200ms (§3 CDC) ──────────────────────────────────

    @Test
    void processingTime_isUnder200ms() throws Exception {
        when(slmInferenceService.generate(anyString()))
                .thenReturn("[CIVILITE], vos [SOLDE_POINTS] points chez [NOM_SECTEUR]!");

        MvcResult result = mockMvc.perform(post("/api/v1/incentive")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(validRequest(Sector.HEALTH, "fr"))))
                .andExpect(status().isOk())
                .andReturn();

        String body = result.getResponse().getContentAsString();
        // Extraire processingTimeMs de la réponse JSON
        long processingTime = objectMapper.readTree(body).path("processingTimeMs").asLong();
        assertThat(processingTime).isLessThan(200L);
    }

    // ── Pilier C : Agnosticisme multi-secteurs ────────────────────────────────

    @ParameterizedTest(name = "sector={0}")
    @EnumSource(Sector.class)
    void allSectors_returnValidResponse(Sector sector) throws Exception {
        when(slmInferenceService.generate(anyString()))
                .thenReturn("[CIVILITE], vos [SOLDE_POINTS] points chez [NOM_SECTEUR]!");

        mockMvc.perform(post("/api/v1/incentive")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(validRequest(sector, "fr"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.messageTemplate").isNotEmpty())
                .andExpect(jsonPath("$.incentiveScore").isNumber())
                .andExpect(jsonPath("$.detectedTone").isNotEmpty());
    }

    // ── Pilier D : Langues locales ────────────────────────────────────────────

    @Test
    void camfranglais_request_returnsHigherScore_thanFrench() throws Exception {
        when(slmInferenceService.generate(anyString()))
                .thenReturn("[CIVILITE], vos [SOLDE_POINTS] points chez [NOM_SECTEUR]!");

        MvcResult frResult = mockMvc.perform(post("/api/v1/incentive")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(validRequest(Sector.RETAIL, "fr"))))
                .andExpect(status().isOk()).andReturn();

        MvcResult camfResult = mockMvc.perform(post("/api/v1/incentive")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(validRequest(Sector.RETAIL, "camfranglais"))))
                .andExpect(status().isOk()).andReturn();

        double scoreFr   = objectMapper.readTree(frResult.getResponse().getContentAsString()).path("incentiveScore").asDouble();
        double scoreCamf = objectMapper.readTree(camfResult.getResponse().getContentAsString()).path("incentiveScore").asDouble();
        assertThat(scoreCamf).isGreaterThan(scoreFr);
    }

    // ── Buckets démographiques (sexe / âge) — Zero-PII ────────────────────────

    @Test
    void demographicBuckets_increaseScore_versusUnset() throws Exception {
        when(slmInferenceService.generate(anyString()))
                .thenReturn("[CIVILITE], vos [SOLDE_POINTS] points chez [NOM_SECTEUR]!");

        IncentiveRequest bare = validRequest(Sector.RETAIL, "fr");

        IncentiveRequest enriched = validRequest(Sector.RETAIL, "fr");
        enriched.setSex(Sex.F);
        enriched.setAgeBucket(AgeBucket.AGE_18_25);

        MvcResult bareResult = mockMvc.perform(post("/api/v1/incentive")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(bare)))
                .andExpect(status().isOk()).andReturn();
        MvcResult enrichedResult = mockMvc.perform(post("/api/v1/incentive")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(enriched)))
                .andExpect(status().isOk()).andReturn();

        double bareScore     = objectMapper.readTree(bareResult.getResponse().getContentAsString()).path("incentiveScore").asDouble();
        double enrichedScore = objectMapper.readTree(enrichedResult.getResponse().getContentAsString()).path("incentiveScore").asDouble();
        assertThat(enrichedScore).isGreaterThan(bareScore);
        // Toujours Zero-PII : la réponse ne contient que des placeholders.
        assertThat(enrichedResult.getResponse().getContentAsString())
                .contains("[CIVILITE]", "[SOLDE_POINTS]", "[NOM_SECTEUR]");
    }

    // ── Validation ────────────────────────────────────────────────────────────

    @Test
    void invalidUuid_returns400() throws Exception {
        IncentiveRequest req = validRequest(Sector.RETAIL, "fr");
        req.setUserUuid("not-a-uuid");

        mockMvc.perform(post("/api/v1/incentive")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(req)))
                .andExpect(status().isBadRequest());
    }

    @Test
    void invalidLanguageCode_returns400() throws Exception {
        IncentiveRequest req = validRequest(Sector.RETAIL, "fr");
        req.setLanguageCode("klingon");

        mockMvc.perform(post("/api/v1/incentive")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(req)))
                .andExpect(status().isBadRequest());
    }

    @Test
    void missingRequiredFields_returns400() throws Exception {
        mockMvc.perform(post("/api/v1/incentive")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{}"))
                .andExpect(status().isBadRequest());
    }

    // ── Helper ────────────────────────────────────────────────────────────────

    private IncentiveRequest validRequest(Sector targetSector, String lang) {
        IncentiveRequest r = new IncentiveRequest();
        r.setUserUuid("550e8400-e29b-41d4-a716-446655440000");
        r.setSourceSector(Sector.RETAIL);
        r.setTargetSector(targetSector);
        r.setAvailablePoints(250);
        r.setLanguageCode(lang);
        r.setRegion("CM");
        return r;
    }
}
