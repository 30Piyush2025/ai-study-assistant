"""YouTube URL validation, metadata retrieval, transcript extraction, and topic segmentation."""

import html
import json
import logging
import re
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
from concurrent.futures import ThreadPoolExecutor, as_completed
from typing import Any, Dict, List, Optional, Tuple

import httpx
from youtube_transcript_api import YouTubeTranscriptApi
from youtube_transcript_api._errors import (
    NoTranscriptFound,
    TranscriptsDisabled,
    VideoUnavailable,
)

from app.config import get_settings
from app.models import UserSetting
from app.services.ai_provider import AIProviderError, AIProviderService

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


def _clean_youtube_error(msg: str) -> str:
    lower = (msg or "").lower()
    if any(tok in lower for tok in ("blocking requests from your ip", "ipblocked", "requestblocked", "403 client error", "too many requests", "429")):
        return "YouTube blocked direct caption fetching from the cloud server IP."
    if "no transcript" in lower or "transcriptsdisabled" in lower:
        return "This YouTube video does not have captions/transcripts enabled."
    if "unavailable" in lower or "private" in lower:
        return "This YouTube video is unavailable or private."
    first_line = (msg or "").strip().splitlines()[0][:200] if msg else "Caption fetch failed."
    return first_line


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
        raise YouTubeTranscriptError(_clean_youtube_error(str(exc))) from exc


def _extract_balanced_json_array(text: str, marker: str) -> Optional[List[Any]]:
    idx = text.find(marker)
    if idx == -1:
        return None
    start = text.find("[", idx + len(marker))
    if start == -1:
        return None
    depth = 0
    in_str = False
    esc = False
    for pos in range(start, min(len(text), start + 60000)):
        ch = text[pos]
        if in_str:
            if esc:
                esc = False
            elif ch == "\\":
                esc = True
            elif ch == '"':
                in_str = False
            continue
        if ch == '"':
            in_str = True
        elif ch == "[":
            depth += 1
        elif ch == "]":
            depth -= 1
            if depth == 0:
                try:
                    parsed = json.loads(text[start : pos + 1])
                    return parsed if isinstance(parsed, list) else None
                except json.JSONDecodeError:
                    return None
    return None


def _parse_timedtext_payload(raw: str) -> List[Dict[str, Any]]:
    body = (raw or "").strip()
    if not body:
        return []
    if body.startswith("{"):
        try:
            data = json.loads(body)
            segs: List[Dict[str, Any]] = []
            for ev in data.get("events") or []:
                parts = [s.get("utf8", "") for s in (ev.get("segs") or []) if isinstance(s, dict)]
                txt = html.unescape("".join(parts)).replace("\n", " ").strip()
                if txt:
                    segs.append({
                        "text": txt,
                        "start": float(ev.get("tStartMs", 0)) / 1000.0,
                        "duration": float(ev.get("dDurationMs", 0)) / 1000.0,
                    })
            return segs
        except Exception:
            return []
    try:
        root = ET.fromstring(body)
        segs = []
        for elem in root.findall(".//text"):
            txt = html.unescape("".join(elem.itertext())).replace("\n", " ").strip()
            if txt:
                segs.append({
                    "text": txt,
                    "start": float(elem.attrib.get("start", 0.0)),
                    "duration": float(elem.attrib.get("dur", 0.0)),
                })
        return segs
    except Exception:
        return []


def _fetch_watch_page_captions_and_meta(video_id: str) -> Tuple[List[Dict[str, Any]], Dict[str, Any]]:
    """Fetch watch page HTML (short timeout) to extract captionTracks and video description metadata."""
    extra: Dict[str, Any] = {"description": ""}
    watch_url = f"https://www.youtube.com/watch?v={video_id}&hl=en"
    headers = {
        "User-Agent": (
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
            "(KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
        ),
        "Accept-Language": "en-US,en;q=0.9",
    }
    try:
        with httpx.Client(timeout=6.0, follow_redirects=True, headers=headers) as client:
            resp = client.get(watch_url)
            if resp.status_code != 200:
                return [], extra
            page_html = resp.text

            desc_match = re.search(r'"shortDescription":"((?:\\.|[^"\\])*)"', page_html)
            if desc_match:
                try:
                    extra["description"] = json.loads(f'"{desc_match.group(1)}"')[:4500]
                except Exception:
                    pass
            if not extra["description"]:
                meta_desc = re.search(r'<meta\s+name="description"\s+content="([^"]*)"', page_html, re.IGNORECASE)
                if meta_desc:
                    extra["description"] = html.unescape(meta_desc.group(1)).strip()

            tracks = _extract_balanced_json_array(page_html, '"captionTracks":')
            if not tracks:
                return [], extra

            preferred = ("en", "en-US", "en-GB", "hi", "hi-IN")
            ordered = sorted(
                [t for t in tracks if isinstance(t, dict) and t.get("baseUrl")],
                key=lambda t: (0 if t.get("languageCode") in preferred else 1, 0 if t.get("kind") != "asr" else 1),
            )
            for track in ordered[:2]:
                base_url = str(track["baseUrl"]).replace("\\u0026", "&")
                try:
                    cap_resp = client.get(f"{base_url}&fmt=json3" if "fmt=" not in base_url else base_url)
                    if cap_resp.status_code == 200:
                        segs = _parse_timedtext_payload(cap_resp.text)
                        if segs:
                            return segs, extra
                except Exception:
                    continue
    except Exception as exc:
        logger.debug("Watch page caption/meta fetch skipped: %s", exc)
    return [], extra


def _parse_ai_segments_json(raw_text: str) -> List[Dict[str, Any]]:
    cleaned = (raw_text or "").strip()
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
    return segments_out


def _parse_gemini_video_response(resp: httpx.Response) -> str:
    data = resp.json()
    candidates = data.get("candidates") or []
    if not candidates:
        raise YouTubeTranscriptError("Gemini returned no content for this YouTube video (ensure the video is public).")
    parts = candidates[0].get("content", {}).get("parts", [])
    raw_text = "".join(p.get("text", "") for p in parts).strip()
    if not raw_text:
        raise YouTubeTranscriptError("Gemini returned an empty transcript for this YouTube video.")
    return raw_text


def _is_token_limit_error(detail: str) -> bool:
    low = (detail or "").lower()
    return "maximum number of tokens" in low or "token count exceeds" in low or "exceeds the maximum" in low


def _fetch_transcript_via_gemini(
    video_url: str,
    user_settings: Optional[UserSetting] = None,
) -> List[Dict[str, Any]]:
    """
    Use Gemini multimodal video understanding on a public YouTube URL.
    Uses MEDIA_RESOLUTION_LOW first (~3x fewer tokens -> handles ~2.5h lectures in 1 call),
    and falls back automatically to 35-minute video_metadata chunks for ultra-long 2.5h-4h+ lectures.
    """
    ai = AIProviderService(user_settings)
    if not ai.gemini_key:
        raise YouTubeTranscriptError("GEMINI_API_KEY is not configured.")

    prompt = (
        "Extract a thorough, accurate, timestamped study transcript and key explanations from this public YouTube lecture video "
        "covering spoken concepts, definitions, formulas, and examples.\n"
        "Return ONLY valid JSON:\n"
        '{"segments": [{"timestamp": "MM:SS", "topic": "Short heading", "text": "Detailed segment notes/transcript"}]}\n'
        "Rules: 4-10 chronological segments covering the lecture faithfully; no invented content."
    )

    def _build_payload(
        media_resolution: Optional[str] = "MEDIA_RESOLUTION_LOW",
        start_sec: Optional[int] = None,
        end_sec: Optional[int] = None,
    ) -> Dict[str, Any]:
        part_video: Dict[str, Any] = {"file_data": {"mime_type": "video/mp4", "file_uri": video_url}}
        if start_sec is not None and end_sec is not None:
            part_video["video_metadata"] = {
                "start_offset": f"{start_sec}s",
                "end_offset": f"{end_sec}s",
            }
        seg_prompt = prompt
        if start_sec is not None and end_sec is not None:
            seg_prompt = (
                f"For the video clip from {format_timestamp(start_sec)} to {format_timestamp(end_sec)}, "
                + prompt
            )
        return {
            "contents": [{"role": "user", "parts": [part_video, {"text": seg_prompt}]}],
            "generationConfig": ai.gemini_generation_config(
                temperature=0.2,
                json_mode=True,
                disable_thinking=True,
                media_resolution=media_resolution,
            ),
        }

    try:
        timeout = max(90.0, float(settings.AI_REQUEST_TIMEOUT))
        resp = ai._post_gemini("generateContent", _build_payload("MEDIA_RESOLUTION_LOW"), timeout=timeout)

        # Older models or gateways might reject mediaResolution; retry once cleanly without it
        if resp.status_code == 400 and "media" in (resp.text or "").lower() and "resolution" in (resp.text or "").lower():
            resp = ai._post_gemini("generateContent", _build_payload(None), timeout=timeout)

        if resp.status_code == 200:
            segments_out = _parse_ai_segments_json(_parse_gemini_video_response(resp))
            if not segments_out:
                raise YouTubeTranscriptError("Could not extract usable segments from Gemini response.")
            return segments_out

        # Parse error message
        detail = resp.text[:280]
        try:
            detail = (resp.json().get("error") or {}).get("message") or detail
        except Exception:
            pass

        # Pass 2: If ultra-long lecture still hits 1M token limit, process in 35-min video_metadata clips (up to ~4.5h)
        if resp.status_code == 400 and _is_token_limit_error(detail):
            logger.info("YouTube video exceeded 1M tokens at low res; switching to 35-minute video_metadata chunks.")
            chunk_secs = 2100  # 35 minutes
            windows = [(i * chunk_secs, (i + 1) * chunk_secs) for i in range(8)]  # covers up to 4h 40m
            merged: List[Dict[str, Any]] = []

            def _fetch_clip(win: Tuple[int, int]) -> Tuple[int, int, str]:
                s_sec, e_sec = win
                c_resp = ai._post_gemini(
                    "generateContent",
                    _build_payload("MEDIA_RESOLUTION_LOW", s_sec, e_sec),
                    timeout=timeout,
                )
                if c_resp.status_code == 200:
                    return s_sec, 200, _parse_gemini_video_response(c_resp)
                err_txt = c_resp.text[:220]
                try:
                    err_txt = (c_resp.json().get("error") or {}).get("message") or err_txt
                except Exception:
                    pass
                return s_sec, c_resp.status_code, err_txt

            # Probe in pairs so we stop immediately once start_offset passes video end
            for pair_idx in range(0, len(windows), 2):
                pair = windows[pair_idx : pair_idx + 2]
                pair_results: List[Tuple[int, int, str]] = []
                with ThreadPoolExecutor(max_workers=len(pair)) as pool:
                    for res in pool.map(_fetch_clip, pair):
                        pair_results.append(res)
                pair_results.sort(key=lambda x: x[0])

                stop_loop = False
                for s_sec, code, body in pair_results:
                    if code == 200:
                        clip_segs = _parse_ai_segments_json(body)
                        for seg in clip_segs:
                            seg["page_number"] = len(merged) + 1
                            merged.append(seg)
                    else:
                        # start_offset past video duration returns 400; cleanly end once we have segments
                        if merged and code == 400:
                            stop_loop = True
                        elif not merged and s_sec == 0:
                            raise YouTubeTranscriptError(f"Gemini video extraction error ({code}): {body}")
                if stop_loop:
                    break

            if merged:
                return merged

        if resp.status_code == 429:
            raise YouTubeTranscriptError("Gemini API rate limit exceeded. Please retry shortly.")
        raise YouTubeTranscriptError(f"Gemini video extraction error ({resp.status_code}): {detail}")
    except YouTubeTranscriptError:
        raise
    except httpx.TimeoutException as exc:
        raise YouTubeTranscriptError("Gemini video analysis timed out. Try a shorter lecture or retry.") from exc
    except httpx.HTTPError as exc:
        raise YouTubeTranscriptError(f"Gemini video request failed: {exc}") from exc


def _fetch_transcript_via_groq_metadata(
    meta: Dict[str, Any],
    extra_meta: Dict[str, Any],
    user_settings: Optional[UserSetting] = None,
) -> List[Dict[str, Any]]:
    """Fallback for Groq-only users when captions are blocked and rich description/chapters exist."""
    ai = AIProviderService(user_settings)
    if not ai.groq_key:
        raise YouTubeTranscriptError("GROQ_API_KEY is not configured.")

    description = re.sub(r"\s+", " ", (extra_meta.get("description") or "")).strip()
    if len(description) < 120:
        raise YouTubeTranscriptError(
            "YouTube blocked direct captions and this video lacks detailed description/chapters for Groq-only extraction. "
            "Add a free Gemini key in Settings or paste the transcript manually."
        )

    prompt = (
        f"Lecture Title: {meta.get('title', '')}\n"
        f"Channel: {meta.get('author', '')}\n"
        f"Video Description & Chapters:\n{description[:3800]}\n\n"
        "Organize the topics and timestamps explicitly present above into structured study segments. "
        'Return ONLY valid JSON: {"segments": [{"timestamp": "MM:SS", "topic": "Heading", "text": "Study notes grounded in the description/chapters"}]}'
    )
    try:
        raw = ai._call_groq(
            prompt,
            system_instruction="You organize lecture chapter metadata into clean JSON study segments without fabricating facts.",
            json_mode=True,
            temperature=0.2,
        )
        segments_out = _parse_ai_segments_json(raw)
        if not segments_out:
            raise YouTubeTranscriptError("Could not build lecture outline from video metadata via Groq.")
        return segments_out
    except AIProviderError as exc:
        raise YouTubeTranscriptError(str(exc)) from exc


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

    extra_meta: Dict[str, Any] = {"description": ""}
    try:
        raw_segments = _fetch_raw_transcript(video_id)
        if not raw_segments:
            raise YouTubeTranscriptError("No transcript lines were found for this video.")
        topic_segments = segment_transcript_into_topics(raw_segments)
        if not topic_segments:
            raise YouTubeTranscriptError("Retrieved transcript contained no readable text.")
    except YouTubeTranscriptError as caption_err:
        ip_blocked = "blocked direct caption" in str(caption_err).lower()
        ai = AIProviderService(user_settings)
        # Skip slow watch-page HTML scrape if server IP is already blocked and Gemini can extract directly
        if not (ip_blocked and ai.gemini_key):
            watch_segs, extra_meta = _fetch_watch_page_captions_and_meta(video_id)
            if watch_segs:
                topic_segments = segment_transcript_into_topics(watch_segs)
                if topic_segments:
                    extraction_method = "watch_captions"

        if not topic_segments:
            if ai.gemini_key:
                logger.info("YouTube caption fetch failed (%s); falling back to Gemini direct video extraction.", caption_err)
                try:
                    topic_segments = _fetch_transcript_via_gemini(meta["url"], user_settings=user_settings)
                    extraction_method = "gemini_video"
                except YouTubeTranscriptError as gemini_err:
                    if ai.groq_key:
                        try:
                            if not extra_meta.get("description"):
                                _, extra_meta = _fetch_watch_page_captions_and_meta(video_id)
                            topic_segments = _fetch_transcript_via_groq_metadata(meta, extra_meta, user_settings=user_settings)
                            extraction_method = "groq_metadata"
                        except YouTubeTranscriptError:
                            raise YouTubeTranscriptError(f"{caption_err} {gemini_err}") from gemini_err
                    else:
                        raise YouTubeTranscriptError(f"{caption_err} {gemini_err}") from gemini_err
            elif ai.groq_key:
                logger.info("YouTube caption fetch failed (%s); trying Groq metadata outline fallback.", caption_err)
                try:
                    topic_segments = _fetch_transcript_via_groq_metadata(meta, extra_meta, user_settings=user_settings)
                    extraction_method = "groq_metadata"
                except YouTubeTranscriptError as groq_err:
                    raise YouTubeTranscriptError(f"{caption_err} {groq_err}") from groq_err
            else:
                raise YouTubeTranscriptError(
                    f"{caption_err} Add a free Gemini API key (AIza... or AQ....) in Settings to enable direct AI video extraction, or paste the transcript manually."
                ) from caption_err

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
