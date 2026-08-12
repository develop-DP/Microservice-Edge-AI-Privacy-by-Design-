"""Service de propension : logreg JSON embarqué, XGBoost joblib si présent."""

from __future__ import annotations

import json
import logging
import math
from pathlib import Path

from app.config import settings

logger = logging.getLogger(__name__)

_FEATURE_ORDER = [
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
    "persona_jeune_urbain", "persona_mere_famille", "persona_commercant", "persona_salarie",
    "purch_none", "purch_low", "purch_mid", "purch_high",
    "basket_low", "basket_med", "basket_high",
    "tod_morning", "tod_afternoon", "tod_evening", "tod_night",
    "reward_discount", "reward_cashback", "reward_points", "reward_voucher",
    "avail_any", "avail_business", "avail_evening",
    "device_feature", "device_smart",
    "days_since_redeem_norm",
    # Interactions socio-démographiques (append-only)
    "sex_female_x_tontine",
    "sex_female_x_mere_famille",
    "age_26_35_x_mere_famille",
    "age_36_50_x_commercant",
    "age_18_25_x_jeune_urbain",
]

_logreg: dict | None = None
_xgb = None
_xgb_tried = False


def _models_dir() -> Path:
    return Path(__file__).resolve().parent.parent.parent / "models"


def _load_logreg() -> dict:
    global _logreg
    if _logreg is not None:
        return _logreg
    path = _models_dir() / "propensity_logreg.json"
    if not path.is_file():
        # fallback classpath-equivalent copy next to cultural lexicon
        alt = Path(settings.lexicon_path).resolve().parent.parent / "models" / "propensity_logreg.json"
        path = alt if alt.is_file() else path
    if not path.is_file():
        logger.warning("propensity_logreg.json missing at %s", path)
        _logreg = {"model_id": "unavailable", "bias": 0.0, "weights": []}
        return _logreg
    _logreg = json.loads(path.read_text(encoding="utf-8"))
    return _logreg


def _load_xgb():
    global _xgb, _xgb_tried
    if _xgb_tried:
        return _xgb
    _xgb_tried = True
    path = _models_dir() / "propensity_xgb.joblib"
    if not path.is_file():
        return None
    try:
        import joblib

        _xgb = joblib.load(path)
        logger.info("XGBoost propensity loaded: %s", path)
    except Exception as exc:  # noqa: BLE001
        logger.warning("XGBoost load failed: %s", exc)
        _xgb = None
    return _xgb


def features_to_vector(payload: dict) -> list[float]:
    raw_vec = payload.get("vector")
    if isinstance(raw_vec, list):
        vec = [float(v) for v in raw_vec]
        if len(vec) == len(_FEATURE_ORDER):
            return vec
        # Rétrocompat : anciens vecteurs → pad 0 sur dims append-only
        if len(vec) < len(_FEATURE_ORDER):
            return vec + [0.0] * (len(_FEATURE_ORDER) - len(vec))
        return vec[: len(_FEATURE_ORDER)]

    ev = str(payload.get("event_type") or "DEFAULT").upper()
    lang = str(payload.get("language_code") or "fr").lower()
    age = str(payload.get("age_bucket") or "NA")
    sex = str(payload.get("sex") or "NA")
    seg = payload.get("lifecycle_segment")
    rec = payload.get("recency")
    eng = payload.get("engagement")
    member = bool(payload.get("tontine_member"))
    phase = payload.get("tontine_phase")
    days = payload.get("days_to_next_tontine")
    freq = payload.get("tontine_freq")
    points = float(payload.get("points_norm") or 0.5)
    persona = str(payload.get("persona") or "NA")
    purch = payload.get("past_purchases_bucket")
    basket = payload.get("avg_basket_tier")
    tod = payload.get("time_of_day_bucket")
    reward = str(payload.get("reward_type_preference") or "NA")
    avail = payload.get("availability_window")
    device = str(payload.get("device_type") or "NA")
    redeem = payload.get("days_since_last_redeem")
    female = sex == "F"
    mere = persona == "MERE_FAMILLE"
    commercant = persona == "COMMERCANT"
    jeune = persona == "JEUNE_URBAIN"
    return [
        points,
        1.0 if ev == "PAYDAY" else 0.0,
        1.0 if ev == "FESTIVAL" else 0.0,
        1.0 if ev == "MARKET_DAY" else 0.0,
        1.0 if ev == "TONTINE" else 0.0,
        1.0 if ev == "FUNERAL" else 0.0,
        1.0 if ev not in ("PAYDAY", "FESTIVAL", "MARKET_DAY", "TONTINE", "FUNERAL") else 0.0,
        1.0 if lang in ("camfranglais", "pidgin") else 0.0,
        1.0 if age == "AGE_18_25" else 0.0,
        1.0 if age == "AGE_26_35" else 0.0,
        1.0 if age == "AGE_36_50" else 0.0,
        1.0 if age == "AGE_50_PLUS" else 0.0,
        1.0 if sex != "NA" else 0.0,
        1.0 if seg == "NEW" else 0.0,
        1.0 if seg == "REGULAR" else 0.0,
        1.0 if seg == "VIP" else 0.0,
        1.0 if seg == "AT_RISK" else 0.0,
        1.0 if seg == "DORMANT" else 0.0,
        1.0 if rec == "LAPSED" else 0.0,
        1.0 if eng == "HIGH_OPENER" else 0.0,
        1.0 if member else 0.0,
        1.0 if phase == "COTISATION" else 0.0,
        1.0 if phase == "POST_PAYOUT" else 0.0,
        0.5 if days is None else min(1.0, max(0.0, float(days) / 14.0)),
        1.0 if freq == "HEBDO" else 0.0,
        1.0 if persona == "JEUNE_URBAIN" else 0.0,
        1.0 if persona == "MERE_FAMILLE" else 0.0,
        1.0 if persona == "COMMERCANT" else 0.0,
        1.0 if persona == "SALARIE" else 0.0,
        1.0 if purch == "NONE" else 0.0,
        1.0 if purch == "LOW_1_3" else 0.0,
        1.0 if purch == "MID_4_10" else 0.0,
        1.0 if purch == "HIGH_11_PLUS" else 0.0,
        1.0 if basket == "LOW" else 0.0,
        1.0 if basket == "MEDIUM" else 0.0,
        1.0 if basket == "HIGH" else 0.0,
        1.0 if tod == "MORNING" else 0.0,
        1.0 if tod == "AFTERNOON" else 0.0,
        1.0 if tod == "EVENING" else 0.0,
        1.0 if tod == "NIGHT" else 0.0,
        1.0 if reward == "DISCOUNT" else 0.0,
        1.0 if reward == "CASHBACK" else 0.0,
        1.0 if reward == "POINTS" else 0.0,
        1.0 if reward == "VOUCHER" else 0.0,
        1.0 if avail == "ANY" else 0.0,
        1.0 if avail == "BUSINESS_HOURS" else 0.0,
        1.0 if avail == "EVENING_ONLY" else 0.0,
        1.0 if device == "FEATURE_PHONE" else 0.0,
        1.0 if device == "SMARTPHONE" else 0.0,
        0.5 if redeem is None else min(1.0, max(0.0, float(redeem) / 365.0)),
        1.0 if female and member else 0.0,
        1.0 if female and mere else 0.0,
        1.0 if age == "AGE_26_35" and mere else 0.0,
        1.0 if age == "AGE_36_50" and commercant else 0.0,
        1.0 if age == "AGE_18_25" and jeune else 0.0,
    ]


def _sigmoid(z: float) -> float:
    if z >= 30:
        return 1.0
    if z <= -30:
        return 0.0
    return 1.0 / (1.0 + math.exp(-z))


def score(payload: dict) -> dict:
    vec = features_to_vector(payload)
    tontine_p = predict_tontine_probability(payload)
    xgb = _load_xgb()
    if xgb is not None:
        try:
            import numpy as np

            # XGB entraîné sur N dims : pad/truncate pour rétrocompat
            expected = int(getattr(xgb, "n_features_in_", len(vec)))
            x_in = vec[:expected] if len(vec) >= expected else vec + [0.0] * (expected - len(vec))
            proba = float(xgb.predict_proba(np.array([x_in]))[0][1])
            return {
                "score": max(0.0, min(1.0, proba)),
                "model": "xgb-v1",
                "version": "1",
                "tontine_probability": tontine_p,
            }
        except Exception as exc:  # noqa: BLE001
            logger.warning("XGB score failed, fallback logreg: %s", exc)

    model = _load_logreg()
    weights = model.get("weights") or []
    bias = float(model.get("bias") or 0.0)
    if not weights:
        return {
            "score": 0.5,
            "model": "unavailable",
            "version": "0",
            "tontine_probability": tontine_p,
        }
    z = bias
    for i, w in enumerate(weights):
        if i >= len(vec):
            break
        z += float(w) * vec[i]
    return {
        "score": _sigmoid(z),
        "model": model.get("model_id") or "logreg-v1",
        "version": "1",
        "tontine_probability": tontine_p,
    }


def predict_tontine_probability(payload: dict) -> float:
    """Inférence socio-démographique Zero-PII de la propension tontine."""
    if payload.get("tontine_member") is True:
        return 0.9

    z = -0.8  # prior de base
    sex = str(payload.get("sex") or "NA").upper()
    age = str(payload.get("age_bucket") or "NA").upper()
    persona = str(payload.get("persona") or "NA").upper()
    freq = str(payload.get("tontine_freq") or "NA").upper()
    departement = str(payload.get("departement") or "NA").upper()

    if sex == "F":
        z += 0.45
    elif sex == "H":
        z += 0.15

    if persona == "MERE_FAMILLE":
        z += 0.5
    elif persona == "COMMERCANT":
        z += 0.4
    elif persona == "SALARIE":
        z += 0.2

    if age in ("AGE_26_35", "AGE_36_50"):
        z += 0.35
    elif age == "AGE_18_25":
        z += 0.15

    if freq in ("HEBDO", "MENSUEL"):
        z += 0.3

    # Boost fort pour les départements à forte tradition tontinière (Ouest / Littoral / Nord-Ouest)
    if departement in ("OUEST", "LITTORAL", "WOURI", "MIFI", "NOUN", "HAUTS-PLATEAUX", "NDÉ", "MENOUA", "BAMBOUTOS", "MEZAM", "BUI"):
        z += 0.25
    elif departement != "NA":
        # Boost léger pour les autres départements connus
        z += 0.1

    return round(_sigmoid(z), 3)


def health() -> dict:
    model = _load_logreg()
    xgb = _load_xgb()
    return {
        "logreg": bool(model.get("weights")),
        "model_id": model.get("model_id"),
        "xgboost": xgb is not None,
    }

