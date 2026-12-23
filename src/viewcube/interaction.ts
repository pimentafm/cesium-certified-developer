import type { Vector2 } from "three";
import type { CameraController } from "./camera-controller";
import type { NamedView } from "./views";
import { DragOrbitGesture } from "./drag-orbit";

/** Renderer surface the interaction needs (satisfied by ViewCubeRenderer). */
export interface InteractionRenderer {
  pointerMove(ndc: Vector2): NamedView | null;
  pointerSelect(ndc: Vector2): NamedView | null;
  /** Whether a press lands on the compass ring; ring drags only change azimuth. */
  hitsRing?(ndc: Vector2): boolean;
}

export interface ViewCubeInteractionOptions {
  controller: CameraController;
  renderer: InteractionRenderer;
  /** Click/drag threshold (NDC). */
  threshold?: number;
  /** Orbit speed (NDC → radians). */
  orbitSpeed?: number;
  /** Optional notification when a click resolves to a view (after snapTo). */
  onSelect?: (view: NamedView) => void;
  /** Injectable gesture for testing. */
  gesture?: DragOrbitGesture;
  /** Max gap (ms) between two ring clicks to count as a double click. Default 350. */
  doubleClickMs?: number;
  /** Clock in ms — injectable for testing. Defaults to `performance.now`. */
  now?: () => number;
}

/**
 * Orchestrates pointer input over the cube: a drag orbits the active camera in
 * real time (azimuth only when it starts on the compass ring), a click snaps it
 * to the face/edge/corner under the pointer, a double click on the compass ring
 * turns the camera to face north, and a plain hover (no button) highlights the
 * region. Pure (operates on NDC), so it
 * is unit-testable; `view-cube.tsx` translates DOM pointer events to NDC.
 */
export class ViewCubeInteraction {
  private readonly controller: CameraController;
  private readonly renderer: InteractionRenderer;
  private readonly gesture: DragOrbitGesture;
  private readonly onSelect?: (view: NamedView) => void;
  private readonly doubleClickMs: number;
  private readonly now: () => number;
  private active = false;
  private isRingDrag = false;
  /** Time of the last ring click, or null once consumed / interrupted. */
  private lastRingClick: number | null = null;

  constructor(opts: ViewCubeInteractionOptions) {
    this.controller = opts.controller;
    this.renderer = opts.renderer;
    this.onSelect = opts.onSelect;
    this.doubleClickMs = opts.doubleClickMs ?? 350;
    this.now = opts.now ?? (() => performance.now());
    this.gesture =
      opts.gesture ??
      new DragOrbitGesture({
        threshold: opts.threshold,
        orbitSpeed: opts.orbitSpeed,
      });
  }

  pointerDown(ndc: Vector2): void {
    this.active = true;
    this.isRingDrag = this.renderer.hitsRing?.(ndc) ?? false;
    this.gesture.down(ndc);
  }

  pointerMove(ndc: Vector2): void {
    if (!this.active) {
      this.renderer.pointerMove(ndc); // hover highlight
      return;
    }
    const delta = this.gesture.move(ndc);
    if (delta) this.controller.orbit(delta.dAzimuth, this.isRingDrag ? 0 : delta.dPolar);
  }

  pointerUp(ndc: Vector2): void {
    if (!this.active) return;
    this.active = false;
    if (this.gesture.up() !== "click") {
      this.lastRingClick = null; // a drag in between breaks the double click
      return;
    }
    if (this.isRingDrag) {
      this.ringClick();
      return;
    }
    this.lastRingClick = null;
    const view = this.renderer.pointerSelect(ndc);
    if (!view) return;
    void this.controller.snapTo(view);
    this.onSelect?.(view);
  }

  /** Second ring click inside the window → face north; otherwise arm the window. */
  private ringClick(): void {
    const t = this.now();
    if (this.lastRingClick !== null && t - this.lastRingClick <= this.doubleClickMs) {
      this.lastRingClick = null;
      void this.controller.faceNorth?.();
      return;
    }
    this.lastRingClick = t;
  }
}
