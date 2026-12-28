import hashlib
import secrets

from pwdlib import PasswordHash


password_hasher = PasswordHash.recommended()


def hash_password(password: str) -> str:
    """Создать хеш пароля для хранения в базе."""
    return password_hasher.hash(password)


def verify_password(password: str, stored_hash: str) -> bool:
    """Проверить введённый пароль по сохранённому хешу."""
    return password_hasher.verify(password, stored_hash)


def create_session_token() -> str:
    """Создать случайный токен сессии."""
    return secrets.token_urlsafe(32)


def hash_session_token(token: str) -> str:
    """Получить хеш токена для хранения в базе."""
    return hashlib.sha256(token.encode("utf-8")).hexdigest()