"""Application configuration loaded from environment variables."""

import logging
from functools import lru_cache
from pathlib import Path
from typing import List
from pydantic_settings import BaseSettings, SettingsConfigDict

logger = logging.getLogger(__name__)
BASE_DIR = Path(__file__).resolve().parent.parent
DEFAULT_DEV_JWT = "ai-study-assistant-dev-secret-change-in-prod"


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=str(BASE_DIR / ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    APP_NAME: str = "AI Study Assistant"
    APP_VERSION: str = "2.0.0"
    ENVIRONMENT: str = "development"
    ALLOW_DEMO_GUEST: bool = False
    AI_PROVIDER: str = "gemini"

    GEMINI_API_KEY: str = ""
    GEMINI_MODEL: str = "gemini-3.5-flash-lite"
    GEMINI_EMBEDDING_MODEL: str = "text-embedding-004"

    GROQ_API_KEY: str = ""
    GROQ_MODEL: str = "llama-3.3-70b-versatile"

    JWT_SECRET_KEY: str = DEFAULT_DEV_JWT
    ENCRYPTION_KEY: str = ""
    JWT_ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 1440

    DATABASE_URL: str = f"sqlite:///{BASE_DIR / 'storage' / 'study_assistant.db'}"
    SUPABASE_URL: str = ""
    SUPABASE_ANON_KEY: str = ""
    SUPABASE_SERVICE_ROLE_KEY: str = ""
    SUPABASE_JWT_SECRET: str = ""
    SUPABASE_STORAGE_BUCKET: str = "study-vault"

    UPLOAD_DIR: str = str(BASE_DIR / "storage" / "uploads")
    GENERATED_PDF_DIR: str = str(BASE_DIR / "storage" / "generated_pdfs")
    VECTOR_INDEX_DIR: str = str(BASE_DIR / "storage" / "vector_index")
    FONTS_DIR: str = str(BASE_DIR / "fonts")

    MAX_UPLOAD_SIZE_MB: int = 25
    AI_REQUEST_TIMEOUT: float = 90.0
    CORS_ORIGINS: str = "http://localhost:3000,http://127.0.0.1:3000"
    CORS_ORIGIN_REGEX: str = ""
    LOG_LEVEL: str = "INFO"

    @property
    def is_production(self) -> bool:
        return self.ENVIRONMENT.strip().lower() in ("production", "prod")

    @property
    def is_postgres(self) -> bool:
        url = (self.DATABASE_URL or "").strip().lower()
        return url.startswith("postgres://") or url.startswith("postgresql")

    @property
    def is_supabase_configured(self) -> bool:
        return bool(self.SUPABASE_URL.strip() and (self.SUPABASE_SERVICE_ROLE_KEY.strip() or self.SUPABASE_ANON_KEY.strip()))

    @property
    def cors_origin_list(self) -> List[str]:
        return [o.strip() for o in self.CORS_ORIGINS.split(",") if o.strip()]

    def validate_security_posture(self) -> None:
        if self.is_production and self.JWT_SECRET_KEY == DEFAULT_DEV_JWT:
            raise RuntimeError(
                "JWT_SECRET_KEY must be set to a strong random secret when ENVIRONMENT=production."
            )
        if self.JWT_SECRET_KEY == DEFAULT_DEV_JWT:
            logger.warning("Using default development JWT_SECRET_KEY. Set a strong secret before production deployment.")

    def ensure_directories(self) -> None:
        for path in (
            BASE_DIR / "storage",
            Path(self.UPLOAD_DIR),
            Path(self.GENERATED_PDF_DIR),
            Path(self.VECTOR_INDEX_DIR),
            Path(self.FONTS_DIR),
        ):
            path.mkdir(parents=True, exist_ok=True)


@lru_cache
def get_settings() -> Settings:
    settings = Settings()
    settings.ensure_directories()
    settings.validate_security_posture()
    return settings
