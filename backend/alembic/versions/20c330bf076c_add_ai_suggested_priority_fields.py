"""add ai suggested priority fields

Revision ID: 20c330bf076c
Revises: 4f362795794f
Create Date: 2026-08-22

"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "20c330bf076c"

down_revision: Union[
    str,
    Sequence[str],
    None,
] = "4f362795794f"

branch_labels: Union[str, Sequence[str], None] = None

depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:

    op.add_column(
        "missions",
        sa.Column(
            "ai_priority_level",
            sa.String(length=20),
            nullable=True,
        ),
    )

    op.add_column(
        "missions",
        sa.Column(
            "ai_priority_score",
            sa.Float(),
            nullable=True,
        ),
    )


def downgrade() -> None:

    op.drop_column(
        "missions",
        "ai_priority_score",
    )

    op.drop_column(
        "missions",
        "ai_priority_level",
    )