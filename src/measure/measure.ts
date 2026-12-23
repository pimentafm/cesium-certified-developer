import { Cartesian3, Cartographic, EllipsoidGeodesic, Math as CesiumMath } from "@cesium/core";

export type MeasureKind = "distance" | "area";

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

const WGS84_E2 = 0.00669437999014;
const WGS84_E = Math.sqrt(WGS84_E2);
/** Radius of the sphere with the same area as the WGS84 ellipsoid (m). */
const AUTHALIC_RADIUS = 6371007.1809;

/** Sine of the authalic latitude: on that sphere, areas equal those on the ellipsoid. */
function sinAuthalic(latitude: number): number {
  const q = (sin: number) =>
    (1 - WGS84_E2) *
    (sin / (1 - WGS84_E2 * sin ** 2) - Math.log((1 - WGS84_E * sin) / (1 + WGS84_E * sin)) / (2 * WGS84_E));
  return q(Math.sin(latitude)) / q(1);
}

export interface AreaMeasurement {
  /** Area on the WGS84 ellipsoid, ignoring height (m²). */
  area: number;
  /** Along the ellipsoid, closed back to the first point (m). */
  perimeter: number;
}

/** Measures the ring through the points, which needs at least 3 of them. */
export function measureArea(points: Cartesian3[]): AreaMeasurement {
  const ring = points.map((point) => Cartographic.fromCartesian(point));
  let sum = 0;
  let perimeter = 0;
  ring.forEach((point, i) => {
    const before = ring.at(i - 1)!;
    const after = ring[(i + 1) % ring.length]!;
    sum += CesiumMath.negativePiToPi(after.longitude - before.longitude) * sinAuthalic(point.latitude);
    perimeter += new EllipsoidGeodesic(before, point).surfaceDistance;
  });
  return { area: Math.abs((sum * AUTHALIC_RADIUS ** 2) / 2), perimeter };
}

export function formatArea(squareMeters: number): string {
  if (squareMeters < 10_000) return `${squareMeters.toFixed(1)} m²`;
  if (squareMeters < 1_000_000) return `${(squareMeters / 10_000).toFixed(2)} ha`;
  return `${(squareMeters / 1_000_000).toFixed(2)} km²`;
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
