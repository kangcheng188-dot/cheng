// The bay, river and lake: rippling normals, a true planar reflection of the
// city, shore foam, rain rings, and the waterfall where the river leaves the
// island.
import * as THREE from 'three';
import { U } from '../materials.js';
import { isWater, WATER_Y, RIVER } from '../world/layout.js';

const X0 = -128, Z0 = -100, W = 256, H = 200;

function waterGrid() {
  const grid = new Uint8Array(W * H);
  for (let k = 0; k < H; k++)
    for (let i = 0; i < W; i++) grid[i + k * W] = isWater(X0 + i, Z0 + k) ? 1 : 0;
  return grid;
}

// Distance from each water cell to the nearest shore, for shallows and foam.
function shoreTexture(grid) {
  const dist = new Float32Array(W * H).fill(99);
  for (let i = 0; i < W * H; i++) if (!grid[i]) dist[i] = 0;
  const relax = (i, k, di, dk, cost) => {
    const a = i + di, b = k + dk;
    if (a < 0 || b < 0 || a >= W || b >= H) return;
    const v = dist[a + b * W] + cost;
    if (v < dist[i + k * W]) dist[i + k * W] = v;
  };
  for (let k = 0; k < H; k++)
    for (let i = 0; i < W; i++) { relax(i, k, -1, 0, 1); relax(i, k, 0, -1, 1); relax(i, k, -1, -1, 1.41); relax(i, k, 1, -1, 1.41); }
  for (let k = H - 1; k >= 0; k--)
    for (let i = W - 1; i >= 0; i--) { relax(i, k, 1, 0, 1); relax(i, k, 0, 1, 1); relax(i, k, 1, 1, 1.41); relax(i, k, -1, 1, 1.41); }
  const bytes = new Uint8Array(W * H * 4);
  for (let i = 0; i < W * H; i++) {
    const v = Math.min(255, (dist[i] / 8) * 255);
    bytes.set([v, v, v, 255], i * 4);
  }
  const tex = new THREE.DataTexture(bytes, W, H, THREE.RGBAFormat);
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

function surfaceGeometry(grid) {
  const pos = [], nor = [], idx = [];
  let n = 0;
  for (let k = 0; k < H; k++) {
    for (let i = 0; i < W; i++) {
      if (!grid[i + k * W]) continue;
      let w = 1;
      while (i + w < W && grid[i + w + k * W]) w++;
      const x = X0 + i, z = Z0 + k;
      pos.push(x, WATER_Y, z, x, WATER_Y, z + 1, x + w, WATER_Y, z + 1, x + w, WATER_Y, z);
      for (let q = 0; q < 4; q++) nor.push(0, 1, 0);
      idx.push(n, n + 1, n + 2, n, n + 2, n + 3);
      n += 4;
      i += w - 1;
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setIndex(idx);
  return g;
}

export function createWater(renderer, scene) {
  const grid = waterGrid();
  const uniforms = {
    uTime: U.uTime,
    uNight: U.uNight,
    uRain: { value: 0 },
    uWind: U.uWind,
    uDeep: { value: new THREE.Color() },
    uShallow: { value: new THREE.Color() },
    uGlint: { value: new THREE.Color() },
    uShore: { value: shoreTexture(grid) },
    uReflection: { value: null },
    uReflMatrix: { value: new THREE.Matrix4() },
  };
  const material = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.24, metalness: 0 });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform mat4 uReflMatrix;\nvarying vec3 vW;\nvarying vec4 vRefl;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vec4 wpos = modelMatrix * vec4(transformed, 1.0);
        vW = wpos.xyz;
        vRefl = uReflMatrix * wpos;`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', /* glsl */ `#include <common>
        varying vec3 vW;
        varying vec4 vRefl;
        uniform float uTime, uRain, uWind, uNight;
        uniform vec3 uDeep, uShallow, uGlint;
        uniform sampler2D uShore, uReflection;
        float whash(vec2 p) { p = fract(p * vec2(0.3183099, 0.3678794)); p += dot(p, p.yx + 19.19); return fract((p.x + p.y) * p.x * 7.13); }
        float wnoise(vec2 p) {
          vec2 i = floor(p), f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          return mix(mix(whash(i), whash(i + vec2(1.0, 0.0)), f.x), mix(whash(i + vec2(0.0, 1.0)), whash(i + vec2(1.0, 1.0)), f.x), f.y);
        }
        vec2 wave(vec2 p, vec2 dir, float k, float speed, float amp) {
          return dir * cos(dot(dir, p) * k + uTime * speed) * amp;
        }
        vec2 waterGradient(vec2 p) {
          float a = 0.6 + uWind * 1.3;
          vec2 g = wave(p, vec2(0.89, 0.45), 0.62, 1.3, 0.035) + wave(p, vec2(-0.36, 0.93), 1.05, 1.9, 0.03)
            + wave(p, vec2(0.6, -0.8), 1.9, 2.5, 0.022);
          vec2 q = p * 1.15 + vec2(uTime * 0.55, uTime * 0.32);
          float e = 0.12;
          float n0 = wnoise(q);
          g += vec2(wnoise(q + vec2(e, 0.0)) - n0, wnoise(q + vec2(0.0, e)) - n0) * 0.42;
          g *= a;
          if (uRain > 0.01) {
            for (int i = 0; i < 2; i++) {
              vec2 s = p * 0.62 + float(i) * vec2(0.5, 0.37);
              vec2 c = floor(s);
              float r0 = whash(c + float(i) * 7.3);
              vec2 centre = c + 0.3 + 0.4 * vec2(whash(c + 1.7), whash(c + 5.1));
              float phase = fract(uTime * 1.3 + r0);
              vec2 v = s - centre;
              float len = length(v) + 1e-4;
              float x = (len - phase * 0.42) * 30.0;
              g += (v / len) * sin(x) * exp(-abs(x) * 0.45) * (1.0 - phase) * 0.55 * uRain;
            }
          }
          return g;
        }`)
      .replace('#include <color_fragment>', /* glsl */ `#include <color_fragment>
        float shore = texture2D(uShore, (vW.xz - vec2(${X0}.0, ${Z0}.0)) / vec2(${W}.0, ${H}.0)).r * 8.0;
        vec3 body = mix(uShallow, uDeep, smoothstep(0.8, 6.0, shore));
        float lap = sin(vW.x * 1.7 + uTime * 1.6) * 0.16 + sin(vW.z * 2.1 - uTime * 1.3) * 0.16;
        float foam = 1.0 - smoothstep(0.55, 1.15, shore + lap);
        diffuseColor.rgb = mix(body, vec3(0.62, 0.78, 0.8), foam * 0.6);
        vec2 grad = waterGradient(vW.xz);
        vec3 nW = normalize(vec3(-grad.x, 1.0, -grad.y));`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        normal = normalize((viewMatrix * vec4(nW, 0.0)).xyz);`)
      // The planar reflection replaces the generic sky-only one.
      .replace('#include <lights_fragment_maps>', '#include <lights_fragment_maps>\nradiance = vec3(0.0);')
      .replace('#include <opaque_fragment>', /* glsl */ `
        vec3 view = normalize(cameraPosition - vW);
        float fres = 0.04 + 0.96 * pow(1.0 - clamp(dot(view, nW), 0.0, 1.0), 4.0);
        vec2 ruv = vRefl.xy / vRefl.w + nW.xz * 0.055;
        float smear = 0.0035 + uNight * 0.006 + uRain * 0.008;
        vec3 refl = texture2D(uReflection, ruv).rgb * 0.5
          + texture2D(uReflection, ruv + vec2(0.0, smear)).rgb * 0.25
          + texture2D(uReflection, ruv - vec2(0.0, smear * 2.0)).rgb * 0.25;
        float amount = clamp(0.11 + fres * 0.72 + uNight * 0.3, 0.0, 0.9) * (1.0 - foam * 0.6);
        outgoingLight = mix(outgoingLight, refl * vec3(0.86, 0.94, 1.0), amount);
        // Little square glints that wink on and off across the bay.
        vec2 tile = floor(vW.xz * 1.6 + vec2(uTime * 0.5, 0.0));
        float wink = smoothstep(0.94, 1.0, sin(uTime * 1.8 + whash(tile) * 44.0));
        outgoingLight += uGlint * wink * step(0.91, whash(tile + 13.0)) * (1.0 - uRain);
        #include <opaque_fragment>`);
  };
  const mesh = new THREE.Mesh(surfaceGeometry(grid), material);
  mesh.receiveShadow = true;
  mesh.layers.set(1);
  scene.add(mesh);

  // Planar reflection: render the city from a camera mirrored in the water.
  const target = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType });
  uniforms.uReflection.value = target.texture;
  const mirror = new THREE.PerspectiveCamera();
  const plane = new THREE.Plane(), clip = new THREE.Vector4(), q = new THREE.Vector4();
  const normal = new THREE.Vector3(0, 1, 0), surface = new THREE.Vector3(0, WATER_Y, 0);
  const view = new THREE.Vector3(), look = new THREE.Vector3(), aim = new THREE.Vector3(), rot = new THREE.Matrix4();

  function renderReflection(camera) {
    camera.updateMatrixWorld();
    view.setFromMatrixPosition(camera.matrixWorld);
    if (view.y < WATER_Y + 0.1) return;
    mirror.position.set(view.x, 2 * WATER_Y - view.y, view.z);
    rot.extractRotation(camera.matrixWorld);
    look.set(0, 0, -1).applyMatrix4(rot).add(view);
    aim.set(look.x, 2 * WATER_Y - look.y, look.z);
    mirror.up.set(0, 1, 0).applyMatrix4(rot).reflect(normal);
    mirror.lookAt(aim);
    mirror.far = camera.far;
    mirror.updateMatrixWorld();
    mirror.projectionMatrix.copy(camera.projectionMatrix);
    // The mirrored camera is left-right flipped, so an off-centre view is too.
    mirror.projectionMatrix.elements[8] *= -1;

    const m = uniforms.uReflMatrix.value;
    m.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
    m.multiply(mirror.projectionMatrix).multiply(mirror.matrixWorldInverse);

    // Oblique near plane so nothing below the surface leaks into the mirror.
    plane.setFromNormalAndCoplanarPoint(normal, surface).applyMatrix4(mirror.matrixWorldInverse);
    clip.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant);
    const p = mirror.projectionMatrix.elements;
    q.x = (Math.sign(clip.x) + p[8]) / p[0];
    q.y = (Math.sign(clip.y) + p[9]) / p[5];
    q.z = -1;
    q.w = (1 + p[10]) / p[14];
    clip.multiplyScalar(2 / clip.dot(q));
    p[2] = clip.x;
    p[6] = clip.y;
    p[10] = clip.z + 1;
    p[14] = clip.w;

    renderer.setRenderTarget(target);
    renderer.clear();
    renderer.render(scene, mirror);
  }

  return {
    uniforms,
    mesh,
    renderReflection,
    resize(width, height) { target.setSize(Math.max(4, Math.round(width)), Math.max(4, Math.round(height))); },
  };
}

// The river pouring off the western cliff.
export function createWaterfall(scene, spray) {
  const zMid = RIVER[RIVER.length - 1][1];
  const rows = [];
  for (let z = zMid - 8; z <= zMid + 8; z++) {
    for (let x = -130; x < -90; x++) {
      if (isWater(x, z)) { rows.push({ x, z }); break; }
    }
  }
  const DROP = 40, SEG = 30;
  const pos = [], uv = [], idx = [];
  let n = 0;
  for (const { x, z } of rows) {
    for (let j = 0; j <= SEG; j++) {
      const t = j / SEG;
      const out = Math.sqrt(t) * 5.5 - 0.15;
      pos.push(x - out, WATER_Y - t * DROP, z, x - out, WATER_Y - t * DROP, z + 1);
      uv.push(z, t, z + 1, t);
    }
    for (let j = 0; j < SEG; j++) {
      const a = n + j * 2;
      idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
    }
    n += (SEG + 1) * 2;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  const uniforms = { uTime: U.uTime, uColor: { value: new THREE.Color() }, uFoam: { value: new THREE.Color() } };
  const material = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `
      varying vec2 vUv;
      uniform float uTime;
      uniform vec3 uColor, uFoam;
      float h(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
      void main() {
        float t = vUv.y;
        // Blocky streaks, so the fall reads as voxels in motion.
        float col = floor(vUv.x * 2.0);
        float speed = 1.5 + h(vec2(col, 1.0)) * 0.8;
        float cell = floor((sqrt(t) * 9.0 - uTime * speed) * 3.0);
        float streak = h(vec2(col, cell));
        float white = step(0.62, streak) + (1.0 - smoothstep(0.0, 0.06, t));
        vec3 c = mix(uColor, uFoam, clamp(white, 0.0, 1.0));
        float alpha = (0.82 - smoothstep(0.35, 1.0, t) * 0.82) * (0.8 + 0.2 * streak);
        gl_FragColor = vec4(c, alpha);
      }`,
  });
  const mesh = new THREE.Mesh(g, material);
  mesh.renderOrder = 2;
  scene.add(mesh);
  let acc = 0;
  return {
    uniforms,
    update(dt) {
      acc += dt * 90;
      while (acc > 1) {
        acc -= 1;
        const r = rows[Math.floor(Math.random() * rows.length)];
        const t = 0.45 + Math.random() * 0.55;
        spray.spawn(r.x - Math.sqrt(t) * 5.5 - Math.random() * 1.5, WATER_Y - t * DROP, r.z + Math.random(),
          -0.5 - Math.random() * 1.5, -5 - Math.random() * 4, (Math.random() - 0.5) * 2.5, 0.8 + Math.random(), 0.5 + Math.random() * 0.5, 0xeafaff);
      }
    },
  };
}
