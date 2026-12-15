"""
ConvertXAI — Interactive AI Chat & Real-Time SSE Streaming Router
Endpoints:
- POST /api/ai/chat: Synchronous multi-turn chat completion with A/B model routing
- POST /api/ai/chat/stream: Real-time Server-Sent Events (SSE) streaming chat completion
"""

import json
import logging
import time
import uuid
from typing import List, Optional

from fastapi import APIRouter, Depends, Header, HTTPException, Request, Response
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import settings
from app.database import get_db
from app.models.core import User
from app.security.ai_safety import sanitize_user_input_for_llm, scan_ai_output
from app.security.dependencies import get_current_user_or_guest
from app.security.rate_limiter import standard_rate_limiter
from app.services.ai.ab_testing import AIExperimentManager, ai_experiment_manager
from app.services.ai.ai_provider import AIProvider, ai_provider
from app.services.ai_credits import (
    attach_streaming_credit_cookies,
    authorize_ai_process,
    record_ai_process_usage,
    record_ai_process_usage_detached,
)
from app.services.dependencies import get_ai_experiment_manager, get_ai_provider

logger = logging.getLogger("convertxai.api.ai.chat")

router = APIRouter(tags=["AI Chat & Streaming"])


class ChatMessage(BaseModel):
    role: str = Field(..., description="'user', 'assistant', or 'system'")
    content: str = Field(..., description="Message text content")


class ChatCompletionRequest(BaseModel):
    messages: List[ChatMessage] = Field(..., description="Conversation history and user prompt")
    model: Optional[str] = Field(None, description="Requested AI model or experiment target")
    temperature: Optional[float] = Field(0.7, ge=0.0, le=2.0)
    max_tokens: Optional[int] = Field(1024, ge=1, le=4096)
    experiment_id: Optional[str] = Field(None, description="Optional A/B experiment ID")
    conversation_id: Optional[str] = Field(None, description="Optional conversation tracking ID")


@router.post("/chat", dependencies=[Depends(standard_rate_limiter)])
async def chat_completion(
    payload: ChatCompletionRequest,
    request: Request,
    response: Response,
    current_user: User = Depends(get_current_user_or_guest),
    db: AsyncSession = Depends(get_db),
    x_experiment_id: Optional[str] = Header(None, alias="X-AI-Experiment"),
    ai: AIProvider = Depends(get_ai_provider),
    experiment_manager: AIExperimentManager = Depends(get_ai_experiment_manager),
):
    """
    Standard synchronous chat completion endpoint with automated A/B model variant routing.
    """
    if not payload.messages:
        raise HTTPException(400, "Messages list cannot be empty")

    _, guest_state = authorize_ai_process(current_user, "chat", request=request)

    start_time = time.time()
    exp_id = payload.experiment_id or x_experiment_id or "exp-claude-vs-gemini-v1"
    exp = experiment_manager.get_experiment(exp_id)

    # A/B variant routing
    variant = "control"
    selected_model = payload.model or settings.ai_model
    if exp and exp.status == "active":
        variant = exp.route_user(current_user.id)
        selected_model = exp.get_model_for_variant(variant)
        response.headers["X-AI-Variant"] = variant
        response.headers["X-AI-Model"] = selected_model

    last_user_msg = next((m.content for m in reversed(payload.messages) if m.role == "user"), "")
    sanitized_prompt = sanitize_user_input_for_llm(last_user_msg)

    # Format history
    history_lines = []
    for m in payload.messages[:-1]:
        history_lines.append(f"{m.role.capitalize()}: {m.content}")
    history_ctx = "\n".join(history_lines)

    system_prompt = (
        "You are ConvertX AI, an enterprise AI assistant designed for high accuracy, helpfulness, and safety."
    )
    if history_ctx:
        system_prompt += f"\n\nConversation Context:\n{history_ctx}"

    raw_answer = await ai.answer_question(
        sanitized_prompt,
        context_chunks=[sanitized_prompt],
        model=selected_model,
        system_prompt=system_prompt,
    )

    clean_answer = scan_ai_output(raw_answer)
    elapsed_ms = round((time.time() - start_time) * 1000, 2)
    est_tokens = len(sanitized_prompt.split()) + len(clean_answer.split())

    if exp:
        exp.record_usage(variant, elapsed_ms, est_tokens)

    credits_summary = await record_ai_process_usage(
        db,
        current_user,
        "chat",
        request=request,
        response=response,
        guest_state=guest_state,
        prompt_preview=sanitized_prompt,
        response_preview=clean_answer,
        log_ai_request=False,
    )

    return {
        "id": f"chat_{uuid.uuid4().hex[:12]}",
        "model": selected_model,
        "variant": variant,
        "message": {"role": "assistant", "content": clean_answer},
        "tokens_used": est_tokens,
        "latency_ms": elapsed_ms,
        "conversation_id": payload.conversation_id or str(uuid.uuid4()),
        "credits": credits_summary,
    }


@router.post("/chat/stream", dependencies=[Depends(standard_rate_limiter)])
async def chat_stream_completion(
    payload: ChatCompletionRequest,
    request: Request,
    current_user: User = Depends(get_current_user_or_guest),
    x_experiment_id: Optional[str] = Header(None, alias="X-AI-Experiment"),
):
    """
    Real-Time Server-Sent Events (SSE) streaming chat endpoint.
    Emits chunk-by-chunk tokens with finish reasons and telemetry.
    """
    if not payload.messages:
        raise HTTPException(400, "Messages list cannot be empty")

    _, guest_state = authorize_ai_process(current_user, "chat_stream", request=request)

    start_time = time.time()
    exp_id = payload.experiment_id or x_experiment_id or "exp-claude-vs-gemini-v1"
    exp = ai_experiment_manager.get_experiment(exp_id)

    variant = "control"
    selected_model = payload.model or settings.ai_model
    if exp and exp.status == "active":
        variant = exp.route_user(current_user.id)
        selected_model = exp.get_model_for_variant(variant)

    last_user_msg = next((m.content for m in reversed(payload.messages) if m.role == "user"), "")
    sanitized_prompt = sanitize_user_input_for_llm(last_user_msg)

    history_lines = []
    for m in payload.messages[:-1]:
        history_lines.append(f"{m.role.capitalize()}: {m.content}")
    history_ctx = "\n".join(history_lines)

    system_prompt = (
        "You are ConvertX AI, an enterprise AI assistant designed for high accuracy, helpfulness, and safety."
    )
    if history_ctx:
        system_prompt += f"\n\nConversation Context:\n{history_ctx}"

    async def event_generator():
        collected_tokens = []
        try:
            async for token in ai_provider.answer_question_stream(
                sanitized_prompt,
                context_chunks=[sanitized_prompt],
                model=selected_model,
                system_prompt=system_prompt,
            ):
                collected_tokens.append(token)
                yield f"data: {json.dumps({'token': token, 'model': selected_model, 'variant': variant})}\n\n"

            elapsed_ms = round((time.time() - start_time) * 1000, 2)
            full_text = scan_ai_output("".join(collected_tokens))
            est_tokens = len(sanitized_prompt.split()) + len(full_text.split())

            if exp:
                exp.record_usage(variant, elapsed_ms, est_tokens)

            credits_summary = await record_ai_process_usage_detached(
                current_user.id,
                "chat_stream",
                request=request,
                guest_state=guest_state,
                prompt_preview=sanitized_prompt,
                response_preview=full_text,
            )

            yield f"data: {json.dumps({'done': True, 'full_response': full_text, 'tokens_used': est_tokens, 'latency_ms': elapsed_ms, 'credits': credits_summary})}\n\n"
        except Exception as e:
            logger.error(f"Error in chat stream: {e}")
            yield f"data: {json.dumps({'error': str(e)})}\n\n"

    stream_res = StreamingResponse(
        event_generator(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
            "X-AI-Variant": variant,
            "X-AI-Model": selected_model,
        },
    )
    attach_streaming_credit_cookies(stream_res, current_user, guest_state, request=request)
    return stream_res
