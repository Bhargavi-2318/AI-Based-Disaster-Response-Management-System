from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.vehicle import Vehicle
from app.models.depot import Depot


router = APIRouter(
    prefix="/api/vehicles",
    tags=["Vehicles"],
)


@router.get("/")
def get_vehicles_by_state(
    state: str = Query(..., min_length=1),
    db: Session = Depends(get_db),
):
    rows = (
        db.query(Vehicle, Depot)
        .join(
            Depot,
            Depot.id == Vehicle.depot_id,
        )
        .filter(
            Depot.state.ilike(state.strip()),
        )
        .order_by(
            Vehicle.vehicle_code.asc(),
        )
        .all()
    )

    return [
        {
            "vehicle_id": vehicle.id,
            "vehicle_code": vehicle.vehicle_code,
            "vehicle_type": vehicle.vehicle_type,
            "capacity_units": vehicle.capacity_units,
            "available_quantity": vehicle.available_quantity,
            "status": vehicle.status,
            "depot_id": vehicle.depot_id,
            "depot_name": depot.name,
            "depot_city": depot.city,
            "state": depot.state,
        }
        for vehicle, depot in rows
    ]
