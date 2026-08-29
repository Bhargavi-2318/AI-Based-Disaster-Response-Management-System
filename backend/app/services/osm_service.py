import math
from typing import Optional, Dict, Any, List

import requests
import osmnx as ox
import networkx as nx


ox.settings.use_cache = True
ox.settings.log_console = True


OSRM_BASE_URL = (
    "https://router.project-osrm.org/route/v1/driving"
)

LOCAL_OSMNX_LIMIT_KM = 50.0

OSRM_TIMEOUT_SECONDS = 20

DEFAULT_LOCAL_DISTANCE = 5000

FALLBACK_SPEED_KPH = 60.0


def _same_location(
    latitude_1: float,
    longitude_1: float,
    latitude_2: float,
    longitude_2: float,
) -> bool:

    return (
        abs(
            latitude_1 - latitude_2
        )
        < 1e-7
        and
        abs(
            longitude_1 - longitude_2
        )
        < 1e-7
    )


def _haversine_km(
    latitude_1: float,
    longitude_1: float,
    latitude_2: float,
    longitude_2: float,
) -> float:

    radius = 6371.0

    phi_1 = math.radians(
        latitude_1
    )

    phi_2 = math.radians(
        latitude_2
    )

    delta_phi = math.radians(
        latitude_2 - latitude_1
    )

    delta_lambda = math.radians(
        longitude_2 - longitude_1
    )

    a = (
        math.sin(
            delta_phi / 2
        ) ** 2
        +
        math.cos(phi_1)
        *
        math.cos(phi_2)
        *
        math.sin(
            delta_lambda / 2
        ) ** 2
    )

    return (
        radius
        *
        2
        *
        math.atan2(
            math.sqrt(a),
            math.sqrt(
                max(
                    0.0,
                    1.0 - a,
                )
            ),
        )
    )


def _same_location_route(
    latitude_1: float,
    longitude_1: float,
    latitude_2: float,
    longitude_2: float,
) -> Dict[str, Any]:

    return {
        "route": [],
        "distance_km": 0.0,
        "travel_time_minutes": 0.0,
        "coordinates": [
            [
                longitude_1,
                latitude_1,
            ],
            [
                longitude_2,
                latitude_2,
            ],
        ],
        "routing_method": (
            "same_location"
        ),
        "route_found": True,
    }


def get_graph(
    latitude: float,
    longitude: float,
    distance: int = DEFAULT_LOCAL_DISTANCE,
):

    return ox.graph_from_point(
        (
            latitude,
            longitude,
        ),
        dist=distance,
        network_type="drive",
        simplify=True,
    )


def _route_with_osmnx(
    origin_latitude: float,
    origin_longitude: float,
    destination_latitude: float,
    destination_longitude: float,
    distance: int = DEFAULT_LOCAL_DISTANCE,
) -> Optional[Dict[str, Any]]:

    try:

        graph = get_graph(
            origin_latitude,
            origin_longitude,
            distance,
        )

    except Exception:

        return None

    if graph is None:

        return None

    if len(graph.nodes) == 0:

        return None

    if len(graph.edges) == 0:

        return None

    try:

        graph = ox.add_edge_speeds(
            graph,
            fallback=40,
        )

        graph = ox.add_edge_travel_times(
            graph
        )

        origin_node = (
            ox.nearest_nodes(
                graph,
                X=origin_longitude,
                Y=origin_latitude,
            )
        )

        destination_node = (
            ox.nearest_nodes(
                graph,
                X=destination_longitude,
                Y=destination_latitude,
            )
        )

    except Exception:

        return None

    if (
        origin_node
        ==
        destination_node
    ):

        node_data = graph.nodes[
            origin_node
        ]

        longitude = float(
            node_data.get(
                "x",
                origin_longitude,
            )
        )

        latitude = float(
            node_data.get(
                "y",
                origin_latitude,
            )
        )

        return {
            "route": [
                int(origin_node)
            ],
            "distance_km": 0.0,
            "travel_time_minutes": 0.0,
            "coordinates": [
                [
                    longitude,
                    latitude,
                ]
            ],
            "routing_method": (
                "OSMnx_road_routing"
            ),
            "route_found": True,
        }

    try:

        route = ox.shortest_path(
            graph,
            origin_node,
            destination_node,
            weight="travel_time",
        )

    except (
        nx.NetworkXNoPath,
        nx.NodeNotFound,
        ValueError,
    ):

        return None

    if not route:

        return None

    if len(route) < 2:

        return None

    try:

        route_edges = (
            ox.routing.route_to_gdf(
                graph,
                route,
            )
        )

    except (
        ValueError,
        nx.NetworkXError,
    ):

        return None

    if route_edges.empty:

        return None

    distance_meters = float(
        route_edges[
            "length"
        ]
        .fillna(0)
        .sum()
    )

    travel_time_seconds = float(
        route_edges[
            "travel_time"
        ]
        .fillna(0)
        .sum()
    )

    coordinates: List[
        List[float]
    ] = []

    for geometry in (
        route_edges.geometry
    ):

        if geometry is None:

            continue

        if (
            geometry.geom_type
            ==
            "LineString"
        ):

            for (
                longitude,
                latitude,
            ) in geometry.coords:

                coordinates.append(
                    [
                        float(
                            longitude
                        ),
                        float(
                            latitude
                        ),
                    ]
                )

        elif (
            geometry.geom_type
            ==
            "MultiLineString"
        ):

            for line in (
                geometry.geoms
            ):

                for (
                    longitude,
                    latitude,
                ) in line.coords:

                    coordinates.append(
                        [
                            float(
                                longitude
                            ),
                            float(
                                latitude
                            ),
                        ]
                    )

    if not coordinates:

        coordinates = [
            [
                float(
                    origin_longitude
                ),
                float(
                    origin_latitude
                ),
            ],
            [
                float(
                    destination_longitude
                ),
                float(
                    destination_latitude
                ),
            ],
        ]

    return {
        "route": [
            int(node)
            for node in route
        ],
        "distance_km": round(
            distance_meters / 1000.0,
            2,
        ),
        "travel_time_minutes": round(
            travel_time_seconds / 60.0,
            2,
        ),
        "coordinates": coordinates,
        "routing_method": (
            "OSMnx_road_routing"
        ),
        "route_found": True,
    }


def _route_with_osrm(
    origin_latitude: float,
    origin_longitude: float,
    destination_latitude: float,
    destination_longitude: float,
) -> Optional[Dict[str, Any]]:

    coordinates = (
        f"{origin_longitude},"
        f"{origin_latitude};"
        f"{destination_longitude},"
        f"{destination_latitude}"
    )

    url = (
        f"{OSRM_BASE_URL}/"
        f"{coordinates}"
    )

    params = {
        "overview": "full",
        "geometries": "geojson",
        "steps": "false",
        "alternatives": "false",
    }

    try:

        response = requests.get(
            url,
            params=params,
            timeout=OSRM_TIMEOUT_SECONDS,
        )

    except (
        requests.RequestException,
        requests.Timeout,
    ):

        return None

    if response.status_code != 200:

        return None

    try:

        data = response.json()

    except ValueError:

        return None

    if data.get("code") != "Ok":

        return None

    routes = data.get(
        "routes",
        [],
    )

    if not routes:

        return None

    selected_route = routes[0]

    distance_meters = float(
        selected_route.get(
            "distance",
            0,
        )
    )

    duration_seconds = float(
        selected_route.get(
            "duration",
            0,
        )
    )

    geometry = (
        selected_route.get(
            "geometry",
            {},
        )
    )

    route_coordinates = (
        geometry.get(
            "coordinates",
            [],
        )
    )

    if not route_coordinates:

        route_coordinates = [
            [
                origin_longitude,
                origin_latitude,
            ],
            [
                destination_longitude,
                destination_latitude,
            ],
        ]

    return {
        "route": [],
        "distance_km": round(
            distance_meters / 1000.0,
            2,
        ),
        "travel_time_minutes": round(
            duration_seconds / 60.0,
            2,
        ),
        "coordinates": route_coordinates,
        "routing_method": (
            "OSRM_road_routing"
        ),
        "route_found": True,
    }


def _fallback_route(
    origin_latitude: float,
    origin_longitude: float,
    destination_latitude: float,
    destination_longitude: float,
) -> Dict[str, Any]:

    distance_km = _haversine_km(
        origin_latitude,
        origin_longitude,
        destination_latitude,
        destination_longitude,
    )

    travel_time_minutes = (
        distance_km
        / FALLBACK_SPEED_KPH
        * 60.0
    )

    return {
        "route": [],
        "distance_km": round(
            distance_km,
            2,
        ),
        "travel_time_minutes": round(
            travel_time_minutes,
            2,
        ),
        "coordinates": [
            [
                origin_longitude,
                origin_latitude,
            ],
            [
                destination_longitude,
                destination_latitude,
            ],
        ],
        "routing_method": (
            "haversine_fallback"
        ),
        "route_found": False,
    }


def get_road_route(
    origin_latitude: float,
    origin_longitude: float,
    destination_latitude: float,
    destination_longitude: float,
    distance: int = DEFAULT_LOCAL_DISTANCE,
) -> Optional[Dict[str, Any]]:

    if (
        origin_latitude is None
        or origin_longitude is None
        or destination_latitude is None
        or destination_longitude is None
    ):

        return None

    origin_latitude = float(
        origin_latitude
    )

    origin_longitude = float(
        origin_longitude
    )

    destination_latitude = float(
        destination_latitude
    )

    destination_longitude = float(
        destination_longitude
    )

    # ========================================================
    # SAME LOCATION
    # ========================================================

    if _same_location(
        origin_latitude,
        origin_longitude,
        destination_latitude,
        destination_longitude,
    ):

        return _same_location_route(
            origin_latitude,
            origin_longitude,
            destination_latitude,
            destination_longitude,
        )

    # ========================================================
    # STRAIGHT-LINE DISTANCE
    # ========================================================

    straight_line_km = _haversine_km(
        origin_latitude,
        origin_longitude,
        destination_latitude,
        destination_longitude,
    )

    # ========================================================
    # LOCAL ROUTING
    # ========================================================
    # OSMnx is efficient for nearby routes.
    # Never create a 200/300/500 km OSM graph.
    # ========================================================

    if (
        straight_line_km
        <= LOCAL_OSMNX_LIMIT_KM
    ):

        local_distance = max(
            int(distance),
            5000,
        )

        local_result = (
            _route_with_osmnx(
                origin_latitude,
                origin_longitude,
                destination_latitude,
                destination_longitude,
                local_distance,
            )
        )

        if local_result:

            return local_result

        return _fallback_route(
            origin_latitude,
            origin_longitude,
            destination_latitude,
            destination_longitude,
        )

    # ========================================================
    # LONG-DISTANCE ROUTING
    # ========================================================
    # Use OSRM instead of downloading a massive OSMnx graph.
    # ========================================================

    osrm_result = _route_with_osrm(
        origin_latitude,
        origin_longitude,
        destination_latitude,
        destination_longitude,
    )

    if osrm_result:

        return osrm_result

    # ========================================================
    # CONTROLLED FALLBACK
    # ========================================================

    return _fallback_route(
        origin_latitude,
        origin_longitude,
        destination_latitude,
        destination_longitude,
    )