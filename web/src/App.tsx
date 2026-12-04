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
    <div className="min-h-screen bg-[#111215] text-[#EDEAE2]">
      <header className="border-b border-[#22252E] bg-[#111215]/90 backdrop-blur sticky top-0 z-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-4">
          <div className="flex items-baseline gap-3">
            <span className="font-serif-soft italic text-xl text-[#EDEAE2]">bullwhip.</span>
            <span className="hidden sm:inline text-xs text-[#8D909A]">
              4-tier supply chain digital twin &amp; MIS visibility sandbox
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setMonteCarlo(runMonteCarlo(config, 200))}
              className="px-3 py-1.5 rounded-lg border border-[#2C303B] bg-[#181A20] hover:bg-[#20232C] text-xs text-[#EDEAE2] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Shuffle className="w-3.5 h-3.5 text-[#9FB898]" />
              <span>200x Monte Carlo</span>
            </button>
            <button
              type="button"
              onClick={handleExportCsv}
              className="px-3 py-1.5 rounded-lg border border-[#2C303B] bg-[#181A20] hover:bg-[#20232C] text-xs text-[#EDEAE2] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 text-[#95A5C6]" />
              <span>CSV</span>
            </button>
            <a
              href="https://github.com/developedbyni/bullwhip"
              target="_blank"
              rel="noreferrer"
              className="p-1.5 rounded-lg border border-[#2C303B] bg-[#181A20] hover:bg-[#20232C] text-[#A6A49E] hover:text-[#EDEAE2]"
              aria-label="GitHub repository"
            >
              <Github className="w-4 h-4" />
            </a>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-6 grid grid-cols-1 lg:grid-cols-12 gap-5">
        <aside className="lg:col-span-3 space-y-4">
          <div className="rounded-2xl border border-[#242730] bg-[#16181D] p-4 space-y-3">
            <div className="text-xs font-medium text-[#EDEAE2]">scenarios</div>
            <div className="grid grid-cols-1 gap-1.5">
              {PRESET_SCENARIOS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => {
                    setConfig((prev) => ({ ...prev, ...preset.patch }));
                    setMonteCarlo(null);
                  }}
                  className="text-left px-3 py-2 rounded-lg border border-[#252933] bg-[#121419] hover:border-[#393E4D] text-xs text-[#D8D4CB] transition-colors cursor-pointer"
                >
                  {preset.name}
                </button>
              ))}
            </div>
          </div>

          <div className="rounded-2xl border border-[#242730] bg-[#16181D] p-4 space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-[#EDEAE2]">disruptions</span>
              <button
                type="button"
                onClick={() => {
                  setConfig(DEFAULT_SCENARIO);
                  setMonteCarlo(null);
                }}
                className="text-[11px] text-[#8D909A] hover:text-[#EDEAE2] inline-flex items-center gap-1 cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" /> reset
              </button>
            </div>

            <div className="space-y-2.5 text-xs">
              <label className="flex items-center justify-between cursor-pointer">
                <span className="text-[#C8C5BD]">Demand shock (w{config.shockWeek})</span>
                <input
                  type="checkbox"
                  checked={config.shockEnabled}
                  onChange={(e) => updateCfg('shockEnabled', e.target.checked)}
                />
              </label>
              {config.shockEnabled && (
                <div>
                  <div className="flex justify-between text-[11px] text-[#8D909A] mb-1">
                    <span>multiplier</span>
                    <span className="font-mono text-[#EDEAE2]">{config.shockMultiplier.toFixed(2)}x</span>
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

              <label className="flex items-center justify-between pt-2 border-t border-[#22252E] cursor-pointer">
                <span className="text-[#C8C5BD]">Supplier outage (w{config.outageWeek})</span>
                <input
                  type="checkbox"
                  checked={config.outageEnabled}
                  onChange={(e) => updateCfg('outageEnabled', e.target.checked)}
                />
              </label>
              {config.outageEnabled && (
                <div>
                  <div className="flex justify-between text-[11px] text-[#8D909A] mb-1">
                    <span>remaining capacity</span>
                    <span className="font-mono text-[#EDEAE2]">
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

          <div className="rounded-2xl border border-[#242730] bg-[#16181D] p-4 space-y-3.5 text-xs">
            <div className="text-xs font-medium text-[#EDEAE2]">parameters</div>

            <div>
              <div className="flex justify-between text-[11px] text-[#8D909A] mb-1">
                <span>lead time per tier</span>
                <span className="font-mono text-[#EDEAE2]">{config.leadTimeWeeks}w</span>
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
              <div className="flex justify-between text-[11px] text-[#8D909A] mb-1">
                <span>demand volatility (sigma)</span>
                <span className="font-mono text-[#EDEAE2]">{config.demandStd} u</span>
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
              <div className="flex justify-between text-[11px] text-[#8D909A] mb-1">
                <span>stockout penalty</span>
                <span className="font-mono text-[#EDEAE2]">${config.stockoutCost}/u</span>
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
              <div className="flex justify-between text-[11px] text-[#8D909A] mb-1">
                <span>service level target</span>
                <span className="font-mono text-[#EDEAE2]">{Math.round(config.serviceLevel * 100)}%</span>
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {[0.9, 0.95, 0.99].map((sl) => (
                  <button
                    key={sl}
                    type="button"
                    onClick={() => updateCfg('serviceLevel', sl)}
                    className={`py-1 rounded-md font-mono text-[11px] border cursor-pointer ${
                      config.serviceLevel === sl
                        ? 'border-[#9FB898]/60 bg-[#9FB898]/15 text-[#EDEAE2]'
                        : 'border-[#252933] bg-[#121419] text-[#8D909A]'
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

          <div className="rounded-2xl border border-[#242730] bg-[#16181D] px-4 py-3 flex items-center gap-3">
            <button
              type="button"
              onClick={() => setPlaying((p) => !p)}
              className="px-3 py-1.5 rounded-lg bg-[#222630] hover:bg-[#2B303D] text-xs text-[#EDEAE2] inline-flex items-center gap-1.5 cursor-pointer shrink-0"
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
            <span className="font-mono text-xs text-[#B8B6B0] w-16 text-right">
              week {week}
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
