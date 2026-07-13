package com.loyaltyswitch.edgeAI.service;

import com.loyaltyswitch.edgeAI.service.dto.AiGenerateRequest;
import com.loyaltyswitch.edgeAI.service.dto.AiGenerateResponse;
import io.micrometer.core.instrument.Counter;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;

@Slf4j
@Service
public class SlmInferenceService {

    private final RestClient aiRestClient;
    private final Counter slmFallbackCounter;

    @Value("${ai.service.timeout-ms:30000}")
    private long timeoutMs;

    public SlmInferenceService(RestClient aiRestClient, Counter slmFallbackCounter) {
        this.aiRestClient = aiRestClient;
        this.slmFallbackCounter = slmFallbackCounter;
    }

    public String generate(String prompt) {
        try {
            AiGenerateResponse response = aiRestClient.post()
                    .uri("/generate")
                    .body(new AiGenerateRequest(prompt, 200, 0.2))
                    .retrieve()
                    .body(AiGenerateResponse.class);

            if (response == null || response.text() == null || response.text().isBlank()) {
                log.warn("AI service returned empty response");
                slmFallbackCounter.increment();
                return fallbackTemplate();
            }
            log.debug("AI inference: {} tokens in {}ms", response.tokensUsed(), response.inferenceMs());
            return response.text().trim();

        } catch (RestClientException e) {
            log.error("AI service unreachable: {}", e.getMessage());
            slmFallbackCounter.increment();
            return fallbackTemplate();
        }
    }

    private String fallbackTemplate() {
        return "[CIVILITE], vos [SOLDE_POINTS] points vous attendent chez [NOM_SECTEUR]. Profitez-en!";
    }
}
