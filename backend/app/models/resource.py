"""
Resource Database Model
Stores disaster response resources.
"""

from sqlalchemy import Column, Integer, String, Float, DateTime, ForeignKey
from sqlalchemy.sql import func

from app.database import Base


class Resource(Base):
    __tablename__ = "resources"

    id = Column(Integer, primary_key=True, index=True)

    # Resource information
    name = Column(String(200), nullable=False)
    category = Column(String(100), nullable=False)
    unit = Column(String(50), nullable=False)

    # Quantity tracking
    quantity_available = Column(Integer, nullable=False, default=0)
    quantity_total = Column(Integer, nullable=False, default=0)
    quantity_deployed = Column(Integer, nullable=False, default=0)

    # Alert threshold
    critical_threshold = Column(Float, nullable=False, default=0.20)

    # Depot
    depot_id = Column(
        Integer,
        ForeignKey("depots.id"),
        nullable=True,
    )

    # Existing project fields
    resource_type = Column(String(100), nullable=True)
    quantity = Column(Integer, nullable=True)

    latitude = Column(Float, nullable=True)
    longitude = Column(Float, nullable=True)

    status = Column(String(50), default="Available")

    created_at = Column(
        DateTime(timezone=True),
        server_default=func.now(),
    )

    def __repr__(self):
        return f"<Resource id={self.id} name={self.name}>"