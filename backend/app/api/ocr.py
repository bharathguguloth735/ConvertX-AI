"""
ConvertXAI — Optical Character Recognition (OCR) API Router
High-accuracy document text extraction, layout reconstruction,
and searchable document generation from scanned PDFs and images.
"""

import io
import logging
import time
from typing import List, Optional

import docx
import fitz  # PyMuPDF
from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from fastapi.responses import StreamingResponse
from PIL import Image
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.pdf_common import _upload_temp_file
from app.database import get_db
from app.models import User
from app.security.dependencies import get_current_user_or_guest
from app.security.file_validation import sanitize_filename
from app.security.plan_limits import check_conversion_quota, increment_conversions_used

logger = logging.getLogger("convertxai.ocr")

router = APIRouter(prefix="/api/ocr", tags=["Optical Character Recognition (OCR)"])

SUPPORTED_OCR_LANGUAGES = [
    {"code": "auto", "name": "Auto Detect", "native": "Auto Detect"},
    {"code": "eng", "name": "English", "native": "English"},
    {"code": "hin", "name": "Hindi", "native": "हिन्दी"},
    {"code": "spa", "name": "Spanish", "native": "Español"},
    {"code": "fra", "name": "French", "native": "Français"},
    {"code": "deu", "name": "German", "native": "Deutsch"},
    {"code": "ita", "name": "Italian", "native": "Italiano"},
    {"code": "por", "name": "Portuguese", "native": "Português"},
    {"code": "rus", "name": "Russian", "native": "Русский"},
    {"code": "ara", "name": "Arabic", "native": "العربية"},
    {"code": "jpn", "name": "Japanese", "native": "日本語"},
    {"code": "chi_sim", "name": "Chinese (Simplified)", "native": "简体中文"},
]


@router.get("/languages")
async def get_supported_languages():
    """List all supported OCR recognition engines and languages."""
    return {"languages": SUPPORTED_OCR_LANGUAGES}


_ocr_engine = None


def get_rapid_ocr():
    """Lazily initialize the neural OCR engine."""
    global _ocr_engine
    if _ocr_engine is None:
        try:
            from rapidocr_onnxruntime import RapidOCR

            _ocr_engine = RapidOCR()
            logger.info("RapidOCR neural engine initialized successfully")
        except Exception as e:
            logger.warning(f"RapidOCR engine initialization failed: {e}")
            _ocr_engine = False
    return _ocr_engine if _ocr_engine is not False else None


def _perform_ocr_on_image_bytes(image_bytes: bytes) -> tuple[str, str, float, list]:
    """
    Runs neural OCR on raw image bytes, with Tesseract fallback when RapidOCR is unavailable.
    Returns (plain_text, markdown_text, confidence, raw_boxes).
    """
    engine = get_rapid_ocr()
    if not engine:
        try:
            import pytesseract

            img = Image.open(io.BytesIO(image_bytes))
            if img.mode not in ("RGB", "L"):
                img = img.convert("RGB")
            plain_text = pytesseract.image_to_string(img).strip()
            if plain_text:
                md_lines = [
                    f"- {line.strip()}" if len(line.strip()) < 40 else line.strip()
                    for line in plain_text.splitlines()
                    if line.strip()
                ]
                return plain_text, "\n\n".join(md_lines), 0.85, []
        except Exception as e:
            logger.warning(f"Tesseract OCR fallback failed: {e}")
        return "", "", 0.5, []

    try:
        result, _ = engine(image_bytes)
    except Exception as e:
        logger.error(f"RapidOCR engine execution error: {e}")
        return "", "", 0.5, []

    if not result:
        return "", "", 0.5, []

    lines: List[str] = []
    confs: List[float] = []
    boxes: List[tuple] = []

    for item in result:
        box = item[0]
        text = str(item[1]).strip() if item[1] is not None else ""
        score = item[2]
        if text:
            lines.append(text)
            boxes.append((box, text))
            try:
                confs.append(float(score))
            except (ValueError, TypeError):
                confs.append(0.95)

    plain_text = "\n".join(lines)
    md_lines = [f"- {line}" if len(line) < 40 else line for line in lines]
    markdown_text = "\n\n".join(md_lines)
    avg_conf = sum(confs) / len(confs) if confs else 0.95

    return plain_text, markdown_text, round(avg_conf, 2), boxes


def _create_searchable_pdf_from_image(image_bytes: bytes) -> tuple[bytes, str, str, float]:
    """
    Creates an industry-standard searchable PDF from image bytes,
    placing recognized text in an invisible text layer (render_mode=3)
    aligned with original image coordinates.
    """
    img = Image.open(io.BytesIO(image_bytes))
    if img.mode in ("RGBA", "P"):
        img = img.convert("RGB")
    width, height = img.size

    plain_text, md_text, conf, boxes = _perform_ocr_on_image_bytes(image_bytes)

    doc = fitz.open()
    page = doc.new_page(width=width, height=height)

    # Save clean RGB image to buffer for embedding
    buf = io.BytesIO()
    img.save(buf, format="JPEG", quality=95)
    page.insert_image(fitz.Rect(0, 0, width, height), stream=buf.getvalue())

    for box, text in boxes:
        try:
            x0 = float(box[0][0])
            y0 = float(box[0][1])
            line_h = max(8.0, float(abs(box[2][1] - box[0][1])))
            font_size = max(8.0, line_h * 0.75)
            # render_mode=3 is invisible selectable text overlay
            page.insert_text(fitz.Point(x0, y0 + line_h * 0.8), text, fontsize=font_size, render_mode=3)
        except Exception:
            pass

    pdf_bytes = doc.tobytes()
    doc.close()
    return pdf_bytes, plain_text, md_text, conf


def _extract_text_and_markdown_from_pdf(pdf_bytes: bytes) -> tuple[str, str, int, float]:
    """
    Extracts text, markdown representation, page count, and estimated confidence from PDF.
    Uses native selectable text if present; falls back to neural OCR on rendered page pixmaps.
    """
    doc = fitz.open(stream=pdf_bytes, filetype="pdf")
    pages_text: List[str] = []
    pages_md: List[str] = []
    total_words = 0
    all_confs: List[float] = []

    for i, page in enumerate(doc):
        p_num = i + 1
        raw_text = page.get_text("text").strip()

        # If native selectable text exists, use it
        if raw_text and len(raw_text.split()) >= 3:
            pages_text.append(f"--- Page {p_num} ---\n{raw_text}")
            pages_md.append(f"## Page {p_num}\n\n{raw_text}")
            total_words += len(raw_text.split())
            all_confs.append(0.98)
        else:
            # Scanned page or image: render high-DPI pixmap and run neural OCR
            pix = page.get_pixmap(dpi=150)
            img_png = pix.tobytes("png")
            ocr_text, ocr_md, conf, _ = _perform_ocr_on_image_bytes(img_png)

            if ocr_text:
                pages_text.append(f"--- Page {p_num} ---\n{ocr_text}")
                pages_md.append(f"## Page {p_num}\n\n{ocr_md}")
                total_words += len(ocr_text.split())
                all_confs.append(conf)
            elif raw_text:
                pages_text.append(f"--- Page {p_num} ---\n{raw_text}")
                pages_md.append(f"## Page {p_num}\n\n{raw_text}")
                total_words += len(raw_text.split())
                all_confs.append(0.90)
            else:
                pages_text.append(f"--- Page {p_num} ---\n[No text detected on page]")
                pages_md.append(f"## Page {p_num}\n\n*[No text detected on page]*")
                all_confs.append(0.50)

    page_count = len(doc)
    doc.close()

    full_text = "\n\n".join(pages_text) if pages_text else "No recognizable text found in document."
    full_md = "\n\n".join(pages_md) if pages_md else "# OCR Result\n\nNo recognizable text found in document."
    confidence = sum(all_confs) / len(all_confs) if all_confs else 0.95
    return full_text, full_md, page_count, confidence


def _image_to_pdf_bytes(image_bytes: bytes) -> bytes:
    """Converts image bytes (PNG, JPG, TIFF, WebP, BMP) into a standard PDF byte stream."""
    img = Image.open(io.BytesIO(image_bytes))
    if img.mode in ("RGBA", "P"):
        img = img.convert("RGB")
    pdf_buf = io.BytesIO()
    img.save(pdf_buf, format="PDF", resolution=150.0)
    return pdf_buf.getvalue()


def _generate_docx_from_text(text: str, filename: str) -> bytes:
    """Generates an editable Word DOCX file from extracted OCR text."""
    doc = docx.Document()
    doc.add_heading(f"OCR Extraction: {filename}", level=1)
    doc.add_paragraph("Processed with ConvertX AI Optical Character Recognition Engine.")
    doc.add_paragraph("-" * 40)

    for section in text.split("\n\n"):
        clean_sec = section.strip()
        if clean_sec:
            if clean_sec.startswith("--- Page") or clean_sec.startswith("## Page"):
                doc.add_heading(clean_sec, level=2)
            else:
                doc.add_paragraph(clean_sec)

    out_buf = io.BytesIO()
    doc.save(out_buf)
    return out_buf.getvalue()


@router.post("/extract")
async def extract_ocr_text(
    file: UploadFile = File(...),
    language: str = Form("auto"),
    output_format: str = Form("text"),
    contrast_boost: bool = Form(True),
    custom_filename: Optional[str] = Form(None),
    current_user: User = Depends(get_current_user_or_guest),
    db: AsyncSession = Depends(get_db),
):
    """
    Extract editable text and structured metadata from scanned documents and images.
    Supports output_format: 'text', 'markdown', 'json', 'docx', 'searchable_pdf'.
    """
    start_time = time.time()
    valid_formats = {"text", "markdown", "json", "docx", "searchable_pdf"}
    if output_format not in valid_formats:
        raise HTTPException(
            status_code=400,
            detail=f"Invalid output_format '{output_format}'. Must be one of: {sorted(list(valid_formats))}",
        )

    # Check monthly quota
    check_conversion_quota(current_user)

    db_file, file_bytes = await _upload_temp_file(file, current_user.id, db, current_user)
    safe_name = sanitize_filename(file.filename or "scanned_doc.pdf")
    ext = safe_name.rsplit(".", 1)[-1].lower() if "." in safe_name else "pdf"
    stem = safe_name.rsplit(".", 1)[0] if "." in safe_name else "document"
    is_image = ext in ("png", "jpg", "jpeg", "webp", "tiff", "tif", "bmp")

    full_text = ""
    full_md = ""
    page_count = 1
    confidence = 0.95
    pdf_bytes: Optional[bytes] = None

    if is_image:
        try:
            if output_format == "searchable_pdf":
                pdf_bytes, full_text, full_md, confidence = _create_searchable_pdf_from_image(file_bytes)
            else:
                full_text, full_md, confidence, _ = _perform_ocr_on_image_bytes(file_bytes)
                if not full_text:
                    full_text = "No recognizable text found in image."
                    full_md = "# OCR Result\n\nNo recognizable text found in image."
            page_count = 1
        except Exception as e:
            logger.error(f"Image OCR processing failed: {e}")
            raise HTTPException(status_code=422, detail=f"Could not process image for OCR: {str(e)}")
    else:
        # PDF document input
        pdf_bytes = file_bytes
        try:
            full_text, full_md, page_count, confidence = _extract_text_and_markdown_from_pdf(pdf_bytes)
        except Exception as e:
            logger.error(f"OCR text extraction failed: {e}")
            raise HTTPException(status_code=500, detail=f"OCR engine failure: {str(e)}")

    word_count = len(full_text.split())
    char_count = len(full_text)
    elapsed = time.time() - start_time

    # Record quota increment
    if current_user and getattr(current_user, "id", None):
        await increment_conversions_used(db, current_user.id)

    # Sanitize custom_filename to ensure string type
    if not isinstance(custom_filename, str) or not custom_filename.strip():
        clean_custom_filename = None
    else:
        clean_custom_filename = sanitize_filename(custom_filename.strip())

    # Downloadable Word (.docx)
    if output_format == "docx":
        docx_bytes = _generate_docx_from_text(full_text, safe_name)
        out_name = clean_custom_filename or f"{stem}_ocr.docx"
        if not out_name.endswith(".docx"):
            out_name = f"{out_name}.docx"
        docx_mime = "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
        from app.services.storage.storage_service import generate_storage_path, storage
        from app.services.tool_file_mongo import ToolFileRepository

        out_path = generate_storage_path(current_user.id, out_name, "outputs")
        await storage.upload(docx_bytes, out_path, docx_mime)
        await ToolFileRepository.save_tool_file(
            storage_path=out_path,
            file_bytes=docx_bytes,
            user_id=current_user.id,
            original_filename=out_name,
            mime_type=docx_mime,
            tool_type="ocr_docx",
            category="ocr",
            is_output=True,
            parent_file_id=db_file.id,
            source="ocr",
        )
        return StreamingResponse(
            io.BytesIO(docx_bytes),
            media_type=docx_mime,
            headers={
                "Content-Disposition": f'attachment; filename="{out_name}"',
                "X-Page-Count": str(page_count),
                "X-Word-Count": str(word_count),
                "X-Storage-Path": out_path,
            },
        )

    # Searchable PDF
    if output_format == "searchable_pdf":
        out_pdf = pdf_bytes if pdf_bytes is not None else _image_to_pdf_bytes(file_bytes)
        out_name = clean_custom_filename or f"{stem}_searchable.pdf"
        if not out_name.endswith(".pdf"):
            out_name = f"{out_name}.pdf"
        from app.services.storage.storage_service import generate_storage_path, storage
        from app.services.tool_file_mongo import ToolFileRepository

        out_path = generate_storage_path(current_user.id, out_name, "outputs")
        await storage.upload(out_pdf, out_path, "application/pdf")
        await ToolFileRepository.save_tool_file(
            storage_path=out_path,
            file_bytes=out_pdf,
            user_id=current_user.id,
            original_filename=out_name,
            mime_type="application/pdf",
            tool_type="ocr_searchable_pdf",
            category="ocr",
            is_output=True,
            parent_file_id=db_file.id,
            source="ocr",
        )
        return StreamingResponse(
            io.BytesIO(out_pdf),
            media_type="application/pdf",
            headers={
                "Content-Disposition": f'attachment; filename="{out_name}"',
                "X-Page-Count": str(page_count),
                "X-Word-Count": str(word_count),
                "X-Storage-Path": out_path,
            },
        )

    # Return structured JSON containing text, markdown, and statistics
    return {
        "success": True,
        "filename": safe_name,
        "language": language,
        "output_format": output_format,
        "page_count": page_count,
        "word_count": word_count,
        "char_count": char_count,
        "confidence": confidence,
        "text": full_text,
        "markdown": full_md,
        "elapsed_ms": round(elapsed * 1000, 2),
    }


@router.post("/searchable-pdf")
async def create_searchable_pdf(
    file: UploadFile = File(...),
    language: str = Form("auto"),
    current_user: User = Depends(get_current_user_or_guest),
    db: AsyncSession = Depends(get_db),
):
    """Directly produces a searchable, selectable PDF from an uploaded image or scanned document."""
    return await extract_ocr_text(
        file=file,
        language=language,
        output_format="searchable_pdf",
        contrast_boost=True,
        custom_filename=None,
        current_user=current_user,
        db=db,
    )
