"""Create saved per-user nutrition targets.

Revision ID: d803a7f201c9
Revises: b18e7a4c9021
"""
from alembic import op
import sqlalchemy as sa

revision = "d803a7f201c9"
down_revision = "b18e7a4c9021"
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        "nutrition_targets",
        sa.Column("user_id", sa.Uuid(), nullable=False),
        sa.Column("calories_kcal", sa.Integer(), nullable=False),
        sa.Column("protein_percent", sa.Float(), nullable=False),
        sa.Column("fat_percent", sa.Float(), nullable=False),
        sa.Column("carbs_percent", sa.Float(), nullable=False),
        sa.Column("mode", sa.String(16), nullable=False),
        sa.Column("basis_maintenance_kcal", sa.Integer(), nullable=False),
        sa.Column("profile_revision", sa.String(64), nullable=False),
        sa.Column("formula_version", sa.String(40), nullable=False),
        sa.Column("macro_policy_version", sa.String(40), nullable=False),
        sa.Column("rules_version", sa.String(40), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.CheckConstraint("calories_kcal >= 1000 AND calories_kcal <= 50000", name="ck_nutrition_targets_calories"),
        sa.CheckConstraint("basis_maintenance_kcal > 0", name="ck_nutrition_targets_basis"),
        sa.CheckConstraint("protein_percent >= 10 AND protein_percent <= 35", name="ck_nutrition_targets_protein"),
        sa.CheckConstraint("fat_percent >= 20 AND fat_percent <= 35", name="ck_nutrition_targets_fat"),
        sa.CheckConstraint("carbs_percent >= 45 AND carbs_percent <= 65", name="ck_nutrition_targets_carbs"),
        sa.CheckConstraint("abs(protein_percent + fat_percent + carbs_percent - 100) <= 0.000001", name="ck_nutrition_targets_percent_sum"),
        sa.CheckConstraint("mode IN ('calculated', 'manual')", name="ck_nutrition_targets_mode"),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("user_id"),
    )


def downgrade():
    op.drop_table("nutrition_targets")
