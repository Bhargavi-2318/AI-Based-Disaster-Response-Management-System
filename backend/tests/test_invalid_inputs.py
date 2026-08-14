from fastapi.testclient import TestClient
from app.main import app

client = TestClient(app)


def test_invalid_prediction_request():

    payload = {
        "disaster_type": 0,
        "severity": 4
    }

    response = client.post(
        "/predict/demand",
        json=payload
    )

    assert response.status_code == 422


def test_invalid_zone():

    response = client.get("/zone-prediction/999999")

    assert response.status_code == 200

    data = response.json()

    assert data["error"] == "Zone not found"


def test_invalid_scenario():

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
        "scenario": "invalid_scenario"
    }

    response = client.post(
        "/scenario/simulate",
        json=payload
    )

    assert response.status_code == 200