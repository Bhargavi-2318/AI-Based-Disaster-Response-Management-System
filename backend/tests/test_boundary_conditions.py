from fastapi.testclient import TestClient
from app.main import app

client = TestClient(app)


def test_zero_affected_population():

    payload = {
        "disaster_type": 0,
        "severity": 2,
        "population": 100000,
        "affected_population": 0,
        "damage_percent": 5,
        "elderly_percent": 8,
        "children_percent": 15,
        "disabled_percent": 2,
        "medical_dependency_percent": 4
    }

    response = client.post(
        "/predict/demand",
        json=payload
    )

    assert response.status_code == 200


def test_large_population():

    payload = {
        "disaster_type": 1,
        "severity": 4,
        "population": 10000000,
        "affected_population": 5000000,
        "damage_percent": 90,
        "elderly_percent": 15,
        "children_percent": 25,
        "disabled_percent": 7,
        "medical_dependency_percent": 10
    }

    response = client.post(
        "/predict/demand",
        json=payload
    )

    assert response.status_code == 200


def test_minimum_values():

    payload = {
        "disaster_type": 0,
        "severity": 1,
        "population": 1,
        "affected_population": 1,
        "damage_percent": 0,
        "elderly_percent": 0,
        "children_percent": 0,
        "disabled_percent": 0,
        "medical_dependency_percent": 0
    }

    response = client.post(
        "/predict/demand",
        json=payload
    )

    assert response.status_code == 200