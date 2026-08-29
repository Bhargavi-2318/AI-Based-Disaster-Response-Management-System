from typing import Any, Dict, List, Optional
from datetime import datetime

from sqlalchemy.orm import Session

from app.models.allocation import Allocation
from app.models.event import FieldTeam
from app.models.depot import Depot
from app.models.mission import (
    Mission,
    MissionAllocation,
    MissionVehicle,
    MissionStatusHistory,
    MissionPriorityHistory,
)
from app.models.vehicle import Vehicle
from app.models.zone import DisasterZone

from app.services.priority_service import (
    calculate_ai_priority,
)

from app.routers.road_accessibility_router import (
    DispatchRouteRequest,
    RoadIncident,
    dispatch_route,
)


VALID_PRIORITIES = {
    "low",
    "medium",
    "high",
    "critical",
}


VALID_MISSION_STATUSES = {
    "planned",
    "dispatched",
    "in_transit",
    "delivered",
    "completed",
    "cancelled",
}


def generate_mission_code(
    db: Session,
) -> str:

    count = (
        db.query(Mission).count()
        + 1
    )

    while True:

        code = f"MIS-{count:04d}"

        exists = (
            db.query(Mission)
            .filter(
                Mission.mission_code
                == code
            )
            .first()
        )

        if not exists:
            return code

        count += 1


def validate_zone(
    db: Session,
    zone_id: int,
) -> DisasterZone:

    zone = (
        db.query(DisasterZone)
        .filter(
            DisasterZone.id
            == zone_id
        )
        .first()
    )

    if not zone:
        raise ValueError(
            f"Disaster zone {zone_id} not found"
        )

    if not zone.is_active:
        raise ValueError(
            f"Disaster zone {zone_id} is not active"
        )

    return zone


def validate_team(
    db: Session,
    team_id: Optional[int],
) -> Optional[FieldTeam]:

    if team_id is None:
        return None

    team = (
        db.query(FieldTeam)
        .filter(
            FieldTeam.id
            == team_id
        )
        .first()
    )

    if not team:
        raise ValueError(
            f"Field team {team_id} not found"
        )

    if team.status == "offline":
        raise ValueError(
            f"Field team {team_id} is offline"
        )

    return team


def validate_depot(
    db: Session,
    depot_id: Optional[int],
) -> Optional[Depot]:

    if depot_id is None:
        return None

    depot = (
        db.query(Depot)
        .filter(
            Depot.id
            == depot_id
        )
        .first()
    )

    if not depot:
        raise ValueError(
            f"Depot {depot_id} not found"
        )

    return depot


def validate_allocations(
    db: Session,
    allocation_ids: List[int],
    zone_id: int,
) -> List[Allocation]:

    if not allocation_ids:
        return []

    allocations = (
        db.query(Allocation)
        .filter(
            Allocation.id.in_(
                allocation_ids
            )
        )
        .all()
    )

    found_ids = {
        allocation.id
        for allocation in allocations
    }

    missing_ids = [
        allocation_id
        for allocation_id in allocation_ids
        if allocation_id
        not in found_ids
    ]

    if missing_ids:
        raise ValueError(
            f"Allocation(s) not found: "
            f"{missing_ids}"
        )

    invalid_zone = [
        allocation.id
        for allocation in allocations
        if allocation.zone_id
        != zone_id
    ]

    if invalid_zone:
        raise ValueError(
            "Allocation(s) do not belong "
            f"to zone {zone_id}: "
            f"{invalid_zone}"
        )

    return allocations


def validate_vehicles(
    db: Session,
    vehicle_items: List[
        Dict[str, Any]
    ],
) -> List[Dict[str, Any]]:

    if not vehicle_items:
        return []

    vehicle_ids = [
        int(item["vehicle_id"])
        for item in vehicle_items
    ]

    vehicles = (
        db.query(Vehicle)
        .filter(
            Vehicle.id.in_(
                vehicle_ids
            )
        )
        .all()
    )

    vehicle_map = {
        vehicle.id: vehicle
        for vehicle in vehicles
    }

    result = []

    for item in vehicle_items:

        vehicle_id = int(
            item["vehicle_id"]
        )

        quantity = int(
            item.get(
                "quantity",
                1,
            )
        )

        if quantity <= 0:
            raise ValueError(
                "Vehicle quantity must be "
                "greater than zero for "
                f"vehicle {vehicle_id}"
            )

        vehicle = vehicle_map.get(
            vehicle_id
        )

        if not vehicle:
            raise ValueError(
                f"Vehicle {vehicle_id} not found"
            )

        if vehicle.status not in {
            "available",
            "standby",
        }:
            raise ValueError(
                f"Vehicle {vehicle_id} "
                "is not available"
            )

        if quantity > (
            vehicle.available_quantity
            or 0
        ):
            raise ValueError(
                f"Vehicle {vehicle_id} "
                "quantity exceeds "
                "available fleet quantity"
            )

        result.append(
            {
                "vehicle": vehicle,
                "quantity": quantity,
            }
        )

    return result


def create_mission(
    db: Session,
    *,
    zone_id: int,
    team_id: Optional[int] = None,
    priority_level: str = "medium",
    priority_score: float = 0.0,
    priority_override: bool = False,
    selected_depot_id: Optional[int] = None,
    status: str = "planned",
    allocation_ids: Optional[
        List[int]
    ] = None,
    vehicle_items: Optional[
        List[Dict[str, Any]]
    ] = None,
) -> Mission:

    priority = (
        priority_level
        .lower()
        .strip()
    )

    if priority not in VALID_PRIORITIES:
        raise ValueError(
            "Invalid priority level. "
            "Use: low, medium, "
            "high, critical"
        )

    mission_status = (
        status
        .lower()
        .strip()
    )

    if (
        mission_status
        not in VALID_MISSION_STATUSES
    ):
        raise ValueError(
            "Invalid mission status. "
            "Use: planned, dispatched, "
            "in_transit, delivered, "
            "completed, cancelled"
        )

    zone = validate_zone(
        db,
        zone_id,
    )

    ai_priority = calculate_ai_priority(
        db,
        zone,
    )

    validate_team(
        db,
        team_id,
    )

    validate_depot(
        db,
        selected_depot_id,
    )

    allocations = validate_allocations(
        db,
        allocation_ids or [],
        zone_id,
    )

    vehicles = validate_vehicles(
        db,
        vehicle_items or [],
    )

    mission = Mission(
        mission_code=generate_mission_code(
            db
        ),
        zone_id=zone_id,
        team_id=team_id,
        priority_level=priority,
        priority_score=max(
            0.0,
            float(priority_score),
        ),
        priority_override=bool(
            priority_override
        ),
        ai_priority_level=ai_priority[
            "ai_priority_level"
        ],
        ai_priority_score=ai_priority[
            "ai_priority_score"
        ],
        status=mission_status,
        selected_depot_id=selected_depot_id,
    )

    db.add(mission)
    db.flush()

    for allocation in allocations:

        db.add(
            MissionAllocation(
                mission_id=mission.id,
                allocation_id=allocation.id,
            )
        )

    for item in vehicles:

        db.add(
            MissionVehicle(
                mission_id=mission.id,
                vehicle_id=item[
                    "vehicle"
                ].id,
                quantity=item[
                    "quantity"
                ],
            )
        )

    db.commit()
    db.refresh(mission)

    return mission


def get_mission(
    db: Session,
    mission_id: int,
) -> Optional[Mission]:

    return (
        db.query(Mission)
        .filter(
            Mission.id
            == mission_id
        )
        .first()
    )


def get_missions(
    db: Session,
) -> List[Mission]:

    return (
        db.query(Mission)
        .order_by(
            Mission.id.asc()
        )
        .all()
    )


def assign_mission_team(
    db: Session,
    mission_id: int,
    team_id: int,
) -> Mission:

    mission = get_mission(
        db,
        mission_id,
    )

    if not mission:
        raise ValueError(
            f"Mission {mission_id} not found"
        )

    if mission.status in {
        "completed",
        "cancelled",
    }:
        raise ValueError(
            f"Mission {mission_id} is already "
            f"{mission.status}"
        )

    team = (
        db.query(FieldTeam)
        .filter(
            FieldTeam.id == team_id
        )
        .first()
    )

    if not team:
        raise ValueError(
            f"Team {team_id} not found"
        )

    if team.status == "offline":
        raise ValueError(
            f"Team {team_id} is offline"
        )

    if (team.members or 0) <= 0:
        raise ValueError(
            f"Team {team_id} has no available personnel"
        )

    mission.team_id = team.id

    db.commit()
    db.refresh(mission)

    return mission


def update_mission_status(
    db: Session,
    mission_id: int,
    status: str,
) -> Mission:

    mission = get_mission(
        db,
        mission_id,
    )

    if not mission:
        raise ValueError(
            f"Mission {mission_id} not found"
        )

    new_status = (
        status
        .lower()
        .strip()
    )

    if (
        new_status
        not in VALID_MISSION_STATUSES
    ):
        raise ValueError(
            "Invalid mission status. "
            "Use: planned, dispatched, "
            "in_transit, delivered, "
            "completed, cancelled"
        )

    old_status = mission.status

    if old_status == new_status:
        return mission

    now = datetime.utcnow()

    mission.status = new_status

    if new_status == "dispatched":

        if mission.started_at is None:
            mission.started_at = now

    elif new_status == "in_transit":

        if mission.started_at is None:
            mission.started_at = now

    elif new_status == "delivered":

        if mission.started_at is None:
            mission.started_at = now

        if mission.completed_at is None:
            mission.completed_at = now

    elif new_status == "completed":

        if mission.started_at is None:
            mission.started_at = now

        if mission.completed_at is None:
            mission.completed_at = now

    elif new_status == "cancelled":

        if mission.completed_at is None:
            mission.completed_at = now

    history = MissionStatusHistory(
        mission_id=mission.id,
        status=new_status,
        changed_at=now,
    )

    db.add(history)

    db.commit()
    db.refresh(mission)

    return mission


def validate_mission_dispatch(
    db: Session,
    mission_id: int,
) -> Dict[str, Any]:

    mission = get_mission(
        db,
        mission_id,
    )

    if not mission:
        raise ValueError(
            f"Mission {mission_id} not found"
        )

    checks = {
        "priority": False,
        "team": False,
        "vehicle": False,
        "allocation": False,
        "route": False,
        "depot": False,
    }

    errors = []

    if (
        mission.priority_level
        not in VALID_PRIORITIES
    ):
        errors.append(
            "Invalid mission priority"
        )
    else:
        checks["priority"] = True

    if mission.team_id is None:

        errors.append(
            "No field team assigned"
        )

    else:

        team = (
            db.query(FieldTeam)
            .filter(
                FieldTeam.id
                == mission.team_id
            )
            .first()
        )

        if not team:

            errors.append(
                "Assigned field team "
                "not found"
            )

        elif team.status == "offline":

            errors.append(
                "Assigned field team "
                "is offline"
            )

        elif (team.members or 0) <= 0:

            errors.append(
                "Assigned field team "
                "has no personnel"
            )

        else:

            checks["team"] = True

    vehicles = (
        db.query(MissionVehicle)
        .filter(
            MissionVehicle.mission_id
            == mission.id
        )
        .all()
    )

    if not vehicles:

        errors.append(
            "No vehicle assigned"
        )

    else:

        vehicle_valid = True

        for item in vehicles:

            vehicle = (
                db.query(Vehicle)
                .filter(
                    Vehicle.id
                    == item.vehicle_id
                )
                .first()
            )

            if not vehicle:

                errors.append(
                    f"Vehicle "
                    f"{item.vehicle_id} "
                    "not found"
                )

                vehicle_valid = False
                continue

            if vehicle.status not in {
                "available",
                "standby",
            }:

                errors.append(
                    f"Vehicle "
                    f"{vehicle.id} "
                    "is not available"
                )

                vehicle_valid = False

            if item.quantity <= 0:

                errors.append(
                    f"Invalid quantity "
                    f"for vehicle "
                    f"{vehicle.id}"
                )

                vehicle_valid = False

            elif item.quantity > (
                vehicle.available_quantity
                or 0
            ):

                errors.append(
                    f"Vehicle "
                    f"{vehicle.id} "
                    "quantity exceeds "
                    "availability"
                )

                vehicle_valid = False

        checks["vehicle"] = vehicle_valid

    allocations = (
        db.query(MissionAllocation)
        .filter(
            MissionAllocation.mission_id
            == mission.id
        )
        .all()
    )

    if not allocations:

        errors.append(
            "No Module 1 allocations "
            "attached"
        )

    else:

        allocation_valid = True

        for link in allocations:

            allocation = (
                db.query(Allocation)
                .filter(
                    Allocation.id
                    == link.allocation_id
                )
                .first()
            )

            if not allocation:

                errors.append(
                    f"Allocation "
                    f"{link.allocation_id} "
                    "not found"
                )

                allocation_valid = False
                continue

            if (
                allocation.zone_id
                != mission.zone_id
            ):

                errors.append(
                    f"Allocation "
                    f"{allocation.id} "
                    "does not belong "
                    "to mission zone"
                )

                allocation_valid = False

        checks["allocation"] = (
            allocation_valid
        )

    if mission.selected_depot_id is None:

        errors.append(
            "No source depot selected"
        )

    else:

        depot = (
            db.query(Depot)
            .filter(
                Depot.id
                == mission.selected_depot_id
            )
            .first()
        )

        if not depot:

            errors.append(
                "Selected depot not found"
            )

        else:

            checks["depot"] = True

    if (
        mission.route_distance_km is None
        or mission.route_duration_minutes
        is None
    ):

        errors.append(
            "Optimized route information "
            "is missing"
        )

    elif (
        mission.route_distance_km <= 0
        or mission.route_duration_minutes
        <= 0
    ):

        errors.append(
            "Invalid route distance "
            "or duration"
        )

    else:

        checks["route"] = True

    ready = all(
        checks.values()
    )

    return {
        "mission_id": mission.id,
        "mission_code": mission.mission_code,
        "ready_for_dispatch": ready,
        "checks": checks,
        "errors": errors,
        "status": mission.status,
        "priority_level": mission.priority_level,
        "team_id": mission.team_id,
        "selected_depot_id": (
            mission.selected_depot_id
        ),
        "route_distance_km": (
            mission.route_distance_km
        ),
        "route_duration_minutes": (
            mission.route_duration_minutes
        ),
        "allocation_count": len(
            allocations
        ),
        "vehicle_count": len(
            vehicles
        ),
    }


def apply_priority_override(
    db: Session,
    mission_id: int,
    priority_level: str,
    priority_score: float,
    commander_name: Optional[str] = None,
    override_reason: Optional[str] = None,
    commander_authorized: bool = False,
) -> Mission:

    mission = get_mission(
        db,
        mission_id,
    )

    if not mission:
        raise ValueError(
            f"Mission {mission_id} not found"
        )

    if not commander_authorized:
        raise ValueError(
            "Commander authorization is required "
            "for priority override"
        )

    if not commander_name:
        raise ValueError(
            "Commander name is required "
            "for priority override"
        )

    priority = (
        priority_level
        .lower()
        .strip()
    )

    if priority not in VALID_PRIORITIES:
        raise ValueError(
            "Invalid priority level. "
            "Use: low, medium, "
            "high, critical"
        )

    original_priority_level = (
        mission.priority_level
    )

    original_priority_score = float(
        mission.priority_score or 0.0
    )

    new_priority_score = max(
        0.0,
        float(priority_score),
    )

    history = MissionPriorityHistory(
        mission_id=mission.id,
        original_priority_level=(
            original_priority_level
        ),
        original_priority_score=(
            original_priority_score
        ),
        new_priority_level=priority,
        new_priority_score=new_priority_score,
        commander_name=commander_name,
        override_reason=override_reason,
        changed_at=datetime.utcnow(),
    )

    mission.priority_level = priority

    mission.priority_score = (
        new_priority_score
    )

    mission.priority_override = True

    db.add(history)

    db.commit()
    db.refresh(mission)

    return mission



def get_mission_tracking(
    db: Session,
    mission_id: int,
) -> Dict[str, Any]:
    """Return a read-only mission tracking snapshot.

    Module 3 consumes existing team, vehicle, depot, zone and route
    information. It does not modify Module 1 allocations or Module 2
    routing data.
    """
    mission = get_mission(db, mission_id)

    if not mission:
        raise ValueError(
            f"Mission {mission_id} not found"
        )

    zone = validate_zone(db, mission.zone_id)

    team = None
    if mission.team_id is not None:
        team = (
            db.query(FieldTeam)
            .filter(FieldTeam.id == mission.team_id)
            .first()
        )

    mission_vehicles = (
        db.query(MissionVehicle)
        .filter(MissionVehicle.mission_id == mission.id)
        .all()
    )

    vehicles = []
    for assignment in mission_vehicles:
        vehicle = (
            db.query(Vehicle)
            .filter(Vehicle.id == assignment.vehicle_id)
            .first()
        )
        if not vehicle:
            continue

        depot = (
            db.query(Depot)
            .filter(Depot.id == vehicle.depot_id)
            .first()
        )

        vehicles.append({
            "vehicle_id": vehicle.id,
            "vehicle_code": vehicle.vehicle_code,
            "vehicle_type": vehicle.vehicle_type,
            "quantity": assignment.quantity,
            "capacity_units": vehicle.capacity_units,
            "status": vehicle.status,
            "depot": (
                {
                    "id": depot.id,
                    "name": depot.name,
                    "latitude": depot.latitude,
                    "longitude": depot.longitude,
                }
                if depot
                else None
            ),
        })

    source_depot = None
    if mission.selected_depot_id is not None:
        depot = (
            db.query(Depot)
            .filter(Depot.id == mission.selected_depot_id)
            .first()
        )
        if depot:
            source_depot = {
                "id": depot.id,
                "name": depot.name,
                "latitude": depot.latitude,
                "longitude": depot.longitude,
            }

    destination = {
        "zone_id": zone.id,
        "zone_name": zone.name,
        "latitude": zone.latitude,
        "longitude": zone.longitude,
        "disaster_type": zone.disaster_type,
        "severity": zone.severity,
    }

    team_payload = None
    if team:
        team_payload = {
            "id": team.id,
            "team_code": team.team_code,
            "team_name": team.team_name,
            "members": team.members,
            "status": team.status,
            "current_lat": team.current_lat,
            "current_lon": team.current_lon,
            "location_txt": team.location_txt,
            "last_known_position": {
                "latitude": team.current_lat,
                "longitude": team.current_lon,
                "location": team.location_txt,
                "updated_at": (
                    team.updated_at.isoformat()
                    if team.updated_at is not None
                    else None
                ),
            },
        }

    # For active missions, ETA is based on the existing Module 2 route
    # duration. For delivered/completed missions, ETA is zero and the
    # arrival timestamp is the actual completion timestamp.
    is_delivered = mission.status in {
        "delivered",
        "completed",
    }

    route_duration = mission.route_duration_minutes
    started_at = mission.started_at
    completed_at = mission.completed_at

    if is_delivered and completed_at is None:
        delivered_history = (
            db.query(MissionStatusHistory)
            .filter(
                MissionStatusHistory.mission_id == mission.id,
                MissionStatusHistory.status.in_([
                    "delivered",
                    "completed",
                ]),
            )
            .order_by(
                MissionStatusHistory.changed_at.desc()
            )
            .first()
        )
        if delivered_history is not None:
            completed_at = delivered_history.changed_at

    if is_delivered:
        eta_minutes = 0.0
        estimated_arrival_at = (
            completed_at.isoformat()
            if completed_at is not None
            else None
        )
        tracking_position = {
            "latitude": zone.latitude,
            "longitude": zone.longitude,
            "location": zone.name,
            "updated_at": estimated_arrival_at,
        }
    else:
        eta_minutes = (
            float(route_duration)
            if route_duration is not None
            else None
        )
        estimated_arrival_at = None
        if (
            started_at is not None
            and route_duration is not None
        ):
            from datetime import timedelta
            estimated_arrival_at = (
                started_at
                + timedelta(minutes=float(route_duration))
            ).isoformat()

        if team:
            tracking_position = {
                "latitude": team.current_lat,
                "longitude": team.current_lon,
                "location": team.location_txt,
                "updated_at": (
                    team.updated_at.isoformat()
                    if team.updated_at is not None
                    else None
                ),
            }
        else:
            tracking_position = None

    return {
        "mission_id": mission.id,
        "mission_code": mission.mission_code,
        "status": mission.status,
        "priority_level": mission.priority_level,
        "priority_score": mission.priority_score,
        "destination": destination,
        "team": team_payload,
        "vehicles": vehicles,
        "route": {
            "source_depot": source_depot,
            "destination_zone": {
                "id": zone.id,
                "name": zone.name,
                "latitude": zone.latitude,
                "longitude": zone.longitude,
            },
            "distance_km": mission.route_distance_km,
            "duration_minutes": mission.route_duration_minutes,
        },
        "tracking": {
            "last_known_position": tracking_position,
            "eta_minutes": eta_minutes,
            "estimated_arrival_at": estimated_arrival_at,
            "started_at": (
                started_at.isoformat()
                if started_at is not None
                else None
            ),
            "completed_at": (
                completed_at.isoformat()
                if completed_at is not None
                else None
            ),
        },
    }


def dispatch_mission_route(
    db: Session,
    mission_id: int,
    incidents: Optional[
        List[Dict[str, Any]]
    ] = None,
) -> Dict[str, Any]:

    mission = get_mission(
        db,
        mission_id,
    )

    if not mission:
        raise ValueError(
            f"Mission {mission_id} not found"
        )

    if mission.status in {
        "completed",
        "cancelled",
    }:
        raise ValueError(
            f"Mission {mission_id} "
            f"is already "
            f"{mission.status}"
        )

    incident_models = []

    for item in incidents or []:

        incident_models.append(
            RoadIncident.model_validate(
                item
            )
        )

    request = DispatchRouteRequest(
        zone_id=mission.zone_id,
        incidents=incident_models,
    )

    result = dispatch_route(
        request=request,
        db=db,
    )

    if not result.get(
        "dispatch_selection_available",
        False,
    ):

        return {
            "mission_id": mission.id,
            "mission_code": (
                mission.mission_code
            ),
            "dispatch_status": result.get(
                "dispatch_status",
                "NOT_READY",
            ),
            "route_feasible": result.get(
                "route_feasible",
                False,
            ),
            "transport_feasible": result.get(
                "transport_feasible",
                False,
            ),
            "selected_depot": result.get(
                "selected_depot"
            ),
            "selection_reason": result.get(
                "selection_reason"
            ),
            "routing_result": result,
            "mission_updated": False,
        }

    selected_depot = result.get(
        "selected_depot"
    )

    if not selected_depot:
        raise ValueError(
            "Dispatch route is ready but "
            "no selected depot was returned"
        )

    selected_depot_id = (
        selected_depot.get(
            "depot_id"
        )
    )

    if selected_depot_id is None:
        raise ValueError(
            "Selected depot ID is missing "
            "from dispatch route result"
        )

    distance_km = selected_depot.get(
        "distance_km"
    )

    duration_minutes = (
        selected_depot.get(
            "travel_time_minutes"
        )
    )

    mission.selected_depot_id = int(
        selected_depot_id
    )

    mission.route_distance_km = (
        float(distance_km)
        if distance_km is not None
        else None
    )

    mission.route_duration_minutes = (
        float(duration_minutes)
        if duration_minutes
        is not None
        else None
    )

    db.commit()
    db.refresh(mission)

    return {
        "mission_id": mission.id,
        "mission_code": (
            mission.mission_code
        ),
        "dispatch_status": result.get(
            "dispatch_status"
        ),
        "route_feasible": result.get(
            "route_feasible"
        ),
        "transport_feasible": result.get(
            "transport_feasible"
        ),
        "selected_depot": selected_depot,
        "selected_depot_id": (
            mission.selected_depot_id
        ),
        "route_distance_km": (
            mission.route_distance_km
        ),
        "route_duration_minutes": (
            mission.route_duration_minutes
        ),
        "selected_vehicles": result.get(
            "selected_vehicles",
            [],
        ),
        "allocation_summary": result.get(
            "allocation_summary"
        ),
        "confirmed_allocations": result.get(
            "confirmed_allocations",
            [],
        ),
        "selection_reason": result.get(
            "selection_reason"
        ),
        "routing_result": result,
        "mission_updated": True,
        "allocation_data_modified": (
            result.get(
                "allocation_data_modified",
                False,
            )
        ),
    }
