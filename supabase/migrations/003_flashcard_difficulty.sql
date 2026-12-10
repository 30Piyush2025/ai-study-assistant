-- Additive migration: Flashcard Easy/Medium/Hard difficulty mode + importance_tag
ALTER TABLE public.flashcards
    ADD COLUMN IF NOT EXISTS difficulty VARCHAR(20) NOT NULL DEFAULT 'medium';

ALTER TABLE public.flashcards
    ADD COLUMN IF NOT EXISTS importance_tag VARCHAR(80) NOT NULL DEFAULT '';
