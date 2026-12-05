import { useState } from "react";

import type { Translate } from "@/hooks/useTranslation";
import { formatAge } from "@/lib/format";
import {
  formatPercentile,
  formatZ,
  type GrowthFlag,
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

function FlagChip({ flag, t }: { flag?: GrowthFlag; t: Translate }) {
  if (!flag || flag.severity === "normal") return null;
  return (
    <span className={`cg-flag cg-flag-${flag.severity}`}>
      <span aria-hidden="true">{flag.direction === "high" ? "↑" : "↓"}</span>
      {t(
        `flag_${flag.severity === "critical" ? "critical_" : ""}${flag.direction}`,
      )}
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

  const standing = point
    ? [
        point.percentile !== undefined && formatPercentile(point.percentile),
        point.z !== undefined && formatZ(point.z),
        t("at_age", { age: formatAge(birth, point.time, t) }),
      ]
        .filter(Boolean)
        .join(" · ")
    : undefined;
  const change = point && previous ? point.value - previous.value : undefined;
  const flagged = points.filter(
    (candidate) => candidate.flag && candidate.flag.severity !== "normal",
  ).length;
  const when =
    point &&
    (focus === undefined
      ? relativeTime(point.time, language)
      : [
          new Intl.DateTimeFormat(language, {
            day: "numeric",
            month: "short",
            year: "numeric",
            hour: "2-digit",
            minute: "2-digit",
          }).format(point.time),
          point.enteredBy,
        ]
          .filter(Boolean)
          .join(" · "));

  return (
    <article className="cg-card">
      <header className="cg-card-header">
        <div className="cg-card-heading">
          <h3>{title}</h3>
          <p className="cg-muted">{table ? standing : t("no_reference")}</p>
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
        </div>
        {point && (
          <div className="cg-reading" role="status">
            <div>
              <span className="cg-reading-value">{format(point.value)}</span>
              <span className="cg-muted"> {unit}</span>
            </div>
            <div className="cg-reading-meta">
              <FlagChip flag={point.flag} t={t} />
              {change !== undefined && (
                <span title={t("change_since_previous")}>
                  {`${change > 0 ? "+" : change < 0 ? "−" : "±"}${format(Math.abs(change))}`}
                </span>
              )}
              <span>{when}</span>
            </div>
          </div>
        )}
      </header>
      {point?.note && focus !== undefined && (
        <p className="cg-note">{point.note}</p>
      )}
      {points.length > 0 && (
        <GrowthChart
          indicator={indicator}
          points={points}
          table={table}
          focus={focus}
          onFocus={setFocus}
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
