import math

from geopy.geocoders import Nominatim
from sqlalchemy.orm import Session

from app.models import DisasterZone
from app.services.population_service import estimate_population
from app.services.demand_predictor import predict_demand


geolocator = Nominatim(
    user_agent="disaster_response_system"
)


def move_coordinate(
    latitude,
    longitude,
    north_km,
    east_km,
):
    new_lat = latitude + (
        north_km / 111.0
    )

    new_lon = longitude + (
        east_km
        / (
            111.0
            * math.cos(
                math.radians(latitude)
            )
        )
    )

    return new_lat, new_lon


def get_location_details(
    latitude: float,
    longitude: float,
):
    try:
        location = geolocator.reverse(
            (latitude, longitude),
            language="en",
            exactly_one=True,
        )

        if location and location.raw:
            address = location.raw.get(
                "address",
                {},
            )

            state = address.get(
                "state",
                "Unknown",
            )

            district = (
                address.get("state_district")
                or address.get("county")
                or address.get("city_district")
                or address.get("district")
                or "Unknown"
            )

            return state, district

    except Exception as e:
        print(
            "Geocoding Error:",
            e,
        )

    return "Unknown", "Unknown"


def create_zone(
    db: Session,
    zone_data,
):
    zone = DisasterZone(
        name=zone_data.name,
        state=zone_data.state,
        district=zone_data.district,
        latitude=zone_data.latitude,
        longitude=zone_data.longitude,
        area_sq_km=zone_data.area_sq_km,
        disaster_type=zone_data.disaster_type,
        severity=zone_data.severity,
        severity_score=zone_data.severity_score,
        population_affected=(
            zone_data.population_affected
        ),
        population_total=(
            zone_data.population_total
        ),
        vulnerability_index=(
            zone_data.vulnerability_index
        ),
        source=zone_data.source,
        source_event_id=(
            zone_data.source_event_id
        ),
        description=zone_data.description,
        is_active=zone_data.is_active,
        event_start=zone_data.event_start,
    )

    db.add(zone)
    db.commit()
    db.refresh(zone)

    return zone


def get_zone(
    db: Session,
    zone_id: int,
):
    return (
        db.query(DisasterZone)
        .filter(
            DisasterZone.id == zone_id
        )
        .first()
    )


def get_all_zones(
    db: Session,
    severity: str | None = None,
):
    query = db.query(DisasterZone)

    if severity:
        query = query.filter(
            DisasterZone.severity
            == severity
        )

    return query.all()


def update_zone(
    db: Session,
    zone_id: int,
    zone_data,
):
    zone = get_zone(
        db,
        zone_id,
    )

    if not zone:
        return None

    data = zone_data.model_dump(
        exclude_unset=True
    )

    for key, value in data.items():
        setattr(
            zone,
            key,
            value,
        )

    db.commit()
    db.refresh(zone)

    return zone


def deactivate_zone(
    db: Session,
    zone_id: int,
):
    zone = get_zone(
        db,
        zone_id,
    )

    if not zone:
        return None

    zone.is_active = 0

    db.commit()
    db.refresh(zone)

    return zone


def get_zones_summary(
    db: Session,
):
    zones = (
        db.query(DisasterZone)
        .all()
    )

    severity_breakdown = {
        "critical": 0,
        "high": 0,
        "medium": 0,
        "low": 0,
    }

    total_affected = 0

    for zone in zones:
        severity = str(
            zone.severity
        ).lower()

        if severity in severity_breakdown:
            severity_breakdown[
                severity
            ] += 1

        total_affected += (
            zone.population_affected
            or 0
        )

    return {
        "total_zones": len(zones),
        "severity_breakdown": (
            severity_breakdown
        ),
        "total_affected": (
            total_affected
        ),
    }


def predict_zone_demand(zone):
    """
    Generate AI-based resource demand
    for a disaster zone.

    The complete output from the existing
    AI prediction system is preserved.

    This includes:

    - food_packets
    - water_liters
    - medical_kits
    - shelter_capacity
    - rescue_vehicles
    - personnel_needed
    - confidence
    - prediction_range_95
    - method
    - model_version
    """

    demand = predict_demand(zone)

    return {
        # ----------------------------------------------------
        # Core resource demand
        # ----------------------------------------------------

        "food_packets": int(
            demand.get(
                "food_packets",
                0,
            )
        ),

        "water_liters": int(
            demand.get(
                "water_liters",
                0,
            )
        ),

        "medical_kits": int(
            demand.get(
                "medical_kits",
                0,
            )
        ),

        "shelter_capacity": int(
            demand.get(
                "shelter_capacity",
                0,
            )
        ),

        "rescue_vehicles": int(
            demand.get(
                "rescue_vehicles",
                0,
            )
        ),

        "personnel_needed": int(
            demand.get(
                "personnel_needed",
                0,
            )
        ),

        # ----------------------------------------------------
        # ML confidence
        # ----------------------------------------------------

        "confidence": float(
            demand.get(
                "confidence",
                0.0,
            )
        ),

        # ----------------------------------------------------
        # Dynamic 95% prediction range
        # ----------------------------------------------------

        "prediction_range_95": (
            demand.get(
                "prediction_range_95",
                {},
            )
        ),

        # ----------------------------------------------------
        # ML metadata
        # ----------------------------------------------------

        "method": demand.get(
            "method",
            "unknown",
        ),

        "model_version": demand.get(
            "model_version",
            "1.0",
        ),

        # ----------------------------------------------------
        # Preserve input features and warnings
        # ----------------------------------------------------

        "input_features": demand.get(
            "input_features",
            {},
        ),

        "warnings": demand.get(
            "warnings",
            [],
        ),
    }


def generate_zones(
    db: Session,
    disaster_id: int,
    latitude: float,
    longitude: float,
):
    existing = (
        db.query(DisasterZone)
        .filter(
            DisasterZone.source_event_id
            == str(disaster_id)
        )
        .all()
    )

    if existing:
        return existing

    spacing = 5.0

    zone_layout = [
        (
            "Zone 1",
            "High",
            spacing,
            -spacing,
        ),
        (
            "Zone 2",
            "High",
            spacing,
            0,
        ),
        (
            "Zone 3",
            "Medium",
            spacing,
            spacing,
        ),
        (
            "Zone 4",
            "Medium",
            0,
            -spacing,
        ),
        (
            "Zone 5",
            "High",
            0,
            0,
        ),
        (
            "Zone 6",
            "Medium",
            0,
            spacing,
        ),
        (
            "Zone 7",
            "Low",
            -spacing,
            -spacing,
        ),
        (
            "Zone 8",
            "Low",
            -spacing,
            0,
        ),
        (
            "Zone 9",
            "Low",
            -spacing,
            spacing,
        ),
    ]

    zones = []

    for (
        name,
        severity,
        north,
        east,
    ) in zone_layout:

        lat, lon = move_coordinate(
            latitude,
            longitude,
            north,
            east,
        )

        if severity == "High":
            radius = 15.0
            severity_score = 9.0
            affected_ratio = 0.80

        elif severity == "Medium":
            radius = 10.0
            severity_score = 6.0
            affected_ratio = 0.50

        else:
            radius = 5.0
            severity_score = 3.0
            affected_ratio = 0.20

        population = estimate_population(
            latitude=lat,
            longitude=lon,
            radius_km=radius,
        )

        total_population = population.get(
            "estimated_population",
            0,
        )

        affected_population = int(
            total_population
            * affected_ratio
        )

        state, district = (
            get_location_details(
                lat,
                lon,
            )
        )

        zone = DisasterZone(
            name=name,
            state=state,
            district=district,
            latitude=lat,
            longitude=lon,
            area_sq_km=radius,
            disaster_type="flood",
            severity=severity.lower(),
            severity_score=severity_score,
            population_total=(
                total_population
            ),
            population_affected=(
                affected_population
            ),
            vulnerability_index=0.5,
            source="manual",
            source_event_id=str(
                disaster_id
            ),
            description=(
                f"Generated zone for "
                f"disaster {disaster_id}"
            ),
            is_active=1,
        )

        zones.append(zone)

    db.add_all(zones)
    db.commit()

    for zone in zones:
        db.refresh(zone)

    return zones