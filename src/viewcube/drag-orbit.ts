import type { Vector2 } from "three";

export interface DragOrbitOptions {
  /** Movement (NDC units) before a press becomes a drag. Default 0.04. */
  threshold?: number;
  /** Scale from NDC movement to orbit radians. Default Math.PI. */
  orbitSpeed?: number;
}

export interface OrbitDelta {
  dAzimuth: number;
  dPolar: number;
}

/**
 * Pointer state machine that distinguishes a click from a drag and converts
 * drag movement into incremental orbit deltas (radians). Operates purely on
 * NDC coordinates — no DOM — so it is fully unit-testable; the React component
 * feeds it pointer events translated to NDC.
 */
export class DragOrbitGesture {
  private readonly threshold: number;
  private readonly orbitSpeed: number;

  private active = false;
  private _dragging = false;
  private readonly start = { x: 0, y: 0 };
  private readonly last = { x: 0, y: 0 };

  constructor(options: DragOrbitOptions = {}) {
    this.threshold = options.threshold ?? 0.04;
    this.orbitSpeed = options.orbitSpeed ?? Math.PI;
  }

  get dragging(): boolean {
    return this._dragging;
  }

  /** Begin a gesture at the given pointer position. */
  down(ndc: Vector2): void {
    this.active = true;
    this._dragging = false;
    this.start.x = ndc.x;
    this.start.y = ndc.y;
    this.last.x = ndc.x;
    this.last.y = ndc.y;
  }

  /**
   * Update with the current pointer position. Returns the incremental orbit
   * delta once dragging, or null while still below the click/drag threshold.
   */
  move(ndc: Vector2): OrbitDelta | null {
    if (!this.active) return null;

    if (!this._dragging) {
      const dist = Math.hypot(ndc.x - this.start.x, ndc.y - this.start.y);
      if (dist <= this.threshold) return null;
      this._dragging = true;
    }

    const dx = ndc.x - this.last.x;
    const dy = ndc.y - this.last.y;
    this.last.x = ndc.x;
    this.last.y = ndc.y;
    // dAzimuth negates dx so horizontal drag orbits with the pointer; dPolar
    // follows dy directly (un-negated) so dragging the cube down brings the
    // camera down rather than flipping to a top-down view.
    return { dAzimuth: -dx * this.orbitSpeed, dPolar: dy * this.orbitSpeed };
  }

  /** End the gesture; returns whether it was a click or a drag, then resets. */
  up(): "click" | "drag" {
    const result = this._dragging ? "drag" : "click";
    this.active = false;
    this._dragging = false;
    return result;
  }
}
