package com.loyaltyswitch.edgeAI.service.propensity;

import com.loyaltyswitch.edgeAI.api.dto.IncentiveRequest;
import com.loyaltyswitch.edgeAI.domain.model.AgeBucket;
import com.loyaltyswitch.edgeAI.domain.model.AvailabilityWindow;
import com.loyaltyswitch.edgeAI.domain.model.AvgBasketTier;
import com.loyaltyswitch.edgeAI.domain.model.CulturalContext;
import com.loyaltyswitch.edgeAI.domain.model.DeviceType;
import com.loyaltyswitch.edgeAI.domain.model.Engagement;
import com.loyaltyswitch.edgeAI.domain.model.LifecycleSegment;
import com.loyaltyswitch.edgeAI.domain.model.PastPurchasesBucket;
import com.loyaltyswitch.edgeAI.domain.model.Persona;
import com.loyaltyswitch.edgeAI.domain.model.Recency;
import com.loyaltyswitch.edgeAI.domain.model.RewardTypePreference;
import com.loyaltyswitch.edgeAI.domain.model.Sex;
import com.loyaltyswitch.edgeAI.domain.model.TimeOfDayBucket;
import com.loyaltyswitch.edgeAI.domain.model.TontineFreq;
import com.loyaltyswitch.edgeAI.domain.model.TontinePhase;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Vecteur de features Zero-PII pour le modèle de propension.
 * Ordre aligné sur {@code propensity_logreg.json} / train_propensity.py.
 * Nouvelles dims PbD appendues en fin de vecteur (rétrocompat poids anciens + 0).
 */
public record PropensityFeatures(
        double pointsNorm,
        String eventType,
        String languageCode,
        String ageBucket,
        String sex,
        String lifecycleSegment,
        String recency,
        String engagement,
        boolean tontineMember,
        String tontinePhase,
        Integer daysToNextTontine,
        String tontineFreq,
        String persona,
        String pastPurchasesBucket,
        String avgBasketTier,
        String timeOfDayBucket,
        String rewardTypePreference,
        String availabilityWindow,
        String deviceType,
        Integer daysSinceLastRedeem
) {

    /** Types calendrier avec one-hot dédié (hors cal_default). */
    private static final List<String> KNOWN_CALENDAR_EVENTS = List.of(
            "PAYDAY", "FESTIVAL", "MARKET_DAY", "TONTINE", "FUNERAL",
            "BACK_TO_SCHOOL", "HARVEST", "RAMADAN", "DIASPORA_RETURN"
    );

    public static final List<String> FEATURE_ORDER = List.of(
            "points_norm",
            "cal_payday", "cal_festival", "cal_market", "cal_tontine", "cal_funeral", "cal_default",
            "vernacular",
            "age_18_25", "age_26_35", "age_36_50", "age_50_plus",
            "sex_known",
            "seg_new", "seg_regular", "seg_vip", "seg_at_risk", "seg_dormant",
            "recency_lapsed",
            "engagement_high",
            "tontine_member",
            "tontine_cotisation", "tontine_post_payout",
            "days_to_tontine_norm",
            "tontine_hebdo",
            // PbD extended (append-only)
            "persona_jeune_urbain", "persona_mere_famille", "persona_commercant", "persona_salarie",
            "purch_none", "purch_low", "purch_mid", "purch_high",
            "basket_low", "basket_med", "basket_high",
            "tod_morning", "tod_afternoon", "tod_evening", "tod_night",
            "reward_discount", "reward_cashback", "reward_points", "reward_voucher",
            "avail_any", "avail_business", "avail_evening",
            "device_feature", "device_smart",
            "days_since_redeem_norm",
            // Interactions socio-démographiques tontine (append-only — rétrocompat logreg)
            "sex_female_x_tontine",
            "sex_female_x_mere_famille",
            "age_26_35_x_mere_famille",
            "age_36_50_x_commercant",
            "age_18_25_x_jeune_urbain",
            // Ethno calendar (append-only — retrain logreg v3)
            "cal_back_to_school", "cal_harvest", "cal_ramadan", "cal_diaspora_return"
    );

    public static PropensityFeatures from(IncentiveRequest request, List<CulturalContext> events) {
        String event = events == null || events.isEmpty() ? "DEFAULT" : events.get(0).getEventType();
        double pointsNorm = Math.min(1.0, Math.max(0.0, request.getAvailablePoints() / 500.0));
        AgeBucket age = request.getAgeBucket() == null ? AgeBucket.NA : request.getAgeBucket();
        Sex sex = request.getSex() == null ? Sex.NA : request.getSex();
        Persona persona = request.getPersona() == null ? Persona.NA : request.getPersona();
        RewardTypePreference reward = request.getRewardTypePreference() == null
                ? RewardTypePreference.NA : request.getRewardTypePreference();
        DeviceType device = request.getDeviceType() == null ? DeviceType.NA : request.getDeviceType();
        return new PropensityFeatures(
                pointsNorm,
                event,
                request.getLanguageCode() == null ? "fr" : request.getLanguageCode(),
                age.name(),
                sex.name(),
                request.getLifecycleSegment() == null ? null : request.getLifecycleSegment().name(),
                request.getRecency() == null ? null : request.getRecency().name(),
                request.getEngagement() == null ? null : request.getEngagement().name(),
                Boolean.TRUE.equals(request.getTontineMember()),
                request.getTontinePhase() == null ? null : request.getTontinePhase().name(),
                request.getDaysToNextTontine(),
                request.getTontineFreq() == null ? null : request.getTontineFreq().name(),
                persona.name(),
                request.getPastPurchasesBucket() == null ? null : request.getPastPurchasesBucket().name(),
                request.getAvgBasketTier() == null ? null : request.getAvgBasketTier().name(),
                request.getTimeOfDayBucket() == null ? null : request.getTimeOfDayBucket().name(),
                reward.name(),
                request.getAvailabilityWindow() == null ? null : request.getAvailabilityWindow().name(),
                device.name(),
                request.getDaysSinceLastRedeem()
        );
    }

    /** Vecteur dense dans l'ordre FEATURE_ORDER. */
    public double[] toVector() {
        String ev = eventType == null ? "DEFAULT" : eventType.toUpperCase();
        double[] x = new double[FEATURE_ORDER.size()];
        int i = 0;
        x[i++] = pointsNorm;
        x[i++] = "PAYDAY".equals(ev) ? 1 : 0;
        x[i++] = "FESTIVAL".equals(ev) ? 1 : 0;
        x[i++] = "MARKET_DAY".equals(ev) ? 1 : 0;
        x[i++] = "TONTINE".equals(ev) ? 1 : 0;
        x[i++] = "FUNERAL".equals(ev) ? 1 : 0;
        x[i++] = (!KNOWN_CALENDAR_EVENTS.contains(ev)) ? 1 : 0;
        x[i++] = ("camfranglais".equalsIgnoreCase(languageCode) || "pidgin".equalsIgnoreCase(languageCode)) ? 1 : 0;
        x[i++] = "AGE_18_25".equals(ageBucket) ? 1 : 0;
        x[i++] = "AGE_26_35".equals(ageBucket) ? 1 : 0;
        x[i++] = "AGE_36_50".equals(ageBucket) ? 1 : 0;
        x[i++] = "AGE_50_PLUS".equals(ageBucket) ? 1 : 0;
        x[i++] = (sex != null && !"NA".equals(sex)) ? 1 : 0;
        x[i++] = LifecycleSegment.NEW.name().equals(lifecycleSegment) ? 1 : 0;
        x[i++] = LifecycleSegment.REGULAR.name().equals(lifecycleSegment) ? 1 : 0;
        x[i++] = LifecycleSegment.VIP.name().equals(lifecycleSegment) ? 1 : 0;
        x[i++] = LifecycleSegment.AT_RISK.name().equals(lifecycleSegment) ? 1 : 0;
        x[i++] = LifecycleSegment.DORMANT.name().equals(lifecycleSegment) ? 1 : 0;
        x[i++] = Recency.LAPSED.name().equals(recency) ? 1 : 0;
        x[i++] = Engagement.HIGH_OPENER.name().equals(engagement) ? 1 : 0;
        x[i++] = tontineMember ? 1 : 0;
        x[i++] = TontinePhase.COTISATION.name().equals(tontinePhase) ? 1 : 0;
        x[i++] = TontinePhase.POST_PAYOUT.name().equals(tontinePhase) ? 1 : 0;
        x[i++] = daysToNextTontine == null ? 0.5 : Math.min(1.0, Math.max(0.0, daysToNextTontine / 14.0));
        x[i++] = TontineFreq.HEBDO.name().equals(tontineFreq) ? 1 : 0;
        // PbD extended
        x[i++] = Persona.JEUNE_URBAIN.name().equals(persona) ? 1 : 0;
        x[i++] = Persona.MERE_FAMILLE.name().equals(persona) ? 1 : 0;
        x[i++] = Persona.COMMERCANT.name().equals(persona) ? 1 : 0;
        x[i++] = Persona.SALARIE.name().equals(persona) ? 1 : 0;
        x[i++] = PastPurchasesBucket.NONE.name().equals(pastPurchasesBucket) ? 1 : 0;
        x[i++] = PastPurchasesBucket.LOW_1_3.name().equals(pastPurchasesBucket) ? 1 : 0;
        x[i++] = PastPurchasesBucket.MID_4_10.name().equals(pastPurchasesBucket) ? 1 : 0;
        x[i++] = PastPurchasesBucket.HIGH_11_PLUS.name().equals(pastPurchasesBucket) ? 1 : 0;
        x[i++] = AvgBasketTier.LOW.name().equals(avgBasketTier) ? 1 : 0;
        x[i++] = AvgBasketTier.MEDIUM.name().equals(avgBasketTier) ? 1 : 0;
        x[i++] = AvgBasketTier.HIGH.name().equals(avgBasketTier) ? 1 : 0;
        x[i++] = TimeOfDayBucket.MORNING.name().equals(timeOfDayBucket) ? 1 : 0;
        x[i++] = TimeOfDayBucket.AFTERNOON.name().equals(timeOfDayBucket) ? 1 : 0;
        x[i++] = TimeOfDayBucket.EVENING.name().equals(timeOfDayBucket) ? 1 : 0;
        x[i++] = TimeOfDayBucket.NIGHT.name().equals(timeOfDayBucket) ? 1 : 0;
        x[i++] = RewardTypePreference.DISCOUNT.name().equals(rewardTypePreference) ? 1 : 0;
        x[i++] = RewardTypePreference.CASHBACK.name().equals(rewardTypePreference) ? 1 : 0;
        x[i++] = RewardTypePreference.POINTS.name().equals(rewardTypePreference) ? 1 : 0;
        x[i++] = RewardTypePreference.VOUCHER.name().equals(rewardTypePreference) ? 1 : 0;
        x[i++] = AvailabilityWindow.ANY.name().equals(availabilityWindow) ? 1 : 0;
        x[i++] = AvailabilityWindow.BUSINESS_HOURS.name().equals(availabilityWindow) ? 1 : 0;
        x[i++] = AvailabilityWindow.EVENING_ONLY.name().equals(availabilityWindow) ? 1 : 0;
        x[i++] = DeviceType.FEATURE_PHONE.name().equals(deviceType) ? 1 : 0;
        x[i++] = DeviceType.SMARTPHONE.name().equals(deviceType) ? 1 : 0;
        x[i++] = daysSinceLastRedeem == null
                ? 0.5
                : Math.min(1.0, Math.max(0.0, daysSinceLastRedeem / 365.0));
        // Interactions append-only
        boolean female = Sex.F.name().equals(sex);
        boolean mere = Persona.MERE_FAMILLE.name().equals(persona);
        boolean commercant = Persona.COMMERCANT.name().equals(persona);
        boolean jeune = Persona.JEUNE_URBAIN.name().equals(persona);
        x[i++] = (female && tontineMember) ? 1 : 0;
        x[i++] = (female && mere) ? 1 : 0;
        x[i++] = ("AGE_26_35".equals(ageBucket) && mere) ? 1 : 0;
        x[i++] = ("AGE_36_50".equals(ageBucket) && commercant) ? 1 : 0;
        x[i++] = ("AGE_18_25".equals(ageBucket) && jeune) ? 1 : 0;
        // Ethno calendar append-only
        x[i++] = "BACK_TO_SCHOOL".equals(ev) ? 1 : 0;
        x[i++] = "HARVEST".equals(ev) ? 1 : 0;
        x[i++] = "RAMADAN".equals(ev) ? 1 : 0;
        x[i] = "DIASPORA_RETURN".equals(ev) ? 1 : 0;
        return x;
    }

    public Map<String, Object> toMap() {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("points_norm", pointsNorm);
        m.put("event_type", eventType);
        m.put("language_code", languageCode);
        m.put("age_bucket", ageBucket);
        m.put("sex", sex);
        m.put("lifecycle_segment", lifecycleSegment);
        m.put("recency", recency);
        m.put("engagement", engagement);
        m.put("tontine_member", tontineMember);
        m.put("tontine_phase", tontinePhase);
        m.put("days_to_next_tontine", daysToNextTontine);
        m.put("tontine_freq", tontineFreq);
        m.put("persona", persona);
        m.put("past_purchases_bucket", pastPurchasesBucket);
        m.put("avg_basket_tier", avgBasketTier);
        m.put("time_of_day_bucket", timeOfDayBucket);
        m.put("reward_type_preference", rewardTypePreference);
        m.put("availability_window", availabilityWindow);
        m.put("device_type", deviceType);
        m.put("days_since_last_redeem", daysSinceLastRedeem);
        return m;
    }
}
