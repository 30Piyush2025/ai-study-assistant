"""AI Handwritten Notes generation service with Diagram/Theory modes, English/Hinglish, and structured notebook synthesis."""

import re
from typing import Any, Dict, List, Optional, Tuple

from app.models import UserSetting
from app.services.ai_provider import AIProviderService
from app.services.document_processor import chunk_plain_text, clean_extracted_text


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


def _fallback_structured_notes(
    source_text: str,
    title: str,
    subject: str,
    note_mode: str,
    detail_level: str,
    language: str,
    options: Dict[str, bool],
) -> Dict[str, Any]:
    """Deterministic multi-stage chunk summarizer & notebook structurer when external LLM is unavailable."""
    is_hinglish = language == "Hinglish"
    chunks = chunk_plain_text(source_text, chunk_size=1100, chunk_overlap=120)
    if not chunks:
        chunks = [{"chunk_index": 0, "content": source_text.strip() or title, "page_number": 1}]

    max_sections = 3 if detail_level == "short" else min(6, max(3, len(chunks)))
    keywords = _extract_keywords(source_text, limit=10)
    detected_formulas = _extract_formulas_from_text(source_text)

    sections: List[Dict[str, Any]] = []
    for idx, ch in enumerate(chunks[:max_sections]):
        sents = _extract_sentences(ch["content"])
        first_line = ch["content"].splitlines()[0][:65] if ch["content"].splitlines() else f"Section {idx + 1}"
        heading = first_line if len(first_line) > 6 and not first_line.endswith(".") else f"Topic {idx + 1}: {keywords[idx] if idx < len(keywords) else subject}"
        summary_text = " ".join(sents[:2]) if sents else ch["content"][:260]
        if is_hinglish:
            summary_text = f"Samjho is concept ko: {summary_text}"

        bullets = sents[1:4] if detail_level == "detailed" else sents[:2]
        if not bullets:
            bullets = [ch["content"][:180]]

        sec_obj: Dict[str, Any] = {
            "heading": heading,
            "summary": summary_text if note_mode != "diagram_only" else "",
            "key_points": bullets if note_mode != "diagram_only" else bullets[:2],
            "margin_note": (
                f"Imp: {keywords[idx % len(keywords)]} yaad rakho!"
                if (is_hinglish and keywords)
                else (f"Key focus: {keywords[idx % len(keywords)]}" if keywords else "High-yield exam concept")
            ),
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

    return {
        "title": title,
        "subject": subject,
        "note_mode": note_mode,
        "detail_level": detail_level,
        "language": language,
        "keywords": keywords if options.get("highlight_keywords", True) else [],
        "sections": sections,
        "formulas": formulas,
        "diagrams": diagrams,
        "flowchart": flowchart,
        "mindmap": mindmap,
        "exam_questions": exam_questions,
        "quick_recap": (
            f"Revision Tip: {', '.join(keywords[:4])} ko exam se pehle zaroor revise karein."
            if is_hinglish
            else f"Quick Exam Recap: Focus on {', '.join(keywords[:4]) or title} and review highlighted formulas."
        ),
    }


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
) -> Tuple[Dict[str, Any], str, Optional[str]]:
    """
    Generate structured handwritten notebook content from study material.
    Returns (structured_content, provider_used, provider_note).
    """
    opts = options or {
        "highlight_keywords": True,
        "include_formulas": True,
        "include_examples": True,
        "include_diagrams": True,
        "include_flowcharts": True,
        "include_mindmaps": True,
        "include_exam_questions": True,
    }

    cleaned = clean_extracted_text(source_text)
    chunks = chunk_plain_text(cleaned, chunk_size=2800, chunk_overlap=200)
    condensed_context = "\n\n---\n\n".join(c["content"] for c in chunks[:5])[:14000]

    ai = AIProviderService(user_settings)
    mode_desc = {
        "diagram_theory": "Rich theory notes combined with labelled diagrams, flowcharts, and mind maps",
        "theory_only": "Pure structured theory, definitions, formulas, and explanations (no diagrams)",
        "diagram_only": "Visual diagrams, flowcharts, mind maps, and ultra-concise keyword callouts",
    }.get(note_mode, "Diagram + Theory")

    lang_desc = (
        "Write in natural Indian student Hinglish (clear English technical terms mixed with easy Hindi explanatory phrasing in Roman script)."
        if language == "Hinglish"
        else "Write in clear, crisp academic English."
    )

    system = (
        "You are an expert student note-taker creating authentic handwritten-style notebook revision notes. "
        "Return ONLY valid JSON with keys: "
        "title (str), subject (str), keywords ([str]), "
        "sections ([{heading, summary, key_points:[str], margin_note, definition, example}]), "
        "formulas ([{name, formula}]), "
        "diagrams ([{title, caption, nodes:[str], mermaid}]), "
        "flowchart ({title, nodes:[{id,label}], mermaid} or null), "
        "mindmap ({center, branches:[{branch, leaves:[str]}], mermaid} or null), "
        "exam_questions ([{question, hint}]), quick_recap (str). "
        "Keep Mermaid syntax strictly valid ('flowchart LR' or 'flowchart TD', alphanumeric node IDs, quoted labels)."
    )

    prompt = (
        f"Title: {title}\nSubject: {subject}\nMode: {mode_desc}\nDetail Level: {detail_level}\n"
        f"Language: {lang_desc}\n"
        f"Options: highlight_keywords={opts.get('highlight_keywords')}, formulas={opts.get('include_formulas')}, "
        f"examples={opts.get('include_examples')}, diagrams={opts.get('include_diagrams')}, "
        f"flowcharts={opts.get('include_flowcharts')}, mindmaps={opts.get('include_mindmaps')}, "
        f"exam_questions={opts.get('include_exam_questions')}.\n\n"
        f"Source Material:\n{condensed_context}"
    )

    parsed, provider, err = ai.generate_json(prompt, system_instruction=system, temperature=0.3)
    if isinstance(parsed, dict) and isinstance(parsed.get("sections"), list) and parsed["sections"]:
        parsed["title"] = parsed.get("title") or title
        parsed["subject"] = parsed.get("subject") or subject
        parsed["note_mode"] = note_mode
        parsed["detail_level"] = detail_level
        parsed["language"] = language
        parsed["paper_style"] = paper_style
        parsed["ink_color"] = ink_color
        if note_mode == "theory_only":
            parsed["diagrams"] = []
            parsed["flowchart"] = None
            parsed["mindmap"] = None
        return parsed, provider, err

    fallback = _fallback_structured_notes(
        cleaned, title, subject, note_mode, detail_level, language, opts
    )
    fallback["paper_style"] = paper_style
    fallback["ink_color"] = ink_color
    return fallback, provider, err
