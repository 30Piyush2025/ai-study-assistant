"""Configurable AI Provider service supporting Google Gemini (primary), Groq (alternative), and graceful fallback."""

import json
import logging
import re
from typing import Any, AsyncGenerator, Dict, List, Optional, Tuple

import httpx

from app.config import get_settings
from app.models import UserSetting
from app.security import decrypt_secret

logger = logging.getLogger(__name__)
settings = get_settings()


class AIProviderError(Exception):
    """Raised when an external AI provider fails cleanly."""


def is_vertex_express_key(key: str) -> bool:
    """Return True when the Gemini API key is a Google Vertex AI Express key (`AQ.`)."""
    return (key or "").strip().startswith("AQ.")


def normalize_gemini_model(model: Optional[str], default: Optional[str] = None) -> str:
    """Normalize user-saved Gemini model IDs, fixing blank or shorthand values like 'gemini'."""
    fallback = (default or settings.GEMINI_MODEL or "gemini-2.5-flash").strip()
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

    def _post_gemini(self, action: str, payload: Dict[str, Any], timeout: Optional[float] = None) -> httpx.Response:
        """POST to Gemini REST endpoint with automatic AI Studio -> Vertex Express fallback for AQ. keys."""
        endpoints = self.gemini_endpoints(action)
        req_timeout = timeout if timeout is not None else settings.AI_REQUEST_TIMEOUT
        first_err_resp: Optional[httpx.Response] = None
        with httpx.Client(timeout=req_timeout) as client:
            for idx, url in enumerate(endpoints):
                resp = client.post(url, headers={"x-goog-api-key": self.gemini_key}, json=payload)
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
    ) -> Dict[str, Any]:
        cfg: Dict[str, Any] = {"temperature": temperature}
        if json_mode:
            cfg["responseMimeType"] = "application/json"
        if max_output_tokens is not None:
            cfg["maxOutputTokens"] = max_output_tokens
        if disable_thinking and self.gemini_model.startswith("gemini-2.5"):
            cfg["thinkingConfig"] = {"thinkingBudget": 0}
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
                resp = client.post(url, headers=headers, json=payload)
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
            with httpx.Client(timeout=30.0) as client:
                for start in range(0, len(texts), 50):
                    batch = texts[start : start + 50]
                    requests_payload = [
                        {
                            "model": model_ref,
                            "content": {"parts": [{"text": (txt or "")[:4000]}]},
                        }
                        for txt in batch
                    ]
                    resp = client.post(
                        batch_url,
                        headers={"x-goog-api-key": self.gemini_key},
                        json={"requests": requests_payload},
                    )
                    if resp.status_code != 200:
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

    def verify_credentials(self, target_provider: Optional[str] = None) -> Dict[str, Any]:
        """Run a lightweight live check against the configured Gemini or Groq API key."""
        prov = (target_provider or self.provider or "gemini").strip().lower()
        if prov == "groq":
            if not self.groq_key:
                return {"ok": False, "provider": "groq", "key_type": "none", "model": self.groq_model, "detail": "No Groq API key is configured."}
            try:
                with httpx.Client(timeout=15.0) as client:
                    resp = client.post(
                        "https://api.groq.com/openai/v1/chat/completions",
                        headers={"Authorization": f"Bearer {self.groq_key}", "Content-Type": "application/json"},
                        json={
                            "model": self.groq_model,
                            "messages": [{"role": "user", "content": "Reply with OK."}],
                            "max_tokens": 8,
                            "temperature": 0,
                        },
                    )
                if resp.status_code == 200:
                    return {"ok": True, "provider": "groq", "key_type": "groq", "model": self.groq_model, "detail": "Groq API key verified."}
                return {"ok": False, "provider": "groq", "key_type": "groq", "model": self.groq_model, "detail": f"Groq returned ({resp.status_code}): {_extract_error_message(resp)}"}
            except Exception as exc:
                return {"ok": False, "provider": "groq", "key_type": "groq", "model": self.groq_model, "detail": f"Groq check failed: {exc}"}

        if not self.gemini_key:
            return {"ok": False, "provider": "gemini", "key_type": "none", "model": self.gemini_model, "detail": "No Gemini API key is configured."}

        key_type = "auth_key" if self.is_vertex_key else "ai_studio"
        payload = {
            "contents": [{"role": "user", "parts": [{"text": "Reply with OK."}]}],
            "generationConfig": self.gemini_generation_config(temperature=0.0, disable_thinking=True, max_output_tokens=8),
        }
        try:
            resp = self._post_gemini("generateContent", payload, timeout=15.0)
            if resp.status_code == 200:
                used_vertex = self.is_vertex_key and "aiplatform.googleapis.com" in str(resp.url)
                label = "Vertex AI Express" if used_vertex else "Google AI Studio"
                resolved_type = "vertex_express" if used_vertex else "ai_studio"
                return {"ok": True, "provider": "gemini", "key_type": resolved_type, "model": self.gemini_model, "detail": f"Gemini ({label}) API key verified."}
            return {"ok": False, "provider": "gemini", "key_type": key_type, "model": self.gemini_model, "detail": f"Gemini returned ({resp.status_code}): {_extract_error_message(resp)}"}
        except Exception as exc:
            return {"ok": False, "provider": "gemini", "key_type": key_type, "model": self.gemini_model, "detail": f"Gemini check failed: {exc}"}
