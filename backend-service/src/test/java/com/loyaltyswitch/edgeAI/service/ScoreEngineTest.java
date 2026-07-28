package com.loyaltyswitch.edgeAI.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.loyaltyswitch.edgeAI.config.PropensityProperties;
import com.loyaltyswitch.edgeAI.domain.model.AgeBucket;
import com.loyaltyswitch.edgeAI.domain.model.CulturalContext;
import com.loyaltyswitch.edgeAI.domain.model.Sex;
import com.loyaltyswitch.edgeAI.domain.model.TontinePhase;
import com.loyaltyswitch.edgeAI.api.dto.IncentiveRequest;
import com.loyaltyswitch.edgeAI.domain.model.Sector;
import com.loyaltyswitch.edgeAI.service.propensity.AiPropensityClient;
import com.loyaltyswitch.edgeAI.service.propensity.HybridScore;
import com.loyaltyswitch.edgeAI.service.propensity.LogisticPropensityScorer;
import com.loyaltyswitch.edgeAI.service.propensity.PropensityFeatures;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.springframework.web.client.RestClient;

import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.within;
import static org.mockito.Mockito.mock;

class ScoreEngineTest {

    private ScoreEngine scoreEngine;
    private PropensityProperties props;

    @BeforeEach
    void setUp() {
        LogisticPropensityScorer scorer = new LogisticPropensityScorer(new ObjectMapper());
        scorer.load();
        props = new PropensityProperties();
        props.setBlendAlpha(0.3);
        props.setAiEnabled(false);
        AiPropensityClient ai = new AiPropensityClient(mock(RestClient.class), props);
        scoreEngine = new ScoreEngine(scorer, ai, props);
    }

    @Test
    void score_isBaseline_whenNoPointsAndNoEvent() {
        // 0 points + calendrier/liquidité défaut 0.5 → 0.4*0 + 0.3*0.5 + 0.3*0.5 = 0.3
        assertThat(scoreEngine.compute(0, List.of(), "fr")).isEqualTo(0.3);
    }

    @Test
    void score_isMaximum_onPaydayWithHighPoints() {
        assertThat(scoreEngine.compute(500, List.of(ctx("PAYDAY", "URGENT")), "fr")).isEqualTo(1.0);
    }

    @Test
    void score_isVeryLow_duringFuneral() {
        double score = scoreEngine.compute(300, List.of(ctx("FUNERAL", "EMPATHETIC")), "fr");
        assertThat(score).isLessThan(0.35);
    }

    @Test
    void linguisticBoost_appliedForCamfranglais() {
        double scoreFr   = scoreEngine.compute(200, List.of(), "fr");
        double scoreCamf = scoreEngine.compute(200, List.of(), "camfranglais");
        assertThat(scoreCamf).isGreaterThan(scoreFr);
        assertThat(scoreCamf / scoreFr).isCloseTo(1.1, org.assertj.core.data.Offset.offset(0.01));
    }

    @Test
    void linguisticBoost_appliedForPidgin() {
        double scoreFr     = scoreEngine.compute(200, List.of(), "fr");
        double scorePidgin = scoreEngine.compute(200, List.of(), "pidgin");
        assertThat(scorePidgin).isGreaterThan(scoreFr);
    }

    @Test
    void score_isCappedAtOne() {
        double score = scoreEngine.compute(10000, List.of(ctx("PAYDAY", "URGENT")), "camfranglais");
        assertThat(score).isLessThanOrEqualTo(1.0);
    }

    @Test
    void score_isInRange_forAllEventTypes() {
        for (String event : new String[]{"PAYDAY", "FESTIVAL", "TONTINE", "MARKET_DAY", "FUNERAL"}) {
            double score = scoreEngine.compute(250, List.of(ctx(event, "NEUTRAL")), "fr");
            assertThat(score).isBetween(0.0, 1.0);
        }
    }

    @ParameterizedTest(name = "points={0}, event={1}, lang={2} → score in [0,1]")
    @CsvSource({
        "0,   PAYDAY,     fr",
        "100, TONTINE,    camfranglais",
        "250, MARKET_DAY, pidgin",
        "400, FESTIVAL,   fr",
        "500, FUNERAL,    fr",
        "300, PAYDAY,     en"
    })
    void score_isAlwaysNormalized(int points, String event, String lang) {
        double score = scoreEngine.compute(points, List.of(ctx(event, "NEUTRAL")), lang);
        assertThat(score).isBetween(0.0, 1.0);
    }

    @Test
    void marketDay_scoreIsHigherThan_tontine() {
        double tontine   = scoreEngine.compute(200, List.of(ctx("TONTINE",    "NEUTRAL")), "fr");
        double marketDay = scoreEngine.compute(200, List.of(ctx("MARKET_DAY", "NEUTRAL")), "fr");
        assertThat(marketDay).isGreaterThan(tontine);
    }

    @Test
    void ethno_scoreOrder_paydayFestivalMarketTontineFuneral() {
        int pts = 200;
        double payday    = scoreEngine.compute(pts, List.of(ctx("PAYDAY", "URGENT")), "fr");
        double festival  = scoreEngine.compute(pts, List.of(ctx("FESTIVAL", "FESTIVE")), "fr");
        double marketDay = scoreEngine.compute(pts, List.of(ctx("MARKET_DAY", "NEUTRAL")), "fr");
        double tontine   = scoreEngine.compute(pts, List.of(ctx("TONTINE", "NEUTRAL")), "fr");
        double funeral   = scoreEngine.compute(pts, List.of(ctx("FUNERAL", "EMPATHETIC")), "fr");
        assertThat(payday).isGreaterThanOrEqualTo(festival);
        assertThat(festival).isGreaterThan(marketDay);
        assertThat(marketDay).isGreaterThan(tontine);
        assertThat(tontine).isGreaterThan(funeral);
    }

    @Test
    void demographics_areNeutral_whenNaOrUnset() {
        double legacy = scoreEngine.compute(300, List.of(ctx("PAYDAY", "URGENT")), "fr");
        double naNa   = scoreEngine.compute(300, List.of(ctx("PAYDAY", "URGENT")), "fr", Sex.NA, AgeBucket.NA);
        assertThat(naNa).isEqualTo(legacy);
    }

    @Test
    void youngerAgeBucket_yieldsHigherScore_thanOlder() {
        double young = scoreEngine.compute(200, List.of(), "fr", Sex.NA, AgeBucket.AGE_18_25);
        double old   = scoreEngine.compute(200, List.of(), "fr", Sex.NA, AgeBucket.AGE_50_PLUS);
        assertThat(young).isGreaterThan(old);
    }

    @Test
    void providingSex_slightlyIncreasesScore_withoutBiasBetweenHandF() {
        double na = scoreEngine.compute(200, List.of(), "fr", Sex.NA, AgeBucket.NA);
        double h  = scoreEngine.compute(200, List.of(), "fr", Sex.H,  AgeBucket.NA);
        double f  = scoreEngine.compute(200, List.of(), "fr", Sex.F,  AgeBucket.NA);
        assertThat(h).isEqualTo(f, within(1e-9));
        assertThat(h).isGreaterThan(na);
    }

    @Test
    void demographics_neverPushScoreAboveOne() {
        double score = scoreEngine.compute(
                5000, List.of(ctx("PAYDAY", "URGENT")), "camfranglais", Sex.H, AgeBucket.AGE_18_25);
        assertThat(score).isLessThanOrEqualTo(1.0);
    }

    @Test
    void hybrid_alphaZero_equalsRules() {
        props.setBlendAlpha(0.0);
        IncentiveRequest req = baseReq();
        List<CulturalContext> events = List.of(ctx("PAYDAY", "URGENT"));
        PropensityFeatures feats = PropensityFeatures.from(req, events);
        double rules = scoreEngine.compute(500, events, "fr", Sex.NA, AgeBucket.NA);
        HybridScore h = scoreEngine.computeHybrid(500, events, "fr", Sex.NA, AgeBucket.NA, feats);
        assertThat(h.finalScore()).isCloseTo(rules, within(1e-9));
        assertThat(h.blendAlpha()).isEqualTo(0.0);
    }

    @Test
    void hybrid_tontineCotisation_mlLowerThanPayday() {
        props.setBlendAlpha(1.0);
        IncentiveRequest paydayReq = baseReq();
        IncentiveRequest tontineReq = baseReq();
        tontineReq.setTontineMember(true);
        tontineReq.setTontinePhase(TontinePhase.COTISATION);
        tontineReq.setDaysToNextTontine(0);

        List<CulturalContext> paydayEv = List.of(ctx("PAYDAY", "URGENT"));
        List<CulturalContext> tontineEv = List.of(ctx("TONTINE", "NEUTRAL"));

        HybridScore payday = scoreEngine.computeHybrid(
                300, paydayEv, "fr", Sex.NA, AgeBucket.NA, PropensityFeatures.from(paydayReq, paydayEv));
        HybridScore tontine = scoreEngine.computeHybrid(
                300, tontineEv, "fr", Sex.NA, AgeBucket.NA, PropensityFeatures.from(tontineReq, tontineEv));

        assertThat(payday.mlScore()).isGreaterThan(tontine.mlScore());
        assertThat(payday.finalScore()).isGreaterThan(tontine.finalScore());
    }

    private IncentiveRequest baseReq() {
        IncentiveRequest r = new IncentiveRequest();
        r.setUserUuid("550e8400-e29b-41d4-a716-446655440000");
        r.setSourceSector(Sector.RETAIL);
        r.setTargetSector(Sector.RETAIL);
        r.setAvailablePoints(300);
        r.setLanguageCode("fr");
        return r;
    }

    private CulturalContext ctx(String eventType, String tone) {
        CulturalContext c = new CulturalContext();
        c.setEventType(eventType);
        c.setToneVector(tone);
        return c;
    }
}
