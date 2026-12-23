import { Cartesian3, Math as CesiumMath, Matrix4 } from "@cesium/core";
import { describe, expect, it } from "vitest";
import { orbitCamera } from "./orbit";
import { createTestCamera } from "./test-camera";

const PIVOT = Cartesian3.fromDegrees(-46.6559, -23.5614, 800);
const RANGE = 500;

/** Heading 40°, pitch -30°, looking at the pivot, with no frame set. */
function camera() {
  const c = createTestCamera(PIVOT, CesiumMath.toRadians(40), CesiumMath.toRadians(-30), RANGE);
  c.lookAtTransform(Matrix4.IDENTITY);
  return c;
}
/** Signed roll, in degrees. */
const roll = (radians: number) => CesiumMath.toDegrees(CesiumMath.negativePiToPi(radians));

describe("orbitCamera", () => {
  it("keeps the distance to the pivot and stays pointed at it", () => {
    const c = camera();
    orbitCamera(c, PIVOT, 0.7, 0.2);
    expect(Cartesian3.distance(c.positionWC, PIVOT)).toBeCloseTo(RANGE, 4);
    const toPivot = Cartesian3.normalize(Cartesian3.subtract(PIVOT, c.positionWC, new Cartesian3()), new Cartesian3());
    expect(Cartesian3.dot(toPivot, c.directionWC)).toBeCloseTo(1, 8);
  });

  it("does not roll the horizon after many small moves", () => {
    const c = camera();
    for (let i = 0; i < 200; i++) orbitCamera(c, PIVOT, 0.03, i % 2 ? 0.02 : -0.02);
    expect(Math.abs(roll(c.roll))).toBeLessThan(0.1);
  });

  it("does not roll around a pivot away from the screen center", () => {
    const c = camera();
    const offCenter = Cartesian3.fromDegrees(-46.6545, -23.5614, 800);
    for (let i = 0; i < 20; i++) orbitCamera(c, offCenter, 0.05, 0.02);
    expect(Math.abs(roll(c.roll))).toBeLessThan(0.1);
  });

  it("stops at the vertical instead of flipping over it", () => {
    const c = camera();
    orbitCamera(c, PIVOT, 0, 3);
    expect(c.pitch).toBeCloseTo(-CesiumMath.PI_OVER_TWO, 2);
    orbitCamera(c, PIVOT, 0, -0.5);
    expect(c.pitch).toBeCloseTo(0.5 - CesiumMath.PI_OVER_TWO, 2);
  });

  it("raises the camera for a positive `up` and changes only the heading for `left`", () => {
    const c = camera();
    orbitCamera(c, PIVOT, 0, 0.3);
    expect(c.pitch).toBeCloseTo(CesiumMath.toRadians(-30) - 0.3, 3);
    const pitch = c.pitch;
    orbitCamera(c, PIVOT, 0.5, 0);
    expect(c.pitch).toBeCloseTo(pitch, 3);
  });

  it("releases the pivot frame so Cesium's own controls keep working", () => {
    const c = camera();
    orbitCamera(c, PIVOT, 0.1, 0.1);
    expect(Matrix4.equals(c.transform, Matrix4.IDENTITY)).toBe(true);
    expect(c.constrainedAxis).toEqual(Cartesian3.UNIT_Z);
  });
});
