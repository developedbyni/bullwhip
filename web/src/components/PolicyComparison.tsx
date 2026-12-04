import {
  POLICY_META,
  type ComparisonResult,
  type MonteCarloSummary,
  type PolicyName,
} from '../sim/simulator';

interface Props {
  comparison: ComparisonResult;
  activePolicy: PolicyName;
  onSelectPolicy: (p: PolicyName) => void;
  monteCarlo: MonteCarloSummary | null;
}

const POLICIES: PolicyName[] = ['siloed', 'eoq_safety', 'shared_pos'];

export function PolicyComparison({ comparison, activePolicy, onSelectPolicy, monteCarlo }: Props) {
  const maxCost = Math.max(...POLICIES.map((p) => comparison.policies[p].metrics.totalCost), 1);

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        {POLICIES.map((p) => {
          const meta = POLICY_META[p];
          const m = comparison.policies[p].metrics;
          const isActive = activePolicy === p;
          const costWidth = Math.max(8, (m.totalCost / maxCost) * 100);

          return (
            <button
              key={p}
              type="button"
              onClick={() => onSelectPolicy(p)}
              className={`text-left rounded-2xl border p-4 transition-all cursor-pointer ${
                isActive
                  ? 'border-[#EDEAE2]/35 bg-[#1B1E25]'
                  : 'border-[#242730] bg-[#16181D] hover:border-[#343846]'
              }`}
            >
              <div className="flex items-center justify-between mb-2">
                <span className="inline-flex items-center gap-2 text-xs font-medium text-[#EDEAE2]">
                  <span className="w-2 h-2 rounded-full" style={{ backgroundColor: meta.color }} />
                  {meta.label}
                </span>
                {isActive && (
                  <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-[#262A34] text-[#EDEAE2]">
                    viewing
                  </span>
                )}
              </div>

              <div className="text-2xl font-semibold tracking-tight text-[#EDEAE2] font-mono">
                ${Math.round(m.totalCost).toLocaleString()}
              </div>
              <div className="h-1.5 rounded-full bg-[#22252E] overflow-hidden mt-2 mb-3">
                <div
                  className="h-full rounded-full"
                  style={{ width: `${costWidth}%`, backgroundColor: meta.color }}
                />
              </div>

              <div className="grid grid-cols-3 gap-2 text-[11px]">
                <div>
                  <div className="text-[#7E828E]">bullwhip</div>
                  <div className="font-mono text-[#EDEAE2]">{m.bullwhipRatio.toFixed(2)}x</div>
                </div>
                <div>
                  <div className="text-[#7E828E]">fill rate</div>
                  <div className="font-mono text-[#EDEAE2]">{m.fillRatePct.toFixed(1)}%</div>
                </div>
                <div>
                  <div className="text-[#7E828E]">inv days</div>
                  <div className="font-mono text-[#EDEAE2]">{m.avgInventoryDays}d</div>
                </div>
              </div>
            </button>
          );
        })}
      </div>

      <div className="rounded-xl border border-[#9FB898]/25 bg-[#151A16] px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
        <span className="text-[#C8D6C3]">
          MIS real-time POS sharing cuts total supply chain cost by{' '}
          <strong className="font-mono text-[#EDEAE2]">
            ${Math.round(comparison.misSavings.costSaved).toLocaleString()} ({comparison.misSavings.costSavedPct}%)
          </strong>{' '}
          vs siloed ordering, while dropping factory order variance from{' '}
          <span className="font-mono text-[#E8A598]">
            {comparison.policies.siloed.metrics.bullwhipRatio.toFixed(2)}x
          </span>{' '}
          to{' '}
          <span className="font-mono text-[#9FB898]">
            {comparison.policies.shared_pos.metrics.bullwhipRatio.toFixed(2)}x
          </span>
          .
        </span>
        <span className="font-mono text-[11px] text-[#8FA78A]">
          EOQ {comparison.policies.eoq_safety.metrics.eoqBatch} u / SS {comparison.policies.eoq_safety.metrics.safetyStock} u
        </span>
      </div>

      {monteCarlo && (
        <div className="rounded-2xl border border-[#242730] bg-[#16181D] p-4">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-xs font-medium text-[#EDEAE2]">
              monte carlo stress test ({monteCarlo.trials} randomized demand paths)
            </h3>
            <span className="text-[11px] font-mono text-[#8D909A]">p50 median vs p95 tail risk</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="text-[#7E828E] border-b border-[#242730]">
                  <th className="text-left py-2 font-normal">policy</th>
                  <th className="text-right py-2 font-normal">p50 cost</th>
                  <th className="text-right py-2 font-normal">p95 tail cost</th>
                  <th className="text-right py-2 font-normal">mean bullwhip</th>
                  <th className="text-right py-2 font-normal">mean fill rate</th>
                </tr>
              </thead>
              <tbody className="font-mono">
                {POLICIES.map((p) => {
                  const row = monteCarlo.policies[p];
                  return (
                    <tr key={p} className="border-b border-[#1E2129] last:border-none">
                      <td className="py-2 font-sans text-[#EDEAE2]">{POLICY_META[p].label}</td>
                      <td className="py-2 text-right text-[#EDEAE2]">${row.costP50.toLocaleString()}</td>
                      <td className="py-2 text-right text-[#E8A598]">${row.costP95.toLocaleString()}</td>
                      <td className="py-2 text-right text-[#B8B6B0]">{row.bullwhipMean.toFixed(2)}x</td>
                      <td className="py-2 text-right text-[#9FB898]">{row.fillRateMean.toFixed(1)}%</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
