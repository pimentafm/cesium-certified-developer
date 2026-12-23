import { describe, it, expect } from "vitest";
import {
  MIN_SURFACE_DISTANCE_M,
  isOrbitGesture,
  orbitAngles,
  wheelNotches,
  zoomStepMeters,
} from "./navigation";

describe("isOrbitGesture", () => {
  const e = (button: number, mods: Partial<{ ctrlKey: boolean; shiftKey: boolean; altKey: boolean }> = {}) => ({
    button,
    ctrlKey: false,
    shiftKey: false,
    altKey: false,
    ...mods,
  });

  it("matches Cesium's tilt gestures", () => {
    expect(isOrbitGesture(e(1))).toBe(true);
    expect(isOrbitGesture(e(0, { ctrlKey: true }))).toBe(true);
    expect(isOrbitGesture(e(2, { ctrlKey: true }))).toBe(true);
  });

  it("leaves pan, look and right-drag zoom alone", () => {
    expect(isOrbitGesture(e(0))).toBe(false);
    expect(isOrbitGesture(e(0, { shiftKey: true }))).toBe(false);
    expect(isOrbitGesture(e(2))).toBe(false);
    expect(isOrbitGesture(e(0, { ctrlKey: true, shiftKey: true }))).toBe(false);
  });
});

describe("wheelNotches", () => {
  it("turns a mouse wheel click into one notch, scrolling up zooms in", () => {
    expect(wheelNotches({ deltaY: -100, deltaMode: 0, ctrlKey: false })).toBe(1);
    expect(wheelNotches({ deltaY: 100, deltaMode: 0, ctrlKey: false })).toBe(-1);
  });

  it("scales line deltas and trackpad pinch, and caps bursts", () => {
    expect(wheelNotches({ deltaY: -3, deltaMode: 1, ctrlKey: false })).toBeCloseTo(0.99, 2);
    expect(wheelNotches({ deltaY: -10, deltaMode: 0, ctrlKey: true })).toBeCloseTo(0.4, 6);
    expect(wheelNotches({ deltaY: -5000, deltaMode: 0, ctrlKey: false })).toBe(4);
  });
});

describe("orbitAngles", () => {
  it("rotates 270° for a drag across the canvas height", () => {
    const { left, up } = orbitAngles(800, 800, false, 800);
    expect(left).toBeCloseTo(1.5 * Math.PI, 6);
    expect(up).toBeCloseTo(1.5 * Math.PI, 6);
  });

  it("inverts only the vertical axis", () => {
    const { left, up } = orbitAngles(10, 10, true, 800);
    expect(left).toBeGreaterThan(0);
    expect(up).toBeLessThan(0);
  });
});

describe("zoomStepMeters", () => {
  const base = {
    referenceDistance: 100,
    surfaceDistance: null,
    stopAtSurface: false,
  };

  it("covers a fixed fraction of the reference distance per notch", () => {
    expect(zoomStepMeters({ ...base, notches: 1 })).toBeCloseTo(22, 6);
    expect(zoomStepMeters({ ...base, notches: 2 })).toBeCloseTo(100 * (1 - 0.78 ** 2), 6);
  });

  it("zooming out undoes zooming in", () => {
    const inStep = zoomStepMeters({ ...base, notches: 1 });
    const outStep = zoomStepMeters({ ...base, referenceDistance: 100 - inStep, notches: -1 });
    expect(outStep).toBeCloseTo(-inStep, 6);
  });

  it("stops before the surface under the cursor, counting queued inertia", () => {
    const blocked = { ...base, surfaceDistance: 20, stopAtSurface: true };
    expect(zoomStepMeters({ ...blocked, notches: 1 })).toBeCloseTo(20 - MIN_SURFACE_DISTANCE_M, 6);
    expect(zoomStepMeters({ ...blocked, notches: 1, pendingMeters: 10 })).toBeCloseTo(10 - MIN_SURFACE_DISTANCE_M, 6);
    expect(zoomStepMeters({ ...blocked, notches: 1, surfaceDistance: 1 })).toBe(0);
  });

  it("ignores empty input", () => {
    expect(zoomStepMeters({ ...base, notches: 0 })).toBe(0);
    expect(zoomStepMeters({ ...base, notches: 1, referenceDistance: 0 })).toBe(0);
  });
});
