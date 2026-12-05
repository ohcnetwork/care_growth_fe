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
/** Readings labelled with their value: all of a few, else the ends and extremes. */
const MAX_LABELS = 6;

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

function labelledIndices(values: number[]) {
  if (values.length <= MAX_LABELS) return new Set(values.keys());
  const min = values.indexOf(Math.min(...values));
  const max = values.indexOf(Math.max(...values));
  return new Set([0, values.length - 1, min, max]);
}

interface GrowthChartProps {
  indicator: GrowthIndicator;
  points: GrowthPoint[];
  table?: GrowthTable;
  /** The reading under the cursor, by index. */
  focus?: number;
  onFocus: (index: number | undefined) => void;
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
    const px = clientX - svg.getBoundingClientRect().left;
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

  const lowest = layout.curves[0]?.points ?? [];
  const highest = layout.curves.at(-1)?.points ?? [];
  const focused = focus === undefined ? undefined : points[focus];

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
            <text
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

          {lowest.length > 1 && (
            <path
              d={`${pathOf(highest.map((p) => ({ x: x(p.age), y: y(p.value) })))}${[
                ...lowest,
              ]
                .reverse()
                .map((p) => `L${x(p.age)},${y(p.value)}`)
                .join("")}Z`}
              className="cg-band"
            />
          )}
          {layout.curves.map(({ centile, points: curve }) => {
            const end = curve.at(-1);
            if (!end) return null;
            return (
              <g key={centile} data-centile={centile}>
                <path
                  d={pathOf(curve.map((p) => ({ x: x(p.age), y: y(p.value) })))}
                  className={`cg-centile cg-centile-${centile}`}
                />
                <text
                  x={x(end.age) + 4}
                  y={y(end.value)}
                  dominantBaseline="middle"
                  className="cg-centile-label"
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
              d={pathOf(
                points.map((p) => ({ x: x(p.ageDays), y: y(p.value) })),
              )}
              className="cg-line"
            />
          )}
          {points.map((point, index) => {
            const cx = x(point.ageDays);
            const cy = y(point.value);
            const emphasized = index === focus;
            const flag = point.flag;
            const size =
              (flag?.severity === "critical" ? 6 : 5) + (emphasized ? 1 : 0);
            return (
              <g key={point.id}>
                {!flag || flag.severity === "normal" ? (
                  <circle
                    cx={cx}
                    cy={cy}
                    r={emphasized ? 4.5 : 3.5}
                    className="cg-point"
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
                    x={cx}
                    y={cy - 9}
                    // Near an edge, the label sits inside the plot.
                    textAnchor={
                      cx < MARGIN.left + 16
                        ? "start"
                        : cx > right - 16
                          ? "end"
                          : "middle"
                    }
                    className="cg-value"
                  >
                    {point.value.toFixed(spec.precision)}
                  </text>
                )}
              </g>
            );
          })}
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
