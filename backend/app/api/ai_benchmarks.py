"""
ConvertXAI — Vector Search & IR Benchmarking API (MRR, Recall@K, NDCG@K)
"""

from typing import List, Optional

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field

from app.security.rate_limiter import standard_rate_limiter
from app.services.ai.retrieval_benchmarks import (
    RetrievalBenchmarkEvaluator,
)

router = APIRouter(prefix="/benchmarks/retrieval", tags=["AI Retrieval Benchmarks"])


class RunBenchmarkRequest(BaseModel):
    k_values: Optional[List[int]] = Field([1, 3, 5, 10], description="Cutoff K ranks for metrics")
    similarity_threshold: Optional[float] = Field(0.20, ge=0.0, le=1.0)


@router.get("")
async def get_retrieval_benchmarks():
    """Returns baseline information retrieval evaluation metrics (MRR, Recall@K, NDCG@K)."""
    evaluator = RetrievalBenchmarkEvaluator()
    result = evaluator.run_benchmark(k_values=[1, 3, 5, 10])
    return {
        "status": "baseline_ready",
        "benchmark_summary": {
            "mrr": result.mrr,
            "recall_at_1": result.recall_at_k.get(1, 0.0),
            "recall_at_3": result.recall_at_k.get(3, 0.0),
            "recall_at_5": result.recall_at_k.get(5, 0.0),
            "precision_at_3": result.precision_at_k.get(3, 0.0),
            "ndcg_at_3": result.ndcg_at_k.get(3, 0.0),
            "mean_latency_ms": result.mean_latency_ms,
            "total_queries_evaluated": result.total_queries,
        },
    }


@router.post("/run", dependencies=[Depends(standard_rate_limiter)])
async def execute_retrieval_benchmark(payload: RunBenchmarkRequest):
    """Executes an on-demand retrieval benchmark run across dense and hybrid index."""
    evaluator = RetrievalBenchmarkEvaluator()
    k_vals = payload.k_values or [1, 3, 5, 10]
    result = evaluator.run_benchmark(k_values=k_vals)

    return {
        "status": "completed",
        "mrr": result.mrr,
        "recall_at_k": result.recall_at_k,
        "precision_at_k": result.precision_at_k,
        "ndcg_at_k": result.ndcg_at_k,
        "mean_latency_ms": result.mean_latency_ms,
        "total_queries": result.total_queries,
    }
