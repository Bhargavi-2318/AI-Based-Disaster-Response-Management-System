from app.models.zone import DisasterZone


def generate_features(zone: DisasterZone):

    severity_map = {
        "low": 1,
        "medium": 2,
        "high": 3,
        "critical": 4,
    }

    disaster_map = {
        "flood": 0,
        "earthquake": 1,
        "cyclone": 2,
        "landslide": 3,
        "drought": 4,
        "other": 5,
    }

    severity = severity_map.get(
        str(zone.severity).lower(),
        2,
    )

    disaster_type = disaster_map.get(
        str(zone.disaster_type).lower(),
        5,
    )

    damage_percent = severity * 20

    elderly_percent = zone.vulnerability_index * 20
    children_percent = zone.vulnerability_index * 30
    disabled_percent = zone.vulnerability_index * 10
    medical_dependency_percent = zone.vulnerability_index * 15

    return [
        disaster_type,
        severity,
        zone.population_total,
        zone.population_affected,
        damage_percent,
        elderly_percent,
        children_percent,
        disabled_percent,
        medical_dependency_percent,
    ]