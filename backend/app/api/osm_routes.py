from fastapi import APIRouter, Query

from app.osm.roads import get_roads
from app.osm.buildings import get_buildings
from app.osm.hospitals import get_hospitals
from app.osm.shelters import get_shelters
from app.osm.nearby import get_nearby_resources


router = APIRouter(
    prefix="/osm",
    tags=["OpenStreetMap"],
)


@router.get(
    "/roads",
    summary="Get nearby roads",
    description="Get the number of roads within 5 km of the specified location.",
)
def roads(
    latitude: float = Query(..., description="Latitude of the location."),
    longitude: float = Query(..., description="Longitude of the location."),
):
    roads_data = get_roads(
        latitude=latitude,
        longitude=longitude,
        distance=5000,
    )

    return {
        "total_roads": len(roads_data)
    }


@router.get(
    "/buildings",
    summary="Get nearby buildings",
    description="Get the number of buildings within 5 km of the specified location.",
)
def buildings(
    latitude: float = Query(..., description="Latitude of the location."),
    longitude: float = Query(..., description="Longitude of the location."),
):
    buildings_data = get_buildings(
        latitude=latitude,
        longitude=longitude,
        distance=5000,
    )

    return {
        "total_buildings": len(buildings_data)
    }


@router.get(
    "/hospitals",
    summary="Get nearby hospitals",
    description="Get the number of hospitals within 5 km of the specified location.",
)
def hospitals(
    latitude: float = Query(..., description="Latitude of the location."),
    longitude: float = Query(..., description="Longitude of the location."),
):
    hospitals_data = get_hospitals(
        latitude=latitude,
        longitude=longitude,
        distance=5000,
    )

    return {
        "total_hospitals": len(hospitals_data)
    }


@router.get(
    "/shelters",
    summary="Get nearby shelters",
    description="Get the number of shelters within 5 km of the specified location.",
)
def shelters(
    latitude: float = Query(..., description="Latitude of the location."),
    longitude: float = Query(..., description="Longitude of the location."),
):
    shelters_data = get_shelters(
        latitude=latitude,
        longitude=longitude,
        distance=5000,
    )

    return {
        "total_shelters": (
            0
            if shelters_data is None
            else len(shelters_data)
        )
    }


@router.get(
    "/nearby",
    summary="Get nearby resources",
    description="Find nearby disaster response resources for the specified location.",
)
def nearby(
    latitude: float = Query(..., description="Latitude of the location."),
    longitude: float = Query(..., description="Longitude of the location."),
):
    return get_nearby_resources(
        latitude=latitude,
        longitude=longitude,
    )