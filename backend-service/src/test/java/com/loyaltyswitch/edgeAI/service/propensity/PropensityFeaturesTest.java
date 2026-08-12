package com.loyaltyswitch.edgeAI.service.propensity;

import com.loyaltyswitch.edgeAI.api.dto.IncentiveRequest;
import com.loyaltyswitch.edgeAI.domain.model.AvgBasketTier;
import com.loyaltyswitch.edgeAI.domain.model.DeviceType;
import com.loyaltyswitch.edgeAI.domain.model.PastPurchasesBucket;
import com.loyaltyswitch.edgeAI.domain.model.Persona;
import com.loyaltyswitch.edgeAI.domain.model.Sector;
import com.loyaltyswitch.edgeAI.domain.model.TimeOfDayBucket;
import org.junit.jupiter.api.Test;

import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

class PropensityFeaturesTest {

    @Test
    void featureOrder_matchesVectorLength() {
        IncentiveRequest req = base();
        double[] v = PropensityFeatures.from(req, List.of()).toVector();
        assertThat(v).hasSize(PropensityFeatures.FEATURE_ORDER.size());
        assertThat(PropensityFeatures.FEATURE_ORDER).hasSize(59);
    }

    @Test
    void ethnoCalendarEvents_setDedicatedOneHots() {
        IncentiveRequest req = base();
        var ctx = new com.loyaltyswitch.edgeAI.domain.model.CulturalContext();
        ctx.setEventType("BACK_TO_SCHOOL");
        double[] v = PropensityFeatures.from(req, List.of(ctx)).toVector();
        int calDefault = PropensityFeatures.FEATURE_ORDER.indexOf("cal_default");
        int calRentree = PropensityFeatures.FEATURE_ORDER.indexOf("cal_back_to_school");
        assertThat(v[calDefault]).isEqualTo(0.0);
        assertThat(v[calRentree]).isEqualTo(1.0);
    }

    @Test
    void extendedDims_areAppendedAndEncodeBuckets() {
        IncentiveRequest req = base();
        req.setPersona(Persona.JEUNE_URBAIN);
        req.setPastPurchasesBucket(PastPurchasesBucket.HIGH_11_PLUS);
        req.setAvgBasketTier(AvgBasketTier.MEDIUM);
        req.setTimeOfDayBucket(TimeOfDayBucket.NIGHT);
        req.setDeviceType(DeviceType.FEATURE_PHONE);
        req.setDaysSinceLastRedeem(365);

        PropensityFeatures f = PropensityFeatures.from(req, List.of());
        double[] v = f.toVector();
        int base = 25; // dims before PbD block
        assertThat(v[base]).isEqualTo(1.0); // persona_jeune_urbain
        assertThat(v[base + 7]).isEqualTo(1.0); // purch_high
        assertThat(v[base + 9]).isEqualTo(1.0); // basket_med
        assertThat(v[base + 14]).isEqualTo(1.0); // tod_night
        assertThat(v[base + 22]).isEqualTo(1.0); // device_feature
        assertThat(v[base + 24]).isEqualTo(1.0); // days_since_redeem_norm
    }

    @Test
    void interactionDims_areAppendOnlyEncoded() {
        IncentiveRequest req = base();
        req.setSex(com.loyaltyswitch.edgeAI.domain.model.Sex.F);
        req.setAgeBucket(com.loyaltyswitch.edgeAI.domain.model.AgeBucket.AGE_26_35);
        req.setPersona(Persona.MERE_FAMILLE);
        req.setTontineMember(true);

        double[] v = PropensityFeatures.from(req, List.of()).toVector();
        int ix = 50; // first interaction dim
        assertThat(v[ix]).isEqualTo(1.0);     // sex_female_x_tontine
        assertThat(v[ix + 1]).isEqualTo(1.0); // sex_female_x_mere_famille
        assertThat(v[ix + 2]).isEqualTo(1.0); // age_26_35_x_mere_famille
    }

    @Test
    void toMap_includesExtendedKeys() {
        IncentiveRequest req = base();
        req.setPersona(Persona.SALARIE);
        var map = PropensityFeatures.from(req, List.of()).toMap();
        assertThat(map).containsEntry("persona", "SALARIE");
        assertThat(map).containsKey("days_since_last_redeem");
    }

    private IncentiveRequest base() {
        IncentiveRequest r = new IncentiveRequest();
        r.setUserUuid("550e8400-e29b-41d4-a716-446655440000");
        r.setSourceSector(Sector.RETAIL);
        r.setTargetSector(Sector.RETAIL);
        r.setAvailablePoints(250);
        r.setLanguageCode("fr");
        return r;
    }
}
