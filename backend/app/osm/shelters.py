import osmnx as ox
from osmnx._errors import InsufficientResponseError


def get_shelters(latitude: float, longitude: float, distance: int = 1000):
    tags = {
        "amenity": "shelter"
    }

    try:
        shelters = ox.features_from_point(
            (latitude, longitude),
            tags=tags,
            dist=distance,
        )
        return shelters

    except InsufficientResponseError:
        return None