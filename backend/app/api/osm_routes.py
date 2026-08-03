from fastapi import APIRouter

from app.osm.roads import get_roads
from app.osm.buildings import get_buildings
from app.osm.hospitals import get_hospitals
from app.osm.shelters import get_shelters
from app.osm.nearby import get_nearby_resources

router = APIRouter(
    prefix="/osm",
    tags=["OpenStreetMap"]
)


@router.get("/roads")
def roads(latitude: float, longitude: float):
    roads_data = get_roads(
        latitude=latitude,
        longitude=longitude,
        distance=5000
    )

    return {
        "total_roads": len(roads_data)
    }


@router.get("/buildings")
def buildings(latitude: float, longitude: float):
    buildings_data = get_buildings(
        latitude=latitude,
        longitude=longitude,
        distance=5000
    )

    return {
        "total_buildings": len(buildings_data)
    }


@router.get("/hospitals")
def hospitals(latitude: float, longitude: float):
    hospitals_data = get_hospitals(
        latitude=latitude,
        longitude=longitude,
        distance=5000
    )

    return {
        "total_hospitals": len(hospitals_data)
    }


@router.get("/shelters")
def shelters(latitude: float, longitude: float):
    shelters_data = get_shelters(
        latitude=latitude,
        longitude=longitude,
        distance=5000
    )

    return {
        "total_shelters": 0 if shelters_data is None else len(shelters_data)
    }


@router.get("/nearby")
def nearby(latitude: float, longitude: float):
    return get_nearby_resources(
        latitude=latitude,
        longitude=longitude
    )