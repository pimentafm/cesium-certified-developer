import { Cartesian3, GeographicProjection, HeadingPitchRange } from "@cesium/core";
import { Camera, type Scene, SceneMode, Transforms } from "@cesium/engine";

/** A real Cesium camera on a stub scene, so camera math is tested without WebGL. */
export function createTestCamera(target: Cartesian3, heading: number, pitch: number, range: number): Camera {
  const camera = new Camera({
    canvas: { clientWidth: 1280, clientHeight: 720 },
    drawingBufferWidth: 1280,
    drawingBufferHeight: 720,
    mapProjection: new GeographicProjection(),
    mode: SceneMode.SCENE3D,
  } as unknown as Scene);
  camera.constrainedAxis = Cartesian3.UNIT_Z; // as CesiumWidget does
  camera.lookAtTransform(Transforms.eastNorthUpToFixedFrame(target), new HeadingPitchRange(heading, pitch, range));
  return camera;
}
