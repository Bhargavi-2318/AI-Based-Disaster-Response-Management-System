from pydantic import BaseModel
from datetime import datetime


class AllocationCreate(BaseModel):
    disaster_id: int
    resource_id: int
    allocated_quantity: int


class AllocationResponse(BaseModel):
    id: int
    disaster_id: int
    resource_id: int
    allocated_quantity: int
    status: str
    allocated_at: datetime

    class Config:
        from_attributes = True