# bullwhip

A 4-tier supply chain simulator (`Supplier -> Factory -> Warehouse -> Retail`) I built for my operations management and MIS coursework to test how much sharing retail POS data cuts the bullwhip effect during demand spikes and supplier outages.

Live demo: [bullwhip.developedbyni.workers.dev](https://bullwhip.developedbyni.workers.dev)

## Layout

- `engine/` and `sql/schema.sql`: Python stdlib simulation engine with a normalized SQLite schema (`scenarios`, `policy_runs`, `weekly_snapshots`, plus a `policy_comparison` view).
- `web/`: React + TypeScript browser UI for scrubbing week-by-week inventory, toggling shocks/outages, running 200-trial Monte Carlo sweeps, and exporting CSV snapshots.
- `analysis/bullwhip_stats.R`: Base R script that verifies bullwhip variance ratios and runs a Welch two-sample t-test comparing weekly costs across policies.

## Policies compared

1. **Siloed ordering:** Each tier reacts only to its immediate downstream orders and underweights in-transit inventory (classic Beer Game behavior).
2. **EOQ + safety stock:** Reorder-point `(s, Q)` replenishment using Economic Order Quantity, rolling 8-week demand volatility, and full pipeline accounting.
3. **Shared POS (MIS):** Every tier receives live retail POS demand and uses damped base-stock replenishment with full pipeline visibility.

## Running the Python CLI

Requires Python 3.10+.

```bash
python -m engine compare
python -m engine compare --db scm.db --name q1_shock --export-csv snapshots.csv
python -m engine monte-carlo --trials 200
```

Example output:

```text
bullwhip comparison (52w, lead=2w, shock=1.75x)
------------------------------------------------------------------------
  siloed       | cost $184,408.75 | bullwhip 41.76x | fill 100.0% | inv 32.7d
  eoq_safety   | cost $111,315.35 | bullwhip 25.96x | fill  98.9% | inv 19.1d
  shared_pos   | cost  $83,084.27 | bullwhip  4.47x | fill 100.0% | inv 15.5d
------------------------------------------------------------------------
  MIS POS visibility savings vs siloed: $101,324.48 (54.9%)
```

## Running the R check

A pre-generated baseline export is bundled at `data/sample_snapshots.csv`, or pass any CSV exported by the CLI:

```bash
Rscript analysis/bullwhip_stats.R
Rscript analysis/bullwhip_stats.R snapshots.csv
```

## Running the web UI locally

```bash
cd web
npm install
npm run dev
```

## Model assumptions and limits

- Single SKU with deterministic integer lead times (1 to 5 weeks per tier) and no stochastic transit delays.
- Unconstrained factory and warehouse capacity outside the explicit supplier outage window.
- Retail demand is modeled as Gaussian noise around a 26-week sine wave, clipped at a 10-unit floor.
- Unmet demand is backordered rather than lost sales; stockout cost is charged per backordered unit per week.

## Tests

```bash
python -m unittest discover -s tests -v
cd web && npm run build
```
