import type { Cesium3DTileset, CesiumWidget } from "@cesium/engine";
import type { LayerId, LayerStatus } from "./layer-status";

export type LayerVisibility = Record<LayerId, boolean>;

export const ALL_VISIBLE: LayerVisibility = {
  imagery: true,
  terrain: true,
  buildings: true,
  building: true,
  vehicle: true,
};

/** Failed imagery is replaced by the bundled one, so there is still something to hide. */
export function canToggle(layer: LayerId, { state }: LayerStatus): boolean {
  return state === "ready" || (layer === "imagery" && state === "error");
}

interface Layers {
  widget: CesiumWidget;
  buildings: Cesium3DTileset | null;
  vehicle: { setVisible: (visible: boolean) => void } | null;
  bimModel: { setVisible: (visible: boolean) => void };
}

/**
 * Shows and hides what is on the globe; layers stay loaded.
 *
 * Hiding the terrain hides the ground itself, imagery included. A smooth globe
 * in its place would leave the buildings hundreds of meters up in the air.
 */
export function applyVisibility({ widget, buildings, vehicle, bimModel }: Layers, visible: LayerVisibility): void {
  const { scene } = widget;
  for (let i = 0; i < scene.imageryLayers.length; i++) scene.imageryLayers.get(i).show = visible.imagery;
  scene.globe.show = visible.terrain;
  if (buildings) buildings.show = visible.buildings;
  vehicle?.setVisible(visible.vehicle);
  bimModel.setVisible(visible.building);
  scene.requestRender();
}
