import { type PolicyResult, type ScenarioConfig } from '../sim/simulator';

interface Props {
  result: PolicyResult;
  demands: number[];
  week: number;
  config: ScenarioConfig;
  onSelectWeek: (w: number) => void;
}

export function BullwhipChart({ result, demands, week, config, onSelectWeek }: Props) {
  const weeks = demands.length;
  const retailOrders = Array.from({ length: weeks }, (_, i) => result.byWeek[i + 1]?.retail.orderPlaced ?? 0);
  const warehouseOrders = Array.from({ length: weeks }, (_, i) => result.byWeek[i + 1]?.warehouse.orderPlaced ?? 0);
  const factoryOrders = Array.from({ length: weeks }, (_, i) => result.byWeek[i + 1]?.factory.orderPlaced ?? 0);

  const maxVal = Math.max(...demands, ...retailOrders, ...warehouseOrders, ...factoryOrders, 150) * 1.1;

  const W = 880;
  const H = 240;
  const padL = 42;
  const padR = 14;
  const padT = 16;
  const padB = 26;

  const xPos = (wIndex: number) => padL + (wIndex / Math.max(1, weeks - 1)) * (W - padL - padR);
  const yPos = (val: number) => H - padB - (val / maxVal) * (H - padT - padB);

  const toPolyline = (vals: number[]) =>
    vals.map((v, i) => `${xPos(i).toFixed(1)},${yPos(v).toFixed(1)}`).join(' ');

  const yTicks = [0, 0.33, 0.66, 1].map((r) => Math.round(maxVal * r));

  const shockX1 = config.shockEnabled ? xPos(Math.max(0, config.shockWeek - 1)) : 0;
  const shockX2 = config.shockEnabled
    ? xPos(Math.min(weeks - 1, config.shockWeek + config.shockDuration - 1))
    : 0;

  const outageX1 = config.outageEnabled ? xPos(Math.max(0, config.outageWeek - 1)) : 0;
  const outageX2 = config.outageEnabled
    ? xPos(Math.min(weeks - 1, config.outageWeek + config.outageDuration - 1))
    : 0;

  return (
    <div className="rounded-xl border border-[#E2E0D8] bg-[#FFFFFF] p-5 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <div>
          <h2 className="text-sm font-semibold text-[#18191B] tracking-tight">
            Order amplification across tiers
          </h2>
          <p className="text-xs text-[#646873]">
            Click any week to inspect inventory and pipeline state
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3 text-[11px] font-mono text-[#4C505B]">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-0.5 border-t-2 border-dashed border-[#18191B] inline-block" /> Customer POS
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-0.5 bg-[#2E7D5B] inline-block" /> Retail
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-0.5 bg-[#2B5B84] inline-block" /> Warehouse
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-0.5 bg-[#C84B31] inline-block" /> Factory
          </span>
        </div>
      </div>

      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="w-full h-[240px] select-none cursor-crosshair"
        onClick={(e) => {
          const rect = e.currentTarget.getBoundingClientRect();
          const relX = ((e.clientX - rect.left) / rect.width) * W;
          const ratio = Math.max(0, Math.min(1, (relX - padL) / (W - padL - padR)));
          onSelectWeek(Math.round(ratio * (weeks - 1)) + 1);
        }}
      >
        {config.shockEnabled && (
          <g>
            <rect
              x={shockX1}
              y={padT}
              width={Math.max(4, shockX2 - shockX1)}
              height={H - padT - padB}
              fill="#2B5B84"
              fillOpacity="0.09"
            />
            <text x={shockX1 + 4} y={padT + 12} fill="#2B5B84" fontSize="9.5" fontFamily="monospace">
              SHOCK
            </text>
          </g>
        )}

        {config.outageEnabled && (
          <g>
            <rect
              x={outageX1}
              y={padT}
              width={Math.max(4, outageX2 - outageX1)}
              height={H - padT - padB}
              fill="#C84B31"
              fillOpacity="0.10"
            />
            <text x={outageX1 + 4} y={padT + 12} fill="#C84B31" fontSize="9.5" fontFamily="monospace">
              OUTAGE
            </text>
          </g>
        )}

        {yTicks.map((val) => (
          <g key={val}>
            <line
              x1={padL}
              y1={yPos(val)}
              x2={W - padR}
              y2={yPos(val)}
              stroke="#EAE8E1"
              strokeWidth="1"
            />
            <text
              x={padL - 8}
              y={yPos(val) + 3}
              textAnchor="end"
              fill="#7A7E8A"
              fontSize="10"
              fontFamily="monospace"
            >
              {val}
            </text>
          </g>
        ))}

        {[1, 13, 26, 39, weeks].map((w) => (
          <text
            key={w}
            x={xPos(w - 1)}
            y={H - 6}
            textAnchor="middle"
            fill="#7A7E8A"
            fontSize="10"
            fontFamily="monospace"
          >
            w{w}
          </text>
        ))}

        <polyline fill="none" stroke="#C84B31" strokeWidth="2" points={toPolyline(factoryOrders)} />
        <polyline fill="none" stroke="#2B5B84" strokeWidth="1.6" strokeOpacity="0.9" points={toPolyline(warehouseOrders)} />
        <polyline fill="none" stroke="#2E7D5B" strokeWidth="1.6" strokeOpacity="0.9" points={toPolyline(retailOrders)} />
        <polyline
          fill="none"
          stroke="#18191B"
          strokeWidth="1.6"
          strokeDasharray="4 3"
          points={toPolyline(demands)}
        />

        <line
          x1={xPos(week - 1)}
          y1={padT}
          x2={xPos(week - 1)}
          y2={H - padB}
          stroke="#18191B"
          strokeOpacity="0.35"
          strokeWidth="1"
        />
        <circle cx={xPos(week - 1)} cy={yPos(factoryOrders[week - 1] ?? 0)} r="3.5" fill="#C84B31" />
        <circle cx={xPos(week - 1)} cy={yPos(demands[week - 1] ?? 0)} r="3.2" fill="#18191B" />
      </svg>
    </div>
  );
}
