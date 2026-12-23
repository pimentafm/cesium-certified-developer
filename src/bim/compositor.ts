import { Matrix4 } from "@cesium/core";
import * as engine from "@cesium/engine";
import { type CesiumWidget, PostProcessStage } from "@cesium/engine";
import * as THREE from "three";
import { FullScreenQuad } from "three/addons/postprocessing/Pass.js";

/** The part of Cesium's Texture used here. The class is exported but has no public types. */
interface CesiumTexture {
  width: number;
  height: number;
  copyFrom: (options: { source: HTMLCanvasElement; skipColorSpaceConversion: boolean }) => void;
  destroy: () => void;
}
const { Texture } = engine as unknown as {
  Texture: new (options: {
    context: unknown;
    source: HTMLCanvasElement;
    skipColorSpaceConversion: boolean;
  }) => CesiumTexture;
};

/** Steps of the 24-bit depth. The next value up means that the model is not on that pixel. */
const DEPTH_STEPS = "16777214.0";

/** Writes the frame to a canvas of double height: color in the upper half, depth in the lower one. */
const PACK_SHADER = `
  uniform sampler2D colorMap;
  uniform highp sampler2D depthMap;
  uniform vec2 depthRange;
  uniform int height;

  void main() {
    ivec2 pixel = ivec2(gl_FragCoord.xy);
    if (pixel.y >= height) {
      vec4 color = texelFetch(colorMap, pixel - ivec2(0, height), 0);
      gl_FragColor = vec4(color.rgb / max(color.a, 0.0001), color.a);
      #include <colorspace_fragment>
      gl_FragColor.rgb *= color.a; // a canvas holds premultiplied colors
      return;
    }
    float depth = texelFetch(depthMap, pixel, 0).r;
    // Distance from the camera plane: 0 at the near plane, 1 at the far one.
    float linear = depth * depthRange.x / (depthRange.y - depth * (depthRange.y - depthRange.x));
    float steps = depth < 1.0 ? floor(linear * ${DEPTH_STEPS}) : ${DEPTH_STEPS} + 1.0;
    vec3 bytes = vec3(floor(steps / 65536.0), floor(mod(steps, 65536.0) / 256.0), mod(steps, 256.0));
    gl_FragColor = vec4(bytes / 255.0, 1.0);
  }
`;

/**
 * Runs in Cesium: keeps the model's pixel only where nothing in the scene is
 * nearer. What lies inside the building does not count, see `Compositor`.
 */
const COMPOSITE_SHADER = `
  uniform sampler2D colorTexture;
  uniform highp sampler2D depthTexture;
  uniform highp sampler2D modelTexture;
  uniform vec2 modelDepthRange;
  uniform mat4 cameraToModel;
  uniform vec3 interiorMin;
  uniform vec3 interiorMax;
  in vec2 v_textureCoordinates;

  float modelDepth(ivec2 pixel, ivec2 size) {
    vec3 bytes = round(texelFetch(modelTexture, clamp(pixel, ivec2(0), size - 1), 0).rgb * 255.0);
    return dot(bytes, vec3(65536.0, 256.0, 1.0)) / ${DEPTH_STEPS};
  }

  bool isHidden(float modelDistance) {
    float depth = texture(depthTexture, v_textureCoordinates).r;
    if (depth >= 1.0) return false; // sky
    vec4 eye = czm_windowToEyeCoordinates(gl_FragCoord.xy, depth);
  #ifdef LOG_DEPTH
    float distance = 1.0 / eye.w; // more precise than z
  #else
    float distance = -eye.z;
  #endif
    if (distance >= modelDistance) return false;
    vec3 point = (cameraToModel * vec4(eye.xyz / -eye.z * distance, 1.0)).xyz;
    return any(lessThan(point, interiorMin)) || any(greaterThan(point, interiorMax));
  }

  void main() {
    out_FragColor = texture(colorTexture, v_textureCoordinates);
    ivec2 pixel = ivec2(gl_FragCoord.xy);
    ivec2 size = textureSize(modelTexture, 0) / ivec2(1, 2);
    vec4 model = texelFetch(modelTexture, pixel + ivec2(0, size.y), 0);
    if (model.a == 0.0) return;

    float depth = modelDepth(pixel, size);
    if (depth > 1.0) {
      // A smoothed edge has color but may have no depth of its own: use its neighbor's.
      depth = min(
        min(modelDepth(pixel + ivec2(1, 0), size), modelDepth(pixel - ivec2(1, 0), size)),
        min(modelDepth(pixel + ivec2(0, 1), size), modelDepth(pixel - ivec2(0, 1), size))
      );
    }
    if (isHidden(mix(modelDepthRange.x, modelDepthRange.y, depth))) return;
    out_FragColor.rgb = mix(out_FragColor.rgb, model.rgb, model.a);
  }
`;

/**
 * Merges what Three.js draws into Cesium's frame, by depth.
 *
 * The two renderers have separate WebGL contexts, which cannot share a depth
 * buffer. A canvas can cross over, so color and depth travel in one, and a
 * post-process stage compares that depth with Cesium's own.
 *
 * The ground is not level, so some terrain rises through the lower floor. Inside
 * `interior`, a box in model space, nothing hides the model: it looks set into
 * the slope, and the globe needs no hole.
 */
export class Compositor {
  private readonly target = new THREE.WebGLRenderTarget(1, 1, {
    type: THREE.HalfFloatType,
    samples: 4,
    depthTexture: new THREE.DepthTexture(1, 1, THREE.UnsignedIntType),
  });
  private readonly depthRange = new THREE.Vector2();
  private readonly cameraToModel = new Matrix4();
  private readonly material = new THREE.ShaderMaterial({
    uniforms: {
      colorMap: { value: this.target.texture },
      depthMap: { value: this.target.depthTexture },
      depthRange: { value: this.depthRange },
      height: { value: 1 },
    },
    vertexShader: "void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }",
    fragmentShader: PACK_SHADER,
    blending: THREE.NoBlending,
    depthTest: false,
    depthWrite: false,
  });
  private readonly quad = new FullScreenQuad(this.material);
  private texture: CesiumTexture | null = null;
  private stage: PostProcessStage | null = null;

  constructor(
    private readonly widget: CesiumWidget,
    private readonly renderer: THREE.WebGLRenderer,
    private readonly interior: THREE.Box3,
  ) {}

  /** Call in `preRender`, so that the frame Cesium is about to draw includes the model. */
  draw(scene: THREE.Scene, camera: THREE.PerspectiveCamera): void {
    const { renderer, target } = this;
    const { width, height } = this.widget.canvas;
    if (!width || !height) return;
    if (target.width !== width || target.height !== height) {
      target.setSize(width, height);
      renderer.setSize(width, height * 2, false);
      this.material.uniforms.height!.value = height;
    }
    this.depthRange.set(camera.near, camera.far);
    Matrix4.fromArray(camera.matrixWorld.elements, 0, this.cameraToModel);

    renderer.setRenderTarget(target);
    renderer.render(scene, camera);
    renderer.setRenderTarget(null);
    this.quad.render(renderer);
    this.upload(renderer.domElement);
    this.show();
  }

  hide(): void {
    if (this.stage) this.stage.enabled = false;
  }

  destroy(): void {
    // Destroying the widget also destroys its stages and its WebGL context.
    if (!this.widget.isDestroyed()) {
      if (this.stage) this.widget.scene.postProcessStages.remove(this.stage);
      this.texture?.destroy();
      this.widget.scene.requestRender();
    }
    this.target.depthTexture?.dispose();
    this.target.dispose();
    this.material.dispose();
    this.quad.dispose();
  }

  private upload(source: HTMLCanvasElement): void {
    // Depth is data: a color conversion would corrupt it.
    const options = { source, skipColorSpaceConversion: true };
    if (this.texture?.width === source.width && this.texture.height === source.height) {
      this.texture.copyFrom(options);
      return;
    }
    this.texture?.destroy();
    const { context } = this.widget.scene as unknown as { context: unknown };
    this.texture = new Texture({ context, ...options });
  }

  private show(): void {
    if (this.stage) {
      this.stage.enabled = true;
      return;
    }
    // Uniforms are functions because Cesium applies a new canvas or image one frame late.
    this.stage = new PostProcessStage({
      name: "bim-model",
      fragmentShader: COMPOSITE_SHADER,
      uniforms: {
        modelTexture: () => this.texture,
        modelDepthRange: () => this.depthRange,
        cameraToModel: () => this.cameraToModel,
        interiorMin: () => this.interior.min,
        interiorMax: () => this.interior.max,
      },
    });
    this.widget.scene.postProcessStages.add(this.stage);
  }
}
