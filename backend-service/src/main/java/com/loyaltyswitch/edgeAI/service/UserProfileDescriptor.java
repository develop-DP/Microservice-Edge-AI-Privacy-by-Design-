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
            parts.add(t.toString());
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

        return String.join(", ", parts);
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
