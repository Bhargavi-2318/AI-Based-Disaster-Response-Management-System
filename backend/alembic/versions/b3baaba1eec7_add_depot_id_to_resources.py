"""add depot_id to resources

Revision ID: b3baaba1eec7
Revises: 1a47b017cf96
Create Date: 2026-08-08 15:58:41.695090

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = 'b3baaba1eec7'
down_revision: Union[str, Sequence[str], None] = '1a47b017cf96'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

def upgrade() -> None:
    op.add_column(
        "resources",
        sa.Column(
            "depot_id",
            sa.Integer(),
            nullable=True,
        ),
    )

    op.create_foreign_key(
        "fk_resources_depot_id",
        "resources",
        "depots",
        ["depot_id"],
        ["id"],
    )


def downgrade() -> None:
    op.drop_constraint(
        "fk_resources_depot_id",
        "resources",
        type_="foreignkey",
    )

    op.drop_column(
        "resources",
        "depot_id",
    )
