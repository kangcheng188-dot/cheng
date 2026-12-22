// Procedural sky dome: gradient, sun or moon, stars, high cloud, a sea of
// cloud below the island, and the image-based reflections baked from it.
import * as THREE from 'three';

export function createSky(renderer, scene) {
  const uniforms = {
    uTime: { value: 0 },
    uZenith: { value: new THREE.Color() },
    uHorizon: { value: new THREE.Color() },
    uBottom: { value: new THREE.Color() },
    uSea: { value: new THREE.Color() },
    uCloudTint: { value: new THREE.Color() },
    uSunColor: { value: new THREE.Color() },
    uGlow: { value: new THREE.Color() },
    uSunDir: { value: new THREE.Vector3(0, 1, 0) },
    uDisc: { value: 1 },
    uMoon: { value: 0 },
    uStars: { value: 0 },
    uCloud: { value: 0.3 },
    uFlash: { value: 0 },
  };
  const material = new THREE.ShaderMaterial({
    uniforms,
    side: THREE.BackSide,
    depthWrite: false,
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = position;
        vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        gl_Position = p.xyww;
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vDir;
      uniform float uTime, uDisc, uMoon, uStars, uCloud, uFlash;
      uniform vec3 uZenith, uHorizon, uBottom, uSea, uCloudTint, uSunColor, uGlow, uSunDir;
      float h31(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
      float noise(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        float a = h31(vec3(i, 1.0)), b = h31(vec3(i + vec2(1.0, 0.0), 1.0));
        float c = h31(vec3(i + vec2(0.0, 1.0), 1.0)), d = h31(vec3(i + vec2(1.0, 1.0), 1.0));
        return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
      }
      float fbm(vec2 p) {
        float v = 0.0, a = 0.5;
        for (int i = 0; i < 4; i++) { v += noise(p) * a; p = p * 2.03 + 11.7; a *= 0.5; }
        return v / 0.9375;
      }
      void main() {
        vec3 d = normalize(vDir);
        float h = d.y;
        vec3 col = h > 0.0
          ? mix(uHorizon, uZenith, pow(clamp(h * 1.25, 0.0, 1.0), 0.65))
          : mix(uHorizon, uBottom, pow(clamp(-h * 1.7, 0.0, 1.0), 0.7));
        float n = 0.5;
        if (h > -0.04) {
          vec2 uv = d.xz / (h + 0.22) * 1.5 + vec2(uTime * 0.012, uTime * 0.004);
          n = fbm(uv);
          float c = smoothstep(0.92 - uCloud * 0.72, 1.12 - uCloud * 0.5, n + 0.12);
          float shade = fbm(uv * 1.9 + 4.0);
          col = mix(col, uCloudTint * (0.78 + shade * 0.45), c * smoothstep(-0.04, 0.22, h) * 0.9);
        } else {
          vec2 uv = d.xz / (0.3 - h) * 2.2 + vec2(uTime * 0.008, 0.0);
          n = fbm(uv);
          float c = smoothstep(0.46, 0.78, n);
          col = mix(col, uSea * (0.85 + 0.3 * fbm(uv * 2.3)), c * smoothstep(0.04, 0.3, -h) * 0.75);
        }
        float s = max(dot(d, uSunDir), 0.0);
        float disc = smoothstep(0.99935, 0.99958, s);
        if (uMoon > 0.5) {
          vec3 side = normalize(cross(uSunDir, vec3(0.0, 1.0, 0.0)));
          vec3 up = cross(side, uSunDir);
          vec2 m = vec2(dot(d, side), dot(d, up)) * 55.0;
          float crater = 0.72 + 0.4 * fbm(m * 2.2 + 3.0);
          col = mix(col, uSunColor * crater * 1.5, disc * uDisc);
          col += uSunColor * (pow(s, 600.0) * 0.18 + pow(s, 30.0) * 0.07) * uDisc;
        } else {
          col += uSunColor * (disc * 7.0 + pow(s, 500.0) * 0.8 + pow(s, 14.0) * 0.26) * uDisc;
        }
        if (uStars > 0.01 && h > -0.25) {
          vec3 q = d * 190.0;
          vec3 cellId = floor(q);
          float r = h31(cellId);
          if (r > 0.988) {
            float dist = length(fract(q) - 0.5);
            float tw = 0.65 + 0.35 * sin(uTime * 2.2 + r * 900.0);
            col += vec3(0.85, 0.92, 1.0) * uStars * tw * smoothstep(0.42, 0.05, dist) * (r - 0.988) * 190.0 * smoothstep(-0.25, 0.1, h);
          }
        }
        col += uGlow * pow(1.0 - min(abs(h), 1.0), 7.0);
        col += vec3(0.5, 0.58, 0.82) * uFlash * (0.25 + 1.1 * n * n);
        gl_FragColor = vec4(col, 1.0);
      }`,
  });
  const geometry = new THREE.SphereGeometry(900, 48, 24);
  const dome = new THREE.Mesh(geometry, material);
  dome.frustumCulled = false;
  dome.renderOrder = -10;
  dome.onBeforeRender = (r, s, camera) => {
    dome.position.copy(camera.position);
    dome.updateMatrixWorld();
  };
  scene.add(dome);

  // Separate tiny scene used to bake the sky into the reflection map.
  const envScene = new THREE.Scene();
  const envDome = new THREE.Mesh(geometry, material);
  envDome.scale.setScalar(0.05);
  envScene.add(envDome);
  const pmrem = new THREE.PMREMGenerator(renderer);
  let target = null;
  return {
    uniforms,
    dome,
    bake() {
      const next = pmrem.fromScene(envScene, 0, 0.1, 100, { size: 128 });
      scene.environment = next.texture;
      if (target) target.dispose();
      target = next;
    },
  };
}
