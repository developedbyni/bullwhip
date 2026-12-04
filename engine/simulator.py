from __future__ import annotations

import math
import random
from dataclasses import asdict, dataclass
from statistics import NormalDist, mean, pvariance
from typing import Literal

PolicyName = Literal["siloed", "eoq_safety", "shared_pos"]
TierName = Literal["retail", "warehouse", "factory", "supplier"]

TIERS: tuple[TierName, ...] = ("retail", "warehouse", "factory", "supplier")


@dataclass(frozen=True)
class ScenarioConfig:
    weeks: int = 52
    base_demand: float = 100.0
    demand_std: float = 12.0
    lead_time_weeks: int = 2
    holding_cost: float = 1.5
    stockout_cost: float = 8.0
    ordering_cost: float = 180.0
    service_level: float = 0.95
    shock_week: int | None = 12
    shock_duration: int = 6
    shock_multiplier: float = 1.75
    outage_week: int | None = 28
    outage_duration: int = 4
    outage_capacity_ratio: float = 0.25
    seed: int = 42


def z_for_service_level(service_level: float) -> float:
    clamped = max(0.51, min(0.999, service_level))
    return NormalDist().inv_cdf(clamped)


def compute_eoq(annual_demand: float, ordering_cost: float, annual_holding_cost: float) -> float:
    if annual_demand <= 0 or ordering_cost <= 0 or annual_holding_cost <= 0:
        return 0.0
    return math.sqrt((2.0 * annual_demand * ordering_cost) / annual_holding_cost)


def compute_safety_stock(demand_std: float, lead_time_weeks: int, service_level: float) -> float:
    if demand_std <= 0 or lead_time_weeks <= 0:
        return 0.0
    return z_for_service_level(service_level) * demand_std * math.sqrt(lead_time_weeks)


def generate_demand_series(cfg: ScenarioConfig) -> list[float]:
    rng = random.Random(cfg.seed)
    series: list[float] = []
    for week in range(1, cfg.weeks + 1):
        expected = cfg.base_demand
        if cfg.shock_week is not None and cfg.shock_week <= week < cfg.shock_week + cfg.shock_duration:
            expected *= cfg.shock_multiplier
        seasonal = 1.0 + 0.06 * math.sin((2.0 * math.pi * week) / 26.0)
        sample = rng.gauss(expected * seasonal, cfg.demand_std)
        series.append(round(max(10.0, sample), 1))
    return series


def run_policy(cfg: ScenarioConfig, policy: PolicyName, demand_series: list[float] | None = None) -> dict:
    demands = demand_series if demand_series is not None else generate_demand_series(cfg)
    lead = max(1, cfg.lead_time_weeks)
    z = z_for_service_level(cfg.service_level)
    base_safety = compute_safety_stock(cfg.demand_std, lead, cfg.service_level)
    eoq_batch = compute_eoq(cfg.base_demand * 52.0, cfg.ordering_cost, cfg.holding_cost * 52.0)

    on_hand = {t: round(cfg.base_demand * (lead + 0.8) + base_safety, 1) for t in TIERS}
    backorder = {t: 0.0 for t in TIERS}
    pipeline = {t: [cfg.base_demand for _ in range(lead)] for t in TIERS}
    forecast = {t: cfg.base_demand for t in TIERS}
    observed_history: dict[TierName, list[float]] = {t: [cfg.base_demand] * 4 for t in TIERS}

    snapshots: list[dict] = []
    total_holding = 0.0
    total_stockout = 0.0
    total_retail_demand = 0.0
    total_retail_fulfilled_on_time = 0.0
    max_backorder = 0.0

    factory_orders: list[float] = []
    inventory_levels_total: list[float] = []

    for idx, customer_demand in enumerate(demands):
        week = idx + 1
        in_outage = (
            cfg.outage_week is not None
            and cfg.outage_week <= week < cfg.outage_week + cfg.outage_duration
        )

        for t in TIERS:
            arrived = pipeline[t].pop(0) if pipeline[t] else 0.0
            on_hand[t] += arrived

        incoming_order: dict[TierName, float] = {}
        order_placed: dict[TierName, float] = {}
        shipped_to_downstream: dict[TierName, float] = {}

        downstream_req = customer_demand
        for t in TIERS:
            incoming_order[t] = round(downstream_req, 1)
            observed_history[t].append(downstream_req)

            total_needed = downstream_req + backorder[t]
            if t == "supplier" and in_outage:
                cap = cfg.base_demand * cfg.outage_capacity_ratio
                shipped = min(on_hand[t], total_needed, cap)
            else:
                shipped = min(on_hand[t], total_needed)

            on_hand[t] = max(0.0, on_hand[t] - shipped)
            backorder[t] = max(0.0, total_needed - shipped)
            shipped_to_downstream[t] = shipped

            if t == "retail":
                total_retail_demand += customer_demand
                total_retail_fulfilled_on_time += min(customer_demand, shipped)

            in_transit_sum = sum(pipeline[t])
            net_inv = on_hand[t] - backorder[t]
            inv_position = net_inv + in_transit_sum

            if policy == "siloed":
                alpha = 0.45
                forecast[t] = alpha * downstream_req + (1.0 - alpha) * forecast[t]
                desired_stock = forecast[t] * (lead + 1.0) + base_safety
                perceived_position = net_inv + 0.40 * in_transit_sum
                raw_order = max(0.0, forecast[t] + 0.65 * (desired_stock - perceived_position))
                raw_order = min(raw_order, cfg.base_demand * 4.5)
            elif policy == "eoq_safety":
                alpha = 0.25
                forecast[t] = alpha * downstream_req + (1.0 - alpha) * forecast[t]
                recent = observed_history[t][-8:]
                local_std = math.sqrt(pvariance(recent)) if len(recent) > 1 else cfg.demand_std
                ss = z * local_std * math.sqrt(lead)
                rop = forecast[t] * lead + ss
                if inv_position <= rop:
                    batch = max(forecast[t], 0.55 * eoq_batch)
                    needed = rop + batch - inv_position
                    raw_order = min(max(0.0, needed), cfg.base_demand * 3.0)
                else:
                    raw_order = 0.0
            else:
                alpha = 0.20
                forecast[t] = alpha * customer_demand + (1.0 - alpha) * forecast[t]
                ss = z * cfg.demand_std * math.sqrt(lead)
                base_stock = forecast[t] * (lead + 0.75) + ss
                raw_order = max(0.0, forecast[t] + 0.35 * (base_stock - inv_position))
                raw_order = min(raw_order, forecast[t] * 2.0)

            order_qty = round(raw_order, 1)
            order_placed[t] = order_qty
            downstream_req = order_qty

        pipeline["retail"].append(shipped_to_downstream["warehouse"])
        pipeline["warehouse"].append(shipped_to_downstream["factory"])
        pipeline["factory"].append(shipped_to_downstream["supplier"])
        supplier_supply = order_placed["supplier"]
        if in_outage:
            supplier_supply *= cfg.outage_capacity_ratio
        pipeline["supplier"].append(supplier_supply)

        week_inv_sum = 0.0
        for t in TIERS:
            h_cost = on_hand[t] * cfg.holding_cost
            s_cost = backorder[t] * cfg.stockout_cost
            total_holding += h_cost
            total_stockout += s_cost
            week_inv_sum += on_hand[t]
            if backorder[t] > max_backorder:
                max_backorder = backorder[t]

            snapshots.append(
                {
                    "week": week,
                    "tier": t,
                    "customer_demand": customer_demand,
                    "incoming_order": incoming_order[t],
                    "order_placed": order_placed[t],
                    "on_hand": round(on_hand[t], 1),
                    "backorder": round(backorder[t], 1),
                    "in_transit": round(sum(pipeline[t]), 1),
                    "weekly_cost": round(h_cost + s_cost, 2),
                }
            )

        factory_orders.append(order_placed["factory"])
        inventory_levels_total.append(week_inv_sum)

    demand_var = pvariance(demands) if len(demands) > 1 else 1.0
    factory_var = pvariance(factory_orders) if len(factory_orders) > 1 else 0.0
    bullwhip_ratio = round(factory_var / max(demand_var, 1e-6), 3)
    fill_rate = round((total_retail_fulfilled_on_time / max(total_retail_demand, 1e-6)) * 100.0, 2)
    avg_daily_demand = max(mean(demands) / 7.0, 1e-6)
    avg_inventory_days = round((mean(inventory_levels_total) / len(TIERS)) / avg_daily_demand, 1)

    return {
        "policy": policy,
        "config": asdict(cfg),
        "metrics": {
            "total_cost": round(total_holding + total_stockout, 2),
            "holding_cost_total": round(total_holding, 2),
            "stockout_cost_total": round(total_stockout, 2),
            "fill_rate_pct": fill_rate,
            "bullwhip_ratio": bullwhip_ratio,
            "avg_inventory_days": avg_inventory_days,
            "max_backorder": round(max_backorder, 1),
            "eoq_batch": round(eoq_batch, 1),
            "safety_stock": round(base_safety, 1),
        },
        "snapshots": snapshots,
    }


def compare_policies(cfg: ScenarioConfig) -> dict:
    demands = generate_demand_series(cfg)
    results = {
        policy: run_policy(cfg, policy, demand_series=demands)
        for policy in ("siloed", "eoq_safety", "shared_pos")
    }
    siloed_cost = results["siloed"]["metrics"]["total_cost"]
    shared_cost = results["shared_pos"]["metrics"]["total_cost"]
    savings = round(siloed_cost - shared_cost, 2)
    savings_pct = round((savings / max(siloed_cost, 1e-6)) * 100.0, 1)
    return {
        "config": asdict(cfg),
        "demands": demands,
        "policies": results,
        "mis_savings": {
            "cost_saved": savings,
            "cost_saved_pct": savings_pct,
        },
    }


def run_monte_carlo(cfg: ScenarioConfig, trials: int = 100) -> dict:
    summary: dict[str, dict[str, list[float]]] = {
        p: {"cost": [], "bullwhip": [], "fill_rate": []}
        for p in ("siloed", "eoq_safety", "shared_pos")
    }
    for i in range(trials):
        trial_cfg = ScenarioConfig(**{**asdict(cfg), "seed": cfg.seed + i * 17})
        demands = generate_demand_series(trial_cfg)
        for p in ("siloed", "eoq_safety", "shared_pos"):
            res = run_policy(trial_cfg, p, demand_series=demands)
            m = res["metrics"]
            summary[p]["cost"].append(m["total_cost"])
            summary[p]["bullwhip"].append(m["bullwhip_ratio"])
            summary[p]["fill_rate"].append(m["fill_rate_pct"])

    def pct(vals: list[float], q: float) -> float:
        s = sorted(vals)
        idx = min(len(s) - 1, max(0, int(round(q * (len(s) - 1)))))
        return round(s[idx], 2)

    out = {}
    for p, buckets in summary.items():
        out[p] = {
            "trials": trials,
            "cost_p50": pct(buckets["cost"], 0.50),
            "cost_p95": pct(buckets["cost"], 0.95),
            "bullwhip_mean": round(mean(buckets["bullwhip"]), 2),
            "fill_rate_mean": round(mean(buckets["fill_rate"]), 2),
        }
    return out
