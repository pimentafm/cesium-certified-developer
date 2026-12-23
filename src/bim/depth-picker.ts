import * as THREE from "three";

/**
 * Finds the point of a scene under the cursor by drawing the depth of that one
 * pixel and reading it back. Fragments frees its geometry once it is on the
 * GPU, so Three.js cannot raycast it, and its own raycast is asynchronous,
 * which is too late for a camera gesture.
 */
export class DepthPicker {
  private readonly target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.FloatType });
  private readonly pixel = new Float32Array(4);
  private readonly material = new THREE.ShaderMaterial({
    vertexShader: "void main() { gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
    fragmentShader: "void main() { gl_FragColor = vec4(gl_FragCoord.z, 0.0, 0.0, 1.0); }",
    side: THREE.DoubleSide,
    blending: THREE.NoBlending,
  });

  /** `x`, `y` in CSS pixels of a `width` × `height` canvas. Null when nothing is there. */
  pick(
    renderer: THREE.WebGLRenderer,
    scene: THREE.Scene,
    camera: THREE.PerspectiveCamera,
    { x, y, width, height }: { x: number; y: number; width: number; height: number },
  ): THREE.Vector3 | null {
    camera.setViewOffset(width, height, x, y, 1, 1);
    scene.overrideMaterial = this.material;
    renderer.setRenderTarget(this.target);
    renderer.clear();
    renderer.render(scene, camera);
    renderer.readRenderTargetPixels(this.target, 0, 0, 1, 1, this.pixel);
    renderer.setRenderTarget(null);
    scene.overrideMaterial = null;
    camera.clearViewOffset();

    const [depth, , , hit] = this.pixel;
    if (!hit) return null;
    return new THREE.Vector3((x / width) * 2 - 1, 1 - (y / height) * 2, depth! * 2 - 1).unproject(camera);
  }

  dispose(): void {
    this.target.dispose();
    this.material.dispose();
  }
}
