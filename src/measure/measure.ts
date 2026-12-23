import { Cartesian3, Cartographic, EllipsoidGeodesic } from "@cesium/core";

export interface Measurement {
  /** Straight line through space (m). */
  straight: number;
  /** Along the WGS84 ellipsoid, ignoring height (m). */
  ground: number;
  /** Height of the second point above the first (m). */
  height: number;
}

export function measure(from: Cartesian3, to: Cartesian3): Measurement {
  const [start, end] = [Cartographic.fromCartesian(from), Cartographic.fromCartesian(to)];
  return {
    straight: Cartesian3.distance(from, to),
    ground: new EllipsoidGeodesic(start, end).surfaceDistance,
    height: end.height - start.height,
  };
}

/** Centimeters only at close range, where picking is that precise. */
export function formatMeters(meters: number): string {
  const size = Math.abs(meters);
  if (size >= 1000) return `${(meters / 1000).toFixed(2)} km`;
  const text = meters.toFixed(size >= 100 ? 1 : 2);
  return `${Number(text) === 0 ? "0.00" : text} m`;
}

/**
 * Whether the globe is between the camera and a point. Only considered from far
 * away: up close, looking up at a roof is not looking through the Earth.
 */
export function isBehindGlobe(camera: Cartesian3, point: Cartesian3): boolean {
  const toCamera = Cartesian3.subtract(camera, point, new Cartesian3());
  return Cartesian3.magnitude(toCamera) > 50_000 && Cartesian3.dot(toCamera, point) < 0;
}
