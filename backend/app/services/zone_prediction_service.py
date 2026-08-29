from pathlib import Path

import joblib

from app.database import SessionLocal
from app.models.zone import DisasterZone
from app.models.resource_demand import ResourceDemand
from app.services.population_service import get_population_at_point
from app.services.vulnerability_service import apply_vulnerability_adjustment
from app.ai.risk import calculate_risk_score, classify_risk
from app.ai.allocation import recommend_resources


BASE_DIR = Path(__file__).resolve().parents[3]

MODEL_PATH = (
    BASE_DIR
    / "ai_ml_engine"
    / "models"
    / "resource_predictor.pkl"
)

ENCODER_PATH = (
    BASE_DIR
    / "ai_ml_engine"
    / "models"
    / "resource_encoders.pkl"
)

INTERVAL_PATH = (
    BASE_DIR
    / "ai_ml_engine"
    / "models"
    / "prediction_interval_95.pkl"
)


model = joblib.load(MODEL_PATH)
encoders = joblib.load(ENCODER_PATH)
prediction_intervals = joblib.load(INTERVAL_PATH)

disaster_encoder = encoders["disaster_type"]
severity_encoder = encoders["severity"]


def build_prediction_interval(prediction):

    interval = {}

    resource_mapping = {
        "water": "water_needed",
        "food": "food_needed",
        "medical": "medical_needed",
        "shelter": "shelter_needed",
    }

    for resource_name, target_name in resource_mapping.items():

        calibration = prediction_intervals.get(
            target_name
        )

        if not calibration:
            continue

        lower_ratio = float(
            calibration.get(
                "lower_ratio",
                0.0,
            )
        )

        upper_ratio = float(
            calibration.get(
                "upper_ratio",
                0.0,
            )
        )

        predicted_value = float(
            prediction[resource_name]
        )

        lower_value = max(
            0.0,
            predicted_value
            * (1 + lower_ratio),
        )

        upper_value = max(
            lower_value,
            predicted_value
            * (1 + upper_ratio),
        )

        interval[resource_name] = {
            "lower": round(
                lower_value,
                2,
            ),
            "upper": round(
                upper_value,
                2,
            ),
        }

    return interval

def predict_zone_resources(zone_id: int):

    db = SessionLocal()

    try:
        zone = (
            db.query(DisasterZone)
            .filter(
                DisasterZone.id == zone_id
            )
            .first()
        )

        if not zone:
            return {
                "error": "Zone not found"
            }

        # Reuse the existing Milestone 2 demand record for
        # operational resources that are not produced by the
        # four-output ML model: personnel and rescue vehicles.
        resource_demand = (
            db.query(ResourceDemand)
            .filter(
                ResourceDemand.zone_id == zone_id
            )
            .order_by(
                ResourceDemand.created_at.desc()
            )
            .first()
        )

        stored_personnel_needed = int(
            getattr(
                resource_demand,
                "personnel_needed",
                0,
            ) or 0
        )

        stored_rescue_vehicles = int(
            getattr(
                resource_demand,
                "rescue_vehicles",
                0,
            ) or 0
        )

        disaster_type = str(
            zone.disaster_type
        ).strip().title()

        if disaster_type not in disaster_encoder.classes_:
            return {
                "error": (
                    f"Unsupported disaster type: "
                    f"{disaster_type}"
                )
            }

        disaster_encoded = int(
            disaster_encoder.transform(
                [disaster_type]
            )[0]
        )

        severity_value = str(
            zone.severity
        ).lower()

        severity_map = {
            "low": 1,
            "medium": 2,
            "high": 3,
        }

        if severity_value not in severity_map:
            return {
                "error": (
                    "Unsupported severity. "
                    "Allowed levels: LOW, MEDIUM, HIGH."
                )
            }

        severity = severity_map[
            severity_value
        ]

        severity_encoded = int(
            severity_encoder.transform(
                [severity]
            )[0]
        )

        population = int(
            zone.population_total
        )

        affected_population = int(
            zone.population_affected
        )

        damage_percent = float(
            severity * 20
        )

        worldpop = get_population_at_point(
            zone.latitude,
            zone.longitude,
        )

        population_density = float(
            worldpop["population"]
        )

        affected_ratio = (
            affected_population
            / max(population, 1)
        )

        severity_population = (
            severity * population
        )

        severity_damage = (
            severity * damage_percent
        )

        elderly_percent = (
            float(zone.vulnerability_index)
            * 20
        )

        children_percent = (
            float(zone.vulnerability_index)
            * 30
        )

        disabled_percent = (
            float(zone.vulnerability_index)
            * 10
        )

        medical_dependency_percent = (
            float(zone.vulnerability_index)
            * 15
        )

        vulnerability_score = (
            elderly_percent * 0.30
            + children_percent * 0.25
            + disabled_percent * 0.25
            + medical_dependency_percent * 0.20
        ) / 100

        features = [[
            disaster_encoded,
            severity_encoded,
            population,
            affected_population,
            damage_percent,
            population_density,
            affected_ratio,
            severity_population,
            severity_damage,
            elderly_percent,
            children_percent,
            disabled_percent,
            medical_dependency_percent,
            vulnerability_score,
        ]]

        prediction = model.predict(
            features
        )[0]

        base_demand = {
            "water_needed": float(
                prediction[0]
            ),
            "food_needed": float(
                prediction[1]
            ),
            "medical_needed": float(
                prediction[2]
            ),
            "shelter_needed": float(
                prediction[3]
            ),
        }

        adjusted_demand = (
            apply_vulnerability_adjustment(
                base_demand,
                elderly_percent,
                children_percent,
                disabled_percent,
                medical_dependency_percent,
            )
        )

        adjusted_demand = {
            "water_needed": float(
                adjusted_demand.get(
                    "water_needed",
                    base_demand[
                        "water_needed"
                    ],
                )
            ),
            "food_needed": float(
                adjusted_demand.get(
                    "food_needed",
                    base_demand[
                        "food_needed"
                    ],
                )
            ),
            "medical_needed": float(
                adjusted_demand.get(
                    "medical_needed",
                    base_demand[
                        "medical_needed"
                    ],
                )
            ),
            "shelter_needed": float(
                adjusted_demand.get(
                    "shelter_needed",
                    base_demand[
                        "shelter_needed"
                    ],
                )
            ),

            # Existing ResourceDemand values are preserved and
            # passed into the optimizer without modification.
            "transport_needed": stored_rescue_vehicles,
            "personnel_needed": stored_personnel_needed,
        }

        base_total = (
            base_demand["water_needed"]
            + base_demand["food_needed"]
            + base_demand["medical_needed"]
            + base_demand["shelter_needed"]
        )

        adjusted_total = (
            adjusted_demand["water_needed"]
            + adjusted_demand["food_needed"]
            + adjusted_demand["medical_needed"]
            + adjusted_demand["shelter_needed"]
        )

        if base_total > 0:
            adjustment_percent = (
                (
                    adjusted_total
                    - base_total
                )
                / base_total
            ) * 100
        else:
            adjustment_percent = 0.0

        risk_score = calculate_risk_score(
            str(zone.severity),
            severity,
            affected_population,
        )

        risk_level = str(
            classify_risk(risk_score)
        ).upper()

        if risk_level not in {
            "LOW",
            "MEDIUM",
            "HIGH",
        }:
            if risk_score >= 70:
                risk_level = "HIGH"
            elif risk_score >= 40:
                risk_level = "MEDIUM"
            else:
                risk_level = "LOW"

        recommended_resources = (
            recommend_resources(
                risk_level.title()
            )
        )

        prediction_interval_95 = (
            build_prediction_interval(
                {
                    "water": adjusted_demand[
                        "water_needed"
                    ],
                    "food": adjusted_demand[
                        "food_needed"
                    ],
                    "medical": adjusted_demand[
                        "medical_needed"
                    ],
                    "shelter": adjusted_demand[
                        "shelter_needed"
                    ],
                }
            )
        )

        return {
            "zone_id": zone.id,
            "zone_name": zone.name,

            "risk_score": risk_score,
            "risk_level": risk_level,
            "recommended_resources": (
                recommended_resources
            ),

            "prediction": adjusted_demand,

            "food": adjusted_demand[
                "food_needed"
            ],
            "water": adjusted_demand[
                "water_needed"
            ],
            "medical": adjusted_demand[
                "medical_needed"
            ],
            "shelter": adjusted_demand[
                "shelter_needed"
            ],

            "rescue_vehicles": adjusted_demand[
                "transport_needed"
            ],

            "personnel_needed": adjusted_demand[
                "personnel_needed"
            ],

            "confidence_level": 0.95,

            "prediction_interval_95": (
                prediction_interval_95
            ),

            "population_used": population,
            "affected_population_used": (
                affected_population
            ),
            "population_density_used": (
                population_density
            ),

            "vulnerability_score": (
                vulnerability_score
            ),

            "vulnerability_factors": {
                "children_percent": (
                    children_percent
                ),
                "elderly_percent": (
                    elderly_percent
                ),
                "disabled_percent": (
                    disabled_percent
                ),
                "medical_dependency_percent": (
                    medical_dependency_percent
                ),
            },

            "base_demand": base_demand,

            "vulnerability_adjustment_percent": (
                round(
                    adjustment_percent,
                    2,
                )
            ),

            "adjusted_demand": adjusted_demand,
        }

    finally:
        db.close()