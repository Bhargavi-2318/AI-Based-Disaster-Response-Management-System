"""add zone_id to allocations

Revision ID: add_zone_id_allocations
Revises: c114c0c3550e
Create Date: 2026-08-20
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = "add_zone_id_allocations"

down_revision: Union[
    str,
    Sequence[str],
    None
] = "c114c0c3550e"

branch_labels: Union[
    str,
    Sequence[str],
    None
] = None

depends_on: Union[
    str,
    Sequence[str],
    None
] = None


def upgrade() -> None:
    """Add zone_id to allocations."""

    op.add_column(
        "allocations",
        sa.Column(
            "zone_id",
            sa.Integer(),
            nullable=True,
        ),
    )

    op.create_foreign_key(
        "fk_allocations_zone_id",
        "allocations",
        "disaster_zones",
        ["zone_id"],
        ["id"],
    )

    op.create_index(
        "ix_allocations_zone_id",
        "allocations",
        ["zone_id"],
        unique=False,
    )


def downgrade() -> None:
    """Remove zone_id from allocations."""

    op.drop_index(
        "ix_allocations_zone_id",
        table_name="allocations",
    )

    op.drop_constraint(
        "fk_allocations_zone_id",
        "allocations",
        type_="foreignkey",
    )

    op.drop_column(
        "allocations",
        "zone_id",
    )