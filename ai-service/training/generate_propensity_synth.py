#!/usr/bin/env python3
"""Génère un dataset synthétique ethno pour entraîner la propension SI(t)."""

from __future__ import annotations

import argparse
import json
import random
from pathlib import Path

_EVENTS = [
    "PAYDAY", "FESTIVAL", "MARKET_DAY", "TONTINE", "FUNERAL", "DEFAULT",
    "BACK_TO_SCHOOL", "HARVEST", "RAMADAN", "DIASPORA_RETURN",
]
_KNOWN_CAL = {
    "PAYDAY", "FESTIVAL", "MARKET_DAY", "TONTINE", "FUNERAL",
    "BACK_TO_SCHOOL", "HARVEST", "RAMADAN", "DIASPORA_RETURN",
}
_LANGS = ["fr", "en", "camfranglais", "pidgin"]
_AGES = ["AGE_18_25", "AGE_26_35", "AGE_36_50", "AGE_50_PLUS", "NA"]
_SEX = ["H", "F", "NA"]
_SEGS = ["NEW", "REGULAR", "VIP", "AT_RISK", "DORMANT", None]
_REC = ["RECENT", "LAPSED", None]
_ENG = ["HIGH_OPENER", "LOW_OPENER", None]
_PHASES = ["COTISATION", "NEUTRE", "POST_PAYOUT", None]
_FREQS = ["HEBDO", "MENSUEL", None]
_PERSONAS = ["JEUNE_URBAIN", "MERE_FAMILLE", "COMMERCANT", "SALARIE", "NA"]
_PURCH = ["NONE", "LOW_1_3", "MID_4_10", "HIGH_11_PLUS", None]
_BASKET = ["LOW", "MEDIUM", "HIGH", None]
_TOD = ["MORNING", "AFTERNOON", "EVENING", "NIGHT", None]
_REWARD = ["DISCOUNT", "CASHBACK", "POINTS", "VOUCHER", "NA"]
_AVAIL = ["ANY", "BUSINESS_HOURS", "EVENING_ONLY", None]
_DEVICE = ["FEATURE_PHONE", "SMARTPHONE", "NA"]

FEATURE_ORDER = [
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
    "sex_female_x_tontine",
    "sex_female_x_mere_famille",
    "age_26_35_x_mere_famille",
    "age_36_50_x_commercant",
    "age_18_25_x_jeune_urbain",
    "cal_back_to_school", "cal_harvest", "cal_ramadan", "cal_diaspora_return",
]


def to_vector(row: dict) -> list[float]:
    ev = row.get("event_type") or "DEFAULT"
    lang = row.get("language_code") or "fr"
    age = row.get("age_bucket") or "NA"
    sex = row.get("sex") or "NA"
    seg = row.get("lifecycle_segment")
    rec = row.get("recency")
    eng = row.get("engagement")
    member = bool(row.get("tontine_member"))
    phase = row.get("tontine_phase")
    days = row.get("days_to_next_tontine")
    freq = row.get("tontine_freq")
    persona = row.get("persona") or "NA"
    purch = row.get("past_purchases_bucket")
    basket = row.get("avg_basket_tier")
    tod = row.get("time_of_day_bucket")
    reward = row.get("reward_type_preference") or "NA"
    avail = row.get("availability_window")
    device = row.get("device_type") or "NA"
    redeem = row.get("days_since_last_redeem")
    female = sex == "F"
    mere = persona == "MERE_FAMILLE"
    commercant = persona == "COMMERCANT"
    jeune = persona == "JEUNE_URBAIN"
    return [
        float(row.get("points_norm", 0.5)),
        1.0 if ev == "PAYDAY" else 0.0,
        1.0 if ev == "FESTIVAL" else 0.0,
        1.0 if ev == "MARKET_DAY" else 0.0,
        1.0 if ev == "TONTINE" else 0.0,
        1.0 if ev == "FUNERAL" else 0.0,
        1.0 if ev not in _KNOWN_CAL else 0.0,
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
        1.0 if ev == "BACK_TO_SCHOOL" else 0.0,
        1.0 if ev == "HARVEST" else 0.0,
        1.0 if ev == "RAMADAN" else 0.0,
        1.0 if ev == "DIASPORA_RETURN" else 0.0,
    ]


def ethno_label_prob(row: dict, rng: random.Random) -> float:
    """Probabilité d'engagement positive alignée ethno, liquidité et biais psychologiques."""
    p = 0.35 + 0.45 * float(row.get("points_norm", 0.5))
    ev = row.get("event_type")
    
    # Biais du présent / Liquidity stress
    if ev == "PAYDAY":
        p += 0.35 # High liquidity -> present bias (dépenses élevées)
    elif ev == "FESTIVAL":
        p += 0.30
    elif ev == "DIASPORA_RETURN":
        p += 0.28  # transferts / retrouvailles
    elif ev == "HARVEST":
        p += 0.22  # revenus agricoles
    elif ev == "BACK_TO_SCHOOL":
        p += 0.08  # achats ciblés mais liquidité contrainte
    elif ev == "RAMADAN":
        p += 0.05  # consommation soirée, ton discret
    elif ev == "MARKET_DAY":
        p += 0.12 # Tentation jours de marché
    elif ev == "TONTINE":
        p -= 0.15 # Scarcity juste avant tontine

    elif ev == "FUNERAL":
        p -= 0.40
    if row.get("tontine_phase") == "COTISATION":
        p -= 0.25
    if row.get("tontine_phase") == "POST_PAYOUT":
        p += 0.20
    if row.get("engagement") == "HIGH_OPENER":
        p += 0.15
    if row.get("recency") == "LAPSED":
        p -= 0.12
    if row.get("lifecycle_segment") == "AT_RISK":
        p -= 0.10
    if row.get("lifecycle_segment") == "VIP":
        p += 0.10
    days = row.get("days_to_next_tontine")
    if days is not None and int(days) <= 1 and row.get("tontine_member"):
        p -= 0.15
    if row.get("past_purchases_bucket") == "HIGH_11_PLUS":
        p += 0.08
    if row.get("past_purchases_bucket") == "NONE":
        p -= 0.05
    if row.get("device_type") == "FEATURE_PHONE":
        p -= 0.03
    redeem = row.get("days_since_last_redeem")
    if redeem is not None and int(redeem) > 180:
        p -= 0.08
    # Interactions socio-démographiques (alignées FEATURE_ORDER append-only)
    if row.get("sex") == "F" and row.get("persona") == "MERE_FAMILLE":
        p += 0.06
    if row.get("sex") == "F" and row.get("tontine_member"):
        p += 0.04
    if row.get("age_bucket") == "AGE_26_35" and row.get("persona") == "MERE_FAMILLE":
        p += 0.04
    p = min(0.95, max(0.05, p))
    return p


def sample_row(rng: random.Random) -> dict:
    member = rng.random() < 0.45
    redeem_known = rng.random() < 0.7
    row = {
        "points_norm": round(rng.random(), 3),
        "event_type": rng.choice(_EVENTS),
        "language_code": rng.choice(_LANGS),
        "age_bucket": rng.choice(_AGES),
        "sex": rng.choice(_SEX),
        "lifecycle_segment": rng.choice(_SEGS),
        "recency": rng.choice(_REC),
        "engagement": rng.choice(_ENG),
        "tontine_member": member,
        "tontine_phase": rng.choice(_PHASES) if member else None,
        "days_to_next_tontine": rng.randint(0, 14) if member else None,
        "tontine_freq": rng.choice(_FREQS) if member else None,
        "persona": rng.choice(_PERSONAS),
        "past_purchases_bucket": rng.choice(_PURCH),
        "num_past_purchases_30d": rng.randint(0, 15),
        "avg_basket_tier": rng.choice(_BASKET),
        "time_of_day_bucket": rng.choice(_TOD),
        "reward_type_preference": rng.choice(_REWARD),
        "availability_window": rng.choice(_AVAIL),
        "device_type": rng.choice(_DEVICE),
        "days_since_last_redeem": rng.randint(0, 365) if redeem_known else None,
    }
    prob = ethno_label_prob(row, rng)
    label = 1 if rng.random() < prob else 0
    row["label"] = label
    row["vector"] = to_vector(row)
    return row


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--n", type=int, default=4000)
    parser.add_argument("--seed", type=int, default=42)
    parser.add_argument(
        "--out",
        type=Path,
        default=Path(__file__).resolve().parent / "dataset" / "propensity_synth.jsonl",
    )
    args = parser.parse_args()
    rng = random.Random(args.seed)
    args.out.parent.mkdir(parents=True, exist_ok=True)
    with args.out.open("w", encoding="utf-8") as f:
        for _ in range(args.n):
            f.write(json.dumps(sample_row(rng), ensure_ascii=False) + "\n")
    print(f"OK — {args.n} rows → {args.out}")


if __name__ == "__main__":
    main()
