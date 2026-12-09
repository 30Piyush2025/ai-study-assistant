"""AI Summarizer router supporting 8 academic summary modes and PDF export."""

import secrets
from pathlib import Path

from fastapi import APIRouter, Depends
from fastapi.responses import Response
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.config import get_settings
from app.database import get_db
from app.models import User
from app.schemas import SummarizeRequest
from app.security import get_current_user
from app.services.pdf_service import render_summary_pdf
from app.services.source_resolver import get_user_settings, resolve_study_source
from app.services.study_tools_service import generate_summary
from app.services.supabase_service import supabase_service

router = APIRouter(prefix="/api/summarizer", tags=["AI Summarizer"])
settings = get_settings()


class SummaryPdfExportRequest(BaseModel):
    title: str = Field(..., min_length=1, max_length=255)
    mode: str = Field("short", max_length=64)
    summary_text: str = Field(..., min_length=10, max_length=100000)


@router.post("/generate")
def create_summary(
    payload: SummarizeRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    us = get_user_settings(db, current_user.id)
    source_text, title, _, _ = resolve_study_source(
        db=db,
        user_id=current_user.id,
        document_id=payload.document_id,
        source_text=payload.source_text,
        title=payload.title or "",
        default_title="Study Material Summary",
        min_length=20,
        missing_detail="Provide a document or study text to summarize.",
    )

    summary_text, provider, provider_note = generate_summary(source_text, title, payload.mode, us)
    return {
        "title": title,
        "mode": payload.mode,
        "summary": summary_text,
        "provider": provider,
        "provider_note": provider_note,
    }


@router.post("/export-pdf")
def export_summary_pdf(
    payload: SummaryPdfExportRequest,
    current_user: User = Depends(get_current_user),
):
    safe_slug = "".join(c if c.isalnum() else "_" for c in payload.title[:32]).strip("_") or "summary"
    filename = f"summary_{secrets.token_hex(4)}_{safe_slug}.pdf"
    out_path = str(Path(settings.GENERATED_PDF_DIR) / filename)
    render_summary_pdf(payload.title, payload.mode, payload.summary_text, out_path)
    pdf_bytes = Path(out_path).read_bytes()
    Path(out_path).unlink(missing_ok=True)
    supabase_service.save_bytes(
        user_uuid=str(current_user.id),
        category="generated_pdfs",
        filename=filename,
        data=pdf_bytes,
        content_type="application/pdf",
    )
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="{safe_slug}_summary.pdf"'},
    )
