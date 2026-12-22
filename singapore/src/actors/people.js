// Little people strolling every footpath. Legs swing as they walk and, when
// the storm breaks, up go the umbrellas.
import { C, MAT } from '../voxel.js';
import { Path, mulberry32 } from '../util.js';
import { voxelModel, instanced, place, yawOf } from './model.js';
import {
  PROMENADE, RIVERWALK, SOUTHBANK, GARDEN_WALK, CBD_WALK, MBS_WALK, HELIX, helixY, CAVENAGH, cavenaghY,
  SKYWAY, SKYWAY_Y, GROUND_Y, SENTOSA, HAWKER, STATION, MRT_Y,
} from '../world/layout.js';
import { DECK, deckShape } from '../world/mbs.js';

const SIZE = 0.19;
const HIP = 3 * SIZE;
const SHIRTS = [0xe8504c, 0x3f7ddc, 0x2fa36b, 0xf4b53a, 0xf6f4ee, 0x9d61c4, 0xff85b3, 0x22b8c4, 0x2f364a, 0xff7a32];
const SKIN = [0xf3cba4, 0xdca879, 0xa77049, 0xf0c49a, 0x8a5a3c];
const HAIR = [0x1f1712, 0x3a2618, 0x14100e, 0x6b4a2a, 0xbdbdbd];

export function createPeople(scene) {
  const torso = SHIRTS.map((shirt, i) => voxelModel(SIZE, [-3, 0, -3, 3, 8, 3], (v) => {
    const s = C(shirt), skin = C(SKIN[i % SKIN.length]), hair = C(HAIR[(i * 3) % HAIR.length]);
    v.box(-1, 0, -1, 0, 2, 1, s);
    v.box(-1, 1, -2, -1, 2, -2, skin);
    v.box(-1, 1, 2, -1, 2, 2, skin);
    v.box(-1, 3, -1, 0, 5, 1, skin);
    v.box(-1, 5, -1, 0, 5, 1, hair);
    v.box(-2, 3, -1, -2, 5, 1, hair);
    if (i % 3 === 0) v.box(-2, 0, -1, -2, 2, 1, C(0x5a4332)); // backpack
  }));
  const leg = voxelModel(SIZE, [-2, -4, -1, 2, 1, 1], (v) => {
    v.box(-1, -3, 0, -1, -1, 0, C(0x2e3547));
    v.box(0, -3, 0, 0, -3, 0, C(0x1c1f27));
  });
  const brollies = [0xe8504c, 0x22b8c4, 0xf4b53a, 0x9d61c4].map((col) => voxelModel(SIZE, [-7, 0, -7, 7, 14, 7], (v) => {
    v.box(0, 0, 0, 0, 7, 0, C(0x9aa3ad, MAT.METAL));
    for (let x = -6; x <= 6; x++)
      for (let z = -6; z <= 6; z++) {
        const d = Math.hypot(x, z);
        if (d > 6.2) continue;
        v.set(x, d > 4.5 ? 7 : d > 2.2 ? 8 : 9, z, C((Math.floor((Math.atan2(z, x) + 4) * 1.3) & 1) ? col : 0xfaf6ee));
      }
  }));

  const rand = mulberry32(2024);
  const people = [];
  const add = (points, closed, count, opts = {}) => {
    const path = new Path(points, closed);
    for (let i = 0; i < count; i++) {
      people.push({
        path,
        s: ((i + rand() * 0.6) / count) * path.length,
        dir: rand() > 0.5 ? 1 : -1,
        speed: (0.8 + rand() * 0.9) * (opts.slow ? 0.6 : 1),
        side: (rand() - 0.5) * (opts.width ?? 1.6),
        variant: Math.floor(rand() * SHIRTS.length),
        scale: 0.85 + rand() * 0.25,
        phase: rand() * 10,
        sheltered: !!opts.sheltered,
        brolly: Math.floor(rand() * 4),
      });
    }
  };
  const flat = (pts, y = GROUND_Y) => pts.map(([x, z]) => [x, y, z]);
  const helix = [];
  for (let x = HELIX.x0 - 1; x <= HELIX.x1 + 1; x += 1) helix.push([x, Math.floor(helixY(x) * 2) / 2, HELIX.z]);
  const cav = [];
  for (let z = CAVENAGH.z0 - 1; z <= CAVENAGH.z1 + 1; z += 1) cav.push([CAVENAGH.x, Math.max(GROUND_Y, Math.round(cavenaghY(z))), z]);
  const deck = [];
  for (let x = 0; x <= DECK.x1 - 6; x += 2) deck.push([x, DECK.y + 1, deckShape(x).zc]);

  add(flat(PROMENADE), true, 70);
  add(flat(GARDEN_WALK), true, 24);
  add(flat(CBD_WALK), true, 26);
  add(flat(RIVERWALK), false, 12);
  add(flat(SOUTHBANK), false, 12);
  add(flat(MBS_WALK), false, 10);
  add(helix, false, 16, { width: 2.4 });
  add(cav, false, 5, { width: 2 });
  SKYWAY.forEach((s) => add(flat(s, SKYWAY_Y), false, 4, { slow: true, width: 0.8 }));
  add(deck, false, 14, { slow: true, width: 2 });
  add(flat([[SENTOSA.x - 10, SENTOSA.z + 8], [SENTOSA.x, SENTOSA.z + 10], [SENTOSA.x + 10, SENTOSA.z + 8]]), false, 6, { slow: true, width: 3 });
  add(flat([[HAWKER.x - 17, HAWKER.z + 14], [HAWKER.x, HAWKER.z + 13], [HAWKER.x + 17, HAWKER.z + 12]]), false, 9, { slow: true, width: 2 });
  add(flat([[STATION.x - 15, STATION.z - 3.5], [STATION.x + 15, STATION.z - 3.5]], MRT_Y), false, 6, { slow: true, width: 0.8, sheltered: true });

  const torsoMeshes = torso.map((m, v) => {
    const mesh = instanced(m, Math.max(1, people.filter((p) => p.variant === v).length));
    scene.add(mesh);
    return mesh;
  });
  const legs = instanced(leg, people.length * 2);
  scene.add(legs);
  const umbrellaMeshes = brollies.map((m, b) => {
    const mesh = instanced(m, Math.max(1, people.filter((p) => p.brolly === b).length), false);
    mesh.visible = false;
    scene.add(mesh);
    return mesh;
  });

  const p = { x: 0, y: 0, z: 0 };
  const voxels = people.reduce((s, q) => s + torso[q.variant].voxels + leg.voxels * 2, 0);
  return {
    voxels,
    count: people.length,
    update(dt, time, env) {
      const used = new Array(torsoMeshes.length).fill(0);
      const usedB = new Array(4).fill(0);
      const wet = env.rain > 0.35;
      umbrellaMeshes.forEach((m) => { m.visible = wet; });
      const hurry = 1 + env.rain * 0.7;
      let n = 0;
      for (const q of people) {
        q.s += q.speed * q.dir * dt * hurry;
        if (!q.path.closed) {
          if (q.s > q.path.length) { q.s = q.path.length; q.dir = -1; }
          if (q.s < 0) { q.s = 0; q.dir = 1; }
        }
        const d = q.path.sample(q.s, p);
        const fx = d[0] * q.dir, fz = d[2] * q.dir;
        const yaw = yawOf(fx, fz);
        const x = p.x - d[2] * q.side, z = p.z + d[0] * q.side;
        const step = time * q.speed * 6 * hurry + q.phase;
        const s = q.scale;
        const hipY = p.y + (HIP + Math.abs(Math.cos(step)) * 0.06) * s;
        place(torsoMeshes[q.variant], used[q.variant]++, x, hipY, z, yaw, 0, 0, s);
        for (const side of [-1, 1]) {
          const lx = x + Math.sin(yaw) * side * 0.12 * s, lz = z + Math.cos(yaw) * side * 0.12 * s;
          place(legs, n++, lx, hipY, lz, yaw, Math.sin(step) * 0.65 * side, 0, s);
        }
        if (wet && !q.sheltered) place(umbrellaMeshes[q.brolly], usedB[q.brolly]++, x + fx * 0.2, hipY + 0.45 * s, z + fz * 0.2, yaw, 0, 0, s * 0.92);
      }
      torsoMeshes.forEach((m) => { m.instanceMatrix.needsUpdate = true; });
      legs.instanceMatrix.needsUpdate = true;
      if (wet) umbrellaMeshes.forEach((m, b) => { m.count = usedB[b]; m.instanceMatrix.needsUpdate = true; });
    },
  };
}
