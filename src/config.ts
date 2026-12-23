import ifcSite from "./building-position.json";

/** Undefined when unset: the app then runs on the data bundled with Cesium. */
export const ION_TOKEN = import.meta.env.VITE_CESIUM_ION_TOKEN?.trim() || undefined;

/**
 * Moves the model off its `IfcSite`, which lies over a road and a lake, to the
 * open lot about 60 m to the south-west. Set to null to use the position in the IFC file.
 */
const MOVED_TO: typeof ifcSite | null = { latitude: -19.860332, longitude: -43.98172 };

/** The BIM model. Its project origin sits at this latitude and longitude. */
export const BUILDING = {
  url: `${import.meta.env.BASE_URL}models/building.frag`,
  ...(MOVED_TO ?? ifcSite),
  heading: 0,
};

export const TRUCK_URL = `${import.meta.env.BASE_URL}models/truck.glb`;

/** Mid-morning at the site. The sun lights the buildings, so the real time would open the app at night. */
export const SCENE_TIME = "2026-06-21T13:00:00Z";

/** Kept apart from every building theme color. */
export const SELECTION_COLOR = "#ff2fd6";

/** Measures through space and along the terrain, on the map and in the results. */
export const MEASURE_COLOR = "#ffd84d";
export const TERRAIN_MEASURE_COLOR = "#4de1ff";

/** Opening view, looking at the building. */
export const HOME_VIEW = { headingDegrees: 320, pitchDegrees: -25, range: 260, targetHeight: 800 };
