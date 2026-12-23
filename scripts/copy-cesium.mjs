// Cesium loads its workers, textures and WASM by URL at runtime, so the bundler
// cannot see them. Copy them to public/, where CESIUM_BASE_URL points.
import { cp, rm } from "node:fs/promises";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const source = `${root}/node_modules/@cesium/engine/Build`;
const target = `${root}/public/cesium`;

await rm(target, { recursive: true, force: true });
for (const folder of ["Assets", "ThirdParty", "Widgets", "Workers"]) {
  await cp(`${source}/${folder}`, `${target}/${folder}`, { recursive: true });
}
