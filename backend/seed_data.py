"""
Seed Data Script — AI Disaster Response Management System
==========================================================

Creates realistic demo data for the disaster response system:

    - 6 Resource Depots
    - Resources distributed across multiple depots
    - Resource coordinates synchronized with depot coordinates
    - Existing Disaster Zones are preserved
    - Existing Field Teams are preserved

Usage:

    cd backend

    Normal:
        python seed_data.py

    Force re-seed:
        python seed_data.py --force

IMPORTANT:

    Normal execution never deletes existing data.

    --force clears allocation/resource seed data and recreates resources. Existing depots, disaster zones and field teams are preserved.
"""

import sys
import os


# ============================================================
# Backend path
# ============================================================

sys.path.insert(0, os.path.dirname(__file__))


# ============================================================
# Database
# ============================================================

from app.database import engine, Base, SessionLocal


# ============================================================
# Models
# ============================================================

from app.models.zone import DisasterZone
from app.models.resource import Resource
from app.models.depot import Depot
from app.models.event import FieldTeam
from app.models.allocation import Allocation


# ============================================================
# Seed Function
# ============================================================

def seed_all():

    # Create tables if they do not exist
    Base.metadata.create_all(bind=engine)

    db = SessionLocal()

    try:

        # ====================================================
        # Existing Data Check
        # ====================================================

        if db.query(Depot).count() > 0:

            print(
                "[SEED] Database already has data."
            )

            if "--force" not in sys.argv:

                print(
                    "[SEED] No changes made."
                )

                print(
                    "[SEED] Use --force to refresh resources "
                    "without deleting zones or teams."
                )

                return

            print(
                "[SEED] --force detected."
            )

            print(
                "[SEED] Clearing existing seed data..."
            )

            # IMPORTANT:
            # Disaster zones and field teams are intentionally preserved.
            # They may contain the project's full 9-zone / 10-team dataset.
            #
            # Allocation records reference resources through a foreign key,
            # so allocations must be removed before resources are recreated.
            #
            # Depots, zones and teams remain untouched.

            allocation_count = db.query(Allocation).count()

            if allocation_count > 0:
                db.query(Allocation).delete(
                    synchronize_session=False
                )

                print(
                    f"[SEED] Cleared {allocation_count} allocation records."
                )

            db.query(Resource).delete(
                synchronize_session=False
            )

            db.commit()

            print(
                "[SEED] Existing resources cleared."
            )

            print(
                "[SEED] Existing depots, zones and teams preserved."
            )

        # ====================================================
        # 1. DEPOTS
        # ====================================================

        print(
            "\n[SEED] Creating resource depots..."
        )

        depots_data = [

            {
                "name": "Hyderabad Central Depot",
                "city": "Hyderabad",
                "state": "Telangana",
                "latitude": 17.3850,
                "longitude": 78.4867,
                "capacity_units": 50000,
                "is_active": 1,
                "contact_name": "Ramesh",
                "contact_phone": "9876543210",
            },

            {
                "name": "Delhi North Depot",
                "city": "Delhi",
                "state": "Delhi",
                "latitude": 28.6139,
                "longitude": 77.2090,
                "capacity_units": 100000,
                "is_active": 1,
                "contact_name": "North Operations Team",
                "contact_phone": "9876500001",
            },

            {
                "name": "Mumbai West Depot",
                "city": "Mumbai",
                "state": "Maharashtra",
                "latitude": 19.0760,
                "longitude": 72.8777,
                "capacity_units": 100000,
                "is_active": 1,
                "contact_name": "West Operations Team",
                "contact_phone": "9876500002",
            },

            {
                "name": "Bengaluru South Depot",
                "city": "Bengaluru",
                "state": "Karnataka",
                "latitude": 12.9716,
                "longitude": 77.5946,
                "capacity_units": 100000,
                "is_active": 1,
                "contact_name": "South Operations Team",
                "contact_phone": "9876500003",
            },

            {
                "name": "Kolkata East Depot",
                "city": "Kolkata",
                "state": "West Bengal",
                "latitude": 22.5726,
                "longitude": 88.3639,
                "capacity_units": 100000,
                "is_active": 1,
                "contact_name": "East Operations Team",
                "contact_phone": "9876500004",
            },

            {
                "name": "Guwahati Northeast Depot",
                "city": "Guwahati",
                "state": "Assam",
                "latitude": 26.1445,
                "longitude": 91.7362,
                "capacity_units": 100000,
                "is_active": 1,
                "contact_name": "Northeast Operations Team",
                "contact_phone": "9876500005",
            },
        ]

        depot_objects = []

        for depot_data in depots_data:

            depot = (
                db.query(Depot)
                .filter(
                    Depot.city == depot_data["city"]
                )
                .first()
            )

            if depot:
                for key, value in depot_data.items():
                    setattr(depot, key, value)
            else:
                depot = Depot(**depot_data)
                db.add(depot)

            depot_objects.append(depot)

        db.commit()

        for depot in depot_objects:
            db.refresh(depot)

        depot_map = {
            depot.city: depot
            for depot in depot_objects
        }

        print(
            f"[SEED] Verified {len(depot_objects)} depots."
        )

        # ====================================================
        # 2. RESOURCES
        # ====================================================

        print(
            "\n[SEED] Creating resources..."
        )

        resources_template = [
            {
                "name": "Food Packets",
                "category": "food",
                "unit": "units",
                "quantity_total": 5000,
                "critical_threshold": 0.20,
                "resource_type": "food",
                "status": "Available",
            },
            {
                "name": "Water Bottles",
                "category": "water",
                "unit": "units",
                "quantity_total": 10000,
                "critical_threshold": 0.20,
                "resource_type": "water",
                "status": "Available",
            },
            {
                "name": "Medical Kits",
                "category": "medical",
                "unit": "units",
                "quantity_total": 2000,
                "critical_threshold": 0.20,
                "resource_type": "medical",
                "status": "Available",
            },
            {
                "name": "ORS Packets",
                "category": "medical",
                "unit": "packets",
                "quantity_total": 3000,
                "critical_threshold": 0.20,
                "resource_type": "medical",
                "status": "Available",
            },
            {
                "name": "Emergency Blankets",
                "category": "shelter",
                "unit": "units",
                "quantity_total": 3000,
                "critical_threshold": 0.20,
                "resource_type": "shelter",
                "status": "Available",
            },
            {
                "name": "Rescue Ambulances",
                "category": "ambulance",
                "unit": "units",
                "quantity_total": 10,
                "critical_threshold": 0.20,
                "resource_type": "ambulance",
                "status": "Available",
            },
            {
                "name": "Ambulance",
                "category": "Medical",
                "unit": "vehicle",
                "quantity_total": 5,
                "critical_threshold": 0.20,
                "resource_type": "Emergency Vehicle",
                "status": "Available",
            },
        ]

        # ----------------------------------------------------
        # Multi-depot inventory
        #
        # A resource TYPE can exist at multiple depots.
        # Each depot has its own inventory record and quantity.
        #
        # This allows the optimizer to:
        #   1. Prefer a nearby depot.
        #   2. Use multiple depots when one depot is insufficient.
        #   3. Track inventory independently per depot.
        # ----------------------------------------------------

        depot_inventory = {
            "Hyderabad": {
                "Food Packets": 5000,
                "Water Bottles": 8000,
                "Medical Kits": 2000,
                "ORS Packets": 3000,
                "Emergency Blankets": 1500,
                "Rescue Ambulances": 5,
                "Ambulance": 5,
            },
            "Delhi": {
                "Food Packets": 6000,
                "Water Bottles": 12000,
                "Medical Kits": 2500,
                "ORS Packets": 3500,
                "Emergency Blankets": 2500,
                "Rescue Ambulances": 8,
                "Ambulance": 5,
            },
            "Mumbai": {
                "Food Packets": 6000,
                "Water Bottles": 12000,
                "Medical Kits": 3000,
                "ORS Packets": 3500,
                "Emergency Blankets": 3000,
                "Rescue Ambulances": 8,
                "Ambulance": 5,
            },
            "Bengaluru": {
                "Food Packets": 7000,
                "Water Bottles": 15000,
                "Medical Kits": 3500,
                "ORS Packets": 4000,
                "Emergency Blankets": 3500,
                "Rescue Ambulances": 12,
                "Ambulance": 8,
            },
            "Kolkata": {
                "Food Packets": 6000,
                "Water Bottles": 12000,
                "Medical Kits": 3000,
                "ORS Packets": 3500,
                "Emergency Blankets": 3000,
                "Rescue Ambulances": 8,
                "Ambulance": 5,
            },
            "Guwahati": {
                "Food Packets": 5000,
                "Water Bottles": 10000,
                "Medical Kits": 2500,
                "ORS Packets": 3000,
                "Emergency Blankets": 3500,
                "Rescue Ambulances": 6,
                "Ambulance": 4,
            },
        }

        resource_objects = []

        template_by_name = {
            item["name"]: item
            for item in resources_template
        }

        for depot_city, inventory in depot_inventory.items():

            depot = depot_map[depot_city]

            for resource_name, quantity_total in inventory.items():

                template = template_by_name[resource_name]

                quantity_total = int(quantity_total)

                quantity_available = quantity_total
                quantity_deployed = 0

                resource = Resource(
                    name=template["name"],
                    category=template["category"],
                    unit=template["unit"],
                    quantity_available=quantity_available,
                    quantity_total=quantity_total,
                    quantity_deployed=quantity_deployed,
                    critical_threshold=template[
                        "critical_threshold"
                    ],
                    depot_id=depot.id,
                    resource_type=template[
                        "resource_type"
                    ],
                    quantity=quantity_available,
                    latitude=depot.latitude,
                    longitude=depot.longitude,
                    status=template["status"],
                )

                db.add(resource)
                resource_objects.append(resource)

        db.commit()

        print(
            f"[SEED] Created {len(resource_objects)} "
            "multi-depot resource inventory records."
        )

        print("[SEED] Resource inventory by depot:")

        for depot_city, inventory in depot_inventory.items():

            total_records = len(inventory)

            print(
                f"       {depot_city}: "
                f"{total_records} resource types"
            )

        print(
            "[SEED] Resource coordinates synchronized "
            "with assigned depot coordinates."
        )

        # ====================================================
        # 3. DISASTER ZONES
        # ====================================================

        print(
            "\n[SEED] Creating disaster zones..."
        )

        zones_data = [

            {
                "name": "Kerala — Wayanad Flood Zone",
                "state": "Kerala",
                "district": "Wayanad",
                "latitude": 11.6854,
                "longitude": 76.1320,
                "area_sq_km": 2131.0,
                "disaster_type": "flood",
                "severity": "critical",
                "severity_score": 9.2,
                "population_affected": 182000,
                "population_total": 817000,
                "vulnerability_index": 0.72,
                "source": "ndma",
                "source_event_id": "KL-2024-WY-001",
                "description": (
                    "Severe flooding in Wayanad due to heavy "
                    "monsoon rains. Multiple villages cut off."
                ),
            },

            {
                "name": "Odisha — Puri Cyclone Zone",
                "state": "Odisha",
                "district": "Puri",
                "latitude": 19.8132,
                "longitude": 85.8314,
                "area_sq_km": 3479.0,
                "disaster_type": "cyclone",
                "severity": "high",
                "severity_score": 7.8,
                "population_affected": 95000,
                "population_total": 1500000,
                "vulnerability_index": 0.61,
                "source": "ndma",
                "source_event_id": "OR-2024-PU-002",
                "description": (
                    "Cyclone aftermath — coastal flooding "
                    "and infrastructure damage."
                ),
            },

            {
                "name": "Assam — Brahmaputra River Flood",
                "state": "Assam",
                "district": "Dhubri",
                "latitude": 26.0020,
                "longitude": 89.9774,
                "area_sq_km": 2815.0,
                "disaster_type": "flood",
                "severity": "critical",
                "severity_score": 8.5,
                "population_affected": 246000,
                "population_total": 1400000,
                "vulnerability_index": 0.68,
                "source": "ndma",
                "source_event_id": "AS-2024-DB-003",
                "description": (
                    "Brahmaputra breached banks — annual flood "
                    "worse than usual."
                ),
            },

            {
                "name": "Gujarat — Kutch Earthquake Zone",
                "state": "Gujarat",
                "district": "Kutch",
                "latitude": 23.2420,
                "longitude": 69.6669,
                "area_sq_km": 45652.0,
                "disaster_type": "earthquake",
                "severity": "medium",
                "severity_score": 5.5,
                "population_affected": 28000,
                "population_total": 2100000,
                "vulnerability_index": 0.44,
                "source": "usgs",
                "source_event_id": "usp000jq01",
                "description": (
                    "M5.2 earthquake near Bhuj. Structural "
                    "damage to older buildings."
                ),
            },

            {
                "name": "Uttarakhand — Chamoli Landslide",
                "state": "Uttarakhand",
                "district": "Chamoli",
                "latitude": 30.4086,
                "longitude": 79.3100,
                "area_sq_km": 784.0,
                "disaster_type": "landslide",
                "severity": "high",
                "severity_score": 7.2,
                "population_affected": 14500,
                "population_total": 390000,
                "vulnerability_index": 0.79,
                "source": "ndma",
                "source_event_id": "UT-2024-CH-005",
                "description": (
                    "Flash flood-triggered landslide blocks "
                    "NH-7 highway."
                ),
            },

            {
                "name": "Bihar — Kosi River Flooding",
                "state": "Bihar",
                "district": "Supaul",
                "latitude": 26.1203,
                "longitude": 86.6027,
                "area_sq_km": 2410.0,
                "disaster_type": "flood",
                "severity": "high",
                "severity_score": 7.4,
                "population_affected": 78000,
                "population_total": 2200000,
                "vulnerability_index": 0.65,
                "source": "ndma",
                "source_event_id": "BH-2024-SP-006",
                "description": (
                    "Kosi River flood with worsening "
                    "displacement."
                ),
            },

            {
                "name": "Tamil Nadu — Chennai Coastal Flood",
                "state": "Tamil Nadu",
                "district": "Chennai",
                "latitude": 13.0827,
                "longitude": 80.2707,
                "area_sq_km": 174.0,
                "disaster_type": "flood",
                "severity": "medium",
                "severity_score": 5.8,
                "population_affected": 42000,
                "population_total": 7000000,
                "vulnerability_index": 0.38,
                "source": "gdacs",
                "source_event_id": "GDACS-FL-2024-TN-001",
                "description": (
                    "Heavy rainfall causing waterlogging "
                    "in low-lying areas."
                ),
            },

            {
                "name": "Rajasthan — Barmer Drought Zone",
                "state": "Rajasthan",
                "district": "Barmer",
                "latitude": 25.7490,
                "longitude": 71.3936,
                "area_sq_km": 28387.0,
                "disaster_type": "drought",
                "severity": "low",
                "severity_score": 3.5,
                "population_affected": 11000,
                "population_total": 2500000,
                "vulnerability_index": 0.55,
                "source": "ndma",
                "source_event_id": "RJ-2024-BM-008",
                "description": (
                    "Prolonged rainfall deficit causing "
                    "water scarcity."
                ),
            },
        ]

        existing_zone_count = db.query(
            DisasterZone
        ).count()

        if existing_zone_count > 0:

            zone_objects = (
                db.query(DisasterZone)
                .order_by(DisasterZone.id)
                .all()
            )

            print(
                f"[SEED] Preserved {len(zone_objects)} existing disaster zones."
            )

        else:

            zone_objects = []

            for zone_data in zones_data:

                zone = DisasterZone(
                    **zone_data
                )

                db.add(zone)
                zone_objects.append(zone)

            db.commit()

            for zone in zone_objects:
                db.refresh(zone)

            print(
                f"[SEED] Created {len(zone_objects)} disaster zones."
            )

        # ====================================================
        # 4. FIELD TEAMS
        # ====================================================

        print(
            "\n[SEED] Creating field teams..."
        )

        teams_data = [

            {
                "team_code": "NDRF-Alpha-1",
                "team_name": "NDRF Alpha Response Team 1",
                "members": 45,
                "zone_id": zone_objects[0].id,
                "depot_id": depot_map["Hyderabad"].id,
                "status": "deployed",
                "current_lat": 11.6900,
                "current_lon": 76.1400,
                "location_txt": "Wayanad, Kerala",
                "lead_name": "Maj. Arjun Singh",
                "lead_phone": "+91-99001-12345",
            },

            {
                "team_code": "SDRF-Odisha-3",
                "team_name": "Odisha SDRF Team 3",
                "members": 30,
                "zone_id": zone_objects[1].id,
                "depot_id": depot_map["Kolkata"].id,
                "status": "deployed",
                "current_lat": 19.8200,
                "current_lon": 85.8300,
                "location_txt": "Puri, Odisha",
                "lead_name": "Cdr. Bikash Das",
                "lead_phone": "+91-99002-23456",
            },

            {
                "team_code": "NDRF-Bravo-2",
                "team_name": "NDRF Bravo Response Team 2",
                "members": 50,
                "zone_id": zone_objects[2].id,
                "depot_id": depot_map["Guwahati"].id,
                "status": "deployed",
                "current_lat": 26.0100,
                "current_lon": 89.9800,
                "location_txt": "Dhubri, Assam",
                "lead_name": "Col. Ravi Nair",
                "lead_phone": "+91-99003-34567",
            },

            {
                "team_code": "NDRF-Delta-4",
                "team_name": "NDRF Delta Medical Team",
                "members": 25,
                "zone_id": zone_objects[4].id,
                "depot_id": depot_map["Delhi"].id,
                "status": "transit",
                "current_lat": 30.0000,
                "current_lon": 78.9000,
                "location_txt": (
                    "En route to Chamoli, Uttarakhand"
                ),
                "lead_name": "Dr. Meena Gupta",
                "lead_phone": "+91-99004-45678",
            },

            {
                "team_code": "SDRF-Bihar-5",
                "team_name": "Bihar SDRF Flood Relief Team",
                "members": 35,
                "zone_id": zone_objects[5].id,
                "depot_id": depot_map["Kolkata"].id,
                "status": "deployed",
                "current_lat": 26.1300,
                "current_lon": 86.6100,
                "location_txt": "Supaul, Bihar",
                "lead_name": "Insp. Rajan Verma",
                "lead_phone": "+91-99005-56789",
            },

            {
                "team_code": "NDRF-Echo-6",
                "team_name": "NDRF Standby Reserve Team",
                "members": 40,
                "zone_id": None,
                "depot_id": depot_map["Hyderabad"].id,
                "status": "standby",
                "current_lat": 17.3850,
                "current_lon": 78.4867,
                "location_txt": "Hyderabad Central Depot",
                "lead_name": "Cdr. Lakshmi Rao",
                "lead_phone": "+91-99006-67890",
            },
        ]

        existing_team_count = db.query(
            FieldTeam
        ).count()

        if existing_team_count > 0:

            print(
                f"[SEED] Preserved {existing_team_count} existing field teams."
            )

        else:

            for team_data in teams_data:

                team = FieldTeam(
                    **team_data
                )

                db.add(team)

            db.commit()

            print(
                f"[SEED] Created {len(teams_data)} field teams."
            )

        # ====================================================
        # FINAL SUMMARY
        # ====================================================

        print(
            "\n=============================================="
        )

        print(
            "[SEED] SUCCESS: Seeding complete!"
        )

        print(
            "=============================================="
        )

        print(
            f"Depots    : {db.query(Depot).count()}"
        )

        print(
            f"Resources : {db.query(Resource).count()}"
        )

        print(
            f"Zones     : {db.query(DisasterZone).count()}"
        )

        print(
            f"Teams     : {db.query(FieldTeam).count()}"
        )

        print(
            "=============================================="
        )

        print(
            "\nServer:"
        )

        print(
            "python -m uvicorn app.main:app --reload"
        )

        print(
            "\nSwagger:"
        )

        print(
            "http://localhost:8000/docs"
        )

    except Exception as e:

        db.rollback()

        print(
            f"\n[SEED] ERROR: {e}"
        )

        raise

    finally:

        db.close()


# ============================================================
# Main
# ============================================================

if __name__ == "__main__":
    seed_all()