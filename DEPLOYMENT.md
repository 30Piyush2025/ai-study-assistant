# Deployment Instructions

## Architecture Overview

- **Frontend**: Next.js 14 App Router deployed on **Vercel**
- **Backend**: FastAPI deployed on **Render** or **Hugging Face Spaces**
- **Database, Auth, Vectors & Storage**: **Supabase** (PostgreSQL + RLS + `pgvector` + private `study-vault` bucket)

---

## 1. Supabase Provisioning

1. Create a Supabase project and open **SQL Editor**.
2. Execute [`supabase/migrations/001_uuid_rls_pgvector_storage.sql`](supabase/migrations/001_uuid_rls_pgvector_storage.sql).
3. Verify the `study-vault` private storage bucket and RLS policies are created under **Storage -> Policies**.
4. Gather from **Project Settings -> API & Database**:
   - `DATABASE_URL` (Session/Transaction pooler URI: `postgresql+psycopg://postgres.<ref>:<password>@aws-0-<region>.pooler.supabase.com:6543/postgres`)
   - `SUPABASE_URL`
   - `SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY`
   - `SUPABASE_JWT_SECRET`

---

## 2. Backend Deployment (Render / Hugging Face Spaces)

1. Import `30Piyush2025/ai-study-assistant` on **Render** as a **Web Service** with **Root Directory** `backend`.
   - **Build Command**: `pip install -r requirements.txt`
   - **Start Command**: `uvicorn app.main:app --host 0.0.0.0 --port $PORT`
   - Include `tesseract-ocr` via Docker/aptfile if using scanned PDF OCR in production.
2. Configure Environment Variables:
   - `ENVIRONMENT=production`
   - `ALLOW_DEMO_GUEST=false`
   - `JWT_SECRET_KEY=<strong-random-64-char-secret>`
   - `ENCRYPTION_KEY=<strong-random-fernet-seed>`
   - `DATABASE_URL=<supabase-postgres-connection-string>`
   - `SUPABASE_URL=<https://your-project.supabase.co>`
   - `SUPABASE_ANON_KEY=<anon-key>`
   - `SUPABASE_SERVICE_ROLE_KEY=<service-role-key>`
   - `SUPABASE_JWT_SECRET=<jwt-secret>`
   - `SUPABASE_STORAGE_BUCKET=study-vault`
   - `GEMINI_API_KEY=<optional-server-gemini-key>`
   - `GROQ_API_KEY=<optional-server-groq-key>`
   - `CORS_ORIGINS=https://your-vercel-app.vercel.app`

---

## 3. Frontend Deployment (Vercel)

1. Import `30Piyush2025/ai-study-assistant` into **Vercel** and set **Root Directory** to `frontend`.
2. Add Environment Variable:
   - `NEXT_PUBLIC_API_URL=https://your-backend-service.onrender.com`
3. Deploy — Vercel runs `npm run build` automatically.
