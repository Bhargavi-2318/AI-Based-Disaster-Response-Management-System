import geopandas as gpd
from shapely.geometry import Point


def create_flood_extent(latitude, longitude, radius_meters=5000):
    point = gpd.GeoSeries(
        [Point(longitude, latitude)],
        crs="EPSG:4326"
    )

    flood_polygon = (
        point.to_crs(epsg=3857)
        .buffer(radius_meters)
        .to_crs(epsg=4326)
    )

    gdf = gpd.GeoDataFrame(
        geometry=flood_polygon,
        crs="EPSG:4326"
    )

    return gdf