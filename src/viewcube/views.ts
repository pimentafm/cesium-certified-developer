import * as THREE from "three";

/**
 * Named viewpoints of the ViewCube: 6 faces, 12 edges, 8 corners.
 *
 * Convention — the ViewCube renders in Three.js Y-up space. Each NamedView is a
 * direction expressed as the unit vector pointing FROM the model/target TO the
 * camera eye (matching the `viewOffsets` convention of `lib/ifc-preview.ts`).
 * A view's camera orientation is derived by looking from that direction toward
 * the origin (see {@link viewQuaternion}).
 */
export enum NamedView {
  // faces
  FRONT = "front",
  BACK = "back",
  TOP = "top",
  BOTTOM = "bottom",
  RIGHT = "right",
  LEFT = "left",
  // edges (two-axis)
  FRONT_RIGHT = "front-right",
  FRONT_LEFT = "front-left",
  BACK_RIGHT = "back-right",
  BACK_LEFT = "back-left",
  FRONT_TOP = "front-top",
  FRONT_BOTTOM = "front-bottom",
  BACK_TOP = "back-top",
  BACK_BOTTOM = "back-bottom",
  TOP_RIGHT = "top-right",
  TOP_LEFT = "top-left",
  BOTTOM_RIGHT = "bottom-right",
  BOTTOM_LEFT = "bottom-left",
  // corners (three-axis)
  FRONT_TOP_RIGHT = "front-top-right",
  FRONT_TOP_LEFT = "front-top-left",
  FRONT_BOTTOM_RIGHT = "front-bottom-right",
  FRONT_BOTTOM_LEFT = "front-bottom-left",
  BACK_TOP_RIGHT = "back-top-right",
  BACK_TOP_LEFT = "back-top-left",
  BACK_BOTTOM_RIGHT = "back-bottom-right",
  BACK_BOTTOM_LEFT = "back-bottom-left",
}

/**
 * Default "Home" viewpoint — the isometric front-top-right corner, matching the
 * Revit/Navisworks ViewCube home. Used by the Home button to snap back to a
 * canonical orientation.
 */
export const DEFAULT_VIEW: NamedView = NamedView.FRONT_TOP_RIGHT;

export const FACE_VIEWS: readonly NamedView[] = [
  NamedView.FRONT,
  NamedView.BACK,
  NamedView.TOP,
  NamedView.BOTTOM,
  NamedView.RIGHT,
  NamedView.LEFT,
];

export const EDGE_VIEWS: readonly NamedView[] = [
  NamedView.FRONT_RIGHT,
  NamedView.FRONT_LEFT,
  NamedView.BACK_RIGHT,
  NamedView.BACK_LEFT,
  NamedView.FRONT_TOP,
  NamedView.FRONT_BOTTOM,
  NamedView.BACK_TOP,
  NamedView.BACK_BOTTOM,
  NamedView.TOP_RIGHT,
  NamedView.TOP_LEFT,
  NamedView.BOTTOM_RIGHT,
  NamedView.BOTTOM_LEFT,
];

export const CORNER_VIEWS: readonly NamedView[] = [
  NamedView.FRONT_TOP_RIGHT,
  NamedView.FRONT_TOP_LEFT,
  NamedView.FRONT_BOTTOM_RIGHT,
  NamedView.FRONT_BOTTOM_LEFT,
  NamedView.BACK_TOP_RIGHT,
  NamedView.BACK_TOP_LEFT,
  NamedView.BACK_BOTTOM_RIGHT,
  NamedView.BACK_BOTTOM_LEFT,
];

export const ALL_VIEWS: readonly NamedView[] = [
  ...FACE_VIEWS,
  ...EDGE_VIEWS,
  ...CORNER_VIEWS,
];

/** Axis contribution of each token, in Three.js Y-up space (X=right, Y=up, Z=front). */
const AXIS: Record<string, readonly [number, number, number]> = {
  front: [0, 0, 1],
  back: [0, 0, -1],
  top: [0, 1, 0],
  bottom: [0, -1, 0],
  right: [1, 0, 0],
  left: [-1, 0, 0],
};

function buildDirection(view: NamedView): [number, number, number] {
  let x = 0;
  let y = 0;
  let z = 0;
  for (const token of view.split("-")) {
    const a = AXIS[token];
    if (!a) continue;
    x += a[0];
    y += a[1];
    z += a[2];
  }
  const len = Math.hypot(x, y, z) || 1;
  return [x / len, y / len, z / len];
}

/** Unit direction (target → eye) for every NamedView. */
export const VIEW_DIRECTIONS: Record<NamedView, [number, number, number]> =
  ALL_VIEWS.reduce(
    (acc, view) => {
      acc[view] = buildDirection(view);
      return acc;
    },
    {} as Record<NamedView, [number, number, number]>,
  );

// Scratch objects reused by viewQuaternion to keep it allocation-free on the hot path.
const _eye = new THREE.Vector3();
const _target = new THREE.Vector3(0, 0, 0);
const _up = new THREE.Vector3();
const _mat = new THREE.Matrix4();

/**
 * Camera orientation (as a normalized quaternion) that looks at the origin from
 * the given NamedView direction. Top/bottom use a Z-up reference to avoid gimbal
 * lock. Pass `out` to avoid allocating a new quaternion.
 */
export function viewQuaternion(
  view: NamedView,
  out: THREE.Quaternion = new THREE.Quaternion(),
): THREE.Quaternion {
  const d = VIEW_DIRECTIONS[view];
  _eye.set(d[0], d[1], d[2]);
  if (Math.abs(d[1]) > 0.999) {
    _up.set(0, 0, d[1] > 0 ? -1 : 1);
  } else {
    _up.set(0, 1, 0);
  }
  _mat.lookAt(_eye, _target, _up);
  return out.setFromRotationMatrix(_mat).normalize();
}
