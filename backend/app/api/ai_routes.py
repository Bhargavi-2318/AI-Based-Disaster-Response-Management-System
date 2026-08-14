from fastapi import APIRouter, Query

from app.ai.risk import calculate_risk_score, classify_risk
from app.ai.allocation import recommend_resources


router = APIRouter(
    prefix="/ai",
    tags=["AI"],
)


@router.get(
    "/risk",
    summary="Calculate AI risk",
    description="Calculate the disaster risk score and classify the risk level.",
)
def risk(
    severity: str = Query(
        ...,
        description="Disaster severity level.",
    ),
    magnitude: float = Query(
        ...,
        description="Disaster magnitude value.",
    ),
    affected_population: float = Query(
        ...,
        description="Estimated affected population.",
    ),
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


@router.get(
    "/recommend",
    summary="Get AI resource recommendations",
    description="Calculate disaster risk and recommend resources based on the risk level.",
)
def recommend(
    severity: str = Query(
        ...,
        description="Disaster severity level.",
    ),
    magnitude: float = Query(
        ...,
        description="Disaster magnitude value.",
    ),
    affected_population: float = Query(
        ...,
        description="Estimated affected population.",
    ),
):
    score = calculate_risk_score(
        severity,
        magnitude,
        affected_population,
    )

    risk_level = classify_risk(score)

    resources = recommend_resources(
        risk_level
    )

    return {
        "risk_score": score,
        "risk_level": risk_level,
        "recommended_resources": resources,
    }