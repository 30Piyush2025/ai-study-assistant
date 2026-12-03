"""Syllabus structuring and deterministic Python study schedule generator."""

import math
import re
from datetime import date, timedelta
from typing import Any, Dict, List, Optional, Tuple

from sqlalchemy.orm import Session

from app.models import StudySchedule, Subject, Syllabus, Topic, Unit, UserSetting
from app.services.ai_provider import AIProviderService

DIFFICULTY_WEIGHTS = {
    "easy": 1.0,
    "medium": 1.5,
    "hard": 2.2,
}

SUBJECT_COLORS = [
    "#6366f1", "#0ea5e9", "#10b981", "#f59e0b", "#ec4899", "#8b5cf6", "#14b8a6"
]


def _heuristic_parse_syllabus(raw_text: str, title: str, default_difficulty: str = "medium") -> List[Dict[str, Any]]:
    """Parse pasted or PDF-extracted syllabus text into Subject -> Unit -> Topic -> Subtopic."""
    lines = [re.sub(r"\s+", " ", ln).strip() for ln in (raw_text or "").splitlines() if ln.strip()]
    if not lines:
        return [{
            "name": title or "Core Subject",
            "units": [{
                "title": "Unit 1: Core Foundations",
                "topics": [{
                    "title": title or "Core Topic Overview",
                    "subtopics": ["Key Concepts", "Problem Solving"],
                    "difficulty": default_difficulty,
                }],
            }],
        }]

    subjects: List[Dict[str, Any]] = []
    current_subject: Optional[Dict[str, Any]] = None
    current_unit: Optional[Dict[str, Any]] = None

    subject_re = re.compile(r"^(?:subject|course|paper)\s*[:\-]\s*(.+)$", re.IGNORECASE)
    unit_re = re.compile(r"^(?:unit|module|chapter|section)\s*[\dIVXLC]*\s*[:\-.\s]*(.+)$", re.IGNORECASE)

    def ensure_subject(name: str) -> Dict[str, Any]:
        nonlocal current_subject, current_unit
        current_subject = {"name": name.strip()[:180], "units": []}
        subjects.append(current_subject)
        current_unit = None
        return current_subject

    def ensure_unit(unit_title: str) -> Dict[str, Any]:
        nonlocal current_unit
        if current_subject is None:
            ensure_subject(title or "General Subject")
        current_unit = {"title": unit_title.strip()[:220], "topics": []}
        current_subject["units"].append(current_unit)
        return current_unit

    for line in lines:
        sm = subject_re.match(line)
        if sm:
            ensure_subject(sm.group(1))
            continue

        um = unit_re.match(line)
        if um:
            ensure_unit(line)
            continue

        # Detect difficulty tags inline like [hard] or (easy)
        diff = default_difficulty
        diff_match = re.search(r"[\[(](easy|medium|hard)[\])]", line, re.IGNORECASE)
        if diff_match:
            diff = diff_match.group(1).lower()
            line = re.sub(r"\s*[\[(](easy|medium|hard)[\])]\s*", " ", line, flags=re.IGNORECASE).strip()

        clean_line = re.sub(r"^[\-\*\u2022\d\.\)]+\s*", "", line).strip()
        if not clean_line:
            continue

        if current_unit is None:
            ensure_unit("Unit 1: Syllabus Topics")

        # Split subtopics by colon, semicolon, or comma when appropriate
        if ":" in clean_line:
            t_part, sub_part = clean_line.split(":", 1)
            subtopics = [s.strip() for s in re.split(r"[,;]", sub_part) if s.strip()]
            topic_title = t_part.strip()
        elif ";" in clean_line:
            parts = [p.strip() for p in clean_line.split(";") if p.strip()]
            topic_title = parts[0]
            subtopics = parts[1:]
        else:
            topic_title = clean_line
            subtopics = []

        if len(topic_title) > 2:
            # Estimate difficulty heuristically if not explicitly tagged
            if not diff_match and any(kw in topic_title.lower() for kw in ("advanced", "theorem", "derivation", "architecture", "algorithm", "optimization", "calculus", "quantum")):
                diff = "hard"
            current_unit["topics"].append({
                "title": topic_title[:240],
                "subtopics": subtopics[:8],
                "difficulty": diff,
            })

    # Clean empty units
    for subj in subjects:
        subj["units"] = [u for u in subj["units"] if u["topics"]]
        if not subj["units"]:
            subj["units"] = [{
                "title": "Unit 1: Core Concepts",
                "topics": [{"title": subj["name"], "subtopics": [], "difficulty": default_difficulty}],
            }]

    return subjects or [{
        "name": title or "Core Subject",
        "units": [{"title": "Unit 1", "topics": [{"title": title or "Overview", "subtopics": [], "difficulty": default_difficulty}]}],
    }]


def extract_structured_syllabus(
    raw_text: str,
    title: str,
    default_difficulty: str = "medium",
    user_settings: Optional[UserSetting] = None,
) -> Tuple[List[Dict[str, Any]], str]:
    """Use configured AI provider to extract Subject -> Unit -> Topic -> Subtopic -> Difficulty, with local fallback."""
    if not raw_text.strip():
        return _heuristic_parse_syllabus("", title, default_difficulty), "local_parser"

    ai = AIProviderService(user_settings)
    system = (
        "You are an academic curriculum parser. Extract a strict JSON object with key 'subjects': "
        "[{\"name\": str, \"units\": [{\"title\": str, \"topics\": [{\"title\": str, \"subtopics\": [str], "
        "\"difficulty\": \"easy\"|\"medium\"|\"hard\"}]}]}]. Never invent unrelated subjects."
    )
    prompt = f"Syllabus Title: {title}\nDefault Difficulty: {default_difficulty}\n\nSyllabus Content:\n{raw_text[:18000]}"
    parsed, prov, _err = ai.generate_json(prompt, system_instruction=system, temperature=0.15)
    if isinstance(parsed, dict) and isinstance(parsed.get("subjects"), list) and parsed["subjects"]:
        cleaned_subjects: List[Dict[str, Any]] = []
        for s in parsed["subjects"]:
            if not isinstance(s, dict) or not s.get("name"):
                continue
            units_out = []
            for u in s.get("units") or []:
                if not isinstance(u, dict) or not u.get("title"):
                    continue
                topics_out = []
                for t in u.get("topics") or []:
                    if not isinstance(t, dict) or not t.get("title"):
                        continue
                    diff = str(t.get("difficulty", default_difficulty)).lower()
                    if diff not in DIFFICULTY_WEIGHTS:
                        diff = default_difficulty
                    subs = [str(st).strip() for st in (t.get("subtopics") or []) if str(st).strip()]
                    topics_out.append({
                        "title": str(t["title"])[:240],
                        "subtopics": subs[:8],
                        "difficulty": diff,
                    })
                if topics_out:
                    units_out.append({"title": str(u["title"])[:220], "topics": topics_out})
            if units_out:
                cleaned_subjects.append({"name": str(s["name"])[:180], "units": units_out})
        if cleaned_subjects:
            return cleaned_subjects, prov

    return _heuristic_parse_syllabus(raw_text, title, default_difficulty), "local_parser"


def generate_deterministic_schedule(
    db: Session,
    user_id: int,
    syllabus: Syllabus,
    topics_with_subjects: List[Tuple[Topic, str]],
    start_date: Optional[date] = None,
) -> Dict[str, Any]:
    """
    Deterministic Python study timetable generator:
    - Computes exact day range from start_date to exam_date.
    - Reserves final 15-20% of days for revision & mock tests.
    - Allocates hours proportionally to topic difficulty weights.
    - Inserts realistic break durations and daily hour caps.
    """
    today = start_date or date.today()
    exam_date = syllabus.exam_date
    total_days = max(1, (exam_date - today).days)

    # Reserve final 15-20% for revision & mock tests (minimum 1 day when total_days >= 3)
    if total_days >= 3:
        revision_days = max(1, int(math.ceil(total_days * 0.18)))
        if revision_days >= total_days:
            revision_days = max(1, total_days // 5)
    else:
        revision_days = 0

    study_days_count = max(1, total_days - revision_days)
    daily_hours = max(0.5, float(syllabus.daily_hours or 3.0))

    total_study_budget = study_days_count * daily_hours
    total_weight = sum(DIFFICULTY_WEIGHTS.get(t.difficulty, 1.5) for t, _ in topics_with_subjects) or 1.0

    # Calculate per-topic estimated hours proportional to weight
    topic_queue: List[Dict[str, Any]] = []
    for topic, subject_name in topics_with_subjects:
        weight = DIFFICULTY_WEIGHTS.get(topic.difficulty, 1.5)
        raw_hours = (weight / total_weight) * total_study_budget
        # Clamp reasonable per-topic session blocks between 0.5h and max(2.0, daily_hours)
        est_hours = round(max(0.5, raw_hours), 2)
        topic.estimated_hours = est_hours
        # Split oversized topics into multiple realistic sessions of <= 2.0h
        remaining = est_hours
        part = 1
        while remaining > 0.05:
            block = round(min(2.0, remaining, daily_hours), 2)
            label = topic.title if est_hours <= 2.0 else f"{topic.title} (Part {part})"
            topic_queue.append({
                "topic": topic,
                "subject_name": subject_name,
                "title": label,
                "hours": block,
                "difficulty": topic.difficulty,
            })
            remaining = round(remaining - block, 2)
            part += 1

    # Remove existing schedule rows for this syllabus before regenerating
    db.query(StudySchedule).filter(StudySchedule.syllabus_id == syllabus.id).delete()

    created_rows: List[StudySchedule] = []
    day_idx = 0
    used_today = 0.0
    hour_cursor = 9.0

    for item in topic_queue:
        if used_today + item["hours"] > daily_hours + 0.01 and used_today > 0:
            day_idx = min(study_days_count - 1, day_idx + 1)
            used_today = 0.0
            hour_cursor = 9.0

        sched_date = today + timedelta(days=day_idx)
        start_h = int(hour_cursor)
        start_m = int(round((hour_cursor - start_h) * 60))
        if start_m >= 60:
            start_h += 1
            start_m -= 60
        start_str = f"{start_h % 24:02d}:{start_m:02d}"
        brk = 15 if item["hours"] >= 1.5 else 10

        row = StudySchedule(
            user_id=user_id,
            syllabus_id=syllabus.id,
            topic_id=item["topic"].id,
            scheduled_date=sched_date,
            start_time=start_str,
            duration_hours=item["hours"],
            break_minutes=brk,
            session_type="study",
            title=item["title"],
            subject_name=item["subject_name"],
            difficulty=item["difficulty"],
            status="completed" if item["topic"].is_completed else "pending",
        )
        db.add(row)
        created_rows.append(row)

        used_today += item["hours"]
        hour_cursor += item["hours"] + (brk / 60.0)

    # Add revision & mock test sessions in the final 15-20% window
    unique_subjects = list(dict.fromkeys(subj for _, subj in topics_with_subjects)) or ["All Subjects"]
    for rev_offset in range(revision_days):
        rev_date = today + timedelta(days=study_days_count + rev_offset)
        is_last = rev_offset == revision_days - 1
        subj_label = unique_subjects[rev_offset % len(unique_subjects)]
        row = StudySchedule(
            user_id=user_id,
            syllabus_id=syllabus.id,
            topic_id=None,
            scheduled_date=rev_date,
            start_time="09:00",
            duration_hours=daily_hours,
            break_minutes=20,
            session_type="mock_test" if is_last else "revision",
            title=(
                f"Full Mock Exam & Error Analysis — {syllabus.title}"
                if is_last
                else f"Active Recall & High-Yield Revision: {subj_label}"
            ),
            subject_name=subj_label,
            difficulty="hard" if is_last else "medium",
            status="pending",
        )
        db.add(row)
        created_rows.append(row)

    db.commit()
    return {
        "total_days": total_days,
        "study_days": study_days_count,
        "revision_days": revision_days,
        "revision_percentage": round((revision_days / total_days) * 100, 1),
        "total_sessions": len(created_rows),
    }


def reschedule_missed_topics(
    db: Session,
    user_id: int,
    syllabus_id: Optional[int] = None,
    from_date: Optional[date] = None,
) -> Dict[str, Any]:
    """
    Automatically redistribute missed or overdue pending study sessions across
    available days between from_date and the exam's revision window.
    """
    ref_date = from_date or date.today()
    q = db.query(StudySchedule).filter(
        StudySchedule.user_id == user_id,
        StudySchedule.session_type == "study",
    )
    if syllabus_id is not None:
        q = q.filter(StudySchedule.syllabus_id == syllabus_id)

    all_sessions = q.order_by(StudySchedule.scheduled_date.asc(), StudySchedule.id.asc()).all()
    overdue_or_missed = [
        s for s in all_sessions
        if s.status == "missed" or (s.status == "pending" and s.scheduled_date < ref_date)
    ]

    if not overdue_or_missed:
        return {"rescheduled_count": 0, "message": "No missed or overdue study sessions found."}

    # Determine available target dates per syllabus
    syllabi_map: Dict[int, Syllabus] = {}
    for s in overdue_or_missed:
        if s.syllabus_id not in syllabi_map:
            syl = db.query(Syllabus).filter(Syllabus.id == s.syllabus_id).first()
            if syl:
                syllabi_map[s.syllabus_id] = syl

    # Compute current load per (syllabus_id, date) for future pending sessions
    future_load: Dict[Tuple[int, date], float] = {}
    for s in all_sessions:
        if s.status == "pending" and s.scheduled_date >= ref_date:
            key = (s.syllabus_id, s.scheduled_date)
            future_load[key] = future_load.get(key, 0.0) + s.duration_hours

    rescheduled_count = 0
    for session in overdue_or_missed:
        syl = syllabi_map.get(session.syllabus_id)
        if not syl:
            continue
        cap = float(syl.daily_hours or 3.0) + 1.0  # Allow slight catch-up elasticity (+1h)
        days_left = max(1, (syl.exam_date - ref_date).days)
        placed = False
        for offset in range(days_left):
            cand = ref_date + timedelta(days=offset)
            load = future_load.get((syl.id, cand), 0.0)
            if load + session.duration_hours <= cap:
                session.scheduled_date = cand
                session.status = "pending"
                session.notes = (session.notes + " [Auto-rescheduled]").strip()
                future_load[(syl.id, cand)] = load + session.duration_hours
                placed = True
                break
        if not placed:
            # Place on the day before exam_date as fallback
            fallback_day = max(ref_date, syl.exam_date - timedelta(days=1))
            session.scheduled_date = fallback_day
            session.status = "pending"
            session.notes = (session.notes + " [Catch-up priority]").strip()
        rescheduled_count += 1

    db.commit()
    return {
        "rescheduled_count": rescheduled_count,
        "message": f"Successfully redistributed {rescheduled_count} missed/overdue topic session(s).",
    }
