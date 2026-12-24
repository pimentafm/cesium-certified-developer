# BIM Globe

Inspect BIM models in their real-world context, on a CesiumJS globe.

![The BIM model on the globe, with a truck on its route](docs/images/overview.jpg)

**[Open the live demo](https://pimentafm.github.io/cesium-certified-developer/)**

- [Project narrative](docs/NARRATIVE.md): why it exists, what was hard, what comes next
- [Architecture](docs/ARCHITECTURE.md): how it works, with diagrams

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
| `npm run convert-ifc -- model.ifc` | Converts an IFC file to the model the app shows, and saves its `IfcSite` coordinates. Set `MOVED_TO` in `src/config.ts` to `null` to place it there |
| `npm test` | Unit tests |
| `npm run lint` | ESLint |

## Features

- **BIM in context**: an IFC model on real terrain, among its neighbors. Click an element to read its properties.
- **3D Tiles metadata**: color the surrounding OSM Buildings by use, height, or whether that height was mapped or estimated. Click a building to read its OpenStreetMap tags.
- **Measurement**: the distance along any number of points on the model, buildings or terrain, with a running total, and the area inside them. Both are given on the WGS84 ellipsoid and along the terrain.
- **Time-dynamic vehicle**: an animated glTF truck drives a loop of real streets on the Cesium clock. Play, scrub, change the speed or follow it with the camera.
- **Layers**: turn the imagery, terrain, OSM Buildings, BIM model and truck on or off. Turning the terrain off hides the ground, which shows what is below it. The BIM model and the truck also have a button that takes the camera to them.
- **Navigation**: orbit around the point under the cursor, zoom that stops at surfaces, zoom buttons, and a ViewCube with a compass. The footer shows the longitude, latitude and altitude under the cursor.

## Known limits

Most OSM buildings around the site have no height in OpenStreetMap, so their height is an estimate.

The ground under the building is not level. Terrain inside the building's bounding box does not hide it, so it looks set into the slope.

## Credits

- Truck: [CesiumMilkTruck](https://github.com/KhronosGroup/glTF-Sample-Assets/tree/main/Models/CesiumMilkTruck), © 2017 Cesium, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The Cesium logo on it is a trademark of Cesium.
- Route (`src/vehicle/route.json`): © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), ODbL.

## License

The source code is under the [Apache License 2.0](LICENSE). The truck, the route and the building model have their own terms: see [NOTICE](NOTICE).
