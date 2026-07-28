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
                features);

        List<String> ragChunks = ragContextService.retrieveContext(
                request.getTargetSector(), request.getLanguageCode());
        String userProfile = UserProfileDescriptor.describe(request);
        String prompt = ragContextService.buildEnrichedPrompt(
                request.getTargetSector(), request.getLanguageCode(), activeEvents,
                hybrid.finalScore(), ragChunks, userProfile);

        String rawTemplate = slmInferenceService.generate(prompt);
        String safeTemplate = guardrailService.validate(rawTemplate);

        String tone      = ragContextService.resolveTone(activeEvents);
        String eventType = activeEvents.isEmpty() ? null : activeEvents.get(0).getEventType();

        List<ChannelDeliveryResult> deliveries = channelDispatchService.dispatchAll(
                request.getChannels(), request.getUserUuid(), safeTemplate);

        try {
            outcomeService.recordImpression(
                    request, features, hybrid.ruleScore(), hybrid.mlScore(), hybrid.finalScore());
        } catch (Exception e) {
            log.warn("Could not persist incentive outcome: {}", e.getMessage());
        }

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
