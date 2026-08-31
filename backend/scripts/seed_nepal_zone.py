import sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from app.database import SessionLocal
from app.models.zone import DisasterZone


NEPAL_ZONE = {
    "name": "Nepal — Rasuwa Flood Zone",
    "state": "Bagmati Province",
    "district": "Rasuwa",
    "latitude": 28.2777749,
    "longitude": 85.3777789,
    "area_sq_km": 100.0,
    "disaster_type": "flood",
    "severity": "high",
    "severity_score": 8.5,
    "population_affected": 10000,
    "population_total": 0,
    "vulnerability_index": 0.85,
    "source": "nepal_flood_2026",
    "source_event_id": "NP-2026-RASUWA-FLOOD-001",
    "description": "High-risk flood response zone in Rasuwagadhi, Rasuwa, Nepal, associated with the 2026 Nepal flood emergency.",
    "is_active": 1,
}


def seed_nepal_zone():
    db = SessionLocal()

    try:
        existing = (
            db.query(DisasterZone)
            .filter(
                DisasterZone.source_event_id
                == NEPAL_ZONE["source_event_id"]
            )
            .first()
        )

        if existing:
            print(
                f"NEPAL ZONE ALREADY EXISTS: "
                f"ID={existing.id} | "
                f"NAME={existing.name}"
            )
            return

        zone = DisasterZone(**NEPAL_ZONE)

        db.add(zone)
        db.commit()
        db.refresh(zone)

        print(
            f"NEPAL ZONE CREATED: "
            f"ID={zone.id} | "
            f"NAME={zone.name} | "
            f"SEVERITY={zone.severity}"
        )

    except Exception:
        db.rollback()
        raise

    finally:
        db.close()


if __name__ == "__main__":
    seed_nepal_zone()
