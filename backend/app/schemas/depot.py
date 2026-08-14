from pydantic import BaseModel, ConfigDict
from typing import Optional
from datetime import datetime


class DepotBase(BaseModel):
    name: str
    city: str
    state: str
    latitude: float
    longitude: float
    capacity_units: int = 100000
    is_active: int = 1
    contact_name: Optional[str] = None
    contact_phone: Optional[str] = None


class DepotCreate(DepotBase):
    pass


class DepotUpdate(BaseModel):
    name: Optional[str] = None
    city: Optional[str] = None
    state: Optional[str] = None
    latitude: Optional[float] = None
    longitude: Optional[float] = None
    capacity_units: Optional[int] = None
    is_active: Optional[int] = None
    contact_name: Optional[str] = None
    contact_phone: Optional[str] = None


class DepotResponse(DepotBase):
    id: int
    created_at: datetime
    updated_at: datetime

    model_config = ConfigDict(from_attributes=True)