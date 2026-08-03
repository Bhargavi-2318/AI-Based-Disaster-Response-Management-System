"""add magnitude column

Revision ID: 359c7c76b36f
Revises: 1779f1b6baa2
Create Date: 2026-07-26 09:54:33.979879
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

# revision identifiers, used by Alembic.
revision: str = "359c7c76b36f"
down_revision: Union[str, Sequence[str], None] = "1779f1b6baa2"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Upgrade schema."""
    op.add_column(
        "disasters",
        sa.Column("magnitude", sa.Float(), nullable=True),
    )


def downgrade() -> None:
    """Downgrade schema."""
    op.drop_column("disasters", "magnitude")