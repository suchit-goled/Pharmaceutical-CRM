import { useState } from "react";

export interface SeriesConfig {
  key: string;
  label: string;
  color: string;
}

export function MultiSeriesTrendChart({
  data,
  series,
  height = 220,
  valueFormatter = (v) => String(v),
}: {
  data: Array<Record<string, string | number>>;
  series: SeriesConfig[];
  height?: number;
  valueFormatter?: (v: number) => string;
}) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  if (!data || data.length === 0) {
    return (
      <div className="h-[200px] flex items-center justify-center text-xs text-foreground-secondary border border-dashed border-border rounded-md">
        No trend data for the selected range.
      </div>
    );
  }

  const width = 760;
  const padLeft = 44;
  const padRight = 16;
  const padTop = 16;
  const padBottom = 28;
  const innerW = width - padLeft - padRight;
  const innerH = height - padTop - padBottom;

  let maxVal = 1;
  data.forEach((row) => {
    series.forEach((s) => {
      const val = Number(row[s.key] ?? 0);
      if (val > maxVal) maxVal = val;
    });
  });
  maxVal = Math.ceil(maxVal * 1.15);

  const xStep = data.length > 1 ? innerW / (data.length - 1) : innerW / 2;
  const getX = (i: number) =>
    data.length > 1 ? padLeft + i * xStep : padLeft + innerW / 2;
  const getY = (val: number) => padTop + innerH - (val / maxVal) * innerH;

  const ticks = [0, 0.25, 0.5, 0.75, 1];
  const labelIndices = new Set<number>([
    0,
    Math.floor((data.length - 1) / 2),
    data.length - 1,
  ]);
  if (data.length >= 10) {
    labelIndices.add(Math.floor((data.length - 1) / 4));
    labelIndices.add(Math.floor(((data.length - 1) * 3) / 4));
  }

  const hoveredRow = hoverIdx !== null ? data[hoverIdx] : null;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex flex-wrap items-center gap-4">
          {series.map((s) => (
            <div key={s.key} className="flex items-center gap-1.5 text-foreground-secondary">
              <span
                className="w-2.5 h-2.5 rounded-full shrink-0"
                style={{ backgroundColor: s.color }}
              />
              <span>{s.label}</span>
            </div>
          ))}
        </div>
        {hoveredRow ? (
          <div className="flex flex-wrap items-center gap-3 px-2.5 py-1 rounded bg-muted border border-border font-mono text-[11px] text-foreground">
            <span className="font-semibold">{hoveredRow.date}</span>
            {series.map((s) => (
              <span key={s.key} style={{ color: s.color }}>
                {s.label}: {valueFormatter(Number(hoveredRow[s.key] ?? 0))}
              </span>
            ))}
          </div>
        ) : (
          <span className="text-[11px] text-foreground-secondary">
            Hover points to inspect daily metrics
          </span>
        )}
      </div>

      <div className="w-full overflow-x-auto">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full min-w-[460px] h-auto select-none"
          role="img"
          aria-label="Daily performance trend chart"
          onMouseLeave={() => setHoverIdx(null)}
        >
          {ticks.map((t) => {
            const y = padTop + innerH - t * innerH;
            const labelVal = Math.round(maxVal * t);
            return (
              <g key={t}>
                <line
                  x1={padLeft}
                  y1={y}
                  x2={width - padRight}
                  y2={y}
                  stroke="currentColor"
                  className="text-border"
                  strokeDasharray={t === 0 ? undefined : "3 3"}
                  strokeWidth={1}
                />
                <text
                  x={padLeft - 6}
                  y={y + 3}
                  textAnchor="end"
                  className="fill-foreground-secondary text-[10px] font-mono"
                >
                  {labelVal}
                </text>
              </g>
            );
          })}

          {series.map((s) => {
            const pts = data
              .map((row, idx) => `${getX(idx)},${getY(Number(row[s.key] ?? 0))}`)
              .join(" ");
            return (
              <g key={s.key}>
                <polyline
                  fill="none"
                  stroke={s.color}
                  strokeWidth={2}
                  strokeLinejoin="round"
                  strokeLinecap="round"
                  points={pts}
                />
                {data.map((row, idx) => {
                  const x = getX(idx);
                  const y = getY(Number(row[s.key] ?? 0));
                  const active = hoverIdx === idx;
                  return (
                    <circle
                      key={idx}
                      cx={x}
                      cy={y}
                      r={active ? 4.5 : 2.3}
                      fill={s.color}
                      className="transition-all"
                    />
                  );
                })}
              </g>
            );
          })}

          {hoverIdx !== null && (
            <line
              x1={getX(hoverIdx)}
              y1={padTop}
              x2={getX(hoverIdx)}
              y2={padTop + innerH}
              stroke="currentColor"
              className="text-foreground-secondary/40"
              strokeDasharray="2 2"
            />
          )}

          {data.map((row, idx) => {
            const x = getX(idx);
            const sliceW = Math.max(12, innerW / Math.max(data.length, 1));
            return (
              <g key={`hit-${idx}`}>
                {labelIndices.has(idx) && (
                  <text
                    x={x}
                    y={height - 8}
                    textAnchor="middle"
                    className="fill-foreground-secondary text-[10px] font-mono"
                  >
                    {String(row.date).slice(5)}
                  </text>
                )}
                <rect
                  x={x - sliceW / 2}
                  y={padTop}
                  width={sliceW}
                  height={innerH}
                  fill="transparent"
                  onMouseEnter={() => setHoverIdx(idx)}
                />
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
}

export function HorizontalBarBreakdown({
  items,
  maxOverride,
}: {
  items: Array<{
    label: string;
    value: number;
    secondary?: string;
    color?: string;
  }>;
  maxOverride?: number;
}) {
  const max = maxOverride ?? Math.max(1, ...items.map((i) => i.value));
  return (
    <div className="space-y-3">
      {items.map((item) => {
        const widthPct = Math.max(2, Math.min(100, (item.value / max) * 100));
        return (
          <div key={item.label} className="space-y-1">
            <div className="flex items-center justify-between text-xs gap-2">
              <span className="font-medium text-foreground truncate">{item.label}</span>
              <span className="font-mono tabular-nums text-foreground-secondary shrink-0">
                {item.value.toLocaleString("en-IN")}
                {item.secondary ? ` (${item.secondary})` : ""}
              </span>
            </div>
            <div className="h-2 w-full rounded-full bg-muted overflow-hidden">
              <div
                className="h-full rounded-full transition-all duration-300"
                style={{
                  width: `${widthPct}%`,
                  backgroundColor: item.color || "var(--color-primary)",
                }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}
