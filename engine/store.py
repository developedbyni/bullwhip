from __future__ import annotations

import csv
import sqlite3
from contextlib import contextmanager
from pathlib import Path
from typing import Iterator

from engine.simulator import ScenarioConfig, compare_policies

SCHEMA_PATH = Path(__file__).resolve().parent.parent / "sql" / "schema.sql"


@contextmanager
def connect(db_path: str | Path) -> Iterator[sqlite3.Connection]:
    conn = sqlite3.connect(str(db_path))
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON;")
    try:
        yield conn
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()


def init_db(db_path: str | Path) -> None:
    sql = SCHEMA_PATH.read_text(encoding="utf-8")
    with connect(db_path) as conn:
        conn.executescript(sql)


def save_scenario_comparison(db_path: str | Path, name: str, cfg: ScenarioConfig) -> dict:
    init_db(db_path)
    comparison = compare_policies(cfg)

    with connect(db_path) as conn:
        conn.execute("DELETE FROM scenarios WHERE name = ?", (name,))
        cur = conn.execute(
            """
            INSERT INTO scenarios (
                name, weeks, base_demand, demand_std, lead_time_weeks,
                holding_cost, stockout_cost, service_level,
                shock_week, shock_multiplier, outage_week, outage_weeks
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                name,
                cfg.weeks,
                cfg.base_demand,
                cfg.demand_std,
                cfg.lead_time_weeks,
                cfg.holding_cost,
                cfg.stockout_cost,
                cfg.service_level,
                cfg.shock_week,
                cfg.shock_multiplier,
                cfg.outage_week,
                cfg.outage_duration,
            ),
        )
        scenario_id = cur.lastrowid

        for policy, res in comparison["policies"].items():
            m = res["metrics"]
            run_cur = conn.execute(
                """
                INSERT INTO policy_runs (
                    scenario_id, policy, total_cost, holding_cost_total,
                    stockout_cost_total, fill_rate_pct, bullwhip_ratio,
                    avg_inventory_days, max_backorder
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    scenario_id,
                    policy,
                    m["total_cost"],
                    m["holding_cost_total"],
                    m["stockout_cost_total"],
                    m["fill_rate_pct"],
                    m["bullwhip_ratio"],
                    m["avg_inventory_days"],
                    m["max_backorder"],
                ),
            )
            run_id = run_cur.lastrowid
            conn.executemany(
                """
                INSERT INTO weekly_snapshots (
                    run_id, week, tier, customer_demand, incoming_order,
                    order_placed, on_hand, backorder, in_transit, weekly_cost
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                [
                    (
                        run_id,
                        snap["week"],
                        snap["tier"],
                        snap["customer_demand"],
                        snap["incoming_order"],
                        snap["order_placed"],
                        snap["on_hand"],
                        snap["backorder"],
                        snap["in_transit"],
                        snap["weekly_cost"],
                    )
                    for snap in res["snapshots"]
                ],
            )

    return comparison


def export_snapshots_csv(db_path: str | Path, scenario_name: str, out_csv: str | Path) -> Path:
    dest = Path(out_csv)
    with connect(db_path) as conn:
        rows = conn.execute(
            """
            SELECT
                s.name AS scenario,
                r.policy,
                w.week,
                w.tier,
                w.customer_demand,
                w.incoming_order,
                w.order_placed,
                w.on_hand,
                w.backorder,
                w.in_transit,
                w.weekly_cost
            FROM weekly_snapshots w
            JOIN policy_runs r ON r.id = w.run_id
            JOIN scenarios s ON s.id = r.scenario_id
            WHERE s.name = ?
            ORDER BY r.policy, w.week, w.tier
            """,
            (scenario_name,),
        ).fetchall()

    fieldnames = [
        "scenario",
        "policy",
        "week",
        "tier",
        "customer_demand",
        "incoming_order",
        "order_placed",
        "on_hand",
        "backorder",
        "in_transit",
        "weekly_cost",
    ]
    with open(dest, mode="w", encoding="utf-8", newline="") as fh:
        writer = csv.DictWriter(fh, fieldnames=fieldnames)
        writer.writeheader()
        for r in rows:
            writer.writerow(dict(r))
    return dest


def fetch_comparison_view(db_path: str | Path) -> list[dict]:
    with connect(db_path) as conn:
        return [dict(r) for r in conn.execute("SELECT * FROM policy_comparison").fetchall()]
