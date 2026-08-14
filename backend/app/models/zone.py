"""
DisasterZone Database Model
Represents a geographic disaster-affected zone with severity classification
"""

import enum

from sqlalchemy import Column, Integer, String, Float, DateTime, Text
from sqlalchemy.sql import func

from app.database import Base


class SeverityLevel(str, enum.Enum):
    CRITICAL = "critical"
    HIGH = "high"
    MEDIUM = "medium"
    LOW = "low"


class DisasterType(str, enum.Enum):
    FLOOD = "flood"
    EARTHQUAKE = "earthquake"
    CYCLONE = "cyclone"
    LANDSLIDE = "landslide"
    DROUGHT = "drought"
    OTHER = "other"


class DisasterZone(Base):
    __tablename__ = "disaster_zones"

    id = Column(Integer, primary_key=True, index=True)

    name = Column(String(200), nullable=False)
    state = Column(String(100), nullable=False)
    district = Column(String(100), nullable=True)

    # Geospatial
    latitude = Column(Float, nullable=False)
    longitude = Column(Float, nullable=False)
    area_sq_km = Column(Float, default=0.0)

    # Disaster information
    disaster_type = Column(String(50), default=DisasterType.FLOOD)
    severity = Column(String(20), default=SeverityLevel.MEDIUM)
    severity_score = Column(Float, default=0.0)

    # Population
    population_affected = Column(Integer, default=0)
    population_total = Column(Integer, default=0)

    # Vulnerability
    vulnerability_index = Column(Float, default=0.0)

    # Source information
    source = Column(String(100), default="manual")
    source_event_id = Column(String(200), nullable=True)
    description = Column(Text, nullable=True)

    # Status
    is_active = Column(Integer, default=1)

    # Timestamps
    event_start = Column(DateTime, nullable=True)
    created_at = Column(
        DateTime,
        server_default=func.now(),
    )
    updated_at = Column(
        DateTime,
        server_default=func.now(),
        onupdate=func.now(),
    )

    def __repr__(self):
        return (
            f"<DisasterZone id={self.id} "
            f"name={self.name} "
            f"severity={self.severity}>"
        )