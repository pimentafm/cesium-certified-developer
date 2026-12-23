import { Cartesian3, Color, HeadingPitchRange, JulianDate, Math as CesiumMath, Matrix4 } from "@cesium/core";
import {
  buildModuleUrl,
  type Cesium3DTileset,
  CesiumWidget,
  createOsmBuildingsAsync,
  EllipsoidTerrainProvider,
  ImageryLayer,
  Ion,
  Terrain,
  TileMapServiceImageryProvider,
} from "@cesium/engine";
import { BUILDING, HOME_VIEW, SCENE_TIME } from "../config";
import { describeError, type LayerId, type LayerStatus } from "./layer-status";

interface GlobeOptions {
  container: HTMLElement;
  ionToken: string | undefined;
  onLayerStatus: (layer: LayerId, status: LayerStatus) => void;
  /** The OSM Buildings tileset is on the globe. */
  onBuildings: (tileset: Cesium3DTileset) => void;
  /** Rendering stopped and will not resume. */
  onRenderError: (message: string) => void;
}

/** Low-resolution imagery shipped with Cesium; needs no ion account. */
function bundledImagery(): ImageryLayer {
  return ImageryLayer.fromProviderAsync(
    TileMapServiceImageryProvider.fromUrl(buildModuleUrl("Assets/Textures/NaturalEarthII")),
  );
}

/** `height` is that of the ground at the site: 0 when the globe is a smooth ellipsoid. */
function lookAtSite({ camera }: CesiumWidget, height: number): void {
  camera.lookAt(
    Cartesian3.fromDegrees(BUILDING.longitude, BUILDING.latitude, height),
    new HeadingPitchRange(
      CesiumMath.toRadians(HOME_VIEW.headingDegrees),
      CesiumMath.toRadians(HOME_VIEW.pitchDegrees),
      HOME_VIEW.range,
    ),
  );
  camera.lookAtTransform(Matrix4.IDENTITY); // hand the camera back to the globe
}

/**
 * Creates the globe and starts loading its layers. Each layer fails on its own:
 * the globe falls back to bundled imagery and a smooth ellipsoid. Throws if WebGL is not available.
 *
 * Uses CesiumWidget rather than Viewer: the app brings its own UI, so the
 * widgets package would only add weight.
 */
export function createGlobe({
  container,
  ionToken,
  onLayerStatus,
  onBuildings,
  onRenderError,
}: GlobeOptions): CesiumWidget {
  if (ionToken) Ion.defaultAccessToken = ionToken;

  const widget = new CesiumWidget(container, {
    baseLayer: false,
    // Draw only when something changes, instead of 60 fps while idle. Changes
    // that Cesium cannot detect must call scene.requestRender().
    requestRenderMode: true,
    maximumRenderTimeChange: Infinity,
    showRenderLoopErrors: false,
  });
  const { scene } = widget;
  widget.clock.currentTime = JulianDate.fromIso8601(SCENE_TIME);
  widget.clock.shouldAnimate = false; // the vehicle controls start it
  scene.globe.baseColor = Color.fromCssColorString("#6b7078"); // seen while the imagery is off or loading
  scene.globe.depthTestAgainstTerrain = true;
  scene.renderError.addEventListener((_scene: unknown, error: unknown) => onRenderError(describeError(error)));

  // Callbacks can arrive after the widget is destroyed (React unmount).
  const report = (layer: LayerId, status: LayerStatus) => {
    if (widget.isDestroyed()) return;
    onLayerStatus(layer, status);
    scene.requestRender();
  };
  const reportError = (layer: LayerId) => (error: unknown) => {
    console.error(`Layer "${layer}" failed to load`, error);
    report(layer, { state: "error", message: describeError(error) });
  };

  const imagery = ionToken ? ImageryLayer.fromWorldImagery({}) : bundledImagery();
  imagery.readyEvent.addEventListener(() => report("imagery", { state: "ready" }));
  imagery.errorEvent.addEventListener((error: unknown) => {
    reportError("imagery")(error);
    if (ionToken && !widget.isDestroyed()) scene.imageryLayers.add(bundledImagery());
  });
  scene.imageryLayers.add(imagery);

  if (ionToken) {
    const terrain = Terrain.fromWorldTerrain({ requestVertexNormals: true });
    terrain.readyEvent.addEventListener(() => report("terrain", { state: "ready" }));
    terrain.errorEvent.addEventListener((error: unknown) => {
      reportError("terrain")(error);
      // The globe is not drawn at all until it has a terrain provider.
      if (widget.isDestroyed()) return;
      scene.terrainProvider = new EllipsoidTerrainProvider();
      lookAtSite(widget, 0);
    });
    scene.setTerrain(terrain);

    createOsmBuildingsAsync().then((tileset) => {
      if (widget.isDestroyed()) {
        tileset.destroy();
        return;
      }
      scene.primitives.add(tileset);
      onBuildings(tileset);
      report("buildings", { state: "ready" });
    }, reportError("buildings"));
  }

  lookAtSite(widget, ionToken ? HOME_VIEW.targetHeight : 0);

  return widget;
}
