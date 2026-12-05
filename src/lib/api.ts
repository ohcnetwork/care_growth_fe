import type { Code, Observation, Patient } from "@/types/host";

import type { Reading } from "./growthReference";

const PAGE_SIZE = 100;
/** Stops after this many pages, so a long history cannot load without end. */
const MAX_PAGES = 20;

export class ApiError extends Error {
  constructor(readonly status: number) {
    super(`CARE API request failed (${status})`);
  }
}

/** A GET on CARE's API with the signed-in user's session. */
async function get<T>(
  path: string,
  params: Record<string, string>,
  signal: AbortSignal,
): Promise<T> {
  if (typeof window.CARE_API_URL !== "string") {
    throw new Error("The CARE API URL is not set");
  }
  const headers = new Headers({ Accept: "application/json" });
  const token = localStorage.getItem("care_access_token");
  if (token) headers.set("Authorization", `Bearer ${token}`);
  const query = new URLSearchParams(params).toString();
  const response = await fetch(
    `${window.CARE_API_URL.replace(/\/$/, "")}${path}${query ? `?${query}` : ""}`,
    { headers, signal },
  );
  if (!response.ok) throw new ApiError(response.status);
  return response.json();
}

export const loadPatient = (patientId: string, signal: AbortSignal) =>
  get<Patient>(`/api/v1/patient/${encodeURIComponent(patientId)}/`, {}, signal);

/**
 * The patient's final and amended observations of some codes, every page up
 * to {@link MAX_PAGES}, scoped to an encounter when given.
 */
export async function loadObservations(
  patientId: string,
  codes: Code[],
  encounterId: string | undefined,
  signal: AbortSignal,
): Promise<{ observations: Observation[]; truncated: boolean }> {
  const observations: Observation[] = [];
  const seen = new Set<string>();
  let count = Infinity;
  for (let page = 0; observations.length < count; page++) {
    if (page === MAX_PAGES) return { observations, truncated: true };
    const result = await get<{ count: number; results: Observation[] }>(
      `/api/v1/patient/${encodeURIComponent(patientId)}/observation/`,
      {
        codes: [...new Set(codes.map((code) => code.code))].sort().join(","),
        status: "final,amended",
        limit: String(PAGE_SIZE),
        offset: String(page * PAGE_SIZE),
        ...(encounterId ? { encounter: encounterId } : {}),
      },
      signal,
    );
    count = result.count;
    if (!result.results.length) break;
    // A reading recorded while the pages load moves the rest down the list.
    for (const observation of result.results) {
      if (seen.has(observation.id)) continue;
      seen.add(observation.id);
      observations.push(observation);
    }
  }
  return { observations, truncated: false };
}

// The list filter matches code values alone, so check the system here.
const matches = (code: Code | null | undefined, wanted: Code) =>
  !!code &&
  code.code === wanted.code &&
  (!wanted.system || !code.system || code.system === wanted.system);

const toNumber = (value: unknown) => {
  const text = String(value ?? "").trim();
  if (!text) return undefined;
  const number = Number(text);
  return Number.isFinite(number) ? number : undefined;
};

const nameOf = (user: Observation["data_entered_by"]) =>
  [user?.first_name, user?.last_name].filter(Boolean).join(" ") ||
  user?.username ||
  undefined;

/**
 * The numeric readings of some codes, oldest first: the observation itself,
 * or its component of one of the codes. One reading per moment, the latest
 * edit (the list is most recently modified first).
 */
export function readingsOf(observations: Observation[], codes: Code[]) {
  const readings: Reading[] = [];
  const times = new Set<number>();
  for (const observation of observations) {
    const time = Date.parse(observation.effective_datetime);
    if (!Number.isFinite(time)) continue;
    const reading = codes.some((code) => matches(observation.main_code, code))
      ? observation.value
      : observation.component?.find((component) =>
          codes.some((code) => matches(component.code, code)),
        )?.value;
    const value = toNumber(reading?.value);
    // The server stamps each observation of one form a moment apart.
    const second = Math.floor(time / 1000) * 1000;
    if (value === undefined || times.has(second)) continue;
    times.add(second);
    readings.push({
      id: observation.id,
      time: second,
      value,
      unit: reading?.unit ?? undefined,
      enteredBy: nameOf(observation.data_entered_by),
      note: observation.note || undefined,
    });
  }
  return readings.sort((a, b) => a.time - b.time);
}
