import { Color } from "@cesium/core";
import { type Cesium3DTileFeature, Cesium3DTileStyle } from "@cesium/engine";
import { describe, expect, it } from "vitest";
import { SELECTION_COLOR } from "../config";
import { BUILDING_THEMES, buildingColorConditions, type BuildingTheme, type OsmRef } from "./building-style";

/** The color Cesium's own style engine gives to a building with these tags. */
function colorOf(theme: BuildingTheme, tags: Record<string, unknown>, selected: OsmRef | null = null): string {
  const style = new Cesium3DTileStyle({ color: { conditions: buildingColorConditions(theme, selected) } });
  const feature = { getPropertyInherited: (name: string) => tags[name] } as unknown as Cesium3DTileFeature;
  const color = (style.color as unknown as { evaluateColor(f: Cesium3DTileFeature, c: Color): Color }).evaluateColor(
    feature,
    new Color(),
  );
  return color.toCssHexString();
}

const legend = (theme: BuildingTheme, tags: Record<string, unknown>) =>
  BUILDING_THEMES[theme].rules.find((rule) => rule.color === colorOf(theme, tags))?.label;

describe("building themes", () => {
  it.each([
    ["apartments", "Residential"],
    ["warehouse", "Business and industry"],
    ["school", "Public, worship, leisure"],
    ["yes", "Other or not specified"],
    [undefined, "Other or not specified"],
  ])("colors use %s as %s", (building, label) => {
    expect(legend("use", { building })).toBe(label);
  });

  it.each([
    [3, "Under 6 m"],
    [6, "6 to 12 m"],
    [29.9, "12 to 30 m"],
    [30, "30 to 60 m"],
    [172, "60 m or more"],
  ])("colors a height of %d m as %s", (value, label) => {
    expect(legend("height", { "cesium#estimatedHeight": value })).toBe(label);
  });

  it.each([
    [{ height: "12" }, "Height or levels mapped"],
    [{ "building:levels": "3" }, "Height or levels mapped"],
    [{ height: null }, "Estimated"],
    [{}, "Estimated"],
  ])("tells mapped from estimated heights: %o", (tags, label) => {
    expect(legend("heightSource", tags)).toBe(label);
  });

  it("keeps the OpenStreetMap color by default, white without one", () => {
    expect(colorOf("default", { "cesium#color": "#ff0000" })).toBe("#ff0000");
    expect(colorOf("default", {})).toBe("#ffffff");
  });
});

describe("selection", () => {
  const selected = { type: "way", id: 1174255402 };

  it("wins over every theme", () => {
    for (const theme of Object.keys(BUILDING_THEMES) as BuildingTheme[]) {
      expect(colorOf(theme, { elementType: "way", elementId: 1174255402 }, selected)).toBe(SELECTION_COLOR);
    }
  });

  it("does not match the same id of another type", () => {
    expect(colorOf("default", { elementType: "relation", elementId: 1174255402 }, selected)).toBe("#ffffff");
  });
});
