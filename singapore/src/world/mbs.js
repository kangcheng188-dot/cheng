// Marina Bay Sands: three splayed hotel towers, the boat-shaped SkyPark with
// its infinity pool, the shell-roofed shoppes and a glass lantern on the bay.
import { C, MAT } from '../voxel.js';
import { smooth, clamp } from '../util.js';
import { MBS, WATER_Y } from './layout.js';

export const DECK = { x0: -6, x1: 64, y: MBS.deck + 3 };
export function deckShape(x) {
  const u = clamp((x - DECK.x0) / (DECK.x1 - DECK.x0), 0, 1);
  const zc = -47 + Math.sin(u * Math.PI) * 1.8;
  const half = 6.6 * Math.min(1, Math.pow(Math.min(u * 4.2, (1 - u) * 7) + 0.06, 0.55));
  return { zc, half };
}

export function buildMBS(ctx) {
  const { vol } = ctx;
  vol.tag = 1;
  const slab = C(0xeef3f6);
  const slabShade = C(0xc7d3dc);
  const glassA = C(0x4f86b4, MAT.WINDOW);
  const glassB = C(0x659bc4, MAT.WINDOW);
  const side = C(0x35597c, MAT.WINDOW);
  const top = MBS.deck;

  MBS.towers.forEach((cx, index) => {
    for (let y = 2; y <= top; y++) {
      const t = (y - 2) / (top - 2);
      const half = 5 + 2.3 * Math.pow(1 - t, 2.4);
      const x0 = Math.round(cx - half), x1 = Math.round(cx + half);
      // The bay-side slab sweeps outward towards the ground.
      const sweep = Math.round(7 * Math.pow(1 - smooth(Math.min(1, t / 0.74)), 1.25));
      const backLean = Math.round(1.6 * Math.pow(1 - t, 2));
      const slabs = [
        [-51 - backLean, -47 - backLean],
        [-46 + sweep, -42 + sweep],
      ];
      slabs.forEach(([z0, z1], s) => {
        for (let z = z0; z <= z1; z++) {
          for (let x = x0; x <= x1; x++) {
            const edgeX = x === x0 || x === x1;
            const faceZ = z === z0 || z === z1;
            let id;
            if (y % 3 === 2) id = edgeX || faceZ ? slab : slabShade;
            else if (edgeX) id = (z - z0) % 4 === 2 ? slab : side;
            else id = (x - x0) % 6 === 3 && s === 1 ? slabShade : (x + y + index) % 5 < 2 ? glassB : glassA;
            vol.set(x, y, z, id);
          }
        }
      });
    }
    ctx.reserve(cx - 7, -54, cx + 7, -35);
  });

  // Sky bridge of glazing inside each atrium, low down.
  for (const cx of MBS.towers) vol.box(cx - 3, 8, -46, cx + 3, 9, -41, C(0x9ed4ef, MAT.WINDOW));

  // SkyPark hull, deck and pool.
  vol.tag = 18;
  const hull = C(0xf4f6f8);
  const hullShade = C(0xcdd6de);
  const wood = C(0xb78858);
  const woodB = C(0xa87a4c);
  const pool = C(0x35d3df, MAT.POOL);
  const rim = C(0xffffff);
  for (let x = DECK.x0; x <= DECK.x1; x++) {
    const { zc, half } = deckShape(x);
    const layers = [
      [DECK.y - 3, half - 2.6, hullShade],
      [DECK.y - 2, half - 1.1, hull],
      [DECK.y - 1, half - 0.2, hull],
      [DECK.y, half, rim],
    ];
    for (const [y, h, id] of layers) {
      if (h <= 0) continue;
      for (let z = Math.round(zc - h); z <= Math.round(zc + h); z++) vol.set(x, y, z, id);
    }
    const zn = Math.round(zc - half), zs = Math.round(zc + half);
    // Light strip running round the hull.
    vol.set(x, DECK.y - 2, Math.round(zc + half - 1.1), C(0x9fe8ff, MAT.SHOW), 30);
    vol.set(x, DECK.y - 2, Math.round(zc - half + 1.1), C(0x9fe8ff, MAT.SHOW), 30);
    for (let z = zn + 1; z <= zs - 1; z++) vol.set(x, DECK.y, z, (x + z) % 3 === 0 ? woodB : wood);
    if (x > 2 && x < 57) {
      for (let z = zs - 3; z <= zs; z++) vol.set(x, DECK.y, z, pool);
      vol.set(x, DECK.y, zs - 4, rim);
    } else {
      vol.set(x, DECK.y + 1, zs, C(0xbfe6f5, MAT.GLASS));
    }
    vol.set(x, DECK.y + 1, zn, x % 3 === 0 ? C(0x90a4b4, MAT.METAL) : C(0xbfe6f5, MAT.GLASS));
  }
  // Palms, loungers and cabanas on the roof.
  const trunk = C(0x8a6238);
  const leaf = C(0x3f9e44, MAT.FOLIAGE);
  const leafL = C(0x62bd4c, MAT.FOLIAGE);
  for (let x = 0; x <= 58; x += 6) {
    const { zc, half } = deckShape(x);
    const z = Math.round(zc - half + 2);
    for (let i = 1; i <= 3; i++) vol.set(x, DECK.y + i, z, trunk);
    vol.set(x, DECK.y + 4, z, leafL, 30);
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      vol.set(x + dx, DECK.y + 4, z + dz, leaf, 70);
      vol.set(x + dx * 2, DECK.y + 3, z + dz * 2, leaf, 120);
    }
    const lz = Math.round(zc + half - 5);
    vol.set(x + 2, DECK.y + 1, lz, C(0xfafafa));
    vol.set(x + 3, DECK.y + 1, lz, (x / 6) % 2 ? C(0xff8a5c) : C(0x5cc8ff));
  }
  for (const x of [15, 39]) {
    const z = Math.round(deckShape(x).zc - 1);
    for (const [dx, dz] of [[0, 0], [4, 0], [0, 2], [4, 2]]) vol.box(x + dx, DECK.y + 1, z + dz, x + dx, DECK.y + 2, z + dz, C(0x6b4a30));
    vol.box(x, DECK.y + 3, z, x + 4, DECK.y + 3, z + 2, C(0xf6efe0));
    vol.box(x + 1, DECK.y + 4, z + 1, x + 3, DECK.y + 4, z + 1, C(0xf6efe0));
    vol.set(x + 2, DECK.y + 2, z + 1, C(0xffd9a0, MAT.LAMP));
  }
  // Observation deck beacon at the cantilever tip.
  vol.box(-3, DECK.y + 1, -47, -3, DECK.y + 3, -47, C(0x90a4b4, MAT.METAL));
  vol.set(-3, DECK.y + 4, -47, C(0xff4050, MAT.LAMP));

  // The shoppes: three rippling white roofs over glazed fronts.
  vol.tag = 1;
  for (let x = 1; x <= 57; x++) {
    const bay = ((x - 1) % 19) / 18;
    const crest = 3 + Math.round(Math.sin(bay * Math.PI) * 2.6);
    for (let z = -37; z <= -32; z++) {
      const h = Math.max(2, crest - Math.round(Math.max(0, z + 35) * 0.8));
      for (let y = 2; y < h + 2; y++) {
        const front = z === -32 || y < h + 1;
        vol.add(x, y, z, front && z >= -33 ? (x % 3 === 0 ? slab : C(0x7cc4dc, MAT.WINDOW)) : slabShade);
      }
      vol.set(x, h + 2, z, x % 19 === 1 ? C(0xb8c4cc, MAT.METAL) : hull);
    }
  }
  ctx.reserve(-1, -56, 59, -31);
  for (let x = 4; x <= 56; x += 8) ctx.lamp(x, 2, -29, 3);

  // Glass lantern pavilion floating on the bay.
  const px = 14, pz = -20;
  for (let z = -6; z <= 6; z++)
    for (let x = -6; x <= 6; x++) {
      const d = Math.hypot(x, z);
      if (d <= 5.6) vol.set(px + x, Math.round(WATER_Y), pz + z, d > 4.6 ? C(0xe8ecef) : C(0x8d98a5, MAT.METAL));
    }
  for (let y = 0; y <= 5; y++)
    for (let z = -5; z <= 5; z++)
      for (let x = -5; x <= 5; x++) {
        const d = Math.hypot(x, y, z);
        if (d > 4.9 || d <= 3.9) continue;
        const rib = x === 0 || z === 0 || y === 2 || y >= 4.6;
        vol.set(px + x, y + 2, pz + z, rib ? C(0xf2f5f7, MAT.METAL) : C(0xbfe9ff, MAT.GLASS));
      }
  vol.box(px - 1, 2, pz - 1, px + 1, 2, pz + 1, C(0xffd9a0, MAT.GLOW));
  vol.tag = 0;
}
