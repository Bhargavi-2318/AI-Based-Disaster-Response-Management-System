from shapely.geometry import Point


def create_point(latitude: float, longitude: float):
    """
    Create a Point geometry from latitude and longitude.
    """
    return Point(longitude, latitude)