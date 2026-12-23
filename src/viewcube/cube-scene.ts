import * as THREE from "three";
import { ALL_VIEWS, NamedView, VIEW_DIRECTIONS } from "./views";
import {
  createFaceLabelTexture,
  paintFaceLabel,
  FACE_LABELS,
  CUBE_PALETTES,
  type CubePalette,
} from "./cube-labels";
import { buildCompassRing, paintCompassRing } from "./compass-ring";

/**
 * Where the cube is split along each axis. Every axis has three segments —
 * [−1, −SEG], [−SEG, SEG], [SEG, 1] — and each of the 26 outer blocks takes the
 * centre segment on its view's inactive axes and the outer one on its active
 * axes. Faces end up 1.2 wide, edges and corners 0.4 deep, so faces are the
 * easiest to hit and corners the most precise.
 */
const SEG = 0.6;

/** BoxGeometry material-slot order: +X, −X, +Y, −Y, +Z, −Z. */
const SLOT_OF_FACE: Partial<Record<NamedView, number>> = {
  [NamedView.RIGHT]: 0,
  [NamedView.LEFT]: 1,
  [NamedView.TOP]: 2,
  [NamedView.BOTTOM]: 3,
  [NamedView.FRONT]: 4,
  [NamedView.BACK]: 5,
};

/** Role of a block material, used to recolour it on a theme switch. */
type MaterialRole = "face" | "edge" | "label";

export interface CubeScene {
  /** Root group holding the blocks and the ring; rotate it to reflect the camera. */
  root: THREE.Group;
  /** NamedView → its visible, pickable block (carries `userData.view`). */
  regions: Map<NamedView, THREE.Mesh>;
  /** Graduated compass ring in the base plane (`userData.ring`). */
  ring: THREE.Mesh;
  /** Repaint blocks, seams, labels and ring for another theme. */
  applyPalette(palette: CubePalette): void;
}

function isActive(component: number): boolean {
  return Math.abs(component) > 0.01;
}

/** Segment [min, max] the block occupies on one axis. */
function segment(component: number): [number, number] {
  if (!isActive(component)) return [-SEG, SEG];
  return component > 0 ? [SEG, 1] : [-1, -SEG];
}

function blockGeometry(view: NamedView): { geometry: THREE.BoxGeometry; center: THREE.Vector3 } {
  const [x0, x1] = segment(VIEW_DIRECTIONS[view][0]);
  const [y0, y1] = segment(VIEW_DIRECTIONS[view][1]);
  const [z0, z1] = segment(VIEW_DIRECTIONS[view][2]);
  return {
    geometry: new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0),
    center: new THREE.Vector3((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2),
  };
}

function blockMaterial(role: MaterialRole, map?: THREE.Texture): THREE.MeshLambertMaterial {
  // Faces are pushed back slightly so the coplanar seam lines always win the
  // depth test instead of z-fighting with them.
  const material = new THREE.MeshLambertMaterial({
    polygonOffset: true,
    polygonOffsetFactor: 1,
    polygonOffsetUnits: 1,
  });
  if (map) material.map = map;
  material.userData.role = role;
  return material;
}

/** Face blocks get a label on their outward side; edges and corners are plain. */
function blockMaterials(view: NamedView, palette: CubePalette): THREE.MeshLambertMaterial[] {
  const slot = SLOT_OF_FACE[view];
  if (slot === undefined) return [blockMaterial("edge")];
  const materials = Array.from({ length: 6 }, () => blockMaterial("face"));
  const texture = createFaceLabelTexture(FACE_LABELS[view], {
    color: palette.label,
    background: palette.face,
  });
  materials[slot] = blockMaterial("label", texture);
  materials[slot].userData.label = FACE_LABELS[view];
  return materials;
}

/**
 * Build the ViewCube: 26 solid, lit blocks (6 faces, 12 edges, 8 corners) that
 * together form one cube, with seam lines between them so every click target
 * is visible without hovering, plus the compass ring. Each block is both what
 * the user sees and what picking hits (`userData.view`). Renderer-agnostic (no
 * WebGL), so it is unit-testable; the renderer owns the lights.
 */
export function buildCubeScene(palette: CubePalette = CUBE_PALETTES.light): CubeScene {
  const root = new THREE.Group();
  root.name = "viewcube-root";
  const regions = new Map<NamedView, THREE.Mesh>();
  const materials: THREE.MeshLambertMaterial[] = [];
  const seamMaterial = new THREE.LineBasicMaterial();

  for (const view of ALL_VIEWS) {
    const { geometry, center } = blockGeometry(view);
    const blockMats = blockMaterials(view, palette);
    const mesh = new THREE.Mesh(geometry, blockMats.length === 1 ? blockMats[0] : blockMats);
    mesh.name = view;
    mesh.position.copy(center);
    mesh.userData.view = view;
    const seams = new THREE.LineSegments(new THREE.EdgesGeometry(geometry), seamMaterial);
    seams.name = `${view}-seams`;
    seams.raycast = () => {};
    mesh.add(seams);
    root.add(mesh);
    regions.set(view, mesh);
    materials.push(...blockMats);
  }

  const { mesh: ring, canvas: ringCanvas } = buildCompassRing(palette);
  root.add(ring);

  const applyPalette = (next: CubePalette): void => {
    seamMaterial.color.set(next.seam);
    for (const material of materials) {
      const role = material.userData.role as MaterialRole;
      if (role === "label") {
        material.color.set(0xffffff);
        const canvas = material.map?.image as HTMLCanvasElement | undefined;
        if (canvas) {
          paintFaceLabel(canvas, material.userData.label as string, {
            color: next.label,
            background: next.face,
          });
          material.map!.needsUpdate = true;
        }
        continue;
      }
      material.color.set(role === "edge" ? next.edge : next.face);
    }
    paintCompassRing(ringCanvas, next);
    (ring.material as THREE.MeshBasicMaterial).map!.needsUpdate = true;
  };
  applyPalette(palette);

  return { root, regions, ring, applyPalette };
}
