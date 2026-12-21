import {
  type KeyboardEvent,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import type { Translate } from "@/hooks/useTranslation";
import { formatAgeTick } from "@/lib/format";
import {
  ageAxis,
  centileCurves,
  type GrowthIndicator,
  type GrowthPoint,
  type GrowthTable,
  INDICATORS,
  valueAxis,
} from "@/lib/growthReference";

const HEIGHT = 220;
const MARGIN = { top: 14, right: 36, bottom: 24, left: 40 };
/** The gap the percentile labels at the right keep between them. */
const LABEL_GAP = 10;

/** The width of an element, kept up to date as it resizes. */
function useWidth() {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) =>
      setWidth(Math.floor(entry.contentRect.width)),
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return { ref, width };
}

const pathOf = (points: { x: number; y: number }[]) =>
  points.map((p, i) => `${i ? "L" : "M"}${p.x},${p.y}`).join("");

/** Readings labelled with their value: the first, the latest and the extremes. */
function labelledIndices(values: number[]) {
  const min = values.indexOf(Math.min(...values));
  const max = values.indexOf(Math.max(...values));
  return new Set([0, values.length - 1, min, max]);
}

/** A smooth line through the readings (Catmull-Rom as cubic Béziers). */
function smoothPath(points: { x: number; y: number }[]) {
  return points
    .map((p, i) => {
      if (i === 0) return `M${p.x},${p.y}`;
      const p0 = points[i - 2] ?? points[i - 1];
      const p1 = points[i - 1];
      const p3 = points[i + 1] ?? p;
      const c1 = { x: p1.x + (p.x - p0.x) / 6, y: p1.y + (p.y - p0.y) / 6 };
      const c2 = { x: p.x - (p3.x - p1.x) / 6, y: p.y - (p3.y - p1.y) / 6 };
      return `C${c1.x},${c1.y} ${c2.x},${c2.y} ${p.x},${p.y}`;
    })
    .join("");
}

/** The region between two curves of the same ages. */
const bandPath = (
  lower: { x: number; y: number }[],
  upper: { x: number; y: number }[],
) =>
  `${pathOf(upper)}${[...lower]
    .reverse()
    .map((p) => `L${p.x},${p.y}`)
    .join("")}Z`;

/** Label heights at the right edge, pushed apart so none overlap. */
function spreadLabels(ys: number[]) {
  const order = ys.map((y, i) => ({ y, i })).sort((a, b) => b.y - a.y);
  for (let k = 1; k < order.length; k++) {
    order[k].y = Math.min(order[k].y, order[k - 1].y - LABEL_GAP);
  }
  const spread = [...ys];
  for (const { y, i } of order) spread[i] = y;
  return spread;
}

interface GrowthChartProps {
  indicator: GrowthIndicator;
  points: GrowthPoint[];
  table?: GrowthTable;
  /** The reading under the cursor, by index. */
  focus?: number;
  onFocus: (index: number | undefined) => void;
  /** The focused reading's age, shown on the age axis. */
  focusLabel?: string;
  /** Read out for the chart as a whole. */
  summary: string;
  t: Translate;
}

/**
 * A child's readings by age, against the WHO percentile curves: the 3rd to
 * 97th shaded as the normal range, the median solid, the 15th and 85th
 * dashed. Readings outside the 3rd to 97th point the way they are out.
 */
export function GrowthChart({
  indicator,
  points,
  table,
  focus,
  onFocus,
  focusLabel,
  summary,
  t,
}: GrowthChartProps) {
  const { ref, width } = useWidth();
  const spec = INDICATORS[indicator];

  const layout = useMemo(() => {
    const ages = ageAxis(
      points.map((point) => point.ageDays),
      spec.maxAgeDays,
    );
    const curves = table
      ? centileCurves(table, ages.domain, spec.maxAgeDays)
      : [];
    const values = valueAxis([
      ...points.map((point) => point.value),
      ...curves.flatMap((curve) => curve.points.map((point) => point.value)),
    ]);
    return { ages, values, curves };
  }, [points, table, spec.maxAgeDays]);

  const plotWidth = Math.max(0, width - MARGIN.left - MARGIN.right);
  const plotHeight = HEIGHT - MARGIN.top - MARGIN.bottom;
  const [a0, a1] = layout.ages.domain;
  const [v0, v1] = layout.values.domain;
  const x = (age: number) => MARGIN.left + ((age - a0) / (a1 - a0)) * plotWidth;
  const y = (value: number) =>
    MARGIN.top + (1 - (value - v0) / (v1 - v0)) * plotHeight;
  const right = MARGIN.left + plotWidth;
  const bottom = MARGIN.top + plotHeight;
  const labelled = labelledIndices(points.map((point) => point.value));

  const nearest = (clientX: number, svg: SVGSVGElement) => {
    // In chart units, also when the page is zoomed or scaled.
    const box = svg.getBoundingClientRect();
    const px = ((clientX - box.left) * width) / box.width;
    let best = 0;
    points.forEach((point, index) => {
      if (
        Math.abs(x(point.ageDays) - px) < Math.abs(x(points[best].ageDays) - px)
      ) {
        best = index;
      }
    });
    return best;
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const last = points.length - 1;
    const current = focus ?? last;
    const keys: Record<string, number | undefined> = {
      ArrowLeft: Math.max(0, current - 1),
      ArrowRight: Math.min(last, current + 1),
      Home: 0,
      End: last,
      Escape: undefined,
    };
    if (!(event.key in keys)) return;
    event.preventDefault();
    onFocus(keys[event.key]);
  };

  const toXY = (curve: { age: number; value: number }[]) =>
    curve.map((p) => ({ x: x(p.age), y: y(p.value) }));
  const curveOf = (centile: number) =>
    toXY(
      layout.curves.find((curve) => curve.centile === centile)?.points ?? [],
    );
  const outer = [curveOf(3), curveOf(97)];
  const inner = [curveOf(15), curveOf(85)];
  const labelYs = spreadLabels(
    layout.curves.map(({ points: curve }) => y(curve.at(-1)?.value ?? 0)),
  );
  const focused = focus === undefined ? undefined : points[focus];
  // The reading the header shows: the one under the cursor, else the latest.
  const active = focus ?? points.length - 1;
  const chipWidth = focusLabel ? focusLabel.length * 6.3 + 14 : 0;

  return (
    <div
      ref={ref}
      role="group"
      tabIndex={0}
      aria-label={summary}
      className="cg-chart"
      onKeyDown={onKeyDown}
      onBlur={() => onFocus(undefined)}
    >
      {width > 0 && (
        <svg width={width} height={HEIGHT} role="img" aria-hidden="true">
          {layout.values.ticks.map((tick) => (
            <g key={`y-${tick}`}>
              <line
                x1={MARGIN.left}
                x2={right}
                y1={y(tick)}
                y2={y(tick)}
                className="cg-grid"
              />
              <text
                x={MARGIN.left - 6}
                y={y(tick)}
                textAnchor="end"
                dominantBaseline="middle"
                className="cg-tick"
              >
                {tick}
              </text>
            </g>
          ))}
          {layout.ages.ticks.map((tick) => (
            // The focused reading's age label takes the place of ticks it meets.
            <text
              visibility={
                focused &&
                focusLabel &&
                Math.abs(x(tick) - x(focused.ageDays)) < chipWidth / 2 + 16
                  ? "hidden"
                  : undefined
              }
              key={`x-${tick}`}
              x={x(tick)}
              y={bottom + 16}
              textAnchor="middle"
              className="cg-tick"
            >
              {formatAgeTick(tick, t)}
            </text>
          ))}
          <line
            x1={MARGIN.left}
            x2={right}
            y1={bottom}
            y2={bottom}
            className="cg-axis"
          />

          {outer[0].length > 1 && (
            <path d={bandPath(outer[0], outer[1])} className="cg-band" />
          )}
          {inner[0].length > 1 && (
            <path
              d={bandPath(inner[0], inner[1])}
              className="cg-band cg-band-inner"
            />
          )}
          {layout.curves.map(({ centile, points: curve }, index) => {
            const end = curve.at(-1);
            if (!end) return null;
            return (
              <g key={centile} data-centile={centile}>
                {(centile === 3 || centile === 50 || centile === 97) && (
                  <path
                    d={pathOf(toXY(curve))}
                    className={`cg-centile cg-centile-${centile}`}
                  />
                )}
                <text
                  x={x(end.age) + 6}
                  y={labelYs[index]}
                  dominantBaseline="middle"
                  className={`cg-centile-label cg-centile-label-${centile}`}
                >
                  {`P${centile}`}
                </text>
              </g>
            );
          })}

          {focused && (
            <line
              x1={x(focused.ageDays)}
              x2={x(focused.ageDays)}
              y1={MARGIN.top}
              y2={bottom}
              className="cg-cursor"
            />
          )}
          {points.length > 1 && (
            <path
              d={smoothPath(
                points.map((p) => ({ x: x(p.ageDays), y: y(p.value) })),
              )}
              className="cg-line"
            />
          )}
          {points.map((point, index) => {
            const cx = x(point.ageDays);
            const cy = y(point.value);
            const emphasized = index === active;
            const flag = point.flag;
            const size =
              (flag?.severity === "critical" ? 6 : 5) + (emphasized ? 1 : 0);
            const anchor =
              cx < MARGIN.left + 16
                ? "start"
                : cx > right - 16
                  ? "end"
                  : "middle";
            return (
              <g key={point.id}>
                {emphasized && (
                  <circle cx={cx} cy={cy} r={9} className="cg-halo" />
                )}
                {!flag || flag.severity === "normal" ? (
                  <circle
                    cx={cx}
                    cy={cy}
                    r={emphasized ? 4.5 : 3.25}
                    className={
                      emphasized ? "cg-point cg-point-active" : "cg-point"
                    }
                  />
                ) : (
                  <path
                    d={
                      flag.direction === "high"
                        ? `M${cx},${cy - size}L${cx + size},${cy + size * 0.8}L${cx - size},${cy + size * 0.8}Z`
                        : `M${cx},${cy + size}L${cx + size},${cy - size * 0.8}L${cx - size},${cy - size * 0.8}Z`
                    }
                    className={`cg-mark cg-mark-${flag.severity}`}
                  />
                )}
                {labelled.has(index) && (
                  <text
                    // Near an edge, the label sits inside the plot.
                    x={
                      anchor === "start"
                        ? cx + 6
                        : anchor === "end"
                          ? cx - 6
                          : cx
                    }
                    y={cy - 12}
                    textAnchor={anchor}
                    className="cg-value"
                  >
                    {point.value.toFixed(spec.precision)}
                  </text>
                )}
              </g>
            );
          })}
          {focused && focusLabel && (
            <g className="cg-age-chip">
              <rect
                x={x(focused.ageDays) - chipWidth / 2}
                y={bottom + 4}
                width={chipWidth}
                height={18}
                rx={9}
              />
              <text
                x={x(focused.ageDays)}
                y={bottom + 16.5}
                textAnchor="middle"
              >
                {focusLabel}
              </text>
            </g>
          )}
          <rect
            x={MARGIN.left}
            y={MARGIN.top}
            width={plotWidth}
            height={plotHeight}
            fill="transparent"
            onPointerMove={(event) =>
              onFocus(
                nearest(event.clientX, event.currentTarget.ownerSVGElement!),
              )
            }
            onPointerLeave={() => onFocus(undefined)}
          />
        </svg>
      )}
    </div>
  );
}
