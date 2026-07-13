package com.loyaltyswitch.edgeAI.service;

import com.loyaltyswitch.edgeAI.api.dto.IncentiveRequest;
import com.loyaltyswitch.edgeAI.api.dto.IncentiveResponse;
import com.loyaltyswitch.edgeAI.domain.model.CulturalContext;
import com.loyaltyswitch.edgeAI.domain.model.Sector;
import com.loyaltyswitch.edgeAI.domain.repository.CulturalContextRepository;
import io.micrometer.core.instrument.Counter;
import io.micrometer.core.instrument.simple.SimpleMeterRegistry;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.time.LocalDate;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class IncentiveOrchestratorTest {

    @Mock private CulturalContextRepository culturalContextRepository;
    @Mock private ScoreEngine scoreEngine;
    @Mock private RagContextService ragContextService;
    @Mock private SlmInferenceService slmInferenceService;
    @Mock private GuardrailService guardrailService;

    private IncentiveOrchestrator orchestrator;

    @BeforeEach
    void setUp() {
        Counter counter = Counter.builder("test.incentive").register(new SimpleMeterRegistry());
        orchestrator = new IncentiveOrchestrator(
                culturalContextRepository,
                scoreEngine,
                ragContextService,
                slmInferenceService,
                guardrailService,
                counter);
    }

    @Test
    void process_runsFullPipeline_andReturnsSafeTemplate() {
        IncentiveRequest request = request();
        CulturalContext event = new CulturalContext();
        event.setEventType("PAYDAY");
        event.setToneVector("URGENT");

        when(culturalContextRepository.findActiveEvents(any(LocalDate.class), eq("CM")))
                .thenReturn(List.of(event));
        when(scoreEngine.compute(eq(250), anyList(), eq("fr"))).thenReturn(0.85);
        when(ragContextService.retrieveContext(eq(Sector.RETAIL), eq("fr")))
                .thenReturn(List.of("chunk-rag"));
        when(ragContextService.buildEnrichedPrompt(
                        eq(Sector.RETAIL), eq("fr"), anyList(), eq(0.85), anyList()))
                .thenReturn("prompt");
        when(slmInferenceService.generate("prompt"))
                .thenReturn("[CIVILITE] raw [SOLDE_POINTS] [NOM_SECTEUR]");
        when(guardrailService.validate(anyString()))
                .thenReturn("[CIVILITE], vos [SOLDE_POINTS] points chez [NOM_SECTEUR]!");
        when(ragContextService.resolveTone(anyList())).thenReturn("URGENT");

        IncentiveResponse response = orchestrator.process(request);

        assertThat(response.getMessageTemplate()).contains("[CIVILITE]", "[SOLDE_POINTS]", "[NOM_SECTEUR]");
        assertThat(response.getIncentiveScore()).isEqualTo(0.85);
        assertThat(response.getDetectedTone()).isEqualTo("URGENT");
        assertThat(response.getActiveEventType()).isEqualTo("PAYDAY");
        assertThat(response.getProcessingTimeMs()).isGreaterThanOrEqualTo(0);
        verify(guardrailService).validate(anyString());
    }

    @Test
    void process_setsNullEvent_whenNoActiveEvents() {
        when(culturalContextRepository.findActiveEvents(any(LocalDate.class), anyString()))
                .thenReturn(List.of());
        when(scoreEngine.compute(anyInt(), anyList(), anyString())).thenReturn(0.4);
        when(ragContextService.retrieveContext(any(), anyString())).thenReturn(List.of());
        when(ragContextService.buildEnrichedPrompt(any(), anyString(), anyList(), anyDouble(), anyList()))
                .thenReturn("prompt");
        when(slmInferenceService.generate(anyString())).thenReturn("tmpl");
        when(guardrailService.validate(anyString())).thenReturn("tmpl [CIVILITE] [SOLDE_POINTS] [NOM_SECTEUR]");
        when(ragContextService.resolveTone(anyList())).thenReturn("NEUTRAL");

        IncentiveResponse response = orchestrator.process(request());

        assertThat(response.getActiveEventType()).isNull();
        assertThat(response.getDetectedTone()).isEqualTo("NEUTRAL");
    }

    private IncentiveRequest request() {
        IncentiveRequest r = new IncentiveRequest();
        r.setUserUuid("550e8400-e29b-41d4-a716-446655440000");
        r.setSourceSector(Sector.RETAIL);
        r.setTargetSector(Sector.RETAIL);
        r.setAvailablePoints(250);
        r.setLanguageCode("fr");
        r.setRegion("CM");
        return r;
    }
}
