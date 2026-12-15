"""
ConvertXAI — Image Service Real Integration Tests
Tests the actual ImageService with real image processing — no mocks.
"""

import io

import fitz
import pytest
from app.services.image.image_service import ImageService
from PIL import Image


def _create_rgb_image(width: int = 200, height: int = 150, color: str = "red") -> bytes:
    """Create a real RGB JPEG image in memory."""
    img = Image.new("RGB", (width, height), color=color)
    buf = io.BytesIO()
    img.save(buf, format="JPEG", quality=95)
    return buf.getvalue()


def _create_rgba_image(width: int = 200, height: int = 150) -> bytes:
    """Create a real RGBA PNG image with transparency."""
    img = Image.new("RGBA", (width, height), (255, 0, 0, 128))
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    return buf.getvalue()


def _create_png_image(width: int = 200, height: int = 150, color: str = "blue") -> bytes:
    """Create a real RGB PNG image."""
    img = Image.new("RGB", (width, height), color=color)
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    return buf.getvalue()


# ── Format Conversion Tests ───────────────────────────────────────────────────


class TestImageFormatConversion:
    def test_jpeg_to_png_conversion(self):
        """Convert JPEG to PNG and verify format."""
        jpeg_bytes = _create_rgb_image(100, 100)
        png_bytes = ImageService.convert_format(jpeg_bytes, "PNG")
        img = Image.open(io.BytesIO(png_bytes))
        assert img.format == "PNG"
        assert img.size == (100, 100)

    def test_png_to_jpeg_conversion(self):
        """Convert PNG to JPEG and verify format."""
        png_bytes = _create_png_image(120, 80)
        jpeg_bytes = ImageService.convert_format(png_bytes, "JPEG", quality=85)
        img = Image.open(io.BytesIO(jpeg_bytes))
        assert img.format == "JPEG"
        assert img.size == (120, 80)

    def test_png_to_webp_conversion(self):
        """Convert PNG to WebP and verify format."""
        png_bytes = _create_png_image(150, 100)
        webp_bytes = ImageService.convert_format(png_bytes, "WEBP", quality=80)
        img = Image.open(io.BytesIO(webp_bytes))
        assert img.format == "WEBP"
        assert img.size == (150, 100)

    def test_rgba_to_jpeg_flattens_transparency(self):
        """RGBA PNG converted to JPEG should flatten alpha to white background."""
        rgba_bytes = _create_rgba_image(100, 100)
        jpeg_bytes = ImageService.convert_format(rgba_bytes, "JPEG")
        img = Image.open(io.BytesIO(jpeg_bytes))
        assert img.format == "JPEG"
        assert img.mode == "RGB"
        assert img.size == (100, 100)

    def test_jpg_alias_maps_to_jpeg(self):
        """'JPG' target format should map to JPEG correctly."""
        png_bytes = _create_png_image(50, 50)
        result = ImageService.convert_format(png_bytes, "JPG")
        img = Image.open(io.BytesIO(result))
        assert img.format == "JPEG"

    def test_png_to_bmp_conversion(self):
        """Convert PNG to BMP."""
        png_bytes = _create_png_image(60, 40)
        bmp_bytes = ImageService.convert_format(png_bytes, "BMP")
        img = Image.open(io.BytesIO(bmp_bytes))
        assert img.format == "BMP"
        assert img.size == (60, 40)

    def test_png_to_tiff_conversion(self):
        """Convert PNG to TIFF."""
        png_bytes = _create_png_image(80, 60)
        tiff_bytes = ImageService.convert_format(png_bytes, "TIFF")
        img = Image.open(io.BytesIO(tiff_bytes))
        assert img.format == "TIFF"


# ── Crop Tests ────────────────────────────────────────────────────────────────


class TestImageCrop:
    def test_crop_rectangle(self):
        """Crop a 200x150 image to 100x100 starting at (10, 10)."""
        img_bytes = _create_rgb_image(200, 150)
        cropped = ImageService.crop(img_bytes, x=10, y=10, width=100, height=100)
        img = Image.open(io.BytesIO(cropped))
        assert img.size == (100, 100)

    def test_crop_aspect_ratio_landscape_to_square(self):
        """Crop landscape image to 1:1 aspect ratio."""
        img_bytes = _create_rgb_image(400, 200)
        cropped = ImageService.crop_aspect_ratio(img_bytes, 1, 1)
        img = Image.open(io.BytesIO(cropped))
        assert img.width == img.height

    def test_crop_aspect_ratio_portrait_to_widescreen(self):
        """Crop portrait image to 16:9 aspect ratio."""
        img_bytes = _create_rgb_image(200, 400)
        cropped = ImageService.crop_aspect_ratio(img_bytes, 16, 9)
        img = Image.open(io.BytesIO(cropped))
        ratio = img.width / img.height
        assert abs(ratio - 16 / 9) < 0.1


# ── Resize Tests ──────────────────────────────────────────────────────────────


class TestImageResize:
    def test_resize_exact_dimensions(self):
        """Resize to exact dimensions without keeping aspect ratio."""
        img_bytes = _create_rgb_image(400, 300)
        resized = ImageService.resize(img_bytes, 100, 100, keep_aspect=False)
        img = Image.open(io.BytesIO(resized))
        assert img.size == (100, 100)

    def test_resize_with_aspect_ratio(self):
        """Resize with aspect ratio preservation (thumbnail mode)."""
        img_bytes = _create_rgb_image(400, 200)
        resized = ImageService.resize(img_bytes, 100, 100, keep_aspect=True)
        img = Image.open(io.BytesIO(resized))
        # Should fit within 100x100 while keeping 2:1 ratio
        assert img.width <= 100
        assert img.height <= 100
        assert img.width == 100  # Width constrained
        assert img.height == 50  # Height adjusted to maintain ratio


# ── Rotate & Flip Tests ──────────────────────────────────────────────────────


class TestImageRotateFlip:
    def test_rotate_90_degrees(self):
        """Rotate 200x100 image by 90° → expect expanded canvas."""
        img_bytes = _create_rgb_image(200, 100)
        rotated = ImageService.rotate(img_bytes, 90, expand=True)
        img = Image.open(io.BytesIO(rotated))
        # 90° rotation of 200x100 → 100x200
        assert img.width == 100
        assert img.height == 200

    def test_flip_horizontal(self):
        """Flip image horizontally preserves dimensions."""
        img_bytes = _create_rgb_image(200, 100)
        flipped = ImageService.flip(img_bytes, "horizontal")
        img = Image.open(io.BytesIO(flipped))
        assert img.size == (200, 100)

    def test_flip_vertical(self):
        """Flip image vertically preserves dimensions."""
        img_bytes = _create_rgb_image(200, 100)
        flipped = ImageService.flip(img_bytes, "vertical")
        img = Image.open(io.BytesIO(flipped))
        assert img.size == (200, 100)


# ── Compress Tests ────────────────────────────────────────────────────────────


class TestImageCompress:
    def test_compress_reduces_size(self):
        """Compression at quality=30 should produce smaller output than quality=95."""
        img_bytes = _create_rgb_image(500, 400, color="green")
        compressed = ImageService.compress(img_bytes, quality=30)
        assert len(compressed) < len(img_bytes)
        # Verify still a valid image
        img = Image.open(io.BytesIO(compressed))
        assert img.size[0] > 0

    def test_compress_with_target_kb(self):
        """Compress to target KB bracket."""
        # Create a larger image to have meaningful compression
        img = Image.new("RGB", (800, 600), color="red")
        buf = io.BytesIO()
        img.save(buf, format="JPEG", quality=95)
        large_bytes = buf.getvalue()

        compressed = ImageService.compress(large_bytes, quality=85, target_kb=15)
        size_kb = len(compressed) / 1024.0
        assert size_kb <= 20  # Allow some tolerance

    def test_compress_with_max_dimension(self):
        """Compress with max dimension resizing."""
        img_bytes = _create_rgb_image(1000, 800)
        compressed = ImageService.compress(img_bytes, quality=70, max_dimension=200)
        img = Image.open(io.BytesIO(compressed))
        assert img.width <= 200
        assert img.height <= 200


# ── Enhancement Tests ─────────────────────────────────────────────────────────


class TestImageEnhance:
    def test_brightness_enhancement(self):
        """Brightness adjustment produces valid output."""
        img_bytes = _create_rgb_image(100, 100)
        enhanced = ImageService.enhance(img_bytes, brightness=1.5)
        img = Image.open(io.BytesIO(enhanced))
        assert img.size == (100, 100)

    def test_multiple_enhancements(self):
        """Apply all enhancement factors simultaneously."""
        img_bytes = _create_rgb_image(100, 100)
        enhanced = ImageService.enhance(img_bytes, brightness=1.2, contrast=1.3, sharpness=1.5, saturation=0.8)
        img = Image.open(io.BytesIO(enhanced))
        assert img.size == (100, 100)
        assert len(enhanced) > 0


# ── Metadata Tests ────────────────────────────────────────────────────────────


class TestImageMetadata:
    def test_get_image_info(self):
        """Get metadata from an image."""
        img_bytes = _create_rgb_image(300, 200)
        info = ImageService.get_image_info(img_bytes)
        assert info["width"] == 300
        assert info["height"] == 200
        assert info["format"] == "JPEG"
        assert info["mode"] == "RGB"
        assert info["size_bytes"] == len(img_bytes)

    def test_remove_metadata(self):
        """Strip metadata from image."""
        img_bytes = _create_rgb_image(100, 100)
        clean_bytes = ImageService.remove_metadata(img_bytes)
        img = Image.open(io.BytesIO(clean_bytes))
        assert img.size == (100, 100)


# ── Images to PDF Tests ──────────────────────────────────────────────────────


class TestImagesToPDF:
    def test_single_image_to_pdf(self):
        """Convert single image to 1-page PDF."""
        img_bytes = _create_rgb_image(200, 300)
        pdf_bytes = ImageService.images_to_pdf([img_bytes])
        doc = fitz.open(stream=pdf_bytes, filetype="pdf")
        assert doc.page_count == 1
        doc.close()

    def test_multiple_images_to_pdf(self):
        """Convert 3 images to a 3-page PDF."""
        images = [
            _create_rgb_image(200, 300, "red"),
            _create_rgb_image(200, 300, "green"),
            _create_rgb_image(200, 300, "blue"),
        ]
        pdf_bytes = ImageService.images_to_pdf(images)
        doc = fitz.open(stream=pdf_bytes, filetype="pdf")
        assert doc.page_count == 3
        doc.close()

    def test_empty_images_raises_error(self):
        """Empty image list should raise ValueError."""
        with pytest.raises(ValueError, match="No images"):
            ImageService.images_to_pdf([])


# ── Optimization Variants Tests ──────────────────────────────────────────────


class TestImageOptimization:
    def test_optimize_and_generate_variants(self):
        """Generate WebP and thumbnail variants from an image."""
        img_bytes = _create_rgb_image(600, 400)
        result = ImageService.optimize_and_generate_variants(img_bytes, max_thumb_size=150)

        assert "webp_variant" in result
        assert "thumbnail_variant" in result
        assert result["original_size"] == len(img_bytes)
        assert result["webp_size"] > 0
        assert result["thumbnail_size"] > 0

        # WebP variant should be a valid image
        webp_img = Image.open(io.BytesIO(result["webp_variant"]))
        assert webp_img.format == "WEBP"

        # Thumbnail should be smaller than max_thumb_size
        thumb_img = Image.open(io.BytesIO(result["thumbnail_variant"]))
        assert thumb_img.width <= 150
        assert thumb_img.height <= 150


# ── Edge Case Tests ──────────────────────────────────────────────────────────


class TestImageEdgeCases:
    def test_1x1_pixel_image(self):
        """Process a 1x1 pixel image without errors."""
        img_bytes = _create_rgb_image(1, 1)
        info = ImageService.get_image_info(img_bytes)
        assert info["width"] == 1
        assert info["height"] == 1

    def test_large_image_resize(self):
        """Resize a 2000x2000 image down to 50x50."""
        img = Image.new("RGB", (2000, 2000), color="purple")
        buf = io.BytesIO()
        img.save(buf, format="JPEG", quality=50)
        large_bytes = buf.getvalue()

        resized = ImageService.resize(large_bytes, 50, 50, keep_aspect=False)
        img_out = Image.open(io.BytesIO(resized))
        assert img_out.size == (50, 50)

    def test_grayscale_to_jpeg(self):
        """Convert grayscale (mode L) image to JPEG."""
        img = Image.new("L", (100, 100), color=128)
        buf = io.BytesIO()
        img.save(buf, format="PNG")
        gray_bytes = buf.getvalue()

        result = ImageService.convert_format(gray_bytes, "JPEG")
        out = Image.open(io.BytesIO(result))
        assert out.format == "JPEG"
