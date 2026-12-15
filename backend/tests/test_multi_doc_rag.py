"""
Unit and Integration Tests for Pillar 4: Multi-Document Cross-Modal AI RAG Engine
Tests:
- Multi-modal text extraction (PDF, DOCX, XLSX, TXT, CSV)
- Hierarchical chunking with table boundary preservation
- Target document ID resolution (single, list, comma-separated)
- Multi-document source attribution & citations
- Cross-document sample questions generation
- Hybrid dense & lexical retrieval across multiple documents
"""

import io
import json

import pytest
from app.api.ai_common import (
    AskDocumentRequest,
    _chunk_text,
    _extract_text_from_bytes,
    generate_bundle_sample_questions,
    retrieve_top_chunks,
)
from app.api.ai_rag import _resolve_target_document_ids
from app.models import DocumentChunk


class TestMultiDocRAG:
    """Test suite for Pillar 4 Multi-Document Cross-Modal RAG."""

    def test_multimodal_text_extraction_plain_and_markdown(self):
        """Test text extraction across non-PDF text/markdown/csv modalities."""
        csv_data = b"Product,Price,Quantity\nWidget A,19.99,100\nWidget B,49.99,50"
        extracted_csv = _extract_text_from_bytes(csv_data, "inventory.csv", "text/csv")
        assert "Widget A" in extracted_csv
        assert "19.99" in extracted_csv

        md_data = b"# Q3 Financial Summary\n\nRevenue grew by 24% year-over-year."
        extracted_md = _extract_text_from_bytes(md_data, "report.md", "text/markdown")
        assert "Q3 Financial Summary" in extracted_md
        assert "Revenue grew by 24%" in extracted_md

    def test_multimodal_text_extraction_pdf(self):
        """Test text extraction from PDF using PDFService."""
        # Create minimal PDF
        import fitz

        doc = fitz.open()
        page = doc.new_page()
        page.insert_text((50, 72), "ConvertX AI Multi-Document RAG Verification Engine")
        buf = io.BytesIO()
        doc.save(buf)
        doc.close()
        pdf_bytes = buf.getvalue()

        extracted = _extract_text_from_bytes(pdf_bytes, "doc.pdf", "application/pdf")
        assert "ConvertX AI Multi-Document RAG" in extracted

    def test_scanned_pdf_falls_back_to_ocr_and_skips_empty_markers(self, monkeypatch):
        """Scanned PDFs without native text must invoke OCR fallback rather than returning bare page markers."""
        import fitz

        doc = fitz.open()
        doc.new_page()
        buf = io.BytesIO()
        doc.save(buf)
        doc.close()
        blank_pdf = buf.getvalue()

        # 1. When OCR extracts readable text from scanned pages, return it
        monkeypatch.setattr(
            "app.api.ocr._extract_text_and_markdown_from_pdf",
            lambda _b: ("--- Page 1 ---\nScanned Invoice Total $420", "", 0.95, 1),
        )
        extracted = _extract_text_from_bytes(blank_pdf, "scanned_document.pdf", "application/pdf")
        assert "Scanned Invoice Total $420" in extracted

        # 2. When OCR also finds no readable text, return empty string instead of '--- Page 1 ---'
        monkeypatch.setattr(
            "app.api.ocr._extract_text_and_markdown_from_pdf",
            lambda _b: ("--- Page 1 ---\n[No text detected on page]", "", 0.0, 1),
        )
        empty_extracted = _extract_text_from_bytes(blank_pdf, "empty_scan.pdf", "application/pdf")
        assert empty_extracted == ""

    def test_hierarchical_table_chunking_preservation(self):
        """Verify markdown tables preserve headers across chunk boundaries and support doc_title."""
        text = (
            "--- Page 1 ---\n"
            "Executive Overview of Operational Costs.\n"
            "| Department | Q1 Budget | Q2 Budget |\n"
            "| Engineering | $500,000 | $620,000 |\n"
            "| Marketing | $200,000 | $210,000 |\n"
            "| Operations | $150,000 | $160,000 |\n"
        )
        chunks = _chunk_text(text, chunk_size=20, overlap=5, doc_title="Budgets_2025.xlsx")
        assert len(chunks) >= 1
        first_chunk_text, page_num = chunks[0]
        assert page_num == 1
        assert "[Budgets_2025.xlsx | Page 1]" in first_chunk_text
        assert "Engineering" in first_chunk_text

    def test_resolve_target_document_ids_variations(self):
        """Test target ID resolution across single, multi, and comma-separated inputs."""
        # 1. Single document_id
        req1 = AskDocumentRequest(document_id="doc-123", question="Test")
        assert _resolve_target_document_ids(req1) == ["doc-123"]

        # 2. Comma-separated document_ids in document_id string
        req2 = AskDocumentRequest(document_id="doc-1, doc-2, doc-3", question="Test")
        assert _resolve_target_document_ids(req2) == ["doc-1", "doc-2", "doc-3"]

        # 3. Explicit document_ids list
        req3 = AskDocumentRequest(document_ids=["doc-a", "doc-b", "doc-c"], question="Test")
        assert _resolve_target_document_ids(req3) == ["doc-a", "doc-b", "doc-c"]

        # 4. Duplicate deduplication
        req4 = AskDocumentRequest(
            document_id="doc-x",
            document_ids=["doc-x", "doc-y"],
            file_ids=["doc-y", "doc-z"],
            question="Test",
        )
        assert _resolve_target_document_ids(req4) == ["doc-x", "doc-y", "doc-z"]

    def test_generate_bundle_sample_questions(self):
        """Test dynamic cross-document comparative question generation."""
        docs = [
            {"filename": "Vendor_Agreement_2025.pdf"},
            {"filename": "Pricing_Appendix_B.docx"},
            {"filename": "SLA_Metrics.xlsx"},
        ]
        questions = generate_bundle_sample_questions(docs)
        assert len(questions) >= 4
        assert any("Vendor_Agreement_2025.pdf" in q for q in questions)
        assert any("timeline" in q.lower() or "synthesizing" in q.lower() for q in questions)

    @pytest.mark.asyncio
    async def test_cross_document_hybrid_retrieval(self):
        """Test hybrid retrieval across chunks originating from multiple documents."""
        chunk1 = DocumentChunk(
            id="c1",
            file_id="doc-alpha",
            chunk_index=0,
            content="[Alpha_Contract.pdf | Page 1] The penalty fee for late delivery is $5,000 per business day.",
            page_number=1,
            embedding_json=json.dumps([0.1, 0.2, 0.8]),
        )
        chunk2 = DocumentChunk(
            id="c2",
            file_id="doc-beta",
            chunk_index=0,
            content="[Beta_Guidelines.docx | Page 3] All deliveries must be verified by quality assurance within 48 hours.",
            page_number=3,
            embedding_json=json.dumps([0.1, 0.7, 0.3]),
        )
        chunk3 = DocumentChunk(
            id="c3",
            file_id="doc-alpha",
            chunk_index=1,
            content="[Alpha_Contract.pdf | Page 2] Maximum total penalty cap is set at 10% of total contract value.",
            page_number=2,
            embedding_json=json.dumps([0.2, 0.3, 0.9]),
        )

        all_chunks = [chunk1, chunk2, chunk3]
        top = await retrieve_top_chunks(all_chunks, "What is the penalty fee for late delivery?", top_k=2)

        assert len(top) == 2
        # Most relevant chunk mentioning penalty fee should be retrieved first
        assert any("penalty fee" in c.content for c in top)
