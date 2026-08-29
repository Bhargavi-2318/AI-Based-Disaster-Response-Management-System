from sqlalchemy.orm import Session

from app.models.allocation import Allocation
from app.models.resource import Resource


def create_allocation(db: Session, allocation):
    resource = (
        db.query(Resource)
        .filter(Resource.id == allocation.resource_id)
        .first()
    )

    if not resource:
        raise Exception("Resource not found")

    if resource.quantity_available < allocation.allocated_quantity:
        raise Exception("Insufficient quantity")

    resource.quantity_available -= allocation.allocated_quantity
    resource.quantity_deployed += allocation.allocated_quantity
    resource.quantity = resource.quantity_available

    if resource.quantity_available == 0:
        resource.status = "Allocated"

    new_allocation = Allocation(
        disaster_id=allocation.disaster_id,
        zone_id=allocation.zone_id,
        resource_id=allocation.resource_id,
        allocated_quantity=allocation.allocated_quantity,
        status="Allocated",
    )

    db.add(new_allocation)
    db.commit()
    db.refresh(new_allocation)

    return new_allocation


def get_allocations(db: Session):
    return db.query(Allocation).all()


def get_allocation(db: Session, allocation_id: int):
    return (
        db.query(Allocation)
        .filter(Allocation.id == allocation_id)
        .first()
    )


def delete_allocation(db: Session, allocation_id: int):
    allocation = (
        db.query(Allocation)
        .filter(Allocation.id == allocation_id)
        .first()
    )

    if not allocation:
        return None

    resource = (
        db.query(Resource)
        .filter(Resource.id == allocation.resource_id)
        .first()
    )

    if resource:
        resource.quantity_available += allocation.allocated_quantity

        resource.quantity_deployed = max(
            0,
            resource.quantity_deployed - allocation.allocated_quantity
        )

        resource.quantity = resource.quantity_available
        resource.status = "Available"

    db.delete(allocation)
    db.commit()

    return allocation