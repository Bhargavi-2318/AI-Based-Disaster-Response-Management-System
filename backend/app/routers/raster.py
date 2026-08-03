from fastapi import APIRouter
import traceback

from app.services.raster_service import (
    create_sample_raster,
    raster_information,
)

router = APIRouter(prefix="/raster", tags=["Raster"])


@router.get("/info")
def raster_info():
    try:
        filepath = create_sample_raster()
        return raster_information(filepath)
    except Exception:
        return {
            "error": traceback.format_exc()
        }