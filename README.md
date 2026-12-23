# Cesium BIM Inspector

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

## Known limits

The BIM model is drawn on its own canvas over the globe, so terrain and buildings in front of it do not hide it.

## Roadmap

- [x] Globe with Cesium World Terrain and Cesium OSM Buildings
- [x] Orbit camera and ViewCube
- [x] IFC model on the globe, with element selection
- [ ] Metadata styling and measurement
- [ ] Animated vehicle on a route
- [ ] Project narrative and architecture
