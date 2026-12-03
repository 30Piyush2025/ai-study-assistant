"""Dashboard router aggregating live database metrics for KPIs, schedule, materials, notes, and charts."""

from datetime import date, timedelta
from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import (
    Flashcard,
    GeneratedNote,
    QuizAttempt,
    StudySchedule,
    StudySession,
    Subject,
    Syllabus,
    Topic,
    Unit,
    UploadedDocument,
    User,
)
from app.security import get_current_user

router = APIRouter(prefix="/api/dashboard", tags=["Dashboard"])


@router.get("")
def get_dashboard(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    today = date.today()

    # Topics completion from user's subjects/units
    topics = (
        db.query(Topic)
        .join(Unit, Topic.unit_id == Unit.id)
        .join(Subject, Unit.subject_id == Subject.id)
        .filter(Subject.user_id == current_user.id)
        .all()
    )
    completed_topics = sum(1 for t in topics if t.is_completed)
    total_topics = len(topics)
    pending_topics = total_topics - completed_topics
    progress_pct = round((completed_topics / total_topics) * 100, 1) if total_topics > 0 else 0.0

    # Total study hours from study_sessions + completed schedule items
    sessions = db.query(StudySession).filter(StudySession.user_id == current_user.id).all()
    session_minutes = sum(s.duration_minutes for s in sessions)
    completed_scheds = (
        db.query(StudySchedule)
        .filter(StudySchedule.user_id == current_user.id, StudySchedule.status == "completed")
        .all()
    )
    sched_minutes = int(sum(s.duration_hours * 60 for s in completed_scheds))
    total_study_hours = round((session_minutes + sched_minutes) / 60.0, 1)

    # Upcoming examination date
    upcoming_syl = (
        db.query(Syllabus)
        .filter(Syllabus.user_id == current_user.id, Syllabus.exam_date >= today)
        .order_by(Syllabus.exam_date.asc())
        .first()
    )
    if not upcoming_syl:
        upcoming_syl = (
            db.query(Syllabus)
            .filter(Syllabus.user_id == current_user.id)
            .order_by(Syllabus.exam_date.desc())
            .first()
        )

    # Today's study schedule
    today_schedule = (
        db.query(StudySchedule)
        .filter(StudySchedule.user_id == current_user.id, StudySchedule.scheduled_date == today)
        .order_by(StudySchedule.start_time.asc())
        .all()
    )

    # Recent documents & notes
    recent_docs = (
        db.query(UploadedDocument)
        .filter(UploadedDocument.user_id == current_user.id)
        .order_by(UploadedDocument.created_at.desc())
        .limit(5)
        .all()
    )
    recent_notes = (
        db.query(GeneratedNote)
        .filter(GeneratedNote.user_id == current_user.id)
        .order_by(GeneratedNote.created_at.desc())
        .limit(5)
        .all()
    )

    # Quiz performance
    attempts = (
        db.query(QuizAttempt)
        .filter(QuizAttempt.user_id == current_user.id)
        .order_by(QuizAttempt.created_at.desc())
        .limit(10)
        .all()
    )
    avg_quiz_score = round(sum(a.percentage for a in attempts) / len(attempts), 1) if attempts else 0.0

    # Weekly study activity (last 7 days)
    weekly_activity = []
    for offset in range(6, -1, -1):
        d = today - timedelta(days=offset)
        mins = sum(s.duration_minutes for s in sessions if s.session_date == d)
        sched_hrs = sum(
            sc.duration_hours
            for sc in completed_scheds
            if sc.scheduled_date == d
        )
        weekly_activity.append({
            "date": d.isoformat(),
            "day": d.strftime("%a"),
            "hours": round((mins / 60.0) + sched_hrs, 2),
            "sessions": sum(1 for s in sessions if s.session_date == d),
        })

    # Recent study sessions (what the student studied previously)
    recent_sessions = (
        db.query(StudySession)
        .filter(StudySession.user_id == current_user.id)
        .order_by(StudySession.session_date.desc(), StudySession.id.desc())
        .limit(6)
        .all()
    )

    flashcard_count = db.query(Flashcard).filter(Flashcard.user_id == current_user.id).count()

    return {
        "user": {"id": current_user.id, "name": current_user.name, "email": current_user.email},
        "kpis": {
            "total_study_hours": total_study_hours,
            "completed_topics": completed_topics,
            "pending_topics": pending_topics,
            "total_topics": total_topics,
            "overall_progress_percentage": progress_pct,
            "upcoming_exam_date": upcoming_syl.exam_date.isoformat() if upcoming_syl else None,
            "upcoming_exam_title": upcoming_syl.title if upcoming_syl else None,
            "days_until_exam": (upcoming_syl.exam_date - today).days if upcoming_syl else None,
            "avg_quiz_score": avg_quiz_score,
            "total_quizzes_taken": len(attempts),
            "total_documents": db.query(UploadedDocument).filter(UploadedDocument.user_id == current_user.id).count(),
            "total_notes": db.query(GeneratedNote).filter(GeneratedNote.user_id == current_user.id).count(),
            "total_flashcards": flashcard_count,
        },
        "today_schedule": [
            {
                "id": s.id,
                "title": s.title,
                "subject_name": s.subject_name,
                "start_time": s.start_time,
                "duration_hours": s.duration_hours,
                "session_type": s.session_type,
                "difficulty": s.difficulty,
                "status": s.status,
            }
            for s in today_schedule
        ],
        "recent_documents": [
            {
                "id": d.id,
                "title": d.title,
                "source_type": d.source_type,
                "subject": d.subject,
                "page_count": d.page_count,
                "word_count": d.word_count,
                "ocr_used": d.ocr_used,
                "created_at": d.created_at.isoformat(),
            }
            for d in recent_docs
        ],
        "recent_notes": [
            {
                "id": n.id,
                "title": n.title,
                "subject": n.subject,
                "note_mode": n.note_mode,
                "paper_style": n.paper_style,
                "ink_color": n.ink_color,
                "language": n.language,
                "created_at": n.created_at.isoformat(),
            }
            for n in recent_notes
        ],
        "quiz_performance": [
            {
                "id": a.id,
                "quiz_id": a.quiz_id,
                "score": a.score,
                "total_questions": a.total_questions,
                "percentage": a.percentage,
                "created_at": a.created_at.isoformat(),
            }
            for a in attempts[:5]
        ],
        "weekly_activity": weekly_activity,
        "recent_sessions": [
            {
                "id": s.id,
                "subject_name": s.subject_name,
                "topic_title": s.topic_title,
                "duration_minutes": s.duration_minutes,
                "session_date": s.session_date.isoformat(),
                "activity_type": s.activity_type,
            }
            for s in recent_sessions
        ],
    }
