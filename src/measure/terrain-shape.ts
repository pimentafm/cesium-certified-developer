import { type Cartesian3, Color, PolygonHierarchy } from "@cesium/core";
import { type CesiumWidget, ClassificationType } from "@cesium/engine";
import { TERRAIN_MEASURE_COLOR } from "../config";
import type { MeasureKind } from "./measure";

/** Drapes the measured path or area over the terrain. Returns the function that removes it. */
export function drawOnTerrain(widget: CesiumWidget, kind: MeasureKind, points: Cartesian3[]): () => void {
  const color = Color.fromCssColorString(TERRAIN_MEASURE_COLOR);
  const classificationType = ClassificationType.TERRAIN; // not over the buildings
  const isArea = kind === "area";
  const shape = widget.entities.add({
    polyline: {
      positions: isArea ? [...points, points[0]!] : points,
      clampToGround: true,
      classificationType,
      width: 4,
      material: color,
    },
    // Cesium draws no outline on a draped polygon, hence the line.
    polygon: isArea
      ? { hierarchy: new PolygonHierarchy(points), classificationType, material: color.withAlpha(0.3) }
      : undefined,
  });
  widget.scene.requestRender();
  return () => {
    if (widget.isDestroyed()) return;
    widget.entities.remove(shape);
    widget.scene.requestRender();
  };
}
