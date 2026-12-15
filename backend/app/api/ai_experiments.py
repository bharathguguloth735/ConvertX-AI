"""
ConvertXAI — Model Versioning & A/B Testing Management API
"""

from typing import Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from app.security.rate_limiter import standard_rate_limiter
from app.services.ai.ab_testing import ai_experiment_manager

router = APIRouter(prefix="/experiments", tags=["AI Model Versioning & A/B Testing"])


class CreateExperimentRequest(BaseModel):
    experiment_id: str = Field(..., description="Unique alphanumeric experiment identifier")
    name: str = Field(..., description="Human-readable title")
    description: str = Field(..., description="Experimental hypothesis and goal")
    control_model: str = Field(..., description="Baseline model")
    treatment_model: str = Field(..., description="Challenger model")
    traffic_split: Optional[float] = Field(0.5, ge=0.05, le=0.95)


class FeedbackRequest(BaseModel):
    experiment_id: str
    variant: str  # 'control' or 'treatment'
    score: float = Field(..., ge=1.0, le=5.0)
    is_positive: Optional[bool] = None
    comment: Optional[str] = None


@router.get("")
async def list_ai_experiments():
    """Lists all active and past AI provider A/B test experiments with live conversion and significance stats."""
    return {"experiments": ai_experiment_manager.list_experiments()}


@router.post("", dependencies=[Depends(standard_rate_limiter)])
async def create_ai_experiment(payload: CreateExperimentRequest):
    """Registers a new A/B experiment between two AI model architectures."""
    if ai_experiment_manager.get_experiment(payload.experiment_id):
        raise HTTPException(400, "Experiment ID already exists")

    exp = ai_experiment_manager.create_experiment(
        experiment_id=payload.experiment_id,
        name=payload.name,
        description=payload.description,
        control_model=payload.control_model,
        treatment_model=payload.treatment_model,
        traffic_split=payload.traffic_split or 0.5,
    )
    return {"status": "created", "experiment_id": exp.experiment_id}


@router.post("/feedback", dependencies=[Depends(standard_rate_limiter)])
async def record_experiment_feedback(payload: FeedbackRequest):
    """Records end-user satisfaction score or thumbs up/down rating for an experimental model variant."""
    exp = ai_experiment_manager.get_experiment(payload.experiment_id)
    if not exp:
        raise HTTPException(404, "Experiment not found")

    is_pos = payload.is_positive if payload.is_positive is not None else (payload.score >= 4.0)
    exp.record_feedback(variant=payload.variant, score=payload.score, is_positive=is_pos)

    sig = exp.compute_statistical_significance()
    return {
        "status": "success",
        "recorded_variant": payload.variant,
        "statistical_significance": sig,
    }
