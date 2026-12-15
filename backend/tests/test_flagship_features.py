"""
ConvertXAI — Test Suite for Flagship Features
Tests: Digital Signature Studio, Smart PII Masking & Redaction, Batch Converter, and Developer API Keys.
"""

import hashlib
import io
import zipfile

import fitz
import pytest
from app.services.pdf.pdf_service import PDFService
from app.services.pdf.pii_redaction_service import PIIRedactionService


def _create_test_pdf(text_lines: list) -> bytes:
    """Helper: Create an in-memory PDF with provided text lines."""
    doc = fitz.open()
    page = doc.new_page(width=595, height=842)  # A4
    y = 50
    for line in text_lines:
        page.insert_text(fitz.Point(50, y), line, fontsize=12)
        y += 25
    buf = io.BytesIO()
    doc.save(buf)
    doc.close()
    return buf.getvalue()


def test_pdf_render_pages_and_signature_application():
    """Verify PDF page rendering for canvas and cryptographic signature stamping."""
    pdf_bytes = _create_test_pdf(
        [
            "Non-Disclosure Agreement (NDA)",
            "This agreement is made between Party A and Party B.",
            "Signatures below:",
        ]
    )

    # 1. Test page rendering
    pages = PDFService.render_pdf_pages_as_images(pdf_bytes, dpi=72)
    assert len(pages) == 1
    assert pages[0]["page_number"] == 1
    assert pages[0]["image_data"].startswith("data:image/png;base64,")
    assert pages[0]["width"] > 0
    assert pages[0]["height"] > 0

    # 2. Test signature and form stamping
    # 1x1 transparent PNG in base64
    tiny_png_b64 = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII="

    elements = [
        {
            "type": "signature",
            "page": 1,
            "x": 60,
            "y": 200,
            "width": 140,
            "height": 50,
            "data": tiny_png_b64,
        },
        {
            "type": "text",
            "page": 1,
            "x": 60,
            "y": 260,
            "text": "Authorized Signer: Bharath G",
            "font_size": 11,
            "color": "#1e3a8a",
        },
        {
            "type": "date",
            "page": 1,
            "x": 60,
            "y": 280,
            "text": "Date: 2026-09-11",
            "font_size": 10,
        },
        {
            "type": "checkbox",
            "page": 1,
            "x": 60,
            "y": 310,
            "width": 16,
            "height": 16,
            "checked": True,
        },
    ]

    signer_info = {
        "name": "Bharath G",
        "email": "bharath@example.com",
        "timestamp": "2026-09-11 12:00:00 UTC",
    }

    signed_pdf = PDFService.apply_signatures_and_form_fields(pdf_bytes, elements, signer_info)
    assert len(signed_pdf) > len(pdf_bytes)

    # Verify metadata & text inside signed PDF
    doc = fitz.open(stream=signed_pdf, filetype="pdf")
    assert len(doc) == 1
    meta = doc.metadata
    assert "ConvertXAI-Verified" in meta.get("keywords", "")
    assert "Bharath G" in meta.get("subject", "")

    # Verify text was written
    page_text = doc[0].get_text()
    assert "Authorized Signer: Bharath G" in page_text
    doc.close()


def test_pdf_inline_word_edit_preserves_adjacent_words():
    """Verify inline word edit only redacts the original word bbox and preserves adjacent words."""
    pdf_bytes = _create_test_pdf(
        [
            "Hospital Capacity Management Study",
        ]
    )
    pages = PDFService.render_pdf_pages_as_images(pdf_bytes, dpi=72)
    words = pages[0]["text_words"]
    target_word = next(w for w in words if w["text"] == "Capacity")

    # Simulate frontend padded input box width (+24pt wider than original word)
    elements = [
        {
            "id": target_word["id"],
            "type": "text_edit",
            "is_edit": True,
            "is_word": True,
            "original_text": target_word["text"],
            "text": "Demand",
            "page": 1,
            "x": target_word["x"],
            "y": target_word["y"],
            "width": target_word["width"] + 24,
            "height": target_word["height"] + 4,
            "orig_x": target_word["x"],
            "orig_y": target_word["y"],
            "orig_width": target_word["width"],
            "orig_height": target_word["height"],
            "origin_x": target_word["origin_x"],
            "origin_y": target_word["origin_y"],
            "font_size": target_word["font_size"],
            "font_name": target_word["font_name"],
            "font_family": target_word["font_family"],
            "color": target_word["color"],
            "opaque": True,
        }
    ]

    edited_pdf = PDFService.apply_signatures_and_form_fields(pdf_bytes, elements)
    doc = fitz.open(stream=edited_pdf, filetype="pdf")
    page_text = doc[0].get_text()
    doc.close()

    assert "Hospital" in page_text
    assert "Demand" in page_text
    assert "Management" in page_text
    assert "Study" in page_text
    assert "Capacity" not in page_text


def test_pii_scanner_and_permanent_redaction():
    """Verify regex NER discovery of sensitive PII and permanent burn-in redactions."""
    secret_email = "executive.ceo@enterprise-corp.com"
    secret_phone = "9876543210"
    secret_pan = "ABCDE1234F"

    pdf_bytes = _create_test_pdf(
        [
            "Confidential Personnel Record",
            f"Contact Email: {secret_email}",
            f"Mobile Hotline: {secret_phone}",
            f"Tax Identifier: {secret_pan}",
            "Public Information: Regular corporate policy.",
        ]
    )

    # 1. Scan for PII
    detected_items = PIIRedactionService.scan_pdf_for_pii(pdf_bytes)
    assert len(detected_items) >= 3

    detected_types = {item["type"] for item in detected_items}
    assert "email" in detected_types
    assert "phone" in detected_types
    assert "pan" in detected_types

    # Ensure bounding boxes exist
    for item in detected_items:
        bbox = item["bbox"]
        assert len(bbox) == 4
        assert bbox[2] > bbox[0]  # x1 > x0
        assert bbox[3] > bbox[1]  # y1 > y0

    # 2. Burn Redactions
    redacted_pdf = PIIRedactionService.apply_redactions(pdf_bytes, detected_items, strip_metadata=True)
    assert len(redacted_pdf) > 0

    # 3. Verify text was permanently destroyed and is no longer extractable
    redacted_doc = fitz.open(stream=redacted_pdf, filetype="pdf")
    redacted_text = redacted_doc[0].get_text()

    assert secret_email not in redacted_text
    assert secret_phone not in redacted_text
    assert secret_pan not in redacted_text
    # Public text should still exist
    assert "Public Information" in redacted_text
    redacted_doc.close()


def test_batch_zip_packaging():
    """Verify batch processing ZIP bundling and compression."""
    file1_bytes = b"Hello from converted document 1"
    file2_bytes = b"Hello from converted document 2"

    zip_buf = io.BytesIO()
    with zipfile.ZipFile(zip_buf, mode="w", compression=zipfile.ZIP_DEFLATED) as zf:
        zf.writestr("doc1.txt", file1_bytes)
        zf.writestr("doc2.txt", file2_bytes)

    zip_bytes = zip_buf.getvalue()
    assert len(zip_bytes) > 0

    with zipfile.ZipFile(io.BytesIO(zip_bytes), mode="r") as zf:
        namelist = zf.namelist()
        assert "doc1.txt" in namelist
        assert "doc2.txt" in namelist
        assert zf.read("doc1.txt") == file1_bytes
        assert zf.read("doc2.txt") == file2_bytes


def test_api_key_hashing_and_prefix():
    """Verify API Key format, prefix extraction, and SHA-256 hashing."""
    raw_key = "df_live_0123456789abcdef0123456789abcdef"
    assert raw_key.startswith("df_live_")

    prefix = f"df_live_{raw_key[8:16]}..."
    key_hash = hashlib.sha256(raw_key.encode("utf-8")).hexdigest()

    assert len(key_hash) == 64
    assert prefix == "df_live_01234567..."

    # Re-hashing produces exact deterministic match
    assert hashlib.sha256(raw_key.encode("utf-8")).hexdigest() == key_hash


@pytest.mark.asyncio
async def test_concurrent_chunk_embeddings():
    """Verify concurrent chunk embedding builder handles multi-chunk text cleanly."""
    from app.api.ai import _build_document_chunks

    sample_text = " ".join([f"Word{i} information about ConvertX AI system." for i in range(300)])
    chunks = await _build_document_chunks("test-doc-id-123", sample_text, chunk_size=50, overlap=5)
    assert len(chunks) > 1
    for idx, c in enumerate(chunks):
        assert c.chunk_index == idx
        assert c.file_id == "test-doc-id-123"
        assert len(c.content) > 0
        assert c.embedding_json is not None


def test_batch_image_compression():
    """Verify ImageService.compress is invoked cleanly for batch processing."""
    from app.services.image.image_service import ImageService
    from PIL import Image

    img = Image.new("RGB", (200, 200), color="blue")
    buf = io.BytesIO()
    img.save(buf, format="JPEG")
    orig_bytes = buf.getvalue()

    compressed_bytes = ImageService.compress(orig_bytes, quality=50)
    assert len(compressed_bytes) > 0
    assert len(compressed_bytes) <= len(orig_bytes)


def test_celery_task_routes_configuration():
    """Verify Celery task routes partition PDF, Media, and AI workloads."""
    from app.workers.celery_app import celery_app

    routes = celery_app.conf.task_routes
    assert routes["pdf.*"]["queue"] == "pdf_queue"
    assert routes["batch.*"]["queue"] == "pdf_queue"
    assert routes["image.*"]["queue"] == "media_queue"
    assert routes["ai.*"]["queue"] == "ai_queue"


def test_local_storage_presigned_upload_url():
    """Verify LocalStorageService generates valid HMAC presigned upload URLs."""
    import urllib.parse

    from app.services.storage.storage_service import LocalStorageService, verify_signed_download_token

    storage = LocalStorageService()
    path = "uploads/test-user/report.pdf"
    presigned = storage.generate_presigned_upload_url(
        path=path,
        content_type="application/pdf",
        expires_in=600,
    )
    assert presigned["storage_path"] == path
    assert presigned["method"] == "POST"
    assert "/api/files/upload/direct" in presigned["upload_url"]
    assert "token=" in presigned["upload_url"]
    assert presigned["headers"]["Content-Type"] == "application/pdf"
    assert presigned["expires_in"] == 600

    # Verify that the generated token is cryptographically valid
    parsed = urllib.parse.urlparse(presigned["upload_url"])
    params = urllib.parse.parse_qs(parsed.query)
    token = params["token"][0]
    assert verify_signed_download_token(path, token) is True


@pytest.mark.asyncio
async def test_social_media_download_deduplication():
    """Verify SocialMediaService.download_media caches and deduplicates concurrent downloads."""
    from app.services.social.social_service import social_service

    test_url = "https://www.instagram.com/reel/C8X9L0P5678/"
    metadata = await social_service.analyze_url(test_url)
    option_id = metadata.options[0].id

    # 1. First download
    c1, f1, m1 = await social_service.download_media(test_url, option_id)
    assert len(c1) > 0

    # 2. Second download of identical URL & option (serves from deduplication cache)
    c2, f2, m2 = await social_service.download_media(test_url, option_id)
    assert c1 == c2
    assert f1 == f2
    assert m1 == m2
