"""
ConvertXAI — Content Security Policy (CSP) Violation Reporting API
Receives, sanitizes, and audits browser-reported CSP violations to detect XSS, injection,
and unauthorized script/style origins in production.
"""

import logging
from typing import Optional

from fastapi import APIRouter, Request, Response, status
from pydantic import BaseModel, Field

from app.utils.observability import log_event

router = APIRouter(prefix="/api/security", tags=["Security Operations"])
logger = logging.getLogger("convertxai.security.csp")


class CSPReportDetails(BaseModel):
    document_uri: Optional[str] = Field(None, alias="document-uri")
    referrer: Optional[str] = None
    blocked_uri: Optional[str] = Field(None, alias="blocked-uri")
    violated_directive: Optional[str] = Field(None, alias="violated-directive")
    effective_directive: Optional[str] = Field(None, alias="effective-directive")
    original_policy: Optional[str] = Field(None, alias="original-policy")
    disposition: Optional[str] = "enforce"
    status_code: Optional[int] = Field(None, alias="status-code")
    source_file: Optional[str] = Field(None, alias="source-file")
    line_number: Optional[int] = Field(None, alias="line-number")
    column_number: Optional[int] = Field(None, alias="column-number")


class CSPReportEnvelope(BaseModel):
    csp_report: Optional[CSPReportDetails] = Field(None, alias="csp-report")


@router.post("/csp-report", status_code=status.HTTP_204_NO_CONTENT)
async def receive_csp_violation_report(request: Request) -> Response:
    """
    Ingest Content Security Policy violation reports emitted by client browsers.
    Supports both legacy W3C 'csp-report' envelope and modern Reporting API format.
    Returns HTTP 204 No Content per W3C reporting specification.
    """
    try:
        raw_body = await request.body()
        if not raw_body:
            return Response(status_code=status.HTTP_204_NO_CONTENT)

        import json

        try:
            data = json.loads(raw_body.decode("utf-8", errors="replace"))
        except Exception:
            return Response(status_code=status.HTTP_204_NO_CONTENT)

        # Standardize report attributes from legacy or modern reporting formats
        blocked_uri = "unknown"
        violated_directive = "unknown"
        document_uri = "unknown"

        if isinstance(data, dict):
            report = data.get("csp-report") or data
            blocked_uri = str(report.get("blocked-uri") or report.get("blockedURI") or "unknown")[:300]
            violated_directive = str(
                report.get("violated-directive") or report.get("effective-directive") or "unknown"
            )[:100]
            document_uri = str(report.get("document-uri") or report.get("documentURL") or "unknown")[:300]
        elif isinstance(data, list) and len(data) > 0:
            # Modern Reporting-Endpoints array format: [{"type": "csp-violation", "body": {...}}]
            first = data[0].get("body", {}) if isinstance(data[0], dict) else {}
            blocked_uri = str(first.get("blockedURL") or "unknown")[:300]
            violated_directive = str(first.get("effectiveDirective") or "unknown")[:100]
            document_uri = str(first.get("documentURL") or "unknown")[:300]

        # Log security audit warning
        logger.warning(
            f"[SECURITY][CSP-VIOLATION] directive='{violated_directive}' "
            f"blocked='{blocked_uri}' doc='{document_uri}' ip='{request.client.host if request.client else 'unknown'}'"
        )

        # Structured event logging
        log_event(
            "security.csp_violation",
            violated_directive=violated_directive,
            blocked_uri=blocked_uri,
            document_uri=document_uri,
        )

    except Exception as exc:
        logger.debug(f"Failed to process CSP violation report: {exc}")

    return Response(status_code=status.HTTP_204_NO_CONTENT)
