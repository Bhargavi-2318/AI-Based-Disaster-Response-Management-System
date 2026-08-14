import random
import csv
import os
from pathlib import Path

import rasterio


DISASTER_TYPES = [
    "Flood",
    "Earthquake",
    "Cyclone",
    "Landslide",
    "Wildfire",
    "Drought",
]

BASE_DIR = Path(__file__).resolve().parents[2]

OUTPUT_FILE = BASE_DIR / "ai_ml_engine" / "data" / "historical_disaster_data.csv"

RASTER_PATH = BASE_DIR / "backend" / "app" / "data" / "population" / "worldpop.tif"


def get_population_density(latitude, longitude, raster):
    try:
        row, col = raster.index(longitude, latitude)

        if (
            row < 0
            or col < 0
            or row >= raster.height
            or col >= raster.width
        ):
            return 0.0

        value = raster.read(1)[row, col]

        if value is None:
            return 0.0

        if value < 0:
            return 0.0

        return float(value)

    except Exception:
        return 0.0


def main():

    os.makedirs(
        os.path.dirname(OUTPUT_FILE),
        exist_ok=True,
    )

    with rasterio.open(RASTER_PATH) as raster:

        with open(
            OUTPUT_FILE,
            "w",
            newline="",
        ) as file:

            writer = csv.writer(file)

            writer.writerow([
                "disaster_type",
                "severity",
                "latitude",
                "longitude",
                "population",
                "affected_population",
                "damage_percent",
                "population_density",
                "elderly_percent",
                "children_percent",
                "disabled_percent",
                "medical_dependency_percent",
                "water_needed",
                "food_needed",
                "medical_needed",
                "shelter_needed",
            ])

            for _ in range(1000):

                latitude = random.uniform(
                    float(raster.bounds.bottom),
                    float(raster.bounds.top),
                )

                longitude = random.uniform(
                    float(raster.bounds.left),
                    float(raster.bounds.right),
                )

                population_density = get_population_density(
                    latitude,
                    longitude,
                    raster,
                )

                disaster_type = random.choice(
                    DISASTER_TYPES
                )

                severity = random.randint(1, 5)

                population = random.randint(
                    5000,
                    1000000,
                )

                affected_population = random.randint(
                    500,
                    population,
                )

                damage_percent = random.randint(
                    5,
                    100,
                )

                elderly_percent = random.randint(
                    5,
                    25,
                )

                children_percent = random.randint(
                    10,
                    35,
                )

                disabled_percent = random.randint(
                    1,
                    10,
                )

                medical_dependency_percent = random.randint(
                    2,
                    15,
                )

                water_needed = (
                    affected_population
                    * random.uniform(2.5, 5.0)
                )

                food_needed = (
                    affected_population
                    * random.uniform(1.0, 2.0)
                )

                medical_needed = (
                    affected_population
                    * random.uniform(0.02, 0.10)
                )

                shelter_needed = (
                    affected_population
                    * random.uniform(0.10, 0.50)
                )

                vulnerability_score = (
                    elderly_percent * 0.30
                    + children_percent * 0.25
                    + disabled_percent * 0.25
                    + medical_dependency_percent * 0.20
                ) / 100

                water_needed *= (
                    1 + vulnerability_score
                )

                food_needed *= (
                    1 + vulnerability_score
                )

                medical_needed *= (
                    1 + vulnerability_score
                )

                shelter_needed *= (
                    1 + vulnerability_score
                )

                writer.writerow([
                    disaster_type,
                    severity,
                    latitude,
                    longitude,
                    population,
                    affected_population,
                    damage_percent,
                    round(population_density, 4),
                    elderly_percent,
                    children_percent,
                    disabled_percent,
                    medical_dependency_percent,
                    int(water_needed),
                    int(food_needed),
                    int(medical_needed),
                    int(shelter_needed),
                ])

    print("Dataset generated successfully!")
    print("Population density added from WorldPop raster.")
    print(f"Dataset: {OUTPUT_FILE}")


if __name__ == "__main__":
    main()