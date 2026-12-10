"""Configurable AI Provider service supporting Google Gemini (primary), Groq (alternative), and graceful fallback."""

import json
import logging
import re
import time
from concurrent.futures import ThreadPoolExecutor, as_completed
from typing import Any, AsyncGenerator, Dict, List, Optional, Tuple

import httpx

from app.config import get_settings
from app.models import UserSetting
from app.security import decrypt_secret

logger = logging.getLogger(__name__)
settings = get_settings()


class AIProviderError(Exception):
    """Raised when an external AI provider fails cleanly."""


DEFAULT_GEMINI_MODEL = "gemini-3.5-flash-lite"

CURATED_GEMINI_MODELS: List[str] = [
    "gemini-3.5-flash-lite",
    "gemini-3.5-flash",
    "gemini-3.8-flash",
    "gemini-3-flash-preview",
    "gemini-3.5-pro",
    "gemini-2.5-flash-lite",
    "gemini-2.5-flash",
    "gemini-2.5-pro",
    "gemini-2.0-flash",
]

_NON_CHAT_GEMINI_KEYWORDS = (
    "embedding",
    "imagen",
    "veo",
    "tts",
    "native-audio",
    "robotics",
    "computer-use",
    "deep-research",
    "aqa",
    "bisect",
)

CURATED_GROQ_MODELS: List[str] = [
    "llama-3.3-70b-versatile",
    "llama-3.1-8b-instant",
    "openai/gpt-oss-120b",
    "mixtral-8x7b-32768",
]

_NON_CHAT_GROQ_KEYWORDS = ("whisper", "tts", "guard", "orpheus", "playai")


def is_vertex_express_key(key: str) -> bool:
    """Return True when the Gemini API key is a Google Vertex AI Express key (`AQ.`)."""
    return (key or "").strip().startswith("AQ.")


def normalize_gemini_model(model: Optional[str], default: Optional[str] = None) -> str:
    """Normalize user-saved Gemini model IDs, fixing blank or shorthand values like 'gemini'."""
    fallback = (default or settings.GEMINI_MODEL or DEFAULT_GEMINI_MODEL).strip()
    clean = (model or "").strip()
    if not clean or clean.lower() == "gemini" or " " in clean:
        return fallback
    if clean.startswith("models/"):
        clean = clean[len("models/"):]
    return clean or fallback


def _extract_error_message(resp: httpx.Response) -> str:
    detail = resp.text[:250]
    try:
        err_json = resp.json()
        if isinstance(err_json, dict):
            msg = (err_json.get("error") or {}).get("message")
            if msg:
                return str(msg)[:280]
    except Exception:
        pass
    return detail


class AIProviderService:
    """Unified interface for Gemini (AI Studio & Vertex Express) and Groq LLM generation + embeddings."""

    def __init__(self, user_settings: Optional[UserSetting] = None):
        self.provider = (user_settings.ai_provider if user_settings else None) or settings.AI_PROVIDER or "gemini"
        custom_gem = decrypt_secret(user_settings.custom_gemini_key) if user_settings and user_settings.custom_gemini_key else ""
        custom_groq = decrypt_secret(user_settings.custom_groq_key) if user_settings and user_settings.custom_groq_key else ""
        self.gemini_key = (custom_gem or settings.GEMINI_API_KEY).strip()
        self.groq_key = (custom_groq or settings.GROQ_API_KEY).strip()
        self.gemini_model = normalize_gemini_model(user_settings.gemini_model if user_settings else None, settings.GEMINI_MODEL)
        self.groq_model = ((user_settings.groq_model if user_settings else None) or settings.GROQ_MODEL).strip() or settings.GROQ_MODEL
        self.embedding_model = settings.GEMINI_EMBEDDING_MODEL

    @property
    def is_vertex_key(self) -> bool:
        return is_vertex_express_key(self.gemini_key)

    def gemini_endpoints(self, action: str, model: Optional[str] = None) -> List[str]:
        """Return ordered Gemini REST endpoints; AQ. keys try Google AI Studio first then Vertex AI Express."""
        mdl = normalize_gemini_model(model, self.gemini_model)
        ai_studio = f"https://generativelanguage.googleapis.com/v1beta/models/{mdl}:{action}"
        if self.is_vertex_key:
            vertex = f"https://aiplatform.googleapis.com/v1/publishers/google/models/{mdl}:{action}"
            return [ai_studio, vertex]
        return [ai_studio]

    def gemini_endpoint(self, action: str, model: Optional[str] = None) -> str:
        return self.gemini_endpoints(action, model)[0]

    def _post_gemini(
        self,
        action: str,
        payload: Dict[str, Any],
        timeout: Optional[float] = None,
        model: Optional[str] = None,
        retries: int = 2,
    ) -> httpx.Response:
        """POST to Gemini REST endpoint with automatic AI Studio -> Vertex Express fallback and 503/429 backoff."""
        endpoints = self.gemini_endpoints(action, model=model)
        req_timeout = timeout if timeout is not None else settings.AI_REQUEST_TIMEOUT
        first_err_resp: Optional[httpx.Response] = None
        with httpx.Client(timeout=req_timeout) as client:
            for idx, url in enumerate(endpoints):
                resp: Optional[httpx.Response] = None
                for attempt in range(retries + 1):
                    resp = client.post(url, headers={"x-goog-api-key": self.gemini_key}, json=payload)
                    if resp.status_code in (429, 503) and attempt < retries:
                        time.sleep(1.2 * (attempt + 1))
                        continue
                    break
                assert resp is not None
                if resp.status_code == 200:
                    return resp
                if resp.status_code in (401, 403, 404) and idx < len(endpoints) - 1:
                    first_err_resp = resp
                    continue
                if first_err_resp is not None and "aiplatform.googleapis.com" in url and resp.status_code == 403:
                    return first_err_resp
                return resp
        return first_err_resp  # pragma: no cover

    def gemini_generation_config(
        self,
        temperature: float = 0.35,
        json_mode: bool = False,
        disable_thinking: bool = False,
        max_output_tokens: Optional[int] = None,
        media_resolution: Optional[str] = None,
    ) -> Dict[str, Any]:
        cfg: Dict[str, Any] = {"temperature": temperature}
        if json_mode:
            cfg["responseMimeType"] = "application/json"
        if max_output_tokens is not None:
            cfg["maxOutputTokens"] = max_output_tokens
        if disable_thinking and self.gemini_model.startswith("gemini-2.5"):
            cfg["thinkingConfig"] = {"thinkingBudget": 0}
        if media_resolution:
            cfg["mediaResolution"] = media_resolution
        return cfg

    def active_provider_info(self) -> Dict[str, Any]:
        gemini_ready = bool(self.gemini_key)
        groq_ready = bool(self.groq_key)
        effective = self.provider
        if effective == "gemini" and not gemini_ready and groq_ready:
            effective = "groq"
        elif effective == "groq" and not groq_ready and gemini_ready:
            effective = "gemini"
        elif not gemini_ready and not groq_ready:
            effective = "local_fallback"

        return {
            "configured_provider": self.provider,
            "effective_provider": effective,
            "gemini_configured": gemini_ready,
            "groq_configured": groq_ready,
            "model": self.gemini_model if effective == "gemini" else (self.groq_model if effective == "groq" else "heuristic-fallback"),
        }

    def _call_gemini(self, prompt: str, system_instruction: str = "", json_mode: bool = False, temperature: float = 0.35) -> str:
        if not self.gemini_key:
            raise AIProviderError("GEMINI_API_KEY is not configured.")

        payload: Dict[str, Any] = {
            "contents": [{"role": "user", "parts": [{"text": prompt}]}],
            "generationConfig": self.gemini_generation_config(temperature=temperature, json_mode=json_mode),
        }
        if system_instruction:
            payload["systemInstruction"] = {"parts": [{"text": system_instruction}]}

        try:
            resp = self._post_gemini("generateContent", payload)
            if resp.status_code == 429:
                raise AIProviderError("Gemini API rate limit exceeded. Please retry shortly.")
            if resp.status_code >= 400:
                raise AIProviderError(f"Gemini API error ({resp.status_code}): {_extract_error_message(resp)}")
            data = resp.json()
            candidates = data.get("candidates") or []
            if not candidates:
                raise AIProviderError("Gemini returned no completion candidates.")
            parts = candidates[0].get("content", {}).get("parts", [])
            text = "".join(p.get("text", "") for p in parts).strip()
            if not text:
                raise AIProviderError("Gemini returned an empty response.")
            return text
        except httpx.TimeoutException as exc:
            raise AIProviderError("Gemini API request timed out.") from exc
        except httpx.HTTPError as exc:
            raise AIProviderError(f"Gemini network error: {exc}") from exc

    def _call_groq(self, prompt: str, system_instruction: str = "", json_mode: bool = False, temperature: float = 0.35) -> str:
        if not self.groq_key:
            raise AIProviderError("GROQ_API_KEY is not configured.")

        url = "https://api.groq.com/openai/v1/chat/completions"
        messages = []
        if system_instruction:
            messages.append({"role": "system", "content": system_instruction})
        messages.append({"role": "user", "content": prompt})

        payload: Dict[str, Any] = {
            "model": self.groq_model,
            "messages": messages,
            "temperature": temperature,
        }
        if json_mode:
            payload["response_format"] = {"type": "json_object"}

        headers = {"Authorization": f"Bearer {self.groq_key}", "Content-Type": "application/json"}
        try:
            with httpx.Client(timeout=settings.AI_REQUEST_TIMEOUT) as client:
                resp: Optional[httpx.Response] = None
                for attempt in range(3):
                    resp = client.post(url, headers=headers, json=payload)
                    if resp.status_code in (429, 503) and attempt < 2:
                        time.sleep(1.2 * (attempt + 1))
                        continue
                    break
            assert resp is not None
            if resp.status_code == 429:
                raise AIProviderError("Groq API rate limit exceeded. Please retry shortly.")
            if resp.status_code >= 400:
                raise AIProviderError(f"Groq API error ({resp.status_code}): {resp.text[:250]}")
            data = resp.json()
            text = data["choices"][0]["message"]["content"].strip()
            if not text:
                raise AIProviderError("Groq returned an empty response.")
            return text
        except httpx.TimeoutException as exc:
            raise AIProviderError("Groq API request timed out.") from exc
        except httpx.HTTPError as exc:
            raise AIProviderError(f"Groq network error: {exc}") from exc

    def generate_text(
        self,
        prompt: str,
        system_instruction: str = "",
        json_mode: bool = False,
        temperature: float = 0.35,
    ) -> Tuple[Optional[str], str, Optional[str]]:
        """
        Try primary provider then fallback provider.
        Returns (response_text_or_none, provider_used, error_message_or_none).
        """
        order = ["gemini", "groq"] if self.provider == "gemini" else ["groq", "gemini"]
        errors: List[str] = []

        for prov in order:
            try:
                if prov == "gemini" and self.gemini_key:
                    return self._call_gemini(prompt, system_instruction, json_mode, temperature), "gemini", None
                if prov == "groq" and self.groq_key:
                    return self._call_groq(prompt, system_instruction, json_mode, temperature), "groq", None
            except AIProviderError as exc:
                logger.warning("Provider %s failed: %s", prov, exc)
                errors.append(str(exc))

        if not self.gemini_key and not self.groq_key:
            return None, "local_fallback", "No Gemini or Groq API key configured; using deterministic local engine."
        return None, "local_fallback", " | ".join(errors) if errors else "AI provider unavailable."

    def generate_json(
        self,
        prompt: str,
        system_instruction: str = "",
        temperature: float = 0.25,
    ) -> Tuple[Optional[Any], str, Optional[str]]:
        raw, prov, err = self.generate_text(prompt, system_instruction, json_mode=True, temperature=temperature)
        if not raw:
            return None, prov, err
        cleaned = raw.strip()
        fence = re.search(r"```(?:json)?\s*([\s\S]*?)```", cleaned)
        if fence:
            cleaned = fence.group(1).strip()
        try:
            return json.loads(cleaned), prov, err
        except json.JSONDecodeError as exc:
            logger.warning("Failed to parse JSON from %s: %s", prov, exc)
            return None, prov, f"Invalid JSON returned by {prov}; falling back to local parser."

    def embed_texts(self, texts: List[str]) -> Optional[List[List[float]]]:
        """Generate dense vector embeddings via Gemini `batchEmbedContents` (batched in groups of 50)."""
        if not self.gemini_key or not texts:
            return None
        vectors: List[List[float]] = []
        batch_url = f"https://generativelanguage.googleapis.com/v1beta/models/{self.embedding_model}:batchEmbedContents"
        model_ref = f"models/{self.embedding_model}"
        try:
            with httpx.Client(timeout=20.0) as client:
                for start in range(0, len(texts), 50):
                    batch = texts[start : start + 50]
                    requests_payload = [
                        {
                            "model": model_ref,
                            "content": {"parts": [{"text": (txt or "")[:4000]}]},
                        }
                        for txt in batch
                    ]
                    resp: Optional[httpx.Response] = None
                    for attempt in range(2):
                        resp = client.post(
                            batch_url,
                            headers={"x-goog-api-key": self.gemini_key},
                            json={"requests": requests_payload},
                        )
                        if resp.status_code in (429, 503) and attempt == 0:
                            time.sleep(1.0)
                            continue
                        break
                    if resp is None or resp.status_code != 200:
                        return None
                    embeddings = resp.json().get("embeddings") or []
                    if len(embeddings) != len(batch):
                        return None
                    for item in embeddings:
                        vals = item.get("values")
                        if not vals:
                            return None
                        vectors.append(vals)
            return vectors
        except Exception as exc:
            logger.warning("Batch embedding call failed, falling back to local lexical index: %s", exc)
            return None

    async def stream_answer(
        self,
        prompt: str,
        system_instruction: str = "",
    ) -> AsyncGenerator[str, None]:
        """Stream tokens from Groq/Gemini when available, or stream fallback cleanly."""
        if self.provider == "groq" and self.groq_key:
            url = "https://api.groq.com/openai/v1/chat/completions"
            messages = []
            if system_instruction:
                messages.append({"role": "system", "content": system_instruction})
            messages.append({"role": "user", "content": prompt})
            headers = {"Authorization": f"Bearer {self.groq_key}", "Content-Type": "application/json"}
            try:
                async with httpx.AsyncClient(timeout=settings.AI_REQUEST_TIMEOUT) as client:
                    async with client.stream(
                        "POST",
                        url,
                        headers=headers,
                        json={"model": self.groq_model, "messages": messages, "stream": True, "temperature": 0.2},
                    ) as resp:
                        if resp.status_code == 200:
                            async for line in resp.aiter_lines():
                                if line.startswith("data: "):
                                    chunk = line[6:].strip()
                                    if chunk == "[DONE]":
                                        return
                                    try:
                                        delta = json.loads(chunk)["choices"][0]["delta"].get("content", "")
                                        if delta:
                                            yield delta
                                    except Exception:
                                        continue
                            return
            except Exception as exc:
                logger.warning("Groq streaming failed: %s", exc)

        if self.gemini_key:
            payload: Dict[str, Any] = {
                "contents": [{"role": "user", "parts": [{"text": prompt}]}],
                "generationConfig": self.gemini_generation_config(temperature=0.2),
            }
            if system_instruction:
                payload["systemInstruction"] = {"parts": [{"text": system_instruction}]}
            try:
                async with httpx.AsyncClient(timeout=settings.AI_REQUEST_TIMEOUT) as client:
                    for idx, url in enumerate(self.gemini_endpoints("streamGenerateContent")):
                        async with client.stream(
                            "POST",
                            url,
                            headers={"x-goog-api-key": self.gemini_key},
                            params={"alt": "sse"},
                            json=payload,
                        ) as resp:
                            if resp.status_code == 200:
                                async for line in resp.aiter_lines():
                                    if line.startswith("data: "):
                                        try:
                                            data = json.loads(line[6:].strip())
                                            parts = data["candidates"][0]["content"]["parts"]
                                            for part in parts:
                                                t = part.get("text", "")
                                                if t:
                                                    yield t
                                        except Exception:
                                            continue
                                return
                            if resp.status_code in (401, 403, 404) and idx < 1:
                                continue
                            break
            except Exception as exc:
                logger.warning("Gemini streaming failed: %s", exc)

        # Fallback non-streaming response chunked into words
        text, _, _ = self.generate_text(prompt, system_instruction, temperature=0.2)
        if text:
            for word in text.split(" "):
                yield word + " "

    def search_with_google(
        self,
        prompt: str,
        system_instruction: str = "",
        temperature: float = 0.2,
    ) -> Dict[str, Any]:
        """Run Google Search-grounded generation via Gemini `google_search` tool."""
        if not self.gemini_key:
            return {
                "text": None,
                "grounding_sources": [],
                "web_search_queries": [],
                "provider": "local_fallback",
                "error": "GEMINI_API_KEY is not configured; add your free Gemini API key in Settings for live Google Search.",
            }

        payload: Dict[str, Any] = {
            "contents": [{"role": "user", "parts": [{"text": prompt}]}],
            "tools": [{"google_search": {}}],
            "generationConfig": self.gemini_generation_config(temperature=temperature),
        }
        if system_instruction:
            payload["systemInstruction"] = {"parts": [{"text": system_instruction}]}

        try:
            resp = self._post_gemini("generateContent", payload)
            if resp.status_code == 429:
                raise AIProviderError("Gemini API rate limit exceeded. Please retry shortly.")
            if resp.status_code >= 400:
                detail = resp.text[:250]
                try:
                    detail = resp.json().get("error", {}).get("message") or detail
                except Exception:
                    pass
                raise AIProviderError(f"Gemini search error ({resp.status_code}): {detail}")

            data = resp.json()
            candidates = data.get("candidates") or []
            if not candidates:
                raise AIProviderError("Gemini returned no search candidates.")

            cand = candidates[0]
            parts = cand.get("content", {}).get("parts", [])
            text = "".join(p.get("text", "") for p in parts).strip()
            meta = cand.get("groundingMetadata") or {}

            grounding_sources: List[Dict[str, str]] = []
            seen_urls = set()
            for chunk in meta.get("groundingChunks") or []:
                web = chunk.get("web") if isinstance(chunk, dict) else None
                if not isinstance(web, dict):
                    continue
                uri = (web.get("uri") or "").strip()
                title = (web.get("title") or "").strip() or "Verified Source"
                if uri and uri not in seen_urls:
                    seen_urls.add(uri)
                    grounding_sources.append({"title": title[:200], "url": uri})

            queries = [
                str(q).strip()
                for q in (meta.get("webSearchQueries") or [])
                if str(q).strip()
            ]
            return {
                "text": text,
                "grounding_sources": grounding_sources,
                "web_search_queries": queries,
                "provider": "gemini_google_search",
                "error": None,
            }
        except AIProviderError as exc:
            logger.warning("Gemini Google Search failed: %s", exc)
            return {
                "text": None,
                "grounding_sources": [],
                "web_search_queries": [],
                "provider": "local_fallback",
                "error": str(exc),
            }
        except httpx.TimeoutException:
            return {
                "text": None,
                "grounding_sources": [],
                "web_search_queries": [],
                "provider": "local_fallback",
                "error": "Gemini Google Search request timed out.",
            }
        except httpx.HTTPError as exc:
            return {
                "text": None,
                "grounding_sources": [],
                "web_search_queries": [],
                "provider": "local_fallback",
                "error": f"Gemini Google Search network error: {exc}",
            }

    def _list_ai_studio_models(self) -> Tuple[bool, List[str]]:
        """Query Google AI Studio GET /v1beta/models for generateContent-capable Gemini models."""
        try:
            with httpx.Client(timeout=8.0) as client:
                resp = client.get(
                    "https://generativelanguage.googleapis.com/v1beta/models",
                    headers={"x-goog-api-key": self.gemini_key},
                    params={"pageSize": 100},
                )
            if resp.status_code != 200:
                return False, []
            raw_models = (resp.json() or {}).get("models") or []
            discovered: List[str] = []
            for item in raw_models:
                if not isinstance(item, dict):
                    continue
                methods = item.get("supportedGenerationMethods") or []
                if "generateContent" not in methods:
                    continue
                name = str(item.get("name") or "")
                if name.startswith("models/"):
                    name = name[len("models/"):]
                low = name.lower()
                if not low.startswith("gemini-"):
                    continue
                if any(bad in low for bad in _NON_CHAT_GEMINI_KEYWORDS):
                    continue
                if name and name not in discovered:
                    discovered.append(name)
            return True, discovered
        except Exception:
            return False, []

    def _probe_gemini_model(
        self,
        model_name: str,
        use_vertex_only: bool = False,
        use_studio_only: bool = False,
    ) -> Tuple[str, int, str, str]:
        """Probe a single Gemini model with a 1-token generateContent check."""
        payload = {
            "contents": [{"role": "user", "parts": [{"text": "OK"}]}],
            "generationConfig": {"temperature": 0.0, "maxOutputTokens": 1},
        }
        try:
            if use_vertex_only:
                url = f"https://aiplatform.googleapis.com/v1/publishers/google/models/{model_name}:generateContent"
                with httpx.Client(timeout=10.0) as client:
                    resp = client.post(url, headers={"x-goog-api-key": self.gemini_key}, json=payload)
            elif use_studio_only:
                url = f"https://generativelanguage.googleapis.com/v1beta/models/{model_name}:generateContent"
                with httpx.Client(timeout=10.0) as client:
                    resp = client.post(url, headers={"x-goog-api-key": self.gemini_key}, json=payload)
            else:
                resp = self._post_gemini("generateContent", payload, timeout=10.0, model=model_name, retries=0)
                url = str(resp.url)
            msg = "" if resp.status_code == 200 else _extract_error_message(resp)
            return model_name, resp.status_code, msg, url
        except Exception as exc:
            return model_name, 0, str(exc), ""

    def discover_gemini_models(self) -> Dict[str, Any]:
        """Probe usable Gemini models for the active key (supports AIza, Studio AQ., and Vertex AQ.)."""
        studio_catalog_ok, studio_models = self._list_ai_studio_models()

        # Build prioritized deduplicated candidate list capped at 9 probes for speed & quota safety.
        ordered_candidates: List[str] = []
        for cand in [self.gemini_model, *CURATED_GEMINI_MODELS, *studio_models]:
            c = (cand or "").strip()
            if c and c not in ordered_candidates:
                ordered_candidates.append(c)
        probe_list = ordered_candidates[:9]

        # Probe the selected model first to detect endpoint family (AI Studio vs Vertex Express)
        first_model = probe_list[0]
        _, first_status, first_err, first_url = self._probe_gemini_model(
            first_model,
            use_studio_only=studio_catalog_ok,
        )
        detected_vertex = "aiplatform.googleapis.com" in first_url and first_status in (200, 429)
        if not detected_vertex and self.is_vertex_key and not studio_catalog_ok and first_status != 200:
            # Selected model may be 404 on Vertex Express; test Vertex Express vs AI Studio on default model too.
            probe_vertex_only = "aiplatform.googleapis.com" in first_url and first_status in (400, 404)
        else:
            probe_vertex_only = detected_vertex

        results: Dict[str, Tuple[int, str, str]] = {first_model: (first_status, first_err, first_url)}
        key_rejected = first_status in (0, 401, 403) or (
            first_status == 400 and "api key" in (first_err or "").lower()
        )
        remaining = [] if key_rejected else probe_list[1:]
        if remaining:
            with ThreadPoolExecutor(max_workers=min(6, len(remaining))) as pool:
                futures = {
                    pool.submit(
                        self._probe_gemini_model,
                        m,
                        probe_vertex_only,
                        studio_catalog_ok,
                    ): m
                    for m in remaining
                }
                for fut in as_completed(futures):
                    m_name, code, msg, url = fut.result()
                    results[m_name] = (code, msg, url)

        usable_models: List[str] = []
        vertex_hit = detected_vertex
        for m in probe_list:
            code, _, url = results.get(m, (0, "", ""))
            if code in (200, 429):
                usable_models.append(m)
                if "aiplatform.googleapis.com" in url:
                    vertex_hit = True

        # Append extra live AI Studio models beyond our 9-probe cap only if key is verified Studio and didn't 404 everything.
        if studio_catalog_ok and usable_models:
            for extra in studio_models:
                if extra not in results and extra not in usable_models and len(usable_models) < 15:
                    # Exclude known-blocked 2.5 models if probing proved 2.5 is blocked on this key.
                    if extra.startswith("gemini-2.5") and any(
                        m.startswith("gemini-2.5") and results.get(m, (0, "", ""))[0] == 404 for m in results
                    ):
                        continue
                    usable_models.append(extra)

        return {
            "usable_models": usable_models,
            "selected_status": first_status,
            "selected_error": first_err,
            "selected_url": first_url,
            "used_vertex": vertex_hit,
        }

    def discover_groq_models(self) -> Dict[str, Any]:
        """Fetch active chat models from Groq and verify the selected Groq model."""
        available_models: List[str] = []
        list_err = ""
        list_status = 0
        try:
            with httpx.Client(timeout=10.0) as client:
                m_resp = client.get(
                    "https://api.groq.com/openai/v1/models",
                    headers={"Authorization": f"Bearer {self.groq_key}"},
                )
                list_status = m_resp.status_code
                if m_resp.status_code == 200:
                    rows = (m_resp.json() or {}).get("data") or []
                    fetched = [
                        str(r.get("id") or "").strip()
                        for r in rows
                        if isinstance(r, dict)
                        and str(r.get("id") or "").strip()
                        and not any(bad in str(r.get("id") or "").lower() for bad in _NON_CHAT_GROQ_KEYWORDS)
                    ]
                    # Prioritize familiar models first, then remaining live chat models
                    for fav in CURATED_GROQ_MODELS:
                        if fav in fetched and fav not in available_models:
                            available_models.append(fav)
                    for item in sorted(fetched):
                        if item not in available_models:
                            available_models.append(item)
                else:
                    list_err = _extract_error_message(m_resp)

                c_resp = client.post(
                    "https://api.groq.com/openai/v1/chat/completions",
                    headers={"Authorization": f"Bearer {self.groq_key}", "Content-Type": "application/json"},
                    json={
                        "model": self.groq_model,
                        "messages": [{"role": "user", "content": "Reply with OK."}],
                        "max_tokens": 4,
                        "temperature": 0,
                    },
                )
            return {
                "available_models": available_models,
                "selected_status": c_resp.status_code,
                "selected_error": "" if c_resp.status_code == 200 else _extract_error_message(c_resp),
                "list_status": list_status,
                "list_error": list_err,
            }
        except Exception as exc:
            return {
                "available_models": available_models,
                "selected_status": 0,
                "selected_error": str(exc),
                "list_status": list_status,
                "list_error": list_err,
            }

    def verify_credentials(self, target_provider: Optional[str] = None) -> Dict[str, Any]:
        """Verify Gemini or Groq API key AND return the usable models supported by that key."""
        prov = (target_provider or self.provider or "gemini").strip().lower()
        if prov == "groq":
            if not self.groq_key:
                return {
                    "ok": False,
                    "provider": "groq",
                    "key_type": "none",
                    "model": self.groq_model,
                    "available_models": [],
                    "endpoint_label": "",
                    "detail": "No Groq API key is configured.",
                }
            res = self.discover_groq_models()
            avail = res["available_models"]
            if res["selected_status"] == 200:
                if self.groq_model not in avail:
                    avail = [self.groq_model, *avail]
                return {
                    "ok": True,
                    "provider": "groq",
                    "key_type": "groq",
                    "model": self.groq_model,
                    "available_models": avail,
                    "endpoint_label": "Groq",
                    "detail": f"Groq API key verified ({len(avail)} models available).",
                }
            if avail:
                return {
                    "ok": False,
                    "provider": "groq",
                    "key_type": "groq",
                    "model": self.groq_model,
                    "available_models": avail,
                    "endpoint_label": "Groq",
                    "detail": (
                        f"Model '{self.groq_model}' is unavailable ({res['selected_status']}). "
                        f"Select one of the {len(avail)} usable models loaded in the Groq Model dropdown above (e.g. {avail[0]})."
                    ),
                }
            err_code = res["selected_status"] or res["list_status"]
            err_msg = res["selected_error"] or res["list_error"] or "Verification failed."
            detail = f"Groq returned ({err_code}): {err_msg}" if err_code else f"Groq check failed: {err_msg}"
            return {
                "ok": False,
                "provider": "groq",
                "key_type": "groq",
                "model": self.groq_model,
                "available_models": [],
                "endpoint_label": "Groq",
                "detail": detail,
            }

        if not self.gemini_key:
            return {
                "ok": False,
                "provider": "gemini",
                "key_type": "none",
                "model": self.gemini_model,
                "available_models": [],
                "endpoint_label": "",
                "detail": "No Gemini API key is configured.",
            }

        key_type = "auth_key" if self.is_vertex_key else "ai_studio"
        try:
            disc = self.discover_gemini_models()
            usable = disc["usable_models"]
            used_vertex = bool(disc["used_vertex"] and self.is_vertex_key)
            label = "Vertex AI Express" if used_vertex else "Google AI Studio"
            resolved_type = "vertex_express" if used_vertex else "ai_studio"

            if disc["selected_status"] == 200:
                if self.gemini_model not in usable:
                    usable = [self.gemini_model, *usable]
                return {
                    "ok": True,
                    "provider": "gemini",
                    "key_type": resolved_type,
                    "model": self.gemini_model,
                    "available_models": usable,
                    "endpoint_label": label,
                    "detail": f"Gemini ({label}) verified! Loaded {len(usable)} usable models into the dropdown above.",
                }

            if usable:
                return {
                    "ok": False,
                    "provider": "gemini",
                    "key_type": resolved_type,
                    "model": self.gemini_model,
                    "available_models": usable,
                    "endpoint_label": label,
                    "detail": (
                        f"Model '{self.gemini_model}' is not available for this {label} key ({disc['selected_status']}). "
                        f"Choose one of the {len(usable)} working models loaded above (e.g. {usable[0]}) and click Test Key again."
                    ),
                }

            err_code = disc["selected_status"]
            err_msg = disc["selected_error"] or "Verification failed."
            detail = f"Gemini returned ({err_code}): {err_msg}" if err_code else f"Gemini check failed: {err_msg}"
            return {
                "ok": False,
                "provider": "gemini",
                "key_type": key_type,
                "model": self.gemini_model,
                "available_models": [],
                "endpoint_label": "",
                "detail": detail,
            }
        except Exception as exc:
            return {
                "ok": False,
                "provider": "gemini",
                "key_type": key_type,
                "model": self.gemini_model,
                "available_models": [],
                "endpoint_label": "",
                "detail": f"Gemini check failed: {exc}",
            }
