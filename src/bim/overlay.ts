import { type Cartesian3, Cartographic } from "@cesium/core";
import { type CesiumWidget, sampleTerrainMostDetailed } from "@cesium/engine";
import { type FragmentsModel, FragmentsModels, RenderedFaces } from "@thatopen/fragments";
import workerUrl from "@thatopen/fragments/worker?url";
import * as THREE from "three";
import type { ScreenPoint } from "../camera/focus";
import { SELECTION_COLOR } from "../config";
import { DepthPicker } from "./depth-picker";
import { type BimElement, ELEMENT_DATA_CONFIG, parseElement } from "./element";
import { createPlacement, fitDepthRange, type GeoPosition, modelToWorld, syncCamera } from "./placement";

const SELECTION_MATERIAL = {
  color: new THREE.Color(SELECTION_COLOR),
  renderedFaces: RenderedFaces.TWO,
  opacity: 1,
  transparent: false,
};
/** Beyond this the building is a few pixels, and could be behind the globe. */
const MAX_DISTANCE = 50_000;

export interface BimOverlay {
  /** Exact point of the model under a canvas position, in ECEF. */
  pick: (point: ScreenPoint) => Cartesian3 | null;
  /** Selects the element under a canvas position; null clears the selection. */
  selectAt: (point: ScreenPoint) => Promise<BimElement | null>;
  clearSelection: () => Promise<void>;
  destroy: () => void;
}

/** Terrain height, or 0 (the ellipsoid) when there is no terrain to sample. */
async function sampleGroundHeight(widget: CesiumWidget, longitude: number, latitude: number): Promise<number> {
  const { globe } = widget.scene;
  if (!globe.terrainProvider) {
    await new Promise<void>((resolve) => {
      const stop = globe.terrainProviderChanged.addEventListener(() => {
        stop();
        resolve();
      });
    });
  }
  if (!globe.terrainProvider.availability) return 0;
  const [sample] = await sampleTerrainMostDetailed(globe.terrainProvider, [
    Cartographic.fromDegrees(longitude, latitude),
  ]);
  return sample?.height ?? 0;
}

/**
 * Draws a Fragments (IFC) model with Three.js on a canvas over the globe.
 *
 * The overlay is drawn inside Cesium's `postRender`, with the camera of that
 * same frame, so model and globe never drift apart. It has its own depth
 * buffer: terrain and buildings in front of the model do not hide it.
 */
export async function createBimOverlay(
  widget: CesiumWidget,
  url: string,
  position: Omit<GeoPosition, "height">,
  signal: AbortSignal,
): Promise<BimOverlay> {
  const [response, height] = await Promise.all([
    fetch(url, { signal }),
    sampleGroundHeight(widget, position.longitude, position.latitude),
  ]);
  if (!response.ok) throw { statusCode: response.status };
  // A static host may answer a missing file with its HTML page.
  if (response.headers.get("content-type")?.includes("text/html")) throw new Error("Model file not found");
  const bytes = await response.arrayBuffer();
  signal.throwIfAborted();

  const { scene, canvas } = widget;
  const placement = createPlacement({ ...position, height });
  const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.domElement.className = "bim-overlay";
  renderer.domElement.setAttribute("aria-hidden", "true");
  canvas.after(renderer.domElement);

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
    renderer.dispose();
    renderer.domElement.remove();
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
  const bounds = box.translate(model.object.position).getBoundingSphere(new THREE.Sphere());

  const draw = () => {
    const { clientWidth: width, clientHeight: height } = canvas;
    const size = renderer.getSize(new THREE.Vector2());
    if (size.x !== width || size.y !== height) renderer.setSize(width, height, false);
    syncCamera(camera, widget.camera, placement);
    fitDepthRange(camera, bounds);
    renderer.domElement.hidden = camera.position.length() > MAX_DISTANCE;
    if (!renderer.domElement.hidden) renderer.render(threeScene, camera);
  };
  stops.push(scene.postRender.addEventListener(draw));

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

  return {
    pick: (point) => {
      if (renderer.domElement.hidden) return null;
      const { clientWidth: width, clientHeight: height } = canvas;
      const hit = picker.pick(renderer, threeScene, camera, { ...point, width, height });
      return hit && modelToWorld(placement, hit);
    },
    selectAt: async ({ x, y }) => {
      const rect = canvas.getBoundingClientRect();
      const hit = renderer.domElement.hidden
        ? null
        : await model.raycast({
            camera,
            mouse: new THREE.Vector2(x + rect.left, y + rect.top),
            dom: renderer.domElement,
          });
      await model.resetHighlight();
      if (hit) await model.highlight([hit.localId], SELECTION_MATERIAL);
      refresh();
      if (!hit) return null;
      const [data] = await model.getItemsData([hit.localId], ELEMENT_DATA_CONFIG);
      return parseElement(hit.localId, data ?? {});
    },
    clearSelection,
    destroy,
  };
}
