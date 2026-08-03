from pydantic import BaseModel


class ResourceCreate(BaseModel):
    resource_type: str
    name: str
    quantity: int
    latitude: float
    longitude: float
    status: str = "Available"


class ResourceUpdate(BaseModel):
    resource_type: str
    name: str
    quantity: int
    latitude: float
    longitude: float
    status: str


class ResourceResponse(BaseModel):
    id: int
    resource_type: str
    name: str
    quantity: int
    latitude: float
    longitude: float
    status: str

    class Config:
        from_attributes = True