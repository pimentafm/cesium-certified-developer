import type { Cartographic } from "@cesium/core";
import { type CesiumWidget, sampleTerrainMostDetailed } from "@cesium/engine";

/** Terrain heights in meters, undefined where a tile failed. Null when the globe is a smooth ellipsoid. */
async function sampleTerrain(widget: CesiumWidget, points: Cartographic[]): Promise<(number | undefined)[] | null> {
  const { globe } = widget.scene;
  if (!globe.terrainProvider) {
    await new Promise<void>((resolve) => {
      const stop = globe.terrainProviderChanged.addEventListener(() => {
        stop();
        resolve();
      });
    });
  }
  if (!globe.terrainProvider.availability) return null;
  // Cesium writes the heights into the points it is given.
  const samples = await sampleTerrainMostDetailed(globe.terrainProvider, points.map((point) => point.clone()));
  return samples.map((sample) => sample.height as number | undefined);
}

/** Terrain heights in meters, or 0 (the ellipsoid) when there is no terrain to sample. */
export async function sampleHeights(widget: CesiumWidget, points: Cartographic[]): Promise<number[]> {
  const heights = await sampleTerrain(widget, points);
  return points.map((_, i) => heights?.[i] ?? 0);
}

/** Terrain heights in meters, or null if any is missing: a gap filled with 0 would measure as a cliff. */
export async function sampleKnownHeights(widget: CesiumWidget, points: Cartographic[]): Promise<number[] | null> {
  const heights = await sampleTerrain(widget, points);
  return heights?.every((height) => height !== undefined) ? heights : null;
}
