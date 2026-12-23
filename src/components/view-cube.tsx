import { type KeyboardEvent, useEffect, useId, useMemo, useRef, useState } from "react";
import type { CesiumWidget } from "@cesium/engine";
import * as THREE from "three";
import { createFocusTracker, type SurfacePicker } from "../camera/focus";
import { createCesiumCameraAdapter } from "../viewcube/cesium-adapter";
import { ViewCubeRenderer } from "../viewcube/cube-renderer";
import { ViewCubeInteraction } from "../viewcube/interaction";
import {
  VIEW_CUBE_KEY_HINT,
  VIEW_CUBE_KEY_SHORTCUTS,
  viewCubeActionText,
  viewCubeKeyAction,
} from "../viewcube/view-cube-keys";

const SIZE = 136;
/** Outside the [-1, 1] square, so it hits nothing and clears the hover. */
const OUTSIDE = new THREE.Vector2(2, 2);

/**
 * Navigation cube with a compass ring, in its own small WebGL canvas. It
 * mirrors the globe camera; click a face, edge or corner to snap to it, drag to
 * orbit, double-click the ring to face north.
 */
export function ViewCube({ widget, pick }: { widget: CesiumWidget; pick: SurfacePicker }) {
  const mountRef = useRef<HTMLDivElement>(null);
  const hintId = useId();
  // Spoken only after a key action, so pointer use stays silent.
  const [announcement, setAnnouncement] = useState("");
  const controller = useMemo(
    () => createCesiumCameraAdapter(widget, createFocusTracker(widget, pick)),
    [widget, pick],
  );

  useEffect(() => {
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
    } catch (error) {
      // The globe works without the cube.
      console.error("The view cube could not start", error);
      return;
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    const cube = new ViewCubeRenderer({ controller, renderer, theme: "dark" });
    cube.setSize(SIZE, SIZE);
    const interaction = new ViewCubeInteraction({ controller, renderer: cube });

    const canvas = renderer.domElement;
    canvas.setAttribute("aria-hidden", "true");
    mountRef.current!.appendChild(canvas);

    const toNdc = (event: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      return new THREE.Vector2(
        ((event.clientX - rect.left) / rect.width) * 2 - 1,
        1 - ((event.clientY - rect.top) / rect.height) * 2,
      );
    };
    canvas.addEventListener("pointerdown", (event) => {
      canvas.setPointerCapture(event.pointerId);
      interaction.pointerDown(toNdc(event));
    });
    canvas.addEventListener("pointermove", (event) => interaction.pointerMove(toNdc(event)));
    canvas.addEventListener("pointerup", (event) => interaction.pointerUp(toNdc(event)));
    canvas.addEventListener("pointerleave", () => cube.pointerMove(OUTSIDE));

    // Draws only when the camera or a highlight changed.
    let frame = requestAnimationFrame(function loop() {
      if (widget.isDestroyed()) return;
      cube.tick();
      frame = requestAnimationFrame(loop);
    });

    return () => {
      cancelAnimationFrame(frame);
      canvas.remove();
      cube.dispose();
    };
  }, [controller, widget]);

  const onKeyDown = (event: KeyboardEvent) => {
    const action = viewCubeKeyAction(event);
    if (!action) return;
    event.preventDefault();
    if (action.kind === "orbit") controller.orbit(action.azimuth, action.polar);
    else if (action.kind === "snap") void controller.snapTo(action.view);
    else void controller.faceNorth();
    setAnnouncement(viewCubeActionText(action));
  };

  // role="application": screen readers pass the arrow and letter keys to the cube.
  return (
    <div className="view-cube">
      <div
        ref={mountRef}
        role="application"
        aria-roledescription="view cube"
        aria-label="View cube"
        aria-describedby={hintId}
        aria-keyshortcuts={VIEW_CUBE_KEY_SHORTCUTS}
        tabIndex={0}
        onKeyDown={onKeyDown}
        style={{ width: SIZE, height: SIZE }}
      />
      <p id={hintId} className="sr-only">
        {VIEW_CUBE_KEY_HINT}
      </p>
      <p className="sr-only" aria-live="polite">
        {announcement}
      </p>
    </div>
  );
}
