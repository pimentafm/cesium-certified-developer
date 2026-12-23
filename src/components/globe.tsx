import type { CesiumWidget } from "@cesium/engine";
import { useCallback } from "react";
import { createGlobe } from "../cesium/create-globe";
import { describeError, type LayerId, type LayerStatus } from "../cesium/layer-status";
import { ION_TOKEN } from "../config";

/** The callbacks must be stable: changing one recreates the globe. */
interface GlobeProps {
  onLayerStatus: (layer: LayerId, status: LayerStatus) => void;
  onFatalError: (message: string) => void;
  /** Called with the live widget, and with null right before it is destroyed. */
  onWidgetChange: (widget: CesiumWidget | null) => void;
}

export function Globe({ onLayerStatus, onFatalError, onWidgetChange }: GlobeProps) {
  const mount = useCallback(
    (container: HTMLDivElement) => {
      let widget: CesiumWidget;
      try {
        widget = createGlobe({ container, ionToken: ION_TOKEN, onLayerStatus, onRenderError: onFatalError });
      } catch (error) {
        console.error("The globe could not start", error);
        onFatalError(describeError(error));
        return;
      }
      onWidgetChange(widget);
      return () => {
        onWidgetChange(null);
        widget.destroy();
      };
    },
    [onLayerStatus, onFatalError, onWidgetChange],
  );

  return <div ref={mount} className="globe" />;
}
