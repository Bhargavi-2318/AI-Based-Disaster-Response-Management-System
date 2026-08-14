from fastapi.testclient import TestClient
from app.main import app

client = TestClient(app)


def test_prediction_success():

    payload = {
        "disaster_type": 0,
        "severity": 4,
        "population": 500000,
        "affected_population": 120000,
        "damage_percent": 35,
        "elderly_percent": 12,
        "children_percent": 18,
        "disabled_percent": 5,
        "medical_dependency_percent": 7
    }

    response = client.post(
        "/predict/demand",
        json=payload
    )

    assert response.status_code == 200

    data = response.json()

    assert "water_needed" in data
    assert "food_needed" in data
    assert "medical_needed" in data
    assert "shelter_needed" in data