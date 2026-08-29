from typing import Optional, List

from pydantic import BaseModel, ConfigDict, Field


class MissionVehicleCreate(BaseModel):
    vehicle_id: int
    quantity: int = Field(
        default=1,
        ge=1,
    )


class MissionCreate(BaseModel):
    zone_id: int
    team_id: Optional[int] = None

    priority_level: str = "medium"
    priority_score: float = 0.0
    priority_override: bool = False

    selected_depot_id: Optional[int] = None

    status: str = "planned"

    allocation_ids: List[int] = Field(
        default_factory=list
    )

    vehicle_items: List[MissionVehicleCreate] = Field(
        default_factory=list
    )


class MissionResponse(BaseModel):
    id: int
    mission_code: str

    zone_id: int
    team_id: Optional[int] = None

    priority_level: str
    priority_score: float
    priority_override: bool

    ai_priority_level: Optional[str] = None
    ai_priority_score: Optional[float] = None

    status: str

    selected_depot_id: Optional[int] = None

    route_distance_km: Optional[float] = None
    route_duration_minutes: Optional[float] = None

    created_at: Optional[object] = None
    started_at: Optional[object] = None
    completed_at: Optional[object] = None
    updated_at: Optional[object] = None

    model_config = ConfigDict(
        from_attributes=True
    )


class MissionTeamAssignment(BaseModel):
    team_id: int = Field(
        ...,
        gt=0,
    )


class MissionAllocationCreate(BaseModel):
    allocation_id: int


class MissionAllocationResponse(BaseModel):
    id: int
    mission_id: int
    allocation_id: int

    model_config = ConfigDict(
        from_attributes=True
    )


class MissionVehicleResponse(BaseModel):
    id: int
    mission_id: int
    vehicle_id: int
    quantity: int

    model_config = ConfigDict(
        from_attributes=True
    )


class MissionStatusUpdate(BaseModel):
    status: str


class MissionPriorityOverride(BaseModel):
    priority_level: str

    priority_score: float = Field(
        ge=0,
    )

    commander_name: str = Field(
        ...,
        min_length=1,
        max_length=100,
    )

    override_reason: Optional[str] = Field(
        default=None,
        max_length=500,
    )

    commander_authorized: bool = False


class MissionRoadIncident(BaseModel):
    id: str = Field(
        default="road-1",
        min_length=1,
        max_length=100,
    )

    name: str = Field(
        default="Reported road segment",
        min_length=1,
        max_length=200,
    )

    latitude: float
    longitude: float

    status: str = "open"

    radius_m: float = Field(
        default=250.0,
        ge=25.0,
        le=2000.0,
    )


class MissionDispatchRouteRequest(BaseModel):
    incidents: List[MissionRoadIncident] = Field(
        default_factory=list
    )


class MissionDetailResponse(MissionResponse):
    allocations: List[MissionAllocationResponse] = []
    vehicles: List[MissionVehicleResponse] = []