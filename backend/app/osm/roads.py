import osmnx as ox

from app.osm.osm_client import get_graph


def get_roads(latitude: float, longitude: float, distance: int = 5000):
    graph = get_graph(latitude, longitude, distance)

    nodes, edges = ox.graph_to_gdfs(graph)

    return edges