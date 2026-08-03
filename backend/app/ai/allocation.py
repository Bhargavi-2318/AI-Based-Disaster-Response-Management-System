from geopy.distance import geodesic


def calculate_distance(
    disaster_lat: float,
    disaster_lon: float,
    resource_lat: float,
    resource_lon: float,
):
    return geodesic(
        (disaster_lat, disaster_lon),
        (resource_lat, resource_lon),
    ).kilometers


def recommend_resources(risk_level: str):
    recommendations = {
        "Low": [
            "Volunteer",
            "Food",
        ],
        "Medium": [
            "Volunteer",
            "Food",
            "Medical Kit",
        ],
        "High": [
            "Ambulance",
            "Medical Kit",
            "Rescue Team",
        ],
        "Critical": [
            "Ambulance",
            "Rescue Team",
            "Shelter",
            "Food",
            "Water",
            "Medical Kit",
        ],
    }

    return recommendations.get(risk_level, [])