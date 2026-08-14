"""create depots table

Revision ID: b45e5f245aab
Revises: 7c47bad5ac6b
Create Date: 2026-08-05 23:18:06.685658
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers
revision: str = "b45e5f245aab"
down_revision: Union[str, Sequence[str], None] = "7c47bad5ac6b"
branch_labels = None
depends_on = None


def upgrade() -> None:

    op.create_table(
        "depots",

        sa.Column("id", sa.Integer(), primary_key=True),

        sa.Column("name", sa.String(200), nullable=False),
        sa.Column("city", sa.String(100), nullable=False),
        sa.Column("state", sa.String(100), nullable=False),

        sa.Column("latitude", sa.Float(), nullable=False),
        sa.Column("longitude", sa.Float(), nullable=False),

        sa.Column("capacity_units", sa.Integer(), server_default="100000"),
        sa.Column("is_active", sa.Integer(), server_default="1"),

        sa.Column("contact_name", sa.String(200)),
        sa.Column("contact_phone", sa.String(20)),

        sa.Column(
            "created_at",
            sa.DateTime(),
            server_default=sa.text("CURRENT_TIMESTAMP"),
        ),

        sa.Column(
            "updated_at",
            sa.DateTime(),
            server_default=sa.text("CURRENT_TIMESTAMP"),
        ),
    )

    op.create_index("ix_depots_id", "depots", ["id"])


def downgrade() -> None:

    op.drop_index("ix_depots_id", table_name="depots")
    op.drop_table("depots")