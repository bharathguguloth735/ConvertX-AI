"""
ConvertXAI — PDF Processing Unit Tests
Tests merge, split, rotate, watermark, page deletion/extraction, and compression.
"""

import io

import fitz
import pytest
from app.services.pdf.pdf_service import PDFService


def _create_sample_pdf(num_pages: int = 2, text_prefix: str = "Page") -> bytes:
    """Helper to generate a lightweight in-memory PDF document."""
    doc = fitz.open()
    for i in range(num_pages):
        page = doc.new_page(width=595, height=842)  # A4 size
        page.insert_text((50, 100), f"ConvertXAI Test: {text_prefix} {i + 1}", fontsize=18)
    buf = io.BytesIO()
    doc.save(buf)
    doc.close()
    return buf.getvalue()


def test_pdf_creation_and_text_extraction():
    """Verify in-memory PDF generation and text extraction."""
    pdf_bytes = _create_sample_pdf(num_pages=2, text_prefix="Hello")
    extracted_text = PDFService.pdf_to_text(pdf_bytes)

    assert "ConvertXAI Test: Hello 1" in extracted_text
    assert "ConvertXAI Test: Hello 2" in extracted_text

    meta = PDFService.get_pdf_metadata(pdf_bytes)
    assert meta["page_count"] == 2


def test_pdf_merging():
    """Verify merging multiple PDFs into a single continuous document."""
    doc1 = _create_sample_pdf(num_pages=1, text_prefix="First")
    doc2 = _create_sample_pdf(num_pages=2, text_prefix="Second")

    merged_bytes = PDFService.merge_pdfs([doc1, doc2])
    merged_doc = fitz.open(stream=merged_bytes, filetype="pdf")

    assert len(merged_doc) == 3
    merged_doc.close()


def test_pdf_splitting():
    """Verify splitting a multi-page PDF into single page files."""
    doc = _create_sample_pdf(num_pages=4, text_prefix="Split")
    splits = PDFService.split_pdf(doc, pages_per_split=1)

    assert len(splits) == 4
    for sp in splits:
        d = fitz.open(stream=sp, filetype="pdf")
        assert len(d) == 1
        d.close()


def test_pdf_page_extraction_and_deletion():
    """Verify selective page extraction and page removal."""
    doc = _create_sample_pdf(num_pages=5, text_prefix="Page")

    # Extract pages 0 and 2
    extracted = PDFService.extract_pages(doc, [0, 2])
    d_extracted = fitz.open(stream=extracted, filetype="pdf")
    assert len(d_extracted) == 2
    d_extracted.close()

    # Delete page 1
    deleted = PDFService.delete_pages(doc, [1])
    d_deleted = fitz.open(stream=deleted, filetype="pdf")
    assert len(d_deleted) == 4
    d_deleted.close()

    # Zero-page / invalid deletion guards should raise clear ValueError
    with pytest.raises(ValueError, match="at least 1 page"):
        PDFService.delete_pages(doc, [0, 1, 2, 3, 4])

    single_doc = _create_sample_pdf(num_pages=1, text_prefix="Single")
    with pytest.raises(ValueError, match="single-page PDF"):
        PDFService.delete_pages(single_doc, [0])


def test_pdf_watermark():
    """Verify watermarking PDF adds expected text."""
    doc = _create_sample_pdf(num_pages=1, text_prefix="WatermarkTarget")
    watermarked = PDFService.add_watermark(doc, "CONFIDENTIAL")

    watermarked_text = PDFService.pdf_to_text(watermarked)
    assert "CONFIDENTIAL" in watermarked_text


def test_pdf_rotate():
    """Verify page rotation modification."""
    doc = _create_sample_pdf(num_pages=1, text_prefix="RotateTarget")
    rotated = PDFService.rotate_pdf(doc, rotation=90)

    d_rotated = fitz.open(stream=rotated, filetype="pdf")
    assert d_rotated[0].rotation == 90
    d_rotated.close()


def test_pdf_compress():
    """Verify PDF compression produces a valid readable document."""
    doc = _create_sample_pdf(num_pages=2, text_prefix="CompressTarget")
    compressed = PDFService.compress_pdf(doc)

    assert len(compressed) > 0
    d_compressed = fitz.open(stream=compressed, filetype="pdf")
    assert len(d_compressed) == 2
    d_compressed.close()


def test_docx_to_pdf_xml_escaping():
    """Verify DOCX with XML special characters (<, >, &) converts to PDF without ExpatError."""
    from docx import Document

    doc = Document()
    doc.add_paragraph("Testing special XML symbols: x < 10 && y > 20 & <script>alert(1)</script>")
    buf = io.BytesIO()
    doc.save(buf)
    docx_bytes = buf.getvalue()

    pdf_bytes = PDFService.docx_to_pdf(docx_bytes)
    assert len(pdf_bytes) > 0
    pdf_doc = fitz.open(stream=pdf_bytes, filetype="pdf")
    assert len(pdf_doc) == 1
    extracted = pdf_doc[0].get_text()
    assert "Testing special XML symbols" in extracted
    pdf_doc.close()


def test_unlock_unencrypted_pdf():
    """Verify unlocking an unencrypted PDF cleanly returns original bytes and closes handles."""
    doc_bytes = _create_sample_pdf(num_pages=1, text_prefix="PlainUnlock")
    result_bytes = PDFService.unlock_pdf(doc_bytes, "dummy_password")
    assert result_bytes == doc_bytes


def test_docx_conversion_options():
    """Verify all DOCX conversion options (txt, md, html, xml, rtf, odt, jpg, png, tiff, svg)."""
    from docx import Document

    doc = Document()
    doc.add_heading("ConvertX Document Suite", level=1)
    doc.add_paragraph("High performance document processing.")
    buf = io.BytesIO()
    doc.save(buf)
    docx_bytes = buf.getvalue()

    # TXT
    txt = PDFService.docx_to_text(docx_bytes)
    assert "ConvertX Document Suite" in txt

    # Markdown
    md = PDFService.docx_to_markdown(docx_bytes)
    assert "# ConvertX Document Suite" in md

    # HTML
    html = PDFService.docx_to_html(docx_bytes)
    assert "<h1>ConvertX Document Suite</h1>" in html

    # XML
    xml = PDFService.docx_to_xml(docx_bytes)
    assert len(xml) > 0

    # RTF
    rtf = PDFService.docx_to_rtf(docx_bytes)
    assert r"{\rtf" in rtf

    # ODT
    odt = PDFService.docx_to_odt(docx_bytes)
    assert len(odt) > 100

    # Images
    jpg = PDFService.docx_to_images(docx_bytes, "JPEG")
    assert len(jpg) > 0
    png = PDFService.docx_to_images(docx_bytes, "PNG")
    assert len(png) > 0
    tiff = PDFService.docx_to_images(docx_bytes, "TIFF")
    assert len(tiff) > 0
    svg = PDFService.docx_to_svg(docx_bytes)
    assert "<svg" in svg


def test_pdf_crop_uniform_and_edges():
    """Verify cropping PDF with uniform margins and individual edge margins."""
    doc_bytes = _create_sample_pdf(num_pages=2, text_prefix="CropTest")

    # Uniform 36pt crop
    cropped_uniform = PDFService.crop_pdf(doc_bytes, margin_pt=36.0)
    doc_u = fitz.open(stream=cropped_uniform, filetype="pdf")
    assert len(doc_u) == 2
    for page in doc_u:
        cb = page.cropbox
        assert cb.x0 == 36.0
        assert cb.y0 == 36.0
        assert cb.x1 == 595 - 36.0
        assert cb.y1 == 842 - 36.0
    doc_u.close()

    # Individual edge margins: top=20, bottom=30, left=40, right=50
    cropped_edges = PDFService.crop_pdf(
        doc_bytes,
        margin_pt=0.0,
        top_pt=20.0,
        bottom_pt=30.0,
        left_pt=40.0,
        right_pt=50.0,
    )
    doc_e = fitz.open(stream=cropped_edges, filetype="pdf")
    assert len(doc_e) == 2
    for page in doc_e:
        cb = page.cropbox
        assert cb.x0 == 40.0
        assert cb.y0 == 20.0
        assert cb.x1 == 595 - 50.0
        assert cb.y1 == 842 - 30.0
    doc_e.close()


def test_photo_crop_pdf():
    """Verify uploading a photo/image directly to crop_pdf auto-converts to PDF and crops cleanly."""
    from PIL import Image

    img = Image.new("RGB", (400, 600), color="blue")
    img_buf = io.BytesIO()
    img.save(img_buf, format="PNG")
    img_bytes = img_buf.getvalue()

    cropped_pdf = PDFService.crop_pdf(img_bytes, margin_pt=25.0)
    doc = fitz.open(stream=cropped_pdf, filetype="pdf")
    assert len(doc) == 1
    page = doc[0]
    cb = page.cropbox
    assert cb.x0 == 25.0
    assert cb.y0 == 25.0
    assert cb.x1 == 275.0
    assert cb.y1 == 425.0
    assert page.rect.width == 250.0
    assert page.rect.height == 400.0
    doc.close()


def test_pdf_to_text_and_markdown_multipage():
    """Verify multi-page text & structured Markdown extraction across pages."""
    doc = fitz.open()
    for i in range(3):
        page = doc.new_page(width=595, height=842)
        page.insert_text((50, 80), f"Section {i + 1} Overview", fontsize=18)
        page.insert_text((50, 130), f"- Bullet item on page {i + 1}", fontsize=11)
        page.insert_text((50, 160), f"Body paragraph content for verification on page {i + 1}.", fontsize=11)
    buf = io.BytesIO()
    doc.save(buf)
    doc.close()
    pdf_bytes = buf.getvalue()

    txt_out = PDFService.pdf_to_text(pdf_bytes)
    assert "--- Page 1 ---" in txt_out
    assert "--- Page 3 ---" in txt_out
    assert "Body paragraph content for verification on page 2." in txt_out

    md_out = PDFService.pdf_to_markdown(pdf_bytes)
    assert "## Page 1" in md_out
    assert "## Page 3" in md_out
    assert "Section 2 Overview" in md_out
    assert "- Bullet item on page 3" in md_out


def test_render_pdf_pages_pagination():
    """Verify start_page, max_pages, and include_text_data pagination parameters."""
    pdf_bytes = _create_sample_pdf(num_pages=5, text_prefix="Paginated")

    first_batch = PDFService.render_pdf_pages_as_images(
        pdf_bytes, dpi=72, max_pages=2, start_page=1, include_text_data=False
    )
    assert [p["page_number"] for p in first_batch] == [1, 2]
    assert first_batch[0]["text_spans"] == []

    second_batch = PDFService.render_pdf_pages_as_images(
        pdf_bytes, dpi=72, max_pages=3, start_page=3, include_text_data=False
    )
    assert [p["page_number"] for p in second_batch] == [3, 4, 5]
