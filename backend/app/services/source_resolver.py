"""Shared helpers for resolving user AI settings and study source text/documents."""

from typing import Optional, Tuple

from fastapi import HTTPException
from sqlalchemy.orm import Session

from app.models import UploadedDocument, UserSetting
from app.security import sanitize_text


def get_user_settings(db: Session, user_id: str) -> Optional[UserSetting]:
    """Return the persisted UserSetting row for a user, if any."""
    return db.query(UserSetting).filter(UserSetting.user_id == user_id).first()


def resolve_study_source(
    db: Session,
    user_id: str,
    document_id: Optional[int],
    source_text: Optional[str],
    title: str = "",
    subject: str = "General",
    default_title: str = "Study Material",
    min_length: int = 20,
    missing_detail: str = "Please select an uploaded document or provide study text (at least 20 characters).",
) -> Tuple[str, str, str, Optional[UploadedDocument]]:
    """Resolve and validate study source text, title, and subject from document_id or raw text."""
    clean_text = sanitize_text(source_text or "", 100000)
    clean_subject = sanitize_text(subject or "", 200) or "General"
    clean_title = sanitize_text(title or "", 255)
    doc: Optional[UploadedDocument] = None

    if document_id is not None:
        doc = (
            db.query(UploadedDocument)
            .filter(UploadedDocument.id == document_id, UploadedDocument.user_id == user_id)
            .first()
        )
        if not doc:
            raise HTTPException(status_code=404, detail="Selected source document not found.")
        clean_text = doc.extracted_text
        if not clean_title and doc.title:
            clean_title = doc.title
        if clean_subject == "General" and doc.subject:
            clean_subject = doc.subject

    if not clean_text or len(clean_text.strip()) < min_length:
        raise HTTPException(status_code=400, detail=missing_detail)

    if not clean_title:
        clean_title = default_title

    return clean_text, clean_title, clean_subject, doc
