import { describe, it, expect } from "vitest";
import * as THREE from "three";
import { DragOrbitGesture } from "../drag-orbit";

const at = (x: number, y: number) => new THREE.Vector2(x, y);

describe("DragOrbitGesture", () => {
  it("treats a press + tiny move + release as a click", () => {
    const g = new DragOrbitGesture({ threshold: 0.05 });
    g.down(at(0, 0));
    expect(g.move(at(0.01, 0))).toBeNull(); // below threshold → not dragging
    expect(g.dragging).toBe(false);
    expect(g.up()).toBe("click");
  });

  it("treats a press + move beyond threshold as a drag", () => {
    const g = new DragOrbitGesture({ threshold: 0.05 });
    g.down(at(0, 0));
    const delta = g.move(at(0.2, 0));
    expect(g.dragging).toBe(true);
    expect(delta).not.toBeNull();
    expect(g.up()).toBe("drag");
  });

  it("converts horizontal movement to azimuth and vertical to polar with sign", () => {
    const g = new DragOrbitGesture({ threshold: 0, orbitSpeed: 1 });
    g.down(at(0, 0));
    const d = g.move(at(0.3, -0.2))!;
    // azimuth negates dx (orbit with the pointer); polar follows dy directly so
    // a downward drag (dy < 0) tilts the camera down, not to a top-down view
    expect(Math.sign(d.dAzimuth)).toBe(-1);
    expect(Math.sign(d.dPolar)).toBe(-1);
    expect(Math.abs(d.dAzimuth)).toBeCloseTo(0.3, 6);
    expect(Math.abs(d.dPolar)).toBeCloseTo(0.2, 6);
  });

  it("reports incremental deltas between consecutive moves", () => {
    const g = new DragOrbitGesture({ threshold: 0, orbitSpeed: 1 });
    g.down(at(0, 0));
    g.move(at(0.1, 0));
    const d = g.move(at(0.15, 0))!; // increment of 0.05, not 0.15
    expect(Math.abs(d.dAzimuth)).toBeCloseTo(0.05, 6);
  });

  it("resets after up so the next gesture starts clean", () => {
    const g = new DragOrbitGesture({ threshold: 0.05 });
    g.down(at(0, 0));
    g.move(at(0.5, 0));
    expect(g.up()).toBe("drag");
    // new gesture, tiny move → click again
    g.down(at(0, 0));
    expect(g.move(at(0.01, 0))).toBeNull();
    expect(g.up()).toBe("click");
  });

  it("ignores move/up when no gesture is active", () => {
    const g = new DragOrbitGesture();
    expect(g.move(at(1, 1))).toBeNull();
    expect(g.up()).toBe("click");
    expect(g.dragging).toBe(false);
  });
});
