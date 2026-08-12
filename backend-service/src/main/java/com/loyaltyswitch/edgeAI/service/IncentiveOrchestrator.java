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
    private final FewShotLibrary            fewShotLibrary;
    private final NacamCatalog              nacamCatalog;
    private final Counter                   incentiveRequestCounter;

    public IncentiveResponse process(IncentiveRequest request) {
        incentiveRequestCounter.increment();
        long start = System.currentTimeMillis();

        List<CulturalContext> activeEvents = culturalContextRepository
                .findActiveEvents(LocalDate.now(), request.getRegion());
        // Deuil / événement imprévu : injecté hors calendrier (prioritaire FUNERAL → EMPATHETIC)
        activeEvents = RagContextService.mergeSituationalEvent(
                activeEvents, request.getSituationalEvent(), request.getRegion());

        outcomeService.upsertTontineFromRequest(request);

        Integer liquiditySelfReport = null;
        if (request.getAbstractMetadata() != null) {
            String culturalArea = request.getAbstractMetadata().getCulturalArea();
            if (culturalArea != null && guardrailService.checkContent(culturalArea).blocked()) {
                throw new IllegalArgumentException("PII or forbidden content detected in culturalArea");
            }
            String prefLang = request.getAbstractMetadata().getPreferredLanguage();
            if (prefLang != null && guardrailService.checkContent(prefLang).blocked()) {
                throw new IllegalArgumentException("PII or forbidden content detected in preferredLanguage");
            }
            liquiditySelfReport = request.getAbstractMetadata().getLiquiditySelfReport();
        }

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
                liquiditySelfReport,
                features);

        boolean fast = Boolean.TRUE.equals(request.getFastMode());
        boolean skipRag = fast || Boolean.TRUE.equals(request.getSkipRag());
        String nacamSection = nacamCatalog.resolveSection(request.getNacamSection(), request.getTargetSector());

        List<String> ragChunks = skipRag
                ? List.of()
                : ragContextService.retrieveContext(request.getTargetSector(), request.getLanguageCode(), 3);
        // Fast : pas d'options produit dans le profil (prompt plus court → prefill CPU ↓)
        List<String> recommendations = fast
                ? List.of()
                : productRecommendationService.recommendOptions(request, activeEvents);
        double tontineAffinity = scoreEngine.predictTontineAffinity(
                request.getSex(), request.getAgeBucket(), request.getPersona());
        String userProfile = UserProfileDescriptor.describe(request, recommendations, tontineAffinity);

        // Mode rapide CPU : few-shot (diversifié si température > 0.25).
        // Mode qualité : prompt enrichi + SLM GGUF avec température / top_p.
        double temperature = request.getTemperature() == null ? 0.4 : request.getTemperature();
        temperature = Math.max(0.0, Math.min(2.0, temperature));
        int maxTokens = request.getMaxTokens() == null ? 48 : request.getMaxTokens();
        maxTokens = Math.max(8, Math.min(256, maxTokens));

        String rawTemplate;
        if (fast) {
            String primaryEvent = RagContextService.resolvePrimaryEventForShots(activeEvents);
            rawTemplate = fewShotLibrary.pickBest(
                    request.getTargetSector(),
                    request.getLanguageCode(),
                    primaryEvent,
                    request.getSourceSector(),
                    request.getLifecycleSegment(),
                    request.getRewardTypePreference(),
                    temperature);
            log.info("Mode rapide: template few-shot (skip GGUF) uuid={} T={}",
                    request.getUserUuid(), temperature);
        } else {
            String prompt = ragContextService.buildEnrichedPrompt(
                    request.getTargetSector(), request.getLanguageCode(), activeEvents,
                    hybrid.finalScore(), ragChunks, userProfile, false,
                    request.getSourceSector(),
                    request.getLifecycleSegment(),
                    request.getRewardTypePreference());
            String nacamBlock = nacamCatalog.promptContext(nacamSection, request.getTargetSector());
            if (!nacamBlock.isBlank()) {
                prompt = prompt + "\n" + nacamBlock;
            }
            rawTemplate = slmInferenceService.generate(prompt, maxTokens, temperature);
        }
        String safeTemplate = guardrailService.validate(rawTemplate);

        String tone = ragContextService.resolveTone(activeEvents);
        String eventType = RagContextService.formatActiveEvents(activeEvents);
        if (eventType.isBlank()) {
            eventType = null;
        }

        List<ChannelDeliveryResult> deliveries = channelDispatchService.dispatchAll(
                request.getChannels(), request.getUserUuid(), safeTemplate,
                request.getDeviceType(), request.getAvailabilityWindow());

        Long outcomeId = outcomeService.recordImpressionResilientReturningId(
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
                .nacamSection(nacamSection)
                .outcomeId(outcomeId)
                .build();
    }
}
