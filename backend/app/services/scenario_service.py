def simulate_resource_shortage(prediction, available_percent):
    factor = available_percent / 100

    return {
        "water_needed": prediction["water_needed"] / factor,
        "food_needed": prediction["food_needed"] / factor,
        "medical_needed": prediction["medical_needed"] / factor,
        "shelter_needed": prediction["shelter_needed"] / factor,
        "scenario": f"{available_percent}% resources available"
    }


def simulate_population_growth(prediction, growth_factor):
    return {
        "water_needed": prediction["water_needed"] * growth_factor,
        "food_needed": prediction["food_needed"] * growth_factor,
        "medical_needed": prediction["medical_needed"] * growth_factor,
        "shelter_needed": prediction["shelter_needed"] * growth_factor,
        "scenario": f"Population x{growth_factor}"
    }


def simulate_relief_delay(prediction, delay_days):
    factor = 1 + (delay_days * 0.15)

    return {
        "water_needed": prediction["water_needed"] * factor,
        "food_needed": prediction["food_needed"] * factor,
        "medical_needed": prediction["medical_needed"] * factor,
        "shelter_needed": prediction["shelter_needed"] * factor,
        "scenario": f"{delay_days} day relief delay"
    }


def simulate_infrastructure_damage(prediction, damage_percent):
    factor = 1 + (damage_percent / 100)

    return {
        "water_needed": prediction["water_needed"] * factor,
        "food_needed": prediction["food_needed"] * factor,
        "medical_needed": prediction["medical_needed"] * factor,
        "shelter_needed": prediction["shelter_needed"] * factor,
        "scenario": f"{damage_percent}% infrastructure damage"
    }
def simulate_multiple_disasters(prediction1, prediction2):
    return {
        "water_needed": prediction1["water_needed"] + prediction2["water_needed"],
        "food_needed": prediction1["food_needed"] + prediction2["food_needed"],
        "medical_needed": prediction1["medical_needed"] + prediction2["medical_needed"],
        "shelter_needed": prediction1["shelter_needed"] + prediction2["shelter_needed"],
        "scenario": "Multiple disasters"
    }