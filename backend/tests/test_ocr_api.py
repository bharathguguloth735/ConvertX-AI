"""
Tests for ConvertXAI OCR API Router (/api/ocr)
"""

import io

import fitz
import pytest
from app.main import app
from httpx import ASGITransport, AsyncClient
from PIL import Image


def _create_sample_pdf(text: str = "Invoice #1042\nTotal Amount: $520.00\nPayment Status: Paid") -> bytes:
    doc = fitz.open()
    page = doc.new_page()
    page.insert_text((50, 50), text)
    pdf_bytes = doc.tobytes()
    doc.close()
    return pdf_bytes


def _create_sample_png() -> bytes:
    img = Image.new("RGB", (200, 100), color=(255, 255, 255))
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    return buf.getvalue()


@pytest.mark.asyncio
async def test_get_ocr_languages():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        resp = await client.get("/api/ocr/languages")
        assert resp.status_code == 200
        data = resp.json()
        assert "languages" in data
        assert any(l["code"] == "eng" for l in data["languages"])
        assert any(l["code"] == "hin" for l in data["languages"])


@pytest.mark.asyncio
async def test_ocr_extract_pdf_to_json():
    pdf_bytes = _create_sample_pdf("Optical Character Recognition Test Document for ConvertX AI")
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        files = {"file": ("test_doc.pdf", pdf_bytes, "application/pdf")}
        data = {"language": "eng", "output_format": "text"}
        resp = await client.post("/api/ocr/extract", files=files, data=data)
        assert resp.status_code == 200
        res = resp.json()
        assert res["success"] is True
        assert "Optical Character Recognition" in res["text"]
        assert res["page_count"] >= 1
        assert res["word_count"] > 0
        assert res["confidence"] > 0.90


@pytest.mark.asyncio
async def test_ocr_extract_docx_download():
    pdf_bytes = _create_sample_pdf("Testing Word DOCX OCR Export")
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        files = {"file": ("test_doc.pdf", pdf_bytes, "application/pdf")}
        data = {"language": "auto", "output_format": "docx"}
        resp = await client.post("/api/ocr/extract", files=files, data=data)
        assert resp.status_code == 200
        assert resp.headers["content-type"] == "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
        assert len(resp.content) > 1000


@pytest.mark.asyncio
async def test_ocr_searchable_pdf_direct():
    img_bytes = _create_sample_png()
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        files = {"file": ("scanned_invoice.png", img_bytes, "image/png")}
        resp = await client.post("/api/ocr/searchable-pdf", files=files, data={"language": "auto"})
        assert resp.status_code == 200
        assert resp.headers["content-type"] == "application/pdf"
        assert len(resp.content) > 0


@pytest.mark.asyncio
async def test_ocr_invalid_format_error():
    pdf_bytes = _create_sample_pdf("Hello")
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        files = {"file": ("test.pdf", pdf_bytes, "application/pdf")}
        data = {"output_format": "invalid_format_xyz"}
        resp = await client.post("/api/ocr/extract", files=files, data=data)
        assert resp.status_code == 400
        assert "Invalid output_format" in resp.json()["detail"]
