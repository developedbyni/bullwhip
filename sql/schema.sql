PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS scenarios (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL UNIQUE,
    weeks INTEGER NOT NULL CHECK (weeks > 0),
    base_demand REAL NOT NULL CHECK (base_demand > 0),
    demand_std REAL NOT NULL CHECK (demand_std >= 0),
    lead_time_weeks INTEGER NOT NULL CHECK (lead_time_weeks >= 1),
    holding_cost REAL NOT NULL CHECK (holding_cost >= 0),
    stockout_cost REAL NOT NULL CHECK (stockout_cost >= 0),
    service_level REAL NOT NULL CHECK (service_level > 0.5 AND service_level < 1.0),
    shock_week INTEGER,
    shock_multiplier REAL DEFAULT 1.0,
    outage_week INTEGER,
    outage_weeks INTEGER DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS policy_runs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    scenario_id INTEGER NOT NULL REFERENCES scenarios(id) ON DELETE CASCADE,
    policy TEXT NOT NULL CHECK (policy IN ('siloed', 'eoq_safety', 'shared_pos')),
    total_cost REAL NOT NULL,
    holding_cost_total REAL NOT NULL,
    stockout_cost_total REAL NOT NULL,
    fill_rate_pct REAL NOT NULL,
    bullwhip_ratio REAL NOT NULL,
    avg_inventory_days REAL NOT NULL,
    max_backorder REAL NOT NULL
);

CREATE TABLE IF NOT EXISTS weekly_snapshots (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    run_id INTEGER NOT NULL REFERENCES policy_runs(id) ON DELETE CASCADE,
    week INTEGER NOT NULL,
    tier TEXT NOT NULL CHECK (tier IN ('retail', 'warehouse', 'factory', 'supplier')),
    customer_demand REAL NOT NULL,
    incoming_order REAL NOT NULL,
    order_placed REAL NOT NULL,
    on_hand REAL NOT NULL,
    backorder REAL NOT NULL,
    in_transit REAL NOT NULL,
    weekly_cost REAL NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_runs_scenario ON policy_runs(scenario_id);
CREATE INDEX IF NOT EXISTS idx_snapshots_run_week ON weekly_snapshots(run_id, week);

CREATE VIEW IF NOT EXISTS policy_comparison AS
SELECT
    s.name AS scenario_name,
    r.policy,
    ROUND(r.total_cost, 2) AS total_cost,
    ROUND(r.holding_cost_total, 2) AS holding_cost_total,
    ROUND(r.stockout_cost_total, 2) AS stockout_cost_total,
    ROUND(r.fill_rate_pct, 2) AS fill_rate_pct,
    ROUND(r.bullwhip_ratio, 3) AS bullwhip_ratio,
    ROUND(r.avg_inventory_days, 1) AS avg_inventory_days,
    ROUND(r.max_backorder, 1) AS max_backorder
FROM policy_runs r
JOIN scenarios s ON s.id = r.scenario_id
ORDER BY s.id DESC, r.total_cost ASC;
