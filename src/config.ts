import position from "./building-position.json";

/** Undefined when unset: the app then runs on the data bundled with Cesium. */
export const ION_TOKEN = import.meta.env.VITE_CESIUM_ION_TOKEN?.trim() || undefined;

/** The BIM model. Its project origin sits at the latitude and longitude of the IfcSite. */
export const BUILDING = {
  url: `${import.meta.env.BASE_URL}models/building.frag`,
  ...position,
  heading: 0,
};

/** Kept apart from every building theme color. */
export const SELECTION_COLOR = "#ff2fd6";

/** Opening view, looking at the building. */
export const HOME_VIEW = { headingDegrees: 320, pitchDegrees: -25, range: 260, targetHeight: 800 };
