"""
ConvertX AI — RAG Evaluation & Retrieval Accuracy Framework
Computes Precision@K, Recall@K, Mean Reciprocal Rank (MRR), Hit Rate,
and grounded faithfulness metrics for document Q&A pipelines.
"""

import logging
import re
from typing import Any, Dict, List, Optional, Set

logger = logging.getLogger("convertxai.ai.evaluator")


def evaluate_retrieval(
    query: str,
    retrieved_chunks: List[str],
    relevant_keywords: List[str],
    top_k: int = 5,
) -> Dict[str, float]:
    """
    Evaluate retrieval quality of a top-k chunk list against a set of expected ground-truth keywords/entities.
    Returns:
      - precision_at_k: fraction of retrieved chunks that contain at least one ground-truth entity
      - recall_at_k: fraction of ground-truth entities captured in the top-k retrieved chunks
      - mrr: Mean Reciprocal Rank (1 / rank of first relevant chunk)
      - hit_rate: 1.0 if any relevant chunk is in top-k, else 0.0
    """
    if not retrieved_chunks or not relevant_keywords:
        return {
            "precision_at_k": 0.0,
            "recall_at_k": 0.0,
            "mrr": 0.0,
            "hit_rate": 0.0,
        }

    k_chunks = retrieved_chunks[:top_k]
    kw_set: Set[str] = {k.lower().strip() for k in relevant_keywords if k.strip()}

    captured_kws: Set[str] = set()
    relevant_chunk_count = 0
    first_hit_rank: Optional[int] = None

    for rank_idx, chunk in enumerate(k_chunks, start=1):
        chunk_low = chunk.lower()
        chunk_hits = {kw for kw in kw_set if kw in chunk_low}
        if chunk_hits:
            relevant_chunk_count += 1
            captured_kws.update(chunk_hits)
            if first_hit_rank is None:
                first_hit_rank = rank_idx

    precision = relevant_chunk_count / len(k_chunks) if k_chunks else 0.0
    recall = len(captured_kws) / len(kw_set) if kw_set else 0.0
    mrr = (1.0 / first_hit_rank) if first_hit_rank else 0.0
    hit_rate = 1.0 if first_hit_rank is not None else 0.0

    return {
        "precision_at_k": round(precision, 4),
        "recall_at_k": round(recall, 4),
        "mrr": round(mrr, 4),
        "hit_rate": round(hit_rate, 4),
    }


def evaluate_faithfulness(
    answer: str,
    context_chunks: List[str],
) -> Dict[str, Any]:
    """
    Evaluate answer faithfulness by assessing entity and key-phrase grounding in context.
    Detects ungrounded assertions or hallucination risk.
    """
    if not answer or not context_chunks:
        return {
            "is_faithful": False,
            "faithfulness_score": 0.0,
            "hallucination_risk": 1.0,
            "grounded_claims": 0,
            "total_claims": 0,
        }

    combined_context = " ".join(context_chunks).lower()

    # Split answer into sentence claims
    claims = [s.strip() for s in re.split(r"[.!?\n]", answer) if len(s.strip().split()) >= 4]
    if not claims:
        return {
            "is_faithful": True,
            "faithfulness_score": 1.0,
            "hallucination_risk": 0.0,
            "grounded_claims": 0,
            "total_claims": 0,
        }

    grounded = 0
    for claim in claims:
        # Extract meaningful nouns/numbers from claim
        words = [w.lower() for w in re.findall(r"\b[a-zA-Z0-9_\-\$₹€]{3,}\b", claim)]
        if not words:
            grounded += 1
            continue
        # If at least 50% of informative words are found in context, mark as grounded
        matches = sum(1 for w in words if w in combined_context)
        if (matches / len(words)) >= 0.40:
            grounded += 1

    score = grounded / len(claims)
    return {
        "is_faithful": score >= 0.70,
        "faithfulness_score": round(score, 4),
        "hallucination_risk": round(1.0 - score, 4),
        "grounded_claims": grounded,
        "total_claims": len(claims),
    }
