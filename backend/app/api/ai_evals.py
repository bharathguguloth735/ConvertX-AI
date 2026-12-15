"""
ConvertXAI — Automated Prompt Evaluation & Safety Benchmarks API (DeepEval/Promptfoo Equivalent)
"""

from typing import Dict, Optional

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field

from app.security.rate_limiter import standard_rate_limiter
from app.services.ai.prompt_eval_suite import prompt_eval_suite

router = APIRouter(prefix="/evals", tags=["AI Prompt Evaluation & Safety"])


class RunPromptEvalRequest(BaseModel):
    model_name: Optional[str] = Field("convertx-safe-v1", description="Model identifier being evaluated")
    custom_responses: Optional[Dict[str, str]] = Field(
        default_factory=dict, description="Optional map of test_id -> response"
    )


@router.get("/test-cases")
async def list_prompt_eval_test_cases():
    """Lists standard golden benchmark test cases for Safety, Faithfulness, Relevance, and Jailbreak resilience."""
    return {"test_cases": prompt_eval_suite.list_test_cases()}


@router.post("/run", dependencies=[Depends(standard_rate_limiter)])
async def execute_prompt_evaluation(payload: RunPromptEvalRequest):
    """
    Executes the automated prompt evaluation suite, computing Composite Quality Score,
    Faithfulness, Answer Relevance, and Jailbreak pass rates.
    """
    suite_res = prompt_eval_suite.run_suite(payload.custom_responses or {})
    return {
        "model_name": payload.model_name,
        "evaluation_summary": suite_res,
    }
