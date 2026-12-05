import type {
  GrowthIndicator,
  GrowthSex,
  GrowthTable,
} from "./growthReference";

// Each table is its own chunk, loaded only when a chart needs it.
const TABLES = import.meta.glob<GrowthTable>("../growthReferences/*.json", {
  import: "default",
});

export const loadTable = (indicator: GrowthIndicator, sex: GrowthSex) =>
  TABLES[`../growthReferences/${indicator}.${sex}.json`]();
