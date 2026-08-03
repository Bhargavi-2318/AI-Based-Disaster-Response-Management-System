import requests

NDMA_URL = "https://ndma.gov.in/"


def fetch_ndma_data():
    try:
        response = requests.get(NDMA_URL, timeout=10)

        return {
            "status_code": response.status_code,
            "message": "NDMA website reachable",
            "url": NDMA_URL,
        }

    except Exception as e:
        return {
            "error": str(e)
        }