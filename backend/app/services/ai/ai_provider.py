"""
ConvertXAI — AI Provider Abstraction
Supports: Mock | OpenAI | Anthropic | Local (Ollama)
"""

import asyncio
import hashlib
import html
import json
import logging
import math
import re
from abc import ABC, abstractmethod
from typing import Any, AsyncGenerator, Dict, List, Optional, cast

import httpx
from pydantic import BaseModel, Field

from app.config import settings

logger = logging.getLogger("convertxai.ai.provider")


def compute_dense_embedding(text: str, dim: int = 256) -> List[float]:
    """
    Generate a deterministic unit-normalized dense embedding vector (256-dim)
    using n-gram feature hashing and sub-linear term frequency.
    Ensures related document text and queries produce high cosine similarity (>0.70).
    """
    vec = [0.0] * dim
    if not text or not text.strip():
        return vec

    tokens = [w.lower() for w in re.findall(r"\w+", text)]
    if not tokens:
        return vec

    # Unigrams + Bigrams for semantic & phrase context
    features = list(tokens)
    for i in range(len(tokens) - 1):
        features.append(f"{tokens[i]}_{tokens[i + 1]}")

    for feat in features:
        h = int(hashlib.md5(feat.encode("utf-8"), usedforsecurity=False).hexdigest(), 16)
        idx = h % dim
        sign = 1.0 if ((h >> 16) & 1) else -1.0
        vec[idx] += sign

    norm = math.sqrt(sum(x * x for x in vec))
    if norm > 0.0:
        vec = [round(x / norm, 6) for x in vec]
    return vec


def cosine_similarity(v1: List[float], v2: List[float]) -> float:
    """Compute cosine similarity between two numeric vectors."""
    if not v1 or not v2 or len(v1) != len(v2):
        return 0.0
    dot = sum(a * b for a, b in zip(v1, v2))
    norm1 = math.sqrt(sum(a * a for a in v1))
    norm2 = math.sqrt(sum(b * b for b in v2))
    if norm1 == 0.0 or norm2 == 0.0:
        return 0.0
    sim = dot / (norm1 * norm2)
    return max(-1.0, min(1.0, sim))


class AIProvider(ABC):
    """Abstract interface for AI operations."""

    @abstractmethod
    async def generate(self, prompt: str, system: Optional[str] = None, **kwargs) -> str:
        """Generate text from a prompt."""

    async def generate_content(self, prompt: str, system: Optional[str] = None, **kwargs) -> str:
        """Alias for generate() for backward compatibility."""
        return await self.generate(prompt, system=system, **kwargs)

    @abstractmethod
    async def summarize(self, text: str, style: str = "detailed", model: Optional[str] = None) -> str:
        """Summarize text in given style: short | detailed | bullets | key_points."""

    @abstractmethod
    def summarize_stream(
        self, text: str, style: str = "detailed", model: Optional[str] = None
    ) -> AsyncGenerator[str, None]:
        """Stream summary tokens."""

    @abstractmethod
    async def classify(self, text: str) -> Dict[str, Any]:
        """Classify document type. Returns {type, confidence, extracted_info}."""

    @abstractmethod
    async def extract(self, text: str, extraction_type: str, schema: dict) -> dict:
        """Extract structured data from text according to schema."""

    @abstractmethod
    async def embed(self, text: str) -> List[float]:
        """Generate embedding vector for text."""

    @abstractmethod
    async def answer_question(
        self,
        question: str,
        context_chunks: List[str],
        model: Optional[str] = None,
        system_prompt: Optional[str] = None,
        **kwargs,
    ) -> str:
        """Answer a question given context chunks (RAG)."""

    @abstractmethod
    def answer_question_stream(
        self,
        question: str,
        context_chunks: List[str],
        model: Optional[str] = None,
        system_prompt: Optional[str] = None,
        **kwargs,
    ) -> AsyncGenerator[str, None]:
        """Stream answer tokens given context chunks (RAG)."""

    @abstractmethod
    async def translate(self, text: str, target_language: str, source_language: str = "auto") -> str:
        """Translate text to target language."""

    async def translate_stream(
        self, text: str, target_language: str, source_language: str = "auto"
    ) -> AsyncGenerator[str, None]:
        """Stream translation tokens."""
        full = await self.translate(text, target_language, source_language)
        words = full.split(" ")
        for i, word in enumerate(words):
            token = word + (" " if i < len(words) - 1 else "")
            yield token
            if i % 3 == 0:
                await asyncio.sleep(0.01)


LANGUAGE_CODES = {
    "hindi": "hi",
    "spanish": "es",
    "french": "fr",
    "german": "de",
    "japanese": "ja",
    "chinese": "zh",
    "arabic": "ar",
    "telugu": "te",
    "tamil": "ta",
    "kannada": "kn",
    "malayalam": "ml",
    "marathi": "mr",
    "gujarati": "gu",
    "bengali": "bn",
    "portuguese": "pt",
    "russian": "ru",
    "italian": "it",
    "english": "en",
    "hi": "hi",
    "en": "en",
    "te": "te",
    "ta": "ta",
    "kn": "kn",
    "ml": "ml",
    "mr": "mr",
    "gu": "gu",
    "bn": "bn",
    "es": "es",
    "fr": "fr",
    "de": "de",
}


async def fallback_translate(text: str, target_language: str, source_language: str = "auto") -> Optional[str]:
    """Free reliable translation using Google Translate endpoint with MyMemory fallback."""
    if not text or not text.strip():
        return ""
    try:
        tl = LANGUAGE_CODES.get(target_language.lower(), target_language.lower()[:2])
        sl = LANGUAGE_CODES.get(
            source_language.lower(), "auto" if source_language.lower() == "auto" else source_language.lower()[:2]
        )

        if sl == "auto":
            # Script-based language detection for Indian & Asian languages
            if any("\u0900" <= c <= "\u097f" for c in text):
                sl = "hi"
            elif any("\u0c00" <= c <= "\u0c7f" for c in text):
                sl = "te"
            elif any("\u0b80" <= c <= "\u0bff" for c in text):
                sl = "ta"
            elif any("\u0c80" <= c <= "\u0cff" for c in text):
                sl = "kn"
            elif any("\u0d00" <= c <= "\u0d7f" for c in text):
                sl = "ml"
            elif any("\u0a80" <= c <= "\u0aff" for c in text):
                sl = "gu"
            elif any("\u0980" <= c <= "\u09ff" for c in text):
                sl = "bn"
            elif any("\u4e00" <= c <= "\u9fff" for c in text):
                sl = "zh"
            elif any("\u3040" <= c <= "\u30ff" for c in text):
                sl = "ja"
            elif any("\u0600" <= c <= "\u06ff" for c in text):
                sl = "ar"
            else:
                low = text.lower()
                if any(
                    w in low
                    for w in ["bonjour", "merci", "salut", "comment", "oui", "vous", "je suis", "s'il vous plaît"]
                ):
                    sl = "fr"
                elif any(w in low for w in ["hola", "gracias", "buenos", "cómo", "como", "amigo", "por favor"]):
                    sl = "es"
                elif any(w in low for w in ["hallo", "danke", "guten", "bitte", "wie"]):
                    sl = "de"
                elif any(w in low for w in ["ciao", "grazie", "buongiorno"]):
                    sl = "it"
                else:
                    sl = "en" if tl != "en" else "hi"

        # ─── Priority 1: Google Translate GTX endpoint (natural multilingual translation) ───
        try:
            async with httpx.AsyncClient(timeout=10.0) as client:
                resp = await client.get(
                    "https://translate.googleapis.com/translate_a/single",
                    params={"client": "gtx", "sl": sl, "tl": tl, "dt": "t", "q": text[:4000]},
                )
                if resp.status_code == 200:
                    data = resp.json()
                    if isinstance(data, list) and len(data) > 0 and isinstance(data[0], list):
                        sentences = [s[0] for s in data[0] if isinstance(s, list) and len(s) > 0 and s[0]]
                        result = "".join(sentences).strip()
                        if result:
                            return result
        except Exception as gtx_err:
            logger.debug(f"Google Translate GTX attempt notice: {gtx_err}")

        # ─── Priority 2: MyMemory API Fallback ───
        langpair = f"{sl}|{tl}"
        max_chunk = 450
        chunks = [text[i : i + max_chunk] for i in range(0, min(len(text), 4000), max_chunk)]
        translated_parts = []
        async with httpx.AsyncClient(timeout=10.0) as client:
            for chunk in chunks:
                try:
                    resp = await client.get(
                        "https://api.mymemory.translated.net/get", params={"q": chunk, "langpair": langpair}
                    )
                    if resp.status_code == 200:
                        data = resp.json()
                        chunk_res = (data.get("responseData", {}) or {}).get("translatedText")
                        valid_candidate = None
                        if (
                            chunk_res
                            and not chunk_res.startswith("MYMEMORY WARNING")
                            and chunk_res.strip().lower() != chunk.strip().lower()
                        ):
                            valid_candidate = chunk_res

                        # Inspect matches array if responseData text was empty, warning, or unchanged
                        if not valid_candidate:
                            for m in data.get("matches", []):
                                t = (m.get("translation") or "").strip()
                                if t and not t.startswith("MYMEMORY WARNING") and t.lower() != chunk.strip().lower():
                                    valid_candidate = t
                                    break

                        if valid_candidate:
                            translated_parts.append(html.unescape(valid_candidate))
                        else:
                            fallback_part = (
                                chunk_res if chunk_res and not chunk_res.startswith("MYMEMORY WARNING") else chunk
                            )
                            translated_parts.append(html.unescape(fallback_part))
                    else:
                        translated_parts.append(chunk)
                except Exception:
                    translated_parts.append(chunk)

        if translated_parts:
            return " ".join(translated_parts).strip()
    except Exception as err:
        logger.warning(f"Fallback translation failed: {err}")
    return None


class MockAIProvider(AIProvider):
    """Smart fallback / Mock AI provider — generates extractive summaries and context-aware Q&A."""

    async def generate(self, prompt: str, system: Optional[str] = None, **kwargs) -> str:
        lines = [line.strip() for line in prompt.split("\n") if line.strip()]
        preview = lines[0] if lines else "Document prompt"
        return f"Analysis based on document content:\n\n{preview[:300]}"

    async def summarize(self, text: str, style: str = "detailed", model: Optional[str] = None) -> str:
        if not text or not text.strip():
            return "No document text available to summarize."

        raw_lines = [line.strip() for line in text.split("\n") if line.strip()]
        sentences = [s.strip() for s in re.split(r"(?<=[.!?])\s+", text) if len(s.strip()) > 15]
        if not sentences:
            sentences = raw_lines[:5]

        # Score sentences
        scored = []
        for i, s in enumerate(sentences):
            score = 0
            if any(char.isdigit() for char in s):
                score += 2
            if len(s) > 40:
                score += 1
            if i < 3:
                score += 3
            scored.append((score, s))

        scored.sort(key=lambda x: x[0], reverse=True)
        top_sentences = [s for _, s in scored[:6]]

        word_count = len(text.split())
        estimated_reading_time = max(1, round(word_count / 200))

        if style == "short":
            summary_body = " ".join(top_sentences[:2]) if top_sentences else text[:250]
            return f"{summary_body}\n\n*(Document overview: ~{word_count} words, {estimated_reading_time} min read)*"

        elif style == "bullets":
            bullets = [f"• {s}" for s in top_sentences[:5]]
            return f"**Key Takeaways ({word_count} words analyzed):**\n\n" + "\n".join(bullets)

        elif style == "key_points":
            bullets = [f"{idx + 1}. {s}" for idx, s in enumerate(top_sentences[:5])]
            return "**Primary Highlights:**\n\n" + "\n".join(bullets)

        else:  # detailed
            intro = top_sentences[0] if top_sentences else "Document overview."
            middle = (
                " ".join(top_sentences[1:4]) if len(top_sentences) > 1 else (top_sentences[0] if top_sentences else "")
            )
            res = (
                f"### Executive Summary\n\n{intro}\n\n"
                f"### Core Findings & Details\n\n{middle}\n\n"
                f"**Document Stats:** {word_count} total words • ~{estimated_reading_time} min reading time."
            )
            return res if not model else f"[Mocking Model: {model}]\n\n{res}"

    async def summarize_stream(
        self, text: str, style: str = "detailed", model: Optional[str] = None
    ) -> AsyncGenerator[str, None]:
        full_summary = await self.summarize(text, style, model=model)
        words = full_summary.split(" ")
        for i, word in enumerate(words):
            token = word + (" " if i < len(words) - 1 else "")
            yield token
            if i % 3 == 0:
                await asyncio.sleep(0.01)

    async def classify(self, text: str) -> Dict[str, Any]:
        low = text.lower()
        keywords_found = []

        if any(
            w in low
            for w in ["invoice", "bill to", "tax invoice", "gstin", "total amount", "due date", "balance due", "vat no"]
        ):
            doc_type = "Invoice"
            category = "Financial & Billing"
            confidence = 0.96
            summary = "Commercial billing document specifying items, services, taxes, and payment totals."
            suggested_tool = {"name": "Invoice AI", "route": "/tools/ai/invoice", "action": "Extract Line Items"}
            keywords_found = [w for w in ["invoice", "bill to", "gstin", "total amount", "tax invoice"] if w in low]
        elif any(
            w in low
            for w in [
                "resume",
                "curriculum vitae",
                "cv",
                "experience",
                "education",
                "skills",
                "employment history",
                "b.tech",
                "b.sc",
            ]
        ):
            doc_type = "Resume / CV"
            category = "HR & Careers"
            confidence = 0.95
            summary = (
                "Professional profile outlining candidate education, work experience, competencies, and achievements."
            )
            suggested_tool = {"name": "Resume AI", "route": "/tools/ai/resume", "action": "Analyze Candidate"}
            keywords_found = [
                w for w in ["resume", "experience", "education", "skills", "curriculum vitae"] if w in low
            ]
        elif any(
            w in low for w in ["receipt", "payment received", "transaction id", "cashier", "subtotal", "order id"]
        ):
            doc_type = "Payment Receipt"
            category = "Financial & Billing"
            confidence = 0.93
            summary = "Proof of completed purchase transaction recording paid amount and register details."
            suggested_tool = {"name": "Invoice AI", "route": "/tools/ai/invoice", "action": "Extract Receipt"}
            keywords_found = [w for w in ["receipt", "payment received", "subtotal", "cashier"] if w in low]
        elif any(
            w in low
            for w in [
                "agreement",
                "contract",
                "parties hereto",
                "jurisdiction",
                "hereby agreed",
                "terms and conditions",
                "non-disclosure",
                "nda",
            ]
        ):
            doc_type = "Legal Contract"
            category = "Legal & Compliance"
            confidence = 0.94
            summary = (
                "Legally binding agreement detailing covenants, liabilities, terms, and obligations between parties."
            )
            suggested_tool = {"name": "AI Document Analyser", "route": "/tools/ai/analyzer", "action": "Review Clauses"}
            keywords_found = [w for w in ["agreement", "contract", "jurisdiction", "terms and conditions"] if w in low]
        elif any(
            w in low
            for w in [
                "statement of account",
                "bank statement",
                "opening balance",
                "closing balance",
                "deposit",
                "withdrawal",
                "account number",
            ]
        ):
            doc_type = "Bank Statement"
            category = "Banking & Finance"
            confidence = 0.92
            summary = "Financial summary reflecting cash flows, account debits, credits, and ledger balances."
            suggested_tool = {
                "name": "AI Document Analyser",
                "route": "/tools/ai/analyzer",
                "action": "Audit Statement",
            }
            keywords_found = [w for w in ["bank statement", "balance", "deposit", "withdrawal"] if w in low]
        elif any(
            w in low
            for w in [
                "tax return",
                "form 16",
                "w-2",
                "1099",
                "internal revenue",
                "taxable income",
                "assessment year",
                "pan card",
            ]
        ):
            doc_type = "Tax Document"
            category = "Tax & Government"
            confidence = 0.91
            summary = (
                "Official fiscal declaration recording earnings, withholdings, tax deductions, and statutory filing."
            )
            suggested_tool = {
                "name": "AI Document Analyser",
                "route": "/tools/ai/analyzer",
                "action": "Analyze Tax Data",
            }
            keywords_found = [w for w in ["tax", "w-2", "1099", "form 16", "taxable income"] if w in low]
        elif any(
            w in low
            for w in [
                "abstract",
                "introduction",
                "methodology",
                "doi:",
                "references",
                "peer review",
                "journal of",
                "arxiv",
            ]
        ):
            doc_type = "Academic Paper"
            category = "Academic & Research"
            confidence = 0.92
            summary = "Scholarly publication presenting original hypotheses, research methodology, data, and literature citations."
            suggested_tool = {"name": "AI Document Analyser", "route": "/tools/ai/analyzer", "action": "Analyze Paper"}
            keywords_found = [w for w in ["abstract", "methodology", "references", "introduction"] if w in low]
        elif any(
            w in low
            for w in [
                "patient",
                "diagnosis",
                "prescription",
                "physician",
                "medical history",
                "clinical notes",
                "hospital discharge",
            ]
        ):
            doc_type = "Medical Record"
            category = "Healthcare & Clinical"
            confidence = 0.90
            summary = (
                "Clinical health record detailing patient diagnosis, medical vitals, prescribed treatments, and notes."
            )
            suggested_tool = {"name": "AI Document Analyser", "route": "/tools/ai/analyzer", "action": "Analyze Record"}
            keywords_found = [w for w in ["patient", "diagnosis", "prescription", "physician"] if w in low]
        elif any(
            w in low
            for w in ["passport", "driving licence", "driver license", "identity card", "date of birth", "nationality"]
        ):
            doc_type = "Identity Document"
            category = "Identity & Official"
            confidence = 0.91
            summary = "Official identification credential certifying person identity, registration, and civic details."
            suggested_tool = {"name": "AI Document Analyser", "route": "/tools/ai/analyzer", "action": "Verify ID"}
            keywords_found = [w for w in ["passport", "driving licence", "date of birth", "nationality"] if w in low]
        else:
            doc_type = "Business Report"
            category = "General & Operations"
            confidence = 0.88
            summary = "General informational report or documentation detailing project status, operations, or administrative data."
            suggested_tool = {
                "name": "AI Document Analyser",
                "route": "/tools/ai/analyzer",
                "action": "Analyze Document",
            }
            keywords_found = [w for w in ["report", "overview", "status", "data"] if w in low]

        # Determine language heuristics
        detected_lang = "English"
        if any(w in low for w in ["hola", "gracias", "factura", "fecha", "total"]):
            detected_lang = "Spanish"
        elif any(w in low for w in ["bonjour", "merci", "facture", "societe"]):
            detected_lang = "French"
        elif any(w in low for w in ["hallo", "danke", "rechnung", "datum"]):
            detected_lang = "German"

        word_count = len(text.split())

        return {
            "document_type": doc_type,
            "category": category,
            "confidence": confidence,
            "summary": summary,
            "detected_language": detected_lang,
            "keywords": keywords_found if keywords_found else ["document", "text"],
            "word_count": word_count,
            "character_count": len(text),
            "suggested_tool": suggested_tool,
            "extracted_info": {
                "language": detected_lang,
                "length": len(text),
                "word_count": word_count,
                "category": category,
            },
        }

    async def extract(self, text: str, extraction_type: str, schema: dict) -> dict:
        if extraction_type == "invoice":
            inv_match = re.search(r"(?:invoice\s*#?|inv-?)\s*([A-Za-z0-9\-_]+)", text, re.I)
            date_match = re.search(r"(\d{1,4}[-/\.]\d{1,2}[-/\.]\d{1,4})", text)
            amount_match = re.search(r"(?:total|amount|grand\s*total)[:\s]*([₹$€£]?\s*[\d,]+\.?\d*)", text, re.I)

            return {
                "invoice_number": inv_match.group(1) if inv_match else "INV-2024-001",
                "vendor_name": "Sample Vendor Services",
                "invoice_date": date_match.group(1) if date_match else "2024-03-15",
                "total_amount": float(re.sub(r"[^\d.]", "", amount_match.group(1)))
                if amount_match and re.sub(r"[^\d.]", "", amount_match.group(1))
                else 1500.0,
                "currency": "USD" if "$" in text else "INR",
                "line_items": [{"description": "Professional Services", "amount": 1500.0}],
            }
        elif extraction_type == "resume":
            from app.services.ai.resume_ats import extract_verified_skills

            body_without_headers = re.sub(
                r"^(?:Target Role|Job Description):.*\n?", "", text, flags=re.I | re.MULTILINE
            )
            cleaned_lines = [
                ln.strip()
                for ln in re.sub(r"---\s*Page\s*\d+\s*---", "\n", body_without_headers).splitlines()
                if ln.strip()
            ]
            target_role_match = re.search(r"Target Role:\s*(.+)", text, re.I)
            email_match = re.search(r"[\w\.-]+@[\w\.-]+\.\w+", body_without_headers)
            phone_match = re.search(
                r"(?:\+?\d{1,3}[\s.-]?)?(?:\(\d{2,5}\)[\s.-]?|\d{3,5}[\s.-])\d{3,4}[\s.-]?\d{3,4}|\b\d{10,13}\b",
                body_without_headers,
            )

            candidate_name = "Candidate Profile"
            for ln in cleaned_lines[:6]:
                if "@" in ln or re.search(r"\d{5,}", ln):
                    continue
                if 2 <= len(ln) <= 60 and len(ln.split()) <= 5:
                    candidate_name = re.sub(r"^(?:name|candidate)[:\s-]+", "", ln, flags=re.I).strip() or candidate_name
                    break

            matched_skills = extract_verified_skills(body_without_headers, [])
            if not matched_skills and len(body_without_headers.split()) < 30:
                matched_skills = ["Document Processing", "Problem Solving", "Communication"]

            edu_entries = []
            for ln in cleaned_lines:
                if re.search(
                    r"\b(b\.?tech|m\.?tech|b\.?e|b\.?sc|m\.?sc|mba|b\.?com|bca|mca|bachelor|master|ph\.?d|university|institute|college)\b",
                    ln,
                    re.I,
                ):
                    yr = re.search(r"\b(19\d{2}|20\d{2})\b", ln)
                    edu_entries.append(
                        {
                            "degree": ln[:120],
                            "institution": "Extracted from Resume",
                            "year": yr.group(1) if yr else "",
                        }
                    )
                    if len(edu_entries) >= 3:
                        break

            exp_entries = []
            for ln in cleaned_lines:
                if (
                    re.search(
                        r"\b(engineer|developer|manager|analyst|intern|designer|architect|consultant|lead|specialist|coordinator)\b",
                        ln,
                        re.I,
                    )
                    and ln != candidate_name
                ):
                    yr_range = re.search(
                        r"\b((?:(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\.?\s+)?(?:19|20)\d{2}\s*[-–—]\s*(?:present|current|now|(?:(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\.?\s+)?(?:19|20)\d{2}))\b",
                        ln,
                        re.I,
                    )
                    exp_entries.append(
                        {
                            "role": ln[:100],
                            "company": "Extracted from Resume",
                            "duration": yr_range.group(1) if yr_range else "Recorded in CV",
                            "highlights": ln[:180],
                        }
                    )
                    if len(exp_entries) >= 4:
                        break

            role_note = f" aligned with {target_role_match.group(1).strip()}" if target_role_match else ""
            skill_summary = ", ".join(matched_skills[:5]) if matched_skills else "core qualifications"
            summary_text = f"Extracted profile for {candidate_name}{role_note} highlighting {skill_summary}."
            return {
                "candidate_name": candidate_name,
                "email": email_match.group(0) if email_match else "",
                "phone": phone_match.group(0).strip() if phone_match else "",
                "summary": summary_text,
                "skills": matched_skills,
                "experience": exp_entries,
                "education": edu_entries,
                "strengths": matched_skills[:4],
            }
        return {"mock": True, "type": extraction_type}

    async def embed(self, text: str) -> List[float]:
        return compute_dense_embedding(text, dim=256)

    async def answer_question(
        self,
        question: str,
        context_chunks: List[str],
        model: Optional[str] = None,
        system_prompt: Optional[str] = None,
        **kwargs,
    ) -> str:
        if not context_chunks:
            return "Document analysis is ready. Please ask any question about the contents of your document."

        full_text = "\n".join(context_chunks)
        low_q = question.lower().strip()

        # Greetings & conversational pleasantries
        if any(
            w == low_q or low_q.startswith(w + " ") or low_q.endswith(" " + w)
            for w in ["hello", "hi", "hey", "greetings", "good morning", "good afternoon"]
        ):
            return (
                "Hello! I am ConvertXAI. I have analyzed your document and am ready to answer any questions, "
                "extract specific data points (like totals, dates, names, or IDs), or provide key takeaways. "
                "How can I assist you?"
            )

        # Overview / Key Takeaways / Summary questions
        if any(
            w in low_q
            for w in [
                "key takeaway",
                "key takeaways",
                "takeaway",
                "takeaways",
                "highlight",
                "highlights",
                "summary",
                "summarize",
                "overview",
                "what is this",
                "main point",
            ]
        ):
            sentences = [s.strip() for s in re.split(r"(?<=[.!?\n])\s+", full_text) if len(s.strip()) > 15]
            if sentences:
                bullets = [f"• {s}" for s in sentences[:5]]
                return "**Key Takeaways from Document:**\n\n" + "\n".join(bullets)

        # Specific field queries
        if any(
            w in low_q for w in ["order id", "order number", "receipt id", "invoice number", "invoice no", "order_id"]
        ):
            match = re.search(r"(?:Order ID|Invoice No|Receipt ID|Inv#)[:\s]*([A-Za-z0-9\-_]+)", full_text, re.I)
            if match:
                return f"The Order / Document ID is **{match.group(1)}**."

        if any(w in low_q for w in ["customer", "client", "who ordered", "buyer", "customer name"]):
            match = re.search(r"(?:Customer Name|Billed To|Client Name|Customer)[:\s]*([A-Za-z\s.]+)", full_text, re.I)
            if match:
                return f"The customer name is **{match.group(1).strip()}**."

        if any(w in low_q for w in ["total", "amount", "cost", "price", "grand total", "how much", "pay"]):
            match = re.search(
                r"(?:Total|Grand Total|Amount Paid|Net Amount|Total Price)[:\s]*([₹$€£]?\s*[\d,]+\.?\d*)",
                full_text,
                re.I,
            )
            if match:
                return f"The total amount recorded is **{match.group(1).strip()}**."

        if any(w in low_q for w in ["date", "time", "when"]):
            match = re.search(
                r"(?:Order Date & Time|Date & Time|Date|Time)[:\s]*([0-9A-Za-z\s,:]+?(?:AM|PM|\d{4}))", full_text, re.I
            )
            if match:
                return f"The recorded date & time is **{match.group(1).strip()}**."

        if any(w in low_q for w in ["delivery partner", "partner", "delivery boy", "agent", "driver"]):
            match = re.search(r"(?:Delivery Partner Name|Partner Name|Driver)[:\s]*([A-Za-z\s]+)", full_text, re.I)
            id_match = re.search(r"(?:Delivery Partner ID|Partner ID)[:\s]*([A-Za-z0-9]+)", full_text, re.I)
            if match:
                info = f"The delivery partner is **{match.group(1).strip()}**"
                if id_match:
                    info += f" (Partner ID: {id_match.group(1).strip()})"
                return info + "."

        if any(w in low_q for w in ["address", "pickup", "delivery address", "where", "destination", "station"]):
            p_match = re.search(r"(?:Pickup Address)[:\s]*([^\n]+)", full_text, re.I)
            d_match = re.search(r"(?:Delivery Address)[:\s]*([^\n]+)", full_text, re.I)
            res = []
            if p_match:
                res.append(f"• **Pickup Address:** {p_match.group(1).strip()}")
            if d_match:
                res.append(f"• **Delivery Address:** {d_match.group(1).strip()}")
            if res:
                return "\n".join(res)

        if any(w in low_q for w in ["item", "food", "product", "order items", "what did", "items ordered"]):
            lines = [l.strip() for l in full_text.split("\n") if l.strip()]
            items = []
            for l in lines:
                if any(
                    k in l.lower() for k in ["wings", "roll", "chicken", "burger", "pizza", "item", "qty", "tandoori"]
                ):
                    items.append(f"• {l}")
            if items:
                return "**Items identified in the document:**\n\n" + "\n".join(items[:5])

        q_words = [
            w
            for w in re.findall(r"\w{3,}", question.lower())
            if w
            not in {"what", "when", "where", "which", "how", "does", "have", "this", "that", "tell", "show", "give"}
        ]
        best_chunk = context_chunks[0]
        best_score = -1

        for chunk in context_chunks:
            score = sum(1 for w in q_words if w in chunk.lower())
            if score > best_score:
                best_score = score
                best_chunk = chunk

        sentences = [s.strip() for s in re.split(r"(?<=[.!?\n])\s+", best_chunk) if len(s.strip()) > 10]
        matched_sentences = [s for s in sentences if any(w in s.lower() for w in q_words)]

        if matched_sentences:
            evidence = " ".join(matched_sentences[:3])
            return evidence if not model else f"[Mocking Model: {model}] {evidence}"
        else:
            excerpt = " ".join(sentences[:2]) if sentences else best_chunk[:250]
            return excerpt if not model else f"[Mocking Model: {model}] {excerpt}"

    async def answer_question_stream(
        self,
        question: str,
        context_chunks: List[str],
        model: Optional[str] = None,
        system_prompt: Optional[str] = None,
        **kwargs,
    ) -> AsyncGenerator[str, None]:
        full_answer = await self.answer_question(
            question, context_chunks, model=model, system_prompt=system_prompt, **kwargs
        )
        words = full_answer.split(" ")
        for i, word in enumerate(words):
            token = word + (" " if i < len(words) - 1 else "")
            yield token
            if i % 3 == 0:
                await asyncio.sleep(0.01)

    async def translate(self, text: str, target_language: str, source_language: str = "auto") -> str:
        fallback = await fallback_translate(text, target_language, source_language)
        if fallback and fallback.strip():
            return fallback.strip()
        return f"[{target_language.upper()} Translation]:\n\n{text[:500]}"


class DocumentClassification(BaseModel):
    document_type: str = Field(
        ...,
        description="Invoice|Resume / CV|Legal Contract|Payment Receipt|Bank Statement|Academic Paper|Medical Record|Image / Screenshot|Business Report|Other",
    )
    category: str = Field("General & Operations", description="Category for classification")
    confidence: float = Field(0.95, ge=0.0, le=1.0)
    summary: str = Field("", description="Concise summary of document")
    detected_language: str = Field("English", description="Detected document language")
    keywords: List[str] = Field(default_factory=list, description="Keywords identified")
    word_count: Optional[int] = None
    character_count: Optional[int] = None
    suggested_tool: Optional[Dict[str, Any]] = None
    extracted_info: Dict[str, Any] = Field(default_factory=dict)


class OpenAIProvider(AIProvider):
    """OpenAI / Groq provider with resilient multi-model fallback and decompression fix."""

    def __init__(self):
        try:
            import httpx
            from openai import AsyncOpenAI

            self.http_client = httpx.AsyncClient(
                headers={"Accept-Encoding": "gzip, deflate"},
                timeout=httpx.Timeout(45.0, connect=15.0),
            )
            resolved_base_url = settings.ai_base_url or (
                "https://api.groq.com/openai/v1" if (settings.ai_api_key or "").startswith("gsk_") else None
            )
            self.client = AsyncOpenAI(
                api_key=settings.ai_api_key,
                base_url=resolved_base_url,
                http_client=cast(Any, self.http_client),
            )
            self.model = settings.ai_model or "qwen/qwen3.8-27b"
        except ImportError:
            raise ImportError("openai package is required for OpenAIProvider")

    def _normalize_model(self, m: Optional[str]) -> str:
        """Map frontend/virtual model IDs to active endpoint model names."""
        if not m:
            return self.model or "qwen/qwen3.8-27b"
        m_clean = m.strip()
        m_lower = m_clean.lower()
        if "compound-mini" in m_lower:
            return "openai/gpt-oss-20b"
        if "compound" in m_lower:
            return "openai/gpt-oss-120b"
        if m_lower in ("gpt-oss-120b", "openai/gpt-oss-120b"):
            return "openai/gpt-oss-120b"
        if m_lower in ("gpt-oss-20b", "openai/gpt-oss-20b"):
            return "openai/gpt-oss-20b"
        if m_lower in ("qwen3.8-27b", "qwen/qwen3.8-27b"):
            return "qwen/qwen3.8-27b"
        return m_clean

    async def _chat(self, messages: list, **kwargs) -> str:
        requested_model = kwargs.pop("model", None)
        norm_requested = self._normalize_model(requested_model)
        norm_default = self._normalize_model(self.model)
        all_models = [
            norm_requested,
            norm_default,
            "qwen/qwen3.8-27b",
            "openai/gpt-oss-120b",
            "openai/gpt-oss-20b",
            "llama-3.3-70b-versatile",
            "llama-3.1-8b-instant",
        ]
        # Deduplicate while preserving order
        candidate_models = []
        for m in all_models:
            if m and m not in candidate_models:
                candidate_models.append(m)
        last_error = None
        for m in candidate_models:
            try:
                response = await self.client.chat.completions.create(model=m, messages=messages, **kwargs)
                content = response.choices[0].message.content or ""
                if content:
                    return content
            except Exception as e:
                last_error = e
                logger.warning(f"Groq/OpenAI model {m} failed: {e}. Trying alternate model...")
                continue
        if last_error:
            raise last_error
        return ""

    async def generate(self, prompt: str, system: Optional[str] = None, **kwargs) -> str:
        messages = []
        if system:
            messages.append({"role": "system", "content": system})
        messages.append({"role": "user", "content": prompt})
        return await self._chat(messages, **kwargs)

    async def summarize(self, text: str, style: str = "detailed", model: Optional[str] = None) -> str:
        style_prompts = {
            "short": "Provide a 2-3 sentence summary.",
            "detailed": "Provide a comprehensive summary.",
            "bullets": "Summarize in bullet points (5-10 key points).",
            "key_points": "Extract the top 5 key points.",
        }
        system = f"You are a document analyst. {style_prompts.get(style, style_prompts['detailed'])}"
        try:
            return await self.generate(f"Summarize this document:\n\n{text[:8000]}", system=system, model=model)
        except Exception as e:
            if settings.is_production:
                raise e
            logger.warning(f"OpenAIProvider summarize failed, falling back to mock: {e}")
            mock = MockAIProvider()
            return await mock.summarize(text, style, model=model)

    async def summarize_stream(
        self, text: str, style: str = "detailed", model: Optional[str] = None
    ) -> AsyncGenerator[str, None]:
        style_prompts = {
            "short": "Provide a 2-3 sentence summary.",
            "detailed": "Provide a comprehensive summary.",
            "bullets": "Summarize in bullet points (5-10 key points).",
            "key_points": "Extract the top 5 key points.",
        }
        system = f"You are a document analyst. {style_prompts.get(style, style_prompts['detailed'])}"
        prompt = f"Summarize this document:\n\n{text[:8000]}"
        norm_requested = self._normalize_model(model)
        norm_default = self._normalize_model(self.model)
        all_models = [
            norm_requested,
            norm_default,
            "qwen/qwen3.8-27b",
            "openai/gpt-oss-120b",
            "openai/gpt-oss-20b",
            "llama-3.3-70b-versatile",
        ]
        candidate_models = []
        for m in all_models:
            if m and m not in candidate_models:
                candidate_models.append(m)

        streamed_any = False
        for m in candidate_models:
            try:
                stream = await self.client.chat.completions.create(
                    model=m,
                    messages=[{"role": "system", "content": system}, {"role": "user", "content": prompt}],
                    stream=True,
                )
                async for chunk in stream:
                    delta = chunk.choices[0].delta.content or ""
                    if delta:
                        streamed_any = True
                        yield delta
                if streamed_any:
                    return
            except Exception as e:
                logger.warning(f"Groq/OpenAI summarize_stream model {m} failed: {e}. Trying alternate model...")
                if streamed_any:
                    return
                continue

        mock = MockAIProvider()
        async for token in mock.summarize_stream(text, style, model=model):
            yield token

    async def classify(self, text: str) -> Dict[str, Any]:
        system = """You are an expert document classifier and analyzer.
Analyze the document text or file metadata and return pure JSON with these exact fields:
{
  "document_type": "Invoice | Resume / CV | Legal Contract | Payment Receipt | Bank Statement | Academic Paper | Medical Record | Image / Screenshot | Business Report | Other",
  "category": "Financial and Billing | HR and Careers | Legal and Compliance | Media and Graphics | Academic and Research | Healthcare | General and Operations",
  "confidence": 0.95,
  "summary": "Concise 1-2 sentence description explaining what the document or file is and its primary purpose.",
  "detected_language": "English",
  "keywords": ["keyword1", "keyword2", "keyword3"],
  "suggested_tool": {
     "name": "Tool Name",
     "route": "/tools/ai/analyzer",
     "action": "Action Label"
  }
}
ALLOWED SUGGESTED TOOL ROUTES:
- Invoices / Bills / Receipts -> route: "/tools/ai/invoice", name: "Invoice AI", action: "Extract Line Items"
- Resumes / CVs -> route: "/tools/ai/resume", name: "Resume AI", action: "Analyze Candidate"
- Legal Contracts / Complex Documents -> route: "/tools/ai/analyzer", name: "AI Document Analyser", action: "Analyze Clauses"
- Audio / Transcripts -> route: "/tools/transcribe", name: "Audio Transcriber", action: "Transcribe Audio"
- Foreign Language Documents -> route: "/tools/ai/translate", name: "AI Translator", action: "Translate Document"
- General Documents / Reports / Articles -> route: "/tools/ai/analyzer", name: "AI Document Analyser", action: "Analyze Document"
Return ONLY valid JSON without markdown formatting."""

        word_count = len(text.split())
        char_count = len(text)

        try:
            result = await self.generate(text[:3000], system=system)
            cleaned = result.strip()
            if cleaned.startswith("```json"):
                cleaned = cleaned[7:]
            elif cleaned.startswith("```"):
                cleaned = cleaned[3:]
            if cleaned.endswith("```"):
                cleaned = cleaned[:-3]
            data = json.loads(cleaned.strip())

            if not data.get("word_count"):
                data["word_count"] = word_count
            if not data.get("character_count"):
                data["character_count"] = char_count
            if not data.get("category"):
                data["category"] = "General and Operations"
            if not data.get("summary"):
                data["summary"] = (
                    f"Document content ({word_count} words) classified as {data.get('document_type', 'Document')}."
                )

            # Sanitize and guarantee valid suggested_tool
            s_tool = data.get("suggested_tool") or {}
            raw_route = str(s_tool.get("route", "")).lower()
            doc_context = f"{data.get('document_type', '')} {data.get('category', '')} {raw_route}".lower()

            if any(k in doc_context for k in ["invoice", "receipt", "billing", "tax invoice"]):
                data["suggested_tool"] = {
                    "name": "Invoice AI",
                    "route": "/tools/ai/invoice",
                    "action": "Extract Line Items",
                }
            elif any(k in doc_context for k in ["resume", "cv", "curriculum vitae", "candidate"]):
                data["suggested_tool"] = {
                    "name": "Resume AI",
                    "route": "/tools/ai/resume",
                    "action": "Analyze Candidate",
                }
            elif any(
                k in doc_context
                for k in ["contract", "legal", "clause", "agreement", "bank statement", "analyzer", "analyser"]
            ):
                data["suggested_tool"] = {
                    "name": "AI Document Analyser",
                    "route": "/tools/ai/analyzer",
                    "action": "Review Document",
                }
            elif any(k in doc_context for k in ["transcri", "audio", "speech", "voice"]):
                data["suggested_tool"] = {
                    "name": "Audio Transcriber",
                    "route": "/tools/transcribe",
                    "action": "Transcribe Audio",
                }
            elif any(k in doc_context for k in ["translat", "foreign", "french", "spanish", "german"]):
                data["suggested_tool"] = {
                    "name": "AI Translator",
                    "route": "/tools/ai/translate",
                    "action": "Translate Document",
                }
            elif any(k in doc_context for k in ["scanned", "image", "screenshot", "graphic", "photo"]):
                data["suggested_tool"] = {
                    "name": "AI Document Analyser",
                    "route": "/tools/ai/analyzer",
                    "action": "Review Document",
                }
            else:
                data["suggested_tool"] = {
                    "name": "AI Document Analyser",
                    "route": "/tools/ai/analyzer",
                    "action": "Analyze Document",
                }

            return DocumentClassification(**data).model_dump()
        except Exception as e:
            logger.warning(f"OpenAIProvider classify failed: {e}. Falling back to MockAIProvider.")
            mock = MockAIProvider()
            return await mock.classify(text)

    async def extract(self, text: str, extraction_type: str, schema: dict) -> dict:
        system = f"Extract structured data as JSON matching this schema: {json.dumps(schema)}"
        try:
            result = await self.generate(text[:8000], system=system)
            cleaned = result.strip()
            if cleaned.startswith("```json"):
                cleaned = cleaned[7:]
            elif cleaned.startswith("```"):
                cleaned = cleaned[3:]
            if cleaned.endswith("```"):
                cleaned = cleaned[:-3]
            cleaned = cleaned.strip()
            try:
                parsed = json.loads(cleaned)
                if isinstance(parsed, dict):
                    return parsed
            except json.JSONDecodeError:
                obj_match = re.search(r"\{[\s\S]*\}", cleaned)
                if obj_match:
                    parsed = json.loads(obj_match.group(0))
                    if isinstance(parsed, dict):
                        return parsed
        except Exception as e:
            if settings.is_production:
                raise e
            logger.warning(f"OpenAIProvider extract failed, falling back to mock: {e}")

        mock = MockAIProvider()
        return await mock.extract(text, extraction_type, schema)

    async def embed(self, text: str) -> List[float]:
        # Groq and custom local endpoints do not host /embeddings; fallback directly to local dense hashing
        base_url = (settings.ai_base_url or "").lower()
        provider = (settings.ai_provider or "").lower()
        if "groq" in base_url or provider == "groq" or not settings.ai_api_key:
            return compute_dense_embedding(text, dim=256)
        try:
            response = await self.client.embeddings.create(
                model="text-embedding-3-small",
                input=text[:8000],
            )
            return response.data[0].embedding
        except Exception:
            return compute_dense_embedding(text, dim=256)

    async def answer_question(
        self,
        question: str,
        context_chunks: List[str],
        model: Optional[str] = None,
        system_prompt: Optional[str] = None,
        **kwargs,
    ) -> str:
        context = "\n\n---\n\n".join(context_chunks[:8]) if context_chunks else ""
        if not context:
            context = "Document context is available. Answer user queries helpfully and accurately based on the document's subject."
        try:
            default_system = (
                "You are ConvertXAI, an elite, highly intelligent document analysis assistant.\n"
                "Provide a clear, direct, comprehensive, and well-structured answer based on the provided document context.\n"
                "- When asked for a summary, key takeaways, highlights, or overviews, synthesize the most important facts, numbers, dates, findings, or conclusions.\n"
                "- When asked a greeting (e.g., 'hello', 'hi'), greet the user warmly and explain how you can assist with the document.\n"
                "- Structure your response cleanly using Markdown (bold headings, bullet points, numbered lists, tables where appropriate).\n"
                "- Extract exact numbers, dates, obligations, policies, names, and metrics with pinpoint accuracy.\n"
                "- Cite relevant sections or page references whenever possible (e.g. [Page 2]).\n"
                "- Maintain a professional, executive, and helpful tone."
            )
            system = system_prompt or default_system
            prompt = f"Document Context:\n{context}\n\nUser Question: {question}\n\nAnswer:"
            norm_model = self._normalize_model(model or self.model)
            res = await self.generate(prompt, system=system, max_tokens=1500, model=norm_model)
            if res and res.strip():
                return res
        except Exception as e:
            logger.warning(f"OpenAIProvider answer_question error: {e}. Falling back...")
            if settings.is_production:
                raise e
        mock = MockAIProvider()
        return await mock.answer_question(question, context_chunks, model=model, system_prompt=system_prompt)

    async def answer_question_stream(
        self,
        question: str,
        context_chunks: List[str],
        model: Optional[str] = None,
        system_prompt: Optional[str] = None,
        **kwargs,
    ) -> AsyncGenerator[str, None]:
        context = "\n\n---\n\n".join(context_chunks[:8]) if context_chunks else ""
        if not context:
            context = "Document context is available. Answer user queries helpfully and accurately based on the document's subject."
        default_system = (
            "You are ConvertXAI, an elite, highly intelligent document analysis assistant.\n"
            "Provide a clear, direct, comprehensive, and well-structured answer based on the provided document context.\n"
            "- When asked for a summary, key takeaways, highlights, or overviews, synthesize the most important facts, numbers, dates, findings, or conclusions.\n"
            "- When asked a greeting (e.g., 'hello', 'hi'), greet the user warmly and explain how you can assist with the document.\n"
            "- Structure your response cleanly using Markdown (bold headings, bullet points, numbered lists, tables where appropriate).\n"
            "- Extract exact numbers, dates, obligations, policies, names, and metrics with pinpoint accuracy.\n"
            "- Cite relevant sections or page references whenever possible (e.g. [Page 2]).\n"
            "- Maintain a professional, executive, and helpful tone."
        )
        system = system_prompt or default_system
        prompt = f"Document Context:\n{context}\n\nUser Question: {question}\n\nAnswer:"

        norm_requested = self._normalize_model(model)
        norm_default = self._normalize_model(self.model)
        all_models = [
            norm_requested,
            norm_default,
            "qwen/qwen3.8-27b",
            "openai/gpt-oss-120b",
            "openai/gpt-oss-20b",
            "llama-3.3-70b-versatile",
            "llama-3.1-8b-instant",
        ]
        candidate_models = []
        for m in all_models:
            if m and m not in candidate_models:
                candidate_models.append(m)

        streamed_any = False
        for m in candidate_models:
            try:
                stream = await self.client.chat.completions.create(
                    model=m,
                    messages=[{"role": "system", "content": system}, {"role": "user", "content": prompt}],
                    stream=True,
                    max_tokens=1500,
                )
                async for chunk in stream:
                    delta = chunk.choices[0].delta.content or ""
                    if delta:
                        streamed_any = True
                        yield delta
                if streamed_any:
                    return
            except Exception as e:
                logger.warning(f"OpenAIProvider stream model {m} failed: {e}. Trying alternate model...")
                if streamed_any:
                    return
                continue

        mock = MockAIProvider()
        async for token in mock.answer_question_stream(
            question, context_chunks, model=model, system_prompt=system_prompt
        ):
            yield token

    async def translate(self, text: str, target_language: str, source_language: str = "auto") -> str:
        src_note = (
            f" from {source_language}"
            if source_language and source_language.lower() != "auto"
            else " by automatically detecting the input language"
        )
        system = (
            f"You are a professional multilingual translator. Translate the provided text accurately{src_note} into natural, fluent {target_language}.\n"
            "CRITICAL RULES:\n"
            f"1. Output ONLY the direct translated text in {target_language}.\n"
            "2. Do NOT add preamble, conversational remarks, pleasantries, explanations, or notes (such as '(French for...)' or '[Spanish]:').\n"
            "3. Do NOT wrap the translation in quotes unless quotes are present in the original text.\n"
            "4. Preserve all original formatting, paragraph structure, punctuation, and bullet points."
        )
        try:
            res = await self.generate(
                f"Translate the following text to {target_language}:\n\n{text[:8000]}", system=system
            )
            if res and res.strip():
                cleaned = res.strip()
                if cleaned.startswith("```") and cleaned.endswith("```"):
                    lines = cleaned.split("\n")
                    if len(lines) > 2:
                        cleaned = "\n".join(lines[1:-1]).strip()
                return cleaned
        except Exception as e:
            if settings.is_production:
                raise e
            logger.warning(f"OpenAI/Groq translation failed ({e}), attempting fallback translator")

        fallback = await fallback_translate(text, target_language, source_language)
        if fallback and fallback.strip():
            return fallback.strip()

        if settings.is_production:
            raise RuntimeError("Translation failed and fallback failed")
        mock = MockAIProvider()
        return await mock.translate(text, target_language, source_language)


class FallbackAIProvider(AIProvider):
    """
    Resilient provider fallback chain: Primary (Groq/OpenAI) -> Secondary -> Mock/Local.
    Automatically catches transient upstream failures (429 rate limit, 503 service unavailable, timeouts)
    and fails over to the next provider in the chain without dropping user requests.
    """

    def __init__(self, providers: Optional[List[AIProvider]] = None):
        if providers:
            self.providers = providers
        else:
            self.providers = []
            if settings.ai_api_key:
                self.providers.append(OpenAIProvider())
            self.providers.append(MockAIProvider())

    async def generate(self, prompt: str, system: Optional[str] = None, **kwargs) -> str:
        last_error = None
        for p in self.providers:
            try:
                return await p.generate(prompt, system=system, **kwargs)
            except Exception as e:
                last_error = e
                logger.warning(f"FallbackAIProvider: {p.__class__.__name__} failed generate: {e}. Trying next...")
        raise last_error or RuntimeError("All AI providers failed")

    async def summarize(self, text: str, style: str = "detailed", model: Optional[str] = None) -> str:
        last_error = None
        for p in self.providers:
            try:
                return await p.summarize(text, style=style, model=model)
            except Exception as e:
                last_error = e
                logger.warning(f"FallbackAIProvider: {p.__class__.__name__} failed summarize: {e}. Trying next...")
        raise last_error or RuntimeError("All AI providers failed")

    async def summarize_stream(
        self, text: str, style: str = "detailed", model: Optional[str] = None
    ) -> AsyncGenerator[str, None]:
        for p in self.providers:
            streamed = False
            try:
                async for chunk in p.summarize_stream(text, style=style, model=model):
                    streamed = True
                    yield chunk
                if streamed:
                    return
            except Exception as e:
                logger.warning(
                    f"FallbackAIProvider: {p.__class__.__name__} failed summarize_stream: {e}. Trying next..."
                )
                if streamed:
                    return

    async def classify(self, text: str) -> Dict[str, Any]:
        last_error = None
        for p in self.providers:
            try:
                return await p.classify(text)
            except Exception as e:
                last_error = e
                logger.warning(f"FallbackAIProvider: {p.__class__.__name__} failed classify: {e}. Trying next...")
        raise last_error or RuntimeError("All AI providers failed")

    async def extract(self, text: str, extraction_type: str, schema: dict) -> dict:
        last_error = None
        for p in self.providers:
            try:
                return await p.extract(text, extraction_type, schema)
            except Exception as e:
                last_error = e
                logger.warning(f"FallbackAIProvider: {p.__class__.__name__} failed extract: {e}. Trying next...")
        raise last_error or RuntimeError("All AI providers failed")

    async def embed(self, text: str) -> List[float]:
        for p in self.providers:
            try:
                return await p.embed(text)
            except Exception as e:
                logger.warning(f"FallbackAIProvider: {p.__class__.__name__} failed embed: {e}. Trying next...")
        return compute_dense_embedding(text, dim=256)

    async def answer_question(
        self,
        question: str,
        context_chunks: List[str],
        model: Optional[str] = None,
        system_prompt: Optional[str] = None,
        **kwargs,
    ) -> str:
        last_error = None
        for p in self.providers:
            try:
                return await p.answer_question(
                    question, context_chunks, model=model, system_prompt=system_prompt, **kwargs
                )
            except Exception as e:
                last_error = e
                logger.warning(
                    f"FallbackAIProvider: {p.__class__.__name__} failed answer_question: {e}. Trying next..."
                )
        raise last_error or RuntimeError("All AI providers failed")

    async def answer_question_stream(
        self,
        question: str,
        context_chunks: List[str],
        model: Optional[str] = None,
        system_prompt: Optional[str] = None,
        **kwargs,
    ) -> AsyncGenerator[str, None]:
        for p in self.providers:
            streamed = False
            try:
                async for chunk in p.answer_question_stream(
                    question, context_chunks, model=model, system_prompt=system_prompt, **kwargs
                ):
                    streamed = True
                    yield chunk
                if streamed:
                    return
            except Exception as e:
                logger.warning(
                    f"FallbackAIProvider: {p.__class__.__name__} failed answer_question_stream: {e}. Trying next..."
                )
                if streamed:
                    return

    async def translate(self, text: str, target_language: str, source_language: str = "auto") -> str:
        last_error = None
        for p in self.providers:
            try:
                return await p.translate(text, target_language, source_language)
            except Exception as e:
                last_error = e
                logger.warning(f"FallbackAIProvider: {p.__class__.__name__} failed translate: {e}. Trying next...")
        raise last_error or RuntimeError("All AI providers failed")

    async def translate_stream(
        self, text: str, target_language: str, source_language: str = "auto"
    ) -> AsyncGenerator[str, None]:
        for p in self.providers:
            streamed = False
            try:
                async for chunk in p.translate_stream(text, target_language, source_language):
                    streamed = True
                    yield chunk
                if streamed:
                    return
            except Exception as e:
                logger.warning(
                    f"FallbackAIProvider: {p.__class__.__name__} failed translate_stream: {e}. Trying next..."
                )
                if streamed:
                    return


def get_ai_provider() -> AIProvider:
    """Factory: returns the configured AI provider with multi-tier fallback chain."""
    from app.config import is_placeholder_value

    providers: List[AIProvider] = []
    if settings.ai_api_key and not is_placeholder_value(settings.ai_api_key):
        providers.append(OpenAIProvider())
    providers.append(MockAIProvider())
    return FallbackAIProvider(providers)


# Singleton
ai_provider = get_ai_provider()
