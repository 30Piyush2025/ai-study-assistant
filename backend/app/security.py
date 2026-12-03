"""Security utilities: password hashing, Fernet secret encryption, UUID JWT auth, RLS binding, and sanitization."""

import base64
import hashlib
import hmac
import html
import os
import re
import secrets
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Optional

import jwt
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from app.config import get_settings
from app.database import get_db, set_rls_user_context
from app.models import User

try:
    from cryptography.fernet import Fernet, InvalidToken as FernetInvalidToken
    HAS_FERNET = True
except ImportError:
    Fernet = None  # type: ignore
    FernetInvalidToken = Exception  # type: ignore
    HAS_FERNET = False

settings = get_settings()
bearer_scheme = HTTPBearer(auto_error=False)

ALLOWED_EXTENSIONS = {".pdf", ".txt", ".md"}
ALLOWED_MIME_PREFIXES = ("application/pdf", "text/plain", "text/markdown", "application/octet-stream")


def _derive_key_bytes() -> bytes:
    raw = (settings.ENCRYPTION_KEY or settings.JWT_SECRET_KEY).encode("utf-8")
    return hashlib.sha256(raw).digest()


def encrypt_secret(plaintext: str) -> str:
    """Encrypt API keys before DB persistence using Fernet (or authenticated HMAC-SHA256 fallback)."""
    clean = (plaintext or "").strip()
    if not clean:
        return ""
    if clean.startswith(("enc::", "enc_v1::")):
        return clean

    key_bytes = _derive_key_bytes()
    if HAS_FERNET and Fernet is not None:
        fernet_key = base64.urlsafe_b64encode(key_bytes)
        token = Fernet(fernet_key).encrypt(clean.encode("utf-8")).decode("utf-8")
        return f"enc::{token}"

    nonce = secrets.token_bytes(16)
    data = clean.encode("utf-8")
    stream = bytearray()
    counter = 0
    while len(stream) < len(data):
        block = hmac.new(key_bytes, nonce + counter.to_bytes(4, "big"), hashlib.sha256).digest()
        stream.extend(block)
        counter += 1
    cipher = bytes(b ^ k for b, k in zip(data, stream))
    mac = hmac.new(key_bytes, nonce + cipher, hashlib.sha256).hexdigest()
    return f"enc_v1::{nonce.hex()}${mac}${cipher.hex()}"


def decrypt_secret(stored_value: str) -> str:
    """Decrypt encrypted secret; gracefully returns plaintext for legacy pre-encryption rows."""
    val = (stored_value or "").strip()
    if not val:
        return ""

    key_bytes = _derive_key_bytes()
    if val.startswith("enc::"):
        token = val[5:]
        if HAS_FERNET and Fernet is not None:
            try:
                fernet_key = base64.urlsafe_b64encode(key_bytes)
                return Fernet(fernet_key).decrypt(token.encode("utf-8")).decode("utf-8")
            except FernetInvalidToken:
                return ""
        return ""

    if val.startswith("enc_v1::"):
        try:
            nonce_hex, mac_hex, cipher_hex = val[8:].split("$", 2)
            nonce = bytes.fromhex(nonce_hex)
            cipher = bytes.fromhex(cipher_hex)
            expected = hmac.new(key_bytes, nonce + cipher, hashlib.sha256).hexdigest()
            if not hmac.compare_digest(mac_hex, expected):
                return ""
            stream = bytearray()
            counter = 0
            while len(stream) < len(cipher):
                block = hmac.new(key_bytes, nonce + counter.to_bytes(4, "big"), hashlib.sha256).digest()
                stream.extend(block)
                counter += 1
            return bytes(b ^ k for b, k in zip(cipher, stream)).decode("utf-8")
        except Exception:
            return ""

    return val


def hash_password(password: str) -> str:
    salt = secrets.token_hex(16)
    dk = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt.encode("utf-8"), 120_000)
    return f"pbkdf2_sha256${salt}${dk.hex()}"


def verify_password(password: str, stored_hash: str) -> bool:
    try:
        scheme, salt, hex_digest = stored_hash.split("$", 2)
        if scheme != "pbkdf2_sha256":
            return False
        dk = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt.encode("utf-8"), 120_000)
        return hmac.compare_digest(dk.hex(), hex_digest)
    except Exception:
        return False


def create_access_token(user_id: str, email: str) -> str:
    now = datetime.now(timezone.utc)
    expire = now + timedelta(minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES)
    payload = {
        "sub": str(user_id),
        "email": email,
        "iat": int(now.timestamp()),
        "exp": int(expire.timestamp()),
    }
    return jwt.encode(payload, settings.JWT_SECRET_KEY, algorithm=settings.JWT_ALGORITHM)


def decode_access_token(token: str) -> Optional[dict]:
    secrets_to_try = [settings.JWT_SECRET_KEY]
    if settings.SUPABASE_JWT_SECRET.strip():
        secrets_to_try.append(settings.SUPABASE_JWT_SECRET.strip())

    for sec in secrets_to_try:
        try:
            return jwt.decode(
                token,
                sec,
                algorithms=[settings.JWT_ALGORITHM],
                options={"verify_aud": False},
            )
        except jwt.PyJWTError:
            continue
    return None


def get_or_create_default_user(db: Session) -> User:
    """Return or create the local demo student account when ALLOW_DEMO_GUEST=true."""
    user = db.query(User).filter(User.email == "student@aistudyassistant.local").first()
    if user:
        return user
    from app.models import UserSetting

    user = User(
        name="Alex Rivera",
        email="student@aistudyassistant.local",
        password_hash=hash_password("StudyPass123!"),
        role="student",
    )
    db.add(user)
    db.flush()
    db.add(UserSetting(user_id=user.id))
    db.commit()
    db.refresh(user)
    return user


def get_current_user(
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(bearer_scheme),
    db: Session = Depends(get_db),
) -> User:
    if credentials and credentials.credentials:
        payload = decode_access_token(credentials.credentials)
        if not payload or "sub" not in payload:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Invalid or expired authentication token.",
            )
        user_uuid = str(payload["sub"])
        user = db.query(User).filter(User.id == user_uuid).first()
        if not user:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="User account not found.",
            )
        set_rls_user_context(db, str(user.id))
        return user

    allow_demo = os.getenv("ALLOW_DEMO_GUEST", str(settings.ALLOW_DEMO_GUEST)).strip().lower() in ("1", "true", "yes")
    if allow_demo and not settings.is_production:
        user = get_or_create_default_user(db)
        set_rls_user_context(db, str(user.id))
        return user

    raise HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Authentication required. Please log in with a valid Bearer token.",
    )


def sanitize_text(value: str, max_length: int = 20000) -> str:
    cleaned = re.sub(r"[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]", "", value or "")
    return cleaned.strip()[:max_length]


def sanitize_filename(filename: str) -> str:
    base = Path(filename or "document.pdf").name
    safe = re.sub(r"[^a-zA-Z0-9._-]", "_", base).strip("._")
    return safe[:120] or f"upload_{secrets.token_hex(4)}.pdf"


def validate_uploaded_file(filename: str, content_type: Optional[str], size_bytes: int) -> str:
    ext = Path(filename or "").suffix.lower()
    if ext not in ALLOWED_EXTENSIONS:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Unsupported file type '{ext}'. Allowed types: {', '.join(sorted(ALLOWED_EXTENSIONS))}.",
        )
    max_bytes = settings.MAX_UPLOAD_SIZE_MB * 1024 * 1024
    if size_bytes <= 0:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Uploaded file is empty.")
    if size_bytes > max_bytes:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail=f"File exceeds maximum size limit of {settings.MAX_UPLOAD_SIZE_MB} MB.",
        )
    if content_type and not any(content_type.lower().startswith(p) for p in ALLOWED_MIME_PREFIXES):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Disallowed content type '{content_type}'.",
        )
    return ext


def validate_pdf_magic(file_bytes: bytes) -> None:
    if not file_bytes.lstrip().startswith(b"%PDF"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid PDF file signature. The uploaded file does not appear to be a valid PDF.",
        )


def escape_html_text(text: str) -> str:
    return html.escape(text or "", quote=True)
