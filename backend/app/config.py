"""Application configuration loaded from environment variables."""

import os
from functools import lru_cache
from pathlib import Path
from typing import List
from pydantic_settings import BaseSettings, SettingsConfigDict


BASE_DIR = Path(__file__).resolve().parent.parent


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=str(BASE_DIR / ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    APP_NAME: str = "AI Study Assistant"
    APP_VERSION: str = "1.0.0"
    AI_PROVIDER: str = "gemini"

    GEMINI_API_KEY: str = ""
    GEMINI_MODEL: str = "gemini-2.5-flash"
    GEMINI_EMBEDDING_MODEL: str = "text-embedding-004"

    GROQ_API_KEY: str = ""
    GROQ_MODEL: str = "llama-3.3-70b-versatile"

    JWT_SECRET_KEY: str = "ai-study-assistant-dev-secret-change-in-prod"
    JWT_ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 1440

    DATABASE_URL: str = f"sqlite:///{BASE_DIR / 'storage' / 'study_assistant.db'}"
    UPLOAD_DIR: str = str(BASE_DIR / "storage" / "uploads")
    GENERATED_PDF_DIR: str = str(BASE_DIR / "storage" / "generated_pdfs")
    VECTOR_INDEX_DIR: str = str(BASE_DIR / "storage" / "vector_index")
    FONTS_DIR: str = str(BASE_DIR / "fonts")

    MAX_UPLOAD_SIZE_MB: int = 25
    AI_REQUEST_TIMEOUT: float = 45.0
    CORS_ORIGINS: str = "http://localhost:3000,http://127.0.0.1:3000"
    LOG_LEVEL: str = "INFO"

    @property
    def cors_origin_list(self) -> List[str]:
        return [o.strip() for o in self.CORS_ORIGINS.split(",") if o.strip()]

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
    return settings
