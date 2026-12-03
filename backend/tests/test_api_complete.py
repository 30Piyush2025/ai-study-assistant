"""Comprehensive integration and unit tests covering all mandatory AI Study Assistant workflows."""

import io
import os
import sys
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

# Use isolated test SQLite database
TEST_DB = BACKEND_DIR / "storage" / "test_study_assistant.db"
if TEST_DB.exists():
    TEST_DB.unlink()
os.environ["DATABASE_URL"] = f"sqlite:///{TEST_DB}"
os.environ["GEMINI_API_KEY"] = ""
os.environ["GROQ_API_KEY"] = ""

from app.main import app  # noqa: E402
from app.database import init_db  # noqa: E402


@pytest.fixture(scope="module")
def client():
    init_db()
    with TestClient(app) as c:
        yield c
    if TEST_DB.exists():
        TEST_DB.unlink()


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


def test_01_health_and_missing_api_keys_graceful(client: TestClient):
    resp = client.get("/api/health")
    assert resp.status_code == 200
    data = resp.json()
    assert data["status"] == "healthy"
    assert data["ai_provider"]["effective_provider"] == "local_fallback"


def test_02_upload_normal_pdf_and_ocr_scanned_pdf(client: TestClient):
    # Test Case 1: Normal PDF
    normal_bytes = _make_normal_pdf_bytes()
    r1 = client.post(
        "/api/documents/upload",
        data={"subject": "Operating Systems"},
        files={"files": ("os_scheduling.pdf", normal_bytes, "application/pdf")},
    )
    assert r1.status_code == 200
    doc1 = r1.json()["uploaded"][0]
    assert doc1["source_type"] == "pdf"
    assert doc1["page_count"] == 2
    assert doc1["ocr_used"] is False
    assert doc1["chunk_count"] >= 2

    # Test Case 2: Scanned PDF (OCR)
    scanned_bytes = _make_scanned_pdf_bytes()
    r2 = client.post(
        "/api/documents/upload",
        data={"subject": "Physics"},
        files={"files": ("thermo_scan.pdf", scanned_bytes, "application/pdf")},
    )
    assert r2.status_code == 200
    doc2 = r2.json()["uploaded"][0]
    assert doc2["ocr_used"] is True
    assert doc2["source_type"] == "scanned_pdf"
    detail = client.get(f"/api/documents/{doc2['id']}").json()
    assert "THERMODYNAMICS" in detail["extracted_text"].upper() or "ENTROPY" in detail["extracted_text"].upper()


def test_03_youtube_transcript_and_invalid_url_error(client: TestClient):
    # Test Case 3a: Invalid URL returns clear error
    bad = client.post("/api/documents/youtube", json={"url": "https://example.com/not-youtube", "subject": "CS"})
    assert bad.status_code == 422
    assert "Invalid YouTube URL" in bad.json()["detail"]

    # Test Case 3b: Valid YouTube video with transcript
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
            json={"url": "https://www.youtube.com/watch?v=7sB052Pz0sU", "subject": "Deep Learning"},
        )
        assert ok.status_code == 200
        doc = ok.json()["document"]
        assert doc["source_type"] == "youtube"
        assert doc["page_count"] >= 2


def test_04_syllabus_timeline_and_reschedule_missed_topics(client: TestClient):
    # Test Case 4: Generate syllabus timeline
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
    sched = client.get(f"/api/schedule?syllabus_id={syl_id}").json()["items"]
    assert len(sched) >= 4
    study_items = [s for s in sched if s["session_type"] == "study"]
    assert any(s["session_type"] in ("revision", "mock_test") for s in sched)

    # Test Case 5: Mark a topic as missed in the past and auto-reschedule
    first_item = study_items[0]
    yesterday = (date.today() - timedelta(days=1)).isoformat()
    upd = client.patch(
        f"/api/schedule/{first_item['id']}",
        json={"scheduled_date": yesterday, "status": "missed"},
    )
    assert upd.status_code == 200

    resched = client.post("/api/schedule/reschedule", json={"syllabus_id": syl_id})
    assert resched.status_code == 200
    assert resched.json()["rescheduled_count"] >= 1

    sched_after = client.get(f"/api/schedule?syllabus_id={syl_id}").json()["items"]
    moved = next(i for i in sched_after if i["id"] == first_item["id"])
    assert moved["status"] == "pending"
    assert moved["scheduled_date"] >= date.today().isoformat()


def test_05_handwritten_notes_all_modes_and_pdf_export(client: TestClient):
    docs = client.get("/api/documents").json()["documents"]
    os_doc = next(d for d in docs if "os_scheduling" in d["filename"])

    # Test Case 6 & 7: All three note modes + PDF export + Hinglish + Paper Styles
    for mode, paper, ink, lang in [
        ("diagram_theory", "ruled", "blue", "English"),
        ("theory_only", "grid", "black", "Hinglish"),
        ("diagram_only", "plain", "blue", "English"),
    ]:
        gen = client.post(
            "/api/notes/generate",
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

        pdf_resp = client.get(f"/api/notes/{note['id']}/pdf")
        assert pdf_resp.status_code == 200
        assert pdf_resp.headers["content-type"] == "application/pdf"
        assert pdf_resp.content.startswith(b"%PDF")
        assert len(pdf_resp.content) > 2000


def test_06_rag_qa_in_scope_and_out_of_scope(client: TestClient):
    docs = client.get("/api/documents").json()["documents"]
    os_doc = next(d for d in docs if "os_scheduling" in d["filename"])

    # Test Case 8: In-scope question from uploaded PDF
    q1 = client.post(
        "/api/chat/ask",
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

    # Test Case 9: Out-of-scope question refuses without fabricating
    q2 = client.post(
        "/api/chat/ask",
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


def test_07_summarizer_quiz_flashcards_and_progress_persistence(client: TestClient):
    docs = client.get("/api/documents").json()["documents"]
    os_doc = next(d for d in docs if "os_scheduling" in d["filename"])

    # Summarizer + PDF export
    sum_resp = client.post(
        "/api/summarizer/generate",
        json={"document_id": os_doc["id"], "mode": "formula_sheet"},
    )
    assert sum_resp.status_code == 200
    summary_text = sum_resp.json()["summary"]
    assert len(summary_text) > 20

    pdf_sum = client.post(
        "/api/summarizer/export-pdf",
        json={"title": "OS Formula Sheet", "mode": "formula_sheet", "summary_text": summary_text},
    )
    assert pdf_sum.status_code == 200
    assert pdf_sum.content.startswith(b"%PDF")

    # Test Case 10: Generate and attempt quiz
    qz_resp = client.post(
        "/api/quiz/generate",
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
        json={"answers": answers, "time_taken_seconds": 95},
    )
    assert sub_resp.status_code == 200
    attempt = sub_resp.json()
    assert attempt["total_questions"] == 4
    assert 0.0 <= attempt["percentage"] <= 100.0

    # Test Case 11: Generate & update flashcards
    fc_resp = client.post(
        "/api/flashcards/generate",
        json={"document_id": os_doc["id"], "subject": "Operating Systems", "topic": "Scheduling", "count": 4},
    )
    assert fc_resp.status_code == 200
    cards = fc_resp.json()["flashcards"]
    assert len(cards) == 4
    patch_fc = client.patch(f"/api/flashcards/{cards[0]['id']}", json={"status": "known"})
    assert patch_fc.status_code == 200
    assert patch_fc.json()["flashcard"]["status"] == "known"

    # Test Case 12 & 13: Log study session and verify dashboard + progress persistence
    sess_resp = client.post(
        "/api/progress/session",
        json={"subject_name": "Operating Systems", "topic_title": "Deadlock Avoidance", "duration_minutes": 50, "activity_type": "study"},
    )
    assert sess_resp.status_code == 200

    prog = client.get("/api/progress").json()
    assert prog["summary"]["total_study_minutes"] >= 50
    assert len(prog["quiz_history"]) >= 1

    dash = client.get("/api/dashboard").json()
    assert dash["kpis"]["total_documents"] >= 3
    assert dash["kpis"]["total_notes"] >= 3
    assert dash["kpis"]["total_flashcards"] >= 4
    assert dash["kpis"]["total_quizzes_taken"] >= 1


def test_08_auth_and_settings_update(client: TestClient):
    # Settings update
    upd = client.put("/api/settings", json={"ai_provider": "groq", "daily_study_goal_hours": 4.5})
    assert upd.status_code == 200
    assert upd.json()["ai_provider"] == "groq"
    assert upd.json()["daily_study_goal_hours"] == 4.5

    # Auth register & login
    reg = client.post(
        "/api/auth/register",
        json={"name": "Priya Sharma", "email": "priya@college.edu", "password": "SecurePassword99"},
    )
    assert reg.status_code == 201
    token = reg.json()["access_token"]
    me = client.get("/api/auth/me", headers={"Authorization": f"Bearer {token}"})
    assert me.status_code == 200
    assert me.json()["email"] == "priya@college.edu"

    # Custom API key set & clear
    auth_hdr = {"Authorization": f"Bearer {token}"}
    set_key = client.put("/api/settings", headers=auth_hdr, json={"custom_gemini_key": "test-key-123"})
    assert set_key.status_code == 200
    assert set_key.json()["has_gemini_key"] is True
    clr_key = client.put("/api/settings", headers=auth_hdr, json={"clear_gemini_key": True})
    assert clr_key.status_code == 200
    assert clr_key.json()["has_gemini_key"] is False


def test_09_streaming_rag_and_notes_edit_regenerate(client: TestClient):
    docs = client.get("/api/documents").json()["documents"]
    os_doc = next(d for d in docs if "os_scheduling" in d["filename"])

    # Streaming SSE RAG endpoint
    stream_resp = client.post(
        "/api/chat/ask",
        json={
            "question": "Explain Banker's Algorithm and Coffman conditions.",
            "document_ids": [os_doc["id"]],
            "stream": True,
        },
    )
    assert stream_resp.status_code == 200
    assert "text/event-stream" in stream_resp.headers["content-type"]
    assert '"done": true' in stream_resp.text.lower()

    # Notes edit and regenerate
    notes = client.get("/api/notes").json()["notes"]
    target_note = notes[0]
    sc = target_note["structured_content"]
    sc["quick_recap"] = "Updated quick recap for exam."
    upd = client.put(
        f"/api/notes/{target_note['id']}",
        json={"title": "Edited OS Notes", "structured_content": sc},
    )
    assert upd.status_code == 200
    assert upd.json()["note"]["title"] == "Edited OS Notes"

    regen = client.post(
        f"/api/notes/{target_note['id']}/regenerate",
        json={"note_mode": "theory_only", "detail_level": "short", "language": "English"},
    )
    assert regen.status_code == 200
    assert regen.json()["note"]["note_mode"] == "theory_only"

    # Document rename
    ren = client.patch(f"/api/documents/{os_doc['id']}", json={"title": "OS Scheduling Renamed"})
    assert ren.status_code == 200
    assert ren.json()["document"]["title"] == "OS Scheduling Renamed"
