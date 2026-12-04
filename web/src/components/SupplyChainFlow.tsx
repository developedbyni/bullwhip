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
  const cls = 'w-4 h-4 text-[#A7A5A0]';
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
    <div className="rounded-2xl border border-[#242730] bg-[#16181D] p-5">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
        <div>
          <h2 className="text-sm font-medium text-[#EDEAE2] tracking-tight">
            echelon flow / week {week} of {config.weeks}
          </h2>
          <p className="text-xs text-[#8D909A] mt-0.5">
            {POLICY_META[result.policy].description}
          </p>
        </div>
        <div className="flex items-center gap-2 text-[11px] font-mono">
          {inShock && (
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#D68C80]/15 text-[#E8A598] border border-[#D68C80]/30">
              <AlertTriangle className="w-3 h-3" /> demand shock {config.shockMultiplier}x
            </span>
          )}
          {inOutage && (
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#D68C80]/15 text-[#E8A598] border border-[#D68C80]/30">
              <AlertTriangle className="w-3 h-3" /> supplier cap {Math.round(config.outageCapacityRatio * 100)}%
            </span>
          )}
          <span className="px-2.5 py-1 rounded-full bg-[#1E2128] text-[#B8B6B0] border border-[#2B2F3A]">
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
                    ? 'border-[#D68C80]/45 bg-[#1C1819]'
                    : isShockNode
                      ? 'border-[#95A5C6]/45 bg-[#171A21]'
                      : 'border-[#252933] bg-[#121419]'
                }`}
              >
                <div className="flex items-center justify-between mb-2.5">
                  <div className="flex items-center gap-2">
                    <TierIcon tier={tier} />
                    <div>
                      <div className="text-xs font-semibold text-[#EDEAE2]">{TIER_INFO[tier].title}</div>
                      <div className="text-[10px] text-[#7E828E]">{TIER_INFO[tier].role}</div>
                    </div>
                  </div>
                  <span className="text-[11px] font-mono text-[#A6A49E]">
                    ${snap.weeklyCost.toFixed(0)}/w
                  </span>
                </div>

                <div className="space-y-2">
                  <div>
                    <div className="flex justify-between text-[11px] mb-1">
                      <span className="text-[#8D909A]">on hand</span>
                      <span className="font-mono text-[#EDEAE2]">{snap.onHand} u</span>
                    </div>
                    <div className="h-1.5 rounded-full bg-[#22252E] overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all duration-200"
                        style={{ width: `${fillPct}%`, backgroundColor: hasBackorder ? '#D68C80' : accent }}
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2 pt-1 text-[11px]">
                    <div className="rounded-lg bg-[#181B22] px-2 py-1.5">
                      <div className="text-[#7E828E] text-[10px]">ordered</div>
                      <div className="font-mono text-[#EDEAE2]">{snap.orderPlaced}</div>
                    </div>
                    <div className="rounded-lg bg-[#181B22] px-2 py-1.5">
                      <div className="text-[#7E828E] text-[10px]">in transit</div>
                      <div className="font-mono text-[#95A5C6]">{snap.inTransit}</div>
                    </div>
                  </div>

                  {hasBackorder && (
                    <div className="rounded-lg bg-[#D68C80]/12 border border-[#D68C80]/25 px-2 py-1 text-[11px] font-mono text-[#E8A598] flex justify-between">
                      <span>backorder</span>
                      <span>{snap.backorder} u</span>
                    </div>
                  )}
                </div>
              </div>

              {idx < FLOW_TIERS.length - 1 && (
                <div className="hidden md:flex items-center justify-center w-5 -mx-1 z-10 text-[#4C5160]">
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
