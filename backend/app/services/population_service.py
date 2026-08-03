import rasterio
from rasterio.mask import mask
from shapely.geometry import box, mapping

RASTER_PATH = "app/data/population/worldpop.tif"


def get_population_at_point(latitude, longitude):
    with rasterio.open(RASTER_PATH) as src:

        row, col = src.index(longitude, latitude)

        value = src.read(1)[row, col]

        return {
            "latitude": latitude,
            "longitude": longitude,
            "row": row,
            "column": col,
            "population": float(value)
        }


def estimate_population(
    latitude,
    longitude,
    radius_km=10
):
    # Approximate conversion:
    # 1 degree ≈ 111 km
    buffer_size = radius_km / 111.0

    with rasterio.open(RASTER_PATH) as src:

        disaster_area = box(
            longitude - buffer_size,
            latitude - buffer_size,
            longitude + buffer_size,
            latitude + buffer_size
        )

        try:
            clipped_image, _ = mask(
                src,
                [mapping(disaster_area)],
                crop=True,
                filled=False
            )

            population_data = clipped_image[0]
            total_population = population_data.compressed().sum()

        except ValueError:
            total_population = 0

        return {
            "latitude": latitude,
            "longitude": longitude,
            "radius_km": radius_km,
            "estimated_population": int(total_population)
        }