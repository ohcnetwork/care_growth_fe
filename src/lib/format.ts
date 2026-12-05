import type { Translate } from "@/hooks/useTranslation";

import { ageParts, DAYS_PER_MONTH } from "./growthReference";

/** "Birth", "6m", "2y", "2y 6m" for an age tick in days. */
export function formatAgeTick(days: number, t: Translate) {
  const months = Math.round(days / DAYS_PER_MONTH);
  if (months === 0) return t("birth");
  if (months < 12) return t("age_months_short", { count: months });
  const years = Math.floor(months / 12);
  const rest = months % 12;
  return [
    t("age_years_short", { count: years }),
    rest ? t("age_months_short", { count: rest }) : "",
  ]
    .filter(Boolean)
    .join(" ");
}

/** "5m 12d", "2y 3m": a child's age at a reading. */
export function formatAge(birth: number, time: number, t: Translate) {
  const { years, months, days } = ageParts(birth, time);
  return [
    years ? t("age_years_short", { count: years }) : "",
    months ? t("age_months_short", { count: months }) : "",
    days || (!years && !months)
      ? t("age_days_short", { count: days ?? 0 })
      : "",
  ]
    .filter(Boolean)
    .join(" ");
}
