# Deployment Instructions

## Architecture Overview

- **Frontend**: Next.js 14 App Router deployed on **Vercel**
- **Backend**: FastAPI + SQLite (or managed PostgreSQL via `DATABASE_URL`) deployed on **Render** or **Hugging Face Spaces**

---

## 1. Backend Deployment (Render / Hugging Face Spaces)

1. Push the repository to GitHub.
2. On **Render**, create a new **Web Service** pointing to `backend/`:
   - **Build Command**: `pip install -r requirements.txt`
   - **Start Command**: `uvicorn app.main:app --host 0.0.0.0 --port $PORT`
   - Include `tesseract-ocr` via `aptfile` or Docker if deploying scanned PDF OCR in containers.
3. Configure Environment Variables:
   - `AI_PROVIDER=gemini`
   - `GEMINI_API_KEY=<your-gemini-key>`
   - `GROQ_API_KEY=<optional-groq-key>`
   - `JWT_SECRET_KEY=<strong-random-secret>`
   - `CORS_ORIGINS=https://your-vercel-app.vercel.app`
   - `DATABASE_URL=sqlite:///./storage/study_assistant.db` (attach a persistent disk on `/app/storage` in Render so SQLite and PDFs persist across redeploys).

---

## 2. Frontend Deployment (Vercel)

1. Import the GitHub repository into **Vercel** and set **Root Directory** to `frontend`.
2. Add Environment Variable:
   - `NEXT_PUBLIC_API_URL=https://your-backend-service.onrender.com`
3. Deploy — Vercel automatically runs `npm run build` and serves the Next.js production app.
