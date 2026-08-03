from app.services.population_service import estimate_population

result = estimate_population(
    latitude=17.3850,
    longitude=78.4867
)

print(result)