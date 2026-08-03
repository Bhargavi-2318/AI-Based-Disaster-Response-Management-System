from pydantic import BaseModel
from datetime import datetime


class ZoneBase(BaseModel):
    disaster_id: int
    zone_name: str
    severity: str
    latitude: float
    longitude: float
    radius_km: float
    estimated_population: int | None = None


class ZoneCreate(ZoneBase):
    pass


class ZoneResponse(ZoneBase):
    id: int
    created_at: datetime

    model_config = {
        "from_attributes": True
    }