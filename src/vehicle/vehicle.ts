import {
  BoundingSphere,
  Cartesian3,
  Cartographic,
  ClockRange,
  Color,
  HeadingPitchRange,
  JulianDate,
  Math as CesiumMath,
  Matrix4,
} from "@cesium/core";
import {
  type CesiumWidget,
  ClassificationType,
  Credit,
  Entity,
  Model,
  ModelAnimationLoop,
} from "@cesium/engine";
import { zoomToSphere } from "../camera/focus";
import { sampleHeights } from "../cesium/terrain-height";
import { createTrip, resampleLoop, roundCorners, smoothLoop } from "./route";

const SPEED = 30 / 3.6;
const CORNER_RADIUS = 9;
const SAMPLE_SPACING = 1;
/** Distance the truck covers in one second of its wheel animation: a turn of a 0.43 m wheel in 1.25 s. */
const WHEEL_SPEED = (2 * Math.PI * 0.4278) / 1.25;
/** Radius (m) framed by a zoom to the truck: the truck and some of the street around it. */
const ZOOM_RADIUS = 12;
const CREDITS = [
  'Route © <a href="https://www.openstreetmap.org/copyright" target="_blank">OpenStreetMap contributors</a>',
  'Truck © 2017 Cesium, <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank">CC BY 4.0</a>',
];

export interface Vehicle {
  /** Duration of a lap (s). */
  duration: number;
  /** Length of a lap (m). */
  length: number;
  /** Shows or hides the vehicle and its route. The clock keeps its state. */
  setVisible: (visible: boolean) => void;
  setPlaying: (playing: boolean) => void;
  setTimeScale: (scale: number) => void;
  /** Moves the vehicle to a time in the lap (s). */
  seek: (seconds: number) => void;
  /** Keeps the camera with the vehicle; orbit and zoom keep working. */
  setFollowing: (following: boolean) => void;
  zoomTo: () => void;
  /** Calls back with the time in the lap (s) on every frame. Returns the unsubscribe function. */
  onTime: (listener: (seconds: number) => void) => () => void;
  destroy: () => void;
}

/** Puts a truck on a closed route, driven by the Cesium clock. */
export async function createVehicle(
  widget: CesiumWidget,
  modelUrl: string,
  route: number[][],
  signal: AbortSignal,
): Promise<Vehicle> {
  const { scene, camera, clock } = widget;
  const corners = route.map(([longitude, latitude]) => Cartesian3.fromDegrees(longitude!, latitude!));
  const ground = resampleLoop(roundCorners(corners, CORNER_RADIUS), SAMPLE_SPACING).map((point) =>
    Cartographic.fromCartesian(point),
  );
  const [heights, model] = await Promise.all([
    sampleHeights(widget, ground),
    Model.fromGltfAsync({ url: modelUrl }),
  ]);
  if (signal.aborted) {
    model.destroy();
    signal.throwIfAborted();
  }
  const smooth = smoothLoop(heights, 4);
  const points = ground.map(({ longitude, latitude }, i) => Cartesian3.fromRadians(longitude, latitude, smooth[i]));

  const start = clock.currentTime.clone();
  const trip = createTrip(points, start, SPEED);
  const stop = JulianDate.addSeconds(start, trip.duration, new JulianDate());
  clock.startTime = start.clone();
  clock.stopTime = stop;
  clock.clockRange = ClockRange.LOOP_STOP;
  clock.shouldAnimate = false;

  // The entity holds the motion. The model is a primitive because entities
  // cannot set the speed of an animation, and the wheels must match the road.
  const entity = new Entity({ position: trip.position, orientation: trip.orientation });
  scene.primitives.add(model);
  const stopReady = model.readyEvent.addEventListener(() => {
    model.activeAnimations.addAll({ loop: ModelAnimationLoop.REPEAT, multiplier: SPEED / WHEEL_SPEED });
    scene.requestRender();
  });
  const line = widget.entities.add({
    polyline: {
      positions: [...points, points[0]!],
      clampToGround: true,
      classificationType: ClassificationType.TERRAIN,
      width: 4,
      material: Color.fromCssColorString("#7ea4f2").withAlpha(0.75),
    },
  });
  const credits = CREDITS.map((html) => new Credit(html));
  for (const credit of credits) widget.creditDisplay.addStaticCredit(credit);

  let following = false;
  const last = new Cartesian3();
  const move = (time: JulianDate) => {
    if (!entity.computeModelMatrix(time, model.modelMatrix)) return;
    const now = Matrix4.getTranslation(model.modelMatrix, new Cartesian3());
    // trackedEntity would put the camera in the vehicle's frame, which the custom
    // navigation and the ViewCube do not expect. Moving it along does the same.
    if (following) {
      const step = Cartesian3.subtract(now, last, new Cartesian3());
      Cartesian3.add(camera.position, step, camera.position);
    }
    Cartesian3.clone(now, last);
  };
  move(start);
  const stopMoving = scene.preUpdate.addEventListener((_scene: unknown, time: JulianDate) => move(time));

  return {
    duration: trip.duration,
    length: trip.length,
    setVisible: (visible) => {
      model.show = visible;
      line.show = visible;
      scene.requestRender();
    },
    setPlaying: (playing) => {
      clock.shouldAnimate = playing;
      // Draw as time passes, but only while something moves.
      scene.maximumRenderTimeChange = playing ? 0 : Infinity;
      scene.requestRender();
    },
    setTimeScale: (scale) => {
      clock.multiplier = scale;
    },
    seek: (seconds) => {
      clock.currentTime = JulianDate.addSeconds(start, seconds, new JulianDate());
      scene.requestRender();
    },
    setFollowing: (next) => {
      following = next;
      if (!next) return;
      camera.lookAt(last, new HeadingPitchRange(camera.heading, CesiumMath.toRadians(-25), 45));
      camera.lookAtTransform(Matrix4.IDENTITY);
      scene.requestRender();
    },
    zoomTo: () => {
      // A flight ends where the truck was at its start, so a moving truck is reached at once.
      zoomToSphere(widget, new BoundingSphere(last.clone(), ZOOM_RADIUS), clock.shouldAnimate ? 0 : 1);
    },
    onTime: (listener) =>
      scene.postRender.addEventListener((_scene: unknown, time: JulianDate) =>
        listener(JulianDate.secondsDifference(time, start)),
      ),
    destroy: () => {
      stopMoving();
      stopReady();
      if (widget.isDestroyed()) return;
      clock.shouldAnimate = false;
      clock.clockRange = ClockRange.UNBOUNDED;
      scene.maximumRenderTimeChange = Infinity;
      for (const credit of credits) widget.creditDisplay.removeStaticCredit(credit);
      widget.entities.remove(line);
      scene.primitives.remove(model);
    },
  };
}
