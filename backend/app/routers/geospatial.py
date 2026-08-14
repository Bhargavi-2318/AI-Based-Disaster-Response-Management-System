from fastapi import APIRouter, Query

from app.schemas.geospatial import GeospatialResponse
from app.services.flood_extent import create_flood_extent
from app.services.geospatial_service import (
    calculate_area,
    clip_analysis,
    convert_to_geojson,
    create_buffer,
    create_earthquake_impact,
    get_earthquake_radius,
    intersection_analysis,
)
from app.services.impact_map import create_impact_map


router = APIRouter(
    prefix="/geospatial",
    tags=["Geospatial"],
)


@router.get(
    "/earthquake",
    response_model=GeospatialResponse,
    summary="Generate earthquake impact analysis",
    description="Generate earthquake impact radius, affected area, GeoJSON, and impact visualization.",
)
def earthquake_impact(
    latitude: float = Query(..., description="Earthquake latitude."),
    longitude: float = Query(..., description="Earthquake longitude."),
    magnitude: float = Query(..., description="Earthquake magnitude."),
):
    radius = get_earthquake_radius(magnitude)

    impact = create_earthquake_impact(
        latitude,
        longitude,
        magnitude,
    )

    area = calculate_area(
        latitude,
        longitude,
        radius,
    )

    visualization = create_impact_map(
        latitude,
        longitude,
        radius,
    )

    return GeospatialResponse(
        disaster_type="Earthquake",
        impact_radius_meters=radius,
        affected_area_sqkm=area,
        geojson=convert_to_geojson(impact),
        center=visualization["center"],
        impact_polygon=visualization["impact_polygon"],
    )


@router.get(
    "/flood",
    response_model=GeospatialResponse,
    summary="Generate flood impact analysis",
    description="Generate flood extent, impact radius, affected area, and GeoJSON.",
)
def flood_extent(
    latitude: float = Query(..., description="Flood latitude."),
    longitude: float = Query(..., description="Flood longitude."),
):
    radius = 5000

    flood = create_flood_extent(
        latitude,
        longitude,
        radius,
    )

    area = calculate_area(
        latitude,
        longitude,
        radius,
    )

    return GeospatialResponse(
        disaster_type="Flood",
        impact_radius_meters=radius,
        affected_area_sqkm=area,
        geojson=convert_to_geojson(flood),
    )


@router.get(
    "/spatial-analysis",
    summary="Perform spatial analysis",
    description="Perform intersection and clipping analysis between earthquake and flood zones.",
)
def spatial_analysis(
    latitude: float = Query(..., description="Reference latitude."),
    longitude: float = Query(..., description="Reference longitude."),
):
    earthquake_zone = create_buffer(
        latitude,
        longitude,
        50000,
    )

    flood_zone = create_buffer(
        latitude + 0.10,
        longitude + 0.10,
        30000,
    )

    intersection = intersection_analysis(
        earthquake_zone,
        flood_zone,
    )

    clipped = clip_analysis(
        earthquake_zone,
        flood_zone,
    )

    return {
        "earthquake": convert_to_geojson(
            earthquake_zone
        ),
        "flood": convert_to_geojson(
            flood_zone
        ),
        "intersection": convert_to_geojson(
            intersection
        ),
        "clipped": convert_to_geojson(
            clipped
        ),
    }