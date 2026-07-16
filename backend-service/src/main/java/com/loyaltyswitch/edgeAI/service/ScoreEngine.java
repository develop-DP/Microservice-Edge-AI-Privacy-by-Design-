package com.loyaltyswitch.edgeAI.service;

import com.loyaltyswitch.edgeAI.domain.model.AgeBucket;
import com.loyaltyswitch.edgeAI.domain.model.CulturalContext;
import com.loyaltyswitch.edgeAI.domain.model.Sex;
import org.springframework.stereotype.Service;

import java.util.List;
import java.util.Map;

@Service
public class ScoreEngine {

    private static final int POINTS_THRESHOLD_LOW  = 100;
    private static final int POINTS_THRESHOLD_HIGH = 500;

    /**
     * Modulateurs démographiques (multiplicatifs, neutres = 1.0).
     * <p>
     * L'âge module la propension au changement de secteur (les tranches jeunes,
     * plus « digital-natives », sont plus réactives aux micro-incitations).
     * Le sexe n'introduit AUCUN biais H↔F : renseigner le sexe (H ou F) donne un
     * léger bonus de personnalisation (civilité adaptée → meilleure conversion
     * attendue), identique pour H et F ; {@code NA} reste neutre.
     * NA / null → 1.0 (le score est alors strictement identique à l'ancienne formule).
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

    /**
     * SI(t) = f(Points_Disponibles, Facteur_Calendrier, Facteur_Liquidité, Vecteur_Linguistique)
     * Retourne un score normalisé ∈ [0.0, 1.0].
     * <p>
     * Surcharge sans démographie : équivaut à {@code sex=NA, ageBucket=NA} (aucun effet).
     */
    public double compute(int availablePoints, List<CulturalContext> activeEvents, String languageCode) {
        return compute(availablePoints, activeEvents, languageCode, Sex.NA, AgeBucket.NA);
    }

    /**
     * SI(t) enrichi des buckets démographiques (Zero-PII) :
     * <pre>SI(t) = min(1, base × boost_vernaculaire × modulateur_âge × modulateur_sexe)</pre>
     * où {@code base = 0.4·points + 0.3·calendrier + 0.3·liquidité}.
     * {@code sex}/{@code ageBucket} {@code null} ou {@code NA} → modulateur 1.0.
     */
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

    /** Modulateur multiplicatif de la tranche d'âge (1.0 si null / NA). */
    public double ageModifier(AgeBucket ageBucket) {
        if (ageBucket == null) return 1.0;
        return AGE_MODIFIERS.getOrDefault(ageBucket.name(), 1.0);
    }

    /** Modulateur multiplicatif du sexe (1.0 si null / NA, identique pour H et F). */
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
