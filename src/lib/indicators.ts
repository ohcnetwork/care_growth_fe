/** The WHO references a growth chart can read against. */
export const GROWTH_INDICATORS = [
  "weight_for_age",
  "length_for_age",
  "head_circumference_for_age",
  "bmi_for_age",
] as const;
export type GrowthIndicator = (typeof GROWTH_INDICATORS)[number];

/** Charts shown when the widget's settings choose none. */
const DEFAULT_INDICATORS: GrowthIndicator[] = [
  "weight_for_age",
  "length_for_age",
  "head_circumference_for_age",
];

/** The chosen WHO references, in the order the settings list them. */
export function indicatorsOf(config: Record<string, unknown>) {
  const chosen = Array.isArray(config.indicators) ? config.indicators : [];
  const known = GROWTH_INDICATORS.filter((indicator) =>
    chosen.includes(indicator),
  );
  return known.length ? known : DEFAULT_INDICATORS;
}
