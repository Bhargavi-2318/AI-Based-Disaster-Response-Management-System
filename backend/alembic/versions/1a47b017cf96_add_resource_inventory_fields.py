"""add resource inventory fields

Revision ID: 1a47b017cf96
Revises: b45e5f245aab
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "1a47b017cf96"
down_revision: Union[str, Sequence[str], None] = "b45e5f245aab"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column(
        "resources",
        sa.Column("category", sa.String(100), nullable=True),
    )

    op.add_column(
        "resources",
        sa.Column("unit", sa.String(50), nullable=True),
    )

    op.add_column(
        "resources",
        sa.Column("quantity_available", sa.Integer(), nullable=True),
    )

    op.add_column(
        "resources",
        sa.Column("quantity_total", sa.Integer(), nullable=True),
    )

    op.add_column(
        "resources",
        sa.Column("quantity_deployed", sa.Integer(), nullable=True),
    )

    op.add_column(
        "resources",
        sa.Column("critical_threshold", sa.Float(), nullable=True),
    )

    op.execute(
        """
        UPDATE resources
        SET
            category = LOWER(resource_type),
            unit = 'units',
            quantity_available = quantity,
            quantity_total = quantity,
            quantity_deployed = 0,
            critical_threshold = 0.20
        """
    )

    op.alter_column(
        "resources",
        "category",
        existing_type=sa.String(100),
        nullable=False,
    )

    op.alter_column(
        "resources",
        "unit",
        existing_type=sa.String(50),
        nullable=False,
    )

    op.alter_column(
        "resources",
        "quantity_available",
        existing_type=sa.Integer(),
        nullable=False,
    )

    op.alter_column(
        "resources",
        "quantity_total",
        existing_type=sa.Integer(),
        nullable=False,
    )

    op.alter_column(
        "resources",
        "quantity_deployed",
        existing_type=sa.Integer(),
        nullable=False,
    )

    op.alter_column(
        "resources",
        "critical_threshold",
        existing_type=sa.Float(),
        nullable=False,
    )


def downgrade() -> None:
    op.drop_column("resources", "critical_threshold")
    op.drop_column("resources", "quantity_deployed")
    op.drop_column("resources", "quantity_total")
    op.drop_column("resources", "quantity_available")
    op.drop_column("resources", "unit")
    op.drop_column("resources", "category")