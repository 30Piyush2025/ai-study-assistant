"""Comprehensive integration and unit tests covering all AI Study Assistant workflows & UUID isolation."""

import io
import os
import sys
import uuid
from datetime import date, timedelta
from pathlib import Path
from unittest.mock import patch

import pymupdf as fitz
import pytest
from fastapi.testclient import TestClient
from PIL import Image, ImageDraw, ImageFont
from reportlab.pdfgen import canvas as rl_canvas

# Ensure backend root is on sys.path
BACKEND_DIR = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(BACKEND_DIR))

# Use isolated test SQLite database with strict 401 auth enabled
TEST_DB = BACKEND_DIR / "storage" / "test_study_assistant.db"
if TEST_DB.exists():
    TEST_DB.unlink()
os.environ["DATABASE_URL"] = f"sqlite:///{TEST_DB}"
os.environ["ALLOW_DEMO_GUEST"] = "false"
os.environ["GEMINI_API_KEY"] = ""
os.environ["GROQ_API_KEY"] = ""

from app.main import app  # noqa: E402
from app.database import SessionLocal, init_db  # noqa: E402
from app.models import UserSetting  # noqa: E402
from app.security import decrypt_secret  # noqa: E402


@pytest.fixture(scope="module")
def client():
    init_db()
    with TestClient(app) as c:
        yield c
    if TEST_DB.exists():
        TEST_DB.unlink()


@pytest.fixture(scope="module")
def alice_headers(client: TestClient):
    reg = client.post(
        "/api/auth/register",
        json={"name": "Alice Student", "email": "alice@study.local", "password": "AlicePassword123!"},
    )
    assert reg.status_code == 201
    data = reg.json()
    # Verify cryptographic UUID v4 issued
    parsed_uuid = uuid.UUID(data["user"]["id"])
    assert parsed_uuid.version == 4
    return {"Authorization": f"Bearer {data['access_token']}", "user_id": data["user"]["id"]}


def _auth(headers: dict) -> dict:
    return {"Authorization": headers["Authorization"]}


def _make_normal_pdf_bytes() -> bytes:
    buf = io.BytesIO()
    c = rl_canvas.Canvas(buf)
    c.setFont("Helvetica-Bold", 14)
    c.drawString(72, 760, "Operating Systems: Process Scheduling & Deadlocks")
    c.setFont("Helvetica", 11)
    c.drawString(72, 730, "CPU scheduling determines which ready process runs next on the processor.")
    c.drawString(72, 710, "Round Robin scheduling assigns a fixed time quantum q to each process in a FIFO queue.")
    c.drawString(72, 690, "Turnaround Time = Completion Time - Arrival Time.")
    c.showPage()
    c.setFont("Helvetica-Bold", 14)
    c.drawString(72, 760, "Deadlock Conditions (Coffman Conditions)")
    c.setFont("Helvetica", 11)
    c.drawString(72, 730, "Four necessary conditions for deadlock: Mutual Exclusion, Hold and Wait, No Preemption, Circular Wait.")
    c.drawString(72, 710, "Banker's Algorithm is used for deadlock avoidance by checking safe resource allocation sequences.")
    c.save()
    return buf.getvalue()


def _make_scanned_pdf_bytes() -> bytes:
    """Create an image-only PDF (no selectable text layer) to verify Tesseract OCR pipeline."""
    img = Image.new("RGB", (1200, 500), color="white")
    draw = ImageDraw.Draw(img)
    try:
        font = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf", 36)
    except Exception:
        font = ImageFont.load_default()
    draw.text((60, 120), "THERMODYNAMICS FIRST LAW", fill="black", font=font)
    draw.text((60, 200), "Delta U equals Q minus W in closed systems.", fill="black", font=font)
    draw.text((60, 280), "Entropy always increases in irreversible processes.", fill="black", font=font)

    img_buf = io.BytesIO()
    img.save(img_buf, format="PNG")
    img_buf.seek(0)

    doc = fitz.open()
    page = doc.new_page(width=600, height=300)
    page.insert_image(fitz.Rect(0, 0, 600, 300), stream=img_buf.getvalue())
    pdf_bytes = doc.tobytes()
    doc.close()
    return pdf_bytes


def test_01_health_and_strict_401_guard(client: TestClient):
    root_resp = client.get("/")
    assert root_resp.status_code == 200
    assert root_resp.json()["status"] == "ok"

    resp = client.get("/api/health")
    assert resp.status_code == 200
    data = resp.json()
    assert data["status"] == "healthy"
    assert data["ai_provider"]["effective_provider"] == "local_fallback"

    # Strict 401 when unauthenticated
    unauth = client.get("/api/dashboard")
    assert unauth.status_code == 401


def test_02_upload_normal_pdf_and_ocr_scanned_pdf(client: TestClient, alice_headers: dict):
    hdr = _auth(alice_headers)
    normal_bytes = _make_normal_pdf_bytes()
    r1 = client.post(
        "/api/documents/upload",
        headers=hdr,
        data={"subject": "Operating Systems"},
        files={"files": ("os_scheduling.pdf", normal_bytes, "application/pdf")},
    )
    assert r1.status_code == 200
    doc1 = r1.json()["uploaded"][0]
    assert doc1["source_type"] == "pdf"
    assert doc1["page_count"] == 2
    assert doc1["ocr_used"] is False
    assert doc1["chunk_count"] >= 2
    assert doc1["storage_key"].startswith(f"{alice_headers['user_id']}/uploads/")

    scanned_bytes = _make_scanned_pdf_bytes()
    r2 = client.post(
        "/api/documents/upload",
        headers=hdr,
        data={"subject": "Physics"},
        files={"files": ("thermo_scan.pdf", scanned_bytes, "application/pdf")},
    )
    assert r2.status_code == 200
    doc2 = r2.json()["uploaded"][0]
    assert doc2["ocr_used"] is True
    assert doc2["source_type"] == "scanned_pdf"
    detail = client.get(f"/api/documents/{doc2['id']}", headers=hdr).json()
    assert "THERMODYNAMICS" in detail["extracted_text"].upper() or "ENTROPY" in detail["extracted_text"].upper()


def test_03_youtube_transcript_and_invalid_url_error(client: TestClient, alice_headers: dict):
    hdr = _auth(alice_headers)
    bad = client.post(
        "/api/documents/youtube",
        headers=hdr,
        json={"url": "https://example.com/not-youtube", "subject": "CS"},
    )
    assert bad.status_code == 422
    assert "Invalid YouTube URL" in bad.json()["detail"]

    sample_transcript = [
        {"text": "Welcome to neural networks and gradient descent.", "start": 0.0, "duration": 4.0},
        {"text": "Backpropagation applies the chain rule across layers.", "start": 65.0, "duration": 5.0},
        {"text": "Adam optimizer adapts learning rates using momentum.", "start": 200.0, "duration": 5.0},
    ]
    with patch("app.services.youtube_service._fetch_raw_transcript", return_value=sample_transcript), patch(
        "app.services.youtube_service.fetch_oembed_metadata",
        return_value={
            "title": "Neural Networks Crash Course",
            "author": "CS Prof",
            "thumbnail_url": "https://img.youtube.com/vi/7sB052Pz0sU/hqdefault.jpg",
            "url": "https://www.youtube.com/watch?v=7sB052Pz0sU",
        },
    ):
        ok = client.post(
            "/api/documents/youtube",
            headers=hdr,
            json={"url": "https://www.youtube.com/watch?v=7sB052Pz0sU", "subject": "Deep Learning"},
        )
        assert ok.status_code == 200
        doc = ok.json()["document"]
        assert doc["source_type"] == "youtube"
        assert doc["page_count"] >= 2

    # When cloud IP blocks youtube-transcript-api, fallback to Gemini video extraction if key configured
    from app.services.youtube_service import YouTubeTranscriptError

    client.put("/api/settings", headers=hdr, json={"custom_gemini_key": "AIzaSyMockGeminiKey123"})
    gemini_segments = [
        {
            "page_number": 1,
            "timestamp_str": "00:00",
            "topic_label": "Gradient Descent Basics",
            "text": "[00:00] Gradient Descent Basics: Minimizes loss iteratively using gradients.",
        },
        {
            "page_number": 2,
            "timestamp_str": "02:30",
            "topic_label": "Backpropagation",
            "text": "[02:30] Backpropagation: Computes parameter gradients via the chain rule.",
        },
    ]
    try:
        with patch(
            "app.services.youtube_service._fetch_raw_transcript",
            side_effect=YouTubeTranscriptError("YouTube blocked direct caption fetching from this cloud server IP."),
        ), patch(
            "app.services.youtube_service._fetch_transcript_via_gemini",
            return_value=gemini_segments,
        ), patch(
            "app.services.youtube_service.fetch_oembed_metadata",
            return_value={
                "title": "Backprop Lecture",
                "author": "CS Prof",
                "thumbnail_url": "https://img.youtube.com/vi/Ilg3gGewQ5U/hqdefault.jpg",
                "url": "https://www.youtube.com/watch?v=Ilg3gGewQ5U",
            },
        ):
            fb = client.post(
                "/api/documents/youtube",
                headers=hdr,
                json={"url": "https://www.youtube.com/watch?v=Ilg3gGewQ5U", "subject": "Deep Learning"},
            )
            assert fb.status_code == 200
            fb_doc = fb.json()["document"]
            assert fb_doc["metadata"]["extraction_method"] == "gemini_video"
            assert fb_doc["page_count"] == 2
    finally:
        client.put("/api/settings", headers=hdr, json={"clear_gemini_key": True})


def test_04_syllabus_timeline_and_reschedule_missed_topics(client: TestClient, alice_headers: dict):
    hdr = _auth(alice_headers)
    start = date.today()
    exam = start + timedelta(days=14)
    syllabus_text = (
        "Subject: Operating Systems\n"
        "Unit 1: Process Management\n"
        "- CPU Scheduling: FCFS, SJF, Round Robin [medium]\n"
        "- Deadlock Avoidance and Banker's Algorithm [hard]\n"
        "Unit 2: Memory Management\n"
        "- Paging and Virtual Memory [hard]\n"
        "- Disk Scheduling [easy]\n"
    )
    resp = client.post(
        "/api/syllabus",
        headers=hdr,
        json={
            "title": "OS Mid-Term Exam",
            "raw_text": syllabus_text,
            "exam_date": exam.isoformat(),
            "daily_hours": 3.0,
            "start_date": start.isoformat(),
            "default_difficulty": "medium",
        },
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["schedule_summary"]["revision_days"] >= 2
    assert 14.0 <= data["schedule_summary"]["revision_percentage"] <= 25.0

    syl_id = data["syllabus"]["id"]
    sched = client.get(f"/api/schedule?syllabus_id={syl_id}", headers=hdr).json()["items"]
    assert len(sched) >= 4
    study_items = [s for s in sched if s["session_type"] == "study"]
    assert any(s["session_type"] in ("revision", "mock_test") for s in sched)

    first_item = study_items[0]
    yesterday = (date.today() - timedelta(days=1)).isoformat()
    upd = client.patch(
        f"/api/schedule/{first_item['id']}",
        headers=hdr,
        json={"scheduled_date": yesterday, "status": "missed"},
    )
    assert upd.status_code == 200

    resched = client.post("/api/schedule/reschedule", headers=hdr, json={"syllabus_id": syl_id})
    assert resched.status_code == 200
    assert resched.json()["rescheduled_count"] >= 1

    sched_after = client.get(f"/api/schedule?syllabus_id={syl_id}", headers=hdr).json()["items"]
    moved = next(i for i in sched_after if i["id"] == first_item["id"])
    assert moved["status"] == "pending"
    assert moved["scheduled_date"] >= date.today().isoformat()


def test_05_handwritten_notes_all_modes_and_pdf_diagram_parity(client: TestClient, alice_headers: dict):
    hdr = _auth(alice_headers)
    docs = client.get("/api/documents", headers=hdr).json()["documents"]
    os_doc = next(d for d in docs if "os_scheduling" in d["filename"])

    for mode, paper, ink, lang in [
        ("diagram_theory", "ruled", "blue", "English"),
        ("theory_only", "grid", "black", "Hinglish"),
        ("diagram_only", "plain", "blue", "English"),
    ]:
        gen = client.post(
            "/api/notes/generate",
            headers=hdr,
            json={
                "document_id": os_doc["id"],
                "note_mode": mode,
                "detail_level": "detailed",
                "language": lang,
                "paper_style": paper,
                "ink_color": ink,
                "highlight_keywords": True,
                "include_formulas": True,
                "include_examples": True,
                "include_diagrams": True,
                "include_flowcharts": True,
                "include_mindmaps": True,
                "include_exam_questions": True,
            },
        )
        assert gen.status_code == 200
        note = gen.json()["note"]
        assert note["note_mode"] == mode
        assert note["has_pdf"] is True
        assert note["storage_key"].startswith(f"{alice_headers['user_id']}/generated_pdfs/")

        pdf_resp = client.get(f"/api/notes/{note['id']}/pdf", headers=hdr)
        assert pdf_resp.status_code == 200
        assert pdf_resp.headers["content-type"] == "application/pdf"
        assert pdf_resp.content.startswith(b"%PDF")
        assert len(pdf_resp.content) > 2000


def test_06_rag_qa_in_scope_and_out_of_scope(client: TestClient, alice_headers: dict):
    hdr = _auth(alice_headers)
    docs = client.get("/api/documents", headers=hdr).json()["documents"]
    os_doc = next(d for d in docs if "os_scheduling" in d["filename"])

    q1 = client.post(
        "/api/chat/ask",
        headers=hdr,
        json={
            "question": "What are the four Coffman conditions for deadlock and what is Round Robin?",
            "document_ids": [os_doc["id"]],
            "stream": False,
        },
    )
    assert q1.status_code == 200
    ans1 = q1.json()
    assert ans1["grounded"] is True
    assert len(ans1["sources"]) >= 1
    assert any(s["document_id"] == os_doc["id"] for s in ans1["sources"])

    q2 = client.post(
        "/api/chat/ask",
        headers=hdr,
        json={
            "question": "What is the exact recipe for French chocolate croissant pastry?",
            "document_ids": [os_doc["id"]],
            "stream": False,
        },
    )
    assert q2.status_code == 200
    ans2 = q2.json()
    assert ans2["grounded"] is False
    assert "does not contain sufficient information" in ans2["answer"].lower()


def test_07_summarizer_quiz_flashcards_and_progress_persistence(client: TestClient, alice_headers: dict):
    hdr = _auth(alice_headers)
    docs = client.get("/api/documents", headers=hdr).json()["documents"]
    os_doc = next(d for d in docs if "os_scheduling" in d["filename"])

    sum_resp = client.post(
        "/api/summarizer/generate",
        headers=hdr,
        json={"document_id": os_doc["id"], "mode": "formula_sheet"},
    )
    assert sum_resp.status_code == 200
    summary_text = sum_resp.json()["summary"]
    assert len(summary_text) > 20

    pdf_sum = client.post(
        "/api/summarizer/export-pdf",
        headers=hdr,
        json={"title": "OS Formula Sheet", "mode": "formula_sheet", "summary_text": summary_text},
    )
    assert pdf_sum.status_code == 200
    assert pdf_sum.content.startswith(b"%PDF")

    qz_resp = client.post(
        "/api/quiz/generate",
        headers=hdr,
        json={
            "document_id": os_doc["id"],
            "subject": "Operating Systems",
            "topic": "Deadlocks",
            "num_questions": 4,
            "difficulty": "medium",
            "question_type": "mixed",
        },
    )
    assert qz_resp.status_code == 200
    quiz = qz_resp.json()["quiz"]
    assert len(quiz["questions"]) == 4

    answers = {str(q["id"]): (q["options"][0] if q["options"] else "Deadlock") for q in quiz["questions"]}
    sub_resp = client.post(
        f"/api/quiz/{quiz['id']}/submit",
        headers=hdr,
        json={"answers": answers, "time_taken_seconds": 95},
    )
    assert sub_resp.status_code == 200
    attempt = sub_resp.json()
    assert attempt["total_questions"] == 4
    assert 0.0 <= attempt["percentage"] <= 100.0

    fc_resp = client.post(
        "/api/flashcards/generate",
        headers=hdr,
        json={"document_id": os_doc["id"], "subject": "Operating Systems", "topic": "Scheduling", "count": 4},
    )
    assert fc_resp.status_code == 200
    cards = fc_resp.json()["flashcards"]
    assert len(cards) == 4
    patch_fc = client.patch(f"/api/flashcards/{cards[0]['id']}", headers=hdr, json={"quality": 5})
    assert patch_fc.status_code == 200
    assert patch_fc.json()["flashcard"]["status"] == "known"
    assert patch_fc.json()["flashcard"]["interval_days"] >= 1

    sess_resp = client.post(
        "/api/progress/session",
        headers=hdr,
        json={"subject_name": "Operating Systems", "topic_title": "Deadlock Avoidance", "duration_minutes": 50, "activity_type": "study"},
    )
    assert sess_resp.status_code == 200

    prog = client.get("/api/progress", headers=hdr).json()
    assert prog["summary"]["total_study_minutes"] >= 50
    assert len(prog["quiz_history"]) >= 1

    dash = client.get("/api/dashboard", headers=hdr).json()
    assert dash["kpis"]["total_documents"] >= 3
    assert dash["kpis"]["total_notes"] >= 3
    assert dash["kpis"]["total_flashcards"] >= 4
    assert dash["kpis"]["total_quizzes_taken"] >= 1


def test_08_auth_and_encrypted_settings_update(client: TestClient, alice_headers: dict):
    hdr = _auth(alice_headers)
    upd = client.put("/api/settings", headers=hdr, json={"ai_provider": "groq", "daily_study_goal_hours": 4.5})
    assert upd.status_code == 200
    assert upd.json()["ai_provider"] == "groq"
    assert upd.json()["daily_study_goal_hours"] == 4.5

    set_key = client.put("/api/settings", headers=hdr, json={"custom_gemini_key": "AIza-secret-key-999"})
    assert set_key.status_code == 200
    assert set_key.json()["has_gemini_key"] is True

    # Verify DB stores encrypted ciphertext (not plaintext) and decrypts properly
    db = SessionLocal()
    try:
        us = db.query(UserSetting).filter(UserSetting.user_id == alice_headers["user_id"]).first()
        assert us is not None
        assert us.custom_gemini_key.startswith(("enc::", "enc_v1::"))
        assert "AIza-secret-key-999" not in us.custom_gemini_key
        assert decrypt_secret(us.custom_gemini_key) == "AIza-secret-key-999"
    finally:
        db.close()

    clr_key = client.put("/api/settings", headers=hdr, json={"clear_gemini_key": True})
    assert clr_key.status_code == 200
    assert clr_key.json()["has_gemini_key"] is False


def test_09_streaming_rag_and_notes_edit_regenerate(client: TestClient, alice_headers: dict):
    hdr = _auth(alice_headers)
    docs = client.get("/api/documents", headers=hdr).json()["documents"]
    os_doc = next(d for d in docs if "os_scheduling" in d["filename"])

    stream_resp = client.post(
        "/api/chat/ask",
        headers=hdr,
        json={
            "question": "Explain Banker's Algorithm and Coffman conditions.",
            "document_ids": [os_doc["id"]],
            "stream": True,
        },
    )
    assert stream_resp.status_code == 200
    assert "text/event-stream" in stream_resp.headers["content-type"]
    assert '"done": true' in stream_resp.text.lower()

    notes = client.get("/api/notes", headers=hdr).json()["notes"]
    target_note = notes[0]
    sc = target_note["structured_content"]
    sc["quick_recap"] = "Updated quick recap for exam."
    upd = client.put(
        f"/api/notes/{target_note['id']}",
        headers=hdr,
        json={"title": "Edited OS Notes", "structured_content": sc},
    )
    assert upd.status_code == 200
    assert upd.json()["note"]["title"] == "Edited OS Notes"

    regen = client.post(
        f"/api/notes/{target_note['id']}/regenerate",
        headers=hdr,
        json={"note_mode": "theory_only", "detail_level": "short", "language": "English"},
    )
    assert regen.status_code == 200
    assert regen.json()["note"]["note_mode"] == "theory_only"

    ren = client.patch(f"/api/documents/{os_doc['id']}", headers=hdr, json={"title": "OS Scheduling Renamed"})
    assert ren.status_code == 200
    assert ren.json()["document"]["title"] == "OS Scheduling Renamed"


def test_10_cross_tenant_uuid_isolation(client: TestClient, alice_headers: dict):
    # Register a second distinct student Bob (new UUID)
    bob_reg = client.post(
        "/api/auth/register",
        json={"name": "Bob Student", "email": "bob@study.local", "password": "BobPassword123!"},
    )
    assert bob_reg.status_code == 201
    bob_data = bob_reg.json()
    assert bob_data["user"]["id"] != alice_headers["user_id"]
    bob_hdr = {"Authorization": f"Bearer {bob_data['access_token']}"}
    alice_hdr = _auth(alice_headers)

    # Bob has zero documents, notes, syllabi, quizzes, flashcards
    assert client.get("/api/documents", headers=bob_hdr).json()["documents"] == []
    assert client.get("/api/notes", headers=bob_hdr).json()["notes"] == []
    assert client.get("/api/flashcards", headers=bob_hdr).json()["flashcards"] == []

    # Alice's document & note cannot be read or deleted by Bob
    alice_docs = client.get("/api/documents", headers=alice_hdr).json()["documents"]
    alice_doc_id = alice_docs[0]["id"]
    assert client.get(f"/api/documents/{alice_doc_id}", headers=bob_hdr).status_code == 404
    assert client.delete(f"/api/documents/{alice_doc_id}", headers=bob_hdr).status_code == 404

    alice_notes = client.get("/api/notes", headers=alice_hdr).json()["notes"]
    alice_note_id = alice_notes[0]["id"]
    assert client.get(f"/api/notes/{alice_note_id}/pdf", headers=bob_hdr).status_code == 404

    # Bob's RAG chat cannot see Alice's document chunks
    rag_bob = client.post(
        "/api/chat/ask",
        headers=bob_hdr,
        json={"question": "What are the four Coffman conditions for deadlock?", "document_ids": [alice_doc_id]},
    )
    assert rag_bob.status_code == 200
    assert rag_bob.json()["grounded"] is False


def test_11_multi_subject_planner_rest_days_and_session_crud(client: TestClient, alice_headers: dict):
    hdr = _auth(alice_headers)
    start = date.today()
    exam = start + timedelta(days=10)
    resp = client.post(
        "/api/syllabus",
        headers=hdr,
        json={
            "title": "Multi-Subject Finals",
            "exam_date": exam.isoformat(),
            "daily_hours": 3.0,
            "start_date": start.isoformat(),
            "rest_weekdays": [6],  # Sunday rest
            "subjects": [
                {
                    "name": "Algorithms",
                    "units": [{"title": "Unit 1: Graphs", "topics": [{"title": "Dijkstra", "difficulty": "hard"}]}],
                },
                {
                    "name": "DBMS",
                    "units": [{"title": "Unit 1: SQL", "topics": [{"title": "Normalization", "difficulty": "medium"}]}],
                },
            ],
        },
    )
    assert resp.status_code == 200
    syl = resp.json()["syllabus"]
    assert len(syl["subjects"]) == 2

    # Study session log + edit + delete (Pomodoro activity_type)
    logged = client.post(
        "/api/progress/session",
        headers=hdr,
        json={"subject_name": "Algorithms", "topic_title": "Dijkstra", "duration_minutes": 25, "activity_type": "pomodoro"},
    )
    assert logged.status_code == 200
    sid = logged.json()["session"]["id"]

    edited = client.patch(f"/api/progress/session/{sid}", headers=hdr, json={"duration_minutes": 35})
    assert edited.status_code == 200
    assert edited.json()["session"]["duration_minutes"] == 35

    deleted = client.delete(f"/api/progress/session/{sid}", headers=hdr)
    assert deleted.status_code == 200
    assert deleted.json()["deleted"] is True


def test_12_note_styles_custom_instructions_and_regenerate_pdf(client: TestClient, alice_headers: dict):
    hdr = _auth(alice_headers)
    docs = client.get("/api/documents", headers=hdr).json()["documents"]
    os_doc = next(d for d in docs if "os_scheduling" in d["filename"])

    created_ids = []
    for style in ("cornell", "cheat_sheet", "qa_flash"):
        focus = f"Prioritize Coffman conditions and Round Robin numericals ({style})"
        gen = client.post(
            "/api/notes/generate",
            headers=hdr,
            json={
                "document_id": os_doc["id"],
                "note_mode": "diagram_theory",
                "note_style": style,
                "detail_level": "detailed",
                "language": "English",
                "paper_style": "ruled",
                "ink_color": "blue",
                "custom_instructions": focus,
            },
        )
        assert gen.status_code == 200
        note = gen.json()["note"]
        assert note["note_style"] == style
        assert note["structured_content"]["note_style"] == style
        assert note["custom_instructions"] == focus
        assert note["structured_content"]["custom_instructions"] == focus
        assert note["has_pdf"] is True
        created_ids.append(note["id"])

        pdf_resp = client.get(f"/api/notes/{note['id']}/pdf", headers=hdr)
        assert pdf_resp.status_code == 200
        assert pdf_resp.headers["content-type"] == "application/pdf"
        assert pdf_resp.content.startswith(b"%PDF")
        assert len(pdf_resp.content) > 2000

    # Regenerate a note into another style with custom focus instructions & disabled formulas
    regen = client.post(
        f"/api/notes/{created_ids[0]}/regenerate",
        headers=hdr,
        json={
            "note_mode": "diagram_theory",
            "note_style": "qa_flash",
            "detail_level": "short",
            "language": "Hinglish",
            "custom_instructions": "Focus on viva Q&A for Banker's Algorithm",
            "include_formulas": False,
        },
    )
    assert regen.status_code == 200
    regen_note = regen.json()["note"]
    assert regen_note["note_style"] == "qa_flash"
    assert regen_note["structured_content"]["note_style"] == "qa_flash"
    assert regen_note["structured_content"]["formulas"] == []
    assert regen_note["has_pdf"] is True

    regen_pdf = client.get(f"/api/notes/{regen_note['id']}/pdf", headers=hdr)
    assert regen_pdf.status_code == 200
    assert regen_pdf.content.startswith(b"%PDF")
    pdf_doc = fitz.open(stream=regen_pdf.content, filetype="pdf")
    first_page_text = pdf_doc[0].get_text()
    pdf_doc.close()
    assert "Style: Active Recall Q&A" in first_page_text

    # Regenerating with a new document_id owned by the user updates note.document_id
    other_doc = next(d for d in docs if d["id"] != os_doc["id"])
    regen_doc = client.post(
        f"/api/notes/{created_ids[1]}/regenerate",
        headers=hdr,
        json={"document_id": other_doc["id"], "note_style": "step_by_step"},
    )
    assert regen_doc.status_code == 200
    assert regen_doc.json()["note"]["document_id"] == other_doc["id"]
    assert regen_doc.json()["note"]["note_style"] == "step_by_step"


def test_13_exam_papers_search_import_and_isolation(client: TestClient, alice_headers: dict):
    hdr = _auth(alice_headers)
    mock_search = {
        "text": (
            '{"summary": "Found official CBSE Class 10 Science previous year papers (2021-2024).", '
            '"papers": [{"title": "CBSE Class 10 Science 2024 Question Paper", "year": "2024", '
            '"paper_type": "PYQ", "source_name": "cbseacademic.nic.in", '
            '"url": "https://cbseacademic.nic.in/web_material/SQP/ClassX_2023_24/Science-SQP.pdf", '
            '"is_pdf_likely": true, "description": "Official CBSE sample/question paper."}], '
            '"repeated_topics": [{"topic": "Chemical Reactions & Equations", "frequency": "4/4 years", "weightage_hint": "High"}]}'
        ),
        "grounding_sources": [
            {"title": "CBSE Academic Portal", "url": "https://cbseacademic.nic.in/SQP_CLASSX_2023-24.html"}
        ],
        "web_search_queries": ["Class 10 CBSE Science last 4 years paper pdf"],
        "provider": "gemini_google_search",
        "error": None,
    }
    with patch("app.services.ai_provider.AIProviderService.search_with_google", return_value=mock_search):
        resp = client.post(
            "/api/papers/search",
            headers=hdr,
            json={
                "query": "Class 10 CBSE Science last 4 years paper",
                "education_level": "Class 10",
                "board_or_university": "CBSE",
                "subject": "Science",
                "years_requested": 4,
            },
        )
    assert resp.status_code == 200
    search_rec = resp.json()["search"]
    assert search_rec["provider"] == "gemini_google_search"
    assert len(search_rec["papers"]) >= 2
    assert len(search_rec["repeated_topics"]) == 1

    # Saved history visible to Alice, isolated from Bob
    hist = client.get("/api/papers/history", headers=hdr)
    assert hist.status_code == 200
    assert any(s["id"] == search_rec["id"] for s in hist.json()["searches"])

    bob_reg = client.post(
        "/api/auth/register",
        json={"name": "Bob Papers", "email": f"bob_papers_{uuid.uuid4().hex[:6]}@study.local", "password": "BobPassword123!"},
    )
    assert bob_reg.status_code == 201
    bob_hdr = {"Authorization": f"Bearer {bob_reg.json()['access_token']}"}
    assert not any(s["id"] == search_rec["id"] for s in client.get("/api/papers/history", headers=bob_hdr).json()["searches"])
    assert client.delete(f"/api/papers/history/{search_rec['id']}", headers=bob_hdr).status_code == 404

    # SSRF protection blocks localhost/private IPs
    ssrf = client.post(
        "/api/papers/import",
        headers=hdr,
        json={"url": "http://127.0.0.1:8000/api/health", "title": "Internal", "subject": "Science"},
    )
    assert ssrf.status_code == 400

    # HTML webpage import extracts text + discovered PDF links
    html_sample = (
        "<html><body><h1>CBSE Class 10 Science Archive</h1>"
        "<p>Download previous year papers and marking schemes for board exam preparation and practice.</p>"
        "<a href='/papers/science_2024.pdf'>Science 2024 Paper PDF</a>"
        "</body></html>"
    ).encode("utf-8")
    with patch(
        "app.services.papers_service._fetch_url_safely",
        return_value=("https://cbseacademic.nic.in/archive.html", "text/html", html_sample),
    ):
        imp = client.post(
            "/api/papers/import",
            headers=hdr,
            json={"url": "https://cbseacademic.nic.in/archive.html", "title": "CBSE Archive", "subject": "Science"},
        )
    assert imp.status_code == 200
    imp_data = imp.json()
    assert imp_data["imported"] is True
    assert imp_data["document"]["id"] > 0
    assert len(imp_data["discovered_pdfs"]) == 1
    assert imp_data["discovered_pdfs"][0]["url"] == "https://cbseacademic.nic.in/papers/science_2024.pdf"

    # 1-click Mock PYQ Quiz & Handwritten Notes generation from search_id
    quiz_pack = client.post(
        "/api/papers/create-study-pack",
        headers=hdr,
        json={"search_id": search_rec["id"], "pack_type": "quiz", "num_questions": 3},
    )
    assert quiz_pack.status_code == 200
    assert quiz_pack.json()["quiz_id"] > 0

    notes_pack = client.post(
        "/api/papers/create-study-pack",
        headers=hdr,
        json={"search_id": search_rec["id"], "pack_type": "notes", "language": "English"},
    )
    assert notes_pack.status_code == 200
    assert notes_pack.json()["note_id"] > 0


def test_14_vertex_express_key_settings_validation_and_youtube_fallbacks(client: TestClient, alice_headers: dict):
    from types import SimpleNamespace
    import httpx
    from app.services.ai_provider import AIProviderService
    from app.services.youtube_service import YouTubeTranscriptError

    # 1. Verify AQ. key dual-endpoint routing + gemini-3.5-flash-lite default + AIza single endpoint
    aq_us = SimpleNamespace(
        ai_provider="gemini",
        gemini_model="gemini",
        groq_model="llama-3.3-70b-versatile",
        custom_gemini_key="AQ.Ab8RN6MockAuthKey",
        custom_groq_key="",
    )
    ai = AIProviderService(aq_us)
    assert ai.gemini_model == "gemini-3.5-flash-lite"
    assert ai.is_vertex_key is True
    assert ai.gemini_endpoints("generateContent") == [
        "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent",
        "https://aiplatform.googleapis.com/v1/publishers/google/models/gemini-3.5-flash-lite:generateContent",
    ]
    aiza_ai = AIProviderService(SimpleNamespace(ai_provider="gemini", gemini_model="gemini-3.5-flash-lite", groq_model="llama-3.3-70b-versatile", custom_gemini_key="AIzaSyMockStudioKey", custom_groq_key=""))
    assert aiza_ai.gemini_endpoints("generateContent") == [
        "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent",
    ]
    legacy_25_ai = AIProviderService(SimpleNamespace(ai_provider="gemini", gemini_model="gemini-2.5-flash", groq_model="llama-3.3-70b-versatile", custom_gemini_key="AIzaSyMockStudioKey", custom_groq_key=""))
    gen_cfg = legacy_25_ai.gemini_generation_config(temperature=0.2, json_mode=True, disable_thinking=True)
    assert gen_cfg["thinkingConfig"] == {"thinkingBudget": 0}
    gen_cfg_35 = ai.gemini_generation_config(temperature=0.2, json_mode=True, disable_thinking=True)
    assert "thinkingConfig" not in gen_cfg_35

    # 1b. AQ. Google AI Studio key discovers live models on Studio endpoint without touching aiplatform
    studio_calls = []

    class _StudioOkClient:
        def __init__(self, *args, **kwargs):
            pass

        def __enter__(self):
            return self

        def __exit__(self, *args):
            return False

        def get(self, url, headers=None, params=None):
            return httpx.Response(
                200,
                request=httpx.Request("GET", url),
                json={
                    "models": [
                        {"name": "models/gemini-3.5-flash-lite", "supportedGenerationMethods": ["generateContent"]},
                        {"name": "models/gemini-3.5-flash", "supportedGenerationMethods": ["generateContent"]},
                        {"name": "models/text-embedding-004", "supportedGenerationMethods": ["embedContent"]},
                    ]
                },
            )

        def post(self, url, headers=None, json=None):
            studio_calls.append((url, headers))
            if "gemini-3.5-flash" in url:
                return httpx.Response(200, request=httpx.Request("POST", url), json={"candidates": [{"content": {"parts": [{"text": "OK"}]}}]})
            return httpx.Response(404, request=httpx.Request("POST", url), json={"error": {"message": "Not found"}})

    with patch("app.services.ai_provider.httpx.Client", _StudioOkClient):
        verify_res = ai.verify_credentials("gemini")
    assert verify_res["ok"] is True
    assert verify_res["key_type"] == "ai_studio"
    assert "gemini-3.5-flash-lite" in verify_res["available_models"]
    assert "gemini-3.5-flash" in verify_res["available_models"]
    assert all("generativelanguage.googleapis.com" in u for u, _ in studio_calls)
    assert studio_calls[0][1]["x-goog-api-key"] == "AQ.Ab8RN6MockAuthKey"

    # 1c. AQ. Vertex AI Express key probes aiplatform and discovers usable Vertex models
    vertex_calls = []

    class _VertexFallbackClient:
        def __init__(self, *args, **kwargs):
            pass

        def __enter__(self):
            return self

        def __exit__(self, *args):
            return False

        def get(self, url, headers=None, params=None):
            return httpx.Response(403, request=httpx.Request("GET", url), json={"error": {"message": "Not allowed"}})

        def post(self, url, headers=None, json=None):
            vertex_calls.append(url)
            if "generativelanguage.googleapis.com" in url:
                return httpx.Response(403, request=httpx.Request("POST", url), json={"error": {"message": "API keys are not supported by this API"}})
            if "gemini-3.5-flash-lite" in url or "gemini-3.8-flash" in url:
                return httpx.Response(200, request=httpx.Request("POST", url), json={"candidates": [{"content": {"parts": [{"text": "OK"}]}}]})
            return httpx.Response(404, request=httpx.Request("POST", url), json={"error": {"message": "Not found"}})

    with patch("app.services.ai_provider.httpx.Client", _VertexFallbackClient):
        v_res = ai.verify_credentials("gemini")
    assert v_res["ok"] is True
    assert v_res["key_type"] == "vertex_express"
    assert "gemini-3.5-flash-lite" in v_res["available_models"]
    assert "gemini-3.8-flash" in v_res["available_models"]
    assert "aiplatform.googleapis.com" in vertex_calls[1]

    # 1d. Deprecated gemini-2.5-flash (404) still populates usable models so user can choose gemini-3.5-flash-lite
    class _Deprecated25Client:
        def __init__(self, *args, **kwargs):
            pass

        def __enter__(self):
            return self

        def __exit__(self, *args):
            return False

        def get(self, url, headers=None, params=None):
            return httpx.Response(
                200,
                request=httpx.Request("GET", url),
                json={
                    "models": [
                        {"name": "models/gemini-2.5-flash", "supportedGenerationMethods": ["generateContent"]},
                        {"name": "models/gemini-3.5-flash-lite", "supportedGenerationMethods": ["generateContent"]},
                    ]
                },
            )

        def post(self, url, headers=None, json=None):
            if "gemini-2.5-flash" in url:
                return httpx.Response(404, request=httpx.Request("POST", url), json={"error": {"message": "This model models/gemini-2.5-flash is no longer available to new users."}})
            if "gemini-3.5-flash-lite" in url:
                return httpx.Response(200, request=httpx.Request("POST", url), json={"candidates": [{"content": {"parts": [{"text": "OK"}]}}]})
            return httpx.Response(404, request=httpx.Request("POST", url), json={"error": {"message": "Not found"}})

    with patch("app.services.ai_provider.httpx.Client", _Deprecated25Client):
        dep_res = legacy_25_ai.verify_credentials("gemini")
    assert dep_res["ok"] is False
    assert "gemini-2.5-flash" in dep_res["detail"]
    assert "gemini-3.5-flash-lite" in dep_res["available_models"]
    assert "gemini-2.5-flash" not in dep_res["available_models"]

    # 1e. If both AI Studio (401/403) and Vertex (403 Agent Platform disabled) reject an invalid AQ. key, preserve AI Studio's error
    class _BothRejectClient:
        def __init__(self, *args, **kwargs):
            pass

        def __enter__(self):
            return self

        def __exit__(self, *args):
            return False

        def get(self, url, headers=None, params=None):
            return httpx.Response(401, request=httpx.Request("GET", url), json={"error": {"message": "API key not valid from AI Studio"}})

        def post(self, url, headers=None, json=None):
            if "generativelanguage.googleapis.com" in url:
                return httpx.Response(401, request=httpx.Request("POST", url), json={"error": {"message": "API key not valid from AI Studio"}})
            return httpx.Response(403, request=httpx.Request("POST", url), json={"error": {"message": "Agent Platform API has not been used"}})

    with patch("app.services.ai_provider.httpx.Client", _BothRejectClient):
        err_res = ai.verify_credentials("gemini")
    assert err_res["ok"] is False
    assert "(401)" in err_res["detail"]
    assert "AI Studio" in err_res["detail"]
    assert err_res["available_models"] == []

    # 1f. Groq model discovery filters whisper/guard and verifies selected chat model
    groq_ai = AIProviderService(SimpleNamespace(ai_provider="groq", gemini_model="gemini-3.5-flash-lite", groq_model="llama-3.3-70b-versatile", custom_gemini_key="", custom_groq_key="gsk_MockGroq"))

    class _GroqModelsClient:
        def __init__(self, *args, **kwargs):
            pass

        def __enter__(self):
            return self

        def __exit__(self, *args):
            return False

        def get(self, url, headers=None, params=None):
            return httpx.Response(
                200,
                request=httpx.Request("GET", url),
                json={
                    "data": [
                        {"id": "llama-3.3-70b-versatile"},
                        {"id": "llama-3.1-8b-instant"},
                        {"id": "whisper-large-v3"},
                    ]
                },
            )

        def post(self, url, headers=None, json=None):
            return httpx.Response(200, request=httpx.Request("POST", url), json={"choices": [{"message": {"content": "OK"}}]})

    with patch("app.services.ai_provider.httpx.Client", _GroqModelsClient):
        g_res = groq_ai.verify_credentials("groq")
    assert g_res["ok"] is True
    assert "llama-3.3-70b-versatile" in g_res["available_models"]
    assert "whisper-large-v3" not in g_res["available_models"]

    # 1g. embed_texts works for AQ. keys if batchEmbedContents succeeds, and returns None cleanly on 403
    class _EmbedFailClient:
        def __init__(self, *args, **kwargs):
            pass

        def __enter__(self):
            return self

        def __exit__(self, *args):
            return False

        def post(self, url, headers=None, json=None):
            return httpx.Response(403, request=httpx.Request("POST", url), json={"error": {"message": "Forbidden"}})

    with patch("app.services.ai_provider.httpx.Client", _EmbedFailClient):
        assert ai.embed_texts(["sample"]) is None

    # 2. Settings validation rejects swapped keys and normalizes invalid Gemini model names
    hdr = _auth(alice_headers)
    swapped = client.put("/api/settings", headers=hdr, json={"custom_gemini_key": "gsk_wrong_box_key"})
    assert swapped.status_code == 400
    assert "Groq" in swapped.json()["detail"]

    swapped_groq = client.put("/api/settings", headers=hdr, json={"custom_groq_key": "AQ.Ab8RN6WrongBox"})
    assert swapped_groq.status_code == 400
    assert "Gemini" in swapped_groq.json()["detail"]

    # Saving only Groq auto-switches provider to groq & normalizes model "gemini" -> "gemini-3.5-flash-lite"
    norm = client.put(
        "/api/settings",
        headers=hdr,
        json={"clear_gemini_key": True, "custom_groq_key": "gsk_test_only_groq", "gemini_model": "gemini"},
    )
    assert norm.status_code == 200
    assert norm.json()["gemini_model"] == "gemini-3.5-flash-lite"
    assert norm.json()["ai_provider"] == "groq"

    # 3. Test-key endpoint detects key mismatch cleanly and returns available_models list
    mismatch = client.post(
        "/api/settings/test-key",
        headers=hdr,
        json={"provider": "gemini", "api_key": "gsk_wrong_provider"},
    )
    assert mismatch.status_code == 200
    assert mismatch.json()["ok"] is False
    assert mismatch.json()["available_models"] == []

    # 4. Groq metadata fallback succeeds when captions fail and rich description exists
    rich_desc = (
        "00:00 Introduction to Neural Networks\n"
        "02:15 Gradient Descent and Loss Surfaces\n"
        "05:40 Backpropagation via Chain Rule and Weight Updates in Deep Learning."
    )
    with patch(
        "app.services.youtube_service._fetch_raw_transcript",
        side_effect=YouTubeTranscriptError("YouTube blocked direct caption fetching from the cloud server IP."),
    ), patch(
        "app.services.youtube_service._fetch_watch_page_captions_and_meta",
        return_value=([], {"description": rich_desc}),
    ), patch(
        "app.services.youtube_service.fetch_oembed_metadata",
        return_value={
            "title": "Neural Networks Intro",
            "author": "CS Prof",
            "thumbnail_url": "https://img.youtube.com/vi/aircAruvnKk/hqdefault.jpg",
            "url": "https://www.youtube.com/watch?v=aircAruvnKk",
        },
    ), patch(
        "app.services.ai_provider.AIProviderService._call_groq",
        return_value='{"segments": [{"timestamp": "00:00", "topic": "Intro", "text": "Neural networks overview."}]}',
    ):
        yt_groq = client.post(
            "/api/documents/youtube",
            headers=hdr,
            json={"url": "https://www.youtube.com/watch?v=aircAruvnKk", "subject": "ML"},
        )
        assert yt_groq.status_code == 200
        doc = yt_groq.json()["document"]
        assert doc["metadata"]["extraction_method"] == "groq_metadata"

    # Clean up Alice's test Groq key
    client.put("/api/settings", headers=hdr, json={"clear_groq_key": True, "ai_provider": "gemini"})


def test_15_quiz_types_hard_flashcards_4styles_and_detailed_notes(client: TestClient, alice_headers: dict):
    import io
    from pypdf import PdfReader

    hdr = _auth(alice_headers)
    docs = client.get("/api/documents", headers=hdr).json()["documents"]
    os_doc = next(d for d in docs if "os_scheduling" in d["filename"])

    # 1. Quiz rejects short_answer (422) and allows only mcq / true_false / fill_blank
    bad_qz = client.post(
        "/api/quiz/generate",
        headers=hdr,
        json={"document_id": os_doc["id"], "subject": "OS", "question_type": "short_answer"},
    )
    assert bad_qz.status_code == 422

    qz_res = client.post(
        "/api/quiz/generate",
        headers=hdr,
        json={
            "document_id": os_doc["id"],
            "subject": "OS",
            "topic": "Deadlocks",
            "num_questions": 6,
            "difficulty": "medium",
            "question_type": "mixed",
        },
    )
    assert qz_res.status_code == 200
    qz = qz_res.json()["quiz"]
    assert all(q["question_type"] in ("mcq", "true_false", "fill_blank") for q in qz["questions"])

    sub = client.post(
        f"/api/quiz/{qz['id']}/submit",
        headers=hdr,
        json={"answers": {str(q["id"]): (q["options"][0] if q["options"] else "Deadlock") for q in qz["questions"]}, "time_taken_seconds": 40},
    )
    assert sub.status_code == 200
    detail = sub.json()["results_detail"]
    assert len(detail) == 6
    assert all("explanation" in d and len(d["explanation"]) > 15 and "options" in d for d in detail)

    # 2. Flashcards Easy / Medium / Hard mode & Most Repeated long answers + difficulty filter
    hard_fc = client.post(
        "/api/flashcards/generate",
        headers=hdr,
        json={"document_id": os_doc["id"], "subject": "OS", "topic": "Scheduling", "count": 3, "difficulty": "hard"},
    )
    assert hard_fc.status_code == 200
    h_cards = hard_fc.json()["flashcards"]
    assert len(h_cards) == 3
    assert all(c["difficulty"] == "hard" and "Repeated" in c["importance_tag"] and len(c["back"]) > 100 for c in h_cards)

    easy_fc = client.post(
        "/api/flashcards/generate",
        headers=hdr,
        json={"document_id": os_doc["id"], "subject": "OS", "topic": "Scheduling", "count": 2, "difficulty": "easy"},
    )
    assert easy_fc.status_code == 200
    assert all(c["difficulty"] == "easy" for c in easy_fc.json()["flashcards"])

    only_hard = client.get("/api/flashcards?difficulty=hard", headers=hdr)
    assert only_hard.status_code == 200
    assert len(only_hard.json()["flashcards"]) >= 3
    assert all(c["difficulty"] == "hard" for c in only_hard.json()["flashcards"])

    # 3. Notes Studio: 4 PDF guide styles + Detailed 15-20+ page guarantee & Short 3-6 page mode
    long_lecture = "\n\n".join(
        f"[{i:02d}:00] Lecture Segment {i}: Detailed explanation of Operating Systems module {i}. "
        f"CPU Scheduling uses ready queues, time quantum q, and context switch overhead. "
        f"TurnaroundTime = CompletionTime - ArrivalTime and WaitingTime = TurnaroundTime - BurstTime. "
        f"Deadlock occurs when Mutual Exclusion, Hold and Wait, No Preemption, and Circular Wait hold together."
        for i in range(1, 22)
    )
    detailed_note = client.post(
        "/api/notes/generate",
        headers=hdr,
        json={
            "source_text": long_lecture,
            "title": "4-Hour OS Marathon Lecture",
            "subject": "Operating Systems",
            "note_mode": "diagram_theory",
            "note_style": "style_dotted_technical",
            "detail_level": "detailed",
            "target_pages": 16,
            "language": "English",
        },
    )
    assert detailed_note.status_code == 200
    dn = detailed_note.json()["note"]
    assert dn["note_style"] == "style_dotted_technical"
    assert dn["detail_level"] == "detailed"
    assert dn["page_count"] >= 15
    assert len(dn["structured_content"]["sections"]) >= 15

    pdf_res = client.get(f"/api/notes/{dn['id']}/pdf", headers=hdr)
    assert pdf_res.status_code == 200
    reader = PdfReader(io.BytesIO(pdf_res.content))
    assert len(reader.pages) >= 15

    for extra_style in ("style_bujo_mindmap", "style_lined_visual", "style_cream_sketchnote"):
        short_note = client.post(
            "/api/notes/generate",
            headers=hdr,
            json={
                "document_id": os_doc["id"],
                "subject": "Operating Systems",
                "note_mode": "diagram_theory",
                "note_style": extra_style,
                "detail_level": "short",
                "language": "Hinglish",
            },
        )
        assert short_note.status_code == 200
        sn = short_note.json()["note"]
        assert sn["note_style"] == extra_style
        assert sn["detail_level"] == "short"
        assert 3 <= sn["page_count"] <= 6


def test_16_long_youtube_chunking_503_retry_and_reschedule_fixes(client: TestClient, alice_headers: dict):
    """Verify Gemini 503 backoff, long-video MEDIA_RESOLUTION_LOW + 35m chunking fallback, and hh:60 reschedule guard."""
    import httpx
    from app.models import Syllabus, Unit, Topic, StudySchedule, TopicProgress
    from app.services.ai_provider import AIProviderService
    from app.services.youtube_service import _fetch_transcript_via_gemini
    from app.services.scheduler_service import reschedule_missed_topics

    # 1. AIProviderService._post_gemini transient 503 retry recovery (fast mocked sleep)
    ai = AIProviderService()
    ai.gemini_key = "AIzaSyMockTestKeyFor503Retry"
    ai.gemini_model = "gemini-2.5-flash"

    call_log = []

    def _mock_post_503(self_client, url, headers=None, json=None):
        call_log.append((url, json))
        req = httpx.Request("POST", url)
        if len(call_log) == 1:
            return httpx.Response(503, request=req, json={"error": {"message": "Service temporarily unavailable"}})
        return httpx.Response(
            200,
            request=req,
            json={"candidates": [{"content": {"parts": [{"text": '{"ok": true}'}]}}]},
        )

    with patch("app.services.ai_provider.time.sleep", return_value=None), patch.object(
        httpx.Client, "post", new=_mock_post_503
    ):
        retry_resp = ai._post_gemini("generateContent", {"contents": []})
    assert retry_resp.status_code == 200
    assert len(call_log) == 2

    # 2. _fetch_transcript_via_gemini: MEDIA_RESOLUTION_LOW + 35-minute video_metadata chunking on 1M token limit 400
    video_payloads = []

    def _mock_video_post(self_ai, action, payload, timeout=None, model=None, retries=2):
        video_payloads.append(payload)
        req = httpx.Request("POST", "https://mock-gemini.local")
        part_video = payload["contents"][0]["parts"][0]
        vm = part_video.get("video_metadata")
        if not vm:
            # Whole video exceeded 1M token limit even at MEDIA_RESOLUTION_LOW
            return httpx.Response(
                400,
                request=req,
                json={
                    "error": {
                        "message": "The input token count exceeds the maximum number of tokens allowed (1048576); input token count: 1471540"
                    }
                },
            )
        start_offset = vm["start_offset"]
        if start_offset in ("0s", "2100s", "4200s"):
            return httpx.Response(
                200,
                request=req,
                json={
                    "candidates": [
                        {
                            "content": {
                                "parts": [
                                    {
                                        "text": f'{{"segments": [{{"timestamp": "{start_offset}", "topic": "Chunk {start_offset}", "text": "Detailed lecture content from {start_offset}."}}]}}'
                                    }
                                ]
                            }
                        }
                    ]
                },
            )
        # Past video end
        return httpx.Response(400, request=req, json={"error": {"message": "startOffset exceeds video duration"}})

    from app.security import encrypt_secret
    mock_settings = UserSetting(
        user_id=alice_headers["user_id"],
        ai_provider="gemini",
        gemini_model="gemini-2.5-flash",
        custom_gemini_key=encrypt_secret("AIzaSyMockVideoKey"),
    )
    with patch.object(AIProviderService, "_post_gemini", new=_mock_video_post):
        segs = _fetch_transcript_via_gemini("https://youtu.be/j0fczx8LAcE", mock_settings)

    assert len(segs) == 3
    assert [s["page_number"] for s in segs] == [1, 2, 3]
    assert video_payloads[0]["generationConfig"]["mediaResolution"] == "MEDIA_RESOLUTION_LOW"
    chunk_offsets = [
        p["contents"][0]["parts"][0]["video_metadata"]["start_offset"]
        for p in video_payloads
        if "video_metadata" in p["contents"][0]["parts"][0]
    ]
    assert "0s" in chunk_offsets and "2100s" in chunk_offsets and "4200s" in chunk_offsets

    # 3. reschedule_missed_topics: hh:60 rollover & no duplicate [Auto-rescheduled] + TopicProgress isolation
    uid = alice_headers["user_id"]
    with SessionLocal() as db:
        from app.models import Subject

        syl = Syllabus(
            user_id=uid,
            title="Test Edge Syllabus",
            raw_text="Edge testing syllabus",
            exam_date=date.today() + timedelta(days=5),
            daily_hours=5.0,
        )
        db.add(syl)
        db.flush()
        subj = Subject(user_id=uid, syllabus_id=syl.id, name="Unit E")
        db.add(subj)
        db.flush()
        unit = Unit(user_id=uid, subject_id=subj.id, title="Unit E", unit_number=1)
        db.add(unit)
        db.flush()
        t_exact = Topic(
            user_id=uid,
            unit_id=unit.id,
            title="B-Tree Indexing",
            difficulty="medium",
            estimated_hours=1.5,
        )
        t_sibling = Topic(
            user_id=uid,
            unit_id=unit.id,
            title="Hash Joins",
            difficulty="medium",
            estimated_hours=1.5,
        )
        db.add_all([t_exact, t_sibling])
        db.flush()
        db.add_all([
            TopicProgress(user_id=uid, topic_id=t_exact.id, subject_name="Unit E", topic_name="B-Tree Indexing", mastery_score=50.0),
            TopicProgress(user_id=uid, topic_id=t_sibling.id, subject_name="Unit E", topic_name="Hash Joins", mastery_score=50.0),
        ])
        # Slot ending at 09:59.99 causes round((val - hh) * 60) == 60 if buggy
        db.add(
            StudySchedule(
                user_id=uid,
                syllabus_id=syl.id,
                topic_id=t_exact.id,
                scheduled_date=date.today(),
                start_time="09:00",
                duration_hours=0.999,
                break_minutes=0,
                session_type="study",
                title="Blocker Slot",
                subject_name="Unit E",
                difficulty="medium",
                status="pending",
            )
        )
        missed_row = StudySchedule(
            user_id=uid,
            syllabus_id=syl.id,
            topic_id=t_sibling.id,
            scheduled_date=date.today() - timedelta(days=1),
            start_time="09:00",
            duration_hours=1.0,
            break_minutes=0,
            session_type="study",
            title="Missed Sibling",
            subject_name="Unit E",
            difficulty="medium",
            status="missed",
            notes="Initial note",
        )
        db.add(missed_row)
        db.commit()
        missed_id = missed_row.id

        res1 = reschedule_missed_topics(db, uid, syllabus_id=syl.id)
        assert res1["rescheduled_count"] >= 1
        db.refresh(missed_row)
        assert ":60" not in missed_row.start_time
        assert missed_row.notes.count("[Auto-rescheduled]") == 1

        # Calling reschedule again after marking it missed a second time must not duplicate tag
        missed_row.status = "missed"
        db.commit()
        reschedule_missed_topics(db, uid, syllabus_id=syl.id)
        db.refresh(missed_row)
        assert missed_row.notes.count("[Auto-rescheduled]") == 1

        # 4. Exact TopicProgress match shouldn't clobber sibling subject row on quiz submit
        hdr = _auth(alice_headers)
        qgen = client.post(
            "/api/quiz/generate",
            headers=hdr,
            json={
                "source_text": "B-Tree Indexing keeps balanced search trees for disk pages. Node splits keep depth logarithmic during database inserts.",
                "title": "B-Tree Quiz",
                "subject": "Unit E",
                "topic": "B-Tree Indexing",
                "difficulty": "medium",
                "num_questions": 2,
                "question_type": "true_false",
            },
        )
        assert qgen.status_code == 200
        q_data = qgen.json()
        q_id = q_data["quiz"]["id"]
        from app.models import QuizQuestion
        q_rows = db.query(QuizQuestion).filter(QuizQuestion.quiz_id == q_id).all()
        assert len(q_rows) == 2
        sub = client.post(
            f"/api/quiz/{q_id}/submit",
            headers=hdr,
            json={"answers": {str(q.id): q.correct_answer for q in q_rows}},
        )
        assert sub.status_code == 200

        db.expire_all()
        exact_tp = (
            db.query(TopicProgress)
            .filter(TopicProgress.user_id == uid, TopicProgress.topic_id == t_exact.id)
            .first()
        )
        sibling_tp = (
            db.query(TopicProgress)
            .filter(TopicProgress.user_id == uid, TopicProgress.topic_id == t_sibling.id)
            .first()
        )
        assert exact_tp is not None and exact_tp.mastery_score == 75.0
        assert sibling_tp is not None and sibling_tp.mastery_score == 50.0
        assert missed_id > 0

