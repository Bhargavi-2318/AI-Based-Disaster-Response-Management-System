from sqlalchemy.orm import Session

from app.models import Zone, Resource


def get_zone_resource_allocation(
    db: Session,
    zone_id: int
):
    zone = (
        db.query(Zone)
        .filter(Zone.id == zone_id)
        .first()
    )

    if not zone:
        return None

    if zone.severity == "High":
        required = {
            "Food": 500,
            "Water": 1000,
            "Medical": 200,
            "Ambulance": 10
        }

    elif zone.severity == "Medium":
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
        "zone": zone.zone_name,
        "severity": zone.severity,
        "resources": allocation
    }