import osmnx as ox


def get_buildings(latitude: float, longitude: float, distance: int = 5000):
    tags = {
        "building": True
    }

    buildings = ox.features_from_point(
        (latitude, longitude),
        tags=tags,
        dist=distance,
    )

    return buildings 