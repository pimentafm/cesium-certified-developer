import { describe, it, expect } from "vitest";
import * as THREE from "three";
import { buildCubeScene } from "../cube-scene";
import { CUBE_PALETTES } from "../cube-labels";
import {
  ALL_VIEWS,
  FACE_VIEWS,
  EDGE_VIEWS,
  CORNER_VIEWS,
  VIEW_DIRECTIONS,
  NamedView,
} from "../views";

function materialsOf(mesh: THREE.Mesh): THREE.MeshLambertMaterial[] {
  const m = mesh.material;
  return (Array.isArray(m) ? m : [m]) as THREE.MeshLambertMaterial[];
}

describe("buildCubeScene", () => {
  it("returns a root Group and a regions map covering all 26 views", () => {
    const { root, regions } = buildCubeScene();
    expect(root).toBeInstanceOf(THREE.Group);
    expect(regions.size).toBe(26);
    for (const view of ALL_VIEWS) {
      expect(regions.has(view), `missing region ${view}`).toBe(true);
    }
  });

  it("renders every block solid and lit (they are the visible cube)", () => {
    const { regions } = buildCubeScene();
    for (const [view, mesh] of regions) {
      for (const material of materialsOf(mesh)) {
        expect(material, `region ${view}`).toBeInstanceOf(THREE.MeshLambertMaterial);
        expect(material.transparent, `region ${view} transparent`).toBe(false);
      }
    }
  });

  it("tiles the cube exactly: the 26 blocks fill [-1, 1]³ minus the hidden core", () => {
    const { regions } = buildCubeScene();
    const box = new THREE.Box3();
    const size = new THREE.Vector3();
    let volume = 0;
    for (const mesh of regions.values()) {
      box.setFromObject(mesh).getSize(size);
      volume += size.x * size.y * size.z;
    }
    expect(volume).toBeCloseTo(8 - 1.2 ** 3, 4);
  });

  it("labels the outward side of each face block and only face blocks", () => {
    const { regions } = buildCubeScene();
    for (const view of FACE_VIEWS) {
      const labelled = materialsOf(regions.get(view)!).filter((m) => m.map);
      expect(labelled, `face ${view}`).toHaveLength(1);
    }
    for (const view of [...EDGE_VIEWS, ...CORNER_VIEWS]) {
      expect(materialsOf(regions.get(view)!).some((m) => m.map), `block ${view}`).toBe(false);
    }
  });

  it("draws non-pickable seam lines on every block", () => {
    const { regions } = buildCubeScene();
    const hits: THREE.Intersection[] = [];
    for (const mesh of regions.values()) {
      const seams = mesh.children.find((c) => c instanceof THREE.LineSegments);
      expect(seams).toBeDefined();
      seams!.raycast(new THREE.Raycaster(), hits);
    }
    expect(hits).toHaveLength(0);
  });

  it("tags every region mesh with its NamedView in userData", () => {
    const { regions } = buildCubeScene();
    for (const [view, obj] of regions) {
      expect(obj.userData.view).toBe(view);
    }
  });

  it("positions each region along its view direction (sign matches)", () => {
    const { regions } = buildCubeScene();
    const pos = new THREE.Vector3();
    for (const [view, obj] of regions) {
      obj.getWorldPosition(pos);
      const d = VIEW_DIRECTIONS[view];
      for (let i = 0; i < 3; i++) {
        if (Math.abs(d[i]!) > 0.01) {
          expect(Math.sign(pos.getComponent(i))).toBe(Math.sign(d[i]!));
        } else {
          expect(pos.getComponent(i)).toBeCloseTo(0, 6);
        }
      }
    }
  });

  it("separates faces, edges and corners by count", () => {
    const { regions } = buildCubeScene();
    const faces = FACE_VIEWS.filter((v) => regions.has(v)).length;
    const edges = EDGE_VIEWS.filter((v) => regions.has(v)).length;
    const corners = CORNER_VIEWS.filter((v) => regions.has(v)).length;
    expect([faces, edges, corners]).toEqual([6, 12, 8]);
  });

  it("face blocks show a larger target than corner blocks (hit comfort)", () => {
    const { regions } = buildCubeScene();
    const box = new THREE.Box3();
    const size = new THREE.Vector3();
    const frontArea = (v: NamedView) => {
      box.setFromObject(regions.get(v)!).getSize(size);
      return size.x * size.y;
    };
    expect(frontArea(NamedView.FRONT)).toBeGreaterThan(frontArea(NamedView.FRONT_TOP_RIGHT));
  });

  it("adds the compass ring under the cube, tagged and without a view", () => {
    const { root, ring } = buildCubeScene();
    expect(ring.parent).toBe(root);
    expect(ring.userData.ring).toBe(true);
    expect(ring.userData.view).toBeUndefined();
    expect(ring.position.y).toBeLessThan(-1);
  });

  it("applyPalette recolours blocks for the other theme", () => {
    const scene = buildCubeScene(CUBE_PALETTES.light);
    const corner = materialsOf(scene.regions.get(NamedView.FRONT_TOP_RIGHT)!)[0]!;
    const light = corner.color.getHex();

    scene.applyPalette(CUBE_PALETTES.dark);

    expect(corner.color.getHex()).not.toBe(light);
    expect(corner.color.getHex()).toBe(new THREE.Color(CUBE_PALETTES.dark.edge).getHex());
  });
});
