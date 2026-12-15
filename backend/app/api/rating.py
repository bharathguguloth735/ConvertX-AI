"""
ConvertXAI — Tool Rating API
Allows authenticated users and guests to rate tools after conversions.
"""

import logging
import uuid
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import desc, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db
from app.models import ToolRating, User
from app.schemas.rating import RatingResponse, SubmitRatingRequest
from app.security.dependencies import get_optional_user, require_admin

logger = logging.getLogger("convertxai.rating")
router = APIRouter(prefix="/api/ratings", tags=["Ratings"])


# ── Submit a Rating ────────────────────────────────────────────────────────────


@router.post("", response_model=RatingResponse, status_code=201)
async def submit_rating(
    payload: SubmitRatingRequest,
    db: AsyncSession = Depends(get_db),
    current_user: Optional[User] = Depends(get_optional_user),
):
    """
    Submit a 1–5 star rating for a tool, with an optional comment.
    Works for both authenticated users and guests.
    One rating per (user OR session_id) per tool_type is enforced.
    """
    user_id = current_user.id if current_user else None

    # Duplicate check: prevent submitting multiple ratings for same tool
    if user_id:
        existing = await db.scalar(
            select(ToolRating).where(
                ToolRating.user_id == user_id,
                ToolRating.tool_type == payload.tool_type,
            )
        )
    elif payload.session_id:
        existing = await db.scalar(
            select(ToolRating).where(
                ToolRating.session_id == payload.session_id,
                ToolRating.tool_type == payload.tool_type,
            )
        )
    else:
        existing = None

    if existing:
        # Update the existing rating instead of rejecting
        existing.stars = payload.stars
        existing.comment = payload.comment
        await db.commit()
        await db.refresh(existing)
        return RatingResponse(
            id=existing.id,
            user_id=existing.user_id,
            tool_type=existing.tool_type,
            category=existing.category,
            stars=existing.stars,
            comment=existing.comment,
            created_at=existing.created_at.isoformat(),
        )

    rating = ToolRating(
        id=str(uuid.uuid4()),
        user_id=user_id,
        tool_type=payload.tool_type,
        category=payload.category,
        stars=payload.stars,
        comment=payload.comment,
        session_id=payload.session_id,
    )
    db.add(rating)
    await db.commit()
    await db.refresh(rating)

    logger.info(f"Rating submitted: {payload.tool_type} → {payload.stars}★ by {user_id or 'guest'}")

    return RatingResponse(
        id=rating.id,
        user_id=rating.user_id,
        tool_type=rating.tool_type,
        category=rating.category,
        stars=rating.stars,
        comment=rating.comment,
        created_at=rating.created_at.isoformat(),
    )


# ── Public Summary ─────────────────────────────────────────────────────────────


@router.get("/summary")
async def get_rating_summary(
    tool_type: Optional[str] = Query(None, description="Filter by specific tool"),
    db: AsyncSession = Depends(get_db),
):
    """
    Returns average stars and total count per tool.
    Optionally filter by tool_type.
    """
    query = select(
        ToolRating.tool_type,
        func.avg(ToolRating.stars).label("avg_stars"),
        func.count(ToolRating.id).label("total_ratings"),
    ).group_by(ToolRating.tool_type)

    if tool_type:
        query = query.where(ToolRating.tool_type == tool_type)

    result = await db.execute(query)
    rows = result.all()

    summary = []
    for row in rows:
        # Star breakdown per tool
        breakdown_result = await db.execute(
            select(ToolRating.stars, func.count(ToolRating.id))
            .where(ToolRating.tool_type == row.tool_type)
            .group_by(ToolRating.stars)
        )
        breakdown = {str(s): c for s, c in breakdown_result.all()}
        full_breakdown = {str(i): breakdown.get(str(i), 0) for i in range(1, 6)}

        summary.append(
            {
                "tool_type": row.tool_type,
                "avg_stars": round(float(row.avg_stars), 2),
                "total_ratings": row.total_ratings,
                "star_breakdown": full_breakdown,
            }
        )

    # Sort by total_ratings descending
    summary.sort(key=lambda x: x["total_ratings"], reverse=True)
    return {"summary": summary}


# ── Admin — Full List ──────────────────────────────────────────────────────────


@router.get("/admin")
async def admin_list_ratings(
    page: int = Query(1, ge=1),
    per_page: int = Query(25, ge=1, le=100),
    tool_type: Optional[str] = Query(None),
    min_stars: Optional[int] = Query(None, ge=1, le=5),
    max_stars: Optional[int] = Query(None, ge=1, le=5),
    _: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    """Admin endpoint: paginated list of all ratings with user info."""
    query = select(ToolRating).order_by(desc(ToolRating.created_at))
    if tool_type:
        query = query.where(ToolRating.tool_type == tool_type)
    if min_stars:
        query = query.where(ToolRating.stars >= min_stars)
    if max_stars:
        query = query.where(ToolRating.stars <= max_stars)

    count_query = select(func.count(ToolRating.id))
    if tool_type:
        count_query = count_query.where(ToolRating.tool_type == tool_type)

    total = await db.scalar(count_query) or 0
    result = await db.execute(query.offset((page - 1) * per_page).limit(per_page))
    ratings = result.scalars().all()

    items = []
    for r in ratings:
        username = None
        if r.user_id:
            user = await db.scalar(select(User).where(User.id == r.user_id))
            username = user.username if user else None
        items.append(
            {
                "id": r.id,
                "user_id": r.user_id,
                "username": username,
                "tool_type": r.tool_type,
                "category": r.category,
                "stars": r.stars,
                "comment": r.comment,
                "session_id": r.session_id,
                "created_at": r.created_at.isoformat() if r.created_at else None,
            }
        )

    return {"total": total, "page": page, "per_page": per_page, "items": items}


# ── Admin — Delete Rating ──────────────────────────────────────────────────────


@router.delete("/{rating_id}", status_code=204)
async def delete_rating(
    rating_id: str,
    _: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    """Admin endpoint: permanently delete a rating (e.g., abusive content)."""
    rating = await db.scalar(select(ToolRating).where(ToolRating.id == rating_id))
    if not rating:
        raise HTTPException(404, "Rating not found")
    await db.delete(rating)
    await db.commit()
    logger.info(f"Admin deleted rating {rating_id}")
