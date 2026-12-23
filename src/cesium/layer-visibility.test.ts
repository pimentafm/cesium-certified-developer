import type { Cesium3DTileset, CesiumWidget } from "@cesium/engine";
import { describe, expect, it, vi } from "vitest";
import { ALL_VISIBLE, applyVisibility, canToggle } from "./layer-visibility";

function fakeLayers() {
  const images = [{ show: true }, { show: true }];
  const scene = {
    imageryLayers: { length: images.length, get: (i: number) => images[i] },
    globe: { show: true },
    requestRender: vi.fn(),
  };
  const buildings = { show: true };
  const vehicle = { setVisible: vi.fn() };
  const bimModel = { setVisible: vi.fn() };
  const layers = {
    widget: { scene } as unknown as CesiumWidget,
    buildings: buildings as Cesium3DTileset,
    vehicle,
    bimModel,
  };
  return { images, scene, buildings, vehicle, bimModel, layers };
}

describe("applyVisibility", () => {
  it("hides every imagery layer, the fallback included, but not the ground", () => {
    const { images, scene, layers } = fakeLayers();
    applyVisibility(layers, { ...ALL_VISIBLE, imagery: false });
    expect(images.map(({ show }) => show)).toEqual([false, false]);
    expect(scene.globe.show).toBe(true);
    expect(scene.requestRender).toHaveBeenCalled();
  });

  it("hides and shows each of the other layers", () => {
    const { scene, buildings, vehicle, bimModel, layers } = fakeLayers();
    applyVisibility(layers, { imagery: true, terrain: false, buildings: false, building: false, vehicle: false });
    expect([scene.globe.show, buildings.show]).toEqual([false, false]);
    expect(vehicle.setVisible).toHaveBeenLastCalledWith(false);
    expect(bimModel.setVisible).toHaveBeenLastCalledWith(false);

    applyVisibility(layers, ALL_VISIBLE);
    expect([scene.globe.show, buildings.show]).toEqual([true, true]);
    expect(vehicle.setVisible).toHaveBeenLastCalledWith(true);
    expect(bimModel.setVisible).toHaveBeenLastCalledWith(true);
  });

  it("skips layers that are not loaded", () => {
    const { layers } = fakeLayers();
    expect(() => applyVisibility({ ...layers, buildings: null, vehicle: null }, ALL_VISIBLE)).not.toThrow();
  });
});

describe("canToggle", () => {
  it("offers only layers that are on the globe", () => {
    expect(canToggle("terrain", { state: "ready" })).toBe(true);
    expect(canToggle("terrain", { state: "loading" })).toBe(false);
    expect(canToggle("buildings", { state: "unavailable" })).toBe(false);
    expect(canToggle("vehicle", { state: "error", message: "" })).toBe(false);
    expect(canToggle("imagery", { state: "error", message: "" })).toBe(true);
  });
});
