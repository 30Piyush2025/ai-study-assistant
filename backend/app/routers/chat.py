"""RAG Document Question Answering Chat router with conversation context and streaming."""

import json
from typing import Optional

from fastapi import APIRouter, Depends, Query
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import ChatHistory, User, UserSetting
from app.schemas import ChatAskRequest
from app.security import get_current_user, sanitize_text
from app.services.ai_provider import AIProviderService
from app.services.rag_service import (
    build_rag_prompt,
    generate_grounded_answer,
    retrieve_relevant_chunks,
)

router = APIRouter(prefix="/api/chat", tags=["RAG Document Chat"])


@router.get("/history")
def get_chat_history(
    session_id: str = Query("default"),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    rows = (
        db.query(ChatHistory)
        .filter(ChatHistory.user_id == current_user.id, ChatHistory.session_id == session_id)
        .order_by(ChatHistory.id.asc())
        .all()
    )
    return {
        "messages": [
            {
                "id": r.id,
                "role": r.role,
                "message": r.message,
                "sources": r.sources,
                "document_ids": r.document_ids,
                "created_at": r.created_at.isoformat(),
            }
            for r in rows
        ]
    }


@router.delete("/history")
def clear_chat_history(
    session_id: str = Query("default"),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    db.query(ChatHistory).filter(
        ChatHistory.user_id == current_user.id,
        ChatHistory.session_id == session_id,
    ).delete()
    db.commit()
    return {"cleared": True}


@router.post("/ask")
async def ask_documents(
    payload: ChatAskRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    question = sanitize_text(payload.question, 4000)
    us = db.query(UserSetting).filter(UserSetting.user_id == current_user.id).first()

    # Load recent conversation history for follow-up context
    prior = (
        db.query(ChatHistory)
        .filter(ChatHistory.user_id == current_user.id, ChatHistory.session_id == payload.session_id)
        .order_by(ChatHistory.id.desc())
        .limit(6)
        .all()
    )
    history = [{"role": m.role, "message": m.message} for m in reversed(prior)]

    # Save user question
    db.add(ChatHistory(
        user_id=current_user.id,
        session_id=payload.session_id,
        role="user",
        message=question,
        document_ids=payload.document_ids,
    ))
    db.commit()

    retrieved = retrieve_relevant_chunks(
        db=db,
        user_id=current_user.id,
        question=question,
        document_ids=payload.document_ids or None,
        top_k=5,
        user_settings=us,
    )

    if not payload.stream:
        result = generate_grounded_answer(
            question=question,
            retrieved=retrieved,
            history=history,
            user_settings=us,
        )
        db.add(ChatHistory(
            user_id=current_user.id,
            session_id=payload.session_id,
            role="assistant",
            message=result["answer"],
            sources=result["sources"],
            document_ids=payload.document_ids,
        ))
        db.commit()
        return result

    # Streaming SSE mode
    async def event_stream():
        if not retrieved or retrieved[0]["score"] < 0.08:
            msg = (
                "The uploaded material does not contain sufficient information to answer this question. "
                "Please upload relevant documents or select a matching study material."
            )
            db.add(ChatHistory(
                user_id=current_user.id,
                session_id=payload.session_id,
                role="assistant",
                message=msg,
                sources=[],
                document_ids=payload.document_ids,
            ))
            db.commit()
            yield f"data: {json.dumps({'token': msg})}\n\n"
            yield f"data: {json.dumps({'done': True, 'sources': [], 'grounded': False})}\n\n"
            return

        relevant_sources = [r for r in retrieved if r["score"] >= 0.08][:4]
        ai = AIProviderService(us)
        info = ai.active_provider_info()

        if info["effective_provider"] == "local_fallback":
            res = generate_grounded_answer(question, retrieved, history, us)
            full_text = res["answer"]
            for word in full_text.split(" "):
                yield f"data: {json.dumps({'token': word + ' '})}\n\n"
        else:
            sys_inst, prompt = build_rag_prompt(question, retrieved, history)
            chunks_collected = []
            async for tok in ai.stream_answer(prompt, sys_inst):
                chunks_collected.append(tok)
                yield f"data: {json.dumps({'token': tok})}\n\n"
            full_text = "".join(chunks_collected).strip()
            if not full_text:
                res = generate_grounded_answer(question, retrieved, history, us)
                full_text = res["answer"]
                yield f"data: {json.dumps({'token': full_text})}\n\n"

        db.add(ChatHistory(
            user_id=current_user.id,
            session_id=payload.session_id,
            role="assistant",
            message=full_text,
            sources=relevant_sources,
            document_ids=payload.document_ids,
        ))
        db.commit()
        yield f"data: {json.dumps({'done': True, 'sources': relevant_sources, 'grounded': True})}\n\n"

    return StreamingResponse(event_stream(), media_type="text/event-stream")
