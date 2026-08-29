from typing import List

from fastapi import (
    APIRouter,
    Depends,
    HTTPException,
)

from sqlalchemy.orm import Session

from app.database import get_db

from app.schemas.mission import (
    MissionCreate,
    MissionResponse,
    MissionAllocationCreate,
    MissionAllocationResponse,
    MissionVehicleCreate,
    MissionVehicleResponse,
    MissionStatusUpdate,
    MissionPriorityOverride,
    MissionDetailResponse,
    MissionDispatchRouteRequest,
)

from app.models.mission import (
    Mission,
    MissionAllocation,
    MissionVehicle,
)

from app.services.mission_service import (
    create_mission,
    get_mission,
    get_missions,
    update_mission_status,
    apply_priority_override,
    dispatch_mission_route,
    assign_mission_team,
    validate_mission_dispatch,
    get_mission_tracking,
)


router = APIRouter(
    prefix="/api/missions",
    tags=["Missions"],
)


@router.get(
    "/",
    response_model=List[MissionResponse],
)
def list_missions(
    db: Session = Depends(get_db),
):
    return get_missions(db)

@router.get(
    "/{mission_id}/tracking",
    summary="Get mission tracking information",
)
def track_mission(
    mission_id: int,
    db: Session = Depends(get_db),
):
    try:
        return get_mission_tracking(
            db,
            mission_id,
        )

    except ValueError as exc:
        raise HTTPException(
            status_code=404,
            detail=str(exc),
        )
@router.get(
    "/{mission_id}",
    response_model=MissionDetailResponse,
)
def get_mission_by_id(
    mission_id: int,
    db: Session = Depends(get_db),
):
    mission = get_mission(
        db,
        mission_id,
    )

    if not mission:
        raise HTTPException(
            status_code=404,
            detail=f"Mission {mission_id} not found",
        )

    allocations = (
        db.query(MissionAllocation)
        .filter(
            MissionAllocation.mission_id
            == mission_id
        )
        .all()
    )

    vehicles = (
        db.query(MissionVehicle)
        .filter(
            MissionVehicle.mission_id
            == mission_id
        )
        .all()
    )

    return {
        **{
            column.name: getattr(
                mission,
                column.name,
            )
            for column in Mission.__table__.columns
        },
        "allocations": allocations,
        "vehicles": vehicles,
    }


@router.post(
    "/",
    response_model=MissionResponse,
    status_code=201,
)
def create_new_mission(
    payload: MissionCreate,
    db: Session = Depends(get_db),
):
    try:
        mission = create_mission(
            db,
            zone_id=payload.zone_id,
            team_id=payload.team_id,
            priority_level=payload.priority_level,
            priority_score=payload.priority_score,
            priority_override=payload.priority_override,
            selected_depot_id=payload.selected_depot_id,
            status=payload.status,
            allocation_ids=payload.allocation_ids,
            vehicle_items=[
                item.model_dump()
                for item in payload.vehicle_items
            ],
        )

        return mission

    except ValueError as exc:
        raise HTTPException(
            status_code=400,
            detail=str(exc),
        )


@router.post(
    "/{mission_id}/dispatch-route",
)
def calculate_mission_dispatch_route(
    mission_id: int,
    payload: MissionDispatchRouteRequest,
    db: Session = Depends(get_db),
):
    try:
        return dispatch_mission_route(
            db=db,
            mission_id=mission_id,
            incidents=[
                incident.model_dump()
                for incident in payload.incidents
            ],
        )

    except ValueError as exc:
        raise HTTPException(
            status_code=400,
            detail=str(exc),
        )


@router.put(
    "/{mission_id}/status",
)
def change_mission_status(
    mission_id: int,
    payload: MissionStatusUpdate,
    db: Session = Depends(get_db),
):
    try:
        mission = update_mission_status(
            db,
            mission_id,
            payload.status,
        )

        return {
            "message": "Mission status updated",
            "mission_id": mission.id,
            "status": mission.status,
        }

    except ValueError as exc:
        raise HTTPException(
            status_code=400,
            detail=str(exc),
        )


@router.put(
    "/{mission_id}/priority-override",
    response_model=MissionResponse,
)
def override_mission_priority(
    mission_id: int,
    payload: MissionPriorityOverride,
    db: Session = Depends(get_db),
):
    try:
        return apply_priority_override(
            db,
            mission_id,
            payload.priority_level,
            payload.priority_score,
            payload.commander_name,
            payload.override_reason,
            payload.commander_authorized,
        )

    except ValueError as exc:
        raise HTTPException(
            status_code=400,
            detail=str(exc),
        )


@router.put(
    "/{mission_id}/team",
    response_model=MissionResponse,
    summary="Assign field team to mission",
)
def assign_team_to_mission(
    mission_id: int,
    team_id: int,
    db: Session = Depends(get_db),
):
    try:
        return assign_mission_team(
            db,
            mission_id,
            team_id,
        )

    except ValueError as exc:
        raise HTTPException(
            status_code=400,
            detail=str(exc),
        )


@router.get(
    "/{mission_id}/dispatch-validation",
    summary="Validate mission dispatch readiness",
)
def check_mission_dispatch_validation(
    mission_id: int,
    db: Session = Depends(get_db),
):
    try:
        return validate_mission_dispatch(
            db,
            mission_id,
        )

    except ValueError as exc:
        raise HTTPException(
            status_code=400,
            detail=str(exc),
        )


@router.post(
    "/{mission_id}/allocations",
    response_model=MissionAllocationResponse,
    status_code=201,
)
def attach_allocation(
    mission_id: int,
    payload: MissionAllocationCreate,
    db: Session = Depends(get_db),
):
    mission = get_mission(
        db,
        mission_id,
    )

    if not mission:
        raise HTTPException(
            status_code=404,
            detail=f"Mission {mission_id} not found",
        )

    allocation = (
        db.query(MissionAllocation)
        .filter(
            MissionAllocation.mission_id
            == mission_id,
            MissionAllocation.allocation_id
            == payload.allocation_id,
        )
        .first()
    )

    if allocation:
        raise HTTPException(
            status_code=409,
            detail="Allocation already attached",
        )

    from app.models.allocation import Allocation

    source = (
        db.query(Allocation)
        .filter(
            Allocation.id
            == payload.allocation_id
        )
        .first()
    )

    if not source:
        raise HTTPException(
            status_code=404,
            detail=(
                f"Allocation "
                f"{payload.allocation_id} not found"
            ),
        )

    if source.zone_id != mission.zone_id:
        raise HTTPException(
            status_code=400,
            detail=(
                "Allocation does not belong "
                "to the mission zone"
            ),
        )

    link = MissionAllocation(
        mission_id=mission_id,
        allocation_id=payload.allocation_id,
    )

    db.add(link)
    db.commit()
    db.refresh(link)

    return link


@router.post(
    "/{mission_id}/vehicles",
    response_model=MissionVehicleResponse,
    status_code=201,
)
def attach_vehicle(
    mission_id: int,
    payload: MissionVehicleCreate,
    db: Session = Depends(get_db),
):
    mission = get_mission(
        db,
        mission_id,
    )

    if not mission:
        raise HTTPException(
            status_code=404,
            detail=f"Mission {mission_id} not found",
        )

    if mission.status in {
        "delivered",
        "completed",
        "cancelled",
    }:
        raise HTTPException(
            status_code=400,
            detail=(
                f"Mission {mission_id} is already "
                f"{mission.status}"
            ),
        )

    vehicle = (
        db.query(MissionVehicle)
        .filter(
            MissionVehicle.mission_id
            == mission_id,
            MissionVehicle.vehicle_id
            == payload.vehicle_id,
        )
        .first()
    )

    if vehicle:
        raise HTTPException(
            status_code=409,
            detail="Vehicle already attached",
        )

    from app.models.vehicle import Vehicle

    source = (
        db.query(Vehicle)
        .filter(
            Vehicle.id
            == payload.vehicle_id
        )
        .first()
    )

    if not source:
        raise HTTPException(
            status_code=404,
            detail=(
                f"Vehicle "
                f"{payload.vehicle_id} not found"
            ),
        )

    if source.status not in {
        "available",
        "standby",
    }:
        raise HTTPException(
            status_code=400,
            detail="Vehicle is not available",
        )

    if payload.quantity > (
        source.available_quantity or 0
    ):
        raise HTTPException(
            status_code=400,
            detail=(
                "Vehicle quantity exceeds "
                "availability"
            ),
        )

    conflicting_mission = (
        db.query(MissionVehicle)
        .join(
            Mission,
            Mission.id
            == MissionVehicle.mission_id,
        )
        .filter(
            MissionVehicle.vehicle_id
            == payload.vehicle_id,
            MissionVehicle.mission_id
            != mission_id,
            Mission.status.notin_(
                [
                    "delivered",
                    "completed",
                    "cancelled",
                ]
            ),
        )
        .first()
    )

    if conflicting_mission:
        raise HTTPException(
            status_code=409,
            detail=(
                f"Vehicle "
                f"{payload.vehicle_id} "
                "is already assigned to "
                f"active mission "
                f"{conflicting_mission.mission_id}"
            ),
        )

    link = MissionVehicle(
        mission_id=mission_id,
        vehicle_id=payload.vehicle_id,
        quantity=payload.quantity,
    )

    db.add(link)
    db.commit()
    db.refresh(link)

    return link