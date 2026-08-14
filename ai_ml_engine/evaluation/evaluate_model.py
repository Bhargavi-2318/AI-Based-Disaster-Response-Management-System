import os
import pandas as pd

from sklearn.model_selection import train_test_split
from sklearn.ensemble import RandomForestRegressor
from sklearn.preprocessing import LabelEncoder
from sklearn.multioutput import MultiOutputRegressor
from sklearn.metrics import mean_absolute_error, mean_squared_error, r2_score


DATASET_PATH = "ai_ml_engine/data/historical_disaster_data.csv"
RESULT_PATH = "ai_ml_engine/evaluation/prediction_comparison.csv"

TARGETS = [
    "water_needed",
    "food_needed",
    "medical_needed",
    "shelter_needed",
]


def build_model():
    return MultiOutputRegressor(
        RandomForestRegressor(
            n_estimators=100,
            random_state=42,
        )
    )


def calculate_metrics(y_true, y_pred):
    mae = mean_absolute_error(y_true, y_pred)
    rmse = mean_squared_error(y_true, y_pred) ** 0.5
    r2 = r2_score(y_true, y_pred)

    return mae, rmse, r2


def main():
    df = pd.read_csv(DATASET_PATH)

    encoder = LabelEncoder()

    df["disaster_type"] = encoder.fit_transform(
        df["disaster_type"]
    )

    df["affected_ratio"] = (
        df["affected_population"]
        / df["population"].replace(0, 1)
    )

    df["severity_population"] = (
        df["severity"] * df["population"]
    )

    df["severity_damage"] = (
        df["severity"] * df["damage_percent"]
    )

    baseline_features = [
        "disaster_type",
        "severity",
        "population",
        "affected_population",
        "damage_percent",
    ]

    engineered_features = baseline_features + [
        "affected_ratio",
        "severity_population",
        "severity_damage",
        "population_density",
    ]

    X_base = df[baseline_features]
    X_engineered = df[engineered_features]
    y = df[TARGETS]

    X_base_train, X_base_test, y_train, y_test = train_test_split(
        X_base,
        y,
        test_size=0.2,
        random_state=42,
    )

    X_engineered_train, X_engineered_test, _, _ = train_test_split(
        X_engineered,
        y,
        test_size=0.2,
        random_state=42,
    )

    baseline_model = build_model()
    engineered_model = build_model()

    baseline_model.fit(
        X_base_train,
        y_train,
    )

    engineered_model.fit(
        X_engineered_train,
        y_train,
    )

    baseline_predictions = baseline_model.predict(
        X_base_test
    )

    engineered_predictions = engineered_model.predict(
        X_engineered_test
    )

    baseline_mae, baseline_rmse, baseline_r2 = calculate_metrics(
        y_test,
        baseline_predictions,
    )

    engineered_mae, engineered_rmse, engineered_r2 = calculate_metrics(
        y_test,
        engineered_predictions,
    )

    comparison = pd.DataFrame()

    for i, target in enumerate(TARGETS):
        target_comparison = pd.DataFrame({
            "target": target,
            "actual": y_test[target].values,
            "predicted": engineered_predictions[:, i],
        })

        comparison = pd.concat(
            [
                comparison,
                target_comparison,
            ],
            ignore_index=True,
        )

    os.makedirs(
        "ai_ml_engine/evaluation",
        exist_ok=True,
    )

    comparison.to_csv(
        RESULT_PATH,
        index=False,
    )

    print("=" * 60)
    print("DAY 3 - FEATURE ENGINEERING & EVALUATION")
    print("=" * 60)

    print("\nEngineered Features:")
    print("affected_ratio")
    print("severity_population")
    print("severity_damage")
    print("population_density")

    print("\nPopulation Density:")
    print("USED - calculated from WorldPop raster")

    print("\nBASELINE MODEL")
    print(f"MAE  : {baseline_mae:.4f}")
    print(f"RMSE : {baseline_rmse:.4f}")
    print(f"R2   : {baseline_r2:.4f}")

    print("\nENGINEERED MODEL")
    print(f"MAE  : {engineered_mae:.4f}")
    print(f"RMSE : {engineered_rmse:.4f}")
    print(f"R2   : {engineered_r2:.4f}")

    print("\nPrediction comparison saved:")
    print(RESULT_PATH)

    print("=" * 60)


if __name__ == "__main__":
    main()