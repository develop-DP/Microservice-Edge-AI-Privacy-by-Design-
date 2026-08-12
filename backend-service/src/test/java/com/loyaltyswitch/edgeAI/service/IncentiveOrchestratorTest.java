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
import static org.mockito.Mockito.lenient;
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
    @Mock private ProductRecommendationService productRecommendationService;
    @Mock private FewShotLibrary fewShotLibrary;
    @Mock private NacamCatalog nacamCatalog;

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
                productRecommendationService,
                fewShotLibrary,
                nacamCatalog,
                counter);
        lenient().when(productRecommendationService.recommendOptions(any())).thenReturn(List.of());
        lenient().when(scoreEngine.predictTontineAffinity(any(), any(), any())).thenReturn(0.4);
        lenient().when(nacamCatalog.resolveSection(any(), any())).thenReturn(null);
        lenient().when(nacamCatalog.promptContext(any(), any())).thenReturn("");
    }

    private static HybridScore hybrid(double score) {
        return new HybridScore(score, score, score, 0.3, "logreg-test");
    }

    private void stubHappyPath(double score) {
        when(scoreEngine.computeHybrid(anyInt(), anyList(), anyString(), any(), any(), any(), any(), any(), any(), any(), any()))
                .thenReturn(hybrid(score));
        when(ragContextService.retrieveContext(any(), anyString(), anyInt())).thenReturn(List.of("chunk-rag"));
        when(ragContextService.buildEnrichedPrompt(
                any(), anyString(), anyList(), anyDouble(), anyList(), anyString(), anyBoolean(), any(), any(), any()))
                .thenReturn("prompt");
        when(slmInferenceService.generate(anyString(), anyInt(), anyDouble()))
                .thenReturn("[CIVILITE] raw [SOLDE_POINTS] [NOM_SECTEUR]");
        // Compat overload (si un test appelle encore generate(prompt))
        lenient().when(slmInferenceService.generate(anyString()))
                .thenReturn("[CIVILITE] raw [SOLDE_POINTS] [NOM_SECTEUR]");
        when(guardrailService.validate(anyString()))
                .thenReturn("[CIVILITE], vos [SOLDE_POINTS] points chez [NOM_SECTEUR]!");
        when(ragContextService.resolveTone(anyList())).thenReturn("URGENT");
        when(channelDispatchService.dispatchAll(any(), anyString(), anyString(), any(), any()))
                .thenReturn(List.of(ChannelDeliveryResult.builder()
                        .channel(Channel.PUSH)
                        .status("SENT")
                        .provider("local-simulator")
                        .trackingId("ch_test")
                        .build()));
    }

    @Test
    void process_runsFullPipeline_andReturnsSafeTemplate() {
        IncentiveRequest request = request();
        CulturalContext event = new CulturalContext();
        event.setEventType("PAYDAY");
        event.setToneVector("URGENT");

        when(culturalContextRepository.findActiveEvents(any(LocalDate.class), eq("CM")))
                .thenReturn(List.of(event));
        stubHappyPath(0.85);

        IncentiveResponse response = orchestrator.process(request);

        assertThat(response.getMessageTemplate()).contains("[CIVILITE]", "[SOLDE_POINTS]", "[NOM_SECTEUR]");
        assertThat(response.getIncentiveScore()).isEqualTo(0.85);
        assertThat(response.getDetectedTone()).isEqualTo("URGENT");
        assertThat(response.getActiveEventType()).isEqualTo("PAYDAY");
        assertThat(response.getChannelDeliveries()).hasSize(1);
        verify(channelDispatchService).dispatchAll(any(), anyString(), anyString(), any(), any());
        verify(outcomeService).recordImpressionResilientReturningId(
                any(), any(), anyDouble(), anyDouble(), anyDouble(), any(), any());
    }

    @Test
    void process_setsNullEvent_whenNoActiveEvents() {
        when(culturalContextRepository.findActiveEvents(any(LocalDate.class), anyString()))
                .thenReturn(List.of());
        stubHappyPath(0.4);
        when(ragContextService.resolveTone(anyList())).thenReturn("NEUTRAL");
        when(channelDispatchService.dispatchAll(any(), anyString(), anyString(), any(), any())).thenReturn(List.of());

        IncentiveResponse response = orchestrator.process(request());

        assertThat(response.getActiveEventType()).isNull();
        assertThat(response.getDetectedTone()).isEqualTo("NEUTRAL");
    }

    @Test
    void process_skipsRagAndSlm_whenFastMode() {
        IncentiveRequest request = request();
        request.setFastMode(true);

        when(culturalContextRepository.findActiveEvents(any(LocalDate.class), anyString()))
                .thenReturn(List.of());
        when(scoreEngine.computeHybrid(anyInt(), anyList(), anyString(), any(), any(), any(), any(), any(), any(), any(), any()))
                .thenReturn(hybrid(0.5));
        when(fewShotLibrary.pickBest(any(), anyString(), any(), any(), any(), any(), anyDouble()))
                .thenReturn("[CIVILITE] fewshot [SOLDE_POINTS] [NOM_SECTEUR]");
        when(guardrailService.validate(anyString())).thenReturn("[CIVILITE] [SOLDE_POINTS] [NOM_SECTEUR]");
        when(ragContextService.resolveTone(anyList())).thenReturn("NEUTRAL");
        when(channelDispatchService.dispatchAll(any(), anyString(), anyString(), any(), any())).thenReturn(List.of());

        IncentiveResponse response = orchestrator.process(request);

        assertThat(response.getMessageTemplate()).contains("[CIVILITE]");
        verify(ragContextService, org.mockito.Mockito.never()).retrieveContext(any(), anyString(), anyInt());
        verify(productRecommendationService, org.mockito.Mockito.never()).recommendOptions(any(), any());
        verify(ragContextService, org.mockito.Mockito.never()).buildEnrichedPrompt(
                any(), anyString(), anyList(), anyDouble(), anyList(), anyString(), anyBoolean(), any(), any(), any());
        verify(slmInferenceService, org.mockito.Mockito.never()).generate(anyString());
        verify(slmInferenceService, org.mockito.Mockito.never()).generate(anyString(), anyInt(), anyDouble());
        verify(fewShotLibrary).pickBest(any(), anyString(), any(), any(), any(), any(), anyDouble());
    }

    @Test
    void process_passesDerivedUserProfile_toPrompt() {
        IncentiveRequest request = request();
        request.setLifecycleSegment(LifecycleSegment.AT_RISK);
        request.setRecency(Recency.LAPSED);
        request.setEngagement(Engagement.LOW_OPENER);

        when(culturalContextRepository.findActiveEvents(any(LocalDate.class), anyString()))
                .thenReturn(List.of());
        stubHappyPath(0.5);
        when(ragContextService.resolveTone(anyList())).thenReturn("NEUTRAL");

        orchestrator.process(request);

        ArgumentCaptor<String> profileCaptor = ArgumentCaptor.forClass(String.class);
        verify(ragContextService).buildEnrichedPrompt(
                any(), anyString(), anyList(), anyDouble(), anyList(), profileCaptor.capture(),
                anyBoolean(), any(), any(), any());
        assertThat(profileCaptor.getValue())
                .contains("segment=AT_RISK", "solde=MEDIUM", "recence=LAPSED", "engagement=LOW_OPENER");
    }

    @Test
    void process_passesSexAndAge_toScoreAndProfile() {
        IncentiveRequest request = request();
        request.setSex(Sex.F);
        request.setAgeBucket(AgeBucket.AGE_26_35);

        when(culturalContextRepository.findActiveEvents(any(LocalDate.class), anyString()))
                .thenReturn(List.of());
        stubHappyPath(0.6);
        when(ragContextService.resolveTone(anyList())).thenReturn("NEUTRAL");

        orchestrator.process(request);

        verify(scoreEngine).computeHybrid(
                eq(250), anyList(), eq("fr"), eq(Sex.F), eq(AgeBucket.AGE_26_35),
                any(), any(), any(), any(), isNull(), any());
        ArgumentCaptor<String> profileCaptor = ArgumentCaptor.forClass(String.class);
        verify(ragContextService).buildEnrichedPrompt(
                any(), anyString(), anyList(), anyDouble(), anyList(), profileCaptor.capture(),
                anyBoolean(), any(), any(), any());
        assertThat(profileCaptor.getValue()).contains("sexe=F", "age=26-35");
    }

    @Test
    void process_passesLiquiditySelfReport_toScoreEngine() {
        IncentiveRequest request = request();
        IncentiveRequest.AbstractMetadata meta = new IncentiveRequest.AbstractMetadata();
        meta.setLiquiditySelfReport(2);
        request.setAbstractMetadata(meta);

        when(culturalContextRepository.findActiveEvents(any(LocalDate.class), anyString()))
                .thenReturn(List.of());
        stubHappyPath(0.55);
        when(ragContextService.resolveTone(anyList())).thenReturn("NEUTRAL");

        orchestrator.process(request);

        verify(scoreEngine).computeHybrid(
                eq(250), anyList(), eq("fr"), any(), any(),
                any(), any(), any(), any(), eq(2), any());
    }

    @Test
    void process_attachesNacamSection_andEnrichesQualityPrompt() {
        IncentiveRequest request = request();
        when(culturalContextRepository.findActiveEvents(any(LocalDate.class), anyString()))
                .thenReturn(List.of());
        stubHappyPath(0.5);
        when(ragContextService.resolveTone(anyList())).thenReturn("NEUTRAL");
        when(nacamCatalog.resolveSection(any(), any())).thenReturn("G");
        when(nacamCatalog.promptContext(eq("G"), any())).thenReturn("Contexte NACAM Rév.1");

        IncentiveResponse response = orchestrator.process(request);

        assertThat(response.getNacamSection()).isEqualTo("G");
        ArgumentCaptor<String> promptCaptor = ArgumentCaptor.forClass(String.class);
        verify(slmInferenceService).generate(promptCaptor.capture(), anyInt(), anyDouble());
        assertThat(promptCaptor.getValue()).contains("Contexte NACAM Rév.1");
    }

    @Test
    void process_passesTemperatureToSlm_inQualityMode() {
        IncentiveRequest request = request();
        request.setFastMode(false);
        request.setTemperature(0.9);
        request.setMaxTokens(64);
        when(culturalContextRepository.findActiveEvents(any(LocalDate.class), anyString()))
                .thenReturn(List.of());
        stubHappyPath(0.5);
        when(ragContextService.resolveTone(anyList())).thenReturn("NEUTRAL");

        orchestrator.process(request);

        verify(slmInferenceService).generate(anyString(), eq(64), eq(0.9));
    }

    @Test
    void process_situationalFuneral_forcesEmpatheticTone() {
        IncentiveRequest request = request();
        request.setFastMode(true);
        request.setSituationalEvent("FUNERAL");

        CulturalContext festival = new CulturalContext();
        festival.setEventType("FESTIVAL");
        festival.setToneVector("FESTIVE");

        when(culturalContextRepository.findActiveEvents(any(LocalDate.class), anyString()))
                .thenReturn(List.of(festival));
        when(scoreEngine.computeHybrid(anyInt(), anyList(), anyString(), any(), any(), any(), any(), any(), any(), any(), any()))
                .thenReturn(hybrid(0.3));
        when(fewShotLibrary.pickBest(any(), anyString(), eq("FUNERAL"), any(), any(), any(), anyDouble()))
                .thenReturn("[CIVILITE], pensées solidaires — [SOLDE_POINTS] points en sécurité chez [NOM_SECTEUR].");
        when(guardrailService.validate(anyString())).thenAnswer(inv -> inv.getArgument(0));
        when(ragContextService.resolveTone(anyList())).thenReturn("EMPATHETIC");
        when(channelDispatchService.dispatchAll(any(), anyString(), anyString(), any(), any())).thenReturn(List.of());

        IncentiveResponse response = orchestrator.process(request);

        assertThat(response.getDetectedTone()).isEqualTo("EMPATHETIC");
        assertThat(response.getActiveEventType()).contains("FUNERAL");
        verify(fewShotLibrary).pickBest(any(), anyString(), eq("FUNERAL"), any(), any(), any(), anyDouble());
        // ScoreEngine reçoit la liste fusionnée (FUNERAL en tête)
        @SuppressWarnings("unchecked")
        ArgumentCaptor<List<CulturalContext>> eventsCaptor = ArgumentCaptor.forClass(List.class);
        verify(scoreEngine).computeHybrid(
                anyInt(), eventsCaptor.capture(), anyString(), any(), any(), any(), any(), any(), any(), any(), any());
        assertThat(eventsCaptor.getValue().get(0).getEventType()).isEqualTo("FUNERAL");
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
