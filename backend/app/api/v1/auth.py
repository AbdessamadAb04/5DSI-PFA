from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from app.core.database import get_db
from app.core.dependencies import get_current_user
from app.core.security import create_access_token, hash_password, verify_password
from app.modules import User, Workspace, WorkspaceMember
from app.shared.schemas.auth import (
    LoginRequest,
    ProfileUpdateRequest,
    RegisterRequest,
    TokenResponse,
    UserResponse,
)

router = APIRouter(prefix="/auth", tags=["authentication"])
LEGACY_GUEST_EMAIL_DOMAIN = "nextlytics.local"


def _is_legacy_guest_email(email: str) -> bool:
    return email.rsplit("@", 1)[-1].lower() == LEGACY_GUEST_EMAIL_DOMAIN


@router.post("/register", response_model=UserResponse, status_code=status.HTTP_201_CREATED)
def register(payload: RegisterRequest, db: Session = Depends(get_db)):
    email = str(payload.email).lower()
    if _is_legacy_guest_email(email):
        raise HTTPException(status_code=422, detail="This email domain is reserved")
    if db.query(User).filter(User.email == email).first():
        raise HTTPException(status_code=409, detail="Email already registered")
    user = User(email=email, password_hash=hash_password(payload.password), name=payload.name)
    db.add(user)
    db.flush()
    workspace = Workspace(name=f"{payload.name or payload.email}'s Workspace")
    db.add(workspace)
    db.flush()
    db.add(WorkspaceMember(workspace_id=workspace.id, user_id=user.id, role="OWNER"))
    db.commit()
    db.refresh(user)
    return user


@router.post("/login", response_model=TokenResponse)
def login(payload: LoginRequest, db: Session = Depends(get_db)):
    email = str(payload.email).lower()
    user = db.query(User).filter(User.email == email).first()
    if (
        not user
        or _is_legacy_guest_email(user.email)
        or not verify_password(payload.password, user.password_hash)
    ):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid credentials")
    return TokenResponse(access_token=create_access_token(user.id))


@router.get("/me", response_model=UserResponse)
def me(user: User = Depends(get_current_user)):
    return user


@router.patch("/me", response_model=UserResponse)
def update_me(
    payload: ProfileUpdateRequest,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    changes = payload.model_fields_set
    if not changes.intersection({"name", "email", "new_password"}):
        raise HTTPException(status_code=422, detail="Provide at least one profile field to update")

    if "name" in changes:
        user.name = payload.name

    if payload.email is not None:
        email = str(payload.email).lower()
        if _is_legacy_guest_email(email):
            raise HTTPException(status_code=422, detail="This email domain is reserved")
        existing_user = db.query(User).filter(User.email == email, User.id != user.id).first()
        if existing_user:
            raise HTTPException(status_code=409, detail="Email already registered")
        user.email = email

    if "new_password" in changes:
        if not payload.current_password:
            raise HTTPException(status_code=422, detail="Current password is required to change your password")
        if not verify_password(payload.current_password, user.password_hash):
            raise HTTPException(status_code=400, detail="Current password is incorrect")
        if payload.new_password is None:
            raise HTTPException(status_code=422, detail="New password cannot be empty")
        user.password_hash = hash_password(payload.new_password)

    db.commit()
    db.refresh(user)
    return user
