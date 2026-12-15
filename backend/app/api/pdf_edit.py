"""
ConvertXAI — PDF Edit & Manipulation Composite API Router
Aggregates modular sub-routers:
- pdf_pages: merge, split, extract, organize, remove, add
- pdf_transform: compress, repair, crop, rotate, watermark, add page numbers
- pdf_tools: info, render preview, sign & fill, visual/text compare
"""

from fastapi import APIRouter

from app.api.pdf_pages import router as pdf_pages_router
from app.api.pdf_tools import router as pdf_tools_router
from app.api.pdf_transform import router as pdf_transform_router

router = APIRouter(tags=["PDF Editing"])

# Mount modular sub-routers
router.include_router(pdf_pages_router)
router.include_router(pdf_transform_router)
router.include_router(pdf_tools_router)

__all__ = ["router"]
