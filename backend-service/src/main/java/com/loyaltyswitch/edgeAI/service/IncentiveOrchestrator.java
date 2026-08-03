package com.loyaltyswitch.edgeAI.service;

import com.loyaltyswitch.edgeAI.api.dto.ChannelDeliveryResult;
import com.loyaltyswitch.edgeAI.api.dto.IncentiveRequest;
import com.loyaltyswitch.edgeAI.api.dto.IncentiveResponse;
import com.loyaltyswitch.edgeAI.domain.model.CulturalContext;
import com.loyaltyswitch.edgeAI.domain.repository.CulturalContextRepository;
import com.loyaltyswitch.edgeAI.service.channel.ChannelDispatchService;
import com.loyaltyswitch.edgeAI.service.propensity.HybridScore;
import com.loyaltyswitch.edgeAI.service.propensity.PropensityFeatures;
import io.micrometer.core.instrument.Counter;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;

import java.time.LocalDate;
import java.util.List;

@Slf4j
@Service
@RequiredArgsConstructor
public class IncentiveOrchestrator {

    private final CulturalContextRepository culturalContextRepository;
    private final ScoreEngine               scoreEngine;
    private final RagContextService         ragContextService;
    private final SlmInferenceService       slmInferenceService;
    private final GuardrailService          guardrailService;
    private final ChannelDispatchService    channelDispatchService;
    private final OutcomeService            outcomeService;
    private final ProductRecommendationService productRecommendationService;
    private final Counter                   incentiveRequestCounter;

    public IncentiveResponse process(IncentiveRequest request) {
        incentiveRequestCounter.increment();
        long start = System.currentTimeMillis();

        List<CulturalContext> activeEvents = culturalContextRepository
                .findActiveEvents(LocalDate.now(), request.getRegion());

        outcomeService.upsertTontineFromRequest(request);

        PropensityFeatures features = PropensityFeatures.from(request, activeEvents);
        HybridScore hybrid = scoreEngine.computeHybrid(
                request.getAvailablePoints(),
                activeEvents,
                request.getLanguageCode(),
                request.getSex(),
                request.getAgeBucket(),
                request.getPersona(),
                request.getTontineMember(),
                request.getSourceSector(),
                request.getTargetSector(),
                features);

        boolean fast = Boolean.TRUE.equals(request.getFastMode());
        boolean skipRag = fast || Boolean.TRUE.equals(request.getSkipRag());

        List<String> ragChunks = skipRag
                ? List.of()
                : ragContextService.retrieveContext(request.getTargetSector(), request.getLanguageCode(), fast ? 1 : 3);
        List<String> recommendations = productRecommendationService.recommendOptions(request, activeEvents);
        double tontineAffinity = scoreEngine.predictTontineAffinity(
                request.getSex(), request.getAgeBucket(), request.getPersona());
        String userProfile = UserProfileDescriptor.describe(request, recommendations, tontineAffinity);
        String prompt = ragContextService.buildEnrichedPrompt(
                request.getTargetSector(), request.getLanguageCode(), activeEvents,
                hybrid.finalScore(), ragChunks, userProfile, fast,
                request.getSourceSector(),
                request.getLifecycleSegment(),
                request.getRewardTypePreference());

        // Mode rapide : budget tokens plus serré (SMS court, CPU GGUF)
        String rawTemplate = fast
                ? slmInferenceService.generate(prompt, 40, 0.1)
                : slmInferenceService.generate(prompt);
        String safeTemplate = guardrailService.validate(rawTemplate);

        String tone = ragContextService.resolveTone(activeEvents);
        String eventType = RagContextService.formatActiveEvents(activeEvents);
        if (eventType.isBlank()) {
            eventType = null;
        }

        List<ChannelDeliveryResult> deliveries = channelDispatchService.dispatchAll(
                request.getChannels(), request.getUserUuid(), safeTemplate,
                request.getDeviceType(), request.getAvailabilityWindow());

        outcomeService.recordImpressionResilient(
                request, features, hybrid.ruleScore(), hybrid.mlScore(), hybrid.finalScore(),
                tone, eventType);

        log.debug("Pipeline uuid={} final={} rule={} ml={} model={} ms={}",
                request.getUserUuid(), hybrid.finalScore(), hybrid.ruleScore(),
                hybrid.mlScore(), hybrid.modelId(), System.currentTimeMillis() - start);

        return IncentiveResponse.builder()
                .messageTemplate(safeTemplate)
                .incentiveScore(hybrid.finalScore())
                .ruleScore(hybrid.ruleScore())
                .mlScore(hybrid.mlScore())
                .blendAlpha(hybrid.blendAlpha())
                .propensityModel(hybrid.modelId())
                .detectedTone(tone)
                .activeEventType(eventType)
                .processingTimeMs(System.currentTimeMillis() - start)
                .channelDeliveries(deliveries)
                .build();
    }
}
