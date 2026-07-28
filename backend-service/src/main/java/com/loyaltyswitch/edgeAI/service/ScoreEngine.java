package com.loyaltyswitch.edgeAI.service;

import com.loyaltyswitch.edgeAI.config.PropensityProperties;
import com.loyaltyswitch.edgeAI.domain.model.AgeBucket;
import com.loyaltyswitch.edgeAI.domain.model.CulturalContext;
import com.loyaltyswitch.edgeAI.domain.model.Sex;
import com.loyaltyswitch.edgeAI.service.propensity.AiPropensityClient;
import com.loyaltyswitch.edgeAI.service.propensity.HybridScore;
import com.loyaltyswitch.edgeAI.service.propensity.LogisticPropensityScorer;
import com.loyaltyswitch.edgeAI.service.propensity.PropensityFeatures;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

import java.util.List;
import java.util.Map;

@Service
@RequiredArgsConstructor
public class ScoreEngine {

    private static final int POINTS_THRESHOLD_HIGH = 500;

    /**
     * Modulateurs démographiques (multiplicatifs, neutres = 1.0).
     */
    public static final Map<String, Double> AGE_MODIFIERS = Map.of(
            "AGE_18_25",   1.08,
            "AGE_26_35",   1.04,
            "AGE_36_50",   1.00,
            "AGE_50_PLUS", 0.94,
            "NA",          1.00
    );

    public static final Map<String, Double> SEX_MODIFIERS = Map.of(
            "H",  1.02,
            "F",  1.02,
            "NA", 1.00
    );

    private final LogisticPropensityScorer logisticPropensityScorer;
    private final AiPropensityClient aiPropensityClient;
    private final PropensityProperties propensityProperties;

    /**
     * SI(t) règles ethno uniquement (rétro-compat tests / α=0).
     */
    public double compute(int availablePoints, List<CulturalContext> activeEvents, String languageCode) {
        return compute(availablePoints, activeEvents, languageCode, Sex.NA, AgeBucket.NA);
    }

    public double compute(int availablePoints, List<CulturalContext> activeEvents, String languageCode,
                          Sex sex, AgeBucket ageBucket) {
        double pointsFactor    = normalizePoints(availablePoints);
        double calendarFactor  = computeCalendarFactor(activeEvents);
        double liquidityFactor = computeLiquidityFactor(activeEvents);
        double linguisticBoost = "camfranglais".equals(languageCode) || "pidgin".equals(languageCode) ? 1.1 : 1.0;
        double demographicModifier = ageModifier(ageBucket) * sexModifier(sex);

        double raw = (pointsFactor * 0.4) + (calendarFactor * 0.3) + (liquidityFactor * 0.3);
        return Math.min(1.0, raw * linguisticBoost * demographicModifier);
    }

    /**
     * SI hybride : (1−α)·règles + α·ML (logreg local, XGB via AI si dispo).
     */
    public HybridScore computeHybrid(int availablePoints,
                                     List<CulturalContext> activeEvents,
                                     String languageCode,
                                     Sex sex,
                                     AgeBucket ageBucket,
                                     PropensityFeatures features) {
        double rule = compute(availablePoints, activeEvents, languageCode, sex, ageBucket);
        double alpha = propensityProperties.getBlendAlpha();

        String modelId = logisticPropensityScorer.getModelId();
        double ml = logisticPropensityScorer.score(features);

        var remote = aiPropensityClient.score(features);
        if (remote.isPresent()) {
            ml = remote.get().score();
            modelId = remote.get().modelId();
        }

        if (!logisticPropensityScorer.isReady() && remote.isEmpty()) {
            return new HybridScore(rule, rule, rule, 0.0, "rules-only");
        }

        double blended = Math.min(1.0, Math.max(0.0, (1.0 - alpha) * rule + alpha * ml));
        return new HybridScore(blended, rule, ml, alpha, modelId);
    }

    public double ageModifier(AgeBucket ageBucket) {
        if (ageBucket == null) return 1.0;
        return AGE_MODIFIERS.getOrDefault(ageBucket.name(), 1.0);
    }

    public double sexModifier(Sex sex) {
        if (sex == null) return 1.0;
        return SEX_MODIFIERS.getOrDefault(sex.name(), 1.0);
    }

    private double normalizePoints(int points) {
        if (points <= 0)                    return 0.0;
        if (points >= POINTS_THRESHOLD_HIGH) return 1.0;
        return (double) points / POINTS_THRESHOLD_HIGH;
    }

    private double computeCalendarFactor(List<CulturalContext> events) {
        if (events.isEmpty()) return 0.5;
        return switch (events.get(0).getEventType()) {
            case "PAYDAY"     -> 1.0;
            case "FESTIVAL"   -> 0.95;
            case "MARKET_DAY" -> 0.75;
            case "TONTINE"    -> 0.45;
            case "FUNERAL"    -> 0.1;
            default           -> 0.5;
        };
    }

    private double computeLiquidityFactor(List<CulturalContext> events) {
        if (events.isEmpty()) return 0.5;
        return switch (events.get(0).getEventType()) {
            case "PAYDAY"     -> 1.0;
            case "FESTIVAL"   -> 0.9;
            case "MARKET_DAY" -> 0.7;
            case "TONTINE"    -> 0.4;
            case "FUNERAL"    -> 0.2;
            default           -> 0.5;
        };
    }
}
