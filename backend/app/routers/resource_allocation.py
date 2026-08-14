from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.database import get_db
from app.services.resource_service import get_nearby_resources


router = APIRouter(
    prefix="/resource-allocation",
    tags=["Resource Allocation"],
)


@router.get(
    "/{zone_id}",
    summary="Find nearby resources",
    description="Find available resources near a specific disaster zone.",
)
def nearby_resources(
    zone_id: int,
    db: Session = Depends(get_db),
):
    return get_nearby_resources(
        db,
        zone_id,
    )