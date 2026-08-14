from fastapi import APIRouter, HTTPException

from app.services.raster_service import (
    create_sample_raster,
    raster_information,
)


router = APIRouter(
    prefix="/raster",
    tags=["Raster"],
)


@router.get(
    "/info",
    summary="Get raster information",
    description="Create the sample raster and return its raster information.",
)
def raster_info():
    try:
        filepath = create_sample_raster()
        return raster_information(filepath)

    except Exception as exc:
        raise HTTPException(
            status_code=500,
            detail=str(exc),
        )