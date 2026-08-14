📂 DATASETS — Integration Plan
📁 Available Datasets
File	Size	Type	Status
district_wise_details.csv	0.6 KB	Kerala Floods 2018 — District statistics	✅ Ready
46d6c279-ae09-43a8-8691-7a5386f69e3a.kml	5.25 MB	Chennai Floods 2015 — Road/location geospatial data	✅ Ready
ind_pd_2020_1km.tif	17.24 MB	India Population Density Raster, 2020	✅ Ready
ind_pd_2020_1km_ASCII_XYZ/	~225 MB	Population data in CSV format — X=longitude, Y=latitude, Z=population	✅ Ready
🎯 Task 1: ML Engine — Dataset Integration
1. ml_engine/scripts/train_demand_model.py — NEW

This script will:

Load district_wise_details.csv
Perform feature engineering
Create these features:
rainfall_excess
landslide_risk
camp_ratio
Calculate the target variables:
food_packets_needed
water_liters_needed
medical_kits_needed
Train a RandomForestRegressor model using Scikit-learn
Save the trained model as:
ml_engine/models/saved/demand_model.pkl
Target calculation

Food:

food_packets_needed = camps × 3 meals × 3 days

Water:

water_liters_needed = affected_people × 5 liters/day × 3 days

Medical kits:

Calculated based on the fatalities/affected population ratio.

2. ml_engine/data/processed/kerala_processed.csv — AUTO-GENERATED

The training script will take the raw Kerala dataset and apply feature engineering.

The processed dataset will automatically be saved here:

ml_engine/data/processed/kerala_processed.csv
3. ml_engine/scripts/population_loader.py — NEW

This script will work with the population dataset:

ind_pd_2020_1km_ASCII_XYZ/

It will:

Read longitude
Read latitude
Read population density
Find population around a given zone
Accept zone coordinates such as:
latitude
longitude
radius

This allows the system to automatically obtain population information for a disaster zone.

4. ml_engine/scripts/geospatial_loader.py — NEW

This script will process:

46d6c279-ae09-43a8-8691-7a5386f69e3a.kml

It will:

Read the Chennai Floods 2015 KML file
Parse the geographical information
Extract flooded road segments/locations
Convert the information into usable disaster-zone data
Prepare seed data for the database
🎯 Task 2: Backend API — Dataset Connection
1. backend/app/services/demand_predictor.py — NEW

This service will:

Load the trained demand_model.pkl
Receive zone information such as:
rainfall
population
landslide risk
other required features
Send those values to the ML model
Return predicted resource demand:
Food
Water
Medical Kits
2. backend/app/api/routes/zones.py — MODIFY

The existing zones router will be updated with:

GET /api/zones/{id}/demand

This endpoint will:

Get the zone details.
Send the data to demand_predictor.py.
Run the trained ML model.
Return the predicted resource requirements.

Example response:

Food packets: 1200
Water: 4500 liters
Medical kits: 85
3. backend/app/services/zone_classifier.py — MODIFY

The zone classifier will be connected to the population dataset.

Instead of manually entering population, the system can automatically calculate/fill:

population_total

using the population density data.

4. database/seeds/seed_disaster_zones.py — NEW

This script will insert realistic disaster zones into the database.

It will use data from:

Kerala Floods 2018
Chennai Floods 2015

The seeded zones will contain information such as:

Zone
Location
Latitude
Longitude
Disaster type
Risk level
Population
Affected area

This will provide realistic data for development, testing, and frontend demonstration.

📊 Complete Data Flow
ML Demand Prediction
district_wise_details.csv
        ↓
train_demand_model.py
        ↓
Feature Engineering
        ↓
RandomForestRegressor
        ↓
demand_model.pkl
        ↓
demand_predictor.py
        ↓
GET /api/zones/{id}/demand
        ↓
Frontend Dashboard
        ↓
Resource Recommendations
Population Integration
ind_pd_2020_1km_ASCII_XYZ
        ↓
population_loader.py
        ↓
Population Density Lookup
        ↓
zone_classifier.py
        ↓
population_total
        ↓
Disaster Zone
Geospatial Integration
Chennai Floods 2015 KML
        ↓
geospatial_loader.py
        ↓
Flooded Roads / Locations
        ↓
seed_disaster_zones.py
        ↓
Database
        ↓
GET /api/zones/
        ↓
Frontend Live Disaster Map
📋 Files To Be Created
File	Purpose
ml_engine/scripts/train_demand_model.py	Train Random Forest demand model
ml_engine/scripts/population_loader.py	Population density lookup
ml_engine/scripts/geospatial_loader.py	Parse Chennai KML data
ml_engine/data/processed/kerala_processed.csv	Processed Kerala dataset
ml_engine/models/saved/demand_model.pkl	Trained ML model
backend/app/services/demand_predictor.py	ML prediction service
database/seeds/seed_disaster_zones.py	Seed disaster zones
📋 Existing Files To Modify
File	Change
backend/app/api/routes/zones.py	Add /api/zones/{id}/demand
backend/app/services/zone_classifier.py	Integrate population lookup
✅ Execution Order
Step 1

Create and run:

train_demand_model.py

→ Load Kerala dataset
→ Feature engineering
→ Train Random Forest
→ Save demand_model.pkl

Step 2

Create:

geospatial_loader.py

→ Read Chennai KML
→ Extract flood-related geographical data

Step 3

Create:

seed_disaster_zones.py

→ Insert Kerala + Chennai zones into the database

Step 4

Create:

demand_predictor.py

→ Load trained ML model
→ Generate resource-demand predictions

Step 5

Modify:

zones.py

→ Add:

GET /api/zones/{id}/demand
Step 6

Test the API.

For example:

GET /api/zones/1/demand

Expected output:

Food packets
Water liters
Medical kits

This integration will connect the real datasets → ML model → backend APIs → frontend dashboard, instead of keeping the dashboard data completely static.
