export interface BandPoint {
  label: string;
  upper: number;
  lower: number;
}

export interface BandPlotPoint {
  x: number;
  y: number;
  value: number;
  label: string;
}

export interface BandGeometry {
  width: number;
  height: number;
  maxY: number;
  ticks: number[];
  upperPoints: BandPlotPoint[];
  lowerPoints: BandPlotPoint[];
  bandPolygonPoints: string;
  columnBands: Array<{ x: number; width: number; alt: boolean }>;
}

const DEFAULT_WIDTH = 640;
const DEFAULT_HEIGHT = 220;
const PAD_LEFT = 16;
const PAD_RIGHT = 56;
const PAD_TOP = 16;
const PAD_BOTTOM = 28;

/** Computes pure SVG coordinates, grid ticks, and closed hatch polygon for BandChart. */
export function computeBandChartGeometry(
  points: BandPoint[],
  dims?: { width?: number; height?: number },
): BandGeometry {
  const width = dims?.width ?? DEFAULT_WIDTH;
  const height = dims?.height ?? DEFAULT_HEIGHT;

  if (points.length === 0) {
    return {
      width,
      height,
      maxY: 1,
      ticks: [0],
      upperPoints: [],
      lowerPoints: [],
      bandPolygonPoints: '',
      columnBands: [],
    };
  }

  const rawMax = Math.max(...points.flatMap((p) => [p.upper, p.lower, 0]));
  const maxY = rawMax > 0 && Number.isFinite(rawMax) ? rawMax : 1;
  const ticks = [0, Math.round(maxY * 0.33), Math.round(maxY * 0.66), Math.round(maxY)];

  const plotW = Math.max(1, width - PAD_LEFT - PAD_RIGHT);
  const plotH = Math.max(1, height - PAD_TOP - PAD_BOTTOM);
  const stepX = points.length > 1 ? plotW / (points.length - 1) : 0;

  const toY = (val: number) => {
    const clamped = Math.max(0, Number.isFinite(val) ? val : 0);
    return Number((PAD_TOP + plotH - (clamped / maxY) * plotH).toFixed(2));
  };

  const upperPoints: BandPlotPoint[] = [];
  const lowerPoints: BandPlotPoint[] = [];
  const hiPoly: string[] = [];
  const loPoly: string[] = [];

  points.forEach((pt, idx) => {
    const x = Number((points.length === 1 ? PAD_LEFT + plotW / 2 : PAD_LEFT + idx * stepX).toFixed(2));
    const yUpper = toY(pt.upper);
    const yLower = toY(pt.lower);

    upperPoints.push({ x, y: yUpper, value: pt.upper, label: pt.label });
    lowerPoints.push({ x, y: yLower, value: pt.lower, label: pt.label });

    const hi = Math.max(pt.upper, pt.lower);
    const lo = Math.min(pt.upper, pt.lower);
    hiPoly.push(`${x},${toY(hi)}`);
    loPoly.push(`${x},${toY(lo)}`);
  });

  const bandPolygonPoints = [...hiPoly, ...loPoly.reverse()].join(' ');
  const colW = points.length > 1 ? plotW / points.length : plotW;
  const columnBands = points.map((_, idx) => ({
    x: Number((PAD_LEFT + idx * colW).toFixed(2)),
    width: Number(colW.toFixed(2)),
    alt: idx % 2 === 1,
  }));

  return {
    width,
    height,
    maxY,
    ticks,
    upperPoints,
    lowerPoints,
    bandPolygonPoints,
    columnBands,
  };
}
