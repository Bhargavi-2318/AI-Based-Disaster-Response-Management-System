"""create mission tables

Revision ID: 4f362795794f
Revises: c041e0b05c5d
Create Date: 2026-08-22

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "4f362795794f"
down_revision: Union[str, Sequence[str], None] = "c041e0b05c5d"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "missions",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("mission_code", sa.String(length=50), nullable=False),
        sa.Column("zone_id", sa.Integer(), nullable=False),
        sa.Column("team_id", sa.Integer(), nullable=True),
        sa.Column("priority_level", sa.String(length=20), nullable=False),
        sa.Column("priority_score", sa.Float(), nullable=False),
        sa.Column("priority_override", sa.Boolean(), nullable=False),
        sa.Column("status", sa.String(length=30), nullable=False),
        sa.Column("selected_depot_id", sa.Integer(), nullable=True),
        sa.Column("route_distance_km", sa.Float(), nullable=True),
        sa.Column("route_duration_minutes", sa.Float(), nullable=True),
        sa.Column(
            "created_at",
            sa.DateTime(),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.Column("started_at", sa.DateTime(), nullable=True),
        sa.Column("completed_at", sa.DateTime(), nullable=True),
        sa.Column(
            "updated_at",
            sa.DateTime(),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.ForeignKeyConstraint(
            ["zone_id"],
            ["disaster_zones.id"],
        ),
        sa.ForeignKeyConstraint(
            ["team_id"],
            ["field_teams.id"],
        ),
        sa.ForeignKeyConstraint(
            ["selected_depot_id"],
            ["depots.id"],
        ),
        sa.PrimaryKeyConstraint("id"),
    )

    op.create_index(
        "ix_missions_id",
        "missions",
        ["id"],
        unique=False,
    )
    op.create_index(
        "ix_missions_mission_code",
        "missions",
        ["mission_code"],
        unique=True,
    )
    op.create_index(
        "ix_missions_zone_id",
        "missions",
        ["zone_id"],
        unique=False,
    )
    op.create_index(
        "ix_missions_team_id",
        "missions",
        ["team_id"],
        unique=False,
    )
    op.create_index(
        "ix_missions_selected_depot_id",
        "missions",
        ["selected_depot_id"],
        unique=False,
    )

    op.create_table(
        "mission_allocations",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("mission_id", sa.Integer(), nullable=False),
        sa.Column("allocation_id", sa.Integer(), nullable=False),
        sa.ForeignKeyConstraint(
            ["mission_id"],
            ["missions.id"],
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["allocation_id"],
            ["allocations.id"],
        ),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint(
            "mission_id",
            "allocation_id",
            name="uq_mission_allocation",
        ),
    )

    op.create_index(
        "ix_mission_allocations_id",
        "mission_allocations",
        ["id"],
        unique=False,
    )
    op.create_index(
        "ix_mission_allocations_mission_id",
        "mission_allocations",
        ["mission_id"],
        unique=False,
    )
    op.create_index(
        "ix_mission_allocations_allocation_id",
        "mission_allocations",
        ["allocation_id"],
        unique=False,
    )

    op.create_table(
        "mission_vehicles",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("mission_id", sa.Integer(), nullable=False),
        sa.Column("vehicle_id", sa.Integer(), nullable=False),
        sa.Column("quantity", sa.Integer(), nullable=False),
        sa.ForeignKeyConstraint(
            ["mission_id"],
            ["missions.id"],
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["vehicle_id"],
            ["vehicles.id"],
        ),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint(
            "mission_id",
            "vehicle_id",
            name="uq_mission_vehicle",
        ),
    )

    op.create_index(
        "ix_mission_vehicles_id",
        "mission_vehicles",
        ["id"],
        unique=False,
    )
    op.create_index(
        "ix_mission_vehicles_mission_id",
        "mission_vehicles",
        ["mission_id"],
        unique=False,
    )
    op.create_index(
        "ix_mission_vehicles_vehicle_id",
        "mission_vehicles",
        ["vehicle_id"],
        unique=False,
    )


def downgrade() -> None:
    op.drop_index(
        "ix_mission_vehicles_vehicle_id",
        table_name="mission_vehicles",
    )
    op.drop_index(
        "ix_mission_vehicles_mission_id",
        table_name="mission_vehicles",
    )
    op.drop_index(
        "ix_mission_vehicles_id",
        table_name="mission_vehicles",
    )
    op.drop_table("mission_vehicles")

    op.drop_index(
        "ix_mission_allocations_allocation_id",
        table_name="mission_allocations",
    )
    op.drop_index(
        "ix_mission_allocations_mission_id",
        table_name="mission_allocations",
    )
    op.drop_index(
        "ix_mission_allocations_id",
        table_name="mission_allocations",
    )
    op.drop_table("mission_allocations")

    op.drop_index(
        "ix_missions_selected_depot_id",
        table_name="missions",
    )
    op.drop_index(
        "ix_missions_team_id",
        table_name="missions",
    )
    op.drop_index(
        "ix_missions_zone_id",
        table_name="missions",
    )
    op.drop_index(
        "ix_missions_mission_code",
        table_name="missions",
    )
    op.drop_index(
        "ix_missions_id",
        table_name="missions",
    )
    op.drop_table("missions")
