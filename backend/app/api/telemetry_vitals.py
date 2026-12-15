"""
ConvertXAI — Web Vitals Telemetry Ingestion Endpoint
Accepts real-user performance metrics (CLS, LCP, FID, INP, FCP, TTFB)
from frontend browsers dispatched via navigator.sendBeacon.
"""

from collections import defaultdict
from typing import Any, Dict, Optional

from fastapi import APIRouter, Request, status
from pydantic import BaseModel, Field

from app.core.logging import get_logger

logger = get_logger("convertxai.telemetry.vitals")

router = APIRouter(prefix="/api/telemetry", tags=["telemetry"])

_vitals_aggregate: Dict[str, Dict[str, Any]] = defaultdict(
    lambda: {"count": 0, "sum": 0.0, "latest": 0.0, "max": 0.0, "ratings": defaultdict(int)}
)


def record_web_vital(name: str, value: float, rating: str) -> None:
    """Aggregate received Web Vital metric into in-memory analytics store."""
    entry = _vitals_aggregate[name.upper()]
    entry["count"] += 1
    entry["sum"] += float(value)
    entry["latest"] = float(value)
    if float(value) > entry["max"]:
        entry["max"] = float(value)
    entry["ratings"][rating] += 1


def get_web_vitals_summary() -> Dict[str, Any]:
    """Return aggregated Core Web Vitals analytics for monitoring dashboards."""
    summary: Dict[str, Any] = {}
    for metric_name, data in sorted(_vitals_aggregate.items()):
        count = data["count"]
        summary[metric_name] = {
            "count": count,
            "avg": round(data["sum"] / count, 4) if count else 0.0,
            "max": data["max"],
            "latest": data["latest"],
            "ratings": dict(data["ratings"]),
        }
    return summary


class WebVitalPayload(BaseModel):
    name: str = Field(..., description="Metric name: CLS, LCP, FID, INP, FCP, TTFB")
    value: float = Field(..., description="Observed numeric value")
    rating: str = Field(..., description="Standard rating: good, needs-improvement, poor")
    id: Optional[str] = Field(None, description="Unique metric observation ID")
    path: Optional[str] = Field("/", description="URL path where metric was captured")
    timestamp: Optional[float] = Field(None, description="Client capture epoch timestamp")


@router.post(
    "/vitals",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Ingest Frontend Core Web Vitals",
    description="Receive real-user Core Web Vitals telemetry beacon for production performance monitoring.",
)
async def ingest_web_vitals(metric: WebVitalPayload, request: Request):
    """
    Ingest a Web Vital telemetry beacon.
    Aggregates analytics metrics and emits structured telemetry with zero downstream impact.
    """
    record_web_vital(metric.name, metric.value, metric.rating)
    logger.info(
        "web_vital_recorded",
        metric=metric.name,
        value=metric.value,
        rating=metric.rating,
        path=metric.path,
        client_ip=getattr(request.client, "host", "unknown"),
    )
    return None


@router.get(
    "/vitals/summary",
    summary="Core Web Vitals Analytics Summary",
    description="Retrieve aggregated frontend performance metrics (CLS, LCP, INP, FCP, TTFB).",
)
async def web_vitals_summary():
    """Expose aggregated real-user Core Web Vitals telemetry."""
    return {"metrics": get_web_vitals_summary()}
