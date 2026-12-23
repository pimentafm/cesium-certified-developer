import * as THREE from "three";
import type { NamedView } from "./views";

// Reused across calls to keep the hot path (pointermove → pick) allocation-free.
const _raycaster = new THREE.Raycaster();
const _invScratch = new THREE.Quaternion();

/** Walk up from a hit object to the nearest ancestor tagged with a NamedView. */
function viewOf(object: THREE.Object3D | null): NamedView | null {
  let node = object;
  while (node) {
    const view = node.userData?.view as NamedView | undefined;
    if (view) return view;
    node = node.parent;
  }
  return null;
}

/** Nearest raycast hit under the pointer (cube block or compass ring), if any. */
function nearestHit(
  ndc: THREE.Vector2,
  camera: THREE.Camera,
  root: THREE.Object3D,
): THREE.Object3D | null {
  root.updateMatrixWorld();
  _raycaster.setFromCamera(ndc, camera);
  const hits = _raycaster.intersectObject(root, true);
  return hits[0]?.object ?? null;
}

/**
 * Resolve which cube region lies under the pointer.
 * @param ndc    pointer position in normalized device coordinates ([-1,1] each)
 * @param camera the cube's own (pick) camera
 * @param root   the cube root from {@link buildCubeScene}; its current rotation
 *               is respected, so picking matches what is on screen
 * @returns the hit NamedView, or null if the pointer misses the cube or lands
 *          on the compass ring in front of it (a ring press must not snap)
 */
export function pickView(
  ndc: THREE.Vector2,
  camera: THREE.Camera,
  root: THREE.Object3D,
): NamedView | null {
  return viewOf(nearestHit(ndc, camera, root));
}

/** Whether the nearest thing under the pointer is the compass ring. */
export function pickRing(
  ndc: THREE.Vector2,
  camera: THREE.Camera,
  root: THREE.Object3D,
): boolean {
  return nearestHit(ndc, camera, root)?.userData.ring === true;
}

/**
 * Orient the cube to reflect the active camera: the cube shows the side the
 * camera is looking at, so it carries the inverse of the camera orientation.
 * Allocation-free; does not mutate `cameraQuat`.
 */
export function applyOrientation(
  root: THREE.Object3D,
  cameraQuat: THREE.Quaternion,
): void {
  _invScratch.copy(cameraQuat).invert();
  root.quaternion.copy(_invScratch);
}
