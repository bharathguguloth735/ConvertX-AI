"""
Tests for PDF Add Pages feature (/api/pdf/add-pages)
Validates adding blank pages, secondary PDF pages, and images into an existing PDF.
"""

import io

import fitz
import pytest
import pytest_asyncio
from app.database import create_tables
from app.main import app
from httpx import ASGITransport, AsyncClient
from PIL import Image


@pytest_asyncio.fixture(autouse=True)
async def ensure_db():
    await create_tables()


def _create_sample_pdf(num_pages: int = 2) -> bytes:
    doc = fitz.open()
    for i in range(num_pages):
        page = doc.new_page(width=595.3, height=841.9)
        page.insert_text(fitz.Point(50, 50), f"Page {i + 1}", fontsize=14)
    buf = io.BytesIO()
    doc.save(buf)
    doc.close()
    return buf.getvalue()


def _create_sample_image(width: int = 300, height: int = 300, color: str = "blue") -> bytes:
    img = Image.new("RGB", (width, height), color=color)
    buf = io.BytesIO()
    img.save(buf, format="JPEG")
    return buf.getvalue()


@pytest.mark.asyncio
async def test_add_blank_pages():
    base_pdf = _create_sample_pdf(2)
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        resp = await client.post(
            "/api/pdf/add-pages",
            files={"file": ("doc.pdf", base_pdf, "application/pdf")},
            data={
                "source_type": "blank",
                "position": "end",
                "blank_count": "2",
                "blank_size": "a4",
            },
        )
        assert resp.status_code == 200
        data = resp.json()
        assert data["status"] == "completed"
        assert data["pages"] == 4  # 2 original + 2 blank


@pytest.mark.asyncio
async def test_add_pages_from_other_pdf():
    base_pdf = _create_sample_pdf(1)
    secondary_pdf = _create_sample_pdf(3)

    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        resp = await client.post(
            "/api/pdf/add-pages",
            files=[
                ("file", ("base.pdf", base_pdf, "application/pdf")),
                ("add_files", ("extra.pdf", secondary_pdf, "application/pdf")),
            ],
            data={
                "source_type": "pdf",
                "position": "beginning",
            },
        )
        assert resp.status_code == 200
        data = resp.json()
        assert data["status"] == "completed"
        assert data["pages"] == 4  # 1 original + 3 from extra


@pytest.mark.asyncio
async def test_add_pages_from_images():
    base_pdf = _create_sample_pdf(2)
    img1 = _create_sample_image(200, 200, "green")
    img2 = _create_sample_image(200, 200, "yellow")

    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        resp = await client.post(
            "/api/pdf/add-pages",
            files=[
                ("file", ("base.pdf", base_pdf, "application/pdf")),
                ("add_files", ("photo1.jpg", img1, "image/jpeg")),
                ("add_files", ("photo2.jpg", img2, "image/jpeg")),
            ],
            data={
                "source_type": "image",
                "position": "after",
                "target_page": "1",
            },
        )
        assert resp.status_code == 200
        data = resp.json()
        assert data["status"] == "completed"
        assert data["pages"] == 4  # 2 original + 2 images


@pytest.mark.asyncio
async def test_add_pages_with_image_base_and_numbering():
    """Verify that an image can be the base file, and page numbers are stamped across all pages."""
    base_img = _create_sample_image(400, 400, "cyan")
    sec_pdf = _create_sample_pdf(2)

    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        resp = await client.post(
            "/api/pdf/add-pages",
            files=[
                ("file", ("base_photo.png", base_img, "image/png")),
                ("add_files", ("sec.pdf", sec_pdf, "application/pdf")),
            ],
            data={
                "source_type": "pdf",
                "position": "end",
                "add_page_numbers": "true",
                "page_number_position": "bottom-center",
                "page_number_format": "page_x_of_y",
            },
        )
        assert resp.status_code == 200
        data = resp.json()
        assert data["status"] == "completed"
        assert data["pages"] == 3  # 1 image base + 2 pdf pages
        assert data["filename"] == "base_photo_with_pages.pdf"


@pytest.mark.asyncio
async def test_add_page_numbers_to_pdf():
    """Verify adding page numbers with format styles to PDF."""
    pdf = _create_sample_pdf(3)
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        resp = await client.post(
            "/api/pdf/add-page-numbers",
            files={"file": ("contract.pdf", pdf, "application/pdf")},
            data={
                "position": "bottom-right",
                "start": "1",
                "format_style": "page_x_of_y",
            },
        )
        assert resp.status_code == 200
        data = resp.json()
        assert data["status"] == "completed"
        assert data["pages"] == 3
        assert data["filename"] == "contract_numbered.pdf"


@pytest.mark.asyncio
async def test_add_page_numbers_to_image():
    """Verify adding page numbers directly to an image (converts to numbered PDF)."""
    img = _create_sample_image(500, 500, "magenta")
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        resp = await client.post(
            "/api/pdf/add-page-numbers",
            files={"file": ("receipt.jpg", img, "image/jpeg")},
            data={
                "position": "bottom-center",
                "start": "1",
                "format_style": "page_x",
            },
        )
        assert resp.status_code == 200
        data = resp.json()
        assert data["status"] == "completed"
        assert data["pages"] == 1
        assert data["filename"] == "receipt_numbered.pdf"


@pytest.mark.asyncio
async def test_add_pages_selective_secondary_pdf_range():
    """Verify selective 1-based page range insertion from secondary PDF using assembly._parse_page_ranges."""
    base_pdf = _create_sample_pdf(2)
    sec_pdf = _create_sample_pdf(4)

    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        resp = await client.post(
            "/api/pdf/add-pages",
            files=[
                ("file", ("base.pdf", base_pdf, "application/pdf")),
                ("add_files", ("sec.pdf", sec_pdf, "application/pdf")),
            ],
            data={
                "source_type": "pdf",
                "position": "end",
                "pages_to_insert": "2,4",
            },
        )
        assert resp.status_code == 200
        data = resp.json()
        assert data["status"] == "completed"
        assert data["pages"] == 4  # 2 base pages + 2 selected secondary pages (not all 4)
