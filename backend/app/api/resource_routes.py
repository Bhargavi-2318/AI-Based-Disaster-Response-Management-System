from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.database import get_db

from app.schemas.resource import (
    ResourceCreate,
    ResourceUpdate,
    ResourceResponse,
)

from app.crud.resource import (
    create_resource,
    get_resources,
    get_resource,
    update_resource,
    delete_resource,
)


router = APIRouter(
    prefix="/api/resources",
    tags=["Resources"],
)


@router.post(
    "/",
    response_model=ResourceResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Create resource",
    description="Create a new disaster response resource.",
)
def create(
    resource: ResourceCreate,
    db: Session = Depends(get_db),
):
    try:
        return create_resource(
            db,
            resource,
        )
    except ValueError as e:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(e),
        )


@router.get(
    "/",
    response_model=list[ResourceResponse],
    summary="Get all resources",
    description="Retrieve all resources with optional category filtering.",
)
def read_all(
    category: str | None = None,
    db: Session = Depends(get_db),
):
    return get_resources(
        db,
        category,
    )


@router.get(
    "/summary",
    summary="Get resource summary",
    description="Get a summary of available resources grouped by category.",
)
def resource_summary(
    db: Session = Depends(get_db),
):
    resources = get_resources(db)

    categories = {}

    for resource in resources:
        category = resource.category

        if category not in categories:
            categories[category] = 0

        categories[category] += resource.quantity_available

    return {
        "categories": categories,
        "total_items": len(resources),
    }


@router.get(
    "/alerts",
    summary="Get resource alerts",
    description=(
        "Get resources whose available quantity "
        "is below the critical threshold."
    ),
)
def resource_alerts(
    db: Session = Depends(get_db),
):
    resources = get_resources(db)

    critical_resources = []

    for resource in resources:
        if resource.quantity_total <= 0:
            continue

        available_ratio = (
            resource.quantity_available
            / resource.quantity_total
        )

        if available_ratio <= resource.critical_threshold:
            critical_resources.append(
                {
                    "id": resource.id,
                    "name": resource.name,
                    "category": resource.category,
                    "quantity_available": (
                        resource.quantity_available
                    ),
                    "quantity_total": (
                        resource.quantity_total
                    ),
                    "critical_threshold": (
                        resource.critical_threshold
                    ),
                }
            )

    return {
        "count": len(critical_resources),
        "resources": critical_resources,
    }


@router.get(
    "/{resource_id}",
    response_model=ResourceResponse,
    summary="Get resource by ID",
    description="Retrieve a specific resource using its ID.",
)
def read(
    resource_id: int,
    db: Session = Depends(get_db),
):
    resource = get_resource(
        db,
        resource_id,
    )

    if resource is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Resource not found",
        )

    return resource


@router.put(
    "/{resource_id}",
    response_model=ResourceResponse,
    summary="Update resource",
    description="Update an existing disaster response resource.",
)
def update(
    resource_id: int,
    resource: ResourceUpdate,
    db: Session = Depends(get_db),
):
    try:
        updated = update_resource(
            db,
            resource_id,
            resource,
        )
    except ValueError as e:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(e),
        )

    if updated is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Resource not found",
        )

    return updated


@router.delete(
    "/{resource_id}",
    status_code=status.HTTP_200_OK,
    summary="Delete resource",
    description="Delete a disaster response resource using its ID.",
)
def delete(
    resource_id: int,
    db: Session = Depends(get_db),
):
    deleted = delete_resource(
        db,
        resource_id,
    )

    if deleted is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Resource not found",
        )

    return {
        "message": "Resource deleted successfully"
    }