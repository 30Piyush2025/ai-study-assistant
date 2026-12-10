"""Documents & Materials ingestion router: single/multi PDF, scanned OCR PDF, text, and YouTube."""

import secrets
from pathlib import Path
from typing import List, Optional

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, UploadFile
from sqlalchemy import func, or_
from sqlalchemy.orm import Session

from app.config import get_settings
from app.database import get_db
from app.models import DocumentChunk, UploadedDocument, User, UserSetting
from app.schemas import DocumentRenameRequest, TextMaterialRequest, YouTubeMaterialRequest
from app.security import (
    get_current_user,
    sanitize_filename,
    sanitize_text,
    validate_pdf_magic,
    validate_uploaded_file,
)
from app.services.document_processor import (
    chunk_document_pages,
    chunk_plain_text,
    clean_extracted_text,
    extract_pdf_with_ocr,
)
from app.services.rag_service import index_document_chunks
from app.services.supabase_service import supabase_service
from app.services.youtube_service import YouTubeTranscriptError, process_youtube_url

router = APIRouter(prefix="/api/documents", tags=["Documents & Materials"])
settings = get_settings()


def _serialize_doc(doc: UploadedDocument, include_text: bool = False, chunk_count: Optional[int] = None) -> dict:
    data = {
        "id": doc.id,
        "title": doc.title,
        "filename": doc.filename,
        "storage_key": doc.storage_key,
        "source_type": doc.source_type,
        "source_url": doc.source_url,
        "subject": doc.subject,
        "page_count": doc.page_count,
        "word_count": doc.word_count,
        "ocr_used": doc.ocr_used,
        "status": doc.status,
        "metadata": doc.doc_metadata,
        "chunk_count": chunk_count if chunk_count is not None else len(doc.chunks),
        "created_at": doc.created_at.isoformat(),
    }
    if include_text:
        data["extracted_text"] = doc.extracted_text
    return data


@router.get("")
def list_documents(
    q: Optional[str] = Query(None),
    subject: Optional[str] = Query(None),
    source_type: Optional[str] = Query(None),
    page: int = Query(1, ge=1),
    limit: int = Query(100, ge=1, le=200),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    query = db.query(UploadedDocument).filter(UploadedDocument.user_id == current_user.id)
    if q and q.strip():
        term = f"%{q.strip()}%"
        query = query.filter(
            or_(
                UploadedDocument.title.ilike(term),
                UploadedDocument.subject.ilike(term),
                UploadedDocument.filename.ilike(term),
            )
        )
    if subject and subject.strip() and subject.strip().lower() != "all":
        query = query.filter(UploadedDocument.subject == subject.strip())
    if source_type and source_type.strip() and source_type.strip().lower() != "all":
        query = query.filter(UploadedDocument.source_type == source_type.strip())

    total = query.count()
    docs = (
        query.order_by(UploadedDocument.created_at.desc())
        .offset((page - 1) * limit)
        .limit(limit)
        .all()
    )
    chunk_counts: dict = {}
    if docs:
        doc_ids = [d.id for d in docs]
        rows = (
            db.query(DocumentChunk.document_id, func.count(DocumentChunk.id))
            .filter(DocumentChunk.document_id.in_(doc_ids))
            .group_by(DocumentChunk.document_id)
            .all()
        )
        chunk_counts = {did: cnt for did, cnt in rows}
    return {
        "documents": [_serialize_doc(d, chunk_count=chunk_counts.get(d.id, 0)) for d in docs],
        "total": total,
        "page": page,
        "limit": limit,
    }


@router.get("/{doc_id}")
def get_document(
    doc_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    doc = (
        db.query(UploadedDocument)
        .filter(UploadedDocument.id == doc_id, UploadedDocument.user_id == current_user.id)
        .first()
    )
    if not doc:
        raise HTTPException(status_code=404, detail="Document not found.")
    return _serialize_doc(doc, include_text=True)


@router.post("/upload")
def upload_documents(
    files: List[UploadFile] = File(...),
    subject: str = Form("General"),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    if not files:
        raise HTTPException(status_code=400, detail="Please select at least one PDF or text file.")

    us = db.query(UserSetting).filter(UserSetting.user_id == current_user.id).first()
    created = []
    safe_subject = sanitize_text(subject, 200) or "General"

    for upload in files:
        raw_bytes = upload.file.read()
        ext = validate_uploaded_file(upload.filename or "file.pdf", upload.content_type, len(raw_bytes))
        safe_name = sanitize_filename(upload.filename or "document.pdf")
        stored_name = f"{secrets.token_hex(6)}_{safe_name}"

        if ext == ".pdf":
            validate_pdf_magic(raw_bytes)
            storage_key, local_vault_path = supabase_service.save_bytes(
                user_uuid=str(current_user.id),
                category="uploads",
                filename=stored_name,
                data=raw_bytes,
                content_type="application/pdf",
            )
            extracted = extract_pdf_with_ocr(raw_bytes)
            full_text = extracted["full_text"]
            if not full_text:
                supabase_service.delete_object(storage_key, local_vault_path)
                raise HTTPException(
                    status_code=422,
                    detail=f"Could not extract readable text from '{upload.filename}'. Please check the PDF.",
                )
            chunks = chunk_document_pages(extracted["pages"])
            source_type = extracted["source_type"]
            page_count = extracted["page_count"]
            word_count = extracted["word_count"]
            ocr_used = extracted["ocr_used"]
            meta = {"ocr_pages": extracted["ocr_pages"]}
        else:
            storage_key, local_vault_path = supabase_service.save_bytes(
                user_uuid=str(current_user.id),
                category="uploads",
                filename=stored_name,
                data=raw_bytes,
                content_type="text/plain",
            )
            full_text = clean_extracted_text(raw_bytes.decode("utf-8", errors="replace"))
            if not full_text:
                supabase_service.delete_object(storage_key, local_vault_path)
                raise HTTPException(status_code=422, detail=f"'{upload.filename}' contains no readable text.")
            chunks = chunk_plain_text(full_text)
            source_type = "text"
            page_count = 1
            word_count = len(full_text.split())
            ocr_used = False
            meta = {}

        title = Path(safe_name).stem.replace("_", " ").strip() or "Study Document"
        doc = UploadedDocument(
            user_id=current_user.id,
            title=title[:255],
            filename=safe_name,
            file_path=local_vault_path,
            storage_key=storage_key,
            source_type=source_type,
            subject=safe_subject,
            page_count=page_count,
            word_count=word_count,
            ocr_used=ocr_used,
            status="ready",
            extracted_text=full_text,
            doc_metadata=meta,
        )
        db.add(doc)
        db.commit()
        db.refresh(doc)

        index_document_chunks(db, doc, chunks, us)
        db.refresh(doc)
        created.append(_serialize_doc(doc))

    return {"uploaded": created, "count": len(created)}


@router.post("/text")
def add_text_material(
    payload: TextMaterialRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    us = db.query(UserSetting).filter(UserSetting.user_id == current_user.id).first()
    cleaned = clean_extracted_text(sanitize_text(payload.text, 200000))
    if len(cleaned) < 15:
        raise HTTPException(status_code=400, detail="Provided study text is too short.")

    doc = UploadedDocument(
        user_id=current_user.id,
        title=sanitize_text(payload.title, 255),
        filename="pasted_notes.txt",
        source_type="text",
        subject=sanitize_text(payload.subject, 200) or "General",
        page_count=1,
        word_count=len(cleaned.split()),
        ocr_used=False,
        status="ready",
        extracted_text=cleaned,
        doc_metadata={"origin": "pasted_text"},
    )
    db.add(doc)
    db.commit()
    db.refresh(doc)

    chunks = chunk_plain_text(cleaned)
    index_document_chunks(db, doc, chunks, us)
    db.refresh(doc)
    return {"document": _serialize_doc(doc)}


@router.post("/youtube")
def add_youtube_material(
    payload: YouTubeMaterialRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    us = db.query(UserSetting).filter(UserSetting.user_id == current_user.id).first()
    try:
        yt_data = process_youtube_url(payload.url, payload.title, user_settings=us)
    except YouTubeTranscriptError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc

    doc = UploadedDocument(
        user_id=current_user.id,
        title=yt_data["title"][:255],
        source_type="youtube",
        source_url=yt_data["url"],
        subject=sanitize_text(payload.subject, 200) or "General",
        page_count=yt_data["page_count"],
        word_count=yt_data["word_count"],
        ocr_used=False,
        status="ready",
        extracted_text=yt_data["full_text"],
        doc_metadata={
            "video_id": yt_data["video_id"],
            "author": yt_data["author"],
            "thumbnail_url": yt_data["thumbnail_url"],
            "extraction_method": yt_data.get("extraction_method", "youtube_captions"),
            "segments": [
                {"timestamp": s["timestamp_str"], "label": s["topic_label"]}
                for s in yt_data["segments"]
            ],
        },
    )
    db.add(doc)
    db.commit()
    db.refresh(doc)

    chunks = chunk_document_pages(yt_data["segments"])
    index_document_chunks(db, doc, chunks, us)
    db.refresh(doc)
    return {"document": _serialize_doc(doc)}


@router.patch("/{doc_id}")
def rename_document(
    doc_id: int,
    payload: DocumentRenameRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    doc = (
        db.query(UploadedDocument)
        .filter(UploadedDocument.id == doc_id, UploadedDocument.user_id == current_user.id)
        .first()
    )
    if not doc:
        raise HTTPException(status_code=404, detail="Document not found.")
    doc.title = sanitize_text(payload.title, 255)
    if payload.subject is not None:
        doc.subject = sanitize_text(payload.subject, 200) or doc.subject
    db.commit()
    db.refresh(doc)
    return {"document": _serialize_doc(doc)}


@router.delete("/{doc_id}")
def delete_document(
    doc_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    doc = (
        db.query(UploadedDocument)
        .filter(UploadedDocument.id == doc_id, UploadedDocument.user_id == current_user.id)
        .first()
    )
    if not doc:
        raise HTTPException(status_code=404, detail="Document not found.")
    supabase_service.delete_object(doc.storage_key or "", doc.file_path or "")
    for idx_name in (f"{doc.user_id}_doc_{doc.id}.json", f"doc_{doc.id}.json"):
        (Path(settings.VECTOR_INDEX_DIR) / idx_name).unlink(missing_ok=True)

    db.delete(doc)
    db.commit()
    return {"deleted": True, "id": doc_id}
