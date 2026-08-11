package com.loyaltyswitch.edgeAI.service;

import com.loyaltyswitch.edgeAI.service.dto.AiGenerateRequest;
import com.loyaltyswitch.edgeAI.service.dto.AiGenerateResponse;
import com.loyaltyswitch.edgeAI.config.AiInferenceProperties;
import io.micrometer.core.instrument.Counter;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;

@Slf4j
@Service
public class SlmInferenceService {

    private final RestClient aiRestClient;
    private final Counter slmFallbackCounter;
    private final AiInferenceProperties aiInferenceProperties;
    private final AiServiceStatusTracker aiServiceStatusTracker;

    public SlmInferenceService(RestClient aiRestClient,
                               Counter slmFallbackCounter,
                               AiInferenceProperties aiInferenceProperties,
                               AiServiceStatusTracker aiServiceStatusTracker) {
        this.aiRestClient = aiRestClient;
        this.slmFallbackCounter = slmFallbackCounter;
        this.aiInferenceProperties = aiInferenceProperties;
        this.aiServiceStatusTracker = aiServiceStatusTracker;
    }

    /**
     * SMS Zero-PII ≈ 24–32 tokens ; 32 évite de laisser le GGUF CPU « fill »
     * jusqu'à 100 tokens après le stop naturel.
     */
    public String generate(String prompt) {
        return generate(prompt, 32, 0.15);
    }

    public String generate(String prompt, int maxTokens, double temperature) {
        int maxAttempts = aiInferenceProperties.getMaxRetries() + 1;
        for (int attempt = 1; attempt <= maxAttempts; attempt++) {
            try {
                AiGenerateResponse response = aiRestClient.post()
                        .uri("/generate")
                        .body(new AiGenerateRequest(prompt, maxTokens, temperature))
                        .retrieve()
                        .body(AiGenerateResponse.class);

                if (response == null || response.text() == null || response.text().isBlank()) {
                    throw new RestClientException("Empty AI response");
                }

                aiServiceStatusTracker.markReady();
                log.debug("AI inference: {} tokens in {}ms", response.tokensUsed(), response.inferenceMs());
                return response.text().trim();
            } catch (RestClientException e) {
                aiServiceStatusTracker.markWarmingUp(e.getMessage());
                if (attempt < maxAttempts) {
                    long backoffMs = computeBackoffMs(attempt);
                    log.warn("AI attempt {}/{} failed ({}), retry in {}ms",
                            attempt, maxAttempts, e.getMessage(), backoffMs);
                    sleepQuietly(backoffMs);
                    continue;
                }
                log.error("AI service unavailable after {} attempts: {}", maxAttempts, e.getMessage());
                slmFallbackCounter.increment();
                return fallbackTemplate();
            }
        }
        slmFallbackCounter.increment();
        return fallbackTemplate();
    }

    private long computeBackoffMs(int attempt) {
        long base = aiInferenceProperties.getInitialBackoffMs();
        long max = aiInferenceProperties.getMaxBackoffMs();
        long backoff = base * (1L << Math.max(0, attempt - 1));
        return Math.min(backoff, max);
    }

    private void sleepQuietly(long ms) {
        try {
            Thread.sleep(Math.max(1L, ms));
        } catch (InterruptedException ie) {
            Thread.currentThread().interrupt();
        }
    }

    private String fallbackTemplate() {
        return "[CIVILITE], vos [SOLDE_POINTS] points vous attendent chez [NOM_SECTEUR]. Profitez-en!";
    }
}
