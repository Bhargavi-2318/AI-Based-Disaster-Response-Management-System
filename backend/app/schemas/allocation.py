from pydantic import BaseModel
from datetime import datetime
from typing import Optional


class AllocationCreate(BaseModel):
    disaster_id: int
    resource_id: int
    allocated_quantity: int
    zone_id: Optional[int] = None


class AllocationResponse(BaseModel):
    id: int
    disaster_id: int
    zone_id: Optional[int] = None
    resource_id: int
    allocated_quantity: int
    status: str
    allocated_at: datetime

    class Config:
        from_attributes = True