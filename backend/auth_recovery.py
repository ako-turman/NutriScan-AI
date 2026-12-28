import hashlib
import logging
import secrets
import smtplib
from datetime import UTC, datetime, timedelta

from fastapi import APIRouter, BackgroundTasks, Response
from sqlalchemy import select
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from database import engine
from mailer import send_email
from models import PasswordResetToken, User
from schemas import EmailRequest


router = APIRouter(prefix="/auth", tags=["Авторизация"])
logger = logging.getLogger(__name__)

RESET_TOKEN_MINUTES = 15
RESET_COOLDOWN_SECONDS = 60


def send_password_reset(email: str) -> None:
    try:
        # У фоновой задачи своё подключение к базе.
        with Session(engine) as db:
            # Блокируем запись аккаунта на время создания токена,
            # чтобы одновременные запросы не создавали много писем.
            user = db.scalar(
                select(User)
                .where(User.email == email)
                .with_for_update()
            )

            if user is None:
                return

            now = datetime.now(UTC)

            latest_created_at = db.scalar(
                select(PasswordResetToken.created_at)
                .where(PasswordResetToken.user_id == user.id)
                .order_by(PasswordResetToken.created_at.desc())
                .limit(1)
            )

            # Не чаще одного письма в минуту для аккаунта.
            if latest_created_at is not None:
                elapsed = (now - latest_created_at).total_seconds()

                if elapsed < RESET_COOLDOWN_SECONDS:
                    return

            token = secrets.token_urlsafe(32)

            token_hash = hashlib.sha256(
                token.encode("utf-8")
            ).hexdigest()

            reset_record = PasswordResetToken(
                user_id=user.id,
                token_hash=token_hash,
                created_at=now,
                expires_at=now + timedelta(
                    minutes=RESET_TOKEN_MINUTES
                ),
            )

            db.add(reset_record)
            db.commit()

        body = (
            "Вы запросили восстановление доступа к NutriScan AI.\n\n"
            "Ваш одноразовый токен восстановления:\n\n"
            f"{token}\n\n"
            f"Срок действия: {RESET_TOKEN_MINUTES} минут.\n\n"
            "Если вы не запрашивали восстановление, "
            "просто проигнорируйте это письмо.\n"
            "Ваш пароль пока не изменён."
        )

        send_email(
            recipient=email,
            subject="NutriScan AI: восстановление доступа",
            body=body,
        )

    except SQLAlchemyError:
        logger.error(
            "Не удалось подготовить письмо восстановления."
        )
    except (smtplib.SMTPException, OSError):
        logger.error(
            "Не удалось доставить письмо восстановления."
        )


@router.post("/forgot-password", status_code=202)
def forgot_password(
    data: EmailRequest,
    background_tasks: BackgroundTasks,
    response: Response,
):
    response.headers["Cache-Control"] = "no-store"

    background_tasks.add_task(
        send_password_reset,
        str(data.email),
    )

    return {
        "detail": (
            "Если аккаунт с таким email существует, "
            "мы отправим письмо с инструкцией восстановления."
        )
    }