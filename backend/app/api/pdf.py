"""
ConvertXAI — PDF API (Composite Barrel Router)
Aggregates modular routers:
- pdf_convert: file format conversions and image synthesis
- pdf_edit: page extraction, splitting, merging, watermarking, signing, cropping
- pdf_security: password protection, unlocking, PII scanning, and redactions
"""

from fastapi import APIRouter

from app.api.pdf_common import _create_job, _parse_page_ranges, _upload_temp_file
from app.api.pdf_convert import router as pdf_convert_router
from app.api.pdf_edit import router as pdf_edit_router
from app.api.pdf_security import router as pdf_security_router

router = APIRouter(prefix="/api/pdf", tags=["PDF Tools"])

# Mount modular sub-routers
router.include_router(pdf_convert_router)
router.include_router(pdf_edit_router)
router.include_router(pdf_security_router)

__all__ = ["router", "_create_job", "_upload_temp_file", "_parse_page_ranges"]
