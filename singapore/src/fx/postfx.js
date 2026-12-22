// HDR pipeline: multisampled scene pass, soft bloom, a tilt-shift miniature
// lens driven by depth, filmic tone mapping and grading.
import * as THREE from 'three';

const VERT = /* glsl */ `
varying vec2 vUv;
void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }
`;

export function createPostFX(renderer) {
  const triangle = new THREE.BufferGeometry();
  triangle.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const quad = new THREE.Mesh(triangle);
  quad.frustumCulled = false;
  const scene = new THREE.Scene();
  scene.add(quad);

  const pass = (fragmentShader, uniforms, extra = {}) =>
    new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader, uniforms, depthTest: false, depthWrite: false, ...extra });

  const bright = pass(/* glsl */ `
    varying vec2 vUv;
    uniform sampler2D uTex;
    uniform vec2 uTexel;
    uniform float uThreshold;
    vec3 tap(vec2 o) {
      vec3 c = texture2D(uTex, vUv + o * uTexel).rgb;
      float l = max(c.r, max(c.g, c.b));
      float k = clamp(l - uThreshold + 0.35, 0.0, 0.7);
      float w = max(k * k / 1.4, l - uThreshold) / max(l, 1e-4);
      return min(c * w, vec3(12.0));
    }
    void main() {
      vec3 c = tap(vec2(-1.0)) + tap(vec2(1.0, -1.0)) + tap(vec2(-1.0, 1.0)) + tap(vec2(1.0));
      gl_FragColor = vec4(c * 0.25, 1.0);
    }`, { uTex: { value: null }, uTexel: { value: new THREE.Vector2() }, uThreshold: { value: 1 } });

  const down = pass(/* glsl */ `
    varying vec2 vUv;
    uniform sampler2D uTex;
    uniform vec2 uTexel;
    void main() {
      vec3 c = texture2D(uTex, vUv).rgb * 4.0;
      c += texture2D(uTex, vUv + uTexel * vec2(-1.0, -1.0)).rgb;
      c += texture2D(uTex, vUv + uTexel * vec2(1.0, -1.0)).rgb;
      c += texture2D(uTex, vUv + uTexel * vec2(-1.0, 1.0)).rgb;
      c += texture2D(uTex, vUv + uTexel * vec2(1.0, 1.0)).rgb;
      gl_FragColor = vec4(c / 8.0, 1.0);
    }`, { uTex: { value: null }, uTexel: { value: new THREE.Vector2() } });

  const up = pass(/* glsl */ `
    varying vec2 vUv;
    uniform sampler2D uTex;
    uniform vec2 uTexel;
    uniform float uWeight;
    void main() {
      vec3 c = texture2D(uTex, vUv).rgb * 4.0;
      for (int i = 0; i < 4; i++) {
        vec2 o = vec2(i < 2 ? -1.0 : 1.0, mod(float(i), 2.0) < 0.5 ? -1.0 : 1.0);
        c += texture2D(uTex, vUv + uTexel * o).rgb * 2.0;
      }
      c += texture2D(uTex, vUv + uTexel * vec2(2.0, 0.0)).rgb + texture2D(uTex, vUv - uTexel * vec2(2.0, 0.0)).rgb;
      c += texture2D(uTex, vUv + uTexel * vec2(0.0, 2.0)).rgb + texture2D(uTex, vUv - uTexel * vec2(0.0, 2.0)).rgb;
      gl_FragColor = vec4(c / 16.0 * uWeight, 1.0);
    }`, { uTex: { value: null }, uTexel: { value: new THREE.Vector2() }, uWeight: { value: 1 } },
  { blending: THREE.AdditiveBlending, transparent: true });

  const blur = pass(/* glsl */ `
    varying vec2 vUv;
    uniform sampler2D uTex;
    uniform vec2 uStep;
    void main() {
      vec3 c = texture2D(uTex, vUv).rgb * 0.227;
      c += (texture2D(uTex, vUv + uStep * 1.385).rgb + texture2D(uTex, vUv - uStep * 1.385).rgb) * 0.316;
      c += (texture2D(uTex, vUv + uStep * 3.231).rgb + texture2D(uTex, vUv - uStep * 3.231).rgb) * 0.0702;
      gl_FragColor = vec4(c, 1.0);
    }`, { uTex: { value: null }, uStep: { value: new THREE.Vector2() } });

  const composite = pass(/* glsl */ `
    varying vec2 vUv;
    uniform sampler2D uScene, uDepth, uBloom, uSoft, uSofter;
    uniform float uBloomStrength, uExposure, uSaturation, uContrast, uVignette, uFocus, uTilt, uNear, uFar, uFlash, uTime;
    uniform vec3 uTint;
    vec3 rrt(vec3 v) {
      vec3 a = v * (v + 0.0245786) - 0.000090537;
      vec3 b = v * (0.983729 * v + 0.4329510) + 0.238081;
      return a / b;
    }
    vec3 aces(vec3 c) {
      const mat3 i = mat3(0.59719, 0.07600, 0.02840, 0.35458, 0.90834, 0.13383, 0.04823, 0.01566, 0.83777);
      const mat3 o = mat3(1.60475, -0.10208, -0.00327, -0.53108, 1.10813, -0.07276, -0.07367, -0.00605, 1.07602);
      return clamp(o * rrt(i * (c / 0.6)), 0.0, 1.0);
    }
    void main() {
      vec3 col = texture2D(uScene, vUv).rgb;
      if (uTilt > 0.0) {
        float d = texture2D(uDepth, vUv).x;
        if (d < 0.99999) {
          float z = (uNear * uFar) / (uFar - d * (uFar - uNear));
          float rel = abs(z - uFocus) / uFocus;
          float coc = smoothstep(0.16, 0.75, rel);
          coc = max(coc, smoothstep(0.3, 0.52, abs(vUv.y - 0.48)) * 0.55);
          coc *= uTilt;
          col = mix(col, texture2D(uSoft, vUv).rgb, clamp(coc * 2.0, 0.0, 1.0));
          col = mix(col, texture2D(uSofter, vUv).rgb, clamp(coc * 2.0 - 1.0, 0.0, 1.0));
        }
      }
      col += texture2D(uBloom, vUv).rgb * uBloomStrength;
      col *= uExposure;
      col = aces(col);
      float l = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col = mix(vec3(l), col, uSaturation) * uTint;
      col = (col - 0.5) * uContrast + 0.5;
      vec2 q = vUv - 0.5;
      col *= 1.0 - uVignette * smoothstep(0.25, 0.85, length(q));
      col += vec3(0.45, 0.52, 0.7) * uFlash * 0.12;
      col = clamp(col, 0.0, 1.0);
      col = mix(col * 12.92, 1.055 * pow(col, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, col));
      col += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) / 255.0;
      gl_FragColor = vec4(col, 1.0);
    }`, {
    uScene: { value: null }, uDepth: { value: null }, uBloom: { value: null }, uSoft: { value: null }, uSofter: { value: null },
    uBloomStrength: { value: 0.5 }, uExposure: { value: 1 }, uSaturation: { value: 1 }, uContrast: { value: 1.03 },
    uVignette: { value: 0.28 }, uFocus: { value: 200 }, uTilt: { value: 0.8 }, uNear: { value: 1 }, uFar: { value: 3000 },
    uFlash: { value: 0 }, uTime: { value: 0 }, uTint: { value: new THREE.Color(1, 1, 1) },
  });

  const opts = { type: THREE.HalfFloatType, depthBuffer: false };
  const sceneTarget = new THREE.WebGLRenderTarget(4, 4, {
    type: THREE.HalfFloatType, samples: 4, depthTexture: new THREE.DepthTexture(4, 4),
  });
  const mips = Array.from({ length: 5 }, () => new THREE.WebGLRenderTarget(4, 4, opts));
  const soft = new THREE.WebGLRenderTarget(4, 4, opts);
  const softerA = new THREE.WebGLRenderTarget(4, 4, opts);
  const softerB = new THREE.WebGLRenderTarget(4, 4, opts);

  const draw = (material, target, clear = true) => {
    quad.material = material;
    renderer.setRenderTarget(target);
    if (clear) renderer.clear();
    renderer.render(scene, camera);
  };

  return {
    sceneTarget,
    uniforms: composite.uniforms,
    threshold: bright.uniforms.uThreshold,
    setSize(w, h) {
      sceneTarget.setSize(w, h);
      let mw = w, mh = h;
      for (const m of mips) {
        mw = Math.max(1, mw >> 1);
        mh = Math.max(1, mh >> 1);
        m.setSize(mw, mh);
      }
      soft.setSize(Math.max(1, w >> 1), Math.max(1, h >> 1));
      softerA.setSize(Math.max(1, w >> 2), Math.max(1, h >> 2));
      softerB.setSize(Math.max(1, w >> 2), Math.max(1, h >> 2));
    },
    render() {
      const u = composite.uniforms;
      // Bloom: threshold, walk down the mip chain, then add back up.
      bright.uniforms.uTex.value = sceneTarget.texture;
      bright.uniforms.uTexel.value.set(0.5 / sceneTarget.width, 0.5 / sceneTarget.height);
      draw(bright, mips[0]);
      for (let i = 1; i < mips.length; i++) {
        down.uniforms.uTex.value = mips[i - 1].texture;
        down.uniforms.uTexel.value.set(1 / mips[i - 1].width, 1 / mips[i - 1].height);
        draw(down, mips[i]);
      }
      for (let i = mips.length - 1; i > 0; i--) {
        up.uniforms.uTex.value = mips[i].texture;
        up.uniforms.uTexel.value.set(0.5 / mips[i].width, 0.5 / mips[i].height);
        up.uniforms.uWeight.value = 0.85;
        draw(up, mips[i - 1], false);
      }
      if (u.uTilt.value > 0) {
        down.uniforms.uTex.value = sceneTarget.texture;
        down.uniforms.uTexel.value.set(1 / sceneTarget.width, 1 / sceneTarget.height);
        draw(down, soft);
        down.uniforms.uTex.value = soft.texture;
        down.uniforms.uTexel.value.set(1 / soft.width, 1 / soft.height);
        draw(down, softerA);
        blur.uniforms.uTex.value = softerA.texture;
        blur.uniforms.uStep.value.set(1.1 / softerA.width, 0);
        draw(blur, softerB);
        blur.uniforms.uTex.value = softerB.texture;
        blur.uniforms.uStep.value.set(0, 1.1 / softerA.height);
        draw(blur, softerA);
      }
      u.uScene.value = sceneTarget.texture;
      u.uDepth.value = sceneTarget.depthTexture;
      u.uBloom.value = mips[0].texture;
      u.uSoft.value = soft.texture;
      u.uSofter.value = softerA.texture;
      draw(composite, null);
    },
  };
}
