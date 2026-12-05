import type { Code, Gender } from "@/types/host";

import type { GrowthIndicator } from "./indicators";

/**
 * Growth charts read a child's readings against the WHO Child Growth
 * Standards (2006) to five years and the WHO Reference 2007 from five to
 * nineteen, with the LMS method of both. The tables are in
 * `src/growthReferences/`; see the README there.
 */

/** The L (skewness), M (median) and S (spread) of the LMS method at one age. */
export type Lms = [l: number, m: number, s: number];

/**
 * One WHO reference for one sex: the Child Growth Standards by day of age
 * (from birth to 1826 days), then the 2007 references by month of age.
 */
export interface GrowthTable {
  days: Lms[];
  months?: { from: number; lms: Lms[] };
}

export type GrowthSex = "male" | "female";

export { GROWTH_INDICATORS, type GrowthIndicator } from "./indicators";

export type Severity = "normal" | "abnormal" | "critical";

/** How a reading compares with the reference. */
export interface GrowthFlag {
  severity: Severity;
  direction?: "low" | "high";
}

/** A numeric reading of a measurement. */
export interface Reading {
  id: string;
  time: number;
  value: number;
  unit?: Code;
  enteredBy?: string;
  note?: string;
}

/** A reading in the reference's unit, at the child's age. */
export interface GrowthPoint extends Reading {
  /** Age at the reading, in days from the date of birth. */
  ageDays: number;
  /** Absent without a reference for the child's sex. */
  z?: number;
  percentile?: number;
  flag?: GrowthFlag;
}

const DAY = 24 * 60 * 60 * 1000;
/** WHO's month: a year of 365.25 days in twelve. */
export const DAYS_PER_MONTH = 30.4375;
const UCUM = "http://unitsofmeasure.org";

const ucum = (code: string, display = code): Code => ({
  system: UCUM,
  code,
  display,
});
const loinc = (code: string, display: string): Code => ({
  system: "http://loinc.org",
  code,
  display,
});

const KG_PER_LB = 0.45359237;
const CM_PER_IN = 2.54;

interface IndicatorSpec {
  /** The unit of the WHO tables, which readings are converted to. */
  unit: Code;
  /** Factors to the unit, by unit code or display. */
  factors: Record<string, number>;
  /**
   * Weight and BMI are skewed, so WHO counts a z-score beyond ±3 in steps of
   * the distance between the 2 and 3 SD lines (its restricted method).
   */
  adjusted: boolean;
  /** Readings at or after this age, in days, are past the references. */
  maxAgeDays: number;
  /** Decimal places shown. */
  precision: number;
  /** The measurements read. */
  codes: Code[];
  /** Translation key of its name. */
  label: string;
}

export const INDICATORS: Record<GrowthIndicator, IndicatorSpec> = {
  weight_for_age: {
    unit: ucum("kg"),
    factors: {
      kg: 1,
      g: 0.001,
      "[lb_av]": KG_PER_LB,
      lb: KG_PER_LB,
      lbs: KG_PER_LB,
      "[oz_av]": KG_PER_LB / 16,
      oz: KG_PER_LB / 16,
    },
    adjusted: true,
    // The WHO 2007 weight reference stops at ten years.
    maxAgeDays: 121 * DAYS_PER_MONTH,
    precision: 2,
    codes: [
      loinc("29463-7", "Body weight"),
      loinc("3141-9", "Body weight Measured"),
    ],
    label: "weight_for_age",
  },
  length_for_age: {
    unit: ucum("cm"),
    factors: { cm: 1, mm: 0.1, m: 100, "[in_i]": CM_PER_IN, in: CM_PER_IN },
    adjusted: false,
    maxAgeDays: 229 * DAYS_PER_MONTH,
    precision: 1,
    codes: [
      loinc("3137-7", "Body height Measured"),
      loinc("8302-2", "Body height"),
      loinc("8306-3", "Body height --lying"),
    ],
    label: "length_for_age",
  },
  head_circumference_for_age: {
    unit: ucum("cm"),
    factors: { cm: 1, mm: 0.1, "[in_i]": CM_PER_IN, in: CM_PER_IN },
    adjusted: false,
    // The standards stop at five years; ages round to the day.
    maxAgeDays: 1826.5,
    precision: 1,
    codes: [
      loinc("9843-4", "Head Occipital-frontal circumference"),
      loinc("8287-5", "Head Occipital-frontal circumference by Tape measure"),
    ],
    label: "head_circumference_for_age",
  },
  bmi_for_age: {
    unit: ucum("kg/m2", "kg/m²"),
    factors: { "kg/m2": 1, "kg/m²": 1 },
    adjusted: true,
    maxAgeDays: 229 * DAYS_PER_MONTH,
    precision: 1,
    codes: [loinc("39156-5", "Body mass index (BMI) [Ratio]")],
    label: "bmi_for_age",
  },
};

/** The reference for a recorded gender; WHO has references for boys and girls only. */
export function growthSex(gender?: Gender): GrowthSex | undefined {
  return gender === "male" || gender === "female" ? gender : undefined;
}

/** The time of a date of birth ("YYYY-MM-DD"), at local midnight. */
export function birthTime(dateOfBirth?: string | null) {
  const match = dateOfBirth?.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return undefined;
  const [, year, month, day] = match.map(Number);
  return new Date(year, month - 1, day).getTime();
}

export const ageInDays = (time: number, birth: number) => (time - birth) / DAY;

/**
 * The LMS values at an age: the day's row of the standards (WHO rounds the
 * age to the nearest day), then the 2007 references, interpolated between
 * months as WHO does.
 */
export function lmsAt(table: GrowthTable, ageDays: number): Lms | undefined {
  if (!(ageDays >= 0)) return undefined;
  const day = Math.floor(ageDays + 0.5);
  if (day < table.days.length) return table.days[day];
  if (!table.months) return undefined;
  const index = ageDays / DAYS_PER_MONTH - table.months.from;
  if (index < 0 || index >= table.months.lms.length - 1) return undefined;
  const low = Math.floor(index);
  const share = index - low;
  const [from, to] = [table.months.lms[low], table.months.lms[low + 1]];
  return [0, 1, 2].map(
    (part) => from[part] + share * (to[part] - from[part]),
  ) as Lms;
}

/** The value at a z-score. */
export function valueAtZ([l, m, s]: Lms, z: number) {
  return l === 0 ? m * Math.exp(s * z) : m * (1 + l * s * z) ** (1 / l);
}

/** A value's z-score, by WHO's restricted method beyond ±3 where `adjusted`. */
export function zScore(value: number, lms: Lms, adjusted: boolean) {
  const [l, m, s] = lms;
  const z =
    l === 0 ? Math.log(value / m) / s : ((value / m) ** l - 1) / (s * l);
  if (!adjusted || Math.abs(z) <= 3) return z;
  const sd3 = valueAtZ(lms, Math.sign(z) * 3);
  const sd2 = valueAtZ(lms, Math.sign(z) * 2);
  return Math.sign(z) * 3 + (value - sd3) / Math.abs(sd3 - sd2);
}

/** The share of children below a z-score, as a percentile (normal distribution). */
export function percentileOf(z: number) {
  // Abramowitz and Stegun 26.2.17, accurate to 7.5e-8.
  const t = 1 / (1 + 0.2316419 * Math.abs(z));
  const density = Math.exp((-z * z) / 2) / Math.sqrt(2 * Math.PI);
  const tail =
    density *
    t *
    (0.31938153 +
      t *
        (-0.356563782 +
          t * (1.781477937 + t * (-1.821255978 + t * 1.330274429))));
  return 100 * (z > 0 ? 1 - tail : tail);
}

/** The percentile curves drawn, as on WHO's percentile charts, with their z-scores. */
export const CENTILES = [
  { centile: 3, z: -1.880793608 },
  { centile: 15, z: -1.036433389 },
  { centile: 50, z: 0 },
  { centile: 85, z: 1.036433389 },
  { centile: 97, z: 1.880793608 },
] as const;

/**
 * Readings below the 3rd or above the 97th percentile are out of range, and
 * readings more than 3 SD from the median critical (WHO's "severe" cut-off).
 */
export function growthFlag(z: number): GrowthFlag {
  const direction = z < 0 ? "low" : "high";
  if (Math.abs(z) > 3) return { severity: "critical", direction };
  if (Math.abs(z) > CENTILES[4].z) return { severity: "abnormal", direction };
  return { severity: "normal" };
}

/** A value in the reference's unit; undefined for a unit it cannot convert. */
export function toReferenceUnit(
  value: number,
  unit: Code | undefined,
  indicator: GrowthIndicator,
) {
  const { factors } = INDICATORS[indicator];
  const code = unit?.code?.trim();
  const display = unit?.display?.trim().toLowerCase();
  if (!code && !display) return value;
  const factor =
    (code ? factors[code] : undefined) ??
    (display ? factors[display] : undefined);
  return factor === undefined ? undefined : value * factor;
}

/**
 * Readings in the reference's unit, at the child's age, each with where it
 * stands against the reference. Readings in other units, and readings before
 * birth or past the reference's ages, are left out.
 */
export function growthPoints({
  indicator,
  readings,
  birth,
  table,
}: {
  indicator: GrowthIndicator;
  readings: Reading[];
  birth: number;
  table?: GrowthTable;
}) {
  const spec = INDICATORS[indicator];
  const otherUnit: Reading[] = [];
  const outside: Reading[] = [];
  const points = readings.flatMap((reading): GrowthPoint[] => {
    const value = toReferenceUnit(reading.value, reading.unit, indicator);
    if (value === undefined) {
      otherUnit.push(reading);
      return [];
    }
    const ageDays = ageInDays(reading.time, birth);
    if (ageDays < 0 || ageDays >= spec.maxAgeDays) {
      outside.push(reading);
      return [];
    }
    const lms = table && lmsAt(table, ageDays);
    const z = lms ? zScore(value, lms, spec.adjusted) : undefined;
    return [
      {
        ...reading,
        value,
        unit: spec.unit,
        ageDays,
        z,
        percentile: z === undefined ? undefined : percentileOf(z),
        flag: z === undefined ? undefined : growthFlag(z),
      },
    ];
  });
  return { points, otherUnit, outside };
}

export type Domain = [number, number];

/** Steps between age ticks, in months. */
const AGE_STEPS = [1, 2, 3, 6, 12, 24, 36, 60];
const MIN_SPAN_DAYS = 3 * DAYS_PER_MONTH;

/**
 * The age axis, in days: the readings' ages with some room, at least three
 * months wide and within the reference's ages, rounded out to whole months or
 * years.
 */
export function ageAxis(
  ages: number[],
  maxAgeDays: number,
): { domain: Domain; ticks: number[] } {
  let lo = ages.length ? Math.min(...ages) : 0;
  let hi = ages.length ? Math.max(...ages) : 365;
  const room = Math.max((hi - lo) * 0.05, 14);
  lo = Math.max(0, lo - room);
  hi = Math.min(maxAgeDays, hi + room);
  if (hi - lo < MIN_SPAN_DAYS) {
    hi = Math.min(maxAgeDays, lo + MIN_SPAN_DAYS);
    lo = Math.max(0, hi - MIN_SPAN_DAYS);
  }
  const spanMonths = (hi - lo) / DAYS_PER_MONTH;
  const stepMonths =
    AGE_STEPS.find((step) => spanMonths / step <= 6) ?? AGE_STEPS.at(-1)!;
  const step = stepMonths * DAYS_PER_MONTH;
  const start = Math.floor(lo / step) * step;
  const end = Math.ceil(hi / step) * step;
  const ticks: number[] = [];
  for (let tick = start; tick <= end + step / 2; tick += step) ticks.push(tick);
  return { domain: [start, end], ticks };
}

/** The value axis: wide enough for every value, rounded out to even ticks. */
export function valueAxis(values: number[]): {
  domain: Domain;
  ticks: number[];
} {
  const finite = values.filter(Number.isFinite);
  if (!finite.length) return { domain: [0, 1], ticks: [0, 1] };
  let lo = Math.min(...finite);
  let hi = Math.max(...finite);
  if (lo === hi) {
    const room = Math.abs(lo) * 0.1 || 1;
    lo -= room;
    hi += room;
  }
  const rough = (hi - lo) / 5;
  const power = 10 ** Math.floor(Math.log10(rough));
  const step =
    [1, 2, 2.5, 5, 10]
      .map((factor) => factor * power)
      .find((s) => s >= rough) ?? 10 * power;
  lo = Math.floor(lo / step) * step;
  hi = Math.ceil(hi / step) * step;
  const ticks: number[] = [];
  for (let tick = lo; tick <= hi + step / 2; tick += step) {
    ticks.push(Number(tick.toPrecision(12)));
  }
  return { domain: [lo, hi], ticks };
}

/** The percentile curves across an age axis, sampled for drawing. */
export function centileCurves(
  table: GrowthTable,
  [lo, hi]: Domain,
  maxAgeDays: number,
  samples = 80,
) {
  const end = Math.min(hi, maxAgeDays - 0.5);
  const rows: { age: number; lms: Lms }[] = [];
  for (let index = 0; index <= samples; index++) {
    const age = lo + ((end - lo) * index) / samples;
    const lms = lmsAt(table, age);
    if (lms) rows.push({ age, lms });
  }
  return CENTILES.map(({ centile, z }) => ({
    centile,
    points: rows.map(({ age, lms }) => ({ age, value: valueAtZ(lms, z) })),
  }));
}

/** Whole calendar months from one time to another. */
function calendarMonths(start: Date, end: Date) {
  let months =
    (end.getFullYear() - start.getFullYear()) * 12 +
    end.getMonth() -
    start.getMonth();
  const shifted = new Date(start);
  shifted.setMonth(start.getMonth() + months);
  if (shifted > end) months -= 1;
  return months;
}

/** A child's age at a time, as parts: days in the first month, months to two years, then years. */
export function ageParts(birth: number, time: number) {
  const start = new Date(birth);
  const end = new Date(time);
  const months = calendarMonths(start, end);
  if (months < 1) {
    return { days: Math.floor(ageInDays(time, birth)) };
  }
  if (months < 24) {
    const anchor = new Date(start);
    anchor.setMonth(start.getMonth() + months);
    return { months, days: Math.floor((time - anchor.getTime()) / DAY) };
  }
  return { years: Math.floor(months / 12), months: months % 12 };
}

/** "P42", "P0.4", "<P0.1": whole percentiles, with a decimal near the ends. */
export function formatPercentile(percentile: number) {
  if (percentile < 0.1) return "<P0.1";
  if (percentile > 99.9) return ">P99.9";
  const near = percentile < 1 || percentile > 99;
  return `P${near ? percentile.toFixed(1) : Math.round(percentile)}`;
}

/** "z −1.24"; a z-score that rounds to zero has no sign. */
export function formatZ(z: number) {
  const rounded = Math.round(z * 100) / 100 || 0;
  const sign = rounded < 0 ? "−" : rounded > 0 ? "+" : "";
  return `z ${sign}${Math.abs(rounded).toFixed(2)}`;
}
