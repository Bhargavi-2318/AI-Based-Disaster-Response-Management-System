from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import DisasterZone
from app.services.zone_risk_service import calculate_zone_risk


router = APIRouter(
    prefix="/zones",
    tags=["Zone AI Risk"],
)


@router.get(
    "/risk/{zone_id}",
    summary="Get zone AI risk",
    description="Calculate the AI-based risk assessment for a disaster zone.",
)
def get_zone_risk(
    zone_id: int,
    db: Session = Depends(get_db),
):
    zone = (
        db.query(DisasterZone)
        .filter(DisasterZone.id == zone_id)
        .first()
    )

    if zone is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Zone not found",
        )

    return calculate_zone_risk(zone)