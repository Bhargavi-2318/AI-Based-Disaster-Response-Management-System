"""
Road Accessibility and Alternative Routing Service
Module 2 - Logistics Routing

The service keeps road accessibility separate from Module 1 allocation data.
It accepts reported road closure points and evaluates OSRM alternative routes.

Status values:
    open      -> route is usable
    damaged   -> route is usable with a penalty/warning
    blocked   -> route must not pass through the reported closure point
"""

from __future__ import annotations

import math
from typing import Any, Dict, Iterable, List, Optional, Sequence, Tuple

import requests


OSRM_BASE_URL = "https://router.project-osrm.org/route/v1/driving"
OSRM_TIMEOUT_SECONDS = 30

VALID_STATUSES = {"open", "damaged", "blocked"}

# Distance from a reported road incident point at which a route is considered
# to be using that road segment.  This is intentionally configurable.
DEFAULT_INCIDENT_RADIUS_METERS = 250.0


def _haversine_m(
    lat1: float,
    lon1: float,
    lat2: float,
    lon2: float,
) -> float:
    radius = 6_371_000.0

    phi1 = math.radians(float(lat1))
    phi2 = math.radians(float(lat2))
    d_phi = math.radians(float(lat2) - float(lat1))
    d_lambda = math.radians(float(lon2) - float(lon1))

    a = (
        math.sin(d_phi / 2.0) ** 2
        + math.cos(phi1)
        * math.cos(phi2)
        * math.sin(d_lambda / 2.0) ** 2
    )

    return radius * 2.0 * math.atan2(
        math.sqrt(a),
        math.sqrt(max(0.0, 1.0 - a)),
    )


def _point_to_route_distance_m(
    latitude: float,
    longitude: float,
    route_coordinates: Sequence[Sequence[float]],
) -> float:
    """
    Approximate the distance from an incident point to a route.

    Route coordinates are OSRM [longitude, latitude] pairs.
    We use vertex distance here rather than a heavy GIS dependency so the
    accessibility check remains lightweight and works with the existing stack.
    """
    if not route_coordinates:
        return float("inf")

    minimum = float("inf")

    for point in route_coordinates:
        if not isinstance(point, (list, tuple)) or len(point) < 2:
            continue

        try:
            lon = float(point[0])
            lat = float(point[1])
        except (TypeError, ValueError):
            continue

        distance = _haversine_m(
            latitude,
            longitude,
            lat,
            lon,
        )

        if distance < minimum:
            minimum = distance

    return minimum


def normalize_incidents(
    incidents: Optional[Iterable[Dict[str, Any]]],
) -> List[Dict[str, Any]]:
    normalized: List[Dict[str, Any]] = []

    for index, incident in enumerate(incidents or []):
        if not isinstance(incident, dict):
            continue

        try:
            latitude = float(
                incident.get("latitude", incident.get("lat"))
            )
            longitude = float(
                incident.get("longitude", incident.get("lon"))
            )
        except (TypeError, ValueError):
            continue

        status = str(
            incident.get("status", "open")
        ).strip().lower()

        if status not in VALID_STATUSES:
            status = "open"

        try:
            radius_m = float(
                incident.get(
                    "radius_m",
                    DEFAULT_INCIDENT_RADIUS_METERS,
                )
            )
        except (TypeError, ValueError):
            radius_m = DEFAULT_INCIDENT_RADIUS_METERS

        radius_m = max(25.0, min(radius_m, 2_000.0))

        normalized.append(
            {
                "id": str(
                    incident.get(
                        "id",
                        f"road-{index + 1}",
                    )
                ),
                "name": str(
                    incident.get(
                        "name",
                        "Reported road segment",
                    )
                ),
                "latitude": latitude,
                "longitude": longitude,
                "status": status,
                "radius_m": radius_m,
            }
        )

    return normalized


def _request_osrm_alternatives(
    origin_latitude: float,
    origin_longitude: float,
    destination_latitude: float,
    destination_longitude: float,
) -> List[Dict[str, Any]]:
    coordinates = (
        f"{float(origin_longitude)},{float(origin_latitude)};"
        f"{float(destination_longitude)},{float(destination_latitude)}"
    )

    response = requests.get(
        f"{OSRM_BASE_URL}/{coordinates}",
        params={
            "alternatives": "true",
            "overview": "full",
            "geometries": "geojson",
            "steps": "false",
        },
        timeout=OSRM_TIMEOUT_SECONDS,
    )

    response.raise_for_status()

    payload = response.json()

    if payload.get("code") != "Ok":
        return []

    return payload.get("routes") or []


def _convert_osrm_route(
    route: Dict[str, Any],
) -> Dict[str, Any]:
    geometry = (
        route.get("geometry")
        or {}
    )

    coordinates = (
        geometry.get("coordinates")
        if isinstance(geometry, dict)
        else []
    )

    distance_km = float(
        route.get("distance", 0.0)
    ) / 1000.0

    travel_time_minutes = float(
        route.get("duration", 0.0)
    ) / 60.0

    return {
        "distance_km": round(distance_km, 2),
        "estimated_hours": round(
            travel_time_minutes / 60.0,
            2,
        ),
        "travel_time_minutes": round(
            travel_time_minutes,
            2,
        ),
        "route_coordinates": coordinates or [],
    }


def evaluate_route_accessibility(
    route_coordinates: Sequence[Sequence[float]],
    incidents: Sequence[Dict[str, Any]],
) -> Dict[str, Any]:
    blocked: List[Dict[str, Any]] = []
    damaged: List[Dict[str, Any]] = []

    for incident in incidents:
        distance_m = _point_to_route_distance_m(
            incident["latitude"],
            incident["longitude"],
            route_coordinates,
        )

        result = {
            **incident,
            "distance_to_route_m": round(
                distance_m,
                1,
            ),
        }

        if distance_m <= incident["radius_m"]:
            if incident["status"] == "blocked":
                blocked.append(result)
            elif incident["status"] == "damaged":
                damaged.append(result)

    if blocked:
        status = "blocked"
        feasible = False
    elif damaged:
        status = "damaged"
        feasible = True
    else:
        status = "open"
        feasible = True

    return {
        "status": status,
        "feasible": feasible,
        "blocked_roads": blocked,
        "damaged_roads": damaged,
    }


def get_accessible_route(
    origin_latitude: float,
    origin_longitude: float,
    destination_latitude: float,
    destination_longitude: float,
    incidents: Optional[Iterable[Dict[str, Any]]] = None,
) -> Dict[str, Any]:
    normalized_incidents = normalize_incidents(incidents)

    try:
        osrm_routes = _request_osrm_alternatives(
            origin_latitude,
            origin_longitude,
            destination_latitude,
            destination_longitude,
        )
    except Exception as exc:
        return {
            "feasible": False,
            "status": "unavailable",
            "routing_method": "OSRM_road_routing",
            "route_coordinates": [],
            "alternatives_checked": 0,
            "blocked_roads": [],
            "damaged_roads": [],
            "error": f"OSRM routing failed: {exc}",
        }

    if not osrm_routes:
        return {
            "feasible": False,
            "status": "blocked",
            "routing_method": "OSRM_road_routing",
            "route_coordinates": [],
            "alternatives_checked": 0,
            "blocked_roads": [],
            "damaged_roads": [],
            "error": "No road route is available.",
        }

    evaluated: List[Dict[str, Any]] = []

    for index, raw_route in enumerate(osrm_routes):
        converted = _convert_osrm_route(raw_route)

        accessibility = evaluate_route_accessibility(
            converted["route_coordinates"],
            normalized_incidents,
        )

        evaluated.append(
            {
                "alternative_index": index + 1,
                **converted,
                **accessibility,
            }
        )

    feasible_routes = [
        item
        for item in evaluated
        if item["feasible"]
    ]

    if not feasible_routes:
        primary = evaluated[0]

        return {
            **primary,
            "feasible": False,
            "status": "blocked",
            "routing_method": "OSRM_road_routing",
            "alternatives_checked": len(evaluated),
            "alternative_routes": evaluated,
            "optimization_note": (
                "All OSRM alternatives intersect reported blocked roads."
            ),
        }

    # Prefer open routes, then shortest travel time.
    feasible_routes.sort(
        key=lambda item: (
            0 if item["status"] == "open" else 1,
            item["travel_time_minutes"],
        )
    )

    selected = feasible_routes[0]

    return {
        **selected,
        "routing_method": (
            "OSRM_road_routing_with_accessibility"
            if selected["alternative_index"] != 1
            else "OSRM_road_routing"
        ),
        "alternatives_checked": len(evaluated),
        "alternative_routes": evaluated,
        "rerouted": selected["alternative_index"] != 1,
        "optimization_note": (
            "Selected the best feasible OSRM alternative after "
            "road accessibility validation."
        ),
    }