import tempfile
import unittest
from pathlib import Path

from engine.simulator import (
    ScenarioConfig,
    compare_policies,
    compute_eoq,
    compute_safety_stock,
    run_monte_carlo,
)
from engine.store import export_snapshots_csv, fetch_comparison_view, save_scenario_comparison


class TestBullwhipEngine(unittest.TestCase):
    def test_eoq_formula(self):
        eoq = compute_eoq(annual_demand=5200, ordering_cost=180, annual_holding_cost=78)
        self.assertAlmostEqual(eoq, 154.92, places=2)

    def test_safety_stock_scales_with_lead_time(self):
        ss1 = compute_safety_stock(demand_std=10.0, lead_time_weeks=1, service_level=0.95)
        ss4 = compute_safety_stock(demand_std=10.0, lead_time_weeks=4, service_level=0.95)
        self.assertAlmostEqual(ss4, ss1 * 2.0, places=3)

    def test_shared_pos_reduces_bullwhip_vs_siloed(self):
        cfg = ScenarioConfig(weeks=52, lead_time_weeks=2, shock_multiplier=1.8, seed=7)
        res = compare_policies(cfg)
        siloed_bw = res["policies"]["siloed"]["metrics"]["bullwhip_ratio"]
        shared_bw = res["policies"]["shared_pos"]["metrics"]["bullwhip_ratio"]
        self.assertGreater(siloed_bw, shared_bw)
        self.assertGreater(res["mis_savings"]["cost_saved"], 0.0)

    def test_sqlite_persistence_and_csv_export(self):
        with tempfile.TemporaryDirectory() as tmp:
            db = Path(tmp) / "scm.db"
            csv_out = Path(tmp) / "snaps.csv"
            cfg = ScenarioConfig(weeks=26, seed=11)
            save_scenario_comparison(db, "q1_test", cfg)

            rows = fetch_comparison_view(db)
            self.assertEqual(len(rows), 3)

            exported = export_snapshots_csv(db, "q1_test", csv_out)
            text = exported.read_text(encoding="utf-8")
            self.assertIn("scenario,policy,week,tier", text)
            self.assertIn("shared_pos", text)

    def test_monte_carlo_summary(self):
        cfg = ScenarioConfig(weeks=26, seed=3)
        mc = run_monte_carlo(cfg, trials=15)
        self.assertEqual(set(mc.keys()), {"siloed", "eoq_safety", "shared_pos"})
        self.assertGreaterEqual(mc["siloed"]["cost_p95"], mc["siloed"]["cost_p50"])


if __name__ == "__main__":
    unittest.main()
