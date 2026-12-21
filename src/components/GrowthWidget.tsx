import "../style/growth.css";

import { useGrowthData } from "@/hooks/useGrowthData";
import { useTranslation } from "@/hooks/useTranslation";
import { readingsOf } from "@/lib/api";
import {
  ageAxis,
  birthTime,
  growthPoints,
  INDICATORS,
} from "@/lib/growthReference";
import { indicatorsOf } from "@/lib/indicators";
import type { PluginPatientWidgetProps } from "@/types/host";

import { GrowthCard } from "./GrowthCard";

/** The WHO Child Growth Standards run to five years; the 2007 reference after. */
const STANDARDS_END_DAYS = 1826;

/**
 * Growth charts of a child: each chosen measurement by age, against the WHO
 * percentile curves for their sex. On an encounter and on history pages, it
 * reads the child's readings across encounters.
 */
export default function GrowthWidget({
  patientId,
  encounterId,
  encounter,
  title,
  config,
}: PluginPatientWidgetProps) {
  const { t, i18n } = useTranslation();
  const indicators = indicatorsOf(config);
  const { data, retry } = useGrowthData({
    patientId,
    encounterId,
    encounter,
    indicators,
  });
  const heading = title || t("widget_title");

  const body = (() => {
    if (data.status === "loading") {
      return (
        <div role="status" aria-label={t("loading")} className="cg-skeleton" />
      );
    }
    if (data.status === "error") {
      return (
        <div role="alert" className="cg-error">
          {t("load_failed")}
          <button type="button" onClick={retry}>
            {t("retry")}
          </button>
        </div>
      );
    }
    const birth = birthTime(data.patient.date_of_birth);
    const charts = indicators.map((indicator) => ({
      indicator,
      readings: readingsOf(data.observations, INDICATORS[indicator].codes),
    }));
    const empty = charts.filter((chart) => !chart.readings.length);
    const filled = charts.filter((chart) => chart.readings.length);
    const cards =
      birth === undefined
        ? []
        : filled.map(({ indicator, readings }) => ({
            indicator,
            table: data.tables[indicator],
            ...growthPoints({
              indicator,
              readings,
              birth,
              table: data.tables[indicator],
            }),
          }));
    const referenced = cards.filter((card) => card.table);
    const pastStandards = referenced.some(
      (card) =>
        ageAxis(
          card.points.map((point) => point.ageDays),
          INDICATORS[card.indicator].maxAgeDays,
        ).domain[1] > STANDARDS_END_DAYS,
    );
    return (
      <>
        {data.truncated && (
          <p className="cg-muted" role="status">
            {t("truncated", { count: data.observations.length })}
          </p>
        )}
        {birth === undefined ? (
          filled.length > 0 && (
            <p className="cg-notice" role="status">
              {t("needs_birth_date")}
            </p>
          )
        ) : (
          <div className="cg-grid-cards">
            {cards.map((card) => (
              <GrowthCard
                key={card.indicator}
                birth={birth}
                t={t}
                language={i18n.language}
                {...card}
              />
            ))}
          </div>
        )}
        {referenced.length > 0 && (
          <ul className="cg-legend">
            <li>
              <svg width="22" height="10" aria-hidden="true">
                <line x1="1" x2="21" y1="5" y2="5" className="cg-line" />
                <circle cx="11" cy="5" r="3" className="cg-point" />
              </svg>
              {t("legend_readings")}
            </li>
            <li>
              <svg width="18" height="10" aria-hidden="true">
                <line
                  x1="1"
                  x2="17"
                  y1="5"
                  y2="5"
                  className="cg-centile cg-centile-50"
                />
              </svg>
              {t("legend_median")}
            </li>
            <li>
              <span className="cg-swatch cg-swatch-inner" aria-hidden="true" />
              {t("legend_inner")}
            </li>
            <li>
              <span className="cg-swatch cg-swatch-outer" aria-hidden="true" />
              {t("legend_outer")}
            </li>
            <li className="cg-legend-source">
              {t(
                pastStandards
                  ? "legend_standards_reference"
                  : "legend_standards",
              )}
            </li>
          </ul>
        )}
        {empty.length > 0 && (
          <p className="cg-empty">
            {t("no_readings", {
              charts: empty
                .map(({ indicator }) => t(INDICATORS[indicator].label))
                .join(", "),
            })}
          </p>
        )}
      </>
    );
  })();

  return (
    <section className="care-growth-fe cg-frame" aria-label={heading}>
      <h2 className="cg-frame-title">{heading}</h2>
      <div className="cg-frame-body">{body}</div>
    </section>
  );
}
