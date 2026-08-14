"""
GDACS API Connector
Fetches disaster events from GDACS
"""

import httpx
from datetime import datetime, timezone, timedelta
from typing import List, Dict, Any, Optional

from app.core.config import settings


class GDACSConnector:

    BASE_URL = settings.GDACS_API_URL

    def fetch_events(
        self,
        event_type: Optional[str] = None,
        alert_level: Optional[str] = None,
        country: str = "IND",
        limit: int = 50,
    ) -> List[Dict[str, Any]]:

        params: Dict[str, Any] = {
            "alertlevel": alert_level or "Orange,Red",
            "country": country,
            "limit": limit,
        }

        if event_type:
            params["eventtype"] = event_type

        try:
            with httpx.Client(timeout=15.0) as client:

                response = client.get(
                    self.BASE_URL,
                    params=params,
                    headers={
                        "Accept": "application/json"
                    },
                )

                response.raise_for_status()

                data = response.json()

                if isinstance(data, dict):
                    events = data.get(
                        "features",
                        data.get("result", [])
                    )
                elif isinstance(data, list):
                    events = data
                else:
                    events = []

                # ====================================================
                # NORMALIZE EVENTS
                # ====================================================

                normalized = []

                for item in events:

                    if not isinstance(item, dict):
                        continue

                    if "properties" in item:

                        props = dict(
                            item.get("properties", {})
                        )

                        geometry = item.get(
                            "geometry",
                            {}
                        )

                        coords = geometry.get(
                            "coordinates",
                            [0, 0]
                        )

                        props["longitude"] = (
                            coords[0]
                            if len(coords) > 0
                            else 0
                        )

                        props["latitude"] = (
                            coords[1]
                            if len(coords) > 1
                            else 0
                        )

                        normalized.append(props)

                    else:
                        normalized.append(item)

                # ====================================================
                # INDIA FILTER
                # ====================================================

                india_events = []

                for event in normalized:

                    iso3 = str(
                        event.get("iso3", "")
                    ).upper()

                    country_name = str(
                        event.get("country", "")
                    ).lower()

                    affected = event.get(
                        "affectedcountries",
                        []
                    )

                    affected_india = False

                    if isinstance(affected, list):

                        for item in affected:

                            if not isinstance(
                                item,
                                dict
                            ):
                                continue

                            affected_iso3 = str(
                                item.get(
                                    "iso3",
                                    ""
                                )
                            ).upper()

                            affected_name = str(
                                item.get(
                                    "countryname",
                                    ""
                                )
                            ).lower()

                            if (
                                affected_iso3 == "IND"
                                or affected_name == "india"
                            ):
                                affected_india = True
                                break

                    # Keep India events only
                    if (
                        iso3 == "IND"
                        or "india" in country_name
                        or affected_india
                    ):
                        india_events.append(event)

                # ====================================================
                # RECENT EVENT FILTER
                # ====================================================

                cutoff = (
                    datetime.now(timezone.utc)
                    - timedelta(days=30)
                )

                recent_india_events = []

                for event in india_events:

                    date_text = event.get(
                        "fromdate"
                    )

                    if not date_text:
                        continue

                    try:

                        event_date = datetime.fromisoformat(
                            str(date_text).replace(
                                "Z",
                                "+00:00"
                            )
                        )

                        if event_date.tzinfo is None:
                            event_date = event_date.replace(
                                tzinfo=timezone.utc
                            )

                        if event_date >= cutoff:
                            recent_india_events.append(
                                event
                            )

                    except (
                        ValueError,
                        TypeError
                    ):
                        continue

                # ====================================================
                # SORT NEWEST FIRST
                # ====================================================

                recent_india_events.sort(
                    key=lambda event: str(
                        event.get(
                            "fromdate",
                            ""
                        )
                    ),
                    reverse=True,
                )

                print(
                    f"[GDACS] API returned "
                    f"{len(normalized)} events"
                )

                print(
                    f"[GDACS] India events: "
                    f"{len(india_events)}"
                )

                print(
                    f"[GDACS] Recent India events: "
                    f"{len(recent_india_events)}"
                )

                return recent_india_events[:limit]

        except httpx.HTTPStatusError as e:

            print(
                f"[GDACS] HTTP error: "
                f"{e.response.status_code} - "
                f"{e.response.text}"
            )

            return []

        except Exception as e:

            print(
                f"[GDACS] Connection error: {e}"
            )

            return []

    # ================================================================
    # INDIA LIVE EVENTS
    # ================================================================

    def fetch_all_india(
        self,
    ) -> List[Dict[str, Any]]:

        return self.fetch_events(
            country="IND",
            limit=100,
        )

    # ================================================================
    # FLOODS
    # ================================================================

    def fetch_floods_india(
        self,
    ) -> List[Dict[str, Any]]:

        return self.fetch_events(
            event_type="FL",
            country="IND",
        )

    # ================================================================
    # EARTHQUAKES
    # ================================================================

    def fetch_earthquakes_india(
        self,
    ) -> List[Dict[str, Any]]:

        return self.fetch_events(
            event_type="EQ",
            country="IND",
        )

    # ================================================================
    # CYCLONES
    # ================================================================

    def fetch_cyclones_india(
        self,
    ) -> List[Dict[str, Any]]:

        return self.fetch_events(
            event_type="TC",
            country="IND",
        )


# ================================================================
# SINGLETON
# ================================================================

gdacs = GDACSConnector()