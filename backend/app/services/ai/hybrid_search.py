"""
ConvertX AI — Hybrid Search & Reciprocal Rank Fusion (RRF)
Combines lexical BM25 term frequency scoring with dense vector embedding similarity.
"""

import logging
import math
import re
from typing import Callable, Dict, List, Optional, Tuple, TypeVar

from app.services.ai.ai_provider import compute_dense_embedding, cosine_similarity

logger = logging.getLogger("convertxai.ai.hybrid_search")

T = TypeVar("T")

STOP_WORDS = {
    "a",
    "an",
    "the",
    "and",
    "or",
    "but",
    "if",
    "because",
    "as",
    "what",
    "which",
    "this",
    "that",
    "these",
    "those",
    "then",
    "just",
    "so",
    "than",
    "such",
    "both",
    "through",
    "about",
    "for",
    "is",
    "of",
    "while",
    "during",
    "to",
    "from",
    "in",
    "out",
    "on",
    "off",
    "again",
    "further",
    "once",
    "here",
    "there",
    "when",
    "where",
    "why",
    "how",
    "all",
    "any",
    "each",
    "few",
    "more",
    "most",
    "other",
    "some",
    "no",
    "nor",
    "not",
    "only",
    "own",
    "same",
    "too",
    "very",
    "can",
    "will",
    "don",
    "should",
    "now",
}


def tokenize(text: str) -> List[str]:
    """Tokenize and normalize text into lowercase alphanumeric words."""
    if not text:
        return []
    return [w for w in re.findall(r"\b[a-zA-Z0-9_\-]{2,}\b", text.lower()) if w not in STOP_WORDS]


def compute_bm25_score(
    query_tokens: List[str],
    doc_tokens: List[str],
    doc_len: int,
    avg_doc_len: float = 250.0,
    k1: float = 1.5,
    b: float = 0.75,
    doc_freqs: Optional[Dict[str, int]] = None,
    total_docs: int = 10,
) -> float:
    """
    Compute Okapi BM25 score for a document given tokenized query terms.
    Incorporates query term saturation (k1) and document length normalization (b).
    """
    if not query_tokens or not doc_tokens or doc_len <= 0:
        return 0.0

    score = 0.0
    doc_counts: Dict[str, int] = {}
    for t in doc_tokens:
        doc_counts[t] = doc_counts.get(t, 0) + 1

    for term in query_tokens:
        freq = doc_counts.get(term, 0)
        if freq == 0:
            continue

        # Inverse Document Frequency (IDF) with Robertson-Spärck Jones smoothing
        df = doc_freqs.get(term, 1) if doc_freqs else 1
        n = total_docs
        idf = math.log(max(1.0, (n - df + 0.5) / (df + 0.5) + 1.0))

        # Term frequency saturation with document length penalty
        num = freq * (k1 + 1.0)
        denom = freq + k1 * (1.0 - b + b * (doc_len / max(1.0, avg_doc_len)))
        score += idf * (num / denom)

    return score


def reciprocal_rank_fusion(
    ranked_lists: List[List[Tuple[T, float]]],
    k: int = 60,
    weights: Optional[List[float]] = None,
) -> List[Tuple[T, float]]:
    """
    Reciprocal Rank Fusion (RRF) standard algorithm.
    Formula: RRF_score(d) = sum_{m in models} (weight_m / (k + rank_m(d) + 1))

    Robust against disparate scoring distributions between dense cosine similarity ([-1, 1])
    and unbounded lexical BM25 scores ([0, +inf)).
    """
    if not ranked_lists:
        return []

    if weights is None:
        weights = [1.0] * len(ranked_lists)
    else:
        norm_factor = sum(weights) or 1.0
        weights = [w / norm_factor for w in weights]

    rrf_scores: Dict[int, float] = {}
    item_map: Dict[int, T] = {}

    for list_idx, ranked_list in enumerate(ranked_lists):
        w = weights[list_idx] if list_idx < len(weights) else 1.0
        for rank, (item, _raw_score) in enumerate(ranked_list):
            item_key = id(item)
            item_map[item_key] = item
            rank_score = w / (k + rank + 1)
            rrf_scores[item_key] = rrf_scores.get(item_key, 0.0) + rank_score

    sorted_results = sorted(rrf_scores.items(), key=lambda kv: kv[1], reverse=True)
    return [(item_map[k_id], score) for k_id, score in sorted_results]


def hybrid_search_retrieve(
    query: str,
    documents: List[T],
    get_content: Callable[[T], str],
    get_embedding: Optional[Callable[[T], Optional[List[float]]]] = None,
    query_embedding: Optional[List[float]] = None,
    top_k: int = 6,
    rrf_k: int = 60,
    lexical_weight: float = 0.5,
    dense_weight: float = 0.5,
) -> List[T]:
    """
    Perform hybrid retrieval on documents combining BM25 lexical ranking and dense vector similarity
    fused with Reciprocal Rank Fusion.
    """
    if not documents:
        return []
    if len(documents) <= top_k:
        return list(documents)

    q_tokens = tokenize(query)
    q_emb = query_embedding or compute_dense_embedding(query)

    # Document token lengths and term frequencies for BM25
    doc_token_lists: List[List[str]] = []
    total_tokens = 0
    doc_freqs: Dict[str, int] = {}

    for doc in documents:
        content = get_content(doc)
        tokens = tokenize(content)
        doc_token_lists.append(tokens)
        total_tokens += len(tokens)
        seen = set(tokens)
        for term in seen:
            doc_freqs[term] = doc_freqs.get(term, 0) + 1

    avg_len = total_tokens / max(1, len(documents))

    # 1. Lexical BM25 Ranking
    lexical_scored: List[Tuple[T, float]] = []
    for idx, doc in enumerate(documents):
        t_list = doc_token_lists[idx]
        score = compute_bm25_score(
            query_tokens=q_tokens,
            doc_tokens=t_list,
            doc_len=len(t_list),
            avg_doc_len=avg_len,
            doc_freqs=doc_freqs,
            total_docs=len(documents),
        )
        # Bonus for exact query phrase match
        content_low = get_content(doc).lower()
        if query.lower() in content_low:
            score += 2.5
        lexical_scored.append((doc, score))

    lexical_ranked = sorted(lexical_scored, key=lambda x: x[1], reverse=True)

    # 2. Dense Vector Ranking
    dense_scored: List[Tuple[T, float]] = []
    for doc in documents:
        emb = None
        if get_embedding is not None:
            try:
                emb = get_embedding(doc)
            except Exception:
                emb = None
        if not emb:
            emb = compute_dense_embedding(get_content(doc))

        sim = cosine_similarity(q_emb, emb)
        dense_scored.append((doc, sim))

    dense_ranked = sorted(dense_scored, key=lambda x: x[1], reverse=True)

    # 3. Reciprocal Rank Fusion
    fused = reciprocal_rank_fusion(
        ranked_lists=[lexical_ranked, dense_ranked],
        k=rrf_k,
        weights=[lexical_weight, dense_weight],
    )

    return [item for item, _ in fused[:top_k]]
