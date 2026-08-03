from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.database import get_db
from app.services.zone_resource_service import get_zone_resource_allocation

router = APIRouter(
    prefix="/zones",
    tags=["Zone Resources"]
)


@router.get("/resources/{zone_id}")
def zone_resources(
    zone_id: int,
    db: Session = Depends(get_db)
):
    result = get_zone_resource_allocation(
        db,
        zone_id
    )

    if not result:
        raise HTTPException(
            status_code=404,
            detail="Zone not found"
        )

    return result