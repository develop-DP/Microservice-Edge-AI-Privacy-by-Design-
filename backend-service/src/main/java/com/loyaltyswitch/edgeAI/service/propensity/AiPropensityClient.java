package com.loyaltyswitch.edgeAI.service.propensity;

import com.loyaltyswitch.edgeAI.config.PropensityProperties;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;

import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Optional;

/**
 * Appelle ai-service {@code POST /propensity/score} (XGBoost si artefact présent).
 */
@Slf4j
@Component
@RequiredArgsConstructor
public class AiPropensityClient {

    private final RestClient aiRestClient;
    private final PropensityProperties properties;

    public Optional<MlScore> score(PropensityFeatures features) {
        if (!properties.isAiEnabled()) {
            return Optional.empty();
        }
        try {
            Map<String, Object> body = new LinkedHashMap<>(features.toMap());
            body.put("vector", features.toVector());
            AiPropensityResponse resp = aiRestClient.post()
                    .uri("/propensity/score")
                    .body(body)
                    .retrieve()
                    .body(AiPropensityResponse.class);
            if (resp == null || resp.score() == null) {
                return Optional.empty();
            }
            double s = Math.min(1.0, Math.max(0.0, resp.score()));
            return Optional.of(new MlScore(s, resp.model() == null ? "ai-propensity" : resp.model()));
        } catch (RestClientException e) {
            log.debug("Propensity AI unavailable: {}", e.getMessage());
            return Optional.empty();
        }
    }

    public record MlScore(double score, String modelId) {}

    public record AiPropensityResponse(Double score, String model, String version) {}
}
