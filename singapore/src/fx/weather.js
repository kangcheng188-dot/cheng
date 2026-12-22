// Tropical downpour (animated entirely on the GPU) and forked lightning.
import * as THREE from 'three';
import { U } from '../materials.js';
import { mulberry32 } from '../util.js';
import { isWater, inIsland } from '../world/layout.js';

export function createRain(scene, splashes) {
  const COUNT = 9000;
  const base = new THREE.BoxGeometry(0.07, 1, 0.07);
  const g = new THREE.InstancedBufferGeometry();
  g.index = base.index;
  g.setAttribute('position', base.attributes.position);
  const rand = mulberry32(5);
  const seeds = new Float32Array(COUNT * 4);
  for (let i = 0; i < COUNT; i++) seeds.set([rand(), rand(), rand(), rand()], i * 4);
  g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seeds, 4));
  const uniforms = { uTime: U.uTime, uAmount: { value: 0 } };
  const material = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    vertexShader: /* glsl */ `
      attribute vec4 aSeed;
      uniform float uTime, uAmount;
      varying float vA;
      void main() {
        float speed = 62.0 + aSeed.w * 26.0;
        float y = mod(aSeed.y * 120.0 - uTime * speed, 120.0) - 12.0;
        vec3 origin = vec3(aSeed.x * 300.0 - 150.0, y, aSeed.z * 240.0 - 120.0);
        vec3 p = position;
        p.y *= 1.4 + aSeed.w * 1.6;
        p.x += p.y * 0.22;
        origin.x += y * 0.22;
        vA = step(aSeed.w, uAmount) * (0.55 + 0.45 * aSeed.x);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(origin + p, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform float uAmount;
      varying float vA;
      void main() {
        if (vA <= 0.0) discard;
        gl_FragColor = vec4(0.62, 0.74, 0.88, vA * 0.42 * uAmount);
      }`,
  });
  const mesh = new THREE.Mesh(g, material);
  mesh.frustumCulled = false;
  mesh.layers.set(1);
  mesh.visible = false;
  scene.add(mesh);
  let acc = 0;
  return {
    update(dt, rain) {
      mesh.visible = rain > 0.02;
      uniforms.uAmount.value = rain;
      if (rain < 0.1) return;
      // Drops bursting on the streets and roofs of the island.
      acc += dt * 420 * rain;
      while (acc > 1) {
        acc -= 1;
        const x = Math.random() * 220 - 110, z = Math.random() * 180 - 90;
        if (!inIsland(x, z) || isWater(Math.floor(x), Math.floor(z))) continue;
        splashes.spawn(x, 2.06, z, 0, 0, 0, 0.22, 0.5, 0xbfd6e8);
      }
    },
  };
}

export function createLightning(scene) {
  const material = new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 6, 9), fog: false });
  const geometry = new THREE.BoxGeometry(1, 1, 1);
  const bolt = new THREE.InstancedMesh(geometry, material, 240);
  bolt.frustumCulled = false;
  bolt.visible = false;
  scene.add(bolt);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
  const a = new THREE.Vector3(), b = new THREE.Vector3(), d = new THREE.Vector3(), mid = new THREE.Vector3(), s = new THREE.Vector3();

  let count = 0;
  function segment(from, to, width) {
    if (count >= 240) return;
    d.subVectors(to, from);
    const len = d.length();
    q.setFromUnitVectors(up, d.normalize());
    mid.addVectors(from, to).multiplyScalar(0.5);
    m.compose(mid, q, s.set(width, len + width * 0.5, width));
    bolt.setMatrixAt(count++, m);
  }
  function fork(x, y, z, endY, width, steps, branches) {
    a.set(x, y, z);
    const dy = (y - endY) / steps;
    for (let i = 0; i < steps; i++) {
      b.set(a.x + (Math.random() - 0.5) * 11, a.y - dy, a.z + (Math.random() - 0.5) * 11);
      segment(a.clone(), b.clone(), width * (1 - (i / steps) * 0.5));
      if (branches > 0 && Math.random() < 0.24) {
        const keep = a.clone();
        fork(b.x, b.y, b.z, b.y - 14 - Math.random() * 18, width * 0.45, 5, branches - 1);
        a.copy(keep);
        b.set(b.x, b.y, b.z);
      }
      a.copy(b);
    }
  }

  let wait = 1.2, age = 9, onStrike = null;
  const state = {
    flash: 0,
    set onStrike(fn) { onStrike = fn; },
    strike() { wait = 0; },
    update(dt, rain) {
      if (rain < 0.6) {
        bolt.visible = false;
        state.flash = Math.max(0, state.flash - dt * 6);
        return;
      }
      wait -= dt;
      age += dt;
      if (wait <= 0) {
        wait = 2.5 + Math.random() * 5.5;
        age = 0;
        count = 0;
        const angle = Math.random() * Math.PI * 2, radius = 50 + Math.random() * 90;
        const x = Math.cos(angle) * radius, z = -Math.abs(Math.sin(angle) * radius) + 20;
        fork(x, 118, z, 2, 0.9, 16, 1);
        bolt.count = count;
        bolt.instanceMatrix.needsUpdate = true;
        if (onStrike) onStrike(radius);
      }
      // A double flicker.
      const pulse = age < 0.08 ? 1 : age < 0.14 ? 0.2 : age < 0.24 ? 0.85 : Math.max(0, 0.5 - (age - 0.24) * 1.4);
      state.flash = pulse;
      bolt.visible = age < 0.26 && !(age > 0.08 && age < 0.14);
    },
  };
  return state;
}
