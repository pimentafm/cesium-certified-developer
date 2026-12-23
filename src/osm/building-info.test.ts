import { describe, expect, it } from "vitest";
import { describeBuilding } from "./building-info";

const feature = (tags: Record<string, unknown>) => ({
  getPropertyIds: () => Object.keys(tags),
  getProperty: (name: string) => tags[name],
});

describe("describeBuilding", () => {
  it("separates OpenStreetMap tags from values computed by Cesium", () => {
    const building = describeBuilding(
      feature({
        elementId: 42,
        elementType: "way",
        name: "Mineirinho",
        building: "stadium",
        "cesium#estimatedHeight": 25,
        "addr:city": "Belo Horizonte",
        shop: null,
      }),
    );
    expect(building).toEqual({
      osm: { type: "way", id: 42 },
      name: "Mineirinho",
      category: "OSM building: stadium",
      storey: null,
      groups: [
        { name: "OpenStreetMap tags", properties: [{ name: "addr:city", value: "Belo Horizonte" }] },
        { name: "Computed by Cesium", properties: [{ name: "estimatedHeight", value: "25" }] },
        { name: "Source", properties: [{ name: "way", value: "42" }] },
      ],
    });
  });

  it("copes with an untagged building", () => {
    const building = describeBuilding(feature({ elementId: 1, elementType: "way", building: "yes" }));
    expect(building).toMatchObject({ name: "Unnamed building", category: "OSM building" });
  });

  it("ignores features of other tilesets", () => {
    expect(describeBuilding(feature({ name: "x" }))).toBeNull();
  });
});
