from sqlalchemy.orm import Session
from app.models.depot import Depot
from app.schemas.depot import DepotCreate, DepotUpdate


def create_depot(db: Session, depot: DepotCreate):
    db_depot = Depot(**depot.model_dump())
    db.add(db_depot)
    db.commit()
    db.refresh(db_depot)
    return db_depot


def get_all_depots(db: Session):
    return db.query(Depot).all()


def get_depot(db: Session, depot_id: int):
    return db.query(Depot).filter(Depot.id == depot_id).first()


def update_depot(db: Session, depot_id: int, depot: DepotUpdate):
    db_depot = get_depot(db, depot_id)

    if not db_depot:
        return None

    update_data = depot.model_dump(exclude_unset=True)

    for key, value in update_data.items():
        setattr(db_depot, key, value)

    db.commit()
    db.refresh(db_depot)
    return db_depot


def delete_depot(db: Session, depot_id: int):
    db_depot = get_depot(db, depot_id)

    if not db_depot:
        return None

    db.delete(db_depot)
    db.commit()
    return db_depot