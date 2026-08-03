from shapely.geometry import box
import geopandas as gpd


def calculate_damage_extent(bbox):
    """
    bbox format:
    [min_lon, min_lat, max_lon, max_lat]
    """

    polygon = box(
        bbox[0],
        bbox[1],
        bbox[2],
        bbox[3]
    )

    gdf = gpd.GeoDataFrame(
        geometry=[polygon],
        crs="EPSG:4326"
    )

    area_sqkm = (
        gdf.to_crs(epsg=3857)
        .geometry.area.iloc[0]
        / 1_000_000
    )

    return {
        "affected_area_sqkm": round(area_sqkm, 2),
        "geometry": gdf.to_json()
    }