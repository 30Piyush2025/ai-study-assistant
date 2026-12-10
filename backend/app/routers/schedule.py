"""Study Schedule router: daily/weekly/calendar queries, manual edits, and missed-topic rescheduling."""

from datetime import date, datetime, timezone
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session, joinedload

from app.database import get_db
from app.models import StudySchedule, TopicProgress, User
from app.schemas import RescheduleRequest, ScheduleUpdateRequest
from app.security import get_current_user, sanitize_text
from app.services.scheduler_service import reschedule_missed_topics

router = APIRouter(prefix="/api/schedule", tags=["Study Schedule"])


def _serialize_schedule(item: StudySchedule) -> dict:
    return {
        "id": item.id,
        "syllabus_id": item.syllabus_id,
        "topic_id": item.topic_id,
        "scheduled_date": item.scheduled_date.isoformat(),
        "start_time": item.start_time,
        "duration_hours": item.duration_hours,
        "break_minutes": item.break_minutes,
        "session_type": item.session_type,
        "title": item.title,
        "subject_name": item.subject_name,
        "difficulty": item.difficulty,
        "status": item.status,
        "notes": item.notes,
        "topic_completed": item.topic.is_completed if item.topic else (item.status == "completed"),
    }


@router.get("")
def get_schedule(
    syllabus_id: Optional[int] = Query(None),
    start_date: Optional[date] = Query(None),
    end_date: Optional[date] = Query(None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    q = (
        db.query(StudySchedule)
        .options(joinedload(StudySchedule.topic))
        .filter(StudySchedule.user_id == current_user.id)
    )
    if syllabus_id is not None:
        q = q.filter(StudySchedule.syllabus_id == syllabus_id)
    if start_date is not None:
        q = q.filter(StudySchedule.scheduled_date >= start_date)
    if end_date is not None:
        q = q.filter(StudySchedule.scheduled_date <= end_date)

    items = q.order_by(StudySchedule.scheduled_date.asc(), StudySchedule.start_time.asc()).all()
    return {"items": [_serialize_schedule(i) for i in items], "total": len(items)}


@router.patch("/{item_id}")
def update_schedule_item(
    item_id: int,
    payload: ScheduleUpdateRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    item = (
        db.query(StudySchedule)
        .filter(StudySchedule.id == item_id, StudySchedule.user_id == current_user.id)
        .first()
    )
    if not item:
        raise HTTPException(status_code=404, detail="Schedule item not found.")

    if payload.scheduled_date is not None:
        item.scheduled_date = payload.scheduled_date
    if payload.start_time is not None:
        item.start_time = sanitize_text(payload.start_time, 16)
    if payload.duration_hours is not None:
        item.duration_hours = payload.duration_hours
    if payload.title is not None:
        item.title = sanitize_text(payload.title, 255)
    if payload.notes is not None:
        item.notes = sanitize_text(payload.notes, 2000)

    if payload.status is not None:
        item.status = payload.status
        if item.topic:
            item.topic.is_completed = payload.status == "completed"
            item.topic.completed_at = datetime.now(timezone.utc) if payload.status == "completed" else None
            tp = db.query(TopicProgress).filter(
                TopicProgress.topic_id == item.topic.id,
                TopicProgress.user_id == current_user.id,
            ).first()
            if tp:
                tp.is_completed = item.topic.is_completed
                if tp.is_completed and tp.mastery_score < 80:
                    tp.mastery_score = 85.0

    db.commit()
    db.refresh(item)
    return {"item": _serialize_schedule(item)}


@router.post("/reschedule")
def auto_reschedule(
    payload: RescheduleRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    result = reschedule_missed_topics(
        db=db,
        user_id=current_user.id,
        syllabus_id=payload.syllabus_id,
        from_date=payload.from_date,
    )
    return result
