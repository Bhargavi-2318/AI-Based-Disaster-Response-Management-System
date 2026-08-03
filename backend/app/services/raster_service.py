import rasterio
from rasterio.transform import from_origin
import numpy as np


def create_sample_raster():
    data = np.random.randint(
        0,
        255,
        (100, 100),
        dtype=np.uint8,
    )

    transform = from_origin(
        78.0,
        18.0,
        0.01,
        0.01,
    )

    with rasterio.open(
        "sample.tif",
        "w",
        driver="GTiff",
        height=data.shape[0],
        width=data.shape[1],
        count=1,
        dtype=data.dtype,
        crs="EPSG:4326",
        transform=transform,
    ) as dst:
        dst.write(data, 1)

    return "sample.tif"


def raster_information(filepath: str):
    with rasterio.open(filepath) as src:
        return {
            "width": src.width,
            "height": src.height,
            "bands": src.count,
            "crs": str(src.crs),
            "bounds": list(src.bounds),
        }