from __future__ import annotations

import argparse
import json

from engine.simulator import ScenarioConfig, compare_policies, run_monte_carlo
from engine.store import export_snapshots_csv, save_scenario_comparison


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        prog="bullwhip",
        description="Multi-echelon supply chain digital twin and bullwhip simulator.",
    )
    sub = parser.add_subparsers(dest="command", required=True)

    p_cmp = sub.add_parser("compare", help="Compare Siloed, EOQ+Safety, and Shared POS policies")
    p_cmp.add_argument("--weeks", type=int, default=52)
    p_cmp.add_argument("--lead-time", type=int, default=2)
    p_cmp.add_argument("--shock-mult", type=float, default=1.75)
    p_cmp.add_argument("--db", default=None, help="Optional SQLite file to persist results")
    p_cmp.add_argument("--name", default="baseline")
    p_cmp.add_argument("--export-csv", default=None, help="Optional CSV output path")
    p_cmp.add_argument("--json", action="store_true")

    p_mc = sub.add_parser("monte-carlo", help="Run stochastic stress tests across policies")
    p_mc.add_argument("--trials", type=int, default=100)
    p_mc.add_argument("--lead-time", type=int, default=2)
    p_mc.add_argument("--shock-mult", type=float, default=1.75)

    return parser


def main(argv: list[str] | None = None) -> int:
    parser = build_parser()
    args = parser.parse_args(argv)

    if args.command == "compare":
        cfg = ScenarioConfig(
            weeks=args.weeks,
            lead_time_weeks=args.lead_time,
            shock_multiplier=args.shock_mult,
        )
        if args.db:
            res = save_scenario_comparison(args.db, args.name, cfg)
            if args.export_csv:
                export_snapshots_csv(args.db, args.name, args.export_csv)
        else:
            res = compare_policies(cfg)

        if args.json:
            print(json.dumps(res["policies"], indent=2))
            return 0

        print(f"bullwhip comparison ({cfg.weeks}w, lead={cfg.lead_time_weeks}w, shock={cfg.shock_multiplier}x)")
        print("-" * 72)
        for policy, data in res["policies"].items():
            m = data["metrics"]
            print(
                f"  {policy:<12} | cost ${m['total_cost']:>9,.2f} | "
                f"bullwhip {m['bullwhip_ratio']:>5.2f}x | "
                f"fill {m['fill_rate_pct']:>5.1f}% | inv {m['avg_inventory_days']:>4.1f}d"
            )
        sv = res["mis_savings"]
        print("-" * 72)
        print(f"  MIS POS visibility savings vs siloed: ${sv['cost_saved']:,.2f} ({sv['cost_saved_pct']}%)")
        return 0

    if args.command == "monte-carlo":
        cfg = ScenarioConfig(lead_time_weeks=args.lead_time, shock_multiplier=args.shock_mult)
        mc = run_monte_carlo(cfg, trials=args.trials)
        print(json.dumps(mc, indent=2))
        return 0

    return 1
