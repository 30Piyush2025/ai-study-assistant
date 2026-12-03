"""Settings router for AI provider configuration, encrypted API keys, preferences, and user profile."""

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.config import get_settings
from app.database import get_db
from app.models import User, UserSetting
from app.schemas import SettingsResponse, SettingsUpdateRequest
from app.security import decrypt_secret, encrypt_secret, get_current_user
from app.services.ai_provider import AIProviderService

router = APIRouter(prefix="/api/settings", tags=["Settings"])
env_settings = get_settings()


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
            gemini_model=us.gemini_model,
            groq_model=us.groq_model,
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
    for key, val in data.items():
        if key in ("custom_gemini_key", "custom_groq_key") and val is not None:
            cleaned = val.strip()
            setattr(us, key, encrypt_secret(cleaned) if cleaned else "")
        elif val is not None:
            setattr(us, key, val)
    if clear_gemini:
        us.custom_gemini_key = ""
    if clear_groq:
        us.custom_groq_key = ""
    db.commit()
    db.refresh(us)
    return _serialize_settings(us)
