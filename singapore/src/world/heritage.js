// Boat Quay's Peranakan shophouses and a Lau Pa Sat style hawker centre.
import { C, MAT } from '../voxel.js';
import { hash3 } from '../util.js';
import { sculpt } from './model.js';
import { HAWKER, SHOPHOUSE_Z, GROUND_Y } from './layout.js';

const HOUSES = [
  // wall, shutter, door, tile accent, storeys
  [0x7fd1b9, 0x1f6f66, 0x7a2e2e, 0xe85d75, 3],
  [0xff9a8b, 0xfdf3e3, 0x2f5d62, 0x3ba7a0, 2],
  [0xffd66b, 0x2e6f9e, 0x8c3b2a, 0x3d8b5f, 3],
  [0x8ec5f0, 0xf7e9c8, 0x20455e, 0xe8a13c, 2],
  [0xc9a7e8, 0x4a3b78, 0x5a2d4f, 0x5ab58a, 3],
  [0xffb37a, 0x2b7a5b, 0x6b2f22, 0x4c7bd9, 2],
  [0xa8d08d, 0xc94f3d, 0x5a3a22, 0xf2c14e, 3],
  [0xf47c9c, 0xfff1d0, 0x2d4a53, 0x63c2c9, 2],
  [0x5fc6d4, 0xf6b73c, 0x7b3128, 0xef6f6c, 3],
];

export const SHOPHOUSE_ORIGIN = [-86, GROUND_Y, SHOPHOUSE_Z - 4];

function shophouses(ctx) {
  const W = 11;
  const vol = sculpt(ctx, { origin: SHOPHOUSE_ORIGIN, tag: 9, bounds: [-1, 0, -2, W * 9 + 1, 40, 20] });
  const white = C(0xfbf7ee), trim = C(0xf1e8d8), tileA = C(0xc4603f), tileB = C(0xab4f33), tileC = C(0xd0704a);
  const glass = C(0x6d8aa0, MAT.WINDOW), lantern = C(0xff4438, MAT.LAMP), gold = C(0xf2c14e, MAT.NEON);
  const F = 16; // front plane, facing the river (+z)

  HOUSES.forEach(([wallHex, shutterHex, doorHex, accentHex, storeys], n) => {
    const x0 = n * W, x1 = x0 + W - 1;
    const wall = C(wallHex), shutter = C(shutterHex), door = C(doorHex), accent = C(accentHex);
    const top = 9 + (storeys - 1) * 8;

    // Body, leaving the five-foot way open beneath the upper floors.
    for (let y = 0; y <= top; y++)
      for (let z = 0; z <= F; z++) {
        if (y < 9 && z > F - 4) continue;
        for (let x = x0; x <= x1; x++) vol.set(x, y, z, wall);
      }
    const back = F - 4;
    vol.box(x0, 0, back + 1, x1, 0, F, C(0xd9c6a5));
    // Peranakan tile dado.
    for (let x = x0; x <= x1; x++) {
      vol.set(x, 1, back, (x - x0) % 2 ? accent : white);
      vol.set(x, 2, back, (x - x0) % 2 ? white : accent);
    }
    for (const y of [3, 4, 5]) vol.box(x0 + 1, y, back, x0 + 2, y, back, C(0xffd58a, MAT.WINDOW));
    for (const y of [3, 4, 5]) vol.box(x1 - 2, y, back, x1 - 1, y, back, C(0xffd58a, MAT.WINDOW));
    vol.box(x0 + 4, 1, back, x0 + 6, 6, back, door);
    vol.box(x0 + 5, 1, back, x0 + 5, 6, back, trim);
    vol.box(x0 + 3, 7, back, x0 + 7, 7, back, C(0x3a2a20));
    for (let x = x0 + 4; x <= x0 + 6; x++) vol.set(x, 7, back + 1, gold);
    for (const x of [x0, x1]) {
      vol.box(x, 0, F, x, 8, F, white);
      vol.box(x, 0, F, x, 1, F, accent);
      vol.set(x, 8, F - 1, white);
    }
    vol.set(x0 + 2, 7, F - 1, lantern);
    vol.set(x1 - 2, 7, F - 1, lantern);
    vol.set(x0 + 2, 6, F - 1, lantern);
    vol.set(x1 - 2, 6, F - 1, lantern);
    ctx.lights.add(SHOPHOUSE_ORIGIN[0] + (x0 + 5) * 0.5, GROUND_Y + 2.5, SHOPHOUSE_ORIGIN[2] + (F - 1) * 0.5, 0.8);
    vol.box(x0, 9, F + 1, x1, 9, F + 1, trim);
    for (let x = x0 + 1; x < x1; x += 2) vol.set(x, 8, F, accent);

    // Upper floors: three arched windows with timber shutters.
    for (let floor = 0; floor < storeys - 1; floor++) {
      const y = 10 + floor * 8;
      for (let w = 0; w < 3; w++) {
        const x = x0 + 1 + w * 3;
        vol.box(x, y + 1, F, x + 2, y + 6, F, wall);
        vol.box(x + 1, y + 1, F, x + 1, y + 4, F, glass);
        vol.box(x, y + 1, F + 1, x, y + 4, F + 1, shutter);
        vol.box(x + 2, y + 1, F + 1, x + 2, y + 4, F + 1, shutter);
        vol.set(x + 1, y + 5, F, glass);
        vol.box(x, y + 6, F, x + 2, y + 6, F, white);
        vol.set(x + 1, y + 6, F + 1, white);
        vol.box(x, y, F + 1, x + 2, y, F + 1, trim);
        if (floor === 0 && (n + w) % 2 === 0) {
          vol.box(x, y + 1, F + 2, x + 2, y + 1, F + 2, C(0x8c5a3c));
          for (let k = 0; k < 3; k++) vol.set(x + k, y + 2, F + 2, C(k === 1 ? 0xff5f8f : 0x4f9a3f, MAT.FOLIAGE), 10);
        }
      }
      vol.box(x0, y + 7, F + 1, x1, y + 7, F + 1, white);
    }
    vol.box(x0, 10, F, x0, top, F + 1, white);
    vol.box(x1, 10, F, x1, top, F + 1, white);

    // Terracotta gable roof with its ridge running along the street.
    for (let k = 0; k <= 7; k++) {
      const z0 = -1 + Math.round(k * 1.2), z1 = F + 1 - Math.round(k * 1.2);
      if (z0 > z1) break;
      for (let z = z0; z <= z1; z++)
        for (let x = x0; x <= x1; x++) {
          const edge = z === z0 || z === z1 || z === z0 + 1 || z === z1 - 1;
          if (!edge && k < 6) continue;
          vol.set(x, top + 1 + k, z, x % 2 ? tileA : (k % 2 ? tileB : tileC));
        }
      // Party walls stepping above the tiles.
      for (let z = z0; z <= z1; z++) {
        vol.set(x0, top + 1 + k, z, white);
        if (z === z0 || z === z1) vol.set(x0, top + 2 + k, z, white);
      }
    }
    // Jack roof for ventilation.
    vol.box(x0 + 4, top + 8, 6, x0 + 6, top + 8, 10, wall);
    vol.box(x0 + 3, top + 9, 5, x0 + 7, top + 9, 11, tileA);
    vol.box(x0 + 4, top + 10, 7, x0 + 6, top + 10, 9, tileB);
  });
  vol.box(W * 9, 0, 0, W * 9, 30, 0, white);
  ctx.reserve(-87, SHOPHOUSE_Z - 6, -36, SHOPHOUSE_Z + 5);

  for (let x = -84; x <= -40; x += 11) ctx.lamp(x, 2, 35, 3, 0xffc070);
}

// A tiny seated or standing figure for the dining floor.
function diner(vol, x, z, seed, stand = false) {
  const shirts = [0xe8504c, 0x4c7bd9, 0x36a269, 0xf2b134, 0xf5f5f5, 0x9b5cc0, 0x2d3447];
  const shirt = C(shirts[Math.floor(hash3(seed, 1, 0) * shirts.length)]);
  const skin = C([0xf2c9a0, 0xd9a577, 0x9c6b45][Math.floor(hash3(seed, 2, 0) * 3)]);
  const hair = C(hash3(seed, 3, 0) > 0.2 ? 0x2a2018 : 0x8a8a8a);
  const y = stand ? 3 : 2;
  if (stand) vol.box(x, 1, z, x, 2, z, C(0x3a4256));
  vol.set(x, y, z, shirt);
  vol.set(x, y + 1, z, shirt);
  vol.set(x, y + 2, z, skin);
  vol.set(x, y + 3, z, hair);
}

export const STEAM_SPOTS = [];
export const SATAY_SPOTS = [];

function hawker(ctx) {
  const ox = HAWKER.x, oz = HAWKER.z;
  const vol = sculpt(ctx, { origin: [ox, GROUND_Y, oz], tag: 10, bounds: [-36, 0, -28, 36, 62, 30] });
  const iron = C(0xf4f1e6), green = C(0x3c7a66), red = C(0xa8413a), redB = C(0x8f342f), cream = C(0xf0e2bd);
  const R = HAWKER.r * 2;
  const oct = (x, z, r) => Math.max(Math.abs(x), Math.abs(z), (Math.abs(x) + Math.abs(z)) * 0.7071) <= r;
  const rim = (x, z, r, t = 1.2) => oct(x, z, r) && !oct(x, z, r - t);

  for (let z = -R; z <= R; z++)
    for (let x = -R; x <= R; x++)
      if (oct(x, z, R)) vol.set(x, 0, z, rim(x, z, R) ? green : ((x >> 1) + (z >> 1)) & 1 ? C(0xe9dcc0) : C(0xcf9d72));

  // Cast-iron columns with lacy brackets.
  const corner = [];
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2 + Math.PI / 8;
    corner.push([Math.round(Math.cos(a) * (R - 0.5) * 1.04), Math.round(Math.sin(a) * (R - 0.5) * 1.04)]);
  }
  for (let k = 0; k < 8; k++) {
    const [ax, az] = corner[k], [bx, bz] = corner[(k + 1) % 8];
    for (const t of [0, 0.5]) {
      const x = Math.round(ax + (bx - ax) * t), z = Math.round(az + (bz - az) * t);
      vol.box(x, 1, z, x, 12, z, iron);
      vol.set(x, 1, z, green);
      vol.set(x, 2, z, green);
      vol.set(x, 11, z, green);
    }
    // Scalloped arches between columns.
    for (let i = 0; i <= 30; i++) {
      const t = i / 30;
      const x = ax + (bx - ax) * t, z = az + (bz - az) * t;
      const arch = Math.round(Math.abs(Math.sin(t * Math.PI * 2)) * 2);
      vol.set(x, 10 + arch, z, iron);
      vol.set(x, 13, z, green);
    }
  }

  // Tiered roof. The southern bay of the lower tier is left open so the
  // stalls and tables inside can be seen.
  for (let k = 0; k <= 6; k++) {
    const r = R + 2 - k * 1.7;
    for (let z = -R - 2; z <= R + 2; z++)
      for (let x = -R - 2; x <= R + 2; x++) {
        if (!rim(x, z, r, 2.3)) continue;
        const open = z > 5 && Math.abs(x) < z * 0.62;
        if (open) continue;
        const a = Math.atan2(z, x);
        vol.set(x, 14 + k, z, k === 0 ? cream : Math.floor((a + 4) * 14) % 3 === 0 ? redB : red);
      }
  }
  for (let y = 21; y <= 24; y++)
    for (let z = -12; z <= 12; z++)
      for (let x = -12; x <= 12; x++) if (rim(x, z, 10.5)) vol.set(x, y, z, (x + z) % 3 === 0 ? iron : C(0xffd58a, MAT.WINDOW));
  for (let k = 0; k <= 5; k++)
    for (let z = -13; z <= 13; z++)
      for (let x = -13; x <= 13; x++) if (rim(x, z, 12.5 - k * 1.8, 2.6)) vol.set(x, 25 + k, z, k === 0 ? cream : k % 2 ? red : redB);
  for (const [x, z] of [[-9, -9], [9, -9], [-9, 9], [9, 9], [0, -12], [-12, 0], [12, 0]]) vol.box(x, 13, z, x, 21, z, iron);

  // Clock tower.
  vol.box(-4, 30, -4, 4, 41, 4, iron);
  vol.box(-5, 34, -5, 5, 34, 5, cream);
  vol.box(-5, 41, -5, 5, 41, 5, cream);
  const face = C(0xfffbe8, MAT.LAMP), hand = C(0x1c1c22);
  for (const [dx, dz] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) {
    for (let u = -3; u <= 3; u++)
      for (let v = -3; v <= 3; v++) {
        const d = Math.hypot(u, v);
        if (d > 3.3) continue;
        const x = dx ? dx * 5 : u, z = dz ? dz * 5 : u;
        vol.set(x, 37 + v, z, d > 2.5 ? green : face);
      }
    for (let i = 0; i <= 2; i++) vol.set(dx ? dx * 5 : 0, 37 + i, dz ? dz * 5 : 0, hand);
    for (let i = 1; i <= 1; i++) vol.set(dx ? dx * 5 : i, 37, dz ? dz * 5 : i, hand);
  }
  for (let k = 0; k <= 5; k++) vol.box(-5 + k, 42 + k, -5 + k, 5 - k, 42 + k, 5 - k, k % 2 ? red : redB);
  vol.box(0, 48, 0, 0, 52, 0, C(0xd9b45a, MAT.METAL));
  vol.set(0, 53, 0, C(0xff5050, MAT.LAMP));

  // Stalls with neon signboards around the back and sides.
  const signs = [0xff3b5c, 0x22d3a6, 0xffc53d, 0x4dabff, 0xff7a2f, 0xc86bff, 0x8ee03a];
  const stalls = [[-11, -14, 0], [-3, -15, 0], [5, -14, 0], [13, -10, 1], [14, -1, 1], [-15, -8, 1], [-15, 1, 1]];
  stalls.forEach(([x, z, side], i) => {
    const w = side ? 2 : 3, d = side ? 3 : 2;
    vol.box(x - w, 1, z - d, x + w, 3, z + d, i % 2 ? C(0xe9e4da) : C(0x7fb3bd));
    vol.box(x - w, 4, z - d, x + w, 4, z + d, C(0x9aa0a8, MAT.METAL));
    for (const sx of [-w, w]) for (const sz of [-d, d]) vol.box(x + sx, 5, z + sz, x + sx, 8, z + sz, iron);
    vol.box(x - w, 9, z - d, x + w, 10, z + d, C(signs[i], MAT.NEON));
    for (let k = -w; k <= w; k += 2) vol.set(x + k, 10, z + d + (side ? 0 : 1), C(0xfff6d8, MAT.NEON));
    vol.set(x - 1, 5, z, C(0xffb347));
    vol.set(x + 1, 5, z, C(0x6fbf4a));
    diner(vol, x, side ? z : z - 1, i * 7 + 3, true);
    STEAM_SPOTS.push([ox + x * 0.5, GROUND_Y + 3, oz + z * 0.5]);
    ctx.lights.add(ox + x * 0.5, GROUND_Y + 4, oz + z * 0.5, 0.7);
  });

  // Round tables with stools and diners.
  const table = (x, z, i, umbrella) => {
    vol.box(x, 1, z, x, 2, z, C(0x6c7178, MAT.METAL));
    for (let dz = -2; dz <= 2; dz++)
      for (let dx = -2; dx <= 2; dx++) if (Math.hypot(dx, dz) <= 2.2) vol.set(x + dx, 3, z + dz, C(0xf3efe6));
    vol.set(x, 4, z, C(0xff8a3d));
    vol.set(x + 1, 4, z, C(0x6fbf4a));
    [[-3, 0], [3, 0], [0, -3], [0, 3]].forEach(([dx, dz], k) => {
      vol.set(x + dx, 1, z + dz, C(0xd9483f));
      if (hash3(i, k, 9) > 0.45) diner(vol, x + dx, z + dz, i * 11 + k);
    });
    if (umbrella) {
      const a = C(umbrella), b = C(0xfdf6e8);
      vol.box(x, 4, z, x, 10, z, C(0x8d9298, MAT.METAL));
      for (let k = 0; k < 3; k++)
        for (let dz = -4; dz <= 4; dz++)
          for (let dx = -4; dx <= 4; dx++) {
            const d = Math.hypot(dx, dz);
            if (d > 4.4 - k * 1.5 || (k < 2 && d <= 2.9 - k * 1.5)) continue;
            vol.set(x + dx, 10 + k, z + dz, Math.floor((Math.atan2(dz, dx) + 4) * 1.9) % 2 ? a : b);
          }
    }
  };
  [[-6, -5], [6, -5], [0, 2], [-8, 6], [8, 6], [0, 13]].forEach(([x, z], i) => table(x, z, i, 0));
  [[27, -8, 0xe8504c], [28, 6, 0x2a9d8f], [-27, -6, 0xf2b134], [-28, 8, 0x4c7bd9]].forEach(([x, z, col], i) => table(x, z, i + 20, col));

  // Satay stalls grilling out front.
  for (const [x, i] of [[-15, 0], [14, 1]]) {
    const z = 22;
    vol.box(x - 4, 1, z, x + 4, 3, z + 2, C(0x3b3f46, MAT.METAL));
    for (let k = -3; k <= 3; k++) {
      vol.set(x + k, 4, z + 1, C(k % 2 ? 0xff7a2f : 0xffb347, MAT.LAMP));
      if (k % 2 === 0) vol.box(x + k, 4, z, x + k, 4, z + 2, C(0x8a4f2a));
    }
    for (const sx of [-4, 4]) vol.box(x + sx, 4, z, x + sx, 9, z, C(0xe9e4da));
    vol.box(x - 5, 10, z - 1, x + 5, 10, z + 3, C(i ? 0x2a9d8f : 0xd9483f));
    vol.box(x - 4, 11, z, x + 4, 11, z + 2, C(0xfdf6e8));
    vol.box(x - 5, 9, z + 3, x + 5, 9, z + 3, C(signs[i + 2], MAT.NEON));
    diner(vol, x - 1, z - 2, 90 + i, true);
    diner(vol, x + 3, z + 5, 95 + i, true);
    SATAY_SPOTS.push([ox + x * 0.5, GROUND_Y + 2.4, oz + (z + 1) * 0.5]);
    ctx.lights.add(ox + x * 0.5, GROUND_Y + 2.5, oz + (z + 3) * 0.5, 0.9);
  }
  ctx.reserveDisc(ox, oz, HAWKER.r + 2);
  ctx.reserve(ox - 17, oz - 7, ox + 17, oz + 12);
}

export function buildHeritage(ctx) {
  STEAM_SPOTS.length = 0;
  SATAY_SPOTS.length = 0;
  shophouses(ctx);
  hawker(ctx);
}
