import { lazy } from "react";
import { getI18n } from "react-i18next";

import en from "../public/locale/en.json";
import { NAMESPACE } from "./hooks/useTranslation";
import { GROWTH_INDICATORS } from "./lib/indicators";
import type { PluginManifest } from "./types/host";

// English labels for the workspace settings until CARE loads the namespace.
getI18n()?.addResourceBundle("en", NAMESPACE, en, true, false);

const label = (key: string) => `${NAMESPACE}:${key}`;

const manifest: PluginManifest = {
  plugin: NAMESPACE,
  encounterWidgets: {
    growth_chart: {
      component: lazy(() => import("./components/GrowthWidget")),
      title: label("widget_title"),
      description: label("widget_description"),
      supportsPatientHistory: true,
      configSchema: {
        type: "object",
        additionalProperties: false,
        properties: {
          indicators: {
            type: "array",
            title: label("config_indicators"),
            description: label("config_indicators_hint"),
            items: {
              oneOf: GROWTH_INDICATORS.map((indicator) => ({
                const: indicator,
                title: label(indicator),
              })),
            },
            uniqueItems: true,
          },
        },
      },
    },
  },
};

export default manifest;
