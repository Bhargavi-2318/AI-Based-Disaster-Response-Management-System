from sqlalchemy.orm import Session

from app.models import Resource, Depot
from app.schemas.resource import ResourceCreate, ResourceUpdate


def create_resource(db: Session, resource: ResourceCreate):
    data = resource.model_dump()

    if data.get("resource_type") is None:
        data["resource_type"] = data["category"]

    if data.get("quantity") is None:
        data["quantity"] = data["quantity_available"]

    if data.get("depot_id") is not None:
        depot = (
            db.query(Depot)
            .filter(Depot.id == data["depot_id"])
            .first()
        )

        if depot:
            data["latitude"] = depot.latitude
            data["longitude"] = depot.longitude

    db_resource = Resource(**data)

    db.add(db_resource)
    db.commit()
    db.refresh(db_resource)

    return db_resource


def get_resources(db: Session, category: str = None):
    query = db.query(Resource)

    if category:
        query = query.filter(Resource.category == category)

    return query.all()


def get_resource(db: Session, resource_id: int):
    return db.query(Resource).filter(
        Resource.id == resource_id
    ).first()


def update_resource(
    db: Session,
    resource_id: int,
    resource: ResourceUpdate,
):
    db_resource = get_resource(db, resource_id)

    if not db_resource:
        return None

    data = resource.model_dump(exclude_unset=True)

    for key, value in data.items():
        setattr(db_resource, key, value)

    if "quantity_available" in data:
        db_resource.quantity = data["quantity_available"]

    if "category" in data:
        db_resource.resource_type = data["category"]

    db.commit()
    db.refresh(db_resource)

    return db_resource


def delete_resource(db: Session, resource_id: int):
    db_resource = get_resource(db, resource_id)

    if not db_resource:
        return None

    db.delete(db_resource)
    db.commit()

    return db_resource