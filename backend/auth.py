from datetime import UTC, datetime, timedelta
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Response, status
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError, SQLAlchemyError
from sqlalchemy.orm import Session

from dependencies import get_db
from models import AuthSession, User
from schemas import TokenResponse, UserCreate, UserLogin, UserResponse
from security import (
    create_session_token,
    hash_password,
    hash_session_token,
    verify_password,
)


router = APIRouter(prefix="/auth", tags=["Авторизация"])

SESSION_DURATION_MINUTES = 30

# Используется для проверки пароля, когда email не найден.
# Это не настоящий аккаунт и не сохраняется в базе.
DUMMY_PASSWORD_HASH = hash_password(
    "Not-a-real-account-password-2026!"
)


@router.post(
    "/register",
    response_model=UserResponse,
    status_code=status.HTTP_201_CREATED,
)
def register(
    data: UserCreate,
    db: Annotated[Session, Depends(get_db)],
):
    user = User(
        email=str(data.email),
        name=data.name,
        password_hash=hash_password(
            data.password.get_secret_value()
        ),
    )

    try:
        db.add(user)
        db.commit()
        db.refresh(user)
    except IntegrityError as exc:
        db.rollback()

        diagnostic = getattr(exc.orig, "diag", None)
        constraint = getattr(diagnostic, "constraint_name", None)

        if constraint == "uq_users_email":
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Этот email уже зарегистрирован.",
            ) from None

        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Не удалось создать аккаунт. Попробуйте позже.",
        ) from None

    except SQLAlchemyError:
        db.rollback()

        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Не удалось создать аккаунт. Попробуйте позже.",
        ) from None

    return user


@router.post("/login", response_model=TokenResponse)
def login(
    data: UserLogin,
    response: Response,
    db: Annotated[Session, Depends(get_db)],
):
    response.headers["Cache-Control"] = "no-store"

    try:
        # Находим пользователя по нормализованному email.
        user = db.scalar(
            select(User).where(User.email == str(data.email))
        )

        # Проверку хеша выполняем и при неизвестном email.
        stored_hash = (
            user.password_hash
            if user is not None
            else DUMMY_PASSWORD_HASH
        )

        password_valid = verify_password(
            data.password.get_secret_value(),
            stored_hash,
        )

        if user is None or not password_valid:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Неверный email или пароль.",
            )

        # Создаём новый случайный пропуск.
        token = create_session_token()

        expires_at = datetime.now(UTC) + timedelta(
            minutes=SESSION_DURATION_MINUTES
        )

        # В базе сохраняем хеш пропуска.
        auth_session = AuthSession(
            user_id=user.id,
            token_hash=hash_session_token(token),
            expires_at=expires_at,
        )

        db.add(auth_session)
        db.commit()

    except SQLAlchemyError:
        db.rollback()

        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Сервис входа временно недоступен. Попробуйте позже.",
        ) from None

    return TokenResponse(
        access_token=token,
        token_type="bearer",
        expires_at=expires_at,
    )