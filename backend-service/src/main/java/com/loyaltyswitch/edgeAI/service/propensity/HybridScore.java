package com.loyaltyswitch.edgeAI.service.propensity;

/** Résultat du score hybride SI(t). */
public record HybridScore(
        double finalScore,
        double ruleScore,
        double mlScore,
        double blendAlpha,
        String modelId
) {}
