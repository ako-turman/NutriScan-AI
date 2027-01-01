"""Add height, sex and EER activity categories to user profiles.

Revision ID: b18e7a4c9021
Revises: 66a15ae3152e

The old activity column is renamed, not overwritten. Its values do not
determine the new EER category. Users select that category explicitly.
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "b18e7a4c9021"
down_revision: Union[str, Sequence[str], None] = "66a15ae3152e"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.alter_column(
        "user_profiles",
        "activity_level",
        new_column_name="activity_level_legacy",
        existing_type=sa.String(length=16),
        existing_nullable=True,
    )
    # PostgreSQL updates the CHECK expression when the column is renamed.
    # Rename the constraint as well, freeing its name for the new column.
    op.execute(
        "ALTER TABLE user_profiles RENAME CONSTRAINT "
        "ck_user_profiles_activity_level TO ck_user_profiles_activity_level_legacy"
    )

    op.add_column(
        "user_profiles", sa.Column("height_cm", sa.Float(), nullable=True),
    )
    op.add_column(
        "user_profiles", sa.Column("sex", sa.String(length=16), nullable=True),
    )
    op.add_column(
        "user_profiles",
        sa.Column("activity_level", sa.String(length=16), nullable=True),
    )

    op.create_check_constraint(
        "ck_user_profiles_height_range",
        "user_profiles",
        "height_cm IS NULL OR (height_cm >= 50 AND height_cm <= 300)",
    )
    op.create_check_constraint(
        "ck_user_profiles_sex",
        "user_profiles",
        "sex IS NULL OR sex IN ('female', 'male')",
    )
    op.create_check_constraint(
        "ck_user_profiles_activity_level",
        "user_profiles",
        "activity_level IS NULL OR activity_level IN "
        "('inactive', 'low_active', 'active', 'very_active')",
    )


def downgrade() -> None:
    # Rolling back discards the NEW height, sex and EER activity values.
    # The previous activity values are restored unchanged.
    op.drop_constraint(
        "ck_user_profiles_activity_level", "user_profiles", type_="check",
    )
    op.drop_constraint(
        "ck_user_profiles_sex", "user_profiles", type_="check",
    )
    op.drop_constraint(
        "ck_user_profiles_height_range", "user_profiles", type_="check",
    )
    op.drop_column("user_profiles", "activity_level")
    op.drop_column("user_profiles", "sex")
    op.drop_column("user_profiles", "height_cm")

    op.alter_column(
        "user_profiles",
        "activity_level_legacy",
        new_column_name="activity_level",
        existing_type=sa.String(length=16),
        existing_nullable=True,
    )
    op.execute(
        "ALTER TABLE user_profiles RENAME CONSTRAINT "
        "ck_user_profiles_activity_level_legacy TO ck_user_profiles_activity_level"
    )
