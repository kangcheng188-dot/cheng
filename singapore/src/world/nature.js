// Palms, rain trees, flowering shrubs and the finishing details of each district.
import { C, MAT } from '../voxel.js';
import { hash3, fbm2, Path } from '../util.js';
import { isWater, inIsland, islandRadius, PROMENADE, SENTOSA, LAKE } from './layout.js';

const PALM_GREENS = [0x3f9a3e, 0x56ae45, 0x2f8338];
const FLOWER_HUES = [0xff4f9a, 0xff8a2b, 0xffd23f, 0xe83e6b, 0xb05cff, 0xfaf5ff];

export function palm(ctx, x, z, y = 2, height = 7) {
  const { vol, rand } = ctx;
  const lean = rand() * Math.PI * 2;
  const amt = 0.6 + rand() * 1.6;
  let tx = x, tz = z;
  for (let i = 0; i < height; i++) {
    const t = i / height;
    tx = Math.round(x + Math.cos(lean) * t * t * amt);
    tz = Math.round(z + Math.sin(lean) * t * t * amt);
    vol.set(tx, y + i, tz, C(i % 2 ? 0x8d6a44 : 0x7a5a38, MAT.FOLIAGE), Math.round(t * 28));
  }
  const top = y + height;
  const leaf = C(PALM_GREENS[Math.floor(rand() * 3)], MAT.FOLIAGE);
  const tipLeaf = C(0x74c251, MAT.FOLIAGE);
  vol.set(tx, top, tz, leaf, 40);
  vol.set(tx, top + 1, tz, tipLeaf, 60);
  const turn = rand() * Math.PI;
  const reach = 3 + Math.floor(rand() * 2);
  for (let f = 0; f < 7; f++) {
    const a = turn + (f / 7) * Math.PI * 2;
    for (let s = 1; s <= reach; s++) {
      const droop = s === 1 ? 1 : s === reach ? -1 : s === reach - 1 ? 0 : 1;
      vol.set(tx + Math.cos(a) * s, top + droop, tz + Math.sin(a) * s, s === reach ? tipLeaf : leaf, 40 + s * 32);
      if (s === 2) vol.add(tx + Math.cos(a + 0.35) * s, top, tz + Math.sin(a + 0.35) * s, leaf, 90);
    }
  }
  vol.set(tx + 1, top - 1, tz, C(0x9c6b2e), 0);
  vol.set(tx, top - 1, tz + 1, C(0x7d8f2a), 0);
}

export function rainTree(ctx, x, z, scale = 1) {
  const { vol, rand } = ctx;
  const trunk = C(0x6b4b32);
  const h = Math.round((3 + rand() * 2) * scale);
  vol.box(x, 2, z, x, 2 + h, z, trunk);
  for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) vol.line([x, 1 + h, z], [x + dx * 2 * scale, 3 + h, z + dz * 2 * scale], trunk);
  const greens = [0x3d8f3d, 0x4fa343, 0x68b64a, 0x2f7a39];
  const base = Math.floor(rand() * 2);
  const rx = (4 + rand() * 1.5) * scale;
  for (let dy = 0; dy <= 3; dy++) {
    const r = rx * (dy === 0 ? 0.82 : dy === 1 ? 1 : dy === 2 ? 0.75 : 0.42);
    for (let dz = -Math.ceil(r); dz <= r; dz++)
      for (let dx = -Math.ceil(r); dx <= r; dx++) {
        const k = hash3(x + dx, dy, z + dz);
        if (Math.hypot(dx, dz) > r - (k > 0.7 ? 1 : 0)) continue;
        if (dy === 0 && k < 0.45) continue;
        vol.set(x + dx, 3 + h + dy, z + dz, C(greens[base + Math.floor(k * 2.99)], MAT.FOLIAGE), 26 + dy * 10);
      }
  }
}

export function shrub(ctx, x, z, y = 2) {
  const { vol, rand } = ctx;
  const green = C(rand() > 0.5 ? 0x3f8f3a : 0x4fa043, MAT.FOLIAGE);
  const bloom = C(FLOWER_HUES[Math.floor(rand() * FLOWER_HUES.length)], MAT.FOLIAGE);
  vol.set(x, y, z, green, 8);
  vol.set(x, y + 1, z, bloom, 18);
  for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    if (rand() > 0.5 && !isWater(x + dx, z + dz)) vol.add(x + dx, y, z + dz, rand() > 0.6 ? bloom : green, 10);
  }
}

export function buildNature(ctx) {
  const { vol, rand } = ctx;
  vol.tag = 0;
  const free = (x, z, r) => inIsland(x, z) && !isWater(x, z) && islandRadius(x, z) < 0.97 && ctx.isFree(x, z, r) && !vol.get(x, 2, z);

  // Ornamental palms lining the bay, set back from the water.
  const walk = new Path(PROMENADE, true);
  const p = { x: 0, y: 0, z: 0 };
  for (let s = 3; s < walk.length; s += 6.5) {
    const d = walk.sample(s, p);
    for (const side of [1, -1]) {
      const x = Math.round(p.x - d[2] * 3 * side), z = Math.round(p.z + d[0] * 3 * side);
      const behindWater = isWater(Math.round(p.x - d[2] * 6 * side), Math.round(p.z + d[0] * 6 * side));
      if (!behindWater && free(x, z, 1)) {
        palm(ctx, x, z, 2, 6 + Math.floor(rand() * 3));
        ctx.reserveDisc(x, z, 2);
      }
    }
  }
  // Riverside and south-bank palms.
  for (let x = -90; x <= -40; x += 7) if (free(x, 50, 0)) { palm(ctx, x, 50, 2, 6); ctx.reserveDisc(x, 50, 1); }
  for (const [x, z] of [[-42, 57], [-44, 66], [-77, 55], [-76, 68], [-30, 62], [-22, 67], [-8, 66], [6, 68], [18, 64], [-48, 71], [-72, 72]]) {
    if (free(x, z, 1)) { palm(ctx, x, z, 2, 7 + Math.floor(rand() * 3)); ctx.reserveDisc(x, z, 2); }
  }

  // Great rain trees anchoring the parks.
  const groves = [
    [-12, 64, 1.2], [4, 62, 1], [-28, 55, 0.9], [22, 66, 1], [36, 54, 0.9], [-80, 62, 1.1], [-44, 21, 0.85], [-56, 21, 0.8], [-70, 22, 0.8],
    [-84, 24, 0.8], [46, 30, 0.8], [50, 6, 0.9], [62, -36, 0.8], [-34, -58, 0.9], [20, -60, 1], [34, -58, 1], [6, -61, 0.9], [44, -59, 0.9],
    [-34, 22, 0.75], [96, -30, 0.8], [52, 62, 0.9], [-24, 56, 0.85],
  ];
  for (const [x, z, s] of groves) {
    if (!free(x, z, 1)) continue;
    rainTree(ctx, x, z, s);
    ctx.reserveDisc(x, z, 4.5 * s);
  }

  // Scatter the rest: denser in the gardens, sparse in the city.
  for (let z = -90; z <= 90; z += 3) {
    for (let x = -110; x <= 110; x += 3) {
      const X = x + Math.floor(rand() * 3) - 1, Z = z + Math.floor(rand() * 3) - 1;
      const roll = rand();
      if (!free(X, Z, 0)) continue;
      const gardens = X > 50 || Z > 48;
      const city = X < -39 && Z < 18;
      const lush = fbm2(X * 0.08 + 5, Z * 0.08);
      if (city) {
        if (roll < 0.14 && free(X, Z, 1)) shrub(ctx, X, Z);
      } else if (roll < (gardens ? 0.1 : 0.07) && free(X, Z, 2)) {
        if (lush > 0.5) rainTree(ctx, X, Z, 0.6);
        else palm(ctx, X, Z, 2, 4 + Math.floor(rand() * 4));
        ctx.reserveDisc(X, Z, 2);
      } else if (roll < (gardens ? 0.42 : 0.25)) {
        shrub(ctx, X, Z);
      } else if (roll < 0.62) {
        vol.set(X, 2, Z, C(rand() > 0.85 ? FLOWER_HUES[Math.floor(rand() * 6)] : rand() > 0.5 ? 0x63b648 : 0x52a03f, MAT.FOLIAGE), 14);
      }
    }
  }

  // Water lilies and reeds on the dragonfly lake.
  for (let i = 0; i < 26; i++) {
    const a = rand() * Math.PI * 2, r = Math.sqrt(rand()) * 0.85;
    const x = Math.round(LAKE.x + Math.cos(a) * LAKE.rx * r), z = Math.round(LAKE.z + Math.sin(a) * LAKE.rz * r);
    if (!isWater(x, z)) continue;
    vol.set(x, 1, z, C(0x57a846));
    if (i % 4 === 0) vol.set(x, 2, z, C(0xff8fc0, MAT.FOLIAGE), 6);
  }

  sentosaDetails(ctx);
}

function sentosaDetails(ctx) {
  const { vol, rand } = ctx;
  vol.tag = 15;
  const { x: cx, z: cz } = SENTOSA;
  for (const [dx, dz, h] of [[-12, -4, 8], [-7, -9, 6], [3, -8, 9], [11, -5, 7], [-14, 4, 6], [13, 4, 6], [6, -11, 6], [-2, -5, 7], [14, -1, 5]]) {
    if (vol.get(cx + dx, 1, cz + dz)) palm(ctx, cx + dx, cz + dz, 2, h);
  }
  // Candy-striped lighthouse.
  const lx = cx - 9, lz = cz - 1;
  for (let y = 2; y <= 14; y++) vol.cylinder(lx, y, lz, 2.4 - y * 0.07, y, C(Math.floor(y / 3) % 2 ? 0xe8504c : 0xfaf7f0));
  vol.cylinder(lx, 15, lz, 2.2, 15, C(0x3a4256));
  vol.cylinder(lx, 16, lz, 1.2, 17, C(0xfff1a8, MAT.LAMP));
  vol.cylinder(lx, 18, lz, 2, 18, C(0xe8504c));
  ctx.lights.add(lx + 0.5, 4, lz + 0.5, 1);
  // Parasols and towels along the beach.
  [[-7, 9, 0xff5f6d], [0, 11, 0x2ec4b6], [7, 9, 0xffc53d], [12, 7, 0x7b6cf6]].forEach(([dx, dz, col]) => {
    const x = cx + dx, z = cz + dz;
    vol.box(x, 2, z, x, 3, z, C(0xf4f4f4));
    for (let a = -2; a <= 2; a++)
      for (let b = -2; b <= 2; b++) if (Math.abs(a) + Math.abs(b) <= 3) vol.set(x + a, 4, z + b, C((a + b) & 1 ? col : 0xfffaf0));
    vol.set(x, 5, z, C(col));
    vol.box(x + 2, 2, z - 1, x + 2, 2, z + 1, C(col));
  });
  // Beach hut and volleyball net.
  vol.box(cx + 4, 2, cz - 3, cx + 9, 4, cz + 1, C(0xf2d9a6));
  vol.box(cx + 6, 2, cz + 1, cx + 7, 3, cz + 1, C(0x6b4a30));
  for (let k = 0; k <= 2; k++) vol.box(cx + 3 + k, 5 + k, cz - 4 + k, cx + 10 - k, 5 + k, cz + 2 - k, C(k % 2 ? 0x2a9d8f : 0x23877b));
  vol.box(cx - 3, 2, cz + 5, cx - 3, 4, cz + 5, C(0x8d9298, MAT.METAL));
  vol.box(cx + 3, 2, cz + 5, cx + 3, 4, cz + 5, C(0x8d9298, MAT.METAL));
  for (let x = -2; x <= 2; x++) vol.set(cx + x, 4, cz + 5, C(x & 1 ? 0xffffff : 0xdddddd));
  for (let i = 0; i < 40; i++) {
    const x = cx + Math.floor(rand() * 28) - 14, z = cz - Math.floor(rand() * 9);
    if (vol.get(x, 1, z) && !vol.get(x, 2, z)) shrub(ctx, x, z);
  }
  vol.tag = 0;
}
