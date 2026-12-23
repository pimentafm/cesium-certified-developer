import { Cartesian3, Cartesian4, Math as CesiumMath, Matrix4 } from "@cesium/core";
import { type PerspectiveFrustum } from "@cesium/engine";
import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { createTestCamera } from "../camera/test-camera";
import { createMoveDetector, createPlacement, fitDepthRange, modelToWorld, syncCamera, worldToModel } from "./placement";

const placement = createPlacement({ longitude: -81.69, latitude: 12.58, height: 5, heading: 30 });

describe("createPlacement", () => {
  it("maps model axes to east, up and south at heading 0", () => {
    const p = createPlacement({ longitude: 0, latitude: 0, height: 0, heading: 0 });
    // At 0°, 0° ECEF is x = up, y = east, z = north.
    const offset = (v: THREE.Vector3) => Cartesian3.subtract(modelToWorld(p, v), p.origin, new Cartesian3());
    expect(offset(new THREE.Vector3(1, 0, 0)).y).toBeCloseTo(1, 6);
    expect(offset(new THREE.Vector3(0, 1, 0)).x).toBeCloseTo(1, 6);
    expect(offset(new THREE.Vector3(0, 0, 1)).z).toBeCloseTo(-1, 6);
  });

  it("turns clockwise with the heading", () => {
    const p = createPlacement({ longitude: 0, latitude: 0, height: 0, heading: 90 });
    const ahead = Cartesian3.subtract(modelToWorld(p, new THREE.Vector3(0, 0, -1)), p.origin, new Cartesian3());
    expect(ahead.y).toBeCloseTo(1, 6); // the model's north now points east
  });
});

describe("worldToModel", () => {
  it("undoes modelToWorld", () => {
    const point = new THREE.Vector3(12, -3, 45);
    expect(worldToModel(placement, modelToWorld(placement, point)).distanceTo(point)).toBeLessThan(1e-6);
  });
});

describe("syncCamera", () => {
  it.each([
    [20, 0, -10],
    [150, 200, -35],
    [5000, 75, -80],
  ])("projects model points to the same pixel as Cesium (range %i m)", (range, heading, pitch) => {
    const source = createTestCamera(
      placement.origin,
      CesiumMath.toRadians(heading),
      CesiumMath.toRadians(pitch),
      range,
    );
    source.lookAtTransform(Matrix4.IDENTITY);
    const target = new THREE.PerspectiveCamera();
    syncCamera(target, source, placement);
    fitDepthRange(target, new THREE.Sphere(new THREE.Vector3(0, 10, 0), 30));

    const { projectionMatrix } = source.frustum as InstanceType<typeof PerspectiveFrustum>;
    for (const point of [new THREE.Vector3(0, 0, 0), new THREE.Vector3(4, 6, -3), new THREE.Vector3(-3, 2, 5)]) {
      const world = modelToWorld(placement, point);
      const eye = Matrix4.multiplyByVector(
        source.viewMatrix,
        new Cartesian4(world.x, world.y, world.z, 1),
        new Cartesian4(),
      );
      const clip = Matrix4.multiplyByVector(projectionMatrix, eye, new Cartesian4());
      const ndc = point.clone().project(target);
      expect(Math.abs(ndc.x - clip.x / clip.w) * 640).toBeLessThan(0.01);
      expect(Math.abs(ndc.y - clip.y / clip.w) * 360).toBeLessThan(0.01);
    }
  });
});

describe("createMoveDetector", () => {
  const newCamera = () => createTestCamera(placement.origin, 0.7, -0.4, 200);

  it("ignores the rounding of a camera at rest", () => {
    const camera = newCamera();
    const hasMoved = createMoveDetector();
    expect(hasMoved(camera)).toBe(true);
    camera.direction.x += 1e-15;
    camera.up.y -= 1e-15;
    expect(hasMoved(camera)).toBe(false);
  });

  it("notices a slow move and a new field of view", () => {
    const camera = newCamera();
    const hasMoved = createMoveDetector();
    hasMoved(camera);
    camera.moveForward(0.001);
    expect(hasMoved(camera)).toBe(true);
    (camera.frustum as InstanceType<typeof PerspectiveFrustum>).fov = 0.5;
    expect(hasMoved(camera)).toBe(true);
    expect(hasMoved(camera)).toBe(false);
  });
});
