// Cesium loads its workers, textures and WASM by URL at runtime, so the bundler
// cannot see them. Copy them to public/, where CESIUM_BASE_URL points.
import { cp, readFile, rm, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const engine = `${root}/node_modules/@cesium/engine`;
const target = `${root}/public/cesium`;
const stamp = `${target}/.version`;

// Replacing the files under a running dev server makes it stop serving them, so
// a build must leave an up-to-date copy alone.
const { version } = JSON.parse(await readFile(`${engine}/package.json`, "utf8"));
const copied = await readFile(stamp, "utf8").catch(() => null);

if (copied !== version) {
  await rm(target, { recursive: true, force: true });
  for (const folder of ["Assets", "ThirdParty", "Widgets", "Workers"]) {
    await cp(`${engine}/Build/${folder}`, `${target}/${folder}`, { recursive: true });
  }
  await writeFile(stamp, version);
}
