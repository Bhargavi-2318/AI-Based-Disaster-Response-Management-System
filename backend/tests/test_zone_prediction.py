from fastapi.testclient import TestClient
from app.main import app

client = TestClient(app)


def test_zone_prediction():

    response = client.get("/zone-prediction/1")

    assert response.status_code == 200

    data = response.json()

    assert "zone_id" in data
    assert "zone_name" in data
    assert "risk_score" in data
    assert "risk_level" in data
    assert "recommended_resources" in data
    assert "prediction" in data

    prediction = data["prediction"]

    assert "water_needed" in prediction
    assert "food_needed" in prediction
    assert "medical_needed" in prediction
    assert "shelter_needed" in prediction