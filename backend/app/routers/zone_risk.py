from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import Zone
from app.services.zone_risk_service import calculate_zone_risk

router = APIRouter(
    prefix="/zones",
    tags=["Zone AI Risk"]
)


@router.get("/risk/{zone_id}")
def get_zone_risk(
    zone_id: int,
    db: Session = Depends(get_db)
):

    zone = (
        db.query(Zone)
        .filter(Zone.id == zone_id)
        .first()
    )

    if zone is None:
        raise HTTPException(
            status_code=404,
            detail="Zone not found"
        )

    return calculate_zone_risk(zone)