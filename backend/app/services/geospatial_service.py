import geopandas as gpd

from app.services.spatial_analysis import (
    spatial_clip,
    spatial_difference,
    spatial_intersection,
    spatial_join,
    spatial_union,
)
from app.utils.geo_utils import create_point


def create_geodataframe(latitude: float, longitude: float):
    point = create_point(latitude, longitude)

    gdf = gpd.GeoDataFrame(
        {
            "latitude": [latitude],
            "longitude": [longitude],
        },
        geometry=[point],
        crs="EPSG:4326",
    )

    return gdf


def create_buffer(latitude: float, longitude: float, radius_meters: int):
    gdf = create_geodataframe(latitude, longitude)

    gdf = gdf.to_crs(epsg=3857)
    gdf["geometry"] = gdf.buffer(radius_meters)
    gdf = gdf.to_crs(epsg=4326)

    return gdf


def calculate_area(latitude: float, longitude: float, radius_meters: int):
    buffer_gdf = create_buffer(latitude, longitude, radius_meters)

    projected = buffer_gdf.to_crs(epsg=3857)

    area_sq_m = projected.geometry.area.iloc[0]

    area_sq_km = area_sq_m / 1_000_000

    return round(area_sq_km, 2)


def get_earthquake_radius(magnitude: float):
    if magnitude < 4.0:
        return 5000
    elif magnitude < 5.0:
        return 10000
    elif magnitude < 6.0:
        return 20000
    elif magnitude < 7.0:
        return 50000
    else:
        return 100000


def create_earthquake_impact(latitude: float, longitude: float, magnitude: float):
    radius = get_earthquake_radius(magnitude)

    return create_buffer(
        latitude=latitude,
        longitude=longitude,
        radius_meters=radius,
    )


def convert_to_geojson(gdf):
    return gdf.to_json()


# -------- Advanced GeoPandas --------

def intersection_analysis(gdf1, gdf2):
    return spatial_intersection(gdf1, gdf2)


def union_analysis(gdf1, gdf2):
    return spatial_union(gdf1, gdf2)


def difference_analysis(gdf1, gdf2):
    return spatial_difference(gdf1, gdf2)


def clip_analysis(gdf, mask):
    return spatial_clip(gdf, mask)


def join_analysis(left, right):
    return spatial_join(left, right)