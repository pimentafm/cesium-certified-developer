import { Cartesian3, HeadingPitchRoll, Matrix3, Matrix4, Math as CesiumMath } from "@cesium/core";
import { type Camera, type PerspectiveFrustum, Transforms } from "@cesium/engine";
import * as THREE from "three";

export interface GeoPosition {
  longitude: number;
  latitude: number;
  /** Meters above the ellipsoid. */
  height: number;
  /** Degrees clockwise from north. */
  heading: number;
}

/**
 * Where a model sits on the globe. Model space is Three.js/IFC style, in
 * meters: x right, y up, z toward the viewer, which at heading 0 is
 * east, up, south.
 */
export interface ModelPlacement {
  origin: Cartesian3;
  /** Model axes as ECEF columns. */
  rotation: Matrix3;
}

export function createPlacement({ longitude, latitude, height, heading }: GeoPosition): ModelPlacement {
  const origin = Cartesian3.fromDegrees(longitude, latitude, height);
  const frame = Transforms.headingPitchRollToFixedFrame(
    origin,
    new HeadingPitchRoll(CesiumMath.toRadians(heading), 0, 0),
  );
  const axes = Matrix4.getMatrix3(frame, new Matrix3());
  const [right, forward, up] = [0, 1, 2].map((i) => Matrix3.getColumn(axes, i, new Cartesian3())) as [
    Cartesian3,
    Cartesian3,
    Cartesian3,
  ];
  const rotation = new Matrix3();
  Matrix3.setColumn(rotation, 0, right, rotation);
  Matrix3.setColumn(rotation, 1, up, rotation);
  Matrix3.setColumn(rotation, 2, Cartesian3.negate(forward, forward), rotation);
  return { origin, rotation };
}

export function modelToWorld({ origin, rotation }: ModelPlacement, point: THREE.Vector3): Cartesian3 {
  const local = new Cartesian3(point.x, point.y, point.z);
  return Cartesian3.add(Matrix3.multiplyByVector(rotation, local, local), origin, local);
}

export function worldToModel({ origin, rotation }: ModelPlacement, point: Cartesian3): THREE.Vector3 {
  const local = Cartesian3.subtract(point, origin, new Cartesian3());
  Matrix3.multiplyByVector(Matrix3.transpose(rotation, new Matrix3()), local, local);
  return new THREE.Vector3(local.x, local.y, local.z);
}

const inverse = new Matrix3();
const scratch = new Cartesian3();
const basis = { x: new THREE.Vector3(), y: new THREE.Vector3(), z: new THREE.Vector3(), matrix: new THREE.Matrix4() };

/**
 * Puts a Three.js camera where the Cesium camera is, expressed in model space.
 *
 * ECEF coordinates are millions of meters, where the GPU's 32-bit floats only
 * resolve about half a meter, so a model drawn in ECEF would shake. The
 * subtraction here runs on 64-bit numbers and leaves small, model-sized values.
 */
export function syncCamera(target: THREE.PerspectiveCamera, source: Camera, placement: ModelPlacement): void {
  Matrix3.transpose(placement.rotation, inverse);
  const toModel = (vector: Cartesian3, out: THREE.Vector3) => {
    Matrix3.multiplyByVector(inverse, vector, scratch);
    return out.set(scratch.x, scratch.y, scratch.z);
  };

  toModel(Cartesian3.subtract(source.positionWC, placement.origin, scratch), target.position);
  toModel(source.rightWC, basis.x);
  toModel(source.upWC, basis.y);
  toModel(source.directionWC, basis.z).negate();
  target.quaternion.setFromRotationMatrix(basis.matrix.makeBasis(basis.x, basis.y, basis.z));

  const frustum = source.frustum as InstanceType<typeof PerspectiveFrustum>;
  target.fov = CesiumMath.toDegrees(frustum.fovy!);
  target.aspect = frustum.aspectRatio!;
}

/**
 * Returns a function that tells whether the camera moved since it last said so.
 *
 * Cesium normalizes the camera axes on every frame, which changes their last
 * digits even when nothing moves. Fragments takes any change for a new view and
 * answers with an update, which draws a frame: an endless loop.
 */
export function createMoveDetector(): (camera: Camera) => boolean {
  const last = { position: new Cartesian3(), direction: new Cartesian3(), up: new Cartesian3(), fov: 0, aspect: 0 };
  return ({ positionWC, directionWC, upWC, frustum }) => {
    const { fovy = 0, aspectRatio = 0 } = frustum as InstanceType<typeof PerspectiveFrustum>;
    const isSame =
      Cartesian3.equalsEpsilon(positionWC, last.position, 0, 1e-6) &&
      Cartesian3.equalsEpsilon(directionWC, last.direction, 0, 1e-10) &&
      Cartesian3.equalsEpsilon(upWC, last.up, 0, 1e-10) &&
      fovy === last.fov &&
      aspectRatio === last.aspect;
    if (isSame) return false;
    Cartesian3.clone(positionWC, last.position);
    Cartesian3.clone(directionWC, last.direction);
    Cartesian3.clone(upWC, last.up);
    last.fov = fovy;
    last.aspect = aspectRatio;
    return true;
  };
}

/**
 * Fits the depth range to the model. Cesium's own range spans the whole globe,
 * which would leave a single depth buffer too coarse to sort walls.
 */
export function fitDepthRange(camera: THREE.PerspectiveCamera, bounds: THREE.Sphere): void {
  const distance = camera.position.distanceTo(bounds.center);
  camera.near = Math.max(0.1, distance - bounds.radius);
  camera.far = Math.max(camera.near + 1, distance + bounds.radius);
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
}
