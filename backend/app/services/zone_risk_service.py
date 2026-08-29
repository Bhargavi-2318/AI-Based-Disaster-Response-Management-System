from app.models import DisasterZone


def calculate_zone_risk(zone: DisasterZone):

    population = zone.population_affected

    severity = str(
        zone.severity or ""
    ).strip().lower()

    if severity == "high":

        if population >= 7000000:
            risk_level = "Critical"
            risk_score = 95

        elif population >= 5000000:
            risk_level = "High"
            risk_score = 85

        else:
            risk_level = "Medium"
            risk_score = 70

    elif severity == "medium":

        if population >= 4000000:
            risk_level = "High"
            risk_score = 75

        else:
            risk_level = "Medium"
            risk_score = 60

    elif severity == "critical":

        risk_level = "Critical"
        risk_score = 95

    else:

        if population >= 1000000:
            risk_level = "Medium"
            risk_score = 45

        else:
            risk_level = "Low"
            risk_score = 25

    return {
        "zone": zone.name,
        "severity": zone.severity,
        "population": population,
        "risk_level": risk_level,
        "risk_score": risk_score,
    }