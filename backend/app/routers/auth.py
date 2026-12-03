"""Authentication router: register, login, Supabase Auth UUID sync, and current student profile."""

import uuid
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.database import get_db, set_rls_user_context
from app.models import User, UserSetting
from app.schemas import AuthResponse, LoginRequest, RegisterRequest, UserResponse
from app.security import (
    create_access_token,
    get_current_user,
    hash_password,
    sanitize_text,
    verify_password,
)
from app.services.supabase_service import supabase_service

router = APIRouter(prefix="/api/auth", tags=["Authentication"])


@router.post("/register", response_model=AuthResponse, status_code=status.HTTP_201_CREATED)
def register(payload: RegisterRequest, db: Session = Depends(get_db)):
    email = sanitize_text(payload.email, 255).lower()
    if "@" not in email:
        raise HTTPException(status_code=400, detail="Please enter a valid email address.")

    existing = db.query(User).filter(User.email == email).first()
    if existing:
        raise HTTPException(status_code=409, detail="An account with this email already exists.")

    name = sanitize_text(payload.name, 120)
    supa_user = supabase_service.signup_user(email=email, password=payload.password, name=name)
    user_uuid = str(supa_user["id"]) if supa_user and supa_user.get("id") else str(uuid.uuid4())

    user = User(
        id=user_uuid,
        name=name,
        email=email,
        password_hash=hash_password(payload.password),
        role="student",
    )
    db.add(user)
    set_rls_user_context(db, user_uuid)
    db.flush()
    db.add(UserSetting(user_id=user.id))
    db.commit()
    db.refresh(user)

    token = create_access_token(str(user.id), user.email)
    return AuthResponse(access_token=token, user=UserResponse.model_validate(user))


@router.post("/login", response_model=AuthResponse)
def login(payload: LoginRequest, db: Session = Depends(get_db)):
    email = sanitize_text(payload.email, 255).lower()
    user = db.query(User).filter(User.email == email).first()

    if not user:
        supa_login = supabase_service.login_user(email=email, password=payload.password)
        supa_user = (supa_login or {}).get("user") if isinstance(supa_login, dict) else None
        if supa_user and supa_user.get("id"):
            user = User(
                id=str(supa_user["id"]),
                name=(supa_user.get("user_metadata") or {}).get("name") or email.split("@")[0],
                email=email,
                password_hash=hash_password(payload.password),
                role="student",
            )
            db.add(user)
            set_rls_user_context(db, str(user.id))
            db.flush()
            db.add(UserSetting(user_id=user.id))
            db.commit()
            db.refresh(user)

    if not user or not verify_password(payload.password, user.password_hash):
        raise HTTPException(status_code=401, detail="Invalid email or password.")

    set_rls_user_context(db, str(user.id))
    token = create_access_token(str(user.id), user.email)
    return AuthResponse(access_token=token, user=UserResponse.model_validate(user))


@router.get("/me", response_model=UserResponse)
def me(current_user: User = Depends(get_current_user)):
    return UserResponse.model_validate(current_user)
