import { useEffect, useState } from "react";

import { ApiError, loadObservations, loadPatient } from "@/lib/api";
import {
  type GrowthIndicator,
  growthSex,
  type GrowthTable,
  INDICATORS,
} from "@/lib/growthReference";
import { loadTable } from "@/lib/tables";
import type { Encounter, Observation, Patient } from "@/types/host";

export type GrowthData =
  | { status: "loading" }
  | { status: "error" }
  | {
      status: "ready";
      patient: Patient;
      observations: Observation[];
      truncated: boolean;
      tables: Partial<Record<GrowthIndicator, GrowthTable>>;
    };

/**
 * The patient, their readings of the indicators' measurements and the WHO
 * tables for their sex. A child's growth is read across their encounters;
 * without access to the patient's history, the encounter's readings.
 */
export function useGrowthData({
  patientId,
  encounterId,
  encounter,
  indicators,
}: {
  patientId: string;
  encounterId?: string;
  encounter?: Encounter;
  indicators: GrowthIndicator[];
}) {
  const [data, setData] = useState<GrowthData>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);
  // The encounter's patient when it is this patient; history pages have none.
  const known =
    encounter?.patient?.id === patientId ? encounter.patient : undefined;
  const hasKnown = !!known;
  const knownBirth = known?.date_of_birth;
  const knownGender = known?.gender;
  const wanted = indicators.join(",");

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    const chosen = wanted.split(",").filter(Boolean) as GrowthIndicator[];
    const codes = chosen.flatMap((indicator) => INDICATORS[indicator].codes);
    setData({ status: "loading" });
    (async () => {
      const patient: Patient = hasKnown
        ? { id: patientId, date_of_birth: knownBirth, gender: knownGender }
        : await loadPatient(patientId, signal);
      const readings = await loadObservations(
        patientId,
        codes,
        undefined,
        signal,
      ).catch((error) => {
        if (error instanceof ApiError && error.status === 403 && encounterId) {
          return loadObservations(patientId, codes, encounterId, signal);
        }
        throw error;
      });
      const sex = growthSex(patient.gender);
      const tables = sex
        ? Object.fromEntries(
            await Promise.all(
              chosen.map(
                async (indicator) =>
                  [indicator, await loadTable(indicator, sex)] as const,
              ),
            ),
          )
        : {};
      if (!signal.aborted) {
        setData({ status: "ready", patient, ...readings, tables });
      }
    })().catch(() => {
      if (!signal.aborted) setData({ status: "error" });
    });
    return () => controller.abort();
    // The encounter's patient is read through its fields, so a new encounter
    // object with the same patient does not load again.
  }, [
    patientId,
    encounterId,
    hasKnown,
    knownBirth,
    knownGender,
    wanted,
    attempt,
  ]);

  return { data, retry: () => setAttempt((count) => count + 1) };
}
