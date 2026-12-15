"""
Tests for Hybrid Search, Reciprocal Rank Fusion (RRF), and RAG Evaluation Framework.
"""

from dataclasses import dataclass
from typing import List, Optional

import pytest
from app.api.ai_common import retrieve_top_chunks
from app.models.core import DocumentChunk
from app.services.ai.hybrid_search import (
    compute_bm25_score,
    hybrid_search_retrieve,
    reciprocal_rank_fusion,
    tokenize,
)
from app.services.ai.rag_evaluator import (
    evaluate_faithfulness,
    evaluate_retrieval,
)


@dataclass
class SimpleDoc:
    id: str
    content: str
    embedding: Optional[List[float]] = None


class TestBM25Scoring:
    def test_tokenize_filters_stop_words_and_punctuation(self):
        text = "This is a test invoice for Acme Corp, totaling $500!"
        tokens = tokenize(text)
        assert "invoice" in tokens
        assert "acme" in tokens
        assert "corp" in tokens
        assert "totaling" in tokens
        assert "this" not in tokens
        assert "is" not in tokens
        assert "for" not in tokens

    def test_compute_bm25_score_positive_for_matching_terms(self):
        q_tokens = ["invoice", "total"]
        doc_tokens = ["invoice", "details", "for", "client", "total", "amount", "due"]
        score = compute_bm25_score(
            query_tokens=q_tokens,
            doc_tokens=doc_tokens,
            doc_len=len(doc_tokens),
            avg_doc_len=10.0,
            doc_freqs={"invoice": 2, "total": 2},
            total_docs=10,
        )
        assert score > 0.0

    def test_compute_bm25_score_zero_for_disjoint_terms(self):
        q_tokens = ["nonexistent", "keyword"]
        doc_tokens = ["invoice", "receipt", "payment"]
        score = compute_bm25_score(
            query_tokens=q_tokens,
            doc_tokens=doc_tokens,
            doc_len=len(doc_tokens),
            avg_doc_len=10.0,
        )
        assert score == 0.0


class TestReciprocalRankFusion:
    def test_rrf_combines_multiple_ranked_lists(self):
        doc_a = SimpleDoc(id="A", content="Doc A")
        doc_b = SimpleDoc(id="B", content="Doc B")
        doc_c = SimpleDoc(id="C", content="Doc C")

        # List 1 ranks: A (1st), B (2nd), C (3rd)
        list1 = [(doc_a, 10.0), (doc_b, 5.0), (doc_c, 1.0)]
        # List 2 ranks: B (1st), A (2nd), C (3rd)
        list2 = [(doc_b, 0.95), (doc_a, 0.90), (doc_c, 0.20)]

        fused = reciprocal_rank_fusion([list1, list2], k=60)
        assert len(fused) == 3
        # Both doc_a and doc_b should be well above doc_c
        fused_ids = [d.id for d, _ in fused]
        assert fused_ids[2] == "C"
        assert set(fused_ids[:2]) == {"A", "B"}

    def test_rrf_empty_input(self):
        assert reciprocal_rank_fusion([]) == []


class TestHybridSearchRetrieve:
    def test_hybrid_search_ranks_relevant_document_first(self):
        docs = [
            SimpleDoc(id="1", content="The company annual general meeting is scheduled in October."),
            SimpleDoc(id="2", content="Tax invoice #INV-90210 with grand total amount $4,250.00 due immediately."),
            SimpleDoc(id="3", content="Employee vacation leave policy and reimbursement guidelines."),
            SimpleDoc(id="4", content="Standard operating procedures for customer support tickets."),
        ]

        query = "What is the total invoice amount?"
        retrieved = hybrid_search_retrieve(
            query=query,
            documents=docs,
            get_content=lambda d: d.content,
            get_embedding=lambda d: d.embedding,
            top_k=2,
            rrf_k=60,
        )

        assert len(retrieved) == 2
        # Doc 2 contains "invoice", "total", "amount" and exact semantic intent
        assert retrieved[0].id == "2"


class TestRAGEvaluator:
    def test_evaluate_retrieval_perfect_hit(self):
        chunks = [
            "Invoice #9901 issued to Globex Corporation for $5,000",
            "Payment terms: net 30 days after invoice delivery",
            "Customer service phone: +1-800-555-0199",
        ]
        metrics = evaluate_retrieval(
            query="Who is the invoice issued to and what is the amount?",
            retrieved_chunks=chunks,
            relevant_keywords=["Globex Corporation", "$5,000"],
            top_k=2,
        )

        assert metrics["hit_rate"] == 1.0
        assert metrics["mrr"] == 1.0  # Hit on rank 1
        assert metrics["recall_at_k"] == 1.0  # Captured both keywords
        assert metrics["precision_at_k"] >= 0.5

    def test_evaluate_faithfulness_grounded_answer(self):
        context = [
            "ConvertX AI supports 50+ conversion tools with zero file retention.",
            "Files are encrypted using AES-256-GCM envelope encryption.",
        ]
        answer = (
            "ConvertX AI provides over 50 conversion tools and encrypts files with AES-256-GCM envelope encryption."
        )
        result = evaluate_faithfulness(answer, context)
        assert result["is_faithful"] is True
        assert result["hallucination_risk"] < 0.30

    def test_evaluate_faithfulness_unsupported_hallucination(self):
        context = [
            "ConvertX AI converts PDF to DOCX with high fidelity.",
        ]
        answer = "ConvertX AI was founded in 1982 by NASA astronaut John Glenn in Houston Texas."
        result = evaluate_faithfulness(answer, context)
        assert result["is_faithful"] is False
        assert result["hallucination_risk"] > 0.50


@pytest.mark.asyncio
async def test_retrieve_top_chunks_with_rrf():
    chunks = [
        DocumentChunk(
            id="c1",
            file_id="f1",
            chunk_index=0,
            content="Summary of corporate security policies and employee badge access.",
            page_number=1,
            embedding_json=None,
        ),
        DocumentChunk(
            id="c2",
            file_id="f1",
            chunk_index=1,
            content="Grand Total Balance: $12,450.00 USD paid in full by Acme Inc.",
            page_number=2,
            embedding_json=None,
        ),
        DocumentChunk(
            id="c3",
            file_id="f1",
            chunk_index=2,
            content="Cafeteria menu for Wednesday: Italian Pasta and Salad bar.",
            page_number=3,
            embedding_json=None,
        ),
    ]

    top = await retrieve_top_chunks(chunks, "What is the balance paid by Acme?", top_k=2)
    assert len(top) == 2
    assert top[0].id == "c2"
    assert top[0].page_number == 2
