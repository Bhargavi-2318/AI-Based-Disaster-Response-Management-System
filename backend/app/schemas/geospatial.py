from pydantic import BaseModel


class GeospatialResponse(BaseModel):
    disaster_type: str
    impact_radius_meters: int
    affected_area_sqkm: float
    geojson: str
    center: str | None = None
    impact_polygon: str | None = None