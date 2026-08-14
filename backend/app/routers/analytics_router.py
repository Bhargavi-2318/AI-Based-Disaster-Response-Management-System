from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import DisasterZone, Resource, Depot
from app.models.event import FieldTeam, DisasterEvent


router = APIRouter(
    prefix="/api/analytics",
    tags=["Analytics"],
)


@router.get(
    "/dashboard",
    summary="Get analytics dashboard",
    description="Get an overall summary of disaster zones, resources, teams, depots, and affected population.",
)
def dashboard(
    db: Session = Depends(get_db),
):
    # Command Center zones only
    active_zones = (
        db.query(DisasterZone)
        .filter(
            DisasterZone.is_active == 1,
            DisasterZone.source == "india_command_center",
        )
        .all()
    )

    severity = {
        "critical": 0,
        "high": 0,
        "medium": 0,
        "low": 0,
    }

    total_affected = 0

    for zone in active_zones:
        level = str(zone.severity).lower()

        if level in severity:
            severity[level] += 1

        total_affected += zone.population_affected or 0

    resources_count = db.query(Resource).count()

    all_teams = db.query(FieldTeam).all()

    teams_summary = {
        "total": len(all_teams),
        "deployed": sum(
            1 for team in all_teams
            if team.status == "deployed"
        ),
        "transit": sum(
            1 for team in all_teams
            if team.status == "transit"
        ),
        "standby": sum(
            1 for team in all_teams
            if team.status == "standby"
        ),
        "offline": sum(
            1 for team in all_teams
            if team.status == "offline"
        ),
        "total_members": sum(
            team.members or 0
            for team in all_teams
        ),
    }

    depots_count = (
        db.query(Depot)
        .filter(Depot.is_active == 1)
        .count()
    )

    events_count = db.query(DisasterEvent).count()

    return {
        "zones": {
            "active": len(active_zones),
            "total_affected": total_affected,
            "severity": severity,
        },
        "resources": {
            "total": resources_count,
        },
        "teams": teams_summary,
        "depots": {
            "total": depots_count,
        },
        "events": {
            "total": events_count,
        },
    }


@router.get(
    "/severity-trend",
    summary="Get severity trend",
    description="Get active zone distribution by severity, disaster type, and severity score.",
)
def severity_trend(
    db: Session = Depends(get_db),
):
    zones = (
        db.query(DisasterZone)
        .filter(
            DisasterZone.is_active == 1,
            DisasterZone.source == "india_command_center",
        )
        .all()
    )

    by_severity = {
        "critical": 0,
        "high": 0,
        "medium": 0,
        "low": 0,
    }

    by_disaster_type = {}

    score_distribution = {
        "0-2": 0,
        "2-4": 0,
        "4-6": 0,
        "6-8": 0,
        "8-10": 0,
    }

    for zone in zones:
        severity = str(zone.severity).lower()

        if severity in by_severity:
            by_severity[severity] += 1

        disaster_type = str(
            zone.disaster_type
        ).lower()

        by_disaster_type[disaster_type] = (
            by_disaster_type.get(
                disaster_type,
                0,
            )
            + 1
        )

        score = zone.severity_score or 0

        if score < 2:
            score_distribution["0-2"] += 1
        elif score < 4:
            score_distribution["2-4"] += 1
        elif score < 6:
            score_distribution["4-6"] += 1
        elif score < 8:
            score_distribution["6-8"] += 1
        else:
            score_distribution["8-10"] += 1

    return {
        "by_severity": by_severity,
        "by_disaster_type": by_disaster_type,
        "score_distribution": score_distribution,
        "total_active_zones": len(zones),
    }


@router.get(
    "/resource-utilization",
    summary="Get resource utilization",
    description="Get resource utilization and availability by category.",
)
def resource_utilization(
    db: Session = Depends(get_db),
):
    resources = db.query(Resource).all()

    category_data = {}

    for resource in resources:
        category = resource.category.lower()

        if category not in category_data:
            category_data[category] = {
                "total": 0,
                "deployed": 0,
                "available": 0,
            }

        category_data[category]["total"] += (
            resource.quantity_total or 0
        )

        category_data[category]["deployed"] += (
            resource.quantity_deployed or 0
        )

        category_data[category]["available"] += (
            resource.quantity_available or 0
        )

    categories = []

    for category, values in category_data.items():
        total = values["total"]
        deployed = values["deployed"]
        available = values["available"]

        if total > 0:
            utilization_pct = round(
                deployed / total * 100,
                2,
            )

            availability_pct = round(
                available / total * 100,
                2,
            )
        else:
            utilization_pct = 0
            availability_pct = 0

        if availability_pct <= 20:
            resource_status = "critical"
        elif availability_pct <= 40:
            resource_status = "warning"
        else:
            resource_status = "healthy"

        categories.append(
            {
                "category": category,
                "utilization_pct": utilization_pct,
                "availability_pct": availability_pct,
                "status": resource_status,
            }
        )

    return {
        "categories": categories,
        "total_categories": len(categories),
    }


@router.get(
    "/teams-overview",
    summary="Get teams overview",
    description="Get an overview of response teams and their deployment status.",
)
def teams_overview(
    db: Session = Depends(get_db),
):
    teams = db.query(FieldTeam).all()

    team_data = []

    for team in teams:
        team_data.append(
            {
                "id": team.id,
                "team_code": team.team_code,
                "team_name": team.team_name,
                "members": team.members,
                "status": team.status,
                "zone_id": team.zone_id,
                "location": team.location_txt,
            }
        )

    return {
        "teams": team_data,
        "total": len(teams),
        "deployed_count": sum(
            1
            for team in teams
            if team.status == "deployed"
        ),
    }