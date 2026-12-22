// Bumboats cruising the bay and river, dragon boats in training, and an otter
// family that treats Marina Bay as its own.
import * as THREE from 'three';
import { C, MAT } from '../voxel.js';
import { Path, spline } from '../util.js';
import { voxelModel, modelMesh, instanced, place, yawOf } from './model.js';
import { WATER_Y, GROUND_Y } from '../world/layout.js';

const BAY_LOOP = [
  [-18, -16], [-4, -13], [4, -11], [20, -5], [31, 9], [31, 24], [24, 37], [10, 50], [-4, 51], [-15, 40], [-20, 20], [-21, -4],
];
const RIVER_LOOP = [
  [-7, 30], [-19, 39], [-33, 39.5], [-46, 39.8], [-62, 39], [-78, 39], [-88, 40], [-78, 43], [-62, 42.8], [-46, 43.6],
  [-33, 43.5], [-19, 45], [-9, 52], [3, 50], [8, 40], [2, 32],
];
const DRAGON_LOOP = [[-2, -2], [12, 0], [23, 14], [20, 30], [8, 40], [-6, 34], [-12, 20], [-11, 6]];

function bumboat(roof, trim) {
  return voxelModel(0.34, [-12, -1, -6, 13, 12, 6], (v) => {
    const hull = C(0x6e3f24), hull2 = C(0x82492a), deck = C(0xc99760), r = C(roof), t = C(trim);
    for (let x = -9; x <= 10; x++) {
      const taper = x > 6 ? (x - 6) * 0.8 : x < -7 ? (-7 - x) * 0.8 : 0;
      const w = Math.round(3.6 - taper);
      const rise = x >= 8 ? x - 7 : x <= -8 ? 1 : 0;
      for (let z = -w; z <= w; z++) {
        v.set(x, 0, z, Math.abs(z) < w ? hull : 0);
        v.set(x, 1, z, hull);
        v.set(x, 2 + rise, z, Math.abs(z) === w ? t : deck);
        if (Math.abs(z) === w) for (let y = 1; y <= 1 + rise; y++) v.set(x, y, z, hull2);
      }
    }
    // Painted eyes so the boat can see where it is going.
    for (const z of [-3, 3]) { v.set(7, 2, z, C(0xffffff)); v.set(8, 2, z > 0 ? 2 : -2, C(0x151515)); }
    for (const x of [-6, -1, 4]) for (const z of [-3, 3]) v.box(x, 3, z, x, 6, z, C(0x4a2d1c));
    for (let x = -7; x <= 5; x++) {
      v.box(x, 7, -3, x, 7, 3, x % 4 === 0 ? t : r);
      v.box(x, 8, -2, x, 8, 2, r);
    }
    for (const x of [-4, -2, 1, 3]) {
      v.set(x, 3, x % 2 ? -1 : 1, C([0xe8504c, 0x3d7bd9, 0xf2b134, 0x36a269][(x + 4) % 4]));
      v.set(x, 4, x % 2 ? -1 : 1, C(0xe2b48c));
    }
    for (const x of [-7, 5]) for (const z of [-3, 3]) v.set(x, 6, z, C(0xff4a38, MAT.LAMP));
    for (const x of [-5, 0, 5]) for (const z of [-4, 4]) v.set(x, 1, z, C(0x1f2126));
    v.box(-9, 3, 0, -9, 7, 0, C(0x4a2d1c));
    v.box(-11, 6, 0, -10, 7, 0, C(0xee2536));
  });
}

export function createBoats(scene, wake) {
  const bay = new Path(spline(BAY_LOOP, true, 0.8).map(([x, z]) => [x, z]), true);
  const river = new Path(spline(RIVER_LOOP, true, 0.8).map(([x, z]) => [x, z]), true);
  const designs = [[0xd9483f, 0xffcc4d], [0xf2b134, 0x2a9d8f], [0x2a9d8f, 0xffe08a], [0x3d6fc4, 0xff7a59]];
  const fleet = [
    { path: bay, at: 0, speed: 3.2, design: 0 }, { path: bay, at: 0.34, speed: 3.2, design: 1 },
    { path: bay, at: 0.68, speed: 3.2, design: 2 }, { path: river, at: 0.08, speed: 2.7, design: 3 },
    { path: river, at: 0.58, speed: 2.7, design: 0 },
  ];
  const models = designs.map(([r, t]) => bumboat(r, t));
  const boats = fleet.map((f) => {
    const mesh = modelMesh(models[f.design]);
    scene.add(mesh);
    return { ...f, s: f.at * f.path.length, mesh, travelled: 0 };
  });
  const spheres = boats.map((b) => ({ center: b.mesh.position, radius: 3.5 }));

  // Dragon boats: a long hull, a drummer and ten paddlers in time.
  const dragon = (body, mane) => voxelModel(0.3, [-18, -1, -4, 19, 10, 4], (v) => {
    const b = C(body), g = C(mane), dk = C(0x2a2018);
    for (let x = -13; x <= 13; x++) {
      const w = Math.abs(x) > 10 ? 0 : 1;
      v.box(x, 0, -w, x, 1, w, b);
      if (x % 3 === 0) v.box(x, 1, -w, x, 1, w, g);
    }
    v.line([13, 1, 0], [15, 4, 0], b, 0.8);
    v.box(14, 4, -1, 17, 6, 1, b);
    v.box(16, 4, -1, 17, 4, 1, C(0xfff2d0));
    for (const z of [-1, 1]) { v.set(15, 6, z, C(0xffffff)); v.set(14, 7, z, g); v.set(13, 8, z, g); }
    v.box(12, 5, 0, 13, 6, 0, g);
    v.line([-13, 1, 0], [-16, 5, 0], g, 0.5);
    for (let i = 0; i < 5; i++) {
      for (const z of [-1, 1]) {
        const x = -8 + i * 4;
        v.box(x, 2, z, x, 3, z, C(i % 2 ? 0xf5f5f5 : mane));
        v.set(x, 4, z, C(0xd9a577));
        v.set(x, 5, z, dk);
      }
    }
    v.box(9, 2, 0, 10, 3, 0, C(0xd9483f));
    v.box(8, 2, 0, 8, 4, 0, C(0x8a5a34));
    v.set(8, 5, 0, C(0xd9a577));
  });
  const paddle = voxelModel(0.3, [-1, -8, -2, 1, 1, 2], (v) => {
    v.box(0, -4, 0, 0, 0, 0, C(0xc99760));
    v.box(0, -6, -1, 0, -5, 0, C(0xe8c27a));
  });
  const dpath = new Path(spline(DRAGON_LOOP, true, 0.8).map(([x, z]) => [x, z]), true);
  const dragons = [dragon(0xc93b34, 0xf4c542), dragon(0x23806e, 0xff9a3d)].map((m, i) => {
    const mesh = modelMesh(m);
    const paddles = instanced(paddle, 10);
    mesh.add(paddles);
    scene.add(mesh);
    return { mesh, paddles, s: i * 9 + 3, lane: i ? 1.6 : -1.2, travelled: 0, voxels: m.voxels };
  });

  // Otters: five swimming in file, two sunning themselves on the walk.
  const otterBody = (swim) => voxelModel(0.2, [-12, -1, -5, 10, 10, 5], (v) => {
    const fur = C(0x6a4630), dark = C(0x55361f), belly = C(0xc9a986), black = C(0x17100b);
    v.ellipsoid(-1, 2, 0, 6, 2.4, 2.6, fur);
    v.ellipsoid(-1, 1, 0, 5, 1.2, 2, belly);
    v.ellipsoid(5.5, 4, 0, 2.6, 2.4, 2.5, fur);
    v.box(7, 3, -1, 8, 4, 1, belly);
    v.set(9, 4, 0, black);
    for (const z of [-2, 2]) { v.set(7, 5, z > 0 ? 1 : -1, black); v.set(5, 6, z, dark); }
    v.line([-6, 2, 0], [-11, swim ? 2 : 1, 0], dark, 0.8);
    if (!swim) for (const x of [-4, 3]) for (const z of [-3, 3]) v.box(x, 0, z, x + 1, 0, z, dark);
  });
  const swimmer = otterBody(true), lounger = otterBody(false);
  const otterPath = new Path(spline([[-13, -20], [-2, -18], [2, -8], [-7, -3], [-10, 6], [-6, 15], [-14, 22], [-22, 18], [-18, 3], [-22, -12]], true, 0.5).map(([x, z]) => [x, z]), true);
  const otters = instanced(swimmer, 5);
  scene.add(otters);
  const resting = instanced(lounger, 2);
  scene.add(resting);
  place(resting, 0, -22.5, GROUND_Y, 13.8, -0.3);
  place(resting, 1, -20.8, GROUND_Y, 14.6, 2.6, 0, 0, 0.85);
  const otterSpheres = Array.from({ length: 6 }, () => ({ center: new THREE.Vector3(), radius: 2 }));
  otterSpheres[5].center.set(-21.7, GROUND_Y + 0.8, 14.2);
  let otterS = 0;

  const p = { x: 0, y: 0, z: 0 };
  const voxels = boats.reduce((s, b) => s + models[b.design].voxels, 0) +
    dragons.reduce((s, d) => s + d.voxels + paddle.voxels * 10, 0) + swimmer.voxels * 5 + lounger.voxels * 2;

  return {
    voxels,
    spheres,
    otterSpheres,
    update(dt, time, env) {
      const chop = 1 + env.rain * 2.5;
      for (const b of boats) {
        const step = b.speed * dt;
        b.s += step;
        b.travelled += step;
        const d = b.path.sample(b.s, p);
        b.mesh.position.set(p.x, WATER_Y - 0.25 + Math.sin(time * 1.8 + b.at * 20) * 0.07 * chop, p.z);
        b.mesh.rotation.set(Math.sin(time * 1.3 + b.at * 9) * 0.025 * chop, yawOf(d[0], d[2]), Math.sin(time * 1.1 + b.at * 7) * 0.015 * chop, 'YZX');
        if (b.travelled > 0.55) {
          b.travelled = 0;
          for (const side of [-1, 1]) {
            wake.spawn(p.x - d[0] * 3.2 - d[2] * side * 0.7, WATER_Y + 0.03, p.z - d[2] * 3.2 + d[0] * side * 0.7,
              -d[2] * side * 0.5, 0, d[0] * side * 0.5, 2.4, 0.34);
          }
        }
      }
      for (const d of dragons) {
        const stroke = Math.sin(time * 4.2);
        const step = (3.4 + stroke * 1.6) * dt;
        d.s += step;
        d.travelled += step;
        const dir = dpath.sample(d.s, p);
        const x = p.x - dir[2] * d.lane, z = p.z + dir[0] * d.lane;
        d.mesh.position.set(x, WATER_Y - 0.12, z);
        d.mesh.rotation.y = yawOf(dir[0], dir[2]);
        for (let i = 0; i < 10; i++) {
          const side = i % 2 ? 1 : -1;
          place(d.paddles, i, (-8 + Math.floor(i / 2) * 4) * 0.3, 1.2, side * 0.7, 0, Math.sin(time * 4.2) * 0.75, -side * 0.28);
        }
        d.paddles.instanceMatrix.needsUpdate = true;
        if (d.travelled > 0.6) {
          d.travelled = 0;
          wake.spawn(x - dir[0] * 4.4, WATER_Y + 0.03, z - dir[2] * 4.4, 0, 0, 0, 1.8, 0.28);
        }
      }
      otterS += dt * 1.5;
      for (let i = 0; i < 5; i++) {
        const d = otterPath.sample(otterS - i * 2.3, p);
        const wiggle = Math.sin(time * 3 + i * 1.7) * 0.5;
        const dive = Math.max(0, Math.sin(time * 0.37 + i * 2.1) - 0.86) * 9;
        const scale = i < 2 ? 1 : 0.75;
        const x = p.x - d[2] * wiggle * 0.6, z = p.z + d[0] * wiggle * 0.6;
        const y = WATER_Y - 0.55 * scale + Math.sin(time * 2.4 + i) * 0.08 - dive;
        place(otters, i, x, y, z, yawOf(d[0], d[2]) + Math.cos(time * 3 + i * 1.7) * 0.25, -dive * 0.4, 0, scale);
        otterSpheres[i].center.set(x, y + 0.6, z);
      }
      otters.instanceMatrix.needsUpdate = true;
    },
  };
}
