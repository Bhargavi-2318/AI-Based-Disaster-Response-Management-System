from app.osm.buildings import get_buildings

buildings = get_buildings(
    latitude=16.5062,
    longitude=80.6480
)

print(buildings.head())

print()

print(f"Total Buildings: {len(buildings)}")