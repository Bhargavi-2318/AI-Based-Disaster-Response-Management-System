from app.osm.shelters import get_shelters

shelters = get_shelters(
    latitude=16.5062,
    longitude=80.6480,
    distance=1000
)

if shelters is None:
    print("No shelters found.")
else:
    print(shelters.head())
    print(f"Total Shelters: {len(shelters)}")