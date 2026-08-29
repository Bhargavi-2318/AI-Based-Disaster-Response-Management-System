from datetime import datetime
from typing import Optional

from pydantic import BaseModel, ConfigDict


class ZoneBase(BaseModel):
    name: str
    state: str
    district: Optional[str] = None

    latitude: float
    longitude: float
    area_sq_km: float = 0.0

    disaster_type: str
    severity: str
    severity_score: float = 0.0

    population_affected: int = 0
    population_total: int = 0

    vulnerability_index: float = 0.0

    source: str = "manual"
    source_event_id: Optional[str] = None
    description: Optional[str] = None

    is_active: int = 1
    event_start: Optional[datetime] = None


class ZoneCreate(ZoneBase):
    pass


class ZoneUpdate(BaseModel):
    severity: Optional[str] = None
    severity_score: Optional[float] = None
    vulnerability_index: Optional[float] = None
    population_affected: Optional[int] = None
    population_total: Optional[int] = None
    is_active: Optional[int] = None
    description: Optional[str] = None


class ZoneResponse(ZoneBase):
    id: int
    created_at: datetime
    updated_at: datetime

    # Derived response-risk information.
    # These fields are calculated at runtime and are NOT
    # stored back into the disaster_zones table.
    effective_severity: Optional[str] = None
    effective_risk_score: Optional[int] = None
    fulfillment_percent: Optional[int] = None
    unmet_demand: Optional[dict] = None
    response_recalculated: bool = False

    model_config = ConfigDict(from_attributes=True)