from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.database import get_db
from app.schemas.depot import (
    DepotCreate,
    DepotUpdate,
    DepotResponse,
)
from app.services.depot_service import (
    create_depot,
    get_all_depots,
    get_depot,
    update_depot,
    delete_depot,
)


router = APIRouter(
    prefix="/api/depots",
    tags=["Depots"],
)


@router.post(
    "/",
    response_model=DepotResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Create depot",
    description="Create a new resource depot.",
)
def create(
    depot: DepotCreate,
    db: Session = Depends(get_db),
):
    return create_depot(
        db,
        depot,
    )


@router.get(
    "/",
    response_model=list[DepotResponse],
    summary="Get all depots",
    description="Retrieve all resource depots.",
)
def get_all(
    db: Session = Depends(get_db),
):
    return get_all_depots(db)


@router.get(
    "/{depot_id}",
    response_model=DepotResponse,
    summary="Get depot by ID",
    description="Retrieve a specific depot using its ID.",
)
def get_one(
    depot_id: int,
    db: Session = Depends(get_db),
):
    depot = get_depot(
        db,
        depot_id,
    )

    if not depot:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Depot not found",
        )

    return depot


@router.put(
    "/{depot_id}",
    response_model=DepotResponse,
    summary="Update depot",
    description="Update an existing resource depot.",
)
def update(
    depot_id: int,
    depot: DepotUpdate,
    db: Session = Depends(get_db),
):
    updated = update_depot(
        db,
        depot_id,
        depot,
    )

    if not updated:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Depot not found",
        )

    return updated


@router.delete(
    "/{depot_id}",
    status_code=status.HTTP_200_OK,
    summary="Delete depot",
    description="Delete a resource depot using its ID.",
)
def delete(
    depot_id: int,
    db: Session = Depends(get_db),
):
    deleted = delete_depot(
        db,
        depot_id,
    )

    if not deleted:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Depot not found",
        )

    return {
        "message": "Depot deleted successfully"
    }