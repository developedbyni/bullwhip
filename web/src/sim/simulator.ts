export type PolicyName = 'siloed' | 'eoq_safety' | 'shared_pos';
export type TierName = 'retail' | 'warehouse' | 'factory' | 'supplier';

export const TIERS: TierName[] = ['retail', 'warehouse', 'factory', 'supplier'];
export const FLOW_TIERS: TierName[] = ['supplier', 'factory', 'warehouse', 'retail'];

export const POLICY_META: Record<
  PolicyName,
  { label: string; short: string; color: string; description: string }
> = {
  siloed: {
    label: 'Siloed Ordering',
    short: 'Siloed',
    color: '#D68C80',
    description: 'Each tier only sees downstream orders and underweights in-transit pipeline (classic Beer Game).',
  },
  eoq_safety: {
    label: 'EOQ + Safety Stock',
    short: 'EOQ + SS',
    color: '#95A5C6',
    description: 'Classical (s, Q) reorder point with dynamic local safety stock and full pipeline accounting.',
  },
  shared_pos: {
    label: 'Shared POS (MIS)',
    short: 'Shared POS',
    color: '#9FB898',
    description: 'All tiers share live retail POS demand and echelon pipeline visibility via MIS integration.',
  },
};

export interface ScenarioConfig {
  weeks: number;
  baseDemand: number;
  demandStd: number;
  leadTimeWeeks: number;
  holdingCost: number;
  stockoutCost: number;
  orderingCost: number;
  serviceLevel: number;
  shockEnabled: boolean;
  shockWeek: number;
  shockDuration: number;
  shockMultiplier: number;
  outageEnabled: boolean;
  outageWeek: number;
  outageDuration: number;
  outageCapacityRatio: number;
  seed: number;
}

export const DEFAULT_SCENARIO: ScenarioConfig = {
  weeks: 52,
  baseDemand: 100,
  demandStd: 12,
  leadTimeWeeks: 2,
  holdingCost: 1.5,
  stockoutCost: 8.0,
  orderingCost: 180,
  serviceLevel: 0.95,
  shockEnabled: true,
  shockWeek: 12,
  shockDuration: 6,
  shockMultiplier: 1.75,
  outageEnabled: true,
  outageWeek: 28,
  outageDuration: 4,
  outageCapacityRatio: 0.25,
  seed: 42,
};

export const PRESET_SCENARIOS: Array<{ id: string; name: string; patch: Partial<ScenarioConfig> }> = [
  {
    id: 'baseline',
    name: 'Baseline Shock + Outage',
    patch: { ...DEFAULT_SCENARIO },
  },
  {
    id: 'viral',
    name: 'Viral 2.4x Demand Spike',
    patch: {
      ...DEFAULT_SCENARIO,
      shockEnabled: true,
      shockWeek: 10,
      shockDuration: 8,
      shockMultiplier: 2.4,
      outageEnabled: false,
      leadTimeWeeks: 2,
    },
  },
  {
    id: 'port',
    name: 'Port Congestion (4w Lead)',
    patch: {
      ...DEFAULT_SCENARIO,
      leadTimeWeeks: 4,
      shockEnabled: true,
      shockMultiplier: 1.5,
      outageEnabled: true,
      outageWeek: 22,
      outageDuration: 5,
      outageCapacityRatio: 0.2,
    },
  },
  {
    id: 'steady',
    name: 'Steady Stochastic',
    patch: {
      ...DEFAULT_SCENARIO,
      shockEnabled: false,
      outageEnabled: false,
      demandStd: 16,
      leadTimeWeeks: 2,
    },
  },
];

export interface TierSnapshot {
  week: number;
  tier: TierName;
  customerDemand: number;
  incomingOrder: number;
  orderPlaced: number;
  onHand: number;
  backorder: number;
  inTransit: number;
  weeklyCost: number;
}

export interface PolicyMetrics {
  totalCost: number;
  holdingCostTotal: number;
  stockoutCostTotal: number;
  fillRatePct: number;
  bullwhipRatio: number;
  avgInventoryDays: number;
  maxBackorder: number;
  eoqBatch: number;
  safetyStock: number;
}

export interface PolicyResult {
  policy: PolicyName;
  metrics: PolicyMetrics;
  snapshots: TierSnapshot[];
  byWeek: Record<number, Record<TierName, TierSnapshot>>;
}

export interface ComparisonResult {
  demands: number[];
  policies: Record<PolicyName, PolicyResult>;
  misSavings: {
    costSaved: number;
    costSavedPct: number;
  };
}

export interface MonteCarloSummary {
  trials: number;
  policies: Record<
    PolicyName,
    {
      costP50: number;
      costP95: number;
      bullwhipMean: number;
      fillRateMean: number;
    }
  >;
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function gauss(rng: () => number, mu: number, sigma: number): number {
  const u1 = Math.max(1e-7, rng());
  const u2 = rng();
  const z0 = Math.sqrt(-2.0 * Math.log(u1)) * Math.cos(2.0 * Math.PI * u2);
  return mu + z0 * sigma;
}

export function zForServiceLevel(sl: number): number {
  if (sl >= 0.99) return 2.326;
  if (sl >= 0.98) return 2.054;
  if (sl >= 0.95) return 1.645;
  if (sl >= 0.9) return 1.282;
  return 0.842;
}

function mean(vals: number[]): number {
  if (!vals.length) return 0;
  return vals.reduce((a, b) => a + b, 0) / vals.length;
}

function pvariance(vals: number[]): number {
  if (vals.length <= 1) return 0;
  const m = mean(vals);
  return vals.reduce((acc, v) => acc + (v - m) ** 2, 0) / vals.length;
}

export function generateDemandSeries(cfg: ScenarioConfig): number[] {
  const rng = mulberry32(cfg.seed);
  const series: number[] = [];
  for (let week = 1; week <= cfg.weeks; week++) {
    let expected = cfg.baseDemand;
    if (cfg.shockEnabled && week >= cfg.shockWeek && week < cfg.shockWeek + cfg.shockDuration) {
      expected *= cfg.shockMultiplier;
    }
    const seasonal = 1.0 + 0.06 * Math.sin((2.0 * Math.PI * week) / 26.0);
    const val = Math.max(10, gauss(rng, expected * seasonal, cfg.demandStd));
    series.push(Math.round(val * 10) / 10);
  }
  return series;
}

export function runPolicy(
  cfg: ScenarioConfig,
  policy: PolicyName,
  demandSeries?: number[]
): PolicyResult {
  const demands = demandSeries ?? generateDemandSeries(cfg);
  const lead = Math.max(1, Math.round(cfg.leadTimeWeeks));
  const z = zForServiceLevel(cfg.serviceLevel);
  const baseSafety = z * cfg.demandStd * Math.sqrt(lead);
  const eoqBatch = Math.sqrt(
    (2 * (cfg.baseDemand * 52) * cfg.orderingCost) / Math.max(cfg.holdingCost * 52, 0.01)
  );

  const onHand: Record<TierName, number> = {
    retail: Math.round((cfg.baseDemand * (lead + 0.8) + baseSafety) * 10) / 10,
    warehouse: Math.round((cfg.baseDemand * (lead + 0.8) + baseSafety) * 10) / 10,
    factory: Math.round((cfg.baseDemand * (lead + 0.8) + baseSafety) * 10) / 10,
    supplier: Math.round((cfg.baseDemand * (lead + 0.8) + baseSafety) * 10) / 10,
  };
  const backorder: Record<TierName, number> = {
    retail: 0,
    warehouse: 0,
    factory: 0,
    supplier: 0,
  };
  const pipeline: Record<TierName, number[]> = {
    retail: Array.from({ length: lead }, () => cfg.baseDemand),
    warehouse: Array.from({ length: lead }, () => cfg.baseDemand),
    factory: Array.from({ length: lead }, () => cfg.baseDemand),
    supplier: Array.from({ length: lead }, () => cfg.baseDemand),
  };
  const forecast: Record<TierName, number> = {
    retail: cfg.baseDemand,
    warehouse: cfg.baseDemand,
    factory: cfg.baseDemand,
    supplier: cfg.baseDemand,
  };
  const observedHistory: Record<TierName, number[]> = {
    retail: [cfg.baseDemand, cfg.baseDemand, cfg.baseDemand, cfg.baseDemand],
    warehouse: [cfg.baseDemand, cfg.baseDemand, cfg.baseDemand, cfg.baseDemand],
    factory: [cfg.baseDemand, cfg.baseDemand, cfg.baseDemand, cfg.baseDemand],
    supplier: [cfg.baseDemand, cfg.baseDemand, cfg.baseDemand, cfg.baseDemand],
  };

  const snapshots: TierSnapshot[] = [];
  const byWeek: Record<number, Record<TierName, TierSnapshot>> = {};

  let totalHolding = 0;
  let totalStockout = 0;
  let totalRetailDemand = 0;
  let totalRetailFulfilled = 0;
  let maxBackorder = 0;
  const factoryOrders: number[] = [];
  const invTotals: number[] = [];

  for (let i = 0; i < demands.length; i++) {
    const week = i + 1;
    const customerDemand = demands[i];
    const inOutage =
      cfg.outageEnabled && week >= cfg.outageWeek && week < cfg.outageWeek + cfg.outageDuration;

    for (const t of TIERS) {
      const arrived = pipeline[t].shift() ?? 0;
      onHand[t] += arrived;
    }

    const incomingOrder = {} as Record<TierName, number>;
    const orderPlaced = {} as Record<TierName, number>;
    const shippedOut = {} as Record<TierName, number>;

    let downstreamReq = customerDemand;
    for (const t of TIERS) {
      incomingOrder[t] = Math.round(downstreamReq * 10) / 10;
      observedHistory[t].push(downstreamReq);

      const totalNeeded = downstreamReq + backorder[t];
      let shipped: number;
      if (t === 'supplier' && inOutage) {
        const cap = cfg.baseDemand * cfg.outageCapacityRatio;
        shipped = Math.min(onHand[t], totalNeeded, cap);
      } else {
        shipped = Math.min(onHand[t], totalNeeded);
      }

      onHand[t] = Math.max(0, onHand[t] - shipped);
      backorder[t] = Math.max(0, totalNeeded - shipped);
      shippedOut[t] = shipped;

      if (t === 'retail') {
        totalRetailDemand += customerDemand;
        totalRetailFulfilled += Math.min(customerDemand, shipped);
      }

      const inTransitSum = pipeline[t].reduce((a, b) => a + b, 0);
      const netInv = onHand[t] - backorder[t];
      const invPosition = netInv + inTransitSum;

      let rawOrder = 0;
      if (policy === 'siloed') {
        forecast[t] = 0.45 * downstreamReq + 0.55 * forecast[t];
        const desiredStock = forecast[t] * (lead + 1.0) + baseSafety;
        const perceivedPos = netInv + 0.4 * inTransitSum;
        rawOrder = Math.max(0, forecast[t] + 0.65 * (desiredStock - perceivedPos));
        rawOrder = Math.min(rawOrder, cfg.baseDemand * 4.5);
      } else if (policy === 'eoq_safety') {
        forecast[t] = 0.25 * downstreamReq + 0.75 * forecast[t];
        const recent = observedHistory[t].slice(-8);
        const localStd = recent.length > 1 ? Math.sqrt(pvariance(recent)) : cfg.demandStd;
        const ss = z * localStd * Math.sqrt(lead);
        const rop = forecast[t] * lead + ss;
        if (invPosition <= rop) {
          const batch = Math.max(forecast[t], 0.55 * eoqBatch);
          rawOrder = Math.min(Math.max(0, rop + batch - invPosition), cfg.baseDemand * 3.0);
        } else {
          rawOrder = 0;
        }
      } else {
        forecast[t] = 0.2 * customerDemand + 0.8 * forecast[t];
        const ss = z * cfg.demandStd * Math.sqrt(lead);
        const baseStock = forecast[t] * (lead + 0.75) + ss;
        rawOrder = Math.max(0, forecast[t] + 0.35 * (baseStock - invPosition));
        rawOrder = Math.min(rawOrder, forecast[t] * 2.0);
      }

      const qty = Math.round(rawOrder * 10) / 10;
      orderPlaced[t] = qty;
      downstreamReq = qty;
    }

    pipeline.retail.push(shippedOut.warehouse);
    pipeline.warehouse.push(shippedOut.factory);
    pipeline.factory.push(shippedOut.supplier);
    const supReplenish = inOutage
      ? orderPlaced.supplier * cfg.outageCapacityRatio
      : orderPlaced.supplier;
    pipeline.supplier.push(supReplenish);

    let weekInv = 0;
    byWeek[week] = {} as Record<TierName, TierSnapshot>;

    for (const t of TIERS) {
      const hCost = onHand[t] * cfg.holdingCost;
      const sCost = backorder[t] * cfg.stockoutCost;
      totalHolding += hCost;
      totalStockout += sCost;
      weekInv += onHand[t];
      if (backorder[t] > maxBackorder) maxBackorder = backorder[t];

      const snap: TierSnapshot = {
        week,
        tier: t,
        customerDemand,
        incomingOrder: incomingOrder[t],
        orderPlaced: orderPlaced[t],
        onHand: Math.round(onHand[t] * 10) / 10,
        backorder: Math.round(backorder[t] * 10) / 10,
        inTransit: Math.round(pipeline[t].reduce((a, b) => a + b, 0) * 10) / 10,
        weeklyCost: Math.round((hCost + sCost) * 100) / 100,
      };
      snapshots.push(snap);
      byWeek[week][t] = snap;
    }

    factoryOrders.push(orderPlaced.factory);
    invTotals.push(weekInv);
  }

  const demandVar = Math.max(pvariance(demands), 1e-6);
  const factoryVar = pvariance(factoryOrders);
  const bullwhipRatio = Math.round((factoryVar / demandVar) * 100) / 100;
  const fillRatePct = Math.round((totalRetailFulfilled / Math.max(totalRetailDemand, 1e-6)) * 1000) / 10;
  const avgDailyDemand = Math.max(mean(demands) / 7, 1e-6);
  const avgInventoryDays = Math.round((mean(invTotals) / 4 / avgDailyDemand) * 10) / 10;

  return {
    policy,
    metrics: {
      totalCost: Math.round((totalHolding + totalStockout) * 100) / 100,
      holdingCostTotal: Math.round(totalHolding * 100) / 100,
      stockoutCostTotal: Math.round(totalStockout * 100) / 100,
      fillRatePct,
      bullwhipRatio,
      avgInventoryDays,
      maxBackorder: Math.round(maxBackorder * 10) / 10,
      eoqBatch: Math.round(eoqBatch * 10) / 10,
      safetyStock: Math.round(baseSafety * 10) / 10,
    },
    snapshots,
    byWeek,
  };
}

export function comparePolicies(cfg: ScenarioConfig): ComparisonResult {
  const demands = generateDemandSeries(cfg);
  const policies: Record<PolicyName, PolicyResult> = {
    siloed: runPolicy(cfg, 'siloed', demands),
    eoq_safety: runPolicy(cfg, 'eoq_safety', demands),
    shared_pos: runPolicy(cfg, 'shared_pos', demands),
  };
  const siloedCost = policies.siloed.metrics.totalCost;
  const sharedCost = policies.shared_pos.metrics.totalCost;
  const costSaved = Math.round((siloedCost - sharedCost) * 100) / 100;
  const costSavedPct = Math.round((costSaved / Math.max(siloedCost, 1e-6)) * 1000) / 10;
  return {
    demands,
    policies,
    misSavings: { costSaved, costSavedPct },
  };
}

export function runMonteCarlo(cfg: ScenarioConfig, trials = 200): MonteCarloSummary {
  const buckets: Record<PolicyName, { cost: number[]; bw: number[]; fill: number[] }> = {
    siloed: { cost: [], bw: [], fill: [] },
    eoq_safety: { cost: [], bw: [], fill: [] },
    shared_pos: { cost: [], bw: [], fill: [] },
  };

  for (let i = 0; i < trials; i++) {
    const trialCfg: ScenarioConfig = { ...cfg, seed: cfg.seed + i * 17 };
    const demands = generateDemandSeries(trialCfg);
    for (const p of ['siloed', 'eoq_safety', 'shared_pos'] as PolicyName[]) {
      const r = runPolicy(trialCfg, p, demands);
      buckets[p].cost.push(r.metrics.totalCost);
      buckets[p].bw.push(r.metrics.bullwhipRatio);
      buckets[p].fill.push(r.metrics.fillRatePct);
    }
  }

  const pct = (arr: number[], q: number) => {
    const sorted = [...arr].sort((a, b) => a - b);
    const idx = Math.min(sorted.length - 1, Math.max(0, Math.round(q * (sorted.length - 1))));
    return Math.round(sorted[idx]);
  };

  return {
    trials,
    policies: {
      siloed: {
        costP50: pct(buckets.siloed.cost, 0.5),
        costP95: pct(buckets.siloed.cost, 0.95),
        bullwhipMean: Math.round(mean(buckets.siloed.bw) * 100) / 100,
        fillRateMean: Math.round(mean(buckets.siloed.fill) * 10) / 10,
      },
      eoq_safety: {
        costP50: pct(buckets.eoq_safety.cost, 0.5),
        costP95: pct(buckets.eoq_safety.cost, 0.95),
        bullwhipMean: Math.round(mean(buckets.eoq_safety.bw) * 100) / 100,
        fillRateMean: Math.round(mean(buckets.eoq_safety.fill) * 10) / 10,
      },
      shared_pos: {
        costP50: pct(buckets.shared_pos.cost, 0.5),
        costP95: pct(buckets.shared_pos.cost, 0.95),
        bullwhipMean: Math.round(mean(buckets.shared_pos.bw) * 100) / 100,
        fillRateMean: Math.round(mean(buckets.shared_pos.fill) * 10) / 10,
      },
    },
  };
}

export function buildSnapshotsCsv(comparison: ComparisonResult): string {
  const header =
    'scenario,policy,week,tier,customer_demand,incoming_order,order_placed,on_hand,backorder,in_transit,weekly_cost';
  const rows: string[] = [header];
  for (const p of ['siloed', 'eoq_safety', 'shared_pos'] as PolicyName[]) {
    for (const s of comparison.policies[p].snapshots) {
      rows.push(
        `web_session,${p},${s.week},${s.tier},${s.customerDemand},${s.incomingOrder},${s.orderPlaced},${s.onHand},${s.backorder},${s.inTransit},${s.weeklyCost}`
      );
    }
  }
  return rows.join('\n');
}
