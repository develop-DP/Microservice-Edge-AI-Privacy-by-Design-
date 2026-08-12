package com.loyaltyswitch.edgeAI.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.loyaltyswitch.edgeAI.config.PropensityProperties;
import com.loyaltyswitch.edgeAI.domain.model.AgeBucket;
import com.loyaltyswitch.edgeAI.domain.model.CulturalContext;
import com.loyaltyswitch.edgeAI.domain.model.LifecycleSegment;
import com.loyaltyswitch.edgeAI.domain.model.Persona;
import com.loyaltyswitch.edgeAI.domain.model.Sector;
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
        // 0 points + calendrier/liquidité défaut 0.5 → 0.2*0 + 0.4*0.5 + 0.4*0.5 = 0.4
        // (poids w_P=0.2 / w_C=0.4 / w_Lq=0.4 depuis les mécanismes psychologiques)
        assertThat(scoreEngine.compute(0, List.of(), "fr")).isEqualTo(0.4);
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
        for (String event : new String[]{
                "PAYDAY", "FESTIVAL", "TONTINE", "MARKET_DAY", "FUNERAL",
                "BACK_TO_SCHOOL", "HARVEST", "RAMADAN", "DIASPORA_RETURN", "NORMAL"
        }) {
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
    void predictTontineAffinity_higherForMereFamilleFemale() {
        double mere = scoreEngine.predictTontineAffinity(Sex.F, AgeBucket.AGE_26_35, Persona.MERE_FAMILLE);
        double jeune = scoreEngine.predictTontineAffinity(Sex.H, AgeBucket.AGE_18_25, Persona.JEUNE_URBAIN);
        assertThat(mere).isGreaterThan(jeune);
        assertThat(mere).isBetween(0.0, 1.0);
    }

    @Test
    void tontineFallback_modulatesScore_whenMemberUnknown() {
        double unknownHigh = scoreEngine.compute(
                200, List.of(), "fr", Sex.F, AgeBucket.AGE_26_35, Persona.MERE_FAMILLE, null);
        double unknownLow = scoreEngine.compute(
                200, List.of(), "fr", Sex.NA, AgeBucket.NA, Persona.NA, null);
        double nonMember = scoreEngine.compute(
                200, List.of(), "fr", Sex.F, AgeBucket.AGE_26_35, Persona.MERE_FAMILLE, false);
        assertThat(unknownHigh).isGreaterThan(unknownLow);
        assertThat(unknownHigh).isGreaterThan(nonMember);
    }

    @Test
    void tontineMember_alsoModulatesScore() {
        double member = scoreEngine.compute(
                200, List.of(), "fr", Sex.F, AgeBucket.AGE_26_35, Persona.MERE_FAMILLE, true);
        double nonMember = scoreEngine.compute(
                200, List.of(), "fr", Sex.F, AgeBucket.AGE_26_35, Persona.MERE_FAMILLE, false);
        assertThat(member).isGreaterThan(nonMember);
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

    @Test
    void multiEvent_paydayPlusTontine_usesBalancedCalendar() {
        double paydayOnly = scoreEngine.compute(200, List.of(ctx("PAYDAY", "URGENT")), "fr");
        double tontineOnly = scoreEngine.compute(200, List.of(ctx("TONTINE", "NEUTRAL")), "fr");
        double both = scoreEngine.compute(200,
                List.of(ctx("PAYDAY", "URGENT"), ctx("TONTINE", "NEUTRAL")), "fr");
        assertThat(both).isLessThan(paydayOnly);
        assertThat(both).isGreaterThan(tontineOnly);
    }

    @Test
    void lifecycleDormant_boostsScore_overRegular() {
        double dormant = scoreEngine.compute(200, List.of(), "fr", Sex.NA, AgeBucket.NA, Persona.NA, null,
                LifecycleSegment.DORMANT, null);
        double regular = scoreEngine.compute(200, List.of(), "fr", Sex.NA, AgeBucket.NA, Persona.NA, null,
                LifecycleSegment.REGULAR, null);
        assertThat(dormant).isGreaterThan(regular);
    }

    @Test
    void redeemUrgency_boostsInactiveClientsWithBalance() {
        double urgent = scoreEngine.compute(200, List.of(), "fr", Sex.NA, AgeBucket.NA, Persona.NA, null,
                null, 300);
        double fresh = scoreEngine.compute(200, List.of(), "fr", Sex.NA, AgeBucket.NA, Persona.NA, null,
                null, 10);
        assertThat(urgent).isGreaterThan(fresh);
    }

    @Test
    void crossSector_boostsSlightly() {
        double same = scoreEngine.compute(200, List.of(), "fr", Sex.NA, AgeBucket.NA, Persona.NA, null,
                null, null, Sector.RETAIL, Sector.RETAIL);
        double cross = scoreEngine.compute(200, List.of(), "fr", Sex.NA, AgeBucket.NA, Persona.NA, null,
                null, null, Sector.BANKING, Sector.HEALTH);
        assertThat(cross).isGreaterThan(same);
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

    @Test
    void ethnoCalendarEvents_haveDedicatedScores() {
        // Rentrée scolaire : forte activité d'achat mais liquidité ménage contrainte
        assertThat(scoreEngine.computeCalendarFactor(List.of(ctx("BACK_TO_SCHOOL", "PRACTICAL")))).isEqualTo(0.85);
        assertThat(scoreEngine.computeLiquidityFactor(List.of(ctx("BACK_TO_SCHOOL", "PRACTICAL")))).isEqualTo(0.35);
        // Récolte : revenus agricoles entrants
        assertThat(scoreEngine.computeLiquidityFactor(List.of(ctx("HARVEST", "FESTIVE")))).isEqualTo(0.8);
        // Retour diaspora : transferts, liquidité élevée
        assertThat(scoreEngine.computeCalendarFactor(List.of(ctx("DIASPORA_RETURN", "FESTIVE")))).isEqualTo(0.85);
        assertThat(scoreEngine.computeLiquidityFactor(List.of(ctx("DIASPORA_RETURN", "FESTIVE")))).isEqualTo(0.9);
        // Ramadan : achats du soir, liquidité modérée
        assertThat(scoreEngine.computeCalendarFactor(List.of(ctx("RAMADAN", "RESPECTFUL")))).isEqualTo(0.8);
        assertThat(scoreEngine.computeLiquidityFactor(List.of(ctx("RAMADAN", "RESPECTFUL")))).isEqualTo(0.55);
        // NORMAL reste neutre
        assertThat(scoreEngine.computeCalendarFactor(List.of(ctx("NORMAL", "NEUTRAL")))).isEqualTo(0.5);
    }

    @Test
    void backToSchool_scoresLowerThanPayday_dueToBudgetPressure() {
        double payday = scoreEngine.compute(200, List.of(ctx("PAYDAY", "URGENT")), "fr");
        double rentree = scoreEngine.compute(200, List.of(ctx("BACK_TO_SCHOOL", "PRACTICAL")), "fr");
        assertThat(rentree).isLessThan(payday);
    }

    @Test
    void blendLiquiditySelfReport_nullKeepsEventFactor() {
        assertThat(ScoreEngine.blendLiquiditySelfReport(0.7, null)).isEqualTo(0.7);
    }

    @Test
    void blendLiquiditySelfReport_mapsScaleAndBlends() {
        // 1 → 0.15, blend 0.6*1.0 + 0.4*0.15 = 0.66
        assertThat(ScoreEngine.blendLiquiditySelfReport(1.0, 1)).isCloseTo(0.66, within(1e-9));
        // 5 → 0.95, blend 0.6*0.2 + 0.4*0.95 = 0.5
        assertThat(ScoreEngine.blendLiquiditySelfReport(0.2, 5)).isCloseTo(0.5, within(1e-9));
    }

    @Test
    void compute_raisesScore_whenSelfReportHighDuringStressEvent() {
        double without = scoreEngine.compute(200, List.of(ctx("FUNERAL", "EMPATHETIC")), "fr",
                Sex.NA, AgeBucket.NA, Persona.NA, null, null, null, null, null, null);
        double withEase = scoreEngine.compute(200, List.of(ctx("FUNERAL", "EMPATHETIC")), "fr",
                Sex.NA, AgeBucket.NA, Persona.NA, null, null, null, null, null, 5);
        assertThat(withEase).isGreaterThan(without);
    }

    private CulturalContext ctx(String eventType, String tone) {
        CulturalContext c = new CulturalContext();
        c.setEventType(eventType);
        c.setToneVector(tone);
        return c;
    }
}
