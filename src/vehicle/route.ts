import { Cartesian3, JulianDate, Matrix3, Quaternion } from "@cesium/core";
import { SampledPositionProperty, SampledProperty, Transforms } from "@cesium/engine";

const between = (a: Cartesian3, b: Cartesian3, t: number) => Cartesian3.lerp(a, b, t, new Cartesian3());
/** Wraps an index around a closed loop. */
const at = <T>(items: T[], i: number): T => items[(i + items.length) % items.length]!;

/**
 * Replaces each corner of a closed loop with a curve, so a vehicle turns instead
 * of snapping to the next street. The curve starts up to `radius` meters before
 * the corner, or halfway along a shorter segment.
 */
export function roundCorners(loop: Cartesian3[], radius: number, steps = 8): Cartesian3[] {
  return loop.flatMap((corner, i) => {
    const towards = (neighbor: Cartesian3) =>
      between(corner, neighbor, Math.min(0.5, radius / Cartesian3.distance(corner, neighbor)));
    const start = towards(at(loop, i - 1));
    const end = towards(at(loop, i + 1));
    return Array.from({ length: steps + 1 }, (_, step) => {
      const t = step / steps;
      return between(between(start, corner, t), between(corner, end, t), t);
    });
  });
}

/** Evenly spaced points along a closed loop, about `spacing` meters apart. The start is not repeated. */
export function resampleLoop(loop: Cartesian3[], spacing: number): Cartesian3[] {
  const lengths = loop.map((point, i) => Cartesian3.distance(point, at(loop, i + 1)));
  const total = lengths.reduce((sum, length) => sum + length, 0);
  const count = Math.max(3, Math.round(total / spacing));
  const points: Cartesian3[] = [];
  let segment = 0;
  let passed = 0;
  for (let i = 0; i < count; i++) {
    const target = (i * total) / count;
    while (segment < loop.length - 1 && passed + lengths[segment]! <= target) passed += lengths[segment++]!;
    points.push(between(loop[segment]!, at(loop, segment + 1), (target - passed) / lengths[segment]!));
  }
  return points;
}

/** Moving average around a closed loop. Evens out terrain noise that would make a vehicle rattle. */
export function smoothLoop(values: number[], reach: number): number[] {
  return values.map((_, i) => {
    let sum = 0;
    for (let offset = -reach; offset <= reach; offset++) sum += at(values, i + offset);
    return sum / (2 * reach + 1);
  });
}

export interface Trip {
  position: SampledPositionProperty;
  orientation: SampledProperty;
  /** Length of one lap (m). */
  length: number;
  /** Duration of one lap (s). */
  duration: number;
}

/**
 * One lap at constant speed as time-dynamic Cesium properties. The heading comes
 * from the points around each sample and is interpolated between samples.
 * VelocityOrientationProperty would turn in visible steps, because the speed
 * direction is constant between two samples.
 */
export function createTrip(points: Cartesian3[], start: JulianDate, metersPerSecond: number): Trip {
  const position = new SampledPositionProperty();
  const orientation = new SampledProperty(Quaternion);
  let length = 0;
  for (let i = 0; i <= points.length; i++) {
    const point = at(points, i);
    if (i > 0) length += Cartesian3.distance(points[i - 1]!, point);
    const time = JulianDate.addSeconds(start, length / metersPerSecond, new JulianDate());
    const ahead = Cartesian3.subtract(at(points, i + 2), at(points, i - 2), new Cartesian3());
    const direction = Cartesian3.normalize(ahead, ahead);
    const axes = Transforms.rotationMatrixFromPositionVelocity(point, direction, undefined, new Matrix3());
    position.addSample(time, point);
    orientation.addSample(time, Quaternion.fromRotationMatrix(axes));
  }
  return { position, orientation, length, duration: length / metersPerSecond };
}
