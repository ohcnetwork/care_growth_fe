import "../style/growth.css";

import { useGrowthData } from "@/hooks/useGrowthData";
import { useTranslation } from "@/hooks/useTranslation";
import { readingsOf } from "@/lib/api";
import { birthTime, growthPoints, INDICATORS } from "@/lib/growthReference";
import { indicatorsOf } from "@/lib/indicators";
import type { PluginPatientWidgetProps } from "@/types/host";

import { GrowthCard } from "./GrowthCard";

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
            {filled.map(({ indicator, readings }) => (
              <GrowthCard
                key={indicator}
                indicator={indicator}
                birth={birth}
                table={data.tables[indicator]}
                t={t}
                language={i18n.language}
                {...growthPoints({
                  indicator,
                  readings,
                  birth,
                  table: data.tables[indicator],
                })}
              />
            ))}
          </div>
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
