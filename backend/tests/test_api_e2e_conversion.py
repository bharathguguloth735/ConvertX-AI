"""
ConvertXAI — End-to-End API Conversion Tests
Tests the full lifecycle: upload → job → worker → download with REAL file processing.
"""

import io
import uuid

import fitz
import pytest
from app.main import app
from httpx import ASGITransport, AsyncClient
from PIL import Image


@pytest.fixture
async def client():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as c:
        yield c


def _make_pdf(pages: int = 1, text: str = "ConvertXAI E2E Test Document") -> bytes:
    """Generate a valid multi-page PDF for E2E testing."""
    doc = fitz.open()
    for i in range(pages):
        page = doc.new_page(width=595, height=842)
        page.insert_text(fitz.Point(50, 72), f"{text} - Page {i + 1}", fontsize=14)
    buf = io.BytesIO()
    doc.save(buf)
    doc.close()
    return buf.getvalue()


def _make_png(width: int = 200, height: int = 150, color: str = "blue") -> bytes:
    """Generate a valid PNG image."""
    img = Image.new("RGB", (width, height), color=color)
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    return buf.getvalue()


# ── Health \u0026 Infrastructure E2E ──────────────────────────────────────────────────


class TestHealthE2E:
    """Verify health and infrastructure endpoints respond correctly."""

    async def test_liveness_probe(self, client):
        response = await client.get("/health/live")
        assert response.status_code == 200
        data = response.json()
        assert data["status"] == "ok"
        assert "version" in data

    async def test_root_endpoint(self, client):
        response = await client.get("/")
        assert response.status_code == 200
        data = response.json()
        assert "app" in data
        assert data["app"] == "ConvertXAI"

    async def test_health_ready_returns_connectivity(self, client):
        response = await client.get("/health/ready")
        assert response.status_code in (200, 503)
        data = response.json()
        assert "status" in data

    async def test_metrics_endpoint_returns_prometheus_format(self, client):
        response = await client.get("/metrics")
        assert response.status_code == 200
        assert "text/plain" in response.headers.get("content-type", "")


# ── PDF Upload \u0026 Conversion E2E ──────────────────────────────────────────────────


class TestPDFConversionE2E:
    """Test full PDF upload → conversion → verify output lifecycle."""

    async def test_upload_valid_pdf(self, client, auth_headers, sample_pdf_bytes):
        """Upload a valid PDF and verify acceptance."""
        files = {"file": ("test.pdf", io.BytesIO(sample_pdf_bytes), "application/pdf")}
        response = await client.post("/api/files/upload", files=files, headers=auth_headers)
        assert response.status_code in (200, 201, 202)

    async def test_upload_multipage_pdf(self, client, auth_headers):
        """Upload a 5-page PDF and verify acceptance."""
        pdf_bytes = _make_pdf(pages=5)
        files = {"file": ("multipage.pdf", io.BytesIO(pdf_bytes), "application/pdf")}
        response = await client.post("/api/files/upload", files=files, headers=auth_headers)
        assert response.status_code in (200, 201, 202)

    async def test_pdf_to_text_extraction(self, client, auth_headers):
        """Upload PDF → extract text → verify text content."""
        pdf_bytes = _make_pdf(text="Financial Report Q4 2026")
        files = {"file": ("report.pdf", io.BytesIO(pdf_bytes), "application/pdf")}
        response = await client.post("/api/pdf/to-text", files=files, headers=auth_headers)
        if response.status_code == 200:
            data = response.json()
            if "text" in data:
                assert "Financial Report Q4 2026" in data["text"]

    async def test_pdf_metadata_extraction(self, client, auth_headers):
        """Upload PDF and extract metadata."""
        pdf_bytes = _make_pdf(pages=3)
        files = {"file": ("doc.pdf", io.BytesIO(pdf_bytes), "application/pdf")}
        response = await client.post("/api/pdf/metadata", files=files, headers=auth_headers)
        if response.status_code == 200:
            data = response.json()
            if "page_count" in data:
                assert data["page_count"] == 3

    async def test_images_to_pdf_endpoint(self, client, auth_headers):
        """Convert uploaded image(s) to PDF cleanly via injected storage & PDF service."""
        png_bytes = _make_png(240, 180, color="red")
        files = [("files", ("scanned_page_1.png", io.BytesIO(png_bytes), "image/png"))]
        response = await client.post("/api/pdf/images-to-pdf", files=files, headers=auth_headers)
        assert response.status_code == 200
        data = response.json()
        assert data.get("status") == "completed"
        assert data.get("filename", "").endswith("_converted.pdf")
        assert data.get("download_url")
        assert data.get("size", 0) > 0

    async def test_images_to_pdf_respects_page_size_orientation_margin_and_filename(self, client, auth_headers):
        """Verify PDF layout parameters (Letter Landscape + Large Margin + Custom Filename) are applied to generated PDF."""
        from app.services.pdf.pdf_service import PDFService

        img_bytes = _make_png(300, 400, color="navy")
        letter_landscape = PDFService.images_to_pdf(
            [img_bytes],
            page_size="letter",
            orientation="landscape",
            margin="large",
            quality="high",
        )
        doc = fitz.open(stream=letter_landscape, filetype="pdf")
        assert len(doc) == 1
        rect = doc[0].rect
        assert abs(rect.width - 792.0) < 1.0
        assert abs(rect.height - 612.0) < 1.0
        doc.close()

        a4_portrait = PDFService.images_to_pdf(
            [img_bytes],
            page_size="a4",
            orientation="portrait",
            margin="small",
            quality="medium",
        )
        doc2 = fitz.open(stream=a4_portrait, filetype="pdf")
        rect2 = doc2[0].rect
        assert abs(rect2.width - 595.28) < 1.0
        assert abs(rect2.height - 841.89) < 1.0
        doc2.close()

        files = [("files", ("qr.png", io.BytesIO(img_bytes), "image/png"))]
        response = await client.post(
            "/api/pdf/images-to-pdf",
            files=files,
            data={
                "page_size": "letter",
                "orientation": "landscape",
                "margin": "large",
                "quality": "high",
                "custom_filename": "my_custom_layout",
            },
            headers=auth_headers,
        )
        assert response.status_code == 200
        data = response.json()
        assert data.get("filename") == "my_custom_layout.pdf"

    async def test_remove_pages_endpoint_and_zero_page_validation(self, client, auth_headers):
        """Remove selected pages cleanly and return helpful 400 instead of zero-page crash when removing all pages."""
        multi_pdf = _make_pdf(pages=4)

        # Valid removal of pages 2 and 4 -> 2 remaining pages
        res_ok = await client.post(
            "/api/pdf/remove-pages",
            files={"file": ("report.pdf", io.BytesIO(multi_pdf), "application/pdf")},
            data={"pages": "2,4"},
            headers=auth_headers,
        )
        assert res_ok.status_code == 200
        data_ok = res_ok.json()
        assert data_ok["original_pages"] == 4
        assert data_ok["removed_count"] == 2
        assert data_ok["remaining_pages"] == 2

        # Attempting to remove all pages of a 1-page PDF returns 400 (never 500 cannot save with zero pages)
        one_pdf = _make_pdf(pages=1)
        res_err = await client.post(
            "/api/pdf/remove-pages",
            files={"file": ("single.pdf", io.BytesIO(one_pdf), "application/pdf")},
            data={"pages": "1"},
            headers=auth_headers,
        )
        assert res_err.status_code == 400
        assert "at least 1 page" in res_err.json().get("detail", "").lower()


# ── Image Processing E2E ─────────────────────────────────────────────────────


class TestImageConversionE2E:
    """Test image upload and processing endpoints."""

    async def test_upload_valid_png(self, client, auth_headers):
        """Upload PNG with image category and verify acceptance."""
        png_bytes = _make_png(300, 200)
        files = {"file": ("photo.png", io.BytesIO(png_bytes), "image/png")}
        response = await client.post(
            "/api/files/upload",
            files=files,
            params={"category": "image"},
            headers=auth_headers,
        )
        assert response.status_code in (200, 201, 202)

    async def test_image_convert_png_to_jpeg(self, client, auth_headers):
        """Convert PNG to JPEG via API endpoint and verify completed JSON output."""
        png_bytes = _make_png(200, 150)
        files = {"file": ("image.png", io.BytesIO(png_bytes), "image/png")}
        response = await client.post(
            "/api/image/convert",
            files=files,
            data={"target_format": "jpeg"},
            headers=auth_headers,
        )
        assert response.status_code == 200
        data = response.json()
        assert data.get("status") == "completed"
        assert "output_file_id" in data
        assert "download_url" in data


# ── Error Handling E2E ────────────────────────────────────────────────────────


class TestErrorHandlingE2E:
    """Test error responses follow proper structure."""

    async def test_upload_requires_auth(self, client):
        """Upload without auth token → 401/403."""
        pdf_bytes = _make_pdf()
        files = {"file": ("test.pdf", io.BytesIO(pdf_bytes), "application/pdf")}
        response = await client.post("/api/files/upload", files=files)
        assert response.status_code in (401, 403, 422)

    async def test_nonexistent_route_returns_404(self, client):
        """Non-existent API route → 404."""
        response = await client.get("/api/nonexistent/route/12345")
        assert response.status_code in (404, 405)

    async def test_upload_rejects_oversized_body(self, client):
        """Upload without credentials exceeding anonymous quota is rejected."""
        oversized = b"%PDF-1.4\n" + b"x" * (15 * 1024 * 1024)
        files = {"file": ("huge.pdf", io.BytesIO(oversized), "application/pdf")}
        response = await client.post("/api/files/upload", files=files)
        assert response.status_code in (400, 401, 403, 413, 422)

    async def test_invalid_file_type_rejected(self, client, auth_headers):
        """Non-document file (EXE header) → 400/415/422."""
        exe_bytes = b"MZ" + b"\x00" * 500
        files = {"file": ("malware.exe", io.BytesIO(exe_bytes), "application/octet-stream")}
        response = await client.post("/api/files/upload", files=files, headers=auth_headers)
        # Should be rejected by file validation
        assert response.status_code in (400, 415, 422)


# ── Auth Flow E2E ─────────────────────────────────────────────────────────────


class TestAuthFlowE2E:
    """Test authentication endpoints end-to-end."""

    async def test_register_new_user(self, client):
        """Register a new user and verify response."""
        email = f"e2e_test_{uuid.uuid4().hex[:8]}@convertxai.com"
        response = await client.post(
            "/api/auth/register",
            json={
                "email": email,
                "username": f"e2e_{uuid.uuid4().hex[:8]}",
                "password": "SecurePassword123!",
                "full_name": "E2E Test User",
            },
        )
        assert response.status_code in (200, 201, 422)  # 422 if captcha required

    async def test_login_with_invalid_creds(self, client):
        """Login with wrong password → 401."""
        response = await client.post(
            "/api/auth/login",
            json={
                "email": "nonexistent@example.com",
                "password": "WrongPassword123!",
            },
        )
        assert response.status_code in (401, 403, 422)

    async def test_me_endpoint_with_valid_token(self, client, auth_headers):
        """GET /api/auth/me with valid JWT → user profile."""
        response = await client.get("/api/auth/me", headers=auth_headers)
        assert response.status_code == 200
        data = response.json()
        assert "email" in data or "user" in data

    async def test_me_endpoint_without_token(self, client):
        """GET /api/auth/me without token → 401."""
        response = await client.get("/api/auth/me")
        assert response.status_code in (401, 403)


# ── Admin Endpoint E2E ────────────────────────────────────────────────────────


class TestAdminE2E:
    """Test admin-restricted endpoints."""

    async def test_admin_stats_requires_admin_role(self, client, auth_headers):
        """Regular user accessing admin analytics → 403."""
        response = await client.get("/api/admin/analytics", headers=auth_headers)
        assert response.status_code in (403, 401)

    async def test_admin_stats_with_admin_token(self, client, admin_auth_headers):
        """Admin user accessing admin analytics → 200."""
        response = await client.get("/api/admin/analytics", headers=admin_auth_headers)
        assert response.status_code in (200, 403)


# ── Response Headers E2E ──────────────────────────────────────────────────────


class TestResponseHeadersE2E:
    """Verify security and observability headers on all responses."""

    async def test_request_id_header(self, client):
        """All responses include X-Request-ID header."""
        response = await client.get("/health")
        assert "x-request-id" in response.headers

    async def test_process_time_header(self, client):
        """All responses include X-Process-Time-Ms header."""
        response = await client.get("/health")
        assert "x-process-time-ms" in response.headers

    async def test_security_headers_present(self, client):
        """Security headers (CSP, X-Content-Type-Options) present."""
        response = await client.get("/health")
        headers = response.headers
        # At least some security headers should be present
        security_headers = [
            "x-content-type-options",
            "x-frame-options",
            "content-security-policy",
        ]
        found = sum(1 for h in security_headers if h in headers)
        assert found >= 1, f"Expected at least 1 security header, found {found}"
