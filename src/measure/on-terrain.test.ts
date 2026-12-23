import { Cartesian3, type Cartographic } from "@cesium/core";
import { describe, expect, it } from "vitest";
import { measureArea, measurePath } from "./measure";
import { type HeightSampler, measureOnTerrain } from "./on-terrain";

const at = (longitude: number, latitude: number, height = 0) => Cartesian3.fromDegrees(longitude, latitude, height);
const terrain =
  (height: (point: Cartographic) => number): HeightSampler =>
  (points) =>
    Promise.resolve(points.map(height));

const EQUATOR_RADIUS = 6378137;
const flat = terrain(() => 800);
/** Rises 1 m for each meter to the east, at the equator. */
const slope45 = terrain(({ longitude }) => longitude * EQUATOR_RADIUS);

const path = [at(0, 0), at(0.001, 0), at(0.001, 0.001)];
const square = [at(0, 0), at(0.001, 0), at(0.001, 0.001), at(0, 0.001)];

describe("distance on the terrain", () => {
  it("equals the horizontal one on flat ground, whatever the height of the points", async () => {
    const onRoofs = [at(0, 0, 830), at(0.001, 0, 900), at(0.001, 0.001, 810)];
    expect(await measureOnTerrain("distance", onRoofs, flat)).toBeCloseTo(measurePath(path).ground, 4);
  });

  it("follows the slope", async () => {
    const east = measurePath(path.slice(0, 2)).ground;
    const north = measurePath(path.slice(1)).ground;
    expect(await measureOnTerrain("distance", path, slope45)).toBeCloseTo(east * Math.SQRT2 + north, 2);
  });

  it("counts a hill between two points at the same height", async () => {
    const hill = terrain(({ longitude }) => 20 * Math.sin((longitude / ((0.001 * Math.PI) / 180)) * Math.PI));
    const ends = path.slice(0, 2);
    expect(await measureOnTerrain("distance", ends, hill)).toBeGreaterThan(measurePath(ends).ground + 5);
  });
});

describe("area on the terrain", () => {
  it("equals the horizontal one on flat ground", async () => {
    expect(await measureOnTerrain("area", square, flat)).toBeCloseTo(measureArea(square).area, 4);
  });

  it("follows the slope", async () => {
    const ratio = (await measureOnTerrain("area", square, slope45))! / measureArea(square).area;
    expect(ratio).toBeCloseTo(Math.SQRT2, 4);
  });

  it("counts only the slope inside the ring", async () => {
    // A triangle in the south-west half; the ground is steep only in the north-east corner.
    const triangle = [at(0, 0), at(0.001, 0), at(0, 0.001)];
    const limit = (0.0013 * Math.PI) / 180;
    const corner = terrain(({ longitude, latitude }) =>
      Math.max(0, longitude + latitude - limit) * EQUATOR_RADIUS,
    );
    expect(await measureOnTerrain("area", triangle, corner)).toBeCloseTo(measureArea(triangle).area, 4);
  });

  it("works across the antimeridian", async () => {
    const across = [at(179.9995, 0), at(-179.9995, 0), at(-179.9995, 0.001), at(179.9995, 0.001)];
    expect(await measureOnTerrain("area", across, flat)).toBeCloseTo(measureArea(across).area, 4);
  });

  it("survives points on one line", async () => {
    expect(await measureOnTerrain("area", [at(0, 0), at(0.001, 0), at(0.002, 0)], flat)).toBeCloseTo(0, 4);
  });
});

it("gives nothing without terrain", async () => {
  const none: HeightSampler = () => Promise.resolve(null);
  expect(await measureOnTerrain("distance", path, none)).toBeNull();
  expect(await measureOnTerrain("area", square, none)).toBeNull();
});
