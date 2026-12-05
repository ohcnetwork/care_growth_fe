/**
 * Dev harness (`npm run dev`): the widget on a plain page, outside CARE.
 * Query parameters set the props: `dob` (YYYY-MM-DD), `gender`, `indicators`
 * (comma separated), `history=1` for a page without an encounter, and
 * `demo=1` to answer the API with sample readings. Without `demo`, requests
 * go to https://care-api.test, which the Playwright spec answers.
 */
import i18next from "i18next";
import { createRoot } from "react-dom/client";
import { initReactI18next } from "react-i18next";

import en from "../../public/locale/en.json";
import GrowthWidget from "../components/GrowthWidget";
import { NAMESPACE } from "../hooks/useTranslation";
import type { Gender } from "../types/host";
import { installDemoApi } from "./demoApi";

const params = new URLSearchParams(location.search);
const dob = params.get("dob") ?? undefined;
const gender = (params.get("gender") ?? "female") as Gender;

window.CARE_API_URL = "https://care-api.test";
if (params.has("demo")) installDemoApi(dob, gender);

await i18next.use(initReactI18next).init({
  lng: "en",
  resources: { en: { [NAMESPACE]: en } },
  interpolation: { escapeValue: false },
});

const patient = {
  id: "patient-1",
  gender,
  date_of_birth: params.get("dob") === "" ? null : dob,
};

createRoot(document.getElementById("root")!).render(
  <GrowthWidget
    patientId={patient.id}
    encounterId={params.has("history") ? undefined : "encounter-1"}
    encounter={
      params.has("history") ? undefined : { id: "encounter-1", patient }
    }
    config={{ indicators: params.get("indicators")?.split(",") }}
    readOnly
  />,
);
