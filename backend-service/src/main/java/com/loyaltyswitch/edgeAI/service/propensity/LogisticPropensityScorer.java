package com.loyaltyswitch.edgeAI.service.propensity;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.annotation.PostConstruct;
import lombok.Getter;
import lombok.extern.slf4j.Slf4j;
import org.springframework.core.io.ClassPathResource;
import org.springframework.stereotype.Component;

import java.io.InputStream;
import java.util.ArrayList;
import java.util.List;

/**
 * Régression logistique embarquée (coefficients JSON) — inférence edge sans native libs.
 */
@Slf4j
@Component
public class LogisticPropensityScorer {

    private final ObjectMapper objectMapper;

    @Getter
    private String modelId = "logreg-fallback";
    private double bias;
    private double[] weights = new double[0];
    private List<String> featureOrder = List.of();

    public LogisticPropensityScorer(ObjectMapper objectMapper) {
        this.objectMapper = objectMapper;
    }

    @PostConstruct
    public void load() {
        try (InputStream in = new ClassPathResource("propensity_logreg.json").getInputStream()) {
            JsonNode root = objectMapper.readTree(in);
            modelId = root.path("model_id").asText("logreg-v1");
            bias = root.path("bias").asDouble(0.0);
            List<Double> w = new ArrayList<>();
            for (JsonNode n : root.path("weights")) {
                w.add(n.asDouble());
            }
            weights = w.stream().mapToDouble(Double::doubleValue).toArray();
            List<String> order = new ArrayList<>();
            for (JsonNode n : root.path("feature_order")) {
                order.add(n.asText());
            }
            featureOrder = List.copyOf(order);
            if (weights.length != PropensityFeatures.FEATURE_ORDER.size()) {
                log.warn("propensity_logreg.json weights length {} != expected {}",
                        weights.length, PropensityFeatures.FEATURE_ORDER.size());
            }
            log.info("Propensity logreg loaded: id={} dims={}", modelId, weights.length);
        } catch (Exception e) {
            log.warn("Propensity logreg unavailable: {}", e.getMessage());
            modelId = "logreg-unavailable";
            weights = new double[0];
        }
    }

    public boolean isReady() {
        return weights.length > 0;
    }

    public double score(PropensityFeatures features) {
        if (!isReady()) {
            return 0.5;
        }
        double[] x = features.toVector();
        int n = Math.min(x.length, weights.length);
        double z = bias;
        for (int i = 0; i < n; i++) {
            z += weights[i] * x[i];
        }
        return sigmoid(z);
    }

    static double sigmoid(double z) {
        if (z >= 30) return 1.0;
        if (z <= -30) return 0.0;
        return 1.0 / (1.0 + Math.exp(-z));
    }
}
