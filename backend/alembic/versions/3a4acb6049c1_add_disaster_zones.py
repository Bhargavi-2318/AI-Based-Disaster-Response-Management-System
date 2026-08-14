"""add disaster zones

Revision ID: 3a4acb6049c1
Revises: f813abf73a8c
Create Date: 2026-08-04 10:55:00.825819
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = "3a4acb6049c1"
down_revision: Union[str, Sequence[str], None] = "f813abf73a8c"
branch_labels = None
depends_on = None


def upgrade() -> None:

    op.create_table(
        "disaster_zones",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("name", sa.String(200), nullable=False),
        sa.Column("state", sa.String(100), nullable=False),
        sa.Column("district", sa.String(100)),
        sa.Column("latitude", sa.Float(), nullable=False),
        sa.Column("longitude", sa.Float(), nullable=False),
        sa.Column("area_sq_km", sa.Float(), default=0.0),
        sa.Column("disaster_type", sa.String(50)),
        sa.Column("severity", sa.String(20)),
        sa.Column("severity_score", sa.Float(), default=0.0),
        sa.Column("population_affected", sa.Integer(), default=0),
        sa.Column("population_total", sa.Integer(), default=0),
        sa.Column("vulnerability_index", sa.Float(), default=0.0),
        sa.Column("source", sa.String(100)),
        sa.Column("source_event_id", sa.String(200)),
        sa.Column("description", sa.Text()),
        sa.Column("is_active", sa.Integer(), default=1),
        sa.Column("event_start", sa.DateTime()),
        sa.Column("created_at", sa.DateTime(), server_default=sa.text("now()")),
        sa.Column("updated_at", sa.DateTime(), server_default=sa.text("now()")),
    )

    op.create_index(
        "ix_disaster_zones_id",
        "disaster_zones",
        ["id"],
    )

    op.create_table(
        "disaster_events",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("source", sa.String(50), nullable=False),
        sa.Column("event_id", sa.String(200)),
        sa.Column("title", sa.String(500)),
        sa.Column("disaster_type", sa.String(50)),
        sa.Column("latitude", sa.Float()),
        sa.Column("longitude", sa.Float()),
        sa.Column("country", sa.String(100)),
        sa.Column("region", sa.String(200)),
        sa.Column("magnitude", sa.Float()),
        sa.Column("alert_level", sa.String(20)),
        sa.Column("raw_data", sa.Text()),
        sa.Column("fetched_at", sa.DateTime(), server_default=sa.text("now()")),
        sa.Column("event_date", sa.DateTime()),
        sa.Column("zone_id", sa.Integer(), sa.ForeignKey("disaster_zones.id")),
    )

    op.create_index(
        "ix_disaster_events_id",
        "disaster_events",
        ["id"],
    )

    op.create_table(
        "field_teams",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("team_code", sa.String(20), nullable=False, unique=True),
        sa.Column("team_name", sa.String(200), nullable=False),
        sa.Column("members", sa.Integer()),
        sa.Column("zone_id", sa.Integer(), sa.ForeignKey("disaster_zones.id")),
        sa.Column("status", sa.String(30)),
        sa.Column("current_lat", sa.Float()),
        sa.Column("current_lon", sa.Float()),
        sa.Column("location_txt", sa.String(200)),
        sa.Column("lead_name", sa.String(200)),
        sa.Column("lead_phone", sa.String(20)),
        sa.Column("created_at", sa.DateTime(), server_default=sa.text("now()")),
        sa.Column("updated_at", sa.DateTime(), server_default=sa.text("now()")),
    )

    op.create_index(
        "ix_field_teams_id",
        "field_teams",
        ["id"],
    )


def downgrade() -> None:

    op.drop_index("ix_field_teams_id", table_name="field_teams")
    op.drop_table("field_teams")

    op.drop_index("ix_disaster_events_id", table_name="disaster_events")
    op.drop_table("disaster_events")

    op.drop_index("ix_disaster_zones_id", table_name="disaster_zones")
    op.drop_table("disaster_zones")