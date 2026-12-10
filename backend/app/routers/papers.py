"""Exam Papers & PYQ Finder router: Google-grounded search, history, URL import, and 1-click Quiz/Notes."""

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import GeneratedNote, PaperSearch, Quiz, QuizQuestion, User
from app.routers.notes import _build_pdf_for_note
from app.schemas import PaperImportRequest, PaperSearchRequest, PaperStudyPackRequest
from app.security import get_current_user, sanitize_text
from app.services.notes_service import generate_handwritten_notes
from app.services.papers_service import import_paper_from_url, search_exam_papers
from app.services.source_resolver import get_user_settings
from app.services.study_tools_service import generate_quiz_questions

router = APIRouter(prefix="/api/papers", tags=["Exam Papers & PYQs"])


def _serialize_search(row: PaperSearch) -> dict:
    return {
        "id": row.id,
        "query": row.query,
        "education_level": row.education_level,
        "board_or_university": row.board_or_university,
        "subject": row.subject,
        "years_requested": row.years_requested,
        "summary": row.summary,
        "papers": row.papers or [],
        "grounding_sources": row.grounding_sources or [],
        "web_search_queries": row.web_search_queries or [],
        "repeated_topics": row.repeated_topics or [],
        "provider": row.provider,
        "created_at": row.created_at.isoformat(),
    }


@router.get("/history")
def list_paper_searches(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    rows = (
        db.query(PaperSearch)
        .filter(PaperSearch.user_id == current_user.id)
        .order_by(PaperSearch.created_at.desc())
        .limit(30)
        .all()
    )
    return {"searches": [_serialize_search(r) for r in rows]}


@router.post("/search")
def search_papers(
    payload: PaperSearchRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    us = get_user_settings(db, current_user.id)
    result = search_exam_papers(
        query=payload.query,
        education_level=payload.education_level,
        board_or_university=payload.board_or_university,
        subject=payload.subject,
        years_requested=payload.years_requested,
        user_settings=us,
    )

    row = PaperSearch(
        user_id=current_user.id,
        query=sanitize_text(payload.query, 500),
        education_level=sanitize_text(payload.education_level, 120),
        board_or_university=sanitize_text(payload.board_or_university, 160),
        subject=sanitize_text(payload.subject, 160),
        years_requested=payload.years_requested,
        summary=result["summary"],
        papers=result["papers"],
        grounding_sources=result["grounding_sources"],
        web_search_queries=result["web_search_queries"],
        repeated_topics=result["repeated_topics"],
        provider=result["provider"],
    )
    db.add(row)
    db.commit()
    db.refresh(row)

    return {
        "search": _serialize_search(row),
        "provider_note": result.get("provider_note"),
    }


@router.delete("/history/{search_id}")
def delete_paper_search(
    search_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    row = (
        db.query(PaperSearch)
        .filter(PaperSearch.id == search_id, PaperSearch.user_id == current_user.id)
        .first()
    )
    if not row:
        raise HTTPException(status_code=404, detail="Paper search record not found.")
    db.delete(row)
    db.commit()
    return {"deleted": True, "id": search_id}


@router.post("/import")
def import_paper(
    payload: PaperImportRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    us = get_user_settings(db, current_user.id)
    return import_paper_from_url(
        db=db,
        current_user=current_user,
        url=payload.url,
        title=payload.title,
        subject=payload.subject,
        user_settings=us,
    )


@router.post("/create-study-pack")
def create_study_pack_from_search(
    payload: PaperStudyPackRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    row = (
        db.query(PaperSearch)
        .filter(PaperSearch.id == payload.search_id, PaperSearch.user_id == current_user.id)
        .first()
    )
    if not row:
        raise HTTPException(status_code=404, detail="Paper search record not found.")

    us = get_user_settings(db, current_user.id)
    subject = row.subject or row.board_or_university or "Exam Preparation"
    topics_lines = [
        f"- {t.get('topic', '')} ({t.get('frequency', '')} | {t.get('weightage_hint', '')})"
        for t in (row.repeated_topics or [])
        if isinstance(t, dict) and t.get("topic")
    ]
    papers_lines = [
        f"- {p.get('title', '')} [{p.get('year', '')}]: {p.get('description', '')}"
        for p in (row.papers or [])[:8]
        if isinstance(p, dict)
    ]
    combined_source = (
        f"Exam Query: {row.query}\n"
        f"Level: {row.education_level or 'General'} | Board/University: {row.board_or_university or 'General'}\n"
        f"Summary:\n{row.summary}\n\n"
        f"High-Weightage Repeated Topics:\n" + ("\n".join(topics_lines) or "Core syllabus topics") + "\n\n"
        f"Discovered Papers:\n" + ("\n".join(papers_lines) or row.query)
    )

    if payload.pack_type == "quiz":
        questions, provider, note = generate_quiz_questions(
            source_text=combined_source,
            subject=subject,
            topic=row.query[:120],
            num_questions=payload.num_questions,
            difficulty=payload.difficulty,
            question_type="mixed",
            user_settings=us,
        )
        qz = Quiz(
            user_id=current_user.id,
            title=f"PYQ Practice: {row.query[:120]}",
            subject=subject,
            topic=row.query[:160],
            difficulty=payload.difficulty,
            question_type="mixed",
            timer_minutes=max(10, payload.num_questions * 2),
        )
        db.add(qz)
        db.flush()
        for q in questions:
            db.add(QuizQuestion(
                user_id=current_user.id,
                quiz_id=qz.id,
                question_type=q.get("question_type", "mcq"),
                question_text=q.get("question_text", ""),
                options=q.get("options") or [],
                correct_answer=q.get("correct_answer", ""),
                explanation=q.get("explanation", ""),
                topic_tag=q.get("topic_tag", subject),
            ))
        db.commit()
        return {"pack_type": "quiz", "quiz_id": qz.id, "provider": provider, "provider_note": note}

    title = f"PYQ Revision: {row.query[:100]}"
    structured, provider, note = generate_handwritten_notes(
        source_text=combined_source,
        title=title,
        subject=subject,
        note_mode="diagram_theory",
        detail_level="detailed",
        language=payload.language,
        paper_style="ruled",
        ink_color="blue",
        user_settings=us,
        note_style="cheat_sheet",
        custom_instructions=f"Focus on high-weightage repeated questions for {row.query}",
    )
    gn = GeneratedNote(
        user_id=current_user.id,
        title=title,
        subject=subject,
        note_mode="diagram_theory",
        detail_level="detailed",
        language=payload.language,
        paper_style="ruled",
        ink_color="blue",
        options={"note_style": "cheat_sheet"},
        structured_content=structured,
    )
    db.add(gn)
    db.commit()
    db.refresh(gn)

    _build_pdf_for_note(gn)
    db.commit()
    return {"pack_type": "notes", "note_id": gn.id, "provider": provider, "provider_note": note}
