"""FastAPI entrypoint for AI Study Assistant backend."""

import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config import get_settings
from app.database import SessionLocal, init_db
from app.routers import (
    auth,
    chat,
    dashboard,
    documents,
    flashcards,
    notes,
    papers,
    progress,
    quiz,
    schedule,
    settings as settings_router,
    summarizer,
    syllabus,
)
from app.security import get_or_create_default_user
from app.services.ai_provider import AIProviderService

settings = get_settings()

logging.basicConfig(
    level=getattr(logging, settings.LOG_LEVEL.upper(), logging.INFO),
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
)


@asynccontextmanager
async def lifespan(_app: FastAPI):
    init_db()
    if not settings.is_production:
        db = SessionLocal()
        try:
            get_or_create_default_user(db)
        finally:
            db.close()
    yield


app = FastAPI(
    title="AI Study Assistant API",
    version=settings.APP_VERSION,
    description="Modular FastAPI backend for Syllabus Planning, OCR/PDF/YouTube RAG, Handwritten Notes PDF Generation, Quizzes, Flashcards, and Progress Analytics.",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_origin_regex=settings.CORS_ORIGIN_REGEX.strip() or None,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

for router in (
    auth.router,
    dashboard.router,
    syllabus.router,
    schedule.router,
    documents.router,
    notes.router,
    chat.router,
    summarizer.router,
    quiz.router,
    flashcards.router,
    papers.router,
    progress.router,
    settings_router.router,
):
    app.include_router(router)


@app.get("/", tags=["Health"])
def root_info():
    return {
        "status": "ok",
        "service": settings.APP_NAME,
        "version": settings.APP_VERSION,
        "health": "/api/health",
        "docs": "/docs",
    }


@app.get("/api/health", tags=["Health"])
def health_check():
    ai_info = AIProviderService().active_provider_info()
    return {
        "status": "healthy",
        "service": settings.APP_NAME,
        "version": settings.APP_VERSION,
        "environment": settings.ENVIRONMENT,
        "database_backend": "supabase_postgres" if settings.is_postgres else "sqlite",
        "supabase_storage_enabled": settings.is_supabase_configured,
        "ai_provider": ai_info,
    }
