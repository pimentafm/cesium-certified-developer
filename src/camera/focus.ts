import { Cartesian2, Cartesian3 } from "@cesium/core";
import type { CesiumWidget } from "@cesium/engine";

export interface ScreenPoint {
  x: number;
  y: number;
}

/** Finds the surface point under a canvas point. */
export type SurfacePicker = (widget: CesiumWidget, point: ScreenPoint) => Cartesian3 | null;

/** Nearest visible surface (3D Tiles, models, terrain) under a canvas point; null for sky. */
export function pickSurface({ scene, camera }: CesiumWidget, point: ScreenPoint): Cartesian3 | null {
  const position = new Cartesian2(point.x, point.y);
  if (scene.pickPositionSupported) {
    const picked = scene.pickPosition(position);
    if (picked) return picked;
  }
  const ray = camera.getPickRay(position);
  return (ray && scene.globe.pick(ray, scene)) ?? null;
}

export function canvasCenter({ canvas }: CesiumWidget): ScreenPoint {
  return { x: canvas.clientWidth / 2, y: canvas.clientHeight / 2 };
}

/**
 * Cosine of the angle (2°) within which the camera still looks at a point. Loose
 * enough to survive Cesium lifting the camera off the terrain after a side view.
 */
const SAME_FOCUS_COS = Math.cos((2 * Math.PI) / 180);

export function isLookingAt(position: Cartesian3, direction: Cartesian3, point: Cartesian3): boolean {
  const offset = Cartesian3.subtract(point, position, new Cartesian3());
  const distance = Cartesian3.magnitude(offset);
  return distance > 0 && Cartesian3.dot(offset, direction) / distance > SAME_FOCUS_COS;
}

/**
 * Tracks the point at the screen center. The last point is kept while the
 * camera still looks at it, so an orbit does not jump to whatever building
 * passes in front.
 */
export function createFocusTracker(widget: CesiumWidget, pick: SurfacePicker = pickSurface): () => Cartesian3 {
  let focus: Cartesian3 | null = null;
  return () => {
    const { positionWC, directionWC, positionCartographic } = widget.camera;
    if (focus && isLookingAt(positionWC, directionWC, focus)) return focus;
    focus = pick(widget, canvasCenter(widget));
    if (!focus) {
      // Sky: orbit a point ahead, at a distance that suits the camera height.
      const ahead = Cartesian3.multiplyByScalar(
        directionWC,
        Math.max(positionCartographic.height, 100),
        new Cartesian3(),
      );
      focus = Cartesian3.add(positionWC, ahead, ahead);
    }
    return focus;
  };
}
