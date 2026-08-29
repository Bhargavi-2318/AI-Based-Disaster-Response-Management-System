"""
Module 2 - Vehicle / Transport Model

Stores physical transport vehicles available for dispatch.
This is separate from Module 1 resource allocations.
"""

from sqlalchemy import Column, Integer, String, Float, ForeignKey
from sqlalchemy.sql import func
from sqlalchemy import DateTime

from app.database import Base


class Vehicle(Base):
    __tablename__ = "vehicles"

    id = Column(
        Integer,
        primary_key=True,
        index=True,
    )

    vehicle_code = Column(
        String(50),
        nullable=False,
        unique=True,
        index=True,
    )

    vehicle_type = Column(
        String(100),
        nullable=False,
    )

    capacity_units = Column(
        Float,
        nullable=False,
        default=0,
    )

    available_quantity = Column(
        Integer,
        nullable=False,
        default=0,
    )

    status = Column(
        String(30),
        nullable=False,
        default="available",
    )

    depot_id = Column(
        Integer,
        ForeignKey("depots.id"),
        nullable=False,
        index=True,
    )

    created_at = Column(
        DateTime,
        server_default=func.now(),
        nullable=False,
    )

    updated_at = Column(
        DateTime,
        server_default=func.now(),
        onupdate=func.now(),
        nullable=False,
    )

    def __repr__(self):
        return (
            f"<Vehicle "
            f"id={self.id} "
            f"code={self.vehicle_code} "
            f"type={self.vehicle_type} "
            f"depot_id={self.depot_id}>"
        )