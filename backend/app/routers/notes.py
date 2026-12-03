"""AI Handwritten Notes Generator router: generate, edit, regenerate, library, and PDF export."""

import secrets
from pathlib import Path

from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session

from app.config import get_settings
from app.database import get_db
from app.models import GeneratedNote, UploadedDocument, User, UserSetting
from app.schemas import NotesGenerateRequest, NotesUpdateRequest
from app.security import get_current_user, sanitize_text
from app.services.notes_service import generate_handwritten_notes
from app.services.pdf_service import render_handwritten_notes_pdf

router = APIRouter(prefix="/api/notes", tags=["AI Handwritten Notes"])
settings = get_settings()


def _serialize_note(note: GeneratedNote) -> dict:
    return {
        "id": note.id,
        "document_id": note.document_id,
        "title": note.title,
        "subject": note.subject,
        "note_mode": note.note_mode,
        "detail_level": note.detail_level,
        "language": note.language,
        "paper_style": note.paper_style,
        "ink_color": note.ink_color,
        "options": note.options,
        "structured_content": note.structured_content,
        "has_pdf": bool(note.pdf_path and Path(note.pdf_path).exists()),
        "created_at": note.created_at.isoformat(),
        "updated_at": note.updated_at.isoformat(),
    }


def _build_pdf_for_note(note: GeneratedNote) -> str:
    safe_slug = "".join(ch if ch.isalnum() else "_" for ch in note.title[:36]).strip("_") or "study_notes"
    filename = f"notes_{note.id}_{safe_slug}.pdf"
    pdf_path = str(Path(settings.GENERATED_PDF_DIR) / filename)
    render_handwritten_notes_pdf(
        note_data=note.structured_content,
        output_path=pdf_path,
        paper_style=note.paper_style,
        ink_color=note.ink_color,
    )
    note.pdf_path = pdf_path
    return pdf_path


@router.get("")
def list_notes(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    rows = (
        db.query(GeneratedNote)
        .filter(GeneratedNote.user_id == current_user.id)
        .order_by(GeneratedNote.updated_at.desc())
        .all()
    )
    return {"notes": [_serialize_note(n) for n in rows]}


@router.get("/{note_id}")
def get_note(
    note_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    note = db.query(GeneratedNote).filter(GeneratedNote.id == note_id, GeneratedNote.user_id == current_user.id).first()
    if not note:
        raise HTTPException(status_code=404, detail="Generated notes not found.")
    return _serialize_note(note)


@router.post("/generate")
def generate_notes(
    payload: NotesGenerateRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    us = db.query(UserSetting).filter(UserSetting.user_id == current_user.id).first()
    source_text = sanitize_text(payload.source_text or "", 100000)
    subject = sanitize_text(payload.subject, 200) or "General"
    title = sanitize_text(payload.title or "", 255)

    if payload.document_id is not None:
        doc = (
            db.query(UploadedDocument)
            .filter(UploadedDocument.id == payload.document_id, UploadedDocument.user_id == current_user.id)
            .first()
        )
        if not doc:
            raise HTTPException(status_code=404, detail="Selected source document not found.")
        source_text = doc.extracted_text
        if not title:
            title = f"{doc.title} — Handwritten Notes"
        if subject == "General" and doc.subject:
            subject = doc.subject

    if not source_text or len(source_text.strip()) < 20:
        raise HTTPException(
            status_code=400,
            detail="Please select an uploaded document or provide study text (at least 20 characters).",
        )

    if not title:
        title = f"{subject} Handwritten Revision Notes"

    opts = {
        "highlight_keywords": payload.highlight_keywords,
        "include_formulas": payload.include_formulas,
        "include_examples": payload.include_examples,
        "include_diagrams": payload.include_diagrams,
        "include_flowcharts": payload.include_flowcharts,
        "include_mindmaps": payload.include_mindmaps,
        "include_exam_questions": payload.include_exam_questions,
    }

    structured, provider, provider_note = generate_handwritten_notes(
        source_text=source_text,
        title=title,
        subject=subject,
        note_mode=payload.note_mode,
        detail_level=payload.detail_level,
        language=payload.language,
        paper_style=payload.paper_style,
        ink_color=payload.ink_color,
        options=opts,
        user_settings=us,
    )

    note = GeneratedNote(
        user_id=current_user.id,
        document_id=payload.document_id,
        title=title,
        subject=subject,
        note_mode=payload.note_mode,
        detail_level=payload.detail_level,
        language=payload.language,
        paper_style=payload.paper_style,
        ink_color=payload.ink_color,
        options=opts,
        structured_content=structured,
    )
    db.add(note)
    db.commit()
    db.refresh(note)

    _build_pdf_for_note(note)
    db.commit()
    db.refresh(note)

    return {
        "note": _serialize_note(note),
        "provider": provider,
        "provider_note": provider_note,
    }


@router.put("/{note_id}")
def update_note(
    note_id: int,
    payload: NotesUpdateRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    note = db.query(GeneratedNote).filter(GeneratedNote.id == note_id, GeneratedNote.user_id == current_user.id).first()
    if not note:
        raise HTTPException(status_code=404, detail="Generated notes not found.")

    if payload.title is not None:
        note.title = sanitize_text(payload.title, 255)
    if payload.paper_style is not None:
        note.paper_style = payload.paper_style
    if payload.ink_color is not None:
        note.ink_color = payload.ink_color
    if payload.structured_content is not None:
        note.structured_content = payload.structured_content

    _build_pdf_for_note(note)
    db.commit()
    db.refresh(note)
    return {"note": _serialize_note(note)}


@router.post("/{note_id}/regenerate")
def regenerate_note(
    note_id: int,
    payload: NotesGenerateRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    note = db.query(GeneratedNote).filter(GeneratedNote.id == note_id, GeneratedNote.user_id == current_user.id).first()
    if not note:
        raise HTTPException(status_code=404, detail="Generated notes not found.")

    us = db.query(UserSetting).filter(UserSetting.user_id == current_user.id).first()
    source_text = sanitize_text(payload.source_text or "", 100000)
    if not source_text and note.document_id:
        doc = db.query(UploadedDocument).filter(UploadedDocument.id == note.document_id).first()
        if doc:
            source_text = doc.extracted_text
    if not source_text:
        # Rebuild text from existing structured sections
        secs = note.structured_content.get("sections", [])
        source_text = "\n".join(
            f"{s.get('heading', '')}. {s.get('summary', '')} {' '.join(s.get('key_points', []))}"
            for s in secs
        )

    opts = {
        "highlight_keywords": payload.highlight_keywords,
        "include_formulas": payload.include_formulas,
        "include_examples": payload.include_examples,
        "include_diagrams": payload.include_diagrams,
        "include_flowcharts": payload.include_flowcharts,
        "include_mindmaps": payload.include_mindmaps,
        "include_exam_questions": payload.include_exam_questions,
    }

    structured, provider, provider_note = generate_handwritten_notes(
        source_text=source_text,
        title=payload.title or note.title,
        subject=payload.subject or note.subject,
        note_mode=payload.note_mode,
        detail_level=payload.detail_level,
        language=payload.language,
        paper_style=payload.paper_style,
        ink_color=payload.ink_color,
        options=opts,
        user_settings=us,
    )

    note.title = payload.title or note.title
    note.subject = payload.subject or note.subject
    note.note_mode = payload.note_mode
    note.detail_level = payload.detail_level
    note.language = payload.language
    note.paper_style = payload.paper_style
    note.ink_color = payload.ink_color
    note.options = opts
    note.structured_content = structured
    _build_pdf_for_note(note)
    db.commit()
    db.refresh(note)

    return {"note": _serialize_note(note), "provider": provider, "provider_note": provider_note}


@router.get("/{note_id}/pdf")
def download_note_pdf(
    note_id: int,
    inline: bool = False,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    note = db.query(GeneratedNote).filter(GeneratedNote.id == note_id, GeneratedNote.user_id == current_user.id).first()
    if not note:
        raise HTTPException(status_code=404, detail="Generated notes not found.")

    pdf_path = note.pdf_path
    if not pdf_path or not Path(pdf_path).exists():
        pdf_path = _build_pdf_for_note(note)
        db.commit()

    safe_name = f"{''.join(c if c.isalnum() or c in ('_', '-') else '_' for c in note.title[:45])}.pdf"
    disposition = "inline" if inline else "attachment"
    return FileResponse(
        path=pdf_path,
        media_type="application/pdf",
        headers={"Content-Disposition": f'{disposition}; filename="{safe_name}"'},
    )


@router.delete("/{note_id}")
def delete_note(
    note_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    note = db.query(GeneratedNote).filter(GeneratedNote.id == note_id, GeneratedNote.user_id == current_user.id).first()
    if not note:
        raise HTTPException(status_code=404, detail="Generated notes not found.")
    if note.pdf_path:
        Path(note.pdf_path).unlink(missing_ok=True)
    db.delete(note)
    db.commit()
    return {"deleted": True, "id": note_id}
