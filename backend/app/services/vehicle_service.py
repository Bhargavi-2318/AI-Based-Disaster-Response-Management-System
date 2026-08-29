"""
Module 2 - Vehicle / Transport Service

Provides vehicle availability and capacity validation
for route dispatch.

This service only reads vehicle inventory.
It never modifies Module 1 allocation records.
"""

from typing import Any, Dict, List

from sqlalchemy.orm import Session

from app.models.vehicle import Vehicle


ACTIVE_VEHICLE_STATUSES = {
    "available",
    "standby",
}


def get_available_vehicles(
    db: Session,
    depot_id: int,
) -> List[Vehicle]:

    return (
        db.query(Vehicle)
        .filter(
            Vehicle.depot_id == depot_id,
            Vehicle.status.in_(
                ACTIVE_VEHICLE_STATUSES
            ),
            Vehicle.available_quantity > 0,
        )
        .order_by(
            Vehicle.capacity_units.desc(),
            Vehicle.id.asc(),
        )
        .all()
    )


def calculate_transport_capacity(
    vehicles: List[Vehicle],
) -> float:

    return sum(
        float(vehicle.capacity_units or 0)
        * int(vehicle.available_quantity or 0)
        for vehicle in vehicles
    )


def select_vehicles_for_capacity(
    vehicles: List[Vehicle],
    required_capacity: float,
) -> Dict[str, Any]:

    required = max(
        0.0,
        float(required_capacity or 0),
    )

    if required == 0:
        return {
            "feasible": True,
            "required_capacity": 0,
            "available_capacity": calculate_transport_capacity(
                vehicles
            ),
            "remaining_capacity": 0,
            "vehicles_required": 0,
            "selected_vehicles": [],
        }

    selected = []
    remaining = required

    for vehicle in vehicles:

        capacity = float(
            vehicle.capacity_units or 0
        )

        available = int(
            vehicle.available_quantity or 0
        )

        if capacity <= 0 or available <= 0:
            continue

        vehicles_needed = min(
            available,
            int(
                -(-remaining // capacity)
            ),
        )

        if vehicles_needed <= 0:
            continue

        provided_capacity = (
            capacity * vehicles_needed
        )

        selected.append(
            {
                "vehicle_id": vehicle.id,
                "vehicle_code": vehicle.vehicle_code,
                "vehicle_type": vehicle.vehicle_type,
                "capacity_units": capacity,
                "available_quantity": available,
                "selected_quantity": vehicles_needed,
                "provided_capacity": round(
                    provided_capacity,
                    2,
                ),
                "depot_id": vehicle.depot_id,
            }
        )

        remaining -= provided_capacity

        if remaining <= 0:
            break

    available_capacity = (
        calculate_transport_capacity(vehicles)
    )

    feasible = remaining <= 0

    return {
        "feasible": feasible,
        "required_capacity": round(
            required,
            2,
        ),
        "available_capacity": round(
            available_capacity,
            2,
        ),
        "remaining_capacity": round(
            max(0.0, remaining),
            2,
        ),
        "vehicles_required": sum(
            item["selected_quantity"]
            for item in selected
        ),
        "selected_vehicles": selected,
    }


def validate_depot_vehicle_capacity(
    db: Session,
    depot_id: int,
    required_capacity: float,
) -> Dict[str, Any]:

    vehicles = get_available_vehicles(
        db,
        depot_id,
    )

    result = select_vehicles_for_capacity(
        vehicles,
        required_capacity,
    )

    return {
        "depot_id": depot_id,
        "vehicle_available": bool(
            vehicles
        ),
        **result,
    }