from sqlalchemy.orm import Session

from app.models import DisasterZone, Resource


def get_zone_resource_allocation(
    db: Session,
    zone_id: int
):
    zone = (
        db.query(DisasterZone)
        .filter(DisasterZone.id == zone_id)
        .first()
    )

    if not zone:
        return {
            "message": "Zone not found"
        }

    if zone.severity == "high":
        required = {
            "Food": 500,
            "Water": 1000,
            "Medical": 200,
            "Ambulance": 10
        }

    elif zone.severity == "medium":
        required = {
            "Food": 300,
            "Water": 600,
            "Medical": 100,
            "Ambulance": 5
        }

    else:
        required = {
            "Food": 100,
            "Water": 200,
            "Medical": 50,
            "Ambulance": 2
        }

    allocation = []

    for resource_name, needed in required.items():

        resource = (
            db.query(Resource)
            .filter(Resource.resource_type == resource_name)
            .first()
        )

        available = resource.quantity if resource else 0

        allocation.append(
            {
                "resource": resource_name,
                "required": needed,
                "available": available,
                "status": (
                    "Available"
                    if available >= needed
                    else "Insufficient"
                )
            }
        )

    return {
        "zone": zone.name,
        "severity": zone.severity,
        "district": zone.district,
        "affected_population": zone.population_affected,
        "resources": allocation
    }