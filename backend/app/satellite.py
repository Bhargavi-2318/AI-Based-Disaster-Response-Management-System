import requests

from app.config import SENTINEL_CLIENT_ID, SENTINEL_CLIENT_SECRET
from app.services.damage_extent import calculate_damage_extent

TOKEN_URL = "https://services.sentinel-hub.com/oauth/token"
CATALOG_URL = "https://services.sentinel-hub.com/api/v1/catalog/1.0.0/search"


def fetch_satellite_data():
    # Step 1: Get Access Token
    token_response = requests.post(
        TOKEN_URL,
        data={"grant_type": "client_credentials"},
        auth=(SENTINEL_CLIENT_ID, SENTINEL_CLIENT_SECRET),
    )

    if token_response.status_code != 200:
        return {
            "error": "Authentication failed",
            "details": token_response.text,
        }

    access_token = token_response.json()["access_token"]

    # Step 2: Search Satellite Imagery
    headers = {
        "Authorization": f"Bearer {access_token}",
        "Content-Type": "application/json",
        "Accept": "application/geo+json",
    }

    bbox = [77.5946, 12.9716, 77.6946, 13.0716]

    payload = {
        "bbox": bbox,
        "datetime": "2025-01-01T00:00:00Z/2025-01-31T23:59:59Z",
        "collections": ["sentinel-2-l2a"],
        "limit": 1,
    }

    response = requests.post(
        CATALOG_URL,
        headers=headers,
        json=payload,
    )

    if response.status_code != 200:
        return {
            "status_code": response.status_code,
            "response": response.text,
        }

    imagery = response.json()

    damage_extent = calculate_damage_extent(bbox)

    return {
        "status": "success",
        "satellite_source": "Sentinel-2 L2A",
        "bbox": bbox,
        "affected_area_sqkm": damage_extent["affected_area_sqkm"],
        "damage_extent_geojson": damage_extent["geometry"],
        "imagery": imagery,
    }