from datetime import datetime


def normalize_gdacs(data):
    normalized = []

    for event in data.get("features", []):
        properties = event.get("properties", {})
        geometry = event.get("geometry", {})

        coordinates = geometry.get("coordinates", [None, None])

        normalized.append({
            "disaster_type": properties.get("eventtype", "Unknown"),
            "latitude": coordinates[1] if len(coordinates) > 1 else None,
            "longitude": coordinates[0] if len(coordinates) > 0 else None,
            "severity": properties.get("alertlevel", "Unknown"),
            "magnitude": None,
            "source": "GDACS",
            "event_time": properties.get("fromdate"),
            "status": "Active"
        })

    return normalized


def normalize_usgs(data):
    normalized = []

    for event in data.get("features", []):
        properties = event.get("properties", {})
        geometry = event.get("geometry", {})

        coordinates = geometry.get("coordinates", [None, None])

        magnitude = properties.get("mag", 0)

        if magnitude >= 7:
            severity = "High"
        elif magnitude >= 5:
            severity = "Medium"
        else:
            severity = "Low"

        normalized.append({
            "disaster_type": "Earthquake",
            "latitude": coordinates[1] if len(coordinates) > 1 else None,
            "longitude": coordinates[0] if len(coordinates) > 0 else None,
            "severity": severity,
            "magnitude": magnitude,
            "source": "USGS",
            "event_time": datetime.fromtimestamp(properties.get("time", 0) / 1000),
            "status": "Active"
        })

    return normalized


def normalize_ndma(data):
    normalized = []

    for event in data:
        normalized.append({
            "disaster_type": event.get("disaster_type", "Unknown"),
            "latitude": event.get("latitude"),
            "longitude": event.get("longitude"),
            "severity": event.get("severity", "Unknown"),
            "magnitude": event.get("magnitude"),
            "source": "NDMA",
            "event_time": event.get("event_time"),
            "status": "Active"
        })

    return normalized


def validate_event(event):
    required_fields = [
        "disaster_type",
        "latitude",
        "longitude",
        "severity",
        "status"
    ]

    for field in required_fields:
        if event.get(field) is None:
            return False

    return True