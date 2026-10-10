"""
DocuFlow AI — AI Common Helpers & Schemas
Shared request schemas, text extraction, chunking, and retrieval routines.
"""
import io
import json
import uuid
import logging
import asyncio
from typing import Optional, List, Tuple
from pydantic import BaseModel

from app.models import DocumentChunk
from app.services.ai.ai_provider import ai_provider, cosine_similarity, compute_dense_embedding
from app.services.pdf.pdf_service import PDFService
from app.services.ocr.ocr_service import OCRService

logger = logging.getLogger("docuflow.api.ai.common")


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


class TranslateRequest(BaseModel):
    text: str
    target_language: str
    source_language: str = "auto"


def _extract_text_from_bytes(file_bytes: bytes, filename: str, mime_type: str = "") -> str:
    """Extract text from file bytes using PDF text extraction, OCR, or text decoding."""
    text = ""
    safe_name = filename.lower()
    is_pdf = file_bytes.startswith(b"%PDF") or "pdf" in (mime_type or "").lower() or safe_name.endswith(".pdf")
    is_img = "image" in (mime_type or "").lower() or any(safe_name.endswith(ext) for ext in [".png", ".jpg", ".jpeg", ".webp", ".bmp", ".tiff"])

    if is_pdf:
        try:
            text = PDFService.pdf_to_text(file_bytes)
        except Exception:
            text = ""
        if not text.strip():
            try:
                ocr_result = OCRService.ocr_pdf(file_bytes)
                text = ocr_result.get("text", "")
            except Exception:
                text = ""

    elif is_img:
        try:
            ocr_result = OCRService.extract_text_from_image(file_bytes)
            text = ocr_result.get("text", "")
        except Exception:
            text = ""

    # Universal fallback: If text is empty or wasn't a binary PDF/image, try UTF-8 decoding
    if not text.strip():
        try:
            decoded = file_bytes.decode("utf-8", errors="ignore")
            printable_ratio = sum(1 for c in decoded if c.isprintable() or c in "\n\r\t") / max(1, len(decoded))
            if printable_ratio > 0.70 and len(decoded.strip()) > 5:
                text = decoded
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
        comp_match = re.search(r'([A-Z][A-Za-z0-9\s.,&-]+?(?:Pvt\.?\s*Ltd\.?|LLC|Inc\.?|Corp\.?|Services|Store|Delivery|Logistics|Technologies))', first_few)
        type_match = re.search(r'(Order\s+Summary\s*(?:&|and)?\s*Receipt|Tax\s+Invoice|Invoice|Receipt|Purchase\s+Order|Summary|Agreement|Bill)', first_few, re.I)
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
        elif re.match(r'^\d+[\.\)]\s+', line):
            clean = re.sub(r'^\d+[\.\)]\s+', '', line).strip()
            if len(clean) > 8:
                bullet_points.append(clean)

    # 2. If no bullet points found, extract high-yield key factual sentences from text/summary
    if not bullet_points:
        order_match = re.search(r'(?:Order ID|Invoice No|Receipt ID)[:\s]*([A-Za-z0-9\-_]+)', text, re.I)
        date_match = re.search(r'(?:Order Date & Time|Date & Time|Date)[:\s]*([0-9A-Za-z\s,:]+?(?:AM|PM|\d{4}))', text, re.I)
        cust_match = re.search(r'(?:Customer Name|Billed To)[:\s]*([A-Za-z\s.]+)', text, re.I)
        total_match = re.search(r'(?:Total|Grand Total)[:\s]*([₹$€£]?\s*[\d,]+\.?\d*)', text, re.I)
        email_match = re.search(r'[\w\.-]+@[\w\.-]+\.\w+', text)
        phone_match = re.search(r'\+?\d[\d\s-]{8,}\d', text)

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
        sentences = [s.strip() for s in re.split(r'(?<=[.!?])\s+', summary if len(summary) > 60 else text) if len(s.strip()) > 15]
        for s in sentences[:4]:
            bullet_points.append(s)

    if not bullet_points:
        bullet_points = [
            f"The document '{filename}' has been analyzed and indexed.",
            "All content is available for instant interactive document Q&A."
        ]

    return title, bullet_points


def _chunk_text(text: str, chunk_size: int = 500, overlap: int = 50) -> List[Tuple[str, int]]:
    """Split text into overlapping chunks. Returns list of (chunk_text, page_number)."""
    chunks = []
    words = text.split()
    i = 0
    page_num = 1
    while i < len(words):
        chunk_words = words[i:i + chunk_size]
        chunk = " ".join(chunk_words)
        if "--- Page" in chunk:
            try:
                page_num = int(chunk.split("--- Page")[1].split("---")[0].strip())
            except Exception:
                pass
        chunks.append((chunk, page_num))
        i += chunk_size - overlap
    return chunks


async def _build_document_chunks(file_id: str, text: str, chunk_size: int = 500, overlap: int = 50) -> List[DocumentChunk]:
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

    doc_chunks = await asyncio.gather(
        *[_embed_single(i, c_text, p_num) for i, (c_text, p_num) in enumerate(chunks)]
    )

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
    Hybrid RAG retrieval combining dense vector similarity with lexical BM25/keyword scoring.
    """
    if len(chunks) <= top_k:
        return list(chunks)

    import re
    import math

    stop_words = {
        "what", "when", "where", "which", "how", "does", "have", "this", "that", "tell", "show",
        "give", "with", "from", "about", "could", "would", "should", "there", "their", "they"
    }
    q_words = [w for w in re.findall(r'\w{3,}', question.lower()) if w not in stop_words]
    tokens = [w for w in re.findall(r'\w+', question.lower()) if len(w) > 2]
    q_bigrams = [f"{tokens[i]} {tokens[i+1]}" for i in range(len(tokens) - 1)]

    try:
        q_emb = await ai_provider.embed(question)
    except Exception:
        q_emb = []

    scored_chunks = []
    raw_lexical_scores = []
    vector_scores = []

    for c in chunks:
        c_low = c.content.lower()
        lex_score = 0.0

        for w in q_words:
            cnt = c_low.count(w)
            if cnt > 0:
                lex_score += 1.0 + math.log(cnt)

        for bg in q_bigrams:
            if bg in c_low:
                lex_score += 3.5

        if any(k in c_low for k in ["total", "amount", "invoice", "receipt", "order", "date", "customer", "bill to", "tax"]):
            lex_score += 1.5

        matched_unique_words = sum(1 for w in q_words if w in c_low)
        if len(q_words) > 0 and (matched_unique_words / len(q_words)) >= 0.5:
            lex_score += 2.0 * matched_unique_words

        v_score = 0.0
        if q_emb and c.embedding_json:
            try:
                c_emb = json.loads(c.embedding_json)
                v_score = max(0.0, cosine_similarity(q_emb, c_emb))
            except Exception:
                v_score = 0.0
        elif q_emb:
            try:
                c_emb = compute_dense_embedding(c.content)
                v_score = max(0.0, cosine_similarity(q_emb, c_emb))
            except Exception:
                v_score = 0.0

        raw_lexical_scores.append(lex_score)
        vector_scores.append(v_score)

    max_lex = max(raw_lexical_scores) if raw_lexical_scores else 1.0
    min_lex = min(raw_lexical_scores) if raw_lexical_scores else 0.0
    lex_range = max_lex - min_lex if max_lex > min_lex else 1.0

    for idx, c in enumerate(chunks):
        norm_lex = (raw_lexical_scores[idx] - min_lex) / lex_range if max_lex > min_lex else (1.0 if raw_lexical_scores[idx] > 0 else 0.0)
        norm_vec = vector_scores[idx]
        hybrid_score = (0.5 * norm_lex) + (0.5 * norm_vec)
        scored_chunks.append((hybrid_score, c))

    scored_chunks.sort(key=lambda x: x[0], reverse=True)
    
    # Optional: Semantic Re-ranking (Cohere)
    if settings.cohere_api_key:
        try:
            # Send top K*3 candidates for re-ranking
            candidates = [c for _, c in scored_chunks[:top_k * 3]]
            docs = [c.content for c in candidates]
            async with httpx.AsyncClient(timeout=5.0) as client:
                res = await client.post(
                    "https://api.cohere.ai/v1/rerank",
                    headers={
                        "Authorization": f"Bearer {settings.cohere_api_key}",
                        "Content-Type": "application/json"
                    },
                    json={
                        "query": question,
                        "documents": docs,
                        "model": "rerank-english-v3.0",
                        "top_n": top_k
                    }
                )
                if res.status_code == 200:
                    data = res.json()
                    reranked_chunks = []
                    for result in data.get("results", []):
                        idx = result["index"]
                        reranked_chunks.append(candidates[idx])
                    return reranked_chunks
                else:
                    logger.warning(f"Cohere re-rank failed with {res.status_code}, falling back to hybrid RAG")
        except Exception as e:
            logger.warning(f"Cohere re-rank error: {e}, falling back to hybrid RAG")

    top = [c for _, c in scored_chunks[:top_k]]
    return top if top else list(chunks[:top_k])
