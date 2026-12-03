# Testing & Verification Guide

## 1. Automated Backend Suite (`pytest`)

Run the full integration, security, and isolation test suite from `backend/`:

```bash
pytest -v tests/test_api_complete.py
```

### Covered Test Cases
1. **Health & Strict 401 Auth Guard** (`test_01_health_and_strict_401_guard`): Verifies `/api/health` and ensures unauthenticated requests return `401 Unauthorized` when `ALLOW_DEMO_GUEST=false`.
2. **Normal PDF + Scanned OCR PDF + Per-UUID Storage** (`test_02_upload_normal_pdf_and_ocr_scanned_pdf`): Verifies PDF parsing, automatic Tesseract OCR, chunk indexing, and `<user_uuid>/uploads/` storage key isolation.
3. **YouTube Transcript Ingestion & Errors** (`test_03_youtube_transcript_and_invalid_url_error`)
4. **Syllabus Timeline & Missed Topic Rescheduling** (`test_04_syllabus_timeline_and_reschedule_missed_topics`)
5. **Handwritten Notes Modes & PDF Vector Diagram Parity** (`test_05_handwritten_notes_all_modes_and_pdf_diagram_parity`)
6. **RAG Grounded Q&A & Out-of-Scope Refusal** (`test_06_rag_qa_in_scope_and_out_of_scope`)
7. **Summarizer, Quiz, SM-2 Flashcards & Progress** (`test_07_summarizer_quiz_flashcards_and_progress_persistence`)
8. **Encrypted Custom API Keys & Settings** (`test_08_auth_and_encrypted_settings_update`): Confirms custom Gemini/Groq keys are stored encrypted (`enc::` / `enc_v1::`) in the database and never stored in plaintext.
9. **Streaming SSE RAG & Notes Regeneration** (`test_09_streaming_rag_and_notes_edit_regenerate`)
10. **Cross-Tenant UUID Isolation** (`test_10_cross_tenant_uuid_isolation`): Registers two distinct users (Alice & Bob) with separate UUIDs and verifies Bob cannot list, read, download, RAG-query, or delete Alice's documents or notes.
11. **Multi-Subject Planner, Rest Days & Session CRUD** (`test_11_multi_subject_planner_rest_days_and_session_crud`)

---

## 2. Automated Frontend Suite (Vitest, ESLint, TypeScript, Build)

Run from `frontend/`:

```bash
npm run lint
npm run typecheck
npm test
npm run build
```

All checks also run automatically on every push via `.github/workflows/ci.yml`.
