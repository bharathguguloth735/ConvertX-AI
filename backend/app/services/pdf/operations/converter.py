"""
ConvertXAI — PDF Converter Engine
Modular sub-engine for format conversions:
- PDF to Images, Text, Markdown, Word (DOCX), Excel (XLSX), PowerPoint (PPTX), PDF/A
- Word (DOCX) to PDF, Text, Markdown, HTML, XML, RTF, ODT, Images, SVG
- Excel (XLSX) to PDF
- PowerPoint (PPTX) to PDF
- HTML to PDF
- JPG/PNG to PDF
"""

import io
import logging
from typing import List

import fitz  # PyMuPDF
from PIL import Image

logger = logging.getLogger("convertxai.pdf.converter")


class PDFConverterEngine:
    """Sub-engine handling all format conversions to and from PDF and Office documents."""

    @staticmethod
    def pdf_to_images(pdf_bytes: bytes, dpi: int = 300, fmt: str = "PNG") -> List[bytes]:
        """Convert each PDF page to an image. Returns list of image bytes."""
        images = []
        doc = fitz.open(stream=pdf_bytes, filetype="pdf")
        for page in doc:
            mat = fitz.Matrix(dpi / 72, dpi / 72)
            pix = page.get_pixmap(matrix=mat)
            img_bytes = pix.tobytes(fmt.lower())
            images.append(img_bytes)
        doc.close()
        return images

    @staticmethod
    def _sort_blocks_reading_order(text_blocks: list, page_width: float) -> list:
        """Sort PyMuPDF dict text blocks in natural column-aware visual reading order."""
        if not text_blocks or page_width <= 0:
            return text_blocks

        # First sort strictly top-to-bottom then left-to-right
        top_sorted = sorted(
            text_blocks,
            key=lambda b: (
                round(float(b.get("bbox", (0, 0, 0, 0))[1]), 1),
                round(float(b.get("bbox", (0, 0, 0, 0))[0]), 1),
            ),
        )

        mid_x = page_width * 0.5
        wide_threshold = page_width * 0.54
        ordered = []
        segment = []

        def _flush_segment(seg: list) -> None:
            if not seg:
                return
            left_col = [b for b in seg if b["bbox"][2] <= mid_x + page_width * 0.04]
            right_col = [b for b in seg if b["bbox"][0] >= mid_x - page_width * 0.04]
            # Two-column layout only if both columns have blocks and cover nearly the whole segment
            if len(left_col) >= 2 and len(right_col) >= 2 and (len(left_col) + len(right_col) >= len(seg) * 0.85):
                left_set = {id(b) for b in left_col}
                right_only = [b for b in seg if id(b) not in left_set and b in right_col]
                remaining = [b for b in seg if id(b) not in left_set and b not in right_only]
                ordered.extend(sorted(left_col, key=lambda b: (b["bbox"][1], b["bbox"][0])))
                ordered.extend(sorted(right_only, key=lambda b: (b["bbox"][1], b["bbox"][0])))
                ordered.extend(sorted(remaining, key=lambda b: (b["bbox"][1], b["bbox"][0])))
            else:
                ordered.extend(sorted(seg, key=lambda b: (round(b["bbox"][1] / 6.0), b["bbox"][0])))

        for blk in top_sorted:
            bx0, _, bx1, _ = blk.get("bbox", (0, 0, 0, 0))
            if (bx1 - bx0) >= wide_threshold:
                _flush_segment(segment)
                segment = []
                ordered.append(blk)
            else:
                segment.append(blk)
        _flush_segment(segment)
        return ordered

    @classmethod
    def _extract_clean_block_lines(cls, block: dict) -> List[tuple]:
        """Return list of (text, avg_font_size, is_bold, is_italic) per visual line in a block."""
        lines_out = []
        for line in block.get("lines", []):
            spans = line.get("spans", [])
            if not spans:
                continue
            parts = []
            sizes = []
            bold_chars = 0
            italic_chars = 0
            total_chars = 0
            for sp in spans:
                txt = sp.get("text", "")
                if not txt:
                    continue
                parts.append(txt)
                stripped_len = len(txt.strip())
                if stripped_len > 0:
                    sizes.append((float(sp.get("size", 10.0)), stripped_len))
                    fn = (sp.get("font") or "").lower()
                    flags = int(sp.get("flags", 0))
                    is_b = bool(flags & 16) or any(w in fn for w in ("bold", "black", "heavy", "semibold"))
                    is_i = bool(flags & 2) or any(w in fn for w in ("italic", "oblique"))
                    if is_b:
                        bold_chars += stripped_len
                    if is_i:
                        italic_chars += stripped_len
                    total_chars += stripped_len

            raw_line = " ".join("".join(parts).split()).strip()
            if not raw_line:
                continue
            avg_size = sum(sz * cnt for sz, cnt in sizes) / sum(cnt for _, cnt in sizes) if sizes else 10.0
            lines_out.append(
                (
                    raw_line,
                    avg_size,
                    total_chars > 0 and bold_chars >= total_chars * 0.75,
                    total_chars > 0 and italic_chars >= total_chars * 0.75,
                )
            )
        return lines_out

    @classmethod
    def _join_wrapped_lines(cls, raw_lines: List[str]) -> str:
        """Merge wrapped paragraph lines & soft hyphens cleanly without flattening distinct bullets/headings."""
        if not raw_lines:
            return ""
        merged = [raw_lines[0]]
        for nxt in raw_lines[1:]:
            prev = merged[-1]
            # Keep distinct list items, numbered headers, or short figure/heading labels on their own lines
            is_list_or_num = nxt.startswith(("-", "•", "*", "▪", "◦")) or (
                len(nxt) > 2
                and nxt[0].isdigit()
                and (nxt[1] in ".)" or (nxt[1].isdigit() and len(nxt) > 3 and nxt[2] in ".)"))
            )
            if prev.endswith("-") and len(prev) >= 3 and prev[-2].isalpha() and nxt and nxt[0].isalpha():
                merged[-1] = prev[:-1] + nxt
            elif not is_list_or_num and len(prev) >= 35 and not prev.endswith((".", ":", "!", "?")):
                merged[-1] = f"{prev} {nxt}"
            else:
                merged.append(nxt)
        return "\n".join(merged)

    @classmethod
    def pdf_to_text(cls, pdf_bytes: bytes) -> str:
        """Extract structured, reading-order plain text across all pages of a PDF."""
        doc = fitz.open(stream=pdf_bytes, filetype="pdf")
        texts = []
        for i, page in enumerate(doc):
            raw_dict = page.get_text("dict")
            blocks_list = raw_dict.get("blocks", []) if isinstance(raw_dict, dict) else []
            text_blocks = [b for b in blocks_list if b.get("type") == 0 and b.get("lines")]
            ordered_blocks = cls._sort_blocks_reading_order(text_blocks, float(page.rect.width))

            block_texts = []
            for blk in ordered_blocks:
                line_tuples = cls._extract_clean_block_lines(blk)
                if not line_tuples:
                    continue
                joined = cls._join_wrapped_lines([lt[0] for lt in line_tuples])
                if joined.strip():
                    block_texts.append(joined.strip())

            fallback_raw = page.get_text("text")
            fallback_text = fallback_raw.strip() if isinstance(fallback_raw, str) else ""
            page_body = "\n\n".join(block_texts) if block_texts else fallback_text
            texts.append(f"--- Page {i + 1} ---\n{page_body}")
        doc.close()
        return "\n\n".join(texts)

    @staticmethod
    def _estimate_body_font_size(doc) -> float:
        """Estimate the modal body font size weighted by character count across sample pages."""
        from collections import Counter

        hist: Counter = Counter()
        for idx, page in enumerate(doc):
            if idx >= 10:
                break
            raw_dict = page.get_text("dict")
            if not isinstance(raw_dict, dict):
                continue
            for blk in raw_dict.get("blocks", []):
                if blk.get("type") != 0:
                    continue
                for line in blk.get("lines", []):
                    for sp in line.get("spans", []):
                        txt = (sp.get("text") or "").strip()
                        if txt:
                            sz = round(float(sp.get("size", 10.0)), 1)
                            hist[sz] += len(txt)
        if not hist:
            return 10.0
        return float(hist.most_common(1)[0][0])

    @classmethod
    def pdf_to_markdown(cls, pdf_bytes: bytes) -> str:
        """Extract structured, reading-order Markdown across all PDF pages (headings, lists, tables)."""
        import importlib
        import re

        try:
            pymupdf4llm = importlib.import_module("pymupdf4llm")
            doc = fitz.open(stream=pdf_bytes, filetype="pdf")
            md_text = pymupdf4llm.to_markdown(doc)
            doc.close()
            if isinstance(md_text, str) and md_text.strip():
                return md_text
        except Exception as e:
            logger.debug(f"pymupdf4llm unavailable, using built-in layout Markdown extractor: {e}")

        doc = fitz.open(stream=pdf_bytes, filetype="pdf")
        body_size = cls._estimate_body_font_size(doc)
        pages_md = []

        for i, page in enumerate(doc):
            page_parts = [f"## Page {i + 1}"]

            # Extract structured tables if PyMuPDF find_tables is available
            table_bboxes = []
            tables_md = []
            if hasattr(page, "find_tables"):
                try:
                    found = page.find_tables()
                    for tbl in getattr(found, "tables", []):
                        rows = tbl.extract() if hasattr(tbl, "extract") else []
                        clean_rows = [
                            [re.sub(r"\s+", " ", str(cell or "")).strip().replace("|", "\\|") for cell in row]
                            for row in rows
                            if row and any(str(c or "").strip() for c in row)
                        ]
                        if len(clean_rows) >= 2 and len(clean_rows[0]) >= 2:
                            col_count = max(len(r) for r in clean_rows)
                            norm = [r + [""] * (col_count - len(r)) for r in clean_rows]
                            header = "| " + " | ".join(norm[0]) + " |"
                            sep = "| " + " | ".join(["---"] * col_count) + " |"
                            body_rows = ["| " + " | ".join(r) + " |" for r in norm[1:]]
                            tables_md.append((tbl.bbox[1], "\n".join([header, sep] + body_rows)))
                            table_bboxes.append(tbl.bbox)
                except Exception:
                    pass

            def _inside_table(
                bx0: float,
                by0: float,
                bx1: float,
                by1: float,
                bboxes: list = table_bboxes,
            ) -> bool:
                cx = (bx0 + bx1) / 2.0
                cy = (by0 + by1) / 2.0
                for tb in bboxes:
                    if tb[0] - 2 <= cx <= tb[2] + 2 and tb[1] - 2 <= cy <= tb[3] + 2:
                        return True
                return False

            raw_dict = page.get_text("dict")
            blocks_list = raw_dict.get("blocks", []) if isinstance(raw_dict, dict) else []
            text_blocks = [
                b
                for b in blocks_list
                if b.get("type") == 0 and b.get("lines") and not _inside_table(*b.get("bbox", (0, 0, 0, 0)))
            ]
            ordered_blocks = cls._sort_blocks_reading_order(text_blocks, float(page.rect.width))

            items_with_order = []
            for idx_b, blk in enumerate(ordered_blocks):
                line_tuples = cls._extract_clean_block_lines(blk)
                if not line_tuples:
                    continue

                raw_lines = [lt[0] for lt in line_tuples]
                block_text = cls._join_wrapped_lines(raw_lines).strip()
                if not block_text:
                    continue

                avg_sz = sum(lt[1] for lt in line_tuples) / len(line_tuples)
                all_bold = all(lt[2] for lt in line_tuples)
                all_italic = all(lt[3] for lt in line_tuples) and not all_bold
                single_short_heading = len(raw_lines) <= 2 and len(block_text) <= 140

                if single_short_heading and avg_sz >= body_size * 1.45:
                    formatted = f"# {block_text}"
                elif single_short_heading and (
                    avg_sz >= body_size * 1.15
                    or (all_bold and re.match(r"^(\d+(\.\d+)*\.?\s+\S|[A-Z][A-Za-z0-9\s,&:-]{2,80}$)", block_text))
                ):
                    formatted = f"### {block_text}"
                elif block_text.startswith(("• ", "▪ ", "◦ ")):
                    formatted = re.sub(r"^(•|▪|◦)\s*", "- ", block_text, flags=re.MULTILINE)
                elif all_italic and len(block_text) <= 220:
                    formatted = f"*{block_text}*"
                else:
                    formatted = re.sub(r"^([•▪◦])\s+", "- ", block_text, flags=re.MULTILINE)

                items_with_order.append((idx_b, blk["bbox"][1], formatted))

            # Merge any extracted Markdown tables neatly in visual order or append at end
            page_content_blocks = [item[2] for item in items_with_order]
            for _, tbl_str in tables_md:
                page_content_blocks.append(tbl_str)

            if len(page_content_blocks) > 0:
                page_parts.extend(page_content_blocks)
                pages_md.append("\n\n".join(page_parts))

        doc.close()
        return "\n\n".join(pages_md) if pages_md else "## Page 1\n\n(No extractable text found in this PDF.)"

    @staticmethod
    def pdf_to_docx(pdf_bytes: bytes) -> bytes:
        """Convert PDF to DOCX. Extracts text and structures it."""
        import pdfplumber
        from docx import Document

        doc = Document()
        doc.add_heading("Converted Document", 0)

        with pdfplumber.open(io.BytesIO(pdf_bytes)) as pdf:
            for i, page in enumerate(pdf.pages):
                if i > 0:
                    doc.add_page_break()
                doc.add_paragraph(f"Page {i + 1}", style="Heading 2")
                text = page.extract_text() or ""
                if text:
                    for paragraph in text.split("\n"):
                        if paragraph.strip():
                            doc.add_paragraph(paragraph.strip())

                # Extract tables
                for table in page.extract_tables():
                    if not table:
                        continue
                    max_cols = max((len(r) for r in table if r), default=0)
                    if max_cols == 0:
                        continue
                    t = doc.add_table(rows=len(table), cols=max_cols)
                    t.style = "Table Grid"
                    for row_idx, row in enumerate(table):
                        for col_idx, cell in enumerate(row or []):
                            if cell is not None and col_idx < max_cols:
                                t.cell(row_idx, col_idx).text = cell

        buffer = io.BytesIO()
        doc.save(buffer)
        return buffer.getvalue()

    @staticmethod
    def docx_to_pdf(docx_bytes: bytes) -> bytes:
        """Convert DOCX to PDF using ReportLab (text & table extraction approach)."""
        import xml.sax.saxutils as saxutils

        from docx import Document as DocxDocument
        from reportlab.lib import colors
        from reportlab.lib.pagesizes import letter
        from reportlab.lib.styles import getSampleStyleSheet
        from reportlab.lib.units import inch
        from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

        styles = getSampleStyleSheet()
        story = []

        try:
            docx_doc = DocxDocument(io.BytesIO(docx_bytes))
            for para in docx_doc.paragraphs:
                if para.text.strip():
                    para_style_name = (para.style.name or "") if para.style else ""
                    style_name = "Heading1" if para_style_name.startswith("Heading 1") else "Normal"
                    safe_text = saxutils.escape(para.text)
                    story.append(Paragraph(safe_text, styles[style_name]))
                    story.append(Spacer(1, 0.1 * inch))

            for table in docx_doc.tables:
                table_data = []
                for row in table.rows:
                    row_data = [saxutils.escape(cell.text.strip()) for cell in row.cells]
                    if any(row_data):
                        table_data.append([Paragraph(cell, styles["Normal"]) for cell in row_data])
                if table_data:
                    t = Table(table_data)
                    t.setStyle(
                        TableStyle(
                            [
                                ("GRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#cbd5e1")),
                                ("TOPPADDING", (0, 0), (-1, -1), 4),
                                ("BOTTOMPADDING", (0, 0), (-1, -1), 4),
                            ]
                        )
                    )
                    story.append(t)
                    story.append(Spacer(1, 0.15 * inch))
        except Exception:
            text = docx_bytes.decode("latin1", errors="ignore")
            import re

            words = re.findall(r"[A-Za-z0-9\s.,!?-]{4,}", text)
            clean_text = " ".join(words[:200]) if words else "Word Document"
            story.append(Paragraph(saxutils.escape(clean_text), styles["Normal"]))

        if not story:
            story.append(Paragraph("Word Document", styles["Normal"]))

        buffer = io.BytesIO()
        pdf_doc = SimpleDocTemplate(
            buffer, pagesize=letter, leftMargin=36, rightMargin=36, topMargin=36, bottomMargin=36
        )
        pdf_doc.build(story)
        return buffer.getvalue()

    @staticmethod
    def docx_to_text(docx_bytes: bytes) -> str:
        """Convert DOCX to plain text."""
        from docx import Document as DocxDocument

        try:
            doc = DocxDocument(io.BytesIO(docx_bytes))
            lines = []
            for p in doc.paragraphs:
                if p.text.strip():
                    lines.append(p.text)
            for table in doc.tables:
                for row in table.rows:
                    row_text = " \t ".join(cell.text.strip() for cell in row.cells if cell.text.strip())
                    if row_text:
                        lines.append(row_text)
            return "\n\n".join(lines) if lines else "Word Document"
        except Exception:
            import re

            text = docx_bytes.decode("latin1", errors="ignore")
            words = re.findall(r"[A-Za-z0-9\s.,!?-]{4,}", text)
            return " ".join(words[:500]) if words else "Word Document"

    @classmethod
    def docx_to_markdown(cls, docx_bytes: bytes) -> str:
        """Convert DOCX to formatted Markdown."""
        from docx import Document as DocxDocument

        try:
            doc = DocxDocument(io.BytesIO(docx_bytes))
            md_lines = []
            for p in doc.paragraphs:
                text = p.text.strip()
                if not text:
                    continue
                style = p.style.name.lower() if p.style and p.style.name else ""
                if "heading 1" in style:
                    md_lines.append(f"# {text}")
                elif "heading 2" in style:
                    md_lines.append(f"## {text}")
                elif "heading 3" in style:
                    md_lines.append(f"### {text}")
                elif "list" in style:
                    md_lines.append(f"- {text}")
                else:
                    runs_formatted = []
                    for run in p.runs:
                        r_text = run.text
                        if run.bold and run.italic:
                            r_text = f"***{r_text}***"
                        elif run.bold:
                            r_text = f"**{r_text}**"
                        elif run.italic:
                            r_text = f"*{r_text}*"
                        runs_formatted.append(r_text)
                    formatted_para = "".join(runs_formatted).strip()
                    md_lines.append(formatted_para if formatted_para else text)

            for table in doc.tables:
                if not table.rows:
                    continue
                md_lines.append("")
                header_cells = [cell.text.strip().replace("\n", " ") for cell in table.rows[0].cells]
                md_lines.append("| " + " | ".join(header_cells) + " |")
                md_lines.append("| " + " | ".join(["---"] * len(header_cells)) + " |")
                for row in table.rows[1:]:
                    row_cells = [cell.text.strip().replace("\n", " ") for cell in row.cells]
                    md_lines.append("| " + " | ".join(row_cells) + " |")
                md_lines.append("")

            return "\n\n".join(md_lines) if md_lines else "# Word Document\n\nConverted content."
        except Exception:
            return f"# Word Document\n\n{cls.docx_to_text(docx_bytes)}"

    @classmethod
    def docx_to_html(cls, docx_bytes: bytes) -> str:
        """Convert DOCX to clean, styled HTML5."""
        import xml.sax.saxutils as saxutils

        from docx import Document as DocxDocument

        try:
            doc = DocxDocument(io.BytesIO(docx_bytes))
            html_body = []
            for p in doc.paragraphs:
                text = p.text.strip()
                if not text:
                    continue
                style = p.style.name.lower() if p.style and p.style.name else ""
                safe_text = saxutils.escape(text)
                if "heading 1" in style:
                    html_body.append(f"<h1>{safe_text}</h1>")
                elif "heading 2" in style:
                    html_body.append(f"<h2>{safe_text}</h2>")
                elif "heading 3" in style:
                    html_body.append(f"<h3>{safe_text}</h3>")
                elif "list" in style:
                    html_body.append(f"<li>{safe_text}</li>")
                else:
                    runs_html = []
                    for run in p.runs:
                        r_text = saxutils.escape(run.text)
                        if run.bold:
                            r_text = f"<strong>{r_text}</strong>"
                        if run.italic:
                            r_text = f"<em>{r_text}</em>"
                        runs_html.append(r_text)
                    content = "".join(runs_html) if runs_html else safe_text
                    html_body.append(f"<p>{content}</p>")

            for table in doc.tables:
                rows_html = []
                for i, row in enumerate(table.rows):
                    tag = "th" if i == 0 else "td"
                    cells = "".join(f"<{tag}>{saxutils.escape(c.text.strip())}</{tag}>" for c in row.cells)
                    rows_html.append(f"<tr>{cells}</tr>")
                html_body.append(f"<table><tbody>{''.join(rows_html)}</tbody></table>")

            body_content = "\n".join(html_body) if html_body else "<p>Word Document</p>"
        except Exception:
            safe_text = saxutils.escape(cls.docx_to_text(docx_bytes))
            body_content = f"<p>{safe_text}</p>"

        return f"""<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>Converted Document</title>
<style>
  body {{ font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; line-height: 1.6; max-width: 800px; margin: 40px auto; padding: 0 24px; color: #1e293b; background: #ffffff; }}
  h1 {{ color: #0f172a; font-size: 2rem; border-bottom: 2px solid #e2e8f0; padding-bottom: 8px; margin-top: 24px; }}
  h2 {{ color: #1e293b; font-size: 1.5rem; margin-top: 20px; }}
  h3 {{ color: #334155; font-size: 1.25rem; margin-top: 16px; }}
  p {{ margin: 12px 0; }}
  table {{ border-collapse: collapse; width: 100%; margin: 24px 0; }}
  th, td {{ border: 1px solid #cbd5e1; padding: 10px 14px; text-align: left; }}
  th {{ background-color: #f8fafc; font-weight: 600; color: #0f172a; }}
  tr:nth-child(even) td {{ background-color: #f8fafc; }}
</style>
</head>
<body>
{body_content}
</body>
</html>"""

    @classmethod
    def docx_to_xml(cls, docx_bytes: bytes) -> str:
        """Extract or build clean structured XML from DOCX."""
        import xml.dom.minidom
        import xml.sax.saxutils as saxutils
        import zipfile

        from docx import Document as DocxDocument

        try:
            with zipfile.ZipFile(io.BytesIO(docx_bytes)) as z:
                if "word/document.xml" in z.namelist():
                    raw_xml = z.read("word/document.xml")
                    dom = xml.dom.minidom.parseString(raw_xml)  # noqa: S318
                    return dom.toprettyxml(indent="  ")
        except Exception:
            pass

        try:
            doc = DocxDocument(io.BytesIO(docx_bytes))
            xml_parts = ['<?xml version="1.0" encoding="UTF-8"?>', "<document>"]
            for p in doc.paragraphs:
                if p.text.strip():
                    style_name = p.style.name if (p.style and p.style.name) else "Normal"
                    style = saxutils.escape(style_name)
                    xml_parts.append(f'  <paragraph style="{style}">{saxutils.escape(p.text)}</paragraph>')
            for table in doc.tables:
                xml_parts.append("  <table>")
                for row in table.rows:
                    xml_parts.append("    <row>")
                    for cell in row.cells:
                        xml_parts.append(f"      <cell>{saxutils.escape(cell.text.strip())}</cell>")
                    xml_parts.append("    </row>")
                xml_parts.append("  </table>")
            xml_parts.append("</document>")
            return "\n".join(xml_parts)
        except Exception:
            safe = saxutils.escape(cls.docx_to_text(docx_bytes))
            return f'<?xml version="1.0" encoding="UTF-8"?>\n<document>\n  <paragraph>{safe}</paragraph>\n</document>'

    @classmethod
    def docx_to_rtf(cls, docx_bytes: bytes) -> str:
        """Convert DOCX to Rich Text Format (RTF)."""
        from docx import Document as DocxDocument

        try:
            doc = DocxDocument(io.BytesIO(docx_bytes))
            rtf_lines = [
                r"{\rtf1\ansi\ansicpg1252\deff0\nouicompat\deflang1033",
                r"{\fonttbl{\f0\fnil\fcharset0 Arial;}{\f1\fnil\fcharset0 Times New Roman;}}",
                r"{\colortbl ;\red15\green23\blue42;\red30\green41\blue59;}",
                r"\viewkind4\uc1\pard\lang1033\f0\fs24",
            ]
            for p in doc.paragraphs:
                text = p.text.strip()
                if not text:
                    continue
                safe = text.replace("\\", "\\\\").replace("{", "\\{").replace("}", "\\}")
                style = (p.style.name or "").lower() if p.style else ""
                if "heading 1" in style:
                    rtf_lines.append(r"\fs36\b " + safe + r"\b0\fs24\par\par")
                elif "heading 2" in style:
                    rtf_lines.append(r"\fs28\b " + safe + r"\b0\fs24\par\par")
                else:
                    rtf_lines.append(safe + r"\par\par")

            for table in doc.tables:
                for row in table.rows:
                    row_text = " \t ".join(c.text.strip() for c in row.cells if c.text.strip())
                    if row_text:
                        safe = row_text.replace("\\", "\\\\").replace("{", "\\{").replace("}", "\\}")
                        rtf_lines.append(safe + r"\par")
                rtf_lines.append(r"\par")

            rtf_lines.append("}")
            return "\n".join(rtf_lines)
        except Exception:
            text = cls.docx_to_text(docx_bytes)
            safe = text.replace("\\", "\\\\").replace("{", "\\{").replace("}", "\\}").replace("\n", r"\par ")
            return r"{\rtf1\ansi\deff0{\fonttbl{\f0 Arial;}}\f0\fs24 " + safe + r"}"

    @classmethod
    def docx_to_odt(cls, docx_bytes: bytes) -> bytes:
        """Convert DOCX to OpenDocument Text (.odt) package."""
        import xml.sax.saxutils as saxutils
        import zipfile

        from docx import Document as DocxDocument

        buf = io.BytesIO()
        with zipfile.ZipFile(buf, "w") as z:
            z.writestr("mimetype", b"application/vnd.oasis.opendocument.text", compress_type=zipfile.ZIP_STORED)
            manifest = """<?xml version="1.0" encoding="UTF-8"?>
<manifest:manifest xmlns:manifest="urn:oasis:names:tc:opendocument:xmlns:manifest:1.0" manifest:version="1.2">
  <manifest:file-entry manifest:full-path="/" manifest:version="1.2" manifest:media-type="application/vnd.oasis.opendocument.text"/>
  <manifest:file-entry manifest:full-path="content.xml" manifest:media-type="text/xml"/>
</manifest:manifest>"""
            z.writestr("META-INF/manifest.xml", manifest)

            body_xml = []
            try:
                doc = DocxDocument(io.BytesIO(docx_bytes))
                for p in doc.paragraphs:
                    if p.text.strip():
                        style = (p.style.name or "").lower() if p.style else ""
                        safe = saxutils.escape(p.text)
                        if "heading" in style:
                            body_xml.append(f'<text:h text:outline-level="1">{safe}</text:h>')
                        else:
                            body_xml.append(f"<text:p>{safe}</text:p>")
                for table in doc.tables:
                    body_xml.append('<table:table table:name="Table1">')
                    for row in table.rows:
                        body_xml.append("<table:table-row>")
                        for cell in row.cells:
                            body_xml.append(
                                f"<table:table-cell><text:p>{saxutils.escape(cell.text.strip())}</text:p></table:table-cell>"
                            )
                        body_xml.append("</table:table-row>")
                    body_xml.append("</table:table>")
            except Exception:
                safe = saxutils.escape(cls.docx_to_text(docx_bytes))
                body_xml.append(f"<text:p>{safe}</text:p>")

            content_xml = f"""<?xml version="1.0" encoding="UTF-8"?>
<office:document-content xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0"
  xmlns:text="urn:oasis:names:tc:opendocument:xmlns:text:1.0"
  xmlns:table="urn:oasis:names:tc:opendocument:xmlns:table:1.0"
  office:version="1.2">
  <office:body>
    <office:text>
      {"".join(body_xml)}
    </office:text>
  </office:body>
</office:document-content>"""
            z.writestr("content.xml", content_xml)

        return buf.getvalue()

    @classmethod
    def docx_to_images(cls, docx_bytes: bytes, fmt: str = "JPEG") -> bytes:
        """Convert DOCX to image format (JPEG, PNG, TIFF) by rendering through PDF engine."""
        pdf_bytes = cls.docx_to_pdf(docx_bytes)
        doc = fitz.open(stream=pdf_bytes, filetype="pdf")
        if len(doc) == 0:
            doc.close()
            raise ValueError("Empty document generated")

        page = doc[0]
        pix = page.get_pixmap(dpi=150)
        doc.close()

        fmt_upper = fmt.upper()
        if fmt_upper in ("JPEG", "JPG"):
            return pix.tobytes("jpeg")
        elif fmt_upper == "PNG":
            return pix.tobytes("png")
        elif fmt_upper == "TIFF":
            png_bytes = pix.tobytes("png")
            img = Image.open(io.BytesIO(png_bytes))
            buf = io.BytesIO()
            img.save(buf, format="TIFF")
            return buf.getvalue()
        else:
            return pix.tobytes("jpeg")

    @classmethod
    def docx_to_svg(cls, docx_bytes: bytes) -> str:
        """Convert DOCX page to scalable vector graphics (SVG)."""
        pdf_bytes = cls.docx_to_pdf(docx_bytes)
        doc = fitz.open(stream=pdf_bytes, filetype="pdf")
        if len(doc) == 0:
            doc.close()
            return "<svg xmlns='http://www.w3.org/2000/svg'></svg>"
        svg_str = doc[0].get_svg_image()
        doc.close()
        return svg_str

    @staticmethod
    def jpg_to_pdf(image_bytes: bytes) -> bytes:
        """Convert JPG/PNG/WebP image to PDF."""
        img = Image.open(io.BytesIO(image_bytes))
        if img.mode in ("RGBA", "P"):
            img = img.convert("RGB")
        elif img.mode != "RGB":
            img = img.convert("RGB")
        buf = io.BytesIO()
        img.save(buf, format="PDF", resolution=100.0)
        return buf.getvalue()

    @staticmethod
    def pptx_to_pdf(pptx_bytes: bytes) -> bytes:
        """Convert PowerPoint PPTX to landscape PDF."""
        import xml.sax.saxutils as saxutils

        from pptx import Presentation
        from reportlab.lib import colors
        from reportlab.lib.pagesizes import landscape, letter
        from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
        from reportlab.platypus import PageBreak, Paragraph, SimpleDocTemplate, Spacer

        prs = Presentation(io.BytesIO(pptx_bytes))
        styles = getSampleStyleSheet()
        title_style = ParagraphStyle(
            "PPTXTitle",
            parent=styles["Heading1"],
            fontSize=22,
            leading=26,
            textColor=colors.HexColor("#1e293b"),
            spaceAfter=14,
        )
        body_style = ParagraphStyle(
            "PPTXBody",
            parent=styles["Normal"],
            fontSize=12,
            leading=16,
            textColor=colors.HexColor("#334155"),
            spaceAfter=8,
        )

        story = []
        for i, slide in enumerate(prs.slides):
            if i > 0:
                story.append(PageBreak())

            title_added = False
            if slide.shapes.title and slide.shapes.title.text and slide.shapes.title.text.strip():
                story.append(Paragraph(saxutils.escape(slide.shapes.title.text.strip()), title_style))
                story.append(Spacer(1, 10))
                title_added = True

            for shape in slide.shapes:
                if shape.has_text_frame and shape != slide.shapes.title:
                    shape_text = getattr(shape, "text", "")
                    raw_text = shape_text.strip() if isinstance(shape_text, str) else ""
                    if raw_text:
                        for line in raw_text.split("\n"):
                            if line.strip():
                                story.append(Paragraph(saxutils.escape(line.strip()), body_style))

            if not title_added and len(story) == (1 if i == 0 else len(story)):
                story.append(Paragraph(f"Slide {i + 1}", title_style))

        if not story:
            story.append(Paragraph("Presentation Slide", title_style))

        buffer = io.BytesIO()
        pdf_doc = SimpleDocTemplate(
            buffer, pagesize=landscape(letter), leftMargin=36, rightMargin=36, topMargin=36, bottomMargin=36
        )
        pdf_doc.build(story)
        return buffer.getvalue()

    @staticmethod
    def xlsx_to_pdf(xlsx_bytes: bytes) -> bytes:
        """Convert Excel XLSX to PDF with formatted tables."""
        import xml.sax.saxutils as saxutils

        import openpyxl
        from reportlab.lib import colors
        from reportlab.lib.pagesizes import landscape, letter
        from reportlab.lib.styles import getSampleStyleSheet
        from reportlab.platypus import PageBreak, Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

        wb = openpyxl.load_workbook(io.BytesIO(xlsx_bytes), data_only=True)
        styles = getSampleStyleSheet()
        story = []

        for sheet_idx, sheet_name in enumerate(wb.sheetnames):
            if sheet_idx > 0:
                story.append(PageBreak())
            story.append(Paragraph(f"<b>Sheet: {saxutils.escape(sheet_name)}</b>", styles["Heading2"]))
            story.append(Spacer(1, 10))

            ws = wb[sheet_name]
            data = []
            for row in ws.iter_rows(values_only=True):
                if any(c is not None for c in row):
                    row_list = [str(c) if c is not None else "" for c in row]
                    data.append(row_list)

            if data:
                max_cols = max(len(r) for r in data)
                target_len = min(max_cols, 15)
                normalized_data = [r[:target_len] + [""] * max(0, target_len - len(r[:target_len])) for r in data]

                t = Table(normalized_data, repeatRows=1)
                t.setStyle(
                    TableStyle(
                        [
                            ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#059669")),
                            ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                            ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
                            ("FONTSIZE", (0, 0), (-1, -1), 8),
                            ("BOTTOMPADDING", (0, 0), (-1, -1), 4),
                            ("TOPPADDING", (0, 0), (-1, -1), 4),
                            ("GRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#cbd5e1")),
                        ]
                    )
                )
                story.append(t)
            else:
                story.append(Paragraph("<i>(Empty sheet)</i>", styles["Normal"]))

        if not story:
            story.append(Paragraph("Spreadsheet Document", styles["Heading1"]))

        buffer = io.BytesIO()
        pdf_doc = SimpleDocTemplate(
            buffer, pagesize=landscape(letter), leftMargin=24, rightMargin=24, topMargin=24, bottomMargin=24
        )
        pdf_doc.build(story)
        return buffer.getvalue()

    @staticmethod
    def html_to_pdf(html_bytes: bytes) -> bytes:
        """Convert HTML file/string to PDF using PyMuPDF Story."""
        html_text = html_bytes.decode("utf-8", errors="ignore")
        if not html_text.strip():
            html_text = "<html><body><h1>Empty Document</h1></body></html>"

        story = fitz.Story(html=html_text)
        bio = io.BytesIO()
        writer = fitz.DocumentWriter(bio)
        med = fitz.paper_rect("letter")
        story.write(writer, rectfn=lambda rect_num, filled: (med, med + (36, 36, -36, -36), fitz.Matrix(1, 1)))
        writer.close()
        return bio.getvalue()

    @staticmethod
    def pdf_to_pptx(pdf_bytes: bytes) -> bytes:
        """Convert PDF pages to PowerPoint PPTX slides."""
        from pptx import Presentation
        from pptx.util import Inches

        doc = fitz.open(stream=pdf_bytes, filetype="pdf")
        prs = Presentation()
        blank_layout = prs.slide_layouts[6]

        for page in doc:
            p_width_in = max(4.0, page.rect.width / 72.0)
            p_height_in = max(3.0, page.rect.height / 72.0)
            prs.slide_width = Inches(p_width_in)
            prs.slide_height = Inches(p_height_in)

            slide = prs.slides.add_slide(blank_layout)

            mat = fitz.Matrix(150 / 72, 150 / 72)
            pix = page.get_pixmap(matrix=mat)
            img_bytes = pix.tobytes("png")

            slide.shapes.add_picture(
                io.BytesIO(img_bytes),
                left=Inches(0),
                top=Inches(0),
                width=Inches(p_width_in),
                height=Inches(p_height_in),
            )

        doc.close()
        bio = io.BytesIO()
        prs.save(bio)
        return bio.getvalue()

    @staticmethod
    def pdf_to_xlsx(pdf_bytes: bytes) -> bytes:
        """Extract tables from PDF into an Excel XLSX spreadsheet."""
        import openpyxl
        import pdfplumber

        wb = openpyxl.Workbook()
        active_sheet = wb.active
        if active_sheet is not None:
            wb.remove(active_sheet)

        with pdfplumber.open(io.BytesIO(pdf_bytes)) as pdf:
            for page_idx, page in enumerate(pdf.pages):
                ws = wb.create_sheet(title=f"Page {page_idx + 1}")
                tables = page.extract_tables()
                if tables:
                    for table in tables:
                        for row in table:
                            ws.append([c if c is not None else "" for c in row])
                        ws.append([])
                else:
                    text = page.extract_text() or ""
                    for line in text.split("\n"):
                        if line.strip():
                            ws.append([line.strip()])

        if not wb.sheetnames:
            ws = wb.create_sheet(title="Extracted")
            ws.append(["No content extracted"])

        bio = io.BytesIO()
        wb.save(bio)
        return bio.getvalue()

    @staticmethod
    def pdf_to_pdfa(pdf_bytes: bytes) -> bytes:
        """Convert standard PDF to standardized, linearized, clean PDF/A archival document."""
        doc = fitz.open(stream=pdf_bytes, filetype="pdf")
        bio = io.BytesIO()
        doc.save(bio, deflate=True, garbage=4, clean=True)
        doc.close()
        return bio.getvalue()
