import * as THREE from "three";
import type { CubePalette } from "./cube-labels";

/**
 * Graduated compass ring lying in the cube's base plane. It is a real mesh in
 * the cube scene (not an SVG overlay), so it rotates and foreshortens with the
 * cube for free and the cube body occludes its far arc through the depth
 * buffer. Cube space is X=East, Y=Up, Z=−North (see `cesium-adapter.ts`).
 */
export const COMPASS_RING = {
  /** Inner radius — just outside the cube's horizontal half-diagonal (√2). */
  inner: 1.46,
  /** Outer radius; must stay inside the cube camera frustum. */
  outer: 1.98,
  /** Height of the ring plane (the cube base sits at y = −1). */
  y: -1.02,
  /** Square texture size in pixels. */
  texture: 1024,
} as const;

const TAU = Math.PI * 2;
const CARDINALS = ["N", "E", "S", "W"] as const;

/**
 * Paint the ring onto a square canvas. `RingGeometry` UVs are planar over the
 * outer radius, so the canvas maps 1:1 onto the ring with its top edge at north
 * (−Z) and its right edge at east (+X). Ticks every 15°, cardinal letters at the
 * 90° marks with north in the palette's north colour. Guards a missing 2d
 * context (headless tests).
 */
export function paintCompassRing(
  canvas: HTMLCanvasElement,
  palette: CubePalette,
): void {
  const g = canvas.getContext("2d");
  if (!g) return;
  const size = canvas.width;
  const c = size / 2;
  const ro = c;
  const ri = (c * COMPASS_RING.inner) / COMPASS_RING.outer;
  const px = size / 512;

  g.clearRect(0, 0, size, size);
  g.globalAlpha = 0.85;
  g.fillStyle = palette.ringBand;
  g.beginPath();
  g.arc(c, c, ro, 0, TAU);
  g.arc(c, c, ri, 0, TAU, true);
  g.fill();
  g.globalAlpha = 1;

  // Thin borders keep a light band readable over a light map.
  g.strokeStyle = palette.seam;
  g.lineWidth = 2 * px;
  for (const r of [ro - g.lineWidth, ri + g.lineWidth]) {
    g.beginPath();
    g.arc(c, c, r, 0, TAU);
    g.stroke();
  }

  g.strokeStyle = palette.ringText;
  for (let i = 0; i < 24; i++) {
    if (i % 6 === 0) continue; // cardinal letters sit on the 90° marks
    const a = (i * TAU) / 24;
    const r0 = ri + (ro - ri) * 0.45;
    g.lineWidth = 2.5 * px;
    g.beginPath();
    g.moveTo(c + Math.sin(a) * r0, c - Math.cos(a) * r0);
    g.lineTo(c + Math.sin(a) * (ro - 4 * px), c - Math.cos(a) * (ro - 4 * px));
    g.stroke();
  }

  const rm = (ri + ro) / 2;
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.lineJoin = "round";
  g.font = `700 ${Math.round((ro - ri) * 0.92)}px sans-serif`;
  CARDINALS.forEach((letter, i) => {
    const a = (i * Math.PI) / 2;
    g.save();
    g.translate(c + Math.sin(a) * rm, c - Math.cos(a) * rm);
    g.rotate(a);
    g.lineWidth = size * 0.012;
    g.strokeStyle = palette.ringOutline;
    g.strokeText(letter, 0, size * 0.004);
    g.fillStyle = letter === "N" ? palette.north : palette.ringText;
    g.fillText(letter, 0, size * 0.004);
    g.restore();
  });
}

/**
 * Build the ring mesh plus its texture canvas (kept so a theme switch can
 * repaint in place). Tagged `userData.ring` so picking can tell a ring press
 * (azimuth-only drag) from a cube press.
 */
export function buildCompassRing(
  palette: CubePalette,
  createCanvas: () => HTMLCanvasElement = () => document.createElement("canvas"),
): { mesh: THREE.Mesh; canvas: HTMLCanvasElement } {
  const canvas = createCanvas();
  canvas.width = COMPASS_RING.texture;
  canvas.height = COMPASS_RING.texture;
  paintCompassRing(canvas, palette);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 16;

  const geometry = new THREE.RingGeometry(COMPASS_RING.inner, COMPASS_RING.outer, 96);
  geometry.rotateX(-Math.PI / 2);
  const material = new THREE.MeshBasicMaterial({
    map: texture,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = "compass-ring";
  mesh.position.y = COMPASS_RING.y;
  mesh.userData.ring = true;
  return { mesh, canvas };
}
