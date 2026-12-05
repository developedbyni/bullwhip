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
              className={`text-left rounded-xl border p-4 transition-all cursor-pointer shadow-[0_1px_2px_rgba(0,0,0,0.03)] ${
                isActive
                  ? 'border-[#18191B] bg-[#FFFFFF] ring-1 ring-[#18191B]/10'
                  : 'border-[#E2E0D8] bg-[#FFFFFF] hover:border-[#B9B6AC]'
              }`}
            >
              <div className="flex items-center justify-between mb-2">
                <span className="inline-flex items-center gap-2 text-xs font-semibold text-[#18191B]">
                  <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: meta.color }} />
                  {meta.label}
                </span>
                {isActive && (
                  <span className="text-[10px] font-mono px-2 py-0.5 rounded-md bg-[#18191B] text-[#FFFFFF]">
                    Active
                  </span>
                )}
              </div>

              <div className="text-2xl font-semibold tracking-tight text-[#18191B] font-mono">
                ${Math.round(m.totalCost).toLocaleString()}
              </div>
              <div className="h-1.5 rounded-full bg-[#ECEAE3] overflow-hidden mt-2 mb-3">
                <div
                  className="h-full rounded-full"
                  style={{ width: `${costWidth}%`, backgroundColor: meta.color }}
                />
              </div>

              <div className="grid grid-cols-3 gap-2 text-[11px]">
                <div>
                  <div className="text-[#646873]">Bullwhip</div>
                  <div className="font-mono font-medium text-[#18191B]">{m.bullwhipRatio.toFixed(2)}x</div>
                </div>
                <div>
                  <div className="text-[#646873]">Fill rate</div>
                  <div className="font-mono font-medium text-[#18191B]">{m.fillRatePct.toFixed(1)}%</div>
                </div>
                <div>
                  <div className="text-[#646873]">Inv. days</div>
                  <div className="font-mono font-medium text-[#18191B]">{m.avgInventoryDays}d</div>
                </div>
              </div>
            </button>
          );
        })}
      </div>

      <div className="rounded-xl border border-[#2E7D5B]/25 bg-[#EEF6F1] px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
        <span className="text-[#1F4A37]">
          Sharing retail POS demand cuts total supply chain cost by{' '}
          <strong className="font-mono text-[#133526]">
            ${Math.round(comparison.misSavings.costSaved).toLocaleString()} ({comparison.misSavings.costSavedPct}%)
          </strong>{' '}
          vs siloed ordering, dropping factory order variance from{' '}
          <span className="font-mono font-semibold text-[#C84B31]">
            {comparison.policies.siloed.metrics.bullwhipRatio.toFixed(2)}x
          </span>{' '}
          to{' '}
          <span className="font-mono font-semibold text-[#2E7D5B]">
            {comparison.policies.shared_pos.metrics.bullwhipRatio.toFixed(2)}x
          </span>
          .
        </span>
        <span className="font-mono text-[11px] text-[#35634E]">
          EOQ {comparison.policies.eoq_safety.metrics.eoqBatch} u · SS {comparison.policies.eoq_safety.metrics.safetyStock} u
        </span>
      </div>

      {monteCarlo && (
        <div className="rounded-xl border border-[#E2E0D8] bg-[#FFFFFF] p-4 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-xs font-semibold text-[#18191B]">
              Monte Carlo stress test ({monteCarlo.trials} demand paths)
            </h3>
            <span className="text-[11px] font-mono text-[#646873]">p50 median vs p95 tail</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="text-[#646873] border-b border-[#E2E0D8]">
                  <th className="text-left py-2 font-medium">Policy</th>
                  <th className="text-right py-2 font-medium">p50 cost</th>
                  <th className="text-right py-2 font-medium">p95 tail cost</th>
                  <th className="text-right py-2 font-medium">Mean bullwhip</th>
                  <th className="text-right py-2 font-medium">Mean fill rate</th>
                </tr>
              </thead>
              <tbody className="font-mono">
                {POLICIES.map((p) => {
                  const row = monteCarlo.policies[p];
                  return (
                    <tr key={p} className="border-b border-[#F0EFEA] last:border-none">
                      <td className="py-2 font-sans font-medium text-[#18191B]">{POLICY_META[p].label}</td>
                      <td className="py-2 text-right text-[#18191B]">${row.costP50.toLocaleString()}</td>
                      <td className="py-2 text-right text-[#C84B31]">${row.costP95.toLocaleString()}</td>
                      <td className="py-2 text-right text-[#4C505B]">{row.bullwhipMean.toFixed(2)}x</td>
                      <td className="py-2 text-right text-[#2E7D5B]">{row.fillRateMean.toFixed(1)}%</td>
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
