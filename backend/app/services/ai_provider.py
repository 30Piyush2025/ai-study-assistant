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


class AIProviderService:
    """Unified interface for Gemini and Groq LLM generation + embeddings."""

    def __init__(self, user_settings: Optional[UserSetting] = None):
        self.provider = (user_settings.ai_provider if user_settings else None) or settings.AI_PROVIDER or "gemini"
        custom_gem = decrypt_secret(user_settings.custom_gemini_key) if user_settings and user_settings.custom_gemini_key else ""
        custom_groq = decrypt_secret(user_settings.custom_groq_key) if user_settings and user_settings.custom_groq_key else ""
        self.gemini_key = (custom_gem or settings.GEMINI_API_KEY).strip()
        self.groq_key = (custom_groq or settings.GROQ_API_KEY).strip()
        self.gemini_model = (user_settings.gemini_model if user_settings else None) or settings.GEMINI_MODEL
        self.groq_model = (user_settings.groq_model if user_settings else None) or settings.GROQ_MODEL
        self.embedding_model = settings.GEMINI_EMBEDDING_MODEL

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

        url = f"https://generativelanguage.googleapis.com/v1beta/models/{self.gemini_model}:generateContent"
        payload: Dict[str, Any] = {
            "contents": [{"role": "user", "parts": [{"text": prompt}]}],
            "generationConfig": {"temperature": temperature},
        }
        if system_instruction:
            payload["systemInstruction"] = {"parts": [{"text": system_instruction}]}
        if json_mode:
            payload["generationConfig"]["responseMimeType"] = "application/json"

        try:
            with httpx.Client(timeout=settings.AI_REQUEST_TIMEOUT) as client:
                resp = client.post(url, params={"key": self.gemini_key}, json=payload)
            if resp.status_code == 429:
                raise AIProviderError("Gemini API rate limit exceeded. Please retry shortly.")
            if resp.status_code >= 400:
                raise AIProviderError(f"Gemini API error ({resp.status_code}): {resp.text[:250]}")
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
                        params={"key": self.gemini_key},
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
            url = f"https://generativelanguage.googleapis.com/v1beta/models/{self.gemini_model}:streamGenerateContent"
            payload: Dict[str, Any] = {
                "contents": [{"role": "user", "parts": [{"text": prompt}]}],
                "generationConfig": {"temperature": 0.2},
            }
            if system_instruction:
                payload["systemInstruction"] = {"parts": [{"text": system_instruction}]}
            try:
                async with httpx.AsyncClient(timeout=settings.AI_REQUEST_TIMEOUT) as client:
                    async with client.stream("POST", url, params={"key": self.gemini_key, "alt": "sse"}, json=payload) as resp:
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
            except Exception as exc:
                logger.warning("Gemini streaming failed: %s", exc)

        # Fallback non-streaming response chunked into words
        text, _, _ = self.generate_text(prompt, system_instruction, temperature=0.2)
        if text:
            for word in text.split(" "):
                yield word + " "
