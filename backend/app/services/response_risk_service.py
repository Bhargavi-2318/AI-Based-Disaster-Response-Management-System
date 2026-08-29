from sqlalchemy.orm import Session

from app.models import DisasterZone
from app.models.allocation import Allocation
from app.models.resource import Resource
from app.models.resource_demand import ResourceDemand


def _get_resource_category(resource: Resource):
    category = str(
        getattr(resource, "category", "") or ""
    ).strip().lower()

    resource_type = str(
        getattr(resource, "resource_type", "") or ""
    ).strip().lower()

    name = str(
        getattr(resource, "name", "") or ""
    ).strip().lower()

    values = [
        category,
        resource_type,
        name,
    ]

    for value in values:
        if not value:
            continue

        if any(
            keyword in value
            for keyword in [
                "food",
                "ration",
                "packet",
                "meal",
            ]
        ):
            return "food"

        if any(
            keyword in value
            for keyword in [
                "water",
                "drinking",
            ]
        ):
            return "water"

        if any(
            keyword in value
            for keyword in [
                "medical",
                "medicine",
                "medic",
                "health",
                "kit",
                "hospital",
            ]
        ):
            return "medical"

        if any(
            keyword in value
            for keyword in [
                "shelter",
                "tent",
                "housing",
            ]
        ):
            return "shelter"

        if any(
            keyword in value
            for keyword in [
                "vehicle",
                "ambulance",
                "rescue",
                "transport",
            ]
        ):
            return "transport"

        if any(
            keyword in value
            for keyword in [
                "personnel",
                "staff",
                "team",
                "worker",
                "volunteer",
            ]
        ):
            return "personnel"

    return None


def calculate_current_response_risk(
    db: Session,
    zone: DisasterZone,
):
    demand = (
        db.query(ResourceDemand)
        .filter(
            ResourceDemand.zone_id == zone.id
        )
        .order_by(
            ResourceDemand.created_at.desc()
        )
        .first()
    )

    base_score = float(
        zone.severity_score or 0
    ) * 10

    if not demand:
        return {
            "effective_severity": str(
                zone.severity
            ).lower(),
            "effective_risk_score": round(
                base_score
            ),
            "fulfillment_percent": 0,
            "unmet_demand": {},
            "response_recalculated": False,
        }

    required = {
        "food": int(
            demand.food_packets or 0
        ),
        "water": int(
            demand.water_liters or 0
        ),
        "medical": int(
            demand.medical_kits or 0
        ),
        "shelter": int(
            demand.shelter_capacity or 0
        ),
        "transport": int(
            demand.rescue_vehicles or 0
        ),
        "personnel": int(
            demand.personnel_needed or 0
        ),
    }

    allocation_rows = (
        db.query(
            Allocation,
            Resource,
        )
        .join(
            Resource,
            Resource.id == Allocation.resource_id,
        )
        .filter(
            Allocation.zone_id == zone.id,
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
        .all()
    )

    allocated = {
        "food": 0,
        "water": 0,
        "medical": 0,
        "shelter": 0,
        "transport": 0,
        "personnel": 0,
    }

    for allocation, resource in allocation_rows:
        resource_category = _get_resource_category(
            resource
        )

        if resource_category:
            allocated[resource_category] += int(
                allocation.allocated_quantity or 0
            )

    unmet_demand = {}

    total_required = 0
    total_covered = 0

    for category, required_quantity in required.items():
        covered = min(
            required_quantity,
            allocated.get(
                category,
                0,
            ),
        )

        remaining = max(
            0,
            required_quantity - covered,
        )

        unmet_demand[category] = remaining

        total_required += required_quantity
        total_covered += covered

    if total_required > 0:
        fulfillment_percent = round(
            (
                total_covered
                / total_required
            ) * 100
        )
    else:
        fulfillment_percent = 100

    if fulfillment_percent >= 90:
        effective_score = max(
            25,
            base_score - 30,
        )

    elif fulfillment_percent >= 70:
        effective_score = max(
            45,
            base_score - 15,
        )

    else:
        effective_score = base_score

    if effective_score >= 85:
        effective_severity = "critical"

    elif effective_score >= 70:
        effective_severity = "high"

    elif effective_score >= 45:
        effective_severity = "medium"

    else:
        effective_severity = "low"

    return {
        "effective_severity": effective_severity,
        "effective_risk_score": round(
            effective_score
        ),
        "fulfillment_percent": fulfillment_percent,
        "unmet_demand": unmet_demand,
        "response_recalculated": True,
    }