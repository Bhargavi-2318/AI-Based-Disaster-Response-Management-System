from pydantic_settings import BaseSettings
from typing import Optional


class Settings(BaseSettings):
    # App
    APP_NAME: str = "AI Disaster Response Command System"
    APP_VERSION: str = "1.0.0"
    DEBUG: bool = True

    # PostgreSQL Database (reads from .env)
    DATABASE_URL: str

    # External APIs
    GDACS_API_URL: str = "https://www.gdacs.org/gdacsapi/api/events/geteventlist/SEARCH"
    USGS_API_URL: str = "https://earthquake.usgs.gov/fdsnws/event/1/query"
    NDMA_API_URL: str = "https://ndma.gov.in/api"

    GDACS_API_KEY: Optional[str] = None
    USGS_API_KEY: Optional[str] = None
    NDMA_API_KEY: Optional[str] = None

    # Risk Thresholds
    CRITICAL_SCORE_MIN: float = 8.0
    HIGH_SCORE_MIN: float = 6.0
    MEDIUM_SCORE_MIN: float = 4.0

    model_config = {
        "env_file": ".env",
        "extra": "ignore",
    }


settings = Settings()