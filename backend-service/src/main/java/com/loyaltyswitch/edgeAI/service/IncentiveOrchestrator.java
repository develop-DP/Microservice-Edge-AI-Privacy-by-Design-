package com.loyaltyswitch.edgeAI.service;

import com.loyaltyswitch.edgeAI.api.dto.ChannelDeliveryResult;
import com.loyaltyswitch.edgeAI.api.dto.IncentiveRequest;
import com.loyaltyswitch.edgeAI.api.dto.IncentiveResponse;
import com.loyaltyswitch.edgeAI.domain.model.CulturalContext;
import com.loyaltyswitch.edgeAI.domain.repository.CulturalContextRepository;
import com.loyaltyswitch.edgeAI.service.channel.ChannelDispatchService;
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
    private final Counter                   incentiveRequestCounter;

    public IncentiveResponse process(IncentiveRequest request) {
        incentiveRequestCounter.increment();
        long start = System.currentTimeMillis();

        // Étape 1 — Enrichissement RAG : contexte culturel actif
        List<CulturalContext> activeEvents = culturalContextRepository
                .findActiveEvents(LocalDate.now(), request.getRegion());

        // Étape 2 — Calcul du score SI(t) (modulé par les buckets sexe / âge, Zero-PII)
        double score = scoreEngine.compute(
                request.getAvailablePoints(), activeEvents, request.getLanguageCode(),
                request.getSex(), request.getAgeBucket());

        // Étape 3 — RAG (via proxy Spring → Redis cache) + construction du prompt
        List<String> ragChunks = ragContextService.retrieveContext(
                request.getTargetSector(), request.getLanguageCode());
        String userProfile = UserProfileDescriptor.describe(request);
        String prompt = ragContextService.buildEnrichedPrompt(
                request.getTargetSector(), request.getLanguageCode(), activeEvents, score, ragChunks, userProfile);

        // Étape 4 — Inférence SLM locale
        String rawTemplate = slmInferenceService.generate(prompt);

        // Étape 5 — Validation Guardrail
        String safeTemplate = guardrailService.validate(rawTemplate);

        String tone      = ragContextService.resolveTone(activeEvents);
        String eventType = activeEvents.isEmpty() ? null : activeEvents.get(0).getEventType();

        // Étape 6 — Diffusion multicanal (Zero-PII : template + UUID uniquement)
        List<ChannelDeliveryResult> deliveries = channelDispatchService.dispatchAll(
                request.getChannels(), request.getUserUuid(), safeTemplate);

        log.debug("Pipeline completed for uuid={} score={} tone={} channels={} ms={}",
                request.getUserUuid(), score, tone, deliveries.size(),
                System.currentTimeMillis() - start);

        return IncentiveResponse.builder()
                .messageTemplate(safeTemplate)
                .incentiveScore(score)
                .detectedTone(tone)
                .activeEventType(eventType)
                .processingTimeMs(System.currentTimeMillis() - start)
                .channelDeliveries(deliveries)
                .build();
    }
}
