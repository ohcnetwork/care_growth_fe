import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import {
  ageAxis,
  ageParts,
  birthTime,
  formatPercentile,
  formatZ,
  growthFlag,
  growthPoints,
  type GrowthTable,
  lmsAt,
  percentileOf,
  toReferenceUnit,
  valueAtZ,
  zScore,
} from "./growthReference";

const DAY = 24 * 60 * 60 * 1000;
const table = (name: string): GrowthTable =>
  JSON.parse(
    readFileSync(
      new URL(`../growthReferences/${name}.json`, import.meta.url),
      "utf8",
    ),
  );
const near = (actual: number, expected: number, within: number) =>
  assert.ok(
    Math.abs(actual - expected) <= within,
    `${actual} is not within ${within} of ${expected}`,
  );

test("the curves match WHO's published z-score tables", () => {
  // WHO weight-for-age, boys, birth and 12 months (365 days): −2 SD, median, +2 SD.
  const boysWeight = table("weight_for_age.male");
  const birth = lmsAt(boysWeight, 0)!;
  near(valueAtZ(birth, -2), 2.5, 0.05);
  near(valueAtZ(birth, 0), 3.3, 0.05);
  near(valueAtZ(birth, 2), 4.4, 0.05);
  const year = lmsAt(boysWeight, 365)!;
  near(valueAtZ(year, -2), 7.7, 0.05);
  near(valueAtZ(year, 0), 9.6, 0.05);
  near(valueAtZ(year, 2), 12.0, 0.05);
  // WHO length-for-age, girls, 24 months: the last day of lying length, as
  // standing height from day 731 reads lower.
  const girlsLength = lmsAt(table("length_for_age.female"), 730)!;
  near(valueAtZ(girlsLength, -2), 80.0, 0.05);
  near(valueAtZ(girlsLength, 0), 86.4, 0.05);
  near(valueAtZ(girlsLength, 2), 92.9, 0.05);
});

test("ages after five years read the 2007 references by month", () => {
  const weight = table("weight_for_age.male");
  // 1826 days is the last day of the standards.
  assert.deepEqual(lmsAt(weight, 1826), weight.days[1826]);
  // Halfway between 62 and 63 months, the rows are interpolated.
  const lms = lmsAt(weight, 62.5 * 30.4375)!;
  const [from, to] = [weight.months!.lms[2], weight.months!.lms[3]];
  near(lms[1], (from[1] + to[1]) / 2, 1e-9);
  // The weight reference stops at ten years, height at nineteen.
  assert.equal(lmsAt(weight, 121 * 30.4375), undefined);
  assert.ok(lmsAt(table("length_for_age.male"), 228 * 30.4375));
  // Head circumference stops at five years.
  assert.equal(
    lmsAt(table("head_circumference_for_age.male"), 1900),
    undefined,
  );
  assert.equal(lmsAt(weight, -1), undefined);
});

test("z-scores invert the curves, by WHO's restricted method beyond ±3", () => {
  const lms = lmsAt(table("weight_for_age.female"), 200)!;
  near(zScore(valueAtZ(lms, 1.5), lms, true), 1.5, 1e-9);
  near(zScore(valueAtZ(lms, -2.5), lms, true), -2.5, 1e-9);
  // Beyond +3, each step is the distance between the +2 and +3 SD lines.
  const sd2 = valueAtZ(lms, 2);
  const sd3 = valueAtZ(lms, 3);
  near(zScore(sd3 + (sd3 - sd2), lms, true), 4, 1e-9);
  const low2 = valueAtZ(lms, -2);
  const low3 = valueAtZ(lms, -3);
  near(zScore(low3 - (low2 - low3), lms, true), -4, 1e-9);
  // Length is not skewed, so its z-scores are not restricted.
  const length = lmsAt(table("length_for_age.female"), 200)!;
  near(zScore(valueAtZ(length, 4), length, false), 4, 1e-9);
});

test("percentiles and flags follow the 3rd and 97th percentiles", () => {
  near(percentileOf(0), 50, 1e-6);
  near(percentileOf(-1.880793608), 3, 1e-5);
  near(percentileOf(1.036433389), 85, 1e-5);
  assert.equal(formatPercentile(percentileOf(0.2)), "P58");
  assert.equal(formatPercentile(percentileOf(-2.7)), "P0.3");
  assert.equal(formatPercentile(percentileOf(4)), ">P99.9");
  assert.equal(formatZ(-1.234), "z −1.23");
  assert.equal(formatZ(-0.001), "z 0.00");
  assert.deepEqual(growthFlag(-1.5), { severity: "normal" });
  assert.deepEqual(growthFlag(-1.9), {
    severity: "abnormal",
    direction: "low",
  });
  assert.deepEqual(growthFlag(2.1), {
    severity: "abnormal",
    direction: "high",
  });
  assert.deepEqual(growthFlag(-3.2), {
    severity: "critical",
    direction: "low",
  });
});

test("readings convert to the reference's unit", () => {
  const unit = (code: string) => ({ system: "", code, display: code });
  assert.equal(toReferenceUnit(3500, unit("g"), "weight_for_age"), 3.5);
  near(toReferenceUnit(20, unit("[in_i]"), "length_for_age")!, 50.8, 1e-9);
  assert.equal(toReferenceUnit(12, undefined, "weight_for_age"), 12);
  assert.equal(toReferenceUnit(12, unit("%"), "weight_for_age"), undefined);
  assert.equal(
    toReferenceUnit(
      30,
      { system: "", code: "", display: "MM" },
      "head_circumference_for_age",
    ),
    3,
  );
});

test("growth points are placed at the child's age and scored", () => {
  const birth = new Date(2025, 0, 1).getTime();
  const reading = (days: number, value: number, code = "kg") => ({
    id: `${days}`,
    time: birth + days * DAY,
    value,
    unit: { system: "http://unitsofmeasure.org", code, display: code },
  });
  const { points, otherUnit, outside } = growthPoints({
    indicator: "weight_for_age",
    readings: [
      reading(-3, 3),
      reading(0, 3346.4, "g"),
      reading(365, 6.5),
      reading(400, 9, "%"),
      reading(4000, 30),
    ],
    birth,
    table: table("weight_for_age.male"),
  });
  assert.deepEqual(
    points.map((point) => point.value),
    [3.3464, 6.5],
  );
  // The median at birth, and a 12-month-old below −3 SD.
  near(points[0].z!, 0, 1e-6);
  assert.equal(points[0].unit?.code, "kg");
  assert.deepEqual(points[1].flag, { severity: "critical", direction: "low" });
  assert.equal(otherUnit.length, 1);
  // Before birth, and past the weight reference's ten years.
  assert.equal(outside.length, 2);
});

test("ages read in days, months and years", () => {
  const birth = birthTime("2024-01-15")!;
  assert.equal(new Date(birth).getHours(), 0);
  assert.deepEqual(ageParts(birth, new Date(2024, 0, 27, 12).getTime()), {
    days: 12,
  });
  assert.deepEqual(ageParts(birth, new Date(2024, 6, 20, 9).getTime()), {
    months: 6,
    days: 5,
  });
  assert.deepEqual(ageParts(birth, new Date(2026, 4, 1).getTime()), {
    years: 2,
    months: 3,
  });
  assert.equal(birthTime(null), undefined);
});

test("the age axis spans at least three months, in whole months", () => {
  const { domain, ticks } = ageAxis([400], 1826.5);
  assert.ok(domain[1] - domain[0] >= 3 * 30.4375);
  assert.ok(domain[0] <= 400 && domain[1] >= 400);
  assert.ok(ticks.length >= 2 && ticks.length <= 8);
  // Years apart, the ticks are years.
  const wide = ageAxis([30, 1500], 1826.5);
  assert.equal(wide.domain[0], 0);
  assert.equal(wide.ticks[1] - wide.ticks[0], 12 * 30.4375);
});
