import type { Cartographic } from "@cesium/core";
import { type CesiumWidget, sampleTerrainMostDetailed } from "@cesium/engine";

/** Terrain heights in meters, or 0 (the ellipsoid) when there is no terrain to sample. */
export async function sampleHeights(widget: CesiumWidget, points: Cartographic[]): Promise<number[]> {
  const { globe } = widget.scene;
  if (!globe.terrainProvider) {
    await new Promise<void>((resolve) => {
      const stop = globe.terrainProviderChanged.addEventListener(() => {
        stop();
        resolve();
      });
    });
  }
  if (!globe.terrainProvider.availability) return points.map(() => 0);
  const samples = await sampleTerrainMostDetailed(globe.terrainProvider, points);
  return samples.map((sample) => sample.height ?? 0);
}
