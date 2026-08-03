"""add affected population

Revision ID: 42f4394e5353
Revises: 359c7c76b36f
Create Date: 2026-07-26 18:08:02.689701

"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = "42f4394e5353"
down_revision: Union[str, Sequence[str], None] = "359c7c76b36f"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Upgrade schema."""

    op.add_column(
        "disasters",
        sa.Column("affected_population", sa.Float(), nullable=True)
    )


def downgrade() -> None:
    """Downgrade schema."""

    op.drop_column("disasters", "affected_population")