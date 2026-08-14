from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.disaster import Disaster


router = APIRouter(
    prefix="/disasters",
    tags=["Disasters"],
)


@router.get(
    "/",
    summary="Get all disasters",
    description="Retrieve all disaster records from the database.",
)
def get_disasters(
    db: Session = Depends(get_db),
):
    return db.query(Disaster).all()