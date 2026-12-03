"""Quiz Generator & Interactive Exam Attempt router with SQLite persistence."""

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import (
    Quiz,
    QuizAttempt,
    QuizQuestion,
    TopicProgress,
    UploadedDocument,
    User,
    UserSetting,
)
from app.schemas import QuizGenerateRequest, QuizSubmitRequest
from app.security import get_current_user, sanitize_text
from app.services.study_tools_service import generate_quiz_questions, grade_quiz_attempt

router = APIRouter(prefix="/api/quiz", tags=["Quiz Generator"])


def _serialize_quiz(quiz: Quiz, include_answers: bool = False) -> dict:
    return {
        "id": quiz.id,
        "document_id": quiz.document_id,
        "title": quiz.title,
        "subject": quiz.subject,
        "unit": quiz.unit,
        "topic": quiz.topic,
        "difficulty": quiz.difficulty,
        "question_type": quiz.question_type,
        "timer_minutes": quiz.timer_minutes,
        "created_at": quiz.created_at.isoformat(),
        "questions": [
            {
                "id": q.id,
                "question_type": q.question_type,
                "question_text": q.question_text,
                "options": q.options,
                "topic_tag": q.topic_tag,
                **({"correct_answer": q.correct_answer, "explanation": q.explanation} if include_answers else {}),
            }
            for q in quiz.questions
        ],
        "attempts": [
            {
                "id": a.id,
                "score": a.score,
                "total_questions": a.total_questions,
                "percentage": a.percentage,
                "time_taken_seconds": a.time_taken_seconds,
                "topic_breakdown": a.topic_breakdown,
                "results_detail": a.results_detail,
                "created_at": a.created_at.isoformat(),
            }
            for a in quiz.attempts
        ],
    }


@router.get("")
def list_quizzes(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    quizzes = (
        db.query(Quiz)
        .filter(Quiz.user_id == current_user.id)
        .order_by(Quiz.created_at.desc())
        .all()
    )
    return {"quizzes": [_serialize_quiz(qz) for qz in quizzes]}


@router.get("/{quiz_id}")
def get_quiz(
    quiz_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    quiz = db.query(Quiz).filter(Quiz.id == quiz_id, Quiz.user_id == current_user.id).first()
    if not quiz:
        raise HTTPException(status_code=404, detail="Quiz not found.")
    return _serialize_quiz(quiz)


@router.post("/generate")
def create_quiz(
    payload: QuizGenerateRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    us = db.query(UserSetting).filter(UserSetting.user_id == current_user.id).first()
    source_text = sanitize_text(payload.source_text or "", 100000)
    subject = sanitize_text(payload.subject, 200) or "General"
    topic = sanitize_text(payload.topic, 200)
    title_base = topic or subject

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
            title_base = doc.title

    if not source_text or len(source_text.strip()) < 20:
        raise HTTPException(status_code=400, detail="Please select a document or paste study material.")

    questions_data, provider, provider_note = generate_quiz_questions(
        source_text=source_text,
        subject=subject,
        topic=topic,
        num_questions=payload.num_questions,
        difficulty=payload.difficulty,
        question_type=payload.question_type,
        user_settings=us,
    )

    quiz = Quiz(
        user_id=current_user.id,
        document_id=payload.document_id,
        title=f"{title_base} ({payload.difficulty.title()} Quiz)",
        subject=subject,
        unit=sanitize_text(payload.unit, 200),
        topic=topic,
        difficulty=payload.difficulty,
        question_type=payload.question_type,
        timer_minutes=payload.timer_minutes,
    )
    db.add(quiz)
    db.flush()

    for qd in questions_data:
        db.add(QuizQuestion(
            user_id=current_user.id,
            quiz_id=quiz.id,
            question_type=qd["question_type"],
            question_text=qd["question_text"],
            options=qd["options"],
            correct_answer=qd["correct_answer"],
            explanation=qd["explanation"],
            topic_tag=qd["topic_tag"],
        ))

    db.commit()
    db.refresh(quiz)
    return {
        "quiz": _serialize_quiz(quiz),
        "provider": provider,
        "provider_note": provider_note,
    }


@router.post("/{quiz_id}/submit")
def submit_quiz(
    quiz_id: int,
    payload: QuizSubmitRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    quiz = db.query(Quiz).filter(Quiz.id == quiz_id, Quiz.user_id == current_user.id).first()
    if not quiz:
        raise HTTPException(status_code=404, detail="Quiz not found.")

    graded = grade_quiz_attempt(quiz.questions, payload.answers)
    attempt = QuizAttempt(
        quiz_id=quiz.id,
        user_id=current_user.id,
        answers=payload.answers,
        results_detail=graded["results_detail"],
        score=graded["score"],
        total_questions=graded["total_questions"],
        percentage=graded["percentage"],
        time_taken_seconds=payload.time_taken_seconds,
        topic_breakdown=graded["topic_breakdown"],
    )
    db.add(attempt)

    # Flag weak topics in TopicProgress when quiz performance < 65%
    user_tps = db.query(TopicProgress).filter(TopicProgress.user_id == current_user.id).all()
    for tag, st in graded["topic_breakdown"].items():
        pct = st["percentage"]
        for tp in user_tps:
            if tag.lower() in tp.topic_name.lower() or tp.topic_name.lower() in tag.lower() or tp.subject_name.lower() == quiz.subject.lower():
                tp.mastery_score = round((tp.mastery_score + pct) / 2.0, 1) if tp.mastery_score > 0 else pct
                tp.needs_revision = pct < 65.0

    db.commit()
    db.refresh(attempt)

    return {
        "attempt_id": attempt.id,
        "quiz_id": quiz.id,
        "score": attempt.score,
        "total_questions": attempt.total_questions,
        "percentage": attempt.percentage,
        "time_taken_seconds": attempt.time_taken_seconds,
        "topic_breakdown": attempt.topic_breakdown,
        "results_detail": attempt.results_detail,
    }


@router.delete("/{quiz_id}")
def delete_quiz(
    quiz_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    quiz = db.query(Quiz).filter(Quiz.id == quiz_id, Quiz.user_id == current_user.id).first()
    if not quiz:
        raise HTTPException(status_code=404, detail="Quiz not found.")
    db.delete(quiz)
    db.commit()
    return {"deleted": True, "id": quiz_id}
