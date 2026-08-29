from sqlalchemy import Column, Integer, ForeignKey, String, DateTime
from sqlalchemy.sql import func

from app.database import Base


class Allocation(Base):
    __tablename__ = "allocations"

    id = Column(
        Integer,
        primary_key=True,
        index=True,
    )

    disaster_id = Column(
        Integer,
        ForeignKey("disasters.id"),
        nullable=False,
    )

    zone_id = Column(
        Integer,
        ForeignKey("disaster_zones.id"),
        nullable=True,
        index=True,
    )

    resource_id = Column(
        Integer,
        ForeignKey("resources.id"),
        nullable=False,
    )

    allocated_quantity = Column(
        Integer,
        nullable=False,
    )

    status = Column(
        String,
        default="Allocated",
    )

    allocated_at = Column(
        DateTime(timezone=True),
        server_default=func.now(),
    )