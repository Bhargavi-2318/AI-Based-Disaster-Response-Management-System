from fastapi import APIRouter, Query

from app.ai.risk import calculate_risk_score, classify_risk
from app.ai.allocation import recommend_resources

router = APIRouter(
    prefix="/ai",
    tags=["AI"]
)


@router.get("/risk")
def risk(
    severity: str = Query(...),
    magnitude: float = Query(...),
    affected_population: float = Query(...)
):
    score = calculate_risk_score(
        severity,
        magnitude,
        affected_population,
    )

    risk_level = classify_risk(score)

    return {
        "risk_score": score,
        "risk_level": risk_level,
    }


@router.get("/recommend")
def recommend(
    severity: str = Query(...),
    magnitude: float = Query(...),
    affected_population: float = Query(...)
):
    score = calculate_risk_score(
        severity,
        magnitude,
        affected_population,
    )

    risk_level = classify_risk(score)

    resources = recommend_resources(risk_level)

    return {
        "risk_score": score,
        "risk_level": risk_level,
        "recommended_resources": resources,
    }