import { INDICATORS } from "../lib/growthReference";
import type { Gender, Observation } from "../types/host";

/** Sample readings of a child born `dob`, for looking at the widget. */
export function installDemoApi(dob = "2025-01-10", gender: Gender) {
  const birth = new Date(`${dob}T00:00:00`);
  const at = (months: number) => {
    const date = new Date(birth);
    date.setMonth(date.getMonth() + months);
    date.setHours(10);
    return date.toISOString();
  };
  const series: [string, string, [number, number][]][] = [
    [
      INDICATORS.weight_for_age.codes[0].code,
      "kg",
      [
        [0, 3.3],
        [1, 4.4],
        [2, 5.4],
        [4, 6.6],
        [6, 7.4],
        [9, 8.1],
        [12, 8.4],
      ],
    ],
    [
      INDICATORS.length_for_age.codes[0].code,
      "cm",
      [
        [0, 49.5],
        [2, 57.5],
        [6, 66.8],
        [12, 75.2],
      ],
    ],
    [
      INDICATORS.head_circumference_for_age.codes[0].code,
      "cm",
      [
        [0, 34.2],
        [2, 38.6],
        [6, 43.1],
        [12, 45.8],
      ],
    ],
  ];
  const observations: Observation[] = series.flatMap(([code, unit, points]) =>
    points
      .filter(([months]) => new Date(at(months)) <= new Date())
      .map(([months, value]) => ({
        id: `${code}-${months}`,
        status: "final",
        effective_datetime: at(months),
        main_code: { system: "http://loinc.org", code },
        value: { value: String(value), unit: { code: unit, display: unit } },
      })),
  );
  const realFetch = window.fetch.bind(window);
  window.fetch = async (input, init) => {
    const url = new URL(String(input instanceof Request ? input.url : input));
    if (url.origin !== window.CARE_API_URL) return realFetch(input, init);
    const body = url.pathname.endsWith("/observation/")
      ? { count: observations.length, results: observations }
      : { id: "patient-1", gender, date_of_birth: dob };
    return new Response(JSON.stringify(body), {
      headers: { "Content-Type": "application/json" },
    });
  };
}
