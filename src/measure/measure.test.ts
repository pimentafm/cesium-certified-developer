import { Cartesian3 } from "@cesium/core";
import { describe, expect, it } from "vitest";
import { formatMeters, isBehindGlobe, measure } from "./measure";

const at = (longitude: number, latitude: number, height = 0) => Cartesian3.fromDegrees(longitude, latitude, height);

describe("measure", () => {
  it("measures straight up", () => {
    const { straight, ground, height } = measure(at(-43.98, -19.86, 800), at(-43.98, -19.86, 830));
    expect(straight).toBeCloseTo(30, 4);
    expect(ground).toBeCloseTo(0, 4);
    expect(height).toBeCloseTo(30, 4);
  });

  it("is negative going down", () => {
    expect(measure(at(0, 0, 10), at(0, 0, 4)).height).toBeCloseTo(-6, 4);
  });

  it("follows the ellipsoid, so the ground distance is longer than the straight line", () => {
    const { straight, ground } = measure(at(0, 0), at(1, 0));
    expect(ground).toBeCloseTo((Math.PI / 180) * 6378137, 1);
    expect(straight).toBeLessThan(ground);
  });

  it("is zero between a point and itself", () => {
    const point = at(-43.98, -19.86, 800);
    expect(measure(point, point)).toEqual({ straight: 0, ground: 0, height: 0 });
  });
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
