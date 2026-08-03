from app.osm.roads import get_roads

roads = get_roads(
    latitude=16.5062,
    longitude=80.6480
)

print(roads.head())

print()

print(f"Total Roads: {len(roads)}")