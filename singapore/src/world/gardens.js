// Gardens by the Bay: Supertree grove, the OCBC-style skyway and the two
// glass conservatories.
import { C, MAT } from '../voxel.js';
import { hash3 } from '../util.js';
import { sculpt } from './model.js';
import { SUPERTREES, SKYWAY, SKYWAY_Y, FLOWER_DOME, CLOUD_FOREST, GROUND_Y } from './layout.js';

function supertree(ctx, tree, index) {
  const H = tree.h * 2, R = tree.r * 2;
  const vol = sculpt(ctx, {
    origin: [tree.x, GROUND_Y, tree.z], tag: 2,
    bounds: [-R - 3, 0, -R - 3, R + 3, H + 14, R + 3],
  });
  const steel = [C(0x7a2f66), C(0x8d3a72), C(0x682856)];
  const rib = C(0xb44d8c, MAT.SHOW);
  const greens = [C(0x3e8c3a, MAT.FOLIAGE), C(0x5aa843, MAT.FOLIAGE), C(0x2f7438, MAT.FOLIAGE)];
  const flower = [C(0xff5fa2, MAT.FOLIAGE), C(0xffb13d, MAT.FOLIAGE), C(0xf6f0ff, MAT.FOLIAGE)];
  const branch = C(0xb8498e, MAT.SHOW);
  const tip = C(0xe06fb4, MAT.SHOW);
  const y0 = Math.round(H * 0.68);
  const base = 3.2 + tree.r * 0.22;
  const trunkR = (t) => base - Math.sin(Math.min(1, t * 1.15) * Math.PI * 0.62) * (base * 0.42);

  for (let y = 0; y <= y0 + 2; y++) {
    const t = y / y0;
    const r = trunkR(t);
    for (let z = -7; z <= 7; z++)
      for (let x = -7; x <= 7; x++) {
        const d = Math.hypot(x, z);
        if (d > r + 0.3) continue;
        const a = Math.atan2(z, x);
        const h = hash3(x + index * 31, Math.floor(y / 2), z);
        let id = steel[Math.floor(h * 3)];
        if (t < 0.82 && d > r - 1.2) {
          // Vertical garden clinging to the lower trunk.
          if (hash3(x, Math.floor(y / 3) + index, z) > 0.14 + t * 0.55) id = h > 0.93 ? flower[index % 3] : greens[Math.floor(h * 3)];
        }
        vol.set(x, y, z, id, 6);
      }
    // Light ribs running up the trunk.
    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * Math.PI * 2 + y * 0.045;
      vol.set(Math.cos(a) * (r + 0.4), y, Math.sin(a) * (r + 0.4), rib, k * 18);
    }
  }

  const arms = tree.r > 6.5 ? 12 : 10;
  const lift = H - y0;
  const point = (a, s) => {
    const r = trunkR(1) + (R - trunkR(1)) * Math.pow(s, 1.5);
    return [Math.cos(a) * r, y0 + lift * Math.pow(s, 0.62), Math.sin(a) * r];
  };
  for (let k = 0; k < arms; k++) {
    const a = (k / arms) * Math.PI * 2;
    const phase = Math.round((k / arms) * 90);
    let prev = point(a, 0);
    for (let i = 1; i <= 22; i++) {
      const s = i / 22;
      const p = point(a, s);
      vol.line(prev, p, s > 0.85 ? tip : branch, s < 0.2 ? 0.8 : 0, phase);
      prev = p;
    }
    // Each arm forks towards the rim.
    for (const side of [-1, 1]) {
      let q = point(a, 0.5);
      for (let i = 1; i <= 10; i++) {
        const s = 0.5 + i / 20;
        const p = point(a + side * (i / 10) * (Math.PI / arms) * 0.9, s);
        vol.line(q, p, s > 0.85 ? tip : branch, 0, phase);
        q = p;
      }
      const leaf = point(a + side * (Math.PI / arms) * 0.5, 0.74);
      vol.add(leaf[0], leaf[1] + 1, leaf[2], greens[(k + index) % 3], 30);
    }
  }
  // Rim hoop (drawn as one connected thread) and an inner hoop of struts.
  for (const [s, id, step] of [[1, tip, 1], [0.76, branch, 2]]) {
    const r = trunkR(1) + (R - trunkR(1)) * Math.pow(s, 1.5);
    const y = y0 + lift * Math.pow(s, 0.62);
    const n = Math.round(r * Math.PI * 2 / 1.2);
    for (let i = 0; i < n; i++) {
      if (step === 2 && i % 3 === 2) continue;
      const a = (i / n) * Math.PI * 2;
      vol.set(Math.cos(a) * r, y, Math.sin(a) * r, id, Math.round((i / n) * 90));
    }
  }
  const crownY = Math.round(y0 + lift * 0.55);
  vol.cylinder(0, crownY, 0, trunkR(1) + 2, crownY, C(0x2b3a67, MAT.METAL));
  vol.cylinder(0, crownY + 1, 0, 1.5, crownY + 1, C(0xffd9a0, MAT.LAMP));

  if (index === 0) {
    // Observatory pod crowning the tallest tree.
    for (let y = crownY + 1; y <= H - 2; y++) vol.cylinder(0, y, 0, 1.6, y, C(0x9a3f7c));
    vol.cylinder(0, H - 1, 0, 6, H - 1, C(0xf0eef4));
    vol.cylinder(0, H, 0, 5.5, H + 3, C(0x9fdcf5, MAT.WINDOW), 1);
    vol.cylinder(0, H + 4, 0, 7, H + 4, C(0xf0eef4));
    vol.cylinder(0, H + 5, 0, 4, H + 5, C(0xd45aa8, MAT.SHOW), 0, 40);
    vol.line([0, H + 6, 0], [0, H + 11, 0], C(0xcfd6de, MAT.METAL));
    vol.set(0, H + 12, 0, C(0xff3348, MAT.LAMP));
  }
  ctx.reserveDisc(tree.x, tree.z, trunkR(0) / 2 + 1.5);
}

function skyway(ctx) {
  const vol = sculpt(ctx, { origin: [60, 0, -34], tag: 2, bounds: [0, 24, 0, 76, 56, 88] });
  const deck = C(0xf3f1ec);
  const edge = C(0xffcc55, MAT.SHOW);
  const rail = C(0xb9c2cc, MAT.METAL);
  const cable = C(0xd8dee6, MAT.METAL);
  const y = SKYWAY_Y * 2;
  const toLocal = (x, z) => [(x - 60) * 2, (z + 34) * 2];
  SKYWAY.forEach((path, pi) => {
    path.forEach(([x, z], i) => {
      const [lx, lz] = toLocal(x, z);
      const next = path[Math.min(i + 1, path.length - 1)], prev = path[Math.max(i - 1, 0)];
      let dx = next[0] - prev[0], dz = next[1] - prev[1];
      const l = Math.hypot(dx, dz) || 1;
      dx /= l; dz /= l;
      for (let w = -2; w <= 2; w += 0.5) {
        const ex = lx - dz * w, ez = lz + dx * w;
        const side = Math.abs(w) === 2;
        vol.set(ex, y - 1, ez, side ? edge : deck, pi * 30);
        if (side && i % 3 === 0) vol.set(ex, y, ez, rail);
        if (side) vol.set(ex, y + 1, ez, rail);
      }
      // Hanger cables up to the nearer trunk.
      if (i % 9 === 4) {
        const near = SUPERTREES.reduce((b, t) => (Math.hypot(t.x - x, t.z - z) < Math.hypot(b.x - x, b.z - z) ? t : b));
        const [tx, tz] = toLocal(near.x, near.z);
        const top = (GROUND_Y + near.h * 0.68) * 2;
        if (Math.hypot(near.x - x, near.z - z) < 11 && top > y + 4) vol.line([lx, y + 1, lz], [tx, top, tz], cable);
      }
    });
  });
}

function shellVoxels(vol, hx, hy, hz, inside, paint) {
  for (let y = 0; y <= hy + 1; y++)
    for (let z = -hz; z <= hz; z++)
      for (let x = -hx; x <= hx; x++) {
        if (!inside(x, y, z)) continue;
        if (inside(x + 1, y, z) && inside(x - 1, y, z) && inside(x, y + 1, z) && inside(x, y, z + 1) && inside(x, y, z - 1)) continue;
        paint(x, y, z);
      }
}

const FLOWERS = [0xff5f8f, 0xffc93c, 0xf5f0ff, 0xc264ff, 0xff8a3d, 0xe8385c];

function flowerDome(ctx) {
  const D = FLOWER_DOME;
  const hx = D.rx * 2, hy = D.h * 2, hz = D.rz * 2;
  const vol = sculpt(ctx, { origin: [D.x, GROUND_Y, D.z], tag: 3, bounds: [-hx - 4, 0, -hz - 4, hx + 4, hy + 8, hz + 4] });
  const height = (x) => hy * (1 + 0.14 * (x / hx));
  const inside = (x, y, z) => (x / hx) ** 2 + (y / height(x)) ** 2 + (z / hz) ** 2 <= 1;
  const frame = C(0xf4f6f8, MAT.METAL);
  const glass = C(0xbfeaff, MAT.GLASS);
  shellVoxels(vol, hx, Math.round(hy * 1.16), hz, inside, (x, y, z) => {
    const rib = ((x % 7) + 7) % 7 === 0;
    const hoop = y <= 1;
    vol.set(x, y, z, rib || hoop ? frame : glass);
    if (rib && y > 3) {
      const n = Math.hypot(x / hx ** 2, y / hy ** 2, z / hz ** 2) || 1;
      vol.set(x + (x / hx ** 2 / n) * 1.6, y + (y / hy ** 2 / n) * 1.6, z + (z / hz ** 2 / n) * 1.6, frame);
    }
  });
  // Terraced flower fields.
  for (let z = -hz + 2; z <= hz - 2; z++)
    for (let x = -hx + 2; x <= hx - 2; x++) {
      if ((x / (hx - 2)) ** 2 + (z / (hz - 2)) ** 2 > 1) continue;
      const terrace = Math.max(0, Math.floor((-z) / 6));
      const h = hash3(x, 3, z);
      vol.box(x, 0, z, x, terrace, z, C(0x7b5b3f));
      const band = Math.floor((x * 0.35 + z * 0.8 + Math.sin(x * 0.2) * 3) / 3);
      const path = Math.abs(z - Math.round(Math.sin(x * 0.18) * 5)) <= 1;
      if (path) vol.set(x, terrace + 1, z, C(0xe6d3aa));
      else if (h > 0.45) vol.set(x, terrace + 1, z, C(FLOWERS[((band % 6) + 6) % 6], MAT.FOLIAGE), 8);
      else vol.set(x, terrace + 1, z, C(0x4f9a3f, MAT.FOLIAGE), 8);
      if (h > 0.962) vol.set(x, terrace + 2, z, C(h > 0.985 ? 0xffd9a0 : 0xff9ad0, MAT.GLOW));
    }
  // A bottle-trunked baobab and a few olive trees.
  vol.cylinder(-9, 2, -3, (t) => 3.4 - t * 1.8, 15, C(0x9a8268));
  for (const [dx, dz] of [[5, 0], [-5, 1], [1, 5], [-1, -5], [3, -3]]) {
    vol.line([-9, 15, -3], [-9 + dx, 19, -3 + dz], C(0x9a8268), 0.6);
    vol.ellipsoid(-9 + dx, 20, -3 + dz, 2.6, 1.6, 2.6, C(0x6aa84f, MAT.FOLIAGE), 0, 10);
  }
  for (const [tx, tz] of [[8, 5], [15, -4], [4, -9], [-19, 4], [19, 4]]) {
    vol.line([tx, 1, tz], [tx, 8, tz], C(0x7a5c3c), 0.5);
    vol.ellipsoid(tx, 11, tz, 3.4, 3, 3.4, C(0x5b9b48, MAT.FOLIAGE), 0, 12);
  }
  ctx.reserve(D.x - D.rx - 2, D.z - D.rz - 2, D.x + D.rx + 2, D.z + D.rz + 2);
}

function cloudForest(ctx) {
  const D = CLOUD_FOREST;
  const hx = D.rx * 2, hy = D.h * 2, hz = D.rz * 2;
  const vol = sculpt(ctx, { origin: [D.x, GROUND_Y, D.z], tag: 4, bounds: [-hx - 8, 0, -hz - 4, hx + 8, hy + 6, hz + 4] });
  // The crown leans to one side, giving the dome its asymmetric profile.
  const inside = (x, y, z) => {
    const sx = x - (y / hy) ** 2 * 6;
    const w = 1 - (y / hy) ** 2 * 0.18;
    return (sx / (hx * w)) ** 2 + (y / hy) ** 2.4 + (z / (hz * w)) ** 2 <= 1;
  };
  const frame = C(0xf4f6f8, MAT.METAL);
  const glass = C(0xb4e4ff, MAT.GLASS);
  shellVoxels(vol, hx + 7, hy, hz, inside, (x, y, z) => {
    const a = Math.atan2(z, x - (y / hy) ** 2 * 6);
    const s = (a / (Math.PI * 2)) * 18 + y * 0.055;
    const rib = Math.abs(s - Math.round(s)) < 0.1 || y <= 1;
    vol.set(x, y, z, rib ? frame : glass);
  });
  // The planted mountain.
  const greens = [0x2f7a37, 0x3f9142, 0x57a846, 0x6dbb4a, 0x276b3c];
  const peak = Math.round(hy * 0.68);
  for (let y = 0; y <= peak; y++) {
    const r = 10.5 - (y / peak) * 6;
    for (let z = -12; z <= 12; z++)
      for (let x = -12; x <= 12; x++) {
        const bump = hash3(Math.floor(x / 2), Math.floor(y / 3), Math.floor(z / 2)) * 2.4;
        if (Math.hypot(x, z) > r + bump - 1.2) continue;
        const h = hash3(x, y, z);
        const fall = Math.abs(x) <= 1 && z > 0 && y > 4;
        let id = C(greens[Math.floor(h * greens.length)], MAT.FOLIAGE);
        if (h > 0.965) id = C(FLOWERS[Math.floor(hash3(z, y, x) * 6)], MAT.FOLIAGE);
        if (fall) id = C(0x9fdcf0, MAT.POOL);
        else if (h < 0.035) id = C(h < 0.018 ? 0xffd27a : 0x8fffd0, MAT.GLOW);
        vol.set(x, y, z, id, 3);
      }
  }
  // Ring walkways around the summit.
  for (const [y, r] of [[Math.round(peak * 0.5), 13], [Math.round(peak * 0.82), 9.5]]) {
    for (let i = 0; i < 220; i++) {
      const a = (i / 220) * Math.PI * 2;
      const x = Math.cos(a) * r, z = Math.sin(a) * r;
      vol.set(x, y, z, frame);
      vol.set(Math.cos(a) * (r - 1), y, Math.sin(a) * (r - 1), C(0xd8c9a8));
      if (i % 6 === 0) vol.set(x, y + 1, z, C(0xffd9a0, MAT.LAMP));
    }
  }
  vol.ellipsoid(0, peak + 1, 0, 4, 2.5, 4, C(0x3f9142, MAT.FOLIAGE), 0, 12);
  vol.cylinder(0, 0, 0, 14, 0, C(0x6f8f6a));
  ctx.reserve(D.x - D.rx - 2, D.z - D.rz - 2, D.x + D.rx + 2, D.z + D.rz + 2);
}

export function buildGardens(ctx) {
  SUPERTREES.forEach((t, i) => supertree(ctx, t, i));
  skyway(ctx);
  flowerDome(ctx);
  cloudForest(ctx);
}
