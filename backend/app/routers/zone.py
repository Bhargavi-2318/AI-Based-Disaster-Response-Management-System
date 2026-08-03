from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.database import get_db
from app.schemas.zone import ZoneResponse
from app.services.zone_service import generate_zones

router = APIRouter(
    prefix="/zones",
    tags=["Zones"]
)


@router.post("/{disaster_id}", response_model=list[ZoneResponse])
def create_zones(
    disaster_id: int,
    latitude: float,
    longitude: float,
    db: Session = Depends(get_db)
):
    return generate_zones(
        db=db,
        disaster_id=disaster_id,
        latitude=latitude,
        longitude=longitude
    )