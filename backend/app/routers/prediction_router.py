from fastapi import APIRouter

from app.schemas.prediction import PredictionRequest
from app.services.zone_prediction_service import predict_zone_resources
from app.services.recalibration_service import recalibrate_resource_demand


router = APIRouter(
    prefix="/predict",
    tags=["Resource Demand Prediction"],
)


@router.post(
    "/demand",
    summary="Predict resource demand",
    description="Predict food, water, medical, and shelter demand using AI prediction and vulnerability adjustment.",
)
def predict_demand(
    data: PredictionRequest,
):
    return recalibrate_resource_demand(
        disaster_type=data.disaster_type,
        severity=data.severity,
        population=data.population,
        affected_population=data.affected_population,
        damage_percent=data.damage_percent,
        population_density=data.population_density,
        elderly_percent=data.elderly_percent,
        children_percent=data.children_percent,
        disabled_percent=data.disabled_percent,
        medical_dependency_percent=data.medical_dependency_percent,
        updated_population=data.updated_population,
        updated_affected_population=data.updated_affected_population,
        updated_damage_percent=data.updated_damage_percent,
        updated_population_density=data.updated_population_density,
    )


@router.post(
    "/demand/{zone_id}",
    summary="Predict zone resource demand",
    description="Predict resource demand for a specific disaster zone using the AI zone prediction model.",
)
def predict_zone_demand(
    zone_id: int,
):
    return predict_zone_resources(zone_id)