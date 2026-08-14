import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app.database import SessionLocal
from app.models.zone import DisasterZone


INDIA_ZONES = [
    {
        "name": "Wayanad",
        "state": "Kerala",
        "district": "Wayanad",
        "latitude": 11.6854,
        "longitude": 76.1320,
        "disaster_type": "landslide",
        "severity": "high",
        "severity_score": 8.7,
        "population_total": 817000,
        "population_affected": 125000,
        "vulnerability_index": 0.86,
        "description": "High-risk landslide and flood monitoring zone in Wayanad.",
    },
    {
        "name": "Brahmaputra",
        "state": "Assam",
        "district": "Dibrugarh",
        "latitude": 27.4728,
        "longitude": 94.9120,
        "disaster_type": "flood",
        "severity": "high",
        "severity_score": 8.5,
        "population_total": 1320000,
        "population_affected": 210000,
        "vulnerability_index": 0.84,
        "description": "High-risk river flood monitoring zone along the Brahmaputra.",
    },
    {
        "name": "Puri",
        "state": "Odisha",
        "district": "Puri",
        "latitude": 19.8135,
        "longitude": 85.8312,
        "disaster_type": "cyclone",
        "severity": "high",
        "severity_score": 8.2,
        "population_total": 1698000,
        "population_affected": 185000,
        "vulnerability_index": 0.79,
        "description": "High-risk coastal cyclone response zone in Puri.",
    },
    {
        "name": "Srinagar",
        "state": "Jammu and Kashmir",
        "district": "Srinagar",
        "latitude": 34.0837,
        "longitude": 74.7973,
        "disaster_type": "flood",
        "severity": "medium",
        "severity_score": 6.4,
        "population_total": 1240000,
        "population_affected": 85000,
        "vulnerability_index": 0.62,
        "description": "Medium-risk flood monitoring zone in Srinagar.",
    },
    {
        "name": "Chamoli",
        "state": "Uttarakhand",
        "district": "Chamoli",
        "latitude": 30.4028,
        "longitude": 79.3281,
        "disaster_type": "landslide",
        "severity": "medium",
        "severity_score": 6.1,
        "population_total": 390000,
        "population_affected": 52000,
        "vulnerability_index": 0.68,
        "description": "Medium-risk mountain landslide monitoring zone in Chamoli.",
    },
    {
        "name": "Chennai",
        "state": "Tamil Nadu",
        "district": "Chennai",
        "latitude": 13.0827,
        "longitude": 80.2707,
        "disaster_type": "flood",
        "severity": "medium",
        "severity_score": 5.8,
        "population_total": 7100000,
        "population_affected": 95000,
        "vulnerability_index": 0.55,
        "description": "Medium-risk urban flood monitoring zone in Chennai.",
    },
    {
        "name": "Kutch",
        "state": "Gujarat",
        "district": "Kutch",
        "latitude": 23.7337,
        "longitude": 69.8597,
        "disaster_type": "drought",
        "severity": "low",
        "severity_score": 3.2,
        "population_total": 2100000,
        "population_affected": 30000,
        "vulnerability_index": 0.38,
        "description": "Low-risk drought monitoring zone in Kutch.",
    },
    {
        "name": "Mumbai",
        "state": "Maharashtra",
        "district": "Mumbai",
        "latitude": 19.0760,
        "longitude": 72.8777,
        "disaster_type": "flood",
        "severity": "low",
        "severity_score": 2.9,
        "population_total": 12400000,
        "population_affected": 28000,
        "vulnerability_index": 0.34,
        "description": "Low-risk urban flood monitoring zone in Mumbai.",
    },
    {
        "name": "Visakhapatnam",
        "state": "Andhra Pradesh",
        "district": "Visakhapatnam",
        "latitude": 17.6868,
        "longitude": 83.2185,
        "disaster_type": "cyclone",
        "severity": "low",
        "severity_score": 2.7,
        "population_total": 2200000,
        "population_affected": 22000,
        "vulnerability_index": 0.31,
        "description": "Low-risk coastal cyclone monitoring zone in Visakhapatnam.",
    },
]


def seed_zones():
    db = SessionLocal()

    try:
        for data in INDIA_ZONES:
            existing = (
                db.query(DisasterZone)
                .filter(
                    DisasterZone.name == data["name"],
                    DisasterZone.state == data["state"],
                )
                .first()
            )

            if existing:
                for key, value in data.items():
                    setattr(existing, key, value)

                existing.is_active = 1
                existing.source = "india_command_center"

            else:
                zone = DisasterZone(
                    **data,
                    area_sq_km=0.0,
                    source="india_command_center",
                    source_event_id=None,
                    is_active=1,
                )

                db.add(zone)

        db.commit()

        print("India command-center zones seeded successfully.")
        print("Total configured zones:", len(INDIA_ZONES))

    except Exception:
        db.rollback()
        raise

    finally:
        db.close()


if __name__ == "__main__":
    seed_zones()