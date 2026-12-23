import position from "./building-position.json";

/** Undefined when unset: the app then runs on the data bundled with Cesium. */
export const ION_TOKEN = import.meta.env.VITE_CESIUM_ION_TOKEN?.trim() || undefined;

/** The BIM model. Its project origin sits at the latitude and longitude of the IfcSite. */
export const BUILDING = {
  url: `${import.meta.env.BASE_URL}models/building.frag`,
  ...position,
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
