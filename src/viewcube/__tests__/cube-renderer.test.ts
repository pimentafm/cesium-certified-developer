import { describe, it, expect, vi } from "vitest";
import * as THREE from "three";
import {
  ViewCubeRenderer,
  HOVER_MIX,
  ACTIVE_MIX,
} from "../cube-renderer";
import { CUBE_PALETTES } from "../cube-labels";
import { NamedView, viewQuaternion } from "../views";
import type { CameraController } from "../camera-controller";

function fakeRenderer() {
  return {
    render: vi.fn(),
    setSize: vi.fn(),
    setPixelRatio: vi.fn(),
    dispose: vi.fn(),
    domElement: { width: 0, height: 0 } as unknown as HTMLCanvasElement,
  };
}

function controllerWithQuat(q: THREE.Quaternion): CameraController {
  return {
    getOrientation: (out = new THREE.Quaternion()) => out.copy(q),
    orbit: vi.fn(),
    snapTo: vi.fn(async () => {}),
    isOrthographic: () => false,
    dispose: vi.fn(),
  };
}

/** Colour of a block's first (non-label) material. */
function colorOf(r: ViewCubeRenderer, view: NamedView): number {
  const m = r.cube.regions.get(view)!.material;
  return ((Array.isArray(m) ? m[0] : m) as THREE.MeshLambertMaterial).color.getHex();
}

function mixed(base: string, accent: string, t: number): number {
  return new THREE.Color(base).lerp(new THREE.Color(accent), t).getHex();
}

const hex = (css: string) => new THREE.Color(css).getHex();

describe("ViewCubeRenderer — scene", () => {
  it("lights the cube (blocks use a lit material)", () => {
    const r = new ViewCubeRenderer({
      controller: controllerWithQuat(new THREE.Quaternion()),
      renderer: fakeRenderer(),
    });
    const lights = r.scene.children.filter((c) => c instanceof THREE.Light);
    expect(lights.length).toBeGreaterThanOrEqual(2);
  });
});

describe("ViewCubeRenderer — dirty-checked render loop", () => {
  it("renders on the first tick", () => {
    const renderer = fakeRenderer();
    const r = new ViewCubeRenderer({
      controller: controllerWithQuat(new THREE.Quaternion()),
      renderer,
    });
    expect(r.tick()).toBe(true);
    expect(renderer.render).toHaveBeenCalledTimes(1);
  });

  it("skips rendering when the orientation is unchanged", () => {
    const renderer = fakeRenderer();
    const r = new ViewCubeRenderer({
      controller: controllerWithQuat(new THREE.Quaternion()),
      renderer,
    });
    r.tick();
    expect(r.tick()).toBe(false);
    expect(renderer.render).toHaveBeenCalledTimes(1);
  });

  it("re-renders after the camera orientation changes", () => {
    const renderer = fakeRenderer();
    const q = new THREE.Quaternion();
    const r = new ViewCubeRenderer({
      controller: controllerWithQuat(q),
      renderer,
    });
    r.tick();
    q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), 0.5); // controller now reports a new orientation
    expect(r.tick()).toBe(true);
    expect(renderer.render).toHaveBeenCalledTimes(2);
  });
});

describe("ViewCubeRenderer — pointer interaction", () => {
  it("pointerSelect returns the picked NamedView", () => {
    const pick = vi.fn(() => NamedView.TOP);
    const r = new ViewCubeRenderer({
      controller: controllerWithQuat(new THREE.Quaternion()),
      renderer: fakeRenderer(),
      pick,
    });
    expect(r.pointerSelect(new THREE.Vector2(0, 0))).toBe(NamedView.TOP);
    expect(pick).toHaveBeenCalled();
  });

  it("highlights the hovered block with the accent and restores the previous one", () => {
    let hovered: NamedView | null = NamedView.FRONT;
    const r = new ViewCubeRenderer({
      controller: controllerWithQuat(viewQuaternion(NamedView.FRONT_TOP_RIGHT)),
      renderer: fakeRenderer(),
      pick: vi.fn(() => hovered),
      pickRing: vi.fn(() => false),
    });
    const { face, hover } = CUBE_PALETTES.light;

    r.pointerMove(new THREE.Vector2(0, 0));
    expect(colorOf(r, NamedView.FRONT)).toBe(mixed(face, hover, HOVER_MIX));

    hovered = NamedView.TOP;
    r.pointerMove(new THREE.Vector2(0, 0));
    expect(colorOf(r, NamedView.FRONT)).toBe(hex(face));
    expect(colorOf(r, NamedView.TOP)).toBe(mixed(face, hover, HOVER_MIX));

    hovered = null;
    r.pointerMove(new THREE.Vector2(0, 0));
    expect(colorOf(r, NamedView.TOP)).toBe(hex(face));
  });

  it("re-renders after a hover change even when the camera did not move", () => {
    const renderer = fakeRenderer();
    const r = new ViewCubeRenderer({
      controller: controllerWithQuat(new THREE.Quaternion()),
      renderer,
      pick: vi.fn(() => NamedView.TOP),
      pickRing: vi.fn(() => false),
    });
    r.tick();
    r.pointerMove(new THREE.Vector2(0, 0));
    r.tick();
    expect(renderer.render).toHaveBeenCalledTimes(2);
  });

  it("marks the block matching the current camera view", () => {
    const q = viewQuaternion(NamedView.FRONT);
    const r = new ViewCubeRenderer({
      controller: controllerWithQuat(q),
      renderer: fakeRenderer(),
    });
    r.tick();
    const { face, active } = CUBE_PALETTES.light;
    expect(r.currentView).toBe(NamedView.FRONT);
    expect(colorOf(r, NamedView.FRONT)).toBe(mixed(face, active, ACTIVE_MIX));

    q.copy(viewQuaternion(NamedView.TOP_RIGHT));
    r.tick();
    expect(r.currentView).toBe(NamedView.TOP_RIGHT);
    expect(colorOf(r, NamedView.FRONT)).toBe(hex(face));
  });

  it("has no current view between named views", () => {
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.3, 0.4, 0));
    const r = new ViewCubeRenderer({ controller: controllerWithQuat(q), renderer: fakeRenderer() });
    r.tick();
    expect(r.currentView).toBeNull();
  });

  it("tints the ring while the pointer is over it", () => {
    const r = new ViewCubeRenderer({
      controller: controllerWithQuat(new THREE.Quaternion()),
      renderer: fakeRenderer(),
      pick: vi.fn(() => null),
      pickRing: vi.fn(() => true),
    });
    r.pointerMove(new THREE.Vector2(0, 0));
    const ring = r.cube.ring.material as THREE.MeshBasicMaterial;
    expect(ring.color.getHex()).toBe(hex(CUBE_PALETTES.light.hover));
    expect(r.hitsRing(new THREE.Vector2(0, 0))).toBe(true);
  });

  it("setTheme recolours the cube in place", () => {
    const renderer = fakeRenderer();
    const r = new ViewCubeRenderer({
      controller: controllerWithQuat(new THREE.Quaternion()),
      renderer,
    });
    const corner = r.cube.regions.get(NamedView.FRONT_TOP_RIGHT)!.material as THREE.MeshLambertMaterial;
    expect(corner.color.getHex()).toBe(hex(CUBE_PALETTES.light.edge));
    r.tick();

    r.setTheme("dark");

    expect(corner.color.getHex()).toBe(hex(CUBE_PALETTES.dark.edge));
    r.tick();
    expect(renderer.render).toHaveBeenCalledTimes(2);
  });

  it("dispose releases the label and ring textures (no GPU leak)", () => {
    const r = new ViewCubeRenderer({
      controller: controllerWithQuat(new THREE.Quaternion()),
      renderer: fakeRenderer(),
    });
    const maps = new Set<THREE.Texture>();
    r.cube.root.traverse((obj) => {
      const material = (obj as THREE.Mesh).material;
      const list = Array.isArray(material) ? material : material ? [material] : [];
      for (const m of list) {
        const map = (m as THREE.MeshBasicMaterial).map;
        if (map) maps.add(map);
      }
    });
    expect(maps.size).toBe(7); // six face labels + the ring
    const spies = [...maps].map((t) => vi.spyOn(t, "dispose"));

    r.dispose();

    for (const spy of spies) expect(spy).toHaveBeenCalledTimes(1);
  });

  it("dispose releases each region's geometry and materials", () => {
    const r = new ViewCubeRenderer({
      controller: controllerWithQuat(new THREE.Quaternion()),
      renderer: fakeRenderer(),
    });
    const corner = r.cube.regions.get(NamedView.FRONT_TOP_RIGHT)!;
    const geometrySpy = vi.spyOn(corner.geometry, "dispose");
    const materialSpy = vi.spyOn(corner.material as THREE.Material, "dispose");

    r.dispose();

    expect(geometrySpy).toHaveBeenCalledTimes(1);
    expect(materialSpy).toHaveBeenCalledTimes(1);
  });

  it("setSize forwards to the renderer; dispose tears down", () => {
    const renderer = fakeRenderer();
    const r = new ViewCubeRenderer({
      controller: controllerWithQuat(new THREE.Quaternion()),
      renderer,
    });
    r.setSize(120, 120);
    expect(renderer.setSize).toHaveBeenCalledWith(120, 120, false);
    r.dispose();
    expect(renderer.dispose).toHaveBeenCalledTimes(1);
  });
});
