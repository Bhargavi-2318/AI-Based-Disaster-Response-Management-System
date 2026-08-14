from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import DisasterZone, Depot, Resource
from app.services.resource_optimizer import optimizer, haversine_km
from app.services.zone_prediction_service import predict_zone_resources


router = APIRouter(
    prefix="/api/allocation",
    tags=["Allocation Optimizer"],
)


def get_predicted_demand(zone_id: int):
    prediction_result = predict_zone_resources(zone_id)

    if "error" in prediction_result:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=prediction_result["error"],
        )

    return prediction_result.get("prediction", {})


@router.get(
    "/status",
    summary="Get allocation optimizer status",
    description="Check whether the AI resource allocation optimizer is online.",
)
def optimizer_status():
    return {
        "optimizer": "online",
        "algorithm": "ai_prediction_greedy",
        "demand_source": "AI Zone Prediction",
    }


@router.post(
    "/optimize",
    summary="Optimize resources for a zone",
    description="Generate an AI-based resource allocation plan for a disaster zone.",
)
def optimize_zone(
    zone_id: int,
    db: Session = Depends(get_db),
):
    zone = (
        db.query(DisasterZone)
        .filter(DisasterZone.id == zone_id)
        .first()
    )

    if not zone:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Zone not found",
        )

    depots = (
        db.query(Depot)
        .filter(Depot.is_active == 1)
        .all()
    )

    if not depots:
        return {
            "status": "ok",
            "allocation_plan": {
                "feasible": False,
                "zone_id": zone.id,
                "resources": [],
                "warnings": [
                    "No active depots available"
                ],
            },
        }

    resources = (
        db.query(Resource)
        .filter(Resource.depot_id.isnot(None))
        .all()
    )

    predicted_demand = get_predicted_demand(zone.id)

    result = optimizer.allocate_single_zone(
        zone=zone,
        depots=depots,
        resources=resources,
        predicted_demand=predicted_demand,
    )

    return {
        "status": "ok",
        "allocation_plan": result.to_dict(),
        "ai_prediction": predicted_demand,
    }


@router.post(
    "/optimize-all",
    summary="Optimize resources for all zones",
    description="Generate AI-based resource allocation plans for all active disaster zones.",
)
def optimize_all_zones(
    db: Session = Depends(get_db),
):
    zones = (
        db.query(DisasterZone)
        .filter(DisasterZone.is_active == 1)
        .all()
    )

    depots = (
        db.query(Depot)
        .filter(Depot.is_active == 1)
        .all()
    )

    if not zones:
        return {
            "status": "ok",
            "plans": [],
            "total_zones": 0,
        }

    if not depots:
        return {
            "status": "ok",
            "plans": [],
            "total_zones": len(zones),
            "warnings": [
                "No active depots available"
            ],
        }

    resources = (
        db.query(Resource)
        .filter(Resource.depot_id.isnot(None))
        .all()
    )

    plans = []

    for zone in zones:
        try:
            predicted_demand = get_predicted_demand(zone.id)

            result = optimizer.allocate_single_zone(
                zone=zone,
                depots=depots,
                resources=resources,
                predicted_demand=predicted_demand,
            )

            plans.append(
                {
                    "zone_id": zone.id,
                    "zone_name": zone.name,
                    "status": "success",
                    "allocation_plan": result.to_dict(),
                    "ai_prediction": predicted_demand,
                }
            )

        except Exception as e:
            plans.append(
                {
                    "zone_id": zone.id,
                    "zone_name": zone.name,
                    "status": "failed",
                    "error": str(e),
                }
            )

    return {
        "status": "ok",
        "total_zones": len(zones),
        "plans": plans,
    }


@router.get(
    "/nearest-depot",
    summary="Find nearest depot",
    description="Find the nearest active depot for a disaster zone.",
)
def nearest_depot(
    zone_id: int,
    db: Session = Depends(get_db),
):
    zone = (
        db.query(DisasterZone)
        .filter(DisasterZone.id == zone_id)
        .first()
    )

    if not zone:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Zone not found",
        )

    depots = (
        db.query(Depot)
        .filter(Depot.is_active == 1)
        .all()
    )

    sorted_depots = []

    for depot in depots:
        distance = haversine_km(
            zone.latitude,
            zone.longitude,
            depot.latitude,
            depot.longitude,
        )

        sorted_depots.append(
            {
                "id": depot.id,
                "name": depot.name,
                "distance_km": round(distance, 2),
                "estimated_hours": round(
                    distance / 60.0,
                    2,
                ),
            }
        )

    sorted_depots.sort(
        key=lambda item: item["distance_km"]
    )

    return {
        "zone_id": zone.id,
        "zone_name": zone.name,
        "nearest": (
            sorted_depots[0]
            if sorted_depots
            else None
        ),
        "all_depots_sorted": sorted_depots,
    }