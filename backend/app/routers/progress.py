"""Progress Tracker router: study time, subject progress, quiz analytics, and weak-topic recommendations."""

from datetime import date, timedelta

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import (
    QuizAttempt,
    StudySchedule,
    StudySession,
    Subject,
    Topic,
    TopicProgress,
    Unit,
    User,
)
from app.schemas import StudySessionLogRequest, StudySessionUpdateRequest
from app.security import get_current_user, sanitize_text

router = APIRouter(prefix="/api/progress", tags=["Progress Tracker"])


@router.get("")
def get_progress_analytics(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    today = date.today()
    subjects = db.query(Subject).filter(Subject.user_id == current_user.id).all()
    all_subj_topics = (
        db.query(Unit.subject_id, Topic.is_completed)
        .join(Topic, Topic.unit_id == Unit.id)
        .filter(Topic.user_id == current_user.id)
        .all()
    )
    topics_by_subj: dict = {}
    for sid, is_comp in all_subj_topics:
        st = topics_by_subj.setdefault(sid, [0, 0])
        st[0] += 1
        if is_comp:
            st[1] += 1

    subject_progress = []
    total_topics = 0
    completed_topics = 0

    for subj in subjects:
        t_cnt, c_cnt = topics_by_subj.get(subj.id, [0, 0])
        total_topics += t_cnt
        completed_topics += c_cnt
        subject_progress.append({
            "subject_id": subj.id,
            "subject": subj.name,
            "color": subj.color,
            "completed": c_cnt,
            "pending": t_cnt - c_cnt,
            "total": t_cnt,
            "percentage": round((c_cnt / t_cnt) * 100, 1) if t_cnt > 0 else 0.0,
        })

    # Study time
    sessions = db.query(StudySession).filter(StudySession.user_id == current_user.id).all()
    scheds = db.query(StudySchedule).filter(StudySchedule.user_id == current_user.id).all()

    completed_scheds = [s for s in scheds if s.status == "completed"]
    revision_scheds = [s for s in scheds if s.session_type in ("revision", "mock_test")]
    revision_completed = sum(1 for s in revision_scheds if s.status == "completed")
    revision_pct = (
        round((revision_completed / len(revision_scheds)) * 100, 1)
        if revision_scheds
        else 0.0
    )

    total_minutes = sum(s.duration_minutes for s in sessions) + int(sum(s.duration_hours * 60 for s in completed_scheds))

    # Weekly activity
    weekly_activity = []
    for offset in range(6, -1, -1):
        d = today - timedelta(days=offset)
        mins = sum(s.duration_minutes for s in sessions if s.session_date == d)
        hrs = sum(sc.duration_hours for sc in completed_scheds if sc.scheduled_date == d)
        weekly_activity.append({
            "date": d.isoformat(),
            "day": d.strftime("%a"),
            "minutes": mins + int(hrs * 60),
            "hours": round((mins / 60.0) + hrs, 2),
        })

    # Quiz history & weak topics
    attempts = (
        db.query(QuizAttempt)
        .filter(QuizAttempt.user_id == current_user.id)
        .order_by(QuizAttempt.created_at.asc())
        .all()
    )
    quiz_history = [
        {
            "attempt_id": a.id,
            "quiz_id": a.quiz_id,
            "score": a.score,
            "total_questions": a.total_questions,
            "percentage": a.percentage,
            "date": a.created_at.strftime("%b %d"),
        }
        for a in attempts
    ]

    weak_topics_map = {}
    for a in attempts:
        for tag, stats in (a.topic_breakdown or {}).items():
            pct = float(stats.get("percentage", 0.0))
            if tag not in weak_topics_map:
                weak_topics_map[tag] = []
            weak_topics_map[tag].append(pct)

    weak_topics = []
    for tag, scores in weak_topics_map.items():
        avg = round(sum(scores) / len(scores), 1)
        if avg < 70.0:
            weak_topics.append({
                "topic": tag,
                "average_score": avg,
                "attempts": len(scores),
                "recommendation": f"Schedule 45 min active recall + flashcards on '{tag}' before exam.",
            })

    # Also include TopicProgress flagged for revision
    flagged = (
        db.query(TopicProgress)
        .filter(TopicProgress.user_id == current_user.id, TopicProgress.needs_revision.is_(True))
        .all()
    )
    existing_tags = {w["topic"].lower() for w in weak_topics}
    for tp in flagged:
        if tp.topic_name.lower() not in existing_tags:
            weak_topics.append({
                "topic": tp.topic_name,
                "average_score": tp.mastery_score,
                "attempts": 1,
                "recommendation": f"Needs revision in {tp.subject_name}: review handwritten notes & retry quiz.",
            })

    weak_topics.sort(key=lambda w: w["average_score"])

    return {
        "summary": {
            "completed_topics": completed_topics,
            "pending_topics": total_topics - completed_topics,
            "total_topics": total_topics,
            "overall_completion_pct": round((completed_topics / total_topics) * 100, 1) if total_topics else 0.0,
            "total_study_hours": round(total_minutes / 60.0, 1),
            "total_study_minutes": total_minutes,
            "avg_quiz_score": round(sum(a.percentage for a in attempts) / len(attempts), 1) if attempts else 0.0,
            "revision_completion_pct": revision_pct,
            "revision_completed": revision_completed,
            "revision_total": len(revision_scheds),
        },
        "subject_progress": subject_progress,
        "weekly_activity": weekly_activity,
        "quiz_history": quiz_history,
        "weak_topics": weak_topics,
        "recent_sessions": [
            {
                "id": s.id,
                "subject_name": s.subject_name,
                "topic_title": s.topic_title,
                "duration_minutes": s.duration_minutes,
                "session_date": s.session_date.isoformat(),
                "activity_type": s.activity_type,
            }
            for s in sorted(sessions, key=lambda x: x.created_at, reverse=True)[:10]
        ],
    }


@router.post("/session")
def log_study_session(
    payload: StudySessionLogRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    sess = StudySession(
        user_id=current_user.id,
        subject_name=sanitize_text(payload.subject_name, 200) or "General",
        topic_title=sanitize_text(payload.topic_title, 255),
        duration_minutes=payload.duration_minutes,
        session_date=payload.session_date or date.today(),
        activity_type=payload.activity_type,
    )
    db.add(sess)
    db.commit()
    db.refresh(sess)
    return {
        "session": {
            "id": sess.id,
            "subject_name": sess.subject_name,
            "topic_title": sess.topic_title,
            "duration_minutes": sess.duration_minutes,
            "session_date": sess.session_date.isoformat(),
            "activity_type": sess.activity_type,
        }
    }


@router.patch("/session/{session_id}")
def update_study_session(
    session_id: int,
    payload: StudySessionUpdateRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    sess = (
        db.query(StudySession)
        .filter(StudySession.id == session_id, StudySession.user_id == current_user.id)
        .first()
    )
    if not sess:
        raise HTTPException(status_code=404, detail="Study session not found.")
    if payload.subject_name is not None:
        sess.subject_name = sanitize_text(payload.subject_name, 200) or sess.subject_name
    if payload.topic_title is not None:
        sess.topic_title = sanitize_text(payload.topic_title, 255)
    if payload.duration_minutes is not None:
        sess.duration_minutes = payload.duration_minutes
    if payload.session_date is not None:
        sess.session_date = payload.session_date
    if payload.activity_type is not None:
        sess.activity_type = payload.activity_type
    db.commit()
    db.refresh(sess)
    return {
        "session": {
            "id": sess.id,
            "subject_name": sess.subject_name,
            "topic_title": sess.topic_title,
            "duration_minutes": sess.duration_minutes,
            "session_date": sess.session_date.isoformat(),
            "activity_type": sess.activity_type,
        }
    }


@router.delete("/session/{session_id}")
def delete_study_session(
    session_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    sess = (
        db.query(StudySession)
        .filter(StudySession.id == session_id, StudySession.user_id == current_user.id)
        .first()
    )
    if not sess:
        raise HTTPException(status_code=404, detail="Study session not found.")
    db.delete(sess)
    db.commit()
    return {"deleted": True, "id": session_id}
