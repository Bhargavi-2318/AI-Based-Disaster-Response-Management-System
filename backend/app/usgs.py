import requests
from sqlalchemy import and_

from app.database import SessionLocal
from app.models import Disaster
from app.services.normalizer import normalize_usgs, validate_event
from app.services.population_service import estimate_population

USGS_URL = "https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/all_day.geojson"


def fetch_usgs_data():
    response = requests.get(USGS_URL)

    if response.status_code != 200:
        return {"error": "Failed to fetch data"}

    data = response.json()

    # Normalize USGS data
    normalized_data = normalize_usgs(data)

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
        "message": "USGS data saved successfully",
        "records": len(normalized_data)
    }