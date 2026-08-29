"""create mission status history

Revision ID: 2b5d5b8d3f17
Revises: 20c330bf076c
Create Date: 2026-08-22 17:18:44.902618

"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "2b5d5b8d3f17"

down_revision: Union[
    str,
    Sequence[str],
    None,
] = "20c330bf076c"

branch_labels: Union[str, Sequence[str], None] = None

depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:

    op.create_table(
        "mission_status_history",

        sa.Column(
            "id",
            sa.Integer(),
            nullable=False,
        ),

        sa.Column(
            "mission_id",
            sa.Integer(),
            nullable=False,
        ),

        sa.Column(
            "status",
            sa.String(length=30),
            nullable=False,
        ),

        sa.Column(
            "changed_at",
            sa.DateTime(),
            server_default=sa.text("now()"),
            nullable=False,
        ),

        sa.ForeignKeyConstraint(
            ["mission_id"],
            ["missions.id"],
            ondelete="CASCADE",
        ),

        sa.PrimaryKeyConstraint("id"),
    )

    op.create_index(
        "ix_mission_status_history_id",
        "mission_status_history",
        ["id"],
        unique=False,
    )

    op.create_index(
        "ix_mission_status_history_mission_id",
        "mission_status_history",
        ["mission_id"],
        unique=False,
    )


def downgrade() -> None:

    op.drop_index(
        "ix_mission_status_history_mission_id",
        table_name="mission_status_history",
    )

    op.drop_index(
        "ix_mission_status_history_id",
        table_name="mission_status_history",
    )

    op.drop_table(
        "mission_status_history",
    )