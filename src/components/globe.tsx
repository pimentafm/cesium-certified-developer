import type { Cesium3DTileset, CesiumWidget } from "@cesium/engine";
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
  /** Called with the OSM Buildings tileset once loaded, and with null right before it is destroyed. */
  onBuildingsChange: (tileset: Cesium3DTileset | null) => void;
}

export function Globe({ onLayerStatus, onFatalError, onWidgetChange, onBuildingsChange }: GlobeProps) {
  const mount = useCallback(
    (container: HTMLDivElement) => {
      let widget: CesiumWidget;
      try {
        widget = createGlobe({
          container,
          ionToken: ION_TOKEN,
          onLayerStatus,
          onBuildings: onBuildingsChange,
          onRenderError: onFatalError,
        });
      } catch (error) {
        console.error("The globe could not start", error);
        onFatalError(describeError(error));
        return;
      }
      onWidgetChange(widget);
      return () => {
        onBuildingsChange(null);
        onWidgetChange(null);
        widget.destroy();
      };
    },
    [onLayerStatus, onFatalError, onWidgetChange, onBuildingsChange],
  );

  return <div ref={mount} className="globe" />;
}
