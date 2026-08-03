import geopandas as gpd
from shapely.geometry import Point


def create_impact_map(latitude, longitude, radius_meters):
    point = gpd.GeoSeries(
        [Point(longitude, latitude)],
        crs="EPSG:4326"
    )

    impact = (
        point.to_crs(epsg=3857)
        .buffer(radius_meters)
        .to_crs(epsg=4326)
    )

    center = gpd.GeoDataFrame(
        geometry=[Point(longitude, latitude)],
        crs="EPSG:4326"
    )

    polygon = gpd.GeoDataFrame(
        geometry=impact,
        crs="EPSG:4326"
    )

    return {
        "center": center.to_json(),
        "impact_polygon": polygon.to_json(),
    }