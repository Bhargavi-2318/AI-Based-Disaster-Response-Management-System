from app.osm.nearby import get_nearby_resources

resources = get_nearby_resources(
    latitude=16.5062,
    longitude=80.6480
)

print(resources)