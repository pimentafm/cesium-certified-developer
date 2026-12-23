import { BoundingSphere, Cartesian3, Cartographic } from "@cesium/core";
import type { CesiumWidget } from "@cesium/engine";
import { type FragmentsModel, FragmentsModels, RenderedFaces } from "@thatopen/fragments";
import workerUrl from "@thatopen/fragments/worker?url";
import * as THREE from "three";
import { pickSurface, type ScreenPoint, zoomToSphere } from "../camera/focus";
import { sampleHeights } from "../cesium/terrain-height";
import { SELECTION_COLOR } from "../config";
import { Compositor } from "./compositor";
import { DepthPicker } from "./depth-picker";
import { type BimElement, ELEMENT_DATA_CONFIG, parseElement } from "./element";
import { createMoveDetector, createPlacement, fitDepthRange, type GeoPosition, modelToWorld, syncCamera, worldToModel } from "./placement";

const SELECTION_MATERIAL = {
  color: new THREE.Color(SELECTION_COLOR),
  renderedFaces: RenderedFaces.TWO,
  opacity: 1,
  transparent: false,
};
/** Beyond this the building is a few pixels, not worth drawing. */
const MAX_DISTANCE = 50_000;
/** Keeps terrain that touches the outer walls from flickering through them (m). */
const INTERIOR_MARGIN = 0.25;

export interface BimOverlay {
  /** Exact point of the model under a canvas position, in ECEF. Null where the globe hides the model. */
  pick: (point: ScreenPoint) => Cartesian3 | null;
  /** Selects the element under a canvas position; null clears the selection. */
  selectAt: (point: ScreenPoint) => Promise<BimElement | null>;
  clearSelection: () => Promise<void>;
  setVisible: (visible: boolean) => void;
  zoomTo: () => void;
  destroy: () => void;
}

/**
 * Draws a Fragments (IFC) model with Three.js, as part of the globe.
 *
 * The model is drawn in Cesium's `preRender`, with the camera of the frame that
 * follows, so model and globe never drift apart. The compositor then merges it
 * into that frame by depth: terrain, buildings and the truck can hide it.
 */
export async function createBimOverlay(
  widget: CesiumWidget,
  url: string,
  position: Omit<GeoPosition, "height">,
  signal: AbortSignal,
): Promise<BimOverlay> {
  const [response, [height = 0]] = await Promise.all([
    fetch(url, { signal }),
    sampleHeights(widget, [Cartographic.fromDegrees(position.longitude, position.latitude)]),
  ]);
  if (!response.ok) throw { statusCode: response.status };
  // A static host may answer a missing file with its HTML page.
  if (response.headers.get("content-type")?.includes("text/html")) throw new Error("Model file not found");
  const bytes = await response.arrayBuffer();
  signal.throwIfAborted();

  const { scene, canvas } = widget;
  const placement = createPlacement({ ...position, height });
  // Its canvas is never on the page: the compositor hands it to Cesium.
  const renderer = new THREE.WebGLRenderer({ alpha: true });
  const interior = new THREE.Box3();
  const compositor = new Compositor(widget, renderer, interior);

  const threeScene = new THREE.Scene();
  const sun = new THREE.DirectionalLight(0xffffff, 2);
  sun.position.set(-1, 2, 1.5);
  threeScene.add(new THREE.HemisphereLight(0xffffff, 0x8a8f98, 2), sun);
  const camera = new THREE.PerspectiveCamera();

  const fragments = new FragmentsModels(workerUrl);
  const stops: (() => void)[] = [];
  const destroy = () => {
    for (const stop of stops) stop();
    void fragments.dispose();
    compositor.destroy();
    renderer.dispose();
  };

  let model: FragmentsModel;
  try {
    model = await fragments.load(bytes, { modelId: "building", camera });
    signal.throwIfAborted();
  } catch (error) {
    destroy();
    throw error;
  }

  // Conversion moved the geometry near the origin; undo that sideways, so the IFC
  // project origin is on the anchor. The base of the model stands on the terrain.
  const box = model.box.clone();
  const projectOrigin = new THREE.Vector3().applyMatrix4(await model.getCoordinationMatrix());
  model.object.position.set(-projectOrigin.x, -box.min.y, -projectOrigin.z);
  threeScene.add(model.object);
  threeScene.updateMatrixWorld(true);
  box.translate(model.object.position);
  const bounds = box.getBoundingSphere(new THREE.Sphere());
  interior.copy(box).expandByScalar(INTERIOR_MARGIN);

  let isShown = true;
  let isVisible = false;
  const hasMoved = createMoveDetector();
  const draw = () => {
    if (hasMoved(widget.camera)) {
      syncCamera(camera, widget.camera, placement);
      fitDepthRange(camera, bounds);
    }
    isVisible = isShown && camera.position.length() <= MAX_DISTANCE;
    if (isVisible) compositor.draw(threeScene, camera);
    else compositor.hide();
  };
  stops.push(scene.preRender.addEventListener(draw));

  // The model streams detail for the current view; each batch needs a frame.
  const requestRender = () => scene.requestRender();
  model.onViewUpdated.add(requestRender);
  const refresh = () => void fragments.update(true).then(requestRender);
  const previousChange = widget.camera.percentageChanged;
  widget.camera.percentageChanged = 0.05;
  stops.push(
    widget.camera.changed.addEventListener(() => void fragments.update()),
    widget.camera.moveEnd.addEventListener(refresh),
    () => {
      widget.camera.percentageChanged = previousChange;
    },
  );
  draw();
  refresh();

  const picker = new DepthPicker();
  stops.push(() => picker.dispose());

  const clearSelection = async () => {
    await model.resetHighlight();
    refresh();
  };

  const pick = (point: ScreenPoint) => {
    if (!isVisible) return null;
    const { clientWidth: width, clientHeight: height } = canvas;
    const hit = picker.pick(renderer, threeScene, camera, { ...point, width, height });
    if (!hit) return null;
    const onModel = modelToWorld(placement, hit);
    const onGlobe = pickSurface(widget, point);
    const eye = widget.camera.positionWC;
    const isHidden =
      onGlobe &&
      !interior.containsPoint(worldToModel(placement, onGlobe)) &&
      Cartesian3.distance(eye, onGlobe) < Cartesian3.distance(eye, onModel);
    return isHidden ? null : onModel;
  };

  return {
    pick,
    selectAt: async ({ x, y }) => {
      const rect = canvas.getBoundingClientRect();
      const hit = pick({ x, y })
        ? await model.raycast({
            camera,
            mouse: new THREE.Vector2(x + rect.left, y + rect.top),
            dom: canvas,
          })
        : null;
      await model.resetHighlight();
      if (hit) await model.highlight([hit.localId], SELECTION_MATERIAL);
      refresh();
      if (!hit) return null;
      const [data] = await model.getItemsData([hit.localId], ELEMENT_DATA_CONFIG);
      return parseElement(hit.localId, data ?? {});
    },
    clearSelection,
    setVisible: (visible) => {
      isShown = visible;
      requestRender();
    },
    zoomTo: () =>
      zoomToSphere(widget, new BoundingSphere(modelToWorld(placement, bounds.center), bounds.radius)),
    destroy,
  };
}
