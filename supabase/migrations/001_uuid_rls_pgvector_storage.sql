-- ============================================================================
-- AI Study Assistant — Supabase Per-User UUID Isolation, RLS, pgvector & Storage
-- Run this migration in your Supabase SQL Editor (or via psql / Supabase CLI).
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";
CREATE EXTENSION IF NOT EXISTS "vector";

-- ----------------------------------------------------------------------------
-- 1. Core Users & Preferences (UUID Primary Key synced with auth.users.id)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(120) NOT NULL,
    email VARCHAR(255) NOT NULL UNIQUE,
    password_hash VARCHAR(255) NOT NULL,
    role VARCHAR(32) NOT NULL DEFAULT 'student',
    avatar_url VARCHAR(500) NOT NULL DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.user_settings (
    id BIGSERIAL PRIMARY KEY,
    user_id UUID NOT NULL UNIQUE REFERENCES public.users(id) ON DELETE CASCADE,
    ai_provider VARCHAR(32) NOT NULL DEFAULT 'gemini',
    gemini_model VARCHAR(80) NOT NULL DEFAULT 'gemini-3.5-flash-lite',
    groq_model VARCHAR(80) NOT NULL DEFAULT 'llama-3.3-70b-versatile',
    custom_gemini_key TEXT NOT NULL DEFAULT '',
    custom_groq_key TEXT NOT NULL DEFAULT '',
    daily_study_goal_hours DOUBLE PRECISION NOT NULL DEFAULT 3.0,
    theme VARCHAR(20) NOT NULL DEFAULT 'dark',
    preferred_note_language VARCHAR(32) NOT NULL DEFAULT 'English',
    preferred_paper_style VARCHAR(32) NOT NULL DEFAULT 'ruled',
    preferred_ink_color VARCHAR(32) NOT NULL DEFAULT 'blue',
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ----------------------------------------------------------------------------
-- 2. Study Planner Hierarchy (user_id UUID directly on EVERY table for RLS)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.syllabus (
    id BIGSERIAL PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    title VARCHAR(255) NOT NULL,
    raw_text TEXT NOT NULL DEFAULT '',
    source_type VARCHAR(32) NOT NULL DEFAULT 'text',
    exam_date DATE NOT NULL,
    daily_hours DOUBLE PRECISION NOT NULL DEFAULT 3.0,
    structured_data JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_syllabus_user_id ON public.syllabus(user_id);

CREATE TABLE IF NOT EXISTS public.subjects (
    id BIGSERIAL PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    syllabus_id BIGINT REFERENCES public.syllabus(id) ON DELETE CASCADE,
    name VARCHAR(200) NOT NULL,
    code VARCHAR(64) NOT NULL DEFAULT '',
    color VARCHAR(32) NOT NULL DEFAULT '#6366f1',
    exam_date DATE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_subjects_user_id ON public.subjects(user_id);

CREATE TABLE IF NOT EXISTS public.units (
    id BIGSERIAL PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    subject_id BIGINT NOT NULL REFERENCES public.subjects(id) ON DELETE CASCADE,
    title VARCHAR(255) NOT NULL,
    unit_number INTEGER NOT NULL DEFAULT 1,
    weightage DOUBLE PRECISION NOT NULL DEFAULT 1.0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_units_user_id ON public.units(user_id);

CREATE TABLE IF NOT EXISTS public.topics (
    id BIGSERIAL PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    unit_id BIGINT NOT NULL REFERENCES public.units(id) ON DELETE CASCADE,
    title VARCHAR(255) NOT NULL,
    subtopics JSONB NOT NULL DEFAULT '[]'::jsonb,
    difficulty VARCHAR(20) NOT NULL DEFAULT 'medium',
    estimated_hours DOUBLE PRECISION NOT NULL DEFAULT 1.5,
    is_completed BOOLEAN NOT NULL DEFAULT FALSE,
    completed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_topics_user_id ON public.topics(user_id);

CREATE TABLE IF NOT EXISTS public.study_schedules (
    id BIGSERIAL PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    syllabus_id BIGINT NOT NULL REFERENCES public.syllabus(id) ON DELETE CASCADE,
    topic_id BIGINT REFERENCES public.topics(id) ON DELETE SET NULL,
    scheduled_date DATE NOT NULL,
    start_time VARCHAR(16) NOT NULL DEFAULT '09:00',
    duration_hours DOUBLE PRECISION NOT NULL DEFAULT 1.5,
    break_minutes INTEGER NOT NULL DEFAULT 15,
    session_type VARCHAR(32) NOT NULL DEFAULT 'study',
    title VARCHAR(255) NOT NULL,
    subject_name VARCHAR(200) NOT NULL DEFAULT 'General',
    difficulty VARCHAR(20) NOT NULL DEFAULT 'medium',
    status VARCHAR(20) NOT NULL DEFAULT 'pending',
    notes TEXT NOT NULL DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_study_schedules_user_date ON public.study_schedules(user_id, scheduled_date);

CREATE TABLE IF NOT EXISTS public.study_sessions (
    id BIGSERIAL PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    subject_name VARCHAR(200) NOT NULL DEFAULT 'General',
    topic_title VARCHAR(255) NOT NULL DEFAULT '',
    duration_minutes INTEGER NOT NULL,
    session_date DATE NOT NULL DEFAULT CURRENT_DATE,
    activity_type VARCHAR(40) NOT NULL DEFAULT 'study',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_study_sessions_user_date ON public.study_sessions(user_id, session_date);

-- ----------------------------------------------------------------------------
-- 3. Documents, pgvector RAG Chunks & Handwritten Notes
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.uploaded_documents (
    id BIGSERIAL PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    title VARCHAR(255) NOT NULL,
    filename VARCHAR(255) NOT NULL DEFAULT '',
    file_path VARCHAR(500) NOT NULL DEFAULT '',
    storage_key VARCHAR(500) NOT NULL DEFAULT '',
    source_type VARCHAR(32) NOT NULL,
    source_url VARCHAR(500) NOT NULL DEFAULT '',
    subject VARCHAR(200) NOT NULL DEFAULT 'General',
    page_count INTEGER NOT NULL DEFAULT 1,
    word_count INTEGER NOT NULL DEFAULT 0,
    ocr_used BOOLEAN NOT NULL DEFAULT FALSE,
    status VARCHAR(32) NOT NULL DEFAULT 'ready',
    extracted_text TEXT NOT NULL DEFAULT '',
    doc_metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_uploaded_documents_user_id ON public.uploaded_documents(user_id);

CREATE TABLE IF NOT EXISTS public.document_chunks (
    id BIGSERIAL PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    document_id BIGINT NOT NULL REFERENCES public.uploaded_documents(id) ON DELETE CASCADE,
    chunk_index INTEGER NOT NULL,
    content TEXT NOT NULL,
    page_number INTEGER,
    timestamp_str VARCHAR(32),
    topic_label VARCHAR(200) NOT NULL DEFAULT '',
    embedding JSONB,
    embedding_vec vector(768),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_document_chunks_user_doc ON public.document_chunks(user_id, document_id);
CREATE INDEX IF NOT EXISTS idx_document_chunks_hnsw ON public.document_chunks USING hnsw (embedding_vec vector_cosine_ops);

CREATE TABLE IF NOT EXISTS public.generated_notes (
    id BIGSERIAL PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    document_id BIGINT REFERENCES public.uploaded_documents(id) ON DELETE SET NULL,
    title VARCHAR(255) NOT NULL,
    subject VARCHAR(200) NOT NULL DEFAULT 'General',
    note_mode VARCHAR(32) NOT NULL DEFAULT 'diagram_theory',
    detail_level VARCHAR(32) NOT NULL DEFAULT 'detailed',
    language VARCHAR(32) NOT NULL DEFAULT 'English',
    paper_style VARCHAR(32) NOT NULL DEFAULT 'ruled',
    ink_color VARCHAR(32) NOT NULL DEFAULT 'blue',
    options JSONB NOT NULL DEFAULT '{}'::jsonb,
    structured_content JSONB NOT NULL DEFAULT '{}'::jsonb,
    pdf_path VARCHAR(500) NOT NULL DEFAULT '',
    storage_key VARCHAR(500) NOT NULL DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_generated_notes_user_id ON public.generated_notes(user_id);

-- ----------------------------------------------------------------------------
-- 4. RAG Chat, Quizzes, Flashcards (SM-2) & Topic Progress
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.chat_history (
    id BIGSERIAL PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    session_id VARCHAR(64) NOT NULL DEFAULT 'default',
    role VARCHAR(20) NOT NULL,
    message TEXT NOT NULL,
    sources JSONB NOT NULL DEFAULT '[]'::jsonb,
    document_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_chat_history_user_session ON public.chat_history(user_id, session_id);

CREATE TABLE IF NOT EXISTS public.quizzes (
    id BIGSERIAL PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    document_id BIGINT REFERENCES public.uploaded_documents(id) ON DELETE SET NULL,
    title VARCHAR(255) NOT NULL,
    subject VARCHAR(200) NOT NULL DEFAULT 'General',
    unit VARCHAR(200) NOT NULL DEFAULT '',
    topic VARCHAR(200) NOT NULL DEFAULT '',
    difficulty VARCHAR(20) NOT NULL DEFAULT 'medium',
    question_type VARCHAR(32) NOT NULL DEFAULT 'mixed',
    timer_minutes INTEGER NOT NULL DEFAULT 15,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_quizzes_user_id ON public.quizzes(user_id);

CREATE TABLE IF NOT EXISTS public.quiz_questions (
    id BIGSERIAL PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    quiz_id BIGINT NOT NULL REFERENCES public.quizzes(id) ON DELETE CASCADE,
    question_type VARCHAR(32) NOT NULL,
    question_text TEXT NOT NULL,
    options JSONB NOT NULL DEFAULT '[]'::jsonb,
    correct_answer VARCHAR(500) NOT NULL,
    explanation TEXT NOT NULL DEFAULT '',
    topic_tag VARCHAR(200) NOT NULL DEFAULT 'General'
);
CREATE INDEX IF NOT EXISTS idx_quiz_questions_user_quiz ON public.quiz_questions(user_id, quiz_id);

CREATE TABLE IF NOT EXISTS public.quiz_attempts (
    id BIGSERIAL PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    quiz_id BIGINT NOT NULL REFERENCES public.quizzes(id) ON DELETE CASCADE,
    answers JSONB NOT NULL DEFAULT '{}'::jsonb,
    results_detail JSONB NOT NULL DEFAULT '[]'::jsonb,
    score INTEGER NOT NULL DEFAULT 0,
    total_questions INTEGER NOT NULL DEFAULT 0,
    percentage DOUBLE PRECISION NOT NULL DEFAULT 0.0,
    time_taken_seconds INTEGER NOT NULL DEFAULT 0,
    topic_breakdown JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_quiz_attempts_user_quiz ON public.quiz_attempts(user_id, quiz_id);

CREATE TABLE IF NOT EXISTS public.flashcards (
    id BIGSERIAL PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    document_id BIGINT REFERENCES public.uploaded_documents(id) ON DELETE SET NULL,
    subject VARCHAR(200) NOT NULL DEFAULT 'General',
    topic VARCHAR(200) NOT NULL DEFAULT 'General',
    front TEXT NOT NULL,
    back TEXT NOT NULL,
    status VARCHAR(32) NOT NULL DEFAULT 'new',
    review_count INTEGER NOT NULL DEFAULT 0,
    ease_factor DOUBLE PRECISION NOT NULL DEFAULT 2.5,
    interval_days INTEGER NOT NULL DEFAULT 0,
    repetitions INTEGER NOT NULL DEFAULT 0,
    next_review_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_flashcards_user_review ON public.flashcards(user_id, next_review_at);

CREATE TABLE IF NOT EXISTS public.topic_progress (
    id BIGSERIAL PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    topic_id BIGINT NOT NULL REFERENCES public.topics(id) ON DELETE CASCADE,
    subject_name VARCHAR(200) NOT NULL DEFAULT 'General',
    topic_name VARCHAR(255) NOT NULL,
    mastery_score DOUBLE PRECISION NOT NULL DEFAULT 0.0,
    study_minutes INTEGER NOT NULL DEFAULT 0,
    is_completed BOOLEAN NOT NULL DEFAULT FALSE,
    needs_revision BOOLEAN NOT NULL DEFAULT FALSE,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_topic_progress_user_id ON public.topic_progress(user_id);

-- ----------------------------------------------------------------------------
-- 5. PostgreSQL Row-Level Security (RLS) — Per-User UUID Isolation
-- ----------------------------------------------------------------------------
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "users_self_isolation" ON public.users;
CREATE POLICY "users_self_isolation" ON public.users
    FOR ALL
    USING (id = auth.uid())
    WITH CHECK (id = auth.uid());

DO $$
DECLARE
    tbl TEXT;
BEGIN
    FOREACH tbl IN ARRAY ARRAY[
        'user_settings',
        'syllabus',
        'subjects',
        'units',
        'topics',
        'study_schedules',
        'study_sessions',
        'uploaded_documents',
        'document_chunks',
        'generated_notes',
        'chat_history',
        'quizzes',
        'quiz_questions',
        'quiz_attempts',
        'flashcards',
        'topic_progress'
    ]
    LOOP
        EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY;', tbl);
        EXECUTE format('DROP POLICY IF EXISTS "user_uuid_isolation" ON public.%I;', tbl);
        EXECUTE format(
            'CREATE POLICY "user_uuid_isolation" ON public.%I FOR ALL USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());',
            tbl
        );
    END LOOP;
END $$;

-- ----------------------------------------------------------------------------
-- 6. Scoped pgvector Similarity Search RPC (Pre-filtered by user_id UUID)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.match_document_chunks(
    query_embedding vector(768),
    p_user_id UUID,
    p_doc_ids BIGINT[] DEFAULT NULL,
    match_count INTEGER DEFAULT 5
)
RETURNS TABLE (
    chunk_id BIGINT,
    document_id BIGINT,
    document_title VARCHAR,
    source_type VARCHAR,
    page_number INTEGER,
    timestamp_str VARCHAR,
    content TEXT,
    similarity DOUBLE PRECISION
)
LANGUAGE sql
STABLE
SECURITY INVOKER
AS $$
    SELECT
        dc.id AS chunk_id,
        ud.id AS document_id,
        ud.title AS document_title,
        ud.source_type AS source_type,
        dc.page_number,
        dc.timestamp_str,
        dc.content,
        1 - (dc.embedding_vec <=> query_embedding) AS similarity
    FROM public.document_chunks dc
    INNER JOIN public.uploaded_documents ud ON ud.id = dc.document_id
    WHERE dc.user_id = p_user_id
      AND ud.user_id = p_user_id
      AND dc.embedding_vec IS NOT NULL
      AND (p_doc_ids IS NULL OR array_length(p_doc_ids, 1) IS NULL OR ud.id = ANY(p_doc_ids))
    ORDER BY dc.embedding_vec <=> query_embedding
    LIMIT GREATEST(match_count, 1);
$$;

-- ----------------------------------------------------------------------------
-- 7. Supabase Storage Bucket (`study-vault`) & Per-UUID Folder Isolation
-- ----------------------------------------------------------------------------
INSERT INTO storage.buckets (id, name, public)
VALUES ('study-vault', 'study-vault', FALSE)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "study_vault_user_uuid_read" ON storage.objects;
CREATE POLICY "study_vault_user_uuid_read" ON storage.objects
    FOR SELECT
    USING (
        bucket_id = 'study-vault'
        AND (storage.foldername(name))[1] = auth.uid()::text
    );

DROP POLICY IF EXISTS "study_vault_user_uuid_insert" ON storage.objects;
CREATE POLICY "study_vault_user_uuid_insert" ON storage.objects
    FOR INSERT
    WITH CHECK (
        bucket_id = 'study-vault'
        AND (storage.foldername(name))[1] = auth.uid()::text
    );

DROP POLICY IF EXISTS "study_vault_user_uuid_update" ON storage.objects;
CREATE POLICY "study_vault_user_uuid_update" ON storage.objects
    FOR UPDATE
    USING (
        bucket_id = 'study-vault'
        AND (storage.foldername(name))[1] = auth.uid()::text
    );

DROP POLICY IF EXISTS "study_vault_user_uuid_delete" ON storage.objects;
CREATE POLICY "study_vault_user_uuid_delete" ON storage.objects
    FOR DELETE
    USING (
        bucket_id = 'study-vault'
        AND (storage.foldername(name))[1] = auth.uid()::text
    );
