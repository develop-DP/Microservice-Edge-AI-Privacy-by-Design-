package com.loyaltyswitch.edgeAI.service;

import com.loyaltyswitch.edgeAI.api.dto.IncentiveRequest;
import com.loyaltyswitch.edgeAI.domain.model.AgeBucket;
import com.loyaltyswitch.edgeAI.domain.model.BalanceTier;
import com.loyaltyswitch.edgeAI.domain.model.DeviceType;
import com.loyaltyswitch.edgeAI.domain.model.Persona;
import com.loyaltyswitch.edgeAI.domain.model.RewardTypePreference;
import com.loyaltyswitch.edgeAI.domain.model.Sex;

import java.util.ArrayList;
import java.util.List;

/**
 * Construit la ligne « Profil (Zero-PII) » à partir des signaux utilisateur dérivés.
 * <p>
 * N'expose que des étiquettes/catégories (segment, palier, récence, engagement, canal) —
 * jamais de PII ni de valeur brute. Le SLM s'en sert pour personnaliser le contenu du
 * message sans jamais recevoir de donnée nominale.
 */
public final class UserProfileDescriptor {

    // Alignés sur ScoreEngine (POINTS_THRESHOLD_LOW / HIGH)
    private static final int BALANCE_TIER_MEDIUM_MIN = 100;
    private static final int BALANCE_TIER_HIGH_MIN   = 500;

    private UserProfileDescriptor() {
    }

    /**
     * @return une ligne d'étiquettes séparées par des virgules, ou {@code ""} si aucun signal.
     */
    public static String describe(IncentiveRequest request) {
        if (request == null) {
            return "";
        }

        List<String> parts = new ArrayList<>();

        // Buckets démographiques (Zero-PII) — pilotent civilité + registre.
        if (request.getSex() != null && request.getSex() != Sex.NA) {
            parts.add("sexe=" + request.getSex().name());
        }
        if (request.getAgeBucket() != null && request.getAgeBucket() != AgeBucket.NA) {
            parts.add("age=" + request.getAgeBucket().label());
        }

        if (request.getLifecycleSegment() != null) {
            parts.add("segment=" + request.getLifecycleSegment().name());
        }

        BalanceTier tier = request.getBalanceTier() != null
                ? request.getBalanceTier()
                : deriveBalanceTier(request.getAvailablePoints());
        if (tier != null) {
            parts.add("solde=" + tier.name());
        }

        if (request.getRecency() != null) {
            parts.add("recence=" + request.getRecency().name());
        }
        if (request.getEngagement() != null) {
            parts.add("engagement=" + request.getEngagement().name());
        }
        if (request.getPreferredChannel() != null) {
            parts.add("canal=" + request.getPreferredChannel().name());
        }

        if (Boolean.TRUE.equals(request.getTontineMember())) {
            StringBuilder t = new StringBuilder("tontine=1");
            if (request.getTontinePhase() != null) {
                t.append(",phase=").append(request.getTontinePhase().name());
            }
            if (request.getDaysToNextTontine() != null) {
                t.append(",j=").append(request.getDaysToNextTontine());
            }
            if (request.getTontineFreq() != null) {
                t.append(",freq=").append(request.getTontineFreq().name());
            }
            if (request.getTontineDow() != null) {
                t.append(",dow=").append(dowLabel(request.getTontineDow()));
            }
            parts.add(t.toString());
        } else if (request.getTontineDow() != null && request.getDaysToNextTontine() != null) {
            // Jour de cotisation connu sans membership flag explicite
            parts.add("tontine_dow=" + dowLabel(request.getTontineDow())
                    + ",j=" + request.getDaysToNextTontine());
        }

        // Signaux étendus Zero-PII (Privacy-by-Design)
        if (request.getPersona() != null && request.getPersona() != Persona.NA) {
            parts.add("persona=" + request.getPersona().name());
        }
        if (request.getPastPurchasesBucket() != null) {
            parts.add("achats=" + request.getPastPurchasesBucket().name());
        }
        if (request.getAvgBasketTier() != null) {
            parts.add("panier=" + request.getAvgBasketTier().name());
        }
        if (request.getTimeOfDayBucket() != null) {
            parts.add("horaire=" + request.getTimeOfDayBucket().name());
        }
        if (request.getRewardTypePreference() != null
                && request.getRewardTypePreference() != RewardTypePreference.NA) {
            parts.add("reward=" + request.getRewardTypePreference().name());
        }
        if (request.getAvailabilityWindow() != null) {
            parts.add("dispo=" + request.getAvailabilityWindow().name());
        }
        if (request.getDeviceType() != null && request.getDeviceType() != DeviceType.NA) {
            parts.add("device=" + request.getDeviceType().name());
        }
        if (request.getDaysSinceLastRedeem() != null) {
            parts.add("redeem_j=" + request.getDaysSinceLastRedeem());
        }

        if (request.getSourceSector() != null && request.getTargetSector() != null
                && request.getSourceSector() != request.getTargetSector()) {
            parts.add("cross=" + request.getSourceSector().name() + "->" + request.getTargetSector().name());
        }

        return String.join(", ", parts);
    }

    /** 0=lundi … 6=dimanche — étiquette courte Zero-PII pour le SLM. */
    static String dowLabel(int dow) {
        return switch (Math.floorMod(dow, 7)) {
            case 0 -> "LUN";
            case 1 -> "MAR";
            case 2 -> "MER";
            case 3 -> "JEU";
            case 4 -> "VEN";
            case 5 -> "SAM";
            default -> "DIM";
        };
    }

    public static String describe(IncentiveRequest request, List<String> recommendedOptions) {
        return describe(request, recommendedOptions, null);
    }

    /**
     * @param tontineAffinity score [0,1] du sous-modèle tontine ; si membre non renseigné,
     *                        expose un bucket affinite (HIGH/MED/LOW) Zero-PII pour le SLM.
     */
    public static String describe(IncentiveRequest request, List<String> recommendedOptions,
                                  Double tontineAffinity) {
        String base = describe(request);
        List<String> extras = new ArrayList<>();
        if (request != null && request.getTontineMember() == null && tontineAffinity != null) {
            String bucket = tontineAffinity >= 0.7 ? "HIGH" : (tontineAffinity >= 0.45 ? "MED" : "LOW");
            extras.add("tontine_affinite=" + bucket);
        }
        if (recommendedOptions != null && !recommendedOptions.isEmpty()) {
            extras.add("options_recommandees=[" + String.join(" | ", recommendedOptions) + "]");
        }
        if (extras.isEmpty()) {
            return base;
        }
        String extraStr = String.join(", ", extras);
        return base.isEmpty() ? extraStr : base + ", " + extraStr;
    }


    /**
     * Palier de solde dérivé de {@code availablePoints}. {@code null} si aucun point
     * (aucun signal de solde à transmettre).
     */
    static BalanceTier deriveBalanceTier(int availablePoints) {
        if (availablePoints <= 0) {
            return null;
        }
        if (availablePoints < BALANCE_TIER_MEDIUM_MIN) {
            return BalanceTier.LOW;
        }
        if (availablePoints < BALANCE_TIER_HIGH_MIN) {
            return BalanceTier.MEDIUM;
        }
        return BalanceTier.HIGH;
    }
}
