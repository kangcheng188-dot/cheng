// A hanging brass nameplate, the national flag and the world's voxel lettering.
import { C, MAT } from '../voxel.js';
import { sculpt } from './model.js';

const FONT = {
  A: ['01110', '10001', '10001', '11111', '10001', '10001', '10001'],
  B: ['11110', '10001', '10001', '11110', '10001', '10001', '11110'],
  E: ['11111', '10000', '10000', '11110', '10000', '10000', '11111'],
  G: ['01110', '10001', '10000', '10111', '10001', '10001', '01111'],
  I: ['11111', '00100', '00100', '00100', '00100', '00100', '11111'],
  N: ['10001', '11001', '11001', '10101', '10011', '10011', '10001'],
  O: ['01110', '10001', '10001', '10001', '10001', '10001', '01110'],
  P: ['11110', '10001', '10001', '11110', '10000', '10000', '10000'],
  R: ['11110', '10001', '10001', '11110', '10100', '10010', '10001'],
  S: ['01111', '10000', '10000', '01110', '00001', '00001', '11110'],
  X: ['10001', '10001', '01010', '00100', '01010', '10001', '10001'],
};
// 3x5 numerals and marks for the coordinates line.
const SMALL = {
  0: ['111', '101', '101', '101', '111'], 1: ['010', '110', '010', '010', '111'],
  3: ['111', '001', '011', '001', '111'], 5: ['111', '100', '111', '001', '111'],
  7: ['111', '001', '001', '010', '010'], N: ['101', '111', '111', '111', '101'],
  E: ['111', '100', '110', '100', '111'], '°': ['010', '101', '010', '000', '000'],
  "'": ['010', '010', '000', '000', '000'], ' ': ['000', '000', '000', '000', '000'],
};

function text(vol, str, font, x, y, z, id) {
  let cx = x;
  for (const ch of str) {
    const g = font[ch];
    if (g) g.forEach((row, j) => [...row].forEach((bit, i) => { if (bit === '1') vol.set(cx + i, y - j, z, id); }));
    cx += (g ? g[0].length : 3) + 1;
  }
}
const widthOf = (str, font) => [...str].reduce((w, ch) => w + (font[ch] ? font[ch][0].length : 3) + 1, -1);

export function buildPlaque(ctx) {
  const vol = sculpt(ctx, { origin: [-30, -15, 95], tag: 17, bounds: [-2, -1, -3, 122, 40, 3] });
  const wood = C(0x2a1d2e), brass = C(0xd8ad52, MAT.METAL), gold = C(0xffd978, MAT.GLOW), goldDim = C(0xc9a35a, MAT.GLOW);
  const W = 120, H = 21;
  for (let y = 0; y <= H; y++)
    for (let x = 0; x <= W; x++) {
      const cut = Math.min(x, W - x) + Math.min(y, H - y) < 3;
      if (cut) continue;
      vol.set(x, y, 0, wood);
      vol.set(x, y, -1, wood);
      const border = x <= 1 || y <= 1 || x >= W - 1 || y >= H - 1 || Math.min(x, W - x) + Math.min(y, H - y) < 5;
      if (border) vol.set(x, y, 1, brass);
    }
  const title = 'SINGAPORE IN A BOX';
  text(vol, title, FONT, Math.round((W - widthOf(title, FONT)) / 2), 17, 1, gold);
  const coords = "1°17'N  103°51'E";
  text(vol, coords, SMALL, Math.round((W - widthOf(coords, SMALL)) / 2), 8, 1, goldDim);
  for (const x of [10, W - 10]) for (const dx of [-1, 0, 1]) vol.set(x + dx, 5, 1, brass);
  // Chains up to the cliff.
  for (const x of [6, W - 6]) {
    for (let k = 0; k <= 36; k++) {
      const t = k / 36;
      vol.set(x, H + 1 + t * 13, -t * 2.6, k % 2 ? brass : C(0x8a6a2c, MAT.METAL));
    }
  }
}

export function buildFlag(ctx) {
  const x = -37, z = -59;
  const vol = sculpt(ctx, { origin: [x, 2, z], tag: 0, bounds: [-3, 0, -3, 22, 38, 3] });
  const pole = C(0xdfe4ea, MAT.METAL), red = C(0xee2536, MAT.FLAG), white = C(0xfbfbfb, MAT.FLAG);
  vol.box(-2, 0, -2, 2, 0, 2, C(0xc9c3b6));
  vol.box(-1, 1, -1, 1, 1, 1, C(0xb8b2a6));
  vol.box(0, 1, 0, 0, 33, 0, pole);
  vol.set(0, 34, 0, C(0xffd978, MAT.METAL));
  const W = 18, H = 12, y0 = 21;
  const stars = [[8, 10], [6, 9], [10, 9], [7, 7], [9, 7]];
  for (let i = 1; i <= W; i++)
    for (let j = 0; j < H; j++) {
      let id = j >= H / 2 ? red : white;
      if (j >= H / 2) {
        const outer = Math.hypot(i - 4, j - 8.6) <= 2.7, inner = Math.hypot(i - 5.4, j - 8.6) <= 2.4;
        if (outer && !inner) id = white;
        if (stars.some(([sx, sy]) => sx === i && sy === j)) id = white;
      }
      vol.set(i, y0 + j, 0, id, Math.round((i / W) * 255));
    }
  ctx.reserveDisc(x, z, 2);
}
