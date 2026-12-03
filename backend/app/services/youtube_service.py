"""YouTube URL validation, metadata retrieval, transcript extraction, and topic segmentation."""

import json
import re
import urllib.parse
import urllib.request
from typing import Any, Dict, List, Optional

from youtube_transcript_api import YouTubeTranscriptApi
from youtube_transcript_api._errors import (
    NoTranscriptFound,
    TranscriptsDisabled,
    VideoUnavailable,
)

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
        raise YouTubeTranscriptError(
            f"Unable to retrieve YouTube transcript for video '{video_id}': {exc}"
        ) from exc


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


def process_youtube_url(url_or_id: str, custom_title: Optional[str] = None) -> Dict[str, Any]:
    video_id = extract_video_id(url_or_id)
    if not video_id:
        raise YouTubeTranscriptError(
            "Invalid YouTube URL. Please provide a valid youtube.com/watch?v=... or youtu.be/... link."
        )

    meta = fetch_oembed_metadata(video_id)
    if custom_title and custom_title.strip():
        meta["title"] = custom_title.strip()

    raw_segments = _fetch_raw_transcript(video_id)
    if not raw_segments:
        raise YouTubeTranscriptError("No transcript lines were found for this video.")

    topic_segments = segment_transcript_into_topics(raw_segments)
    if not topic_segments:
        raise YouTubeTranscriptError("Retrieved transcript contained no readable text.")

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
    }
