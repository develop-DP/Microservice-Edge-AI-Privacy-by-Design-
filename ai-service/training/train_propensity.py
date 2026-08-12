#!/usr/bin/env python3
"""Entraîne logreg (+ XGBoost si dispo) pour la propension SI(t).

Exporte:
  - models/propensity_logreg.json  (Java + Python)
  - models/propensity_xgb.joblib   (si xgboost installé)
  - models/propensity_metrics.json

FEATURE_ORDER est append-only : les interactions socio-démographiques
(sex_female_x_tontine, age_*_x_persona) sont ajoutées en fin de vecteur.
Les anciens exports feedback (vecteur plus court) sont paddés à 0.

Chemin feedback réel (outcomes -> retrain):
  1) backend /api/v1/outcomes collecte OPENED|REDEEMED|IGNORED|OPTED_OUT
  2) GET /api/v1/outcomes/export -> outcomes.jsonl
  3) python train_propensity.py --feedback outcomes.jsonl
"""

from __future__ import annotations

import argparse
import json
import shutil
import sys
from pathlib import Path

_ROOT = Path(__file__).resolve().parent
_AI = _ROOT.parent
_DEFAULT_SYNTH = _ROOT / "dataset" / "propensity_synth.jsonl"
_OUT_DIR = _AI / "models"
_BACKEND_JSON = (
    _AI.parent / "backend-service" / "src" / "main" / "resources" / "propensity_logreg.json"
)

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
    # Interactions socio-démographiques tontine (append-only)
    "sex_female_x_tontine",
    "sex_female_x_mere_famille",
    "age_26_35_x_mere_famille",
    "age_36_50_x_commercant",
    "age_18_25_x_jeune_urbain",
    "cal_back_to_school", "cal_harvest", "cal_ramadan", "cal_diaspora_return",
]


def _load_rows(paths: list[Path]) -> tuple[list[list[float]], list[int]]:
    from generate_propensity_synth import to_vector  # type: ignore

    X: list[list[float]] = []
    y: list[int] = []
    for path in paths:
        if not path.is_file():
            continue
        for line in path.read_text(encoding="utf-8").splitlines():
            line = line.strip()
            if not line:
                continue
            row = json.loads(line)
            # feedback export: features_json + label string
            if "features_json" in row:
                feats = row["features_json"]
                if isinstance(feats, str):
                    feats = json.loads(feats) if feats else {}
                label = row.get("label")
                if label is None:
                    continue
                y_val = 1 if str(label).upper() in ("OPENED", "REDEEMED", "1", "TRUE") else 0
                if "vector" in feats:
                    vec = list(feats["vector"])
                else:
                    # rebuild from sparse map
                    sparse = {
                        "points_norm": feats.get("points_norm", 0.5),
                        "event_type": feats.get("event_type", "DEFAULT"),
                        "language_code": feats.get("language_code", "fr"),
                        "age_bucket": feats.get("age_bucket", "NA"),
                        "sex": feats.get("sex", "NA"),
                        "lifecycle_segment": feats.get("lifecycle_segment"),
                        "recency": feats.get("recency"),
                        "engagement": feats.get("engagement"),
                        "tontine_member": feats.get("tontine_member", False),
                        "tontine_phase": feats.get("tontine_phase"),
                        "days_to_next_tontine": feats.get("days_to_next_tontine"),
                        "tontine_freq": feats.get("tontine_freq"),
                        "persona": feats.get("persona", "NA"),
                        "past_purchases_bucket": feats.get("past_purchases_bucket"),
                        "avg_basket_tier": feats.get("avg_basket_tier"),
                        "time_of_day_bucket": feats.get("time_of_day_bucket"),
                        "reward_type_preference": feats.get("reward_type_preference", "NA"),
                        "availability_window": feats.get("availability_window"),
                        "device_type": feats.get("device_type", "NA"),
                        "days_since_last_redeem": feats.get("days_since_last_redeem"),
                    }
                    vec = to_vector(sparse)
                # Pad append-only dims if feedback export antérieur
                if len(vec) < len(FEATURE_ORDER):
                    vec = list(vec) + [0.0] * (len(FEATURE_ORDER) - len(vec))
                elif len(vec) > len(FEATURE_ORDER):
                    vec = list(vec)[: len(FEATURE_ORDER)]
                X.append([float(v) for v in vec])
                y.append(y_val)
                continue
            vec = row.get("vector") or to_vector(row)
            if len(vec) < len(FEATURE_ORDER):
                vec = list(vec) + [0.0] * (len(FEATURE_ORDER) - len(vec))
            X.append([float(v) for v in vec])
            y.append(int(row.get("label", 0)))
    return X, y


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--synth", type=Path, default=_DEFAULT_SYNTH)
    parser.add_argument("--feedback", type=Path, default=None, help="outcomes.jsonl export")
    parser.add_argument("--out-dir", type=Path, default=_OUT_DIR)
    parser.add_argument("--copy-backend", action="store_true", default=True)
    parser.add_argument("--no-copy-backend", action="store_true")
    args = parser.parse_args()

    if not args.synth.is_file():
        print("Synth manquant — lance: python generate_propensity_synth.py", file=sys.stderr)
        # auto-generate
        from generate_propensity_synth import main as gen_main

        sys.argv = ["generate_propensity_synth.py"]
        gen_main()

    try:
        from sklearn.linear_model import LogisticRegression
        from sklearn.metrics import log_loss, roc_auc_score
        from sklearn.model_selection import train_test_split
    except ImportError as exc:
        raise SystemExit("pip install scikit-learn") from exc

    paths = [args.synth]
    if args.feedback:
        paths.append(args.feedback)
    X, y = _load_rows(paths)
    if len(X) < 50:
        raise SystemExit(f"Trop peu d'exemples: {len(X)}")

    X_train, X_test, y_train, y_test = train_test_split(
        X, y, test_size=0.2, random_state=42, stratify=y
    )

    logreg = LogisticRegression(max_iter=1000, random_state=42)
    logreg.fit(X_train, y_train)
    proba = logreg.predict_proba(X_test)[:, 1]
    metrics = {
        "n_train": len(X_train),
        "n_test": len(X_test),
        "logreg_auc": float(roc_auc_score(y_test, proba)),
        "logreg_logloss": float(log_loss(y_test, proba)),
    }

    args.out_dir.mkdir(parents=True, exist_ok=True)
    payload = {
        "model_id": "logreg-trained-v3",
        "bias": float(logreg.intercept_[0]),
        "feature_order": FEATURE_ORDER,
        "weights": [float(w) for w in logreg.coef_[0]],
    }
    logreg_path = args.out_dir / "propensity_logreg.json"
    logreg_path.write_text(json.dumps(payload, indent=2), encoding="utf-8")

    xgb_ok = False
    try:
        import joblib
        from xgboost import XGBClassifier

        xgb = XGBClassifier(
            n_estimators=80,
            max_depth=4,
            learning_rate=0.1,
            subsample=0.9,
            colsample_bytree=0.9,
            eval_metric="logloss",
            random_state=42,
        )
        xgb.fit(X_train, y_train)
        xproba = xgb.predict_proba(X_test)[:, 1]
        metrics["xgb_auc"] = float(roc_auc_score(y_test, xproba))
        metrics["xgb_logloss"] = float(log_loss(y_test, xproba))
        joblib.dump(xgb, args.out_dir / "propensity_xgb.joblib")
        xgb_ok = True
    except Exception as exc:  # noqa: BLE001
        metrics["xgb_error"] = str(exc)

    (args.out_dir / "propensity_metrics.json").write_text(
        json.dumps(metrics, indent=2), encoding="utf-8"
    )

    if args.copy_backend and not args.no_copy_backend and _BACKEND_JSON.parent.is_dir():
        shutil.copy2(logreg_path, _BACKEND_JSON)
        print(f"Copied → {_BACKEND_JSON}")

    print(f"OK — logreg={logreg_path} xgb={xgb_ok} metrics={metrics}")


if __name__ == "__main__":
    main()
