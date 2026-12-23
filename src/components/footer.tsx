import { Cartographic, Math as CesiumMath } from "@cesium/core";
import type { CesiumWidget } from "@cesium/engine";
import { useEffect, useState } from "react";
import type { SurfacePicker } from "../camera/focus";
import { formatAltitude, formatDegrees } from "../measure/coordinates";

/** Reading the surface under the cursor costs a GPU read, so not on every mouse move (ms). */
const READ_INTERVAL = 80;

/**
 * Position of the surface under the cursor. It holds that state itself, so a
 * mouse move renders only this bar.
 */
export function Footer({ widget, pick }: { widget: CesiumWidget | null; pick: SurfacePicker }) {
  const [position, setPosition] = useState<Cartographic | null>(null);

  useEffect(() => {
    if (!widget) return;
    const { canvas } = widget;
    let timer = 0;
    let cursor = { x: 0, y: 0 };
    const read = () => {
      timer = 0;
      if (widget.isDestroyed()) return;
      const surface = pick(widget, cursor);
      setPosition(surface ? (Cartographic.fromCartesian(surface) ?? null) : null);
    };
    const onPointer = (event: PointerEvent) => {
      if (event.buttons !== 0) return; // dragging: keep the frame time for the camera
      const rect = canvas.getBoundingClientRect();
      cursor = { x: event.clientX - rect.left, y: event.clientY - rect.top };
      timer ||= window.setTimeout(read, READ_INTERVAL);
    };
    const onLeave = (event: PointerEvent) => {
      if (event.pointerType !== "mouse") return; // a tap leaves at once: keep its position
      clearTimeout(timer);
      timer = 0;
      setPosition(null);
    };
    const listeners = new AbortController();
    const { signal } = listeners;
    canvas.addEventListener("pointermove", onPointer, { signal });
    canvas.addEventListener("pointerup", onPointer, { signal });
    canvas.addEventListener("pointerleave", onLeave, { signal });
    return () => {
      listeners.abort();
      clearTimeout(timer);
      setPosition(null);
    };
  }, [widget, pick]);

  return (
    <footer>
      <dl>
        <div>
          <dt>Lon:</dt>
          <dd>{position ? formatDegrees(CesiumMath.toDegrees(position.longitude), "E", "W") : "--°"}</dd>
        </div>
        <div>
          <dt>Lat:</dt>
          <dd>{position ? formatDegrees(CesiumMath.toDegrees(position.latitude), "N", "S") : "--°"}</dd>
        </div>
        <div>
          <dt>Alt:</dt>
          <dd>{position ? formatAltitude(position.height) : "-- m"}</dd>
        </div>
      </dl>
    </footer>
  );
}
