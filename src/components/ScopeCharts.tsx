import type { View } from "../exporters";
import type { Analysis, Category, Status } from "../types";

interface ScopeChartsProps {
  views: View[];
  counts: { confirmed: number; unclear: number; missing: number };
  quoteCheck: Analysis["quoteCheck"];
  filter: Status | "all";
  onFilter: (status: Status) => void;
}

const STATUS_META: { key: Status; label: string; color: string }[] = [
  { key: "confirmed", label: "Confirmed", color: "var(--chart-confirmed)" },
  { key: "unclear", label: "Unclear", color: "var(--chart-unclear)" },
  { key: "missing", label: "Missing", color: "var(--chart-missing)" },
];

const PRIORITY_ROWS: { level: 1 | 2 | 3; label: string; color: string; toneClass: string }[] = [
  { level: 1, label: "Before quoting", color: "var(--chart-missing)", toneClass: "prio-bar-1" },
  { level: 2, label: "Before starting", color: "var(--chart-unclear)", toneClass: "prio-bar-2" },
  { level: 3, label: "Can wait", color: "var(--chart-confirmed)", toneClass: "prio-bar-3" },
];

export function ScopeCharts({
  views,
  counts,
  quoteCheck,
  filter,
  onFilter,
}: ScopeChartsProps) {
  const total = views.length;
  const radius = 40;
  const circumference = 2 * Math.PI * radius;

  // Build non-zero donut slices
  let offset = 0;
  const slices = STATUS_META.map((s) => {
    const val = counts[s.key];
    const len = total > 0 ? (val / total) * circumference : 0;
    const slice = { ...s, val, len, offset };
    offset += len;
    return slice;
  });

  // Group points by Category
  const catMap = new Map<Category, { confirmed: number; unclear: number; missing: number; total: number }>();
  for (const v of views) {
    const cur = catMap.get(v.category) ?? { confirmed: 0, unclear: 0, missing: 0, total: 0 };
    cur[v.eff]++;
    cur.total++;
    catMap.set(v.category, cur);
  }
  const categories = [...catMap.entries()]
    .sort((a, b) => b[1].total - a[1].total || a[0].localeCompare(b[0]))
    .slice(0, 6);
  const maxCat = Math.max(1, ...categories.map((c) => c[1].total));

  // Open items by priority
  const openItems = views.filter((v) => v.eff !== "confirmed");
  const prioCounts: Record<1 | 2 | 3, number> = { 1: 0, 2: 0, 3: 0 };
  for (const v of openItems) prioCounts[v.priority]++;
  const maxPrio = Math.max(1, prioCounts[1], prioCounts[2], prioCounts[3]);

  const quoteRatio = quoteCheck.checked > 0 ? quoteCheck.passed / quoteCheck.checked : 1;

  return (
    <section className="charts-grid" aria-label="Scope visual breakdown">
      {/* 1. Pie / Donut Chart */}
      <div className="chart-card">
        <div className="chart-head">
          <h2 className="chart-title">Status breakdown</h2>
          <span className="caption">Click a slice to filter</span>
        </div>

        <div className="pie-wrap">
          <svg
            width="112"
            height="112"
            viewBox="0 0 112 112"
            className="pie-svg"
            role="img"
            aria-label={`Scope status chart: ${counts.confirmed} confirmed, ${counts.unclear} unclear, ${counts.missing} missing`}
          >
            <circle
              cx="56"
              cy="56"
              r={radius}
              fill="none"
              stroke="var(--surface-subtle)"
              strokeWidth="18"
            />
            <g transform="rotate(-90 56 56)">
              {slices.map((s) =>
                s.val > 0 ? (
                  <circle
                    key={s.key}
                    cx="56"
                    cy="56"
                    r={radius}
                    fill="none"
                    stroke={s.color}
                    strokeWidth={filter === s.key ? "21" : "18"}
                    strokeDasharray={`${Math.max(0, s.len - 1.5)} ${circumference}`}
                    strokeDashoffset={-s.offset}
                    className="pie-slice"
                    onClick={() => onFilter(s.key)}
                  >
                    <title>{`${s.label}: ${s.val}`}</title>
                  </circle>
                ) : null,
              )}
            </g>
            <text x="56" y="53" textAnchor="middle" className="pie-center-num">
              {counts.confirmed}/{total}
            </text>
            <text x="56" y="68" textAnchor="middle" className="pie-center-sub">
              settled
            </text>
          </svg>

          <div className="pie-legend">
            {slices.map((s) => (
              <button
                key={s.key}
                type="button"
                className={`legend-btn legend-${s.key}${filter === s.key ? " is-on" : ""}`}
                aria-pressed={filter === s.key}
                onClick={() => onFilter(s.key)}
              >
                <span className="legend-dot" style={{ backgroundColor: s.color }} aria-hidden="true" />
                <span className="legend-name">{s.label}</span>
                <span className="legend-val">{s.val}</span>
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* 2. Category Stacked Bar Graph */}
      <div className="chart-card">
        <div className="chart-head">
          <h2 className="chart-title">Points by category</h2>
          <span className="caption">Confirmed · Unclear · Missing</span>
        </div>

        <div className="bar-list">
          {categories.map(([cat, stats]) => {
            const cWidth = (stats.confirmed / maxCat) * 100;
            const uWidth = (stats.unclear / maxCat) * 100;
            const mWidth = (stats.missing / maxCat) * 100;
            return (
              <div
                key={cat}
                className="bar-row"
                title={`${cat}: ${stats.confirmed} confirmed, ${stats.unclear} unclear, ${stats.missing} missing`}
              >
                <span className="bar-label">{cat}</span>
                <div className="bar-track" aria-hidden="true">
                  {stats.confirmed > 0 && (
                    <span className="bar-seg seg-confirmed" style={{ width: `${cWidth}%` }} />
                  )}
                  {stats.unclear > 0 && (
                    <span className="bar-seg seg-unclear" style={{ width: `${uWidth}%` }} />
                  )}
                  {stats.missing > 0 && (
                    <span className="bar-seg seg-missing" style={{ width: `${mWidth}%` }} />
                  )}
                </div>
                <span className="bar-num">{stats.total}</span>
              </div>
            );
          })}
        </div>
      </div>

      {/* 3. Open Questions Priority Bar Graph & Quote Check */}
      <div className="chart-card">
        <div className="chart-head">
          <h2 className="chart-title">Open question priority</h2>
          <span className="caption">{openItems.length} open</span>
        </div>

        <div className="bar-list">
          {PRIORITY_ROWS.map((row) => {
            const val = prioCounts[row.level];
            const w = openItems.length > 0 ? (val / maxPrio) * 100 : 0;
            return (
              <div key={row.level} className="bar-row">
                <span className="bar-label">{row.label}</span>
                <div className="bar-track" aria-hidden="true">
                  {val > 0 && (
                    <span
                      className={`bar-seg ${row.toneClass}`}
                      style={{ width: `${w}%`, backgroundColor: row.color }}
                    />
                  )}
                </div>
                <span className="bar-num">{val}</span>
              </div>
            );
          })}
        </div>

        <div className="quote-meter">
          <div className="quote-meter-head">
            <span className="caption">Quotes verified</span>
            <span className="quote-meter-val">
              {quoteCheck.passed} of {quoteCheck.checked}
            </span>
          </div>
          <div className="bar-track" aria-hidden="true">
            <span
              className="bar-seg seg-confirmed"
              style={{ width: `${quoteRatio * 100}%` }}
            />
          </div>
        </div>
      </div>
    </section>
  );
}
