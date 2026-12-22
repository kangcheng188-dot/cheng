// The city plan. x grows east, z grows south (towards the default camera),
// y is up. Water surface sits at WATER_Y, ground surface at GROUND_Y.
import { fbm2, pointInPolygon, distToPolyline, spline, clamp } from '../util.js';

export const WATER_Y = 1.1;
export const GROUND_Y = 2;
export const ISLAND = { rx: 112, rz: 92, p: 2.8 };

export const BAY = [
  [-24, -26], [-10, -29], [4, -28], [22, -28], [34, -24], [40, -14], [42, 0], [40, 14], [38, 28],
  [31, 44], [18, 55], [2, 57], [-12, 53], [-22, 45], [-27, 34], [-28, 22], [-29, 10], [-30, -4], [-28, -18],
];
export const RIVER = [[-24, 41], [-40, 42], [-60, 41], [-80, 41], [-96, 40], [-130, 40]];
export const RIVER_HALF = 5;
export const LAKE = { x: 75, z: 23, rx: 9, rz: 5 };

export const MERLION = { x: -26, z: 6 };
export const ARTSCIENCE = { x: 31, z: -17, r: 10.5 };

export function islandRadius(x, z) {
  return Math.pow(Math.pow(Math.abs(x) / ISLAND.rx, ISLAND.p) + Math.pow(Math.abs(z) / ISLAND.rz, ISLAND.p), 1 / ISLAND.p);
}
export const islandLimit = (x, z) => 1 + (fbm2(x * 0.08, z * 0.08) - 0.5) * 0.07;
export const inIsland = (x, z) => islandRadius(x, z) <= islandLimit(x, z);

export function isWater(x, z) {
  if (!inIsland(x, z)) return false;
  if (x >= -33 && x <= -19 && z >= 0 && z <= 12 && !((x === -19) && (z === 0 || z === 12))) return false;
  if (Math.hypot(x - ARTSCIENCE.x, z - ARTSCIENCE.z) <= ARTSCIENCE.r) return false;
  if (pointInPolygon(x + 0.01, z + 0.01, BAY)) return true;
  if (distToPolyline(x, z, RIVER) <= RIVER_HALF) return true;
  if (((x - LAKE.x) / LAKE.rx) ** 2 + ((z - LAKE.z) / LAKE.rz) ** 2 <= 1) return true;
  return false;
}

// Road loop (two lanes), driven in both directions.
export const ROAD = spline([
  [-86, -62], [-60, -66], [-30, -66], [0, -66], [30, -65], [51, -64], [60, -56], [60, -36], [57, -10], [55, 12],
  [52, 30], [46, 47], [36, 62], [20, 71], [0, 74], [-25, 75], [-50, 77], [-70, 74], [-84, 64], [-91, 51],
  [-93, 40], [-94, 28], [-97, 4], [-97, -24], [-94, -48],
], true, 1);
export const ROAD_HALF = 2.6;

// Elevated railway: a rounded rectangle just inside the island's edge.
export const MRT_Y = 9;
export const MRT = (() => {
  const pts = [];
  for (let i = 0; i < 360; i++) {
    const t = (i / 360) * Math.PI * 2;
    const c = Math.cos(t), s = Math.sin(t);
    pts.push([
      102 * Math.sign(c) * Math.pow(Math.abs(c), 2 / 3.6),
      MRT_Y,
      82 * Math.sign(s) * Math.pow(Math.abs(s), 2 / 3.6) - 1,
    ]);
  }
  return pts;
})();
export const STATION = { x: -12, z: 81 };

export const HELIX = { x0: -28, x1: 34, z: 46 };
export const helixY = (x) => GROUND_Y + 5.4 * Math.sin(Math.PI * clamp((x - HELIX.x0) / (HELIX.x1 - HELIX.x0), 0, 1));

export const CAVENAGH = { x: -33, z0: 34, z1: 49 };
export const cavenaghY = (z) => GROUND_Y + 3.2 * Math.sin(Math.PI * clamp((z - CAVENAGH.z0) / (CAVENAGH.z1 - CAVENAGH.z0), 0, 1));

export const SUPERTREES = [
  { x: 76, z: -14, h: 34, r: 9.5 },
  { x: 88, z: 2, h: 27, r: 8 },
  { x: 70, z: 7, h: 24, r: 7 },
  { x: 92, z: -20, h: 25, r: 7 },
  { x: 79, z: -30, h: 21, r: 6 },
  { x: 67, z: -24, h: 18, r: 5 },
  { x: 95, z: -5, h: 19, r: 5 },
];
export const SKYWAY_Y = 17;
export const SKYWAY = [
  spline([[88, 2], [85, -7], [79, -7], [76, -14]], false, 0.6),
  spline([[76, -14], [72, -7], [72, 0], [70, 7]], false, 0.6),
  spline([[76, -14], [83, -20], [85, -27], [79, -30]], false, 0.6),
];

export const FLOWER_DOME = { x: 68, z: 52, rx: 15, rz: 11.5, h: 13 };
export const CLOUD_FOREST = { x: 85, z: 33, rx: 11.5, rz: 11, h: 22 };

export const FLYER = { x: 80, z: -48, hub: 32, r: 23 };

export const MBS = { towers: [10, 29, 48], z: -46, height: 54, deck: 55 };

export const HAWKER = { x: -60, z: 61, r: 10 };
export const SHOPHOUSE_Z = 29;
export const SENTOSA = { x: -148, z: 58, r: 19 };
export const CABLE = { a: [-107, 18, 24], b: [-143, 13, 52] };

// Footpaths the little people follow.
export const PROMENADE = spline([
  [-26, -30], [-6, -31.5], [14, -30.5], [19, -30.5], [24, -30], [36, -29], [43.5, -22], [44.5, -8], [45, 2], [43, 16],
  [41, 30], [34, 47], [21, 59], [3, 61], [-13, 57], [-25, 50], [-33, 49], [-33, 34], [-32, 24], [-32.5, 14],
  [-34, 7], [-32.5, -3], [-31, -20],
], true, 1);

export const RIVERWALK = [[-87, 34.5], [-70, 34.5], [-52, 34.5], [-36, 34.5]];
export const SOUTHBANK = [[-90, 47.5], [-72, 47.5], [-54, 48], [-38, 48.5]];
export const GARDEN_WALK = spline([
  [64, 14], [72, 15], [84, 13], [96, 9], [99, -8], [97, -26], [86, -37], [72, -36], [64, -28], [64, -12], [62, 0],
], true, 1);
export const CBD_WALK = spline([
  [-85, -57], [-60, -57], [-38, -56], [-37, -34], [-38, -20], [-55, -21], [-58, -6], [-72, -6], [-86, -8], [-88, -32],
], true, 1);
export const MBS_WALK = [[0, -34], [20, -33.2], [40, -33.5]];
