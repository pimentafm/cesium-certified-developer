import { Cartesian3, JulianDate, Math as CesiumMath, Matrix3, Matrix4, Quaternion } from "@cesium/core";
import { Transforms } from "@cesium/engine";
import { describe, expect, it } from "vitest";
import { createTrip, resampleLoop, roundCorners, smoothLoop } from "./route";
import route from "./route.json";

const frame = Transforms.eastNorthUpToFixedFrame(Cartesian3.fromDegrees(-43.98, -19.86, 800));
const local = (x: number, y: number) => Matrix4.multiplyByPoint(frame, new Cartesian3(x, y, 0), new Cartesian3());
/** 100 m square, counterclockwise. */
const square = [local(0, 0), local(100, 0), local(100, 100), local(0, 100)];
const gaps = (loop: Cartesian3[]) => loop.map((p, i) => Cartesian3.distance(p, loop[(i + 1) % loop.length]!));

describe("roundCorners", () => {
  it("starts turning at the radius and cuts the corner", () => {
    const rounded = roundCorners(square, 10);
    expect(Cartesian3.distance(rounded[0]!, local(0, 10))).toBeLessThan(1e-6);
    expect(Cartesian3.distance(rounded[8]!, local(10, 0))).toBeLessThan(1e-6);
    expect(Math.min(...rounded.map((p) => Cartesian3.distance(p, square[0]!)))).toBeGreaterThan(3);
  });

  it("does not overlap curves on short segments", () => {
    const rounded = roundCorners(square, 500);
    expect(Cartesian3.distance(rounded[8]!, local(50, 0))).toBeLessThan(1e-6);
  });
});

describe("resampleLoop", () => {
  it("spaces the points evenly, including back to the start", () => {
    const points = resampleLoop(square, 7);
    expect(points).toHaveLength(57);
    // A chord across a corner is shorter than the way around it.
    for (const gap of gaps(points)) expect(gap).toBeLessThan(400 / 57 + 1e-6);
    expect(gaps(points).filter((gap) => gap < 400 / 57 - 1e-6).length).toBeLessThanOrEqual(4);
  });

  it("copes with repeated points", () => {
    const points = resampleLoop([square[0]!, ...square], 10);
    expect(points.every((p) => Number.isFinite(p.x))).toBe(true);
  });
});

describe("smoothLoop", () => {
  it("averages across the end of the loop", () => {
    expect(smoothLoop([3, 0, 0, 0], 1)).toEqual([1, 1, 0, 1]);
  });
});

describe("createTrip", () => {
  const start = JulianDate.fromIso8601("2026-06-21T13:00:00Z");
  const trip = createTrip(resampleLoop(square, 1), start, 10);
  const after = (seconds: number) => JulianDate.addSeconds(start, seconds, new JulianDate());

  it("ends one lap where it began", () => {
    expect(trip.length).toBeCloseTo(400, 3);
    expect(trip.duration).toBeCloseTo(40, 4);
    const [first, last] = [trip.position.getValue(start)!, trip.position.getValue(after(trip.duration))!];
    expect(Cartesian3.distance(first, last)).toBeLessThan(1e-3);
  });

  it("moves at the given speed", () => {
    expect(Cartesian3.distance(trip.position.getValue(after(3))!, local(30, 0))).toBeLessThan(0.01);
  });

  it("faces where it is going, upright", () => {
    const axes = Matrix3.fromQuaternion(trip.orientation.getValue(after(15)) as Quaternion);
    const axis = (i: number) => Matrix3.getColumn(axes, i, new Cartesian3());
    const direction = Cartesian3.subtract(local(100, 100), local(100, 0), new Cartesian3());
    const up = Matrix4.getColumn(frame, 2, { x: 0, y: 0, z: 0, w: 0 } as never) as unknown as Cartesian3;
    expect(Cartesian3.angleBetween(axis(0), direction)).toBeLessThan(CesiumMath.toRadians(0.1));
    expect(Cartesian3.angleBetween(axis(2), up)).toBeLessThan(CesiumMath.toRadians(0.1));
  });
});

describe("route.json", () => {
  it("is a loop of about a kilometer without repeated points", () => {
    const loop = route.map(([longitude, latitude]) => Cartesian3.fromDegrees(longitude!, latitude!));
    const lengths = gaps(loop);
    expect(Math.min(...lengths)).toBeGreaterThan(0.5);
    const total = lengths.reduce((a, b) => a + b, 0);
    expect(total).toBeGreaterThan(700);
    expect(total).toBeLessThan(1300);
  });
});
