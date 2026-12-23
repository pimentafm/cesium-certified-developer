# Architecture

BIM Globe is a static web app: React for the panels, CesiumJS for the globe, and Three.js for the BIM model. It has no backend.

```mermaid
flowchart LR
  subgraph build["Before running"]
    ifc["IFC file"] --> script["convert-ifc.mjs"]
    script --> frag["building.frag"]
    script --> pos["building-position.json"]
  end

  subgraph ion["Cesium ion"]
    terrain["World Terrain"]
    imagery["World Imagery"]
    osm["OSM Buildings (3D Tiles)"]
  end

  subgraph browser["Browser"]
    cesium["CesiumWidget: globe, buildings, truck"]
    three["Three.js: BIM model"]
    ui["React panels"]
  end

  ion --> cesium
  frag --> three
  pos --> three
  cesium -- "camera, every frame" --> three
  three -- "color and depth, every frame" --> cesium
  cesium <--> ui
  three <--> ui
```

## Code map

| Folder | Responsibility |
|---|---|
| `src/cesium` | Creates the globe and its layers, layer state and visibility, terrain heights |
| `src/camera` | Orbit, zoom and picking on top of Cesium's controller |
| `src/viewcube` | Navigation cube; reaches the camera only through the `CameraController` interface |
| `src/bim` | BIM model, its position on the globe, merging by depth, picking and element data |
| `src/osm` | 3D Tiles themes and building metadata |
| `src/measure` | Distance and area math, coordinate formatting |
| `src/vehicle` | Route geometry and the time-dynamic truck |
| `src/components` | React panels, and the hooks that connect them to the modules above |

The math is kept in functions without a live globe, which is what makes it testable. React holds what the user chose. Anything that changes every frame (the ruler, the timeline, the camera) is updated outside React.

## One frame

```mermaid
sequenceDiagram
  participant Clock as Cesium clock
  participant Scene as Cesium scene
  participant Truck
  participant BIM as BIM model
  participant Page as Ruler and timeline

  Clock->>Scene: render(time)
  Scene->>Truck: preUpdate
  Truck->>Truck: position from the sampled properties
  Truck->>Scene: move the camera by the same step, if following
  Scene->>BIM: preRender
  BIM->>BIM: copy the camera, then draw
  BIM->>Scene: color and depth, in one texture
  Scene->>Scene: draw terrain, 3D Tiles and truck
  Scene->>Scene: post-process: merge the model by depth
  Scene->>Page: postRender
```

The model is drawn in `preRender`, when the camera of that frame is final. Drawing it in its own loop would leave it one frame behind while the camera moves.

**Rendering on demand.** The globe uses `requestRenderMode` with `maximumRenderTimeChange: Infinity`, so an idle page draws nothing. Changes that Cesium cannot detect call `scene.requestRender()`. While the truck plays, `maximumRenderTimeChange` is 0 and Cesium draws as time passes.

## BIM on the globe

**Placement** (`src/bim/placement.ts`). The conversion script reads latitude and longitude from the `IfcSite`. In this file they lie over a road and a lake, so `MOVED_TO` in `src/config.ts` replaces them with an open lot about 60 m away. The ground height comes from `sampleTerrainMostDetailed`. Together with a heading they give an origin and three axes in Earth-centered coordinates.

**Precision.** The model is never moved to the globe. The camera is moved to the model:

```ts
toModel(Cartesian3.subtract(source.positionWC, placement.origin, scratch), target.position);
```

The subtraction runs on 64-bit numbers. What reaches the GPU is a few hundred meters rather than millions. This is the idea behind Cesium's own relative-to-center rendering.

**Depth range.** The model's near and far planes are fitted to the building. Cesium's own range spans the globe, too much for a single depth buffer.

**Occlusion** (`src/bim/compositor.ts`). Two WebGL contexts cannot share a depth buffer, but a canvas can be uploaded from one to the other. The model is drawn to a canvas of double height: color in the upper half, depth packed into 24 bits in the lower one. A Cesium `PostProcessStage` turns both depths into meters from the camera and keeps the nearer pixel.

The terrain varies by almost 3 m under the building and would rise through its floor. Points inside the building's bounding box therefore do not hide the model.

The upload uses Cesium's `Texture`, which is exported but not part of the documented API: a canvas passed directly as a uniform is applied one frame late. An upgrade of Cesium should check this file first.

**Picking** (`src/bim/depth-picker.ts`). The geometry is freed from memory once it is on the GPU, so it cannot be raycast there. The picker narrows the camera to one pixel, draws its depth into a 1×1 floating-point target and reads it back. The result is synchronous, which a camera gesture needs.

## One picker for everything

```mermaid
flowchart LR
  tools["Orbit, zoom, ViewCube, ruler, footer"] --> pick["pick(widget, point)"]
  pick --> bim{"BIM model visible there?"}
  bim -- yes --> a["Depth picker"]
  bim -- no --> tiles{"Tile, model or terrain?"}
  tiles -- yes --> b["scene.pickPosition"]
  tiles -- no --> c["globe.pick, or null for sky"]
```

Every tool receives this function as a parameter. None of them knows that there are two renderers.

## Camera

Cesium's `ScreenSpaceCameraController` still handles panning. `src/camera/navigation.ts` replaces two gestures:

- **Orbit** turns the heading about the vertical of the pivot and the pitch about the camera's own right axis. The horizon stays level even when the pivot is far from the center of the screen. A move that would end under the terrain only turns.
- **Wheel zoom** covers a fraction of the distance to the surface under the cursor, and stops before it. The zoom buttons do the same at the center of the screen.

The ViewCube expresses the camera in the local East-North-Up frame, so it shows the view relative to the local horizon and north, wherever on Earth the camera is. It also works from the keyboard and announces the result to screen readers.

## 3D Tiles metadata

Each theme in `src/osm/building-style.ts` is a list of rules: label, color and condition. The same list makes the `Cesium3DTileStyle` and the legend, so they cannot disagree.

```ts
{ label: "30 to 60 m", color: "#2370cd", when: "${feature['cesium#estimatedHeight']} >= 30" }
```

The selected building is one more condition, placed first. It matches the type and the id, because OpenStreetMap ids are only unique within a type. The tests run these conditions through Cesium's own style engine.

## Time-dynamic truck

```mermaid
flowchart LR
  route["Street corners (OpenStreetMap)"] --> round["Round the corners"]
  round --> even["One point per meter"]
  even --> heights["Sample terrain heights"]
  heights --> smooth["Smooth them"]
  smooth --> props["SampledPositionProperty and SampledProperty(Quaternion)"]
  props --> model["Model.modelMatrix"]
```

The motion is an `Entity` with sampled properties, so play, pause, speed, scrubbing and looping are all the Cesium clock. The truck itself is a `Model` primitive because entities do not expose the speed of an animation, and the wheels have to turn at the speed of the road.

## Measurement

The distance tool adds up the legs between any number of points: straight, and as geodesics on the WGS84 ellipsoid (`EllipsoidGeodesic`). The height difference is between the first point and the last. The area tool projects the points on the ellipsoid and adds up the ring on the sphere of equal area (authalic latitude), so height and slope do not count.

Both are also measured along the terrain, sampled at its most detailed level (`sampleTerrainMostDetailed`). A path is sampled every 2 m, or at 256 steps when it is longer than that allows. For an area, the slope is sampled on a grid of up to 24 × 24 cells, and the horizontal area is multiplied by the mean stretch of the cells inside. This is the bare ground: a point on a roof counts as the ground below it. Large shapes are sampled coarsely, so small relief is lost in them.

The shape is SVG placed with `SceneTransforms.worldToWindowCoordinates`: it stays visible where it runs through a building or the BIM model. A second shape, in another color, is draped over the terrain by Cesium (`ClassificationType.TERRAIN`) and shows what the terrain values measure.

## Layout

The icon rail and the footer sit beside the map. The sidebar panel slides over it, because resizing the globe would redraw it on every frame of the animation. The map buttons, the Cesium ion logo and the data credits move aside with the panel, so they stay visible. Every sidebar panel stays mounted while hidden, so its settings survive a tab change. On phones the open panel covers the map, and it starts closed.

The footer reads the surface under the cursor at most every 80 ms, and not during a drag: each reading waits for the GPU.

## When something fails

| Failure | What the user gets |
|---|---|
| No ion token | Bundled imagery, a smooth globe, the BIM model and the truck, and a note on how to add a token |
| Token refused, or ion out of reach | The same, with the reason next to each layer |
| BIM model or truck missing | Everything else, with the reason next to the layer |
| WebGL missing, or rendering stops | A message with a reload button |

Loading is cancelled when the page is left, and results that arrive late are discarded.

## Security

The ion token is part of the browser bundle, as in any static CesiumJS app. It should have only the `assets:read` scope, be limited to the demo's assets, and be restricted to its URLs. It is read from an environment file that is not in the repository.

## Tests

`npm test` runs the unit tests: camera math, pixel alignment between both renderers, styles, measurement, route and ViewCube. Rendering and failures were checked by hand and with scripts in a real browser; those scripts are not part of the repository.
