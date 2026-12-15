"""
ConvertXAI — AI Common Helpers & Schemas
Shared request schemas, text extraction, chunking, and retrieval routines.
"""

import asyncio
import io
import json
import logging
import uuid
from typing import List, Optional, Tuple

from pydantic import BaseModel

from app.models import DocumentChunk
from app.services.ai.ai_provider import ai_provider
from app.services.pdf.pdf_service import PDFService

logger = logging.getLogger("convertxai.api.ai.common")


class SummarizeRequest(BaseModel):
    file_id: Optional[str] = None
    text: Optional[str] = None
    style: str = "detailed"  # short | detailed | bullets | key_points
    model: Optional[str] = None


class ChatHistoryItem(BaseModel):
    role: str  # "user" | "assistant"
    text: Optional[str] = None
    content: Optional[str] = None


class AskDocumentRequest(BaseModel):
    file_id: Optional[str] = None
    document_id: Optional[str] = None
    file_ids: Optional[List[str]] = None
    document_ids: Optional[List[str]] = None
    bundle_id: Optional[str] = None
    question: str
    model: Optional[str] = None
    history: Optional[List[ChatHistoryItem]] = None


def generate_dynamic_sample_questions(text: str, filename: str) -> List[str]:
    """Generate 4-6 smart contextual questions based on document content."""
    low_text = (filename + " " + text[:6000]).lower()

    if any(k in low_text for k in ["policy", "regulation", "code of conduct", "employee", "handbook", "hr", "conduct"]):
        return [
            "What is the core summary and purpose of this document?",
            "What are the critical employee obligations and compliance requirements?",
            "What are the rules regarding data security, privacy, and confidentiality?",
            "Identify any violations, disciplinary actions, or termination clauses.",
            "What are the key policies on work hours, leave, or benefits?",
        ]
    elif any(k in low_text for k in ["invoice", "receipt", "billing", "bill to", "tax invoice", "purchase order"]):
        return [
            "What is the total amount due, tax calculation, and payment terms?",
            "List all billed line items with quantities and unit prices.",
            "Who is the issuing party and billing customer with contact details?",
            "What are the critical payment due dates and banking details?",
        ]
    elif any(k in low_text for k in ["contract", "agreement", "lease", "nda", "terms of service", "legal"]):
        return [
            "What are the primary obligations and deliverables for each party?",
            "What are the termination conditions, notice periods, and renewal terms?",
            "Identify any liabilities, indemnities, warranties, or penalties.",
            "What governing law and dispute resolution mechanisms apply?",
        ]
    elif any(k in low_text for k in ["resume", "curriculum vitae", "candidate", "experience", "education"]):
        return [
            "What are the candidate's core technical competencies and skills?",
            "Summarize the candidate's professional work history and achievements.",
            "What educational qualifications and certifications are listed?",
            "Highlight candidate strengths and potential role recommendations.",
        ]
    elif any(k in low_text for k in ["financial", "balance sheet", "revenue", "profit", "cash flow", "audit"]):
        return [
            "What are the key financial numbers, revenue, and profit metrics?",
            "What are the primary operational expenses or debt obligations?",
            "Identify any major financial risks or regulatory disclosures.",
            "Summarize the executive financial outlook and growth drivers.",
        ]
    else:
        return [
            "What is the core summary and primary objective of this document?",
            "What are the critical dates, deadlines, obligations, or milestones?",
            "Identify any potential risks, liabilities, or essential caveats.",
            "Extract all key numbers, metrics, and actionable recommendations.",
        ]


def generate_bundle_sample_questions(docs_info: List[dict]) -> List[str]:
    """Generate intelligent cross-document comparative questions for multi-doc workspace bundles."""
    titles = [d.get("filename", f"Doc {i + 1}") for i, d in enumerate(docs_info[:4])]
    if not titles:
        titles = ["Document A", "Document B"]

    first = titles[0]
    second = titles[1] if len(titles) > 1 else "the other documents"

    return [
        f"Compare the core findings, figures, and obligations between {first} and {second}.",
        f"Provide a unified executive briefing synthesizing all {len(docs_info)} documents in this workspace.",
        "Highlight any conflicting metrics, inconsistent dates, or contractual discrepancies across files.",
        "Extract a master timeline of all deadlines, deliverables, and milestones across the documents.",
        "What are the top 3 actionable cross-document conclusions?",
    ]


class TranslateRequest(BaseModel):
    text: str
    target_language: str
    source_language: str = "auto"


def _extract_pdf_text_with_ocr_fallback(
    file_bytes: bytes,
    filename: str = "",
    min_native_words: int = 1,
) -> str:
    """Extract text from a PDF, falling back to neural OCR for scanned/image-only pages."""
    import re

    raw_pdf_text = ""
    try:
        raw_pdf_text = PDFService.pdf_to_text(file_bytes)
    except Exception as exc:
        logger.warning(f"Native PDF text extraction failed for '{filename}': {exc}")

    meaningful = re.sub(r"---\s*Page\s*\d+\s*---", "", raw_pdf_text).strip()
    if len(meaningful.split()) >= min_native_words and len(meaningful) >= 2:
        return raw_pdf_text

    try:
        from app.api.ocr import _extract_text_and_markdown_from_pdf

        ocr_text, _, _, _ = _extract_text_and_markdown_from_pdf(file_bytes)
        ocr_clean = re.sub(
            r"---\s*Page\s*\d+\s*---|\[No text detected on page\]|No recognizable text found in document\.",
            "",
            ocr_text,
        ).strip()
        if len(ocr_clean.split()) >= 1:
            return ocr_text
    except Exception as exc:
        logger.warning(f"OCR fallback failed for scanned PDF '{filename}': {exc}")

    return raw_pdf_text if meaningful else ""


def _extract_text_from_bytes(file_bytes: bytes, filename: str, mime_type: str = "") -> str:
    """Extract text from file bytes across modalities: PDF (with OCR fallback), DOCX, XLSX, PPTX, CSV, MD, TXT, HTML."""
    text = ""
    safe_name = (filename or "").lower()
    mime = (mime_type or "").lower()

    # 1. PDF (with scanned/image-only OCR fallback)
    is_pdf = file_bytes.startswith(b"%PDF") or "pdf" in mime or safe_name.endswith(".pdf")
    if is_pdf:
        text = _extract_pdf_text_with_ocr_fallback(file_bytes, filename, min_native_words=1)

    # 2. DOCX / Word
    if not text.strip() and (safe_name.endswith((".docx", ".doc")) or "word" in mime or "officedocument" in mime):
        try:
            text = PDFService.docx_to_text(file_bytes)
        except Exception:
            try:
                text = PDFService.docx_to_markdown(file_bytes)
            except Exception:
                text = ""

    # 3. XLSX / Excel Spreadsheet
    if not text.strip() and (safe_name.endswith((".xlsx", ".xls")) or "spreadsheet" in mime or "excel" in mime):
        try:
            import openpyxl

            wb = openpyxl.load_workbook(io.BytesIO(file_bytes), data_only=True)
            sheet_texts = []
            for sheet_name in wb.sheetnames:
                ws = wb[sheet_name]
                rows_text = []
                for row in ws.iter_rows(values_only=True):
                    if any(c is not None for c in row):
                        row_str = " | ".join(str(c).strip() if c is not None else "" for c in row)
                        rows_text.append(f"| {row_str} |")
                if rows_text:
                    sheet_texts.append(f"### Sheet: {sheet_name}\n" + "\n".join(rows_text))
            if sheet_texts:
                text = "\n\n".join(sheet_texts)
        except Exception:
            text = ""

    # 4. PPTX / Presentation
    if not text.strip() and (safe_name.endswith((".pptx", ".ppt")) or "presentation" in mime or "powerpoint" in mime):
        try:
            from pptx import Presentation

            prs = Presentation(io.BytesIO(file_bytes))
            slide_texts = []
            for s_idx, slide in enumerate(prs.slides):
                s_lines = []
                for shape in slide.shapes:
                    if getattr(shape, "has_text_frame", False):
                        tf = getattr(shape, "text_frame", None)
                        if tf:
                            txt = getattr(tf, "text", "").strip()
                            if txt:
                                s_lines.append(txt)
                if s_lines:
                    slide_texts.append(f"--- Slide {s_idx + 1} ---\n" + "\n".join(s_lines))
            if slide_texts:
                text = "\n\n".join(slide_texts)
        except Exception:
            text = ""

    # 5. Universal UTF-8 / Text fallback (CSV, TSV, Markdown, HTML, JSON, TXT)
    # Never decode binary container bytes (PDF, ZIP/OOXML, OLE2) as raw text.
    is_binary_container = is_pdf or file_bytes.startswith((b"%PDF", b"PK\x03\x04", b"\xd0\xcf\x11\xe0"))
    if not text.strip() and not is_binary_container:
        for enc in ("utf-8", "latin-1", "utf-16"):
            try:
                decoded = file_bytes.decode(enc, errors="ignore")
                printable_ratio = sum(1 for c in decoded if c.isprintable() or c in "\n\r\t") / max(1, len(decoded))
                if printable_ratio > 0.70 and len(decoded.strip()) > 5:
                    text = decoded
                    break
            except Exception:
                pass

    return text.strip()


def _format_document_title_and_bullets(text: str, filename: str, summary: str) -> Tuple[str, List[str]]:
    """Generate a clean document title and highlight bullet points."""
    import re

    lines = [l.strip() for l in text.split("\n") if l.strip()]
    title = ""
    comp_match = None
    type_match = None
    if lines:
        first_few = " ".join(lines[:5])
        comp_match = re.search(
            r"([A-Z][A-Za-z0-9\s.,&-]+?(?:Pvt\.?\s*Ltd\.?|LLC|Inc\.?|Corp\.?|Services|Store|Delivery|Logistics|Technologies))",
            first_few,
        )
        type_match = re.search(
            r"(Order\s+Summary\s*(?:&|and)?\s*Receipt|Tax\s+Invoice|Invoice|Receipt|Purchase\s+Order|Summary|Agreement|Bill)",
            first_few,
            re.I,
        )
        if comp_match and type_match:
            title = f"{comp_match.group(1).strip()} — {type_match.group(1).strip()}"
        elif comp_match:
            title = f"{comp_match.group(1).strip()} — Document Summary"
        elif type_match:
            title = type_match.group(1).strip()
        elif len(lines[0]) < 60:
            title = lines[0]

    if not title:
        base = filename.rsplit(".", 1)[0].replace("_", " ").replace("-", " ").title()
        title = f"{base} — Document Summary"

    bullet_points = []
    # 1. Check if summary has bullet points
    for line in summary.split("\n"):
        line = line.strip()
        if line.startswith("•") or line.startswith("-") or line.startswith("*"):
            clean = line.lstrip("•-* ").strip()
            if len(clean) > 8:
                bullet_points.append(clean)
        elif re.match(r"^\d+[\.\)]\s+", line):
            clean = re.sub(r"^\d+[\.\)]\s+", "", line).strip()
            if len(clean) > 8:
                bullet_points.append(clean)

    # 2. If no bullet points found, extract high-yield key factual sentences from text/summary
    if not bullet_points:
        order_match = re.search(r"(?:Order ID|Invoice No|Receipt ID)[:\s]*([A-Za-z0-9\-_]+)", text, re.I)
        date_match = re.search(
            r"(?:Order Date & Time|Date & Time|Date)[:\s]*([0-9A-Za-z\s,:]+?(?:AM|PM|\d{4}))", text, re.I
        )
        cust_match = re.search(r"(?:Customer Name|Billed To)[:\s]*([A-Za-z\s.]+)", text, re.I)
        total_match = re.search(r"(?:Total|Grand Total)[:\s]*([₹$€£]?\s*[\d,]+\.?\d*)", text, re.I)
        email_match = re.search(r"[\w\.-]+@[\w\.-]+\.\w+", text)
        phone_match = re.search(r"\+?\d[\d\s-]{8,}\d", text)

        if comp_match or order_match:
            lead = f"The document is an order summary and receipt from {comp_match.group(1).strip() if comp_match else 'the issuer'}"
            contacts = []
            if email_match:
                contacts.append(email_match.group(0))
            if phone_match:
                contacts.append(phone_match.group(0).strip())
            if contacts:
                lead += f", including contact details ({', '.join(contacts)})."
            else:
                lead += "."
            bullet_points.append(lead)

        if order_match or date_match:
            ord_str = f"Order ID is {order_match.group(1)}" if order_match else "Document"
            dt_str = f", with the order date and time recorded as {date_match.group(1).strip()}" if date_match else ""
            bullet_points.append(f"{ord_str}{dt_str}.")

        if cust_match or total_match:
            cust_str = f" for customer {cust_match.group(1).strip()}" if cust_match else ""
            tot_str = f"Total amount recorded is {total_match.group(1).strip()}" if total_match else "Order processed"
            bullet_points.append(f"{tot_str}{cust_str}.")

    # Fallback to general sentences if still empty
    if not bullet_points:
        sentences = [
            s.strip() for s in re.split(r"(?<=[.!?])\s+", summary if len(summary) > 60 else text) if len(s.strip()) > 15
        ]
        for s in sentences[:4]:
            bullet_points.append(s)

    if not bullet_points:
        bullet_points = [
            f"The document '{filename}' has been analyzed and indexed.",
            "All content is available for instant interactive document Q&A.",
        ]

    return title, bullet_points


def _chunk_text(
    text: str,
    chunk_size: int = 500,
    overlap: int = 50,
    doc_title: Optional[str] = None,
) -> List[Tuple[str, int]]:
    """
    Split text into overlapping chunks with hierarchical Markdown table boundary preservation.
    Ensures table headers are prepended to continuation chunks for accurate LLM tabular reasoning.
    Returns list of (chunk_text, page_number).
    """
    chunks = []
    lines = text.split("\n")
    current_words: List[str] = []
    current_page = 1
    active_table_header = ""

    for line in lines:
        line_clean = line.strip()
        if "--- Page" in line_clean or "## Page" in line_clean or "--- Slide" in line_clean:
            import re

            m = re.search(r"(?:Page|Slide)\s*(\d+)", line_clean)
            if m:
                try:
                    current_page = int(m.group(1))
                except Exception:
                    pass

        # Detect table headers to prevent row severance
        if line_clean.startswith("|") and line_clean.endswith("|"):
            if not active_table_header:
                active_table_header = line_clean
        elif not line_clean.startswith("|") and active_table_header:
            active_table_header = ""

        words = line.split()
        if not words:
            continue

        current_words.extend(words)

        if len(current_words) >= chunk_size:
            chunk_body = " ".join(current_words[:chunk_size])
            if active_table_header and not chunk_body.startswith(active_table_header):
                chunk_body = f"{active_table_header}\n{chunk_body}"
            if doc_title:
                chunk_body = f"[{doc_title} | Page {current_page}]\n{chunk_body}"
            chunks.append((chunk_body, current_page))
            current_words = current_words[chunk_size - overlap :]

    if current_words:
        chunk_body = " ".join(current_words)
        if doc_title:
            chunk_body = f"[{doc_title} | Page {current_page}]\n{chunk_body}"
        chunks.append((chunk_body, current_page))

    return chunks if chunks else [(" ".join(text.split()[:chunk_size]), 1)]


async def _build_document_chunks(
    file_id: str, text: str, chunk_size: int = 500, overlap: int = 50
) -> List[DocumentChunk]:
    """Chunk text and compute embeddings concurrently with a bounded semaphore."""
    chunks = _chunk_text(text, chunk_size=chunk_size, overlap=overlap)
    sem = asyncio.Semaphore(10)

    async def _embed_single(idx: int, c_text: str, p_num: int) -> DocumentChunk:
        async with sem:
            emb = await ai_provider.embed(c_text)
            return DocumentChunk(
                id=str(uuid.uuid4()),
                file_id=file_id,
                chunk_index=idx,
                content=c_text,
                page_number=p_num,
                embedding_json=json.dumps(emb),
            )

    doc_chunks = await asyncio.gather(*[_embed_single(i, c_text, p_num) for i, (c_text, p_num) in enumerate(chunks)])

    # Sync chunks to MongoDB Atlas asynchronously (Option A: Hybrid Architecture)
    try:
        from app.services.mongo_service import DocumentChunkRepository

        mongo_chunks = [
            {
                "id": c.id,
                "chunk_index": c.chunk_index,
                "content": c.content,
                "page_number": c.page_number,
                "embedding": json.loads(c.embedding_json) if c.embedding_json else [],
            }
            for c in doc_chunks
        ]
        asyncio.create_task(DocumentChunkRepository.save_chunks(file_id, mongo_chunks))
    except Exception as e:
        logger.warning(f"MongoDB chunk sync warning: {e}")

    return list(doc_chunks)


async def background_build_and_index_chunks(file_id: str, text: str, chunk_size: int = 500, overlap: int = 50):
    """Background task to build document chunks and save to SQL db out-of-band."""
    from app.database import AsyncSessionLocal

    try:
        async with AsyncSessionLocal() as session:
            doc_chunks = await _build_document_chunks(file_id, text, chunk_size, overlap)
            for chunk in doc_chunks:
                session.add(chunk)
            await session.commit()
    except Exception as e:
        logger.error(f"Background indexing failed for {file_id}: {e}")


import httpx

from app.config import settings


async def retrieve_top_chunks(chunks: List[DocumentChunk], question: str, top_k: int = 6) -> List[DocumentChunk]:
    """
    Hybrid RAG retrieval combining dense vector similarity with lexical BM25 term frequency scoring,
    fused using Reciprocal Rank Fusion (RRF) and optional Cohere cross-encoder re-ranking.
    """
    if len(chunks) <= top_k:
        return list(chunks)

    try:
        q_emb = await ai_provider.embed(question)
    except Exception:
        q_emb = []

    from app.services.ai.hybrid_search import hybrid_search_retrieve

    def _extract_chunk_emb(c: DocumentChunk) -> Optional[List[float]]:
        if c.embedding_json:
            try:
                return json.loads(c.embedding_json)
            except Exception:
                return None
        return None

    # Retrieve top candidates via Reciprocal Rank Fusion (RRF)
    # Fetch top_k * 3 candidates if Cohere re-ranking is configured, else top_k
    candidate_limit = top_k * 3 if settings.cohere_api_key else top_k
    top_candidates = hybrid_search_retrieve(
        query=question,
        documents=chunks,
        get_content=lambda c: c.content,
        get_embedding=_extract_chunk_emb,
        query_embedding=q_emb if q_emb else None,
        top_k=candidate_limit,
        rrf_k=60,
        lexical_weight=0.5,
        dense_weight=0.5,
    )

    # Optional: Cross-Encoder Semantic Re-ranking (Cohere)
    if settings.cohere_api_key and top_candidates:
        try:
            docs = [c.content for c in top_candidates]
            async with httpx.AsyncClient(timeout=5.0) as client:
                res = await client.post(
                    "https://api.cohere.ai/v1/rerank",
                    headers={"Authorization": f"Bearer {settings.cohere_api_key}", "Content-Type": "application/json"},
                    json={"query": question, "documents": docs, "model": "rerank-english-v3.0", "top_n": top_k},
                )
                if res.status_code == 200:
                    data = res.json()
                    reranked_chunks = []
                    for result in data.get("results", []):
                        idx = result["index"]
                        reranked_chunks.append(top_candidates[idx])
                    return reranked_chunks
                else:
                    logger.warning(f"Cohere re-rank failed with {res.status_code}, falling back to RRF hybrid RAG")
        except Exception as e:
            logger.warning(f"Cohere re-rank error: {e}, falling back to RRF hybrid RAG")

    return list(top_candidates[:top_k])
