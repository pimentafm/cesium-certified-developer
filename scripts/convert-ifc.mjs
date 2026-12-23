// Converts an IFC file to Fragments, the compact format the app loads, so the
// browser does not have to parse IFC, and saves the position of its IfcSite. Owner history (author, dates) is dropped.
//
//   npm run convert-ifc -- path/to/model.ifc
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { IfcImporter } from "@thatopen/fragments";
import { IFCSITE, IfcAPI } from "web-ifc";

const input = process.argv[2];
if (!input) {
  console.error("Usage: npm run convert-ifc -- path/to/model.ifc");
  process.exit(1);
}

const root = fileURLToPath(new URL("..", import.meta.url));
const importer = new IfcImporter();
importer.wasm = { path: `${root}/node_modules/web-ifc/`, absolute: true };

const bytes = new Uint8Array(await readFile(input));
const fragments = await importer.process({ bytes });

/**
 * IFC stores angles as [degrees, minutes, seconds, millionths of a second]. All
 * parts should share one sign, but some exporters only sign the degrees.
 */
const toDegrees = ({ value }) => {
  const [d, m = 0, s = 0, us = 0] = value.map(Math.abs);
  const sign = value.some((part) => part < 0) ? -1 : 1;
  return sign * (d + m / 60 + (s + us / 1e6) / 3600);
};

async function readSitePosition() {
  const api = new IfcAPI();
  await api.Init();
  const model = api.OpenModel(bytes);
  const site = api.GetLine(model, api.GetLineIDsWithType(model, IFCSITE).get(0));
  api.CloseModel(model);
  if (!site.RefLatitude || !site.RefLongitude) throw new Error("The IFC site has no latitude and longitude");
  return { latitude: toDegrees(site.RefLatitude), longitude: toDegrees(site.RefLongitude) };
}
const position = await readSitePosition();

await mkdir(`${root}/public/models`, { recursive: true });
await writeFile(`${root}/public/models/building.frag`, fragments);
await writeFile(`${root}/src/building-position.json`, `${JSON.stringify(position, null, 2)}\n`);
const megabytes = (n) => `${(n / 1e6).toFixed(1)} MB`;
console.log(`public/models/building.frag: ${megabytes(bytes.length)} IFC -> ${megabytes(fragments.length)}`);
