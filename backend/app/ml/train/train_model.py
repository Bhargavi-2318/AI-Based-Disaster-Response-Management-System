import pandas as pd
import joblib

from sklearn.model_selection import train_test_split
from sklearn.ensemble import RandomForestRegressor
from sklearn.preprocessing import LabelEncoder
from sklearn.multioutput import MultiOutputRegressor


DATASET_PATH = "app/ml/data/disaster_dataset.csv"
MODEL_PATH = "app/ml/models/resource_prediction_model.pkl"
ENCODER_PATH = "app/ml/models/label_encoder.pkl"


def load_dataset():
    df = pd.read_csv(DATASET_PATH)
    return df


def encode_features(df):
    encoder = LabelEncoder()

    df["disaster_type"] = encoder.fit_transform(df["disaster_type"])

    joblib.dump(encoder, ENCODER_PATH)

    return df


def prepare_data(df):

    X = df[
        [
            "disaster_type",
            "population",
            "affected_population",
            "damage_percent",
            "elderly_percent",
            "children_percent",
            "medical_dependency_percent",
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

    return train_test_split(
        X,
        y,
        test_size=0.2,
        random_state=42,
    )


def train_model():

    df = load_dataset()

    df = encode_features(df)

    X_train, X_test, y_train, y_test = prepare_data(df)

    model = MultiOutputRegressor(
        RandomForestRegressor(
            n_estimators=100,
            random_state=42,
        )
    )

    model.fit(X_train, y_train)

    joblib.dump(model, MODEL_PATH)

    score = model.score(X_test, y_test)

    print("=" * 50)
    print("Model Trained Successfully")
    print(f"Accuracy : {score:.4f}")
    print(f"Model Saved : {MODEL_PATH}")
    print(f"Encoder Saved : {ENCODER_PATH}")
    print("=" * 50)


if __name__ == "__main__":
    train_model()