import assert from "node:assert/strict";
import { test } from "node:test";

import type { Observation } from "@/types/host";

import { readingsOf } from "./api";

const weight = { system: "http://loinc.org", code: "29463-7" };
const observation = (
  id: string,
  time: string,
  value: string,
  extra: Partial<Observation> = {},
): Observation => ({
  id,
  status: "final",
  effective_datetime: time,
  main_code: weight,
  value: { value, unit: { code: "kg" } },
  ...extra,
});

test("readings come oldest first, one per moment, the latest edit", () => {
  const readings = readingsOf(
    [
      // Most recently modified first, as the list API returns them.
      observation("b2", "2025-02-01T10:00:00.400Z", "4.6"),
      observation("b1", "2025-02-01T10:00:00.100Z", "4.5"),
      observation("a", "2025-01-01T10:00:00Z", "3.4", {
        data_entered_by: { first_name: "Asha", last_name: "Rao" },
      }),
      observation("x", "2025-01-15T10:00:00Z", "not a number"),
    ],
    [weight],
  );
  assert.deepEqual(
    readings.map((reading) => [reading.id, reading.value]),
    [
      ["a", 3.4],
      ["b2", 4.6],
    ],
  );
  assert.equal(readings[0].enteredBy, "Asha Rao");
});

test("a reading can be a component of a panel", () => {
  const readings = readingsOf(
    [
      {
        id: "panel",
        status: "final",
        effective_datetime: "2025-03-01T10:00:00Z",
        main_code: { code: "85353-1" },
        component: [
          { code: { code: "8867-4" }, value: { value: "120" } },
          { code: weight, value: { value: "5.2", unit: { code: "kg" } } },
        ],
      },
    ],
    [weight],
  );
  assert.equal(readings[0].value, 5.2);
});
