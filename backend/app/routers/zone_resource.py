from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.database import get_db
from app.services.zone_resource_service import get_zone_resource_allocation


router = APIRouter(
    prefix="/zones",
    tags=["Zone Resources"],
)


@router.get(
    "/resources/{zone_id}",
    summary="Get zone resources",
    description="Get resource allocation information for a specific disaster zone.",
)
def zone_resources(
    zone_id: int,
    db: Session = Depends(get_db),
):
    result = get_zone_resource_allocation(
        db,
        zone_id,
    )

    if not result:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Zone not found",
        )

    return result