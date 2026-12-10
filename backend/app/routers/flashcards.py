"""Flashcards router: AI generation, SM-2 spaced repetition scheduling, and deck management."""

from datetime import datetime, timedelta, timezone
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import Flashcard, User
from app.schemas import FlashcardsGenerateRequest, FlashcardStatusRequest
from app.security import get_current_user, sanitize_text
from app.services.source_resolver import get_user_settings, resolve_study_source
from app.services.study_tools_service import generate_flashcards

router = APIRouter(prefix="/api/flashcards", tags=["Flashcards"])


def _is_card_due(card: Flashcard, now: datetime) -> bool:
    if card.next_review_at is None:
        return card.status != "known"
    nxt = card.next_review_at
    if nxt.tzinfo is None:
        nxt = nxt.replace(tzinfo=timezone.utc)
    return nxt <= now


def _apply_sm2(card: Flashcard, quality: int) -> None:
    """Apply SuperMemo-2 (SM-2) spaced repetition update for quality 0..5."""
    now = datetime.now(timezone.utc)
    ef = float(card.ease_factor or 2.5)
    reps = int(card.repetitions or 0)
    interval = int(card.interval_days or 0)

    if quality < 3:
        reps = 0
        interval = 1
        card.status = "need_revision"
    else:
        if reps == 0:
            interval = 1
        elif reps == 1:
            interval = 6
        else:
            interval = max(1, int(round(interval * ef)))
        reps += 1
        card.status = "known"

    ef = max(1.3, ef + (0.1 - (5 - quality) * (0.08 + (5 - quality) * 0.02)))
    card.ease_factor = round(ef, 2)
    card.repetitions = reps
    card.interval_days = interval
    card.next_review_at = now + timedelta(days=interval)


def _serialize_card(card: Flashcard, now: Optional[datetime] = None) -> dict:
    ref_now = now or datetime.now(timezone.utc)
    return {
        "id": card.id,
        "document_id": card.document_id,
        "subject": card.subject,
        "topic": card.topic,
        "difficulty": getattr(card, "difficulty", None) or "medium",
        "importance_tag": getattr(card, "importance_tag", None) or "",
        "front": card.front,
        "back": card.back,
        "status": card.status,
        "review_count": card.review_count,
        "ease_factor": round(float(card.ease_factor or 2.5), 2),
        "interval_days": int(card.interval_days or 0),
        "repetitions": int(card.repetitions or 0),
        "next_review_at": card.next_review_at.isoformat() if card.next_review_at else None,
        "is_due": _is_card_due(card, ref_now),
        "created_at": card.created_at.isoformat(),
    }


@router.get("")
def list_flashcards(
    topic: Optional[str] = Query(None),
    status: Optional[str] = Query(None),
    difficulty: Optional[str] = Query(None),
    due_only: bool = Query(False),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    q = db.query(Flashcard).filter(Flashcard.user_id == current_user.id)
    if topic:
        q = q.filter(Flashcard.topic.ilike(f"%{topic}%"))
    if status:
        q = q.filter(Flashcard.status == status)
    if difficulty in ("easy", "medium", "hard"):
        q = q.filter(Flashcard.difficulty == difficulty)
    all_cards = q.order_by(Flashcard.created_at.desc()).all()
    now = datetime.now(timezone.utc)

    known = sum(1 for c in all_cards if c.status == "known")
    need_rev = sum(1 for c in all_cards if c.status == "need_revision")
    due_count = sum(1 for c in all_cards if _is_card_due(c, now))

    cards = [c for c in all_cards if _is_card_due(c, now)] if due_only else all_cards
    return {
        "flashcards": [_serialize_card(c, now=now) for c in cards],
        "stats": {
            "total": len(all_cards),
            "known": known,
            "need_revision": need_rev,
            "new": len(all_cards) - known - need_rev,
            "due": due_count,
        },
    }


@router.post("/generate")
def create_flashcards(
    payload: FlashcardsGenerateRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    us = get_user_settings(db, current_user.id)
    topic = sanitize_text(payload.topic, 200)
    source_text, topic, subject, _ = resolve_study_source(
        db=db,
        user_id=current_user.id,
        document_id=payload.document_id,
        source_text=payload.source_text,
        title=topic,
        subject=payload.subject,
        default_title="",
        min_length=20,
        missing_detail="Provide a document or study text to generate flashcards.",
    )

    cards_data, provider, provider_note = generate_flashcards(
        source_text=source_text,
        subject=subject,
        topic=topic,
        count=payload.count,
        difficulty=payload.difficulty,
        user_settings=us,
    )

    created = []
    for cd in cards_data:
        card = Flashcard(
            user_id=current_user.id,
            document_id=payload.document_id,
            subject=subject,
            topic=cd["topic"],
            difficulty=cd.get("difficulty") or payload.difficulty,
            importance_tag=cd.get("importance_tag") or "",
            front=cd["front"],
            back=cd["back"],
            status="new",
            next_review_at=datetime.now(timezone.utc),
        )
        db.add(card)
        created.append(card)
    db.flush()
    created_ids = [c.id for c in created]
    db.commit()
    reloaded = (
        db.query(Flashcard)
        .filter(Flashcard.id.in_(created_ids))
        .order_by(Flashcard.id.asc())
        .all()
        if created_ids
        else []
    )
    now = datetime.now(timezone.utc)
    return {
        "flashcards": [_serialize_card(c, now=now) for c in reloaded],
        "provider": provider,
        "provider_note": provider_note,
    }


@router.patch("/{card_id}")
def update_flashcard_status(
    card_id: int,
    payload: FlashcardStatusRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    card = db.query(Flashcard).filter(Flashcard.id == card_id, Flashcard.user_id == current_user.id).first()
    if not card:
        raise HTTPException(status_code=404, detail="Flashcard not found.")

    if payload.quality is not None:
        _apply_sm2(card, payload.quality)
    elif payload.status == "known":
        _apply_sm2(card, 4)
    elif payload.status == "need_revision":
        _apply_sm2(card, 2)
    elif payload.status == "new":
        card.status = "new"
        card.repetitions = 0
        card.interval_days = 0
        card.next_review_at = datetime.now(timezone.utc)
    else:
        raise HTTPException(status_code=400, detail="Provide either 'status' or SM-2 'quality' (0-5).")

    card.review_count += 1
    db.commit()
    db.refresh(card)
    return {"flashcard": _serialize_card(card)}


@router.delete("/{card_id}")
def delete_flashcard(
    card_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    card = db.query(Flashcard).filter(Flashcard.id == card_id, Flashcard.user_id == current_user.id).first()
    if not card:
        raise HTTPException(status_code=404, detail="Flashcard not found.")
    db.delete(card)
    db.commit()
    return {"deleted": True, "id": card_id}
