"""create vehicles table

Revision ID: c041e0b05c5d
Revises: add_zone_id_allocations
Create Date: 2026-08-21 21:30:08.773123

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = "c041e0b05c5d"
down_revision: Union[str, Sequence[str], None] = "add_zone_id_allocations"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "vehicles",

        sa.Column(
            "id",
            sa.Integer(),
            primary_key=True,
            nullable=False,
        ),

        sa.Column(
            "vehicle_code",
            sa.String(length=50),
            nullable=False,
        ),

        sa.Column(
            "vehicle_type",
            sa.String(length=100),
            nullable=False,
        ),

        sa.Column(
            "capacity_units",
            sa.Float(),
            nullable=False,
            server_default="0",
        ),

        sa.Column(
            "available_quantity",
            sa.Integer(),
            nullable=False,
            server_default="0",
        ),

        sa.Column(
            "status",
            sa.String(length=30),
            nullable=False,
            server_default="available",
        ),

        sa.Column(
            "depot_id",
            sa.Integer(),
            nullable=False,
        ),

        sa.Column(
            "created_at",
            sa.DateTime(),
            server_default=sa.func.now(),
            nullable=False,
        ),

        sa.Column(
            "updated_at",
            sa.DateTime(),
            server_default=sa.func.now(),
            nullable=False,
        ),

        sa.ForeignKeyConstraint(
            ["depot_id"],
            ["depots.id"],
            name="fk_vehicles_depot_id",
        ),

        sa.UniqueConstraint(
            "vehicle_code",
            name="uq_vehicles_vehicle_code",
        ),
    )

    op.create_index(
        "ix_vehicles_id",
        "vehicles",
        ["id"],
        unique=False,
    )

    op.create_index(
        "ix_vehicles_vehicle_code",
        "vehicles",
        ["vehicle_code"],
        unique=False,
    )

    op.create_index(
        "ix_vehicles_depot_id",
        "vehicles",
        ["depot_id"],
        unique=False,
    )


def downgrade() -> None:
    op.drop_index(
        "ix_vehicles_depot_id",
        table_name="vehicles",
    )

    op.drop_index(
        "ix_vehicles_vehicle_code",
        table_name="vehicles",
    )

    op.drop_index(
        "ix_vehicles_id",
        table_name="vehicles",
    )

    op.drop_constraint(
        "fk_vehicles_depot_id",
        "vehicles",
        type_="foreignkey",
    )

    op.drop_table("vehicles")