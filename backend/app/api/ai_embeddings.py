"""
ConvertXAI — Embedding Model Management & Custom Fine-Tuning API
"""

from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from app.security.rate_limiter import standard_rate_limiter
from app.services.ai.ai_provider import compute_dense_embedding
from app.services.ai.embedding_customizer import EmbeddingFineTuner, embedding_registry

router = APIRouter(prefix="/embeddings", tags=["AI Embeddings & Fine-Tuning"])


class GenerateEmbeddingRequest(BaseModel):
    text: str = Field(..., description="Text string to generate embedding vector for")
    model_id: Optional[str] = Field("convertx-dense-256", description="Embedding model or adapter ID")


class TripletPair(BaseModel):
    anchor: str
    positive: str
    negative: str


class FineTuneEmbeddingRequest(BaseModel):
    adapter_name: str = Field(..., description="Name of the domain fine-tuned adapter")
    base_model_id: str = Field("convertx-dense-256", description="Base model ID to adapt")
    triplets: List[TripletPair] = Field(..., min_items=1, description="List of (anchor, positive, negative) samples")
    epochs: Optional[int] = Field(5, ge=1, le=50)
    learning_rate: Optional[float] = Field(0.05, ge=0.001, le=1.0)


@router.get("/models")
async def list_embedding_models():
    """Returns all registered standard, custom, and domain fine-tuned embedding models."""
    return {"models": embedding_registry.list_models()}


@router.post("/generate", dependencies=[Depends(standard_rate_limiter)])
async def generate_embedding(payload: GenerateEmbeddingRequest):
    """Generates an embedding vector using the specified standard model or fine-tuned adapter."""
    adapter = embedding_registry.get_adapter(payload.model_id)
    if adapter:
        base_vec = compute_dense_embedding(payload.text, dim=adapter.dim)
        emb = adapter.transform(base_vec)
        dim = adapter.dim
    else:
        emb = compute_dense_embedding(payload.text, dim=256)
        dim = len(emb)

    return {
        "model_id": payload.model_id,
        "dimension": dim,
        "embedding": emb,
    }


@router.post("/fine-tune", dependencies=[Depends(standard_rate_limiter)])
async def fine_tune_embedding(payload: FineTuneEmbeddingRequest):
    """
    Fine-tunes a domain projection adapter over base embeddings using Contrastive Triplet Margin Loss.
    """
    raw_triplets = [(t.anchor, t.positive, t.negative) for t in payload.triplets]
    try:
        adapter = EmbeddingFineTuner.train(
            triplets=raw_triplets,
            base_model_id=payload.base_model_id,
            adapter_name=payload.adapter_name,
            epochs=payload.epochs or 5,
            learning_rate=payload.learning_rate or 0.05,
        )
    except Exception as e:
        raise HTTPException(400, f"Fine-tuning failed: {str(e)}")

    return {
        "status": "success",
        "message": f"Successfully fine-tuned {adapter.name}",
        "adapter_id": adapter.adapter_id,
        "dimension": adapter.dim,
        "num_samples": adapter.num_samples,
        "margin_gain": adapter.margin_improvement,
    }
