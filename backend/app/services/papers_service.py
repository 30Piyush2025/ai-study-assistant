"""Google Search-grounded Exam & PYQ Paper Finder + SSRF-safe paper importer."""

import ipaddress
import json
import logging
import re
import secrets
import socket
import urllib.parse
from html.parser import HTMLParser
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

import httpx
from fastapi import HTTPException
from sqlalchemy.orm import Session

from app.config import get_settings
from app.models import UploadedDocument, User, UserSetting
from app.security import sanitize_filename, sanitize_text
from app.services.ai_provider import AIProviderService
from app.services.document_processor import (
    chunk_document_pages,
    chunk_plain_text,
    clean_extracted_text,
    extract_pdf_with_ocr,
)
from app.services.rag_service import index_document_chunks
from app.services.supabase_service import supabase_service

logger = logging.getLogger(__name__)
settings = get_settings()


class _HtmlPaperParser(HTMLParser):
    """Extract clean readable text and linked PDF URLs from an HTML exam archive page."""

    def __init__(self, base_url: str) -> None:
        super().__init__()
        self.base_url = base_url
        self._skip_depth = 0
        self.text_parts: List[str] = []
        self.pdf_links: List[Dict[str, str]] = []
        self._current_href: Optional[str] = None
        self._current_link_text: List[str] = []
        self._seen_pdfs = set()

    def handle_starttag(self, tag: str, attrs: List[Tuple[str, Optional[str]]]) -> None:
        t = tag.lower()
        if t in ("script", "style", "noscript", "svg"):
            self._skip_depth += 1
            return
        if t == "a":
            attr_map = dict(attrs)
            href = (attr_map.get("href") or "").strip()
            if href:
                self._current_href = urllib.parse.urljoin(self.base_url, href)
                self._current_link_text = []

    def handle_endtag(self, tag: str) -> None:
        t = tag.lower()
        if t in ("script", "style", "noscript", "svg"):
            self._skip_depth = max(0, self._skip_depth - 1)
            return
        if t == "a" and self._current_href:
            href = self._current_href
            label = re.sub(r"\s+", " ", " ".join(self._current_link_text)).strip()
            parsed = urllib.parse.urlparse(href)
            if (
                parsed.scheme in ("http", "https")
                and (".pdf" in parsed.path.lower() or "pdf" in parsed.query.lower())
                and href not in self._seen_pdfs
            ):
                self._seen_pdfs.add(href)
                fallback_name = Path(parsed.path).name or "Exam Paper PDF"
                self.pdf_links.append({
                    "title": (label or fallback_name)[:140],
                    "url": href,
                })
            self._current_href = None
            self._current_link_text = []

    def handle_data(self, data: str) -> None:
        if self._skip_depth > 0:
            return
        clean = data.strip()
        if not clean:
            return
        self.text_parts.append(clean)
        if self._current_href is not None:
            self._current_link_text.append(clean)


def _is_safe_http_url(raw_url: str) -> str:
    """Validate http/https URL and block private/loopback/link-local SSRF targets."""
    url = (raw_url or "").strip()
    parsed = urllib.parse.urlparse(url)
    if parsed.scheme not in ("http", "https") or not parsed.hostname:
        raise HTTPException(status_code=400, detail="Please provide a valid http(s) URL.")

    host = parsed.hostname.strip().lower()
    if host in ("localhost", "localhost.localdomain") or host.endswith(".local"):
        raise HTTPException(status_code=400, detail="Local or internal hostnames are not allowed.")

    try:
        infos = socket.getaddrinfo(host, None)
    except socket.gaierror as exc:
        raise HTTPException(status_code=422, detail=f"Could not resolve hostname '{host}'.") from exc

    for info in infos:
        ip_str = info[4][0]
        try:
            ip_obj = ipaddress.ip_address(ip_str)
        except ValueError:
            continue
        if (
            ip_obj.is_private
            or ip_obj.is_loopback
            or ip_obj.is_link_local
            or ip_obj.is_multicast
            or ip_obj.is_reserved
            or ip_obj.is_unspecified
        ):
            raise HTTPException(status_code=400, detail="Access to private or internal IP addresses is blocked.")

    return url


def _safe_url_or_empty(url: str) -> str:
    clean = (url or "").strip()
    parsed = urllib.parse.urlparse(clean)
    if parsed.scheme in ("http", "https") and parsed.netloc:
        return clean
    return ""


def _domain_label(url: str) -> str:
    try:
        return urllib.parse.urlparse(url).netloc.replace("www.", "") or "Web Source"
    except Exception:
        return "Web Source"


def _parse_json_object(raw_text: str) -> Optional[Dict[str, Any]]:
    cleaned = (raw_text or "").strip()
    fence = re.search(r"```(?:json)?\s*([\s\S]*?)```", cleaned)
    if fence:
        cleaned = fence.group(1).strip()
    try:
        obj = json.loads(cleaned)
        return obj if isinstance(obj, dict) else None
    except json.JSONDecodeError:
        brace_match = re.search(r"\{[\s\S]*\}", cleaned)
        if brace_match:
            try:
                obj = json.loads(brace_match.group(0))
                return obj if isinstance(obj, dict) else None
            except json.JSONDecodeError:
                return None
    return None


def search_exam_papers(
    query: str,
    education_level: str = "",
    board_or_university: str = "",
    subject: str = "",
    years_requested: int = 4,
    user_settings: Optional[UserSetting] = None,
) -> Dict[str, Any]:
    """Search Google via Gemini grounding for previous-year exam papers, official links, and repeated topics."""
    clean_query = sanitize_text(query, 500)
    clean_level = sanitize_text(education_level, 120)
    clean_board = sanitize_text(board_or_university, 160)
    clean_subject = sanitize_text(subject, 160)

    context_parts = [f"Student request: {clean_query}"]
    if clean_level:
        context_parts.append(f"Class / Level: {clean_level}")
    if clean_board:
        context_parts.append(f"Board / University: {clean_board}")
    if clean_subject:
        context_parts.append(f"Subject: {clean_subject}")
    context_parts.append(f"Years requested: Last {years_requested} years")

    system = (
        "You are an academic Exam Paper & PYQ Finder assistant powered by Google Search.\n"
        "Use Google Search to find real, accessible official previous-year question papers (PYQs), "
        "sample papers, marking schemes, and official board/university exam archives matching the student's request.\n"
        "Prefer official portals first (e.g., cbseacademic.nic.in, cbse.gov.in, cisce.org, nta.ac.in, "
        "official state boards, and university exam/PYQ repositories), plus reputable educational archives.\n"
        "NEVER fabricate URLs — only include URLs that you actually observed in Google Search results.\n"
        "Return ONLY valid JSON (no commentary outside JSON) matching this schema:\n"
        "{\n"
        '  "summary": "2-4 sentence student-friendly overview of available papers and exam pattern",\n'
        '  "papers": [{\n'
        '    "title": "Exact paper title with year",\n'
        '    "year": "2024 or 2021-2024",\n'
        '    "paper_type": "PYQ | Sample Paper | Marking Scheme | Archive",\n'
        '    "source_name": "Portal/Publisher name",\n'
        '    "url": "https://...",\n'
        '    "is_pdf_likely": true,\n'
        '    "description": "1 sentence on what this link provides"\n'
        "  }],\n"
        '  "repeated_topics": [{\n'
        '    "topic": "High-yield chapter or question theme",\n'
        '    "frequency": "e.g., Appeared in 4/4 years",\n'
        '    "weightage_hint": "e.g., High weightage / Long-answer section"\n'
        "  }]\n"
        "}"
    )

    prompt = (
        "\n".join(context_parts)
        + "\n\nFind direct links for previous years question papers, sample papers, and marking schemes, "
        "and list the most repeated exam topics across these years."
    )

    ai = AIProviderService(user_settings)
    res = ai.search_with_google(prompt=prompt, system_instruction=system, temperature=0.2)
    grounding_sources = res.get("grounding_sources") or []
    web_queries = res.get("web_search_queries") or []
    provider = res.get("provider", "local_fallback")
    provider_note = res.get("error")

    summary = ""
    papers: List[Dict[str, Any]] = []
    repeated_topics: List[Dict[str, str]] = []

    raw_text = res.get("text") or ""
    parsed = _parse_json_object(raw_text) if raw_text else None
    if parsed:
        summary = str(parsed.get("summary") or "").strip()
        for item in parsed.get("papers") or []:
            if not isinstance(item, dict):
                continue
            safe_url = _safe_url_or_empty(str(item.get("url") or ""))
            if not safe_url:
                continue
            papers.append({
                "title": str(item.get("title") or "Question Paper")[:200],
                "year": str(item.get("year") or "Recent")[:32],
                "paper_type": str(item.get("paper_type") or "PYQ")[:40],
                "source_name": str(item.get("source_name") or _domain_label(safe_url))[:100],
                "url": safe_url,
                "is_pdf_likely": bool(item.get("is_pdf_likely", ".pdf" in safe_url.lower())),
                "description": str(item.get("description") or "")[:300],
            })
        for rt in parsed.get("repeated_topics") or []:
            if not isinstance(rt, dict):
                continue
            topic = str(rt.get("topic") or "").strip()
            if topic:
                repeated_topics.append({
                    "topic": topic[:160],
                    "frequency": str(rt.get("frequency") or "Frequently asked")[:64],
                    "weightage_hint": str(rt.get("weightage_hint") or "Important")[:100],
                })
    elif raw_text:
        summary = raw_text[:1500]

    # Ensure every verified Google grounding chunk is directly accessible as a paper/source card
    existing_urls = {p["url"] for p in papers}
    for src in grounding_sources:
        s_url = _safe_url_or_empty(src.get("url", ""))
        if not s_url or s_url in existing_urls:
            continue
        existing_urls.add(s_url)
        s_title = src.get("title") or "Verified Exam Resource"
        papers.append({
            "title": s_title[:200],
            "year": "Verified",
            "paper_type": "Official / Search Result",
            "source_name": _domain_label(s_url),
            "url": s_url,
            "is_pdf_likely": ".pdf" in s_url.lower(),
            "description": "Verified source discovered by Google Search grounding.",
        })

    if not summary:
        if provider == "local_fallback":
            encoded_q = urllib.parse.quote_plus(f"{clean_query} {clean_board} {clean_subject} previous year question paper pdf")
            summary = (
                f"Live Google Search grounding requires a Gemini API key in Settings. "
                f"You can add your free Gemini key in Settings, or explore the curated official search links below for '{clean_query}'."
            )
            if not papers:
                papers = [
                    {
                        "title": f"Google Search: {clean_query} PDF",
                        "year": f"Last {years_requested} yrs",
                        "paper_type": "Search Portal",
                        "source_name": "google.com",
                        "url": f"https://www.google.com/search?q={encoded_q}",
                        "is_pdf_likely": False,
                        "description": "Direct Google search for matching previous-year question papers.",
                    },
                    {
                        "title": "CBSE Academic Question Bank & Sample Papers",
                        "year": "Official",
                        "paper_type": "Official Archive",
                        "source_name": "cbseacademic.nic.in",
                        "url": "https://cbseacademic.nic.in/SQP_CLASSX_2023-24.html",
                        "is_pdf_likely": False,
                        "description": "Official CBSE Academic sample papers & marking schemes archive.",
                    },
                ]
        else:
            summary = f"Found {len(papers)} verified exam paper resources for '{clean_query}'."

    return {
        "summary": summary,
        "papers": papers[:15],
        "grounding_sources": grounding_sources[:15],
        "web_search_queries": web_queries[:10],
        "repeated_topics": repeated_topics[:10],
        "provider": provider,
        "provider_note": provider_note,
    }


def _fetch_url_safely(raw_url: str, max_bytes: int) -> Tuple[str, str, bytes]:
    """Fetch remote URL following redirects with SSRF validation on every hop."""
    current_url = _is_safe_http_url(raw_url)
    headers = {
        "User-Agent": "Mozilla/5.0 (compatible; AIStudyAssistant/2.0)",
        "Accept": "application/pdf,text/html,application/xhtml+xml,*/*;q=0.8",
    }

    with httpx.Client(timeout=30.0, follow_redirects=False) as client:
        for _ in range(6):
            _is_safe_http_url(current_url)
            with client.stream("GET", current_url, headers=headers) as resp:
                if resp.status_code in (301, 302, 303, 307, 308):
                    loc = resp.headers.get("location")
                    if not loc:
                        break
                    current_url = urllib.parse.urljoin(current_url, loc.strip())
                    continue
                if resp.status_code >= 400:
                    raise HTTPException(
                        status_code=422,
                        detail=f"Source site returned HTTP {resp.status_code}. Please open the link in a new tab or upload the PDF manually.",
                    )
                cl = resp.headers.get("content-length")
                if cl and cl.isdigit() and int(cl) > max_bytes:
                    raise HTTPException(
                        status_code=413,
                        detail=f"Remote file exceeds {settings.MAX_UPLOAD_SIZE_MB} MB limit.",
                    )
                buf = bytearray()
                for chunk in resp.iter_bytes(65536):
                    buf.extend(chunk)
                    if len(buf) > max_bytes:
                        raise HTTPException(
                            status_code=413,
                            detail=f"Remote file exceeds {settings.MAX_UPLOAD_SIZE_MB} MB limit.",
                        )
                content_type = (resp.headers.get("content-type") or "").lower()
                return current_url, content_type, bytes(buf)

    raise HTTPException(status_code=422, detail="Too many redirects while fetching the exam paper URL.")


def import_paper_from_url(
    db: Session,
    current_user: User,
    url: str,
    title: str = "",
    subject: str = "General",
    user_settings: Optional[UserSetting] = None,
) -> Dict[str, Any]:
    """Download a discovered paper PDF or webpage safely into UploadedDocument + RAG chunks."""
    max_bytes = settings.MAX_UPLOAD_SIZE_MB * 1024 * 1024
    try:
        final_url, content_type, raw_bytes = _fetch_url_safely(url, max_bytes=max_bytes)
    except HTTPException:
        raise
    except httpx.TimeoutException as exc:
        raise HTTPException(status_code=422, detail="Timed out while fetching the paper URL.") from exc
    except httpx.HTTPError as exc:
        raise HTTPException(status_code=422, detail=f"Could not fetch URL: {exc}") from exc

    safe_subject = sanitize_text(subject, 200) or "General"
    is_pdf = raw_bytes.lstrip().startswith(b"%PDF") or "application/pdf" in content_type

    if is_pdf:
        extracted = extract_pdf_with_ocr(raw_bytes)
        full_text = extracted["full_text"]
        if not full_text:
            raise HTTPException(
                status_code=422,
                detail="Downloaded PDF contained no extractable text.",
            )
        parsed_path = Path(urllib.parse.urlparse(final_url).path).name or "exam_paper.pdf"
        if not parsed_path.lower().endswith(".pdf"):
            parsed_path = f"{parsed_path}.pdf"
        safe_name = sanitize_filename(parsed_path)
        stored_name = f"{secrets.token_hex(6)}_{safe_name}"
        storage_key, local_vault_path = supabase_service.save_bytes(
            user_uuid=str(current_user.id),
            category="uploads",
            filename=stored_name,
            data=raw_bytes,
            content_type="application/pdf",
        )
        doc_title = sanitize_text(title, 255) or Path(safe_name).stem.replace("_", " ").strip() or "Exam Paper"
        doc = UploadedDocument(
            user_id=current_user.id,
            title=doc_title[:255],
            filename=safe_name,
            file_path=local_vault_path,
            storage_key=storage_key,
            source_type=extracted["source_type"],
            source_url=final_url[:500],
            subject=safe_subject,
            page_count=extracted["page_count"],
            word_count=extracted["word_count"],
            ocr_used=extracted["ocr_used"],
            status="ready",
            extracted_text=full_text,
            doc_metadata={"origin": "paper_finder", "ocr_pages": extracted["ocr_pages"]},
        )
        db.add(doc)
        db.commit()
        db.refresh(doc)
        chunks = chunk_document_pages(extracted["pages"])
        index_document_chunks(db, doc, chunks, user_settings)
        db.refresh(doc)
        return {
            "imported": True,
            "is_pdf": True,
            "final_url": final_url,
            "discovered_pdfs": [],
            "document": {
                "id": doc.id,
                "title": doc.title,
                "source_type": doc.source_type,
                "subject": doc.subject,
                "page_count": doc.page_count,
                "word_count": doc.word_count,
            },
        }

    # Webpage HTML: extract readable content + any linked PDF papers on that page
    html_text = raw_bytes.decode("utf-8", errors="replace")
    parser = _HtmlPaperParser(final_url)
    parser.feed(html_text)
    cleaned_text = clean_extracted_text("\n".join(parser.text_parts))
    discovered_pdfs = parser.pdf_links[:15]

    if len(cleaned_text) < 80 and not discovered_pdfs:
        raise HTTPException(
            status_code=422,
            detail="This webpage blocked scraping or contained too little readable text. Open it directly in a new tab.",
        )

    saved_doc = None
    if len(cleaned_text) >= 80:
        doc_title = sanitize_text(title, 255) or f"Exam Resource ({_domain_label(final_url)})"
        doc = UploadedDocument(
            user_id=current_user.id,
            title=doc_title[:255],
            filename="exam_resource.txt",
            source_type="text",
            source_url=final_url[:500],
            subject=safe_subject,
            page_count=1,
            word_count=len(cleaned_text.split()),
            ocr_used=False,
            status="ready",
            extracted_text=cleaned_text[:200000],
            doc_metadata={"origin": "paper_finder_web", "discovered_pdfs": discovered_pdfs},
        )
        db.add(doc)
        db.commit()
        db.refresh(doc)
        chunks = chunk_plain_text(cleaned_text[:200000])
        index_document_chunks(db, doc, chunks, user_settings)
        db.refresh(doc)
        saved_doc = {
            "id": doc.id,
            "title": doc.title,
            "source_type": doc.source_type,
            "subject": doc.subject,
            "page_count": doc.page_count,
            "word_count": doc.word_count,
        }

    return {
        "imported": saved_doc is not None,
        "is_pdf": False,
        "final_url": final_url,
        "discovered_pdfs": discovered_pdfs,
        "document": saved_doc,
    }
