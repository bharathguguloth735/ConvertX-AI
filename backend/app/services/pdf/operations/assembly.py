"""
ConvertXAI — PDF Assembly Engine
Modular sub-engine for multi-page document manipulation:
- Merge multiple PDFs
- Split PDF by page chunk, page range, or even/odd
- Extract specific pages
- Organize, reorder, rotate, and delete pages
- Add pages from blank, secondary PDFs, or images with optional page numbering
- Images to PDF
- Get page count
"""

import io
from typing import List, Optional, Tuple

import fitz  # PyMuPDF
from PIL import Image, ImageOps


class PDFAssemblyEngine:
    """Sub-engine handling merging, splitting, reordering, extracting, and page assembly."""

    @staticmethod
    def merge_pdfs(pdf_bytes_list: List[bytes]) -> bytes:
        """Merge multiple PDFs into one."""
        merged = fitz.open()
        for pdf_bytes in pdf_bytes_list:
            doc = fitz.open(stream=pdf_bytes, filetype="pdf")
            merged.insert_pdf(doc)
            doc.close()
        buffer = io.BytesIO()
        merged.save(buffer)
        merged.close()
        return buffer.getvalue()

    @staticmethod
    def split_pdf(pdf_bytes: bytes, pages_per_split: int = 1) -> List[bytes]:
        """Split a PDF into chunks of given page count."""
        doc = fitz.open(stream=pdf_bytes, filetype="pdf")
        results = []
        total = len(doc)
        for start in range(0, total, pages_per_split):
            new_doc = fitz.open()
            end = min(start + pages_per_split, total)
            new_doc.insert_pdf(doc, from_page=start, to_page=end - 1)
            buf = io.BytesIO()
            new_doc.save(buf)
            results.append(buf.getvalue())
            new_doc.close()
        doc.close()
        return results

    @staticmethod
    def split_pdf_by_ranges(pdf_bytes: bytes, ranges: List[Tuple[int, int]]) -> List[bytes]:
        """Split a PDF into chunks by 1-based page ranges [(start, end), ...]."""
        doc = fitz.open(stream=pdf_bytes, filetype="pdf")
        results = []
        total = len(doc)
        for start, end in ranges:
            start_0 = max(0, start - 1)
            end_0 = min(total - 1, end - 1)
            if start_0 <= end_0:
                new_doc = fitz.open()
                new_doc.insert_pdf(doc, from_page=start_0, to_page=end_0)
                buf = io.BytesIO()
                new_doc.save(buf)
                results.append(buf.getvalue())
                new_doc.close()
        doc.close()
        return results

    @staticmethod
    def split_pdf_even_odd(pdf_bytes: bytes) -> List[Tuple[str, bytes]]:
        """Split a PDF into Odd pages and Even pages documents."""
        doc = fitz.open(stream=pdf_bytes, filetype="pdf")
        total = len(doc)
        odd_doc = fitz.open()
        even_doc = fitz.open()
        for i in range(total):
            if (i + 1) % 2 == 1:
                odd_doc.insert_pdf(doc, from_page=i, to_page=i)
            else:
                even_doc.insert_pdf(doc, from_page=i, to_page=i)
        doc.close()

        results = []
        if len(odd_doc) > 0:
            buf_odd = io.BytesIO()
            odd_doc.save(buf_odd)
            results.append(("odd", buf_odd.getvalue()))
        odd_doc.close()

        if len(even_doc) > 0:
            buf_even = io.BytesIO()
            even_doc.save(buf_even)
            results.append(("even", buf_even.getvalue()))
        even_doc.close()

        return results

    @staticmethod
    def extract_pages(pdf_bytes: bytes, page_numbers: List[int]) -> bytes:
        """Extract specific pages (0-indexed) from a PDF."""
        doc = fitz.open(stream=pdf_bytes, filetype="pdf")
        new_doc = fitz.open()
        for pg in page_numbers:
            if 0 <= pg < len(doc):
                new_doc.insert_pdf(doc, from_page=pg, to_page=pg)
        buf = io.BytesIO()
        new_doc.save(buf)
        new_doc.close()
        doc.close()
        return buf.getvalue()

    @staticmethod
    def organize_pdf(pdf_bytes: bytes, page_specs: List[dict]) -> bytes:
        """
        Organize, reorder, rotate, and delete pages.
        page_specs: list of dicts like [{"page": 1, "rotation": 0}, {"page": 3, "rotation": 90}]
        where 'page' is 1-indexed.
        """
        doc = fitz.open(stream=pdf_bytes, filetype="pdf")
        new_doc = fitz.open()
        for spec in page_specs:
            pg = int(spec.get("page", 1)) - 1
            if 0 <= pg < len(doc):
                new_doc.insert_pdf(doc, from_page=pg, to_page=pg)
                rot = int(spec.get("rotation", 0)) % 360
                if rot != 0:
                    last_page = new_doc[-1]
                    last_page.set_rotation((last_page.rotation + rot) % 360)
        buf = io.BytesIO()
        new_doc.save(buf)
        new_doc.close()
        doc.close()
        return buf.getvalue()

    @staticmethod
    def delete_pages(pdf_bytes: bytes, page_numbers: List[int]) -> bytes:
        """Delete specific pages (0-indexed) from a PDF while guaranteeing >= 1 remaining page."""
        doc = fitz.open(stream=pdf_bytes, filetype="pdf")
        try:
            total_pages = len(doc)
            if total_pages <= 1:
                raise ValueError("Cannot remove pages from a single-page PDF — a PDF must keep at least 1 page.")

            valid_targets = sorted({pg for pg in page_numbers if 0 <= pg < total_pages}, reverse=True)
            if not valid_targets:
                raise ValueError(
                    f"No valid pages selected for removal. Enter page numbers between 1 and {total_pages}."
                )
            if len(valid_targets) >= total_pages:
                raise ValueError(f"Cannot remove all {total_pages} pages — at least 1 page must remain in the PDF.")

            for pg in valid_targets:
                doc.delete_page(pg)
            buf = io.BytesIO()
            doc.save(buf)
            return buf.getvalue()
        finally:
            doc.close()

    @staticmethod
    def images_to_pdf(
        image_bytes_list: List[bytes],
        page_size: str = "fit",
        orientation: str = "auto",
        margin: str = "none",
        quality: str = "original",
    ) -> bytes:
        """Convert a list of images to a PDF respecting page size, orientation, margin, and quality."""
        size_key = (page_size or "fit").strip().lower()
        orient_key = (orientation or "auto").strip().lower()
        margin_key = (margin or "none").strip().lower()
        quality_key = (quality or "original").strip().lower()

        margin_pt_map = {
            "none": 0.0,
            "small": 24.0,
            "large": 54.0,
        }
        margin_pt = margin_pt_map.get(margin_key, 24.0 if margin_key == "small" else 0.0)

        page_sizes = {
            "a4": (595.28, 841.89),
            "letter": (612.0, 792.0),
        }

        doc = fitz.open()
        try:
            for img_bytes in image_bytes_list:
                with Image.open(io.BytesIO(img_bytes)) as raw_img:
                    exif_orientation = raw_img.getexif().get(274, 1)
                    transposed = ImageOps.exif_transpose(raw_img)
                    if transposed is not raw_img:
                        raw_img.close()
                    pil_img = transposed
                    try:
                        img_w, img_h = pil_img.size
                        img_format = (pil_img.format or "").upper()

                        # Prepare stream bytes according to requested compression quality & EXIF rotation
                        if (
                            quality_key in ("high", "medium")
                            or exif_orientation != 1
                            or img_format not in ("JPEG", "PNG")
                        ):
                            work_img = pil_img
                            max_dim = 2800 if quality_key == "high" else (1600 if quality_key == "medium" else None)
                            if max_dim and max(work_img.width, work_img.height) > max_dim:
                                resized = work_img.copy()
                                resized.thumbnail((max_dim, max_dim), Image.Resampling.LANCZOS)
                                work_img = resized

                            if work_img.mode in ("RGBA", "LA", "P"):
                                alpha_src = work_img.convert("RGBA") if work_img.mode == "P" else work_img
                                white_bg = Image.new("RGB", alpha_src.size, (255, 255, 255))
                                if "A" in alpha_src.mode:
                                    white_bg.paste(alpha_src, mask=alpha_src.getchannel("A"))
                                else:
                                    white_bg.paste(alpha_src)
                                rgb_img = white_bg
                            elif work_img.mode != "RGB":
                                rgb_img = work_img.convert("RGB")
                            else:
                                rgb_img = work_img

                            img_w, img_h = rgb_img.size
                            enc_buf = io.BytesIO()
                            if quality_key == "medium":
                                rgb_img.save(enc_buf, format="JPEG", quality=62, optimize=True)
                            elif quality_key == "high":
                                rgb_img.save(enc_buf, format="JPEG", quality=88, optimize=True)
                            else:
                                # Preserve lossless detail when EXIF rotation/format conversion occurred
                                rgb_img.save(enc_buf, format="PNG", optimize=True)
                            processed_bytes = enc_buf.getvalue()
                        else:
                            processed_bytes = img_bytes
                    finally:
                        pil_img.close()

                # Compute page dimensions (Width x Height in PDF points)
                if size_key in page_sizes:
                    short_side, long_side = page_sizes[size_key]
                    if orient_key == "portrait":
                        page_w, page_h = short_side, long_side
                    elif orient_key == "landscape":
                        page_w, page_h = long_side, short_side
                    else:  # auto
                        page_w, page_h = (long_side, short_side) if img_w > img_h else (short_side, long_side)
                else:  # fit to image
                    content_w = max(1.0, float(img_w))
                    content_h = max(1.0, float(img_h))
                    if orient_key == "portrait" and content_w > content_h:
                        content_h = round(content_w * (841.89 / 595.28), 2)
                    elif orient_key == "landscape" and content_h > content_w:
                        content_w = round(content_h * (841.89 / 595.28), 2)
                    page_w = content_w + 2.0 * margin_pt
                    page_h = content_h + 2.0 * margin_pt

                avail_w = max(1.0, page_w - 2.0 * margin_pt)
                avail_h = max(1.0, page_h - 2.0 * margin_pt)
                scale = min(avail_w / max(1, img_w), avail_h / max(1, img_h))
                draw_w = img_w * scale
                draw_h = img_h * scale
                x0 = margin_pt + (avail_w - draw_w) / 2.0
                y0 = margin_pt + (avail_h - draw_h) / 2.0
                target_rect = fitz.Rect(x0, y0, x0 + draw_w, y0 + draw_h)

                page = doc.new_page(width=page_w, height=page_h)
                page.insert_image(target_rect, stream=processed_bytes)

            buf = io.BytesIO()
            doc.save(buf, garbage=2, deflate=True)
            return buf.getvalue()
        finally:
            doc.close()

    @staticmethod
    def get_page_count(pdf_bytes: bytes) -> int:
        """Return the number of pages in a PDF."""
        doc = fitz.open(stream=pdf_bytes, filetype="pdf")
        count = len(doc)
        doc.close()
        return count

    @classmethod
    def add_pages_to_pdf(
        cls,
        pdf_bytes: bytes,
        source_type: str = "blank",
        position: str = "end",
        target_page: int = 1,
        blank_count: int = 1,
        blank_size: str = "a4",
        add_files_bytes: Optional[List[Tuple[str, bytes]]] = None,
        pages_to_insert: Optional[str] = None,
        add_page_numbers: bool = False,
        page_number_position: str = "bottom-center",
        page_number_format: str = "number",
        page_number_start: int = 1,
    ) -> Tuple[bytes, int]:
        """
        Add pages to an existing PDF or image document.
        Supports adding:
        1. Blank pages (custom count and dimensions)
        2. Pages from secondary PDF files (all or selected range)
        3. Images (JPG, PNG, WebP, etc.) converted into high-fidelity PDF pages.
        Inserts at beginning, end, or after specific page number.
        Optionally stamps page numbers across all resulting pages.
        Returns: (output_pdf_bytes, total_page_count)
        """
        from app.services.pdf.operations.editor import PDFEditorEngine

        valid_pdf_bytes = PDFEditorEngine.ensure_pdf_bytes(pdf_bytes)
        doc = fitz.open(stream=valid_pdf_bytes, filetype="pdf")
        orig_page_count = len(doc)

        # Determine 0-based insertion point in PyMuPDF
        if position == "beginning":
            insert_at = 0
        elif position == "after":
            insert_at = min(max(1, target_page), orig_page_count)
        else:  # "end"
            insert_at = orig_page_count

        # 1. Blank Pages
        if source_type == "blank":
            count = max(1, min(blank_count, 100))
            if blank_size == "letter":
                width, height = 612.0, 792.0
            elif blank_size == "match" and orig_page_count > 0:
                first_rect = doc[0].rect
                width, height = first_rect.width, first_rect.height
            else:  # A4 standard
                width, height = 595.3, 841.9

            for _ in range(count):
                doc.new_page(pno=insert_at, width=width, height=height)
                insert_at += 1

        # 2. Insert from Secondary PDF Files
        elif source_type == "pdf":
            if add_files_bytes:
                for _fname, sec_bytes in add_files_bytes:
                    if not sec_bytes:
                        continue
                    try:
                        valid_sec_bytes = PDFEditorEngine.ensure_pdf_bytes(sec_bytes)
                        sec_doc = fitz.open(stream=valid_sec_bytes, filetype="pdf")
                        sec_len = len(sec_doc)
                        if pages_to_insert and pages_to_insert.strip():
                            from app.api.pdf_common import _parse_page_ranges

                            try:
                                parsed_1based = _parse_page_ranges(pages_to_insert)
                                selected_pages = [p - 1 for p in parsed_1based if 1 <= p <= sec_len]
                                if not selected_pages:
                                    selected_pages = list(range(sec_len))
                            except Exception:
                                selected_pages = list(range(sec_len))
                            for p in selected_pages:
                                if 0 <= p < sec_len:
                                    doc.insert_pdf(sec_doc, from_page=p, to_page=p, start_at=insert_at)
                                    insert_at += 1
                        else:
                            doc.insert_pdf(sec_doc, start_at=insert_at)
                            insert_at += sec_len
                        sec_doc.close()
                    except Exception:
                        pass

        # 3. Insert Images (JPG, PNG, WebP, etc.)
        elif source_type in ("image", "images"):
            if add_files_bytes:
                for _fname, img_data in add_files_bytes:
                    if not img_data:
                        continue
                    inserted = False
                    try:
                        img_doc = fitz.open(stream=img_data)
                        if img_doc.is_pdf:
                            img_pdf_bytes = img_data
                        else:
                            img_pdf_bytes = img_doc.convert_to_pdf()
                        src_pdf = fitz.open("pdf", img_pdf_bytes)
                        doc.insert_pdf(src_pdf, start_at=insert_at)
                        insert_at += len(src_pdf)
                        src_pdf.close()
                        img_doc.close()
                        inserted = True
                    except Exception:
                        pass

                    if not inserted:
                        try:
                            from PIL import Image

                            pil_img = Image.open(io.BytesIO(img_data))
                            w_pt, h_pt = pil_img.width * 72.0 / 150.0, pil_img.height * 72.0 / 150.0
                            new_p = doc.new_page(pno=insert_at, width=w_pt, height=h_pt)
                            new_p.insert_image(new_p.rect, stream=img_data)
                            insert_at += 1
                        except Exception:
                            pass

        # Optional page numbering across all pages in final document
        if add_page_numbers:
            PDFEditorEngine._apply_page_numbers_to_doc(
                doc,
                position=page_number_position,
                start=page_number_start,
                format_style=page_number_format,
            )

        buf = io.BytesIO()
        doc.save(buf, deflate=True, garbage=3)
        total_pages = len(doc)
        doc.close()
        return buf.getvalue(), total_pages
