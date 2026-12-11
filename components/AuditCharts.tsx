"use client";

import { useId, useMemo, useState } from "react";
import { useReducedMotion } from "motion/react";
import * as m from "motion/react-m";
import type {
  AuditDailyPoint,
  AuditEventTypeBreakdown,
} from "@/lib/audit/summary";
import {
  buildSeriesChartGeometry,
  formatMonthName,
} from "./auditChartUtils";
import {
  SparkSvgChart,
  WideChartSvg,
  WideChartTable,
} from "./AuditChartParts";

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
    const geom = buildSeriesChartGeometry(series, valueKey, {
      w: 320,
      h: 88,
      padX: 6,
      padTop: 14,
      padBottom: 6,
    });
    return {
      ...geom,
      peakPoint: geom.peakIdx >= 0 ? geom.points[geom.peakIdx] : null,
    };
  }, [series, valueKey]);

  return (
    <section
      aria-label={`${label} summary`}
      className="tv-card relative overflow-hidden p-5"
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="text-[12px] font-medium text-[#667085]">{label}</div>
          {loading ? (
            <div className="mt-2 h-9 w-28 animate-pulse rounded-lg bg-[#F3F4F6]" />
          ) : (
            <div className="tabular-nums mt-1 text-[30px] leading-none font-semibold tracking-[-0.02em] text-[#111111]">
              {value.toLocaleString()}
            </div>
          )}
          {sublabel && (
            <div className="mt-1.5 text-[12px] text-[#98A2B3]">{sublabel}</div>
          )}
        </div>

        {!loading && peakPoint && (
          <div className="rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] px-2.5 py-1.5 text-right">
            <div className="tabular-nums text-[12px] font-semibold text-[#2B2644]">
              {peakPoint.value.toLocaleString()}
            </div>
            <div className="text-[11px] text-[#667085]">
              {hasData ? `${peakPoint.label} · ${calloutCaption}` : "No activity"}
            </div>
          </div>
        )}
      </div>

      <p className="sr-only">
        {label}: {value} total.{" "}
        {peakPoint
          ? `Peak daily count ${peakPoint.value} on ${peakPoint.label}.`
          : "No activity in this period."}
      </p>

      <div className="mt-3 h-[88px] w-full">
        {loading ? (
          <div className="h-full w-full animate-pulse rounded-lg bg-[#F3F4F6]" />
        ) : (
          <SparkSvgChart
            uid={uid}
            reduced={reduced}
            points={points}
            linePath={linePath}
            areaPath={areaPath}
            peakPoint={peakPoint}
          />
        )}
      </div>
    </section>
  );
}

function WideChartBody({
  uid,
  title,
  reduced,
  loading,
  showTable,
  series,
  chart,
  activePoint,
  onHoverIdx,
}: {
  uid: string;
  title: string;
  reduced: boolean | null;
  loading: boolean;
  showTable: boolean;
  series: AuditDailyPoint[];
  chart: ReturnType<typeof buildSeriesChartGeometry>;
  activePoint: ReturnType<typeof buildSeriesChartGeometry>["points"][number] | null;
  onHoverIdx: (idx: number | null) => void;
}) {
  if (loading) {
    return (
      <div className="mt-4 h-[210px] w-full animate-pulse rounded-xl bg-[#F3F4F6]" />
    );
  }
  if (!chart.hasData) {
    return (
      <div className="mt-4 flex h-[210px] items-center justify-center rounded-xl border border-dashed border-[#E5E7EB] text-[13px] text-[#667085]">
        No activity in this period.
      </div>
    );
  }
  if (showTable) {
    return <WideChartTable series={series} />;
  }
  return (
    <WideChartSvg
      uid={uid}
      title={title}
      reduced={reduced}
      points={chart.points}
      linePath={chart.linePath}
      areaPath={chart.areaPath}
      activePoint={activePoint}
      onHoverIdx={onHoverIdx}
    />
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

  const chart = useMemo(
    () =>
      buildSeriesChartGeometry(series, valueKey, {
        w: 680,
        h: 210,
        padX: 16,
        padTop: 24,
        padBottom: 26,
      }),
    [series, valueKey]
  );

  const activeIdx =
    hoverIdx !== null && chart.points[hoverIdx] ? hoverIdx : chart.peakIdx;
  const activePoint = activeIdx >= 0 ? chart.points[activeIdx] : null;
  const activeIso = activeIdx >= 0 ? series[activeIdx]?.date : null;
  const peakPoint = chart.peakIdx >= 0 ? chart.points[chart.peakIdx] : null;

  return (
    <section aria-label={`${title} trend`} className="tv-card p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-[15px] font-semibold text-[#111111]">{title}</h2>
          <p className="text-[12px] text-[#667085]">
            Daily{" "}
            {valueKey === "denied" ? "denied attempts" : "authorized actions"}{" "}
            over the selected period
          </p>
        </div>

        {!loading && activeIso && (
          <div className="inline-flex items-center gap-2 rounded-full border border-[#E5E7EB] bg-[#F9FAFB] px-3 py-1 text-[12px]">
            <span className="font-medium text-[#111111]">
              {formatMonthName(activeIso)}
            </span>
            <span className="tabular-nums text-[#2B2644]">
              {activePoint?.value ?? 0} on {activePoint?.label}
            </span>
          </div>
        )}
      </div>

      <p className="sr-only">
        {title}:{" "}
        {chart.hasData && peakPoint
          ? `Peak ${peakPoint.value} on ${peakPoint.label}.`
          : "No activity in this period."}
      </p>

      <WideChartBody
        uid={uid}
        title={title}
        reduced={reduced}
        loading={loading}
        showTable={showTable}
        series={series}
        chart={chart}
        activePoint={activePoint}
        onHoverIdx={setHoverIdx}
      />
    </section>
  );
}

const DONUT_META: Array<{
  key: keyof AuditEventTypeBreakdown;
  label: string;
  color: string;
}> = [
  { key: "view", label: "View", color: "#2B2644" },
  { key: "download", label: "Download", color: "#15803D" },
  { key: "share", label: "Share", color: "#2563EB" },
  { key: "upload", label: "Upload", color: "#6D28D9" },
  { key: "revoke", label: "Revoke", color: "#D97706" },
  { key: "login", label: "Login", color: "#667085" },
  { key: "denied", label: "Denied", color: "#DC2626" },
];

export function EventsByTypeDonut({
  byType,
  loading,
}: {
  byType: AuditEventTypeBreakdown;
  loading: boolean;
}) {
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

    const lengths = nonZero.map(
      (item) => (item.count / Math.max(sum, 1)) * circumference
    );

    const segs = nonZero.map((item, idx) => {
      const pct = sum > 0 ? (item.count / sum) * 100 : 0;
      const len = lengths[idx];
      const offsetBefore = lengths
        .slice(0, idx)
        .reduce((acc, v) => acc + v, 0);
      const dashLen = Math.max(0, len - 4);
      return {
        ...item,
        pct,
        dashArray: `${dashLen} ${circumference}`,
        dashOffset: -offsetBefore,
      };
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
      className="tv-card flex flex-col justify-between p-5"
    >
      <div>
        <h2 className="text-[15px] font-semibold text-[#111111]">
          Events by type
        </h2>
        <p className="text-[12px] text-[#667085]">
          Distribution across recorded actions
        </p>
      </div>

      <p className="sr-only">
        {total === 0
          ? "No activity in this period."
          : DONUT_META.map(
              (item) =>
                `${item.label}: ${byType[item.key]} (${Math.round((byType[item.key] / total) * 100)}%)`
            ).join(", ")}
      </p>

      {loading ? (
        <div className="my-6 flex justify-center">
          <div className="h-36 w-36 animate-pulse rounded-full border-8 border-[#F3F4F6]" />
        </div>
      ) : total === 0 ? (
        <div className="my-6 flex h-36 items-center justify-center rounded-xl border border-dashed border-[#E5E7EB] text-[13px] text-[#667085]">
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
              <circle
                cx="72"
                cy="72"
                r="56"
                fill="none"
                stroke="#F3F4F6"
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
                  transition={{ duration: reduced ? 0 : 0.45 }}
                />
              ))}
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
              <span className="tabular-nums text-[22px] font-semibold text-[#111111]">
                {topSegment ? `${topSegment.pct}%` : "0%"}
              </span>
              <span className="text-[11px] text-[#667085]">
                {topSegment?.label ?? "None"}
              </span>
            </div>
          </div>
        </div>
      )}

      <div className="grid grid-cols-2 gap-x-4 gap-y-2 border-t border-[#E5E7EB] pt-3 text-[12px]">
        {DONUT_META.map((item) => {
          const count = byType[item.key] ?? 0;
          const pct = total > 0 ? Math.round((count / total) * 100) : 0;
          return (
            <div
              key={item.key}
              className="flex items-center justify-between gap-2"
            >
              <span className="flex items-center gap-1.5 text-[#667085]">
                <span
                  aria-hidden="true"
                  className="h-2 w-2 shrink-0 rounded-full"
                  style={{ backgroundColor: item.color }}
                />
                <span className="truncate">{item.label}</span>
              </span>
              <span className="tabular-nums font-medium text-[#111111]">
                {pct}%
              </span>
            </div>
          );
        })}
      </div>
    </section>
  );
}
