"""
Module 2 - Road Accessibility API

Road accessibility and multi-depot dispatch routing.

IMPORTANT:
This router never creates, updates, or deletes Module 1
allocation records.
"""

from typing import Any, Dict, List
from math import ceil

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.database import get_db

from app.models.depot import Depot
from app.models.zone import DisasterZone
from app.models.allocation import Allocation
from app.models.resource import Resource

from app.services.road_accessibility_service import (
    get_accessible_route,
    VALID_STATUSES,
)

from app.services.vehicle_service import (
    get_available_vehicles,
    calculate_transport_capacity,
)


router = APIRouter(
    prefix="/api/road-accessibility",
    tags=["Road Accessibility"],
)


# ============================================================
# REQUEST MODELS
# ============================================================


class RoadIncident(BaseModel):
    id: str = Field(
        default="road-1",
        min_length=1,
        max_length=100,
    )

    name: str = Field(
        default="Reported road segment",
        min_length=1,
        max_length=200,
    )

    latitude: float
    longitude: float

    status: str = Field(
        default="open",
    )

    radius_m: float = Field(
        default=250.0,
        ge=25.0,
        le=2000.0,
    )


class RoadAccessibilityRequest(BaseModel):
    origin_latitude: float
    origin_longitude: float
    destination_latitude: float
    destination_longitude: float

    incidents: List[RoadIncident] = Field(
        default_factory=list,
    )


class DispatchRouteRequest(BaseModel):
    zone_id: int

    incidents: List[RoadIncident] = Field(
        default_factory=list,
    )


# ============================================================
# MODULE 1 ALLOCATION READ-ONLY HELPERS
# ============================================================


def get_confirmed_allocations(
    db: Session,
    zone_id: int,
) -> List[Dict[str, Any]]:
    """
    Read confirmed Module 1 allocations for the selected zone.

    READ-ONLY:
    This function never creates, updates, deletes, or changes
    allocation records.
    """

    rows = (
        db.query(
            Allocation,
            Resource,
        )
        .join(
            Resource,
            Resource.id == Allocation.resource_id,
        )
        .filter(
            Allocation.zone_id == zone_id,
            Allocation.status.in_(
                [
                    "Allocated",
                    "allocated",
                    "Dispatched",
                    "dispatched",
                    "Active",
                    "active",
                ]
            ),
        )
        .order_by(
            Allocation.id.asc()
        )
        .all()
    )

    allocations = []

    for allocation, resource in rows:

        # --------------------------------------------------------
        # SOURCE DEPOT:
        # Module 1 allocation records identify the allocated
        # resource. The Resource record owns the depot_id.
        #
        # READ-ONLY:
        # Resolve the existing depot metadata only for the
        # response sent to Route & Dispatch. No allocation,
        # resource, or depot record is modified.
        # --------------------------------------------------------
        resource_depot_id = getattr(
            resource,
            "depot_id",
            None,
        )

        depot = None

        if resource_depot_id is not None:
            depot = (
                db.query(Depot)
                .filter(
                    Depot.id == resource_depot_id
                )
                .first()
            )

        allocations.append(
            {
                "allocation_id": allocation.id,
                "resource_id": resource.id,
                "resource_name": resource.name,
                "category": resource.category,
                "unit": resource.unit,
                "resource_type": resource.resource_type,
                "allocated_quantity": int(
                    allocation.allocated_quantity or 0
                ),
                "status": allocation.status,

                # Existing source-depot metadata only.
                "depot_id": (
                    depot.id
                    if depot
                    else resource_depot_id
                ),
                "depot_name": (
                    depot.name
                    if depot
                    else None
                ),
            }
        )

    return allocations


def get_transport_resource_summary(
    allocations: List[Dict[str, Any]],
) -> Dict[str, Any]:
    """
    Calculate the exact transport requirement from the confirmed
    Module 1 allocation quantities.

    This is READ-ONLY. Module 2 never changes allocation records.

    Current project rule:
        transport_required_units =
            sum of confirmed allocated quantities

    Vehicle capacity is validated later for each selected depot.
    """

    vehicle_allocations = []

    for item in allocations:
        category = str(
            item.get("category", "") or ""
        ).strip().lower()

        unit = str(
            item.get("unit", "") or ""
        ).strip().lower()

        resource_type = str(
            item.get("resource_type", "") or ""
        ).strip().lower()

        is_vehicle_resource = (
            unit == "vehicle"
            or category in {
                "vehicle",
                "ambulance",
            }
            or resource_type in {
                "vehicle",
                "emergency vehicle",
                "ambulance",
            }
        )

        if is_vehicle_resource:
            vehicle_allocations.append(item)

    vehicle_resource_quantity = sum(
        int(
            item.get(
                "allocated_quantity",
                0,
            )
            or 0
        )
        for item in vehicle_allocations
    )

    transport_required_units = sum(
        max(
            0,
            int(
                item.get(
                    "allocated_quantity",
                    0,
                )
                or 0
            ),
        )
        for item in allocations
    )

    has_cargo_resources = any(
        not (
            str(
                item.get("unit", "") or ""
            ).strip().lower()
            == "vehicle"
            or str(
                item.get("category", "") or ""
            ).strip().lower()
            in {
                "vehicle",
                "ambulance",
            }
        )
        for item in allocations
    )

    return {
        "has_allocations": bool(allocations),
        "allocation_count": len(allocations),
        "vehicle_allocations": vehicle_allocations,
        "vehicle_resource_quantity": vehicle_resource_quantity,
        "has_cargo_resources": has_cargo_resources,
        "transport_required_units": transport_required_units,
        "vehicles_required": None,
        "available_vehicle_capacity_units": None,
        "transport_capacity_status": (
            "NOT_REQUIRED"
            if not allocations
            else "PENDING_DEPOT_VALIDATION"
        ),
        "capacity_mapping_note": (
            "Transport requirement is calculated from the "
            "exact confirmed Module 1 allocated quantity. "
            "Module 2 does not modify the allocation records."
        ),
    }


def calculate_depot_transport_validation(
    transport_required_units: int,
    vehicle_summary: Dict[str, Any],
) -> Dict[str, Any]:
    """
    Validate the exact confirmed Module 1 transport requirement
    against the selected depot's available physical vehicles.

    READ-ONLY:
    No allocation, resource, or vehicle record is modified.
    """

    required = max(
        0,
        int(transport_required_units or 0),
    )

    available_capacity = float(
        vehicle_summary.get(
            "available_capacity_units",
            0,
        )
        or 0
    )

    available_vehicle_count = int(
        vehicle_summary.get(
            "available_vehicle_count",
            0,
        )
        or 0
    )

    vehicle_available = bool(
        vehicle_summary.get(
            "vehicle_available",
            False,
        )
    )

    if required == 0:
        return {
            "transport_required_units": 0,
            "available_vehicle_capacity_units": round(
                available_capacity,
                2,
            ),
            "vehicles_required": 0,
            "available_vehicle_count": available_vehicle_count,
            "transport_capacity_status": "NOT_REQUIRED",
            "transport_dispatch_status": "NOT_REQUIRED",
            "vehicle_available": vehicle_available,
            "transport_feasible": True,
        }

    if (
        not vehicle_available
        or available_vehicle_count <= 0
        or available_capacity <= 0
    ):
        return {
            "transport_required_units": required,
            "available_vehicle_capacity_units": round(
                available_capacity,
                2,
            ),
            "vehicles_required": None,
            "available_vehicle_count": available_vehicle_count,
            "transport_capacity_status": "NO_VEHICLE_AVAILABLE",
            "transport_dispatch_status": "NOT_READY",
            "vehicle_available": False,
            "transport_feasible": False,
        }

    # The fleet summary already represents the total capacity of all
    # currently available vehicles. Use it directly for the capacity
    # decision, then calculate the equivalent number of vehicles.
    average_vehicle_capacity = (
        available_capacity / available_vehicle_count
    )

    vehicles_required = int(
        ceil(
            required / average_vehicle_capacity
        )
    )

    capacity_feasible = (
        required <= available_capacity
    )

    vehicles_feasible = (
        vehicles_required <= available_vehicle_count
    )

    transport_feasible = (
        capacity_feasible
        and vehicles_feasible
    )

    return {
        "transport_required_units": required,
        "available_vehicle_capacity_units": round(
            available_capacity,
            2,
        ),
        "vehicles_required": vehicles_required,
        "available_vehicle_count": available_vehicle_count,
        "transport_capacity_status": (
            "AVAILABLE"
            if transport_feasible
            else "INSUFFICIENT"
        ),
        "transport_dispatch_status": (
            "READY"
            if transport_feasible
            else "NOT_READY"
        ),
        "vehicle_available": vehicle_available,
        "transport_feasible": transport_feasible,
    }


# ============================================================
# VEHICLE FLEET HELPERS
# ============================================================


def get_depot_vehicle_summary(
    db: Session,
    depot_id: int,
) -> Dict[str, Any]:
    """
    Read available physical transport vehicles
    assigned to a depot.

    READ-ONLY.
    """

    vehicles = get_available_vehicles(
        db,
        depot_id,
    )

    available_capacity = (
        calculate_transport_capacity(
            vehicles
        )
    )

    vehicle_types = []

    for vehicle in vehicles:

        vehicle_types.append(
            {
                "vehicle_id": vehicle.id,
                "vehicle_code": vehicle.vehicle_code,
                "vehicle_type": vehicle.vehicle_type,
                "capacity_units": float(
                    vehicle.capacity_units or 0
                ),
                "available_quantity": int(
                    vehicle.available_quantity or 0
                ),
                "status": vehicle.status,
            }
        )

    total_vehicle_count = sum(
        int(
            vehicle.available_quantity or 0
        )
        for vehicle in vehicles
    )

    return {
        "vehicle_available": bool(
            vehicles
        ),
        "available_vehicle_count": (
            total_vehicle_count
        ),
        "available_capacity_units": round(
            available_capacity,
            2,
        ),
        "vehicles": vehicle_types,
    }


# ============================================================
# STATUS
# ============================================================


@router.get("/status")
def road_accessibility_status():

    return {
        "status": "online",
        "service": "road_accessibility",
        "supported_statuses": sorted(
            VALID_STATUSES
        ),
        "routing": "OSRM alternatives",
        "multi_depot_dispatch": True,
        "vehicle_fleet_validation": True,
        "transport_capacity_statuses": [
            "NOT_REQUIRED",
            "AVAILABLE",
            "INSUFFICIENT",
            "NO_VEHICLE_AVAILABLE",
        ],
        "allocation_data_modified": False,
    }


# ============================================================
# SINGLE DEPOT ACCESSIBILITY CHECK
# ============================================================


@router.post("/check")
def check_road_accessibility(
    request: RoadAccessibilityRequest,
) -> Dict[str, Any]:

    incidents = [
        item.model_dump()
        for item in request.incidents
    ]

    result = get_accessible_route(
        origin_latitude=request.origin_latitude,
        origin_longitude=request.origin_longitude,
        destination_latitude=request.destination_latitude,
        destination_longitude=request.destination_longitude,
        incidents=incidents,
    )

    if result.get("status") == "unavailable":

        raise HTTPException(
            status_code=503,
            detail=result.get(
                "error",
                "Road accessibility service unavailable.",
            ),
        )

    return result


# ============================================================
# MULTI-DEPOT DISPATCH ROUTING
# ============================================================


@router.post("/dispatch-route")
def dispatch_route(
    request: DispatchRouteRequest,
    db: Session = Depends(get_db),
) -> Dict[str, Any]:

    # --------------------------------------------------------
    # Find destination zone
    # --------------------------------------------------------

    zone = (
        db.query(DisasterZone)
        .filter(
            DisasterZone.id == request.zone_id
        )
        .first()
    )

    if not zone:

        raise HTTPException(
            status_code=404,
            detail=(
                f"Zone {request.zone_id} not found."
            ),
        )

    # --------------------------------------------------------
    # Read confirmed Module 1 allocations
    # --------------------------------------------------------

    confirmed_allocations = (
        get_confirmed_allocations(
            db,
            zone.id,
        )
    )

    transport_summary = (
        get_transport_resource_summary(
            confirmed_allocations
        )
    )

    # Exact confirmed Module 1 quantity consumed by Module 2.
    # Read-only: this value is never written back to allocations.
    transport_required_units = int(
        transport_summary.get(
            "transport_required_units",
            0,
        )
        or 0
    )

    # --------------------------------------------------------
    # Get active depots
    # --------------------------------------------------------

    depots = (
        db.query(Depot)
        .filter(
            Depot.is_active == 1
        )
        .all()
    )

    if not depots:

        raise HTTPException(
            status_code=503,
            detail=(
                "No active depots are available."
            ),
        )

    incidents = [
        item.model_dump()
        for item in request.incidents
    ]

    candidates: List[Dict[str, Any]] = []

    # --------------------------------------------------------
    # Evaluate every active depot
    # --------------------------------------------------------

    for depot in depots:

        # ----------------------------------------------------
        # Vehicle fleet information
        # ----------------------------------------------------

        vehicle_summary = (
            get_depot_vehicle_summary(
                db,
                depot.id,
            )
        )

        transport_validation = (
            calculate_depot_transport_validation(
                transport_required_units,
                vehicle_summary,
            )
        )

        try:

            result = get_accessible_route(
                origin_latitude=float(
                    depot.latitude
                ),
                origin_longitude=float(
                    depot.longitude
                ),
                destination_latitude=float(
                    zone.latitude
                ),
                destination_longitude=float(
                    zone.longitude
                ),
                incidents=incidents,
            )

        except Exception as exc:

            candidates.append(
                {
                    "depot_id": depot.id,
                    "depot_name": depot.name,
                    "city": depot.city,
                    "state": depot.state,
                    "feasible": False,
                    "status": "unavailable",
                    "routing_method": (
                        "OSRM_road_routing"
                    ),
                    "route_coordinates": [],
                    "alternatives_checked": 0,
                    "vehicle_fleet": (
                        vehicle_summary
                    ),
                    **transport_validation,
                    "error": str(exc),
                }
            )

            continue

        candidate = {
            "depot_id": depot.id,
            "depot_name": depot.name,
            "city": depot.city,
            "state": depot.state,

            "origin": {
                "lat": float(
                    depot.latitude
                ),
                "lon": float(
                    depot.longitude
                ),
                "name": depot.city,
            },

            "destination": {
                "lat": float(
                    zone.latitude
                ),
                "lon": float(
                    zone.longitude
                ),
                "name": zone.name,
            },

            "vehicle_fleet": (
                vehicle_summary
            ),

            **transport_validation,

            **result,
        }

        candidates.append(
            candidate
        )

    # --------------------------------------------------------
    # Separate ROAD feasibility from DISPATCH feasibility.
    #
    # A route is not dispatch-ready just because the road is
    # feasible. The selected depot must also have enough
    # available vehicle capacity to carry the exact confirmed
    # Module 1 allocation.
    # --------------------------------------------------------

    route_feasible_candidates = [
        candidate
        for candidate in candidates
        if candidate.get("feasible") is True
    ]

    transport_feasible_candidates = [
        candidate
        for candidate in route_feasible_candidates
        if candidate.get("transport_feasible") is True
    ]

    # --------------------------------------------------------
    # No feasible road route
    # --------------------------------------------------------

    if not route_feasible_candidates:

        return {
            "zone_id": zone.id,
            "zone_name": zone.name,

            "feasible": False,
            "route_feasible": False,
            "transport_feasible": False,

            "selected_depot": None,

            "dispatch_status": "NOT_FEASIBLE",
            "transport_dispatch_status": "NOT_READY",

            "selection_reason": (
                "No active depot has a feasible "
                "road route to the selected zone."
            ),

            "candidates_checked": len(candidates),

            "route_feasible_candidates": 0,
            "transport_feasible_candidates": 0,
            "feasible_candidates": 0,

            "candidates": candidates,
            "incidents": incidents,

            "confirmed_allocations": (
                confirmed_allocations
            ),

            "allocation_summary": (
                transport_summary
            ),

            "transport_required_units": (
                transport_required_units
            ),

            "allocation_data_modified": False,
        }

    # --------------------------------------------------------
    # --------------------------------------------------------
    # DEPOT SELECTION
    #
    # Route & Dispatch must always select the nearest depot whose
    # road route is actually feasible for the selected disaster zone.
    #
    # IMPORTANT:
    # - Vehicle capacity NEVER participates in depot selection.
    # - A capacity shortage only changes dispatch readiness.
    # - This prevents a farther depot with more vehicles from
    #   replacing the geographically/road-nearest depot.
    #
    # Selection priority:
    # 1. Shortest actual OSRM road distance
    # 2. OPEN route
    # 3. Shortest travel time
    # --------------------------------------------------------

    route_feasible_candidates.sort(
        key=lambda item: (
            float(
                item.get(
                    "distance_km",
                    float("inf"),
                )
                or float("inf")
            ),
            0
            if str(item.get("status", "")).lower() == "open"
            else 1,
            float(
                item.get(
                    "travel_time_minutes",
                    float("inf"),
                )
                or float("inf")
            ),
        )
    )

    # ALWAYS select the first road-feasible depot.
    # Do NOT select from transport_feasible_candidates.
    selected = route_feasible_candidates[0]

    # Dispatch readiness is evaluated AFTER depot selection.
    dispatch_selection_available = bool(
        selected.get("transport_feasible") is True
    )

    # --------------------------------------------------------
    # Identify the geographically nearest evaluated depot.
    # This is used only to explain a road-blocked/failed-nearer
    # depot decision; it never changes the selected depot.
    # --------------------------------------------------------

    nearest_depot = min(
        candidates,
        key=lambda item: (
            float(
                item.get(
                    "distance_km",
                    float("inf"),
                )
                or float("inf")
            )
        ),
    )

    depot_changed = (
        selected.get("depot_id")
        != nearest_depot.get("depot_id")
    )

    selected_depot_name = (
        selected.get("depot_name")
        or selected.get("city")
        or "Selected Depot"
    )

    zone_name = (
        zone.name
        or f"Zone {zone.id}"
    )

    if not dispatch_selection_available:
        selection_reason = (
            f"{selected_depot_name} is the nearest road-feasible depot "
            f"for {zone_name}. Its available vehicle capacity is "
            "insufficient for the exact confirmed Module 1 allocation, "
            "so dispatch is NOT READY."
        )

    elif depot_changed:
        nearest_name = (
            nearest_depot.get("depot_name")
            or nearest_depot.get("city")
            or "the nearer depot"
        )

        if nearest_depot.get("feasible") is not True:
            selection_reason = (
                f"{selected_depot_name} was selected for {zone_name} "
                f"because the nearer depot ({nearest_name}) does not "
                "have a feasible road route. Transport capacity is available "
                "and dispatch is READY."
            )
        else:
            selection_reason = (
                f"{selected_depot_name} is the nearest road-feasible depot "
                f"for {zone_name}. Transport capacity is available and "
                "dispatch is READY."
            )

    elif selected.get("status") == "damaged":

        selection_reason = (
            f"{selected_depot_name} is the nearest road-feasible depot "
            f"for {zone_name}. The selected route is marked damaged, "
            "but remains road-feasible."
        )

    elif selected.get("rerouted"):

        selection_reason = (
            f"{selected_depot_name} is the nearest road-feasible depot "
            f"for {zone_name}. An OSRM alternative route was selected "
            "after road accessibility validation."
        )

    else:

        selection_reason = (
            f"{selected_depot_name} is the nearest road-feasible depot "
            f"for {zone_name}. The route and transport capacity are "
            "feasible for the exact confirmed Module 1 allocation."
        )

    # --------------------------------------------------------
    # Selected depot vehicle information
    # --------------------------------------------------------

    selected_vehicle_fleet = (
        selected.get(
            "vehicle_fleet"
        )
        or {}
    )

    # --------------------------------------------------------
    # Selected vehicles for the dispatch
    # --------------------------------------------------------
    # Build a read-only selection from the available fleet.
    # This does NOT update vehicle or Module 1 allocation records.
    # Multiple physical vehicles of the same type are represented
    # by one entry with quantity_used.
    vehicles_required = int(
        selected.get("vehicles_required") or 0
    )

    selected_vehicles = []
    remaining_vehicles = vehicles_required

    for vehicle in selected_vehicle_fleet.get("vehicles", []):
        if remaining_vehicles <= 0:
            break

        available_quantity = int(
            vehicle.get("available_quantity", 0) or 0
        )
        quantity_used = min(
            available_quantity,
            remaining_vehicles,
        )

        if quantity_used > 0:
            selected_vehicles.append(
                {
                    "vehicle_id": vehicle.get("vehicle_id"),
                    "vehicle_code": vehicle.get("vehicle_code"),
                    "vehicle_type": vehicle.get("vehicle_type"),
                    "capacity_units": float(
                        vehicle.get("capacity_units", 0) or 0
                    ),
                    "quantity_used": quantity_used,
                    "status": vehicle.get("status"),
                }
            )
            remaining_vehicles -= quantity_used

    vehicle_selection_feasible = (
        remaining_vehicles == 0
        if vehicles_required > 0
        else True
    )

    # --------------------------------------------------------
    # Dispatch transport status
    # --------------------------------------------------------

    selected_vehicle_fleet = (
        selected.get(
            "vehicle_fleet"
        )
        or {}
    )

    transport_capacity_status = (
        selected.get(
            "transport_capacity_status",
            "INSUFFICIENT",
        )
    )

    transport_dispatch_status = (
        selected.get(
            "transport_dispatch_status",
            "NOT_READY",
        )
    )

    transport_feasible = bool(
        selected.get(
            "transport_feasible",
            False,
        )
    )

    # Dispatch is READY only when the route is feasible AND the
    # confirmed Module 1 allocation can be carried by the selected
    # depot's available fleet.
    route_feasible = bool(
        selected.get("feasible") is True
    )

    dispatch_status = (
        "DISPATCH_READY"
        if route_feasible
        and dispatch_selection_available
        and transport_feasible
        else "NOT_READY"
    )

    # --------------------------------------------------------
    # Final response
    # --------------------------------------------------------

    return {
        "zone_id": zone.id,

        "zone_name": zone.name,

        "feasible": (
            route_feasible
        ),

        "dispatch_status": (
            dispatch_status
        ),

        "selected_depot": selected,

        "selected_depot_id": selected.get(
            "depot_id"
        ),

        "selected_depot_name": selected.get(
            "depot_name"
        ),

        "nearest_depot_id": (
            nearest_depot.get(
                "depot_id"
            )
        ),

        "depot_changed": (
            depot_changed
        ),

        "selection_reason": (
            selection_reason
        ),

        "candidates_checked": len(
            candidates
        ),

        "route_feasible": route_feasible,

        "route_feasible_candidates": len(
            route_feasible_candidates
        ),

        "transport_feasible_candidates": len(
            transport_feasible_candidates
        ),

        "feasible_candidates": len(
            route_feasible_candidates
        ),

        "dispatch_selection_available": (
            dispatch_selection_available
        ),

        "candidates": candidates,

        "incidents": incidents,

        # ----------------------------------------------------
        # Module 1 allocation consumption
        # ----------------------------------------------------

        "confirmed_allocations": (
            confirmed_allocations
        ),

        "allocation_summary": (
            transport_summary
        ),

        # ----------------------------------------------------
        # Module 2 transport information
        # ----------------------------------------------------

        "vehicle_fleet": (
            selected_vehicle_fleet
        ),

        "vehicle_available": (
            selected_vehicle_fleet.get(
                "vehicle_available",
                False,
            )
        ),

        "available_vehicle_count": (
            selected_vehicle_fleet.get(
                "available_vehicle_count",
                0,
            )
        ),

        "available_vehicle_capacity_units": (
            selected_vehicle_fleet.get(
                "available_capacity_units",
                0,
            )
        ),

        "transport_required_units": (
            transport_required_units
        ),

        "vehicles_required": (
            selected.get(
                "vehicles_required"
            )
        ),

        "selected_vehicles": selected_vehicles,

        "vehicle_selection_feasible": vehicle_selection_feasible,

        "transport_capacity_status": (
            transport_capacity_status
        ),

        "transport_dispatch_status": (
            transport_dispatch_status
        ),

        "transport_feasible": (
            transport_feasible
        ),

        "capacity_mapping_note": (
            "Transport requirement is calculated from "
            "the exact confirmed Module 1 allocated "
            "quantity. Module 2 does not modify the "
            "allocation records."
        ),

        "depot_selection_note": (
            "Depot selection is based on the nearest "
            "road-feasible route for the selected zone. "
            "Vehicle capacity is validated only after the "
            "depot is selected; insufficient capacity makes "
            "dispatch NOT READY and never replaces the selected "
            "nearest road-feasible depot."
        ),

        # ----------------------------------------------------
        # Module 1 protection
        # ----------------------------------------------------

        "allocation_data_modified": False,
    }