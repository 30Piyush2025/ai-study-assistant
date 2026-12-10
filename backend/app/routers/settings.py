"""Settings router for AI provider configuration, encrypted API keys, preferences, and user profile."""

from typing import Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.config import get_settings
from app.database import get_db
from app.models import User, UserSetting
from app.schemas import SettingsResponse, SettingsUpdateRequest
from app.security import decrypt_secret, encrypt_secret, get_current_user
from app.services.ai_provider import AIProviderService, normalize_gemini_model

router = APIRouter(prefix="/api/settings", tags=["Settings"])
env_settings = get_settings()


class TestKeyRequest(BaseModel):
    provider: Optional[str] = Field(None, pattern="^(gemini|groq)$")
    api_key: Optional[str] = Field(None, max_length=255)
    model: Optional[str] = Field(None, max_length=80)


def _ensure_settings(db: Session, user: User) -> UserSetting:
    us = db.query(UserSetting).filter(UserSetting.user_id == user.id).first()
    if not us:
        us = UserSetting(user_id=user.id)
        db.add(us)
        db.commit()
        db.refresh(us)
    return us


def _serialize_settings(us: UserSetting) -> dict:
    ai = AIProviderService(us)
    has_gem = bool(decrypt_secret(us.custom_gemini_key) or env_settings.GEMINI_API_KEY)
    has_groq = bool(decrypt_secret(us.custom_groq_key) or env_settings.GROQ_API_KEY)
    return {
        **SettingsResponse(
            ai_provider=us.ai_provider,
            gemini_model=ai.gemini_model,
            groq_model=ai.groq_model,
            has_gemini_key=has_gem,
            has_groq_key=has_groq,
            daily_study_goal_hours=us.daily_study_goal_hours,
            theme=us.theme,
            preferred_note_language=us.preferred_note_language,
            preferred_paper_style=us.preferred_paper_style,
            preferred_ink_color=us.preferred_ink_color,
        ).model_dump(),
        "provider_status": ai.active_provider_info(),
    }


@router.get("")
def get_user_settings(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    us = _ensure_settings(db, current_user)
    return _serialize_settings(us)


@router.put("")
def update_user_settings(
    payload: SettingsUpdateRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    us = _ensure_settings(db, current_user)
    data = payload.model_dump(exclude_unset=True)
    clear_gemini = data.pop("clear_gemini_key", False)
    clear_groq = data.pop("clear_groq_key", False)

    new_gem = (data.get("custom_gemini_key") or "").strip()
    new_groq = (data.get("custom_groq_key") or "").strip()
    if new_gem.startswith("gsk_"):
        raise HTTPException(
            status_code=400,
            detail="This looks like a Groq API key (gsk_...). Please paste it into the Groq API Key field instead.",
        )
    if new_groq.startswith(("AIza", "AQ.")):
        raise HTTPException(
            status_code=400,
            detail="This looks like a Google Gemini key (AIza... or AQ....). Please paste it into the Gemini API Key field instead.",
        )

    for key, val in data.items():
        if key in ("custom_gemini_key", "custom_groq_key") and val is not None:
            cleaned = val.strip()
            setattr(us, key, encrypt_secret(cleaned) if cleaned else "")
        elif key == "gemini_model" and val is not None:
            us.gemini_model = normalize_gemini_model(val, env_settings.GEMINI_MODEL)
        elif val is not None:
            setattr(us, key, val)
    if clear_gemini:
        us.custom_gemini_key = ""
    if clear_groq:
        us.custom_groq_key = ""

    us.gemini_model = normalize_gemini_model(us.gemini_model, env_settings.GEMINI_MODEL)

    has_gem = bool(decrypt_secret(us.custom_gemini_key) or env_settings.GEMINI_API_KEY)
    has_groq = bool(decrypt_secret(us.custom_groq_key) or env_settings.GROQ_API_KEY)
    if new_groq and not has_gem:
        us.ai_provider = "groq"
    elif new_gem and not has_groq:
        us.ai_provider = "gemini"

    db.commit()
    db.refresh(us)
    return _serialize_settings(us)


@router.post("/test-key")
def test_api_key(
    payload: TestKeyRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    us = _ensure_settings(db, current_user)
    prov = (payload.provider or us.ai_provider or "gemini").strip().lower()
    raw_key = (payload.api_key or "").strip()
    if prov == "gemini" and raw_key.startswith("gsk_"):
        return {"ok": False, "provider": "gemini", "key_type": "mismatch", "model": us.gemini_model, "available_models": [], "endpoint_label": "", "detail": "This looks like a Groq key (gsk_...). Switch Primary Provider to Groq or paste a Gemini key."}
    if prov == "groq" and raw_key.startswith(("AIza", "AQ.")):
        return {"ok": False, "provider": "groq", "key_type": "mismatch", "model": us.groq_model, "available_models": [], "endpoint_label": "", "detail": "This looks like a Gemini key (AIza... or AQ....). Switch Primary Provider to Gemini or paste a Groq key."}

    temp = UserSetting(
        user_id=us.user_id,
        ai_provider=prov,
        gemini_model=normalize_gemini_model(payload.model if prov == "gemini" and payload.model else us.gemini_model, env_settings.GEMINI_MODEL),
        groq_model=(payload.model.strip() if prov == "groq" and payload.model else us.groq_model),
        custom_gemini_key=(raw_key if prov == "gemini" and raw_key else us.custom_gemini_key),
        custom_groq_key=(raw_key if prov == "groq" and raw_key else us.custom_groq_key),
    )
    return AIProviderService(temp).verify_credentials(prov)
