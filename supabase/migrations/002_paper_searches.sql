-- ============================================================================
-- AI Study Assistant — Exam Papers & PYQ Search History (UUID + RLS Isolated)
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.paper_searches (
    id BIGSERIAL PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    query VARCHAR(500) NOT NULL,
    education_level VARCHAR(120) NOT NULL DEFAULT '',
    board_or_university VARCHAR(160) NOT NULL DEFAULT '',
    subject VARCHAR(160) NOT NULL DEFAULT '',
    years_requested INTEGER NOT NULL DEFAULT 4,
    summary TEXT NOT NULL DEFAULT '',
    papers JSONB NOT NULL DEFAULT '[]'::jsonb,
    grounding_sources JSONB NOT NULL DEFAULT '[]'::jsonb,
    web_search_queries JSONB NOT NULL DEFAULT '[]'::jsonb,
    repeated_topics JSONB NOT NULL DEFAULT '[]'::jsonb,
    provider VARCHAR(40) NOT NULL DEFAULT 'gemini_google_search',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_paper_searches_user_created
    ON public.paper_searches(user_id, created_at DESC);

ALTER TABLE public.paper_searches ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "user_uuid_isolation" ON public.paper_searches;
CREATE POLICY "user_uuid_isolation" ON public.paper_searches
    FOR ALL
    USING (user_id = auth.uid())
    WITH CHECK (user_id = auth.uid());
