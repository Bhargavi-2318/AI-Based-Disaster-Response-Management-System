import osmnx as ox


def get_hospitals(latitude: float, longitude: float, distance: int = 1000):
    tags = {
        "amenity": "hospital"
    }

    hospitals = ox.features_from_point(
        (latitude, longitude),
        tags=tags,
        dist=distance,
    )

    return hospitals