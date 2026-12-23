import { describe, it, expect } from "vitest";
import * as THREE from "three";
import { buildCubeScene } from "../cube-scene";
import { pickView, pickRing, applyOrientation } from "../cube-pick";
import { COMPASS_RING } from "../compass-ring";
import { NamedView } from "../views";

function cameraLookingFrom(
  x: number,
  y: number,
  z: number,
): THREE.PerspectiveCamera {
  const cam = new THREE.PerspectiveCamera(40, 1, 0.1, 100);
  cam.position.set(x, y, z);
  cam.lookAt(0, 0, 0);
  cam.updateMatrixWorld(true);
  return cam;
}

const CENTER = new THREE.Vector2(0, 0);

describe("pickView", () => {
  it("center ray from +Z hits the FRONT face", () => {
    const { root } = buildCubeScene();
    const cam = cameraLookingFrom(0, 0, 6);
    expect(pickView(CENTER, cam, root)).toBe(NamedView.FRONT);
  });

  it("center ray from +Y hits the TOP face", () => {
    const { root } = buildCubeScene();
    const cam = cameraLookingFrom(0, 6, 0);
    expect(pickView(CENTER, cam, root)).toBe(NamedView.TOP);
  });

  it("center ray along (1,1,1) hits the FRONT_TOP_RIGHT corner", () => {
    const { root } = buildCubeScene();
    const cam = cameraLookingFrom(6, 6, 6);
    expect(pickView(CENTER, cam, root)).toBe(NamedView.FRONT_TOP_RIGHT);
  });

  it("returns null when the pointer misses the cube silhouette", () => {
    const { root } = buildCubeScene();
    const cam = cameraLookingFrom(0, 0, 6);
    expect(pickView(new THREE.Vector2(0.98, 0.98), cam, root)).toBeNull();
  });

  it("respects the cube's current rotation", () => {
    const { root } = buildCubeScene();
    // Rotate the cube 180° about Y so its BACK face now faces +Z.
    root.quaternion.setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI);
    root.updateMatrixWorld(true);
    const cam = cameraLookingFrom(0, 0, 6);
    expect(pickView(CENTER, cam, root)).toBe(NamedView.BACK);
  });

  it("never returns a seam line — every ray hit is a NamedView block", () => {
    const { root } = buildCubeScene();
    root.updateMatrixWorld(true);
    const ray = new THREE.Raycaster();
    ray.setFromCamera(CENTER, cameraLookingFrom(0, 0, 6));
    const hits = ray.intersectObject(root, true);

    expect(hits.length).toBeGreaterThan(0);
    for (const hit of hits) {
      expect(hit.object.userData.view).toBeDefined();
    }
  });
});

describe("pickRing", () => {
  /** NDC of the near (front) arc of the ring, seen from above and in front. */
  function ringFront(cam: THREE.Camera): THREE.Vector2 {
    const mid = (COMPASS_RING.inner + COMPASS_RING.outer) / 2;
    const p = new THREE.Vector3(0, COMPASS_RING.y, mid).project(cam);
    return new THREE.Vector2(p.x, p.y);
  }

  it("detects a press on the ring and does not turn it into a view", () => {
    const { root } = buildCubeScene();
    const cam = cameraLookingFrom(0, 4, 6);
    const ndc = ringFront(cam);
    expect(pickRing(ndc, cam, root)).toBe(true);
    expect(pickView(ndc, cam, root)).toBeNull();
  });

  it("is false over the cube itself", () => {
    const { root } = buildCubeScene();
    expect(pickRing(CENTER, cameraLookingFrom(0, 0, 6), root)).toBe(false);
  });
});

describe("applyOrientation", () => {
  it("sets the cube to the inverse of the camera orientation", () => {
    const { root } = buildCubeScene();
    const camQuat = new THREE.Quaternion().setFromAxisAngle(
      new THREE.Vector3(0, 1, 0),
      0.8,
    );
    applyOrientation(root, camQuat);
    expect(root.quaternion.angleTo(camQuat.clone().invert())).toBeCloseTo(0, 6);
  });

  it("is idempotent and does not accumulate across calls", () => {
    const { root } = buildCubeScene();
    const camQuat = new THREE.Quaternion().setFromAxisAngle(
      new THREE.Vector3(1, 0, 0),
      1.1,
    );
    applyOrientation(root, camQuat);
    applyOrientation(root, camQuat);
    expect(root.quaternion.angleTo(camQuat.clone().invert())).toBeCloseTo(0, 6);
  });

  it("does not mutate the input quaternion", () => {
    const { root } = buildCubeScene();
    const camQuat = new THREE.Quaternion().setFromAxisAngle(
      new THREE.Vector3(0, 0, 1),
      0.5,
    );
    const copy = camQuat.clone();
    applyOrientation(root, camQuat);
    expect(camQuat.equals(copy)).toBe(true);
  });
});
