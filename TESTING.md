# Testing & Verification Guide

## Automated Backend Suite (`pytest`)

Run the full API and pipeline integration test suite from `backend/`:

```bash
pytest -v tests/test_api_complete.py
```

### Covered Mandatory Test Cases

1. **Normal PDF Upload** (`test_02_upload_normal_pdf_and_ocr_scanned_pdf`): Uploads a multi-page vector PDF, verifies page count, extracted text, and RAG chunk indexing.
2. **Scanned PDF with OCR** (`test_02_upload_normal_pdf_and_ocr_scanned_pdf`): Generates an image-only PDF with zero selectable text layer, uploads it, verifies automatic Tesseract OCR activation (`ocr_used=True`) and readable text extraction.
3. **YouTube Transcript Ingestion & Error Handling** (`test_03_youtube_transcript_and_invalid_url_error`): Verifies invalid URL rejection (`422`) and timestamped transcript segmentation (`youtube_service`).
4. **Syllabus Timeline Generation** (`test_04_syllabus_timeline_and_reschedule_missed_topics`): Parses `Subject -> Unit -> Topic -> Difficulty`, verifies deterministic Python date math and 15–20% revision/mock test day allocation.
5. **Missed Topic Rescheduling** (`test_04_syllabus_timeline_and_reschedule_missed_topics`): Marks a past session as `missed`, invokes `/api/schedule/reschedule`, and verifies redistribution to valid upcoming dates.
6. **Handwritten Notes All 3 Modes + Hinglish + Paper Styles** (`test_05_handwritten_notes_all_modes_and_pdf_export`): Tests `diagram_theory`, `theory_only`, `diagram_only`, `English`/`Hinglish`, `ruled`/`grid`/`plain`, and `blue`/`black` ink.
7. **Handwritten Notes PDF Export** (`test_05_handwritten_notes_all_modes_and_pdf_export`): Verifies `/api/notes/{id}/pdf` produces valid multi-page `%PDF` documents with embedded handwriting fonts.
8. **RAG In-Scope Q&A** (`test_06_rag_qa_in_scope_and_out_of_scope`): Asks a question grounded in an uploaded PDF and verifies source document & page citations.
9. **RAG Out-of-Scope Refusal** (`test_06_rag_qa_in_scope_and_out_of_scope`): Asks an unrelated question and verifies explicit refusal (`"does not contain sufficient information"`) without fabrication.
10. **Summarizer & PDF Export** (`test_07_summarizer_quiz_flashcards_and_progress_persistence`): Generates structured summaries and validates PDF export.
11. **Quiz Generation & Attempt Grading** (`test_07_summarizer_quiz_flashcards_and_progress_persistence`): Generates mixed-type questions, submits answers, and verifies scoring, explanations, topic breakdown, and SQLite persistence.
12. **Flashcards Generation & Mastery Status** (`test_07_summarizer_quiz_flashcards_and_progress_persistence`): Generates flashcards and updates `known`/`need_revision` states.
13. **Progress & Dashboard Persistence** (`test_07_summarizer_quiz_flashcards_and_progress_persistence`): Logs study sessions and verifies `/api/progress` and `/api/dashboard` reflect persisted SQLite data.
14. **Missing API Keys Graceful Degradation & Settings/Auth** (`test_01_health_and_missing_api_keys_graceful`, `test_08_auth_and_settings_update`): Confirms clean fallback mode when keys are absent, settings updates, and JWT registration/login.

## Frontend Verification

```bash
cd frontend
npm run build
```

Verify all 10 routes compile without TypeScript or ESLint errors and responsive layouts function across desktop (`1280px`) and mobile (`375px`) viewports.
