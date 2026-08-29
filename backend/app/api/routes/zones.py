"""
Disaster Zones API Routes

GET    /api/zones          — list all active zones
GET    /api/zones/{id}     — get single zone
GET    /api/zones/{id}/demand
                            — AI-predicted resource demand
POST   /api/zones          — create zone manually
PUT    /api/zones/{id}     — update zone
DELETE /api/zones/{id}     — deactivate zone
GET    /api/zones/summary  — dashboard summary stats
"""

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session
from typing import List, Optional

from app.database import get_db

from app.models.zone import (
    DisasterZone,
    SeverityLevel,
)

from app.models.resource_demand import ResourceDemand

from app.schemas.zone import (
    ZoneCreate,
    ZoneUpdate,
    ZoneResponse,
)

from app.services.demand_predictor import (
    predict_demand,
    predictor,
)


router = APIRouter()


# ============================================================
# ZONE SUMMARY
# ============================================================

@router.get("/summary")
def get_zones_summary(
    db: Session = Depends(get_db),
):
    """Dashboard stat cards data."""

    zones = (
        db.query(DisasterZone)
        .filter(
            DisasterZone.is_active == 1
        )
        .all()
    )

    total_affected = sum(
        z.population_affected or 0
        for z in zones
    )

    critical_count = sum(
        1
        for z in zones
        if str(z.severity).lower()
        == SeverityLevel.CRITICAL.value
    )

    high_count = sum(
        1
        for z in zones
        if str(z.severity).lower()
        == SeverityLevel.HIGH.value
    )

    medium_count = sum(
        1
        for z in zones
        if str(z.severity).lower()
        == SeverityLevel.MEDIUM.value
    )

    low_count = sum(
        1
        for z in zones
        if str(z.severity).lower()
        == SeverityLevel.LOW.value
    )

    return {
        "total_zones": len(zones),
        "total_affected": total_affected,
        "severity_breakdown": {
            "critical": critical_count,
            "high": high_count,
            "medium": medium_count,
            "low": low_count,
        },
        "zones_by_state": _group_by_state(zones),
    }


# ============================================================
# LIST ZONES
# ============================================================

@router.get(
    "/",
    response_model=List[ZoneResponse],
)
def list_zones(
    severity: Optional[str] = Query(
        None,
        description=(
            "Filter by severity: "
            "critical/high/medium/low"
        ),
    ),
    state: Optional[str] = Query(
        None,
        description="Filter by state name",
    ),
    active_only: bool = Query(True),
    db: Session = Depends(get_db),
):
    query = db.query(DisasterZone)

    if active_only:
        query = query.filter(
            DisasterZone.is_active == 1
        )

    if severity:
        query = query.filter(
            DisasterZone.severity
            == severity.lower()
        )

    if state:
        query = query.filter(
            DisasterZone.state.ilike(
                f"%{state}%"
            )
        )

    return (
        query
        .order_by(
            DisasterZone.severity_score.desc()
        )
        .all()
    )


# ============================================================
# GET SINGLE ZONE
# ============================================================

@router.get(
    "/{zone_id}",
    response_model=ZoneResponse,
)
def get_zone(
    zone_id: int,
    db: Session = Depends(get_db),
):
    zone = (
        db.query(DisasterZone)
        .filter(
            DisasterZone.id == zone_id
        )
        .first()
    )

    if not zone:
        raise HTTPException(
            status_code=404,
            detail=f"Zone {zone_id} not found",
        )

    return zone


# ============================================================
# AI RESOURCE DEMAND
# ============================================================

@router.get(
    "/{zone_id}/demand",
)
def get_zone_demand(
    zone_id: int,
    db: Session = Depends(get_db),
):
    """
    Generate AI-predicted resource demand
    for a disaster zone.

    The prediction is also stored in the
    resource_demands table.

    Returns:

    - food_packets
    - water_liters
    - medical_kits
    - shelter_capacity
    - rescue_vehicles
    - personnel_needed
    - confidence
    - prediction_range_95
    """

    # --------------------------------------------------------
    # Find zone
    # --------------------------------------------------------

    zone = (
        db.query(DisasterZone)
        .filter(
            DisasterZone.id == zone_id
        )
        .first()
    )

    if not zone:
        raise HTTPException(
            status_code=404,
            detail=f"Zone {zone_id} not found",
        )

    # --------------------------------------------------------
    # AI prediction
    # --------------------------------------------------------

    demand = predict_demand(zone)

    # --------------------------------------------------------
    # Extract core demand values
    # --------------------------------------------------------

    food_packets = int(
        demand.get(
            "food_packets",
            0,
        )
    )

    water_liters = int(
        demand.get(
            "water_liters",
            0,
        )
    )

    medical_kits = int(
        demand.get(
            "medical_kits",
            0,
        )
    )

    shelter_capacity = int(
        demand.get(
            "shelter_capacity",
            0,
        )
    )

    rescue_vehicles = int(
        demand.get(
            "rescue_vehicles",
            0,
        )
    )

    personnel_needed = int(
        demand.get(
            "personnel_needed",
            0,
        )
    )

    # --------------------------------------------------------
    # Confidence
    # --------------------------------------------------------

    confidence = float(
        demand.get(
            "confidence",
            0.0,
        )
    )

    # --------------------------------------------------------
    # 95% prediction range
    # --------------------------------------------------------

    prediction_range_95 = demand.get(
        "prediction_range_95",
        {
            "food_packets": {
                "lower": food_packets,
                "upper": food_packets,
            },
            "water_liters": {
                "lower": water_liters,
                "upper": water_liters,
            },
            "medical_kits": {
                "lower": medical_kits,
                "upper": medical_kits,
            },
        },
    )

    # --------------------------------------------------------
    # Save / update ResourceDemand
    # --------------------------------------------------------

    existing_demand = (
        db.query(ResourceDemand)
        .filter(
            ResourceDemand.zone_id == zone.id
        )
        .first()
    )

    if existing_demand:

        existing_demand.food_packets = (
            food_packets
        )

        existing_demand.water_liters = (
            water_liters
        )

        existing_demand.medical_kits = (
            medical_kits
        )

        existing_demand.shelter_capacity = (
            shelter_capacity
        )

        existing_demand.rescue_vehicles = (
            rescue_vehicles
        )

        existing_demand.personnel_needed = (
            personnel_needed
        )

        db.commit()
        db.refresh(
            existing_demand
        )

        saved_demand = existing_demand

    else:

        saved_demand = ResourceDemand(
            zone_id=zone.id,
            food_packets=food_packets,
            water_liters=water_liters,
            medical_kits=medical_kits,
            shelter_capacity=shelter_capacity,
            rescue_vehicles=rescue_vehicles,
            personnel_needed=personnel_needed,
        )

        db.add(saved_demand)
        db.commit()
        db.refresh(
            saved_demand
        )

    # --------------------------------------------------------
    # API response
    # --------------------------------------------------------

    return {
        "zone_id": zone.id,
        "zone_name": zone.name,
        "severity": zone.severity,
        "population_affected": (
            zone.population_affected or 0
        ),

        "demand": {
            "food_packets": food_packets,
            "water_liters": water_liters,
            "medical_kits": medical_kits,
            "shelter_capacity": shelter_capacity,
            "rescue_vehicles": rescue_vehicles,
            "personnel_needed": personnel_needed,
        },

        "confidence": confidence,

        "confidence_percentage": round(
            confidence * 100,
            1,
        ),

        "prediction_range_95": (
            prediction_range_95
        ),

        "model_ready": predictor.is_ready(),

        "model_method": demand.get(
            "method",
            "unknown",
        ),

        "model_version": demand.get(
            "model_version",
            "1.0",
        ),

        "stored_in_database": True,

        "resource_demand_id": (
            saved_demand.id
        ),
    }


# ============================================================
# PREDICTOR STATUS
# ============================================================

@router.get(
    "/predictor/status",
)
def get_predictor_status():
    """Check if the ML demand model is ready."""

    return {
        "model_ready": predictor.is_ready(),

        "model_path": (
            str(
                predictor._pipeline
                .__class__
                .__name__
            )
            if predictor.is_ready()
            else None
        ),

        "features": predictor._features,

        "targets": predictor._targets,

        "error": predictor._load_error,
    }


# ============================================================
# CREATE ZONE
# ============================================================

@router.post(
    "/",
    response_model=ZoneResponse,
    status_code=201,
)
def create_zone(
    payload: ZoneCreate,
    db: Session = Depends(get_db),
):
    zone = DisasterZone(
        **payload.model_dump()
    )

    db.add(zone)
    db.commit()
    db.refresh(zone)

    return zone


# ============================================================
# UPDATE ZONE
# ============================================================

@router.put(
    "/{zone_id}",
    response_model=ZoneResponse,
)
def update_zone(
    zone_id: int,
    payload: ZoneUpdate,
    db: Session = Depends(get_db),
):
    zone = (
        db.query(DisasterZone)
        .filter(
            DisasterZone.id == zone_id
        )
        .first()
    )

    if not zone:
        raise HTTPException(
            status_code=404,
            detail=f"Zone {zone_id} not found",
        )

    for field, value in (
        payload
        .model_dump(
            exclude_none=True
        )
        .items()
    ):
        setattr(
            zone,
            field,
            value,
        )

    db.commit()
    db.refresh(zone)

    return zone


# ============================================================
# DEACTIVATE ZONE
# ============================================================

@router.delete(
    "/{zone_id}",
)
def deactivate_zone(
    zone_id: int,
    db: Session = Depends(get_db),
):
    zone = (
        db.query(DisasterZone)
        .filter(
            DisasterZone.id == zone_id
        )
        .first()
    )

    if not zone:
        raise HTTPException(
            status_code=404,
            detail=f"Zone {zone_id} not found",
        )

    zone.is_active = 0

    db.commit()

    return {
        "message": (
            f"Zone {zone_id} deactivated"
        ),
        "id": zone_id,
    }


# ============================================================
# HELPER
# ============================================================

def _group_by_state(zones):
    result = {}

    for zone in zones:
        result.setdefault(
            zone.state,
            0,
        )

        result[zone.state] += 1

    return result