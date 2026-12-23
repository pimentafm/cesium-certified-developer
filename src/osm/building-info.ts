import type { InspectedElement } from "../bim/element";
import type { OsmRef } from "./building-style";

/** The part of a Cesium3DTileFeature that is read here. */
export interface TileFeature {
  getPropertyIds(): string[];
  getProperty(name: string): unknown;
}

export interface OsmBuilding extends InspectedElement {
  osm: OsmRef;
}

/** Repeats of what the panel shows elsewhere. */
const HIDDEN = new Set(["name", "building", "elementId", "elementType"]);

/** Metadata of a Cesium OSM Buildings feature; null when it is not one. */
export function describeBuilding(feature: TileFeature): OsmBuilding | null {
  const id = feature.getProperty("elementId");
  const type = feature.getProperty("elementType");
  if (typeof id !== "number" || typeof type !== "string") return null;

  const tags: InspectedElement["groups"][number]["properties"] = [];
  const derived: typeof tags = [];
  for (const key of feature.getPropertyIds().sort()) {
    const value = feature.getProperty(key);
    if (HIDDEN.has(key) || value === undefined || value === null || value === "") continue;
    // "cesium#" values were computed by Cesium; the rest are OpenStreetMap tags.
    if (key.startsWith("cesium#")) derived.push({ name: key.slice("cesium#".length), value: String(value) });
    else tags.push({ name: key, value: String(value) });
  }

  const use = feature.getProperty("building");
  return {
    osm: { type, id },
    name: String(feature.getProperty("name") || "Unnamed building"),
    category: typeof use === "string" && use !== "yes" ? `OSM building: ${use}` : "OSM building",
    storey: null,
    groups: [
      { name: "OpenStreetMap tags", properties: tags },
      { name: "Computed by Cesium", properties: derived },
      { name: "Source", properties: [{ name: type, value: String(id) }] },
    ].filter((group) => group.properties.length > 0),
  };
}
