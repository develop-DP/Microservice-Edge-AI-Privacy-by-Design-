package com.loyaltyswitch.edgeAI.service;

import com.loyaltyswitch.edgeAI.domain.model.AgeBucket;
import com.loyaltyswitch.edgeAI.domain.model.CulturalContext;
import com.loyaltyswitch.edgeAI.domain.model.Sex;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.within;

class ScoreEngineTest {

    private ScoreEngine scoreEngine;

    @BeforeEach
    void setUp() {
        scoreEngine = new ScoreEngine();
    }

    @Test
    void score_isZero_whenNoPointsAndNoEvent() {
        assertThat(scoreEngine.compute(0, List.of(), "fr")).isEqualTo(0.0);
    }

    @Test
    void score_isMaximum_onPaydayWithHighPoints() {
        // SI(t) = 1.0 quand points max + PAYDAY
        assertThat(scoreEngine.compute(500, List.of(ctx("PAYDAY", "URGENT")), "fr")).isEqualTo(1.0);
    }

    @Test
    void score_isVeryLow_duringFuneral() {
        // Pilier D CDC : période de deuil → score très bas (respect des aînés)
        double score = scoreEngine.compute(300, List.of(ctx("FUNERAL", "EMPATHETIC")), "fr");
        assertThat(score).isLessThan(0.35);
    }

    @Test
    void linguisticBoost_appliedForCamfranglais() {
        // Pilier D CDC : boost ×1.1 pour Camfranglais
        double scoreFr   = scoreEngine.compute(200, List.of(), "fr");
        double scoreCamf = scoreEngine.compute(200, List.of(), "camfranglais");
        assertThat(scoreCamf).isGreaterThan(scoreFr);
        assertThat(scoreCamf / scoreFr).isCloseTo(1.1, org.assertj.core.data.Offset.offset(0.01));
    }

    @Test
    void linguisticBoost_appliedForPidgin() {
        // Pilier D CDC : boost ×1.1 pour Pidgin également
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
        // Pilier C CDC : score toujours dans [0, 1] pour tous les événements
        for (String event : new String[]{"PAYDAY", "TONTINE", "MARKET_DAY", "FUNERAL"}) {
            double score = scoreEngine.compute(250, List.of(ctx(event, "NEUTRAL")), "fr");
            assertThat(score).isBetween(0.0, 1.0);
        }
    }

    @ParameterizedTest(name = "points={0}, event={1}, lang={2} → score in [0,1]")
    @CsvSource({
        "0,   PAYDAY,     fr",
        "100, TONTINE,    camfranglais",
        "250, MARKET_DAY, pidgin",
        "500, FUNERAL,    fr",
        "300, PAYDAY,     en"
    })
    void score_isAlwaysNormalized(int points, String event, String lang) {
        // Pilier C CDC : formule SI(t) normalisée ∈ [0,1] pour toutes combinaisons
        double score = scoreEngine.compute(points, List.of(ctx(event, "NEUTRAL")), lang);
        assertThat(score).isBetween(0.0, 1.0);
    }

    @Test
    void tontine_scoreIsHigherThan_marketDay() {
        // Pilier D CDC : tontine = liquidité plus élevée que jour de marché
        double tontine   = scoreEngine.compute(200, List.of(ctx("TONTINE",    "FESTIVE")), "fr");
        double marketDay = scoreEngine.compute(200, List.of(ctx("MARKET_DAY", "NEUTRAL")), "fr");
        assertThat(tontine).isGreaterThan(marketDay);
    }

    // ── Buckets démographiques (sexe / âge) — Zero-PII ────────────────────────

    @Test
    void demographics_areNeutral_whenNaOrUnset() {
        // La surcharge sans démographie == 5-arg avec NA/NA (rétro-compatibilité stricte).
        double legacy = scoreEngine.compute(300, List.of(ctx("PAYDAY", "URGENT")), "fr");
        double naNa   = scoreEngine.compute(300, List.of(ctx("PAYDAY", "URGENT")), "fr", Sex.NA, AgeBucket.NA);
        assertThat(naNa).isEqualTo(legacy);
    }

    @Test
    void youngerAgeBucket_yieldsHigherScore_thanOlder() {
        // Propension au changement plus forte chez les jeunes tranches.
        double young = scoreEngine.compute(200, List.of(), "fr", Sex.NA, AgeBucket.AGE_18_25);
        double old   = scoreEngine.compute(200, List.of(), "fr", Sex.NA, AgeBucket.AGE_50_PLUS);
        assertThat(young).isGreaterThan(old);
    }

    @Test
    void providingSex_slightlyIncreasesScore_withoutBiasBetweenHandF() {
        // H et F strictement identiques (aucun biais), tous deux ≥ NA.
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

    private CulturalContext ctx(String eventType, String tone) {
        CulturalContext c = new CulturalContext();
        c.setEventType(eventType);
        c.setToneVector(tone);
        return c;
    }
}
