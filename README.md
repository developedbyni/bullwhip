# bullwhip

Interactive 4-tier supply chain digital twin (`Supplier -> Factory -> Warehouse -> Retail`) built to compare how MIS information sharing reduces the Bullwhip Effect under demand shocks and supplier outages.

Live demo: [bullwhip.developedbyni.workers.dev](https://bullwhip.developedbyni.workers.dev)

## What is inside

- **TypeScript + React control tower (`web/`):** Live interactive simulator with week-by-week playback, disruption injectors (demand spikes, supplier capacity drops, lead-time changes), 200-run Monte Carlo stress testing, and CSV export. Hosted on Cloudflare Workers.
- **Python + SQLite engine (`engine/`, `sql/schema.sql`):** Same 4-echelon simulation physics in Python stdlib with a normalized SQLite schema (`scenarios`, `policy_runs`, `weekly_snapshots`, and a `policy_comparison` SQL view).
- **R statistical validation (`analysis/bullwhip_stats.R`):** Base R script that reads exported scenario snapshots, verifies variance amplification ratios, and runs a Welch two-sample t-test comparing weekly cost under siloed vs shared POS policies.

## Policies compared

1. **Siloed Ordering:** Each tier only reacts to downstream orders and underweights in-transit pipeline inventory (classic Beer Game amplification).
2. **EOQ + Dynamic Safety Stock:** Classical `(s, Q)` reorder point using Economic Order Quantity and rolling local demand volatility with full pipeline tracking.
3. **Shared POS (MIS Visibility):** Every tier shares live retail point-of-sale demand and echelon pipeline visibility using damped base-stock replenishment.

## Running the Python + SQL engine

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

## Running the R validation script

```bash
Rscript analysis/bullwhip_stats.R snapshots.csv
```

## Running the web UI locally

```bash
cd web
npm install
npm run dev
```

## Tests

```bash
python -m unittest discover -s tests -v
cd web && npm run build
```
