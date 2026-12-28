import re
from datetime import UTC, datetime
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Response
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy import select, update
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from dependencies import get_db
from models import AuthSession, User
from schemas import UserResponse
from security import hash_session_token


router = APIRouter(prefix="/auth", tags=["Авторизация"])

bearer = HTTPBearer(
    auto_error=False,
    scheme_name="SessionToken",
)


def session_error() -> HTTPException:
    return HTTPException(
        status_code=401,
        detail="Сессия недействительна или истекла. Войдите снова.",
        headers={"WWW-Authenticate": "Bearer"},
    )


def get_current_user(
    credentials: Annotated[
        HTTPAuthorizationCredentials | None,
        Depends(bearer),
    ],
    db: Annotated[Session, Depends(get_db)],
) -> User:
    if credentials is None:
        raise session_error()

    token = credentials.credentials

    if re.fullmatch(r"[A-Za-z0-9_-]{43}", token) is None:
        raise session_error()

    token_hash = hash_session_token(token)

    try:
        user = db.scalar(
            select(User)
            .join(AuthSession, AuthSession.user_id == User.id)
            .where(
                AuthSession.token_hash == token_hash,
                AuthSession.revoked_at.is_(None),
                AuthSession.expires_at > datetime.now(UTC),
            )
        )
    except SQLAlchemyError:
        raise HTTPException(
            status_code=503,
            detail="Не удалось проверить сессию. Попробуйте позже.",
        ) from None

    if user is None:
        raise session_error()

    return user


@router.get("/me", response_model=UserResponse)
def read_current_user(
    response: Response,
    current_user: Annotated[User, Depends(get_current_user)],
):
    response.headers["Cache-Control"] = "no-store"
    return current_user


@router.post("/logout")
def logout(
    response: Response,
    current_user: Annotated[User, Depends(get_current_user)],
    credentials: Annotated[
        HTTPAuthorizationCredentials | None,
        Depends(bearer),
    ],
    db: Annotated[Session, Depends(get_db)],
):
    if credentials is None:
        raise session_error()

    token_hash = hash_session_token(credentials.credentials)

    try:
        db.execute(
            update(AuthSession)
            .where(
                AuthSession.user_id == current_user.id,
                AuthSession.token_hash == token_hash,
                AuthSession.revoked_at.is_(None),
            )
            .values(revoked_at=datetime.now(UTC))
        )
        db.commit()
    except SQLAlchemyError:
        db.rollback()
        raise HTTPException(
            status_code=503,
            detail="Не удалось выйти из аккаунта. Попробуйте позже.",
        ) from None

    response.headers["Cache-Control"] = "no-store"
    return {"detail": "Вы вышли из аккаунта."}