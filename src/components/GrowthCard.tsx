import { useState } from "react";

import type { Translate } from "@/hooks/useTranslation";
import { formatAge } from "@/lib/format";
import {
  formatPercentile,
  formatZ,
  type GrowthIndicator,
  type GrowthPoint,
  type GrowthTable,
  INDICATORS,
  type Reading,
} from "@/lib/growthReference";

import { GrowthChart } from "./GrowthChart";

const RELATIVE_UNITS: [Intl.RelativeTimeFormatUnit, number][] = [
  ["year", 365 * 24 * 60 * 60 * 1000],
  ["month", 30 * 24 * 60 * 60 * 1000],
  ["day", 24 * 60 * 60 * 1000],
  ["hour", 60 * 60 * 1000],
  ["minute", 60 * 1000],
];

/** "2 months ago" */
function relativeTime(time: number, language: string) {
  const elapsed = time - Date.now();
  const format = new Intl.RelativeTimeFormat(language, { numeric: "auto" });
  for (const [unit, size] of RELATIVE_UNITS) {
    if (Math.abs(elapsed) >= size) {
      return format.format(Math.round(elapsed / size), unit);
    }
  }
  return format.format(0, "minute");
}

/** The reading's percentile, coloured by whether it is in range; a reading
 *  out of range also says which way. */
function StandingPill({ point, t }: { point: GrowthPoint; t: Translate }) {
  const flag = point.flag;
  const out = flag && flag.severity !== "normal";
  if (point.percentile === undefined && !out) return null;
  return (
    <span className={`cg-pill cg-pill-${flag?.severity ?? "normal"}`}>
      {out && (
        <>
          <span aria-hidden="true">
            {flag.direction === "high" ? "↑" : "↓"}
          </span>
          {t(
            `flag_${flag.severity === "critical" ? "critical_" : ""}${flag.direction}`,
          )}
          {point.percentile !== undefined && " · "}
        </>
      )}
      {point.percentile !== undefined && formatPercentile(point.percentile)}
    </span>
  );
}

interface GrowthCardProps {
  indicator: GrowthIndicator;
  points: GrowthPoint[];
  birth: number;
  /** The WHO reference for the child's sex; absent without one. */
  table?: GrowthTable;
  outside: Reading[];
  otherUnit: Reading[];
  t: Translate;
  language: string;
}

/**
 * One growth chart, with a header that shows the latest reading, or the
 * reading under the cursor: its value, where it stands against the WHO
 * reference, and the child's age then.
 */
export function GrowthCard({
  indicator,
  points,
  birth,
  table,
  outside,
  otherUnit,
  t,
  language,
}: GrowthCardProps) {
  const [focus, setFocus] = useState<number>();
  const spec = INDICATORS[indicator];
  const title = t(spec.label);
  const unit = spec.unit.display ?? spec.unit.code;
  const index = focus ?? points.length - 1;
  const point = points[index];
  const previous = index > 0 ? points[index - 1] : undefined;
  const format = (value: number) => value.toFixed(spec.precision);

  const age = point && formatAge(birth, point.time, t);
  const change = point && previous ? point.value - previous.value : undefined;
  const flagged = points.filter(
    (candidate) => candidate.flag && candidate.flag.severity !== "normal",
  ).length;
  // CARE writes English dates day first (9 Jul 2026).
  const dateLocale = language === "en" ? "en-IN" : language;
  const when =
    point &&
    (focus === undefined
      ? relativeTime(point.time, language)
      : [
          new Intl.DateTimeFormat(dateLocale, {
            day: "numeric",
            month: "short",
            year: "numeric",
            hour: "numeric",
            minute: "2-digit",
          }).format(point.time),
          point.enteredBy,
        ]
          .filter(Boolean)
          .join(" · "));
  const meta = point && [t("age_old", { age }), when].join(" · ");
  const hasNotes = points.some((candidate) => candidate.note);

  return (
    <article className="cg-card">
      {/* Every row is one line whichever reading it shows, so the chart
          below stays put as the cursor moves between readings. */}
      <header className="cg-card-header" role="status">
        <div className="cg-row">
          <h3 className="cg-clip" title={title}>
            {title}
          </h3>
          {point && (
            <p className="cg-reading">
              <span className="cg-reading-value">{format(point.value)}</span>
              <span className="cg-muted"> {unit}</span>
            </p>
          )}
        </div>
        <div className="cg-row">
          {table ? (
            point && (
              <p className="cg-standing">
                <StandingPill point={point} t={t} />
                {point.z !== undefined && (
                  <span className="cg-muted">{formatZ(point.z)}</span>
                )}
              </p>
            )
          ) : (
            <p className="cg-muted cg-clip">{t("no_reference")}</p>
          )}
          {change !== undefined && (
            <p
              className="cg-change cg-muted"
              title={t("change_since_previous")}
            >
              <span aria-hidden="true">
                {change > 0 ? "▲" : change < 0 ? "▼" : "±"}
              </span>{" "}
              <span className="cg-sr-only">
                {change > 0 ? "+" : change < 0 ? "−" : ""}
              </span>
              {`${format(Math.abs(change))} ${unit}`}
            </p>
          )}
        </div>
        {meta && (
          <p className="cg-meta cg-clip" title={meta}>
            {meta}
          </p>
        )}
        {hasNotes && (
          <p
            className={`cg-note cg-clip${point?.note ? "" : " cg-note-empty"}`}
            title={point?.note}
          >
            {point?.note || "\u00a0"}
          </p>
        )}
        {outside.length > 0 && (
          <p className="cg-muted">
            {t("outside_ages", { count: outside.length })}
          </p>
        )}
        {otherUnit.length > 0 && (
          <p className="cg-muted">
            {t("other_unit", { count: otherUnit.length })}
          </p>
        )}
      </header>
      {points.length > 0 && (
        <GrowthChart
          indicator={indicator}
          points={points}
          table={table}
          focus={focus}
          onFocus={setFocus}
          focusLabel={focus === undefined ? undefined : age}
          summary={t("chart_summary", {
            title,
            count: points.length,
            value: `${format(points[points.length - 1].value)} ${unit}`,
            flagged,
          })}
          t={t}
        />
      )}
    </article>
  );
}
