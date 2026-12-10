"""Syllabus ingestion (PDF, text, manual), AI extraction, and study timetable generation."""

from datetime import date, datetime, timezone
from typing import List, Optional

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from sqlalchemy.orm import Session, selectinload

from app.database import get_db
from app.models import Subject, Syllabus, Topic, TopicProgress, Unit, User, UserSetting
from app.schemas import SyllabusCreateRequest
from app.security import get_current_user, sanitize_text, validate_pdf_magic, validate_uploaded_file
from app.services.document_processor import extract_pdf_with_ocr
from app.services.scheduler_service import (
    SUBJECT_COLORS,
    extract_structured_syllabus,
    generate_deterministic_schedule,
)

router = APIRouter(prefix="/api/syllabus", tags=["Syllabus"])


def _persist_syllabus_tree(
    db: Session,
    user: User,
    title: str,
    raw_text: str,
    source_type: str,
    exam_date: date,
    daily_hours: float,
    structured_subjects: List[dict],
    start_date: Optional[date] = None,
    rest_weekdays: Optional[List[int]] = None,
) -> dict:
    if exam_date <= (start_date or date.today()):
        raise HTTPException(
            status_code=400,
            detail="Examination date must be at least 1 day in the future.",
        )

    syl = Syllabus(
        user_id=user.id,
        title=sanitize_text(title, 255),
        raw_text=raw_text[:100000],
        source_type=source_type,
        exam_date=exam_date,
        daily_hours=daily_hours,
        structured_data={"subjects": structured_subjects},
    )
    db.add(syl)
    db.flush()

    subject_pairs = []
    for s_idx, s_data in enumerate(structured_subjects):
        subj = Subject(
            user_id=user.id,
            syllabus_id=syl.id,
            name=sanitize_text(s_data["name"], 200),
            color=SUBJECT_COLORS[s_idx % len(SUBJECT_COLORS)],
            exam_date=exam_date,
        )
        db.add(subj)
        subject_pairs.append((subj, s_data))
    db.flush()

    unit_pairs = []
    for subj, s_data in subject_pairs:
        for u_idx, u_data in enumerate(s_data.get("units") or [], start=1):
            unit = Unit(
                user_id=user.id,
                subject_id=subj.id,
                title=sanitize_text(u_data["title"], 255),
                unit_number=u_idx,
            )
            db.add(unit)
            unit_pairs.append((unit, subj.name, u_data))
    db.flush()

    topics_with_subjects = []
    for unit, subj_name, u_data in unit_pairs:
        for t_data in u_data.get("topics") or []:
            diff = t_data.get("difficulty", "medium").lower()
            if diff not in ("easy", "medium", "hard"):
                diff = "medium"
            topic = Topic(
                user_id=user.id,
                unit_id=unit.id,
                title=sanitize_text(t_data["title"], 255),
                subtopics=t_data.get("subtopics") or [],
                difficulty=diff,
            )
            db.add(topic)
            topics_with_subjects.append((topic, subj_name))
    db.flush()

    progress_rows = [
        TopicProgress(
            user_id=user.id,
            topic_id=topic.id,
            subject_name=subj_name,
            topic_name=topic.title,
            mastery_score=0.0,
            is_completed=False,
        )
        for topic, subj_name in topics_with_subjects
    ]
    if progress_rows:
        db.add_all(progress_rows)
    db.flush()
    summary = generate_deterministic_schedule(
        db=db,
        user_id=user.id,
        syllabus=syl,
        topics_with_subjects=topics_with_subjects,
        start_date=start_date,
        rest_weekdays=rest_weekdays,
    )
    db.refresh(syl)
    return {"syllabus": _serialize_syllabus(db, syl), "schedule_summary": summary}


def _serialize_syllabus(db: Session, syl: Syllabus) -> dict:
    subjects_out = []
    for subj in syl.subjects:
        units_out = []
        for unit in subj.units:
            topics_out = [
                {
                    "id": t.id,
                    "title": t.title,
                    "subtopics": t.subtopics,
                    "difficulty": t.difficulty,
                    "estimated_hours": t.estimated_hours,
                    "is_completed": t.is_completed,
                    "completed_at": t.completed_at.isoformat() if t.completed_at else None,
                }
                for t in unit.topics
            ]
            units_out.append({
                "id": unit.id,
                "title": unit.title,
                "unit_number": unit.unit_number,
                "topics": topics_out,
            })
        subjects_out.append({
            "id": subj.id,
            "name": subj.name,
            "color": subj.color,
            "units": units_out,
        })

    return {
        "id": syl.id,
        "title": syl.title,
        "source_type": syl.source_type,
        "exam_date": syl.exam_date.isoformat(),
        "daily_hours": syl.daily_hours,
        "subjects": subjects_out,
        "created_at": syl.created_at.isoformat(),
    }


@router.get("")
def list_syllabi(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    rows = (
        db.query(Syllabus)
        .options(
            selectinload(Syllabus.subjects)
            .selectinload(Subject.units)
            .selectinload(Unit.topics)
        )
        .filter(Syllabus.user_id == current_user.id)
        .order_by(Syllabus.created_at.desc())
        .all()
    )
    return {"syllabi": [_serialize_syllabus(db, s) for s in rows]}


@router.post("")
def create_syllabus(
    payload: SyllabusCreateRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    us = db.query(UserSetting).filter(UserSetting.user_id == current_user.id).first()
    if payload.subjects:
        structured = [s.model_dump() for s in payload.subjects]
        source_type = "manual"
        parser_used = "manual_input"
    else:
        if not payload.raw_text.strip():
            raise HTTPException(
                status_code=400,
                detail="Provide either syllabus text or manual subjects/units.",
            )
        structured, parser_used = extract_structured_syllabus(
            payload.raw_text,
            payload.title,
            payload.default_difficulty,
            us,
        )
        source_type = "text"

    result = _persist_syllabus_tree(
        db=db,
        user=current_user,
        title=payload.title,
        raw_text=payload.raw_text,
        source_type=source_type,
        exam_date=payload.exam_date,
        daily_hours=payload.daily_hours,
        structured_subjects=structured,
        start_date=payload.start_date,
        rest_weekdays=payload.rest_weekdays,
    )
    result["parser_used"] = parser_used
    return result


@router.post("/upload-pdf")
def upload_syllabus_pdf(
    file: UploadFile = File(...),
    title: str = Form(...),
    exam_date: date = Form(...),
    daily_hours: float = Form(3.0),
    default_difficulty: str = Form("medium"),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    raw_bytes = file.file.read()
    ext = validate_uploaded_file(file.filename or "syllabus.pdf", file.content_type, len(raw_bytes))
    if ext != ".pdf":
        raise HTTPException(status_code=400, detail="Syllabus upload expects a PDF file.")
    validate_pdf_magic(raw_bytes)

    extracted = extract_pdf_with_ocr(raw_bytes, max_ocr_pages=10, ocr_dpi=150)
    if not extracted["full_text"]:
        raise HTTPException(status_code=422, detail="Could not extract text from syllabus PDF.")

    us = db.query(UserSetting).filter(UserSetting.user_id == current_user.id).first()
    structured, parser_used = extract_structured_syllabus(
        extracted["full_text"],
        title,
        default_difficulty,
        us,
    )
    result = _persist_syllabus_tree(
        db=db,
        user=current_user,
        title=title,
        raw_text=extracted["full_text"],
        source_type="pdf",
        exam_date=exam_date,
        daily_hours=daily_hours,
        structured_subjects=structured,
    )
    result["parser_used"] = parser_used
    result["ocr_used"] = extracted["ocr_used"]
    return result


@router.patch("/topics/{topic_id}/toggle")
def toggle_topic_completion(
    topic_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    topic = (
        db.query(Topic)
        .join(Unit, Topic.unit_id == Unit.id)
        .join(Subject, Unit.subject_id == Subject.id)
        .filter(Topic.id == topic_id, Subject.user_id == current_user.id)
        .first()
    )
    if not topic:
        raise HTTPException(status_code=404, detail="Topic not found.")

    topic.is_completed = not topic.is_completed
    topic.completed_at = datetime.now(timezone.utc) if topic.is_completed else None

    for sched in topic.schedule_items:
        sched.status = "completed" if topic.is_completed else "pending"

    tp = db.query(TopicProgress).filter(TopicProgress.topic_id == topic.id, TopicProgress.user_id == current_user.id).first()
    if tp:
        tp.is_completed = topic.is_completed
        if topic.is_completed and tp.mastery_score < 80:
            tp.mastery_score = 85.0

    db.commit()
    return {
        "topic_id": topic.id,
        "is_completed": topic.is_completed,
        "completed_at": topic.completed_at.isoformat() if topic.completed_at else None,
    }


@router.delete("/{syllabus_id}")
def delete_syllabus(
    syllabus_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    syl = db.query(Syllabus).filter(Syllabus.id == syllabus_id, Syllabus.user_id == current_user.id).first()
    if not syl:
        raise HTTPException(status_code=404, detail="Syllabus not found.")
    db.delete(syl)
    db.commit()
    return {"deleted": True, "id": syllabus_id}
