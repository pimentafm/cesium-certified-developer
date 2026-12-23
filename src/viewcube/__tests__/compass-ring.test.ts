import { describe, it, expect, vi } from "vitest";
import * as THREE from "three";
import { buildCompassRing, paintCompassRing, COMPASS_RING } from "../compass-ring";
import { CUBE_PALETTES } from "../cube-labels";
import { FRUSTUM_HALF } from "../cube-renderer";

function fakeCanvas() {
  const ctx = new Proxy(
    { fillText: vi.fn(), strokeText: vi.fn() } as Record<string, unknown>,
    { get: (target, key) => (key in target ? target[key as string] : vi.fn()), set: () => true },
  );
  return {
    canvas: { width: 0, height: 0, getContext: () => ctx } as unknown as HTMLCanvasElement,
    ctx: ctx as unknown as { fillText: ReturnType<typeof vi.fn> },
  };
}

describe("compass ring", () => {
  it("encircles the cube and fits inside the cube camera frustum", () => {
    expect(COMPASS_RING.inner).toBeGreaterThan(Math.SQRT2);
    expect(COMPASS_RING.outer).toBeLessThan(FRUSTUM_HALF);
  });

  it("stays inside the frustum at every camera pitch (ring sits below the centre)", () => {
    const { mesh } = buildCompassRing(CUBE_PALETTES.light, () => fakeCanvas().canvas);
    const root = new THREE.Group();
    root.add(mesh);
    for (let deg = -90; deg <= 90; deg += 1) {
      root.rotation.set((deg * Math.PI) / 180, 0, 0);
      root.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(mesh);
      expect(Math.max(-box.min.y, box.max.y)).toBeLessThan(FRUSTUM_HALF);
    }
  });

  it("lies flat in the base plane, just under the cube", () => {
    const { mesh } = buildCompassRing(CUBE_PALETTES.light, () => fakeCanvas().canvas);
    const box = new THREE.Box3().setFromObject(mesh);
    expect(box.max.y - box.min.y).toBeCloseTo(0, 6);
    expect(mesh.position.y).toBe(COMPASS_RING.y);
    expect(box.max.x).toBeCloseTo(COMPASS_RING.outer, 2);
  });

  it("draws the four cardinal letters", () => {
    const { canvas, ctx } = fakeCanvas();
    canvas.width = canvas.height = 512;
    paintCompassRing(canvas, CUBE_PALETTES.dark);
    expect(ctx.fillText.mock.calls.map((c) => c[0])).toEqual(["N", "E", "S", "W"]);
  });

  it("does not throw when the 2d context is unavailable (headless guard)", () => {
    const canvas = { width: 8, height: 8, getContext: () => null } as unknown as HTMLCanvasElement;
    expect(() => paintCompassRing(canvas, CUBE_PALETTES.light)).not.toThrow();
  });
});
