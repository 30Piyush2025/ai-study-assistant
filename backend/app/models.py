"""SQLAlchemy ORM models for all 17 entities in AI Study Assistant with UUID tenant isolation."""

import uuid
from datetime import datetime, date, timezone
from sqlalchemy import (
    Boolean,
    Column,
    Date,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    JSON,
    String,
    Text,
    Uuid,
)
from sqlalchemy.orm import relationship

from app.database import Base


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


def _new_uuid() -> str:
    return str(uuid.uuid4())


class User(Base):
    __tablename__ = "users"

    id = Column(Uuid(as_uuid=False), primary_key=True, default=_new_uuid, index=True)
    name = Column(String(120), nullable=False)
    email = Column(String(255), unique=True, index=True, nullable=False)
    password_hash = Column(String(255), nullable=False)
    role = Column(String(32), default="student", nullable=False)
    avatar_url = Column(String(500), default="")
    created_at = Column(DateTime(timezone=True), default=_utcnow, nullable=False)
    updated_at = Column(DateTime(timezone=True), default=_utcnow, onupdate=_utcnow, nullable=False)

    settings = relationship("UserSetting", back_populates="user", uselist=False, cascade="all, delete-orphan")
    subjects = relationship("Subject", back_populates="user", cascade="all, delete-orphan")
    syllabi = relationship("Syllabus", back_populates="user", cascade="all, delete-orphan")
    schedules = relationship("StudySchedule", back_populates="user", cascade="all, delete-orphan")
    study_sessions = relationship("StudySession", back_populates="user", cascade="all, delete-orphan")
    documents = relationship("UploadedDocument", back_populates="user", cascade="all, delete-orphan")
    notes = relationship("GeneratedNote", back_populates="user", cascade="all, delete-orphan")
    chat_messages = relationship("ChatHistory", back_populates="user", cascade="all, delete-orphan")
    quizzes = relationship("Quiz", back_populates="user", cascade="all, delete-orphan")
    quiz_attempts = relationship("QuizAttempt", back_populates="user", cascade="all, delete-orphan")
    flashcards = relationship("Flashcard", back_populates="user", cascade="all, delete-orphan")
    topic_progress = relationship("TopicProgress", back_populates="user", cascade="all, delete-orphan")
    paper_searches = relationship("PaperSearch", back_populates="user", cascade="all, delete-orphan")


class UserSetting(Base):
    __tablename__ = "user_settings"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Uuid(as_uuid=False), ForeignKey("users.id", ondelete="CASCADE"), unique=True, nullable=False)
    ai_provider = Column(String(32), default="gemini", nullable=False)
    gemini_model = Column(String(80), default="gemini-3.5-flash-lite", nullable=False)
    groq_model = Column(String(80), default="llama-3.3-70b-versatile", nullable=False)
    custom_gemini_key = Column(Text, default="", nullable=False)
    custom_groq_key = Column(Text, default="", nullable=False)
    daily_study_goal_hours = Column(Float, default=3.0, nullable=False)
    theme = Column(String(20), default="dark", nullable=False)
    preferred_note_language = Column(String(32), default="English", nullable=False)
    preferred_paper_style = Column(String(32), default="ruled", nullable=False)
    preferred_ink_color = Column(String(32), default="blue", nullable=False)
    updated_at = Column(DateTime(timezone=True), default=_utcnow, onupdate=_utcnow, nullable=False)

    user = relationship("User", back_populates="settings")


class Subject(Base):
    __tablename__ = "subjects"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Uuid(as_uuid=False), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    syllabus_id = Column(Integer, ForeignKey("syllabus.id", ondelete="CASCADE"), nullable=True, index=True)
    name = Column(String(200), nullable=False)
    code = Column(String(64), default="")
    color = Column(String(32), default="#6366f1")
    exam_date = Column(Date, nullable=True)
    created_at = Column(DateTime(timezone=True), default=_utcnow, nullable=False)

    user = relationship("User", back_populates="subjects")
    syllabus = relationship("Syllabus", back_populates="subjects")
    units = relationship("Unit", back_populates="subject", cascade="all, delete-orphan")


class Syllabus(Base):
    __tablename__ = "syllabus"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Uuid(as_uuid=False), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    title = Column(String(255), nullable=False)
    raw_text = Column(Text, default="", nullable=False)
    source_type = Column(String(32), default="text", nullable=False)  # pdf | text | manual
    exam_date = Column(Date, nullable=False)
    daily_hours = Column(Float, default=3.0, nullable=False)
    structured_data = Column(JSON, default=dict, nullable=False)
    created_at = Column(DateTime(timezone=True), default=_utcnow, nullable=False)

    user = relationship("User", back_populates="syllabi")
    subjects = relationship("Subject", back_populates="syllabus", cascade="all, delete-orphan")
    schedules = relationship("StudySchedule", back_populates="syllabus", cascade="all, delete-orphan")


class Unit(Base):
    __tablename__ = "units"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Uuid(as_uuid=False), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    subject_id = Column(Integer, ForeignKey("subjects.id", ondelete="CASCADE"), nullable=False, index=True)
    title = Column(String(255), nullable=False)
    unit_number = Column(Integer, default=1, nullable=False)
    weightage = Column(Float, default=1.0, nullable=False)
    created_at = Column(DateTime(timezone=True), default=_utcnow, nullable=False)

    subject = relationship("Subject", back_populates="units")
    topics = relationship("Topic", back_populates="unit", cascade="all, delete-orphan")


class Topic(Base):
    __tablename__ = "topics"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Uuid(as_uuid=False), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    unit_id = Column(Integer, ForeignKey("units.id", ondelete="CASCADE"), nullable=False, index=True)
    title = Column(String(255), nullable=False)
    subtopics = Column(JSON, default=list, nullable=False)
    difficulty = Column(String(20), default="medium", nullable=False)  # easy | medium | hard
    estimated_hours = Column(Float, default=1.5, nullable=False)
    is_completed = Column(Boolean, default=False, nullable=False)
    completed_at = Column(DateTime(timezone=True), nullable=True)
    created_at = Column(DateTime(timezone=True), default=_utcnow, nullable=False)

    unit = relationship("Unit", back_populates="topics")
    schedule_items = relationship("StudySchedule", back_populates="topic", cascade="all, delete-orphan")
    progress_records = relationship("TopicProgress", back_populates="topic", cascade="all, delete-orphan")


class StudySchedule(Base):
    __tablename__ = "study_schedules"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Uuid(as_uuid=False), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    syllabus_id = Column(Integer, ForeignKey("syllabus.id", ondelete="CASCADE"), nullable=False, index=True)
    topic_id = Column(Integer, ForeignKey("topics.id", ondelete="SET NULL"), nullable=True, index=True)
    scheduled_date = Column(Date, nullable=False, index=True)
    start_time = Column(String(16), default="09:00", nullable=False)
    duration_hours = Column(Float, default=1.5, nullable=False)
    break_minutes = Column(Integer, default=15, nullable=False)
    session_type = Column(String(32), default="study", nullable=False)  # study | revision | mock_test
    title = Column(String(255), nullable=False)
    subject_name = Column(String(200), default="General", nullable=False)
    difficulty = Column(String(20), default="medium", nullable=False)
    status = Column(String(20), default="pending", nullable=False)  # pending | completed | missed
    notes = Column(Text, default="")
    created_at = Column(DateTime(timezone=True), default=_utcnow, nullable=False)

    user = relationship("User", back_populates="schedules")
    syllabus = relationship("Syllabus", back_populates="schedules")
    topic = relationship("Topic", back_populates="schedule_items")


class StudySession(Base):
    __tablename__ = "study_sessions"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Uuid(as_uuid=False), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    subject_name = Column(String(200), default="General", nullable=False)
    topic_title = Column(String(255), default="", nullable=False)
    duration_minutes = Column(Integer, nullable=False)
    session_date = Column(Date, default=date.today, nullable=False, index=True)
    activity_type = Column(String(40), default="study", nullable=False)  # study | revision | quiz | notes | pomodoro
    created_at = Column(DateTime(timezone=True), default=_utcnow, nullable=False)

    user = relationship("User", back_populates="study_sessions")


class UploadedDocument(Base):
    __tablename__ = "uploaded_documents"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Uuid(as_uuid=False), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    title = Column(String(255), nullable=False)
    filename = Column(String(255), default="")
    file_path = Column(String(500), default="")
    storage_key = Column(String(500), default="")
    source_type = Column(String(32), nullable=False)  # pdf | scanned_pdf | text | youtube
    source_url = Column(String(500), default="")
    subject = Column(String(200), default="General", nullable=False)
    page_count = Column(Integer, default=1, nullable=False)
    word_count = Column(Integer, default=0, nullable=False)
    ocr_used = Column(Boolean, default=False, nullable=False)
    status = Column(String(32), default="ready", nullable=False)  # processing | ready | error
    extracted_text = Column(Text, default="", nullable=False)
    doc_metadata = Column(JSON, default=dict, nullable=False)
    created_at = Column(DateTime(timezone=True), default=_utcnow, nullable=False)

    user = relationship("User", back_populates="documents")
    chunks = relationship("DocumentChunk", back_populates="document", cascade="all, delete-orphan")
    generated_notes = relationship("GeneratedNote", back_populates="document")


class DocumentChunk(Base):
    __tablename__ = "document_chunks"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Uuid(as_uuid=False), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    document_id = Column(Integer, ForeignKey("uploaded_documents.id", ondelete="CASCADE"), nullable=False, index=True)
    chunk_index = Column(Integer, nullable=False)
    content = Column(Text, nullable=False)
    page_number = Column(Integer, nullable=True)
    timestamp_str = Column(String(32), nullable=True)
    topic_label = Column(String(200), default="")
    embedding = Column(JSON, nullable=True)  # Stored dense vector (synced to pgvector embedding_vec on Postgres)
    created_at = Column(DateTime(timezone=True), default=_utcnow, nullable=False)

    document = relationship("UploadedDocument", back_populates="chunks")


class GeneratedNote(Base):
    __tablename__ = "generated_notes"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Uuid(as_uuid=False), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    document_id = Column(Integer, ForeignKey("uploaded_documents.id", ondelete="SET NULL"), nullable=True, index=True)
    title = Column(String(255), nullable=False)
    subject = Column(String(200), default="General", nullable=False)
    note_mode = Column(String(32), default="diagram_theory", nullable=False)  # diagram_theory | theory_only | diagram_only
    detail_level = Column(String(32), default="detailed", nullable=False)  # short | detailed
    language = Column(String(32), default="English", nullable=False)  # English | Hinglish
    paper_style = Column(String(32), default="ruled", nullable=False)  # ruled | plain | grid
    ink_color = Column(String(32), default="blue", nullable=False)  # blue | black
    options = Column(JSON, default=dict, nullable=False)
    structured_content = Column(JSON, default=dict, nullable=False)
    pdf_path = Column(String(500), default="")
    storage_key = Column(String(500), default="")
    created_at = Column(DateTime(timezone=True), default=_utcnow, nullable=False)
    updated_at = Column(DateTime(timezone=True), default=_utcnow, onupdate=_utcnow, nullable=False)

    user = relationship("User", back_populates="notes")
    document = relationship("UploadedDocument", back_populates="generated_notes")


class ChatHistory(Base):
    __tablename__ = "chat_history"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Uuid(as_uuid=False), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    session_id = Column(String(64), default="default", nullable=False, index=True)
    role = Column(String(20), nullable=False)  # user | assistant
    message = Column(Text, nullable=False)
    sources = Column(JSON, default=list, nullable=False)
    document_ids = Column(JSON, default=list, nullable=False)
    created_at = Column(DateTime(timezone=True), default=_utcnow, nullable=False)

    user = relationship("User", back_populates="chat_messages")


class Quiz(Base):
    __tablename__ = "quizzes"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Uuid(as_uuid=False), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    document_id = Column(Integer, ForeignKey("uploaded_documents.id", ondelete="SET NULL"), nullable=True)
    title = Column(String(255), nullable=False)
    subject = Column(String(200), default="General", nullable=False)
    unit = Column(String(200), default="")
    topic = Column(String(200), default="")
    difficulty = Column(String(20), default="medium", nullable=False)
    question_type = Column(String(32), default="mixed", nullable=False)
    timer_minutes = Column(Integer, default=15, nullable=False)
    created_at = Column(DateTime(timezone=True), default=_utcnow, nullable=False)

    user = relationship("User", back_populates="quizzes")
    questions = relationship("QuizQuestion", back_populates="quiz", cascade="all, delete-orphan")
    attempts = relationship("QuizAttempt", back_populates="quiz", cascade="all, delete-orphan")


class QuizQuestion(Base):
    __tablename__ = "quiz_questions"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Uuid(as_uuid=False), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    quiz_id = Column(Integer, ForeignKey("quizzes.id", ondelete="CASCADE"), nullable=False, index=True)
    question_type = Column(String(32), nullable=False)  # mcq | true_false | short_answer | fill_blank
    question_text = Column(Text, nullable=False)
    options = Column(JSON, default=list, nullable=False)
    correct_answer = Column(String(500), nullable=False)
    explanation = Column(Text, default="", nullable=False)
    topic_tag = Column(String(200), default="General", nullable=False)

    quiz = relationship("Quiz", back_populates="questions")


class QuizAttempt(Base):
    __tablename__ = "quiz_attempts"

    id = Column(Integer, primary_key=True, index=True)
    quiz_id = Column(Integer, ForeignKey("quizzes.id", ondelete="CASCADE"), nullable=False, index=True)
    user_id = Column(Uuid(as_uuid=False), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    answers = Column(JSON, default=dict, nullable=False)
    results_detail = Column(JSON, default=list, nullable=False)
    score = Column(Integer, default=0, nullable=False)
    total_questions = Column(Integer, default=0, nullable=False)
    percentage = Column(Float, default=0.0, nullable=False)
    time_taken_seconds = Column(Integer, default=0, nullable=False)
    topic_breakdown = Column(JSON, default=dict, nullable=False)
    created_at = Column(DateTime(timezone=True), default=_utcnow, nullable=False)

    quiz = relationship("Quiz", back_populates="attempts")
    user = relationship("User", back_populates="quiz_attempts")


class Flashcard(Base):
    __tablename__ = "flashcards"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Uuid(as_uuid=False), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    document_id = Column(Integer, ForeignKey("uploaded_documents.id", ondelete="SET NULL"), nullable=True)
    subject = Column(String(200), default="General", nullable=False)
    topic = Column(String(200), default="General", nullable=False)
    difficulty = Column(String(20), default="medium", nullable=False)  # easy | medium | hard
    importance_tag = Column(String(80), default="", nullable=False)
    front = Column(Text, nullable=False)
    back = Column(Text, nullable=False)
    status = Column(String(32), default="new", nullable=False)  # new | known | need_revision
    review_count = Column(Integer, default=0, nullable=False)
    ease_factor = Column(Float, default=2.5, nullable=False)
    interval_days = Column(Integer, default=0, nullable=False)
    repetitions = Column(Integer, default=0, nullable=False)
    next_review_at = Column(DateTime(timezone=True), nullable=True, index=True)
    created_at = Column(DateTime(timezone=True), default=_utcnow, nullable=False)

    user = relationship("User", back_populates="flashcards")


class TopicProgress(Base):
    __tablename__ = "topic_progress"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Uuid(as_uuid=False), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    topic_id = Column(Integer, ForeignKey("topics.id", ondelete="CASCADE"), nullable=False, index=True)
    subject_name = Column(String(200), default="General", nullable=False)
    topic_name = Column(String(255), nullable=False)
    mastery_score = Column(Float, default=0.0, nullable=False)
    study_minutes = Column(Integer, default=0, nullable=False)
    is_completed = Column(Boolean, default=False, nullable=False)
    needs_revision = Column(Boolean, default=False, nullable=False)
    updated_at = Column(DateTime(timezone=True), default=_utcnow, onupdate=_utcnow, nullable=False)

    user = relationship("User", back_populates="topic_progress")
    topic = relationship("Topic", back_populates="progress_records")


class PaperSearch(Base):
    __tablename__ = "paper_searches"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Uuid(as_uuid=False), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    query = Column(String(500), nullable=False)
    education_level = Column(String(120), default="", nullable=False)
    board_or_university = Column(String(160), default="", nullable=False)
    subject = Column(String(160), default="", nullable=False)
    years_requested = Column(Integer, default=4, nullable=False)
    summary = Column(Text, default="", nullable=False)
    papers = Column(JSON, default=list, nullable=False)
    grounding_sources = Column(JSON, default=list, nullable=False)
    web_search_queries = Column(JSON, default=list, nullable=False)
    repeated_topics = Column(JSON, default=list, nullable=False)
    provider = Column(String(40), default="gemini_google_search", nullable=False)
    created_at = Column(DateTime(timezone=True), default=_utcnow, nullable=False)

    user = relationship("User", back_populates="paper_searches")
