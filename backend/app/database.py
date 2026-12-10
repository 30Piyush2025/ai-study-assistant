"""Database engine, session management, and Supabase PostgreSQL RLS context helpers."""

import logging
from sqlalchemy import create_engine, event, text
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker

from app.config import get_settings

logger = logging.getLogger(__name__)
settings = get_settings()


def _normalize_database_url(raw_url: str) -> str:
    url = (raw_url or "").strip()
    if url.startswith("postgres://"):
        url = "postgresql+psycopg://" + url[len("postgres://"):]
    elif url.startswith("postgresql://") and "+psycopg" not in url and "+psycopg2" not in url:
        url = "postgresql+psycopg://" + url[len("postgresql://"):]
    return url


DATABASE_URL = _normalize_database_url(settings.DATABASE_URL)
is_sqlite = DATABASE_URL.startswith("sqlite")
is_supavisor_tx = ":6543/" in DATABASE_URL

connect_args = (
    {"check_same_thread": False}
    if is_sqlite
    else {"prepare_threshold": None}
    if "+psycopg" in DATABASE_URL and "+psycopg2" not in DATABASE_URL
    else {}
)

engine_kwargs = {
    "connect_args": connect_args,
    "pool_pre_ping": True,
}
if not is_sqlite:
    engine_kwargs.update({
        "pool_size": 5,
        "max_overflow": 5,
        "pool_recycle": 180,
    })

engine = create_engine(DATABASE_URL, **engine_kwargs)

if DATABASE_URL.startswith("sqlite"):
    @event.listens_for(engine, "connect")
    def _set_sqlite_pragma(dbapi_connection, _connection_record):
        cursor = dbapi_connection.cursor()
        cursor.execute("PRAGMA foreign_keys=ON")
        cursor.execute("PRAGMA journal_mode=WAL")
        cursor.close()

SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)


class Base(DeclarativeBase):
    pass


def set_rls_user_context(db: Session, user_uuid: str) -> None:
    """Bind transaction-local auth.uid() claim for PostgreSQL Row-Level Security."""
    if not user_uuid:
        return
    try:
        dialect_name = db.bind.dialect.name if db.bind is not None else ""
        if dialect_name == "postgresql":
            db.execute(
                text("SELECT set_config('request.jwt.claim.sub', :uid, true)"),
                {"uid": str(user_uuid)},
            )
    except Exception as exc:
        logger.debug("Skipping RLS context setup: %s", exc)


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def init_db() -> None:
    from app import models  # noqa: F401
    Base.metadata.create_all(bind=engine)
    # Apply lightweight additive column migrations safely across SQLite and PostgreSQL
    try:
        with engine.begin() as conn:
            dialect = conn.dialect.name
            if dialect == "sqlite":
                cols = {r[1] for r in conn.execute(text("PRAGMA table_info(flashcards)")).fetchall()}
                if "difficulty" not in cols:
                    conn.execute(text("ALTER TABLE flashcards ADD COLUMN difficulty VARCHAR(20) NOT NULL DEFAULT 'medium'"))
                if "importance_tag" not in cols:
                    conn.execute(text("ALTER TABLE flashcards ADD COLUMN importance_tag VARCHAR(80) NOT NULL DEFAULT ''"))
            elif dialect == "postgresql":
                conn.execute(text("ALTER TABLE public.flashcards ADD COLUMN IF NOT EXISTS difficulty VARCHAR(20) NOT NULL DEFAULT 'medium'"))
                conn.execute(text("ALTER TABLE public.flashcards ADD COLUMN IF NOT EXISTS importance_tag VARCHAR(80) NOT NULL DEFAULT ''"))
    except Exception as exc:
        logger.debug("Additive flashcard migration skipped: %s", exc)
