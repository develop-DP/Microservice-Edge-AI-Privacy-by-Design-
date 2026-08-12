package com.loyaltyswitch.edgeAI.service;

import com.loyaltyswitch.edgeAI.api.dto.IncentiveRequest;
import com.loyaltyswitch.edgeAI.domain.model.AvailabilityWindow;
import com.loyaltyswitch.edgeAI.domain.model.AgeBucket;
import com.loyaltyswitch.edgeAI.domain.model.AvgBasketTier;
import com.loyaltyswitch.edgeAI.domain.model.BalanceTier;
import com.loyaltyswitch.edgeAI.domain.model.Channel;
import com.loyaltyswitch.edgeAI.domain.model.DeviceType;
import com.loyaltyswitch.edgeAI.domain.model.Engagement;
import com.loyaltyswitch.edgeAI.domain.model.LifecycleSegment;
import com.loyaltyswitch.edgeAI.domain.model.PastPurchasesBucket;
import com.loyaltyswitch.edgeAI.domain.model.Persona;
import com.loyaltyswitch.edgeAI.domain.model.Recency;
import com.loyaltyswitch.edgeAI.domain.model.RewardTypePreference;
import com.loyaltyswitch.edgeAI.domain.model.Sector;
import com.loyaltyswitch.edgeAI.domain.model.Sex;
import com.loyaltyswitch.edgeAI.domain.model.TimeOfDayBucket;
import org.junit.jupiter.api.Test;

import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

class UserProfileDescriptorTest {

    @Test
    void describe_returnsEmpty_whenNoSignalsAndNoPoints() {
        IncentiveRequest request = base();
        request.setAvailablePoints(0);
        assertThat(UserProfileDescriptor.describe(request)).isEmpty();
    }

    @Test
    void describe_derivesBalanceTier_fromPoints_whenNotProvided() {
        IncentiveRequest request = base();
        request.setAvailablePoints(250);
        assertThat(UserProfileDescriptor.describe(request)).isEqualTo("solde=MEDIUM");
    }

    @Test
    void describe_prefersExplicitBalanceTier_overDerived() {
        IncentiveRequest request = base();
        request.setAvailablePoints(50);          // dériverait LOW
        request.setBalanceTier(BalanceTier.HIGH); // override explicite
        assertThat(UserProfileDescriptor.describe(request)).isEqualTo("solde=HIGH");
    }

    @Test
    void describe_assemblesAllSignals_inStableOrder() {
        IncentiveRequest request = base();
        request.setAvailablePoints(600);
        request.setLifecycleSegment(LifecycleSegment.VIP);
        request.setRecency(Recency.RECENT);
        request.setEngagement(Engagement.HIGH_OPENER);
        request.setPreferredChannel(Channel.SMS);

        assertThat(UserProfileDescriptor.describe(request))
                .isEqualTo("segment=VIP, solde=HIGH, recence=RECENT, engagement=HIGH_OPENER, canal=SMS");
    }

    @Test
    void describe_containsNoPii() {
        IncentiveRequest request = base();
        request.setUserUuid("550e8400-e29b-41d4-a716-446655440000");
        request.setAvailablePoints(1234);
        request.setLifecycleSegment(LifecycleSegment.DORMANT);

        String profile = UserProfileDescriptor.describe(request);
        // Jamais l'UUID ni la valeur brute des points
        assertThat(profile).doesNotContain("550e8400", "1234");
        assertThat(profile).contains("segment=DORMANT", "solde=HIGH");
    }

    @Test
    void describe_includesExtendedZeroPiiTags() {
        IncentiveRequest request = base();
        request.setAvailablePoints(0);
        request.setPersona(Persona.COMMERCANT);
        request.setPastPurchasesBucket(PastPurchasesBucket.MID_4_10);
        request.setAvgBasketTier(AvgBasketTier.LOW);
        request.setTimeOfDayBucket(TimeOfDayBucket.EVENING);
        request.setRewardTypePreference(RewardTypePreference.CASHBACK);
        request.setAvailabilityWindow(AvailabilityWindow.BUSINESS_HOURS);
        request.setDeviceType(DeviceType.SMARTPHONE);
        request.setDaysSinceLastRedeem(42);

        String profile = UserProfileDescriptor.describe(request);
        assertThat(profile).contains(
                "persona=COMMERCANT",
                "achats=MID_4_10",
                "panier=LOW",
                "horaire=EVENING",
                "reward=CASHBACK",
                "dispo=BUSINESS_HOURS",
                "device=SMARTPHONE",
                "redeem_j=42"
        );
        assertThat(profile).doesNotContain("550e8400");
    }

    @Test
    void describe_skipsNaPersonaAndNaReward() {
        IncentiveRequest request = base();
        request.setAvailablePoints(0);
        request.setPersona(Persona.NA);
        request.setRewardTypePreference(RewardTypePreference.NA);
        request.setDeviceType(DeviceType.NA);

        assertThat(UserProfileDescriptor.describe(request)).isEmpty();
    }

    @Test
    void describe_skipsCombinedNaDemographicBuckets() {
        IncentiveRequest request = base();
        request.setAvailablePoints(0);
        request.setSex(Sex.NA);
        request.setAgeBucket(AgeBucket.NA);
        request.setPersona(Persona.NA);
        request.setRewardTypePreference(RewardTypePreference.NA);
        request.setDeviceType(DeviceType.NA);

        assertThat(UserProfileDescriptor.describe(request)).isEmpty();
    }

    @Test
    void describe_keepsValidTags_whenNaBucketsMixed() {
        IncentiveRequest request = base();
        request.setAvailablePoints(0);
        request.setSex(Sex.NA);
        request.setAgeBucket(AgeBucket.NA);
        request.setPersona(Persona.NA);
        request.setRewardTypePreference(RewardTypePreference.NA);
        request.setPastPurchasesBucket(PastPurchasesBucket.HIGH_11_PLUS);
        request.setTimeOfDayBucket(TimeOfDayBucket.MORNING);

        assertThat(UserProfileDescriptor.describe(request))
                .isEqualTo("achats=HIGH_11_PLUS, horaire=MORNING");
    }

    @Test
    void describe_includesTontineDowLabel() {
        IncentiveRequest request = base();
        request.setAvailablePoints(0);
        request.setTontineMember(true);
        request.setTontineDow(3); // jeudi
        request.setDaysToNextTontine(0);

        assertThat(UserProfileDescriptor.describe(request))
                .contains("tontine=1")
                .contains("dow=JEU")
                .contains("j=0");
    }

    @Test
    void describe_includesRecommendationsAndTontineAffinityFallback() {
        IncentiveRequest request = base();
        request.setAvailablePoints(0);
        request.setPersona(Persona.MERE_FAMILLE);
        request.setTontineMember(null);

        String profile = UserProfileDescriptor.describe(
                request,
                List.of("Offre Découverte Produit Local (-15%)"),
                0.82);
        assertThat(profile).contains("persona=MERE_FAMILLE");
        assertThat(profile).contains("tontine_affinite=HIGH");
        assertThat(profile).contains("options_recommandees=[Offre Découverte Produit Local (-15%)]");
    }

    @Test
    void deriveBalanceTier_boundaries() {
        assertThat(UserProfileDescriptor.deriveBalanceTier(0)).isNull();
        assertThat(UserProfileDescriptor.deriveBalanceTier(99)).isEqualTo(BalanceTier.LOW);
        assertThat(UserProfileDescriptor.deriveBalanceTier(100)).isEqualTo(BalanceTier.MEDIUM);
        assertThat(UserProfileDescriptor.deriveBalanceTier(499)).isEqualTo(BalanceTier.MEDIUM);
        assertThat(UserProfileDescriptor.deriveBalanceTier(500)).isEqualTo(BalanceTier.HIGH);
    }

    private IncentiveRequest base() {
        IncentiveRequest r = new IncentiveRequest();
        r.setUserUuid("550e8400-e29b-41d4-a716-446655440000");
        r.setSourceSector(Sector.RETAIL);
        r.setTargetSector(Sector.RETAIL);
        r.setLanguageCode("fr");
        r.setRegion("CM");
        return r;
    }
}
