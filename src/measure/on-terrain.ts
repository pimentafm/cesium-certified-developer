import { type Cartesian3, Cartographic, EllipsoidGeodesic, Math as CesiumMath } from "@cesium/core";
import { measureArea, type MeasureKind } from "./measure";

/** Terrain height at each point (m); null when the globe has no terrain there. */
export type HeightSampler = (points: Cartographic[]) => Promise<number[] | null>;

/** Distance between samples (m). A long path or a large area is sampled more coarsely. */
const MIN_SPACING = 2;
const MAX_PATH_SAMPLES = 256;
const MAX_GRID_CELLS = 24;

/** Length of a path (m), or area of a ring (m²), along the terrain instead of the ellipsoid. */
export function measureOnTerrain(
  kind: MeasureKind,
  points: Cartesian3[],
  sample: HeightSampler,
): Promise<number | null> {
  return kind === "distance" ? terrainLength(points, sample) : terrainArea(points, sample);
}

async function terrainLength(points: Cartesian3[], sample: HeightSampler): Promise<number | null> {
  const stops = points.map((point) => Cartographic.fromCartesian(point));
  const legs = stops.slice(1).map((end, i) => new EllipsoidGeodesic(stops[i]!, end));
  const total = legs.reduce((sum, leg) => sum + leg.surfaceDistance, 0);
  const spacing = Math.max(MIN_SPACING, total / MAX_PATH_SAMPLES);

  const samples = [stops[0]!];
  /** Horizontal distance from each sample to the next. */
  const steps: number[] = [];
  legs.forEach((leg, i) => {
    const count = Math.max(1, Math.ceil(leg.surfaceDistance / spacing));
    const step = leg.surfaceDistance / count;
    for (let n = 1; n < count; n++) samples.push(leg.interpolateUsingSurfaceDistance(n * step));
    samples.push(stops[i + 1]!);
    for (let n = 0; n < count; n++) steps.push(step);
  });

  const heights = await sample(samples);
  return heights && steps.reduce((sum, step, i) => sum + Math.hypot(step, heights[i + 1]! - heights[i]!), 0);
}

/**
 * The horizontal area times how much the slope stretches it: the mean over the
 * cells of a grid whose center is inside the ring. The outline is therefore
 * exact, and only the slope is sampled.
 */
async function terrainArea(points: Cartesian3[], sample: HeightSampler): Promise<number | null> {
  const stops = points.map((point) => Cartographic.fromCartesian(point));
  const origin = stops[0]!;
  // Relative to the first point, so that the antimeridian is no special case.
  const ring = stops.map(({ longitude, latitude }) => ({
    x: CesiumMath.negativePiToPi(longitude - origin.longitude),
    y: latitude,
  }));
  const [xs, ys] = [ring.map(({ x }) => x), ring.map(({ y }) => y)];
  const [west, east, south, north] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const span = (from: Cartographic, to: Cartographic) => new EllipsoidGeodesic(from, to).surfaceDistance;
  const middle = (south + north) / 2;
  const width = span(new Cartographic(west, middle), new Cartographic(east, middle));
  const depth = span(new Cartographic(0, south), new Cartographic(0, north));
  const horizontal = measureArea(points).area;
  if (!width || !depth) return horizontal;

  const cells = (length: number) => Math.min(MAX_GRID_CELLS, Math.ceil(length / MIN_SPACING));
  const [columns, rows] = [cells(width), cells(depth)];
  const x = (column: number) => west + ((east - west) * column) / columns;
  const y = (row: number) => south + ((north - south) * row) / rows;
  const samples: Cartographic[] = [];
  for (let row = 0; row <= rows; row++) {
    for (let column = 0; column <= columns; column++) {
      samples.push(new Cartographic(CesiumMath.negativePiToPi(origin.longitude + x(column)), y(row)));
    }
  }
  const heights = await sample(samples);
  if (!heights) return null;

  const inside: number[] = [];
  const all: number[] = [];
  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < columns; column++) {
      const corner = row * (columns + 1) + column;
      const [sw, se] = [heights[corner]!, heights[corner + 1]!];
      const [nw, ne] = [heights[corner + columns + 1]!, heights[corner + columns + 2]!];
      const slopeX = (se + ne - sw - nw) / 2 / (width / columns);
      const slopeY = (nw + ne - sw - se) / 2 / (depth / rows);
      const stretch = Math.hypot(1, slopeX, slopeY);
      all.push(stretch);
      if (isInside(ring, x(column + 0.5), y(row + 0.5))) inside.push(stretch);
    }
  }
  // A sliver can pass between all the centers.
  const used = inside.length ? inside : all;
  return (horizontal * used.reduce((sum, stretch) => sum + stretch, 0)) / used.length;
}

function isInside(ring: { x: number; y: number }[], x: number, y: number): boolean {
  let inside = false;
  ring.forEach((a, i) => {
    const b = ring.at(i - 1)!;
    if (a.y > y !== b.y > y && x < a.x + ((b.x - a.x) * (y - a.y)) / (b.y - a.y)) inside = !inside;
  });
  return inside;
}
