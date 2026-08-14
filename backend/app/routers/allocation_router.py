from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.database import get_db

from app.schemas.allocation import (
    AllocationCreate,
    AllocationResponse,
)

from app.services.allocation_service import (
    create_allocation,
    get_allocations,
    get_allocation,
    delete_allocation,
)


router = APIRouter(
    prefix="/allocate",
    tags=["Resource Allocation"],
)


@router.post(
    "/",
    response_model=AllocationResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Create resource allocation",
    description="Create a new resource allocation for a disaster response operation.",
)
def allocate_resource(
    allocation: AllocationCreate,
    db: Session = Depends(get_db),
):
    try:
        return create_allocation(db, allocation)
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(e),
        )


@router.get(
    "/",
    response_model=list[AllocationResponse],
    status_code=status.HTTP_200_OK,
    summary="Get all allocations",
    description="Retrieve all resource allocation records.",
)
def read_allocations(
    db: Session = Depends(get_db),
):
    return get_allocations(db)


@router.get(
    "/{allocation_id}",
    response_model=AllocationResponse,
    status_code=status.HTTP_200_OK,
    summary="Get allocation by ID",
    description="Retrieve a specific resource allocation using its ID.",
)
def read_allocation(
    allocation_id: int,
    db: Session = Depends(get_db),
):
    allocation = get_allocation(
        db,
        allocation_id,
    )

    if allocation is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Allocation not found",
        )

    return allocation


@router.delete(
    "/{allocation_id}",
    response_model=AllocationResponse,
    status_code=status.HTTP_200_OK,
    summary="Delete allocation",
    description="Delete a specific resource allocation using its ID.",
)
def remove_allocation(
    allocation_id: int,
    db: Session = Depends(get_db),
):
    allocation = delete_allocation(
        db,
        allocation_id,
    )

    if allocation is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Allocation not found",
        )

    return allocation