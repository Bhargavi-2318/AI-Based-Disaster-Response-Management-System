import random
import pandas as pd

NUM_ROWS = 10000

DISASTER_TYPES = [
    "Earthquake",
    "Flood",
    "Cyclone",
    "Wildfire",
    "Landslide",
    "Tsunami",
]

SEVERITY = [
    "LOW",
    "MEDIUM",
    "HIGH",
]

dataset = []

for _ in range(NUM_ROWS):

    disaster_type = random.choice(DISASTER_TYPES)
    severity = random.choice(SEVERITY)

    population = random.randint(1000, 100000)
    affected_population = random.randint(100, population)

    damage_percent = round(random.uniform(5, 100), 2)

    elderly_percent = round(random.uniform(5, 25), 2)
    children_percent = round(random.uniform(10, 35), 2)
    medical_dependency_percent = round(random.uniform(2, 15), 2)

    water_needed = affected_population * random.randint(2, 5)
    food_needed = affected_population * random.randint(1, 3)
    medical_needed = int(affected_population * random.uniform(0.05, 0.30))
    shelter_needed = int(affected_population * random.uniform(0.20, 0.80))

    dataset.append({
        "disaster_type": disaster_type,
        "severity": severity,
        "population": population,
        "affected_population": affected_population,
        "damage_percent": damage_percent,
        "elderly_percent": elderly_percent,
        "children_percent": children_percent,
        "medical_dependency_percent": medical_dependency_percent,
        "water_needed": water_needed,
        "food_needed": food_needed,
        "medical_needed": medical_needed,
        "shelter_needed": shelter_needed,
    })

df = pd.DataFrame(dataset)

df.to_csv(
    "app/ml/data/disaster_dataset.csv",
    index=False
)

print("Dataset Generated Successfully")
print(df.head())