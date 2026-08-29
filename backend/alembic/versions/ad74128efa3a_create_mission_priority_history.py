"""create mission priority history

Revision ID: ad74128efa3a
Revises: 2b5d5b8d3f17
Create Date: 2026-08-22 18:23:54.186083

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = "ad74128efa3a"
down_revision: Union[str, Sequence[str], None] = "2b5d5b8d3f17"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "mission_priority_history",
        sa.Column(
            "id",
            sa.Integer(),
            primary_key=True,
            index=True,
        ),
        sa.Column(
            "mission_id",
            sa.Integer(),
            sa.ForeignKey(
                "missions.id",
                ondelete="CASCADE",
            ),
            nullable=False,
            index=True,
        ),
        sa.Column(
            "original_priority_level",
            sa.String(20),
            nullable=False,
        ),
        sa.Column(
            "original_priority_score",
            sa.Float(),
            nullable=False,
        ),
        sa.Column(
            "new_priority_level",
            sa.String(20),
            nullable=False,
        ),
        sa.Column(
            "new_priority_score",
            sa.Float(),
            nullable=False,
        ),
        sa.Column(
            "commander_name",
            sa.String(100),
            nullable=True,
        ),
        sa.Column(
            "override_reason",
            sa.String(500),
            nullable=True,
        ),
        sa.Column(
            "changed_at",
            sa.DateTime(),
            server_default=sa.func.now(),
            nullable=False,
        ),
    )


def downgrade() -> None:
    op.drop_table("mission_priority_history")