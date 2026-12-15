from typing import Any, AsyncGenerator, Dict, List, Optional

import pytest
from app.services.ai.ai_provider import AIProvider, FallbackAIProvider, MockAIProvider


class FailingProvider(AIProvider):
    async def generate(self, prompt: str, system: Optional[str] = None, **kwargs) -> str:
        raise ConnectionError("Upstream AI Provider Unavailable (HTTP 503)")

    async def summarize(self, text: str, style: str = "detailed", model: Optional[str] = None) -> str:
        raise RuntimeError("Rate limit exceeded (HTTP 429)")

    async def summarize_stream(
        self, text: str, style: str = "detailed", model: Optional[str] = None
    ) -> AsyncGenerator[str, None]:
        raise RuntimeError("Streaming endpoint failed")
        yield ""

    async def classify(self, text: str) -> Dict[str, Any]:
        raise TimeoutError("Classification timeout")

    async def extract(self, text: str, extraction_type: str, schema: dict) -> dict:
        raise RuntimeError("Extraction failed")

    async def embed(self, text: str) -> List[float]:
        raise RuntimeError("Embedding failed")

    async def answer_question(
        self,
        question: str,
        context_chunks: List[str],
        model: Optional[str] = None,
        system_prompt: Optional[str] = None,
        **kwargs,
    ) -> str:
        raise RuntimeError("Q&A failed")

    async def answer_question_stream(
        self,
        question: str,
        context_chunks: List[str],
        model: Optional[str] = None,
        system_prompt: Optional[str] = None,
        **kwargs,
    ) -> AsyncGenerator[str, None]:
        raise RuntimeError("Stream failed")
        yield ""

    async def translate(self, text: str, target_language: str, source_language: str = "auto") -> str:
        raise RuntimeError("Translation failed")


@pytest.mark.asyncio
async def test_fallback_ai_provider_failover():
    # Primary fails, Secondary (Mock) succeeds
    primary = FailingProvider()
    secondary = MockAIProvider()
    fallback_chain = FallbackAIProvider(providers=[primary, secondary])

    # 1. Test generate failover
    result = await fallback_chain.generate("Test prompt")
    assert result is not None
    assert len(result) > 0

    # 2. Test summarize failover
    summary = await fallback_chain.summarize("This is a document about machine learning systems.")
    assert summary is not None
    assert len(summary) > 0

    # 3. Test classify failover
    classification = await fallback_chain.classify("INVOICE #1029 Date: 2026-11-20 Amount: $500")
    assert "document_type" in classification or "type" in classification

    # 4. Test embedding fallback
    emb = await fallback_chain.embed("Test embedding")
    assert len(emb) == 256
