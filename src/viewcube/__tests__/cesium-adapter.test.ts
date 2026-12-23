import { describe, it, expect, vi } from "vitest";
import * as THREE from "three";
import {
  CesiumCameraAdapter,
  type CesiumCameraDeps,
} from "../cesium-adapter";
import { ALL_VIEWS, NamedView, VIEW_DIRECTIONS } from "../views";

/**
 * Reconstruct the camera-offset direction (target→eye) in the adapter's cube
 * space (X=East, Y=Up, Z=−North) from the (heading, pitch) the adapter feeds to
 * Cesium's `HeadingPitchRange`. Cesium places the camera at an ENU offset of
 * `(−cos p·sin h, −cos p·cos h, −sin p)` in (East, North, Up); converting to cube
 * space (East→X, Up→Z(ENU)→Y, −North→Z) yields the vector below. A correct snap
 * must reproduce `VIEW_DIRECTIONS[view]` (the look/target→eye vector).
 */
function eyeFromHeadingPitch(heading: number, pitch: number): THREE.Vector3 {
  return new THREE.Vector3(
    -Math.cos(pitch) * Math.sin(heading),
    -Math.sin(pitch),
    Math.cos(pitch) * Math.cos(heading),
  );
}

/** ENU basis aligned to ECEF axes (east=X, north=Y, up=Z) for deterministic tests. */
function axisAlignedEnu() {
  return {
    east: new THREE.Vector3(1, 0, 0),
    north: new THREE.Vector3(0, 1, 0),
    up: new THREE.Vector3(0, 0, 1),
  };
}

function makeDeps(over: Partial<CesiumCameraDeps> = {}): CesiumCameraDeps {
  return {
    enuBasis: vi.fn(axisAlignedEnu),
    // camera looking straight down: dir = -up, camUp = north, camRight = east
    cameraAxes: vi.fn(() => ({
      right: new THREE.Vector3(1, 0, 0),
      up: new THREE.Vector3(0, 1, 0),
      dir: new THREE.Vector3(0, 0, -1),
    })),
    heading: vi.fn(() => Math.PI / 2),
    isOrthographic: vi.fn(() => false),
    orbit: vi.fn(),
    snap: vi.fn(),
    reset: vi.fn(),
    ...over,
  };
}

describe("CesiumCameraAdapter — getOrientation (ENU → cube quaternion)", () => {
  it("camera looking straight down maps to cube view direction -Y (TOP)", () => {
    const a = new CesiumCameraAdapter(makeDeps());
    const q = a.getOrientation();
    const forward = new THREE.Vector3(0, 0, -1).applyQuaternion(q);
    expect(forward.y).toBeCloseTo(-1, 5);
  });

  it("camera looking toward north horizon maps to cube -Z forward", () => {
    const deps = makeDeps({
      cameraAxes: vi.fn(() => ({
        right: new THREE.Vector3(1, 0, 0), // east
        up: new THREE.Vector3(0, 0, 1), // up
        dir: new THREE.Vector3(0, 1, 0), // north
      })),
    });
    const a = new CesiumCameraAdapter(deps);
    const forward = new THREE.Vector3(0, 0, -1).applyQuaternion(
      a.getOrientation(),
    );
    expect(forward.z).toBeCloseTo(-1, 5);
  });

  it("returns a normalized quaternion written into the out param", () => {
    const a = new CesiumCameraAdapter(makeDeps());
    const out = new THREE.Quaternion();
    const ret = a.getOrientation(out);
    expect(ret).toBe(out);
    expect(ret.length()).toBeCloseTo(1, 5);
  });
});

describe("CesiumCameraAdapter — snap / orbit / north", () => {
  it("snapTo(TOP) requests a downward pitch (~ -90°)", async () => {
    const deps = makeDeps();
    await new CesiumCameraAdapter(deps).snapTo(NamedView.TOP, {
      animate: true,
    });
    expect(deps.snap).toHaveBeenCalledTimes(1);
    const [, pitch, animate] = vi.mocked(deps.snap).mock.calls[0]!;
    expect(THREE.MathUtils.radToDeg(pitch)).toBeCloseTo(-90, 3);
    expect(animate).toBe(true);
  });

  it("snapTo(RIGHT) is horizontal (pitch ~ 0)", async () => {
    const deps = makeDeps();
    await new CesiumCameraAdapter(deps).snapTo(NamedView.RIGHT);
    const [, pitch] = vi.mocked(deps.snap).mock.calls[0]!;
    expect(pitch).toBeCloseTo(0, 5);
  });

  it("snapTo(FRONT) frames the front, not the back (regression: inverted heading)", async () => {
    const deps = makeDeps();
    await new CesiumCameraAdapter(deps).snapTo(NamedView.FRONT);
    const [heading, pitch] = vi.mocked(deps.snap).mock.calls[0]!;
    const eye = eyeFromHeadingPitch(heading, pitch);
    // FRONT view direction is +Z in cube space; an inverted heading yields -Z (BACK).
    expect(eye.z).toBeCloseTo(1, 5);
    expect(eye.x).toBeCloseTo(0, 5);
    expect(eye.y).toBeCloseTo(0, 5);
  });

  it.each(ALL_VIEWS)(
    "snapTo(%s) matches the ThatOpen view direction (26-view parity)",
    async (view) => {
      const deps = makeDeps();
      await new CesiumCameraAdapter(deps).snapTo(view);
      const [heading, pitch] = vi.mocked(deps.snap).mock.calls[0]!;
      const eye = eyeFromHeadingPitch(heading, pitch);
      const expected = VIEW_DIRECTIONS[view];
      expect(eye.x).toBeCloseTo(expected[0], 5);
      expect(eye.y).toBeCloseTo(expected[1], 5);
      expect(eye.z).toBeCloseTo(expected[2], 5);
    },
  );

  it("orbit forwards deltas and getNorthRad is -heading", () => {
    const deps = makeDeps();
    const a = new CesiumCameraAdapter(deps);
    a.orbit(0.2, -0.3);
    expect(deps.orbit).toHaveBeenCalledWith(0.2, -0.3);
    expect(a.getNorthRad()).toBeCloseTo(-Math.PI / 2, 6);
  });

  it("dispose restores native control via reset", () => {
    const deps = makeDeps();
    new CesiumCameraAdapter(deps).dispose();
    expect(deps.reset).toHaveBeenCalledTimes(1);
  });
});

describe("CesiumCameraAdapter — faceNorth", () => {
  // Camera facing east, pitched 30° down (ECEF == ENU in these fakes).
  const s = Math.sin(Math.PI / 6);
  const c = Math.cos(Math.PI / 6);
  const tiltedEast = () => ({
    right: new THREE.Vector3(0, -1, 0),
    up: new THREE.Vector3(s, 0, c),
    dir: new THREE.Vector3(c, 0, -s),
  });

  it("snaps to heading 0, keeping the pitch and the current distance", async () => {
    const deps = makeDeps({ cameraAxes: vi.fn(tiltedEast), range: vi.fn(() => 250) });
    await new CesiumCameraAdapter(deps).faceNorth();
    expect(deps.snap).toHaveBeenCalledTimes(1);
    const [heading, pitch, animate, range] = vi.mocked(deps.snap).mock.calls[0]!;
    expect(heading).toBe(0);
    expect(THREE.MathUtils.radToDeg(pitch)).toBeCloseTo(-30, 4);
    expect(animate).toBe(true);
    expect(range).toBe(250);
  });

  it("a top view stays a top view and respects animate:false", async () => {
    const deps = makeDeps();
    await new CesiumCameraAdapter(deps).faceNorth({ animate: false });
    const [heading, pitch, animate] = vi.mocked(deps.snap).mock.calls[0]!;
    expect(heading).toBe(0);
    expect(THREE.MathUtils.radToDeg(pitch)).toBeCloseTo(-90, 3);
    expect(animate).toBe(false);
  });
});
