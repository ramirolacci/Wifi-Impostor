import React from "react";

export interface LatencyPoint {
  timeLabel: string;
  gatewayMs: number | null;
  internetMs: number | null;
}

interface Props {
  history: LatencyPoint[];
}

export const LatencyChart: React.FC<Props> = ({ history }) => {
  const width = 520;
  const height = 150;
  const padX = 32;
  const padY = 16;

  const values = history.flatMap((p) =>
    [p.gatewayMs, p.internetMs].filter((v): v is number => v !== null)
  );
  const maxVal = Math.max(20, ...(values.length ? values : [20])) * 1.15;

  const toX = (idx: number) => {
    if (history.length <= 1) return padX;
    return padX + (idx / (history.length - 1)) * (width - padX * 2);
  };

  const toY = (val: number) => {
    const usable = height - padY * 2;
    return height - padY - (val / maxVal) * usable;
  };

  const buildPath = (key: "gatewayMs" | "internetMs") => {
    let d = "";
    history.forEach((pt, idx) => {
      const val = pt[key];
      if (val === null) return;
      const cmd = d === "" ? "M" : "L";
      d += `${cmd} ${toX(idx).toFixed(1)} ${toY(val).toFixed(1)} `;
    });
    return d.trim();
  };

  const gwPath = buildPath("gatewayMs");
  const netPath = buildPath("internetMs");

  return (
    <div className="latency-chart-wrap">
      <svg viewBox={`0 0 ${width} ${height}`} className="latency-svg" role="img" aria-label="Gráfico de latencia">
        {[0.25, 0.5, 0.75, 1].map((ratio) => {
          const y = height - padY - ratio * (height - padY * 2);
          const label = Math.round(maxVal * ratio);
          return (
            <g key={ratio}>
              <line x1={padX} y1={y} x2={width - padX} y2={y} stroke="#1f2937" strokeDasharray="3 3" />
              <text x={4} y={y + 4} fill="#64748b" fontSize="10">
                {label}
              </text>
            </g>
          );
        })}

        {netPath && <path d={netPath} fill="none" stroke="#38bdf8" strokeWidth="2.2" strokeLinecap="round" />}
        {gwPath && <path d={gwPath} fill="none" stroke="#34d399" strokeWidth="2.2" strokeLinecap="round" />}

        {history.map((pt, idx) => (
          <g key={idx}>
            {pt.internetMs !== null && (
              <circle cx={toX(idx)} cy={toY(pt.internetMs)} r="3" fill="#38bdf8" />
            )}
            {pt.gatewayMs !== null && (
              <circle cx={toX(idx)} cy={toY(pt.gatewayMs)} r="3" fill="#34d399" />
            )}
          </g>
        ))}
      </svg>
      <div className="chart-legend">
        <span>
          <i className="dot dot-gw" /> Router (LAN)
        </span>
        <span>
          <i className="dot dot-net" /> Internet (1.1.1.1)
        </span>
      </div>
    </div>
  );
};
