"""AI Handwritten Notes generation service with 5 note styles, Diagram/Theory modes, English/Hinglish, and structured notebook synthesis."""

import re
from typing import Any, Dict, List, Optional, Tuple

from app.models import UserSetting
from app.services.ai_provider import AIProviderService
from app.services.document_processor import chunk_plain_text, clean_extracted_text

NOTE_STYLE_GUIDES: Dict[str, Dict[str, str]] = {
    "notebook": {
        "label": "Classic Notebook",
        "pedagogy": (
            "Organize notes like an honor-student's handwritten class notebook: logical topic flow, "
            "clear conceptual explanations, crisp definitions, worked examples, and memorable margin callouts."
        ),
        "heading": "Clear, descriptive topic titles (e.g. '1. CPU Scheduling Fundamentals').",
        "summary": "Balanced 2-4 sentence intuitive explanation connecting the core idea to why it works.",
        "key_points": "Clean, scannable study bullets capturing essential rules, properties, and takeaways.",
        "margin_note": "Short exam reminder or memory hook written like a side-margin annotation.",
        "definition": "Textbook-accurate yet easy-to-memorize formal definition of the section's anchor term.",
        "example": "Concrete worked illustration, real-world analogy, or mini numerical trace.",
        "formulas": "Named equations/relations with variable meanings or quick applicability conditions.",
        "diagrams": "Annotated concept diagrams showing structural relationships between components.",
        "flowchart": "Left-to-right or top-down process/mechanism flow linking the major stages.",
        "mindmap": "Hierarchical topic map radiating from the central chapter title to sub-concepts.",
        "exam_questions": "Representative exam questions paired with concise answer-outline hints.",
        "quick_recap": "Warm 2-3 sentence end-of-page revision wrap-up highlighting must-remember ideas.",
    },
    "cornell": {
        "label": "Cornell Method",
        "pedagogy": (
            "Apply the Cornell Note-Taking System: left-column recall cues/questions (margin_note), "
            "right-column structured note-taking body (summary, key_points, definition, example), "
            "and a synthesized bottom-of-page takeaway (quick_recap)."
        ),
        "heading": "Cue-oriented section headers framed around the central question or concept cluster.",
        "summary": "Main-column synthesis explaining the concept clearly so it directly answers the margin cue.",
        "key_points": "Structured Cornell note-column bullets (abbreviated, hierarchical facts & relationships).",
        "margin_note": "A pointed Cornell Cue Question or 2-3 trigger keywords used to test recall when covering the notes.",
        "definition": "Precise anchor definition formatted for quick cue-to-definition self-testing.",
        "example": "Compact case study or worked problem placed inside the main Cornell notes column.",
        "formulas": "Key equations annotated with when to invoke them during cue review.",
        "diagrams": "Visual sketch summarizing the cue-column structure or concept hierarchy.",
        "flowchart": "Stepwise logic flow supporting the Cornell notes column.",
        "mindmap": "Cue-to-detail radial map connecting major Cornell headings to sub-notes.",
        "exam_questions": "High-probability recall prompts mirroring the Cornell cue column.",
        "quick_recap": "Authentic Cornell Bottom Summary: 2-3 dense sentences synthesizing the entire page in your own words.",
    },
    "cheat_sheet": {
        "label": "Exam Cheat Sheet",
        "pedagogy": (
            "Pack maximum high-yield exam value per line: ultra-dense facts, formulas, comparison rules, "
            "complexity/edge-case traps, and zero fluff for rapid last-minute revision."
        ),
        "heading": "Ultra-compact topic tags (e.g. 'Deadlock: 4 Coffman Rules & Avoidance').",
        "summary": "1-2 punchy high-density sentences covering only exam-tested mechanics and constraints.",
        "key_points": "Terse rule/comparison/edge-case bullets (use 'Rule:', 'Trap:', 'vs.' prefixes where helpful).",
        "margin_note": "Critical exam trap, common mistake warning, or 1-line mnemonic shortcut.",
        "definition": "1-line crisp exam-ready definition with exact keywords graders look for.",
        "example": "Mini rapid-fire numerical, edge case, or 2-line pattern showing the rule in action.",
        "formulas": "Complete high-yield formula bank with units, bounds, and special-case shortcuts.",
        "diagrams": "Compact comparison or state-transition block diagram for instant visual scanning.",
        "flowchart": "Decision tree / fast-path diagnostic flowchart for solving exam problems.",
        "mindmap": "Compressed one-glance overview tree of every subtopic on the sheet.",
        "exam_questions": "Frequently tested rapid-fire questions with tight keyword-rich answer hints.",
        "quick_recap": "One-glance last-5-minutes checklist of formulas, edge cases, and guaranteed-mark points.",
    },
    "step_by_step": {
        "label": "Step-by-Step Guide",
        "pedagogy": (
            "Teach procedurally in sequential order: break mechanisms, derivations, and problem-solving "
            "techniques into numbered, verifiable steps from inputs through final output."
        ),
        "heading": "Sequential stage titles (e.g. 'Step 1: Input Preparation', 'Step 2: Core Algorithm').",
        "summary": "Brief overview of what this stage accomplishes, its preconditions, and its output.",
        "key_points": "Ordered procedural sub-steps ('Step 1: ...', 'Step 2: ...') in strict execution order.",
        "margin_note": "Checkpoint / sanity-check tip telling the student what to verify before the next step.",
        "definition": "Clear operational definition of the procedure, rule, or transformation in this stage.",
        "example": "Walked-through step-by-step trace with concrete intermediate values.",
        "formulas": "Step-indexed equations showing how quantities evolve from step to step.",
        "diagrams": "Sequential state/pipeline diagram illustrating inputs -> transformation -> outputs.",
        "flowchart": "Strict ordered execution flowchart ('flowchart LR') capturing every stage and branch.",
        "mindmap": "Stage-by-stage breakdown tree showing sub-steps under each major phase.",
        "exam_questions": "Procedural 'Trace / Derive / Solve step-by-step' exam problems with solution steps in hint.",
        "quick_recap": "End-to-end sequential checklist summarizing Steps 1..N in exact order.",
    },
    "qa_flash": {
        "label": "Active Recall Q&A",
        "pedagogy": (
            "Structure every section around active recall and self-testing: pose probing questions first, "
            "pair them with crisp direct answers, and reinforce memory with retrieval prompts."
        ),
        "heading": "Question-framed section headers (e.g. 'Q1: How Does Round Robin Prevent Starvation?').",
        "summary": "Direct, crystal-clear model answer to the section's guiding question.",
        "key_points": "Question-and-answer recall pairs ('Q: ... -> A: ...') targeting atomic testable facts.",
        "margin_note": "Self-test retrieval prompt ('Cover & Recall: ...') challenging the student before peeking.",
        "definition": "Flashcard-ready 'What is X?' prompt paired with a sharp 1-2 sentence answer.",
        "example": "Application check ('Test Case / Scenario: ...') showing how the answer applies in practice.",
        "formulas": "Recall-friendly formula prompts showing formula name/use alongside the exact equation.",
        "diagrams": "Concept-recall diagram helping visualize how Q&A components connect.",
        "flowchart": "Cause-and-effect or question-to-answer reasoning chain flowchart.",
        "mindmap": "Topic-question map grouping related recall questions under central themes.",
        "exam_questions": "Challenging active-recall & viva questions with concise self-grading answer keys in hint.",
        "quick_recap": "Self-quiz wrap-up prompting the student to recall key concepts aloud before moving on.",
    },
}

DEFAULT_NOTE_OPTIONS: Dict[str, bool] = {
    "highlight_keywords": True,
    "include_formulas": True,
    "include_examples": True,
    "include_diagrams": True,
    "include_flowcharts": True,
    "include_mindmaps": True,
    "include_exam_questions": True,
}


def _extract_formulas_from_text(text: str) -> List[Dict[str, str]]:
    formulas: List[Dict[str, str]] = []
    for line in text.splitlines():
        clean = line.strip()
        if 5 <= len(clean) <= 120 and ("=" in clean or "->" in clean or "∑" in clean or "^" in clean):
            if clean.count("=") == 1 or any(op in clean for op in ("+", "*", "/", "∑", "√", "Δ")):
                left = clean.split("=")[0].strip()[:40]
                formulas.append({"name": f"Relation ({left})", "formula": clean})
    return formulas[:6]


def _extract_sentences(text: str) -> List[str]:
    cleaned = clean_extracted_text(text)
    sents = [s.strip() for s in re.split(r"(?<=[.!?])\s+", cleaned) if len(s.strip()) > 20]
    return sents


def _extract_keywords(text: str, limit: int = 10) -> List[str]:
    words = re.findall(r"\b[A-Z][a-zA-Z0-9\-]{3,}\b", text or "")
    freq: Dict[str, int] = {}
    for w in words:
        if w.lower() not in {"this", "that", "these", "those", "there", "which", "where", "when", "what", "however", "therefore"}:
            freq[w] = freq.get(w, 0) + 1
    ranked = sorted(freq.items(), key=lambda kv: kv[1], reverse=True)
    return [k for k, _ in ranked[:limit]]


def _build_flowchart_nodes(section_titles: List[str], keywords: List[str]) -> Dict[str, Any]:
    labels = section_titles[:5] if len(section_titles) >= 3 else (keywords[:5] or ["Input Concept", "Core Principle", "Mechanism", "Application", "Exam Insight"])
    nodes = [{"id": f"N{i+1}", "label": lbl[:36]} for i, lbl in enumerate(labels)]
    mermaid_lines = ["flowchart LR"]
    for i in range(len(nodes) - 1):
        a, b = nodes[i], nodes[i + 1]
        safe_a = a["label"].replace('"', "'")
        safe_b = b["label"].replace('"', "'")
        mermaid_lines.append(f'    {a["id"]}["{safe_a}"] --> {b["id"]}["{safe_b}"]')
    return {
        "title": "Concept Process Flowchart",
        "nodes": nodes,
        "mermaid": "\n".join(mermaid_lines),
    }


def _build_mindmap(title: str, keywords: List[str], sections: List[Dict[str, Any]]) -> Dict[str, Any]:
    branches = []
    for idx, sec in enumerate(sections[:4]):
        sub = sec.get("key_points", [])[:2]
        branches.append({
            "branch": sec.get("heading", f"Branch {idx+1}")[:32],
            "leaves": [s[:45] for s in sub] or [keywords[idx] if idx < len(keywords) else "Core Idea"],
        })
    if not branches:
        branches = [{"branch": kw[:28], "leaves": ["Definition", "Exam Use"]} for kw in (keywords[:4] or ["Core Idea", "Formula", "Example"])]

    mermaid_lines = ["flowchart TD", f'    ROOT(("{title[:30]}"))']
    for b_idx, br in enumerate(branches):
        bid = f"B{b_idx+1}"
        b_label = br["branch"].replace('"', "'")
        mermaid_lines.append(f'    ROOT --> {bid}["{b_label}"]')
        for l_idx, leaf in enumerate(br["leaves"][:2]):
            lid = f"{bid}_{l_idx+1}"
            l_label = leaf.replace('"', "'")
            mermaid_lines.append(f'    {bid} --> {lid}["{l_label}"]')

    return {
        "center": title[:40],
        "branches": branches,
        "mermaid": "\n".join(mermaid_lines),
    }


def _hinglish_prefix(is_hinglish: bool, en: str, hi: str) -> str:
    return hi if is_hinglish else en


def _normalize_note_style(note_style: Optional[str]) -> str:
    if note_style in NOTE_STYLE_GUIDES:
        return note_style
    return "notebook"


def _enforce_note_options(
    structured: Dict[str, Any],
    note_mode: str,
    options: Dict[str, bool],
) -> Dict[str, Any]:
    """Enforce disabled option toggles and note_mode restrictions consistently."""
    is_theory_only = note_mode == "theory_only"

    if not options.get("highlight_keywords", True):
        structured["keywords"] = []
    if not options.get("include_formulas", True):
        structured["formulas"] = []
    if not options.get("include_examples", True):
        for sec in structured.get("sections", []):
            if isinstance(sec, dict):
                sec["example"] = ""
    if is_theory_only or not options.get("include_diagrams", True):
        structured["diagrams"] = []
    if is_theory_only or not options.get("include_flowcharts", True):
        structured["flowchart"] = None
    if is_theory_only or not options.get("include_mindmaps", True):
        structured["mindmap"] = None
    if not options.get("include_exam_questions", True):
        structured["exam_questions"] = []

    return structured


def _build_notes_prompts(
    title: str,
    subject: str,
    note_mode: str,
    note_style: str,
    detail_level: str,
    language: str,
    options: Dict[str, bool],
    condensed_context: str,
    custom_instructions: Optional[str] = None,
) -> Tuple[str, str]:
    """Build rich pedagogical system and user prompts tailored to note_style, options, and focus instructions."""
    style_key = _normalize_note_style(note_style)
    guide = NOTE_STYLE_GUIDES[style_key]

    mode_desc = {
        "diagram_theory": (
            "diagram_theory: Rich structured explanations paired with labelled concept diagrams, "
            "process flowcharts, and mind maps."
        ),
        "theory_only": (
            "theory_only: Pure structured theory, definitions, formulas, and explanations. "
            "Set diagrams=[], flowchart=null, mindmap=null."
        ),
        "diagram_only": (
            "diagram_only: Visual-first study sheet centered on diagrams, flowcharts, mind maps, "
            "and ultra-concise keyword callouts."
        ),
    }.get(note_mode, "diagram_theory: Rich theory combined with visual diagrams.")

    detail_desc = (
        "short: Concise revision density — 3 focused sections, 2-3 punchy key_points per section, tight 1-2 sentence summaries."
        if detail_level == "short"
        else "detailed: Comprehensive exam-ready depth — 4-6 thorough sections, 3-5 rich key_points per section, full definitions and worked examples."
    )

    lang_desc = (
        "Hinglish: Write in natural Indian student Hinglish — keep all technical terms, formulas, and keywords in accurate English "
        "while framing explanations, transitions, margin notes, and recap in friendly conversational Hindi-English (Roman script, no Devanagari)."
        if language == "Hinglish"
        else "English: Write in crisp, natural, student-friendly academic English."
    )

    is_theory_only = note_mode == "theory_only"
    toggle_rules = [
        f"- highlight_keywords={options.get('highlight_keywords', True)}: "
        + ("Include 6-12 high-value keywords in `keywords`." if options.get("highlight_keywords", True) else "MUST set `keywords` to `[]`."),
        f"- include_formulas={options.get('include_formulas', True)}: "
        + ("Include key equations/relations in `formulas` (or core formal principles if non-mathematical)." if options.get("include_formulas", True) else "MUST set `formulas` to `[]`."),
        f"- include_examples={options.get('include_examples', True)}: "
        + (f"Populate `example` in every section following: {guide['example']}" if options.get("include_examples", True) else "MUST set `example` to `\"\"` in every section."),
        f"- include_diagrams={options.get('include_diagrams', True) and not is_theory_only}: "
        + (f"Include 1-2 annotated diagrams in `diagrams`: {guide['diagrams']}" if (options.get("include_diagrams", True) and not is_theory_only) else "MUST set `diagrams` to `[]`."),
        f"- include_flowcharts={options.get('include_flowcharts', True) and not is_theory_only}: "
        + (f"Populate `flowchart`: {guide['flowchart']}" if (options.get("include_flowcharts", True) and not is_theory_only) else "MUST set `flowchart` to `null`."),
        f"- include_mindmaps={options.get('include_mindmaps', True) and not is_theory_only}: "
        + (f"Populate `mindmap`: {guide['mindmap']}" if (options.get("include_mindmaps", True) and not is_theory_only) else "MUST set `mindmap` to `null`."),
        f"- include_exam_questions={options.get('include_exam_questions', True)}: "
        + (f"Include 3-5 exam questions in `exam_questions`: {guide['exam_questions']}" if options.get("include_exam_questions", True) else "MUST set `exam_questions` to `[]`."),
    ]

    system = (
        f"You are an expert academic note-taker crafting authentic handwritten-style study notes in the '{guide['label']}' style.\n"
        f"Style Pedagogy: {guide['pedagogy']}\n\n"
        "Return ONLY valid JSON (no markdown fences or commentary) with this exact schema:\n"
        "{\n"
        '  "title": "str",\n'
        '  "subject": "str",\n'
        '  "keywords": ["str"],\n'
        '  "sections": [{\n'
        '    "heading": "str",\n'
        '    "summary": "str",\n'
        '    "key_points": ["str"],\n'
        '    "margin_note": "str",\n'
        '    "definition": "str",\n'
        '    "example": "str"\n'
        "  }],\n"
        '  "formulas": [{"name": "str", "formula": "str"}],\n'
        '  "diagrams": [{"title": "str", "caption": "str", "nodes": ["str"], "mermaid": "str"}],\n'
        '  "flowchart": {"title": "str", "nodes": [{"id": "str", "label": "str"}], "mermaid": "str"} | null,\n'
        '  "mindmap": {"center": "str", "branches": [{"branch": "str", "leaves": ["str"]}], "mermaid": "str"} | null,\n'
        '  "exam_questions": [{"question": "str", "hint": "str"}],\n'
        '  "quick_recap": "str"\n'
        "}\n\n"
        "Field-by-Field Pedagogical Rules for this Style:\n"
        f"- heading: {guide['heading']}\n"
        f"- summary: {guide['summary']}\n"
        f"- key_points: {guide['key_points']}\n"
        f"- margin_note: {guide['margin_note']}\n"
        f"- definition: {guide['definition']}\n"
        f"- example: {guide['example']}\n"
        f"- formulas: {guide['formulas']}\n"
        f"- diagrams: {guide['diagrams']}\n"
        f"- flowchart: {guide['flowchart']}\n"
        f"- mindmap: {guide['mindmap']}\n"
        f"- exam_questions: {guide['exam_questions']}\n"
        f"- quick_recap: {guide['quick_recap']}\n\n"
        "Strict Mermaid Rules:\n"
        "- Every `mermaid` string MUST start with `flowchart LR` or `flowchart TD`.\n"
        "- Use strictly alphanumeric node IDs (e.g., N1, N2, B1_1) with double-quoted labels: `N1[\"Label Text\"] --> N2[\"Next Step\"]`.\n"
        "- Never leave raw unquoted brackets, parentheses, or quotes inside node label text."
    )

    clean_focus = (custom_instructions or "").strip()
    focus_block = (
        f"Student Custom Focus Instructions (prioritize heavily while staying faithful to the source):\n{clean_focus}\n\n"
        if clean_focus
        else ""
    )

    prompt = (
        f"Title: {title}\n"
        f"Subject: {subject}\n"
        f"Note Style: {style_key} ({guide['label']})\n"
        f"Note Mode: {mode_desc}\n"
        f"Detail Level: {detail_desc}\n"
        f"Language: {lang_desc}\n\n"
        f"Option Toggles (follow strictly):\n" + "\n".join(toggle_rules) + "\n\n"
        f"{focus_block}"
        f"Source Material:\n{condensed_context}"
    )
    return system, prompt


def _fallback_structured_notes(
    source_text: str,
    title: str,
    subject: str,
    note_mode: str,
    detail_level: str,
    language: str,
    options: Dict[str, bool],
    note_style: str = "notebook",
    custom_instructions: Optional[str] = None,
) -> Dict[str, Any]:
    """Deterministic multi-stage chunk summarizer & notebook structurer when external LLM is unavailable."""
    style_key = _normalize_note_style(note_style)
    is_hinglish = language == "Hinglish"
    chunks = chunk_plain_text(source_text, chunk_size=1100, chunk_overlap=120)
    if not chunks:
        chunks = [{"chunk_index": 0, "content": source_text.strip() or title, "page_number": 1}]

    max_sections = 3 if detail_level == "short" else min(6, max(3, len(chunks)))
    keywords = _extract_keywords(source_text, limit=10)
    detected_formulas = _extract_formulas_from_text(source_text)
    clean_focus = (custom_instructions or "").strip()

    sections: List[Dict[str, Any]] = []
    for idx, ch in enumerate(chunks[:max_sections]):
        sents = _extract_sentences(ch["content"])
        first_line = ch["content"].splitlines()[0][:65] if ch["content"].splitlines() else f"Section {idx + 1}"
        kw = keywords[idx % len(keywords)] if keywords else subject
        base_heading = first_line if len(first_line) > 6 and not first_line.endswith(".") else f"Topic {idx + 1}: {kw}"
        summary_text = " ".join(sents[:2]) if sents else ch["content"][:260]
        if is_hinglish:
            summary_text = f"Samjho is concept ko: {summary_text}"

        raw_bullets = sents[1:4] if detail_level == "detailed" else sents[:2]
        if not raw_bullets:
            raw_bullets = [ch["content"][:180]]

        if style_key == "cornell":
            heading = f"Cornell Cue {idx + 1}: {base_heading}"
            margin_note = (
                f"Cue Sawal: {kw} kya hai aur exam mein kyun zaroori hai?"
                if is_hinglish
                else f"Cue Question: What is {kw} and why does it matter?"
            )
            bullets = [f"Note: {b}" for b in raw_bullets]
        elif style_key == "cheat_sheet":
            heading = f"Cheat Sheet — {base_heading}"
            margin_note = (
                f"Exam Trap: {kw} ke edge cases aur units dhyaan rakho!"
                if is_hinglish
                else f"Exam Trap / Shortcut: Watch {kw} boundary rules!"
            )
            bullets = [f"Rule {b_i + 1}: {b[:115]}" for b_i, b in enumerate(raw_bullets)]
        elif style_key == "step_by_step":
            heading = f"Step {idx + 1}: {base_heading}"
            margin_note = (
                f"Step {idx + 1} Check: {kw} verify karke next step par jao."
                if is_hinglish
                else f"Checkpoint {idx + 1}: Verify {kw} before moving to Step {idx + 2}."
            )
            bullets = [f"Step {idx + 1}.{b_i + 1}: {b}" for b_i, b in enumerate(raw_bullets)]
        elif style_key == "qa_flash":
            heading = f"Q&A Drill {idx + 1}: {base_heading}"
            margin_note = (
                f"Self-Test: Bina dekhe {kw} ka concept recall karo!"
                if is_hinglish
                else f"Self-Test Prompt: Cover notes & recall {kw}!"
            )
            bullets = [f"Q: How does {kw} work here? -> A: {b}" for b in raw_bullets]
        else:
            heading = base_heading
            margin_note = (
                f"Imp: {kw} yaad rakho!"
                if (is_hinglish and keywords)
                else (f"Key focus: {kw}" if keywords else "High-yield exam concept")
            )
            bullets = raw_bullets

        sec_obj: Dict[str, Any] = {
            "heading": heading,
            "summary": summary_text if note_mode != "diagram_only" else "",
            "key_points": bullets if note_mode != "diagram_only" else bullets[:2],
            "margin_note": margin_note,
            "definition": sents[0][:220] if sents and note_mode != "diagram_only" else "",
            "example": (
                (_hinglish_prefix(is_hinglish, "Worked Example: ", "Udaharan (Example): ") + sents[-1][:200])
                if options.get("include_examples", True) and len(sents) > 2
                else ""
            ),
        }
        sections.append(sec_obj)

    section_titles = [s["heading"] for s in sections]
    flowchart = _build_flowchart_nodes(section_titles, keywords) if (options.get("include_flowcharts", True) and note_mode != "theory_only") else None
    mindmap = _build_mindmap(title, keywords, sections) if (options.get("include_mindmaps", True) and note_mode != "theory_only") else None

    diagrams: List[Dict[str, Any]] = []
    if options.get("include_diagrams", True) and note_mode != "theory_only":
        diagrams.append({
            "title": f"{title[:35]} — Visual Concept Diagram",
            "caption": "Hand-sketched architectural relationships extracted from source material.",
            "nodes": [s["heading"][:28] for s in sections[:4]],
            "mermaid": flowchart["mermaid"] if flowchart else _build_flowchart_nodes(section_titles, keywords)["mermaid"],
        })

    formulas = detected_formulas if options.get("include_formulas", True) else []
    if options.get("include_formulas", True) and not formulas and note_mode != "diagram_only":
        formulas = [{"name": "Core Principle Summary", "formula": f"Mastery = Concept Clarity ({keywords[0] if keywords else subject}) + Practice"}]

    exam_questions = []
    if options.get("include_exam_questions", True):
        for i, sec in enumerate(sections[:3], start=1):
            q_prefix = "Explain in detail" if not is_hinglish else "Exam ke liye explain karo"
            exam_questions.append({
                "question": f"Q{i}. {q_prefix}: {sec['heading']}?",
                "hint": sec["key_points"][0][:140] if sec["key_points"] else sec["summary"][:140],
            })

    kw_summary = ", ".join(keywords[:4]) or title
    if style_key == "cornell":
        quick_recap = (
            f"Cornell Bottom Summary: {kw_summary} ke main cues aur definitions ko apni language mein revise karein."
            if is_hinglish
            else f"Cornell Bottom Summary: Review how {kw_summary} connect across the cue column and summarize each in 1 line."
        )
    elif style_key == "cheat_sheet":
        quick_recap = (
            f"One-Glance Cheat Sheet: Exam hall se pehle {kw_summary} aur formulas fast scan karein."
            if is_hinglish
            else f"One-Glance Cheat Sheet: Memorize {kw_summary}, key boundary rules, and high-yield formulas."
        )
    elif style_key == "step_by_step":
        quick_recap = (
            f"Step-by-Step Recap: Steps 1-{len(sections)} ({kw_summary}) ko exact sequence mein practice karein."
            if is_hinglish
            else f"Step-by-Step Sequence Recap: Follow Steps 1-{len(sections)} covering {kw_summary} in strict order."
        )
    elif style_key == "qa_flash":
        quick_recap = (
            f"Active Recall Drill: {kw_summary} par khud se Q&A test lein jab tak bina dekhe yaad na ho."
            if is_hinglish
            else f"Active Recall Drill: Self-test aloud on {kw_summary} until every Q&A pair is automatic."
        )
    else:
        quick_recap = (
            f"Revision Tip: {kw_summary} ko exam se pehle zaroor revise karein."
            if is_hinglish
            else f"Quick Exam Recap: Focus on {kw_summary} and review highlighted formulas."
        )

    if clean_focus:
        quick_recap = f"{quick_recap} Focus: {clean_focus[:140]}"

    result: Dict[str, Any] = {
        "title": title,
        "subject": subject,
        "note_mode": note_mode,
        "note_style": style_key,
        "detail_level": detail_level,
        "language": language,
        "keywords": keywords if options.get("highlight_keywords", True) else [],
        "sections": sections,
        "formulas": formulas,
        "diagrams": diagrams,
        "flowchart": flowchart,
        "mindmap": mindmap,
        "exam_questions": exam_questions,
        "quick_recap": quick_recap,
    }
    if clean_focus:
        result["custom_instructions"] = clean_focus

    return _enforce_note_options(result, note_mode, options)


def generate_handwritten_notes(
    source_text: str,
    title: str,
    subject: str,
    note_mode: str = "diagram_theory",
    detail_level: str = "detailed",
    language: str = "English",
    paper_style: str = "ruled",
    ink_color: str = "blue",
    options: Optional[Dict[str, bool]] = None,
    user_settings: Optional[UserSetting] = None,
    note_style: str = "notebook",
    custom_instructions: Optional[str] = None,
) -> Tuple[Dict[str, Any], str, Optional[str]]:
    """
    Generate structured handwritten notebook content from study material.
    Returns (structured_content, provider_used, provider_note).
    """
    opts: Dict[str, bool] = {**DEFAULT_NOTE_OPTIONS, **(options or {})}
    style_key = _normalize_note_style(note_style)
    clean_focus = (custom_instructions or "").strip() or None

    cleaned = clean_extracted_text(source_text)
    chunks = chunk_plain_text(cleaned, chunk_size=2800, chunk_overlap=200)
    condensed_context = "\n\n---\n\n".join(c["content"] for c in chunks[:5])[:14000]

    ai = AIProviderService(user_settings)
    system, prompt = _build_notes_prompts(
        title=title,
        subject=subject,
        note_mode=note_mode,
        note_style=style_key,
        detail_level=detail_level,
        language=language,
        options=opts,
        condensed_context=condensed_context,
        custom_instructions=clean_focus,
    )

    parsed, provider, err = ai.generate_json(prompt, system_instruction=system, temperature=0.3)
    if isinstance(parsed, dict) and isinstance(parsed.get("sections"), list) and parsed["sections"]:
        parsed["title"] = parsed.get("title") or title
        parsed["subject"] = parsed.get("subject") or subject
        parsed["note_mode"] = note_mode
        parsed["note_style"] = style_key
        parsed["detail_level"] = detail_level
        parsed["language"] = language
        parsed["paper_style"] = paper_style
        parsed["ink_color"] = ink_color
        if clean_focus:
            parsed["custom_instructions"] = clean_focus
        _enforce_note_options(parsed, note_mode, opts)
        return parsed, provider, err

    fallback = _fallback_structured_notes(
        cleaned,
        title,
        subject,
        note_mode,
        detail_level,
        language,
        opts,
        note_style=style_key,
        custom_instructions=clean_focus,
    )
    fallback["paper_style"] = paper_style
    fallback["ink_color"] = ink_color
    return fallback, provider, err
