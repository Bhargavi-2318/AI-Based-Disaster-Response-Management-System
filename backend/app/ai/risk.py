def calculate_risk_score(
    severity: str,
    magnitude: float,
    affected_population: float,
):
    score = 0

    severity = severity.lower()

    if severity == "low":
        score += 20
    elif severity == "medium":
        score += 40
    elif severity == "high":
        score += 60
    elif severity == "critical":
        score += 80

    score += magnitude * 5
    score += affected_population / 1000

    return round(score, 2)


def classify_risk(score: float):
    if score < 40:
        return "Low"

    elif score < 70:
        return "Medium"

    elif score < 100:
        return "High"

    return "Critical"