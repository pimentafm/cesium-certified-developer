import { Cartesian3 } from "@cesium/core";
import { describe, expect, it } from "vitest";
import { formatArea, formatMeters, isBehindGlobe, measureArea, measurePath } from "./measure";

const at = (longitude: number, latitude: number, height = 0) => Cartesian3.fromDegrees(longitude, latitude, height);

describe("measurePath", () => {
  it("measures straight up", () => {
    const { straight, ground, height } = measurePath([at(-43.98, -19.86, 800), at(-43.98, -19.86, 830)]);
    expect(straight).toBeCloseTo(30, 4);
    expect(ground).toBeCloseTo(0, 4);
    expect(height).toBeCloseTo(30, 4);
  });

  it("is negative going down", () => {
    expect(measurePath([at(0, 0, 10), at(0, 0, 4)]).height).toBeCloseTo(-6, 4);
  });

  it("follows the ellipsoid, so the ground distance is longer than the straight line", () => {
    const { straight, ground } = measurePath([at(0, 0), at(1, 0)]);
    expect(ground).toBeCloseTo((Math.PI / 180) * 6378137, 1);
    expect(straight).toBeLessThan(ground);
  });

  it("is zero between a point and itself", () => {
    const point = at(-43.98, -19.86, 800);
    expect(measurePath([point, point])).toEqual({ straight: 0, ground: 0, height: 0, reached: [0, 0] });
  });

  it("adds up every leg, there and back", () => {
    const [a, b] = [at(0, 0, 10), at(0.001, 0, 10)];
    const leg = measurePath([a, b]);
    const { straight, ground, height, reached } = measurePath([a, b, a, b]);
    expect(straight).toBeCloseTo(3 * leg.straight, 6);
    expect(ground).toBeCloseTo(3 * leg.ground, 6);
    expect(height).toBeCloseTo(0, 6);
    expect(reached).toEqual([0, 1, 2, 3].map((n) => expect.closeTo(n * leg.straight, 6)));
  });
});

describe("measureArea", () => {
  it("matches an eighth of the WGS84 ellipsoid", () => {
    const { area } = measureArea([at(0, 0), at(90, 0), at(90, 90), at(0, 90)]);
    expect(area / 1e6).toBeCloseTo(510_065_621.7 / 8, 0);
  });

  it("measures a small square, whichever way it is drawn and at any height", () => {
    // 0.0001° at the equator: 11.132 m east, 11.057 m north.
    const square = [at(0, 0, 5), at(0.0001, 0, 90), at(0.0001, 0.0001), at(0, 0.0001)];
    const { area, perimeter } = measureArea(square);
    expect(area).toBeCloseTo(123.09, 1);
    expect(perimeter).toBeCloseTo(44.38, 1);
    expect(measureArea(square.toReversed()).area).toBeCloseTo(area, 6);
  });

  it("works across the antimeridian", () => {
    const across = measureArea([at(179.5, 0), at(-179.5, 0), at(-179.5, 1), at(179.5, 1)]);
    const elsewhere = measureArea([at(10, 0), at(11, 0), at(11, 1), at(10, 1)]);
    expect(across.area / elsewhere.area).toBeCloseTo(1, 6);
  });
});

describe("formatArea", () => {
  it.each([
    [123.45, "123.5 m²"],
    [25_000, "2.50 ha"],
    [3_200_000, "3.20 km²"],
  ])("formats %d as %s", (value, text) => expect(formatArea(value)).toBe(text));
});

describe("formatMeters", () => {
  it.each([
    [1.234, "1.23 m"],
    [123.45, "123.5 m"],
    [1234.5, "1.23 km"],
    [-6, "-6.00 m"],
    [-0.001, "0.00 m"],
  ])("formats %d as %s", (value, text) => expect(formatMeters(value)).toBe(text));
});

describe("isBehindGlobe", () => {
  it("hides a point on the far side only", () => {
    const camera = at(0, 0, 10_000_000);
    expect(isBehindGlobe(camera, at(180, 0))).toBe(true);
    expect(isBehindGlobe(camera, at(10, 0))).toBe(false);
  });

  it("keeps a roof seen from the street", () => {
    expect(isBehindGlobe(at(0, 0, 2), at(0, 0.0001, 40))).toBe(false);
  });
});
