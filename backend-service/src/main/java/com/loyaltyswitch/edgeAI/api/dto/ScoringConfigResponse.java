package com.loyaltyswitch.edgeAI.api.dto;

import java.util.List;
import java.util.Map;

public record ScoringConfigResponse(
        double weightPoints,
        double weightCalendar,
        double weightLiquidity,
        double vernacularBoost,
        int pointsThresholdLow,
        int pointsThresholdHigh,
        int latencyTargetMs,
        List<String> vernacularLanguages,
        Map<String, Double> calendarFactors,
        Map<String, Double> liquidityFactors,
        Map<String, Double> ageModifiers,
        Map<String, Double> sexModifiers,
        double blendAlpha,
        String formula
) {}
