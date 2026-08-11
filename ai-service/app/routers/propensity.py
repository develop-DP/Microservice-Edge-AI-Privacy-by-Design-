"""Endpoints propension SI(t) — logreg / XGBoost."""

from __future__ import annotations

from typing import Any

from fastapi import APIRouter
from pydantic import BaseModel, Field

from app.services import propensity as propensity_svc

router = APIRouter(prefix="/propensity", tags=["propensity"])


class PropensityScoreRequest(BaseModel):
    points_norm: float | None = None
    event_type: str | None = None
    language_code: str | None = None
    age_bucket: str | None = None
    sex: str | None = None
    lifecycle_segment: str | None = None
    recency: str | None = None
    engagement: str | None = None
    tontine_member: bool | None = None
    tontine_phase: str | None = None
    days_to_next_tontine: int | None = None
    tontine_freq: str | None = None
    departement: str | None = None
    vector: list[float] | None = None

    model_config = {"extra": "allow"}


class PropensityScoreResponse(BaseModel):
    score: float = Field(ge=0.0, le=1.0)
    model: str
    version: str = "1"
    tontine_probability: float | None = Field(default=None, ge=0.0, le=1.0)


@router.post("/score", response_model=PropensityScoreResponse)
def score(body: PropensityScoreRequest) -> PropensityScoreResponse:
    payload: dict[str, Any] = body.model_dump(exclude_none=False)
    result = propensity_svc.score(payload)
    return PropensityScoreResponse(**result)


@router.get("/health")
def health() -> dict:
    return propensity_svc.health()
