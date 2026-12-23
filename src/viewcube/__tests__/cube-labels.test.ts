import { describe, it, expect, vi } from "vitest";
import * as THREE from "three";
import {
  FACE_LABELS,
  MIN_LABEL_DPR,
  resolveLabelScale,
  createFaceLabelTexture,
  fitLabelFontPx,
  LABEL_FONT_MAX,
  LABEL_MAX_WIDTH,
} from "../cube-labels";
import { FACE_VIEWS } from "../views";

/** Minimal fake canvas that records 2d-context draw calls (headless / no WebGL). */
function fakeCanvas() {
  const ctx = {
    fillStyle: "",
    font: "",
    textAlign: "",
    textBaseline: "",
    fillRect: vi.fn(),
    fillText: vi.fn(),
    // ~0.7em per glyph at the current font size, like a bold sans.
    measureText: vi.fn((text: string) => ({
      width: text.length * 0.7 * Number(/(\d+)px/.exec(ctx.font)?.[1] ?? 0),
    })),
  };
  const canvas = {
    width: 0,
    height: 0,
    getContext: vi.fn(() => ctx),
  };
  return { canvas: canvas as unknown as HTMLCanvasElement, ctx };
}

describe("cube-labels — FACE_LABELS", () => {
  it("maps every one of the 6 faces to a display label", () => {
    for (const view of FACE_VIEWS) {
      expect(FACE_LABELS[view]).toBeTypeOf("string");
      expect(FACE_LABELS[view].length).toBeGreaterThan(0);
    }
    expect(Object.keys(FACE_LABELS)).toHaveLength(6);
  });
});

describe("cube-labels — resolveLabelScale (HiDPI)", () => {
  it("clamps the device pixel ratio to a crisp minimum (>=2x)", () => {
    expect(resolveLabelScale(96, 1)).toBe(96 * MIN_LABEL_DPR);
    expect(resolveLabelScale(100, 1)).toBe(100 * MIN_LABEL_DPR); // narrow viewport
  });

  it("honours a higher DPR when the screen provides one", () => {
    expect(resolveLabelScale(128, 3)).toBe(128 * 3);
  });
});

describe("cube-labels — createFaceLabelTexture", () => {
  it("renders the label into a DPR-scaled canvas and returns a CanvasTexture", () => {
    const { canvas, ctx } = fakeCanvas();
    const texture = createFaceLabelTexture("FRONT", {
      size: 96,
      dpr: 1,
      createCanvas: () => canvas,
    });

    expect(texture).toBeInstanceOf(THREE.CanvasTexture);
    // canvas sized for at least size*MIN_DPR → no blur at 96px / 100px / HiDPI
    expect(canvas.width).toBeGreaterThanOrEqual(96 * MIN_LABEL_DPR);
    expect(canvas.width).toBe(canvas.height);
    expect(ctx.fillText).toHaveBeenCalledWith(
      "FRONT",
      canvas.width / 2,
      canvas.height / 2,
    );
    expect(texture.anisotropy).toBeGreaterThanOrEqual(2);
    // Tagged sRGB so WebGL renders the exact face colour (matching the SVG orbit
    // ring) instead of brightening it as if it were linear.
    expect(texture.colorSpace).toBe(THREE.SRGBColorSpace);
  });

  it("does not throw when the 2d context is unavailable (headless guard)", () => {
    const canvas = {
      width: 0,
      height: 0,
      getContext: () => null,
    } as unknown as HTMLCanvasElement;
    expect(() =>
      createFaceLabelTexture("TOP", { createCanvas: () => canvas }),
    ).not.toThrow();
  });
});

describe("cube-labels — fitLabelFontPx", () => {
  const scale = 256;
  const fit = (label: string) => {
    const { canvas } = fakeCanvas();
    const context = canvas.getContext("2d") as unknown as CanvasRenderingContext2D;
    return fitLabelFontPx(context, label, scale);
  };

  it("keeps every label inside the face", () => {
    for (const label of Object.values(FACE_LABELS)) {
      expect(label.length * 0.7 * fit(label)).toBeLessThanOrEqual(scale * LABEL_MAX_WIDTH);
    }
  });

  it("gives the 5-letter labels one shared size, larger than the old 0.18 ratio", () => {
    const full = Math.round(scale * LABEL_FONT_MAX);
    for (const label of ["TOP", "FRONT", "RIGHT", "LEFT", "BACK"]) {
      expect(fit(label)).toBe(full);
    }
    expect(full).toBeGreaterThan(scale * 0.18);
  });

  it("shrinks only the label that would overflow", () => {
    expect(fit("BOTTOM")).toBeLessThan(Math.round(scale * LABEL_FONT_MAX));
  });
});
