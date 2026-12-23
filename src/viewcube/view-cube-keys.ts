import { DEFAULT_VIEW, NamedView } from "./views";

/** One orbit step: 15°, or 5° with Shift for fine moves. */
export const ORBIT_STEP = Math.PI / 12;
export const FINE_ORBIT_STEP = Math.PI / 36;

export type ViewCubeKeyAction =
  | { kind: "orbit"; azimuth: number; polar: number }
  | { kind: "snap"; view: NamedView }
  | { kind: "north" };

const SNAP_KEYS: Record<string, NamedView> = {
  t: NamedView.TOP,
  f: NamedView.FRONT,
  b: NamedView.BACK,
  l: NamedView.LEFT,
  r: NamedView.RIGHT,
};

/** What the keyboard can do on the ViewCube (WCAG 2.1.1: the cube is otherwise pointer-only). */
export const VIEW_CUBE_KEY_HINT =
  "Arrow keys orbit the camera (Shift for small steps). T top, F front, B back, L left, R right, Home default view, N face north.";

export const VIEW_CUBE_KEY_SHORTCUTS = "ArrowLeft ArrowRight ArrowUp ArrowDown T F B L R Home N";

/** Maps a key press to a camera action, or null when the key is not the cube's (so it keeps its default). */
export function viewCubeKeyAction(event: { key: string; shiftKey?: boolean; ctrlKey?: boolean; metaKey?: boolean; altKey?: boolean }): ViewCubeKeyAction | null {
  if (event.ctrlKey || event.metaKey || event.altKey) return null;
  const step = event.shiftKey ? FINE_ORBIT_STEP : ORBIT_STEP;
  switch (event.key) {
    case "ArrowLeft":
      return { kind: "orbit", azimuth: -step, polar: 0 };
    case "ArrowRight":
      return { kind: "orbit", azimuth: step, polar: 0 };
    case "ArrowUp":
      return { kind: "orbit", azimuth: 0, polar: -step };
    case "ArrowDown":
      return { kind: "orbit", azimuth: 0, polar: step };
    case "Home":
      return { kind: "snap", view: DEFAULT_VIEW };
  }
  const key = event.key.toLowerCase();
  if (key === "n") return { kind: "north" };
  const view = SNAP_KEYS[key];
  return view ? { kind: "snap", view } : null;
}

/** Spoken after a key action: the view reached, or nothing for an orbit step (the map itself shows it). */
export function viewCubeActionText(action: ViewCubeKeyAction): string {
  if (action.kind === "north") return "Facing north";
  if (action.kind === "orbit") return "";
  const words = action.view.split("-").join(" ");
  return `${words.charAt(0).toUpperCase()}${words.slice(1)} view`;
}
