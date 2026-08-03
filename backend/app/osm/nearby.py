from app.osm.roads import get_roads
from app.osm.buildings import get_buildings
from app.osm.hospitals import get_hospitals
from app.osm.shelters import get_shelters


def get_nearby_resources(latitude: float, longitude: float):
    roads = get_roads(latitude, longitude)
    buildings = get_buildings(latitude, longitude, distance=5000)
    hospitals = get_hospitals(latitude, longitude)

    shelters = get_shelters(latitude, longitude)

    return {
        "roads": len(roads),
        "buildings": len(buildings),
        "hospitals": len(hospitals),
        "shelters": 0 if shelters is None else len(shelters),
    }