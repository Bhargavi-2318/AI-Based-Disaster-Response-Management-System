from app.osm.hospitals import get_hospitals

hospitals = get_hospitals(
    latitude=16.5062,
    longitude=80.6480,
    distance=1000
)

print(hospitals.head())

print()

print(f"Total Hospitals: {len(hospitals)}")