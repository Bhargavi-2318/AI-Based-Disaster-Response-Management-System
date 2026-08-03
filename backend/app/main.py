from fastapi import FastAPI
from sqlalchemy import text

from app.database import engine
from app.gdacs import fetch_gdacs_data
from app.ndma import fetch_ndma_data
from app.routers.geospatial import router as geospatial_router
from app.routers.raster import router as raster_router
from app.routers.zone import router as zone_router
from app.routers.zone_resource import router as zone_resource_router
from app.routers.zone_risk import router as zone_risk_router
from app.satellite import fetch_satellite_data
from app.usgs import fetch_usgs_data

# OSM Router
from app.api.osm_routes import router as osm_router

# Resource Router
from app.api.resource_routes import router as resource_router

# AI Router
from app.api.ai_routes import router as ai_router

app = FastAPI(
    title="AI-Based Disaster Response Management System",
    version="1.0.0"
)

# Existing Routers
app.include_router(geospatial_router)
app.include_router(raster_router)
app.include_router(zone_router)
app.include_router(zone_resource_router)
app.include_router(zone_risk_router)

# OSM Router
app.include_router(osm_router)

# Resource Router
app.include_router(resource_router)

# AI Router
app.include_router(ai_router)


@app.get("/")
def home():
    return {
        "message": "AI-Based Disaster Response Management System"
    }


@app.get("/test-db")
def test_database():
    with engine.connect() as connection:
        connection.execute(text("SELECT 1"))
    return {
        "message": "Database connected successfully!"
    }


@app.get("/gdacs")
def get_gdacs():
    return fetch_gdacs_data()


@app.get("/usgs")
def get_usgs():
    return fetch_usgs_data()


@app.get("/satellite")
def get_satellite():
    return fetch_satellite_data()


@app.get("/ndma")
def get_ndma():
    return fetch_ndma_data()