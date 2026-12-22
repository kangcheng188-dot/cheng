// Shared state while the static city is being sculpted.
import { Volume, LightGrid, C, MAT } from '../voxel.js';
import { mulberry32 } from '../util.js';

export const WORLD = { x0: -176, x1: 127, z0: -108, z1: 112, y0: -60, y1: 80 };

export function createContext() {
  const vol = new Volume(WORLD.x0, WORLD.y0, WORLD.z0, WORLD.x1, WORLD.y1, WORLD.z1);
  const w = WORLD.x1 - WORLD.x0 + 1, d = WORLD.z1 - WORLD.z0 + 1;
  const reserved = new Uint8Array(w * d);
  const cell = (x, z) => {
    const i = Math.round(x) - WORLD.x0, k = Math.round(z) - WORLD.z0;
    return i < 0 || k < 0 || i >= w || k >= d ? -1 : i + w * k;
  };
  const ctx = {
    vol,
    lights: new LightGrid(7.5),
    rand: mulberry32(1965),
    lamps: [],
    models: [], // higher-resolution static models: { volume, size, position, tag }
    reserve(x0, z0, x1, z1) {
      for (let z = Math.floor(z0); z <= Math.ceil(z1); z++)
        for (let x = Math.floor(x0); x <= Math.ceil(x1); x++) {
          const c = cell(x, z);
          if (c >= 0) reserved[c] = 1;
        }
    },
    reserveDisc(cx, cz, r) {
      for (let z = Math.floor(cz - r); z <= cz + r; z++)
        for (let x = Math.floor(cx - r); x <= cx + r; x++)
          if (Math.hypot(x - cx, z - cz) <= r) ctx.reserve(x, z, x, z);
    },
    isFree(x, z, r = 0) {
      for (let dz = -r; dz <= r; dz++)
        for (let dx = -r; dx <= r; dx++) {
          const c = cell(x + dx, z + dz);
          if (c < 0 || reserved[c]) return false;
        }
      return true;
    },
    // A slim street lamp whose light is baked into the ground around it.
    lamp(x, y, z, height = 4, glow = 0xffd28a) {
      x = Math.round(x); z = Math.round(z);
      const tag = vol.tag;
      vol.tag = 0;
      for (let i = 0; i < height; i++) vol.set(x, y + i, z, C(0x2c3440, MAT.METAL));
      vol.set(x, y + height, z, C(glow, MAT.LAMP));
      vol.tag = tag;
      ctx.lights.add(x + 0.5, y + height + 0.5, z + 0.5, 0.95);
      ctx.lamps.push([x + 0.5, y + height + 0.5, z + 0.5]);
      ctx.reserve(x, z, x, z);
    },
  };
  return ctx;
}
