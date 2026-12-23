import { describe, it, expect, vi } from "vitest";
import * as THREE from "three";
import { ViewCubeInteraction } from "../interaction";
import { NamedView } from "../views";
import type { CameraController } from "../camera-controller";

function fakeController(): CameraController {
  return {
    getOrientation: (out = new THREE.Quaternion()) => out,
    orbit: vi.fn(),
    snapTo: vi.fn(async () => {}),
    isOrthographic: () => false,
    dispose: vi.fn(),
  };
}

function fakeRenderer() {
  return {
    pointerMove: vi.fn(),
    pointerSelect: vi.fn((): NamedView | null => NamedView.FRONT),
  };
}

const at = (x: number, y: number) => new THREE.Vector2(x, y);

describe("ViewCubeInteraction", () => {
  it("drag: pointerMove past threshold orbits and suppresses hover", () => {
    const controller = fakeController();
    const renderer = fakeRenderer();
    const it_ = new ViewCubeInteraction({
      controller,
      renderer,
      orbitSpeed: 1,
      threshold: 0.05,
    });

    it_.pointerDown(at(0, 0));
    it_.pointerMove(at(0.5, 0));

    expect(controller.orbit).toHaveBeenCalledTimes(1);
    expect(renderer.pointerMove).not.toHaveBeenCalled(); // hover suppressed while dragging
  });

  it("drag end does not trigger snapTo", () => {
    const controller = fakeController();
    const it_ = new ViewCubeInteraction({
      controller,
      renderer: fakeRenderer(),
      threshold: 0.05,
    });
    it_.pointerDown(at(0, 0));
    it_.pointerMove(at(0.5, 0));
    it_.pointerUp(at(0.5, 0));
    expect(controller.snapTo).not.toHaveBeenCalled();
  });

  it("click: press + release without drag snaps to the picked view", () => {
    const controller = fakeController();
    const renderer = fakeRenderer();
    renderer.pointerSelect.mockReturnValue(NamedView.TOP);
    const it_ = new ViewCubeInteraction({
      controller,
      renderer,
      threshold: 0.05,
    });

    it_.pointerDown(at(0, 0));
    it_.pointerUp(at(0.01, 0));

    expect(controller.snapTo).toHaveBeenCalledWith(NamedView.TOP);
    expect(controller.orbit).not.toHaveBeenCalled();
  });

  it("click on empty space (no region) does not snap", () => {
    const controller = fakeController();
    const renderer = fakeRenderer();
    renderer.pointerSelect.mockReturnValue(null);
    const it_ = new ViewCubeInteraction({
      controller,
      renderer,
      threshold: 0.05,
    });
    it_.pointerDown(at(0, 0));
    it_.pointerUp(at(0, 0));
    expect(controller.snapTo).not.toHaveBeenCalled();
  });

  it("hover: pointerMove with no active gesture delegates to the renderer", () => {
    const renderer = fakeRenderer();
    const it_ = new ViewCubeInteraction({
      controller: fakeController(),
      renderer,
    });
    it_.pointerMove(at(0.2, 0.2));
    expect(renderer.pointerMove).toHaveBeenCalledTimes(1);
  });

  it("drag that starts on the compass ring changes azimuth only", () => {
    const controller = fakeController();
    const renderer = { ...fakeRenderer(), hitsRing: vi.fn(() => true) };
    const it_ = new ViewCubeInteraction({ controller, renderer, orbitSpeed: 1, threshold: 0.05 });

    it_.pointerDown(at(0, 0));
    it_.pointerMove(at(0.3, 0.4));

    expect(controller.orbit).toHaveBeenCalledWith(expect.closeTo(-0.3), 0);
  });

  it("drag that starts on the cube orbits both axes", () => {
    const controller = fakeController();
    const renderer = { ...fakeRenderer(), hitsRing: vi.fn(() => false) };
    const it_ = new ViewCubeInteraction({ controller, renderer, orbitSpeed: 1, threshold: 0.05 });

    it_.pointerDown(at(0, 0));
    it_.pointerMove(at(0.3, 0.4));

    expect(controller.orbit).toHaveBeenCalledWith(expect.closeTo(-0.3), expect.closeTo(0.4));
  });

  describe("double click on the compass ring", () => {
    function setup(hitsRing = true) {
      const controller = { ...fakeController(), faceNorth: vi.fn(async () => {}) };
      const renderer = { ...fakeRenderer(), hitsRing: vi.fn(() => hitsRing) };
      let t = 0;
      const it_ = new ViewCubeInteraction({
        controller,
        renderer,
        threshold: 0.05,
        doubleClickMs: 300,
        now: () => t,
      });
      const click = (at_ms: number) => {
        t = at_ms;
        it_.pointerDown(at(0.9, -0.5));
        it_.pointerUp(at(0.9, -0.5));
      };
      return { controller, renderer, it_, click };
    }

    it("turns the camera to north and never snaps to a cube view", () => {
      const { controller, renderer, click } = setup();
      click(0);
      expect(controller.faceNorth).not.toHaveBeenCalled();
      click(200);
      expect(controller.faceNorth).toHaveBeenCalledTimes(1);
      expect(controller.snapTo).not.toHaveBeenCalled();
      expect(renderer.pointerSelect).not.toHaveBeenCalled();
    });

    it("ignores two ring clicks further apart than the window", () => {
      const { controller, click } = setup();
      click(0);
      click(400);
      expect(controller.faceNorth).not.toHaveBeenCalled();
      click(600); // pairs with the 400 ms click
      expect(controller.faceNorth).toHaveBeenCalledTimes(1);
    });

    it("a triple click fires once (the pair is consumed)", () => {
      const { controller, click } = setup();
      click(0);
      click(100);
      click(200);
      expect(controller.faceNorth).toHaveBeenCalledTimes(1);
    });

    it("a ring drag between clicks breaks the double click", () => {
      const { controller, it_, click } = setup();
      click(0);
      it_.pointerDown(at(0.9, -0.5));
      it_.pointerMove(at(0.5, -0.5));
      it_.pointerUp(at(0.5, -0.5));
      click(150);
      expect(controller.faceNorth).not.toHaveBeenCalled();
    });

    it("double click on the cube body does not face north", () => {
      const { controller, click } = setup(false);
      click(0);
      click(100);
      expect(controller.faceNorth).not.toHaveBeenCalled();
      expect(controller.snapTo).toHaveBeenCalledTimes(2);
    });

    it("is a no-op for controllers without faceNorth", () => {
      const controller = fakeController();
      const it_ = new ViewCubeInteraction({
        controller,
        renderer: { ...fakeRenderer(), hitsRing: () => true },
        now: () => 0,
      });
      for (let i = 0; i < 2; i++) {
        it_.pointerDown(at(0.9, -0.5));
        it_.pointerUp(at(0.9, -0.5));
      }
      expect(controller.snapTo).not.toHaveBeenCalled();
    });
  });
});
