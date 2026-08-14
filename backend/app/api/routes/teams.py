"""
Field Teams API Routes
"""

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session
from typing import List, Optional

from app.database import get_db
from app.models.event import FieldTeam
from app.schemas.team import TeamCreate, TeamResponse

router = APIRouter()


@router.get(
    "/",
    response_model=List[TeamResponse],
    summary="Get all field teams",
)
def list_teams(
    status: Optional[str] = Query(
        None,
        description="deployed / transit / standby / offline",
    ),
    zone_id: Optional[int] = Query(
        None,
        description="Filter teams assigned to a zone",
    ),
    db: Session = Depends(get_db),
):
    query = db.query(FieldTeam)

    if status:
        query = query.filter(
            FieldTeam.status == status.lower()
        )

    if zone_id is not None:
        query = query.filter(
            FieldTeam.zone_id == zone_id
        )

    return query.order_by(FieldTeam.id.asc()).all()


@router.get(
    "/summary",
    summary="Get field team summary",
)
def teams_summary(
    db: Session = Depends(get_db),
):
    teams = db.query(FieldTeam).all()

    return {
        "total": len(teams),
        "deployed": sum(
            1 for t in teams
            if t.status == "deployed"
        ),
        "transit": sum(
            1 for t in teams
            if t.status == "transit"
        ),
        "standby": sum(
            1 for t in teams
            if t.status == "standby"
        ),
        "offline": sum(
            1 for t in teams
            if t.status == "offline"
        ),
        "assigned": sum(
            1 for t in teams
            if t.zone_id is not None
        ),
        "unassigned": sum(
            1 for t in teams
            if t.zone_id is None
        ),
        "members": sum(
            t.members or 0
            for t in teams
        ),
    }


@router.get(
    "/zone/{zone_id}",
    response_model=List[TeamResponse],
    summary="Get teams assigned to a zone",
)
def get_zone_teams(
    zone_id: int,
    db: Session = Depends(get_db),
):
    teams = (
        db.query(FieldTeam)
        .filter(FieldTeam.zone_id == zone_id)
        .order_by(FieldTeam.id.asc())
        .all()
    )

    return teams


@router.get(
    "/{team_id}",
    response_model=TeamResponse,
    summary="Get field team by ID",
)
def get_team(
    team_id: int,
    db: Session = Depends(get_db),
):
    team = (
        db.query(FieldTeam)
        .filter(FieldTeam.id == team_id)
        .first()
    )

    if not team:
        raise HTTPException(
            status_code=404,
            detail=f"Team {team_id} not found",
        )

    return team


@router.post(
    "/",
    response_model=TeamResponse,
    status_code=201,
    summary="Create field team",
)
def create_team(
    payload: TeamCreate,
    db: Session = Depends(get_db),
):
    existing = (
        db.query(FieldTeam)
        .filter(
            FieldTeam.team_code == payload.team_code
        )
        .first()
    )

    if existing:
        raise HTTPException(
            status_code=400,
            detail="Team code already exists",
        )

    team = FieldTeam(
        **payload.model_dump()
    )

    db.add(team)
    db.commit()
    db.refresh(team)

    return team


@router.put(
    "/{team_id}/assign",
    response_model=TeamResponse,
    summary="Assign field team to a disaster zone",
)
def assign_team_to_zone(
    team_id: int,
    zone_id: int,
    db: Session = Depends(get_db),
):
    team = (
        db.query(FieldTeam)
        .filter(FieldTeam.id == team_id)
        .first()
    )

    if not team:
        raise HTTPException(
            status_code=404,
            detail=f"Team {team_id} not found",
        )

    team.zone_id = zone_id

    if team.status in {
        "standby",
        "offline",
    }:
        team.status = "deployed"

    db.commit()
    db.refresh(team)

    return team


@router.put(
    "/{team_id}/unassign",
    response_model=TeamResponse,
    summary="Remove field team from a disaster zone",
)
def unassign_team_from_zone(
    team_id: int,
    db: Session = Depends(get_db),
):
    team = (
        db.query(FieldTeam)
        .filter(FieldTeam.id == team_id)
        .first()
    )

    if not team:
        raise HTTPException(
            status_code=404,
            detail=f"Team {team_id} not found",
        )

    team.zone_id = None

    if team.status == "deployed":
        team.status = "standby"

    db.commit()
    db.refresh(team)

    return team


@router.put(
    "/{team_id}/status",
    summary="Update team status",
)
def update_team_status(
    team_id: int,
    status: str,
    location: Optional[str] = None,
    db: Session = Depends(get_db),
):
    team = (
        db.query(FieldTeam)
        .filter(FieldTeam.id == team_id)
        .first()
    )

    if not team:
        raise HTTPException(
            status_code=404,
            detail=f"Team {team_id} not found",
        )

    valid_statuses = {
        "deployed",
        "transit",
        "standby",
        "offline",
    }

    new_status = status.lower()

    if new_status not in valid_statuses:
        raise HTTPException(
            status_code=400,
            detail=(
                "Invalid status. Use: "
                "deployed, transit, standby, offline"
            ),
        )

    team.status = new_status

    if location:
        team.location_txt = location

    db.commit()
    db.refresh(team)

    return {
        "message": (
            f"Team {team.team_code} "
            f"status updated to {new_status}"
        ),
        "team_id": team.id,
        "status": team.status,
        "location": team.location_txt,
        "zone_id": team.zone_id,
    }