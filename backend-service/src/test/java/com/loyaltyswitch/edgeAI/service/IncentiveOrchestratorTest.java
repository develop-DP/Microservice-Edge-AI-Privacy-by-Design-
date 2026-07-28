package com.loyaltyswitch.edgeAI.service;

import com.loyaltyswitch.edgeAI.api.dto.ChannelDeliveryResult;
import com.loyaltyswitch.edgeAI.api.dto.IncentiveRequest;
import com.loyaltyswitch.edgeAI.api.dto.IncentiveResponse;
import com.loyaltyswitch.edgeAI.domain.model.AgeBucket;
import com.loyaltyswitch.edgeAI.domain.model.Channel;
import com.loyaltyswitch.edgeAI.domain.model.CulturalContext;
import com.loyaltyswitch.edgeAI.domain.model.Engagement;
import com.loyaltyswitch.edgeAI.domain.model.LifecycleSegment;
import com.loyaltyswitch.edgeAI.domain.model.Recency;
import com.loyaltyswitch.edgeAI.domain.model.Sector;
import com.loyaltyswitch.edgeAI.domain.model.Sex;
import com.loyaltyswitch.edgeAI.domain.repository.CulturalContextRepository;
import com.loyaltyswitch.edgeAI.service.channel.ChannelDispatchService;
import com.loyaltyswitch.edgeAI.service.propensity.HybridScore;
import io.micrometer.core.instrument.Counter;
import io.micrometer.core.instrument.simple.SimpleMeterRegistry;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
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
    @Mock private ChannelDispatchService channelDispatchService;
    @Mock private OutcomeService outcomeService;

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
                channelDispatchService,
                outcomeService,
                counter);
    }

    private static HybridScore hybrid(double score) {
        return new HybridScore(score, score, score, 0.3, "logreg-test");
    }

    @Test
    void process_runsFullPipeline_andReturnsSafeTemplate() {
        IncentiveRequest request = request();
        CulturalContext event = new CulturalContext();
        event.setEventType("PAYDAY");
        event.setToneVector("URGENT");

        when(culturalContextRepository.findActiveEvents(any(LocalDate.class), eq("CM")))
                .thenReturn(List.of(event));
        when(scoreEngine.computeHybrid(eq(250), anyList(), eq("fr"), any(), any(), any()))
                .thenReturn(hybrid(0.85));
        when(ragContextService.retrieveContext(eq(Sector.RETAIL), eq("fr")))
                .thenReturn(List.of("chunk-rag"));
        when(ragContextService.buildEnrichedPrompt(
                        eq(Sector.RETAIL), eq("fr"), anyList(), eq(0.85), anyList(), anyString()))
                .thenReturn("prompt");
        when(slmInferenceService.generate("prompt"))
                .thenReturn("[CIVILITE] raw [SOLDE_POINTS] [NOM_SECTEUR]");
        when(guardrailService.validate(anyString()))
                .thenReturn("[CIVILITE], vos [SOLDE_POINTS] points chez [NOM_SECTEUR]!");
        when(ragContextService.resolveTone(anyList())).thenReturn("URGENT");
        when(channelDispatchService.dispatchAll(any(), anyString(), anyString()))
                .thenReturn(List.of(ChannelDeliveryResult.builder()
                        .channel(Channel.PUSH)
                        .status("SENT")
                        .provider("local-simulator")
                        .trackingId("ch_test")
                        .build()));

        IncentiveResponse response = orchestrator.process(request);

        assertThat(response.getMessageTemplate()).contains("[CIVILITE]", "[SOLDE_POINTS]", "[NOM_SECTEUR]");
        assertThat(response.getIncentiveScore()).isEqualTo(0.85);
        assertThat(response.getRuleScore()).isEqualTo(0.85);
        assertThat(response.getPropensityModel()).isEqualTo("logreg-test");
        assertThat(response.getDetectedTone()).isEqualTo("URGENT");
        assertThat(response.getActiveEventType()).isEqualTo("PAYDAY");
        assertThat(response.getProcessingTimeMs()).isGreaterThanOrEqualTo(0);
        assertThat(response.getChannelDeliveries()).hasSize(1);
        verify(guardrailService).validate(anyString());
        verify(channelDispatchService).dispatchAll(any(), anyString(), anyString());
        verify(outcomeService).upsertTontineFromRequest(any());
        verify(outcomeService).recordImpression(any(), any(), anyDouble(), anyDouble(), anyDouble());
    }

    @Test
    void process_setsNullEvent_whenNoActiveEvents() {
        when(culturalContextRepository.findActiveEvents(any(LocalDate.class), anyString()))
                .thenReturn(List.of());
        when(scoreEngine.computeHybrid(anyInt(), anyList(), anyString(), any(), any(), any()))
                .thenReturn(hybrid(0.4));
        when(ragContextService.retrieveContext(any(), anyString())).thenReturn(List.of());
        when(ragContextService.buildEnrichedPrompt(any(), anyString(), anyList(), anyDouble(), anyList(), anyString()))
                .thenReturn("prompt");
        when(slmInferenceService.generate(anyString())).thenReturn("tmpl");
        when(guardrailService.validate(anyString())).thenReturn("tmpl [CIVILITE] [SOLDE_POINTS] [NOM_SECTEUR]");
        when(ragContextService.resolveTone(anyList())).thenReturn("NEUTRAL");
        when(channelDispatchService.dispatchAll(any(), anyString(), anyString())).thenReturn(List.of());

        IncentiveResponse response = orchestrator.process(request());

        assertThat(response.getActiveEventType()).isNull();
        assertThat(response.getDetectedTone()).isEqualTo("NEUTRAL");
    }

    @Test
    void process_passesDerivedUserProfile_toPrompt() {
        IncentiveRequest request = request();
        request.setLifecycleSegment(LifecycleSegment.AT_RISK);
        request.setRecency(Recency.LAPSED);
        request.setEngagement(Engagement.LOW_OPENER);

        when(culturalContextRepository.findActiveEvents(any(LocalDate.class), anyString()))
                .thenReturn(List.of());
        when(scoreEngine.computeHybrid(anyInt(), anyList(), anyString(), any(), any(), any()))
                .thenReturn(hybrid(0.5));
        when(ragContextService.retrieveContext(any(), anyString())).thenReturn(List.of());
        when(ragContextService.buildEnrichedPrompt(any(), anyString(), anyList(), anyDouble(), anyList(), anyString()))
                .thenReturn("prompt");
        when(slmInferenceService.generate(anyString())).thenReturn("tmpl");
        when(guardrailService.validate(anyString())).thenReturn("[CIVILITE] [SOLDE_POINTS] [NOM_SECTEUR]");
        when(ragContextService.resolveTone(anyList())).thenReturn("NEUTRAL");
        when(channelDispatchService.dispatchAll(any(), anyString(), anyString())).thenReturn(List.of());

        orchestrator.process(request);

        ArgumentCaptor<String> profileCaptor = ArgumentCaptor.forClass(String.class);
        verify(ragContextService).buildEnrichedPrompt(
                any(), anyString(), anyList(), anyDouble(), anyList(), profileCaptor.capture());
        String profile = profileCaptor.getValue();
        assertThat(profile).contains("segment=AT_RISK", "solde=MEDIUM", "recence=LAPSED", "engagement=LOW_OPENER");
    }

    @Test
    void process_passesSexAndAge_toScoreAndProfile() {
        IncentiveRequest request = request();
        request.setSex(Sex.F);
        request.setAgeBucket(AgeBucket.AGE_26_35);

        when(culturalContextRepository.findActiveEvents(any(LocalDate.class), anyString()))
                .thenReturn(List.of());
        when(scoreEngine.computeHybrid(anyInt(), anyList(), anyString(), any(), any(), any()))
                .thenReturn(hybrid(0.6));
        when(ragContextService.retrieveContext(any(), anyString())).thenReturn(List.of());
        when(ragContextService.buildEnrichedPrompt(any(), anyString(), anyList(), anyDouble(), anyList(), anyString()))
                .thenReturn("prompt");
        when(slmInferenceService.generate(anyString())).thenReturn("tmpl");
        when(guardrailService.validate(anyString())).thenReturn("[CIVILITE] [SOLDE_POINTS] [NOM_SECTEUR]");
        when(ragContextService.resolveTone(anyList())).thenReturn("NEUTRAL");
        when(channelDispatchService.dispatchAll(any(), anyString(), anyString())).thenReturn(List.of());

        orchestrator.process(request);

        verify(scoreEngine).computeHybrid(eq(250), anyList(), eq("fr"), eq(Sex.F), eq(AgeBucket.AGE_26_35), any());
        ArgumentCaptor<String> profileCaptor = ArgumentCaptor.forClass(String.class);
        verify(ragContextService).buildEnrichedPrompt(
                any(), anyString(), anyList(), anyDouble(), anyList(), profileCaptor.capture());
        assertThat(profileCaptor.getValue()).contains("sexe=F", "age=26-35");
    }

    private IncentiveRequest request() {
        IncentiveRequest r = new IncentiveRequest();
        r.setUserUuid("550e8400-e29b-41d4-a716-446655440000");
        r.setSourceSector(Sector.RETAIL);
        r.setTargetSector(Sector.RETAIL);
        r.setAvailablePoints(250);
        r.setLanguageCode("fr");
        r.setRegion("CM");
        r.setChannels(List.of(Channel.SMS, Channel.WHATSAPP));
        return r;
    }
}
