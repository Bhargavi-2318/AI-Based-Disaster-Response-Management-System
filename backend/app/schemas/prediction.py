from typing import Optional, Union

from pydantic import BaseModel


class PredictionRequest(BaseModel):
    disaster_type: Union[int, str]
    severity: int

    population: int
    affected_population: int
    damage_percent: float
    population_density: float = 0.0

    elderly_percent: float
    children_percent: float
    disabled_percent: float
    medical_dependency_percent: float

    updated_population: Optional[int] = None
    updated_affected_population: Optional[int] = None
    updated_damage_percent: Optional[float] = None
    updated_population_density: Optional[float] = None