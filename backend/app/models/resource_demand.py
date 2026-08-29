from sqlalchemy import Column, Integer, Float, DateTime, ForeignKey
from sqlalchemy.sql import func

from app.database import Base


class ResourceDemand(Base):
    __tablename__ = "resource_demands"

    id = Column(Integer, primary_key=True, index=True)

    zone_id = Column(
        Integer,
        ForeignKey("disaster_zones.id"),
        nullable=False,
        index=True,
    )

    food_packets = Column(Integer, default=0, nullable=False)
    water_liters = Column(Integer, default=0, nullable=False)
    medical_kits = Column(Integer, default=0, nullable=False)
    shelter_capacity = Column(Integer, default=0, nullable=False)
    rescue_vehicles = Column(Integer, default=0, nullable=False)
    personnel_needed = Column(Integer, default=0, nullable=False)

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
            f"<ResourceDemand zone_id={self.zone_id} "
            f"food={self.food_packets} "
            f"water={self.water_liters}>"
        )