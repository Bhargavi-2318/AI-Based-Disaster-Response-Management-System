import joblib

from pathlib import Path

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

model = joblib.load(MODEL_PATH)
encoders = joblib.load(ENCODER_PATH)


def predict_resource_demand(
    disaster_type,
    severity,
    population,
    affected_population,
    damage_percent,
    population_density,
    elderly_percent,
    children_percent,
    disabled_percent,
    medical_dependency_percent,
):

    disaster_classes = list(
        encoders["disaster_type"].classes_
    )

    severity_classes = list(
        encoders["severity"].classes_
    )

    if isinstance(disaster_type, int):
        disaster_type_encoded = disaster_type
    else:
        disaster_type_encoded = int(
            encoders["disaster_type"].transform(
                [disaster_type]
            )[0]
        )

    if isinstance(severity, int):
        if severity in severity_classes:
            severity_encoded = int(
                encoders["severity"].transform(
                    [severity]
                )[0]
            )
        else:
            severity_encoded = severity
    else:
        severity_encoded = int(
            encoders["severity"].transform(
                [severity]
            )[0]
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

    vulnerability_score = (
        elderly_percent * 0.30
        + children_percent * 0.25
        + disabled_percent * 0.25
        + medical_dependency_percent * 0.20
    ) / 100

    features = [
        disaster_type_encoded,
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
    ]

    prediction = model.predict([features])[0]

    return {
        "water_needed": float(prediction[0]),
        "food_needed": float(prediction[1]),
        "medical_needed": float(prediction[2]),
        "shelter_needed": float(prediction[3]),
    }