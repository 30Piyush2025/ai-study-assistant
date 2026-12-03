# AI Study Assistant

A full-stack, multi-tenant AI-powered educational SaaS platform built with **Next.js 14 (TypeScript + Tailwind CSS + Framer Motion + Recharts)**, **FastAPI + SQLAlchemy**, and **Supabase (PostgreSQL + Row-Level Security + `pgvector` + Storage)**.

## Key Features

- **Per-User UUID Isolation (Supabase + Local Fallback)**: Every student gets a cryptographic UUID (`auth.uid()`), enforced across all 17 PostgreSQL tables via **Row-Level Security (RLS)**, scoped `pgvector` RPC (`match_document_chunks`), and private per-UUID object storage (`study-vault/<user_uuid>/uploads/` and `generated_pdfs/`).
- **Strict Security**: `401 Unauthorized` enforcement by default (optional `ALLOW_DEMO_GUEST=true` for local dev), Fernet-encrypted custom Gemini/Groq API keys, and strong JWT secret validation in production.
- **Dashboard**: Real-time KPIs, study hours, topic progress, upcoming exam countdown, today's schedule, weekly study chart, and quick tool launchers.
- **Multi-Subject Syllabus to Automatic Study Timeline**: Upload syllabus PDF, paste text, or build multiple subjects & units manually with weekly rest-day preferences. Reserves the final ~18% of days for revision & mock tests, avoids cross-syllabus slot collisions, and auto-reschedules missed study, revision, or mock sessions.
- **Multiple Source Input & Searchable Library**: Single/multi PDF upload, automatic Tesseract OCR for scanned PDFs, pasted study text, and YouTube lecture transcripts with `list_transcripts` auto-generated/translated caption fallbacks, plus search, subject filters, and pagination.
- **AI Handwritten Notes Generator (SVG + Vector PDF Parity)**: Converts study materials into realistic notebook-style revision notes (`Diagram + Theory`, `Theory Only`, `Diagram Only`; `English` / `Hinglish`; `Ruled` / `Plain` / `Grid` paper; `Blue` / `Black` ink) with **pure SVG flowcharts & radial mind maps**, inline editing (including formulas & exam questions), and multi-page ReportLab vector PDF export.
- **Document Question Answering (RAG)**: Hybrid `pgvector` / dense (`batchEmbedContents` with Gemini `text-embedding-004`) + TF-IDF retrieval, streaming SSE answers, inline page/timestamp citations, and strict out-of-scope refusal.
- **AI Summarizer & Quiz Generator**: 8 summary modes + PDF export; customizable timed quizzes with auto-submit, explanations, topic breakdown, and attempt review.
- **SM-2 Spaced Repetition Flashcards**: Interactive 3D flip cards with `Due` filtering and SuperMemo-2 (`Again`, `Hard`, `Good`, `Easy`) interval scheduling.
- **Progress Tracker & Live Pomodoro Timer**: Recharts analytics, built-in 25m/5m Pomodoro timer, study session CRUD, and weak-topic revision recommendations.

---

## Project Structure

```text
ai_study_assistant/
├── .github/workflows/ci.yml
├── supabase/migrations/001_uuid_rls_pgvector_storage.sql
├── docs/uuid_database_architecture_report.md
├── backend/
│   ├── app/
│   │   ├── main.py
│   │   ├── config.py
│   │   ├── database.py
│   │   ├── models.py
│   │   ├── schemas.py
│   │   ├── security.py
│   │   ├── routers/
│   │   └── services/
│   ├── fonts/
│   ├── storage/
│   ├── tests/
│   ├── requirements.txt
│   └── .env.example
├── frontend/
│   ├── src/
│   │   ├── app/
│   │   ├── components/
│   │   └── lib/
│   ├── public/fonts/
│   ├── package.json
│   ├── vitest.config.ts
│   └── .env.example
├── README.md
├── TESTING.md
└── DEPLOYMENT.md
```

---

## Quick Start

### 1. Supabase Setup (Production / Cloud Mode)
1. Create a project on [Supabase](https://supabase.com).
2. Open **SQL Editor** and run `supabase/migrations/001_uuid_rls_pgvector_storage.sql` (this enables `pgvector`, creates all 17 UUID-isolated tables, RLS policies, `match_document_chunks` RPC, and the private `study-vault` storage bucket).
3. Copy `DATABASE_URL`, `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, and `SUPABASE_JWT_SECRET` into `backend/.env`.
*(If left blank in development, the backend automatically uses local SQLite + local per-UUID vault folders.)*

### 2. Backend (FastAPI)

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload
```

- Swagger API Docs: `http://localhost:8000/docs`

### 3. Frontend (Next.js)

```bash
cd frontend
cp .env.example .env.local
npm install
npm run dev
```

- Web App: `http://localhost:3000`
