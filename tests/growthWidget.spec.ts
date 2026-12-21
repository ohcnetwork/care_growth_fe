import { expect, type Page, type Route, test } from "@playwright/test";

const API = "https://care-api.test";
const WEIGHT = { system: "http://loinc.org", code: "29463-7" };
const HEAD = { system: "http://loinc.org", code: "9843-4" };

const pad = (value: number) => String(value).padStart(2, "0");
/** A child born 14 months ago, at local midnight. */
const birth = new Date();
birth.setHours(0, 0, 0, 0);
birth.setMonth(birth.getMonth() - 14);
const DOB = `${birth.getFullYear()}-${pad(birth.getMonth() + 1)}-${pad(birth.getDate())}`;
const atMonths = (months: number) => {
  const date = new Date(birth);
  date.setMonth(date.getMonth() + months);
  date.setHours(12);
  return date.toISOString();
};

/** Weighed at birth (in grams) and at 2, 6 and 12 months; the last about 2 SD low. */
const READINGS = [
  { code: WEIGHT, months: 0, value: "3200", unit: "g" },
  { code: WEIGHT, months: 2, value: "5.1", unit: "kg" },
  { code: WEIGHT, months: 6, value: "7.3", unit: "kg" },
  { code: WEIGHT, months: 12, value: "7.0", unit: "kg" },
  { code: HEAD, months: 0, value: "34", unit: "cm" },
  { code: HEAD, months: 12, value: "45.5", unit: "cm" },
].map((reading, index) => ({
  id: `reading-${index}`,
  status: "final",
  effective_datetime: atMonths(reading.months),
  main_code: reading.code,
  value: { value: reading.value, unit: { code: reading.unit } },
  data_entered_by: { first_name: "Asha", last_name: "Rao" },
}));

const json = (route: Route, body: unknown, status = 200) =>
  route.fulfill({
    status,
    headers: { "Access-Control-Allow-Origin": "*" },
    contentType: "application/json",
    body: JSON.stringify(body),
  });

/** Answers the CARE API, recording the observation requests. */
async function mockApi(
  page: Page,
  {
    patient = { id: "patient-1", gender: "female", date_of_birth: DOB },
    readings = READINGS,
    historyDenied = false,
    fail = false,
  } = {},
) {
  const requests: URL[] = [];
  await page.route(`${API}/**`, (route) => {
    const url = new URL(route.request().url());
    if (url.pathname === "/api/v1/patient/patient-1/") {
      return json(route, patient);
    }
    requests.push(url);
    if (fail) return json(route, { detail: "Server error" }, 500);
    if (historyDenied && !url.searchParams.has("encounter")) {
      return json(route, { detail: "Forbidden" }, 403);
    }
    const codes = url.searchParams.get("codes")?.split(",") ?? [];
    const results = readings.filter((item) =>
      codes.includes(item.main_code.code),
    );
    return json(route, { count: results.length, results });
  });
  return requests;
}

const card = (page: Page, title: string) =>
  page
    .locator("article")
    .filter({ has: page.getByRole("heading", { name: title, exact: true }) });

test("charts a girl's readings by age against the WHO percentiles", async ({
  page,
}) => {
  const requests = await mockApi(page);
  await page.goto(
    `/?dob=${DOB}&gender=female&indicators=weight_for_age,head_circumference_for_age,bmi_for_age`,
  );
  const weight = card(page, "Weight for age");
  const chart = weight.getByRole("group", { name: /^Weight for age:/ });

  await test.step("The latest weight is about 2 SD low", async () => {
    await expect(chart).toHaveAccessibleName(
      /^Weight for age: 4 readings, latest 7\.00 kg, 1 outside the 3rd to 97th percentiles/,
    );
    await expect(weight.getByRole("status")).toContainText("7.00");
    await expect(weight.getByRole("status")).toContainText("Low");
    await expect(weight.getByText(/^↓Low · P2$/)).toBeVisible();
    await expect(weight.getByText(/^z −2\.0\d$/)).toBeVisible();
    await expect(weight.getByText(/^1[12]m( \d+d)? old · /)).toBeVisible();
  });

  await test.step("The percentile curves and age axis are drawn", async () => {
    for (const centile of ["P3", "P15", "P50", "P85", "P97"]) {
      await expect(
        chart.locator("svg text").getByText(centile, { exact: true }),
      ).toBeVisible();
    }
    await expect(
      chart.locator("svg text").getByText("Birth", { exact: true }),
    ).toBeVisible();
    await expect(card(page, "Head circumference for age")).toBeVisible();
    await expect(page.getByText("No readings: BMI for age")).toBeVisible();
  });

  await test.step("The whole history loads in one request", async () => {
    expect(requests).toHaveLength(1);
    expect(requests[0].searchParams.has("encounter")).toBe(false);
    expect(requests[0].searchParams.get("status")).toBe("final,amended");
  });

  await test.step("The arrow keys move through the readings", async () => {
    await chart.focus();
    await page.keyboard.press("Home");
    // Grams are read as kilograms.
    await expect(weight.getByRole("status")).toContainText("3.20");
    await expect(weight.getByRole("status")).toContainText("Asha Rao");
    await page.keyboard.press("ArrowRight");
    await expect(weight.getByRole("status")).toContainText("5.10");
    await expect(weight.getByRole("status")).toContainText("+1.90");
  });
});

test("reads the patient on history pages, without an encounter", async ({
  page,
}) => {
  await mockApi(page);
  await page.goto("/?history=1");
  await expect(
    card(page, "Weight for age").getByText(/^z −2\.0\d$/),
  ).toBeVisible();
});

test("falls back to the encounter's readings without access to the history", async ({
  page,
}) => {
  const requests = await mockApi(page, { historyDenied: true });
  await page.goto(`/?dob=${DOB}`);
  await expect(card(page, "Weight for age").getByRole("status")).toContainText(
    "7.00",
  );
  expect(requests.map((url) => url.searchParams.get("encounter"))).toEqual([
    null,
    "encounter-1",
  ]);
});

test("charts readings by age alone without a WHO reference for the gender", async ({
  page,
}) => {
  await mockApi(page);
  await page.goto(`/?dob=${DOB}&gender=non_binary`);
  const weight = card(page, "Weight for age");
  await expect(
    weight.getByText("No WHO reference for the recorded gender"),
  ).toBeVisible();
  await expect(weight.getByRole("group")).toHaveAccessibleName(
    /4 readings, latest 7\.00 kg, 0 outside/,
  );
  await expect(
    weight.locator("svg text").getByText("P50", { exact: true }),
  ).toHaveCount(0);
});

test("asks for the date of birth", async ({ page }) => {
  await mockApi(page);
  await page.goto("/?dob=");
  await expect(
    page.getByText(
      "Growth charts need the patient's date of birth, which is not recorded.",
    ),
  ).toBeVisible();
  await expect(page.locator("article")).toHaveCount(0);
});

test("offers a retry when the readings cannot load", async ({ page }) => {
  await mockApi(page, { fail: true });
  await page.goto(`/?dob=${DOB}`);
  await expect(page.getByRole("alert")).toContainText(
    "Could not load the growth readings.",
  );
  await page.unroute(`${API}/**`);
  await mockApi(page);
  await page.getByRole("button", { name: "Retry" }).click();
  await expect(card(page, "Weight for age").getByRole("status")).toContainText(
    "7.00",
  );
});
