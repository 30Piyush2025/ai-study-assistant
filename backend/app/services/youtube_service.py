"""YouTube URL validation, metadata retrieval, transcript extraction, and topic segmentation."""

import json
import logging
import re
import urllib.parse
import urllib.request
from typing import Any, Dict, List, Optional

import httpx
from youtube_transcript_api import YouTubeTranscriptApi
from youtube_transcript_api._errors import (
    NoTranscriptFound,
    TranscriptsDisabled,
    VideoUnavailable,
)

from app.config import get_settings
from app.models import UserSetting
from app.services.ai_provider import AIProviderService

logger = logging.getLogger(__name__)
settings = get_settings()

YOUTUBE_URL_PATTERNS = [
    r"(?:https?:\/\/)?(?:www\.|m\.)?youtube\.com\/watch\?(?:.*&)?v=([a-zA-Z0-9_-]{11})",
    r"(?:https?:\/\/)?youtu\.be\/([a-zA-Z0-9_-]{11})",
    r"(?:https?:\/\/)?(?:www\.)?youtube\.com\/embed\/([a-zA-Z0-9_-]{11})",
    r"(?:https?:\/\/)?(?:www\.)?youtube\.com\/shorts\/([a-zA-Z0-9_-]{11})",
    r"^([a-zA-Z0-9_-]{11})$",
]


class YouTubeTranscriptError(Exception):
    """Raised when a YouTube URL is invalid or no usable transcript is available."""


def extract_video_id(url_or_id: str) -> Optional[str]:
    clean = (url_or_id or "").strip()
    for pattern in YOUTUBE_URL_PATTERNS:
        match = re.search(pattern, clean)
        if match:
            return match.group(1)
    return None


def format_timestamp(seconds: float) -> str:
    total = max(0, int(seconds))
    hours = total // 3600
    mins = (total % 3600) // 60
    secs = total % 60
    if hours > 0:
        return f"{hours:02d}:{mins:02d}:{secs:02d}"
    return f"{mins:02d}:{secs:02d}"


def fetch_oembed_metadata(video_id: str) -> Dict[str, Any]:
    url = f"https://www.youtube.com/watch?v={video_id}"
    oembed_url = f"https://www.youtube.com/oembed?url={urllib.parse.quote(url)}&format=json"
    req = urllib.request.Request(
        oembed_url,
        headers={"User-Agent": "Mozilla/5.0 (compatible; AIStudyAssistant/1.0)"},
    )
    try:
        with urllib.request.urlopen(req, timeout=6) as resp:
            if resp.status == 200:
                data = json.loads(resp.read().decode("utf-8"))
                return {
                    "title": data.get("title", f"YouTube Video ({video_id})"),
                    "author": data.get("author_name", "YouTube Educator"),
                    "thumbnail_url": data.get("thumbnail_url", f"https://img.youtube.com/vi/{video_id}/hqdefault.jpg"),
                    "url": url,
                }
    except Exception:
        pass
    return {
        "title": f"YouTube Video ({video_id})",
        "author": "YouTube Educator",
        "thumbnail_url": f"https://img.youtube.com/vi/{video_id}/hqdefault.jpg",
        "url": url,
    }


def _normalize_segments(raw_items: Any) -> List[Dict[str, Any]]:
    out: List[Dict[str, Any]] = []
    for item in raw_items or []:
        if isinstance(item, dict):
            out.append({
                "text": item.get("text", ""),
                "start": float(item.get("start", 0.0)),
                "duration": float(item.get("duration", 0.0)),
            })
        else:
            out.append({
                "text": getattr(item, "text", ""),
                "start": float(getattr(item, "start", 0.0)),
                "duration": float(getattr(item, "duration", 0.0)),
            })
    return out


def _fetch_raw_transcript(video_id: str) -> List[Dict[str, Any]]:
    """Fetch transcript supporting v0.6/v1.x APIs with auto-generated & translated caption fallbacks."""
    preferred_langs = ["en", "en-US", "en-GB", "hi", "hi-IN"]
    try:
        # Direct fast path
        if hasattr(YouTubeTranscriptApi, "get_transcript"):
            try:
                return _normalize_segments(YouTubeTranscriptApi.get_transcript(video_id, languages=preferred_langs))
            except NoTranscriptFound:
                pass
            if hasattr(YouTubeTranscriptApi, "list_transcripts"):
                transcript_list = YouTubeTranscriptApi.list_transcripts(video_id)
                for finder in ("find_manually_created_transcript", "find_generated_transcript"):
                    if hasattr(transcript_list, finder):
                        try:
                            tr = getattr(transcript_list, finder)(preferred_langs)
                            return _normalize_segments(tr.fetch())
                        except Exception:
                            continue
                for tr in transcript_list:
                    try:
                        if getattr(tr, "is_translatable", False) and tr.language_code not in preferred_langs:
                            return _normalize_segments(tr.translate("en").fetch())
                        return _normalize_segments(tr.fetch())
                    except Exception:
                        continue
                raise NoTranscriptFound(video_id, preferred_langs, None)

        api = YouTubeTranscriptApi()
        try:
            return _normalize_segments(api.fetch(video_id, languages=preferred_langs))
        except NoTranscriptFound:
            if hasattr(api, "list"):
                transcript_list = api.list(video_id)
                for tr in transcript_list:
                    try:
                        if getattr(tr, "is_translatable", False) and tr.language_code not in preferred_langs:
                            return _normalize_segments(tr.translate("en").fetch())
                        return _normalize_segments(tr.fetch())
                    except Exception:
                        continue
            raise
    except (TranscriptsDisabled, NoTranscriptFound) as exc:
        raise YouTubeTranscriptError(
            "This YouTube video does not have usable captions/transcripts enabled."
        ) from exc
    except VideoUnavailable as exc:
        raise YouTubeTranscriptError("The YouTube video is unavailable or private.") from exc
    except Exception as exc:
        msg = str(exc)
        if "blocking requests from your ip" in msg.lower() or "ipblocked" in msg.lower() or "requestblocked" in msg.lower():
            raise YouTubeTranscriptError(
                "YouTube blocked direct caption fetching from this cloud server IP."
            ) from exc
        raise YouTubeTranscriptError(
            f"Unable to retrieve YouTube transcript for video '{video_id}': {msg}"
        ) from exc


def _fetch_transcript_via_gemini(
    video_url: str,
    user_settings: Optional[UserSetting] = None,
) -> List[Dict[str, Any]]:
    """Use Gemini multimodal video understanding directly on a public YouTube URL."""
    ai = AIProviderService(user_settings)
    if not ai.gemini_key:
        raise YouTubeTranscriptError("GEMINI_API_KEY is not configured.")

    url = f"https://generativelanguage.googleapis.com/v1beta/models/{ai.gemini_model}:generateContent"
    prompt = (
        "Watch and listen carefully to this public YouTube lecture video and extract a detailed, accurate, "
        "timestamped study transcript and explanation covering all spoken concepts, definitions, formulas, and examples.\n"
        "Return ONLY valid JSON with this exact schema:\n"
        '{"segments": [{"timestamp": "MM:SS", "topic": "Short topic heading", "text": "Detailed content spoken/shown in this segment"}]}\n'
        "Rules:\n"
        "- Divide the video into chronological 1-4 minute segments (or major topic transitions).\n"
        "- Stay strictly faithful to what is taught in the video; do not invent unrelated material."
    )
    payload: Dict[str, Any] = {
        "contents": [
            {
                "parts": [
                    {"file_data": {"file_uri": video_url}},
                    {"text": prompt},
                ]
            }
        ],
        "generationConfig": {
            "temperature": 0.2,
            "responseMimeType": "application/json",
        },
    }

    try:
        timeout = max(90.0, float(settings.AI_REQUEST_TIMEOUT))
        with httpx.Client(timeout=timeout) as client:
            resp = client.post(url, params={"key": ai.gemini_key}, json=payload)
        if resp.status_code == 429:
            raise YouTubeTranscriptError("Gemini API rate limit exceeded. Please retry shortly.")
        if resp.status_code >= 400:
            detail = resp.text[:250]
            try:
                err_json = resp.json()
                detail = err_json.get("error", {}).get("message") or detail
            except Exception:
                pass
            raise YouTubeTranscriptError(f"Gemini video extraction error ({resp.status_code}): {detail}")

        data = resp.json()
        candidates = data.get("candidates") or []
        if not candidates:
            raise YouTubeTranscriptError("Gemini returned no content for this YouTube video (ensure the video is public).")
        parts = candidates[0].get("content", {}).get("parts", [])
        raw_text = "".join(p.get("text", "") for p in parts).strip()
        if not raw_text:
            raise YouTubeTranscriptError("Gemini returned an empty transcript for this YouTube video.")

        cleaned = raw_text
        fence = re.search(r"```(?:json)?\s*([\s\S]*?)```", cleaned)
        if fence:
            cleaned = fence.group(1).strip()

        segments_out: List[Dict[str, Any]] = []
        try:
            parsed = json.loads(cleaned)
            raw_segs = parsed.get("segments") if isinstance(parsed, dict) else parsed
            if isinstance(raw_segs, list):
                for idx, seg in enumerate(raw_segs, start=1):
                    if not isinstance(seg, dict):
                        continue
                    seg_text = re.sub(r"\s+", " ", str(seg.get("text") or "")).strip()
                    if not seg_text:
                        continue
                    ts = str(seg.get("timestamp") or format_timestamp((idx - 1) * 120)).strip()[:16]
                    topic = str(seg.get("topic") or f"Segment @ {ts}").strip()[:120]
                    segments_out.append({
                        "page_number": len(segments_out) + 1,
                        "timestamp_str": ts,
                        "topic_label": topic,
                        "text": f"[{ts}] {topic}: {seg_text}",
                    })
        except json.JSONDecodeError:
            pass

        if not segments_out and len(raw_text) >= 40:
            segments_out.append({
                "page_number": 1,
                "timestamp_str": "00:00",
                "topic_label": "Full Video Summary & Transcript",
                "text": f"[00:00] {raw_text}",
            })

        if not segments_out:
            raise YouTubeTranscriptError("Could not extract usable segments from Gemini response.")
        return segments_out
    except YouTubeTranscriptError:
        raise
    except httpx.TimeoutException as exc:
        raise YouTubeTranscriptError("Gemini video analysis timed out. Try a shorter lecture or retry.") from exc
    except httpx.HTTPError as exc:
        raise YouTubeTranscriptError(f"Gemini video request failed: {exc}") from exc


def segment_transcript_into_topics(segments: List[Dict[str, Any]], window_seconds: int = 180) -> List[Dict[str, Any]]:
    """Group timestamped captions into logical topic segments (~3 min windows or natural pauses)."""
    if not segments:
        return []

    grouped: List[Dict[str, Any]] = []
    current_lines: List[str] = []
    bucket_start = float(segments[0].get("start", 0.0))

    for seg in segments:
        text = re.sub(r"\s+", " ", (seg.get("text") or "").replace("\n", " ")).strip()
        if not text:
            continue
        start = float(seg.get("start", 0.0))
        if current_lines and (start - bucket_start >= window_seconds):
            joined = " ".join(current_lines)
            ts = format_timestamp(bucket_start)
            grouped.append({
                "page_number": len(grouped) + 1,
                "timestamp_str": ts,
                "topic_label": f"Segment @ {ts}",
                "text": f"[{ts}] {joined}",
            })
            current_lines = [text]
            bucket_start = start
        else:
            current_lines.append(text)

    if current_lines:
        ts = format_timestamp(bucket_start)
        grouped.append({
            "page_number": len(grouped) + 1,
            "timestamp_str": ts,
            "topic_label": f"Segment @ {ts}",
            "text": f"[{ts}] {' '.join(current_lines)}",
        })

    return grouped


def process_youtube_url(
    url_or_id: str,
    custom_title: Optional[str] = None,
    user_settings: Optional[UserSetting] = None,
) -> Dict[str, Any]:
    video_id = extract_video_id(url_or_id)
    if not video_id:
        raise YouTubeTranscriptError(
            "Invalid YouTube URL. Please provide a valid youtube.com/watch?v=... or youtu.be/... link."
        )

    meta = fetch_oembed_metadata(video_id)
    if custom_title and custom_title.strip():
        meta["title"] = custom_title.strip()

    topic_segments: List[Dict[str, Any]] = []
    extraction_method = "youtube_captions"

    try:
        raw_segments = _fetch_raw_transcript(video_id)
        if not raw_segments:
            raise YouTubeTranscriptError("No transcript lines were found for this video.")
        topic_segments = segment_transcript_into_topics(raw_segments)
        if not topic_segments:
            raise YouTubeTranscriptError("Retrieved transcript contained no readable text.")
    except YouTubeTranscriptError as caption_err:
        ai = AIProviderService(user_settings)
        if not ai.gemini_key:
            raise YouTubeTranscriptError(
                f"{caption_err} Tip: Add your free Gemini API key in Settings to enable direct AI video extraction."
            ) from caption_err

        logger.info("YouTube caption fetch failed (%s); falling back to Gemini direct video extraction.", caption_err)
        try:
            topic_segments = _fetch_transcript_via_gemini(meta["url"], user_settings=user_settings)
            extraction_method = "gemini_video"
        except YouTubeTranscriptError as gemini_err:
            raise YouTubeTranscriptError(f"{caption_err} Gemini video fallback failed: {gemini_err}") from gemini_err

    full_text = "\n\n".join(seg["text"] for seg in topic_segments)
    return {
        "video_id": video_id,
        "title": meta["title"],
        "author": meta["author"],
        "url": meta["url"],
        "thumbnail_url": meta["thumbnail_url"],
        "segments": topic_segments,
        "full_text": full_text,
        "page_count": len(topic_segments),
        "word_count": len(full_text.split()),
        "extraction_method": extraction_method,
    }
