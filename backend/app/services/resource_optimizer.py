import math
from typing import List, Dict, Any, Optional
from dataclasses import dataclass, field
from ortools.linear_solver import pywraplp

from app.services.osm_service import get_road_route

def haversine_km(
    lat1: float,
    lon1: float,
    lat2: float,
    lon2: float,
) -> float:
    radius = 6371.0

    phi1 = math.radians(lat1)
    phi2 = math.radians(lat2)

    dphi = math.radians(lat2 - lat1)
    dlambda = math.radians(lon2 - lon1)

    a = (
        math.sin(dphi / 2) ** 2
        + math.cos(phi1)
        * math.cos(phi2)
        * math.sin(dlambda / 2) ** 2
    )

    return radius * 2 * math.atan2(
        math.sqrt(a),
        math.sqrt(1 - a),
    )


@dataclass
class AllocationItem:
    resource_id: int
    resource_name: str
    category: str
    quantity_dispatched: int
    unit: str
    depot_id: Optional[int] = None
    depot_name: Optional[str] = None

    def to_dict(self) -> Dict[str, Any]:
        return {
            "resource_id": self.resource_id,
            "resource_name": self.resource_name,
            "category": self.category,
            "quantity_dispatched": self.quantity_dispatched,
            "unit": self.unit,
            "depot_id": self.depot_id,
            "depot_name": self.depot_name,
        }


@dataclass
class AllocationPlan:
    zone_id: int
    zone_name: str
    severity: str
    severity_score: float
    depot_id: int
    depot_name: str
    distance_km: float
    estimated_hours: float
    priority: str
    resources: List[AllocationItem] = field(default_factory=list)
    warnings: List[str] = field(default_factory=list)
    feasible: bool = False
    demand_source: str = "static_rule"
    required_demand: Dict[str, int] = field(default_factory=dict)
    allocated_demand: Dict[str, int] = field(default_factory=dict)
    unmet_demand: Dict[str, int] = field(default_factory=dict)
    fulfillment_percent: float = 0.0
    depots_used: List[Dict[str, Any]] = field(default_factory=list)

    def to_dict(self) -> Dict[str, Any]:
        return {
            "zone_id": self.zone_id,
            "zone_name": self.zone_name,
            "severity": self.severity,
            "severity_score": self.severity_score,
            "depot_id": self.depot_id,
            "depot_name": self.depot_name,
            "distance_km": round(self.distance_km, 2),
            "estimated_hours": round(self.estimated_hours, 2),
            "priority": self.priority,
            "feasible": self.feasible,
            "demand_source": self.demand_source,
            "required_demand": self.required_demand,
            "allocated_demand": self.allocated_demand,
            "unmet_demand": self.unmet_demand,
            "fulfillment_percent": round(
                self.fulfillment_percent,
                2,
            ),
            "resources": [
                resource.to_dict()
                for resource in self.resources
            ],
            "depots_used": self.depots_used,
            "warnings": self.warnings,
        }


DEMAND_PER_1K = {
    "critical": {
        "food": 3000,
        "water": 5000,
        "medical": 150,
        "shelter": 600,
        "transport": 5,
        "personnel": 12,
    },
    "high": {
        "food": 2000,
        "water": 3500,
        "medical": 100,
        "shelter": 400,
        "transport": 3,
        "personnel": 10,
    },
    "medium": {
        "food": 1200,
        "water": 2000,
        "medical": 60,
        "shelter": 250,
        "transport": 2,
        "personnel": 8,
    },
    "low": {
        "food": 600,
        "water": 1000,
        "medical": 30,
        "shelter": 100,
        "transport": 1,
        "personnel": 5,
    },
}


AVG_TRUCK_SPEED_KPH = 60.0


CATEGORY_ALIASES = {
    "food": {
        "food",
        "food packets",
        "food packet",
    },
    "water": {
        "water",
        "water bottles",
        "drinking water",
    },
    "medical": {
        "medical",
        "medical kit",
        "medical kits",
        "medicine",
        "medicines",
        "health",
        "ors",
    },
    "shelter": {
        "shelter",
        "blanket",
        "blankets",
        "emergency blanket",
        "emergency blankets",
    },
    "transport": {
        "transport",
        "transportation",
        "vehicle",
        "vehicles",
        "ambulance",
        "ambulances",
        "rescue ambulance",
        "rescue ambulances",
        "rescue vehicle",
        "rescue vehicles",
        "emergency vehicle",
        "emergency vehicles",
        "medical vehicle",
        "medical vehicles",
    },
    "personnel": {
        "personnel",
        "response personnel",
        "response team",
        "rescue personnel",
        "staff",
        "worker",
        "workers",
        "volunteer",
        "volunteers",
    },
}


class ResourceOptimizer:

    def _normalize_category(self, value: Any) -> str:
        if value is None:
            return ""

        normalized = " ".join(
            str(value)
            .strip()
            .lower()
            .replace("_", " ")
            .replace("-", " ")
            .split()
        )

        for canonical_category, aliases in CATEGORY_ALIASES.items():
            normalized_aliases = {
                " ".join(
                    str(alias)
                    .strip()
                    .lower()
                    .replace("_", " ")
                    .replace("-", " ")
                    .split()
                )
                for alias in aliases
            }

            if normalized == canonical_category:
                return canonical_category

            if normalized in normalized_aliases:
                return canonical_category

        return normalized

    def _resource_category(self, resource) -> str:
        """
        Resolve every legacy Resource row to one canonical category.

        Priority is intentional:
        1. Ambulance / vehicle signals => transport
        2. Personnel signals => personnel
        3. Food / water / shelter / medical
        4. Existing normalized category/type as fallback

        This prevents legacy rows such as:
            category="Medical", name="Ambulance"
        from leaking into the medical allocation pool.
        """
        if resource is None:
            return ""

        name = self._normalize_category(
            getattr(resource, "name", None)
        )
        resource_type = self._normalize_category(
            getattr(resource, "resource_type", None)
        )
        category = self._normalize_category(
            getattr(resource, "category", None)
        )

        transport_terms = (
            "ambulance",
            "vehicle",
            "transport",
            "rescue vehicle",
            "emergency vehicle",
        )

        if any(term in name for term in transport_terms):
            return "transport"

        if any(term in resource_type for term in transport_terms):
            return "transport"

        if resource_type in CATEGORY_ALIASES["transport"]:
            return "transport"

        if any(term in category for term in transport_terms):
            return "transport"

        if category in CATEGORY_ALIASES["transport"]:
            return "transport"

        personnel_terms = (
            "personnel",
            "response team",
            "rescue personnel",
            "staff",
            "worker",
            "volunteer",
        )

        if any(term in name for term in personnel_terms):
            return "personnel"

        if any(term in resource_type for term in personnel_terms):
            return "personnel"

        if category in CATEGORY_ALIASES["personnel"]:
            return "personnel"

        if any(term in category for term in personnel_terms):
            return "personnel"

        for canonical_category, aliases in CATEGORY_ALIASES.items():
            if canonical_category in {
                "transport",
                "personnel",
            }:
                continue

            if name in aliases or resource_type in aliases:
                return canonical_category

            if category in aliases:
                return canonical_category

        if category:
            return category

        if resource_type:
            return resource_type

        return name

    def _matches_category(
        self,
        resource_category: str,
        required_category: str,
    ) -> bool:
        normalized_resource = self._normalize_category(
            resource_category
        )
        normalized_required = self._normalize_category(
            required_category
        )

        return normalized_resource == normalized_required

    def _canonicalize_prediction(
        self,
        predicted_demand: Optional[Dict[str, float]],
    ) -> Dict[str, int]:
        """
        Convert every supported AI-demand key into the optimizer's
        canonical categories.

        The frontend/API may expose names such as food_packets,
        medical_kits, rescue_vehicles, or response_personnel while
        the optimizer works only with food, medical, transport, etc.
        """
        source = predicted_demand or {}

        key_map = {
            "food": "food",
            "food needed": "food",
            "food packets": "food",
            "water": "water",
            "water needed": "water",
            "water liters": "water",
            "water bottles": "water",
            "medical": "medical",
            "medical needed": "medical",
            "medical kits": "medical",
            "medicine": "medical",
            "medicines": "medical",
            "shelter": "shelter",
            "shelter needed": "shelter",
            "shelter capacity": "shelter",
            "emergency blankets": "shelter",
            "transport": "transport",
            "transport needed": "transport",
            "rescue vehicles": "transport",
            "rescue vehicle": "transport",
            "ambulance": "transport",
            "ambulances": "transport",
            "personnel": "personnel",
            "personnel needed": "personnel",
            "response personnel": "personnel",
            "response team": "personnel",
            "rescue personnel": "personnel",
        }

        result = {
            "food": 0,
            "water": 0,
            "medical": 0,
            "shelter": 0,
            "transport": 0,
            "personnel": 0,
        }

        for key, value in source.items():
            normalized_key = self._normalize_category(key)
            canonical_key = key_map.get(normalized_key)

            if canonical_key is None:
                continue

            try:
                quantity = max(0, int(float(value or 0)))
            except (TypeError, ValueError):
                quantity = 0

            result[canonical_key] += quantity

        return result

    def _calculate_required_demand(
        self,
        zone,
        predicted_demand: Optional[Dict[str, float]],
    ):
        population = max(
            int(getattr(zone, "population_affected", 0) or 0),
            100,
        )

        severity = (
            str(getattr(zone, "severity", "medium") or "medium")
            .lower()
        )

        canonical_prediction = self._canonicalize_prediction(
            predicted_demand
        )

        if any(canonical_prediction.values()):
            required = canonical_prediction.copy()

            # AI prediction provides the primary food/water/medical/shelter
            # values. Transport/personnel are retained when supplied; if
            # either is absent, use the deterministic severity fallback.
            if required["transport"] <= 0:
                transport_per_1k = DEMAND_PER_1K.get(
                    severity,
                    DEMAND_PER_1K["medium"],
                )["transport"]

                required["transport"] = max(
                    0,
                    int(
                        transport_per_1k
                        * population
                        / 1000
                    ),
                )

            if required["personnel"] <= 0:
                personnel_per_1k = DEMAND_PER_1K.get(
                    severity,
                    DEMAND_PER_1K["medium"],
                )["personnel"]

                required["personnel"] = max(
                    0,
                    int(
                        personnel_per_1k
                        * population
                        / 1000
                    ),
                )

            return required, "ai_prediction"

        demand_per_1k = DEMAND_PER_1K.get(
            severity,
            DEMAND_PER_1K["medium"],
        )

        required = {
            category: max(
                0,
                int(
                    quantity
                    * population
                    / 1000
                ),
            )
            for category, quantity in demand_per_1k.items()
        }

        return required, "static_rule"

    def _prepare_depots(
        self,
        zone,
        depots,
    ):
        result = []

        for depot in depots:
            distance = haversine_km(
                zone.latitude,
                zone.longitude,
                depot.latitude,
                depot.longitude,
            )

            result.append(
                {
                    "depot": depot,
                    "distance_km": distance,
                    "estimated_hours": (
                        distance
                        / AVG_TRUCK_SPEED_KPH
                    ),
                }
            )

        result.sort(
            key=lambda item: item["distance_km"]
        )

        return result

    def allocate_single_zone(
        self,
        zone,
        depots: list,
        resources: list,
        predicted_demand: Optional[Dict[str, float]] = None,
        inventory: Optional[Dict[int, int]] = None,
    ) -> AllocationPlan:
        """
        Solve one zone with OR-Tools CBC integer programming.

        Constraints:
        - every resource variable is bounded by current inventory
        - each resource record cannot be dispatched twice
        - each demand category cannot exceed remaining demand
        - each active depot cannot exceed capacity_units when a
          positive capacity is configured
        - only categories represented by the supplied resource list
          participate in the objective

        The function never mutates ORM Resource objects. It works on
        a local inventory dictionary, so database changes happen only
        in the router's explicit apply step.
        """
        if not depots:
            return AllocationPlan(
                zone_id=zone.id,
                zone_name=zone.name,
                severity=getattr(zone, "severity", None) or "medium",
                severity_score=float(
                    getattr(zone, "severity_score", 0) or 0
                ),
                depot_id=-1,
                depot_name="N/A",
                distance_km=0,
                estimated_hours=0,
                priority=(
                    getattr(zone, "severity", None) or "medium"
                ).lower(),
                feasible=False,
                demand_source="ai_prediction" if predicted_demand else "static_rule",
                warnings=["No active depots available."],
            )

        required_all, demand_source = self._calculate_required_demand(
            zone,
            predicted_demand,
        )

        # Only selected/eligible resource categories contribute to
        # this single-zone optimization. This is what makes coverage
        # represent the resources the operator actually selected.
        eligible_categories = {
            self._resource_category(resource)
            for resource in resources
            if self._resource_category(resource)
        }

        required = {
            category: max(
                0,
                int(quantity or 0),
            )
            for category, quantity in required_all.items()
            if category in eligible_categories
            and int(quantity or 0) > 0
        }

        if not required:
            fallback_depot = min(
                depots,
                key=lambda depot: haversine_km(
                    depot.latitude,
                    depot.longitude,
                    zone.latitude,
                    zone.longitude,
                ),
            )
            distance = haversine_km(
                fallback_depot.latitude,
                fallback_depot.longitude,
                zone.latitude,
                zone.longitude,
            )

            return AllocationPlan(
                zone_id=zone.id,
                zone_name=zone.name,
                severity=getattr(zone, "severity", None) or "medium",
                severity_score=float(
                    getattr(zone, "severity_score", 0) or 0
                ),
                depot_id=fallback_depot.id,
                depot_name=fallback_depot.name,
                distance_km=round(distance, 2),
                estimated_hours=round(
                    distance / AVG_TRUCK_SPEED_KPH,
                    2,
                ),
                priority=(
                    getattr(zone, "severity", None) or "medium"
                ).lower(),
                resources=[],
                warnings=[
                    "No remaining demand exists for the selected resource type(s)."
                ],
                feasible=True,
                demand_source=demand_source,
                required_demand={},
                allocated_demand={},
                unmet_demand={},
                fulfillment_percent=100.0,
                depots_used=[],
            )

        if inventory is None:
            inventory = {
                int(resource.id): max(
                    0,
                    int(
                        getattr(
                            resource,
                            "quantity_available",
                            0,
                        )
                        or 0
                    ),
                )
                for resource in resources
            }
        else:
            # Copy caller state so the optimizer can never mutate the
            # caller's dictionary as a side effect.
            inventory = {
                int(resource_id): max(0, int(quantity or 0))
                for resource_id, quantity in inventory.items()
            }

        active_depots = [
            depot
            for depot in depots
            if getattr(depot, "is_active", 1) == 1
        ]

        available_resources = [
            resource
            for resource in resources
            if getattr(resource, "depot_id", None) is not None
            and inventory.get(int(resource.id), 0) > 0
            and self._resource_category(resource) in required
        ]

        if not active_depots or not available_resources:
            nearest = min(
                active_depots or depots,
                key=lambda depot: haversine_km(
                    depot.latitude,
                    depot.longitude,
                    zone.latitude,
                    zone.longitude,
                ),
            )

            distance = haversine_km(
                nearest.latitude,
                nearest.longitude,
                zone.latitude,
                zone.longitude,
            )

            return AllocationPlan(
                zone_id=zone.id,
                zone_name=zone.name,
                severity=getattr(zone, "severity", None) or "medium",
                severity_score=float(
                    getattr(zone, "severity_score", 0) or 0
                ),
                depot_id=nearest.id,
                depot_name=nearest.name,
                distance_km=round(distance, 2),
                estimated_hours=round(
                    distance / AVG_TRUCK_SPEED_KPH,
                    2,
                ),
                priority=(
                    getattr(zone, "severity", None) or "medium"
                ).lower(),
                resources=[],
                warnings=[
                    "No matching resources with available inventory were found."
                ],
                feasible=False,
                demand_source=demand_source,
                required_demand=required,
                allocated_demand={
                    category: 0
                    for category in required
                },
                unmet_demand=required.copy(),
                fulfillment_percent=0.0,
                depots_used=[],
            )

        solver = pywraplp.Solver.CreateSolver("CBC")

        if solver is None:
            raise RuntimeError("OR-Tools CBC solver is unavailable")

        depot_map = {
            int(depot.id): depot
            for depot in active_depots
        }

        resource_map = {
            int(resource.id): resource
            for resource in available_resources
        }

        # x(resource, category) = quantity dispatched from that
        # resource record to this zone.
        variables = {}

        for resource in available_resources:
            resource_id = int(resource.id)
            depot = depot_map.get(int(resource.depot_id))

            if depot is None:
                continue

            category = self._resource_category(resource)
            demand = required.get(category, 0)
            available = inventory.get(resource_id, 0)

            if demand <= 0 or available <= 0:
                continue

            variables[(resource_id, category)] = solver.IntVar(
                0,
                min(available, demand),
                f"x_{resource_id}_{category}",
            )

        if not variables:
            return AllocationPlan(
                zone_id=zone.id,
                zone_name=zone.name,
                severity=getattr(zone, "severity", None) or "medium",
                severity_score=float(
                    getattr(zone, "severity_score", 0) or 0
                ),
                depot_id=active_depots[0].id,
                depot_name=active_depots[0].name,
                distance_km=round(
                    haversine_km(
                        active_depots[0].latitude,
                        active_depots[0].longitude,
                        zone.latitude,
                        zone.longitude,
                    ),
                    2,
                ),
                estimated_hours=round(
                    haversine_km(
                        active_depots[0].latitude,
                        active_depots[0].longitude,
                        zone.latitude,
                        zone.longitude,
                    )
                    / AVG_TRUCK_SPEED_KPH,
                    2,
                ),
                priority=(
                    getattr(zone, "severity", None) or "medium"
                ).lower(),
                resources=[],
                warnings=[
                    "No feasible decision variables were created."
                ],
                feasible=False,
                demand_source=demand_source,
                required_demand=required,
                allocated_demand={
                    category: 0
                    for category in required
                },
                unmet_demand=required.copy(),
                fulfillment_percent=0.0,
                depots_used=[],
            )

        # --------------------------------------------------------
        # RESOURCE CAPACITY
        # --------------------------------------------------------
        for resource_id, resource in resource_map.items():
            resource_variables = [
                variable
                for (
                    variable_resource_id,
                    variable_category,
                ), variable in variables.items()
                if variable_resource_id == resource_id
            ]

            if resource_variables:
                solver.Add(
                    solver.Sum(resource_variables)
                    <= inventory.get(resource_id, 0)
                )

        # --------------------------------------------------------
        # DEPOT / TRANSPORT LOAD CAPACITY
        # --------------------------------------------------------
        for depot in active_depots:
            depot_variables = [
                variable
                for (
                    resource_id,
                    category,
                ), variable in variables.items()
                if resource_map[resource_id].depot_id == depot.id
            ]

            capacity = max(
                0,
                int(
                    getattr(depot, "capacity_units", 0) or 0
                ),
            )

            if depot_variables and capacity > 0:
                solver.Add(
                    solver.Sum(depot_variables)
                    <= capacity
                )

        # --------------------------------------------------------
        # CATEGORY DEMAND
        # --------------------------------------------------------
        for category, demand in required.items():
            category_variables = [
                variable
                for (
                    resource_id,
                    variable_category,
                ), variable in variables.items()
                if variable_category == category
            ]

            if category_variables:
                solver.Add(
                    solver.Sum(category_variables)
                    <= demand
                )

        # --------------------------------------------------------
        # OBJECTIVE
        # --------------------------------------------------------
        # Maximize weighted percentage coverage first. Severity is
        # included so this remains compatible with the multi-zone
        # optimization policy. Distance is only a tie-breaker.
        severity_weights = {
            "critical": 4.0,
            "high": 3.0,
            "medium": 2.0,
            "low": 1.0,
        }

        severity = (
            getattr(zone, "severity", None) or "medium"
        ).lower()

        priority_weight = severity_weights.get(
            severity,
            1.0,
        )

        objective = solver.Objective()

        for (
            resource_id,
            category,
        ), variable in variables.items():
            resource = resource_map[resource_id]
            depot = depot_map[int(resource.depot_id)]

            distance = haversine_km(
                depot.latitude,
                depot.longitude,
                zone.latitude,
                zone.longitude,
            )

            demand = required.get(category, 0)

            coverage_weight = (
                priority_weight / demand
                if demand > 0
                else 0.0
            )

            # Small distance preference after coverage.
            distance_bonus = max(
                0.0,
                0.000001
                - min(distance, 1000.0) * 0.0000000005,
            )

            objective.SetCoefficient(
                variable,
                coverage_weight + distance_bonus,
            )

        objective.SetMaximization()

        result_status = solver.Solve()

        if result_status not in (
            pywraplp.Solver.OPTIMAL,
            pywraplp.Solver.FEASIBLE,
        ):
            nearest = min(
                active_depots,
                key=lambda depot: haversine_km(
                    depot.latitude,
                    depot.longitude,
                    zone.latitude,
                    zone.longitude,
                ),
            )

            distance = haversine_km(
                nearest.latitude,
                nearest.longitude,
                zone.latitude,
                zone.longitude,
            )

            return AllocationPlan(
                zone_id=zone.id,
                zone_name=zone.name,
                severity=severity,
                severity_score=float(
                    getattr(zone, "severity_score", 0) or 0
                ),
                depot_id=nearest.id,
                depot_name=nearest.name,
                distance_km=round(distance, 2),
                estimated_hours=round(
                    distance / AVG_TRUCK_SPEED_KPH,
                    2,
                ),
                priority=severity,
                resources=[],
                warnings=[
                    "OR-Tools CBC could not produce an allocation plan."
                ],
                feasible=False,
                demand_source=demand_source,
                required_demand=required,
                allocated_demand={
                    category: 0
                    for category in required
                },
                unmet_demand=required.copy(),
                fulfillment_percent=0.0,
                depots_used=[],
            )

        # --------------------------------------------------------
        # BUILD SOLUTION
        # --------------------------------------------------------
        allocation_items = []
        allocated_demand = {
            category: 0
            for category in required
        }
        depots_used_map = {}

        for (
            resource_id,
            category,
        ), variable in variables.items():
            quantity = int(round(variable.solution_value()))

            if quantity <= 0:
                continue

            resource = resource_map[resource_id]
            depot = depot_map[int(resource.depot_id)]

            allocation_items.append(
                AllocationItem(
                    resource_id=resource.id,
                    resource_name=resource.name,
                    category=category,
                    quantity_dispatched=quantity,
                    unit=resource.unit,
                    depot_id=depot.id,
                    depot_name=depot.name,
                )
            )

            allocated_demand[category] += quantity

            distance = haversine_km(
                depot.latitude,
                depot.longitude,
                zone.latitude,
                zone.longitude,
            )

            if depot.id not in depots_used_map:
                depots_used_map[depot.id] = {
                    "depot_id": depot.id,
                    "depot_name": depot.name,
                    "distance_km": round(distance, 2),
                    "estimated_hours": round(
                        distance / AVG_TRUCK_SPEED_KPH,
                        2,
                    ),
                    "resources": [],
                }

            depots_used_map[depot.id]["resources"].append(
                {
                    "resource_id": resource.id,
                    "resource_name": resource.name,
                    "category": category,
                    "quantity": quantity,
                    "unit": resource.unit,
                }
            )

        unmet_demand = {
            category: max(
                0,
                demand - allocated_demand.get(category, 0),
            )
            for category, demand in required.items()
            if demand - allocated_demand.get(category, 0) > 0
        }

        total_required = sum(required.values())
        total_allocated = sum(allocated_demand.values())

        fulfillment_percent = (
            total_allocated / total_required * 100
            if total_required > 0
            else 100.0
        )

        used_depots = list(depots_used_map.values())

        if used_depots:
            primary_depot = min(
                used_depots,
                key=lambda item: item["distance_km"],
            )
        else:
            fallback_depot = min(
                active_depots,
                key=lambda depot: haversine_km(
                    depot.latitude,
                    depot.longitude,
                    zone.latitude,
                    zone.longitude,
                ),
            )

            fallback_distance = haversine_km(
                fallback_depot.latitude,
                fallback_depot.longitude,
                zone.latitude,
                zone.longitude,
            )

            primary_depot = {
                "depot_id": fallback_depot.id,
                "depot_name": fallback_depot.name,
                "distance_km": round(
                    fallback_distance,
                    2,
                ),
                "estimated_hours": round(
                    fallback_distance / AVG_TRUCK_SPEED_KPH,
                    2,
                ),
            }

        warnings = []

        for category in unmet_demand:
            coverage = (
                allocated_demand.get(category, 0)
                / required[category]
                * 100
                if required[category] > 0
                else 100.0
            )

            warnings.append(
                f"{category.title()}: "
                f"{round(coverage, 1)}% fulfilled "
                f"({allocated_demand.get(category, 0)}/"
                f"{required[category]})"
            )

        if not allocation_items:
            warnings.append(
                "No selected resource has usable inventory for the remaining demand."
            )

        if unmet_demand:
            warnings.append(
                "Demand remains unmet for one or more selected resource categories."
            )

        if allocation_items:
            warnings.insert(
                0,
                "Optimized with OR-Tools CBC Linear Programming.",
            )

        feasible = (
            len(unmet_demand) == 0
            and fulfillment_percent >= 100
        )

        return AllocationPlan(
            zone_id=zone.id,
            zone_name=zone.name,
            severity=severity,
            severity_score=float(
                getattr(zone, "severity_score", 0) or 0
            ),
            depot_id=primary_depot["depot_id"],
            depot_name=primary_depot["depot_name"],
            distance_km=primary_depot["distance_km"],
            estimated_hours=primary_depot["estimated_hours"],
            priority=severity,
            resources=allocation_items,
            warnings=warnings,
            feasible=feasible,
            demand_source=demand_source,
            required_demand=required,
            allocated_demand=allocated_demand,
            unmet_demand=unmet_demand,
            fulfillment_percent=fulfillment_percent,
            depots_used=used_depots,
        )

    def allocate_all_zones(
        self,
        zones: list,
        depots: list,
        resources: list,
        predicted_demands: Optional[
            Dict[int, Dict[str, float]]
        ] = None,
    ) -> List[AllocationPlan]:

        severity_order = {
            "critical": 0,
            "high": 1,
            "medium": 2,
            "low": 3,
        }

        sorted_zones = sorted(
            zones,
            key=lambda zone: (
                severity_order.get(
                    (
                        zone.severity
                        or "low"
                    ).lower(),
                    4,
                ),
                -float(
                    zone.severity_score
                    or 0
                ),
            ),
        )

        remaining_inventory = {
            resource.id: max(
                0,
                int(
                    resource.quantity_available
                    or 0
                ),
            )
            for resource in resources
        }

        plans = []

        for zone in sorted_zones:

            predicted_demand = None

            if predicted_demands:
                predicted_demand = (
                    predicted_demands.get(
                        zone.id
                    )
                )

            plan = self.allocate_single_zone(
                zone=zone,
                depots=depots,
                resources=resources,
                predicted_demand=predicted_demand,
                inventory=remaining_inventory,
            )

            plans.append(plan)

        return plans

    def optimize_with_ortools(
        self,
        zones: list,
        depots: list,
        resources: list,
        demands: Dict[int, Dict[str, float]],
    ) -> List[AllocationPlan]:
        solver = pywraplp.Solver.CreateSolver("CBC")

        if solver is None:
            raise RuntimeError("OR-Tools CBC solver is unavailable")

        active_zones = [
            zone
            for zone in zones
            if getattr(zone, "is_active", 1) == 1
        ]

        active_depots = [
            depot
            for depot in depots
            if getattr(depot, "is_active", 1) == 1
        ]

        available_resources = [
            resource
            for resource in resources
            if max(
                0,
                int(
                    getattr(
                        resource,
                        "quantity_available",
                        0,
                    )
                    or 0
                ),
            ) > 0
            and getattr(resource, "depot_id", None) is not None
        ]

        if not active_zones:
            return []

        if not active_depots or not available_resources:
            return [
                AllocationPlan(
                    zone_id=zone.id,
                    zone_name=zone.name,
                    severity=(
                        getattr(zone, "severity", None)
                        or "medium"
                    ),
                    severity_score=float(
                        getattr(zone, "severity_score", 0)
                        or 0
                    ),
                    depot_id=-1,
                    depot_name="N/A",
                    distance_km=0,
                    estimated_hours=0,
                    priority=(
                        getattr(zone, "severity", None)
                        or "medium"
                    ).lower(),
                    feasible=False,
                    demand_source="resource_demand",
                    warnings=[
                        "No active depots or available resources found."
                    ],
                )
                for zone in active_zones
            ]

        depot_map = {
            int(depot.id): depot
            for depot in active_depots
        }

        resource_map = {
            int(resource.id): resource
            for resource in available_resources
        }

        severity_weights = {
            "critical": 4.0,
            "high": 3.0,
            "medium": 2.0,
            "low": 1.0,
        }

        demand_map = {}
        for zone in active_zones:
            raw_demand = demands.get(zone.id, {})
            canonical_demand = self._canonicalize_prediction(
                raw_demand
            )

            demand_map[zone.id] = {
                category: max(
                    0,
                    int(value or 0),
                )
                for category, value in canonical_demand.items()
                if int(value or 0) > 0
            }

        variables = {}

        for resource in available_resources:
            depot = depot_map.get(resource.depot_id)

            if depot is None:
                continue

            available = max(
                0,
                int(
                    resource.quantity_available
                    or 0
                ),
            )

            resource_category = self._resource_category(resource)

            for zone in active_zones:
                zone_demand = demand_map.get(
                    zone.id,
                    {},
                )

                matching_categories = [
                    category
                    for category in zone_demand
                    if self._matches_category(
                        resource_category,
                        category,
                    )
                    and zone_demand.get(category, 0) > 0
                ]

                for category in matching_categories:
                    key = (
                        resource.id,
                        zone.id,
                        category,
                    )

                    variables[key] = solver.IntVar(
                        0,
                        min(
                            available,
                            zone_demand[category],
                        ),
                        f"x_{resource.id}_{zone.id}_{category}",
                    )

        for resource in available_resources:
            resource_variables = [
                variable
                for (
                    resource_id,
                    zone_id,
                    category,
                ), variable in variables.items()
                if resource_id == resource.id
            ]

            if resource_variables:
                solver.Add(
                    solver.Sum(resource_variables)
                    <= max(
                        0,
                        int(
                            resource.quantity_available
                            or 0
                        ),
                    )
                )

        for depot in active_depots:
            depot_variables = [
                variable
                for (
                    resource_id,
                    zone_id,
                    category,
                ), variable in variables.items()
                if resource_map[resource_id].depot_id == depot.id
            ]

            capacity = max(
                0,
                int(
                    getattr(
                        depot,
                        "capacity_units",
                        0,
                    )
                    or 0
                ),
            )

            # A non-positive configured capacity means "not configured",
            # not "zero capacity". Apply a hard limit only when a positive
            # capacity is actually configured.
            if depot_variables and capacity > 0:
                solver.Add(
                    solver.Sum(depot_variables)
                    <= capacity
                )

        for zone in active_zones:
            zone_demand = demand_map.get(
                zone.id,
                {},
            )

            for category, demand in zone_demand.items():
                category_variables = [
                    variable
                    for (
                        resource_id,
                        zone_id,
                        variable_category,
                    ), variable in variables.items()
                    if zone_id == zone.id
                    and variable_category == category
                ]

                if category_variables:
                    solver.Add(
                        solver.Sum(category_variables)
                        <= demand
                    )

        objective = solver.Objective()

        for (
            resource_id,
            zone_id,
            category,
        ), variable in variables.items():
            zone = next(
                zone
                for zone in active_zones
                if zone.id == zone_id
            )
            demand = demand_map[zone_id].get(
                category,
                0,
            )

            priority_weight = severity_weights.get(
                (
                    getattr(zone, "severity", None)
                    or "medium"
                ).lower(),
                1.0,
            )

            coverage_weight = (
                priority_weight / demand
                if demand > 0
                else 0
            )

            resource = resource_map[resource_id]

            depot = depot_map.get(
                resource.depot_id
            )

            distance = haversine_km(
                depot.latitude,
                depot.longitude,
                zone.latitude,
                zone.longitude,
            )

            distance_bonus = max(
                0.0,
                0.001
                - min(
                    distance,
                    1000.0,
                )
                * 0.000001,
            )

            objective.SetCoefficient(
                variable,
                coverage_weight
                + distance_bonus,
            )

        objective.SetMaximization()

        result_status = solver.Solve()

        if result_status not in (
            pywraplp.Solver.OPTIMAL,
            pywraplp.Solver.FEASIBLE,
        ):
            return [
                AllocationPlan(
                    zone_id=zone.id,
                    zone_name=zone.name,
                    severity=(
                        getattr(zone, "severity", None)
                        or "medium"
                    ),
                    severity_score=float(
                        getattr(zone, "severity_score", 0)
                        or 0
                    ),
                    depot_id=-1,
                    depot_name="N/A",
                    distance_km=0,
                    estimated_hours=0,
                    priority=(
                        getattr(zone, "severity", None)
                        or "medium"
                    ).lower(),
                    feasible=False,
                    demand_source="resource_demand",
                    required_demand=demand_map.get(
                        zone.id,
                        {},
                    ),
                    unmet_demand=demand_map.get(
                        zone.id,
                        {},
                    ),
                    warnings=[
                        "OR-Tools could not produce a feasible allocation plan."
                    ],
                )
                for zone in active_zones
            ]

        allocations_by_zone = {
            zone.id: []
            for zone in active_zones
        }

        for (
            resource_id,
            zone_id,
            category,
        ), variable in variables.items():
            quantity = int(
                round(
                    variable.solution_value()
                )
            )

            if quantity <= 0:
                continue

            resource = resource_map[resource_id]

            depot = depot_map[resource.depot_id]

            allocations_by_zone[zone_id].append(
                {
                    "resource": resource,
                    "depot": depot,
                    "category": category,
                    "quantity": quantity,
                }
            )

        plans = []

        for zone in active_zones:
            required = demand_map.get(
                zone.id,
                {},
            )

            allocated = {
                category: 0
                for category in required
            }

            allocation_items = []
            depots_used_map = {}

            for allocation in allocations_by_zone.get(
                zone.id,
                [],
            ):
                resource = allocation["resource"]
                depot = allocation["depot"]
                category = allocation["category"]
                quantity = allocation["quantity"]

                allocated[category] = (
                    allocated.get(category, 0)
                    + quantity
                )

                allocation_items.append(
                    AllocationItem(
                        resource_id=resource.id,
                        resource_name=resource.name,
                        category=self._resource_category(resource),
                        quantity_dispatched=quantity,
                        unit=resource.unit,
                        depot_id=depot.id,
                        depot_name=depot.name,
                    )
                )

                distance = haversine_km(
                    depot.latitude,
                    depot.longitude,
                    zone.latitude,
                    zone.longitude,
                )

                if depot.id not in depots_used_map:
                    depots_used_map[depot.id] = {
                        "depot_id": depot.id,
                        "depot_name": depot.name,
                        "distance_km": round(
                            distance,
                            2,
                        ),
                        "estimated_hours": round(
                            distance
                            / AVG_TRUCK_SPEED_KPH,
                            2,
                        ),
                        "resources": [],
                    }

                depots_used_map[
                    depot.id
                ]["resources"].append(
                    {
                        "resource_id": resource.id,
                        "resource_name": resource.name,
                        "category": self._resource_category(resource),
                        "quantity": quantity,
                        "unit": resource.unit,
                    }
                )

            unmet = {
                category: max(
                    0,
                    required_quantity
                    - allocated.get(
                        category,
                        0,
                    ),
                )
                for category, required_quantity
                in required.items()
                if required_quantity
                - allocated.get(
                    category,
                    0,
                ) > 0
            }

            total_required = sum(
                required.values()
            )

            total_allocated = sum(
                allocated.values()
            )

            fulfillment_percent = (
                total_allocated
                / total_required
                * 100
                if total_required > 0
                else 100.0
            )

            used_depots = list(
                depots_used_map.values()
            )

            if used_depots:
                primary_depot = min(
                    used_depots,
                    key=lambda item: item[
                        "distance_km"
                    ],
                )
            else:
                fallback_depot = min(
                    active_depots,
                    key=lambda depot: haversine_km(
                        depot.latitude,
                        depot.longitude,
                        zone.latitude,
                        zone.longitude,
                    ),
                )

                fallback_distance = haversine_km(
                    fallback_depot.latitude,
                    fallback_depot.longitude,
                    zone.latitude,
                    zone.longitude,
                )

                primary_depot = {
                    "depot_id": fallback_depot.id,
                    "depot_name": fallback_depot.name,
                    "distance_km": round(
                        fallback_distance,
                        2,
                    ),
                    "estimated_hours": round(
                        fallback_distance
                        / AVG_TRUCK_SPEED_KPH,
                        2,
                    ),
                }

            warnings = []

            for category, remaining in unmet.items():
                coverage = (
                    allocated.get(
                        category,
                        0,
                    )
                    / required[category]
                    * 100
                    if required[category] > 0
                    else 100
                )

                warnings.append(
                    f"{category.title()}: "
                    f"{round(coverage, 1)}% fulfilled "
                    f"({allocated.get(category, 0)}/"
                    f"{required[category]})"
                )

            feasible = (
                len(unmet) == 0
                and fulfillment_percent >= 100
            )

            plans.append(
                AllocationPlan(
                    zone_id=zone.id,
                    zone_name=zone.name,
                    severity=(
                        getattr(zone, "severity", None)
                        or "medium"
                    ),
                    severity_score=float(
                        getattr(zone, "severity_score", 0)
                        or 0
                    ),
                    depot_id=primary_depot[
                        "depot_id"
                    ],
                    depot_name=primary_depot[
                        "depot_name"
                    ],
                    distance_km=primary_depot[
                        "distance_km"
                    ],
                    estimated_hours=primary_depot[
                        "estimated_hours"
                    ],
                    priority=(
                        getattr(zone, "severity", None)
                        or "medium"
                    ).lower(),
                    resources=allocation_items,
                    warnings=warnings,
                    feasible=feasible,
                    demand_source="resource_demand",
                    required_demand=required,
                    allocated_demand=allocated,
                    unmet_demand=unmet,
                    fulfillment_percent=fulfillment_percent,
                    depots_used=used_depots,
                )
            )

        return plans

    def get_optimal_routing(
        self,
        zone_id: int,
        depot_id: int,
        depots: list,
        zones: list,
    ) -> Dict[str, Any]:

        zone = next(
            (
                item
                for item in zones
                if item.id == zone_id
            ),
            None,
        )

        depot = next(
            (
                item
                for item in depots
                if item.id == depot_id
            ),
            None,
        )

        if not zone or not depot:
            return {
                "error": "Zone or Depot not found",
                "feasible": False,
            }

        straight_line_distance = haversine_km(
            depot.latitude,
            depot.longitude,
            zone.latitude,
            zone.longitude,
        )

        try:
            route = get_road_route(
                depot.latitude,
                depot.longitude,
                zone.latitude,
                zone.longitude,
                distance=5000,
            )
        except Exception as exc:
            return {
                "zone_id": zone.id,
                "zone_name": zone.name,
                "depot_id": depot.id,
                "depot_name": depot.name,
                "origin": {
                    "lat": depot.latitude,
                    "lon": depot.longitude,
                    "name": depot.city,
                },
                "destination": {
                    "lat": zone.latitude,
                    "lon": zone.longitude,
                    "name": zone.name,
                },
                "distance_km": round(
                    straight_line_distance,
                    2,
                ),
                "estimated_hours": round(
                    straight_line_distance
                    / AVG_TRUCK_SPEED_KPH,
                    2,
                ),
                "routing_method": "haversine_fallback",
                "route_coordinates": [],
                "feasible": False,
                "error": str(exc),
            }

        if route is None:
            return {
                "zone_id": zone.id,
                "zone_name": zone.name,
                "depot_id": depot.id,
                "depot_name": depot.name,
                "origin": {
                    "lat": depot.latitude,
                    "lon": depot.longitude,
                    "name": depot.city,
                },
                "destination": {
                    "lat": zone.latitude,
                    "lon": zone.longitude,
                    "name": zone.name,
                },
                "distance_km": round(
                    straight_line_distance,
                    2,
                ),
                "estimated_hours": round(
                    straight_line_distance
                    / AVG_TRUCK_SPEED_KPH,
                    2,
                ),
                "routing_method": "haversine_fallback",
                "route_coordinates": [],
                "feasible": False,
                "error": "No road route found",
            }

        travel_time_minutes = float(
            route.get("travel_time_minutes", 0) or 0
        )

        route_distance_km = float(
            route.get("distance_km", 0) or 0
        )

        return {
            "zone_id": zone.id,
            "zone_name": zone.name,
            "depot_id": depot.id,
            "depot_name": depot.name,
            "origin": {
                "lat": depot.latitude,
                "lon": depot.longitude,
                "name": depot.city,
            },
            "destination": {
                "lat": zone.latitude,
                "lon": zone.longitude,
                "name": zone.name,
            },
            "distance_km": round(
                route_distance_km,
                2,
            ),
            "estimated_hours": round(
                travel_time_minutes / 60,
                2,
            ),
            "travel_time_minutes": round(
                travel_time_minutes,
                2,
            ),
            "routing_method": route.get(
    "routing_method",
    "road_routing",
),
            "route_coordinates": route.get(
                "coordinates",
                [],
            ),
            "feasible": True,
        }


optimizer = ResourceOptimizer()