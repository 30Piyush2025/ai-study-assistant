"""AI Summarizer, Quiz Generator/Grader, and Flashcard Generation services."""

import re
from typing import Any, Dict, List, Optional, Tuple

from app.models import UserSetting
from app.services.ai_provider import AIProviderService
from app.services.document_processor import clean_extracted_text


def _split_sentences(text: str) -> List[str]:
    cleaned = clean_extracted_text(text)
    return [s.strip() for s in re.split(r"(?<=[.!?])\s+", cleaned) if len(s.strip()) > 20]


def generate_summary(
    source_text: str,
    title: str,
    mode: str,
    user_settings: Optional[UserSetting] = None,
) -> Tuple[str, str, Optional[str]]:
    cleaned = clean_extracted_text(source_text)[:18000]
    mode_prompts = {
        "short": "Write a crisp 150-250 word executive summary with 4-5 key bullet takeaways.",
        "detailed": "Write a comprehensive structured summary covering all major concepts, mechanisms, and takeaways.",
        "chapter_wise": "Organize the summary into logical Chapters with clear headings and bullet points.",
        "unit_wise": "Organize the summary into academic Units (Unit 1, Unit 2, ...) with core outcomes.",
        "definitions": "Extract and clearly define every important technical term and concept as a glossary list.",
        "key_concepts": "List the top key concepts, why each matters, and how they connect.",
        "formula_sheet": "Extract all formulas, equations, rules, and quantitative relations into a clean reference sheet.",
        "revision_sheet": "Create a high-yield Last-Minute Exam Revision Sheet with mnemonics, pitfalls, and must-remember points.",
    }
    instruction = mode_prompts.get(mode, mode_prompts["short"])
    ai = AIProviderService(user_settings)
    system = "You are an academic summarizer. Use clean Markdown headings and bullet points grounded strictly in the provided text."
    prompt = f"Document Title: {title}\nTask: {instruction}\n\nMaterial:\n{cleaned}"

    text, prov, err = ai.generate_text(prompt, system_instruction=system, temperature=0.25)
    if text:
        return text, prov, err

    # Deterministic extractive summary fallback
    sents = _split_sentences(cleaned)
    if not sents:
        return f"## {title}\n\n{cleaned[:1000]}", prov, err

    if mode == "definitions":
        lines = [f"## Important Definitions — {title}", ""]
        for s in sents[:8]:
            words = s.split()
            term = " ".join(words[:3]).strip(",:.")
            lines.append(f"- **{term}**: {s}")
        return "\n".join(lines), "local_fallback", err

    if mode == "formula_sheet":
        eqs = [ln.strip() for ln in cleaned.splitlines() if "=" in ln or "->" in ln][:10]
        lines = [f"## Formula & Rule Sheet — {title}", ""]
        if eqs:
            for e in eqs:
                lines.append(f"- `{e}`")
        else:
            for s in sents[:6]:
                lines.append(f"- {s}")
        return "\n".join(lines), "local_fallback", err

    count = 4 if mode == "short" else min(12, len(sents))
    heading = mode.replace("_", " ").title()
    lines = [f"## {heading} — {title}", ""]
    if mode in ("chapter_wise", "unit_wise"):
        step = max(1, count // 3)
        for idx in range(0, count, step):
            unit_no = (idx // step) + 1
            prefix = "Chapter" if mode == "chapter_wise" else "Unit"
            lines.append(f"### {prefix} {unit_no}")
            for s in sents[idx : idx + step]:
                lines.append(f"- {s}")
            lines.append("")
    else:
        for s in sents[:count]:
            lines.append(f"- {s}")
    return "\n".join(lines), "local_fallback", err


def generate_quiz_questions(
    source_text: str,
    subject: str,
    topic: str,
    num_questions: int,
    difficulty: str,
    question_type: str,
    user_settings: Optional[UserSetting] = None,
) -> Tuple[List[Dict[str, Any]], str, Optional[str]]:
    cleaned = clean_extracted_text(source_text)[:16000]
    ai = AIProviderService(user_settings)
    system = (
        "You are an academic exam setter. Generate ONLY valid JSON with key 'questions': "
        "[{\"question_type\": \"mcq\"|\"true_false\"|\"fill_blank\", "
        "\"question_text\": str, \"options\": [str], \"correct_answer\": str, "
        "\"explanation\": str, \"topic_tag\": str}]. "
        "ONLY use 'mcq', 'true_false', or 'fill_blank' (never short_answer or essay). "
        "For mcq give 4 distinct options; for true_false give ['True', 'False']; for fill_blank give options=[] and use '______' in question_text. "
        "Write a rich, detailed 2-4 sentence 'explanation' for every question explaining WHY the correct answer works and why common mistakes fail."
    )
    prompt = (
        f"Subject: {subject}\nTopic Focus: {topic or subject}\nDifficulty: {difficulty}\n"
        f"Question Type: {question_type} (allowed types: mcq, true_false, fill_blank)\nCount: {num_questions}\n\n"
        f"Study Material:\n{cleaned}"
    )

    parsed, prov, err = ai.generate_json(prompt, system_instruction=system, temperature=0.35)
    if isinstance(parsed, dict) and isinstance(parsed.get("questions"), list) and parsed["questions"]:
        out = []
        for q in parsed["questions"][:num_questions]:
            if not isinstance(q, dict) or not q.get("question_text") or not q.get("correct_answer"):
                continue
            qt = str(q.get("question_type", "mcq")).lower()
            if qt not in ("mcq", "true_false", "fill_blank"):
                qt = "mcq"
            opts = [str(o) for o in (q.get("options") or [])]
            if qt == "true_false" and not opts:
                opts = ["True", "False"]
            elif qt == "fill_blank":
                opts = []
            out.append({
                "question_type": qt,
                "question_text": str(q["question_text"]),
                "options": opts,
                "correct_answer": str(q["correct_answer"]),
                "explanation": str(q.get("explanation", "Derived from your study material.")),
                "topic_tag": str(q.get("topic_tag") or topic or subject),
            })
        if len(out) >= num_questions:
            return out, prov, err
        # Keep valid AI questions and top up remaining slots deterministically below
        ai_partial = out
    else:
        ai_partial = []

    # Deterministic fallback quiz builder from real sentences & key terms (or top-up when AI returned fewer)
    sents = _split_sentences(cleaned) or [f"{topic or subject} is a foundational concept in {subject}."]
    keywords = list(dict.fromkeys(re.findall(r"\b[A-Za-z][a-zA-Z0-9\-]{4,}\b", cleaned)))
    fallback_qs: List[Dict[str, Any]] = list(ai_partial)
    types_cycle = (
        [question_type if question_type in ("mcq", "true_false", "fill_blank") else "mcq"]
        if question_type != "mixed"
        else ["mcq", "true_false", "fill_blank"]
    )

    for i in range(len(ai_partial), num_questions):
        qt = types_cycle[i % len(types_cycle)]
        sent = sents[i % len(sents)]
        cand_words = [w for w in re.findall(r"\b[A-Za-z]{5,}\b", sent)]
        target_word = cand_words[len(cand_words) // 2] if cand_words else (keywords[i % len(keywords)] if keywords else subject)
        topic_tag = topic or (keywords[i % len(keywords)] if keywords else subject)

        if qt == "true_false":
            fallback_qs.append({
                "question_type": "true_false",
                "question_text": f"True or False: {sent}",
                "options": ["True", "False"],
                "correct_answer": "True",
                "explanation": f"True — this statement is directly supported by the study material: \"{sent[:220]}\". Reviewing '{topic_tag}' confirms why this property holds.",
                "topic_tag": topic_tag,
            })
        elif qt == "fill_blank":
            blanked = re.sub(rf"\b{re.escape(target_word)}\b", "______", sent, count=1)
            if "______" not in blanked:
                blanked = f"Complete the key term in {topic_tag}: ______"
            fallback_qs.append({
                "question_type": "fill_blank",
                "question_text": blanked,
                "options": [],
                "correct_answer": target_word,
                "explanation": f"The missing key term is '{target_word}'. In context: \"{sent[:220]}\". Remember this exact term for fill-in-the-blank exam questions.",
                "topic_tag": topic_tag,
            })
        else:
            distractors = [w for w in keywords if w.lower() != target_word.lower()][:3]
            while len(distractors) < 3:
                distractors.append(f"Concept {len(distractors) + 1}")
            opts = [target_word] + distractors[:3]
            # Deterministic rotation so correct answer isn't always option A
            shift = i % len(opts)
            opts = opts[shift:] + opts[:shift]
            blanked = re.sub(rf"\b{re.escape(target_word)}\b", "______", sent, count=1)
            fallback_qs.append({
                "question_type": "mcq",
                "question_text": f"Which term best completes this concept: {blanked}",
                "options": opts,
                "correct_answer": target_word,
                "explanation": f"'{target_word}' fits the statement: \"{sent[:160]}\"",
                "topic_tag": topic_tag,
            })

    return fallback_qs, (prov if ai_partial else "local_fallback"), err


def grade_quiz_attempt(questions: List[Any], user_answers: Dict[str, str]) -> Dict[str, Any]:
    score = 0
    details = []
    topic_stats: Dict[str, Dict[str, int]] = {}

    for q in questions:
        qid = str(q.id)
        submitted = (user_answers.get(qid) or "").strip()
        correct = (q.correct_answer or "").strip()

        if q.question_type in ("mcq", "true_false", "fill_blank"):
            is_correct = submitted.lower() == correct.lower()
        else:
            # Short answer: check exact match or key concept token overlap
            sub_tokens = set(re.findall(r"[a-zA-Z0-9]+", submitted.lower()))
            corr_tokens = set(re.findall(r"[a-zA-Z0-9]+", correct.lower()))
            is_correct = bool(submitted) and (
                correct.lower() in submitted.lower()
                or (len(corr_tokens) > 0 and len(sub_tokens.intersection(corr_tokens)) / len(corr_tokens) >= 0.5)
            )

        if is_correct:
            score += 1

        tag = q.topic_tag or "General"
        if tag not in topic_stats:
            topic_stats[tag] = {"correct": 0, "total": 0}
        topic_stats[tag]["total"] += 1
        if is_correct:
            topic_stats[tag]["correct"] += 1

        details.append({
            "question_id": q.id,
            "question_text": q.question_text,
            "question_type": q.question_type,
            "options": list(q.options or []),
            "submitted_answer": submitted,
            "correct_answer": correct,
            "is_correct": is_correct,
            "explanation": q.explanation,
            "topic_tag": tag,
        })

    total = len(questions)
    percentage = round((score / total) * 100, 1) if total > 0 else 0.0
    topic_breakdown = {
        tag: {
            "correct": st["correct"],
            "total": st["total"],
            "percentage": round((st["correct"] / st["total"]) * 100, 1) if st["total"] else 0.0,
        }
        for tag, st in topic_stats.items()
    }

    return {
        "score": score,
        "total_questions": total,
        "percentage": percentage,
        "results_detail": details,
        "topic_breakdown": topic_breakdown,
    }


def generate_flashcards(
    source_text: str,
    subject: str,
    topic: str,
    count: int,
    difficulty: str = "medium",
    user_settings: Optional[UserSetting] = None,
) -> Tuple[List[Dict[str, str]], str, Optional[str]]:
    diff = difficulty if difficulty in ("easy", "medium", "hard") else "medium"
    cleaned = clean_extracted_text(source_text)[:18000]
    ai = AIProviderService(user_settings)

    mode_guidance = {
        "easy": (
            "EASY MODE: Create foundational recall flashcards with clear key terms/definitions on front "
            "and crisp, direct 1-3 sentence answers on back. Tag importance_tag as 'Core Definition'."
        ),
        "medium": (
            "MEDIUM MODE: Create conceptual mechanism & comparison flashcards ('Why/How/Compare') "
            "with solid 3-5 sentence explanations and practical examples on back. Tag importance_tag as 'Conceptual'."
        ),
        "hard": (
            "HARD MODE (MOST REPEATED & HIGH-DIFFICULTY EXAM QUESTIONS): Focus strictly on the toughest, "
            "most frequently repeated university/exam questions, tricky edge cases, multi-step derivations, and deep architectural comparisons in this material. "
            "Write a DETAILED LONG ANSWER (120-260 words) on `back` structured clearly across lines:\n"
            "Core Principle: ...\nDetailed Explanation / Steps: ...\nKey Formula / Edge Case: ...\nExam Tip: ...\n"
            "Set `importance_tag` to 'Most Repeated' or 'High-Yield Hard'."
        ),
    }[diff]

    system = (
        "You are an expert academic exam coach. Generate ONLY valid JSON with key 'flashcards': "
        "[{\"front\": str, \"back\": str, \"topic\": str, \"importance_tag\": str}].\n"
        f"{mode_guidance}"
    )
    prompt = (
        f"Subject: {subject}\nTopic: {topic or subject}\nDifficulty Mode: {diff.upper()}\n"
        f"Count: {count}\n\nStudy Material:\n{cleaned}"
    )

    parsed, prov, err = ai.generate_json(prompt, system_instruction=system, temperature=0.3)
    if isinstance(parsed, dict) and isinstance(parsed.get("flashcards"), list) and parsed["flashcards"]:
        default_tag = "Most Repeated" if diff == "hard" else ("Conceptual" if diff == "medium" else "Core Definition")
        cards = [
            {
                "front": str(c["front"])[:500],
                "back": str(c["back"])[:3500],
                "topic": str(c.get("topic") or topic or subject)[:180],
                "difficulty": diff,
                "importance_tag": str(c.get("importance_tag") or default_tag)[:75],
            }
            for c in parsed["flashcards"][:count]
            if isinstance(c, dict) and c.get("front") and c.get("back")
        ]
        if cards:
            return cards, prov, err

    sents = _split_sentences(cleaned) or [f"{topic or subject} core principle."]
    cards = []
    for i in range(count):
        sent = sents[i % len(sents)]
        next_sent = sents[(i + 1) % len(sents)] if len(sents) > 1 else sent
        third_sent = sents[(i + 2) % len(sents)] if len(sents) > 2 else ""
        words = sent.split()
        term = " ".join(words[:5]).strip(",:.")
        if diff == "hard":
            front = f"[Most Repeated / Hard] Analyze '{term}' in {topic or subject}: explain its mechanism, edge cases, and exam significance."
            back_parts = [
                f"Core Principle: {sent}",
                f"Detailed Explanation: {next_sent}",
            ]
            if third_sent:
                back_parts.append(f"Additional Context & Application: {third_sent}")
            back_parts.append(
                f"Exam Tip: Questions testing '{term}' frequently ask you to trace steps, justify constraints, or contrast alternatives."
            )
            back = "\n\n".join(back_parts)
            tag = "Most Repeated"
        elif diff == "medium":
            front = f"How does '{term}' work and apply in {topic or subject}?"
            back = f"{sent}\n\nApplication: {next_sent}"
            tag = "Conceptual"
        else:
            front = f"Define '{term}' in {topic or subject}."
            back = sent
            tag = "Core Definition"

        cards.append({
            "front": front[:500],
            "back": back[:3500],
            "topic": topic or subject,
            "difficulty": diff,
            "importance_tag": tag,
        })
    return cards, "local_fallback", err
