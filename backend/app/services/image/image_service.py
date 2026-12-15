"""
ConvertXAI — Image Service
All image operations using Pillow.
"""

import io
from typing import Any, Dict, Iterable, List, Optional, Tuple, cast

from PIL import ExifTags, Image, ImageDraw, ImageEnhance, ImageFont, ImageOps

# Guard against decompression bombs / pixel-bomb DoS
Image.MAX_IMAGE_PIXELS = 50_000_000
MAX_IMAGE_DIMENSION = 10_000


class ImageService:
    """Handles all image processing operations."""

    SUPPORTED_FORMATS = {"JPEG", "PNG", "WEBP", "GIF", "TIFF", "BMP"}

    @staticmethod
    def _validate_dimensions(width: int, height: int) -> None:
        if width <= 0 or height <= 0 or width > MAX_IMAGE_DIMENSION or height > MAX_IMAGE_DIMENSION:
            raise ValueError(f"Image dimensions must be between 1 and {MAX_IMAGE_DIMENSION} pixels.")

    @staticmethod
    def _open(image_bytes: bytes) -> Image.Image:
        try:
            return Image.open(io.BytesIO(image_bytes))
        except Image.DecompressionBombError as exc:
            raise ValueError("Image exceeds maximum safe pixel resolution limit.") from exc

    @staticmethod
    def _to_bytes(img: Image.Image, fmt: str = "PNG", quality: int = 95) -> bytes:
        buf = io.BytesIO()
        fmt_upper = fmt.upper()
        if fmt_upper == "JPG":
            fmt_upper = "JPEG"
        save_kwargs: Dict[str, Any] = {"format": fmt_upper}
        if fmt_upper in ("JPEG", "WEBP"):
            save_kwargs["quality"] = quality
            if fmt_upper == "JPEG":
                save_kwargs["optimize"] = True
                save_kwargs["subsampling"] = 0
        img.save(buf, **save_kwargs)
        return buf.getvalue()

    # ── Format Conversion ──────────────────────────────────────────────────────

    @staticmethod
    def convert_format(image_bytes: bytes, target_format: str, quality: int = 85) -> bytes:
        """Convert image to target format (JPEG, PNG, WEBP, etc.)."""
        img = Image.open(io.BytesIO(image_bytes))
        target_fmt = target_format.upper()
        if target_fmt == "JPG":
            target_fmt = "JPEG"

        # Convert RGBA, LA, P, CMYK modes for formats that do not support transparency
        if target_fmt in ("JPEG", "BMP") and img.mode in ("RGBA", "LA", "P", "CMYK"):
            if img.mode == "CMYK":
                img = img.convert("RGB")
            else:
                bg = Image.new("RGB", img.size, (255, 255, 255))
                if img.mode == "P":
                    img = img.convert("RGBA")
                bg.paste(img, mask=img.split()[-1] if img.mode == "RGBA" else None)
                img = bg
        elif target_fmt == "PNG" and img.mode == "CMYK":
            img = img.convert("RGB")

        return ImageService._to_bytes(img, target_fmt, quality)

    @staticmethod
    def optimize_and_generate_variants(image_bytes: bytes, max_thumb_size: int = 300) -> dict:
        """
        Production image optimization pipeline:
        1. Compresses original image preserving color accuracy.
        2. Generates ultra-compressed WebP variant for modern browsers (50-80% smaller).
        3. Generates lightweight WebP thumbnail variant for instant UI rendering.
        """
        img = Image.open(io.BytesIO(image_bytes))
        orig_format = img.format or "JPEG"

        # WebP variant
        webp_bytes = ImageService.convert_format(image_bytes, target_format="WEBP", quality=82)

        # Thumbnail variant
        thumb_img = img.copy()
        thumb_img.thumbnail((max_thumb_size, max_thumb_size), Image.Resampling.LANCZOS)
        thumb_bytes = ImageService._to_bytes(thumb_img, fmt="WEBP", quality=75)

        return {
            "original_format": orig_format,
            "original_size": len(image_bytes),
            "webp_variant": webp_bytes,
            "webp_size": len(webp_bytes),
            "thumbnail_variant": thumb_bytes,
            "thumbnail_size": len(thumb_bytes),
        }

    # ── Crop ──────────────────────────────────────────────────────────────────

    @staticmethod
    def crop(image_bytes: bytes, x: int, y: int, width: int, height: int) -> bytes:
        """Crop image to specified rectangle."""
        if x < 0 or y < 0:
            raise ValueError("Crop coordinates x and y must be non-negative.")
        ImageService._validate_dimensions(width, height)
        img = ImageService._open(image_bytes)
        cropped = img.crop((x, y, x + width, y + height))
        return ImageService._to_bytes(cropped, img.format or "PNG")

    @staticmethod
    def crop_aspect_ratio(image_bytes: bytes, aspect_w: float, aspect_h: float) -> bytes:
        """Crop image to given aspect ratio (centered)."""
        img = Image.open(io.BytesIO(image_bytes))
        img_w, img_h = img.size
        target_ratio = aspect_w / aspect_h
        current_ratio = img_w / img_h

        if current_ratio > target_ratio:
            new_w = int(img_h * target_ratio)
            left = (img_w - new_w) // 2
            box = (left, 0, left + new_w, img_h)
        else:
            new_h = int(img_w / target_ratio)
            top = (img_h - new_h) // 2
            box = (0, top, img_w, top + new_h)

        cropped = img.crop(box)
        return ImageService._to_bytes(cropped, img.format or "PNG")

    # ── Resize ────────────────────────────────────────────────────────────────

    @staticmethod
    def resize(image_bytes: bytes, width: int, height: int, keep_aspect: bool = True) -> bytes:
        """Resize image to given dimensions."""
        ImageService._validate_dimensions(width, height)
        img = ImageService._open(image_bytes)
        if keep_aspect:
            img.thumbnail((width, height), Image.Resampling.LANCZOS)
        else:
            img = img.resize((width, height), Image.Resampling.LANCZOS)
        return ImageService._to_bytes(img, img.format or "PNG")

    # ── Rotate & Flip ─────────────────────────────────────────────────────────

    @staticmethod
    def rotate(image_bytes: bytes, angle: float, expand: bool = True) -> bytes:
        """Rotate image clockwise by given angle."""
        img = Image.open(io.BytesIO(image_bytes))
        # PIL rotate angle is counter-clockwise by convention; negate to achieve clockwise rotation
        rotated = img.rotate(-angle, expand=expand, resample=Image.Resampling.BICUBIC)
        return ImageService._to_bytes(rotated, img.format or "PNG")

    @staticmethod
    def flip(image_bytes: bytes, direction: str = "horizontal") -> bytes:
        """Flip image horizontally or vertically."""
        img = Image.open(io.BytesIO(image_bytes))
        if direction == "horizontal":
            flipped = ImageOps.mirror(img)
        else:
            flipped = ImageOps.flip(img)
        return ImageService._to_bytes(flipped, img.format or "PNG")

    # ── Compress ──────────────────────────────────────────────────────────────

    @staticmethod
    def compress(
        image_bytes: bytes, quality: int = 70, max_dimension: Optional[int] = None, target_kb: Optional[int] = None
    ) -> bytes:
        """Compress image by reducing quality, optionally targeting a maximum KB limit, and optionally resizing."""
        img = Image.open(io.BytesIO(image_bytes))
        if max_dimension:
            img.thumbnail((max_dimension, max_dimension), Image.Resampling.LANCZOS)
        # Determine output format
        fmt = img.format or "JPEG"
        if fmt not in ("JPEG", "WEBP"):
            fmt = "JPEG"

        base_img = img.convert("RGB") if fmt == "JPEG" and img.mode in ("RGBA", "P") else img
        result_bytes = ImageService._to_bytes(base_img, fmt, quality)

        if target_kb is not None and target_kb > 0:
            target_kb = max(10, target_kb)
            target_bytes = target_kb * 1024
        else:
            target_bytes = None
        if not target_bytes or len(result_bytes) <= target_bytes:
            return result_bytes

        # Target KB optimization loop:
        # Step down quality progressively
        curr_quality = min(quality, 85)
        while curr_quality >= 15 and len(result_bytes) > target_bytes:
            curr_quality -= 10
            result_bytes = ImageService._to_bytes(base_img, fmt, max(curr_quality, 10))

        # If still exceeding target_bytes, downscale dimensions
        curr_w, curr_h = base_img.size
        scaled_img = base_img
        while len(result_bytes) > target_bytes and curr_w > 120 and curr_h > 120:
            curr_w = int(curr_w * 0.85)
            curr_h = int(curr_h * 0.85)
            scaled_img = base_img.resize((curr_w, curr_h), Image.Resampling.LANCZOS)
            result_bytes = ImageService._to_bytes(scaled_img, fmt, max(curr_quality, 25))

        return result_bytes

    # ── Enhancement ───────────────────────────────────────────────────────────

    @staticmethod
    def enhance(
        image_bytes: bytes,
        brightness: float = 1.0,
        contrast: float = 1.0,
        sharpness: float = 1.0,
        saturation: float = 1.0,
    ) -> bytes:
        """Apply enhancement filters to image."""
        img = Image.open(io.BytesIO(image_bytes))
        if brightness != 1.0:
            img = ImageEnhance.Brightness(img).enhance(brightness)
        if contrast != 1.0:
            img = ImageEnhance.Contrast(img).enhance(contrast)
        if sharpness != 1.0:
            img = ImageEnhance.Sharpness(img).enhance(sharpness)
        if saturation != 1.0:
            img = ImageEnhance.Color(img).enhance(saturation)
        return ImageService._to_bytes(img, img.format or "PNG")

    # ── Metadata ──────────────────────────────────────────────────────────────

    @staticmethod
    def remove_metadata(image_bytes: bytes) -> bytes:
        """Strip all EXIF/metadata from image."""
        img = Image.open(io.BytesIO(image_bytes))
        # Create new image without metadata
        clean = Image.new(img.mode, img.size)
        clean.putdata(list(cast(Iterable[Any], img.getdata())))
        fmt = img.format or "JPEG"
        return ImageService._to_bytes(clean, fmt)

    @staticmethod
    def get_image_info(image_bytes: bytes) -> dict:
        """Return image metadata: size, format, mode, EXIF."""
        img = Image.open(io.BytesIO(image_bytes))
        info: Dict[str, Any] = {
            "width": img.width,
            "height": img.height,
            "format": img.format,
            "mode": img.mode,
            "size_bytes": len(image_bytes),
        }
        try:
            exif_data = img.getexif() or {}
            info["exif"] = {str(ExifTags.TAGS.get(k, k)): str(v) for k, v in exif_data.items() if k in ExifTags.TAGS}
        except Exception:
            info["exif"] = {}
        return info

    # ── Multiple Images to PDF ────────────────────────────────────────────────

    @staticmethod
    def images_to_pdf(image_bytes_list: List[bytes]) -> bytes:
        """Combine multiple images into a PDF."""
        if not image_bytes_list:
            raise ValueError("No images provided")
        images = [Image.open(io.BytesIO(b)).convert("RGB") for b in image_bytes_list]
        buf = io.BytesIO()
        images[0].save(buf, format="PDF", save_all=True, append_images=images[1:])
        return buf.getvalue()

    # ── Exam Photo & Signature Resize Studio ─────────────────────────────────

    @staticmethod
    def exam_resize(
        image_bytes: bytes,
        mode: str = "photo",
        width: int = 350,
        height: int = 450,
        crop_box: Optional[Tuple[int, int, int, int]] = None,
        target_min_kb: Optional[int] = None,
        target_max_kb: Optional[int] = None,
        enhance_signature: bool = False,
        add_name_date: bool = False,
        candidate_name: Optional[str] = None,
        photo_date: Optional[str] = None,
        dpi: int = 300,
        output_format: str = "JPEG",
    ) -> Tuple[bytes, dict]:
        """
        Specialized exam and government portal resizer for photos and signatures.
        Handles aspect-locked cropping, exact dimensions, signature background whitening,
        name & date stamping, and target KB bracket optimization.
        """
        width = max(20, min(4000, width))
        height = max(20, min(4000, height))
        dpi = max(72, min(600, dpi))

        img = Image.open(io.BytesIO(image_bytes))
        img = ImageOps.exif_transpose(img) or img

        # Flatten transparency to clean white background
        if img.mode not in ("RGB", "L"):
            if img.mode in ("RGBA", "LA", "P"):
                bg = Image.new("RGB", img.size, (255, 255, 255))
                if img.mode == "P":
                    img = img.convert("RGBA")
                bg.paste(img, mask=img.split()[-1] if "A" in img.mode else None)
                img = bg
            else:
                img = img.convert("RGB")
        elif img.mode == "L":
            img = img.convert("RGB")

        # 1. Cropping & Framing
        has_crop_box = crop_box and len(crop_box) == 4 and crop_box[2] > 0 and crop_box[3] > 0
        if has_crop_box:
            cx, cy, cw, ch = crop_box  # type: ignore[misc]
            cx = max(0, min(img.width - 1, cx))
            cy = max(0, min(img.height - 1, cy))
            cw = max(1, min(img.width - cx, cw))
            ch = max(1, min(img.height - cy, ch))
            img = img.crop((cx, cy, cx + cw, cy + ch))
        elif mode != "signature":
            # Auto aspect-crop photos with upper bias when cropping height so faces stay centered
            target_ratio = width / max(1, height)
            current_ratio = img.width / max(1, img.height)
            if abs(current_ratio - target_ratio) > 0.01:
                if current_ratio > target_ratio:
                    new_w = max(1, int(img.height * target_ratio))
                    left = max(0, (img.width - new_w) // 2)
                    img = img.crop((left, 0, left + new_w, img.height))
                else:
                    new_h = max(1, int(img.width / target_ratio))
                    top = max(0, (img.height - new_h) // 3)
                    img = img.crop((0, top, img.width, top + new_h))

        # 2. Signature Enhancement (clean paper shadows & boost pen contrast)
        if enhance_signature:
            gray = img.convert("L")
            gray = ImageOps.autocontrast(gray, cutoff=2)
            lut = []
            for i in range(256):
                if i > 185:
                    lut.append(255)
                elif i < 110:
                    lut.append(max(0, int(i * 0.75)))
                else:
                    t = (i - 110) / 75.0
                    lut.append(min(255, max(0, int(80 + t * 175))))
            img = gray.point(lut).convert("RGB")

        # 3. High-Quality Resize (contain-pad signatures on pure white so strokes never clip)
        if mode == "signature" and not has_crop_box:
            img = ImageOps.pad(
                img,
                (width, height),
                method=Image.Resampling.LANCZOS,
                color=(255, 255, 255),
                centering=(0.5, 0.5),
            )
        else:
            img = img.resize((width, height), Image.Resampling.LANCZOS)

        # 4. Name & Date of Photo (DOPO) stamping (for exam photos only)
        if mode != "signature" and add_name_date and (candidate_name or photo_date):
            banner_h = max(32, int(height * 0.18))
            draw = ImageDraw.Draw(img)
            # White banner at bottom with dark top border
            draw.rectangle([(0, height - banner_h), (width, height)], fill=(255, 255, 255))
            draw.line([(0, height - banner_h), (width, height - banner_h)], fill=(20, 20, 20), width=1)

            def _load_stamp_font(size: int):
                for fname in (
                    "arialbd.ttf",
                    "arial.ttf",
                    "DejaVuSans-Bold.ttf",
                    "DejaVuSans.ttf",
                ):
                    try:
                        return ImageFont.truetype(fname, size=size)
                    except Exception:
                        continue
                try:
                    return ImageFont.load_default(size=size)
                except Exception:
                    return ImageFont.load_default()

            lines = []
            if candidate_name and candidate_name.strip():
                lines.append(candidate_name.strip().upper())
            if photo_date and photo_date.strip():
                lines.append(f"DOPO: {photo_date.strip()}")

            font_size = max(10, int(banner_h * 0.34))
            font = _load_stamp_font(font_size)
            max_text_width = max(16, width - 12)
            while font_size > 8 and lines:
                too_wide = any(
                    (draw.textbbox((0, 0), line, font=font)[2] - draw.textbbox((0, 0), line, font=font)[0])
                    > max_text_width
                    for line in lines
                )
                if not too_wide:
                    break
                font_size -= 1
                font = _load_stamp_font(font_size)

            if len(lines) == 1:
                draw.text((width // 2, height - banner_h // 2), lines[0], fill=(0, 0, 0), font=font, anchor="mm")
            elif len(lines) >= 2:
                draw.text(
                    (width // 2, height - banner_h + int(banner_h * 0.30)),
                    lines[0],
                    fill=(0, 0, 0),
                    font=font,
                    anchor="mm",
                )
                draw.text(
                    (width // 2, height - banner_h + int(banner_h * 0.72)),
                    lines[1],
                    fill=(0, 0, 0),
                    font=font,
                    anchor="mm",
                )

        # 5. Output encoding and Target KB bracket optimization
        fmt = output_format.upper()
        if fmt in ("JPG", "JPEG"):
            fmt = "JPEG"
        elif fmt == "PNG":
            fmt = "PNG"
        elif fmt == "WEBP":
            fmt = "WEBP"
        else:
            fmt = "JPEG"

        def _encode_with(q: int, *, subsampling: Optional[int] = None, optimize: bool = True) -> bytes:
            b = io.BytesIO()
            save_args: dict = {"format": fmt, "quality": q, "dpi": (dpi, dpi)}
            if fmt == "JPEG":
                save_args["optimize"] = optimize
                if subsampling is not None:
                    save_args["subsampling"] = subsampling
            img.save(b, **save_args)
            return b.getvalue()

        best_bytes: Optional[bytes] = None
        selected_quality = 85

        if fmt in ("JPEG", "WEBP"):
            max_bytes = target_max_kb * 1024 if target_max_kb else None
            min_bytes = target_min_kb * 1024 if target_min_kb else None

            if min_bytes and max_bytes and min_bytes > max_bytes:
                min_bytes = max_bytes

            # Binary search highest quality in [1, 96] whose encoded size <= max_bytes
            lo, hi = 1, 96
            while lo <= hi:
                mid = (lo + hi) // 2
                candidate = _encode_with(mid)
                if max_bytes is not None and len(candidate) > max_bytes:
                    hi = mid - 1
                else:
                    best_bytes = candidate
                    selected_quality = mid
                    lo = mid + 1

            if best_bytes is None:
                best_bytes = _encode_with(1, subsampling=2 if fmt == "JPEG" else None)
                selected_quality = 1

            # If still below min_bytes, try higher chroma fidelity first, then safe COM padding
            if min_bytes and fmt == "JPEG" and len(best_bytes) < min_bytes:
                for q_try in (96, 98, 100):
                    cand = _encode_with(q_try, subsampling=0, optimize=False)
                    if max_bytes is None or len(cand) <= max_bytes:
                        best_bytes = cand
                        selected_quality = q_try
                        if len(best_bytes) >= min_bytes:
                            break

                if len(best_bytes) < min_bytes:
                    while len(best_bytes) < min_bytes:
                        remaining = min_bytes - len(best_bytes)
                        # Minimum JPEG COM segment overhead is 4 bytes (FF FE + 2-byte length >= 2)
                        chunk_size = min(max(remaining - 4, 0), 65000)
                        if max_bytes is not None and len(best_bytes) + chunk_size + 4 > max_bytes:
                            chunk_size = max(0, max_bytes - len(best_bytes) - 4)
                            if chunk_size == 0:
                                break
                        com_header = b"\xff\xfe" + (chunk_size + 2).to_bytes(2, "big")
                        com_payload = b" " * chunk_size
                        best_bytes = best_bytes[:2] + com_header + com_payload + best_bytes[2:]
                        if max_bytes is not None and len(best_bytes) >= max_bytes:
                            break
        else:
            # PNG (Lossless)
            buf = io.BytesIO()
            img.save(buf, format="PNG", dpi=(dpi, dpi), optimize=True)
            best_bytes = buf.getvalue()

        actual_size_kb = round(len(best_bytes) / 1024.0, 2)
        meta = {
            "mode": mode,
            "width": width,
            "height": height,
            "dpi": dpi,
            "quality": selected_quality,
            "file_size_kb": actual_size_kb,
            "format": fmt,
        }
        return best_bytes, meta
