import uuid
from datetime import datetime

from sqlalchemy import (
    CheckConstraint,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    JSON,
    String,
    Text,
    UniqueConstraint,
    Uuid,
    func,
)
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column


class Base(DeclarativeBase):
    pass


class User(Base):
    __tablename__ = "users"

    __table_args__ = (
        UniqueConstraint("email", name="uq_users_email"),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        primary_key=True,
        default=uuid.uuid4,
    )

    email: Mapped[str] = mapped_column(
        String(320),
        nullable=False,
    )

    name: Mapped[str] = mapped_column(
        String(80),
        nullable=False,
    )

    password_hash: Mapped[str] = mapped_column(
        Text,
        nullable=False,
    )

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False,
    )


class AuthSession(Base):
    __tablename__ = "auth_sessions"

    __table_args__ = (
        UniqueConstraint(
            "token_hash",
            name="uq_auth_sessions_token_hash",
        ),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        primary_key=True,
        default=uuid.uuid4,
    )

    user_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )

    token_hash: Mapped[str] = mapped_column(
        String(64),
        nullable=False,
    )

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False,
    )

    expires_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
    )

    revoked_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
    )

class PasswordResetToken(Base):
    __tablename__ = "password_reset_tokens"

    __table_args__ = (
        UniqueConstraint(
            "token_hash",
            name="uq_password_reset_tokens_token_hash",
        ),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        primary_key=True,
        default=uuid.uuid4,
    )

    user_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )

    token_hash: Mapped[str] = mapped_column(
        String(64),
        nullable=False,
    )

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False,
    )

    expires_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
    )

    used_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
    )


class DiaryEntry(Base):
    __tablename__ = "diary_entries"

    __table_args__ = (
        CheckConstraint(
            "grams > 0 AND grams <= 10000",
            name="ck_diary_entries_grams_range",
        ),
        CheckConstraint(
            "calories >= 0 AND calories <= 1000000",
            name="ck_diary_entries_calories_range",
        ),
        CheckConstraint(
            "protein >= 0 AND protein <= 10000",
            name="ck_diary_entries_protein_range",
        ),
        CheckConstraint(
            "fat >= 0 AND fat <= 10000",
            name="ck_diary_entries_fat_range",
        ),
        CheckConstraint(
            "carbs >= 0 AND carbs <= 10000",
            name="ck_diary_entries_carbs_range",
        ),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        primary_key=True,
        default=uuid.uuid4,
    )

    # Владелец будет назначаться сервером по проверенному токену.
    user_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )

    name: Mapped[str] = mapped_column(
        String(200),
        nullable=False,
    )

    grams: Mapped[float] = mapped_column(Float, nullable=False)
    calories: Mapped[float] = mapped_column(Float, nullable=False)
    protein: Mapped[float] = mapped_column(Float, nullable=False)
    fat: Mapped[float] = mapped_column(Float, nullable=False)
    carbs: Mapped[float] = mapped_column(Float, nullable=False)

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False,
    )


class UserProfile(Base):
    __tablename__ = "user_profiles"

    __table_args__ = (
        CheckConstraint(
            "age IS NULL OR (age >= 1 AND age <= 120)",
            name="ck_user_profiles_age_range",
        ),
        CheckConstraint(
            "weight_kg IS NULL OR (weight_kg > 0 AND weight_kg <= 500)",
            name="ck_user_profiles_weight_range",
        ),
        CheckConstraint(
            "height_cm IS NULL OR (height_cm >= 50 AND height_cm <= 300)",
            name="ck_user_profiles_height_range",
        ),
        CheckConstraint(
            "sex IS NULL OR sex IN ('female', 'male')",
            name="ck_user_profiles_sex",
        ),
        CheckConstraint(
            "goal IN ('lose', 'maintain', 'gain')",
            name="ck_user_profiles_goal",
        ),
        CheckConstraint(
            "activity_level IS NULL OR activity_level IN "
            "('inactive', 'low_active', 'active', 'very_active')",
            name="ck_user_profiles_activity_level",
        ),
        CheckConstraint(
            "activity_level_legacy IS NULL OR activity_level_legacy IN "
            "('low', 'moderate', 'high')",
            name="ck_user_profiles_activity_level_legacy",
        ),
    )

    # Первичный ключ одновременно определяет владельца:
    # у аккаунта может быть только один профиль питания.
    user_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        primary_key=True,
        nullable=False,
    )

    age: Mapped[int | None] = mapped_column(
        Integer,
        nullable=True,
    )

    weight_kg: Mapped[float | None] = mapped_column(
        Float,
        nullable=True,
    )

    height_cm: Mapped[float | None] = mapped_column(
        Float,
        nullable=True,
    )

    # Параметр для выбора опубликованного уравнения, не гендерная идентичность.
    sex: Mapped[str | None] = mapped_column(
        String(16),
        nullable=True,
    )

    goal: Mapped[str] = mapped_column(
        String(16),
        nullable=False,
        default="maintain",
        server_default="maintain",
    )

    activity_level: Mapped[str | None] = mapped_column(
        String(16),
        nullable=True,
    )

    # Прежний выбор сохраняется для обратимости миграции.
    # Не используется в EER и не принимается из API.
    activity_level_legacy: Mapped[str | None] = mapped_column(
        String(16),
        nullable=True,
    )

    allergies: Mapped[str] = mapped_column(
        String(500),
        nullable=False,
        default="",
        server_default="",
    )

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False,
    )

    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        onupdate=func.now(),
        nullable=False,
    )


class NutritionTarget(Base):
    __tablename__ = "nutrition_targets"
    __table_args__ = (
        CheckConstraint("calories_kcal >= 1000 AND calories_kcal <= 50000", name="ck_nutrition_targets_calories"),
        CheckConstraint("basis_maintenance_kcal > 0", name="ck_nutrition_targets_basis"),
        CheckConstraint("protein_percent >= 10 AND protein_percent <= 35", name="ck_nutrition_targets_protein"),
        CheckConstraint("fat_percent >= 20 AND fat_percent <= 35", name="ck_nutrition_targets_fat"),
        CheckConstraint("carbs_percent >= 45 AND carbs_percent <= 65", name="ck_nutrition_targets_carbs"),
        CheckConstraint("abs(protein_percent + fat_percent + carbs_percent - 100) <= 0.000001", name="ck_nutrition_targets_percent_sum"),
        CheckConstraint("mode IN ('calculated', 'manual')", name="ck_nutrition_targets_mode"),
    )

    user_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), primary_key=True,
    )
    calories_kcal: Mapped[int] = mapped_column(Integer, nullable=False)
    protein_percent: Mapped[float] = mapped_column(Float, nullable=False)
    fat_percent: Mapped[float] = mapped_column(Float, nullable=False)
    carbs_percent: Mapped[float] = mapped_column(Float, nullable=False)
    mode: Mapped[str] = mapped_column(String(16), nullable=False)
    basis_maintenance_kcal: Mapped[int] = mapped_column(Integer, nullable=False)
    profile_revision: Mapped[str] = mapped_column(String(64), nullable=False)
    formula_version: Mapped[str] = mapped_column(String(40), nullable=False)
    macro_policy_version: Mapped[str] = mapped_column(String(40), nullable=False)
    rules_version: Mapped[str] = mapped_column(String(40), nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now(), nullable=False,
    )


class DietaryRestrictions(Base):
    __tablename__ = "dietary_restrictions"
    __table_args__ = (
        CheckConstraint("allergies_status IN ('unknown', 'none_reported', 'specified')", name="ck_dietary_restrictions_allergies_status"),
        CheckConstraint("preferences_status IN ('unknown', 'none_reported', 'specified')", name="ck_dietary_restrictions_preferences_status"),
        CheckConstraint("version >= 1", name="ck_dietary_restrictions_version"),
    )

    user_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), primary_key=True,
    )
    allergies_status: Mapped[str] = mapped_column(String(16), nullable=False)
    allergy_codes: Mapped[list[str]] = mapped_column(JSON, nullable=False)
    custom_allergies: Mapped[list[str]] = mapped_column(JSON, nullable=False)
    preferences_status: Mapped[str] = mapped_column(String(16), nullable=False)
    preference_codes: Mapped[list[str]] = mapped_column(JSON, nullable=False)
    custom_preferences: Mapped[list[str]] = mapped_column(JSON, nullable=False)
    reviewed_legacy_note: Mapped[str] = mapped_column(String(500), nullable=False)
    version: Mapped[int] = mapped_column(Integer, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now(),
    )
