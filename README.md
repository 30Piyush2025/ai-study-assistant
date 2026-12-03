# AI Study Assistant

A full-stack AI-powered educational SaaS platform built with **Next.js (TypeScript + Tailwind CSS + Framer Motion + Recharts)** and **FastAPI + SQLAlchemy + SQLite**, featuring:

- **Dashboard**: Real-time SQLite-backed KPIs, study hours, topic progress, upcoming exam countdown, today's schedule, weekly study activity chart, and quick tool launchers.
- **Syllabus to Automatic Study Timeline**: Upload syllabus PDF, paste syllabus text, or enter subjects/units manually. Extracts `Subject -> Unit -> Topic -> Subtopic -> Difficulty`, allocates more hours to difficult topics, reserves the final ~18% of days for revision & mock tests using deterministic Python date math, supports manual editing, and auto-reschedules missed topics.
- **Multiple Source Input**: Single/multi PDF upload, automatic Tesseract OCR for scanned PDFs with page preservation, pasted study text, and YouTube lecture transcript extraction with timestamps.
- **AI Handwritten Notes Generator**: Converts study materials into realistic notebook-style revision notes (`Diagram + Theory`, `Theory Only`, `Diagram Only`; `Short` / `Detailed`; `English` / `Hinglish`; `Ruled` / `Plain` / `Grid` paper; `Blue` / `Black` pen ink; highlighted keywords, formulas, examples, hand-drawn flowcharts, mind maps, exam questions) with live preview, inline editing, regeneration, and multi-page ReportLab PDF export with embedded handwriting fonts (`Caveat`, `Patrick Hand`).
- **Document Question Answering (RAG)**: Chunked & indexed study materials with hybrid dense (Gemini `text-embedding-004`) + TF-IDF retrieval, streaming answers, conversation context, inline document/page/timestamp citations, and strict out-of-scope refusal.
- **AI Summarizer**: 8 targeted formats (Short, Detailed, Chapter-wise, Unit-wise, Important Definitions, Key Concepts, Formula Sheet, Last-Minute Revision Sheet) with PDF export.
- **Quiz Generator**: Customizable MCQs, True/False, Short Answer, and Fill-in-the-Blanks with countdown timer, automatic grading, explanations, topic breakdown, and persisted history.
- **Flashcards**: Interactive 3D flip cards with shuffle, topic filtering, and `Known` / `Need Revision` tracking.
- **Progress Tracker**: Recharts analytics, study session logging, subject-wise completion, and weak-topic revision recommendations.

---

## Project Structure

```text
ai_study_assistant/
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
│   └── .env.example
├── README.md
├── TESTING.md
├── DEPLOYMENT.md
└── .env.example
```

---

## Local Setup Instructions

### 1. Backend (FastAPI + SQLite)

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
# Optional: set GEMINI_API_KEY or GROQ_API_KEY in .env (or configure in the UI Settings page)
uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload
```

- Swagger API Docs: `http://localhost:8000/docs`
- Ensure `tesseract-ocr` is installed on the host OS for scanned PDF OCR (`sudo apt-get install tesseract-ocr`).

### 2. Frontend (Next.js)

```bash
cd frontend
cp .env.example .env.local
npm install
npm run dev
```

- Web App: `http://localhost:3000`
