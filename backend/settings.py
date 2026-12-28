from pathlib import Path
from typing import Literal

from pydantic import EmailStr, Field, SecretStr
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    db_host: str
    db_port: int
    db_name: str
    db_user: str
    db_password: SecretStr

    # Локальная почта для разработки.
    mailpit_host: Literal["127.0.0.1"] = "127.0.0.1"
    mailpit_port: int = Field(default=1025, ge=1, le=65535)
    mail_from: EmailStr = "no-reply@example.com"

    model_config = SettingsConfigDict(
        env_file=Path(__file__).resolve().parent / ".env",
        env_file_encoding="utf-8",
        case_sensitive=False,
        hide_input_in_errors=True,
    )


settings = Settings()