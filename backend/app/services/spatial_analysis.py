import geopandas as gpd


def spatial_intersection(gdf1, gdf2):
    return gpd.overlay(gdf1, gdf2, how="intersection")


def spatial_union(gdf1, gdf2):
    return gpd.overlay(gdf1, gdf2, how="union")


def spatial_difference(gdf1, gdf2):
    return gpd.overlay(gdf1, gdf2, how="difference")


def spatial_clip(gdf, mask):
    return gpd.clip(gdf, mask)


def spatial_join(left, right):
    return gpd.sjoin(
        left,
        right,
        how="inner",
        predicate="intersects",
    )