"""
Analytics API Routes — Dashboard aggregation endpoints
GET /api/analytics/dashboard
GET /api/analytics/severity-trend
GET /api/analytics/resource-utilization
GET /api/analytics/teams-overview
"""

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.db.database import get_db
from app.models.zone import DisasterZone, SeverityLevel
from app.models.resource import Resource
from app.models.depot import Depot
from app.models.event import FieldTeam, DisasterEvent


router = APIRouter()


@router.get("/dashboard")
def get_dashboard(db: Session = Depends(get_db)):
    """
    Aggregated dashboard data for the main Command Center.
    Dashboard zones are limited to the 9 India Command Center zones.
    """

    # ── Command Center Zones ─────────────────────────────────────────────

    active_zones = (
        db.query(DisasterZone)
        .filter(
            DisasterZone.is_active == 1,
            DisasterZone.source == "india_command_center",
        )
        .all()
    )

    total_affected = sum(
        z.population_affected or 0
        for z in active_zones
    )

    severity_counts = {
        "high": sum(
            1
            for z in active_zones
            if z.severity == SeverityLevel.HIGH
        ),
        "medium": sum(
            1
            for z in active_zones
            if z.severity == SeverityLevel.MEDIUM
        ),
        "low": sum(
            1
            for z in active_zones
            if z.severity == SeverityLevel.LOW
        ),
    }

    # Top priority zones
    top_zones = sorted(
        active_zones,
        key=lambda z: z.severity_score or 0,
        reverse=True,
    )[:5]

    top_zones_data = [
        {
            "id": z.id,
            "name": z.name,
            "state": z.state,
            "severity": z.severity,
            "severity_score": z.severity_score,
            "population_affected": z.population_affected,
            "disaster_type": z.disaster_type,
        }
        for z in top_zones
    ]

    # ── Resources ─────────────────────────────────────────────────────────

    all_resources = db.query(Resource).all()

    resource_summary = {}
    total_critical_resources = 0

    for resource in all_resources:
        category = resource.category

        if category not in resource_summary:
            resource_summary[category] = {
                "total": 0,
                "available": 0,
                "deployed": 0,
                "critical_count": 0,
            }

        resource_summary[category]["total"] += (
            resource.quantity_total
        )

        resource_summary[category]["available"] += (
            resource.quantity_available
        )

        resource_summary[category]["deployed"] += (
            resource.quantity_deployed
        )

        if resource.is_critical():
            resource_summary[category]["critical_count"] += 1
            total_critical_resources += 1

    # ── Teams ─────────────────────────────────────────────────────────────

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
            team.members for team in all_teams
        ),
    }

    # ── Depots ────────────────────────────────────────────────────────────

    active_depots = (
        db.query(Depot)
        .filter(Depot.is_active == 1)
        .count()
    )

    # ── Events ─────────────────────────────────────────────────────────────

    total_events = db.query(DisasterEvent).count()

    return {
        "zones": {
            "active": len(active_zones),
            "total_affected": total_affected,
            "severity": severity_counts,
            "top_zones": top_zones_data,
        },
        "resources": {
            "total_items": len(all_resources),
            "critical_alerts": total_critical_resources,
            "by_category": resource_summary,
        },
        "teams": teams_summary,
        "depots": {
            "active": active_depots,
        },
        "events": {
            "total_ingested": total_events,
        },
    }


@router.get("/severity-trend")
def get_severity_trend(db: Session = Depends(get_db)):
    """
    Severity distribution for the 9 India Command Center zones.
    """

    zones = (
        db.query(DisasterZone)
        .filter(
            DisasterZone.is_active == 1,
            DisasterZone.source == "india_command_center",
        )
        .all()
    )

    by_severity = {}
    by_type = {}
    by_state = {}

    for zone in zones:
        severity = str(zone.severity).lower()
        disaster_type = str(zone.disaster_type).lower()
        state = zone.state

        by_severity[severity] = (
            by_severity.get(severity, 0) + 1
        )

        by_type[disaster_type] = (
            by_type.get(disaster_type, 0) + 1
        )

        by_state[state] = (
            by_state.get(state, 0) + 1
        )

    buckets = {
        "0-2": 0,
        "2-4": 0,
        "4-6": 0,
        "6-8": 0,
        "8-10": 0,
    }

    for zone in zones:
        score = zone.severity_score or 0

        if score < 2:
            buckets["0-2"] += 1
        elif score < 4:
            buckets["2-4"] += 1
        elif score < 6:
            buckets["4-6"] += 1
        elif score < 8:
            buckets["6-8"] += 1
        else:
            buckets["8-10"] += 1

    return {
        "by_severity": by_severity,
        "by_disaster_type": by_type,
        "by_state": by_state,
        "score_distribution": buckets,
        "total_active_zones": len(zones),
    }


@router.get("/resource-utilization")
def get_resource_utilization(db: Session = Depends(get_db)):
    """
    Resource utilization rates per category.
    """

    resources = db.query(Resource).all()

    categories = {}

    for resource in resources:
        category = resource.category

        if category not in categories:
            categories[category] = {
                "total": 0,
                "available": 0,
                "deployed": 0,
                "items": 0,
            }

        categories[category]["total"] += (
            resource.quantity_total
        )

        categories[category]["available"] += (
            resource.quantity_available
        )

        categories[category]["deployed"] += (
            resource.quantity_deployed
        )

        categories[category]["items"] += 1

    result = []

    for category, data in categories.items():
        total = data["total"]
        deployed = data["deployed"]

        utilization_pct = (
            round(deployed / total * 100, 1)
            if total > 0
            else 0.0
        )

        availability_pct = (
            round(data["available"] / total * 100, 1)
            if total > 0
            else 0.0
        )

        result.append(
            {
                "category": category,
                "total": total,
                "available": data["available"],
                "deployed": data["deployed"],
                "utilization_pct": utilization_pct,
                "availability_pct": availability_pct,
                "item_count": data["items"],
                "status": (
                    "critical"
                    if availability_pct < 20
                    else "warning"
                    if availability_pct < 40
                    else "ok"
                ),
            }
        )

    return {
        "categories": result,
        "total_categories": len(result),
    }


@router.get("/teams-overview")
def get_teams_overview(db: Session = Depends(get_db)):
    """
    Full team deployment breakdown with zone assignments.
    """

    teams = db.query(FieldTeam).all()

    zones_map = {
        zone.id: zone.name
        for zone in db.query(DisasterZone).all()
    }

    data = [
        {
            "id": team.id,
            "team_code": team.team_code,
            "team_name": team.team_name,
            "members": team.members,
            "status": team.status,
            "zone_id": team.zone_id,
            "zone_name": (
                zones_map.get(team.zone_id)
                if team.zone_id
                else None
            ),
            "location": team.location_txt,
        }
        for team in teams
    ]

    return {
        "teams": data,
        "total": len(data),
        "deployed_count": sum(
            1
            for team in teams
            if team.status == "deployed"
        ),
    }