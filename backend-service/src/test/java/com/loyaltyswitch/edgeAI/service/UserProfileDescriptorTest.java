package com.loyaltyswitch.edgeAI.service;

import com.loyaltyswitch.edgeAI.api.dto.IncentiveRequest;
import com.loyaltyswitch.edgeAI.domain.model.BalanceTier;
import com.loyaltyswitch.edgeAI.domain.model.Channel;
import com.loyaltyswitch.edgeAI.domain.model.Engagement;
import com.loyaltyswitch.edgeAI.domain.model.LifecycleSegment;
import com.loyaltyswitch.edgeAI.domain.model.Recency;
import com.loyaltyswitch.edgeAI.domain.model.Sector;
import org.junit.jupiter.api.Test;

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
        r.setTargetSector(Sector.HEALTH);
        r.setLanguageCode("fr");
        r.setRegion("CM");
        return r;
    }
}
