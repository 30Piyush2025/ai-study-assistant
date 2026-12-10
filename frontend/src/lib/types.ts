export interface User {
  id: string;
  name: string;
  email: string;
  role: string;
  avatar_url?: string;
}

export interface DashboardData {
  user: User;
  kpis: {
    total_study_hours: number;
    completed_topics: number;
    pending_topics: number;
    total_topics: number;
    overall_progress_percentage: number;
    upcoming_exam_date: string | null;
    upcoming_exam_title: string | null;
    days_until_exam: number | null;
    avg_quiz_score: number;
    total_quizzes_taken: number;
    total_documents: number;
    total_notes: number;
    total_flashcards: number;
  };
  today_schedule: ScheduleItem[];
  recent_documents: UploadedDocument[];
  recent_notes: GeneratedNoteSummary[];
  quiz_performance: Array<{
    id: number;
    quiz_id: number;
    score: number;
    total_questions: number;
    percentage: number;
    created_at: string;
  }>;
  weekly_activity: Array<{
    date: string;
    day: string;
    hours: number;
    sessions: number;
  }>;
  recent_sessions?: Array<{
    id: number;
    subject_name: string;
    topic_title: string;
    duration_minutes: number;
    session_date: string;
    activity_type: string;
  }>;
}

export interface Topic {
  id: number;
  title: string;
  subtopics: string[];
  difficulty: "easy" | "medium" | "hard";
  estimated_hours: number;
  is_completed: boolean;
  completed_at?: string | null;
}

export interface Unit {
  id: number;
  title: string;
  unit_number: number;
  topics: Topic[];
}

export interface Subject {
  id: number;
  name: string;
  color: string;
  units: Unit[];
}

export interface Syllabus {
  id: number;
  title: string;
  source_type: string;
  exam_date: string;
  daily_hours: number;
  subjects: Subject[];
  created_at: string;
}

export interface ScheduleItem {
  id: number;
  syllabus_id?: number;
  topic_id?: number | null;
  scheduled_date?: string;
  start_time: string;
  duration_hours: number;
  break_minutes?: number;
  session_type: "study" | "revision" | "mock_test" | string;
  title: string;
  subject_name: string;
  difficulty: string;
  status: "pending" | "completed" | "missed" | string;
  notes?: string;
  topic_completed?: boolean;
}

export interface UploadedDocument {
  id: number;
  title: string;
  filename?: string;
  storage_key?: string;
  source_type: "pdf" | "scanned_pdf" | "text" | "youtube" | string;
  source_url?: string;
  subject: string;
  page_count: number;
  word_count: number;
  ocr_used: boolean;
  status: string;
  metadata?: Record<string, unknown>;
  chunk_count?: number;
  extracted_text?: string;
  created_at: string;
}

export type NoteStyle =
  | "style_dotted_technical"
  | "style_bujo_mindmap"
  | "style_lined_visual"
  | "style_cream_sketchnote";

export interface NoteSection {
  page_number?: number;
  total_pages?: number;
  heading: string;
  timestamp_badge?: string;
  subtitle_or_weightage?: string;
  core_concept?: string;
  summary: string;
  key_points: string[];
  margin_note?: string;
  definition?: string;
  example?: string;
  comparison_table?: { headers?: string[]; rows?: string[][] } | null;
  callout_tip?: string;
}

export interface StructuredNoteContent {
  title: string;
  subject: string;
  note_mode: string;
  note_style?: NoteStyle | string;
  custom_instructions?: string;
  detail_level: string;
  total_pages?: number;
  language: string;
  keywords: string[];
  sections: NoteSection[];
  formulas: Array<{ name: string; formula: string }>;
  diagrams: Array<{ title: string; caption: string; nodes: string[]; mermaid?: string }>;
  flowchart?: { title: string; nodes: Array<{ id: string; label: string }>; mermaid?: string } | null;
  mindmap?: { center: string; branches: Array<{ branch: string; leaves: string[] }>; mermaid?: string } | null;
  exam_questions: Array<{ question: string; hint: string }>;
  quick_recap?: string;
}

export interface GeneratedNoteSummary {
  id: number;
  document_id?: number | null;
  title: string;
  subject: string;
  note_mode: "diagram_theory" | "theory_only" | "diagram_only" | string;
  note_style?: NoteStyle | string;
  custom_instructions?: string;
  detail_level?: string;
  page_count?: number;
  language: string;
  paper_style: "ruled" | "plain" | "grid" | string;
  ink_color: "blue" | "black" | string;
  options?: Record<string, boolean | string | null | undefined>;
  structured_content?: StructuredNoteContent;
  has_pdf?: boolean;
  created_at: string;
  updated_at?: string;
}

export interface ChatSource {
  chunk_id: number;
  document_id: number;
  document_title: string;
  source_type: string;
  page_number?: number | null;
  timestamp_str?: string | null;
  content: string;
  score: number;
}

export interface ChatMessage {
  id?: number;
  role: "user" | "assistant";
  message: string;
  sources: ChatSource[];
  grounded?: boolean;
  created_at?: string;
}

export interface QuizQuestion {
  id: number;
  question_type: "mcq" | "true_false" | "fill_blank" | string;
  question_text: string;
  options: string[];
  topic_tag: string;
}

export interface Quiz {
  id: number;
  title: string;
  subject: string;
  unit: string;
  topic: string;
  difficulty: string;
  question_type: string;
  timer_minutes: number;
  created_at: string;
  questions: QuizQuestion[];
  attempts: Array<{
    id: number;
    score: number;
    total_questions: number;
    percentage: number;
    time_taken_seconds: number;
    topic_breakdown: Record<string, { correct: number; total: number; percentage: number }>;
    results_detail?: QuizSubmitResult["results_detail"];
    created_at: string;
  }>;
}

export interface QuizSubmitResult {
  attempt_id: number;
  quiz_id: number;
  score: number;
  total_questions: number;
  percentage: number;
  time_taken_seconds: number;
  topic_breakdown: Record<string, { correct: number; total: number; percentage: number }>;
  results_detail: Array<{
    question_id: number;
    question_text: string;
    question_type: string;
    options?: string[];
    submitted_answer: string;
    correct_answer: string;
    is_correct: boolean;
    explanation: string;
    topic_tag: string;
  }>;
}

export interface Flashcard {
  id: number;
  document_id?: number | null;
  subject: string;
  topic: string;
  difficulty?: "easy" | "medium" | "hard" | string;
  importance_tag?: string;
  front: string;
  back: string;
  status: "new" | "known" | "need_revision";
  review_count: number;
  ease_factor?: number;
  interval_days?: number;
  repetitions?: number;
  next_review_at?: string | null;
  is_due?: boolean;
  created_at: string;
}

export interface ProgressData {
  summary: {
    completed_topics: number;
    pending_topics: number;
    total_topics: number;
    overall_completion_pct: number;
    total_study_hours: number;
    total_study_minutes: number;
    avg_quiz_score: number;
    revision_completion_pct: number;
    revision_completed: number;
    revision_total: number;
  };
  subject_progress: Array<{
    subject_id: number;
    subject: string;
    color: string;
    completed: number;
    pending: number;
    total: number;
    percentage: number;
  }>;
  weekly_activity: Array<{
    date: string;
    day: string;
    minutes: number;
    hours: number;
  }>;
  quiz_history: Array<{
    attempt_id: number;
    quiz_id: number;
    score: number;
    total_questions: number;
    percentage: number;
    date: string;
  }>;
  weak_topics: Array<{
    topic: string;
    average_score: number;
    attempts: number;
    recommendation: string;
  }>;
  recent_sessions: Array<{
    id: number;
    subject_name: string;
    topic_title: string;
    duration_minutes: number;
    session_date: string;
    activity_type: string;
  }>;
}

export interface UserSettingsData {
  ai_provider: "gemini" | "groq";
  gemini_model: string;
  groq_model: string;
  has_gemini_key: boolean;
  has_groq_key: boolean;
  daily_study_goal_hours: number;
  theme: "light" | "dark" | "system";
  preferred_note_language: "English" | "Hinglish";
  preferred_paper_style: "ruled" | "plain" | "grid";
  preferred_ink_color: "blue" | "black";
  provider_status: {
    configured_provider: string;
    effective_provider: string;
    gemini_configured: boolean;
    groq_configured: boolean;
    model: string;
  };
}

export interface PaperResultItem {
  title: string;
  year: string;
  paper_type: string;
  source_name: string;
  url: string;
  is_pdf_likely: boolean;
  description: string;
}

export interface PaperGroundingSource {
  title: string;
  url: string;
}

export interface RepeatedTopicItem {
  topic: string;
  frequency: string;
  weightage_hint: string;
}

export interface PaperSearchRecord {
  id: number;
  query: string;
  education_level: string;
  board_or_university: string;
  subject: string;
  years_requested: number;
  summary: string;
  papers: PaperResultItem[];
  grounding_sources: PaperGroundingSource[];
  web_search_queries: string[];
  repeated_topics: RepeatedTopicItem[];
  provider: string;
  created_at: string;
}

export interface PaperImportResult {
  imported: boolean;
  is_pdf: boolean;
  final_url: string;
  discovered_pdfs: Array<{ title: string; url: string }>;
  document: {
    id: number;
    title: string;
    source_type: string;
    subject: string;
    page_count: number;
    word_count: number;
  } | null;
}
