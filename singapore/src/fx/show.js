// Night-time spectacle: laser beams from the SkyPark and fireworks launched
// from two barges on the bay.
import * as THREE from 'three';
import { C, MAT } from '../voxel.js';
import { showColor, showPhase } from '../materials.js';
import { voxelModel, modelMesh } from '../actors/model.js';
import { DECK, deckShape } from '../world/mbs.js';
import { WATER_Y } from '../world/layout.js';
import { Particles } from './particles.js';

export function createBeams(scene) {
  const geo = new THREE.CylinderGeometry(1.7, 0.12, 120, 10, 1, true);
  geo.translate(0, 60, 0);
  const beams = [2, 12, 21, 30, 39, 48, 56].map((x, i) => {
    const uniforms = { uColor: { value: new THREE.Color() }, uPower: { value: 0 } };
    const material = new THREE.ShaderMaterial({
      uniforms,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      vertexShader: /* glsl */ `
        varying float vT;
        void main() { vT = position.y / 120.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: /* glsl */ `
        uniform vec3 uColor;
        uniform float uPower;
        varying float vT;
        void main() { gl_FragColor = vec4(uColor, uPower * pow(1.0 - vT, 2.2)); }`,
    });
    const mesh = new THREE.Mesh(geo, material);
    mesh.position.set(x, DECK.y + 1, deckShape(x).zc);
    mesh.visible = false;
    scene.add(mesh);
    return { mesh, uniforms, i, x };
  });
  return {
    update(time, night, rain) {
      const power = Math.max(0, night - 0.55) / 0.45 * (1 - rain);
      for (const b of beams) {
        b.mesh.visible = power > 0.01;
        if (!b.mesh.visible) continue;
        const fan = (b.i - 3) / 3;
        b.mesh.rotation.z = -fan * 0.5 + Math.sin(time * 0.45 + b.i * 0.7) * 0.42;
        b.mesh.rotation.x = 0.34 + Math.sin(time * 0.31 + b.i * 1.3) * 0.3;
        showColor(showPhase(time, b.x, 56) + b.i * 0.04, b.uniforms.uColor.value).multiplyScalar(1.7);
        b.uniforms.uPower.value = power * 0.34;
      }
    },
  };
}

const HUES = [0xff3b6b, 0xffc23d, 0x3de0ff, 0x8a6bff, 0x59ff9a, 0xffffff, 0xff7a2f];

export function createFireworks(scene, light) {
  // Low, dark launch pontoons: barely there until the show begins.
  const barge = voxelModel(0.36, [-8, 0, -5, 8, 6, 5], (v) => {
    v.box(-6, 0, -3, 6, 1, 3, C(0x26313c));
    v.box(-7, 0, -2, 7, 1, 2, C(0x26313c));
    for (let x = -4; x <= 4; x += 2) for (const z of [-1, 1]) v.box(x, 2, z, x, 2 + (x & 2) / 2, z, C(0x48525e, MAT.METAL));
    for (const x of [-6, 6]) v.set(x, 2, 0, C(0xffb347, MAT.LAMP));
  });
  const spots = [[5, 10], [13, 25]];
  for (const [x, z] of spots) {
    const m = modelMesh(barge);
    m.position.set(x, WATER_Y - 0.4, z);
    scene.add(m);
  }
  const material = new THREE.MeshBasicMaterial({ fog: false });
  const sparks = new Particles(scene, 2600, material, { gravity: -6.5, drag: 0.95, fade: 'spark' });
  const trails = new Particles(scene, 700, material, { gravity: -2, drag: 1.5, fade: 'shrink' });
  const rockets = [];
  const queue = [];
  let clock = 0, auto = 9, flash = 0;
  let onBurst = null;

  const launch = () => {
    const [x, z] = spots[Math.random() < 0.5 ? 0 : 1];
    rockets.push({
      x: x + (Math.random() - 0.5) * 3, y: WATER_Y + 1.5, z: z + (Math.random() - 0.5) * 2,
      vx: (Math.random() - 0.5) * 9, vy: 55 + Math.random() * 13, vz: (Math.random() - 0.5) * 9,
      hue: HUES[Math.floor(Math.random() * HUES.length)], trail: 0,
    });
  };
  const burst = (r) => {
    const ring = Math.random() < 0.22;
    const second = HUES[Math.floor(Math.random() * HUES.length)];
    const n = ring ? 110 : 190;
    const speed = 22 + Math.random() * 11;
    const tilt = Math.random() * 1.2;
    for (let i = 0; i < n; i++) {
      let dx, dy, dz, v = speed;
      if (ring) {
        const a = (i / n) * Math.PI * 2;
        dx = Math.cos(a); dy = Math.sin(a) * Math.cos(tilt); dz = Math.sin(a) * Math.sin(tilt);
      } else {
        dy = 1 - (2 * (i + 0.5)) / n;
        const s = Math.sqrt(1 - dy * dy), a = i * 2.39996;
        dx = Math.cos(a) * s; dz = Math.sin(a) * s;
        v *= i % 3 === 0 ? 0.55 : 0.92 + Math.random() * 0.14;
      }
      sparks.spawn(r.x, r.y, r.z, dx * v, dy * v, dz * v, 1.6 + Math.random() * 0.9, i % 3 === 0 ? 0.72 : 0.92,
        i % 3 === 0 ? second : r.hue, 1.9);
    }
    flash = 1;
    light.color.set(r.hue);
    light.position.set(r.x, r.y - 12, r.z);
    if (onBurst) onBurst();
  };

  return {
    voxels: barge.voxels * 2,
    set onBurst(fn) { onBurst = fn; },
    celebrate(seconds = 14) {
      const n = Math.round(seconds * 2.3);
      for (let i = 0; i < n; i++) queue.push(clock + (i / n) * seconds + Math.random() * 0.25);
      // Grand finale.
      for (let i = 0; i < 9; i++) queue.push(clock + seconds + 0.5 + i * 0.09);
      queue.sort((a, b) => a - b);
    },
    update(dt, night, rain) {
      clock += dt;
      if (night > 0.9 && rain < 0.1) {
        auto -= dt;
        if (auto <= 0) {
          auto = 26 + Math.random() * 10;
          this.celebrate(6);
        }
      }
      while (queue.length && queue[0] <= clock) { queue.shift(); launch(); }
      for (let i = rockets.length - 1; i >= 0; i--) {
        const r = rockets[i];
        r.vy -= 19 * dt;
        r.x += r.vx * dt; r.y += r.vy * dt; r.z += r.vz * dt;
        r.trail += dt;
        if (r.trail > 0.025) {
          r.trail = 0;
          trails.spawn(r.x, r.y, r.z, (Math.random() - 0.5) * 2, -2, (Math.random() - 0.5) * 2, 0.55, 0.4, 0xffc070, 2.5);
        }
        if (r.vy < 5) {
          burst(r);
          rockets.splice(i, 1);
        }
      }
      sparks.update(dt);
      trails.update(dt);
      flash = Math.max(0, flash - dt * 2.2);
      light.intensity = flash * 2600;
    },
  };
}
