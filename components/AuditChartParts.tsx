"use client";

import * as m from "motion/react-m";
import type { AuditDailyPoint } from "@/lib/audit/summary";
import type { ChartPoint } from "./auditChartUtils";

export function SparkSvgChart({
  uid,
  reduced,
  points,
  linePath,
  areaPath,
  peakPoint,
}: {
  uid: string;
  reduced: boolean | null;
  points: ChartPoint[];
  linePath: string;
  areaPath: string;
  peakPoint: ChartPoint | null;
}) {
  return (
    <svg
      viewBox="0 0 320 88"
      preserveAspectRatio="none"
      className="h-full w-full overflow-visible"
      aria-hidden="true"
    >
      <defs>
        <linearGradient
          id={`spark-fill-${uid}`}
          x1="0%"
          y1="0%"
          x2="0%"
          y2="100%"
        >
          <stop offset="0%" stopColor="#2B2644" stopOpacity="0.16" />
          <stop offset="100%" stopColor="#2B2644" stopOpacity="0" />
        </linearGradient>
      </defs>

      {areaPath && (
        <m.path
          d={areaPath}
          fill={`url(#spark-fill-${uid})`}
          initial={reduced ? false : { opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: reduced ? 0 : 0.45 }}
        />
      )}
      {linePath && (
        <m.path
          d={linePath}
          fill="none"
          stroke="#2B2644"
          strokeWidth="2"
          strokeLinecap="round"
          initial={reduced ? false : { opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: reduced ? 0 : 0.45 }}
        />
      )}
      {peakPoint && points.length > 0 && (
        <circle
          cx={peakPoint.x}
          cy={peakPoint.y}
          r="3.5"
          fill="#2B2644"
          stroke="#FFFFFF"
          strokeWidth="2"
        />
      )}
    </svg>
  );
}

export function WideChartTable({ series }: { series: AuditDailyPoint[] }) {
  return (
    <div className="mt-4 max-h-[210px] overflow-auto rounded-xl border border-[#E5E7EB]">
      <table className="w-full text-left text-[12px]">
        <thead className="bg-[#F9FAFB] text-[#667085]">
          <tr>
            <th className="px-3 py-2 font-medium">Date</th>
            <th className="px-3 py-2 font-medium">Allowed</th>
            <th className="px-3 py-2 font-medium">Denied</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[#F3F4F6]">
          {series.map((row) => (
            <tr key={row.date}>
              <td className="tabular-nums px-3 py-1.5 text-[#667085]">
                {row.date}
              </td>
              <td className="tabular-nums px-3 py-1.5 font-medium text-[#111111]">
                {row.allowed}
              </td>
              <td className="tabular-nums px-3 py-1.5 font-medium text-[#111111]">
                {row.denied}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function WideChartSvg({
  uid,
  title,
  reduced,
  points,
  linePath,
  areaPath,
  activePoint,
  onHoverIdx,
}: {
  uid: string;
  title: string;
  reduced: boolean | null;
  points: ChartPoint[];
  linePath: string;
  areaPath: string;
  activePoint: ChartPoint | null;
  onHoverIdx: (idx: number | null) => void;
}) {
  const hitW = points.length > 1 ? 648 / points.length : 648;

  return (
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
            id={`wide-fill-${uid}`}
            x1="0%"
            y1="0%"
            x2="0%"
            y2="100%"
          >
            <stop offset="0%" stopColor="#2B2644" stopOpacity="0.18" />
            <stop offset="100%" stopColor="#2B2644" stopOpacity="0" />
          </linearGradient>
        </defs>

        {[0.25, 0.5, 0.75, 1].map((frac) => {
          const y = 24 + (210 - 50) * frac;
          return (
            <line
              key={frac}
              x1="16"
              x2="664"
              y1={y}
              y2={y}
              stroke="#E5E7EB"
              strokeDasharray="3 4"
              strokeWidth="1"
            />
          );
        })}

        <m.path
          d={areaPath}
          fill={`url(#wide-fill-${uid})`}
          initial={reduced ? false : { opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: reduced ? 0 : 0.45 }}
        />
        <m.path
          d={linePath}
          fill="none"
          stroke="#2B2644"
          strokeWidth="2.2"
          strokeLinecap="round"
          initial={reduced ? false : { opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: reduced ? 0 : 0.45 }}
        />

        {activePoint && (
          <>
            <line
              x1={activePoint.x}
              x2={activePoint.x}
              y1={24}
              y2={184}
              stroke="rgba(43, 38, 68, 0.25)"
              strokeDasharray="3 3"
              strokeWidth="1"
            />
            <circle
              cx={activePoint.x}
              cy={activePoint.y}
              r="5"
              fill="#2B2644"
              stroke="#FFFFFF"
              strokeWidth="2.5"
            />
          </>
        )}

        {points.map((pt, idx) => (
          <rect
            key={pt.label + idx}
            x={pt.x - hitW / 2}
            y={16}
            width={hitW}
            height={176}
            fill="transparent"
            onMouseEnter={() => onHoverIdx(idx)}
            onMouseLeave={() => onHoverIdx(null)}
          />
        ))}

        {points.length > 1 && (
          <>
            <text x={16} y={202} fill="#98A2B3" fontSize="11" textAnchor="start">
              {points[0].label}
            </text>
            <text
              x={340}
              y={202}
              fill="#98A2B3"
              fontSize="11"
              textAnchor="middle"
            >
              {points[Math.floor(points.length / 2)].label}
            </text>
            <text x={664} y={202} fill="#98A2B3" fontSize="11" textAnchor="end">
              {points[points.length - 1].label}
            </text>
          </>
        )}
      </svg>
    </div>
  );
}
