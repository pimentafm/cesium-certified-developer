import type * as THREE from "three";
import type { NamedView } from "./views";

export type { NamedView };

export interface SnapOptions {
  /** Animate the transition to the target view. Defaults to true. */
  animate?: boolean;
}

/**
 * Unified control surface over a 3D camera, consumed by the ViewCube (slice B)
 * and its mouse interaction (slice C). Two concrete implementations exist:
 *
 * - `CesiumCameraAdapter`  — drives `viewer.camera` (ECEF / heading-pitch).
 * - `ThatOpenCameraAdapter` — drives `OBC.SimpleCamera` via `camera-controls`.
 *
 * The contract is intentionally space-agnostic: orientation is exchanged as a
 * Three.js quaternion in the ViewCube's Y-up convention, so neither consumer
 * needs to know whether the underlying camera lives on a globe or in local space.
 */
export interface CameraController {
  /**
   * Current camera orientation as a normalized quaternion in the ViewCube's
   * Y-up convention. Called once per render frame, so implementations MUST be
   * allocation-free on this path — write into `out` when provided and return it.
   */
  getOrientation(out?: THREE.Quaternion): THREE.Quaternion;

  /**
   * Orbit the camera around its focus point by the given deltas (radians).
   * @param deltaAzimuth horizontal rotation (left/right)
   * @param deltaPolar   vertical rotation (up/down)
   */
  orbit(deltaAzimuth: number, deltaPolar: number): void;

  /** Animate (or jump) the camera to a named face/edge/corner view. */
  snapTo(view: NamedView, opts?: SnapOptions): Promise<void>;

  /**
   * Turn the camera so it faces north (cube −Z), orbiting the focus point and
   * keeping the current pitch and distance. Optional: cameras without a notion
   * of north may omit it.
   */
  faceNorth?(opts?: SnapOptions): Promise<void>;

  /** Whether the underlying camera is currently in orthographic projection. */
  isOrthographic(): boolean;

  /**
   * Heading of geographic north relative to the camera, in radians, for an
   * optional north indicator. Returns null for cameras without a geographic
   * frame (e.g. the standalone That Open viewer).
   */
  getNorthRad?(): number | null;

  /** Release any listeners/resources held by the adapter. */
  dispose(): void;
}
