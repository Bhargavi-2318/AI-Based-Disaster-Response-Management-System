from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.database import get_db

from app.schemas.zone import (
    ZoneCreate,
    ZoneUpdate,
    ZoneResponse,
)

from app.services.zone_service import (
    create_zone,
    get_zone,
    get_all_zones,
    update_zone,
    deactivate_zone,
    get_zones_summary,
    predict_zone_demand,
)


router = APIRouter(
    prefix="/api/zones",
    tags=["Zones"],
)


@router.get(
    "/",
    response_model=list[ZoneResponse],
    summary="Get all zones",
    description="Retrieve all disaster zones with optional severity filtering.",
)
def list_zones(
    severity: str | None = None,
    db: Session = Depends(get_db),
):
    return get_all_zones(
        db,
        severity,
    )


@router.post(
    "/",
    response_model=ZoneResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Create disaster zone",
    description="Create a new disaster response zone.",
)
def create(
    zone: ZoneCreate,
    db: Session = Depends(get_db),
):
    return create_zone(
        db,
        zone,
    )


@router.get(
    "/summary",
    summary="Get zone summary",
    description="Get a summary of disaster zones and their current status.",
)
def summary(
    db: Session = Depends(get_db),
):
    return get_zones_summary(db)


@router.get(
    "/predictor/status",
    summary="Get zone predictor status",
    description="Check whether the zone demand prediction model is ready.",
)
def predictor_status():
    return {
        "model_ready": True
    }


@router.get(
    "/{zone_id}/demand",
    summary="Predict zone resource demand",
    description="Predict resource demand for a specific disaster zone.",
)
def zone_demand(
    zone_id: int,
    db: Session = Depends(get_db),
):
    zone = get_zone(
        db,
        zone_id,
    )

    if not zone:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Zone not found",
        )

    return {
        "zone_id": zone.id,
        "demand": predict_zone_demand(zone),
    }


@router.get(
    "/{zone_id}",
    response_model=ZoneResponse,
    summary="Get zone by ID",
    description="Retrieve a specific disaster zone using its ID.",
)
def get_one(
    zone_id: int,
    db: Session = Depends(get_db),
):
    zone = get_zone(
        db,
        zone_id,
    )

    if not zone:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Zone not found",
        )

    return zone


@router.put(
    "/{zone_id}",
    response_model=ZoneResponse,
    summary="Update disaster zone",
    description="Update an existing disaster zone.",
)
def update(
    zone_id: int,
    zone: ZoneUpdate,
    db: Session = Depends(get_db),
):
    updated = update_zone(
        db,
        zone_id,
        zone,
    )

    if not updated:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Zone not found",
        )

    return updated


@router.delete(
    "/{zone_id}",
    response_model=ZoneResponse,
    summary="Deactivate disaster zone",
    description="Deactivate an existing disaster zone.",
)
def delete(
    zone_id: int,
    db: Session = Depends(get_db),
):
    zone = deactivate_zone(
        db,
        zone_id,
    )

    if not zone:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Zone not found",
        )

    return zone