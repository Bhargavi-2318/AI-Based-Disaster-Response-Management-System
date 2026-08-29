from sqlalchemy.orm import Session

from app.models import Resource, Depot
from app.schemas.resource import ResourceCreate, ResourceUpdate


def get_resource(db: Session, resource_id: int):
    return (
        db.query(Resource)
        .filter(Resource.id == resource_id)
        .first()
    )


def create_resource(
    db: Session,
    resource: ResourceCreate,
):
    data = resource.model_dump()

    if data.get("category"):
        data["category"] = data["category"].lower()

    if data.get("status"):
        data["status"] = data["status"].capitalize()

    if data.get("resource_type") is None:
        data["resource_type"] = data["category"]

    if data.get("quantity") is None:
        data["quantity"] = data["quantity_available"]

    depot_id = data.get("depot_id")

    if depot_id is not None:
        depot = (
            db.query(Depot)
            .filter(Depot.id == depot_id)
            .first()
        )

        if depot is None:
            raise ValueError(
                f"Depot with id {depot_id} not found"
            )

        data["latitude"] = depot.latitude
        data["longitude"] = depot.longitude

    db_resource = Resource(**data)

    db.add(db_resource)
    db.commit()
    db.refresh(db_resource)

    return db_resource


def get_resources(
    db: Session,
    category: str = None,
):
    query = db.query(Resource)

    if category:
        query = query.filter(
            Resource.category == category.lower()
        )

    return query.all()


def update_resource(
    db: Session,
    resource_id: int,
    resource: ResourceUpdate,
):
    db_resource = get_resource(
        db,
        resource_id,
    )

    if not db_resource:
        return None

    data = resource.model_dump(
        exclude_unset=True
    )

    if "category" in data and data["category"]:
        data["category"] = data["category"].lower()
        data["resource_type"] = data["category"]

    if "status" in data and data["status"]:
        data["status"] = data["status"].capitalize()

    if "quantity_available" in data:
        data["quantity"] = data["quantity_available"]

    if "depot_id" in data:
        depot_id = data["depot_id"]

        if depot_id is not None:
            depot = (
                db.query(Depot)
                .filter(Depot.id == depot_id)
                .first()
            )

            if depot is None:
                raise ValueError(
                    f"Depot with id {depot_id} not found"
                )

            data["latitude"] = depot.latitude
            data["longitude"] = depot.longitude

    for key, value in data.items():
        setattr(
            db_resource,
            key,
            value,
        )

    db.commit()
    db.refresh(db_resource)

    return db_resource


def delete_resource(
    db: Session,
    resource_id: int,
):
    db_resource = get_resource(
        db,
        resource_id,
    )

    if not db_resource:
        return None

    db.delete(db_resource)
    db.commit()

    return db_resource