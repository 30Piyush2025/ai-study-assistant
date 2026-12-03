# AI Study Assistant — Per-User UUID Database & Storage Isolation Report

## 1. Current State & Gaps in `CODE/ai_study_assistant`

Based on inspecting the current backend (`backend/app/database.py`, `models.py`, `security.py`, `documents.py`, `notes.py`, `rag_service.py`):

1. **Single Shared SQLite File with Integer IDs**:
   - All users share one local file (`storage/study_assistant.db`), and `User.id` is an auto-increment integer (`1, 2, 3...`).
   - All 16 user-linked tables (`user_settings`, `subjects`, `syllabus`, `units`, `topics`, `study_schedules`, `study_sessions`, `uploaded_documents`, `document_chunks`, `generated_notes`, `chat_history`, `quizzes`, `quiz_questions`, `quiz_attempts`, `flashcards`, `topic_progress`) rely purely on application-level `WHERE user_id = current_user.id` filters.
2. **Unauthenticated Default User Fallback**:
   - `security.py` (`get_current_user`) currently returns `get_or_create_default_user(db)` when no `Authorization: Bearer` header is sent.
3. **Local Disk Files & In-Memory RAG**:
   - Uploaded PDFs (`storage/uploads/`) and generated Handwritten Notes / Summary PDFs (`storage/generated_pdfs/`) live on local container disk (ephemeral on Render/serverless hosts) without per-user folder isolation.
   - `rag_service.py` loads all `DocumentChunk` rows from SQLite into Python memory on every query and stores embeddings as JSON arrays.

---

## 2. Database Options Researched for Per-UUID Isolation

To guarantee that **every user's data, RAG embeddings, and PDFs are strictly isolated under their own UUID**, three modern database architectures were evaluated:

| Criterion | Option A: **Supabase** (Postgres + RLS + `pgvector` + Storage + Auth) | Option B: **Turso / libSQL** (Physical Database-per-UUID) | Option C: **Neon** (Serverless Postgres: Project or Schema-per-UUID) |
| :--- | :--- | :--- | :--- |
| **Isolation Model** | **Logical + Kernel-Enforced**: Every row has `user_uuid UUID`, enforced by PostgreSQL **Row-Level Security (RLS)** (`user_uuid = auth.uid()`). Optional schema-per-UUID, though RLS is standard. | **True Physical Database-per-User**: Every user gets a separate libSQL database named by UUID (e.g., `study-<uuid>`), plus 1 global registry DB. | **Project-per-Tenant** (separate Postgres DB per user via Neon API) or **Schema-per-Tenant** (`SET search_path`). |
| **Native Vector Search (RAG)** | Yes — **`pgvector`** (HNSW / IVFFlat indexes, cosine `<=>` operator, scoped `match_documents` RPC). | Yes — **Native `F32_BLOB` + FreshDiskANN (`libsql_vector_idx`)** with `vector_top_k()` inside each user's DB. | Yes — **`pgvector`** (HNSW / IVFFlat) on all plans. |
| **Auth & UUID Issuance** | **Built-in Supabase Auth** issues cryptographic `auth.users.id` (UUID v4) + JWTs automatically. | Bring your own Auth (FastAPI JWT) + central registry DB mapping `email -> user_uuid, db_url`. | Bring your own Auth + Neon API provisioning. |
| **PDF / File Storage** | **Built-in Supabase Storage** with per-UUID bucket prefixes (`<user_uuid>/uploads/...`, `<user_uuid>/notes/...`) + Storage RLS. | **Not included** — requires external S3 / Cloudflare R2 / Supabase Storage for PDFs. | **Not included** — requires external S3 / Cloudflare R2. |
| **Free Tier Limits** | 2 projects, **500 MB DB**, 50,000 MAUs, **1 GB file storage**, 5 GB egress. *Caveat: pauses after 1 week of inactivity.* | **100 databases**, **5 GB total storage**, 500M reads/mo, 10M writes/mo. | 100 projects, 100 CU-hours/project/mo, 1 GB/project, scales to zero after 5 min idle (~1–2s cold start). |
| **Paid Tier Scaling** | **Pro: $25/mo** (8 GB DB, 100,000 MAUs, 100 GB storage, 250 GB egress, no auto-pause). | **Developer: ~$4.99/mo** (Unlimited DBs, 9 GB); **Scaler: ~$24.92/mo** (Unlimited DBs, 24 GB). | **Launch: Usage-based** ($0.106/CU-hr, $0.35/GB-mo, up to 16 CU, 500 GB transfer). |
| **Migration Effort from Current Code** | Medium (SQLite -> Postgres + Alembic + Supabase SDK/AsyncPG). Eliminates separate storage/auth infra. | Low-Medium SQL compatibility (SQLite -> libSQL), **High** connection-routing complexity (dynamic per-UUID client/LRU pool + separate S3/R2 storage). | Medium (SQLite -> Postgres + dynamic schema/project router + separate S3/R2 storage). |

---

## 3. Recommended Architecture

### Primary Recommendation: **Supabase (All-in-One UUID-Isolated SaaS Stack)**
For **AI Study Assistant** (Next.js on Vercel + FastAPI on Render), **Supabase** is the strongest production choice because it solves **all four layers** (Auth UUID, Database isolation, `pgvector` RAG, and PDF Storage) in one platform without managing separate S3 buckets or dynamic database connection pools.

### Alternative (If Strict Physical "1 File = 1 User DB" is Mandatory): **Turso (libSQL) + Cloudflare R2**
If you specifically want **every student to have their own separate physical database instance named after their UUID** (so deleting a user is literally `DELETE DATABASE study-<uuid>`, and zero cross-user data exists in the same DB file), choose **Turso** paired with **Cloudflare R2** (10 GB free object storage, zero egress fees) for PDFs.

---

## 4. Detailed Implementation Blueprint (How & What We Will Build)

### Track A: Supabase Architecture (Recommended)

#### Step 1: Identity & UUID Schema Migration
1. Replace integer `User.id` with **`UUID` (`uuid.uuid4`)** across `models.py` (`id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)`).
2. Add **`user_id UUID NOT NULL`** (indexed, `ON DELETE CASCADE`) directly on **every** tenant-owned table (`user_settings`, `subjects`, `syllabus`, `units`, `topics`, `study_schedules`, `study_sessions`, `uploaded_documents`, `document_chunks`, `generated_notes`, `chat_history`, `quizzes`, `quiz_questions`, `quiz_attempts`, `flashcards`, `topic_progress`) so RLS policies do not need multi-table joins.
3. Enforce strict auth in `security.py`: remove the silent default-user fallback in production (`ALLOW_DEMO_GUEST=false`), require valid Supabase JWT / FastAPI JWT (`sub` = `user_uuid`), and encrypt `custom_gemini_key` / `custom_groq_key` using Fernet before DB storage.

#### Step 2: Database-Level Isolation via PostgreSQL RLS
Enable Row-Level Security on every table so even a buggy query cannot read or mutate another user's rows:

```sql
ALTER TABLE uploaded_documents ENABLE ROW LEVEL SECURITY;

CREATE POLICY "user_uuid_isolation" ON uploaded_documents
  FOR ALL
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());
```

For FastAPI requests using SQLAlchemy (`psycopg` / `asyncpg`):
- Either forward the user's Supabase JWT via `supabase-py` / PostgREST, **or** inside a transaction-scoped FastAPI DB dependency run:
  ```sql
  SELECT set_config('request.jwt.claim.sub', :user_uuid, true);
  ```
  (Using `is_local = true` ensures transaction-level scoping so connection pooling never leaks `user_uuid` across concurrent requests.)

#### Step 3: `pgvector` RAG Upgrade (Per-UUID Scoped Search)
1. Change `document_chunks.embedding` from `JSON` to `vector(768)` (for Gemini `text-embedding-004`) with an HNSW index.
2. Create a scoped Postgres RPC `match_document_chunks(query_embedding vector(768), p_user_id uuid, p_doc_ids bigint[], match_count int)` that filters `WHERE user_id = p_user_id` **before** ranking top-K chunks, avoiding global-index leakage or post-filter starvation.
3. Update `ai_provider.py` to use Gemini `batchEmbedContents` so all chunks (not just `[:60]`) are embedded in batches.

#### Step 4: Per-UUID PDF & File Storage Isolation
1. Create a private Supabase Storage bucket `study-vault`.
2. Store every file under a strict UUID prefix:
   - Uploaded PDFs: `<user_uuid>/uploads/<doc_id>_<filename>.pdf`
   - Generated Handwritten Notes & Summary PDFs: `<user_uuid>/generated_pdfs/<note_id>.pdf`
3. Enforce Storage RLS (`(storage.foldername(name))[1] = auth.uid()::text`) and serve downloads via short-lived signed URLs.

---

### Track B: Turso (libSQL) Physical Database-per-UUID Blueprint (If Chosen)

If you prefer **one physical database per user UUID**:
1. **Central Registry DB (`study_registry`)**: Stores `user_uuid (TEXT PK)`, `email`, `password_hash`, `turso_db_name` (`user_<uuid_hex>`), `turso_db_url`, `created_at`.
2. **Dynamic Provisioning on Signup (`/api/auth/register`)**:
   - Generate `user_uuid = str(uuid.uuid4())`.
   - Call Turso Platform API (`POST /v1/organizations/{org}/databases`) to create database `user-<uuid>` (or locally create `storage/tenants/<uuid>.db` in local/dev mode).
   - Run schema migrations (`init_tenant_schema`) on that new DB, including `F32_BLOB(768)` + `libsql_vector_idx` on `document_chunks`.
3. **FastAPI Tenant DB Router (`get_tenant_db`)**:
   - Decode `user_uuid` from JWT -> look up `turso_db_url` -> fetch/create connection in an LRU-cached pool (or local embedded replica `storage/tenants/<uuid>.db`) -> yield session -> close cleanly.
4. **Object Storage**: Pair with **Cloudflare R2** under `<user_uuid>/uploads/` and `<user_uuid>/generated_pdfs/`.
5. **Account Deletion / Export**: Exporting a user's entire data or deleting their account is a single DB dump or `DELETE /databases/user-<uuid>`.

---

## 5. Phased Execution Plan

1. **Phase 1 — Decision & Provisioning**: Choose **Supabase** (All-in-One RLS + `pgvector` + Storage) or **Turso + R2** (Physical DB-per-UUID), set up project credentials & `.env`.
2. **Phase 2 — Schema & Auth UUID Refactor**: Migrate `User.id` and all foreign keys to `UUID`, add Alembic migrations, remove unauthenticated default-user fallback, encrypt stored LLM API keys.
3. **Phase 3 — Tenant Isolation & Vector RAG**: Apply RLS policies + `pgvector` `match_document_chunks` RPC (or Turso per-UUID provisioning + `vector_top_k`), migrate chunking/embedding to batch mode.
4. **Phase 4 — Per-UUID Storage & Data Migration**: Move `uploads/` and `generated_pdfs/` from local disk to `<user_uuid>/...` object storage with signed download URLs, and write a migration script for existing SQLite data.
5. **Phase 5 — Verification**: Add cross-tenant isolation tests (User A's JWT cannot read/query/download User B's documents, notes, chat, quizzes, or PDFs) and run full `pytest` + frontend E2E tests.
