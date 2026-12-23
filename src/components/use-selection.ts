import type { Cartesian2 } from "@cesium/core";
import {
  Cesium3DTileFeature,
  type CesiumWidget,
  ScreenSpaceEventHandler,
  ScreenSpaceEventType,
} from "@cesium/engine";
import { useCallback, useEffect, useState } from "react";
import type { InspectedElement } from "../bim/element";
import type { ScreenPoint } from "../camera/focus";
import { describeBuilding, type OsmBuilding } from "../osm/building-info";

export type Selection = InspectedElement | OsmBuilding;

interface SelectionOptions {
  widget: CesiumWidget | null;
  /** Off while another tool uses the clicks. */
  enabled: boolean;
  selectBimElement: (point: ScreenPoint) => Promise<InspectedElement | null>;
  clearBimSelection: () => void;
}

/** Tracks the BIM element or OSM building selected by click. */
export function useSelection({ widget, enabled, selectBimElement, clearBimSelection }: SelectionOptions) {
  const [selection, setSelection] = useState<Selection | null>(null);

  useEffect(() => {
    if (!widget || !enabled) return;
    const clicks = new ScreenSpaceEventHandler(widget.canvas);
    let latest = 0;
    clicks.setInputAction(async ({ position }: { position: Cartesian2 }) => {
      const click = ++latest;
      const point = position.clone(); // Cesium reuses the event object
      // Null where something on the globe hides the BIM model.
      const element = await selectBimElement(point);
      if (click !== latest || widget.isDestroyed()) return;
      const picked: unknown = element ? null : widget.scene.pick(point);
      setSelection(element ?? (picked instanceof Cesium3DTileFeature ? describeBuilding(picked) : null));
    }, ScreenSpaceEventType.LEFT_CLICK);
    return () => {
      latest = -1;
      clicks.destroy();
    };
  }, [widget, enabled, selectBimElement]);

  const clearSelection = useCallback(() => {
    clearBimSelection();
    setSelection(null);
  }, [clearBimSelection]);

  return { selection, clearSelection };
}
