import requests
from sqlalchemy import and_

from app.database import SessionLocal
from app.models import Disaster
from app.services.normalizer import normalize_gdacs, validate_event
from app.services.population_service import estimate_population

GDACS_URL = "https://www.gdacs.org/gdacsapi/api/events/geteventlist/SEARCH?profile=ARCHIVE"


def fetch_gdacs_data():
    response = requests.get(GDACS_URL)

    if response.status_code != 200:
        return {"error": "Failed to fetch data"}

    data = response.json()

    # Normalize GDACS data
    normalized_data = normalize_gdacs(data)

    db = SessionLocal()

    try:
        for event in normalized_data:

            # Validate event
            if not validate_event(event):
                continue

            # Check duplicate
            existing = db.query(Disaster).filter(
                and_(
                    Disaster.disaster_type == event["disaster_type"],
                    Disaster.latitude == event["latitude"],
                    Disaster.longitude == event["longitude"]
                )
            ).first()

            if existing:
                continue

            # Estimate affected population
            affected_population = estimate_population(
                event["latitude"],
                event["longitude"]
            )["estimated_population"]

            # Save disaster
            disaster = Disaster(
                disaster_type=event["disaster_type"],
                latitude=event["latitude"],
                longitude=event["longitude"],
                severity=event["severity"],
                magnitude=event["magnitude"],
                affected_population=affected_population,
                status=event["status"]
            )

            db.add(disaster)

        db.commit()

    except Exception as e:
        db.rollback()
        return {"error": str(e)}

    finally:
        db.close()

    return {
        "message": "GDACS data saved successfully",
        "records": len(normalized_data)
    }