/**
 * Configurable mouse navigation on top of Cesium's ScreenSpaceCameraController.
 *
 * The button mapping stays Cesium's default (left drag pans, Shift + left looks,
 * right drag zooms, Ctrl + left / Ctrl + right / middle drag orbits, wheel
 * zooms). What changes is how the orbit and the wheel zoom behave:
 *
 * - Orbit pivot: the screen center, the point under the cursor, or Cesium's own
 *   tilt.
 * - Wheel and button zoom: each notch covers a fraction of the distance to the surface
 *   under the cursor (the screen center for buttons), and can stop before it.
 *
 * The pure helpers at the top are unit-tested; `installCameraNavigation` wires
 * them to a live widget.
 */

import { Cartesian2, Cartesian3 } from "@cesium/core";
import { CameraEventType, type CesiumWidget, KeyboardEventModifier } from "@cesium/engine";
import { canvasCenter, type ScreenPoint, type SurfacePicker } from "./focus";
import { depthBelowLimit, orbitAboveGround } from "./orbit";

export type OrbitPivot = "center" | "cursor" | "native";

export interface NavigationSettings {
  orbitPivot: OrbitPivot;
  /** Never zoom past the surface under the cursor. */
  stopZoomAtSurface: boolean;
  invertOrbitY: boolean;
}

export const DEFAULT_NAVIGATION_SETTINGS: NavigationSettings = {
  orbitPivot: "cursor",
  stopZoomAtSurface: true,
  invertOrbitY: false,
};

/** Closest the custom zoom gets to the surface under the cursor (m). */
export const MIN_SURFACE_DISTANCE_M = 1.5;
/** Fraction of the distance to the surface covered by one wheel notch. */
const ZOOM_RATE = 0.22;
/** Fraction of the pending inertial zoom applied per animation frame. */
const INERTIA_STEP = 0.2;

/** Orbit gestures in Cesium's default mapping: middle drag, Ctrl + left or right drag. */
export function isOrbitGesture(e: { button: number; ctrlKey: boolean; shiftKey: boolean; altKey: boolean }): boolean {
  if (e.shiftKey || e.altKey) return false;
  if (e.button === 1) return !e.ctrlKey;
  return (e.button === 0 || e.button === 2) && e.ctrlKey;
}

/**
 * Wheel event to zoom notches: positive zooms in. Ctrl + wheel is a trackpad
 * pinch, which sends small deltas, so it is scaled up.
 */
export function wheelNotches(e: { deltaY: number; deltaMode: number; ctrlKey: boolean }): number {
  const scale = e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? 400 : 1;
  const notches = -(e.deltaY * scale) / (e.ctrlKey ? 25 : 100);
  return Math.max(-4, Math.min(4, notches));
}

/**
 * Camera rotation for an orbit drag, in radians. Dragging moves the scene with
 * the cursor: drag right turns the camera left around the pivot, drag down
 * raises it (unless inverted). A drag across the canvas height is ~270°.
 */
export function orbitAngles(
  dx: number,
  dy: number,
  invertY: boolean,
  canvasHeight: number,
): { left: number; up: number } {
  const rate = (1.5 * Math.PI) / Math.max(canvasHeight, 1);
  return { left: dx * rate, up: (invertY ? -dy : dy) * rate };
}

export interface ZoomStepInput {
  notches: number;
  /** Distance that sets the step size: to the surface, or the camera height over sky. */
  referenceDistance: number;
  /** Distance to the surface under the cursor, if there is one. */
  surfaceDistance: number | null;
  stopAtSurface: boolean;
  /** Inertial zoom already queued toward the cursor (m). */
  pendingMeters?: number;
}

/**
 * Meters to move along the cursor ray: positive toward the scene, negative
 * away, 0 when blocked by the surface. Each notch covers a fixed fraction of
 * the reference distance, so zooming slows down as the target gets close.
 */
export function zoomStepMeters(input: ZoomStepInput): number {
  const { notches, referenceDistance, surfaceDistance, stopAtSurface, pendingMeters = 0 } = input;
  if (!Number.isFinite(notches) || notches === 0 || !(referenceDistance > 0)) return 0;
  if (notches < 0) return -referenceDistance * (Math.pow(1 / (1 - ZOOM_RATE), -notches) - 1);

  let step = referenceDistance * (1 - Math.pow(1 - ZOOM_RATE, notches));
  if (stopAtSurface && surfaceDistance !== null) {
    step = Math.min(step, surfaceDistance - MIN_SURFACE_DISTANCE_M - pendingMeters);
  }
  return step > 0.01 ? step : 0;
}

export interface CameraNavigation {
  setSettings: (settings: NavigationSettings) => void;
  /** Zooms at the screen center by a number of wheel notches: positive zooms in. */
  zoom: (notches: number) => void;
  destroy: () => void;
}

export function installCameraNavigation(
  widget: CesiumWidget,
  pick: SurfacePicker,
  initial: NavigationSettings,
): CameraNavigation {
  const { scene, camera, canvas } = widget;
  const controller = scene.screenSpaceCameraController;
  let settings = initial;

  const marker = document.createElement("div");
  marker.className = "pivot-marker";
  marker.setAttribute("aria-hidden", "true");
  marker.hidden = true;
  widget.container.appendChild(marker);

  const toCanvas = (e: MouseEvent): ScreenPoint => {
    const rect = canvas.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  };

  // ---- Cesium's own controller ----
  // The wheel is always ours; the tilt gestures only when a pivot is chosen.
  const nativeTilt = controller.tiltEventTypes;
  const nativeZoom = controller.zoomEventTypes;
  controller.zoomEventTypes = [CameraEventType.RIGHT_DRAG, CameraEventType.PINCH];
  const applyTilt = () => {
    controller.tiltEventTypes =
      settings.orbitPivot === "native"
        ? [
            CameraEventType.MIDDLE_DRAG,
            CameraEventType.PINCH,
            { eventType: CameraEventType.LEFT_DRAG, modifier: KeyboardEventModifier.CTRL },
            { eventType: CameraEventType.RIGHT_DRAG, modifier: KeyboardEventModifier.CTRL },
          ]
        : [CameraEventType.PINCH];
  };

  // ---- Orbit ----
  let orbit: { pointerId: number; last: ScreenPoint; pivot: Cartesian3 } | null = null;

  const resolvePivot = (cursor: ScreenPoint): { pivot: Cartesian3; screen: ScreenPoint } | null => {
    const candidates = settings.orbitPivot === "cursor" ? [cursor, canvasCenter(widget)] : [canvasCenter(widget)];
    for (const screen of candidates) {
      const pivot = pick(widget, screen);
      if (pivot) return { pivot, screen };
    }
    return null;
  };

  const endOrbit = () => {
    orbit = null;
    marker.hidden = true;
  };

  const onPointerDown = (e: PointerEvent) => {
    cancelInertia();
    if (settings.orbitPivot === "native" || !controller.enableInputs || !isOrbitGesture(e)) return;
    if (e.button === 1) e.preventDefault(); // no autoscroll
    const cursor = toCanvas(e);
    const resolved = resolvePivot(cursor);
    if (!resolved) return;
    orbit = { pointerId: e.pointerId, last: cursor, pivot: resolved.pivot };
    marker.style.left = `${resolved.screen.x}px`;
    marker.style.top = `${resolved.screen.y}px`;
    marker.hidden = false;
  };

  const onPointerMove = (e: PointerEvent) => {
    if (!orbit || e.pointerId !== orbit.pointerId) return;
    const now = toCanvas(e);
    const dx = now.x - orbit.last.x;
    const dy = now.y - orbit.last.y;
    orbit.last = now;
    if (dx === 0 && dy === 0) return;
    const { left, up } = orbitAngles(dx, dy, settings.invertOrbitY, canvas.clientHeight);
    orbitAboveGround(widget, orbit.pivot, left, up);
  };

  const onPointerUp = (e: PointerEvent) => {
    if (orbit && e.pointerId === orbit.pointerId) endOrbit();
  };

  // ---- Wheel and button zoom ----
  const inertia = { direction: new Cartesian3(), meters: 0, frame: 0 };

  function cancelInertia() {
    cancelAnimationFrame(inertia.frame);
    inertia.meters = 0;
    inertia.frame = 0;
  }

  const stepInertia = () => {
    if (Math.abs(inertia.meters) < 0.01) {
      cancelInertia();
      return;
    }
    const step = inertia.meters * INERTIA_STEP;
    inertia.meters -= step;
    camera.move(inertia.direction, step);
    // Cesium only keeps the camera above ground for its own moves.
    const depth = depthBelowLimit(widget);
    if (depth > 0) camera.move(scene.globe.ellipsoid.geodeticSurfaceNormal(camera.positionWC), depth);
    scene.requestRender();
    inertia.frame = requestAnimationFrame(stepInertia);
  };

  const zoomAt = (point: ScreenPoint, notches: number) => {
    const ray = camera.getPickRay(new Cartesian2(point.x, point.y));
    if (!ray) return;
    const surface = pick(widget, point);
    const surfaceDistance = surface && Cartesian3.distance(camera.positionWC, surface);
    // Zoom still queued along another ray, or the other way, is dropped.
    const isSameRay = Cartesian3.dot(inertia.direction, ray.direction) > 0.999;
    const pending = isSameRay && inertia.meters * notches > 0 ? inertia.meters : 0;
    const meters = zoomStepMeters({
      notches,
      referenceDistance: surfaceDistance ?? Math.max(camera.positionCartographic.height, 10),
      surfaceDistance,
      stopAtSurface: settings.stopZoomAtSurface,
      pendingMeters: Math.max(pending, 0),
    });
    inertia.meters = pending + meters;
    Cartesian3.clone(ray.direction, inertia.direction);
    if (!inertia.frame) inertia.frame = requestAnimationFrame(stepInertia);
  };

  const canZoom = () => controller.enableInputs && controller.enableZoom;

  const onWheel = (e: WheelEvent) => {
    if (!canZoom()) return;
    e.preventDefault();
    zoomAt(toCanvas(e), wheelNotches(e));
  };

  // ---- Lifecycle ----
  const listeners = new AbortController();
  const options = { capture: true, signal: listeners.signal };
  canvas.addEventListener("pointerdown", onPointerDown, options);
  window.addEventListener("pointermove", onPointerMove, options);
  window.addEventListener("pointerup", onPointerUp, options);
  window.addEventListener("pointercancel", onPointerUp, options);
  canvas.addEventListener("wheel", onWheel, { ...options, passive: false });
  applyTilt();

  return {
    setSettings: (next) => {
      settings = next;
      endOrbit();
      applyTilt();
    },
    zoom: (notches) => {
      if (canZoom()) zoomAt(canvasCenter(widget), notches);
    },
    destroy: () => {
      listeners.abort();
      cancelInertia();
      marker.remove();
      if (widget.isDestroyed()) return;
      controller.tiltEventTypes = nativeTilt;
      controller.zoomEventTypes = nativeZoom;
    },
  };
}
