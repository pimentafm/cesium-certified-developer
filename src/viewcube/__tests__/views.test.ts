import { describe, it, expect } from "vitest";
import * as THREE from "three";
import {
  NamedView,
  FACE_VIEWS,
  EDGE_VIEWS,
  CORNER_VIEWS,
  ALL_VIEWS,
  VIEW_DIRECTIONS,
  viewQuaternion,
  DEFAULT_VIEW,
} from "../views";

describe("views — NamedView taxonomy", () => {
  it("declares 6 faces, 12 edges, 8 corners (26 total)", () => {
    expect(FACE_VIEWS).toHaveLength(6);
    expect(EDGE_VIEWS).toHaveLength(12);
    expect(CORNER_VIEWS).toHaveLength(8);
    expect(ALL_VIEWS).toHaveLength(26);
  });

  it("maps every NamedView to a normalized direction vector", () => {
    for (const view of ALL_VIEWS) {
      const dir = VIEW_DIRECTIONS[view];
      expect(dir, `missing direction for ${view}`).toBeDefined();
      const len = Math.hypot(dir[0], dir[1], dir[2]);
      expect(len, `direction for ${view} not unit`).toBeCloseTo(1, 5);
    }
  });

  it("has unique directions per view", () => {
    const seen = new Set(
      ALL_VIEWS.map((v) =>
        VIEW_DIRECTIONS[v].map((n) => n.toFixed(3)).join(","),
      ),
    );
    expect(seen.size).toBe(26);
  });
});

describe("views — DEFAULT_VIEW (Home target)", () => {
  it("is the isometric front-top-right corner, like Revit's home", () => {
    expect(DEFAULT_VIEW).toBe(NamedView.FRONT_TOP_RIGHT);
  });
});

describe("views — viewQuaternion", () => {
  it("returns a normalized quaternion for every view", () => {
    for (const view of ALL_VIEWS) {
      const q = viewQuaternion(view);
      expect(q.length(), `quaternion for ${view} not normalized`).toBeCloseTo(
        1,
        5,
      );
    }
  });

  it("FRONT (+Z, Y-up) is the identity camera orientation", () => {
    const q = viewQuaternion(NamedView.FRONT);
    const identity = new THREE.Quaternion();
    expect(q.angleTo(identity)).toBeCloseTo(0, 4);
  });

  it("TOP looks straight down (camera -Z aligned with world -Y)", () => {
    const q = viewQuaternion(NamedView.TOP);
    const forward = new THREE.Vector3(0, 0, -1).applyQuaternion(q); // camera view direction
    expect(forward.y).toBeCloseTo(-1, 4);
  });

  it("BACK is a 180° turn from FRONT about the up axis", () => {
    const qF = viewQuaternion(NamedView.FRONT);
    const qB = viewQuaternion(NamedView.BACK);
    expect(THREE.MathUtils.radToDeg(qF.angleTo(qB))).toBeCloseTo(180, 2);
  });

  it("accepts an out-param to avoid allocation", () => {
    const out = new THREE.Quaternion();
    const ret = viewQuaternion(NamedView.RIGHT, out);
    expect(ret).toBe(out);
    expect(ret.length()).toBeCloseTo(1, 5);
  });
});
