"""
ConvertXAI — PDF Editor Engine
Modular sub-engine for editing, enhancing, and optimizing PDFs:
- Repair PDF
- Crop margins
- Rotate pages
- Compress and optimize file size
- Add customizable watermarks
- Add page numbers
- Extract and update PDF metadata
"""

import io
from typing import List, Optional

import fitz  # PyMuPDF


class PDFEditorEngine:
    """Sub-engine handling editing, cropping, compression, watermarking, page numbers, and metadata."""

    @staticmethod
    def repair_pdf(pdf_bytes: bytes) -> bytes:
        """Repair and rebuild damaged PDF documents."""
        doc = fitz.open(stream=pdf_bytes, filetype="pdf")
        bio = io.BytesIO()
        doc.save(bio, deflate=True, garbage=4, clean=True)
        doc.close()
        return bio.getvalue()

    @staticmethod
    def crop_pdf(
        pdf_bytes: bytes,
        margin_pt: float = 36.0,
        top_pt: Optional[float] = None,
        bottom_pt: Optional[float] = None,
        left_pt: Optional[float] = None,
        right_pt: Optional[float] = None,
    ) -> bytes:
        """Crop margins of all pages in a PDF or uploaded photo/image."""
        try:
            doc = fitz.open(stream=pdf_bytes, filetype="pdf")
            if not doc.is_pdf:
                doc.close()
                img_doc = fitz.open(stream=pdf_bytes)
                converted_bytes = img_doc.convert_to_pdf()
                img_doc.close()
                doc = fitz.open(stream=converted_bytes, filetype="pdf")
        except Exception:
            # Auto-convert uploaded photo/image files into a valid PDF
            img_doc = fitz.open(stream=pdf_bytes)
            converted_bytes = img_doc.convert_to_pdf()
            img_doc.close()
            doc = fitz.open(stream=converted_bytes, filetype="pdf")

        m_top = float(top_pt if top_pt is not None else margin_pt)
        m_bottom = float(bottom_pt if bottom_pt is not None else margin_pt)
        m_left = float(left_pt if left_pt is not None else margin_pt)
        m_right = float(right_pt if right_pt is not None else margin_pt)

        for page in doc:
            rect = page.rect
            # ensure valid crop box: check that margins leave at least 20pt width & height
            if rect.width > (m_left + m_right + 10) and rect.height > (m_top + m_bottom + 10):
                new_rect = fitz.Rect(rect.x0 + m_left, rect.y0 + m_top, rect.x1 - m_right, rect.y1 - m_bottom)
                page.set_cropbox(new_rect)
        bio = io.BytesIO()
        doc.save(bio, deflate=True)
        doc.close()
        return bio.getvalue()

    @staticmethod
    def rotate_pdf(pdf_bytes: bytes, rotation: int = 90, pages: Optional[List[int]] = None) -> bytes:
        """Rotate PDF pages. rotation: 90, 180, 270."""
        try:
            doc = fitz.open(stream=pdf_bytes, filetype="pdf")
        except Exception:
            # Auto-convert uploaded photo/image files into a valid PDF
            img_doc = fitz.open(stream=pdf_bytes)
            converted_bytes = img_doc.convert_to_pdf()
            doc = fitz.open(stream=converted_bytes, filetype="pdf")

        target_pages = pages if pages else list(range(len(doc)))
        for pg in target_pages:
            if 0 <= pg < len(doc):
                page = doc[pg]
                page.set_rotation((page.rotation + rotation) % 360)
        buf = io.BytesIO()
        doc.save(buf)
        doc.close()
        return buf.getvalue()

    @staticmethod
    def compress_pdf(pdf_bytes: bytes, quality: int = 75, target_kb: Optional[int] = None) -> bytes:
        """Compress PDF safely by rewriting embedded images via PyMuPDF native rewriter and deflating redundant objects without creating black blocks."""
        # Step 1: Lossless deflation and garbage collection
        doc = fitz.open(stream=pdf_bytes, filetype="pdf")
        buf = io.BytesIO()
        doc.save(
            buf,
            garbage=4,
            deflate=True,
            deflate_images=True,
            deflate_fonts=True,
            clean=True,
        )
        deflated_bytes = buf.getvalue()

        # Safely clamp target_kb to at least 25 KB to prevent PDF structural breakage
        if target_kb is not None and target_kb > 0:
            target_kb = max(25, target_kb)
            target_bytes = target_kb * 1024
        else:
            target_bytes = None

        # If already within target, return early
        if target_bytes and len(deflated_bytes) <= target_bytes:
            doc.close()
            return deflated_bytes

        # Determine target image quality for rewrite_images (25 - 85)
        target_quality = min(max(quality, 25), 85)
        if target_bytes and len(deflated_bytes) > target_bytes:
            ratio = target_bytes / len(deflated_bytes)
            if ratio < 0.35:
                target_quality = 30
            elif ratio < 0.6:
                target_quality = 45
            elif ratio < 0.8:
                target_quality = 60
            else:
                target_quality = 70

        # Step 2: Native image rewriting (preserves SMasks, color spaces, transparency, and prevents black boxes)
        best_bytes = deflated_bytes
        try:
            doc_rewrite = fitz.open(stream=pdf_bytes, filetype="pdf")
            if hasattr(doc_rewrite, "rewrite_images"):
                doc_rewrite.rewrite_images(quality=target_quality)
            buf2 = io.BytesIO()
            doc_rewrite.save(
                buf2,
                garbage=4,
                deflate=True,
                deflate_images=True,
                deflate_fonts=True,
                clean=True,
            )
            rewritten_bytes = buf2.getvalue()
            doc_rewrite.close()

            if len(rewritten_bytes) < len(deflated_bytes):
                best_bytes = rewritten_bytes
        except Exception:
            pass

        doc.close()

        # Guarantee output is never larger than input
        if len(best_bytes) > len(pdf_bytes):
            return pdf_bytes

        return best_bytes

    @staticmethod
    def add_watermark(
        pdf_bytes: bytes,
        text: str = "CONFIDENTIAL",
        mode: str = "continuous",
        font_size: int = 32,
        color: str = "#64748b",
        opacity: float = 0.3,
        rotation: int = 45,
        h_spacing: int = 50,
        v_spacing: int = 50,
        layer: str = "background",
    ) -> bytes:
        """Add a continuous background, dense mesh, or single center watermark to all PDF pages."""
        try:
            doc = fitz.open(stream=pdf_bytes, filetype="pdf")
        except Exception:
            img_doc = fitz.open(stream=pdf_bytes)
            converted = img_doc.convert_to_pdf()
            doc = fitz.open(stream=converted, filetype="pdf")

        # Parse color to float RGB tuple (0.0 to 1.0)
        c = (color or "gray").strip().lower()
        named_colors = {
            "gray": (0.5, 0.5, 0.5),
            "black": (0.1, 0.1, 0.1),
            "red": (0.9, 0.2, 0.2),
            "blue": (0.15, 0.4, 0.9),
            "green": (0.1, 0.65, 0.3),
            "amber": (0.85, 0.5, 0.0),
        }
        if c in named_colors:
            color_tuple = named_colors[c]
        elif c.startswith("#"):
            hex_str = c.lstrip("#")
            if len(hex_str) == 3:
                hex_str = "".join([ch * 2 for ch in hex_str])
            if len(hex_str) == 6:
                color_tuple = tuple(int(hex_str[i : i + 2], 16) / 255.0 for i in (0, 2, 4))
            else:
                color_tuple = (0.5, 0.5, 0.5)
        else:
            color_tuple = (0.5, 0.5, 0.5)

        fill_opacity = max(0.05, min(1.0, float(opacity)))
        m = fitz.Matrix(-float(rotation))
        is_overlay = layer == "foreground"

        for page in doc:
            w = page.rect.width
            h = page.rect.height

            if mode == "single":
                # Single center stamp
                center_x = w / 2
                center_y = h / 2
                text_w = fitz.get_text_length(text, fontname="helv", fontsize=font_size * 1.5)
                pt = fitz.Point(max(20, center_x - text_w / 2), center_y)
                page.insert_text(
                    pt,
                    text,
                    fontsize=font_size * 1.5,
                    fontname="helv",
                    color=color_tuple,
                    morph=(pt, m),
                    fill_opacity=fill_opacity,
                    overlay=is_overlay,
                )
            elif mode == "dense":
                # Dense security mesh pattern
                text_w = fitz.get_text_length(text, fontname="helv", fontsize=font_size)
                step_x = max(50, int(text_w + h_spacing * 0.5))
                step_y = max(35, int(font_size * 2.0 + v_spacing * 0.5))
                for row, y in enumerate(range(-120, int(h) + 160, step_y)):
                    offset = (step_x // 2) if (row % 2 == 1) else 0
                    for x in range(-160 + offset, int(w) + 160, step_x):
                        pt = fitz.Point(x, y)
                        page.insert_text(
                            pt,
                            text,
                            fontsize=font_size,
                            fontname="helv",
                            color=color_tuple,
                            morph=(pt, m),
                            fill_opacity=fill_opacity,
                            overlay=is_overlay,
                        )
            else:
                # Standard continuous background pattern (sample image style)
                text_w = fitz.get_text_length(text, fontname="helv", fontsize=font_size)
                step_x = max(70, int(text_w + h_spacing))
                step_y = max(45, int(font_size * 2.6 + v_spacing))
                for row, y in enumerate(range(-100, int(h) + 150, step_y)):
                    offset = (step_x // 2) if (row % 2 == 1) else 0
                    for x in range(-150 + offset, int(w) + 150, step_x):
                        pt = fitz.Point(x, y)
                        page.insert_text(
                            pt,
                            text,
                            fontsize=font_size,
                            fontname="helv",
                            color=color_tuple,
                            morph=(pt, m),
                            fill_opacity=fill_opacity,
                            overlay=is_overlay,
                        )

        buf = io.BytesIO()
        doc.save(buf)
        doc.close()
        return buf.getvalue()

    @staticmethod
    def ensure_pdf_bytes(file_bytes: bytes) -> bytes:
        """Ensure input bytes are a valid PDF. Automatically converts images (JPG, PNG, WebP, TIFF, BMP) to PDF."""
        if not file_bytes:
            raise ValueError("Empty file provided")
        if file_bytes.startswith(b"%PDF"):
            return file_bytes
        try:
            doc = fitz.open(stream=file_bytes)
            if doc.is_pdf:
                doc.close()
                return file_bytes
            pdf_bytes = doc.convert_to_pdf()
            doc.close()
            return pdf_bytes
        except Exception:
            pass
        try:
            from PIL import Image

            img = Image.open(io.BytesIO(file_bytes))
            if img.mode not in ("RGB", "L"):
                img = img.convert("RGB")
            buf = io.BytesIO()
            img.save(buf, format="PDF", resolution=150.0)
            return buf.getvalue()
        except Exception as e:
            raise ValueError(f"Unable to convert input file to PDF: {str(e)[:120]}")

    @staticmethod
    def _apply_page_numbers_to_doc(
        doc: fitz.Document,
        position: str = "bottom-center",
        start: int = 1,
        format_style: str = "number",
        font_size: Optional[float] = None,
    ) -> None:
        """Stamps dynamically scaled, high-contrast page numbers across all pages in a document."""
        total_pages = len(doc)
        for i, page in enumerate(doc):
            rect = page.rect
            current_num = start + i
            if format_style in ("page_x_of_y", "x_of_y"):
                total = start + total_pages - 1
                num_text = f"Page {current_num} of {total}"
            elif format_style in ("page_x", "prefix"):
                num_text = f"Page {current_num}"
            else:
                num_text = str(current_num)

            # Responsive proportional scaling for high-res images and scanned docs
            scale = max(1.0, min(rect.height / 842.0, 4.0))
            eff_font_size = (font_size or 11.0) * scale
            margin_x = 36.0 * scale
            margin_y = 28.0 * scale
            box_w = max(120.0 * scale, (len(num_text) * 8.5) * scale)
            box_h = 24.0 * scale

            pos_lower = (position or "bottom-center").lower().strip()
            if pos_lower == "bottom-left":
                target_rect = fitz.Rect(
                    margin_x, rect.height - margin_y - box_h, margin_x + box_w, rect.height - margin_y
                )
                align = fitz.TEXT_ALIGN_LEFT
            elif pos_lower == "bottom-right":
                target_rect = fitz.Rect(
                    rect.width - margin_x - box_w,
                    rect.height - margin_y - box_h,
                    rect.width - margin_x,
                    rect.height - margin_y,
                )
                align = fitz.TEXT_ALIGN_RIGHT
            elif pos_lower == "top-center":
                target_rect = fitz.Rect((rect.width - box_w) / 2, margin_y, (rect.width + box_w) / 2, margin_y + box_h)
                align = fitz.TEXT_ALIGN_CENTER
            elif pos_lower == "top-left":
                target_rect = fitz.Rect(margin_x, margin_y, margin_x + box_w, margin_y + box_h)
                align = fitz.TEXT_ALIGN_LEFT
            elif pos_lower == "top-right":
                target_rect = fitz.Rect(
                    rect.width - margin_x - box_w, margin_y, rect.width - margin_x, margin_y + box_h
                )
                align = fitz.TEXT_ALIGN_RIGHT
            else:  # bottom-center
                target_rect = fitz.Rect(
                    (rect.width - box_w) / 2,
                    rect.height - margin_y - box_h,
                    (rect.width + box_w) / 2,
                    rect.height - margin_y,
                )
                align = fitz.TEXT_ALIGN_CENTER

            # Subtle white badge to guarantee crystal-clear contrast on photos and dark scans
            try:
                page.draw_rect(
                    target_rect,
                    color=(0.75, 0.75, 0.75),
                    fill=(1.0, 1.0, 1.0),
                    fill_opacity=0.88,
                    width=0.5,
                )
            except Exception:
                pass

            page.insert_textbox(
                target_rect,
                num_text,
                fontsize=eff_font_size,
                fontname="helv",
                align=align,
                color=(0.1, 0.1, 0.1),
            )

    @classmethod
    def add_page_numbers(
        cls,
        pdf_bytes: bytes,
        position: str = "bottom-center",
        start: int = 1,
        format_style: str = "number",
        font_size: Optional[float] = None,
    ) -> bytes:
        """Add page numbers to all pages (supports PDF or image files)."""
        valid_pdf_bytes = cls.ensure_pdf_bytes(pdf_bytes)
        doc = fitz.open(stream=valid_pdf_bytes, filetype="pdf")
        cls._apply_page_numbers_to_doc(
            doc,
            position=position,
            start=start,
            format_style=format_style,
            font_size=font_size,
        )
        buf = io.BytesIO()
        doc.save(buf, deflate=True, garbage=3)
        doc.close()
        return buf.getvalue()

    @staticmethod
    def get_pdf_metadata(pdf_bytes: bytes) -> dict:
        """Extract PDF metadata."""
        doc = fitz.open(stream=pdf_bytes, filetype="pdf")
        meta = dict(doc.metadata or {})
        meta["page_count"] = len(doc)
        doc.close()
        return meta

    @staticmethod
    def set_pdf_metadata(pdf_bytes: bytes, metadata: dict) -> bytes:
        """Update PDF metadata."""
        doc = fitz.open(stream=pdf_bytes, filetype="pdf")
        doc.set_metadata(metadata)
        buf = io.BytesIO()
        doc.save(buf)
        doc.close()
        return buf.getvalue()
