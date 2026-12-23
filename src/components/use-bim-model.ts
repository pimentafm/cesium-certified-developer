import type { Cartesian2 } from "@cesium/core";
import { type CesiumWidget, ScreenSpaceEventHandler, ScreenSpaceEventType } from "@cesium/engine";
import { useCallback, useEffect, useRef, useState } from "react";
import type { BimElement } from "../bim/element";
import { type BimOverlay, createBimOverlay } from "../bim/overlay";
import { pickSurface, type ScreenPoint, type SurfacePicker } from "../camera/focus";
import { describeError, type LayerId, type LayerStatus } from "../cesium/layer-status";
import { BUILDING } from "../config";

/** Loads the building onto the globe and tracks the element selected by click. */
export function useBimModel(
  widget: CesiumWidget | null,
  onLayerStatus: (layer: LayerId, status: LayerStatus) => void,
) {
  const overlayRef = useRef<BimOverlay | null>(null);
  const [element, setElement] = useState<BimElement | null>(null);

  useEffect(() => {
    if (!widget) return;
    const abort = new AbortController();
    const clicks = new ScreenSpaceEventHandler(widget.canvas);

    createBimOverlay(widget, BUILDING.url, BUILDING, abort.signal).then(
      (overlay) => {
        if (abort.signal.aborted) {
          overlay.destroy();
          return;
        }
        overlayRef.current = overlay;
        onLayerStatus("building", { state: "ready" });
        let latest = 0;
        clicks.setInputAction(async ({ position }: { position: Cartesian2 }) => {
          const click = ++latest;
          const selected = await overlay.selectAt(position);
          if (click === latest && !abort.signal.aborted) setElement(selected);
        }, ScreenSpaceEventType.LEFT_CLICK);
      },
      (error: unknown) => {
        if (abort.signal.aborted) return;
        console.error("The building could not be loaded", error);
        onLayerStatus("building", { state: "error", message: describeError(error) });
      },
    );

    return () => {
      abort.abort();
      clicks.destroy();
      overlayRef.current?.destroy();
      overlayRef.current = null;
      setElement(null);
    };
  }, [widget, onLayerStatus]);

  /** The building is drawn over the globe, so it wins over whatever Cesium has there. */
  const pick: SurfacePicker = useCallback(
    (target: CesiumWidget, point: ScreenPoint) => overlayRef.current?.pick(point) ?? pickSurface(target, point),
    [],
  );
  const clearSelection = useCallback(() => {
    void overlayRef.current?.clearSelection();
    setElement(null);
  }, []);

  return { element, clearSelection, pick };
}
