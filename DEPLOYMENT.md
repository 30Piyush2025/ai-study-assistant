# Deployment Instructions (₹0 Free-Tier Production Stack)

## Architecture Overview

- **Frontend**: Next.js 14 App Router deployed on **Vercel** (Hobby Free Tier)
- **Backend**: FastAPI (Docker with `tesseract-ocr`) deployed on **Render** (Free Web Service via [`render.yaml`](render.yaml) & [`backend/Dockerfile`](backend/Dockerfile))
- **Database, Auth, Vectors & Storage**: **Supabase** Free Tier (PostgreSQL + RLS + `pgvector` + private `study-vault` bucket)

---

## 1. Supabase Provisioning (Free Tier — No Credit Card)

1. Create a free Supabase project and open **SQL Editor**.
2. Execute [`supabase/migrations/001_uuid_rls_pgvector_storage.sql`](supabase/migrations/001_uuid_rls_pgvector_storage.sql).
3. Verify the `study-vault` private storage bucket and RLS policies exist under **Storage -> Policies**.
4. Gather from **Project Settings -> API & Database**:
   - `DATABASE_URL` (Transaction/Session pooler URI: `postgresql+psycopg://postgres.<project-ref>:<password>@aws-0-<region>.pooler.supabase.com:6543/postgres`)
   - `SUPABASE_URL`
   - `SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY`
   - `SUPABASE_JWT_SECRET`

---

## 2. Backend Deployment (Render Free Docker Web Service)

1. Import `30Piyush2025/ai-study-assistant` on **Render** as a **Blueprint** (`render.yaml`) or **Docker Web Service** (`Dockerfile Path: ./backend/Dockerfile`, `Docker Context: ./backend`).
   - `backend/Dockerfile` automatically installs `tesseract-ocr` and copies the handwriting fonts (`backend/fonts/`).
   - `database.py` automatically disables `psycopg3` prepared statements (`prepare_threshold=None` + `NullPool` on `:6543/`) for Supabase Transaction Pooler compatibility.
2. Configure Secret Environment Variables in Render:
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
   - `GEMINI_API_KEY=<your-free-gemini-key>`
   - `GROQ_API_KEY=<optional-free-groq-key>`
   - `CORS_ORIGINS=https://your-vercel-app.vercel.app`
   - `CORS_ORIGIN_REGEX=https://.*\.vercel\.app`
3. Verify `https://<your-render-service>.onrender.com/api/health` returns `"database_backend": "supabase_postgres"` and `"supabase_storage_enabled": true`.

---

## 3. Frontend Deployment (Vercel Hobby Free Tier)

1. Import `30Piyush2025/ai-study-assistant` into **Vercel** and set **Root Directory** to `frontend`.
2. Add Environment Variable:
   - `NEXT_PUBLIC_API_URL=https://<your-render-service>.onrender.com`
   - *(Keep `NEXT_PUBLIC_ENABLE_DEMO_LOGIN` unset or `false` so `/login` only shows real Sign Up / Log In.)*
3. Deploy — Vercel runs `npm run build` automatically.
