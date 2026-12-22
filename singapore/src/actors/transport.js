// Cars and buses (driving on the left), the MRT, the Singapore Flyer and the
// Sentosa cable cars.
import * as THREE from 'three';
import { C, MAT } from '../voxel.js';
import { voxelModel, modelMesh, instanced, place, yawOf } from './model.js';
import { MRT_Y, STATION, FLYER, CABLE, GROUND_Y } from '../world/layout.js';
import { roadPath, mrtPath } from '../world/infrastructure.js';

const HEAD = () => C(0xfff4cc, MAT.LAMP);
const TAIL = () => C(0xff2b2b, MAT.LAMP);
const GLASS = () => C(0x39506b, MAT.METAL);

function sedan(body, roof, sign) {
  return voxelModel(0.3, [-6, 0, -4, 6, 8, 4], (v) => {
    const b = C(body), r = C(roof), tyre = C(0x1d1f24);
    v.box(-5, 1, -2, 4, 2, 2, b);
    v.box(-3, 3, -2, 1, 3, 2, GLASS());
    v.box(-3, 4, -2, 1, 4, 2, r);
    for (const x of [-3, 1]) for (const z of [-2, 2]) v.set(x, 3, z, r);
    for (const x of [-4, 3]) for (const z of [-3, 2]) v.box(x, 0, z, x + 1, 1, z, tyre);
    for (const z of [-2, 2]) { v.set(4, 2, z, HEAD()); v.set(-5, 2, z, TAIL()); }
    if (sign) v.box(-1, 5, -1, -1, 5, 1, C(sign, MAT.NEON));
  });
}

function bus(body, band) {
  return voxelModel(0.3, [-10, 0, -4, 10, 12, 4], (v) => {
    const b = C(body), w = C(band), tyre = C(0x1d1f24);
    v.box(-8, 1, -3, 8, 9, 2, b);
    for (const y of [4, 7]) {
      v.box(-7, y, -3, 8, y + 1, 2, C(0xbfe2f2, MAT.WINDOW));
      for (let x = -7; x <= 7; x += 4) v.box(x, y, -3, x, y + 1, 2, b);
    }
    v.box(-8, 6, -3, 8, 6, 2, w);
    v.box(-7, 10, -2, 7, 10, 1, w);
    for (const x of [-6, 4]) for (const z of [-4, 3]) v.box(x, 0, z, x + 2, 1, z, tyre);
    v.set(8, 2, -2, HEAD()); v.set(8, 2, 1, HEAD());
    v.set(-8, 2, -2, TAIL()); v.set(-8, 2, 1, TAIL());
    v.box(8, 9, -2, 8, 9, 1, C(0xffb52e, MAT.NEON));
  });
}

export function createTraffic(scene) {
  const models = [
    sedan(0xf2f4f5, 0xdfe3e6), sedan(0x2f6fd8, 0x2a61bd, 0xfff1b0), sedan(0xf2c037, 0xdcab25, 0xfff1b0),
    sedan(0xd8453c, 0xbd362f), sedan(0x2b2f36, 0x22262c), sedan(0x35b39a, 0x2b977f), sedan(0xb8c0c8, 0x9aa3ac),
    bus(0xd9483f, 0xf6f0e4), bus(0x3f9d5a, 0xf6f0e4),
  ];
  const LANES = [
    { dir: 1, speed: 6.4, count: 17 },
    { dir: -1, speed: 5.6, count: 17 },
  ];
  const cars = [];
  LANES.forEach((lane, li) => {
    for (let i = 0; i < lane.count; i++) {
      const variant = i % 8 === 3 ? 7 + li : (i * 3 + li * 2) % 7;
      cars.push({ lane, s: (i / lane.count) * roadPath.length + li * 7, variant });
    }
  });
  const meshes = models.map((m, v) => {
    const mesh = instanced(m, cars.filter((c) => c.variant === v).length || 1);
    scene.add(mesh);
    return mesh;
  });
  const p = { x: 0, y: 0, z: 0 };
  const voxels = cars.reduce((s, c) => s + models[c.variant].voxels, 0);
  return {
    voxels,
    update(dt) {
      const used = meshes.map(() => 0);
      for (const car of cars) {
        const { dir, speed } = car.lane;
        car.s += speed * dt * dir;
        const d = roadPath.sample(car.s, p);
        const fx = d[0] * dir, fz = d[2] * dir;
        // Singapore keeps left.
        const x = p.x + fz * 1.35, z = p.z - fx * 1.35;
        place(meshes[car.variant], used[car.variant]++, x, GROUND_Y + 0.02, z, yawOf(fx, fz));
      }
      meshes.forEach((m) => { m.instanceMatrix.needsUpdate = true; });
    },
  };
}

export function createTrain(scene) {
  const carriage = (end) => voxelModel(0.5, [-10, 0, -4, 10, 10, 4], (v) => {
    const white = C(0xeef1f4, MAT.METAL), grey = C(0x8f99a4, MAT.METAL), red = C(0xdd3b3b), dark = C(0x2c323b);
    v.box(-8, 1, -3, 8, 6, 2, white);
    v.box(-8, 0, -2, 8, 0, 1, dark);
    v.box(-7, 3, -3, 7, 4, 2, C(0x9fd2ee, MAT.WINDOW));
    for (let x = -5; x <= 5; x += 5) v.box(x, 1, -3, x, 5, 2, grey);
    v.box(-8, 2, -3, 8, 2, 2, red);
    v.box(-7, 7, -2, 7, 7, 1, grey);
    for (const x of [-6, 5]) v.box(x, 0, -3, x + 1, 0, 2, dark);
    if (end) {
      const f = end * 8;
      v.box(f, 3, -3, f, 5, 2, C(0x22303f, MAT.METAL));
      v.box(f, 1, -3, f, 2, 2, red);
      v.set(f, 1, -2, end > 0 ? HEAD() : TAIL());
      v.set(f, 1, 1, end > 0 ? HEAD() : TAIL());
      for (const z of [-3, 2]) { v.set(f, 6, z, 0); v.set(f, 5, z, 0); }
    }
  });
  const models = [carriage(1), carriage(0), carriage(0), carriage(0), carriage(-1)];
  const meshes = models.map((m) => { const mesh = modelMesh(m); scene.add(mesh); return mesh; });
  const SPACING = 8.9;

  // Where the head of the train must stop so that it is centred on the platform.
  let stationS = 0, best = Infinity;
  const p = { x: 0, y: 0, z: 0 }, q = { x: 0, y: 0, z: 0 };
  for (let s = 0; s < mrtPath.length; s += 0.5) {
    mrtPath.sample(s, p);
    const d = Math.hypot(p.x - STATION.x, p.z - STATION.z);
    if (d < best) { best = d; stationS = s; }
  }
  const stop = stationS + SPACING * 2;
  let head = stop - 90, speed = 12, dwell = 0, leaving = false;
  const CRUISE = 16, ACCEL = 4.5;

  return {
    voxels: models.reduce((s, m) => s + m.voxels, 0),
    position: new THREE.Vector3(),
    heading: new THREE.Vector3(1, 0, 0),
    spheres: [],
    update(dt) {
      const L = mrtPath.length;
      let ahead = (((stop - head) % L) + L) % L;
      let move = 0;
      if (dwell > 0) {
        dwell -= dt;
        speed = 0;
        if (dwell <= 0) leaving = true;
      } else if (leaving) {
        speed = Math.min(CRUISE, speed + ACCEL * dt);
        move = speed * dt;
        if (ahead < L - 40) leaving = false;
      } else {
        if (ahead > L - 1) ahead = 0;
        speed = Math.min(CRUISE, Math.sqrt(2 * ACCEL * 0.8 * ahead) + 0.6, speed + ACCEL * dt);
        move = Math.min(speed * dt, ahead);
        if (ahead < 0.3) { head = stop; move = 0; dwell = 3.5; }
      }
      head = (head + move) % L;
      meshes.forEach((mesh, i) => {
        const s = head - i * SPACING;
        mrtPath.sample(s + 3, p);
        mrtPath.sample(s - 3, q);
        mesh.position.set((p.x + q.x) / 2, MRT_Y, (p.z + q.z) / 2);
        mesh.rotation.y = yawOf(p.x - q.x, p.z - q.z);
      });
      this.position.copy(meshes[2].position);
      this.heading.set(Math.cos(meshes[2].rotation.y), 0, -Math.sin(meshes[2].rotation.y));
      this.spheres = meshes.map((m) => ({ center: m.position, radius: 4.5 }));
    },
  };
}

export function createFlyer(scene) {
  const R = FLYER.r * 2;
  const wheelModel = voxelModel(0.5, [-R - 2, -R - 2, -5, R + 2, R + 2, 5], (v) => {
    const rim = C(0xe8f4ff, MAT.SHOW), steel = C(0xdce3ea, MAT.METAL), spoke = C(0xaab6c2, MAT.METAL);
    const inner = C(0xbfe8ff, MAT.SHOW);
    for (let i = 0; i < 1500; i++) {
      const a = (i / 1500) * Math.PI * 2;
      const c = Math.cos(a), s = Math.sin(a);
      for (const z of [-3, 3]) {
        v.set(c * R, s * R, z, rim, Math.round((i / 1500) * 255));
        v.set(c * (R - 1), s * (R - 1), z, rim, Math.round((i / 1500) * 255));
        v.set(c * (R - 5), s * (R - 5), z, steel);
      }
    }
    for (let k = 0; k < 56; k++) {
      const a = (k / 56) * Math.PI * 2, b = ((k + 1) / 56) * Math.PI * 2;
      v.line([Math.cos(a) * R, Math.sin(a) * R, -3], [Math.cos(a) * R, Math.sin(a) * R, 3], steel);
      v.line([Math.cos(a) * (R - 5), Math.sin(a) * (R - 5), k % 2 ? 3 : -3], [Math.cos(b) * (R - 1), Math.sin(b) * (R - 1), k % 2 ? 3 : -3], steel);
    }
    for (let k = 0; k < 28; k++) {
      const a = (k / 28) * Math.PI * 2;
      v.line([Math.cos(a) * 3, Math.sin(a) * 3, k % 2 ? 4 : -4], [Math.cos(a) * (R - 5), Math.sin(a) * (R - 5), k % 2 ? 3 : -3], spoke);
    }
    for (let i = 0; i < 240; i++) {
      const a = (i / 240) * Math.PI * 2;
      for (const z of [-4, 4]) v.set(Math.cos(a) * 7, Math.sin(a) * 7, z, inner, Math.round((i / 240) * 255));
    }
    for (let z = -5; z <= 5; z++)
      for (let y = -3; y <= 3; y++)
        for (let x = -3; x <= 3; x++) if (Math.hypot(x, y) <= 3.3) v.set(x, y, z, Math.abs(z) === 5 ? inner : steel);
  });
  const wheel = modelMesh(wheelModel);
  wheel.position.set(FLYER.x, FLYER.hub, FLYER.z);
  scene.add(wheel);

  const capsule = voxelModel(0.4, [-6, -5, -5, 6, 5, 5], (v) => {
    const white = C(0xf4f7fa, MAT.METAL), glass = C(0xaee1ff, MAT.WINDOW), dark = C(0x39485c, MAT.METAL);
    for (let y = -3; y <= 3; y++)
      for (let z = -3; z <= 3; z++)
        for (let x = -5; x <= 5; x++) {
          if ((x / 5.2) ** 2 + (y / 3.3) ** 2 + (z / 3.3) ** 2 > 1.08) continue;
          let id = y >= 2 || y <= -2 ? white : glass;
          if (y === -2 || Math.abs(x) === 3) id = y >= 2 || y <= -2 ? white : dark;
          v.set(x, y, z, id);
        }
    v.box(-1, 4, -1, 1, 4, 1, dark);
  });
  const COUNT = 28;
  const capsules = instanced(capsule, COUNT);
  scene.add(capsules);
  const spheres = Array.from({ length: COUNT }, () => ({ center: new THREE.Vector3(), radius: 2.2 }));
  let angle = 0;
  return {
    voxels: wheelModel.voxels + capsule.voxels * COUNT,
    spheres,
    update(dt) {
      angle += dt * 0.075;
      wheel.rotation.z = angle;
      for (let i = 0; i < COUNT; i++) {
        const a = angle + (i / COUNT) * Math.PI * 2;
        const r = FLYER.r + 1.4;
        const x = FLYER.x + Math.cos(a) * r, y = FLYER.hub + Math.sin(a) * r;
        // Position circles with the wheel; orientation never changes.
        place(capsules, i, x, y, FLYER.z);
        spheres[i].center.set(x, y, FLYER.z);
      }
      capsules.instanceMatrix.needsUpdate = true;
    },
  };
}

export function createCableCars(scene) {
  const cabin = voxelModel(0.3, [-5, -10, -5, 5, 3, 5], (v) => {
    const red = C(0xe4483f), white = C(0xf6f4ef);
    v.box(-3, -8, -2, 3, -7, 2, red);
    v.box(-3, -6, -2, 3, -4, 2, C(0xbfe6ff, MAT.WINDOW));
    for (const x of [-3, 0, 3]) for (const z of [-2, 2]) v.box(x, -6, z, x, -4, z, white);
    v.box(-3, -3, -2, 3, -3, 2, red);
    v.box(0, -2, 0, 0, 0, 0, C(0x4b535e, MAT.METAL));
    v.box(-1, 1, 0, 1, 1, 0, C(0x4b535e, MAT.METAL));
  });
  const COUNT = 8;
  const mesh = instanced(cabin, COUNT);
  scene.add(mesh);
  const [a, b] = [CABLE.a, CABLE.b];
  const dx = b[0] - a[0], dz = b[2] - a[2];
  const l = Math.hypot(dx, dz);
  let t = 0;
  return {
    voxels: cabin.voxels * COUNT,
    spheres: Array.from({ length: COUNT }, () => ({ center: new THREE.Vector3(), radius: 2 })),
    update(dt, time) {
      t = (t + dt * 0.035) % 1;
      for (let i = 0; i < COUNT; i++) {
        const half = i < COUNT / 2;
        let u = (t + (i % (COUNT / 2)) / (COUNT / 2)) % 1;
        if (!half) u = 1 - u;
        const off = half ? -2.5 : 2.5;
        const x = a[0] + dx * u - (dz / l) * off;
        const z = a[2] + dz * u + (dx / l) * off;
        const y = a[1] + (b[1] - a[1]) * u - Math.sin(u * Math.PI) * 3 + 0.9;
        place(mesh, i, x, y, z, yawOf(dx, dz), 0, Math.sin(time * 1.6 + i) * 0.04);
        this.spheres[i].center.set(x, y - 1.6, z);
      }
      mesh.instanceMatrix.needsUpdate = true;
    },
  };
}
