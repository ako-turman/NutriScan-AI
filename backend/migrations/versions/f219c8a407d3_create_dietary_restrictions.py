"""create dietary restrictions

Revision ID: f219c8a407d3
Revises: d803a7f201c9
"""
from alembic import op
import sqlalchemy as sa

revision = "f219c8a407d3"
down_revision = "d803a7f201c9"
branch_labels = None
depends_on = None


def upgrade():
    # Старое user_profiles.allergies сохраняется без изменений.
    # Отсутствие строки означает unknown, а не отсутствие аллергий.
    op.create_table(
        "dietary_restrictions",
        sa.Column("user_id", sa.Uuid(), nullable=False),
        sa.Column("allergies_status", sa.String(16), nullable=False),
        sa.Column("allergy_codes", sa.JSON(), nullable=False),
        sa.Column("custom_allergies", sa.JSON(), nullable=False),
        sa.Column("preferences_status", sa.String(16), nullable=False),
        sa.Column("preference_codes", sa.JSON(), nullable=False),
        sa.Column("custom_preferences", sa.JSON(), nullable=False),
        sa.Column("reviewed_legacy_note", sa.String(500), nullable=False),
        sa.Column("version", sa.Integer(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.CheckConstraint("allergies_status IN ('unknown', 'none_reported', 'specified')", name="ck_dietary_restrictions_allergies_status"),
        sa.CheckConstraint("preferences_status IN ('unknown', 'none_reported', 'specified')", name="ck_dietary_restrictions_preferences_status"),
        sa.CheckConstraint("version >= 1", name="ck_dietary_restrictions_version"),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("user_id"),
    )


def downgrade():
    op.drop_table("dietary_restrictions")
