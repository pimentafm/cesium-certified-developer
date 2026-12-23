import { Cartesian3, Cartographic, Math as CesiumMath, Matrix4 } from "@cesium/core";
import { type Camera, type CesiumWidget, Transforms } from "@cesium/engine";

/**
 * Orbits the camera around a world point: `left` turns it clockwise seen from
 * above, `up` raises it (radians), stopping at the vertical. Distance to the
 * pivot is kept, and the pivot can be anywhere on screen.
 *
 * To keep the horizon level, the heading turns about the pivot's vertical and
 * the pitch about the camera's own right vector. Cesium does one or the other:
 * with a constrained axis (CesiumWidget sets one) it also pitches about an axis
 * that is only right when the pivot is centered on screen.
 *
 * The pivot frame is released at the end: while one is set, Cesium's own
 * controls work around it instead of around the globe.
 */
export function orbitCamera(camera: Camera, pivot: Cartesian3, left: number, up: number): void {
  camera.lookAtTransform(Transforms.eastNorthUpToFixedFrame(pivot));

  const previousAxis = camera.constrainedAxis;
  camera.constrainedAxis = Cartesian3.UNIT_Z;
  camera.rotateLeft(left);
  // Cesium types it as required, but undefined means "none".
  camera.constrainedAxis = undefined as unknown as Cartesian3;

  // In the pivot frame z is up, so this is the pitch: -90° looks straight down.
  const pitch = Math.asin(CesiumMath.clamp(camera.direction.z, -1, 1));
  // Named for the view, not the camera: rotateDown is what raises the camera.
  camera.rotateDown(CesiumMath.clamp(up, pitch - CesiumMath.PI_OVER_TWO, pitch + CesiumMath.PI_OVER_TWO));

  camera.constrainedAxis = previousAxis;
  camera.lookAtTransform(Matrix4.IDENTITY);
}

/** Lowest the camera may sit over the terrain, in meters. */
const MIN_CLEARANCE = 1;

/** How far the camera is below that limit; 0 when it is high enough. */
export function depthBelowLimit({ scene, camera }: CesiumWidget): number {
  const position = Cartographic.fromCartesian(camera.positionWC);
  const ground = scene.globe.getHeight(position) ?? 0;
  return Math.max(0, ground + MIN_CLEARANCE - position.height);
}

/**
 * {@link orbitCamera} that keeps the camera above the terrain: a move that would
 * end below it only turns the heading. Cesium checks this for its own controls,
 * but by lifting the camera, which would lose the pivot.
 */
export function orbitAboveGround(widget: CesiumWidget, pivot: Cartesian3, left: number, up: number): void {
  const { camera, scene } = widget;
  const destination = Cartesian3.clone(camera.positionWC);
  const orientation = { direction: Cartesian3.clone(camera.directionWC), up: Cartesian3.clone(camera.upWC) };
  orbitCamera(camera, pivot, left, up);
  if (up < 0 && depthBelowLimit(widget) > 0) {
    camera.setView({ destination, orientation });
    orbitCamera(camera, pivot, left, 0);
  }
  scene.requestRender();
}
