from sqlalchemy import Column, Integer, String, Float, DateTime
from sqlalchemy.sql import func

from app.database import Base


class Disaster(Base):
    __tablename__ = "disasters"

    id = Column(Integer, primary_key=True, index=True)
    disaster_type = Column(String, nullable=False)
    latitude = Column(Float, nullable=False)
    longitude = Column(Float, nullable=False)
    severity = Column(String, nullable=False)
    magnitude = Column(Float, nullable=True)

    affected_population = Column(Float, nullable=True)

    status = Column(String, default="Active")
    created_at = Column(DateTime(timezone=True), server_default=func.now())


class Resource(Base):
    __tablename__ = "resources"

    id = Column(Integer, primary_key=True, index=True)

    resource_type = Column(String, nullable=False)

    name = Column(String, nullable=False)

    quantity = Column(Integer, nullable=False)

    latitude = Column(Float, nullable=False)

    longitude = Column(Float, nullable=False)

    status = Column(String, default="Available")

    created_at = Column(
        DateTime(timezone=True),
        server_default=func.now()
    )


class Zone(Base):
    __tablename__ = "zones"

    id = Column(Integer, primary_key=True, index=True)

    disaster_id = Column(Integer, nullable=False)

    zone_name = Column(String, nullable=False)

    severity = Column(String, nullable=False)

    latitude = Column(Float, nullable=False)

    longitude = Column(Float, nullable=False)

    radius_km = Column(Float, nullable=False)

    estimated_population = Column(Integer, nullable=True)

    created_at = Column(
        DateTime(timezone=True),
        server_default=func.now()
    )