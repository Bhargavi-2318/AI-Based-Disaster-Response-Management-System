import os
import pandas as pd
import joblib
import numpy as np

from sklearn.model_selection import train_test_split
from sklearn.ensemble import RandomForestRegressor
from sklearn.preprocessing import LabelEncoder
from sklearn.multioutput import MultiOutputRegressor

from pathlib import Path


BASE_DIR = Path(__file__).resolve().parents[2]

DATASET_PATH = (
    BASE_DIR
    / "ai_ml_engine"
    / "data"
    / "historical_disaster_data.csv"
)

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


def load_dataset():
    return pd.read_csv(DATASET_PATH)


def prepare_data(df):

    disaster_encoder = LabelEncoder()
    severity_encoder = LabelEncoder()

    df["disaster_type"] = disaster_encoder.fit_transform(
        df["disaster_type"]
    )

    df["severity"] = severity_encoder.fit_transform(
        df["severity"]
    )

    df["vulnerability_score"] = (
        df["elderly_percent"] * 0.30
        + df["children_percent"] * 0.25
        + df["disabled_percent"] * 0.25
        + df["medical_dependency_percent"] * 0.20
    )

    df["vulnerability_score"] = (
        df["vulnerability_score"] / 100
    )

    X = df[
        [
            "disaster_type",
            "severity",
            "population",
            "affected_population",
            "damage_percent",
            "population_density",
            "affected_ratio",
            "severity_population",
            "severity_damage",
            "elderly_percent",
            "children_percent",
            "disabled_percent",
            "medical_dependency_percent",
            "vulnerability_score",
        ]
    ]

    y = df[
        [
            "water_needed",
            "food_needed",
            "medical_needed",
            "shelter_needed",
        ]
    ]

    y = y.copy()

    y["water_needed"] *= (
        1 + df["vulnerability_score"]
    )

    y["food_needed"] *= (
        1 + df["vulnerability_score"]
    )

    y["medical_needed"] *= (
        1 + df["vulnerability_score"]
    )

    y["shelter_needed"] *= (
        1 + df["vulnerability_score"]
    )

    encoders = {
        "disaster_type": disaster_encoder,
        "severity": severity_encoder,
    }

    return X, y, encoders


def calculate_prediction_intervals(
    model,
    X_test,
    y_test,
):
    test_predictions = model.predict(
        X_test
    )

    prediction_interval_95 = {}

    for index, target in enumerate(
        y_test.columns
    ):

        actual_values = (
            y_test[target].to_numpy(
                dtype=float
            )
        )

        predicted_values = (
            test_predictions[:, index]
        )

        safe_actual_values = np.maximum(
            np.abs(actual_values),
            1.0,
        )

        relative_errors = (
            actual_values
            - predicted_values
        ) / safe_actual_values

        lower_ratio = float(
            np.quantile(
                relative_errors,
                0.025,
            )
        )

        upper_ratio = float(
            np.quantile(
                relative_errors,
                0.975,
            )
        )

        prediction_interval_95[target] = {
            "lower_ratio": lower_ratio,
            "upper_ratio": upper_ratio,
        }

    return prediction_interval_95


def train_model():

    os.makedirs(
        MODEL_PATH.parent,
        exist_ok=True,
    )

    df = load_dataset()

    df["affected_ratio"] = (
        df["affected_population"]
        / df["population"].replace(
            0,
            1,
        )
    )

    df["severity_population"] = (
        df["severity"]
        * df["population"]
    )

    df["severity_damage"] = (
        df["severity"]
        * df["damage_percent"]
    )

    X, y, encoders = prepare_data(
        df
    )

    X_train, X_test, y_train, y_test = (
        train_test_split(
            X,
            y,
            test_size=0.2,
            random_state=42,
        )
    )

    model = MultiOutputRegressor(
        RandomForestRegressor(
            n_estimators=100,
            random_state=42,
        )
    )

    model.fit(
        X_train,
        y_train,
    )

    prediction_interval_95 = (
        calculate_prediction_intervals(
            model,
            X_test,
            y_test,
        )
    )

    joblib.dump(
        model,
        MODEL_PATH,
    )

    joblib.dump(
        encoders,
        ENCODER_PATH,
    )

    joblib.dump(
        prediction_interval_95,
        INTERVAL_PATH,
    )

    score = model.score(
        X_test,
        y_test,
    )

    print("\nVulnerability Features:")
    print("elderly_percent")
    print("children_percent")
    print("disabled_percent")
    print("medical_dependency_percent")

    print("\nVulnerability Formula:")
    print("elderly      : 30%")
    print("children     : 25%")
    print("disabled     : 25%")
    print("medical dependency : 20%")

    print(
        "\nVulnerability-weighted resource demand: ENABLED"
    )

    print(
        "\n95% prediction interval calibration: ENABLED"
    )

    print(
        "\nCalibration method: RELATIVE RESIDUALS"
    )

    print(
        f"\nR2 Score : {score:.4f}"
    )

    print(
        f"Model Saved : {MODEL_PATH}"
    )

    print(
        f"Encoders Saved : {ENCODER_PATH}"
    )

    print(
        f"Prediction Interval Saved : {INTERVAL_PATH}"
    )

    print("=" * 60)


if __name__ == "__main__":
    train_model()