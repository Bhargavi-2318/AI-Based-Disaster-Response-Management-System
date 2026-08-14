from fastapi import APIRouter

from app.services.zone_prediction_service import predict_zone_resources


router = APIRouter(
    prefix="/zone-prediction",
    tags=["Zone Resource Prediction"],
)


@router.get(
    "/{zone_id}",
    summary="Predict zone resources",
    description="Predict resource demand for a specific disaster zone.",
)
def predict(
    zone_id: int,
):
    return predict_zone_resources(zone_id)