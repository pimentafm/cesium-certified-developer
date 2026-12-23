import * as THREE from "three";
import { NamedView } from "./views";

/**
 * Display text for each of the 6 cube faces, painted on the outward side of the
 * face blocks (see `cube-scene.ts`). Only faces carry text — edges/corners stay
 * unlabelled, matching the Revit/Navisworks ViewCube convention.
 */
export const FACE_LABELS: Record<NamedView, string> = {
  [NamedView.FRONT]: "FRONT",
  [NamedView.BACK]: "BACK",
  [NamedView.TOP]: "TOP",
  [NamedView.BOTTOM]: "BOTTOM",
  [NamedView.RIGHT]: "RIGHT",
  [NamedView.LEFT]: "LEFT",
} as Record<NamedView, string>;

/** Minimum device-pixel-ratio used for label canvases so text stays crisp. */
export const MIN_LABEL_DPR = 2;

/** Label font, as a fraction of the face canvas; sized so 5-letter labels fit. */
export const LABEL_FONT_MAX = 0.25;
/** Widest a label may run, as a fraction of the face canvas. */
export const LABEL_MAX_WIDTH = 0.92;

const labelFont = (px: number) => `700 ${px}px sans-serif`;

/**
 * Font size for one face label: {@link LABEL_FONT_MAX}, shrunk only if the label
 * would run past {@link LABEL_MAX_WIDTH}. Every label but "BOTTOM" fits at the
 * full size, so the faces seen together (top + two sides) match, and the one
 * long label doesn't hold the rest down.
 */
export function fitLabelFontPx(
  ctx: CanvasRenderingContext2D,
  label: string,
  scale: number,
): number {
  const px = Math.round(scale * LABEL_FONT_MAX);
  ctx.font = labelFont(px);
  const width = ctx.measureText(label).width;
  const limit = scale * LABEL_MAX_WIDTH;
  return width > limit ? Math.floor((px * limit) / width) : px;
}

/** App colour scheme the cube follows (next-themes `resolvedTheme`). */
export type CubeTheme = "light" | "dark";

/**
 * ViewCube colours for one theme. The cube blocks, their seams, the face labels
 * and the compass ring all read from the same palette so the widget switches
 * light/dark as one piece.
 */
export interface CubePalette {
  /** Face block fill (and face label background). */
  face: string;
  /** Edge/corner block fill — a step off `face` so the click targets read. */
  edge: string;
  /** Face label text. */
  label: string;
  /** Lines drawn on the block seams and the ring borders. */
  seam: string;
  /** Emissive tint of the block under the pointer. */
  hover: string;
  /** Emissive tint of the block matching the current camera view. */
  active: string;
  /** Compass ring band fill. */
  ringBand: string;
  /** Compass ring ticks and cardinal letters. */
  ringText: string;
  /** Outline around the cardinal letters (contrast against the band). */
  ringOutline: string;
  /** North letter / marker. */
  north: string;
}

export const CUBE_PALETTES: Record<CubeTheme, CubePalette> = {
  light: {
    face: "#ffffff",
    edge: "#e1e5ea",
    label: "#1f2630",
    seam: "#aeb6c0",
    hover: "#2f62c9",
    active: "#2f62c9",
    ringBand: "#ffffff",
    ringText: "#1f2630",
    ringOutline: "rgba(255, 255, 255, 0.85)",
    north: "#d9473f",
  },
  dark: {
    face: "#343a42",
    edge: "#262b31",
    label: "#e8eaee",
    seam: "#15181c",
    hover: "#7ea4f2",
    active: "#7ea4f2",
    ringBand: "#343a42",
    ringText: "#e8eaee",
    ringOutline: "rgba(10, 12, 15, 0.85)",
    north: "#ff6b5f",
  },
};

export interface LabelTextureOptions {
  /** Logical face size (CSS px) before DPR scaling. Default 128. */
  size?: number;
  /** Device pixel ratio; clamped up to {@link MIN_LABEL_DPR}. */
  dpr?: number;
  /** Label text color. */
  color?: string;
  /** Face background fill. */
  background?: string;
  /** Injectable canvas factory — overridden in tests to run without WebGL/DOM. */
  createCanvas?: () => HTMLCanvasElement;
}

/**
 * Pixel size of the (square) label canvas: logical `size` times the effective
 * DPR, with the DPR clamped to {@link MIN_LABEL_DPR}. Clamping is what keeps the
 * text sharp on the small cube even on a 1x display.
 */
export function resolveLabelScale(size: number, dpr: number): number {
  // Round so fractional device pixel ratios (1.5×, 2.25×) still yield integer
  // canvas dimensions — non-integer sizes get truncated and soften the text.
  return Math.round(size * Math.max(dpr, MIN_LABEL_DPR));
}

function defaultDpr(): number {
  if (typeof globalThis !== "undefined" && globalThis.devicePixelRatio) {
    return globalThis.devicePixelRatio;
  }
  return 1;
}

/**
 * Paint a centered face label onto an already-sized square canvas. Split from
 * {@link createFaceLabelTexture} so a theme switch can repaint the existing
 * texture in place. Guards a missing 2d context (headless tests).
 */
export function paintFaceLabel(
  canvas: HTMLCanvasElement,
  label: string,
  colors: { color: string; background: string },
): void {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const scale = canvas.width;
  ctx.fillStyle = colors.background;
  ctx.fillRect(0, 0, scale, scale);
  ctx.fillStyle = colors.color;
  ctx.font = labelFont(fitLabelFontPx(ctx, label, scale));
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(label, scale / 2, scale / 2);
}

/**
 * Build a {@link THREE.CanvasTexture} carrying a centered face label, rendered at
 * DPR-scaled resolution for HiDPI crispness. Generated once per face when the
 * cube scene is built (never per frame).
 */
export function createFaceLabelTexture(
  label: string,
  opts: LabelTextureOptions = {},
): THREE.CanvasTexture {
  const size = opts.size ?? 128;
  const dpr = opts.dpr ?? defaultDpr();
  const scale = resolveLabelScale(size, dpr);
  const create = opts.createCanvas ?? (() => document.createElement("canvas"));

  const canvas = create();
  canvas.width = scale;
  canvas.height = scale;
  paintFaceLabel(canvas, label, {
    color: opts.color ?? CUBE_PALETTES.light.label,
    background: opts.background ?? CUBE_PALETTES.light.face,
  });

  const texture = new THREE.CanvasTexture(canvas);
  // The canvas is painted in sRGB; tag the texture so WebGL renders the exact
  // colour instead of treating it as linear (which washes the face out).
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}
