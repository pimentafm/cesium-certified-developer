import { Cesium3DTileStyle, type Cesium3DTileset } from "@cesium/engine";
import { SELECTION_COLOR } from "../config";

export type BuildingTheme = "default" | "use" | "height" | "heightSource";

export interface StyleRule {
  label: string;
  color: string;
  /** 3D Tiles style expression; the first rule that matches wins. */
  when: string;
}

/** Identifies an OpenStreetMap object. Ids are only unique within a type. */
export interface OsmRef {
  type: string;
  id: number;
}

const property = (name: string) => `\${feature['${name}']}`;
const isOneOf = (name: string, values: string[]) =>
  values.map((value) => `${property(name)} === '${value}'`).join(" || ");
const isTagged = (name: string) => `(${property(name)} !== undefined && ${property(name)} !== null)`;

const RESIDENTIAL = ["house", "residential", "apartments", "detached", "semidetached_house", "terrace", "dormitory"];
const BUSINESS = [
  ...["commercial", "retail", "supermarket", "office", "hotel", "bank"],
  ...["industrial", "warehouse", "manufacture", "hangar", "storage_tank"],
];
const PUBLIC = [
  ...["school", "kindergarten", "college", "university", "hospital", "public", "civic", "government", "fire_station"],
  ...["church", "chapel", "temple", "cathedral", "mosque", "synagogue"],
  ...["stadium", "grandstand", "sports_hall", "train_station", "transportation"],
];

const height = property("cesium#estimatedHeight");
const OTHERWISE = "true";

/**
 * Three hues and a gray at most per categorical theme: any two buildings can be
 * neighbors on a map, and more hues than that are not safe for color-blind
 * readers. The exact tag is in the panel of the selected building.
 */
export const BUILDING_THEMES: Record<BuildingTheme, { label: string; rules: StyleRule[]; note?: string }> = {
  default: { label: "OpenStreetMap colors", rules: [] },
  use: {
    label: "Use",
    rules: [
      { label: "Residential", color: "#338ced", when: isOneOf("building", RESIDENTIAL) },
      { label: "Business and industry", color: "#e76624", when: isOneOf("building", BUSINESS) },
      { label: "Public, worship, leisure", color: "#00a888", when: isOneOf("building", PUBLIC) },
      { label: "Other or not specified", color: "#b4b9bf", when: OTHERWISE },
    ],
  },
  height: {
    label: "Height",
    rules: [
      { label: "60 m or more", color: "#0e3d7e", when: `${height} >= 60` },
      { label: "30 to 60 m", color: "#2370cd", when: `${height} >= 30` },
      { label: "12 to 30 m", color: "#519ced", when: `${height} >= 12` },
      { label: "6 to 12 m", color: "#9dc8f7", when: `${height} >= 6` },
      { label: "Under 6 m", color: "#e4f0fe", when: OTHERWISE },
    ],
    note: "Includes estimates. See the height source theme.",
  },
  heightSource: {
    label: "Height source",
    rules: [
      { label: "Height or levels mapped", color: "#338ced", when: `${isTagged("height")} || ${isTagged("building:levels")}` },
      { label: "Estimated", color: "#e76624", when: OTHERWISE },
    ],
    note: "Buildings with neither tag in OpenStreetMap get an estimated height.",
  },
};

/** Same rule as Cesium's own OSM Buildings style. */
const OSM_COLOR = `Boolean(${property("cesium#color")}) ? color(${property("cesium#color")}) : color('#ffffff')`;

/**
 * The selection is part of the style, rather than a color set on the picked
 * feature, so it survives tiles being unloaded and theme changes.
 */
export function buildingColorConditions(theme: BuildingTheme, selected: OsmRef | null): [string, string][] {
  const conditions = BUILDING_THEMES[theme].rules.map(({ when, color }): [string, string] => [when, `color('${color}')`]);
  if (theme === "default") conditions.push([OTHERWISE, OSM_COLOR]);
  if (selected) {
    const isSelected = `${property("elementId")} === ${selected.id} && ${property("elementType")} === '${selected.type}'`;
    conditions.unshift([isSelected, `color('${SELECTION_COLOR}')`]);
  }
  return conditions;
}

export function styleBuildings(tileset: Cesium3DTileset, theme: BuildingTheme, selected: OsmRef | null): void {
  tileset.style = new Cesium3DTileStyle({ color: { conditions: buildingColorConditions(theme, selected) } });
}
