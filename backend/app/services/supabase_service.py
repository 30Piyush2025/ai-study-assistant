"""Supabase Auth bridge, per-UUID object storage (`study-vault`), and pgvector RPC helpers."""

import logging
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

import httpx

from app.config import get_settings

logger = logging.getLogger(__name__)
settings = get_settings()


class SupabaseService:
    """Handles Supabase Auth, per-UUID Storage (`<user_uuid>/...`), and pgvector RPC with local fallback."""

    def __init__(self) -> None:
        self.url = settings.SUPABASE_URL.rstrip("/")
        self.anon_key = settings.SUPABASE_ANON_KEY.strip()
        self.service_key = settings.SUPABASE_SERVICE_ROLE_KEY.strip()
        self.bucket = settings.SUPABASE_STORAGE_BUCKET.strip() or "study-vault"

    @property
    def enabled(self) -> bool:
        return bool(self.url and (self.service_key or self.anon_key))

    @property
    def _auth_key(self) -> str:
        return self.service_key or self.anon_key

    def _headers(self, bearer: Optional[str] = None, content_type: Optional[str] = "application/json") -> Dict[str, str]:
        key = self._auth_key
        headers = {
            "apikey": key,
            "Authorization": f"Bearer {bearer or key}",
        }
        if content_type:
            headers["Content-Type"] = content_type
        return headers

    # ------------------------------------------------------------------
    # Supabase Auth Bridge
    # ------------------------------------------------------------------
    def signup_user(self, email: str, password: str, name: str) -> Optional[Dict[str, Any]]:
        """Create/sync user in Supabase Auth so auth.uid() matches users.id."""
        if not self.enabled:
            return None
        try:
            if self.service_key:
                endpoint = f"{self.url}/auth/v1/admin/users"
                payload = {
                    "email": email,
                    "password": password,
                    "email_confirm": True,
                    "user_metadata": {"name": name, "role": "student"},
                }
            else:
                endpoint = f"{self.url}/auth/v1/signup"
                payload = {"email": email, "password": password, "data": {"name": name}}

            with httpx.Client(timeout=12.0) as client:
                resp = client.post(endpoint, headers=self._headers(), json=payload)
            if resp.status_code in (200, 201):
                data = resp.json()
                user_obj = data.get("user") or data
                if isinstance(user_obj, dict) and user_obj.get("id"):
                    return user_obj
            logger.warning("Supabase signup returned %s: %s", resp.status_code, resp.text[:200])
        except Exception as exc:
            logger.warning("Supabase auth signup failed (continuing with local UUID): %s", exc)
        return None

    def login_user(self, email: str, password: str) -> Optional[Dict[str, Any]]:
        """Authenticate against Supabase Auth password grant when configured."""
        if not self.enabled or not self.anon_key:
            return None
        try:
            endpoint = f"{self.url}/auth/v1/token?grant_type=password"
            headers = {"apikey": self.anon_key, "Content-Type": "application/json"}
            with httpx.Client(timeout=12.0) as client:
                resp = client.post(endpoint, headers=headers, json={"email": email, "password": password})
            if resp.status_code == 200:
                return resp.json()
        except Exception as exc:
            logger.warning("Supabase auth login failed: %s", exc)
        return None

    # ------------------------------------------------------------------
    # Per-UUID File Storage (`<user_uuid>/uploads/...` or `generated_pdfs/...`)
    # ------------------------------------------------------------------
    @staticmethod
    def build_storage_key(user_uuid: str, category: str, filename: str) -> str:
        safe_cat = category.strip("/ ")
        safe_name = Path(filename).name
        return f"{user_uuid}/{safe_cat}/{safe_name}"

    def _local_storage_path(self, storage_key: str) -> Path:
        base = Path(settings.UPLOAD_DIR).parent / "uuid_vault"
        target = (base / storage_key).resolve()
        if not str(target).startswith(str(base.resolve())):
            raise ValueError("Invalid storage key path traversal attempt.")
        target.parent.mkdir(parents=True, exist_ok=True)
        return target

    def save_bytes(
        self,
        user_uuid: str,
        category: str,
        filename: str,
        data: bytes,
        content_type: str = "application/pdf",
    ) -> Tuple[str, str]:
        """Store file under `<user_uuid>/<category>/<filename>` in Supabase Storage + local cache."""
        storage_key = self.build_storage_key(user_uuid, category, filename)
        local_path = self._local_storage_path(storage_key)
        local_path.write_bytes(data)

        if self.enabled and self.service_key:
            try:
                endpoint = f"{self.url}/storage/v1/object/{self.bucket}/{storage_key}"
                headers = {
                    **self._headers(content_type=content_type),
                    "x-upsert": "true",
                }
                with httpx.Client(timeout=25.0) as client:
                    resp = client.post(endpoint, headers=headers, content=data)
                if resp.status_code not in (200, 201):
                    logger.warning("Supabase Storage upload returned %s: %s", resp.status_code, resp.text[:200])
            except Exception as exc:
                logger.warning("Supabase Storage upload failed (local vault kept): %s", exc)

        return storage_key, str(local_path)

    def read_bytes(self, storage_key: str, fallback_local_path: str = "") -> Optional[bytes]:
        if fallback_local_path and Path(fallback_local_path).exists():
            return Path(fallback_local_path).read_bytes()
        if storage_key:
            local_p = self._local_storage_path(storage_key)
            if local_p.exists():
                return local_p.read_bytes()
        if self.enabled and self.service_key and storage_key:
            try:
                endpoint = f"{self.url}/storage/v1/object/{self.bucket}/{storage_key}"
                with httpx.Client(timeout=20.0) as client:
                    resp = client.get(endpoint, headers=self._headers(content_type=None))
                if resp.status_code == 200:
                    return resp.content
            except Exception as exc:
                logger.warning("Supabase Storage download failed: %s", exc)
        return None

    def create_signed_url(self, storage_key: str, expires_in: int = 300) -> Optional[str]:
        if not (self.enabled and self.service_key and storage_key):
            return None
        try:
            endpoint = f"{self.url}/storage/v1/object/sign/{self.bucket}/{storage_key}"
            with httpx.Client(timeout=10.0) as client:
                resp = client.post(endpoint, headers=self._headers(), json={"expiresIn": expires_in})
            if resp.status_code == 200:
                signed = resp.json().get("signedURL") or resp.json().get("signedUrl")
                if signed:
                    return f"{self.url}/storage/v1{signed}" if signed.startswith("/") else signed
        except Exception as exc:
            logger.warning("Failed to create Supabase signed URL: %s", exc)
        return None

    def delete_object(self, storage_key: str, fallback_local_path: str = "") -> None:
        if fallback_local_path:
            Path(fallback_local_path).unlink(missing_ok=True)
        if storage_key:
            try:
                self._local_storage_path(storage_key).unlink(missing_ok=True)
            except Exception:
                pass
        if self.enabled and self.service_key and storage_key:
            try:
                endpoint = f"{self.url}/storage/v1/object/{self.bucket}"
                with httpx.Client(timeout=10.0) as client:
                    client.request("DELETE", endpoint, headers=self._headers(), json={"prefixes": [storage_key]})
            except Exception as exc:
                logger.warning("Supabase Storage delete failed: %s", exc)

    # ------------------------------------------------------------------
    # pgvector Scoped RPC Helper
    # ------------------------------------------------------------------
    def match_document_chunks_rpc(
        self,
        query_embedding: List[float],
        user_uuid: str,
        doc_ids: Optional[List[int]] = None,
        match_count: int = 5,
    ) -> Optional[List[Dict[str, Any]]]:
        if not (self.enabled and self.service_key and query_embedding):
            return None
        try:
            endpoint = f"{self.url}/rest/v1/rpc/match_document_chunks"
            payload = {
                "query_embedding": query_embedding,
                "p_user_id": user_uuid,
                "p_doc_ids": doc_ids or None,
                "match_count": match_count,
            }
            with httpx.Client(timeout=15.0) as client:
                resp = client.post(endpoint, headers=self._headers(), json=payload)
            if resp.status_code == 200:
                rows = resp.json()
                if isinstance(rows, list):
                    return rows
        except Exception as exc:
            logger.warning("Supabase pgvector RPC failed, falling back to local cosine: %s", exc)
        return None


supabase_service = SupabaseService()
