"""Pydantic schemas for request validation and structured API responses."""

from datetime import date, datetime
from typing import Any, Dict, List, Optional
from pydantic import BaseModel, Field


class RegisterRequest(BaseModel):
    name: str = Field(..., min_length=2, max_length=120)
    email: str = Field(..., min_length=4, max_length=255)
    password: str = Field(..., min_length=6, max_length=128)


class LoginRequest(BaseModel):
    email: str = Field(..., min_length=4, max_length=255)
    password: str = Field(..., min_length=1, max_length=128)


class UserResponse(BaseModel):
    id: str
    name: str
    email: str
    role: str
    avatar_url: str = ""
    created_at: datetime

    model_config = {"from_attributes": True}


class AuthResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserResponse


class SettingsUpdateRequest(BaseModel):
    ai_provider: Optional[str] = Field(None, pattern="^(gemini|groq)$")
    gemini_model: Optional[str] = Field(None, min_length=2, max_length=80)
    groq_model: Optional[str] = Field(None, min_length=2, max_length=80)
    custom_gemini_key: Optional[str] = Field(None, max_length=255)
    custom_groq_key: Optional[str] = Field(None, max_length=255)
    clear_gemini_key: bool = False
    clear_groq_key: bool = False
    daily_study_goal_hours: Optional[float] = Field(None, ge=0.5, le=16.0)
    theme: Optional[str] = Field(None, pattern="^(light|dark|system)$")
    preferred_note_language: Optional[str] = Field(None, pattern="^(English|Hinglish)$")
    preferred_paper_style: Optional[str] = Field(None, pattern="^(ruled|plain|grid)$")
    preferred_ink_color: Optional[str] = Field(None, pattern="^(blue|black)$")


class SettingsResponse(BaseModel):
    ai_provider: str
    gemini_model: str
    groq_model: str
    has_gemini_key: bool
    has_groq_key: bool
    daily_study_goal_hours: float
    theme: str
    preferred_note_language: str
    preferred_paper_style: str
    preferred_ink_color: str


class ManualTopicInput(BaseModel):
    title: str = Field(..., min_length=1, max_length=255)
    subtopics: List[str] = Field(default_factory=list)
    difficulty: str = Field("medium", pattern="^(easy|medium|hard)$")


class ManualUnitInput(BaseModel):
    title: str = Field(..., min_length=1, max_length=255)
    topics: List[ManualTopicInput] = Field(default_factory=list)


class ManualSubjectInput(BaseModel):
    name: str = Field(..., min_length=1, max_length=200)
    units: List[ManualUnitInput] = Field(default_factory=list)


class SyllabusCreateRequest(BaseModel):
    title: str = Field(..., min_length=2, max_length=255)
    raw_text: str = Field("", max_length=100000)
    exam_date: date
    daily_hours: float = Field(3.0, ge=0.5, le=16.0)
    start_date: Optional[date] = None
    default_difficulty: str = Field("medium", pattern="^(easy|medium|hard)$")
    subjects: Optional[List[ManualSubjectInput]] = None
    rest_weekdays: List[int] = Field(default_factory=list)  # 0=Mon .. 6=Sun


class ScheduleUpdateRequest(BaseModel):
    scheduled_date: Optional[date] = None
    start_time: Optional[str] = Field(None, max_length=16)
    duration_hours: Optional[float] = Field(None, ge=0.25, le=12.0)
    status: Optional[str] = Field(None, pattern="^(pending|completed|missed)$")
    title: Optional[str] = Field(None, min_length=1, max_length=255)
    notes: Optional[str] = Field(None, max_length=2000)


class RescheduleRequest(BaseModel):
    syllabus_id: Optional[int] = None
    from_date: Optional[date] = None


class TextMaterialRequest(BaseModel):
    title: str = Field(..., min_length=2, max_length=255)
    subject: str = Field("General", max_length=200)
    text: str = Field(..., min_length=20, max_length=200000)


class YouTubeMaterialRequest(BaseModel):
    url: str = Field(..., min_length=5, max_length=500)
    subject: str = Field("General", max_length=200)
    title: Optional[str] = Field(None, max_length=255)


class DocumentRenameRequest(BaseModel):
    title: str = Field(..., min_length=1, max_length=255)
    subject: Optional[str] = Field(None, max_length=200)


class NotesGenerateRequest(BaseModel):
    document_id: Optional[int] = None
    source_text: Optional[str] = Field(None, max_length=250000)
    title: Optional[str] = Field(None, max_length=255)
    subject: str = Field("General", max_length=200)
    note_mode: str = Field("diagram_theory", pattern="^(diagram_theory|theory_only|diagram_only)$")
    note_style: str = Field(
        "style_dotted_technical",
        pattern="^(style_dotted_technical|style_bujo_mindmap|style_lined_visual|style_cream_sketchnote|notebook|cornell|cheat_sheet|step_by_step|qa_flash)$",
    )
    detail_level: str = Field("detailed", pattern="^(short|detailed)$")
    target_pages: Optional[int] = Field(None, ge=3, le=30)
    language: str = Field("English", pattern="^(English|Hinglish)$")
    paper_style: str = Field("ruled", pattern="^(ruled|plain|grid)$")
    ink_color: str = Field("blue", pattern="^(blue|black)$")
    custom_instructions: Optional[str] = Field(None, max_length=500)
    highlight_keywords: bool = True
    include_formulas: bool = True
    include_examples: bool = True
    include_diagrams: bool = True
    include_flowcharts: bool = True
    include_mindmaps: bool = True
    include_exam_questions: bool = True


class NotesUpdateRequest(BaseModel):
    title: Optional[str] = Field(None, min_length=1, max_length=255)
    paper_style: Optional[str] = Field(None, pattern="^(ruled|plain|grid)$")
    ink_color: Optional[str] = Field(None, pattern="^(blue|black)$")
    structured_content: Optional[Dict[str, Any]] = None


class ChatAskRequest(BaseModel):
    question: str = Field(..., min_length=2, max_length=4000)
    document_ids: List[int] = Field(default_factory=list)
    session_id: str = Field("default", max_length=64)
    stream: bool = False


class SummarizeRequest(BaseModel):
    document_id: Optional[int] = None
    source_text: Optional[str] = Field(None, max_length=100000)
    title: Optional[str] = Field(None, max_length=255)
    mode: str = Field(
        "short",
        pattern="^(short|detailed|chapter_wise|unit_wise|definitions|key_concepts|formula_sheet|revision_sheet)$",
    )


class QuizGenerateRequest(BaseModel):
    document_id: Optional[int] = None
    source_text: Optional[str] = Field(None, max_length=100000)
    subject: str = Field("General", max_length=200)
    unit: str = Field("", max_length=200)
    topic: str = Field("", max_length=200)
    num_questions: int = Field(5, ge=1, le=25)
    difficulty: str = Field("medium", pattern="^(easy|medium|hard)$")
    question_type: str = Field("mixed", pattern="^(mixed|mcq|true_false|fill_blank)$")
    timer_minutes: int = Field(15, ge=1, le=180)


class QuizSubmitRequest(BaseModel):
    answers: Dict[str, str]
    time_taken_seconds: int = Field(0, ge=0, le=36000)


class FlashcardsGenerateRequest(BaseModel):
    document_id: Optional[int] = None
    source_text: Optional[str] = Field(None, max_length=100000)
    subject: str = Field("General", max_length=200)
    topic: str = Field("", max_length=200)
    count: int = Field(8, ge=1, le=30)
    difficulty: str = Field("medium", pattern="^(easy|medium|hard)$")


class FlashcardStatusRequest(BaseModel):
    status: Optional[str] = Field(None, pattern="^(new|known|need_revision)$")
    quality: Optional[int] = Field(None, ge=0, le=5)  # SM-2 quality 0-5 (0/2=Again, 3=Hard, 4=Good, 5=Easy)


class StudySessionLogRequest(BaseModel):
    subject_name: str = Field("General", max_length=200)
    topic_title: str = Field("", max_length=255)
    duration_minutes: int = Field(..., ge=1, le=720)
    session_date: Optional[date] = None
    activity_type: str = Field("study", pattern="^(study|revision|quiz|notes|pomodoro)$")


class StudySessionUpdateRequest(BaseModel):
    subject_name: Optional[str] = Field(None, max_length=200)
    topic_title: Optional[str] = Field(None, max_length=255)
    duration_minutes: Optional[int] = Field(None, ge=1, le=720)
    session_date: Optional[date] = None
    activity_type: Optional[str] = Field(None, pattern="^(study|revision|quiz|notes|pomodoro)$")


class PaperSearchRequest(BaseModel):
    query: str = Field(..., min_length=3, max_length=500)
    education_level: str = Field("", max_length=120)
    board_or_university: str = Field("", max_length=160)
    subject: str = Field("", max_length=160)
    years_requested: int = Field(4, ge=1, le=10)


class PaperImportRequest(BaseModel):
    url: str = Field(..., min_length=8, max_length=1500)
    title: str = Field("", max_length=255)
    subject: str = Field("General", max_length=200)


class PaperStudyPackRequest(BaseModel):
    search_id: int
    pack_type: str = Field("quiz", pattern="^(quiz|notes)$")
    num_questions: int = Field(5, ge=1, le=15)
    difficulty: str = Field("medium", pattern="^(easy|medium|hard)$")
    language: str = Field("English", pattern="^(English|Hinglish)$")
