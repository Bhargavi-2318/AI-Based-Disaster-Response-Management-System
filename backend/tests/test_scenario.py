from fastapi.testclient import TestClient
from app.main import app

client = TestClient(app)


def test_scenario_simulation():

    payload = {
        "features": [
            0,
            4,
            500000,
            120000,
            35,
            12,
            18,
            5,
            7
        ],
        "scenario": "population_x2"
    }

    response = client.post(
        "/scenario/simulate",
        json=payload
    )

    assert response.status_code == 200

    data = response.json()

    assert "water_needed" in data
    assert "food_needed" in data
    assert "medical_needed" in data
    assert "shelter_needed" in data
    assert "scenario" in data