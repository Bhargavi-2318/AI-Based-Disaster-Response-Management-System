from fastapi import APIRouter, HTTPException

from app.services.recalibration_service import (
    recalibrate_resource_demand,
)

from app.services.scenario_service import (
    simulate_resource_shortage,
    simulate_population_growth,
    simulate_relief_delay,
    simulate_infrastructure_damage,
    simulate_multiple_disasters,
)


router = APIRouter(
    prefix="/scenario",
    tags=["Scenario Simulation"],
)


def get_prediction(data):
    # Frontend can send an already generated prediction.
    # This avoids running the ML model again when the selected
    # zone's demand prediction is already available.
    if "prediction" in data:
        prediction = data["prediction"]

        if not isinstance(prediction, dict):
            raise HTTPException(
                status_code=422,
                detail="prediction must be an object",
            )

        return prediction

    if "features" in data:
        features = data["features"]

        if len(features) < 9:
            raise HTTPException(
                status_code=422,
                detail=(
                    "features must contain at least 9 values: "
                    "disaster_type, severity, population, "
                    "affected_population, damage_percent, "
                    "elderly_percent, children_percent, "
                    "disabled_percent, medical_dependency_percent"
                ),
            )

        disaster_type = features[0]
        severity = features[1]
        population = features[2]
        affected_population = features[3]
        damage_percent = features[4]
        elderly_percent = features[5]
        children_percent = features[6]
        disabled_percent = features[7]
        medical_dependency_percent = features[8]

        population_density = data.get(
            "population_density",
            0.0,
        )

    else:
        required_fields = [
            "disaster_type",
            "severity",
            "population",
            "affected_population",
            "damage_percent",
            "elderly_percent",
            "children_percent",
            "disabled_percent",
            "medical_dependency_percent",
        ]

        missing_fields = [
            field for field in required_fields
            if field not in data
        ]

        if missing_fields:
            raise HTTPException(
                status_code=422,
                detail={
                    "message": "Missing required scenario prediction fields",
                    "missing_fields": missing_fields,
                },
            )

        disaster_type = data["disaster_type"]
        severity = data["severity"]
        population = data["population"]
        affected_population = data["affected_population"]
        damage_percent = data["damage_percent"]

        population_density = data.get(
            "population_density",
            0.0,
        )

        elderly_percent = data["elderly_percent"]
        children_percent = data["children_percent"]
        disabled_percent = data["disabled_percent"]
        medical_dependency_percent = data[
            "medical_dependency_percent"
        ]

    result = recalibrate_resource_demand(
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

    return result["predicted_demand"]


@router.post(
    "/simulate",
    summary="Simulate disaster scenario",
    description=(
        "Simulate different disaster response scenarios and "
        "estimate their effect on resource demand. "
        "The request can use an existing prediction or raw "
        "disaster/zone features."
    ),
)
def simulate(
    data: dict,
):
    if not isinstance(data, dict):
        raise HTTPException(
            status_code=422,
            detail="Request body must be a JSON object",
        )

    if "scenario" not in data:
        raise HTTPException(
            status_code=422,
            detail=(
                "scenario is required. Supported values: "
                "resource_shortage, population_growth, "
                "population_x2, relief_delay, "
                "infrastructure_damage, multiple_disasters"
            ),
        )

    prediction = get_prediction(data)

    scenario = data["scenario"]

    if scenario == "resource_shortage":
        return simulate_resource_shortage(
            prediction,
            data.get("available_percent", 60),
        )

    elif scenario == "population_x2":
        return simulate_population_growth(
            prediction,
            2,
        )

    elif scenario == "population_growth":
        return simulate_population_growth(
            prediction,
            data.get("growth_factor", 2),
        )

    elif scenario == "relief_delay":
        return simulate_relief_delay(
            prediction,
            data.get("delay_days", 3),
        )

    elif scenario == "infrastructure_damage":
        return simulate_infrastructure_damage(
            prediction,
            data.get(
                "infrastructure_damage_percent",
                40,
            ),
        )

    elif scenario == "multiple_disasters":
        second_data = data.get("second_disaster")

        if second_data is None:
            raise HTTPException(
                status_code=422,
                detail="second_disaster data is required",
            )

        second_prediction = get_prediction(
            second_data
        )

        return simulate_multiple_disasters(
            prediction,
            second_prediction,
        )

    raise HTTPException(
        status_code=422,
        detail=(
            "Invalid scenario. Supported values: "
            "resource_shortage, population_growth, "
            "population_x2, relief_delay, "
            "infrastructure_damage, multiple_disasters"
        ),
    )