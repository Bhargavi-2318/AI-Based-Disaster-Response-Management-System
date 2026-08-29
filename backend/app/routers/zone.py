from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import DisasterZone
from app.models.resource_demand import ResourceDemand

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

from app.services.priority_service import (
    calculate_ai_priority,
)

from app.services.response_risk_service import (
    calculate_current_response_risk,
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
    "/{zone_id}/priority",
    summary="Get AI suggested priority",
    description=(
        "Calculate the AI-suggested operational priority "
        "for a disaster zone using existing zone, "
        "vulnerability and resource demand data."
    ),
)
def zone_priority(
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

    return calculate_ai_priority(
        db,
        zone,
    )


@router.get(
    "/predictor/status",
    summary="Get zone predictor status",
    description="Check whether the zone demand prediction model is ready.",
)
def predictor_status():
    from app.services.demand_predictor import predictor

    return {
        "model_ready": predictor.is_ready(),
        "model_version": "1.0",
        "features": predictor._features,
        "targets": predictor._targets,
        "error": predictor._load_error,
    }


@router.get(
    "/{zone_id}/demand",
    summary="Predict zone resource demand",
    description=(
        "Generate AI-based resource demand for a disaster zone "
        "and store the latest prediction in the database."
    ),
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

    demand = predict_zone_demand(
        zone
    )

    existing_demand = (
        db.query(ResourceDemand)
        .filter(
            ResourceDemand.zone_id == zone.id
        )
        .first()
    )

    if existing_demand:
        existing_demand.food_packets = demand.get(
            "food_packets",
            0,
        )

        existing_demand.water_liters = demand.get(
            "water_liters",
            0,
        )

        existing_demand.medical_kits = demand.get(
            "medical_kits",
            0,
        )

        existing_demand.shelter_capacity = demand.get(
            "shelter_capacity",
            0,
        )

        existing_demand.rescue_vehicles = demand.get(
            "rescue_vehicles",
            0,
        )

        existing_demand.personnel_needed = demand.get(
            "personnel_needed",
            0,
        )

        db.commit()
        db.refresh(existing_demand)

        saved_demand = existing_demand

    else:
        saved_demand = ResourceDemand(
            zone_id=zone.id,
            food_packets=demand.get(
                "food_packets",
                0,
            ),
            water_liters=demand.get(
                "water_liters",
                0,
            ),
            medical_kits=demand.get(
                "medical_kits",
                0,
            ),
            shelter_capacity=demand.get(
                "shelter_capacity",
                0,
            ),
            rescue_vehicles=demand.get(
                "rescue_vehicles",
                0,
            ),
            personnel_needed=demand.get(
                "personnel_needed",
                0,
            ),
        )

        db.add(saved_demand)
        db.commit()
        db.refresh(saved_demand)

    return {
        "zone_id": zone.id,
        "zone_name": zone.name,
        "severity": zone.severity,
        "population_affected": zone.population_affected,

        "demand": {
            "food_packets": saved_demand.food_packets,
            "water_liters": saved_demand.water_liters,
            "medical_kits": saved_demand.medical_kits,
            "shelter_capacity": saved_demand.shelter_capacity,
            "rescue_vehicles": saved_demand.rescue_vehicles,
            "personnel_needed": saved_demand.personnel_needed,
        },

        "confidence": demand.get(
            "confidence",
            0.0,
        ),

        "prediction_range_95": demand.get(
            "prediction_range_95",
            {},
        ),

        "method": demand.get(
            "method",
            "unknown",
        ),

        "model_version": demand.get(
            "model_version",
            "1.0",
        ),

        "stored_in_database": True,
        "resource_demand_id": saved_demand.id,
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

    risk = calculate_current_response_risk(
        db,
        zone,
    )

    response = {
        "id": zone.id,
        "name": zone.name,
        "state": zone.state,
        "district": zone.district,
        "latitude": zone.latitude,
        "longitude": zone.longitude,
        "area_sq_km": zone.area_sq_km,
        "disaster_type": zone.disaster_type,
        "severity": zone.severity,
        "severity_score": zone.severity_score,
        "population_affected": zone.population_affected,
        "population_total": zone.population_total,
        "vulnerability_index": zone.vulnerability_index,
        "source": zone.source,
        "source_event_id": zone.source_event_id,
        "description": zone.description,
        "is_active": zone.is_active,
        "event_start": zone.event_start,
        "created_at": zone.created_at,
        "updated_at": zone.updated_at,

        "effective_severity": risk[
            "effective_severity"
        ],

        "effective_risk_score": risk[
            "effective_risk_score"
        ],

        "fulfillment_percent": risk[
            "fulfillment_percent"
        ],

        "unmet_demand": risk[
            "unmet_demand"
        ],

        "response_recalculated": risk[
            "response_recalculated"
        ],
    }

    return response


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