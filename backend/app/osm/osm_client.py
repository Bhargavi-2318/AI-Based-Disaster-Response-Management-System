import osmnx as ox

ox.settings.use_cache = True
ox.settings.log_console = True


def get_graph(latitude: float, longitude: float, distance: int = 5000):
    return ox.graph_from_point(
        (latitude, longitude),
        dist=distance,
        network_type="drive",
    )