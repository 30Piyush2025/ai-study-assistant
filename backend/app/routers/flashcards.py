"""Flashcards router: AI generation by topic/document, status tracking, and deck management."""

from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import Flashcard, UploadedDocument, User, UserSetting
from app.schemas import FlashcardsGenerateRequest, FlashcardStatusRequest
from app.security import get_current_user, sanitize_text
from app.services.study_tools_service import generate_flashcards

router = APIRouter(prefix="/api/flashcards", tags=["Flashcards"])


def _serialize_card(card: Flashcard) -> dict:
    return {
        "id": card.id,
        "document_id": card.document_id,
        "subject": card.subject,
        "topic": card.topic,
        "front": card.front,
        "back": card.back,
        "status": card.status,
        "review_count": card.review_count,
        "created_at": card.created_at.isoformat(),
    }


@router.get("")
def list_flashcards(
    topic: Optional[str] = Query(None),
    status: Optional[str] = Query(None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    q = db.query(Flashcard).filter(Flashcard.user_id == current_user.id)
    if topic:
        q = q.filter(Flashcard.topic.ilike(f"%{topic}%"))
    if status:
        q = q.filter(Flashcard.status == status)
    cards = q.order_by(Flashcard.created_at.desc()).all()
    known = sum(1 for c in cards if c.status == "known")
    need_rev = sum(1 for c in cards if c.status == "need_revision")
    return {
        "flashcards": [_serialize_card(c) for c in cards],
        "stats": {
            "total": len(cards),
            "known": known,
            "need_revision": need_rev,
            "new": len(cards) - known - need_rev,
        },
    }


@router.post("/generate")
def create_flashcards(
    payload: FlashcardsGenerateRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    us = db.query(UserSetting).filter(UserSetting.user_id == current_user.id).first()
    source_text = sanitize_text(payload.source_text or "", 100000)
    subject = sanitize_text(payload.subject, 200) or "General"
    topic = sanitize_text(payload.topic, 200)

    if payload.document_id is not None:
        doc = (
            db.query(UploadedDocument)
            .filter(UploadedDocument.id == payload.document_id, UploadedDocument.user_id == current_user.id)
            .first()
        )
        if not doc:
            raise HTTPException(status_code=404, detail="Selected source document not found.")
        source_text = doc.extracted_text
        if subject == "General" and doc.subject:
            subject = doc.subject
        if not topic:
            topic = doc.title

    if not source_text or len(source_text.strip()) < 20:
        raise HTTPException(status_code=400, detail="Provide a document or study text to generate flashcards.")

    cards_data, provider, provider_note = generate_flashcards(
        source_text=source_text,
        subject=subject,
        topic=topic,
        count=payload.count,
        user_settings=us,
    )

    created = []
    for cd in cards_data:
        card = Flashcard(
            user_id=current_user.id,
            document_id=payload.document_id,
            subject=subject,
            topic=cd["topic"],
            front=cd["front"],
            back=cd["back"],
            status="new",
        )
        db.add(card)
        created.append(card)
    db.commit()
    for c in created:
        db.refresh(c)

    return {
        "flashcards": [_serialize_card(c) for c in created],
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
    card.status = payload.status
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
