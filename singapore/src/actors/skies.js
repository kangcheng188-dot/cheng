// Airliners, a red-and-white aerobatic flypast, egrets and drifting clouds.
import * as THREE from 'three';
import { C, MAT } from '../voxel.js';
import { mulberry32, noise2 } from '../util.js';
import { voxelModel, modelMesh, instanced, place, yawOf } from './model.js';

export function createAircraft(scene, smoke) {
  const rand = mulberry32(747);
  const liner = voxelModel(0.5, [-18, -4, -18, 18, 10, 18], (v) => {
    const white = C(0xf5f7fa, MAT.METAL), navy = C(0x1d2a5b), gold = C(0xd9a93e, MAT.METAL), grey = C(0xaeb7c2, MAT.METAL);
    for (let x = -14; x <= 15; x++) {
      const r = x > 10 ? 2.6 - (x - 10) * 0.42 : x < -8 ? 2.6 - (-8 - x) * 0.3 : 2.6;
      v.ellipsoid(x, 0, 0, 0.6, r, r, white);
    }
    for (let x = -10; x <= 10; x += 2) for (const z of [-3, 3]) v.set(x, 1, Math.sign(z) * 2, C(0xbfe6ff, MAT.WINDOW));
    v.box(12, 1, -1, 13, 1, 1, C(0x233250, MAT.METAL));
    v.box(-10, -1, -2, 10, -1, 2, navy);
    for (let z = 3; z <= 16; z++) {
      const x = 3 - Math.round((z - 2) * 0.65);
      const w = Math.max(1, 6 - Math.floor(z / 3));
      for (const s of [-1, 1]) v.box(x - w, -1, s * z, x, -1, s * z, grey);
    }
    for (const s of [-1, 1]) {
      v.box(-1, -3, s * 7 - 1, 4, -2, s * 7, white);
      v.box(5, -3, s * 7 - 1, 5, -2, s * 7, navy);
      v.box(-5, -1, s * 16, -4, 1, s * 16, navy);
      for (let z = 2; z <= 6; z++) v.box(-14 - Math.floor(z / 3), 1, s * z, -11 - Math.floor(z / 2), 1, s * z, grey);
    }
    for (let y = 2; y <= 8; y++) v.box(-12 - Math.floor(y * 0.6), y, 0, -10 - y, y, 0, y === 5 ? gold : navy);
  });
  const nav = (color) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.7, 0.7), new THREE.MeshBasicMaterial({ color }));
    m.material.color.multiplyScalar(4);
    return m;
  };
  const plane = modelMesh(liner, false);
  const lights = [nav(0xff2030), nav(0x20ff50), nav(0xffffff)];
  lights[0].position.set(-2.4, -0.4, -8.2);
  lights[1].position.set(-2.4, -0.4, 8.2);
  lights[2].position.set(-9, 4.4, 0);
  lights.forEach((l) => plane.add(l));
  plane.visible = false;
  scene.add(plane);

  const jet = voxelModel(0.34, [-10, -2, -8, 10, 6, 8], (v) => {
    const red = C(0xe02b34), white = C(0xf8f8f8);
    v.box(-6, 0, -1, 6, 0, 0, red);
    v.box(7, 0, 0, 9, 0, 0, white);
    v.box(1, 1, 0, 3, 1, 0, C(0x2a4064, MAT.METAL));
    for (let z = 1; z <= 6; z++) for (const s of [-1, 1]) v.box(-3 - Math.floor(z / 2), 0, s * z + (s < 0 ? -1 : 0), 2 - z, 0, s * z + (s < 0 ? -1 : 0), z > 4 ? white : red);
    for (let y = 1; y <= 3; y++) v.box(-7 - Math.floor(y / 2), y, 0, -5 - y, y, 0, y > 2 ? white : red);
  });
  const jets = instanced(jet, 5, false);
  jets.visible = false;
  scene.add(jets);

  let wait = 5, flight = null, show = null;
  const from = new THREE.Vector3(), to = new THREE.Vector3();

  return {
    voxels: liner.voxels + jet.voxels * 5,
    flypast() {
      show = { t: 0, side: rand() > 0.5 ? 1 : -1 };
      jets.visible = true;
    },
    update(dt, time, env) {
      if (!flight) {
        wait -= dt;
        if (wait <= 0) {
          const a = rand() * Math.PI * 2;
          const off = (rand() - 0.5) * 120;
          from.set(Math.cos(a) * 340 - Math.sin(a) * off, 78 + rand() * 22, Math.sin(a) * 340 + Math.cos(a) * off);
          to.set(-Math.cos(a) * 340 - Math.sin(a) * off, from.y + (rand() - 0.5) * 16, -Math.sin(a) * 340 + Math.cos(a) * off);
          flight = { t: 0, duration: 24, puff: 0 };
          plane.visible = true;
        }
      } else {
        flight.t += dt / flight.duration;
        plane.position.lerpVectors(from, to, flight.t);
        const dx = to.x - from.x, dz = to.z - from.z;
        plane.rotation.set(Math.sin(time * 0.6) * 0.03, yawOf(dx, dz), Math.atan2(to.y - from.y, Math.hypot(dx, dz)), 'YZX');
        flight.puff -= dt;
        if (flight.puff <= 0 && env.night < 0.6 && env.rain < 0.4) {
          flight.puff = 0.07;
          const l = Math.hypot(dx, dz);
          for (const s of [-1, 1]) {
            smoke.spawn(plane.position.x - (dx / l) * 6 - (dz / l) * s * 3.5, plane.position.y - 1,
              plane.position.z - (dz / l) * 6 + (dx / l) * s * 3.5, 0, 0, 0, 4.5, 0.9);
          }
        }
        lights[2].visible = (time * 1.4) % 1 < 0.12;
        lights[0].visible = lights[1].visible = env.night > 0.2 || env.rain > 0.3;
        if (flight.t >= 1) {
          flight = null;
          plane.visible = false;
          wait = 9 + rand() * 14;
        }
      }
      if (show) {
        show.t += dt / 11;
        const s = show.side;
        const u = show.t * 2 - 1;
        const cx = s * u * 290, cz = -u * u * 30 + 20, cy = 76 + u * u * 26;
        const dx = s * 290, dz = -u * 60, dy = u * 52;
        const l = Math.hypot(dx, dz);
        const form = [[0, 0], [-6, -5], [-6, 5], [-12, -10], [-12, 10]];
        form.forEach(([back, side], i) => {
          const x = cx + (dx / l) * back - (dz / l) * side;
          const z = cz + (dz / l) * back + (dx / l) * side;
          place(jets, i, x, cy, z, yawOf(dx, dz), Math.atan2(dy, l), Math.sin(show.t * 6) * 0.2);
          smoke.spawn(x - (dx / l) * 3, cy, z - (dz / l) * 3, 0, -0.2, 0, 5, 1.15, i % 2 ? 0xffffff : 0xff3b46);
        });
        jets.instanceMatrix.needsUpdate = true;
        if (show.t >= 1) {
          show = null;
          jets.visible = false;
        }
      }
    },
  };
}

export function createBirds(scene) {
  const body = voxelModel(0.22, [-4, -1, -2, 4, 2, 2], (v) => {
    v.box(-2, 0, 0, 2, 0, 0, C(0xfdfdfa));
    v.set(3, 1, 0, C(0xfdfdfa));
    v.set(4, 1, 0, C(0xffb02e));
    v.set(-3, 0, 0, C(0xe4e4de));
  });
  const wing = voxelModel(0.22, [-2, -1, -1, 2, 1, 7], (v) => {
    v.box(-1, 0, 0, 0, 0, 3, C(0xfdfdfa));
    v.box(-1, 0, 4, -1, 0, 5, C(0xd5d8d8));
  });
  const flocks = [
    { x: 40, y: 45, z: 20, r: 36, speed: 0.19, n: 9 },
    { x: -45, y: 34, z: 30, r: 28, speed: -0.23, n: 7 },
  ];
  const total = flocks.reduce((s, f) => s + f.n, 0);
  const bodies = instanced(body, total, false);
  const wings = instanced(wing, total * 2, false);
  scene.add(bodies, wings);
  return {
    voxels: (body.voxels + wing.voxels * 2) * total,
    update(dt, time, env) {
      const show = env.night < 0.5 && env.rain < 0.3;
      bodies.visible = wings.visible = show;
      if (!show) return;
      let n = 0;
      for (const f of flocks) {
        for (let i = 0; i < f.n; i++) {
          const rank = Math.ceil(i / 2), side = i % 2 ? 1 : -1;
          const a = time * f.speed - rank * (2.6 / f.r) * Math.sign(f.speed);
          const r = f.r + side * rank * 1.8;
          const x = f.x + Math.cos(a) * r, z = f.z + Math.sin(a) * r;
          const y = f.y + Math.sin(time * 0.7 + i) * 1.2;
          const yaw = yawOf(-Math.sin(a) * f.speed, Math.cos(a) * f.speed);
          place(bodies, n, x, y, z, yaw);
          const flap = Math.sin(time * 7 + i * 0.9) * 0.75;
          place(wings, n * 2, x, y + 0.1, z, yaw, 0, -flap);
          // The second wing is the first one turned about to face the other way.
          place(wings, n * 2 + 1, x, y + 0.1, z, yaw + Math.PI, 0, -flap);
          n++;
        }
      }
      bodies.instanceMatrix.needsUpdate = true;
      wings.instanceMatrix.needsUpdate = true;
    },
  };
}

export function createClouds(scene) {
  const rand = mulberry32(99);
  const shapes = [0, 1, 2, 3].map((k) => voxelModel(1.5, [-12, -4, -8, 12, 8, 8], (v) => {
    const white = C(0xffffff);
    const lumps = [[0, 0, 0, 7, 3, 4.5], [-6, -0.5, 1, 4.5, 2.2, 3.5], [6, -0.5, -1, 5, 2.4, 3.5], [1, 2.2, 0, 4, 3, 3], [-3, 1.4, -1, 3.5, 2.6, 2.8]];
    for (const [x, y, z, rx, ry, rz] of lumps) {
      const j = 0.8 + noise2(x + k * 7, z + k * 3) * 0.5;
      v.ellipsoid(x + (k - 1.5), y, z, rx * j, ry * j, rz * j, white);
    }
    // Flat, level bases.
    for (let x = -12; x <= 12; x++) for (let z = -8; z <= 8; z++) for (let y = -4; y <= -2; y++) v.set(x, y, z, 0);
  }));
  const material = new THREE.MeshLambertMaterial({ color: 0xffffff, transparent: false });
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 aColor;\nvarying float vAO;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvAO = aColor.a;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vAO;')
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= mix(0.72, 1.0, vAO);');
  };
  const clouds = [];
  const add = (radius, angle, y, scale, storm) => {
    const shape = Math.floor(rand() * 4);
    const mesh = new THREE.Mesh(shapes[shape].geometry, material);
    mesh.scale.setScalar(scale);
    scene.add(mesh);
    clouds.push({ mesh, radius, angle, y, scale, storm, shape, speed: 0.006 + rand() * 0.008, phase: rand() * 9 });
  };
  // A loose ring around the island, a few tucked underneath.
  for (let i = 0; i < 15; i++) add(185 + rand() * 95, (i / 15) * Math.PI * 2 + rand() * 0.3, -18 + rand() * 75, 0.5 + rand() * 0.65, false);
  for (let i = 0; i < 9; i++) add(75 + rand() * 120, (i / 9) * Math.PI * 2 + rand(), -88 - rand() * 40, 0.6 + rand() * 0.7, false);
  // Extra thunderheads that only gather for the storm.
  for (let i = 0; i < 18; i++) add(215 + rand() * 130, (i / 18) * Math.PI * 2 + rand() * 0.3, 20 + rand() * 95, 1.0 + rand() * 0.8, true);

  return {
    voxels: clouds.reduce((s, c) => s + shapes[c.shape].voxels, 0),
    material,
    update(dt, time, env) {
      material.color.copy(env.cloudColor);
      material.emissive.copy(env.cloudGlow);
      for (const c of clouds) {
        c.angle += c.speed * dt * (1 + env.wind * 2);
        const grow = c.storm ? env.rain : 1;
        c.mesh.visible = grow > 0.02;
        c.mesh.scale.setScalar(c.scale * grow);
        c.mesh.position.set(Math.cos(c.angle) * c.radius, c.y + Math.sin(time * 0.2 + c.phase) * 1.6, Math.sin(c.angle) * c.radius);
      }
    },
  };
}
