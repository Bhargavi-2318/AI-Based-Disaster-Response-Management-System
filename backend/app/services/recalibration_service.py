from app.services.prediction_service import predict_resource_demand
from app.services.vulnerability_service import apply_vulnerability_adjustment


def recalibrate_resource_demand(
    disaster_type,
    severity,
    population,
    affected_population,
    damage_percent,
    population_density,
    elderly_percent,
    children_percent,
    disabled_percent,
    medical_dependency_percent,
    updated_population=None,
    updated_affected_population=None,
    updated_damage_percent=None,
    updated_population_density=None,
):
    if updated_population is not None:
        population = updated_population

    if updated_affected_population is not None:
        affected_population = updated_affected_population

    if updated_damage_percent is not None:
        damage_percent = updated_damage_percent

    if updated_population_density is not None:
        population_density = updated_population_density

    prediction = predict_resource_demand(
        disaster_type=disaster_type,
        severity=severity,
        population=population,
        affected_population=affected_population,
        damage_percent=damage_percent,
        population_density=population_density,
        elderly_percent=elderly_percent,
        children_percent=children_percent,
        disabled_percent=disabled_percent,
        medical_dependency_percent=medical_dependency_percent,
    )

    adjusted_prediction = apply_vulnerability_adjustment(
        prediction,
        elderly_percent,
        children_percent,
        disabled_percent,
        medical_dependency_percent,
    )

    return {
        "recalibrated": True,
        "population_used": population,
        "affected_population_used": affected_population,
        "damage_percent_used": damage_percent,
        "population_density_used": population_density,
        "predicted_demand": adjusted_prediction,
    }