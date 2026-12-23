# BIM Globe

Inspect BIM models in their real-world context, on a CesiumJS globe. Work in progress.

## Run

Needs Node.js 22.17 or later.

```bash
npm install
cp .env.example .env.local   # then add your Cesium ion token
npm run dev
```

Without a token the app still opens with the BIM model, on the low-resolution imagery bundled with CesiumJS and with no terrain or buildings.

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Development server |
| `npm run build` | Type check and production build in `dist/` |
| `npm run convert-ifc -- model.ifc` | Converts an IFC file to the model the app shows, placed at its `IfcSite` coordinates |
| `npm test` | Unit tests |
| `npm run lint` | ESLint |

## Features

- **BIM in context**: an IFC model at its real coordinates. Click an element to read its properties.
- **3D Tiles metadata**: color the surrounding OSM Buildings by use, height, or whether that height was mapped or estimated. Click a building to read its OpenStreetMap tags.
- **Measurement**: straight, horizontal (WGS84 geodesic) and height distances between points on the model, buildings or terrain.
- **Time-dynamic vehicle**: an animated glTF truck drives a loop of real streets on the Cesium clock. Play, scrub, change the speed or follow it with the camera.
- **Navigation**: orbit around the point under the cursor, zoom that stops at surfaces, and a ViewCube with a compass.

## Known limits

Most OSM buildings around the site have no height in OpenStreetMap, so their height is an estimate.

The BIM model is drawn on its own canvas over the globe, so terrain, buildings and the truck do not hide it when they are in front.

## Roadmap

- [x] Globe with Cesium World Terrain and Cesium OSM Buildings
- [x] Orbit camera and ViewCube
- [x] IFC model on the globe, with element selection
- [x] Metadata styling, building selection and measurement
- [x] Animated vehicle on a route
- [ ] Project narrative and architecture

## Credits

- Truck: [CesiumMilkTruck](https://github.com/KhronosGroup/glTF-Sample-Assets/tree/main/Models/CesiumMilkTruck), © 2017 Cesium, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The Cesium logo on it is a trademark of Cesium.
- Route (`src/vehicle/route.json`): © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), ODbL.

## License

The source code is under the [Apache License 2.0](LICENSE). The truck, the route and the building model have their own terms: see [NOTICE](NOTICE).
