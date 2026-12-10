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

    parsed_topics_count = 0
    for line in lines:
        if re.match(r"^\[Page\s+\d+\]$", line, re.IGNORECASE):
            continue
        if line.startswith(("http://", "https://", "{", "}", "[", "]", "\"")) or line.endswith((",", "{", "[")):
            continue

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
        if not clean_line or len(clean_line) < 4:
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

        if len(topic_title) > 3 and parsed_topics_count < 36:
            # Estimate difficulty heuristically if not explicitly tagged
            if not diff_match and any(kw in topic_title.lower() for kw in ("advanced", "theorem", "derivation", "architecture", "algorithm", "optimization", "calculus", "quantum")):
                diff = "hard"
            current_unit["topics"].append({
                "title": topic_title[:240],
                "subtopics": subtopics[:8],
                "difficulty": diff,
            })
            parsed_topics_count += 1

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


def _parse_start_hour(start_time: str) -> float:
    try:
        hh, mm = str(start_time or "09:00").split(":", 1)
        return int(hh) + (int(mm) / 60.0)
    except Exception:
        return 9.0


def _find_non_conflicting_start(
    occupied_slots: List[Tuple[float, float]],
    duration_hours: float,
    preferred_start: float = 9.0,
) -> float:
    """Find the earliest non-overlapping start hour given existing (start, end) intervals."""
    cursor = preferred_start
    for s_start, s_end in sorted(occupied_slots):
        if cursor + duration_hours <= s_start + 0.01:
            break
        if cursor < s_end:
            cursor = s_end + (10.0 / 60.0)
    return min(cursor, 22.0)


def generate_deterministic_schedule(
    db: Session,
    user_id: str,
    syllabus: Syllabus,
    topics_with_subjects: List[Tuple[Topic, str]],
    start_date: Optional[date] = None,
    rest_weekdays: Optional[List[int]] = None,
) -> Dict[str, Any]:
    """
    Deterministic Python study timetable generator:
    - Computes exact day range from start_date to exam_date, respecting rest_weekdays.
    - Reserves final 15-20% of days for revision & mock tests.
    - Allocates hours proportionally to topic difficulty weights.
    - Prevents cross-syllabus time-slot collisions for the same user.
    """
    today = start_date or date.today()
    exam_date = syllabus.exam_date
    total_days = max(1, (exam_date - today).days)
    rest_set = {int(d) % 7 for d in (rest_weekdays or [])}

    # Reserve final 15-20% for revision & mock tests (minimum 1 day when total_days >= 3)
    if total_days >= 3:
        revision_days = max(1, int(math.ceil(total_days * 0.18)))
        if revision_days >= total_days:
            revision_days = max(1, total_days // 5)
    else:
        revision_days = 0

    study_days_count = max(1, total_days - revision_days)
    candidate_study_dates = [
        today + timedelta(days=offset)
        for offset in range(study_days_count)
        if (today + timedelta(days=offset)).weekday() not in rest_set
    ]
    if not candidate_study_dates:
        candidate_study_dates = [today + timedelta(days=offset) for offset in range(study_days_count)]

    daily_hours = max(0.5, float(syllabus.daily_hours or 3.0))

    total_study_budget = len(candidate_study_dates) * daily_hours
    total_weight = sum(DIFFICULTY_WEIGHTS.get(t.difficulty, 1.5) for t, _ in topics_with_subjects) or 1.0

    # Calculate per-topic estimated hours proportional to weight
    topic_queue: List[Dict[str, Any]] = []
    for topic, subject_name in topics_with_subjects:
        weight = DIFFICULTY_WEIGHTS.get(topic.difficulty, 1.5)
        raw_hours = (weight / total_weight) * total_study_budget
        est_hours = round(max(0.5, raw_hours), 2)
        topic.estimated_hours = est_hours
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

    # Load existing cross-syllabus sessions for collision avoidance
    existing_other = (
        db.query(StudySchedule)
        .filter(
            StudySchedule.user_id == user_id,
            StudySchedule.syllabus_id != syllabus.id,
            StudySchedule.scheduled_date >= today,
            StudySchedule.scheduled_date <= exam_date,
        )
        .all()
    )
    occupied_by_day: Dict[date, List[Tuple[float, float]]] = {}
    for ex in existing_other:
        st = _parse_start_hour(ex.start_time)
        en = st + float(ex.duration_hours or 1.0) + (float(ex.break_minutes or 10) / 60.0)
        occupied_by_day.setdefault(ex.scheduled_date, []).append((st, en))

    created_rows: List[StudySchedule] = []
    day_idx = 0
    used_today = 0.0

    for item in topic_queue:
        if used_today + item["hours"] > daily_hours + 0.01 and used_today > 0:
            day_idx = min(len(candidate_study_dates) - 1, day_idx + 1)
            used_today = 0.0

        sched_date = candidate_study_dates[day_idx]
        day_slots = occupied_by_day.setdefault(sched_date, [])
        hour_cursor = _find_non_conflicting_start(day_slots, item["hours"], preferred_start=9.0)
        start_h = int(hour_cursor)
        start_m = int(round((hour_cursor - start_h) * 60))
        if start_m >= 60:
            start_h += 1
            start_m -= 60
        start_str = f"{start_h % 24:02d}:{start_m:02d}"
        brk = 15 if item["hours"] >= 1.5 else 10
        day_slots.append((hour_cursor, hour_cursor + item["hours"] + (brk / 60.0)))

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

    # Add revision & mock test sessions in the final 15-20% window
    unique_subjects = list(dict.fromkeys(subj for _, subj in topics_with_subjects)) or ["All Subjects"]
    for rev_offset in range(revision_days):
        rev_date = today + timedelta(days=study_days_count + rev_offset)
        is_last = rev_offset == revision_days - 1
        subj_label = unique_subjects[rev_offset % len(unique_subjects)]
        day_slots = occupied_by_day.setdefault(rev_date, [])
        rev_start = _find_non_conflicting_start(day_slots, daily_hours, preferred_start=9.0)
        rh = int(rev_start)
        rm = int(round((rev_start - rh) * 60))
        rev_start_str = f"{rh % 24:02d}:{rm:02d}"
        day_slots.append((rev_start, rev_start + daily_hours))

        row = StudySchedule(
            user_id=user_id,
            syllabus_id=syllabus.id,
            topic_id=None,
            scheduled_date=rev_date,
            start_time=rev_start_str,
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
        "study_days": len(candidate_study_dates),
        "revision_days": revision_days,
        "revision_percentage": round((revision_days / total_days) * 100, 1),
        "total_sessions": len(created_rows),
    }


def reschedule_missed_topics(
    db: Session,
    user_id: str,
    syllabus_id: Optional[int] = None,
    from_date: Optional[date] = None,
) -> Dict[str, Any]:
    """
    Automatically redistribute missed or overdue study, revision, and mock_test sessions
    across available days between from_date and exam_date without slot collisions.
    """
    ref_date = from_date or date.today()
    q = db.query(StudySchedule).filter(
        StudySchedule.user_id == user_id,
        StudySchedule.session_type.in_(["study", "revision", "mock_test"]),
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

    needed_syl_ids = {s.syllabus_id for s in overdue_or_missed if s.syllabus_id}
    syllabi_map: Dict[int, Syllabus] = (
        {
            syl.id: syl
            for syl in db.query(Syllabus).filter(Syllabus.id.in_(needed_syl_ids)).all()
        }
        if needed_syl_ids
        else {}
    )

    # Compute global load and occupied time intervals across all user sessions from ref_date onward
    all_user_future = (
        db.query(StudySchedule)
        .filter(
            StudySchedule.user_id == user_id,
            StudySchedule.status == "pending",
            StudySchedule.scheduled_date >= ref_date,
        )
        .all()
    )
    future_load: Dict[Tuple[int, date], float] = {}
    occupied_by_day: Dict[date, List[Tuple[float, float]]] = {}
    for s in all_user_future:
        key = (s.syllabus_id, s.scheduled_date)
        future_load[key] = future_load.get(key, 0.0) + s.duration_hours
        st = _parse_start_hour(s.start_time)
        occupied_by_day.setdefault(s.scheduled_date, []).append((st, st + s.duration_hours + (s.break_minutes / 60.0)))

    def _fmt_hhmm(val: float) -> str:
        hh = int(val)
        mm = int(round((val - hh) * 60))
        if mm >= 60:
            hh += 1
            mm -= 60
        return f"{hh % 24:02d}:{mm:02d}"

    rescheduled_count = 0
    for session in overdue_or_missed:
        syl = syllabi_map.get(session.syllabus_id)
        if not syl:
            continue
        cap = float(syl.daily_hours or 3.0) + 1.0
        days_left = max(1, (syl.exam_date - ref_date).days + 1)
        placed = False
        for offset in range(days_left):
            cand = ref_date + timedelta(days=offset)
            load = future_load.get((syl.id, cand), 0.0)
            if load + session.duration_hours <= cap:
                slots = occupied_by_day.setdefault(cand, [])
                new_start = _find_non_conflicting_start(slots, session.duration_hours)
                session.scheduled_date = cand
                session.start_time = _fmt_hhmm(new_start)
                session.status = "pending"
                if "[Auto-rescheduled]" not in (session.notes or ""):
                    session.notes = ((session.notes or "") + " [Auto-rescheduled]").strip()
                future_load[(syl.id, cand)] = load + session.duration_hours
                slots.append((new_start, new_start + session.duration_hours))
                placed = True
                break
        if not placed:
            fallback_day = max(ref_date, syl.exam_date)
            slots = occupied_by_day.setdefault(fallback_day, [])
            new_start = _find_non_conflicting_start(slots, session.duration_hours)
            session.scheduled_date = fallback_day
            session.start_time = _fmt_hhmm(new_start)
            session.status = "pending"
            if "[Catch-up priority]" not in (session.notes or ""):
                session.notes = ((session.notes or "") + " [Catch-up priority]").strip()
            slots.append((new_start, new_start + session.duration_hours))
        rescheduled_count += 1

    db.commit()
    return {
        "rescheduled_count": rescheduled_count,
        "message": f"Successfully redistributed {rescheduled_count} missed/overdue session(s).",
    }
