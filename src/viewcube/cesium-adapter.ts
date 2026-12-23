import { BoundingSphere, Cartesian3, HeadingPitchRange, Matrix3, Matrix4 } from "@cesium/core";
import { type CesiumWidget, Transforms } from "@cesium/engine";
import * as THREE from "three";
import { orbitAboveGround } from "../camera/orbit";
import type { CameraController, SnapOptions } from "./camera-controller";
import { NamedView, VIEW_DIRECTIONS } from "./views";

/** Orthonormal East-North-Up basis at the focus point, as unit vectors in ECEF. */
export interface EnuBasis {
  east: THREE.Vector3;
  north: THREE.Vector3;
  up: THREE.Vector3;
}

/**
 * Minimal surface the adapter needs from the Cesium viewer. Injected so the
 * orientation math is unit-testable without importing Cesium; the Cesium-specific
 * wiring lives in `createCesiumCameraAdapter`.
 */
export interface CesiumCameraDeps {
  /** ENU basis (unit ECEF vectors) at the current focus point. */
  enuBasis(): EnuBasis;
  /** Camera right/up/direction vectors in world (ECEF) coordinates. */
  cameraAxes(): { right: THREE.Vector3; up: THREE.Vector3; dir: THREE.Vector3 };
  /** Camera heading in radians (Cesium convention: clockwise from north). */
  heading(): number;
  isOrthographic(): boolean;
  /** Orbit around the focus (e.g. `camera.rotateRight/rotateUp` under a fixed frame). */
  orbit(deltaAzimuth: number, deltaPolar: number): void;
  /**
   * Snap to a heading/pitch view (e.g. `flyToBoundingSphere` with
   * HeadingPitchRange). `range` overrides the default framing distance.
   */
  snap(heading: number, pitch: number, animate: boolean, range?: number): void;
  /** Current camera-to-focus distance (keeps the zoom on a heading-only turn). */
  range?(): number;
  /** Restore native camera control (release any fixed look-at transform). */
  reset(): void;
}

/**
 * Drives the Cesium globe camera. Orientation is expressed in the ENU frame of
 * the focus point so the ViewCube reflects the camera relative to the local
 * horizon, not the Earth's curvature. Cube axes: X=East, Y=Up, Z=-North.
 */
export class CesiumCameraAdapter implements CameraController {
  private readonly _m = new THREE.Matrix4();
  private readonly _c0 = new THREE.Vector3();
  private readonly _c1 = new THREE.Vector3();
  private readonly _c2 = new THREE.Vector3();
  private readonly _back = new THREE.Vector3();
  private readonly _q = new THREE.Quaternion();
  /** faceNorth scratch — separate from `_back`, which getOrientation overwrites. */
  private readonly _eyeDir = new THREE.Vector3();

  constructor(private readonly deps: CesiumCameraDeps) {}

  /** Express an ECEF vector in cube space (East→X, Up→Y, North→-Z). */
  private toCube(
    v: THREE.Vector3,
    basis: EnuBasis,
    out: THREE.Vector3,
  ): THREE.Vector3 {
    return out.set(v.dot(basis.east), v.dot(basis.up), -v.dot(basis.north));
  }

  getOrientation(
    out: THREE.Quaternion = new THREE.Quaternion(),
  ): THREE.Quaternion {
    const basis = this.deps.enuBasis();
    const { right, up, dir } = this.deps.cameraAxes();
    // Camera-local axes (X=right, Y=up, Z=back) expressed in cube space → basis matrix.
    this.toCube(right, basis, this._c0);
    this.toCube(up, basis, this._c1);
    this._back.copy(dir).multiplyScalar(-1);
    this.toCube(this._back, basis, this._c2);
    this._m.makeBasis(this._c0, this._c1, this._c2);
    return out.setFromRotationMatrix(this._m).normalize();
  }

  orbit(deltaAzimuth: number, deltaPolar: number): void {
    this.deps.orbit(deltaAzimuth, deltaPolar);
  }

  async snapTo(view: NamedView, opts: SnapOptions = {}): Promise<void> {
    const animate = opts.animate !== false;
    const d = VIEW_DIRECTIONS[view];
    // `d` is the look (target→eye) vector in cube space (X=East, Y=Up, Z=−North);
    // Cesium's HeadingPitchRange wants the camera-offset in the target ENU frame.
    // Reconciling the two frames, the camera offset that reproduces `d` is
    // (−cos p·sin h, −cos p·cos h, −sin p) in (East,North,Up) → solving for the
    // ENU heading/pitch gives `atan2(−d.x, d.z)` and `−asin(d.y)`. Using the look
    // vector directly (atan2(d.x,−d.z)) is 180° off and snaps to the opposite side.
    const heading = Math.atan2(-d[0], d[2]);
    const pitch = -Math.asin(THREE.MathUtils.clamp(d[1], -1, 1));
    this.deps.snap(heading, pitch, animate);
  }

  /**
   * Heading 0 at the current pitch and distance. Pitch is read from the cube
   * orientation (ENU at the focus) with the same formula as {@link snapTo}, so a
   * top view stays a top view with north up. Uses the native HeadingPitchRange
   * rather than `orbit`: Cesium's `rotateRight` turns about the camera's own up
   * axis, which would also drift the pitch on a tilted camera.
   */
  async faceNorth(opts: SnapOptions = {}): Promise<void> {
    const animate = opts.animate !== false;
    const q = this.getOrientation(this._q);
    this._eyeDir.set(0, 0, 1).applyQuaternion(q);
    const pitch = -Math.asin(THREE.MathUtils.clamp(this._eyeDir.y, -1, 1));
    this.deps.snap(0, pitch, animate, this.deps.range?.());
  }

  isOrthographic(): boolean {
    return this.deps.isOrthographic();
  }

  getNorthRad(): number | null {
    return -this.deps.heading();
  }

  dispose(): void {
    this.deps.reset();
  }
}

/** Duration of an animated snap, in seconds. */
const FLY_DURATION = 1;

const toThree = (p: Cartesian3) => new THREE.Vector3(p.x, p.y, p.z);

/**
 * Drives a live globe camera, orbiting and snapping around `getFocus()`. Views
 * from below the horizon stop at it: they would sit under the terrain.
 */
export function createCesiumCameraAdapter(widget: CesiumWidget, getFocus: () => Cartesian3): CesiumCameraAdapter {
  const { camera } = widget;
  const range = () => Cartesian3.distance(camera.positionWC, getFocus());

  return new CesiumCameraAdapter({
    // Read every frame, so it uses the horizon at the camera instead of picking
    // the focus: at city scale the two differ by a fraction of a degree.
    enuBasis: () => {
      const rotation = Matrix4.getMatrix3(Transforms.eastNorthUpToFixedFrame(camera.positionWC), new Matrix3());
      const axis = (index: number) => toThree(Matrix3.getColumn(rotation, index, new Cartesian3()));
      return { east: axis(0), north: axis(1), up: axis(2) };
    },
    cameraAxes: () => ({
      right: toThree(camera.rightWC),
      up: toThree(camera.upWC),
      dir: toThree(camera.directionWC),
    }),
    heading: () => camera.heading,
    isOrthographic: () => false, // globe camera is always perspective
    orbit: (azimuth, polar) => orbitAboveGround(widget, getFocus(), -azimuth, -polar),
    snap: (heading, pitch, animate, distance = range()) =>
      camera.flyToBoundingSphere(new BoundingSphere(getFocus(), 0), {
        offset: new HeadingPitchRange(heading, Math.min(pitch, 0), distance),
        duration: animate ? FLY_DURATION : 0,
      }),
    range,
    reset: () => camera.cancelFlight(),
  });
}
