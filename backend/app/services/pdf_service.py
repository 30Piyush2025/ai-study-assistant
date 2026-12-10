"""ReportLab Handwritten Notebook & Summary PDF Rendering Engine."""

import logging
import math
import re
import threading
from pathlib import Path
from typing import Any, BinaryIO, Dict, List, Tuple, Union

from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.pdfgen.canvas import Canvas

from app.config import get_settings

logger = logging.getLogger(__name__)
settings = get_settings()

PAGE_W, PAGE_H = A4  # 595.27 x 841.89 pt
MARGIN_LEFT = 76
MARGIN_RIGHT = 44
CONTENT_W = PAGE_W - MARGIN_LEFT - MARGIN_RIGHT
TOP_Y = PAGE_H - 54
BOTTOM_Y = 54

_FONT_LOCK = threading.Lock()
_FONTS_REGISTERED = False
HAND_FONT_BODY = "Helvetica"
HAND_FONT_HEAD = "Helvetica-Bold"


def _ensure_fonts() -> Tuple[str, str]:
    global _FONTS_REGISTERED, HAND_FONT_BODY, HAND_FONT_HEAD
    if _FONTS_REGISTERED:
        return HAND_FONT_BODY, HAND_FONT_HEAD

    with _FONT_LOCK:
        if _FONTS_REGISTERED:
            return HAND_FONT_BODY, HAND_FONT_HEAD

        fonts_dir = Path(settings.FONTS_DIR)
        patrick = fonts_dir / "PatrickHand-Regular.ttf"
        caveat = fonts_dir / "Caveat.ttf"

        try:
            if patrick.exists() and patrick.stat().st_size > 10000:
                pdfmetrics.registerFont(TTFont("PatrickHand", str(patrick)))
                HAND_FONT_BODY = "PatrickHand"
            if caveat.exists() and caveat.stat().st_size > 10000:
                pdfmetrics.registerFont(TTFont("Caveat", str(caveat)))
                HAND_FONT_HEAD = "Caveat"
            elif HAND_FONT_BODY == "PatrickHand":
                HAND_FONT_HEAD = "PatrickHand"
        except Exception as exc:
            logger.warning("Failed to register TTF handwriting fonts, using built-in fallback: %s", exc)
            HAND_FONT_BODY = "Helvetica"
            HAND_FONT_HEAD = "Helvetica-Bold"

        _FONTS_REGISTERED = True
    return HAND_FONT_BODY, HAND_FONT_HEAD


def _ink_palette(ink_color: str, note_style: str = "") -> Dict[str, colors.Color]:
    if note_style == "style_dotted_technical":
        return {
            "primary": colors.HexColor("#0f172a") if ink_color == "black" else colors.HexColor("#172554"),
            "heading": colors.HexColor("#0f766e"),
            "accent": colors.HexColor("#4DB6AC"),
            "muted": colors.HexColor("#475569"),
            "highlight": colors.HexColor("#FFF176"),
            "box_fill": colors.HexColor("#f0fdfa"),
            "box_border": colors.HexColor("#4DB6AC"),
            "paper_bg": colors.HexColor("#fafaf5"),
        }
    if note_style == "style_bujo_mindmap":
        return {
            "primary": colors.HexColor("#222222"),
            "heading": colors.HexColor("#9a3412"),
            "accent": colors.HexColor("#E07A5F"),
            "muted": colors.HexColor("#4d7c0f"),
            "highlight": colors.HexColor("#fde68a"),
            "box_fill": colors.HexColor("#f0f7f4"),
            "box_border": colors.HexColor("#81B29A"),
            "paper_bg": colors.HexColor("#fbf8f1"),
        }
    if note_style == "style_lined_visual":
        return {
            "primary": colors.HexColor("#1B263B"),
            "heading": colors.HexColor("#3f4d20"),
            "accent": colors.HexColor("#606C38"),
            "muted": colors.HexColor("#78350f"),
            "highlight": colors.HexColor("#F6E05E"),
            "box_fill": colors.HexColor("#fefce8"),
            "box_border": colors.HexColor("#DDA15E"),
            "paper_bg": colors.HexColor("#fffdf9"),
        }
    if note_style == "style_cream_sketchnote":
        return {
            "primary": colors.HexColor("#1f2937"),
            "heading": colors.HexColor("#92400e"),
            "accent": colors.HexColor("#F59E0B"),
            "muted": colors.HexColor("#78350f"),
            "highlight": colors.HexColor("#FDE68A"),
            "box_fill": colors.HexColor("#fffbeb"),
            "box_border": colors.HexColor("#F59E0B"),
            "paper_bg": colors.HexColor("#fffdf0"),
        }
    if ink_color == "black":
        return {
            "primary": colors.HexColor("#1a1d24"),
            "heading": colors.HexColor("#0f172a"),
            "accent": colors.HexColor("#334155"),
            "muted": colors.HexColor("#475569"),
            "highlight": colors.HexColor("#fef08a"),
            "box_fill": colors.HexColor("#f8fafc"),
            "box_border": colors.HexColor("#334155"),
            "paper_bg": colors.HexColor("#fffdf7"),
        }
    return {
        "primary": colors.HexColor("#1e3a8a"),
        "heading": colors.HexColor("#172554"),
        "accent": colors.HexColor("#2563eb"),
        "muted": colors.HexColor("#3b5998"),
        "highlight": colors.HexColor("#fef08a"),
        "box_fill": colors.HexColor("#eff6ff"),
        "box_border": colors.HexColor("#1d4ed8"),
        "paper_bg": colors.HexColor("#fffdf7"),
    }


def _draw_paper_background(
    c: Canvas,
    paper_style: str,
    page_num: int,
    subject: str,
    ink: Dict[str, colors.Color],
    body_font: str,
    note_style: str = "",
) -> None:
    c.saveState()
    c.setFillColor(ink.get("paper_bg", colors.HexColor("#fffdf7")))
    c.rect(0, 0, PAGE_W, PAGE_H, stroke=0, fill=1)

    effective_paper = paper_style
    if note_style in ("style_dotted_technical", "style_bujo_mindmap"):
        effective_paper = "dotted"
    elif note_style == "style_lined_visual":
        effective_paper = "ruled"
    elif note_style == "style_cream_sketchnote":
        effective_paper = "cream_unlined"

    if effective_paper == "dotted":
        c.setFillColor(colors.HexColor("#cbd5e1") if note_style == "style_dotted_technical" else colors.HexColor("#d6ccc2"))
        step = 24
        x = 28
        while x <= PAGE_W - 28:
            y = 42
            while y <= PAGE_H - 42:
                c.circle(x, y, 0.75, stroke=0, fill=1)
                y += step
            x += step
        c.setStrokeColor(ink["accent"])
        c.setLineWidth(1.0)
        c.line(24, PAGE_H - 52, PAGE_W - 24, PAGE_H - 52)
    elif effective_paper == "ruled":
        c.setStrokeColor(colors.HexColor("#cfe0f5"))
        c.setLineWidth(0.6)
        y = 58
        while y < PAGE_H - 56:
            c.line(24, y, PAGE_W - 24, y)
            y += 22
        c.setStrokeColor(colors.HexColor("#f08a8a"))
        c.setLineWidth(1.1)
        c.line(MARGIN_LEFT - 14, 34, MARGIN_LEFT - 14, PAGE_H - 34)
        c.line(24, PAGE_H - 56, PAGE_W - 24, PAGE_H - 56)
    elif effective_paper == "grid":
        c.setStrokeColor(colors.HexColor("#e2ecf7"))
        c.setLineWidth(0.45)
        step = 18
        x = 24
        while x <= PAGE_W - 24:
            c.line(x, 36, x, PAGE_H - 36)
            x += step
        y = 36
        while y <= PAGE_H - 36:
            c.line(24, y, PAGE_W - 24, y)
            y += step
        c.setStrokeColor(colors.HexColor("#f0a1a1"))
        c.setLineWidth(0.9)
        c.line(MARGIN_LEFT - 14, 34, MARGIN_LEFT - 14, PAGE_H - 34)
    else:
        c.setStrokeColor(ink["accent"] if note_style == "style_cream_sketchnote" else colors.HexColor("#e5e7eb"))
        c.setLineWidth(1.0 if note_style == "style_cream_sketchnote" else 0.8)
        c.roundRect(22, 26, PAGE_W - 44, PAGE_H - 52, 10, stroke=1, fill=0)

    if note_style not in ("style_dotted_technical", "style_bujo_mindmap", "style_cream_sketchnote"):
        c.setFillColor(colors.HexColor("#e5e7eb"))
        c.setStrokeColor(colors.HexColor("#cbd5e1"))
        c.setLineWidth(0.6)
        for hy in range(95, int(PAGE_H) - 70, 52):
            c.circle(16, hy, 5.5, stroke=1, fill=1)

    c.setFillColor(ink["muted"])
    c.setFont(body_font, 9)
    c.drawRightString(PAGE_W - MARGIN_RIGHT, PAGE_H - 38, f"Subject: {subject[:38]}")
    c.drawRightString(PAGE_W - MARGIN_RIGHT, 30, f"Page {page_num}")
    c.restoreState()


def _wrap_text(c: Canvas, text: str, font_name: str, font_size: float, max_width: float) -> List[str]:
    clean = re.sub(r"\s+", " ", (text or "").strip())
    if not clean:
        return []
    words = clean.split(" ")
    lines: List[str] = []
    current = ""
    for word in words:
        candidate = f"{current} {word}".strip()
        if c.stringWidth(candidate, font_name, font_size) <= max_width:
            current = candidate
        else:
            if current:
                lines.append(current)
            current = word
    if current:
        lines.append(current)
    return lines


def _draw_highlighted_line(
    c: Canvas,
    x: float,
    y: float,
    line: str,
    keywords: List[str],
    font_name: str,
    font_size: float,
    ink: Dict[str, colors.Color],
) -> None:
    if not keywords:
        c.setFillColor(ink["primary"])
        c.setFont(font_name, font_size)
        c.drawString(x, y, line)
        return

    lower_line = line.lower()
    for kw in keywords[:8]:
        k = kw.strip()
        if len(k) < 3:
            continue
        start = 0
        kl = k.lower()
        while True:
            idx = lower_line.find(kl, start)
            if idx == -1:
                break
            prefix_w = c.stringWidth(line[:idx], font_name, font_size)
            kw_w = c.stringWidth(line[idx : idx + len(k)], font_name, font_size)
            c.saveState()
            c.setFillColor(ink["highlight"])
            c.roundRect(x + prefix_w - 2, y - 3, kw_w + 4, font_size + 2, 2, stroke=0, fill=1)
            c.restoreState()
            start = idx + len(k)

    c.setFillColor(ink["primary"])
    c.setFont(font_name, font_size)
    c.drawString(x, y, line)


def _draw_sketch_underline(c: Canvas, x: float, y: float, width: float, color: colors.Color) -> None:
    c.saveState()
    c.setStrokeColor(color)
    c.setLineWidth(1.3)
    p = c.beginPath()
    p.moveTo(x, y)
    steps = max(4, int(width / 25))
    for i in range(1, steps + 1):
        nx = x + (width * i / steps)
        ny = y + (1.2 if i % 2 == 0 else -0.8)
        p.lineTo(nx, ny)
    c.drawPath(p, stroke=1, fill=0)
    c.restoreState()


def _extract_mermaid_nodes(mermaid_src: str) -> List[Dict[str, str]]:
    """Extract ordered node labels from simple Mermaid graph/flowchart syntax."""
    if not mermaid_src:
        return []
    nodes: List[Dict[str, str]] = []
    seen = set()
    for match in re.finditer(r"([A-Za-z0-9_]+)\s*[\[\(\{]+([^\]\)\}]+)[\]\)\}]+", mermaid_src):
        nid, lbl = match.group(1), match.group(2).strip()
        if nid not in seen and lbl:
            seen.add(nid)
            nodes.append({"id": nid, "label": lbl})
    return nodes


def _draw_hand_flowchart(
    c: Canvas,
    x: float,
    y: float,
    nodes: List[Dict[str, str]],
    title: str,
    ink: Dict[str, colors.Color],
    head_font: str,
    body_font: str,
    caption: str = "",
    mermaid_src: str = "",
) -> float:
    """Draw a hand-sketched vector flowchart box with rounded nodes and directional arrows. Returns new y."""
    parsed_mermaid = _extract_mermaid_nodes(mermaid_src)
    items = (nodes or parsed_mermaid)[:6] or [{"label": "Concept"}, {"label": "Process"}, {"label": "Result"}]
    rows = [items[i : i + 3] for i in range(0, len(items), 3)]
    header_h = 40 if caption else 28
    row_h = 60
    box_h = header_h + len(rows) * row_h + 12

    c.saveState()
    c.setFillColor(ink["box_fill"])
    c.setStrokeColor(ink["box_border"])
    c.setLineWidth(1.1)
    c.roundRect(x, y - box_h, CONTENT_W, box_h, 8, stroke=1, fill=1)

    c.setFillColor(ink["heading"])
    c.setFont(head_font, 14)
    c.drawString(x + 12, y - 20, f"Diagram: {title}")
    if caption:
        c.setFillColor(ink["muted"])
        c.setFont(body_font, 9)
        c.drawString(x + 12, y - 33, caption[:90])

    gap = 18
    for r_idx, row_items in enumerate(rows):
        n = len(row_items)
        node_w = min(132, (CONTENT_W - 24 - gap * (n - 1)) / max(1, n))
        node_h = 44
        start_x = x + 12
        node_y = y - header_h - (r_idx + 1) * row_h + 10

        for idx, node in enumerate(row_items):
            nx = start_x + idx * (node_w + gap)
            c.setFillColor(colors.white)
            c.setStrokeColor(ink["accent"])
            c.setLineWidth(1.2)
            c.roundRect(nx, node_y, node_w, node_h, 6, stroke=1, fill=1)

            c.setFillColor(ink["primary"])
            c.setFont(body_font, 9.5)
            lbl = node.get("label", str(node)) if isinstance(node, dict) else str(node)
            lines = _wrap_text(c, lbl, body_font, 9.5, node_w - 10)[:2]
            ty = node_y + node_h - 15
            for ln in lines:
                c.drawCentredString(nx + node_w / 2, ty, ln)
                ty -= 12

            if idx < n - 1:
                ax1 = nx + node_w + 2
                ax2 = nx + node_w + gap - 2
                ay = node_y + node_h / 2
                c.setStrokeColor(ink["heading"])
                c.setLineWidth(1.3)
                c.line(ax1, ay, ax2, ay)
                c.line(ax2 - 4, ay + 3, ax2, ay)
                c.line(ax2 - 4, ay - 3, ax2, ay)

    c.restoreState()
    return y - box_h - 14


def _draw_mindmap(
    c: Canvas,
    x: float,
    y: float,
    mindmap: Dict[str, Any],
    ink: Dict[str, colors.Color],
    head_font: str,
    body_font: str,
) -> float:
    box_h = 132
    c.saveState()
    c.setFillColor(colors.HexColor("#fefce8"))
    c.setStrokeColor(ink["box_border"])
    c.setLineWidth(1.0)
    c.roundRect(x, y - box_h, CONTENT_W, box_h, 10, stroke=1, fill=1)

    c.setFillColor(ink["heading"])
    c.setFont(head_font, 14)
    c.drawString(x + 12, y - 20, "Visual Mind Map")

    cx = x + CONTENT_W / 2
    cy = y - 74
    c.setFillColor(ink["accent"])
    c.setStrokeColor(ink["heading"])
    c.roundRect(cx - 58, cy - 16, 116, 32, 14, stroke=1, fill=1)
    c.setFillColor(colors.white)
    c.setFont(body_font, 10)
    c.drawCentredString(cx, cy - 3, str(mindmap.get("center", "Core Topic"))[:20])

    branches = (mindmap.get("branches") or [])[:4]
    offsets = [(-155, 28), (155, 28), (-155, -28), (155, -28)]
    for idx, br in enumerate(branches):
        ox, oy = offsets[idx]
        bx, by = cx + ox, cy + oy
        c.setStrokeColor(ink["muted"])
        c.setLineWidth(1.1)
        c.line(cx + (58 if ox > 0 else -58), cy, bx + (-48 if ox > 0 else 48), by)
        c.setFillColor(colors.white)
        c.setStrokeColor(ink["accent"])
        c.roundRect(bx - 56, by - 14, 112, 28, 6, stroke=1, fill=1)
        c.setFillColor(ink["primary"])
        c.setFont(body_font, 9)
        c.drawCentredString(bx, by - 3, str(br.get("branch", ""))[:19])

    c.restoreState()
    return y - box_h - 16


def render_handwritten_notes_pdf(
    note_data: Dict[str, Any],
    output_path: Union[str, BinaryIO],
    paper_style: str = "ruled",
    ink_color: str = "blue",
) -> Union[str, BinaryIO]:
    """Render structured handwritten notes into a realistic multi-page PDF."""
    body_font, head_font = _ensure_fonts()
    style_raw = str(note_data.get("note_style") or "").strip()
    ink = _ink_palette(ink_color, note_style=style_raw)
    subject = str(note_data.get("subject", "Study Notes"))
    title = str(note_data.get("title", "Handwritten Revision Notes"))
    keywords = [str(k) for k in (note_data.get("keywords") or [])]

    c = Canvas(output_path, pagesize=A4)
    c.setTitle(title)
    page_num = 1
    _draw_paper_background(c, paper_style, page_num, subject, ink, body_font, note_style=style_raw)

    y = TOP_Y - 12

    def new_page() -> None:
        nonlocal page_num, y
        c.showPage()
        page_num += 1
        _draw_paper_background(c, paper_style, page_num, subject, ink, body_font, note_style=style_raw)
        y = TOP_Y - 12

    def ensure_space(needed: float) -> None:
        if y - needed < BOTTOM_Y:
            new_page()

    # Header Title Block
    c.setFillColor(ink["heading"])
    title_size = 24 if head_font == "Caveat" else 19
    title_lines = _wrap_text(c, title, head_font, title_size, CONTENT_W)
    c.setFont(head_font, title_size)
    for tl in title_lines:
        c.drawString(MARGIN_LEFT, y, tl)
        _draw_sketch_underline(c, MARGIN_LEFT, y - 4, min(CONTENT_W, c.stringWidth(tl, head_font, title_size) + 8), ink["accent"])
        y -= 26

    c.setFillColor(ink["muted"])
    c.setFont(body_font, 10)
    mode_lbl = note_data.get("note_mode", "diagram_theory").replace("_", " ").title()
    style_labels = {
        "style_dotted_technical": "Dotted Technical Notes",
        "style_bujo_mindmap": "Bullet-Journal Mind-Map",
        "style_lined_visual": "Ruled Lined Visual Notes",
        "style_cream_sketchnote": "Cream Sketchnote Summary",
        "notebook": "Classic Notebook",
        "cornell": "Cornell Method",
        "cheat_sheet": "Exam Cheat Sheet",
        "step_by_step": "Step-by-Step Guide",
        "qa_flash": "Active Recall Q&A",
    }
    style_lbl = style_labels.get(style_raw, style_raw.replace("_", " ").title()) if style_raw else ""
    meta_parts = [
        f"Mode: {mode_lbl}",
        *([f"Style: {style_lbl}"] if style_lbl else []),
        f"Level: {note_data.get('detail_level', 'detailed').title()}",
        f"Language: {note_data.get('language', 'English')}",
    ]
    for ml in _wrap_text(c, "  |  ".join(meta_parts), body_font, 10, CONTENT_W):
        c.drawString(MARGIN_LEFT, y, ml)
        y -= 13
    y -= 9

    sections_list = note_data.get("sections") or []
    one_section_per_page = (
        str(note_data.get("detail_level", "")).lower() == "detailed"
        and len(sections_list) >= 12
    )

    # Sections
    for idx, sec in enumerate(sections_list, start=1):
        if one_section_per_page and idx > 1:
            new_page()
        else:
            ensure_space(90)

        ts_badge = str(sec.get("timestamp_badge") or "").strip()
        if ts_badge:
            c.saveState()
            c.setFillColor(ink["highlight"])
            c.setStrokeColor(ink["accent"])
            bw = min(130, max(54, c.stringWidth(ts_badge, body_font, 8.5) + 14))
            c.roundRect(MARGIN_LEFT, y - 4, bw, 15, 4, stroke=1, fill=1)
            c.setFillColor(ink["heading"])
            c.setFont(body_font, 8.5)
            c.drawString(MARGIN_LEFT + 6, y + 1, ts_badge[:20])
            c.restoreState()
            y -= 18

        heading = f"{idx}. {sec.get('heading', f'Section {idx}')}"
        h_size = 18 if head_font == "Caveat" else 14
        c.setFillColor(ink["heading"])
        c.setFont(head_font, h_size)
        for hl in _wrap_text(c, heading, head_font, h_size, CONTENT_W):
            ensure_space(24)
            c.drawString(MARGIN_LEFT, y, hl)
            _draw_sketch_underline(c, MARGIN_LEFT, y - 3, min(CONTENT_W, c.stringWidth(hl, head_font, h_size)), ink["accent"])
            y -= 20

        sub_meta = str(sec.get("subtitle_or_weightage") or sec.get("core_concept") or "").strip()
        if sub_meta:
            c.setFillColor(ink["muted"])
            c.setFont(body_font, 9)
            c.drawString(MARGIN_LEFT, y, sub_meta[:82])
            y -= 14

        # Margin callout annotation in left margin area
        margin_note = sec.get("margin_note")
        if margin_note:
            c.saveState()
            c.setFillColor(colors.HexColor("#dc2626"))
            c.setFont(body_font, 7.5)
            mlines = _wrap_text(c, f"* {margin_note}", body_font, 7.5, 48)[:3]
            my = y + 8
            for ml in mlines:
                c.drawString(12, my, ml)
                my -= 9
            c.restoreState()

        if sec.get("definition"):
            dlines = _wrap_text(c, f"Def: {sec['definition']}", body_font, 11, CONTENT_W - 18)
            box_h = 16 + len(dlines) * 15
            ensure_space(box_h + 10)
            c.saveState()
            c.setFillColor(ink["box_fill"])
            c.setStrokeColor(ink["box_border"])
            c.setLineWidth(1.0)
            c.roundRect(MARGIN_LEFT, y - box_h + 10, CONTENT_W, box_h, 5, stroke=1, fill=1)
            c.restoreState()
            dy = y - 4
            for dl in dlines:
                _draw_highlighted_line(c, MARGIN_LEFT + 9, dy, dl, keywords, body_font, 11, ink)
                dy -= 15
            y -= box_h + 8

        if sec.get("summary"):
            for sl in _wrap_text(c, sec["summary"], body_font, 11.5, CONTENT_W):
                ensure_space(18)
                _draw_highlighted_line(c, MARGIN_LEFT, y, sl, keywords, body_font, 11.5, ink)
                y -= 17

        for pt in sec.get("key_points") or []:
            pt_lines = _wrap_text(c, f"-> {pt}", body_font, 11, CONTENT_W - 10)
            for p_idx, pl in enumerate(pt_lines):
                ensure_space(17)
                _draw_highlighted_line(c, MARGIN_LEFT + (8 if p_idx == 0 else 20), y, pl, keywords, body_font, 11, ink)
                y -= 16

        if sec.get("example"):
            ex_lines = _wrap_text(c, sec["example"], body_font, 10.5, CONTENT_W - 16)
            ex_h = 12 + len(ex_lines) * 14
            ensure_space(ex_h + 8)
            c.saveState()
            c.setFillColor(colors.HexColor("#f0fdf4"))
            c.setStrokeColor(colors.HexColor("#16a34a"))
            c.roundRect(MARGIN_LEFT, y - ex_h + 8, CONTENT_W, ex_h, 4, stroke=1, fill=1)
            c.restoreState()
            ey = y - 5
            for el in ex_lines:
                c.setFillColor(ink["primary"])
                c.setFont(body_font, 10.5)
                c.drawString(MARGIN_LEFT + 8, ey, el)
                ey -= 14
            y -= ex_h + 8

        ct = sec.get("comparison_table")
        if isinstance(ct, dict) and ct.get("rows"):
            headers = [str(h) for h in (ct.get("headers") or [])][:3]
            rows = [r for r in (ct.get("rows") or []) if isinstance(r, list)][:5]
            if rows:
                cols_n = max(len(headers), max((len(r) for r in rows), default=2), 2)
                col_w = CONTENT_W / min(cols_n, 3)
                tbl_h = 20 + len(rows) * 18
                ensure_space(tbl_h + 10)
                c.saveState()
                c.setStrokeColor(ink["accent"])
                c.setFillColor(ink["box_fill"])
                c.rect(MARGIN_LEFT, y - 18, CONTENT_W, 18, stroke=1, fill=1)
                c.setFillColor(ink["heading"])
                c.setFont(body_font, 9.5)
                for c_i in range(min(cols_n, 3)):
                    h_txt = headers[c_i] if c_i < len(headers) else f"Col {c_i + 1}"
                    c.drawString(MARGIN_LEFT + c_i * col_w + 5, y - 13, h_txt[:24])
                ry = y - 36
                for r in rows:
                    c.setFillColor(colors.white)
                    c.rect(MARGIN_LEFT, ry, CONTENT_W, 18, stroke=1, fill=1)
                    c.setFillColor(ink["primary"])
                    c.setFont(body_font, 9)
                    for c_i in range(min(cols_n, 3)):
                        cell = str(r[c_i]) if c_i < len(r) else ""
                        c.drawString(MARGIN_LEFT + c_i * col_w + 5, ry + 5, cell[:26])
                    ry -= 18
                c.restoreState()
                y -= tbl_h + 8

        tip_txt = str(sec.get("callout_tip") or "").strip()
        if tip_txt:
            t_lines = _wrap_text(c, tip_txt, body_font, 10, CONTENT_W - 16)
            th = 14 + len(t_lines) * 14
            ensure_space(th + 8)
            c.saveState()
            c.setFillColor(ink["highlight"])
            c.setStrokeColor(ink["accent"])
            c.setDash(3, 2)
            c.roundRect(MARGIN_LEFT, y - th + 8, CONTENT_W, th, 4, stroke=1, fill=1)
            c.restoreState()
            ty = y - 5
            for tl in t_lines:
                c.setFillColor(ink["heading"])
                c.setFont(body_font, 10)
                c.drawString(MARGIN_LEFT + 8, ty, tl)
                ty -= 14
            y -= th + 8

        y -= 8

    # Formulas Box (paginated safely in groups of 10)
    formulas = note_data.get("formulas") or []
    for f_start in range(0, len(formulas), 10):
        chunk_fm = formulas[f_start : f_start + 10]
        box_h = 28 + len(chunk_fm) * 24
        ensure_space(box_h + 12)
        c.saveState()
        c.setFillColor(colors.HexColor("#eef2ff"))
        c.setStrokeColor(ink["box_border"])
        c.setLineWidth(1.2)
        c.roundRect(MARGIN_LEFT, y - box_h + 10, CONTENT_W, box_h, 6, stroke=1, fill=1)
        c.setFillColor(ink["heading"])
        c.setFont(head_font, 15)
        c.drawString(MARGIN_LEFT + 10, y - 10, "Key Formulas & Relations" if f_start == 0 else "Key Formulas (cont.)")
        fy = y - 30
        for fm in chunk_fm:
            c.setFillColor(ink["primary"])
            c.setFont(body_font, 10.5)
            c.drawString(MARGIN_LEFT + 14, fy, f"* {fm.get('name', 'Formula')}: {fm.get('formula', '')}"[:82])
            fy -= 22
        c.restoreState()
        y -= box_h + 12

    # Concept Diagrams (Full PDF Parity with UI)
    for diag in (note_data.get("diagrams") or []):
        if not isinstance(diag, dict):
            continue
        diag_nodes = [{"label": str(lbl)} for lbl in (diag.get("nodes") or [])]
        ensure_space(130)
        y = _draw_hand_flowchart(
            c,
            MARGIN_LEFT,
            y,
            diag_nodes,
            diag.get("title", "Concept Diagram"),
            ink,
            head_font,
            body_font,
            caption=str(diag.get("caption") or ""),
            mermaid_src=str(diag.get("mermaid") or ""),
        )

    # Flowchart
    flowchart = note_data.get("flowchart")
    if flowchart and isinstance(flowchart, dict):
        ensure_space(130)
        y = _draw_hand_flowchart(
            c,
            MARGIN_LEFT,
            y,
            flowchart.get("nodes") or [],
            flowchart.get("title", "Process Flow"),
            ink,
            head_font,
            body_font,
            mermaid_src=str(flowchart.get("mermaid") or ""),
        )

    # Mind Map
    mindmap = note_data.get("mindmap")
    if mindmap and isinstance(mindmap, dict):
        ensure_space(145)
        y = _draw_mindmap(c, MARGIN_LEFT, y, mindmap, ink, head_font, body_font)

    # Exam Questions
    exam_qs = note_data.get("exam_questions") or []
    if exam_qs:
        ensure_space(70)
        c.setFillColor(ink["heading"])
        c.setFont(head_font, 16)
        c.drawString(MARGIN_LEFT, y, "Important Exam Questions")
        _draw_sketch_underline(c, MARGIN_LEFT, y - 3, 180, ink["accent"])
        y -= 20
        for eq in exam_qs:
            q_lines = _wrap_text(c, eq.get("question", ""), body_font, 11, CONTENT_W)
            for ql in q_lines:
                ensure_space(18)
                c.setFillColor(ink["primary"])
                c.setFont(body_font, 11)
                c.drawString(MARGIN_LEFT, y, ql)
                y -= 15
            if eq.get("hint"):
                for hl in _wrap_text(c, f"   Hint: {eq['hint']}", body_font, 10, CONTENT_W - 10):
                    ensure_space(16)
                    c.setFillColor(ink["muted"])
                    c.setFont(body_font, 10)
                    c.drawString(MARGIN_LEFT + 6, y, hl)
                    y -= 14
            y -= 4

    # Quick Recap
    if note_data.get("quick_recap"):
        recap_lines = _wrap_text(c, note_data["quick_recap"], body_font, 11, CONTENT_W - 16)
        rh = 18 + len(recap_lines) * 15
        ensure_space(rh + 12)
        c.saveState()
        c.setFillColor(colors.HexColor("#fef9c3"))
        c.setStrokeColor(colors.HexColor("#ca8a04"))
        c.roundRect(MARGIN_LEFT, y - rh + 8, CONTENT_W, rh, 6, stroke=1, fill=1)
        c.restoreState()
        ry = y - 6
        for rl in recap_lines:
            c.setFillColor(ink["heading"])
            c.setFont(body_font, 11)
            c.drawString(MARGIN_LEFT + 8, ry, rl)
            ry -= 15

    c.save()
    return output_path


def render_summary_pdf(title: str, mode: str, summary_text: str, output_path: str) -> str:
    """Export an AI-generated summary cleanly to PDF."""
    body_font, head_font = _ensure_fonts()
    ink = _ink_palette("blue")
    c = Canvas(output_path, pagesize=A4)
    c.setTitle(title)
    page_num = 1
    _draw_paper_background(c, "plain", page_num, f"Summary ({mode})", ink, body_font)

    y = TOP_Y - 12
    c.setFillColor(ink["heading"])
    c.setFont("Helvetica-Bold", 18)
    for tl in _wrap_text(c, title, "Helvetica-Bold", 18, CONTENT_W):
        c.drawString(MARGIN_LEFT, y, tl)
        y -= 24

    c.setFillColor(ink["muted"])
    c.setFont("Helvetica", 10)
    c.drawString(MARGIN_LEFT, y, f"Summary Mode: {mode.replace('_', ' ').title()}")
    y -= 22

    for para in (summary_text or "").splitlines():
        clean = para.strip()
        if not clean:
            y -= 8
            continue
        is_heading = clean.startswith("#") or clean.endswith(":")
        f_name = "Helvetica-Bold" if is_heading else "Helvetica"
        f_size = 12 if is_heading else 10.5
        display = clean.lstrip("# ").replace("**", "")
        for ln in _wrap_text(c, display, f_name, f_size, CONTENT_W):
            if y < BOTTOM_Y + 20:
                c.showPage()
                page_num += 1
                _draw_paper_background(c, "plain", page_num, f"Summary ({mode})", ink, body_font)
                y = TOP_Y - 12
            c.setFillColor(ink["heading"] if is_heading else ink["primary"])
            c.setFont(f_name, f_size)
            c.drawString(MARGIN_LEFT, y, ln)
            y -= 16

    c.save()
    return output_path
