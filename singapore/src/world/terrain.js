// The floating island: paved and planted surface, layered soil and rock
// underneath, hanging vines, roots, crystals and a few drifting boulders.
import { C, MAT } from '../voxel.js';
import { hash2, hash3, noise2, fbm2, distToPolyline } from '../util.js';
import {
  ISLAND, islandRadius, islandLimit, isWater, inIsland, ROAD, ROAD_HALF, PROMENADE,
  GARDEN_WALK, CBD_WALK, RIVER, RIVER_HALF, HAWKER, SENTOSA,
} from './layout.js';

function nearField(points, reach) {
  const field = new Map();
  for (const p of points) {
    const px = p[0], pz = p.length === 3 ? p[2] : p[1];
    for (let z = Math.floor(pz - reach); z <= pz + reach; z++)
      for (let x = Math.floor(px - reach); x <= px + reach; x++) {
        const key = (x + 512) * 1024 + (z + 512);
        const d = Math.hypot(x - px, z - pz);
        if (d <= reach && d < (field.get(key) ?? Infinity)) field.set(key, d);
      }
  }
  return (x, z) => field.get((x + 512) * 1024 + (z + 512)) ?? Infinity;
}

const pick = (list, x, z) => list[Math.floor(hash2(x, z) * list.length)];

export function strataColor(x, y, z) {
  const yy = y + Math.round((noise2(x * 0.13 + 31, z * 0.13) - 0.5) * 3.4);
  const h = hash3(x, y, z);
  let cols;
  if (yy >= -3) cols = [0x4b3325, 0x573b2a, 0x452f22];
  else if (yy >= -7) cols = [0xa4492c, 0xb25a36, 0x963f28];
  else if (yy >= -9) cols = [0xd2ad72, 0xc49d65, 0xd9b57c];
  else if (yy >= -15) cols = [0x7b756d, 0x6e6861, 0x857e74];
  else if (yy >= -17) cols = [0x4e4845, 0x47413f, 0x55504c];
  else if (yy >= -25) cols = [0x8c847a, 0x7d766d, 0x948c82];
  else if (yy >= -28) cols = [0x8a5a48, 0x7c4e40, 0x94634e];
  else cols = [0x57566a, 0x4b4a5c, 0x626076];
  return C(cols[Math.floor(h * cols.length)]);
}

export function buildTerrain(ctx) {
  const { vol } = ctx;
  const road = nearField(ROAD, 7);
  const prom = nearField(PROMENADE, 4);
  const garden = nearField(GARDEN_WALK, 2);
  const cbd = nearField(CBD_WALK, 2);

  const surfaceColor = (x, z) => {
    const dr = road(x, z);
    if (dr <= ROAD_HALF) {
      return C(pick([0x3a3e47, 0x40444d, 0x373b43], x, z), MAT.GROUND);
    }
    if (prom(x, z) <= 2.6) {
      return C((x + z) & 2 ? 0xe2d7c3 : 0xd3c6af, MAT.GROUND);
    }
    if (dr <= ROAD_HALF + 1.6) return C(pick([0xc9c3b6, 0xbdb7ab], x, z), MAT.GROUND);
    if (Math.hypot(x - HAWKER.x, z - HAWKER.z) <= HAWKER.r + 6) {
      return C((Math.floor(x / 2) + Math.floor(z / 2)) & 1 ? 0xb8694c : 0xa65b42, MAT.GROUND);
    }
    if (distToPolyline(x, z, RIVER) <= RIVER_HALF + 2.6 && x < -22) {
      return C(z & 1 ? 0xb5825a : 0xa4734d, MAT.GROUND);
    }
    if (garden(x, z) <= 1.4) return C(pick([0xe8d5ac, 0xdcc89c], x, z), MAT.GROUND);
    if (cbd(x, z) <= 1.6) return C(0xd7d2c8, MAT.GROUND);
    // Civic and business districts are paved; everywhere else is lawn.
    if ((x < -39 && z < 16) || (x >= -3 && x <= 57 && z >= -57 && z <= -27)) {
      const checker = (Math.floor(x / 4) + Math.floor(z / 4)) & 1;
      return C(checker ? 0xaeb3bc : 0xa2a8b2, MAT.GROUND);
    }
    const n = fbm2(x * 0.09, z * 0.09);
    const greens = n > 0.58 ? [0x6fbd4a, 0x7cc752] : n > 0.42 ? [0x5cab42, 0x66b447] : [0x4f9a3d, 0x58a241];
    return C(pick(greens, x, z), MAT.GROUND);
  };

  const reach = Math.ceil(Math.max(ISLAND.rx, ISLAND.rz) * 1.08);
  for (let z = -reach; z <= reach; z++) {
    for (let x = -reach; x <= reach; x++) {
      const lim = islandLimit(x, z);
      const rad = islandRadius(x, z);
      if (rad > lim) continue;
      const r = rad / lim;
      const water = isWater(x, z);

      const base = 19 + (1 - Math.pow(r, 3)) * 20;
      const rough = (fbm2(x * 0.055 + 9, z * 0.055) - 0.5) * 20;
      const spikeN = Math.max(0, noise2(x * 0.15, z * 0.15 + 40) - 0.56) / 0.44;
      const spike = spikeN * spikeN * 22 * (1 - r * 0.45);
      const depth = Math.min(56, Math.max(5, Math.round(base + rough + spike)));
      const bottom = -depth;

      for (let y = bottom; y <= (water ? -3 : 1); y++) {
        // The lower strata step inwards, leaving a grassy lip around the top.
        if (y < -3 && r > 0.996 - (-y - 3) * 0.0031 - noise2(x * 0.23 + y * 0.19, z * 0.23 - y * 0.11) * 0.03) continue;
        let id;
        if (water && y === -3) id = C(pick([0x1d4650, 0x214e57], x, z));
        else if (y === 1) id = surfaceColor(x, z);
        else if (y === 0) id = C(hash2(x, z + 5) > 0.5 ? 0x6d4c33 : 0x63442e);
        else id = strataColor(x, y, z);
        vol.set(x, y, z, id);
      }

      if (water) continue;
      // Roots and crystals on the underside.
      const h = hash3(x, 99, z);
      if (r < 0.96 && h < 0.0045) {
        const col = h < 0.0022 ? 0x46f5d8 : 0xbc74ff;
        const len = 3 + Math.floor(hash3(x, 4, z) * 4);
        for (let k = 1; k <= len; k++) {
          vol.set(x, bottom - k, z, C(col, MAT.CRYSTAL));
          if (k < len / 2) {
            vol.set(x + 1, bottom - k, z, C(col, MAT.CRYSTAL));
            vol.set(x, bottom - k, z + 1, C(col, MAT.CRYSTAL));
          }
        }
      } else if (h > 0.978) {
        const len = 2 + Math.floor(hash3(x, 5, z) * 7);
        let ox = x;
        for (let k = 1; k <= len; k++) {
          if (hash3(x, k, z) > 0.7) ox += hash3(z, k, x) > 0.5 ? 1 : -1;
          vol.add(ox, bottom - k, z, C(0x5a3d29, MAT.FOLIAGE), Math.min(90, k * 14));
        }
      }
    }
  }

  // Vines spilling over the edge.
  for (let z = -reach; z <= reach; z++) {
    for (let x = -reach; x <= reach; x++) {
      if (!inIsland(x, z) || isWater(x, z)) continue;
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        if (inIsland(x + dx, z + dz)) continue;
        const h = hash3(x + dx, 7, z + dz);
        if (h < 0.3) {
          const len = 2 + Math.floor(hash3(x, 8, z + dz) ** 2 * 14);
          for (let k = 0; k < len; k++) {
            const col = [0x3f8f3a, 0x4ea443, 0x2f7534][Math.floor(hash3(x, k, z) * 3)];
            vol.add(x + dx, 1 - k, z + dz, C(col, MAT.FOLIAGE), Math.min(200, 20 + k * 14));
          }
          if (h < 0.06) vol.set(x + dx, 1, z + dz, C(0xff6fb0, MAT.FOLIAGE), 40);
        } else if (h > 0.6) {
          vol.add(x + dx, 1, z + dz, C(0x55a13f));
        }
      }
    }
  }

  // Boulders that have broken away and drift underneath.
  const rocks = [
    [-72, -44, 30, 6], [58, -50, -40, 4.5], [30, -55, 38, 7], [-20, -52, -48, 4], [-104, -30, -58, 5],
    [98, -34, 56, 5.5], [6, -57, 6, 3.5],
  ];
  for (const [cx, cy, cz, r] of rocks) {
    for (let y = -Math.ceil(r * 1.5); y <= 1; y++)
      for (let z = -r; z <= r; z++)
        for (let x = -r; x <= r; x++) {
          const taper = y > 0 ? 1 : 1 + y / (r * 1.55);
          if (Math.hypot(x, z) > r * taper * (0.8 + noise2((cx + x) * 0.5, (cz + z) * 0.5) * 0.45)) continue;
          const X = Math.round(cx + x), Y = Math.round(cy + y), Z = Math.round(cz + z);
          vol.set(X, Y, Z, y >= 0 ? C(pick([0x5cab42, 0x6fbd4a], X, Z)) : strataColor(X, y * 3, Z));
        }
  }

  buildSentosa(ctx);
}

// A pocket beach island reached by cable car.
function buildSentosa(ctx) {
  const { vol } = ctx;
  const { x: cx, z: cz, r } = SENTOSA;
  vol.tag = 15;
  for (let z = -r - 2; z <= r + 2; z++) {
    for (let x = -r - 2; x <= r + 2; x++) {
      const wob = 1 + (fbm2((cx + x) * 0.12, (cz + z) * 0.12) - 0.5) * 0.35;
      const d = Math.hypot(x, z * 1.15) / (r * wob);
      if (d > 1) continue;
      const X = cx + x, Z = cz + z;
      const depth = Math.round(5 + (1 - d * d) * 19 + Math.max(0, noise2(X * 0.2, Z * 0.2) - 0.55) * 30);
      for (let y = -depth; y <= 1; y++) {
        let id;
        const beach = z > 2 + Math.sin(x * 0.35) * 2 || d > 0.82;
        if (y === 1) id = beach ? C((X + Z) & 1 ? 0xf3e2ae : 0xead59b, MAT.GROUND) : C(pick([0x5cab42, 0x6fbd4a, 0x4f9a3d], X, Z), MAT.GROUND);
        else if (y === 0) id = beach ? C(0xd9bd84) : C(0x6d4c33);
        else id = strataColor(X, y, Z);
        vol.set(X, y, Z, id);
      }
      // Turquoise shallows curling round the southern shore.
      if (d > 0.9 && z > 3) vol.set(X, 1, Z, C(0x49d6d2, MAT.POOL));
      else if (d > 0.82 && z > 3) vol.set(X, 1, Z, C(0xfaf6e8));
    }
  }
  vol.tag = 0;
}
