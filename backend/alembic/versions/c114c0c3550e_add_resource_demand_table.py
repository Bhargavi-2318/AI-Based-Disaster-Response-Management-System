"""add resource demand table

Revision ID: c114c0c3550e
Revises: b3baaba1eec7
Create Date: 2026-08-19 17:48:01.705450

"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = "c114c0c3550e"
down_revision: Union[str, Sequence[str], None] = "b3baaba1eec7"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Create the resource_demands table."""

    op.create_table(
        "resource_demands",

        sa.Column(
            "id",
            sa.Integer(),
            nullable=False,
        ),

        sa.Column(
            "zone_id",
            sa.Integer(),
            nullable=False,
        ),

        sa.Column(
            "food_packets",
            sa.Integer(),
            nullable=False,
            server_default=sa.text("0"),
        ),

        sa.Column(
            "water_liters",
            sa.Integer(),
            nullable=False,
            server_default=sa.text("0"),
        ),

        sa.Column(
            "medical_kits",
            sa.Integer(),
            nullable=False,
            server_default=sa.text("0"),
        ),

        sa.Column(
            "shelter_capacity",
            sa.Integer(),
            nullable=False,
            server_default=sa.text("0"),
        ),

        sa.Column(
            "rescue_vehicles",
            sa.Integer(),
            nullable=False,
            server_default=sa.text("0"),
        ),

        sa.Column(
            "personnel_needed",
            sa.Integer(),
            nullable=False,
            server_default=sa.text("0"),
        ),

        sa.Column(
            "created_at",
            sa.DateTime(),
            nullable=False,
            server_default=sa.text("now()"),
        ),

        sa.Column(
            "updated_at",
            sa.DateTime(),
            nullable=False,
            server_default=sa.text("now()"),
        ),

        sa.ForeignKeyConstraint(
            ["zone_id"],
            ["disaster_zones.id"],
        ),

        sa.PrimaryKeyConstraint("id"),
    )

    op.create_index(
        "ix_resource_demands_id",
        "resource_demands",
        ["id"],
        unique=False,
    )

    op.create_index(
        "ix_resource_demands_zone_id",
        "resource_demands",
        ["zone_id"],
        unique=False,
    )


def downgrade() -> None:
    """Remove the resource_demands table."""

    op.drop_index(
        "ix_resource_demands_zone_id",
        table_name="resource_demands",
    )

    op.drop_index(
        "ix_resource_demands_id",
        table_name="resource_demands",
    )

    op.drop_table("resource_demands")