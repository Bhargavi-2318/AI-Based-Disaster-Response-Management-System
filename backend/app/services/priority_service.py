from sqlalchemy.orm import Session

from app.models import DisasterZone
from app.models.resource_demand import ResourceDemand


SEVERITY_SCORES = {
    "low": 20,
    "medium": 40,
    "high": 70,
    "critical": 90,
}


def _normalize(value, minimum, maximum):
    if maximum <= minimum:
        return 0.0

    value = float(value or 0)

    return max(
        0.0,
        min(
            1.0,
            (value - minimum) / (maximum - minimum),
        ),
    )


def calculate_ai_priority(
    db: Session,
    zone: DisasterZone,
):
    severity = (
        str(zone.severity or "medium")
        .lower()
        .strip()
    )

    severity_score = SEVERITY_SCORES.get(
        severity,
        40,
    )

    population = float(
        zone.population_affected or 0
    )

    vulnerability = float(
        zone.vulnerability_index or 0
    )

    resource_demand = (
        db.query(ResourceDemand)
        .filter(
            ResourceDemand.zone_id == zone.id
        )
        .first()
    )

    if resource_demand:
        personnel = float(
            resource_demand.personnel_needed or 0
        )

        vehicles = float(
            resource_demand.rescue_vehicles or 0
        )

        shelter = float(
            resource_demand.shelter_capacity or 0
        )

        medical = float(
            resource_demand.medical_kits or 0
        )
    else:
        personnel = 0.0
        vehicles = 0.0
        shelter = 0.0
        medical = 0.0

    population_score = _normalize(
        population,
        22000,
        210000,
    )

    severity_component = (
        severity_score / 100.0
    )

    demand_score = (
        (
            _normalize(
                personnel,
                484,
                4620,
            )
            * 0.40
        )
        + (
            _normalize(
                vehicles,
                110,
                1050,
            )
            * 0.20
        )
        + (
            _normalize(
                shelter,
                13200,
                126000,
            )
            * 0.20
        )
        + (
            _normalize(
                medical,
                655,
                921,
            )
            * 0.20
        )
    )

    score = (
        severity_component * 0.40
        + population_score * 0.20
        + vulnerability * 0.20
        + demand_score * 0.20
    ) * 100.0

    score = round(
        max(
            0.0,
            min(
                100.0,
                score,
            ),
        ),
        2,
    )

    if score >= 80:
        priority = "critical"
    elif score >= 60:
        priority = "high"
    elif score >= 40:
        priority = "medium"
    else:
        priority = "low"

    return {
        "zone_id": zone.id,
        "zone_name": zone.name,
        "disaster_type": zone.disaster_type,
        "severity": zone.severity,
        "population_affected": zone.population_affected,
        "vulnerability_index": vulnerability,
        "ai_priority_level": priority,
        "ai_priority_score": score,
        "demand_available": resource_demand is not None,
    }