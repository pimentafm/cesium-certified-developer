import type { CesiumWidget } from "@cesium/engine";
import { useCallback, useEffect, useRef } from "react";
import { type BimOverlay, createBimOverlay } from "../bim/overlay";
import { pickSurface, type ScreenPoint, type SurfacePicker } from "../camera/focus";
import { describeError, type LayerId, type LayerStatus } from "../cesium/layer-status";
import { BUILDING } from "../config";

/** Loads the building onto the globe. The returned functions are stable, and safe to call before it is ready. */
export function useBimModel(
  widget: CesiumWidget | null,
  onLayerStatus: (layer: LayerId, status: LayerStatus) => void,
) {
  const overlayRef = useRef<BimOverlay | null>(null);

  useEffect(() => {
    if (!widget) return;
    const abort = new AbortController();

    createBimOverlay(widget, BUILDING.url, BUILDING, abort.signal).then(
      (overlay) => {
        if (abort.signal.aborted) {
          overlay.destroy();
          return;
        }
        overlayRef.current = overlay;
        onLayerStatus("building", { state: "ready" });
      },
      (error: unknown) => {
        if (abort.signal.aborted) return;
        console.error("The building could not be loaded", error);
        onLayerStatus("building", { state: "error", message: describeError(error) });
      },
    );

    return () => {
      abort.abort();
      overlayRef.current?.destroy();
      overlayRef.current = null;
    };
  }, [widget, onLayerStatus]);

  /** The building where it is visible, otherwise whatever Cesium has there. */
  const pick: SurfacePicker = useCallback(
    (target: CesiumWidget, point: ScreenPoint) => overlayRef.current?.pick(point) ?? pickSurface(target, point),
    [],
  );
  const selectElement = useCallback(
    async (point: ScreenPoint) => (await overlayRef.current?.selectAt(point)) ?? null,
    [],
  );
  const clearElement = useCallback(() => void overlayRef.current?.clearSelection(), []);
  const setVisible = useCallback((visible: boolean) => overlayRef.current?.setVisible(visible), []);
  const zoomTo = useCallback(() => overlayRef.current?.zoomTo(), []);

  return { pick, selectElement, clearElement, setVisible, zoomTo };
}
