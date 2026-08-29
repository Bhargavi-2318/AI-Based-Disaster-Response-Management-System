from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import text

from app.database import engine

from app.gdacs import fetch_gdacs_data
from app.ndma import fetch_ndma_data
from app.satellite import fetch_satellite_data
from app.usgs import fetch_usgs_data

from app.routers.geospatial import router as geospatial_router
from app.routers.raster import router as raster_router
from app.routers.zone import router as zone_router
from app.routers.zone_resource import router as zone_resource_router
from app.routers.zone_risk import router as zone_risk_router
from app.routers.depot_router import router as depot_router

from app.routers.allocation_optimizer_router import (
    router as allocation_optimizer_router,
)

from app.routers.road_accessibility_router import (
    router as road_accessibility_router,
)

from app.routers.analytics_router import router as analytics_router
from app.routers.prediction_router import router as prediction_router
from app.routers.scenario_router import router as scenario_router

from app.routers.zone_prediction_router import (
    router as zone_prediction_router,
)

from app.api.osm_routes import router as osm_router
from app.api.resource_routes import router as resource_router
from app.api.disaster_routes import router as disaster_router
from app.api.ai_routes import router as ai_router

from app.api.routes.teams import router as teams_router
from app.api.routes.feeds import router as feeds_router
from app.api.routes.missions import router as missions_router
from app.api.routes.allocation import get_route


API_TAGS = [
    {
        "name": "System",
        "description": "System health and database status.",
    },
    {
        "name": "Disaster Data",
        "description": (
            "External disaster data sources including "
            "GDACS, USGS and NDMA."
        ),
    },
    {
        "name": "Disasters",
        "description": "Disaster records management.",
    },
    {
        "name": "Live Feeds",
        "description": "Live GDACS and USGS disaster event feeds.",
    },
    {
        "name": "Geospatial",
        "description": "Geospatial impact and spatial analysis.",
    },
    {
        "name": "Raster",
        "description": "Raster data processing and information.",
    },
    {
        "name": "OpenStreetMap",
        "description": (
            "OpenStreetMap roads, buildings, hospitals and shelters."
        ),
    },
    {
        "name": "Zones",
        "description": "Disaster zone management and demand analysis.",
    },
    {
        "name": "Zone Resources",
        "description": "Resources associated with disaster zones.",
    },
    {
        "name": "Zone AI Risk",
        "description": "AI-based disaster zone risk analysis.",
    },
    {
        "name": "Zone Resource Prediction",
        "description": (
            "AI-based resource demand prediction for zones."
        ),
    },
    {
        "name": "Resources",
        "description": (
            "Disaster response resource inventory management."
        ),
    },
    {
        "name": "Depots",
        "description": "Resource depot management.",
    },
    {
        "name": "Field Teams",
        "description": (
            "Disaster response field team management "
            "and deployment status."
        ),
    },
    {
        "name": "Allocation Optimizer",
        "description": (
            "AI-powered resource allocation optimization."
        ),
    },
    {
        "name": "Allocation Routing",
        "description": (
            "Depot-to-zone route calculation and road routing."
        ),
    },
    {
        "name": "Road Accessibility",
        "description": (
            "Road accessibility validation, damage simulation "
            "and blocked-road alternative routing."
        ),
    },
    {
        "name": "Missions",
        "description": (
            "Mission planning, field dispatch, allocation "
            "and vehicle assignment."
        ),
    },
    {
        "name": "AI",
        "description": (
            "AI risk classification and resource recommendations."
        ),
    },
    {
        "name": "Resource Demand Prediction",
        "description": (
            "AI-based resource demand prediction."
        ),
    },
    {
        "name": "Scenario Simulation",
        "description": (
            "Disaster scenario simulation and resource impact analysis."
        ),
    },
    {
        "name": "Analytics",
        "description": (
            "Disaster response analytics and dashboard data."
        ),
    },
]


app = FastAPI(
    title="AI-Based Disaster Response Management System",
    description=(
        "AI-powered disaster prediction, risk analysis, "
        "resource management and allocation system."
    ),
    version="1.0.0",
    openapi_tags=API_TAGS,
    docs_url="/docs",
    redoc_url="/redoc",
)


# ============================================================
# CORS
# ============================================================

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# ============================================================
# GEOSPATIAL AND RASTER
# ============================================================

app.include_router(geospatial_router)
app.include_router(raster_router)


# ============================================================
# ZONE MANAGEMENT
# ============================================================

app.include_router(zone_router)
app.include_router(zone_resource_router)
app.include_router(zone_risk_router)
app.include_router(zone_prediction_router)


# ============================================================
# RESOURCE MANAGEMENT
# ============================================================

app.include_router(resource_router)
app.include_router(depot_router)


# ============================================================
# FIELD TEAMS
# ============================================================

app.include_router(
    teams_router,
    prefix="/teams",
    tags=["Field Teams"],
)


# ============================================================
# AI RESOURCE ALLOCATION OPTIMIZER
# ============================================================

# IMPORTANT:
#
# allocation_optimizer_router is now the SINGLE owner
# of the allocation endpoints.
#
# It handles:
#
# GET    /api/allocation/status
# POST   /api/allocation/optimize
# POST   /api/allocation/optimize-all
# GET    /api/allocation/history
# DELETE /api/allocation/history/{allocation_id}
# GET    /api/allocation/nearest-depot
#
# Do NOT register the old resource_allocation router.
# This prevents duplicate/conflicting allocation endpoints.

app.include_router(
    allocation_optimizer_router
)


# ============================================================
# ALLOCATION ROUTING
# ============================================================

app.add_api_route(
    "/api/allocation/routes",
    get_route,
    methods=["GET"],
    tags=["Allocation Routing"],
)


# ============================================================
# ROAD ACCESSIBILITY
# ============================================================

# Module 2:
# Validates road accessibility before dispatch.
#
# Handles:
#
# GET  /api/road-accessibility/status
# POST /api/road-accessibility/check
#
# This module does NOT modify Module 1 allocation records.

app.include_router(
    road_accessibility_router
)


# ============================================================
# MISSIONS / FIELD DISPATCH
# ============================================================

# Module 3:
# Mission planning and field dispatch.
#
# Handles:
#
# GET  /api/missions/
# GET  /api/missions/{mission_id}
# POST /api/missions/
# PUT  /api/missions/{mission_id}/status
# PUT  /api/missions/{mission_id}/priority-override
# POST /api/missions/{mission_id}/allocations
# POST /api/missions/{mission_id}/vehicles

app.include_router(
    missions_router
)


# ============================================================
# ANALYTICS
# ============================================================

app.include_router(
    analytics_router
)


# ============================================================
# AI, PREDICTION AND SCENARIO SIMULATION
# ============================================================

app.include_router(
    ai_router
)

app.include_router(
    prediction_router
)

app.include_router(
    scenario_router
)


# ============================================================
# LIVE DISASTER FEEDS
# ============================================================

app.include_router(
    feeds_router,
    prefix="/api/feeds",
    tags=["Live Feeds"],
)


# ============================================================
# OPENSTREETMAP
# ============================================================

app.include_router(
    osm_router
)


# ============================================================
# DISASTER MANAGEMENT
# ============================================================

app.include_router(
    disaster_router
)


# ============================================================
# SYSTEM
# ============================================================

@app.get(
    "/",
    tags=["System"],
    summary="System health information",
)
def home():

    return {
        "status": "online",
        "message": (
            "AI-Based Disaster Response "
            "Management System"
        ),
        "version": "1.0.0",

        "modules": {
            "disasters": True,
            "zones": True,
            "resources": True,
            "depots": True,
            "teams": True,
            "allocation": True,
            "optimizer": True,
            "analytics": True,
            "prediction": True,
            "scenario_simulation": True,
            "geospatial": True,
            "live_feeds": True,
            "road_accessibility": True,
            "missions": True,
        },
    }


@app.get(
    "/test-db",
    tags=["System"],
    summary="Test database connection",
)
def test_database():

    with engine.connect() as connection:
        connection.execute(
            text("SELECT 1")
        )

    return {
        "message": "Database connected successfully!"
    }


# ============================================================
# EXTERNAL DISASTER DATA
# ============================================================

@app.get(
    "/gdacs",
    tags=["Disaster Data"],
    summary="Fetch GDACS disaster data",
)
def get_gdacs():

    return fetch_gdacs_data()


@app.get(
    "/usgs",
    tags=["Disaster Data"],
    summary="Fetch USGS earthquake data",
)
def get_usgs():

    return fetch_usgs_data()


@app.get(
    "/satellite",
    tags=["Satellite"],
    summary="Fetch satellite data",
)
def get_satellite():

    return fetch_satellite_data()


@app.get(
    "/ndma",
    tags=["Disaster Data"],
    summary="Check NDMA service",
)
def get_ndma():

    return fetch_ndma_data()