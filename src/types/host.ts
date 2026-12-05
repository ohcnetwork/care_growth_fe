/**
 * The parts of the CARE host contract this plugin uses. Keep in sync with
 * care_fe/src/pluginTypes.ts (`PluginManifest`, `PluginPatientWidgetProps`,
 * `PluginEncounterWidgetDefinition`).
 */
import type { ComponentType, LazyExoticComponent } from "react";

export interface Code {
  system?: string;
  code: string;
  display?: string;
}

export type Gender = "male" | "female" | "non_binary" | "transgender";

export interface Patient {
  id: string;
  gender?: Gender;
  /** "YYYY-MM-DD"; absent when only the year of birth is known. */
  date_of_birth?: string | null;
}

export interface Encounter {
  id: string;
  patient: Patient;
}

/** Patient history pages have no selected encounter. */
export interface PluginPatientWidgetProps {
  patientId: string;
  encounterId?: string;
  encounter?: Encounter;
  facilityId?: string;
  title?: string;
  config: Record<string, unknown>;
  readOnly: boolean;
}

type WidgetComponent =
  | ComponentType<PluginPatientWidgetProps>
  | LazyExoticComponent<ComponentType<PluginPatientWidgetProps>>;

export interface PluginWidgetDefinition {
  component: WidgetComponent;
  /** JSON Schema (2020-12) object for the workspace settings editor. */
  configSchema: Record<string, unknown>;
  /** Plain English or an "<app name>:<key>" translation key. */
  title?: string;
  description?: string;
  supportsPatientHistory: true;
}

export interface PluginManifest {
  plugin: string;
  encounterWidgets?: Record<string, PluginWidgetDefinition>;
}

/** An observation from the list API, as far as growth charts read it. */
export interface Observation {
  id: string;
  status: string;
  effective_datetime: string;
  main_code?: Code | null;
  value?: { value?: string | number | null; unit?: Code | null } | null;
  component?: {
    code?: Code | null;
    value?: { value?: string | number | null; unit?: Code | null } | null;
  }[];
  note?: string | null;
  data_entered_by?: {
    first_name?: string;
    last_name?: string;
    username?: string;
  } | null;
}
