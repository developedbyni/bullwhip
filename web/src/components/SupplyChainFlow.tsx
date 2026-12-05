import { AlertTriangle, ArrowRight, Factory, Package, Store, Truck } from 'lucide-react';
import { FLOW_TIERS, POLICY_META, type PolicyResult, type ScenarioConfig, type TierName } from '../sim/simulator';

interface Props {
  result: PolicyResult;
  week: number;
  config: ScenarioConfig;
}

const TIER_INFO: Record<TierName, { title: string; role: string }> = {
  supplier: { title: 'Supplier', role: 'Tier-1 Raw' },
  factory: { title: 'Factory', role: 'Assembly' },
  warehouse: { title: 'Warehouse', role: 'Regional DC' },
  retail: { title: 'Retail', role: 'POS Demand' },
};

function TierIcon({ tier }: { tier: TierName }) {
  const cls = 'w-4 h-4 text-[#555963]';
  if (tier === 'supplier') return <Truck className={cls} />;
  if (tier === 'factory') return <Factory className={cls} />;
  if (tier === 'warehouse') return <Package className={cls} />;
  return <Store className={cls} />;
}

export function SupplyChainFlow({ result, week, config }: Props) {
  const weekData = result.byWeek[week];
  if (!weekData) return null;

  const accent = POLICY_META[result.policy].color;
  const inShock =
    config.shockEnabled && week >= config.shockWeek && week < config.shockWeek + config.shockDuration;
  const inOutage =
    config.outageEnabled && week >= config.outageWeek && week < config.outageWeek + config.outageDuration;

  const maxStock = Math.max(config.baseDemand * (config.leadTimeWeeks + 2.5), 300);

  return (
    <div className="rounded-xl border border-[#E2E0D8] bg-[#FFFFFF] p-5 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
        <div>
          <h2 className="text-sm font-semibold text-[#18191B] tracking-tight">
            Echelon flow · Week {week} of {config.weeks}
          </h2>
          <p className="text-xs text-[#646873] mt-0.5">
            {POLICY_META[result.policy].description}
          </p>
        </div>
        <div className="flex items-center gap-2 text-[11px] font-mono">
          {inShock && (
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#FDF0EC] text-[#B33D25] border border-[#E8B8AC]">
              <AlertTriangle className="w-3 h-3" /> Shock {config.shockMultiplier}x
            </span>
          )}
          {inOutage && (
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#FDF0EC] text-[#B33D25] border border-[#E8B8AC]">
              <AlertTriangle className="w-3 h-3" /> Supplier cap {Math.round(config.outageCapacityRatio * 100)}%
            </span>
          )}
          <span className="px-2.5 py-1 rounded-md bg-[#F5F4F0] text-[#363940] border border-[#E2E0D8]">
            POS {weekData.retail.customerDemand} u
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-4 gap-3 items-stretch">
        {FLOW_TIERS.map((tier, idx) => {
          const snap = weekData[tier];
          const fillPct = Math.min(100, (snap.onHand / maxStock) * 100);
          const hasBackorder = snap.backorder > 0.5;
          const isOutageNode = tier === 'supplier' && inOutage;
          const isShockNode = tier === 'retail' && inShock;

          return (
            <div key={tier} className="relative flex items-stretch">
              <div
                className={`flex-1 rounded-xl border p-3.5 transition-colors ${
                  isOutageNode || hasBackorder
                    ? 'border-[#C84B31]/50 bg-[#FDF5F3]'
                    : isShockNode
                      ? 'border-[#2B5B84]/45 bg-[#F2F6FA]'
                      : 'border-[#E5E3DC] bg-[#FAF9F6]'
                }`}
              >
                <div className="flex items-center justify-between mb-2.5">
                  <div className="flex items-center gap-2">
                    <TierIcon tier={tier} />
                    <div>
                      <div className="text-xs font-semibold text-[#18191B]">{TIER_INFO[tier].title}</div>
                      <div className="text-[10px] text-[#646873]">{TIER_INFO[tier].role}</div>
                    </div>
                  </div>
                  <span className="text-[11px] font-mono text-[#555963]">
                    ${snap.weeklyCost.toFixed(0)}/w
                  </span>
                </div>

                <div className="space-y-2">
                  <div>
                    <div className="flex justify-between text-[11px] mb-1">
                      <span className="text-[#646873]">On hand</span>
                      <span className="font-mono font-medium text-[#18191B]">{snap.onHand} u</span>
                    </div>
                    <div className="h-1.5 rounded-full bg-[#E6E4DC] overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all duration-200"
                        style={{ width: `${fillPct}%`, backgroundColor: hasBackorder ? '#C84B31' : accent }}
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2 pt-1 text-[11px]">
                    <div className="rounded-lg bg-[#FFFFFF] border border-[#EAE8E1] px-2 py-1.5">
                      <div className="text-[#646873] text-[10px]">Ordered</div>
                      <div className="font-mono font-medium text-[#18191B]">{snap.orderPlaced}</div>
                    </div>
                    <div className="rounded-lg bg-[#FFFFFF] border border-[#EAE8E1] px-2 py-1.5">
                      <div className="text-[#646873] text-[10px]">In transit</div>
                      <div className="font-mono font-medium text-[#2B5B84]">{snap.inTransit}</div>
                    </div>
                  </div>

                  {hasBackorder && (
                    <div className="rounded-lg bg-[#FDF0EC] border border-[#E8B8AC] px-2 py-1 text-[11px] font-mono text-[#B33D25] flex justify-between">
                      <span>Backorder</span>
                      <span>{snap.backorder} u</span>
                    </div>
                  )}
                </div>
              </div>

              {idx < FLOW_TIERS.length - 1 && (
                <div className="hidden md:flex items-center justify-center w-5 -mx-1 z-10 text-[#9DA0A8]">
                  <ArrowRight className="w-3.5 h-3.5" />
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
