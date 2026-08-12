"""Tests propension logreg / endpoint."""

from __future__ import annotations

from fastapi.testclient import TestClient

from app.main import app
from app.services import propensity as propensity_svc


def test_propensity_health():
    h = propensity_svc.health()
    assert h["logreg"] is True


def test_propensity_score_payday_higher_than_tontine_cotisation():
    payday = propensity_svc.score(
        {
            "points_norm": 0.6,
            "event_type": "PAYDAY",
            "language_code": "fr",
            "tontine_member": False,
        }
    )
    tontine = propensity_svc.score(
        {
            "points_norm": 0.6,
            "event_type": "TONTINE",
            "language_code": "fr",
            "tontine_member": True,
            "tontine_phase": "COTISATION",
            "days_to_next_tontine": 0,
        }
    )
    assert 0.0 <= payday["score"] <= 1.0
    assert 0.0 <= tontine["score"] <= 1.0
    assert payday["score"] > tontine["score"]


def test_propensity_api_score():
    client = TestClient(app)
    resp = client.post(
        "/propensity/score",
        json={"points_norm": 0.8, "event_type": "FESTIVAL", "language_code": "camfranglais"},
    )
    assert resp.status_code == 200
    data = resp.json()
    assert "score" in data
    assert data["score"] >= 0.0


def test_propensity_vector_dims_include_pbd():
    vec = propensity_svc.features_to_vector(
        {
            "points_norm": 0.5,
            "event_type": "DEFAULT",
            "persona": "COMMERCANT",
            "past_purchases_bucket": "MID_4_10",
            "device_type": "SMARTPHONE",
            "days_since_last_redeem": 10,
        }
    )
    assert len(vec) == 55
    assert vec[27] == 1.0  # persona_commercant (index after base 25 + 2)
    assert 0.0 <= vec[-1] <= 1.0


def test_propensity_interaction_dims_append_only():
    vec = propensity_svc.features_to_vector(
        {
            "points_norm": 0.5,
            "sex": "F",
            "age_bucket": "AGE_26_35",
            "persona": "MERE_FAMILLE",
            "tontine_member": True,
        }
    )
    assert len(vec) == 55
    assert vec[50] == 1.0  # sex_female_x_tontine
    assert vec[51] == 1.0  # sex_female_x_mere_famille
    assert vec[52] == 1.0  # age_26_35_x_mere_famille


def test_propensity_pads_legacy_vector():
    legacy = [0.5] + [0.0] * 49
    vec = propensity_svc.features_to_vector({"vector": legacy})
    assert len(vec) == 55
    assert vec[-5:] == [0.0, 0.0, 0.0, 0.0, 0.0]


def test_predict_tontine_probability_mere_famille_high():
    high = propensity_svc.predict_tontine_probability(
        {"sex": "F", "age_bucket": "AGE_26_35", "persona": "MERE_FAMILLE"}
    )
    low = propensity_svc.predict_tontine_probability(
        {"sex": "NA", "age_bucket": "NA", "persona": "NA"}
    )
    assert high > low
    assert 0.0 <= high <= 1.0


def test_score_includes_tontine_probability():
    result = propensity_svc.score({"points_norm": 0.5, "event_type": "PAYDAY", "sex": "F"})
    assert "tontine_probability" in result
    assert 0.0 <= result["tontine_probability"] <= 1.0
