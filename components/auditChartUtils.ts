import type { AuditDailyPoint } from "@/lib/audit/summary";

export interface ChartPoint {
  x: number;
  y: number;
  value: number;
  label: string;
}

export function buildMonotonePath(points: ChartPoint[]): {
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

export function formatDayShort(isoDate: string): string {
  const [y, mo, d] = isoDate.split("-").map(Number);
  if (!y || !mo || !d) return isoDate;
  return new Date(Date.UTC(y, mo - 1, d)).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
}

export function formatMonthName(isoDate: string): string {
  const [y, mo, d] = isoDate.split("-").map(Number);
  if (!y || !mo || !d) return isoDate;
  return new Date(Date.UTC(y, mo - 1, d)).toLocaleDateString(undefined, {
    month: "long",
    timeZone: "UTC",
  });
}

export function buildSeriesChartGeometry(
  series: AuditDailyPoint[],
  valueKey: "allowed" | "denied",
  dims: { w: number; h: number; padX: number; padTop: number; padBottom: number }
): {
  points: ChartPoint[];
  linePath: string;
  areaPath: string;
  peakIdx: number;
  hasData: boolean;
} {
  if (series.length === 0) {
    return {
      points: [],
      linePath: "",
      areaPath: "",
      peakIdx: -1,
      hasData: false,
    };
  }

  const usableH = dims.h - dims.padTop - dims.padBottom;
  const values = series.map((s) => s[valueKey]);
  const maxVal = Math.max(...values, 1);
  const anyNonZero = values.some((v) => v > 0);
  const stepX =
    series.length > 1 ? (dims.w - dims.padX * 2) / (series.length - 1) : 0;

  const points: ChartPoint[] = series.map((item, idx) => ({
    x: dims.padX + idx * stepX,
    y: dims.padTop + usableH - (item[valueKey] / maxVal) * usableH,
    value: item[valueKey],
    label: formatDayShort(item.date),
  }));

  const { linePath, areaPath } = buildMonotonePath(points);
  let peakIdx = points.length - 1;
  for (let i = 0; i < points.length; i++) {
    if (points[i].value >= points[peakIdx].value) peakIdx = i;
  }

  return { points, linePath, areaPath, peakIdx, hasData: anyNonZero };
}
