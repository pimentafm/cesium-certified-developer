import * as THREE from "three";
import type { CameraController } from "./camera-controller";
import { buildCubeScene, type CubeScene } from "./cube-scene";
import { applyOrientation, pickRing, pickView } from "./cube-pick";
import { CUBE_PALETTES, type CubePalette, type CubeTheme } from "./cube-labels";
import { COMPASS_RING } from "./compass-ring";
import { ALL_VIEWS, VIEW_DIRECTIONS, type NamedView } from "./views";

/** Subset of THREE.WebGLRenderer the cube needs — injectable for testing. */
export interface RendererLike {
  render(scene: THREE.Object3D, camera: THREE.Camera): void;
  setSize(width: number, height: number, updateStyle?: boolean): void;
  setPixelRatio(ratio: number): void;
  dispose(): void;
  domElement: HTMLCanvasElement;
}

type PickFn<T> = (ndc: THREE.Vector2, camera: THREE.Camera, root: THREE.Object3D) => T;

export interface ViewCubeRendererOptions {
  controller: CameraController;
  renderer: RendererLike;
  /** Pick function — injectable so component logic is testable without WebGL. */
  pick?: PickFn<NamedView | null>;
  /** Ring hit test — injectable for the same reason. */
  pickRing?: PickFn<boolean>;
  /** Initial colour scheme. Defaults to light. */
  theme?: CubeTheme;
  /** Minimum orientation change (radians) before re-rendering. */
  epsilon?: number;
}

/**
 * How far the hovered block's colour moves toward the accent. A colour blend
 * (not emissive light) is used because white light-theme faces are already at
 * full brightness and an additive glow would not show on them.
 */
export const HOVER_MIX = 0.45;
/** Same blend for the block matching the current camera view. */
export const ACTIVE_MIX = 0.25;
/**
 * Half-extent of the cube camera frustum. The ring sits below the cube centre
 * (y = COMPASS_RING.y), so once the camera pitches its near rim projects up to
 * hypot(outer, y) from the centre — not just `outer`. Sizing to that, plus a
 * small margin for the rim stroke, keeps the ring from being clipped at the
 * bottom of the canvas at any orientation.
 */
export const FRUSTUM_HALF = Math.hypot(COMPASS_RING.outer, COMPASS_RING.y) + 0.04;
/** Minimum cosine between the camera and a view direction to call it "current". */
const CURRENT_VIEW_DOT = 0.9995;

const _forward = new THREE.Vector3();
const _accent = new THREE.Color();

/**
 * Headless render/interaction core for the ViewCube. Owns the cube scene, its
 * lights, a fixed orthographic pick/render camera, a dirty-checked render step,
 * and the hover / current-view highlight. The React component (`view-cube.tsx`)
 * supplies a real WebGLRenderer and drives `tick()` from rAF and the pointer
 * handlers.
 */
export class ViewCubeRenderer {
  readonly cube: CubeScene;
  readonly scene: THREE.Scene;
  readonly camera: THREE.OrthographicCamera;

  private readonly controller: CameraController;
  private readonly renderer: RendererLike;
  private readonly pick: PickFn<NamedView | null>;
  private readonly pickRingFn: PickFn<boolean>;
  private readonly epsilon: number;

  private palette: CubePalette;
  private readonly _q = new THREE.Quaternion();
  private readonly _last = new THREE.Quaternion();
  private _primed = false;
  private _dirty = true;
  private _hovered: NamedView | null = null;
  private _isRingHovered = false;
  private _current: NamedView | null = null;

  constructor(opts: ViewCubeRendererOptions) {
    this.controller = opts.controller;
    this.renderer = opts.renderer;
    this.pick = opts.pick ?? pickView;
    this.pickRingFn = opts.pickRing ?? pickRing;
    this.epsilon = opts.epsilon ?? 1e-4;
    this.palette = CUBE_PALETTES[opts.theme ?? "light"];

    this.cube = buildCubeScene(this.palette);
    this.scene = new THREE.Scene();
    this.scene.add(this.cube.root);
    // Lights stay fixed relative to the viewer (only the cube root rotates), so
    // the shading always reads top-left lit, like the mockups.
    this.scene.add(new THREE.AmbientLight(0xffffff, 2.2));
    const key = new THREE.DirectionalLight(0xffffff, 1.6);
    key.position.set(-2, 3, 5);
    this.scene.add(key);

    const h = FRUSTUM_HALF;
    this.camera = new THREE.OrthographicCamera(-h, h, h, -h, 0.1, 100);
    this.camera.position.set(0, 0, 5);
    this.camera.lookAt(0, 0, 0);
    this.camera.updateMatrixWorld(true);
  }

  /** The view the camera currently sits on exactly, if any. */
  get currentView(): NamedView | null {
    return this._current;
  }

  /** Render when the orientation or a highlight changed. Returns whether it drew. */
  tick(): boolean {
    this.controller.getOrientation(this._q);
    const moved = !this._primed || this._q.angleTo(this._last) >= this.epsilon;
    if (moved) {
      applyOrientation(this.cube.root, this._q);
      this.updateCurrentView();
    }
    if (!moved && !this._dirty) return false;
    this.renderer.render(this.scene, this.camera);
    this._last.copy(this._q);
    this._primed = true;
    this._dirty = false;
    return moved;
  }

  /** Highlight the block or ring under the pointer; returns the hovered view (or null). */
  pointerMove(ndc: THREE.Vector2): NamedView | null {
    const view = this.pick(ndc, this.camera, this.cube.root);
    const isRing = view === null && this.pickRingFn(ndc, this.camera, this.cube.root);
    if (view !== this._hovered || isRing !== this._isRingHovered) {
      this._hovered = view;
      this._isRingHovered = isRing;
      this.refreshHighlights();
    }
    return view;
  }

  /** Resolve the region under the pointer for a click. */
  pointerSelect(ndc: THREE.Vector2): NamedView | null {
    return this.pick(ndc, this.camera, this.cube.root);
  }

  /** Whether a press at `ndc` lands on the compass ring (azimuth-only drag). */
  hitsRing(ndc: THREE.Vector2): boolean {
    return this.pickRingFn(ndc, this.camera, this.cube.root);
  }

  /** Switch the colour scheme in place (no scene rebuild). */
  setTheme(theme: CubeTheme): void {
    this.palette = CUBE_PALETTES[theme];
    this.cube.applyPalette(this.palette);
    this.refreshHighlights();
  }

  setSize(width: number, height: number): void {
    this.renderer.setSize(width, height, false);
    this._dirty = true;
  }

  dispose(): void {
    // Material.dispose() does NOT free its `.map`, so the label and ring
    // CanvasTextures are disposed explicitly to avoid a GPU-memory leak.
    this.cube.root.traverse((obj) => {
      const node = obj as Partial<THREE.Mesh>;
      node.geometry?.dispose();
      const materials = Array.isArray(node.material)
        ? node.material
        : node.material
          ? [node.material]
          : [];
      for (const material of materials) {
        (material as THREE.MeshBasicMaterial).map?.dispose();
        material.dispose();
      }
    });
    this.renderer.dispose();
  }

  /** Idle colour of a block material; label textures carry their own colour. */
  private baseColor(material: THREE.Material): string {
    const role = material.userData.role as "face" | "edge" | "label";
    if (role === "label") return "#ffffff";
    return role === "edge" ? this.palette.edge : this.palette.face;
  }

  private updateCurrentView(): void {
    // The camera looks down its local −Z, so the target→eye direction is +Z.
    _forward.set(0, 0, 1).applyQuaternion(this._q);
    let current: NamedView | null = null;
    for (const view of ALL_VIEWS) {
      const d = VIEW_DIRECTIONS[view];
      if (_forward.x * d[0] + _forward.y * d[1] + _forward.z * d[2] > CURRENT_VIEW_DOT) {
        current = view;
        break;
      }
    }
    if (current === this._current) return;
    this._current = current;
    this.refreshHighlights();
  }

  private refreshHighlights(): void {
    for (const [view, mesh] of this.cube.regions) {
      const isHovered = view === this._hovered;
      const isCurrent = view === this._current;
      _accent.set(isHovered ? this.palette.hover : this.palette.active);
      const mix = isHovered ? HOVER_MIX : isCurrent ? ACTIVE_MIX : 0;
      const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const material of materials as THREE.MeshLambertMaterial[]) {
        material.color.set(this.baseColor(material)).lerp(_accent, mix);
      }
    }
    const ringMaterial = this.cube.ring.material as THREE.MeshBasicMaterial;
    ringMaterial.color.set(this._isRingHovered ? this.palette.hover : 0xffffff);
    this._dirty = true;
  }
}
