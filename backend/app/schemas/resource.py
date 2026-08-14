from typing import Optional

from pydantic import BaseModel, ConfigDict


class ResourceCreate(BaseModel):
    name: str
    category: str
    unit: str

    quantity_available: int
    quantity_total: int
    quantity_deployed: int = 0

    critical_threshold: float = 0.20

    depot_id: Optional[int] = None

    resource_type: Optional[str] = None
    quantity: Optional[int] = None
    latitude: Optional[float] = None
    longitude: Optional[float] = None
    status: str = "Available"


class ResourceUpdate(BaseModel):
    name: Optional[str] = None
    category: Optional[str] = None
    unit: Optional[str] = None

    quantity_available: Optional[int] = None
    quantity_total: Optional[int] = None
    quantity_deployed: Optional[int] = None

    critical_threshold: Optional[float] = None

    depot_id: Optional[int] = None

    resource_type: Optional[str] = None
    quantity: Optional[int] = None
    latitude: Optional[float] = None
    longitude: Optional[float] = None
    status: Optional[str] = None


class ResourceResponse(BaseModel):
    id: int

    name: str
    category: str
    unit: str

    quantity_available: int
    quantity_total: int
    quantity_deployed: int

    critical_threshold: float

    depot_id: Optional[int] = None

    resource_type: Optional[str] = None
    quantity: Optional[int] = None
    latitude: Optional[float] = None
    longitude: Optional[float] = None
    status: Optional[str] = None

    model_config = ConfigDict(from_attributes=True)