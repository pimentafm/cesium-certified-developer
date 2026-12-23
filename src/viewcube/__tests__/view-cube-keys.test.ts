import { describe, expect, it } from "vitest";
import { DEFAULT_VIEW, NamedView } from "../views";
import { FINE_ORBIT_STEP, ORBIT_STEP, viewCubeActionText, viewCubeKeyAction } from "../view-cube-keys";

describe("viewCubeKeyAction", () => {
  it("orbits with the arrow keys, in smaller steps with Shift", () => {
    expect(viewCubeKeyAction({ key: "ArrowLeft" })).toEqual({ kind: "orbit", azimuth: -ORBIT_STEP, polar: 0 });
    expect(viewCubeKeyAction({ key: "ArrowRight" })).toEqual({ kind: "orbit", azimuth: ORBIT_STEP, polar: 0 });
    expect(viewCubeKeyAction({ key: "ArrowUp" })).toEqual({ kind: "orbit", azimuth: 0, polar: -ORBIT_STEP });
    expect(viewCubeKeyAction({ key: "ArrowDown", shiftKey: true })).toEqual({ kind: "orbit", azimuth: 0, polar: FINE_ORBIT_STEP });
  });

  it("snaps to the named faces by letter, either case, and Home to the default view", () => {
    expect(viewCubeKeyAction({ key: "t" })).toEqual({ kind: "snap", view: NamedView.TOP });
    expect(viewCubeKeyAction({ key: "F" })).toEqual({ kind: "snap", view: NamedView.FRONT });
    expect(viewCubeKeyAction({ key: "b" })).toEqual({ kind: "snap", view: NamedView.BACK });
    expect(viewCubeKeyAction({ key: "l" })).toEqual({ kind: "snap", view: NamedView.LEFT });
    expect(viewCubeKeyAction({ key: "r" })).toEqual({ kind: "snap", view: NamedView.RIGHT });
    expect(viewCubeKeyAction({ key: "Home" })).toEqual({ kind: "snap", view: DEFAULT_VIEW });
    expect(viewCubeKeyAction({ key: "n" })).toEqual({ kind: "north" });
  });

  it("leaves other keys and browser shortcuts alone", () => {
    expect(viewCubeKeyAction({ key: "Tab" })).toBeNull();
    expect(viewCubeKeyAction({ key: "x" })).toBeNull();
    expect(viewCubeKeyAction({ key: "r", ctrlKey: true })).toBeNull();
    expect(viewCubeKeyAction({ key: "ArrowLeft", altKey: true })).toBeNull();
  });
});

describe("viewCubeActionText", () => {
  it("names the view reached and stays silent on orbit steps", () => {
    expect(viewCubeActionText({ kind: "snap", view: NamedView.TOP })).toBe("Top view");
    expect(viewCubeActionText({ kind: "snap", view: NamedView.FRONT_TOP_RIGHT })).toBe("Front top right view");
    expect(viewCubeActionText({ kind: "north" })).toBe("Facing north");
    expect(viewCubeActionText({ kind: "orbit", azimuth: ORBIT_STEP, polar: 0 })).toBe("");
  });
});
