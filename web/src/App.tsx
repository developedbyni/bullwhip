import { Download, Github, Pause, Play, RotateCcw, Shuffle } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { BullwhipChart } from './components/BullwhipChart';
import { PolicyComparison } from './components/PolicyComparison';
import { SupplyChainFlow } from './components/SupplyChainFlow';
import {
  DEFAULT_SCENARIO,
  PRESET_SCENARIOS,
  buildSnapshotsCsv,
  comparePolicies,
  runMonteCarlo,
  type MonteCarloSummary,
  type PolicyName,
  type ScenarioConfig,
} from './sim/simulator';

export default function App() {
  const [config, setConfig] = useState<ScenarioConfig>(DEFAULT_SCENARIO);
  const [activePolicy, setActivePolicy] = useState<PolicyName>('siloed');
  const [week, setWeek] = useState<number>(18);
  const [playing, setPlaying] = useState<boolean>(false);
  const [monteCarlo, setMonteCarlo] = useState<MonteCarloSummary | null>(null);

  const comparison = useMemo(() => comparePolicies(config), [config]);
  const activeResult = comparison.policies[activePolicy];

  useEffect(() => {
    if (!playing) return;
    const timer = window.setInterval(() => {
      setWeek((w) => (w >= config.weeks ? 1 : w + 1));
    }, 260);
    return () => window.clearInterval(timer);
  }, [playing, config.weeks]);

  const updateCfg = <K extends keyof ScenarioConfig>(key: K, value: ScenarioConfig[K]) => {
    setConfig((prev) => ({ ...prev, [key]: value }));
    setMonteCarlo(null);
  };

  const handleExportCsv = () => {
    const csv = buildSnapshotsCsv(comparison);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `bullwhip_${activePolicy}_w${config.weeks}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="min-h-screen bg-[#F5F4F0] text-[#18191B]">
      <header className="border-b border-[#E2E0D8] bg-[#FFFFFF]/95 backdrop-blur sticky top-0 z-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-4">
          <div className="flex items-baseline gap-3">
            <span className="font-mono font-semibold text-base tracking-tight text-[#18191B]">
              bullwhip
            </span>
            <span className="hidden sm:inline text-xs text-[#646873]">
              4-tier supply chain &amp; bullwhip simulator
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setMonteCarlo(runMonteCarlo(config, 200))}
              className="px-3 py-1.5 rounded-lg border border-[#D8D5CC] bg-[#FFFFFF] hover:bg-[#F2F0EA] text-xs font-medium text-[#18191B] inline-flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              <Shuffle className="w-3.5 h-3.5 text-[#2E7D5B]" />
              <span>200x Monte Carlo</span>
            </button>
            <button
              type="button"
              onClick={handleExportCsv}
              className="px-3 py-1.5 rounded-lg border border-[#D8D5CC] bg-[#FFFFFF] hover:bg-[#F2F0EA] text-xs font-medium text-[#18191B] inline-flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              <Download className="w-3.5 h-3.5 text-[#2B5B84]" />
              <span>Export CSV</span>
            </button>
            <a
              href="https://github.com/developedbyni/bullwhip"
              target="_blank"
              rel="noreferrer"
              className="p-1.5 rounded-lg border border-[#D8D5CC] bg-[#FFFFFF] hover:bg-[#F2F0EA] text-[#555963] hover:text-[#18191B] transition-colors"
              aria-label="GitHub repository"
            >
              <Github className="w-4 h-4" />
            </a>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-6 grid grid-cols-1 lg:grid-cols-12 gap-5">
        <aside className="lg:col-span-3 space-y-4">
          <div className="rounded-xl border border-[#E2E0D8] bg-[#FFFFFF] p-4 space-y-3 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
            <div className="text-xs font-semibold text-[#18191B]">Scenarios</div>
            <div className="grid grid-cols-1 gap-1.5">
              {PRESET_SCENARIOS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => {
                    setConfig((prev) => ({ ...prev, ...preset.patch }));
                    setMonteCarlo(null);
                  }}
                  className="text-left px-3 py-2 rounded-lg border border-[#E5E3DC] bg-[#FAF9F6] hover:border-[#B9B6AC] hover:bg-[#F2F0EA] text-xs text-[#2A2C30] transition-colors cursor-pointer"
                >
                  {preset.name}
                </button>
              ))}
            </div>
          </div>

          <div className="rounded-xl border border-[#E2E0D8] bg-[#FFFFFF] p-4 space-y-4 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[#18191B]">Disruptions</span>
              <button
                type="button"
                onClick={() => {
                  setConfig(DEFAULT_SCENARIO);
                  setMonteCarlo(null);
                }}
                className="text-[11px] text-[#646873] hover:text-[#18191B] inline-flex items-center gap-1 cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" /> Reset
              </button>
            </div>

            <div className="space-y-2.5 text-xs">
              <label className="flex items-center justify-between cursor-pointer">
                <span className="text-[#363940]">Demand shock (w{config.shockWeek})</span>
                <input
                  type="checkbox"
                  checked={config.shockEnabled}
                  onChange={(e) => updateCfg('shockEnabled', e.target.checked)}
                />
              </label>
              {config.shockEnabled && (
                <div>
                  <div className="flex justify-between text-[11px] text-[#646873] mb-1">
                    <span>Multiplier</span>
                    <span className="font-mono font-medium text-[#18191B]">
                      {config.shockMultiplier.toFixed(2)}x
                    </span>
                  </div>
                  <input
                    type="range"
                    min="1.2"
                    max="2.6"
                    step="0.05"
                    value={config.shockMultiplier}
                    onChange={(e) => updateCfg('shockMultiplier', Number(e.target.value))}
                    className="w-full"
                  />
                </div>
              )}

              <label className="flex items-center justify-between pt-2.5 border-t border-[#ECEAE3] cursor-pointer">
                <span className="text-[#363940]">Supplier outage (w{config.outageWeek})</span>
                <input
                  type="checkbox"
                  checked={config.outageEnabled}
                  onChange={(e) => updateCfg('outageEnabled', e.target.checked)}
                />
              </label>
              {config.outageEnabled && (
                <div>
                  <div className="flex justify-between text-[11px] text-[#646873] mb-1">
                    <span>Remaining capacity</span>
                    <span className="font-mono font-medium text-[#18191B]">
                      {Math.round(config.outageCapacityRatio * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min="0.1"
                    max="0.7"
                    step="0.05"
                    value={config.outageCapacityRatio}
                    onChange={(e) => updateCfg('outageCapacityRatio', Number(e.target.value))}
                    className="w-full"
                  />
                </div>
              )}
            </div>
          </div>

          <div className="rounded-xl border border-[#E2E0D8] bg-[#FFFFFF] p-4 space-y-3.5 text-xs shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
            <div className="text-xs font-semibold text-[#18191B]">Parameters</div>

            <div>
              <div className="flex justify-between text-[11px] text-[#646873] mb-1">
                <span>Lead time per tier</span>
                <span className="font-mono font-medium text-[#18191B]">{config.leadTimeWeeks}w</span>
              </div>
              <input
                type="range"
                min="1"
                max="5"
                step="1"
                value={config.leadTimeWeeks}
                onChange={(e) => updateCfg('leadTimeWeeks', Number(e.target.value))}
                className="w-full"
              />
            </div>

            <div>
              <div className="flex justify-between text-[11px] text-[#646873] mb-1">
                <span>Demand volatility (sigma)</span>
                <span className="font-mono font-medium text-[#18191B]">{config.demandStd} u</span>
              </div>
              <input
                type="range"
                min="4"
                max="30"
                step="1"
                value={config.demandStd}
                onChange={(e) => updateCfg('demandStd', Number(e.target.value))}
                className="w-full"
              />
            </div>

            <div>
              <div className="flex justify-between text-[11px] text-[#646873] mb-1">
                <span>Stockout penalty</span>
                <span className="font-mono font-medium text-[#18191B]">${config.stockoutCost}/u</span>
              </div>
              <input
                type="range"
                min="2"
                max="20"
                step="1"
                value={config.stockoutCost}
                onChange={(e) => updateCfg('stockoutCost', Number(e.target.value))}
                className="w-full"
              />
            </div>

            <div>
              <div className="flex justify-between text-[11px] text-[#646873] mb-1">
                <span>Service level target</span>
                <span className="font-mono font-medium text-[#18191B]">
                  {Math.round(config.serviceLevel * 100)}%
                </span>
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {[0.9, 0.95, 0.99].map((sl) => (
                  <button
                    key={sl}
                    type="button"
                    onClick={() => updateCfg('serviceLevel', sl)}
                    className={`py-1 rounded-md font-mono text-[11px] border cursor-pointer transition-colors ${
                      config.serviceLevel === sl
                        ? 'border-[#2E7D5B] bg-[#2E7D5B]/10 text-[#1F5A40] font-medium'
                        : 'border-[#E2E0D8] bg-[#FAF9F6] text-[#646873] hover:text-[#18191B]'
                    }`}
                  >
                    {Math.round(sl * 100)}%
                  </button>
                ))}
              </div>
            </div>
          </div>
        </aside>

        <section className="lg:col-span-9 space-y-4">
          <PolicyComparison
            comparison={comparison}
            activePolicy={activePolicy}
            onSelectPolicy={setActivePolicy}
            monteCarlo={monteCarlo}
          />

          <div className="rounded-xl border border-[#E2E0D8] bg-[#FFFFFF] px-4 py-3 flex items-center gap-3 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
            <button
              type="button"
              onClick={() => setPlaying((p) => !p)}
              className="px-3 py-1.5 rounded-lg bg-[#18191B] hover:bg-[#2F3238] text-xs font-medium text-[#FFFFFF] inline-flex items-center gap-1.5 cursor-pointer shrink-0 transition-colors"
            >
              {playing ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              <span>{playing ? 'Pause' : 'Play'}</span>
            </button>
            <input
              type="range"
              min="1"
              max={config.weeks}
              value={week}
              onChange={(e) => {
                setPlaying(false);
                setWeek(Number(e.target.value));
              }}
              className="flex-1"
            />
            <span className="font-mono text-xs text-[#4C505B] w-16 text-right">
              Week {week}
            </span>
          </div>

          <SupplyChainFlow result={activeResult} week={week} config={config} />

          <BullwhipChart
            result={activeResult}
            demands={comparison.demands}
            week={week}
            config={config}
            onSelectWeek={(w) => {
              setPlaying(false);
              setWeek(w);
            }}
          />
        </section>
      </main>
    </div>
  );
}
