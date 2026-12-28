import hashlib
import re
from datetime import UTC, datetime
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Response
from pydantic import BaseModel, ConfigDict, Field, SecretStr
from sqlalchemy import select, update
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from dependencies import get_db
from models import AuthSession, PasswordResetToken, User
from security import hash_password


router = APIRouter(prefix="/auth", tags=["Авторизация"])


class PasswordResetRequest(BaseModel):
    model_config = ConfigDict(
        extra="forbid",
        hide_input_in_errors=True,
    )

    token: SecretStr = Field(min_length=43, max_length=43)
    new_password: SecretStr = Field(
        min_length=15,
        max_length=128,
    )


def reset_token_error() -> HTTPException:
    return HTTPException(
        status_code=400,
        detail=(
            "Токен восстановления недействителен или истёк. "
            "Запросите новое письмо."
        ),
    )


@router.post("/reset-password")
def reset_password(
    data: PasswordResetRequest,
    response: Response,
    db: Annotated[Session, Depends(get_db)],
):
    response.headers["Cache-Control"] = "no-store"

    token = data.token.get_secret_value()

    if re.fullmatch(r"[A-Za-z0-9_-]{43}", token) is None:
        raise reset_token_error()

    token_hash = hashlib.sha256(
        token.encode("utf-8")
    ).hexdigest()

    try:
        # Сначала определяем аккаунт по хешу токена.
        user_id = db.scalar(
            select(PasswordResetToken.user_id)
            .where(PasswordResetToken.token_hash == token_hash)
        )

        if user_id is None:
            raise reset_token_error()

        # Последовательно обрабатываем операции
        # восстановления одного аккаунта.
        user = db.scalar(
            select(User)
            .where(User.id == user_id)
            .with_for_update()
        )

        if user is None:
            raise reset_token_error()

        reset_record = db.scalar(
            select(PasswordResetToken)
            .where(
                PasswordResetToken.token_hash == token_hash,
                PasswordResetToken.user_id == user.id,
            )
            .with_for_update()
        )

        now = datetime.now(UTC)

        if (
            reset_record is None
            or reset_record.used_at is not None
            or reset_record.expires_at <= now
        ):
            raise reset_token_error()

        # Пароль сохраняется только в виде хеша.
        user.password_hash = hash_password(
            data.new_password.get_secret_value()
        )

        # Отзываем прежние сессии аккаунта.
        db.execute(
            update(AuthSession)
            .where(
                AuthSession.user_id == user.id,
                AuthSession.revoked_at.is_(None),
            )
            .values(revoked_at=now)
        )

        # Погашаем все выданные токены восстановления.
        db.execute(
            update(PasswordResetToken)
            .where(
                PasswordResetToken.user_id == user.id,
                PasswordResetToken.used_at.is_(None),
            )
            .values(used_at=now)
        )

        # Все изменения сохраняются вместе.
        db.commit()

    except HTTPException:
        db.rollback()
        raise

    except SQLAlchemyError:
        db.rollback()
        raise HTTPException(
            status_code=503,
            detail="Не удалось изменить пароль. Попробуйте позже.",
        ) from None

    return {
        "detail": "Пароль изменён. Войдите с новым паролем."
    }