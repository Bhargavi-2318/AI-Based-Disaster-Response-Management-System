from typing import Optional

from pydantic import BaseModel, ConfigDict


class TeamCreate(BaseModel):
    team_code: str
    team_name: str
    members: int = 0

    zone_id: Optional[int] = None

    status: str = "standby"

    current_lat: Optional[float] = None
    current_lon: Optional[float] = None
    location_txt: Optional[str] = None

    lead_name: Optional[str] = None
    lead_phone: Optional[str] = None


class TeamResponse(BaseModel):
    id: int

    team_code: str
    team_name: str
    members: int

    zone_id: Optional[int] = None

    status: Optional[str] = None

    current_lat: Optional[float] = None
    current_lon: Optional[float] = None
    location_txt: Optional[str] = None

    lead_name: Optional[str] = None
    lead_phone: Optional[str] = None

    model_config = ConfigDict(
        from_attributes=True
    )