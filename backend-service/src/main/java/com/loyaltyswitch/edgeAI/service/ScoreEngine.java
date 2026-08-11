package com.loyaltyswitch.edgeAI.service;

import com.loyaltyswitch.edgeAI.config.PropensityProperties;
import com.loyaltyswitch.edgeAI.domain.model.AgeBucket;
import com.loyaltyswitch.edgeAI.domain.model.CulturalContext;
import com.loyaltyswitch.edgeAI.domain.model.LifecycleSegment;
import com.loyaltyswitch.edgeAI.domain.model.Persona;
import com.loyaltyswitch.edgeAI.domain.model.Sector;
import com.loyaltyswitch.edgeAI.domain.model.Sex;
import com.loyaltyswitch.edgeAI.service.propensity.AiPropensityClient;
import com.loyaltyswitch.edgeAI.service.propensity.HybridScore;
import com.loyaltyswitch.edgeAI.service.propensity.LogisticPropensityScorer;
import com.loyaltyswitch.edgeAI.service.propensity.PropensityFeatures;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

@Service
@RequiredArgsConstructor
public class ScoreEngine {

    private static final int POINTS_THRESHOLD_HIGH = 500;

    public static final Map<String, Double> AGE_MODIFIERS = Map.of(
            "AGE_18_25", 1.08,
            "AGE_26_35", 1.04,
            "AGE_36_50", 1.00,
            "AGE_50_PLUS", 0.94,
            "NA", 1.00
    );

    public static final Map<String, Double> SEX_MODIFIERS = Map.of(
            "H", 1.02,
            "F", 1.02,
            "NA", 1.00
    );

    private final LogisticPropensityScorer logisticPropensityScorer;
    private final AiPropensityClient aiPropensityClient;
    private final PropensityProperties propensityProperties;

    public double predictTontineAffinity(Sex sex, AgeBucket ageBucket, Persona persona) {
        double score = 0.3;
        if (sex == Sex.F) {
            score += 0.18;
        } else if (sex == Sex.H) {
            score += 0.18;
        }

        if (persona == Persona.MERE_FAMILLE) {
            score += 0.3;
        } else if (persona == Persona.COMMERCANT) {
            score += 0.25;
        } else if (persona == Persona.SALARIE) {
            score += 0.15;
        } else if (persona == Persona.JEUNE_URBAIN) {
            score += 0.05;
        }

        if (ageBucket == AgeBucket.AGE_26_35 || ageBucket == AgeBucket.AGE_36_50) {
            score += 0.15;
        } else if (ageBucket == AgeBucket.AGE_18_25) {
            score += 0.05;
        }

        return Math.min(1.0, Math.max(0.0, score));
    }

    public double resolveTontineFactor(Sex sex, AgeBucket ageBucket, Persona persona, Boolean tontineMember) {
        if (Boolean.FALSE.equals(tontineMember)) {
            return 1.0;
        }
        Sex s = sex == null ? Sex.NA : sex;
        AgeBucket a = ageBucket == null ? AgeBucket.NA : ageBucket;
        Persona p = persona == null ? Persona.NA : persona;
        boolean noSignal = s == Sex.NA && a == AgeBucket.NA && p == Persona.NA;
        if (noSignal && !Boolean.TRUE.equals(tontineMember)) {
            return 1.0;
        }
        double affinity = predictTontineAffinity(s, a, p);
        if (Boolean.TRUE.equals(tontineMember)) {
            return 0.96 + 0.12 * affinity;
        }
        return 0.92 + 0.16 * affinity;
    }

    public double compute(int availablePoints, List<CulturalContext> activeEvents, String languageCode) {
        return compute(availablePoints, activeEvents, languageCode, Sex.NA, AgeBucket.NA, Persona.NA, null);
    }

    public double compute(int availablePoints, List<CulturalContext> activeEvents, String languageCode,
                          Sex sex, AgeBucket ageBucket) {
        return compute(availablePoints, activeEvents, languageCode, sex, ageBucket, Persona.NA, null);
    }

    public double compute(int availablePoints, List<CulturalContext> activeEvents, String languageCode,
                          Sex sex, AgeBucket ageBucket, Persona persona, Boolean tontineMember) {
        return compute(availablePoints, activeEvents, languageCode, sex, ageBucket, persona,
                tontineMember, null, null, null, null);
    }

    public double compute(int availablePoints, List<CulturalContext> activeEvents, String languageCode,
                          Sex sex, AgeBucket ageBucket, Persona persona, Boolean tontineMember,
                          LifecycleSegment lifecycle, Integer daysSinceLastRedeem) {
        return compute(availablePoints, activeEvents, languageCode, sex, ageBucket, persona,
                tontineMember, lifecycle, daysSinceLastRedeem, null, null);
    }

    public double compute(int availablePoints, List<CulturalContext> activeEvents, String languageCode,
                          Sex sex, AgeBucket ageBucket, Persona persona, Boolean tontineMember,
                          LifecycleSegment lifecycle, Integer daysSinceLastRedeem,
                          Sector sourceSector, Sector targetSector) {
        return compute(availablePoints, activeEvents, languageCode, sex, ageBucket, persona,
                tontineMember, lifecycle, daysSinceLastRedeem, sourceSector, targetSector, null);
    }

    public double compute(int availablePoints, List<CulturalContext> activeEvents, String languageCode,
                          Sex sex, AgeBucket ageBucket, Persona persona, Boolean tontineMember,
                          LifecycleSegment lifecycle, Integer daysSinceLastRedeem,
                          Sector sourceSector, Sector targetSector, Integer liquiditySelfReport) {
        double pointsFactor = normalizePoints(availablePoints);
        double calendarFactor = computeCalendarFactor(activeEvents);
        double liquidityFactor = blendLiquiditySelfReport(
                computeLiquidityFactor(activeEvents), liquiditySelfReport);
        double linguisticBoost = "camfranglais".equals(languageCode) || "pidgin".equals(languageCode) ? 1.1 : 1.0;
        double demographicModifier = ageModifier(ageBucket) * sexModifier(sex);
        double tontineFactor = resolveTontineFactor(sex, ageBucket, persona, tontineMember);
        double lifecycleMod = lifecycleModifier(lifecycle);
        double urgencyBoost = redeemUrgencyBoost(daysSinceLastRedeem, availablePoints);
        double crossBoost = crossSectorBoost(sourceSector, targetSector);

        double w_P = 0.2;
        double w_C = 0.4;
        double w_Lq = 0.4;
        
        // Logique de déclenchement : SI élevé si liquidité et calendrier favorables
        // OU si offre de soulagement (peu de points demandés) en période de stress (Scarcity mindset)
        double raw = (pointsFactor * w_P) + (calendarFactor * w_C) + (liquidityFactor * w_Lq);
        
        if (liquidityFactor < 0.5 && availablePoints < 100) {
            // Micro-offre de soulagement en période de stress (fin de mois)
            raw += 0.15;
        } else if (liquidityFactor >= 0.9 && calendarFactor >= 0.9) {
            // Post-salaire -> Offres de valeur favorisées
            raw += 0.1;
        }
        return Math.min(1.0, raw * linguisticBoost * demographicModifier * tontineFactor
                * lifecycleMod * urgencyBoost * crossBoost);
    }

    /**
     * Fusionne la liquidité dérivée du calendrier ethno avec un self-report optionnel
     * (1 = très tendu → 5 = très à l'aise). Absent → facteur calendrier inchangé.
     * Mapping linéaire : 1→0.15, 2→0.35, 3→0.55, 4→0.75, 5→0.95 ; poids 40 % self-report.
     */
    public static double blendLiquiditySelfReport(double eventLiquidity, Integer selfReport) {
        if (selfReport == null) {
            return eventLiquidity;
        }
        int clamped = Math.max(1, Math.min(5, selfReport));
        double reported = 0.15 + (clamped - 1) * 0.20;
        return Math.min(1.0, Math.max(0.0, 0.6 * eventLiquidity + 0.4 * reported));
    }

    public HybridScore computeHybrid(int availablePoints,
                                     List<CulturalContext> activeEvents,
                                     String languageCode,
                                     Sex sex,
                                     AgeBucket ageBucket,
                                     PropensityFeatures features) {
        return computeHybrid(availablePoints, activeEvents, languageCode, sex, ageBucket,
                Persona.NA, null, null, null, features);
    }

    public HybridScore computeHybrid(int availablePoints,
                                     List<CulturalContext> activeEvents,
                                     String languageCode,
                                     Sex sex,
                                     AgeBucket ageBucket,
                                     Persona persona,
                                     Boolean tontineMember,
                                     PropensityFeatures features) {
        return computeHybrid(availablePoints, activeEvents, languageCode, sex, ageBucket,
                persona, tontineMember, null, null, features);
    }

    public HybridScore computeHybrid(int availablePoints,
                                     List<CulturalContext> activeEvents,
                                     String languageCode,
                                     Sex sex,
                                     AgeBucket ageBucket,
                                     Persona persona,
                                     Boolean tontineMember,
                                     Sector sourceSector,
                                     Sector targetSector,
                                     PropensityFeatures features) {
        return computeHybrid(availablePoints, activeEvents, languageCode, sex, ageBucket,
                persona, tontineMember, sourceSector, targetSector, null, features);
    }

    public HybridScore computeHybrid(int availablePoints,
                                     List<CulturalContext> activeEvents,
                                     String languageCode,
                                     Sex sex,
                                     AgeBucket ageBucket,
                                     Persona persona,
                                     Boolean tontineMember,
                                     Sector sourceSector,
                                     Sector targetSector,
                                     Integer liquiditySelfReport,
                                     PropensityFeatures features) {
        LifecycleSegment lifecycle = null;
        if (features.lifecycleSegment() != null && !features.lifecycleSegment().isBlank()) {
            try {
                lifecycle = LifecycleSegment.valueOf(features.lifecycleSegment());
            } catch (IllegalArgumentException ignored) {
                lifecycle = null;
            }
        }
        double rule = compute(availablePoints, activeEvents, languageCode, sex, ageBucket, persona,
                tontineMember, lifecycle, features.daysSinceLastRedeem(), sourceSector, targetSector,
                liquiditySelfReport);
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
        if (points <= 0) return 0.0;
        if (points >= POINTS_THRESHOLD_HIGH) return 1.0;
        return (double) points / POINTS_THRESHOLD_HIGH;
    }

    /**
     * Calendrier multi-événements : dominant + secondaires ×0.25.
     * Cas spécial Cameroun PAYDAY+TONTINE → score intermédiaire dédié.
     */
    double computeCalendarFactor(List<CulturalContext> events) {
        if (events == null || events.isEmpty()) return 0.5;
        Set<String> types = eventTypes(events);
        if (types.contains("PAYDAY") && types.contains("TONTINE")) {
            // Fin de mois = cotisation : liquidité réelle mais tension tontine
            double base = 0.72;
            for (String t : types) {
                if (!"PAYDAY".equals(t) && !"TONTINE".equals(t)) {
                    base = Math.min(1.0, base + calendarScore(t) * 0.15);
                }
            }
            return base;
        }
        if (types.contains("FUNERAL")) {
            // Funérailles dominent toujours le ton/calendrier
            return calendarScore("FUNERAL");
        }
        double dominant = calendarScore(events.get(0).getEventType());
        double secondary = events.stream().skip(1).limit(2)
                .mapToDouble(e -> calendarScore(e.getEventType()) * 0.25)
                .sum();
        return Math.min(1.0, dominant + secondary);
    }

    double computeLiquidityFactor(List<CulturalContext> events) {
        if (events == null || events.isEmpty()) return 0.5;
        Set<String> types = eventTypes(events);
        if (types.contains("PAYDAY") && types.contains("TONTINE")) {
            return 0.65; // argent dispo mais priorisé cotisation
        }
        if (types.contains("FUNERAL")) {
            return liquidityScore("FUNERAL");
        }
        double dominant = liquidityScore(events.get(0).getEventType());
        double secondary = events.stream().skip(1).limit(2)
                .mapToDouble(e -> liquidityScore(e.getEventType()) * 0.25)
                .sum();
        return Math.min(1.0, dominant + secondary);
    }

    private static Set<String> eventTypes(List<CulturalContext> events) {
        Set<String> types = new HashSet<>();
        for (CulturalContext e : events) {
            if (e != null && e.getEventType() != null) {
                types.add(e.getEventType().toUpperCase());
            }
        }
        return types;
    }

    private static double calendarScore(String eventType) {
        if (eventType == null) return 0.5;
        return switch (eventType.toUpperCase()) {
            case "PAYDAY" -> 1.0;
            case "FESTIVAL" -> 0.95;
            // Rentrée / retour diaspora : forte activité d'achat ciblée
            case "BACK_TO_SCHOOL", "DIASPORA_RETURN" -> 0.85;
            case "RAMADAN" -> 0.8;
            case "MARKET_DAY" -> 0.75;
            case "HARVEST" -> 0.7;
            case "TONTINE" -> 0.45;
            case "FUNERAL" -> 0.1;
            default -> 0.5;
        };
    }

    private static double liquidityScore(String eventType) {
        if (eventType == null) return 0.5;
        return switch (eventType.toUpperCase()) {
            case "PAYDAY" -> 1.0;
            // Transferts diaspora / revenus récolte : liquidité entrante
            case "DIASPORA_RETURN" -> 0.9;
            case "FESTIVAL" -> 0.9;
            case "HARVEST" -> 0.8;
            case "MARKET_DAY" -> 0.7;
            case "RAMADAN" -> 0.55;
            case "TONTINE" -> 0.4;
            // Frais scolaires : budget des ménages sous tension
            case "BACK_TO_SCHOOL" -> 0.35;
            case "FUNERAL" -> 0.2;
            default -> 0.5;
        };
    }

    public static double redeemUrgencyBoost(Integer daysSinceLastRedeem, int availablePoints) {
        if (daysSinceLastRedeem == null || availablePoints <= 0) return 1.0;
        if (daysSinceLastRedeem > 270) return 1.18;
        if (daysSinceLastRedeem > 180) return 1.08;
        if (daysSinceLastRedeem > 90) return 1.04;
        return 1.0;
    }

    public static double lifecycleModifier(LifecycleSegment segment) {
        if (segment == null) return 1.0;
        return switch (segment) {
            case VIP -> 1.10;
            case NEW -> 1.06;
            case REGULAR -> 1.04;
            case AT_RISK -> 1.15;
            case DORMANT -> 1.18;
        };
    }

    /** Boost léger fidélité croisée source ≠ cible. */
    public static double crossSectorBoost(Sector source, Sector target) {
        if (source == null || target == null || source == target) {
            return 1.0;
        }
        return 1.05;
    }
}
