# BIM Globe: project narrative

![The BIM model on the globe, with the truck on its route](images/overview.jpg)

## Goal

A BIM model answers questions about a building: what is this wall made of, which floor is it on. It says nothing about what surrounds that building. A globe is the opposite: it has the terrain, the streets and the neighbors, but the building is only a box.

BIM Globe puts the two together in a browser. An IFC model stands on Cesium World Terrain, among Cesium OSM Buildings. One set of tools works on all of it: the same click selects a slab or a neighboring stadium, and the same ruler measures from a door to the building across the street.

It is a small, public demo. It grew out of my work on a larger, private platform for inspecting infrastructure, and it reuses my camera navigation and ViewCube from there.

## What it does

| | |
|---|---|
| ![A selected wall and its properties](images/bim-element.jpg) | **BIM element data.** Click an element to read its IFC class, storey and property sets. |
| ![Buildings colored by use](images/theme-use.jpg) | **Metadata styling.** Color the city by use, height or height source, with a legend. Click a building to read its OpenStreetMap tags. |
| ![Mapped and estimated heights](images/theme-height-source.jpg) | **Data quality.** This theme separates heights that somebody mapped from heights that were estimated. |
| ![A measurement from the BIM model to a neighbor](images/measure.jpg) | **Geospatial measurement.** Distances along several points on the model, buildings and terrain, and areas, both on the ellipsoid and along the terrain. |
| ![The camera following the truck](images/vehicle.jpg) | **Time-dynamic data.** An animated truck drives a loop of real streets. Play, scrub, change the speed or follow it. |

## How it was built

1. **Globe.** World Terrain, imagery and OSM Buildings from Cesium ion. Each layer loads and fails on its own, and its state is always visible.
2. **Camera.** Orbit around the point under the cursor, zoom that stops at surfaces, and a ViewCube with a compass.
3. **BIM model.** A script converts IFC to a compact format and reads the position of the site. Three.js draws the model in step with Cesium's camera, and Cesium merges it into the scene by depth.
4. **Metadata and measurement.** 3D Tiles styles, building selection and the ruler.
5. **Vehicle.** A glTF model moved by the Cesium clock along streets taken from OpenStreetMap.

## Problems solved along the way

**Precision at the scale of the Earth.** Earth-centered coordinates are millions of meters long, and a GPU's 32-bit numbers resolve only about half a meter at that size, so a model drawn there would shake. Instead, the camera is moved into the model's own space with 64-bit math, and only small numbers reach the GPU. A test checks that points land within 0.01 pixels of where Cesium puts them, from 20 m to 5 km away.

**Two renderers, one depth.** Cesium and Three.js have separate WebGL contexts, which cannot share a depth buffer, so at first the model covered everything in front of it. Now each frame of the model crosses over as a canvas that holds both its color and its depth. A post-process stage compares that depth with Cesium's, and terrain, buildings and the truck hide the model as they should.

**The camera had to know about a model Cesium cannot see.** The BIM model is not in Cesium's scene, so `scene.pickPosition` goes straight through it. A picker draws the depth of the single pixel under the cursor and converts it to a position on the globe. Orbit, zoom, the ViewCube and the ruler all share it.

**Selection had to survive streaming.** A color set on a picked 3D Tiles feature belongs to a loaded tile, and is lost when the tile is unloaded. Here the selected building is the first condition of the style, so Cesium applies it again whenever its tile returns.

**The data was less certain than it looked.** A height theme alone would show a city that is almost all 3 m tall. The metadata explains it: most buildings around the site have no height in OpenStreetMap, and 3 m is an estimate. Rather than hide that, the app has a theme for it.

**More colors made a worse map.** On a map any two categories can be neighbors, and past three hues some pairs become hard to tell apart for color-blind readers. The use theme has three groups and a gray. The exact tag is one click away.

**A truck that turns smoothly.** `VelocityOrientationProperty` follows a direction that is constant between two samples, so the truck would snap at each one. The heading is computed from the points around each sample and interpolated instead, and street corners are rounded into curves.

**The follow camera had to share.** `trackedEntity` locks the camera into the vehicle's frame, where the orbit and the ViewCube do not work. The camera is moved by the same step as the truck on each frame, so every other control keeps working.

## Result

All of the above runs in the browser with no backend. The globe draws on request instead of at a fixed 60 frames per second. The math behind the camera, placement, styles, measurement and route is covered by unit tests. The app was also run with a refused token, without access to ion, and with each model file missing: every time it kept working and said what was wrong.

[ARCHITECTURE.md](ARCHITECTURE.md) explains how it works.

## Known limits

- The ground under the building is not level. Terrain inside the building's bounding box does not hide it, so it looks set into the slope.
- The coordinates in the building's `IfcSite` place it over a road and a lake. The demo moves it about 60 m, to an open lot.
- Most heights of the surrounding buildings are estimates.

## Next steps

- Tile the BIM model as 3D Tiles with Cesium ion, and compare it with the current approach in loading time, styling and picking.
- Style BIM elements by their properties, with the same themes and legend as the city.
- Replace the simulated truck with live positions.
