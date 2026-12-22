// The Merlion, the lotus-shaped ArtScience Museum and the Esplanade's two
// spiky shells.
import { C, MAT } from '../voxel.js';
import { spline, clamp } from '../util.js';
import { sculpt } from './model.js';
import { MERLION, ARTSCIENCE, GROUND_Y } from './layout.js';

export const MERLION_MOUTH = [MERLION.x + 6, GROUND_Y + 13.3, MERLION.z];

function merlion(ctx) {
  const vol = sculpt(ctx, { origin: [MERLION.x, GROUND_Y, MERLION.z], tag: 5, bounds: [-18, 0, -14, 18, 44, 14] });
  const white = C(0xf6f4ed), pale = C(0xe2ded1), shade = C(0xbfb9aa), deep = C(0x9d978a), dark = C(0x39352f);
  const sea = [C(0x3f9fb8), C(0x58b9cc), C(0xe9f7fa)];

  // Plinth wrapped in carved waves.
  for (let z = -11; z <= 11; z++)
    for (let x = -11; x <= 11; x++) {
      const d = Math.hypot(x, z);
      if (d > 11) continue;
      const a = Math.atan2(z, x);
      const crest = Math.round(2.6 + Math.sin(a * 9 + d * 0.7) * 1.4 + (d - 7) * 0.15);
      vol.box(x, 0, z, x, 1, z, shade);
      if (d > 6.5) for (let y = 2; y <= crest; y++) vol.set(x, y, z, sea[y === crest ? 2 : y % 2]);
      else vol.box(x, 2, z, x, 3, z, pale);
    }

  // Fish body with overlapping scales.
  const scale = (x, y, z) => {
    const a = Math.atan2(z, x);
    const row = Math.floor(y / 2);
    const col = Math.floor(((a / (Math.PI * 2)) + 1) * 16 + (row & 1) * 0.5);
    if (y % 2 === 0) return col % 2 ? shade : deep;
    return col % 2 ? white : pale;
  };
  const body = spline([[0, 3, 0], [-0.5, 9, 0], [-1, 15, 0], [0, 21, 0]], false, 0.5);
  body.forEach(([px, py, pz], i) => {
    const t = i / (body.length - 1);
    const r = 6.4 - t * 1.6;
    for (let y = Math.floor(py - 1); y <= py + 1; y++)
      for (let z = Math.floor(pz - r); z <= pz + r; z++)
        for (let x = Math.floor(px - r); x <= px + r; x++) {
          if ((x - px) ** 2 + (z - pz) ** 2 > r * r) continue;
          // Smooth belly facing the bay.
          const belly = x - px > r * 0.55 && Math.abs(z) < r * 0.6;
          vol.set(x, y, z, belly ? (y % 3 ? white : pale) : scale(x - px, y, z - pz));
        }
  });

  // Tail curling up behind, ending in a fan.
  const tail = spline([[-4, 6, 0], [-10, 5, 1], [-14, 8, 3], [-13, 13, 4], [-10, 15, 4]], false, 0.4);
  vol.tube(tail, (t) => 3.6 - t * 2.1, pale);
  tail.forEach(([x, y, z], i) => { if (i % 4 === 0) vol.ellipsoid(x, y + 2 - (i / tail.length), z, 1, 1, 1, deep); });
  for (const [dx, dy, dz] of [[5, 5, 1], [2, 7, 0], [6, 2, 2], [-1, 7, -1]]) {
    vol.line([-10, 15, 4], [-10 + dx, 15 + dy, 4 + dz], white, 1.1);
    vol.line([-10, 15, 4], [-10 + dx * 0.7, 15 + dy * 0.7, 3 + dz], shade, 0.8);
  }

  // Mane: ridged locks sweeping back from the face.
  const HY = 28;
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI * 2;
    const s = Math.sin(a), c = Math.cos(a);
    const lock = spline([
      [4, HY + s * 5.5, c * 5.5],
      [0, HY + s * 8.2 - 1, c * 8.2],
      [-4.5, HY + s * 7.5 - 3.5, c * 7.5],
      [-6, HY + s * 5 - 6, c * 5],
    ], false, 0.5);
    vol.tube(lock, (t) => 2.1 - t * 1.2, i % 2 ? white : shade);
    lock.forEach(([x, y, z], k) => { if (k % 3 === 1) vol.set(x, y + s * 1.8, z + c * 1.8, i % 2 ? pale : deep); });
  }
  // Head.
  vol.ellipsoid(1, HY, 0, 6.2, 6.4, 5.6, white);
  vol.ellipsoid(-1, HY - 6, 0, 4.8, 4, 4.6, pale);
  vol.ellipsoid(7.6, HY - 0.4, 0, 3.8, 2.3, 3.1, white); // muzzle
  vol.ellipsoid(6.8, HY - 7, 0, 3.6, 1.4, 2.5, white); // dropped lower jaw
  // Open mouth.
  for (let z = -2; z <= 2; z++)
    for (let x = 4; x <= 13; x++) for (let y = HY - 5; y <= HY - 3; y++) vol.set(x, y, z, 0);
  vol.box(4, HY - 5, -2, 5, HY - 3, 2, C(0x6e2f2c));
  for (const z of [-3, 3]) vol.box(5, HY - 5, z, 7, HY - 3, z, C(0x4a2a28));
  for (const x of [8, 10]) for (const z of [-2, 2]) { vol.set(x, HY - 3, z, C(0xffffff)); vol.set(x - 1, HY - 5, z, C(0xffffff)); }
  vol.box(6, HY - 6, -1, 9, HY - 6, 1, C(0xc4736b)); // tongue
  // Nose.
  vol.box(11, HY, -1, 11, HY + 1, 1, dark);
  vol.box(11, HY - 1, 0, 11, HY - 1, 0, deep);
  for (const s of [-1, 1]) {
    // Deep-set eyes under heavy brows.
    vol.box(6, HY + 1, s * 3, 7, HY + 3, s * 4, pale);
    vol.box(7, HY + 2, s * 3, 8, HY + 2, s * 3, dark);
    vol.set(8, HY + 2, s * 2, dark);
    vol.line([7.5, HY + 4, s * 1], [6, HY + 3.4, s * 5], shade, 0.8);
    vol.ellipsoid(1, HY + 7, s * 4, 1.7, 2.2, 1.4, white);
    vol.set(2, HY + 7, s * 4, deep);
    vol.line([10, HY - 1, s * 2], [8, HY - 2.5, s * 4], pale, 0.5);
    // Nostril ridge and whisker pads.
    vol.set(10, HY, s * 2, shade);
    vol.set(10, HY - 1, s * 3, shade);
  }
  ctx.reserveDisc(MERLION.x, MERLION.z, 6.5);
}

function artScience(ctx) {
  const vol = sculpt(ctx, {
    origin: [ARTSCIENCE.x, GROUND_Y, ARTSCIENCE.z], tag: 7, bounds: [-27, 0, -27, 27, 50, 27],
  });
  const white = C(0xf7f5f0), shade = C(0xdcd9d2), glass = C(0x5f86a8, MAT.WINDOW), base = C(0x9aa6b0);

  // Reflecting pond and glazed drum.
  for (let z = -20; z <= 20; z++)
    for (let x = -20; x <= 20; x++) {
      const d = Math.hypot(x, z);
      if (d <= 20) vol.set(x, 0, z, d > 18.5 ? shade : C(0x2f9fb4, MAT.POOL));
    }
  vol.cylinder(0, 1, 0, 8, 9, C(0x8fc4de, MAT.WINDOW), 1.4);
  for (let k = 0; k < 10; k++) {
    const a = (k / 10) * Math.PI * 2;
    vol.line([Math.cos(a) * 8.6, 0, Math.sin(a) * 8.6], [Math.cos(a) * 8.6, 9, Math.sin(a) * 8.6], white);
  }
  vol.cylinder(0, 9, 0, 9, 10, white);

  // Ten fingers of the lotus, opening to different heights.
  const heights = [34, 29, 23, 19, 17, 18, 21, 25, 30, 36];
  for (let k = 0; k < 10; k++) {
    const a = (k / 10) * Math.PI * 2 + 0.55;
    const ca = Math.cos(a), sa = Math.sin(a);
    const H = heights[k];
    const curve = (s) => ({ r: 4 + 17 * Math.pow(s, 0.85), y: 9 + H * Math.pow(s, 1.75) });
    let tip;
    for (let i = 0; i <= 40; i++) {
      const s = i / 40;
      const { r, y } = curve(s);
      const across = 1.8 + s * 3.3, thick = 2 + s * 1.4;
      for (let w = -Math.ceil(across); w <= Math.ceil(across); w += 0.6)
        for (let t = -Math.ceil(thick); t <= Math.ceil(thick); t += 0.6) {
          if ((w / across) ** 2 + (t / thick) ** 2 > 1) continue;
          vol.set(ca * r - sa * w, y + t, sa * r + ca * w, t < -thick * 0.4 ? shade : white);
        }
      tip = { r, y, across, thick };
    }
    // Skylight cut across the tip.
    for (let w = -Math.ceil(tip.across); w <= Math.ceil(tip.across); w += 0.5)
      for (let t = -Math.ceil(tip.thick); t <= Math.ceil(tip.thick); t += 0.5) {
        const d = (w / tip.across) ** 2 + (t / tip.thick) ** 2;
        if (d > 1.05) continue;
        const id = d > 0.55 ? white : glass;
        vol.set(ca * (tip.r + 1) - sa * w, tip.y + 2 + t, sa * (tip.r + 1) + ca * w, id);
        if (d <= 0.55) vol.set(ca * (tip.r + 2) - sa * w, tip.y + 2 + t, sa * (tip.r + 2) + ca * w, 0);
      }
  }
  vol.ellipsoid(0, 11, 0, 6, 3, 6, white);
  vol.cylinder(0, 14, 0, 3, 14, C(0x3fb4c8, MAT.POOL));
  for (let k = 0; k < 12; k++) {
    const a = (k / 12) * Math.PI * 2;
    ctx.lights.add(ARTSCIENCE.x + Math.cos(a) * 7, GROUND_Y + 1.5, ARTSCIENCE.z + Math.sin(a) * 7, 0.5);
  }
  ctx.reserveDisc(ARTSCIENCE.x, ARTSCIENCE.z, ARTSCIENCE.r);
}

function durian(ctx, x, z, rx, ry, rz, turn, lift) {
  const hx = rx * 2, hy = ry * 2, hz = rz * 2;
  const vol = sculpt(ctx, { origin: [x, GROUND_Y, z], tag: 11, bounds: [-hx - 5, 0, -hz - 5, hx + 5, hy + 10, hz + 5] });
  const c = Math.cos(turn), s = Math.sin(turn);
  const inside = (i, j, k) => {
    const u = i * c + k * s, v = -i * s + k * c;
    // Pinched along its length to give the shell its eye-like outline.
    return (u / hx) ** 2 + (j / (hy * (1 + lift * (u / hx)))) ** 2 + (v / hz) ** 2 <= 1;
  };
  const skin = C(0xb3ad86, MAT.METAL), shade = C(0x6d6a50, MAT.METAL), tip = C(0xf5e3a0, MAT.METAL), lip = C(0xd5c98f, MAT.METAL);
  const glazing = C(0xffc873, MAT.WINDOW), mullion = C(0xcfd3ce, MAT.METAL);
  const DA = Math.PI / 11, DB = 0.2;
  for (let j = 0; j <= hy * 1.4; j++)
    for (let k = -hz - 2; k <= hz + 2; k++)
      for (let i = -hx - 2; i <= hx + 2; i++) {
        if (!inside(i, j, k)) continue;
        if (inside(i + 1, j, k) && inside(i - 1, j, k) && inside(i, j + 1, k) && inside(i, j, k + 1) && inside(i, j, k - 1)) continue;
        if (j <= 3) { vol.set(i, j, k, (i + k) % 3 === 0 ? mullion : glazing); continue; }
        // Spherical grid: each cell carries one pointed sunshade.
        const nx = i / hx, ny = j / hy, nz = k / hz;
        const len = Math.hypot(nx, ny, nz) || 1;
        const lat = Math.asin(clamp(ny / len, -1, 1)) / DB;
        const row = Math.floor(lat);
        const lon = Math.atan2(nz, nx) / DA + (row & 1) * 0.5;
        const fa = lon - Math.floor(lon) - 0.5, fb = lat - row;
        const hood = Math.abs(fa) < 0.52 * (1 - fb);
        vol.set(i, j, k, hood ? skin : shade);
        if (hood && fb < 0.66) {
          const gx = i / hx ** 2, gy = j / hy ** 2, gz = k / hz ** 2;
          const n = Math.hypot(gx, gy, gz) || 1;
          vol.set(i + (gx / n) * 1.25, j + (gy / n) * 1.25, k + (gz / n) * 1.25, fb < 0.3 ? tip : lip);
        }
      }
  vol.cylinder(0, 0, 0, Math.min(hx, hz) - 3, 0, C(0x8d8578));
  ctx.reserveDisc(x, z, Math.max(rx, rz) + 1);
}

export function buildIcons(ctx) {
  merlion(ctx);
  artScience(ctx);
  durian(ctx, -20, -43, 10, 8, 7.5, 0.35, 0.18);
  durian(ctx, -6, -52, 7.5, 6.5, 6, -0.5, -0.16);
  // Forecourt lamps.
  for (const [x, z] of [[-30, -34], [-20, -33], [-10, -34], [-2, -38]]) ctx.lamp(x, 2, z, 3);
}
