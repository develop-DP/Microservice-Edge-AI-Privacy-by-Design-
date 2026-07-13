package com.loyaltyswitch.edgeAI.service;

import com.loyaltyswitch.edgeAI.domain.model.CulturalContext;
import org.springframework.stereotype.Service;

import java.util.List;

@Service
public class ScoreEngine {

    private static final int POINTS_THRESHOLD_LOW  = 100;
    private static final int POINTS_THRESHOLD_HIGH = 500;

    /**
     * SI(t) = f(Points_Disponibles, Facteur_Calendrier, Facteur_Liquidité, Vecteur_Linguistique)
     * Retourne un score normalisé ∈ [0.0, 1.0]
     */
    public double compute(int availablePoints, List<CulturalContext> activeEvents, String languageCode) {
        double pointsFactor    = normalizePoints(availablePoints);
        double calendarFactor  = computeCalendarFactor(activeEvents);
        double liquidityFactor = computeLiquidityFactor(activeEvents);
        double linguisticBoost = "camfranglais".equals(languageCode) || "pidgin".equals(languageCode) ? 1.1 : 1.0;

        double raw = (pointsFactor * 0.4) + (calendarFactor * 0.3) + (liquidityFactor * 0.3);
        return Math.min(1.0, raw * linguisticBoost);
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
            case "TONTINE"    -> 0.9;
            case "MARKET_DAY" -> 0.7;
            case "FUNERAL"    -> 0.1;
            default           -> 0.5;
        };
    }

    private double computeLiquidityFactor(List<CulturalContext> events) {
        if (events.isEmpty()) return 0.5;
        return switch (events.get(0).getEventType()) {
            case "PAYDAY"     -> 1.0;
            case "TONTINE"    -> 0.85;
            case "MARKET_DAY" -> 0.65;
            case "FUNERAL"    -> 0.2;
            default           -> 0.5;
        };
    }
}
