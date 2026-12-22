// The downtown cluster. Every tower has its own silhouette.
import { C, MAT } from '../voxel.js';

const win = (hex) => C(hex, MAT.WINDOW);

// Fill one storey from a predicate(dx, dz) -> inside, choosing a colour per voxel.
function storey(vol, cx, cz, y, reach, inside, color) {
  for (let dz = -reach; dz <= reach; dz++)
    for (let dx = -reach; dx <= reach; dx++) {
      if (!inside(dx, dz)) continue;
      const edge = !inside(dx + 1, dz) || !inside(dx - 1, dz) || !inside(dx, dz + 1) || !inside(dx, dz - 1);
      vol.set(cx + dx, y, cz + dz, color(dx, dz, edge));
    }
}

function antenna(vol, x, y, z, h) {
  for (let i = 0; i < h; i++) vol.set(x, y + i, z, C(0xb9c3cc, MAT.METAL));
  vol.set(x, y + h, z, C(0xff3348, MAT.LAMP));
}

function podium(ctx, cx, cz, w, d) {
  const { vol } = ctx;
  for (let y = 2; y <= 4; y++)
    storey(vol, cx, cz, y, Math.max(w, d), (x, z) => Math.abs(x) <= w && Math.abs(z) <= d,
      (x, z) => (y === 4 ? C(0xd9dde2) : (x + z) % 3 === 0 ? C(0xeceef0) : win(0x4a6a86)));
  for (let x = -w + 1; x < w; x += 2) vol.set(cx + x, 5, cz + (x % 4 ? d - 1 : -d + 1), C(0x4da049, MAT.FOLIAGE), 30);
  ctx.reserve(cx - w - 1, cz - d - 1, cx + w + 1, cz + d + 1);
}

export function buildCBD(ctx) {
  const { vol } = ctx;
  vol.tag = 8;
  const steel = C(0xd4dde5, MAT.METAL);
  const white = C(0xf0f2f4);

  // Stacked, alternately rotated octagons.
  {
    const cx = -80, cz = -46;
    podium(ctx, cx, cz, 7, 7);
    for (let y = 5; y <= 66; y++) {
      const seg = Math.floor((y - 5) / 16);
      const r = 6 - seg * 0.7;
      const diamond = seg % 2 === 1;
      storey(vol, cx, cz, y, 8, (x, z) => (diamond
        ? Math.abs(x) + Math.abs(z) <= r * 1.35 && Math.max(Math.abs(x), Math.abs(z)) <= r + 0.5
        : Math.max(Math.abs(x), Math.abs(z)) <= r && Math.abs(x) + Math.abs(z) <= r * 1.7),
      (x, z) => ((y - 5) % 16 >= 14 ? steel : y % 2 ? win(0x5c7fa6) : (x + z) % 3 === 0 ? steel : win(0x7096bc)));
    }
    antenna(vol, cx, 67, cz, 7);
  }

  // Tapering shaft with chamfered corners and a pyramid crown.
  {
    const cx = -64, cz = -46;
    podium(ctx, cx, cz, 6, 6);
    for (let y = 5; y <= 62; y++) {
      const t = y / 62;
      const r = y > 55 ? (63 - y) * 0.6 : 6 - t * t * 2.2;
      storey(vol, cx, cz, y, 7, (x, z) => Math.max(Math.abs(x), Math.abs(z)) <= r && Math.abs(x) + Math.abs(z) <= r * 1.55,
        (x, z) => (y > 55 ? steel : Math.abs(x) % 2 === 0 && Math.abs(z) % 2 === 0 ? white : y % 4 === 0 ? white : win(0x6d8394)));
    }
    antenna(vol, cx, 63, cz, 5);
  }

  // The "calculator": stone flanks, three shadow gaps.
  {
    const cx = -47, cz = -44;
    podium(ctx, cx, cz, 7, 5);
    const stone = C(0xdccdae);
    for (let y = 5; y <= 47; y++) {
      const gap = y === 16 || y === 27 || y === 38;
      for (let x = -6; x <= 6; x++)
        for (let z = -4; z <= 4; z++) {
          const flank = Math.abs(x) >= 4;
          if (flank && Math.hypot(Math.abs(x) - 4, z * 0.55) > 2.3) continue;
          if (gap && !flank) {
            if (Math.abs(z) <= 2) vol.set(cx + x, y, cz + z, C(0x5d5348));
            continue;
          }
          const id = flank ? stone : y % 2 === 0 && (x & 1) === 0 ? win(0x3f566e) : C(0xcbb995);
          vol.set(cx + x, y, cz + z, id);
        }
    }
    vol.box(cx - 6, 48, cz - 1, cx - 4, 49, cz + 1, stone);
    vol.box(cx + 4, 48, cz - 1, cx + 6, 49, cz + 1, stone);
    antenna(vol, cx, 48, cz, 4);
  }

  // Twin triangular blades.
  [[-82, -24, 58, 1], [-72, -24, 50, -1]].forEach(([cx, cz, h, dir]) => {
    podium(ctx, cx, cz, 5, 5);
    for (let y = 5; y <= h; y++)
      storey(vol, cx, cz, y, 6, (x, z) => Math.abs(z) <= 5 && x * dir >= -4 && x * dir <= 4 - (z + 5) * 0.7,
        (x, z, edge) => (y === h ? steel : edge && (x + z) % 4 === 0 ? steel : y % 3 === 0 ? C(0x9fb4c8, MAT.METAL) : win(0x2c4d77)));
    antenna(vol, cx - dir * 2, h + 1, cz - 3, 4);
  });

  // Glass cylinder wrapped in a spiral of sky gardens.
  {
    const cx = -61, cz = -31;
    podium(ctx, cx, cz, 6, 6);
    for (let y = 5; y <= 52; y++) {
      storey(vol, cx, cz, y, 6, (x, z) => Math.hypot(x, z) <= 5.3, (x, z, edge) => {
        const a = (Math.atan2(z, x) / (Math.PI * 2) + 1) % 1;
        const band = (y + a * 13) % 13;
        if (edge && band < 1.2) return white;
        if (edge && band < 2.6) return C(band < 1.9 ? 0x3f9440 : 0x5fb54a, MAT.FOLIAGE);
        return y % 2 ? win(0x78b7c9) : win(0x66a4ba);
      });
    }
    storey(vol, cx, cz, 53, 6, (x, z) => Math.hypot(x, z) <= 4.2, () => C(0x4f9a46));
    antenna(vol, cx, 54, cz, 5);
  }

  // Twisting tower: each floor plate turns a little more.
  {
    const cx = -47, cz = -30;
    podium(ctx, cx, cz, 6, 6);
    for (let y = 5; y <= 49; y++) {
      const a = (y - 5) * 0.03;
      const c = Math.cos(a), s = Math.sin(a);
      storey(vol, cx, cz, y, 7, (x, z) => Math.max(Math.abs(x * c + z * s), Math.abs(-x * s + z * c)) <= 4.3,
        (x, z, edge) => (y % 3 === 1 ? white : y % 2 ? win(0x3f9a9a) : win(0x52aeaa)));
    }
    vol.box(cx - 1, 50, cz - 1, cx + 1, 51, cz + 1, steel);
  }

  // White fins with a garden carved through the middle.
  {
    const cx = -84, cz = 2;
    podium(ctx, cx, cz, 6, 6);
    for (let y = 5; y <= 55; y++)
      storey(vol, cx, cz, y, 5, (x, z) => Math.abs(x) <= 4 && Math.abs(z) <= 4, (x, z, edge) => {
        const open = Math.abs(y - 29) < 6 - x * x * 0.22;
        if (open && edge) return (x + y + z) % 3 === 0 ? C(0x2f8338, MAT.FOLIAGE) : C(0x57ab45, MAT.FOLIAGE);
        return edge && (x + z) % 2 === 0 ? white : win(0x5a7d90);
      });
    for (let i = 0; i < 18; i++) {
      const x = Math.floor(ctx.rand() * 7) - 3, z = Math.floor(ctx.rand() * 7) - 3;
      vol.set(cx + x, 56, cz + z, C(0x3f9e44, MAT.FOLIAGE), 40);
      if (i % 4 === 0) vol.set(cx + x, 57, cz + z, C(0x62bd4c, MAT.FOLIAGE), 80);
    }
  }

  // A pair of sail-shaped residential towers.
  [[-69, 3, 54], [-57, 6, 45]].forEach(([cx, cz, h]) => {
    podium(ctx, cx, cz, 5, 4);
    for (let y = 5; y <= h; y++) {
      const t = (y - 5) / (h - 5);
      const right = 4.6 * Math.sqrt(Math.max(0, 1 - Math.pow(t, 2.6) * 0.96));
      storey(vol, cx, cz, y, 6, (x, z) => x >= -3 && x <= -3 + right * 1.65 && Math.abs(z) <= 3.2 - ((x - 0.5) / 4.4) ** 2 * 1.8,
        (x) => (x === -3 ? white : y % 3 === 0 ? white : win(0x86bfe0)));
    }
    vol.box(cx - 3, h, cz, cx - 3, h + 5, cz, white);
  });

  // Dark tower with a slanted crown and a helipad.
  {
    const cx = -64, cz = -15;
    podium(ctx, cx, cz, 6, 4);
    for (let y = 5; y <= 44; y++)
      storey(vol, cx, cz, y, 5, (x, z) => Math.abs(x) <= 4 && Math.abs(z) <= 3 && y <= 44 - (x + 4) * 0.9,
        (x, z, edge) => (y >= 43 - (x + 4) * 0.9 ? C(0xe0b864, MAT.METAL) : x % 3 === 0 ? C(0x7d8894, MAT.METAL) : win(0x2f3f55)));
  }

  // Lower blocks that knit the district together.
  const blocks = [
    [-84, -62, 4, 2, 14, 0xe7ded0], [-72, -59, 4, 1, 11, 0xbfd1da], [-48, -61, 3, 1, 12, 0xd8c3b3],
    [-44, 10, 4, 4, 13, 0xe8e2d4], [-78, 15, 5, 4, 17, 0xcbd9e2], [-66, 17, 3, 3, 11, 0xe9c9a8], [-88, 17, 2, 4, 10, 0xd5dde0],
  ];
  for (const [cx, cz, w, d, h, hex] of blocks) {
    const wall = C(hex);
    for (let y = 2; y <= h; y++)
      storey(vol, cx, cz, y, Math.max(w, d), (x, z) => Math.abs(x) <= w && Math.abs(z) <= d,
        (x, z, edge) => (edge && y % 3 !== 1 && (x + z) % 2 === 0 ? win(0x46647e) : wall));
    vol.box(cx - w, h + 1, cz - d, cx + w, h + 1, cz - d, wall);
    vol.box(cx - w, h + 1, cz + d, cx + w, h + 1, cz + d, wall);
    vol.box(cx - 1, h + 1, cz, cx, h + 2, cz, C(0x8c949c, MAT.METAL));
    ctx.reserve(cx - w - 1, cz - d - 1, cx + w + 1, cz + d + 1);
  }

  // The Fullerton: neoclassical colonnade beside the Merlion.
  vol.tag = 13;
  {
    const x0 = -52, x1 = -37, z0 = -16, z1 = -4;
    const stone = C(0xe6dccb), shade = C(0xc9bda9), dark = win(0x4a5260);
    vol.box(x0 - 1, 2, z0 - 1, x1 + 1, 2, z1 + 1, shade);
    for (let y = 3; y <= 11; y++)
      for (let z = z0; z <= z1; z++)
        for (let x = x0; x <= x1; x++) {
          const onX = x === x0 || x === x1, onZ = z === z0 || z === z1;
          let id = stone;
          if ((onX || onZ) && y >= 5 && y <= 9) {
            const k = onX ? z : x;
            // Columns stand proud; the windows sit one step back.
            if (((k % 2) + 2) % 2 === 0 && !(onX && onZ)) continue;
          } else if ((onX || onZ) && y === 3) id = (x + z) % 2 ? dark : shade;
          if (y >= 5 && y <= 9 && (x === x0 + 1 || x === x1 - 1 || z === z0 + 1 || z === z1 - 1) && x > x0 && x < x1 && z > z0 && z < z1) {
            id = y % 2 ? dark : shade;
          }
          vol.set(x, y, z, id);
        }
    vol.box(x0 - 1, 12, z0 - 1, x1 + 1, 12, z1 + 1, stone);
    vol.box(x0 + 1, 13, z0 + 1, x1 - 1, 13, z1 - 1, C(0x6f8f86));
    vol.box(x0 + 3, 14, z0 + 3, x1 - 3, 14, z1 - 3, C(0x628279));
    for (let x = x0 + 2; x < x1; x += 3) vol.set(x, 14, z1 - 1, C(0xffd9a0, MAT.LAMP));
    ctx.reserve(x0 - 2, z0 - 2, x1 + 2, z1 + 2);
  }
  vol.tag = 0;
}
