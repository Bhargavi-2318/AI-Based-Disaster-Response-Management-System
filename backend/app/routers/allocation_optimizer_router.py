from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.database import get_db

from app.models import (
    Disaster,
    DisasterZone,
    Depot,
    Resource,
    Allocation,
)

from app.models.resource_demand import ResourceDemand

from app.services.resource_optimizer import (
    optimizer,
    haversine_km,
)

from app.services.zone_prediction_service import (
    predict_zone_resources,
)


router = APIRouter(
    prefix="/api/allocation",
    tags=["Allocation Optimizer"],
)


# ============================================================
# DISASTER RESOLUTION
# ============================================================

def get_disaster_id_for_zone(
    db: Session,
    zone: DisasterZone,
):
    """
    Resolve the disaster linked to a zone without committing or
    mutating the database during optimization.

    Existing zone.source_event_id is respected first. If it is
    missing/invalid, the closest disaster with a matching type is
    selected as a fallback. The caller decides whether anything
    should be persisted.
    """
    if zone.source_event_id:
        try:
            disaster_id = int(zone.source_event_id)
            disaster = (
                db.query(Disaster)
                .filter(Disaster.id == disaster_id)
                .first()
            )
            if disaster:
                return disaster.id
        except (TypeError, ValueError):
            pass

    disasters = db.query(Disaster).all()

    if not disasters:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="No disaster record is available for this zone.",
        )

    candidates = []

    zone_type = str(
        getattr(zone, "disaster_type", "") or ""
    ).strip().lower()

    for disaster in disasters:
        distance = haversine_km(
            zone.latitude,
            zone.longitude,
            disaster.latitude,
            disaster.longitude,
        )
        disaster_type = str(
            getattr(disaster, "disaster_type", "") or ""
        ).strip().lower()

        candidates.append(
            {
                "disaster": disaster,
                "distance": distance,
                "type_match": zone_type == disaster_type,
            }
        )

    candidates.sort(
        key=lambda item: (
            not item["type_match"],
            item["distance"],
        )
    )

    return candidates[0]["disaster"].id


def get_predicted_demand(
    db: Session,
    zone_id: int,
):
    """
    Resolve the demand used by the Allocation page.

    The AI prediction service is the primary source because the
    Allocation page displays that prediction. A stored ResourceDemand
    row is used only as a fallback when the prediction service cannot
    provide usable demand.

    This prevents the optimized plan from using stale ResourceDemand
    values while the AI Recommendation card shows newer prediction
    values.
    """
    prediction_error = None

    try:
        prediction_result = predict_zone_resources(zone_id)

        if isinstance(prediction_result, dict) and "error" not in prediction_result:
            prediction = dict(
                prediction_result.get("prediction", {}) or {}
            )

            prediction.setdefault(
                "transport_needed",
                int(
                    prediction_result.get(
                        "rescue_vehicles",
                        prediction_result.get("transport_needed", 0),
                    )
                    or 0
                ),
            )

            prediction.setdefault(
                "personnel_needed",
                int(
                    prediction_result.get(
                        "personnel_needed",
                        0,
                    )
                    or 0
                ),
            )

            demand_keys = (
                "food_needed",
                "water_needed",
                "medical_needed",
                "shelter_needed",
                "transport_needed",
                "personnel_needed",
            )

            if any(
                max(0, int(float(prediction.get(key, 0) or 0))) > 0
                for key in demand_keys
            ):
                return {
                    key: max(
                        0,
                        int(float(prediction.get(key, 0) or 0)),
                    )
                    for key in demand_keys
                }

        if isinstance(prediction_result, dict):
            prediction_error = prediction_result.get("error")

    except Exception as exc:
        prediction_error = str(exc)

    # Safe fallback for environments where the AI prediction service
    # temporarily cannot calculate a zone prediction.
    demand = (
        db.query(ResourceDemand)
        .filter(ResourceDemand.zone_id == zone_id)
        .order_by(ResourceDemand.created_at.desc())
        .first()
    )

    if demand is not None:
        return {
            "food_needed": max(
                0,
                int(getattr(demand, "food_packets", 0) or 0),
            ),
            "water_needed": max(
                0,
                int(getattr(demand, "water_liters", 0) or 0),
            ),
            "medical_needed": max(
                0,
                int(getattr(demand, "medical_kits", 0) or 0),
            ),
            "shelter_needed": max(
                0,
                int(getattr(demand, "shelter_capacity", 0) or 0),
            ),
            "transport_needed": max(
                0,
                int(getattr(demand, "rescue_vehicles", 0) or 0),
            ),
            "personnel_needed": max(
                0,
                int(getattr(demand, "personnel_needed", 0) or 0),
            ),
        }

    raise HTTPException(
        status_code=status.HTTP_400_BAD_REQUEST,
        detail=(
            "AI demand could not be generated for this zone."
            + (
                f" {prediction_error}"
                if prediction_error
                else ""
            )
        ),
    )


def get_existing_resource_allocations(
    db: Session,
    zone_id: int,
    resource_ids: List[int],
):
    """
    Return active allocations for this exact zone and selected
    inventory records.

    Zone ID is the ownership boundary. Disaster ID alone is never
    used because multiple zones can reference the same disaster.
    """
    if not resource_ids:
        return []

    return (
        db.query(Allocation)
        .filter(Allocation.zone_id == zone_id)
        .filter(Allocation.resource_id.in_(resource_ids))
        .filter(
            Allocation.status.in_(
                [
                    "Allocated",
                    "allocated",
                    "Dispatched",
                    "dispatched",
                    "Active",
                    "active",
                ]
            )
        )
        .all()
    )


# ============================================================
# OPTIMIZER STATUS
# ============================================================

@router.get(
    "/status",
    summary="Get allocation optimizer status",
)
def optimizer_status():

    return {
        "optimizer": "online",
        "algorithm": "OR-Tools CBC Linear Programming",
        "optimization_model": "Linear Programming",
        "objective": "Maximize normalized demand coverage with zone priority and depot capacity",
        "demand_source": "Milestone 2 ResourceDemand",
        "inventory_tracking": "enabled",
        "database_allocation_tracking": "enabled",
        "duplicate_allocation_protection": "enabled",
        "resource_level_duplicate_protection": True,
        "multi_depot_support": True,
        "partial_allocation": True,
        "unmet_demand_tracking": True,
        "selective_resource_allocation": True,
        "zone_scoped_allocation_tracking": True,
        "history_uses_allocation_zone": True,
    }


# ============================================================
# RESOURCE DEMAND CATEGORY
# ============================================================

def get_resource_demand_category(resource: Resource):
    """
    Use the exact same canonical category resolver as the optimizer.

    This prevents records such as:
      category="Medical", name="Ambulance", resource_type="vehicle"
    from being treated as medical in the router and transport in the
    optimizer. Ambiguous legacy rows are therefore classified once,
    consistently, before selection and optimization.
    """
    if resource is None:
        return None

    category = optimizer._resource_category(resource)

    return category or None


# ============================================================
# OPTIMIZE SINGLE ZONE
# ============================================================

@router.post(
    "/optimize",
    summary="Optimize and optionally apply resources for a zone",
    description=(
        "Run constrained OR-Tools optimization using the selected "
        "resource type(s). Existing inventory and allocation history "
        "are preserved until an actual allocation is applied."
    ),
)
def optimize_zone(
    zone_id: int,
    selected_resource_ids: Optional[List[int]] = Query(
        default=None,
        description=(
            "Actual Resource inventory IDs selected by the user. "
            "Their canonical resource type(s) define eligibility."
        ),
    ),
    apply: bool = Query(
        default=True,
        description=(
            "When true, save the optimized plan as allocations. "
            "When false, return a safe preview without changing data."
        ),
    ),
    db: Session = Depends(get_db),
):
    # ========================================================
    # 1. FIND ZONE
    # ========================================================
    zone = (
        db.query(DisasterZone)
        .filter(DisasterZone.id == zone_id)
        .first()
    )

    if not zone:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Zone not found",
        )

    # ========================================================
    # 2. RESOLVE DISASTER WITHOUT MUTATING THE ZONE
    # ========================================================
    disaster_id = get_disaster_id_for_zone(db, zone)

    # ========================================================
    # 3. NORMALIZE USER SELECTION
    # ========================================================
    if selected_resource_ids is None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=(
                "No resources were selected. "
                "Select at least one resource before allocation."
            ),
        )

    normalized_ids = []

    for resource_id in selected_resource_ids:
        try:
            numeric_id = int(resource_id)
        except (TypeError, ValueError):
            continue

        if numeric_id > 0 and numeric_id not in normalized_ids:
            normalized_ids.append(numeric_id)

    if not normalized_ids:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=(
                "No valid resources were selected. "
                "Select at least one resource."
            ),
        )

    # ========================================================
    # 4. LOAD SELECTED INVENTORY RECORDS
    # ========================================================
    selected_resources = (
        db.query(Resource)
        .filter(Resource.id.in_(normalized_ids))
        .filter(Resource.depot_id.isnot(None))
        .all()
    )

    found_ids = {int(resource.id) for resource in selected_resources}
    invalid_ids = [
        resource_id
        for resource_id in normalized_ids
        if resource_id not in found_ids
    ]

    if invalid_ids:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=(
                "Invalid resource inventory ID(s): "
                + ", ".join(str(item) for item in invalid_ids)
            ),
        )

    # ========================================================
    # 5. KEEP ONLY THE EXACT USER-SELECTED INVENTORY RECORDS
    # ========================================================
    # The UI selects actual Resource inventory IDs. Do NOT expand a
    # selected resource into every inventory row that happens to share
    # the same category. This keeps allocation strictly scoped to the
    # records the user checked in the Allocation page.
    #
    # Example:
    #   selected_resource_ids=[47]
    #
    # must mean:
    #   eligible_resource_ids=[47]
    #
    # and must NOT become all water resources from every depot.
    # ========================================================
    selected_categories = {
        get_resource_demand_category(resource)
        for resource in selected_resources
        if get_resource_demand_category(resource)
    }

    if not selected_categories:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=(
                "The selected resource records do not have a "
                "supported allocation category."
            ),
        )

    # IMPORTANT: preserve the exact selected inventory rows.
    # No category-based expansion is performed here.
    eligible_resources = list(selected_resources)

    eligible_resource_ids = [
        int(resource.id)
        for resource in eligible_resources
    ]

    # ========================================================
    # 6. ACTIVE DEPOTS
    # ========================================================
    depots = (
        db.query(Depot)
        .filter(Depot.is_active == 1)
        .all()
    )

    if not depots:
        return {
            "status": "ok",
            "mode": "preview" if not apply else "apply",
            "zone_id": zone.id,
            "zone_name": zone.name,
            "disaster_id": disaster_id,
            "selected_resource_ids": normalized_ids,
            "selected_categories": sorted(selected_categories),
            "eligible_resource_ids": eligible_resource_ids,
            "allocated_resource_ids": [],
            "allocation_plan": {
                "feasible": False,
                "zone_id": zone.id,
                "zone_name": zone.name,
                "resources": [],
                "warnings": ["No active depots available."],
            },
            "validation": {
                "status": "safe",
                "checks": {
                    "available_inventory": True,
                    "demand_limits": True,
                    "transport_capacity": True,
                    "selected_categories_only": True,
                    "database_inventory_untouched_during_optimization": True,
                    "existing_history_preserved": True,
                },
            },
            "database_allocations": [],
            "message": "No active depots are available.",
        }

    # ========================================================
    # 7. EXISTING ALLOCATION STATE
    # ========================================================
    # Do NOT exclude a resource row merely because it has an older
    # allocation. Its quantity_available already reflects the
    # remaining inventory. What matters for repeat optimization is
    # the remaining demand for this zone/category.
    # ========================================================
    existing_allocations = get_existing_resource_allocations(
        db,
        zone.id,
        eligible_resource_ids,
    )

    existing_allocated_by_category = {}

    resource_lookup = {
        int(resource.id): resource
        for resource in eligible_resources
    }

    for allocation in existing_allocations:
        resource = resource_lookup.get(
            int(allocation.resource_id)
        )
        category = get_resource_demand_category(resource)

        if not category:
            continue

        existing_allocated_by_category[category] = (
            existing_allocated_by_category.get(category, 0)
            + max(0, int(allocation.allocated_quantity or 0))
        )

    existing_allocated_ids = sorted(
        {
            int(allocation.resource_id)
            for allocation in existing_allocations
        }
    )

    # ========================================================
    # 8. AVAILABLE INVENTORY
    # ========================================================
    resources = [
        resource
        for resource in eligible_resources
        if max(0, int(resource.quantity_available or 0)) > 0
    ]

    if not resources:
        return {
            "status": "ok",
            "mode": "preview" if not apply else "apply",
            "zone_id": zone.id,
            "zone_name": zone.name,
            "disaster_id": disaster_id,
            "selected_resource_ids": normalized_ids,
            "selected_categories": sorted(selected_categories),
            "eligible_resource_ids": eligible_resource_ids,
            "allocated_resource_ids": [],
            "skipped_already_allocated_ids": existing_allocated_ids,
            "allocation_plan": {
                "feasible": False,
                "zone_id": zone.id,
                "zone_name": zone.name,
                "resources": [],
                "warnings": [
                    "No available inventory remains for the selected resource type(s)."
                ],
            },
            "validation": {
                "status": "safe",
                "checks": {
                    "available_inventory": True,
                    "demand_limits": True,
                    "transport_capacity": True,
                    "selected_categories_only": True,
                    "database_inventory_untouched_during_optimization": True,
                    "existing_history_preserved": True,
                },
            },
            "database_allocations": [],
            "existing_allocations_by_category": existing_allocated_by_category,
            "message": (
                "The selected resource types have no remaining "
                "available inventory for this zone."
            ),
        }

    # ========================================================
    # 9. AI DEMAND
    # ========================================================
    predicted_demand = get_predicted_demand(db, zone.id)

    demand_keys = {
        "food": "food_needed",
        "water": "water_needed",
        "medical": "medical_needed",
        "shelter": "shelter_needed",
        "transport": "transport_needed",
        "personnel": "personnel_needed",
    }

    # Only selected resource categories participate in the
    # optimization objective. This fixes the previous coverage bug
    # where selecting Medical + Shelter was divided by Food + Water +
    # Medical + Shelter + Transport as well.
    effective_predicted_demand = {}

    for category in sorted(selected_categories):
        demand_key = demand_keys.get(category)

        if not demand_key:
            continue

        raw_demand = max(
            0,
            int(predicted_demand.get(demand_key, 0) or 0),
        )

        already_allocated = existing_allocated_by_category.get(
            category,
            0,
        )

        effective_predicted_demand[demand_key] = max(
            0,
            raw_demand - already_allocated,
        )

    if not effective_predicted_demand:
        return {
            "status": "ok",
            "mode": "preview" if not apply else "apply",
            "zone_id": zone.id,
            "zone_name": zone.name,
            "disaster_id": disaster_id,
            "selected_resource_ids": normalized_ids,
            "selected_categories": sorted(selected_categories),
            "eligible_resource_ids": eligible_resource_ids,
            "allocated_resource_ids": [],
            "allocation_plan": {
                "feasible": True,
                "zone_id": zone.id,
                "zone_name": zone.name,
                "resources": [],
                "warnings": [
                    "No demand is defined for the selected resource type(s)."
                ],
            },
            "validation": {
                "status": "safe",
                "checks": {
                    "available_inventory": True,
                    "demand_limits": True,
                    "transport_capacity": True,
                    "selected_categories_only": True,
                    "database_inventory_untouched_during_optimization": True,
                    "existing_history_preserved": True,
                },
            },
            "database_allocations": [],
            "ai_prediction": predicted_demand,
            "message": (
                "No remaining demand exists for the selected "
                "resource type(s). No new allocation was created."
            ),
        }

    # ========================================================
    # 10. OR-TOOLS OPTIMIZATION
    # ========================================================
    # allocate_single_zone now uses CBC integer programming.
    # It receives ONLY eligible selected-category inventory.
    # ========================================================
    optimized_plans = optimizer.optimize_with_ortools(
        zones=[zone],
        depots=depots,
        resources=resources,
        demands={
            zone.id: effective_predicted_demand,
        },
    )

    if not optimized_plans:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=(
                "OR-Tools could not generate an allocation plan "
                "for the selected resources and demand."
            ),
        )

    result = optimized_plans[0]
    plan = result.to_dict()

    # ========================================================
    # 11. PRE-SAVE VALIDATION
    # ========================================================
    validation_checks = {
        "optimizer": "OR-Tools CBC",
        "available_inventory": True,
        "demand_limits": True,
        "transport_capacity": True,
        "selected_categories_only": True,
        "database_inventory_untouched_during_optimization": True,
        "existing_history_preserved": True,
    }

    resource_lookup = {
        int(resource.id): resource
        for resource in resources
    }

    depot_lookup = {
        int(depot.id): depot
        for depot in depots
    }

    depot_load_used = {}
    selected_category_set = set(selected_categories)

    for item in result.resources:
        resource_id = int(item.resource_id)
        quantity = max(
            0,
            int(item.quantity_dispatched or 0),
        )

        resource = resource_lookup.get(resource_id)

        if resource is None:
            validation_checks["selected_categories_only"] = False
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail=(
                    "Optimization returned an inventory record "
                    "outside the eligible resource set."
                ),
            )

        category = get_resource_demand_category(resource)

        if category not in selected_category_set:
            validation_checks["selected_categories_only"] = False
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail=(
                    f"Optimization returned an unselected resource "
                    f"category: {category or 'unknown'}."
                ),
            )

        available = max(
            0,
            int(resource.quantity_available or 0),
        )

        if quantity > available:
            validation_checks["available_inventory"] = False
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail=(
                    f"Optimization validation failed for "
                    f"{resource.name}: allocated quantity exceeds "
                    f"available inventory."
                ),
            )

        depot_id = int(
            item.depot_id
            or resource.depot_id
            or 0
        )

        depot_load_used[depot_id] = (
            depot_load_used.get(depot_id, 0)
            + quantity
        )

    for depot_id, used_quantity in depot_load_used.items():
        depot = depot_lookup.get(depot_id)

        if depot is None:
            continue

        capacity = max(
            0,
            int(getattr(depot, "capacity_units", 0) or 0),
        )

        if capacity > 0 and used_quantity > capacity:
            validation_checks["transport_capacity"] = False
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail=(
                    f"Optimization validation failed for "
                    f"{depot.name}: transport/load capacity "
                    f"would be exceeded."
                ),
            )

    required_demand = {
        str(key): max(0, int(value or 0))
        for key, value in (plan.get("required_demand") or {}).items()
    }

    allocated_demand = {
        str(key): max(0, int(value or 0))
        for key, value in (plan.get("allocated_demand") or {}).items()
    }

    for category, allocated_quantity in allocated_demand.items():
        demand_limit = required_demand.get(category, 0)

        if demand_limit > 0 and allocated_quantity > demand_limit:
            validation_checks["demand_limits"] = False
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail=(
                    f"Optimization validation failed for {category}: "
                    "allocated demand exceeds remaining zone demand."
                ),
            )

    # ========================================================
    # 12. PREVIEW MODE
    # ========================================================
    # Preview never changes Resources, Zones, or Allocation History.
    # Existing frontend behaviour remains unchanged because apply=True
    # is the default.
    # ========================================================
    if not apply:
        return {
            "status": "ok",
            "mode": "preview",
            "zone_id": zone.id,
            "zone_name": zone.name,
            "disaster_id": disaster_id,
            "selected_resource_ids": normalized_ids,
            "selected_categories": sorted(selected_categories),
            "eligible_resource_ids": eligible_resource_ids,
            "allocated_resource_ids": [
                int(item.resource_id)
                for item in result.resources
                if int(item.quantity_dispatched or 0) > 0
            ],
            "skipped_already_allocated_ids": existing_allocated_ids,
            "allocation_plan": plan,
            "validation": {
                "status": "safe",
                "checks": validation_checks,
            },
            "database_allocations": [],
            "ai_prediction": predicted_demand,
            "effective_demand": effective_predicted_demand,
            "existing_allocations_by_category": (
                existing_allocated_by_category
            ),
            "message": (
                "Optimization preview generated successfully. "
                "No inventory or allocation history was changed."
            ),
        }

    # ========================================================
    # 13. APPLY PLAN ATOMICALLY
    # ========================================================
    allocation_records = []
    allocated_resource_ids = set()

    remaining_demand_by_category = {
        category: max(
            0,
            int(effective_predicted_demand.get(
                demand_keys[category],
                0,
            ) or 0),
        )
        for category in selected_categories
        if category in demand_keys
    }

    try:
        for item in result.resources:
            try:
                item_resource_id = int(item.resource_id)
            except (TypeError, ValueError):
                continue

            if item_resource_id in allocated_resource_ids:
                continue

            resource = (
                db.query(Resource)
                .filter(Resource.id == item_resource_id)
                .with_for_update()
                .first()
            )

            if not resource:
                raise HTTPException(
                    status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                    detail=(
                        f"Resource {item_resource_id} no longer exists."
                    ),
                )

            category = get_resource_demand_category(resource)

            if category not in selected_category_set:
                raise HTTPException(
                    status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                    detail=(
                        f"Resource {resource.name} is outside the "
                        "selected resource categories."
                    ),
                )

            requested_quantity = max(
                0,
                int(item.quantity_dispatched or 0),
            )

            remaining_category_demand = (
                remaining_demand_by_category.get(category, 0)
            )

            quantity = min(
                requested_quantity,
                remaining_category_demand,
                max(
                    0,
                    int(resource.quantity_available or 0),
                ),
            )

            if quantity <= 0:
                continue

            # The solver already checked this. This second check is
            # against the live row after the row lock, preventing a
            # concurrent request from over-consuming inventory.
            available = max(
                0,
                int(resource.quantity_available or 0),
            )

            if quantity > available:
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail=(
                        f"Inventory changed while applying the plan "
                        f"for {resource.name}. Please optimize again."
                    ),
                )

            # Final live-demand guard. This is evaluated against the
            # remaining category demand after earlier rows in this same
            # transaction have been applied.
            if quantity > remaining_category_demand:
                raise HTTPException(
                    status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                    detail=(
                        f"Final demand validation failed for {category}."
                    ),
                )

            resource.quantity_available = available - quantity
            resource.quantity_deployed = (
                int(resource.quantity_deployed or 0)
                + quantity
            )

            if hasattr(resource, "quantity"):
                resource.quantity = resource.quantity_available

            if resource.quantity_available <= 0:
                resource.status = "Depleted"
            elif hasattr(resource, "critical_threshold"):
                total = float(
                    getattr(resource, "quantity_total", 0) or 0
                )
                threshold = float(
                    getattr(resource, "critical_threshold", 0) or 0
                )

                if (
                    total > 0
                    and resource.quantity_available <= total * threshold
                ):
                    resource.status = "Critical"
                else:
                    resource.status = "Available"
            else:
                resource.status = "Available"

            allocation = Allocation(
                disaster_id=disaster_id,
                zone_id=zone.id,
                resource_id=resource.id,
                allocated_quantity=quantity,
                status="Allocated",
            )

            db.add(allocation)

            allocated_resource_ids.add(resource.id)

            remaining_demand_by_category[category] = max(
                0,
                remaining_category_demand - quantity,
            )

            allocation_records.append(
                {
                    "resource_id": resource.id,
                    "resource_name": resource.name,
                    "quantity": quantity,
                    "category": category,
                    "depot_id": item.depot_id or resource.depot_id,
                    "depot_name": (
                        item.depot_name
                        or (
                            depot_lookup.get(
                                int(resource.depot_id)
                            ).name
                            if resource.depot_id
                            and depot_lookup.get(int(resource.depot_id))
                            else None
                        )
                    ),
                }
            )

        if not allocation_records:
            db.rollback()

            return {
                "status": "ok",
                "mode": "apply",
                "zone_id": zone.id,
                "zone_name": zone.name,
                "disaster_id": disaster_id,
                "selected_resource_ids": normalized_ids,
                "selected_categories": sorted(selected_categories),
                "eligible_resource_ids": eligible_resource_ids,
                "allocated_resource_ids": [],
                "skipped_already_allocated_ids": existing_allocated_ids,
                "allocation_plan": plan,
                "validation": {
                    "status": "safe",
                    "checks": validation_checks,
                },
                "database_allocations": [],
                "ai_prediction": predicted_demand,
                "effective_demand": effective_predicted_demand,
                "existing_allocations_by_category": (
                    existing_allocated_by_category
                ),
                "message": (
                    "No new allocation was required. Existing allocation "
                    "history and inventory were left unchanged."
                ),
            }

        db.commit()

    except HTTPException:
        db.rollback()
        raise

    except Exception:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=(
                "Failed to apply allocation. "
                "The database transaction was rolled back."
            ),
        )

    # ========================================================
    # 14. FINAL RESPONSE
    # ========================================================
    for resource in resources:
        try:
            db.refresh(resource)
        except Exception:
            pass

    return {
        "status": "ok",
        "mode": "apply",
        "zone_id": zone.id,
        "zone_name": zone.name,
        "disaster_id": disaster_id,
        "selected_resource_ids": normalized_ids,
        "selected_categories": sorted(selected_categories),
        "eligible_resource_ids": eligible_resource_ids,
        "allocated_resource_ids": list(allocated_resource_ids),
        "skipped_already_allocated_ids": existing_allocated_ids,
        "allocation_plan": plan,
        "validation": {
            "status": "safe",
            "checks": validation_checks,
        },
        "database_allocations": allocation_records,
        "ai_prediction": predicted_demand,
        "effective_demand": effective_predicted_demand,
        "demand_source": "Milestone 2 ResourceDemand",
        "optimization_algorithm": "OR-Tools CBC Linear Programming",
        "existing_allocations_by_category": (
            existing_allocated_by_category
        ),
        "message": (
            f"{len(allocation_records)} allocation record(s) "
            "created successfully."
            if allocation_records
            else (
                "No new allocation was created. "
                "The selected resource types have no eligible "
                "remaining inventory or remaining demand."
            )
        ),
    }


# ============================================================
# GET ALLOCATION HISTORY
# ============================================================

@router.get(
    "/history",
    summary="Get allocation history",
    description=(
        "Retrieve all resource allocation records "
        "from the database."
    ),
)
def get_allocation_history(
    db: Session = Depends(get_db),
):
    """
    Return allocation history with the exact zone stored on
    each Allocation record.

    IMPORTANT:
    Do not derive the zone from Disaster.source_event_id.
    Multiple zones can reference the same disaster, and using
    source_event_id can therefore display the wrong zone.
    """
    allocations = (
        db.query(Allocation)
        .order_by(
            Allocation.id.desc()
        )
        .all()
    )

    result = []

    for allocation in allocations:

        resource = (
            db.query(Resource)
            .filter(
                Resource.id
                == allocation.resource_id
            )
            .first()
        )

        # --------------------------------------------------------
        # SOURCE DEPOT:
        # Every confirmed allocation must expose the depot that
        # owns the allocated Resource. The Allocation table stores
        # resource_id, while Resource stores depot_id.
        # --------------------------------------------------------
        depot = None

        if resource is not None and getattr(resource, "depot_id", None) is not None:
            depot = (
                db.query(Depot)
                .filter(
                    Depot.id == resource.depot_id
                )
                .first()
            )

        disaster = None

        if allocation.disaster_id:
            disaster = (
                db.query(Disaster)
                .filter(
                    Disaster.id
                    == allocation.disaster_id
                )
                .first()
            )

        # --------------------------------------------------------
        # PRIMARY SOURCE:
        # Read the exact zone stored on the allocation.
        # --------------------------------------------------------
        zone = None

        allocation_zone_id = getattr(
            allocation,
            "zone_id",
            None,
        )

        if allocation_zone_id is not None:
            zone = (
                db.query(DisasterZone)
                .filter(
                    DisasterZone.id
                    == allocation_zone_id
                )
                .first()
            )

        # --------------------------------------------------------
        # BACKWARD COMPATIBILITY:
        # Old allocation rows may not have zone_id populated.
        # Only those old rows use the legacy lookup.
        # --------------------------------------------------------
        if (
            zone is None
            and disaster is not None
        ):
            zone = (
                db.query(DisasterZone)
                .filter(
                    DisasterZone.source_event_id
                    == str(disaster.id)
                )
                .order_by(
                    DisasterZone.id.asc()
                )
                .first()
            )

        result.append(
            {
                "id": allocation.id,

                "disaster_id": (
                    allocation.disaster_id
                ),

                "zone_id": (
                    zone.id
                    if zone
                    else allocation_zone_id
                ),

                "zone_name": (
                    zone.name
                    if zone
                    else None
                ),

                "disaster_name": (
                    disaster.disaster_type
                    if disaster
                    else None
                ),

                "disaster_type": (
                    disaster.disaster_type
                    if disaster
                    else None
                ),

                "resource_id": (
                    allocation.resource_id
                ),

                "depot_id": (
                    depot.id
                    if depot
                    else (
                        getattr(resource, "depot_id", None)
                        if resource
                        else None
                    )
                ),

                "depot_name": (
                    depot.name
                    if depot
                    else None
                ),

                "resource_name": (
                    resource.name
                    if resource
                    else None
                ),

                "category": (
                    resource.category
                    if resource
                    else None
                ),

                "allocated_quantity": (
                    allocation.allocated_quantity
                ),

                "quantity": (
                    allocation.allocated_quantity
                ),

                "unit": (
                    resource.unit
                    if resource
                    else None
                ),

                "status": (
                    allocation.status
                ),

                "allocated_at": (
                    allocation.allocated_at
                ),
            }
        )

    return result


# ============================================================
# DELETE ALLOCATION
# ============================================================

@router.delete(
    "/history/{allocation_id}",
    summary="Delete allocation",
    description=(
        "Delete an allocation and restore "
        "its resource inventory."
    ),
)
def delete_allocation_history(
    allocation_id: int,
    db: Session = Depends(get_db),
):

    allocation = (
        db.query(Allocation)
        .filter(
            Allocation.id
            == allocation_id
        )
        .first()
    )

    if not allocation:

        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Allocation not found",
        )

    resource = (
        db.query(Resource)
        .filter(
            Resource.id
            == allocation.resource_id
        )
        .first()
    )

    quantity = int(
        allocation.allocated_quantity
        or 0
    )

    # ========================================================
    # RESTORE INVENTORY
    # ========================================================

    if resource:

        resource.quantity_available = (
            int(
                resource.quantity_available
                or 0
            )
            + quantity
        )

        resource.quantity_deployed = max(
            0,
            int(
                resource.quantity_deployed
                or 0
            )
            - quantity,
        )

        if hasattr(
            resource,
            "quantity",
        ):
            resource.quantity = (
                resource.quantity_available
            )

        if hasattr(
            resource,
            "quantity_total",
        ):

            total = float(
                resource.quantity_total
                or 0
            )

            if (
                total > 0
                and resource.quantity_available
                <= total
                * float(
                    getattr(
                        resource,
                        "critical_threshold",
                        0,
                    )
                    or 0
                )
            ):

                resource.status = "Critical"

            else:

                resource.status = "Available"

        else:

            resource.status = "Available"

    # ========================================================
    # DELETE
    # ========================================================

    db.delete(
        allocation
    )

    try:

        db.commit()

    except Exception:

        db.rollback()

        raise HTTPException(
            status_code=(
                status.HTTP_500_INTERNAL_SERVER_ERROR
            ),
            detail=(
                "Failed to delete allocation."
            ),
        )

    return {
        "status": "success",
        "message": (
            "Allocation deleted and "
            "resource inventory restored."
        ),
        "allocation_id": allocation_id,
        "restored_quantity": quantity,
    }


# ============================================================
# NEAREST DEPOT
# ============================================================

@router.get(
    "/nearest-depot",
    summary="Find nearest depot",
)
def nearest_depot(
    zone_id: int,
    db: Session = Depends(get_db),
):

    zone = (
        db.query(DisasterZone)
        .filter(
            DisasterZone.id
            == zone_id
        )
        .first()
    )

    if not zone:

        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Zone not found",
        )

    depots = (
        db.query(Depot)
        .filter(
            Depot.is_active == 1
        )
        .all()
    )

    if not depots:

        return {
            "zone_id": zone.id,
            "zone_name": zone.name,
            "nearest": None,
            "all_depots_sorted": [],
        }

    sorted_depots = []

    for depot in depots:

        distance = haversine_km(
            zone.latitude,
            zone.longitude,
            depot.latitude,
            depot.longitude,
        )

        sorted_depots.append(
            {
                "id": depot.id,
                "name": depot.name,
                "distance_km": round(
                    distance,
                    2,
                ),
                "estimated_hours": round(
                    distance / 60.0,
                    2,
                ),
            }
        )

    sorted_depots.sort(
        key=lambda item:
        item["distance_km"]
    )

    return {
        "zone_id": zone.id,
        "zone_name": zone.name,
        "nearest": (
            sorted_depots[0]
            if sorted_depots
            else None
        ),
        "all_depots_sorted":
            sorted_depots,
    }