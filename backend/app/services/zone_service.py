from sqlalchemy.orm import Session

from app.models import Zone
from app.services.population_service import estimate_population


def generate_zones(
    db: Session,
    disaster_id: int,
    latitude: float,
    longitude: float
):
    # Check if zones already exist
    existing_zones = (
        db.query(Zone)
        .filter(Zone.disaster_id == disaster_id)
        .all()
    )

    if existing_zones:
        return existing_zones

    zones = []

    zone_data = [
        ("Zone 1", "High", latitude + 0.01, longitude - 0.01),
        ("Zone 2", "High", latitude + 0.01, longitude),
        ("Zone 3", "Medium", latitude + 0.01, longitude + 0.01),
        ("Zone 4", "Medium", latitude, longitude - 0.01),
        ("Zone 5", "High", latitude, longitude),
        ("Zone 6", "Medium", latitude, longitude + 0.01),
        ("Zone 7", "Low", latitude - 0.01, longitude - 0.01),
        ("Zone 8", "Low", latitude - 0.01, longitude),
        ("Zone 9", "Low", latitude - 0.01, longitude + 0.01),
    ]

    for name, severity, lat, lon in zone_data:

        # Dynamic Radius
        if severity == "High":
            radius = 15.0
        elif severity == "Medium":
            radius = 10.0
        else:
            radius = 5.0

        # Estimate Population
        population = estimate_population(
            latitude=lat,
            longitude=lon,
            radius_km=radius
        )

        zone = Zone(
            disaster_id=disaster_id,
            zone_name=name,
            severity=severity,
            latitude=lat,
            longitude=lon,
            radius_km=radius,
            estimated_population=population["estimated_population"]
        )

        db.add(zone)
        zones.append(zone)

    db.commit()

    for zone in zones:
        db.refresh(zone)

    return zones