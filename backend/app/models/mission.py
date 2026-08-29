from sqlalchemy import (
    Column,
    Integer,
    String,
    Float,
    Boolean,
    DateTime,
    ForeignKey,
    UniqueConstraint,
)
from sqlalchemy.sql import func

from app.database import Base


class Mission(Base):
    __tablename__ = "missions"

    id = Column(
        Integer,
        primary_key=True,
        index=True,
    )

    mission_code = Column(
        String(50),
        nullable=False,
        unique=True,
        index=True,
    )

    zone_id = Column(
        Integer,
        ForeignKey("disaster_zones.id"),
        nullable=False,
        index=True,
    )

    team_id = Column(
        Integer,
        ForeignKey("field_teams.id"),
        nullable=True,
        index=True,
    )

    priority_level = Column(
        String(20),
        nullable=False,
        default="medium",
    )

    priority_score = Column(
        Float,
        nullable=False,
        default=0.0,
    )

    ai_priority_level = Column(
        String(20),
        nullable=True,
    )

    ai_priority_score = Column(
        Float,
        nullable=True,
    )

    priority_override = Column(
        Boolean,
        nullable=False,
        default=False,
    )

    status = Column(
        String(30),
        nullable=False,
        default="planned",
    )

    selected_depot_id = Column(
        Integer,
        ForeignKey("depots.id"),
        nullable=True,
        index=True,
    )

    route_distance_km = Column(
        Float,
        nullable=True,
    )

    route_duration_minutes = Column(
        Float,
        nullable=True,
    )

    created_at = Column(
        DateTime,
        server_default=func.now(),
        nullable=False,
    )

    started_at = Column(
        DateTime,
        nullable=True,
    )

    completed_at = Column(
        DateTime,
        nullable=True,
    )

    updated_at = Column(
        DateTime,
        server_default=func.now(),
        onupdate=func.now(),
        nullable=False,
    )


class MissionAllocation(Base):
    __tablename__ = "mission_allocations"

    id = Column(
        Integer,
        primary_key=True,
        index=True,
    )

    mission_id = Column(
        Integer,
        ForeignKey(
            "missions.id",
            ondelete="CASCADE",
        ),
        nullable=False,
        index=True,
    )

    allocation_id = Column(
        Integer,
        ForeignKey("allocations.id"),
        nullable=False,
        index=True,
    )

    __table_args__ = (
        UniqueConstraint(
            "mission_id",
            "allocation_id",
            name="uq_mission_allocation",
        ),
    )


class MissionVehicle(Base):
    __tablename__ = "mission_vehicles"

    id = Column(
        Integer,
        primary_key=True,
        index=True,
    )

    mission_id = Column(
        Integer,
        ForeignKey(
            "missions.id",
            ondelete="CASCADE",
        ),
        nullable=False,
        index=True,
    )

    vehicle_id = Column(
        Integer,
        ForeignKey("vehicles.id"),
        nullable=False,
        index=True,
    )

    quantity = Column(
        Integer,
        nullable=False,
        default=0,
    )

    __table_args__ = (
        UniqueConstraint(
            "mission_id",
            "vehicle_id",
            name="uq_mission_vehicle",
        ),
    )


class MissionStatusHistory(Base):
    __tablename__ = "mission_status_history"

    id = Column(
        Integer,
        primary_key=True,
        index=True,
    )

    mission_id = Column(
        Integer,
        ForeignKey(
            "missions.id",
            ondelete="CASCADE",
        ),
        nullable=False,
        index=True,
    )

    status = Column(
        String(30),
        nullable=False,
    )

    changed_at = Column(
        DateTime,
        server_default=func.now(),
        nullable=False,
    )
class MissionPriorityHistory(Base):
    __tablename__ = "mission_priority_history"

    id = Column(
        Integer,
        primary_key=True,
        index=True,
    )

    mission_id = Column(
        Integer,
        ForeignKey(
            "missions.id",
            ondelete="CASCADE",
        ),
        nullable=False,
        index=True,
    )

    original_priority_level = Column(
        String(20),
        nullable=False,
    )

    original_priority_score = Column(
        Float,
        nullable=False,
    )

    new_priority_level = Column(
        String(20),
        nullable=False,
    )

    new_priority_score = Column(
        Float,
        nullable=False,
    )

    commander_name = Column(
        String(100),
        nullable=True,
    )

    override_reason = Column(
        String(500),
        nullable=True,
    )

    changed_at = Column(
        DateTime,
        server_default=func.now(),
        nullable=False,
    )