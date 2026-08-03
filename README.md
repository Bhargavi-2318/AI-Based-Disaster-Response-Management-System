# AI-Based Disaster Response Management System

An AI-powered disaster response platform that integrates real-time disaster feeds, geospatial analysis, population estimation, resource allocation, and AI-based risk assessment to support emergency response teams.

---

## Project Overview

The AI-Based Disaster Response Management System is designed to assist disaster management authorities by collecting real-time disaster information, analyzing affected regions, estimating population impact, identifying nearby emergency resources, and recommending response priorities using AI.

The system integrates multiple public disaster data sources and geospatial technologies to provide intelligent decision support during emergencies.

---

## Features

### Real-Time Disaster Monitoring
- GDACS Disaster Feed Integration
- USGS Earthquake Feed Integration
- NDMA Feed Support

### Geospatial Analysis
- Earthquake Impact Mapping
- Flood Extent Analysis
- Spatial Analysis
- GeoJSON Support

### Population Analysis
- Population Density Estimation
- Affected Population Calculation
- Raster-based Analysis

### OpenStreetMap Integration
- Building Detection
- Road Network Extraction
- Hospital Mapping
- Shelter Mapping
- Nearby Resource Search

### Resource Management
- Resource Inventory
- Zone-wise Resource Allocation
- Resource Availability Tracking

### AI-Based Risk Analysis
- Disaster Risk Classification
- Risk Score Prediction
- Resource Recommendation Engine

---

# Tech Stack

## Backend

- Python 3.13
- FastAPI
- SQLAlchemy
- PostgreSQL
- PostGIS
- Alembic

## AI & Data

- NumPy
- Pandas

## Geospatial

- GeoPandas
- Rasterio
- Shapely
- PyProj
- Fiona
- GeoAlchemy2
- OSMnx

## APIs

- GDACS API
- USGS API
- NDMA
- Sentinel Hub
- OpenStreetMap

---

# Project Structure

```
backend/
│
├── alembic/
├── app/
│   ├── ai/
│   ├── api/
│   ├── crud/
│   ├── osm/
│   ├── routers/
│   ├── schemas/
│   ├── services/
│   ├── utils/
│   ├── gdacs.py
│   ├── usgs.py
│   ├── satellite.py
│   ├── ndma.py
│   ├── database.py
│   ├── models.py
│   └── main.py
│
├── tests/
├── Dockerfile
├── requirements.txt
└── README.md
```

---

# API Modules

### Disaster APIs

- GET /gdacs
- GET /usgs
- GET /ndma
- GET /satellite

### Geospatial APIs

- GET /geospatial/earthquake
- GET /geospatial/flood
- GET /geospatial/spatial-analysis

### Raster APIs

- GET /raster/info

### Zone APIs

- POST /zones/{disaster_id}
- GET /zones/resources/{zone_id}
- GET /zones/risk/{zone_id}

### OpenStreetMap APIs

- GET /osm/roads
- GET /osm/buildings
- GET /osm/hospitals
- GET /osm/shelters
- GET /osm/nearby

### AI APIs

- POST /ai/risk
- POST /ai/allocation

### Resource APIs

- POST /resources
- GET /resources
- PUT /resources/{id}
- DELETE /resources/{id}

---

# Installation

Clone the repository

```bash
git clone <repository-url>
```

Navigate to backend

```bash
cd backend
```

Create virtual environment

```bash
python -m venv venv
```

Activate virtual environment

Windows

```bash
venv\Scripts\activate
```

Install dependencies

```bash
pip install -r requirements.txt
```

Run the application

```bash
python -m uvicorn app.main:app --reload
```

Swagger Documentation

```
http://127.0.0.1:8000/docs
```

---

# Database

- PostgreSQL
- PostGIS
- Alembic Migrations

---

# Key Functionalities

- Real-time Disaster Monitoring
- Disaster Data Normalization
- Duplicate Detection
- Population Estimation
- Earthquake Impact Analysis
- Flood Mapping
- AI Risk Prediction
- Resource Allocation
- Nearby Emergency Resource Detection
- Geospatial Processing

---

# Future Enhancements

- React Dashboard
- Interactive GIS Map
- Live Disaster Notifications
- Machine Learning Risk Prediction
- Drone Image Integration
- Mobile Application
- Multi-language Support

---

# Author

**Penumalla Suresh Nayudu**



---

# License

This project is developed for educational and internship purposes.
