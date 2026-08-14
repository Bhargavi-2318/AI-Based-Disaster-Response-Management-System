from math import radians, sin, cos, sqrt, atan2

from sqlalchemy.orm import Session

from app.models.resource import Resource
from app.models.zone import DisasterZone
def calculate_distance(lat1, lon1, lat2, lon2):
    """
    Returns distance in KM using Haversine formula
    """

    R = 6371

    dlat = radians(lat2 - lat1)
    dlon = radians(lon2 - lon1)

    a = (
        sin(dlat / 2) ** 2
        + cos(radians(lat1))
        * cos(radians(lat2))
        * sin(dlon / 2) ** 2
    )

    c = 2 * atan2(sqrt(a), sqrt(1 - a))

    return round(R * c, 2)
def get_nearby_resources(
    db: Session,
    zone_id: int,
    max_distance_km: float = 500
):

    zone = (
        db.query(DisasterZone)
        .filter(DisasterZone.id == zone_id)
        .first()
    )

    if not zone:
        return []

    resources = db.query(Resource).all()

    nearby_resources = []

    for resource in resources:

        distance = calculate_distance(
            zone.latitude,
            zone.longitude,
            resource.latitude,
            resource.longitude
        )

        if distance <= max_distance_km:

            nearby_resources.append({
                "id": resource.id,
                "name": resource.name,
                "resource_type": resource.resource_type,
                "quantity": resource.quantity,
                "status": resource.status,
                "latitude": resource.latitude,
                "longitude": resource.longitude,
                "distance_km": distance
            })

    nearby_resources.sort(
        key=lambda x: x["distance_km"]
    )

    return nearby_resources