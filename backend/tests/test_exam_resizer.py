"""
Unit tests for the Exam Photo & Signature Resizer feature.
"""
import io
import pytest
from PIL import Image, ImageDraw
from app.services.image.image_service import ImageService


def _create_test_photo(width: int = 800, height: int = 1000) -> bytes:
    """Helper to generate a test portrait photo."""
    img = Image.new("RGB", (width, height), color="#3b82f6")
    draw = ImageDraw.Draw(img)
    # Draw simple face representation
    draw.ellipse([(200, 200), (600, 700)], fill="#fde047", outline="#000000", width=4)
    buf = io.BytesIO()
    img.save(buf, format="JPEG", quality=90)
    return buf.getvalue()


def _create_test_signature(width: int = 600, height: int = 200) -> bytes:
    """Helper to generate a test signature image with paper background shadow."""
    img = Image.new("RGB", (width, height), color="#e2e8f0")
    draw = ImageDraw.Draw(img)
    draw.line([(50, 100), (150, 40), (250, 150), (350, 60), (450, 110), (550, 80)], fill="#1e3a8a", width=6)
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    return buf.getvalue()


def test_exam_photo_resize_dimensions():
    """Verify photo resizing to exact SSC / UPSC dimensions."""
    photo_bytes = _create_test_photo()
    out_bytes, meta = ImageService.exam_resize(
        photo_bytes,
        mode="photo",
        width=350,
        height=450,
        output_format="JPEG",
    )
    assert meta["width"] == 350
    assert meta["height"] == 450
    assert meta["format"] == "JPEG"

    # Verify actual image file
    im = Image.open(io.BytesIO(out_bytes))
    assert im.size == (350, 450)


def test_exam_signature_resize_and_whitening():
    """Verify signature resizing to 140x60 and paper background whitening."""
    sig_bytes = _create_test_signature()
    out_bytes, meta = ImageService.exam_resize(
        sig_bytes,
        mode="signature",
        width=140,
        height=60,
        enhance_signature=True,
        output_format="JPEG",
    )
    assert meta["width"] == 140
    assert meta["height"] == 60

    im = Image.open(io.BytesIO(out_bytes))
    assert im.size == (140, 60)

    # Top-left corner of paper should be whitened (#ffffff / near 255)
    r, g, b = im.getpixel((5, 5))
    assert r > 240 and g > 240 and b > 240


def test_exam_photo_name_and_date_stamp():
    """Verify name and date of photo (DOPO) stamping on the output."""
    photo_bytes = _create_test_photo()
    out_bytes, meta = ImageService.exam_resize(
        photo_bytes,
        mode="photo",
        width=350,
        height=450,
        add_name_date=True,
        candidate_name="BHARATH GUGULOTH",
        photo_date="19/09/2026",
    )
    im = Image.open(io.BytesIO(out_bytes))
    assert im.size == (350, 450)

    # Bottom banner should have white background
    r, g, b = im.getpixel((10, 440))
    assert r > 240 and g > 240 and b > 240


def test_exam_target_kb_bracket():
    """Verify output file size respects target min_kb and max_kb constraints."""
    photo_bytes = _create_test_photo(1200, 1600)
    out_bytes, meta = ImageService.exam_resize(
        photo_bytes,
        mode="photo",
        width=350,
        height=450,
        target_min_kb=20,
        target_max_kb=50,
    )
    size_kb = len(out_bytes) / 1024.0
    # Must be <= 50 KB and >= 20 KB
    assert size_kb <= 50.0
    assert size_kb >= 20.0
    assert meta["file_size_kb"] <= 50.0
    assert meta["file_size_kb"] >= 20.0
