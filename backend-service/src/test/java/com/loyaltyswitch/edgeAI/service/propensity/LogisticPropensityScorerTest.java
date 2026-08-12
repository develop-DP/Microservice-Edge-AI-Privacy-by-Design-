package com.loyaltyswitch.edgeAI.service.propensity;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.loyaltyswitch.edgeAI.api.dto.IncentiveRequest;
import com.loyaltyswitch.edgeAI.domain.model.CulturalContext;
import com.loyaltyswitch.edgeAI.domain.model.Sector;
import com.loyaltyswitch.edgeAI.domain.model.TontinePhase;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

class LogisticPropensityScorerTest {

    private LogisticPropensityScorer scorer;

    @BeforeEach
    void setUp() {
        scorer = new LogisticPropensityScorer(new ObjectMapper());
        scorer.load();
    }

    @Test
    void isReady_afterLoad() {
        assertThat(scorer.isReady()).isTrue();
    }

    @Test
    void score_isBetweenZeroAndOne() {
        IncentiveRequest req = base();
        PropensityFeatures f = PropensityFeatures.from(req, List.of());
        double s = scorer.score(f);
        assertThat(s).isBetween(0.0, 1.0);
    }

    @Test
    void missingOptionalFeatures_stillScores() {
        IncentiveRequest req = base();
        double s = scorer.score(PropensityFeatures.from(req, List.of()));
        assertThat(s).isBetween(0.0, 1.0);
    }

    @Test
    void cotisation_scoresLowerThanPayday() {
        IncentiveRequest payday = base();
        IncentiveRequest tontine = base();
        tontine.setTontineMember(true);
        tontine.setTontinePhase(TontinePhase.COTISATION);
        tontine.setDaysToNextTontine(0);

        CulturalContext payEv = new CulturalContext();
        payEv.setEventType("PAYDAY");
        CulturalContext tonEv = new CulturalContext();
        tonEv.setEventType("TONTINE");

        double sPay = scorer.score(PropensityFeatures.from(payday, List.of(payEv)));
        double sTon = scorer.score(PropensityFeatures.from(tontine, List.of(tonEv)));
        assertThat(sPay).isGreaterThan(sTon);
    }

    private IncentiveRequest base() {
        IncentiveRequest r = new IncentiveRequest();
        r.setUserUuid("550e8400-e29b-41d4-a716-446655440000");
        r.setSourceSector(Sector.RETAIL);
        r.setTargetSector(Sector.RETAIL);
        r.setAvailablePoints(300);
        r.setLanguageCode("fr");
        return r;
    }
}
