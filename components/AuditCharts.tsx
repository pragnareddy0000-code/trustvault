"use client";

import { useId, useMemo, useState } from "react";
import { useReducedMotion } from "motion/react";
import * as m from "motion/react-m";
import type {
  AuditDailyPoint,
  AuditEventTypeBreakdown,
} from "@/lib/audit/summary";

interface Point {
  x: number;
  y: number;
  value: number;
  label: string;
}

/**
 * Computes a smooth monotone-like cubic Bezier SVG path through points,
 * clamping control points so curves never overshoot below 0 or above the ceiling.
 */
function buildMonotonePath(points: Point[]): {
  linePath: string;
  areaPath: string;
  baselineY: number;
} {
  if (points.length === 0) {
    return { linePath: "", areaPath: "", baselineY: 0 };
  }
  const baselineY = Math.max(...points.map((p) => p.y));
  if (points.length === 1) {
    const p = points[0];
    return {
      linePath: `M ${p.x} ${p.y}`,
      areaPath: `M ${p.x} ${baselineY} L ${p.x} ${p.y} L ${p.x} ${baselineY} Z`,
      baselineY,
    };
  }

  let d = `M ${points[0].x.toFixed(2)} ${points[0].y.toFixed(2)}`;
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[i];
    const p1 = points[i + 1];
    const cx = ((p0.x + p1.x) / 2).toFixed(2);
    d += ` C ${cx} ${p0.y.toFixed(2)}, ${cx} ${p1.y.toFixed(2)}, ${p1.x.toFixed(2)} ${p1.y.toFixed(2)}`;
  }

  const first = points[0];
  const last = points[points.length - 1];
  const area = `${d} L ${last.x.toFixed(2)} ${baselineY.toFixed(2)} L ${first.x.toFixed(2)} ${baselineY.toFixed(2)} Z`;
  return { linePath: d, areaPath: area, baselineY };
}

function formatDayShort(isoDate: string): string {
  const [y, mo, d] = isoDate.split("-").map(Number);
  if (!y || !mo || !d) return isoDate;
  return new Date(Date.UTC(y, mo - 1, d)).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
}

function formatMonthName(isoDate: string): string {
  const [y, mo, d] = isoDate.split("-").map(Number);
  if (!y || !mo || !d) return isoDate;
  return new Date(Date.UTC(y, mo - 1, d)).toLocaleDateString(undefined, {
    month: "long",
    timeZone: "UTC",
  });
}

export function KpiSparkCard({
  label,
  value,
  sublabel,
  series,
  valueKey,
  calloutCaption,
  loading,
}: {
  label: string;
  value: number;
  sublabel?: string;
  series: AuditDailyPoint[];
  valueKey: "allowed" | "denied";
  calloutCaption: string;
  loading: boolean;
}) {
  const uid = useId().replace(/:/g, "");
  const reduced = useReducedMotion();

  const { points, linePath, areaPath, peakPoint, hasData } = useMemo(() => {
    const w = 320;
    const h = 88;
    const padX = 6;
    const padTop = 14;
    const padBottom = 6;
    const usableH = h - padTop - padBottom;

    if (series.length === 0) {
      return {
        points: [] as Point[],
        linePath: "",
        areaPath: "",
        peakPoint: null as Point | null,
        hasData: false,
      };
    }

    const values = series.map((s) => s[valueKey]);
    const maxVal = Math.max(...values, 1);
    const anyNonZero = values.some((v) => v > 0);
    const stepX =
      series.length > 1 ? (w - padX * 2) / (series.length - 1) : 0;

    const pts: Point[] = series.map((item, idx) => {
      const val = item[valueKey];
      const x = padX + idx * stepX;
      const y = padTop + usableH - (val / maxVal) * usableH;
      return {
        x,
        y,
        value: val,
        label: formatDayShort(item.date),
      };
    });

    const { linePath: lp, areaPath: ap } = buildMonotonePath(pts);
    let peak = pts[pts.length - 1];
    for (const pt of pts) {
      if (pt.value >= peak.value) {
        peak = pt;
      }
    }

    return {
      points: pts,
      linePath: lp,
      areaPath: ap,
      peakPoint: peak,
      hasData: anyNonZero,
    };
  }, [series, valueKey]);

  return (
    <section
      aria-label={`${label} summary`}
      className="dash-panel relative overflow-hidden p-5"
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="text-xs font-medium text-[var(--text-secondary)]">
            {label}
          </div>
          {loading ? (
            <div className="mt-2 h-9 w-28 rounded-lg bg-[var(--bg-panel-elevated)]" />
          ) : (
            <div className="tabular-nums mt-1 text-[34px] font-bold leading-none tracking-tight text-[var(--text-primary)]">
              {value.toLocaleString()}
            </div>
          )}
          {sublabel && (
            <div className="mt-1.5 text-xs text-[var(--text-muted)]">
              {sublabel}
            </div>
          )}
        </div>

        {!loading && peakPoint && (
          <m.div
            initial={reduced ? false : { opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: reduced ? 0 : 0.35, delay: reduced ? 0 : 0.2 }}
            className="rounded-xl border border-[var(--border-strong)] bg-[var(--bg-panel-elevated)] px-2.5 py-1.5 text-right"
          >
            <div className="tabular-nums text-xs font-semibold text-[var(--accent-teal)]">
              {peakPoint.value.toLocaleString()}
            </div>
            <div className="text-[11px] text-[var(--text-secondary)]">
              {hasData ? `${peakPoint.label} · ${calloutCaption}` : "No activity"}
            </div>
          </m.div>
        )}
      </div>

      <p className="sr-only">
        {label}: {value} total.{" "}
        {series.length > 0
          ? `Peak daily count ${peakPoint?.value ?? 0} on ${peakPoint?.label ?? "N/A"}.`
          : "No activity in this period."}
      </p>

      <div className="mt-3 h-[88px] w-full">
        {loading ? (
          <div className="h-full w-full rounded-lg bg-[var(--bg-panel-elevated)]/60" />
        ) : (
          <svg
            viewBox="0 0 320 88"
            preserveAspectRatio="none"
            className="h-full w-full overflow-visible"
            aria-hidden="true"
          >
            <defs>
              <linearGradient
                id={`spark-stroke-${uid}`}
                x1="0%"
                y1="0%"
                x2="100%"
                y2="0%"
              >
                <stop offset="0%" stopColor="#3EE6C3" />
                <stop offset="100%" stopColor="#7C5CFF" />
              </linearGradient>
              <linearGradient
                id={`spark-fill-${uid}`}
                x1="0%"
                y1="0%"
                x2="0%"
                y2="100%"
              >
                <stop offset="0%" stopColor="#3EE6C3" stopOpacity="0.28" />
                <stop offset="65%" stopColor="#7C5CFF" stopOpacity="0.10" />
                <stop offset="100%" stopColor="#0E1426" stopOpacity="0" />
              </linearGradient>
              <filter
                id={`spark-glow-${uid}`}
                x="-10%"
                y="-30%"
                width="120%"
                height="160%"
              >
                <feGaussianBlur stdDeviation="2.5" result="blur" />
                <feMerge>
                  <feMergeNode in="blur" />
                  <feMergeNode in="SourceGraphic" />
                </feMerge>
              </filter>
            </defs>

            {areaPath && (
              <m.path
                d={areaPath}
                fill={`url(#spark-fill-${uid})`}
                initial={reduced ? false : { opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ duration: reduced ? 0 : 0.6 }}
              />
            )}
            {linePath && (
              <m.path
                d={linePath}
                fill="none"
                stroke={`url(#spark-stroke-${uid})`}
                strokeWidth="2.2"
                strokeLinecap="round"
                filter={`url(#spark-glow-${uid})`}
                initial={reduced ? false : { opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ duration: reduced ? 0 : 0.6 }}
              />
            )}
            {peakPoint && points.length > 0 && (
              <circle
                cx={peakPoint.x}
                cy={peakPoint.y}
                r="3.5"
                fill="#3EE6C3"
                stroke="#0E1426"
                strokeWidth="2"
              />
            )}
          </svg>
        )}
      </div>
    </section>
  );
}

export function WideAlertsAreaChart({
  title,
  series,
  valueKey,
  loading,
  showTable,
}: {
  title: string;
  series: AuditDailyPoint[];
  valueKey: "allowed" | "denied";
  loading: boolean;
  showTable: boolean;
}) {
  const uid = useId().replace(/:/g, "");
  const reduced = useReducedMotion();
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const chart = useMemo(() => {
    const w = 680;
    const h = 210;
    const padX = 16;
    const padTop = 24;
    const padBottom = 26;
    const usableH = h - padTop - padBottom;

    if (series.length === 0) {
      return {
        points: [] as Point[],
        linePath: "",
        areaPath: "",
        peakIdx: -1,
        hasData: false,
        maxVal: 0,
      };
    }

    const values = series.map((s) => s[valueKey]);
    const maxVal = Math.max(...values, 1);
    const anyNonZero = values.some((v) => v > 0);
    const stepX =
      series.length > 1 ? (w - padX * 2) / (series.length - 1) : 0;

    const pts: Point[] = series.map((item, idx) => ({
      x: padX + idx * stepX,
      y: padTop + usableH - (item[valueKey] / maxVal) * usableH,
      value: item[valueKey],
      label: formatDayShort(item.date),
    }));

    const { linePath, areaPath } = buildMonotonePath(pts);
    let peakIdx = pts.length - 1;
    for (let i = 0; i < pts.length; i++) {
      if (pts[i].value >= pts[peakIdx].value) {
        peakIdx = i;
      }
    }

    return {
      points: pts,
      linePath,
      areaPath,
      peakIdx,
      hasData: anyNonZero,
      maxVal,
    };
  }, [series, valueKey]);

  const activeIdx =
    hoverIdx !== null && chart.points[hoverIdx] ? hoverIdx : chart.peakIdx;
  const activePoint = activeIdx >= 0 ? chart.points[activeIdx] : null;
  const activeIso = activeIdx >= 0 ? series[activeIdx]?.date : null;

  return (
    <section aria-label={`${title} trend`} className="dash-panel p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-semibold text-[var(--text-primary)]">
            {title}
          </h2>
          <p className="text-xs text-[var(--text-secondary)]">
            Daily {valueKey === "denied" ? "denied attempts" : "authorized actions"}{" "}
            over the selected period
          </p>
        </div>

        {!loading && activeIso && (
          <m.div
            initial={reduced ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: reduced ? 0 : 0.35 }}
            className="inline-flex items-center gap-2 rounded-full border border-[var(--border-strong)] bg-[var(--bg-panel-elevated)] px-3 py-1 text-xs"
          >
            <span className="font-medium text-[var(--text-primary)]">
              {formatMonthName(activeIso)}
            </span>
            <span className="tabular-nums text-[var(--accent-teal)]">
              {activePoint?.value ?? 0} on {activePoint?.label}
            </span>
          </m.div>
        )}
      </div>

      <p className="sr-only">
        {title}: {chart.hasData ? `Peak ${chart.points[chart.peakIdx]?.value ?? 0} on ${chart.points[chart.peakIdx]?.label ?? ""}.` : "No activity in this period."}
      </p>

      {loading ? (
        <div className="mt-4 h-[210px] w-full rounded-xl bg-[var(--bg-panel-elevated)]/60" />
      ) : !chart.hasData ? (
        <div className="mt-4 flex h-[210px] items-center justify-center rounded-xl border border-dashed border-[var(--border-subtle)] text-sm text-[var(--text-secondary)]">
          No activity in this period.
        </div>
      ) : showTable ? (
        <div className="mt-4 max-h-[210px] overflow-auto rounded-lg border border-[var(--border-subtle)]">
          <table className="w-full text-left text-xs">
            <thead className="bg-[var(--bg-panel-elevated)] text-[var(--text-secondary)]">
              <tr>
                <th className="px-3 py-2 font-medium">Date</th>
                <th className="px-3 py-2 font-medium">Allowed</th>
                <th className="px-3 py-2 font-medium">Denied</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {series.map((row) => (
                <tr key={row.date}>
                  <td className="tabular-nums px-3 py-1.5 text-[var(--text-secondary)]">
                    {row.date}
                  </td>
                  <td className="tabular-nums px-3 py-1.5 text-[var(--text-primary)]">
                    {row.allowed}
                  </td>
                  <td className="tabular-nums px-3 py-1.5 text-[var(--text-primary)]">
                    {row.denied}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="relative mt-4 h-[210px] w-full">
          <svg
            viewBox="0 0 680 210"
            preserveAspectRatio="none"
            className="h-full w-full overflow-visible"
            role="img"
            aria-label={`${title} area chart`}
          >
            <defs>
              <linearGradient
                id={`wide-stroke-${uid}`}
                x1="0%"
                y1="0%"
                x2="100%"
                y2="0%"
              >
                <stop offset="0%" stopColor="#7C5CFF" />
                <stop offset="55%" stopColor="#3B82F6" />
                <stop offset="100%" stopColor="#3EE6C3" />
              </linearGradient>
              <linearGradient
                id={`wide-fill-${uid}`}
                x1="0%"
                y1="0%"
                x2="0%"
                y2="100%"
              >
                <stop offset="0%" stopColor="#7C5CFF" stopOpacity="0.42" />
                <stop offset="55%" stopColor="#3B82F6" stopOpacity="0.16" />
                <stop offset="100%" stopColor="#0E1426" stopOpacity="0" />
              </linearGradient>
              <filter
                id={`wide-glow-${uid}`}
                x="-10%"
                y="-20%"
                width="120%"
                height="140%"
              >
                <feGaussianBlur stdDeviation="3" result="blur" />
                <feMerge>
                  <feMergeNode in="blur" />
                  <feMergeNode in="SourceGraphic" />
                </feMerge>
              </filter>
            </defs>

            {/* Subtle horizontal reference guides */}
            {[0.25, 0.5, 0.75, 1].map((frac) => {
              const y = 24 + (210 - 50) * frac;
              return (
                <line
                  key={frac}
                  x1="16"
                  x2="664"
                  y1={y}
                  y2={y}
                  stroke="#1B2440"
                  strokeDasharray="3 4"
                  strokeWidth="1"
                />
              );
            })}

            <m.path
              d={chart.areaPath}
              fill={`url(#wide-fill-${uid})`}
              initial={reduced ? false : { opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: reduced ? 0 : 0.6 }}
            />
            <m.path
              d={chart.linePath}
              fill="none"
              stroke={`url(#wide-stroke-${uid})`}
              strokeWidth="2.5"
              strokeLinecap="round"
              filter={`url(#wide-glow-${uid})`}
              initial={reduced ? false : { opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: reduced ? 0 : 0.6 }}
            />

            {activePoint && (
              <>
                <line
                  x1={activePoint.x}
                  x2={activePoint.x}
                  y1={24}
                  y2={184}
                  stroke="rgba(62, 230, 195, 0.35)"
                  strokeDasharray="3 3"
                  strokeWidth="1"
                />
                <circle
                  cx={activePoint.x}
                  cy={activePoint.y}
                  r="5"
                  fill="#3EE6C3"
                  stroke="#0E1426"
                  strokeWidth="2.5"
                />
              </>
            )}

            {/* Interactive hover hit zones */}
            {chart.points.map((pt, idx) => {
              const hitW =
                chart.points.length > 1 ? 648 / chart.points.length : 648;
              return (
                <rect
                  key={pt.label + idx}
                  x={pt.x - hitW / 2}
                  y={16}
                  width={hitW}
                  height={176}
                  fill="transparent"
                  onMouseEnter={() => setHoverIdx(idx)}
                  onMouseLeave={() => setHoverIdx(null)}
                />
              );
            })}

            {/* Minimal muted X-axis labels */}
            {chart.points.length > 1 && (
              <>
                <text
                  x={16}
                  y={202}
                  fill="#94A3B8"
                  fontSize="11"
                  textAnchor="start"
                >
                  {chart.points[0].label}
                </text>
                <text
                  x={340}
                  y={202}
                  fill="#94A3B8"
                  fontSize="11"
                  textAnchor="middle"
                >
                  {chart.points[Math.floor(chart.points.length / 2)].label}
                </text>
                <text
                  x={664}
                  y={202}
                  fill="#94A3B8"
                  fontSize="11"
                  textAnchor="end"
                >
                  {chart.points[chart.points.length - 1].label}
                </text>
              </>
            )}
          </svg>
        </div>
      )}
    </section>
  );
}

const DONUT_META: Array<{
  key: keyof AuditEventTypeBreakdown;
  label: string;
  color: string;
}> = [
  { key: "view", label: "View", color: "#3EE6C3" },
  { key: "download", label: "Download", color: "#34D399" },
  { key: "share", label: "Share", color: "#3B82F6" },
  { key: "upload", label: "Upload", color: "#7C5CFF" },
  { key: "revoke", label: "Revoke", color: "#F0589B" },
  { key: "login", label: "Login", color: "#94A3B8" },
  { key: "denied", label: "Denied", color: "#F87171" },
];

export function EventsByTypeDonut({
  byType,
  loading,
}: {
  byType: AuditEventTypeBreakdown;
  loading: boolean;
}) {
  const uid = useId().replace(/:/g, "");
  const reduced = useReducedMotion();

  const { segments, total, topSegment } = useMemo(() => {
    const entries = DONUT_META.map((item) => ({
      ...item,
      count: byType[item.key] ?? 0,
    }));
    const sum = entries.reduce((acc, e) => acc + e.count, 0);
    const nonZero = entries.filter((e) => e.count > 0);

    const radius = 56;
    const circumference = 2 * Math.PI * radius;
    let offsetAcc = 0;

    const segs = nonZero.map((item) => {
      const pct = sum > 0 ? (item.count / sum) * 100 : 0;
      const len = (item.count / Math.max(sum, 1)) * circumference;
      const dashLen = Math.max(0, len - 4);
      const seg = {
        ...item,
        pct,
        dashArray: `${dashLen} ${circumference}`,
        dashOffset: -offsetAcc,
      };
      offsetAcc += len;
      return seg;
    });

    const top =
      nonZero.length > 0
        ? [...nonZero].sort((a, b) => b.count - a.count)[0]
        : null;

    return {
      segments: segs,
      total: sum,
      topSegment: top
        ? {
            label: top.label,
            pct: Math.round((top.count / sum) * 100),
          }
        : null,
    };
  }, [byType]);

  return (
    <section
      aria-label="Events by type"
      className="dash-panel flex flex-col justify-between p-5"
    >
      <div>
        <h2 className="text-base font-semibold text-[var(--text-primary)]">
          Events by type
        </h2>
        <p className="text-xs text-[var(--text-secondary)]">
          Distribution across recorded actions
        </p>
      </div>

      <p className="sr-only">
        {total === 0
          ? "No activity in this period."
          : DONUT_META.map(
              (m) => `${m.label}: ${byType[m.key]} (${Math.round((byType[m.key] / total) * 100)}%)`
            ).join(", ")}
      </p>

      {loading ? (
        <div className="my-6 flex justify-center">
          <div className="h-36 w-36 rounded-full border-8 border-[var(--bg-panel-elevated)]" />
        </div>
      ) : total === 0 ? (
        <div className="my-6 flex h-36 items-center justify-center rounded-xl border border-dashed border-[var(--border-subtle)] text-sm text-[var(--text-secondary)]">
          No activity in this period.
        </div>
      ) : (
        <div className="my-4 flex justify-center">
          <div className="relative h-36 w-36">
            <svg
              viewBox="0 0 144 144"
              className="h-full w-full -rotate-90"
              aria-hidden="true"
            >
              <defs>
                <linearGradient
                  id={`donut-grad-${uid}`}
                  x1="0%"
                  y1="0%"
                  x2="100%"
                  y2="100%"
                >
                  <stop offset="0%" stopColor="#34D399" />
                  <stop offset="50%" stopColor="#F0589B" />
                  <stop offset="100%" stopColor="#7C5CFF" />
                </linearGradient>
              </defs>
              <circle
                cx="72"
                cy="72"
                r="56"
                fill="none"
                stroke="#1B2440"
                strokeWidth="12"
              />
              {segments.map((seg) => (
                <m.circle
                  key={seg.key}
                  cx="72"
                  cy="72"
                  r="56"
                  fill="none"
                  stroke={seg.color}
                  strokeWidth="12"
                  strokeLinecap="round"
                  strokeDasharray={seg.dashArray}
                  strokeDashoffset={seg.dashOffset}
                  initial={reduced ? false : { opacity: 0 }}
                  animate={{ opacity: 1 }}
                  transition={{ duration: reduced ? 0 : 0.6 }}
                />
              ))}
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
              <span className="tabular-nums text-2xl font-bold text-[var(--text-primary)]">
                {topSegment ? `${topSegment.pct}%` : "0%"}
              </span>
              <span className="text-xs text-[var(--text-secondary)]">
                {topSegment?.label ?? "None"}
              </span>
            </div>
          </div>
        </div>
      )}

      <div className="grid grid-cols-2 gap-x-4 gap-y-2 border-t border-[var(--border-subtle)] pt-3 text-xs">
        {DONUT_META.map((item) => {
          const count = byType[item.key] ?? 0;
          const pct = total > 0 ? Math.round((count / total) * 100) : 0;
          return (
            <div
              key={item.key}
              className="flex items-center justify-between gap-2"
            >
              <span className="flex items-center gap-1.5 text-[var(--text-secondary)]">
                <span
                  aria-hidden="true"
                  className="h-2 w-2 shrink-0 rounded-full"
                  style={{ backgroundColor: item.color }}
                />
                <span className="truncate">{item.label}</span>
              </span>
              <span className="tabular-nums font-medium text-[var(--text-primary)]">
                {pct}%
              </span>
            </div>
          );
        })}
      </div>
    </section>
  );
}
