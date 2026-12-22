// The railway viaduct and station, bridges, roads, street lamps, the Flyer's
// supports and the cable car pylons.
import { C, MAT } from '../voxel.js';
import { Path } from '../util.js';
import {
  MRT, MRT_Y, STATION, ROAD, ROAD_HALF, HELIX, helixY, CAVENAGH, cavenaghY, PROMENADE, FLYER, CABLE,
  isWater, inIsland, GARDEN_WALK, CBD_WALK, RIVERWALK, SOUTHBANK, MBS_WALK,
} from './layout.js';
import { sculpt } from './model.js';

export const roadPath = new Path(ROAD, true);
export const mrtPath = new Path(MRT, true);

// Visit evenly spaced samples of a path with the sideways unit vector.
function along(path, step, fn) {
  const p = { x: 0, y: 0, z: 0 };
  for (let s = 0, i = 0; s < path.length; s += step, i++) {
    const d = path.sample(s, p);
    const l = Math.hypot(d[0], d[2]) || 1;
    fn(p, -d[2] / l, d[0] / l, i, s, d);
  }
}

function nearRoad(x, z, r) {
  for (let i = 0; i < ROAD.length; i += 2) if (Math.hypot(ROAD[i][0] - x, ROAD[i][1] - z) < r) return true;
  return false;
}

function roads(ctx) {
  const { vol } = ctx;
  vol.tag = 0;
  const line = C(0xf2c94c, MAT.GROUND), white = C(0xf1eee6, MAT.GROUND);
  const deck = C(0x3a3e47, MAT.GROUND), concrete = C(0xb8bcc4), rail = C(0xf0f2f4);
  along(roadPath, 0.5, (p, nx, nz, i, s) => {
    const overWater = isWater(Math.round(p.x), Math.round(p.z));
    for (let w = -3; w <= 3; w += 0.5) {
      const x = Math.round(p.x + nx * w), z = Math.round(p.z + nz * w);
      if (isWater(x, z) || overWater) {
        if (Math.abs(w) <= ROAD_HALF) {
          vol.set(x, 1, z, deck);
          vol.set(x, 0, z, concrete);
        } else {
          vol.set(x, 1, z, concrete);
          vol.set(x, 2, z, rail);
        }
      }
    }
    if (Math.floor(s / 2) % 2 === 0) vol.set(p.x, 1, p.z, line);
  });
  // Zebra crossings.
  for (const s0 of [40, 150, 262, 330]) {
    const p = { x: 0, y: 0, z: 0 };
    for (let k = 0; k < 4; k += 0.5) {
      const d = roadPath.sample(s0 + k, p);
      for (let w = -2; w <= 2; w++) {
        if (w & 1) continue;
        vol.set(p.x - d[2] * w, 1, p.z + d[0] * w, white);
      }
    }
  }
  // Keep planting off the carriageway.
  for (const [x, z] of ROAD) ctx.reserveDisc(x, z, ROAD_HALF + 0.8);
  // Lamp posts alternating along both kerbs.
  along(roadPath, 17, (p, nx, nz, i) => {
    const side = i % 2 ? 1 : -1;
    const x = Math.round(p.x + nx * 4 * side), z = Math.round(p.z + nz * 4 * side);
    if (inIsland(x, z) && !isWater(x, z) && ctx.isFree(x, z)) ctx.lamp(x, 2, z, 5, 0xffc878);
  });
}

function promenade(ctx) {
  const { vol } = ctx;
  const path = new Path(PROMENADE, true);
  along(path, 9, (p, nx, nz, i) => {
    // Lamps stand on the water's edge of the walk.
    for (const side of [1, -1]) {
      const wx = Math.round(p.x + nx * 4 * side), wz = Math.round(p.z + nz * 4 * side);
      if (!isWater(wx, wz)) continue;
      const x = Math.round(p.x + nx * 1.8 * side), z = Math.round(p.z + nz * 1.8 * side);
      if (!isWater(x, z) && ctx.isFree(x, z)) ctx.lamp(x, 2, z, 3);
    }
  });
  along(path, 14, (p, nx, nz, i) => {
    for (const side of [1, -1]) {
      const x = Math.round(p.x + nx * 2.6 * side), z = Math.round(p.z + nz * 2.6 * side);
      if (isWater(x, z) || isWater(Math.round(p.x + nx * 5 * side), Math.round(p.z + nz * 5 * side)) || !ctx.isFree(x, z, 1)) continue;
      const tx = Math.abs(nx) > Math.abs(nz) ? 0 : 1, tz = 1 - tx;
      vol.box(x, 2, z, x + tx, 2, z + tz, C(0x8a5a34));
      ctx.reserve(x, z, x + tx, z + tz);
    }
  });
  // Stone coping along the water.
  for (const [px, pz] of PROMENADE) ctx.reserveDisc(px, pz, 1.4);
  for (const walk of [GARDEN_WALK, CBD_WALK]) for (const [px, pz] of walk) ctx.reserveDisc(px, pz, 1.2);
  for (const walk of [RIVERWALK, SOUTHBANK, MBS_WALK])
    for (let i = 1; i < walk.length; i++) {
      const [ax, az] = walk[i - 1], [bx, bz] = walk[i];
      for (let t = 0; t <= 1; t += 0.02) ctx.reserveDisc(ax + (bx - ax) * t, az + (bz - az) * t, 1.2);
    }
  for (let x = -88; x <= -40; x += 9) ctx.lamp(x, 2, 49, 3);
  for (const [x, z] of GARDEN_WALK.filter((_, i) => i % 14 === 0)) {
    const lx = Math.round(x + 2), lz = Math.round(z);
    if (ctx.isFree(lx, lz) && !isWater(lx, lz)) ctx.lamp(lx, 2, lz, 3, 0xb8ffd8);
  }
}

function railway(ctx) {
  const { vol } = ctx;
  vol.tag = 14;
  const deck = C(0xd8d5ce), side = C(0xbfbbb2), rail = C(0x525a66, MAT.METAL), pillar = C(0xb9b6ae);
  const Y = MRT_Y - 1;
  along(mrtPath, 0.5, (p, nx, nz, i, s) => {
    for (let w = -2.5; w <= 2.5; w += 0.5) {
      const x = p.x + nx * w, z = p.z + nz * w;
      vol.set(x, Y, z, Math.abs(w) > 1.9 ? side : deck);
    }
    vol.set(p.x + nx, Y, p.z + nz, rail);
    vol.set(p.x - nx, Y, p.z - nz, rail);
    for (const w of [-2.5, 2.5]) {
      vol.set(p.x + nx * w, Y - 1, p.z + nz * w, Math.floor(s / 3) % 3 === 0 ? C(0x7fe8ff, MAT.SHOW) : side, 60);
    }
  });
  along(mrtPath, 13, (p) => {
    let x = Math.round(p.x), z = Math.round(p.z);
    if (nearRoad(x, z, ROAD_HALF + 1.5)) return;
    const base = isWater(x, z) ? -2 : 2;
    vol.box(x, base, z, x + 1, Y - 2, z + 1, pillar);
    vol.box(x - 1, Y - 1, z - 1, x + 2, Y - 1, z + 2, pillar);
    ctx.reserve(x - 1, z - 1, x + 2, z + 2);
  });

  // Station with a curved canopy.
  const { x: sx, z: sz } = STATION;
  const floor = C(0xe9e4d8), canopy = C(0xf4f7f9), accent = C(0xd93a3a), glass = C(0xa9e0f5, MAT.GLASS);
  vol.box(sx - 14, Y, sz - 5, sx + 14, Y, sz - 3, floor);
  vol.box(sx - 14, Y - 1, sz - 5, sx + 14, Y - 1, sz - 3, side);
  for (let x = sx - 12; x <= sx + 12; x += 8) {
    vol.box(x, 2, sz - 4, x, Y - 2, sz - 4, pillar);
    vol.box(x, Y + 1, sz - 5, x, Y + 5, sz - 5, C(0xaab4be, MAT.METAL));
    vol.set(x, Y + 4, sz - 4, C(0xeaf6ff, MAT.LAMP));
    ctx.lights.add(x + 0.5, Y + 3, sz - 3.5, 0.8);
  }
  for (let x = sx - 14; x <= sx + 14; x++) {
    for (let z = -6; z <= 3; z++) {
      const lift = Math.round(Math.cos(((z + 1.5) / 5.2) * 1.3) * 1.7);
      vol.set(x, Y + 4 + lift, sz + z, z === -6 || z === 3 ? accent : (x % 6 === 0 ? glass : canopy));
    }
  }
  vol.box(sx - 13, Y + 1, sz - 6, sx + 13, Y + 2, sz - 6, glass);
  // Lift tower down to the street.
  vol.box(sx + 16, 2, sz - 6, sx + 18, Y + 3, sz - 4, C(0x9fd4ea, MAT.WINDOW));
  vol.box(sx + 16, Y + 4, sz - 6, sx + 18, Y + 4, sz - 4, accent);
  vol.box(sx + 17, Y + 5, sz - 5, sx + 17, Y + 7, sz - 5, C(0xd93a3a, MAT.NEON));
  ctx.reserve(sx - 15, sz - 7, sx + 19, sz + 3);
  vol.tag = 0;
}

function bridges(ctx) {
  const { vol } = ctx;
  vol.tag = 12;
  const z0 = HELIX.z;
  // Helix bridge: a deck threaded through counter-wound steel strands.
  {
    const ox = HELIX.x0 - 2, oz = HELIX.z - 6;
    const span = (HELIX.x1 - HELIX.x0 + 4) * 2;
    const h = sculpt(ctx, { origin: [ox, 0, oz], tag: 12, bounds: [-1, -8, -1, span + 1, 36, 25] });
    const steel = C(0xdde5ec, MAT.METAL), inner = C(0xaab8c8, MAT.METAL), bead = C(0xbfe8ff, MAT.SHOW);
    const wood = C(0xc08f5e), edge = C(0x8fa0b0, MAT.METAL), rail = C(0xe8edf2, MAT.METAL);
    const at = (x, radius, angle) => {
      const cy = helixY(x) + 2.1;
      return [(x - ox) * 2, (cy + Math.sin(angle) * radius) * 2, (HELIX.z - oz) * 2 + Math.cos(angle) * radius * 2];
    };
    for (let x = HELIX.x0; x <= HELIX.x1; x += 0.25) {
      const X = Math.round((x - ox) * 2), Y = Math.floor(helixY(x) * 2) - 1;
      for (let dz = -4; dz <= 4; dz++) {
        h.set(X, Y, 12 + dz, Math.abs(dz) === 4 ? edge : wood);
        h.set(X, Y - 1, 12 + dz, edge);
      }
      for (const dz of [-4, 4]) {
        h.set(X, Y + 2, 12 + dz, rail);
        if (X % 4 === 0) h.set(X, Y + 1, 12 + dz, rail);
      }
    }
    const strands = [[3.5, 0.58, 0, steel, 0], [3.5, 0.58, Math.PI, steel, 128], [2.8, -0.58, Math.PI / 2, inner, 64], [2.8, -0.58, -Math.PI / 2, inner, 192]];
    for (const [radius, twist, phase, id, extra] of strands) {
      let prev = null;
      const beads = [];
      for (let x = HELIX.x0, n = 0; x <= HELIX.x1 + 0.01; x += 0.3, n++) {
        const q = at(x, radius, x * twist + phase);
        if (prev) h.line(prev, q, id, 0, extra);
        if (n % 3 === 0 && id === steel) beads.push(q);
        prev = q;
      }
      for (const [bx, by, bz] of beads) for (const dy of [0, 1]) h.set(bx, by + dy, bz, bead, extra);
    }
    // Spokes tying the strands to the deck.
    for (let x = HELIX.x0 + 1; x <= HELIX.x1 - 1; x += 2.7) {
      for (const phase of [0, Math.PI]) h.line(at(x, 3.5, x * 0.58 + phase), at(x, 2.6, x * 0.58 + phase + 0.5), inner, 0, 30);
    }
  }
  for (const x of [-17, 3, 23]) {
    const top = Math.round(helixY(x)) - 2;
    vol.box(x, -2, z0 - 1, x, top, z0 - 1, C(0x9aa6b2, MAT.METAL));
    vol.box(x, -2, z0 + 1, x, top, z0 + 1, C(0x9aa6b2, MAT.METAL));
    vol.box(x, top, z0 - 1, x, top, z0 + 1, C(0x9aa6b2, MAT.METAL));
  }
  ctx.reserve(HELIX.x0 - 1, z0 - 5, HELIX.x1 + 1, z0 + 5);

  // Cavenagh suspension bridge over the river.
  vol.tag = 0;
  const cx = CAVENAGH.x;
  const white = C(0xf2f0ea), green = C(0x4d7f72), chain = C(0xdfe6ea, MAT.METAL);
  for (let z = CAVENAGH.z0; z <= CAVENAGH.z1; z += 0.5) {
    const y = Math.round(cavenaghY(z)) - 1;
    for (let dx = -2; dx <= 2; dx++) vol.set(cx + dx, y, z, Math.abs(dx) === 2 ? white : C(0xc9b79a));
    vol.set(cx - 2, y + 1, z, chain);
    vol.set(cx + 2, y + 1, z, chain);
  }
  for (const [tz, end] of [[37, CAVENAGH.z0], [46, CAVENAGH.z1]]) {
    for (const dx of [-2, 2]) {
      vol.box(cx + dx, -2, tz, cx + dx, 10, tz, green);
      vol.set(cx + dx, 11, tz, C(0xffd48a, MAT.LAMP));
      vol.line([cx + dx, 10, tz], [cx + dx, 3, end], chain);
      vol.line([cx + dx, 10, tz], [cx + dx, 6, 41.5], chain);
    }
  }
  ctx.reserve(cx - 3, CAVENAGH.z0 - 1, cx + 3, CAVENAGH.z1 + 1);
}

function flyerBase(ctx) {
  const { vol } = ctx;
  vol.tag = 6;
  const { x, z, hub } = FLYER;
  const white = C(0xf2f4f6, MAT.METAL);
  // Terminal building with a roof garden.
  for (let y = 2; y <= 8; y++)
    for (let dz = -9; dz <= 9; dz++)
      for (let dx = -13; dx <= 13; dx++) {
        const d = Math.hypot(dx / 13, dz / 9);
        if (d > 1) continue;
        const skin = d > 0.86;
        vol.set(x + dx, y, z + dz, y % 3 === 1 ? C(0xe9ecee) : skin ? (dx % 3 === 0 ? C(0xcfd8df) : C(0x6fb2cc, MAT.WINDOW)) : C(0xcfd8df));
      }
  for (let dz = -9; dz <= 9; dz++)
    for (let dx = -13; dx <= 13; dx++) {
      const d = Math.hypot(dx / 13, dz / 9);
      if (d <= 1) vol.set(x + dx, 9, z + dz, d > 0.82 ? C(0xf4f6f8) : C((dx + dz) % 3 === 0 ? 0x57a846 : 0x69b84f));
    }
  for (const side of [-1, 1]) {
    for (const lean of [-1, 1]) vol.line([x + lean * 9, 2, z + side * 7], [x, hub, z + side * 4], white, 0.95);
    vol.line([x - 4.5, 17, z + side * 5.5], [x + 4.5, 17, z + side * 5.5], white, 0);
  }
  vol.box(x - 1, hub - 1, z - 5, x + 1, hub + 1, z + 5, C(0xc9d2da, MAT.METAL));
  vol.box(x, hub, z - 6, x, hub, z + 6, C(0x8ce4ff, MAT.SHOW));
  ctx.reserve(x - 14, z - 10, x + 14, z + 10);
  for (const dx of [-11, 0, 11]) ctx.lights.add(x + dx + 0.5, 4, z + 10.5, 1);
  vol.tag = 0;
}

function cableCar(ctx) {
  const { vol } = ctx;
  vol.tag = 16;
  const red = C(0xd9483f), steel = C(0xcdd4db, MAT.METAL);
  for (const [x, y, z] of [CABLE.a, CABLE.b]) {
    for (const [dx, dz] of [[-2, -2], [2, -2], [-2, 2], [2, 2]]) vol.line([x + dx, 2, z + dz], [x + dx * 0.5, y - 3, z + dz * 0.5], steel);
    for (let h = 5; h < y - 3; h += 4) {
      const k = 2 - ((h - 2) / (y - 5)) * 1.0;
      vol.box(x - k, h, z - k, x + k, h, z - k, steel);
      vol.box(x - k, h, z + k, x + k, h, z + k, steel);
      vol.box(x - k, h, z - k, x - k, h, z + k, steel);
      vol.box(x + k, h, z - k, x + k, h, z + k, steel);
    }
    vol.box(x - 3, y - 3, z - 3, x + 3, y - 3, z + 3, C(0xf4f6f8));
    vol.box(x - 3, y + 2, z - 3, x + 3, y + 2, z + 3, red);
    for (const [dx, dz] of [[-3, -3], [3, -3], [-3, 3], [3, 3]]) vol.box(x + dx, y - 2, z + dz, x + dx, y + 1, z + dz, steel);
    vol.set(x, y + 3, z, C(0xff3348, MAT.LAMP));
    ctx.reserveDisc(x, z, 4);
  }
  // Two sagging cables, one for each direction.
  const [a, b] = [CABLE.a, CABLE.b];
  const dx = b[0] - a[0], dz = b[2] - a[2];
  const l = Math.hypot(dx, dz);
  for (const off of [-2.5, 2.5]) {
    for (let i = 0; i <= 260; i++) {
      const t = i / 260;
      const sag = Math.sin(t * Math.PI) * 3;
      vol.set(a[0] + dx * t - (dz / l) * off, a[1] + (b[1] - a[1]) * t - sag + 1, a[2] + dz * t + (dx / l) * off, C(0x5a6270, MAT.METAL));
    }
  }
  vol.tag = 0;
}

export function buildInfrastructure(ctx) {
  cableCar(ctx);
  flyerBase(ctx);
  railway(ctx);
  bridges(ctx);
  roads(ctx);
  promenade(ctx);
}
