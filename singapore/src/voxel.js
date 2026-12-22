// Voxel storage, sculpting primitives and a greedy mesher with baked ambient occlusion.
import * as THREE from 'three';
import { hash3 } from './util.js';

export const MAT = {
  SOLID: 0, WINDOW: 1, LAMP: 2, SHOW: 3, GLASS: 4, FOLIAGE: 5,
  NEON: 6, METAL: 7, GROUND: 8, CRYSTAL: 9, FLAG: 10, POOL: 11, GLOW: 12,
};

// Palette entry 0 is air. An entry is a colour plus a material behaviour.
export const PALETTE = [{ r: 0, g: 0, b: 0, mat: 0 }];
const paletteKeys = new Map();
export function C(hex, mat = MAT.SOLID) {
  const key = hex * 16 + mat;
  let id = paletteKeys.get(key);
  if (id === undefined) {
    id = PALETTE.length;
    PALETTE.push({ r: (hex >> 16) & 255, g: (hex >> 8) & 255, b: hex & 255, mat });
    paletteKeys.set(key, id);
  }
  return id;
}

export class Volume {
  // Bounds are inclusive; a one-voxel empty margin is added so the mesher can
  // look at neighbours with plain index offsets.
  constructor(x0, y0, z0, x1, y1, z1) {
    x0--; y0--; z0--; x1++; y1++; z1++;
    this.x0 = x0; this.y0 = y0; this.z0 = z0;
    this.sx = x1 - x0 + 1; this.sy = y1 - y0 + 1; this.sz = z1 - z0 + 1;
    const n = this.sx * this.sy * this.sz;
    this.data = new Uint16Array(n);
    this.extra = new Uint8Array(n);
    this.tags = new Uint8Array(n);
    this.tag = 0; // landmark id stamped on every voxel written
  }
  rawIndex(x, y, z) {
    return x - this.x0 + this.sx * (z - this.z0 + this.sz * (y - this.y0));
  }
  index(x, y, z) {
    const i = x - this.x0, j = y - this.y0, k = z - this.z0;
    if (i < 1 || j < 1 || k < 1 || i >= this.sx - 1 || j >= this.sy - 1 || k >= this.sz - 1) return -1;
    return i + this.sx * (k + this.sz * j);
  }
  set(x, y, z, id, extra = 0) {
    const n = this.index(Math.round(x), Math.round(y), Math.round(z));
    if (n < 0) return;
    this.data[n] = id;
    this.extra[n] = extra;
    this.tags[n] = id ? this.tag : 0;
  }
  get(x, y, z) {
    const n = this.index(x, y, z);
    return n < 0 ? 0 : this.data[n];
  }
  tagAt(x, y, z) {
    const n = this.index(x, y, z);
    return n < 0 ? 0 : this.tags[n];
  }
  // Set only where empty.
  add(x, y, z, id, extra = 0) {
    x = Math.round(x); y = Math.round(y); z = Math.round(z);
    if (!this.get(x, y, z)) this.set(x, y, z, id, extra);
  }
  box(x0, y0, z0, x1, y1, z1, id, extra = 0) {
    for (let y = Math.round(y0); y <= Math.round(y1); y++)
      for (let z = Math.round(z0); z <= Math.round(z1); z++)
        for (let x = Math.round(x0); x <= Math.round(x1); x++) this.set(x, y, z, id, extra);
  }
  // Voxels whose centres fall in the ellipsoid. shell > 0 keeps only a skin of that thickness.
  ellipsoid(cx, cy, cz, rx, ry, rz, id, shell = 0, extra = 0) {
    for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++)
      for (let z = Math.floor(cz - rz); z <= Math.ceil(cz + rz); z++)
        for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
          const d = ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 + ((z - cz) / rz) ** 2;
          if (d > 1) continue;
          if (shell) {
            const di = ((x - cx) / (rx - shell)) ** 2 + ((y - cy) / (ry - shell)) ** 2 + ((z - cz) / (rz - shell)) ** 2;
            if (di < 1) continue;
          }
          this.set(x, y, z, id, extra);
        }
  }
  // Vertical cylinder; r may be a function of the height fraction.
  cylinder(cx, y0, cz, r, y1, id, shell = 0, extra = 0) {
    for (let y = Math.round(y0); y <= Math.round(y1); y++) {
      const rr = typeof r === 'function' ? r((y - y0) / Math.max(1, y1 - y0)) : r;
      for (let z = Math.floor(cz - rr); z <= Math.ceil(cz + rr); z++)
        for (let x = Math.floor(cx - rr); x <= Math.ceil(cx + rr); x++) {
          const d = Math.hypot(x - cx, z - cz);
          if (d <= rr + 0.25 && (!shell || d > rr - shell)) this.set(x, y, z, id, extra);
        }
    }
  }
  // Thick line between two points.
  line(a, b, id, r = 0, extra = 0) {
    const len = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    const steps = Math.max(1, Math.ceil(len * 2));
    for (let s = 0; s <= steps; s++) {
      const t = s / steps;
      const x = a[0] + (b[0] - a[0]) * t, y = a[1] + (b[1] - a[1]) * t, z = a[2] + (b[2] - a[2]) * t;
      if (r <= 0) this.set(x, y, z, id, extra);
      else this.ellipsoid(x, y, z, r, r, r, id, 0, extra);
    }
  }
  // Tube along a polyline with radius as a function of 0..1.
  tube(points, radius, id, extra = 0) {
    const n = points.length;
    for (let i = 0; i < n; i++) {
      const t = i / (n - 1);
      const r = typeof radius === 'function' ? radius(t) : radius;
      const c = typeof id === 'function' ? id(t) : id;
      const p = points[i];
      this.ellipsoid(p[0], p[1], p[2], r, r, r, c, 0, extra);
    }
  }
}

// ---------------------------------------------------------------------------
// Greedy mesher.

const FACES = [];
for (let axis = 0; axis < 3; axis++) {
  for (const sign of [1, -1]) {
    const u = (axis + 1) % 3, v = (axis + 2) % 3;
    FACES.push({ axis, sign, u, v });
  }
}

class Builder {
  constructor() {
    this.pos = []; this.nor = []; this.col = []; this.info = []; this.idx = [];
    this.count = 0;
  }
  quad(p, n, c, info, ao, flip) {
    const base = this.count;
    for (let i = 0; i < 4; i++) {
      this.pos.push(p[i][0], p[i][1], p[i][2]);
      this.nor.push(n[0] * 127, n[1] * 127, n[2] * 127, 0);
      this.col.push(c.r, c.g, c.b, ao[i]);
      this.info.push(info[0], info[1][i], info[2], info[3]);
    }
    const order = flip ? [1, 2, 3, 1, 3, 0] : [0, 1, 2, 0, 2, 3];
    for (const o of order) this.idx.push(base + o);
    this.count += 4;
  }
  geometry() {
    if (!this.count) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.pos), 3));
    const normals = new THREE.InterleavedBuffer(new Int8Array(this.nor), 4);
    g.setAttribute('normal', new THREE.InterleavedBufferAttribute(normals, 3, 0, true));
    g.setAttribute('aColor', new THREE.BufferAttribute(new Uint8Array(this.col), 4, true));
    g.setAttribute('aInfo', new THREE.BufferAttribute(new Uint8Array(this.info), 4, false));
    g.setIndex(new THREE.BufferAttribute(new Uint32Array(this.idx), 1));
    g.computeBoundingSphere();
    g.computeBoundingBox();
    return g;
  }
}

/**
 * Turns a volume into geometry. Returns { opaque, glass, voxels } where voxels
 * counts the voxels that show at least one face.
 * opts: size (world units per voxel), origin [x,y,z] (where the mesh will be
 * placed, for lighting and build order), region [x0,z0,x1,z1], lights
 * (LightGrid), assemble (bool).
 */
export function meshVolume(vol, opts = {}) {
  const size = opts.size || 1;
  const origin = opts.origin || [0, 0, 0];
  const lights = opts.lights || null;
  const region = opts.region || [vol.x0, vol.z0, vol.x0 + vol.sx - 1, vol.z0 + vol.sz - 1];
  const lo = [Math.max(region[0], vol.x0), vol.y0, Math.max(region[1], vol.z0)];
  const hi = [Math.min(region[2], vol.x0 + vol.sx - 1), vol.y0 + vol.sy - 1, Math.min(region[3], vol.z0 + vol.sz - 1)];
  const opaque = new Builder();
  const glass = new Builder();
  const seen = new Set();
  if (hi[0] < lo[0] || hi[2] < lo[2]) return { opaque: null, glass: null, voxels: 0 };

  const data = vol.data;
  const stride = [1, vol.sx * vol.sz, vol.sx];
  const solid = (i) => {
    const id = data[i];
    return id !== 0 && PALETTE[id].mat !== MAT.GLASS ? 1 : 0;
  };

  const p = [0, 0, 0];
  for (let f = 0; f < 6; f++) {
    const { axis, sign, u, v } = FACES[f];
    const nu = hi[u] - lo[u] + 1, nv = hi[v] - lo[v] + 1;
    const mask = new Array(nu * nv).fill(null);
    const n = [0, 0, 0];
    n[axis] = sign;
    const sn = sign * stride[axis], du = stride[u], dv = stride[v];
    for (let a = lo[axis]; a <= hi[axis]; a++) {
      let any = false;
      for (let j = 0; j < nv; j++) {
        p[axis] = a; p[v] = lo[v] + j; p[u] = lo[u];
        let cellIndex = vol.rawIndex(p[0], p[1], p[2]) - du;
        for (let i = 0; i < nu; i++) {
          cellIndex += du;
          const id = data[cellIndex];
          if (!id) continue;
          const q = cellIndex + sn;
          const nb = data[q];
          const pal = PALETTE[id];
          const g = pal.mat === MAT.GLASS;
          if (nb && (g || PALETTE[nb].mat !== MAT.GLASS)) continue;
          p[u] = lo[u] + i;
          const ao = [3, 3, 3, 3];
          const glow = [0, 0, 0, 0];
          for (let c = 0; c < 4; c++) {
            const su = c === 1 || c === 2 ? 1 : -1;
            const sv = c >= 2 ? 1 : -1;
            if (!g) {
              const s1 = solid(q + su * du), s2 = solid(q + sv * dv);
              ao[c] = s1 && s2 ? 0 : 3 - s1 - s2 - solid(q + su * du + sv * dv);
            }
            if (lights) {
              const w = [p[0] + 0.5, p[1] + 0.5, p[2] + 0.5];
              w[axis] += sign * 0.5; w[u] += su * 0.5; w[v] += sv * 0.5;
              glow[c] = lights.sample(w[0] * size + origin[0], w[1] * size + origin[1], w[2] * size + origin[2], n);
            }
          }
          const uniform = ao[0] === ao[1] && ao[0] === ao[2] && ao[0] === ao[3] &&
            glow[0] === glow[1] && glow[0] === glow[2] && glow[0] === glow[3];
          const mergeable = uniform && pal.mat !== MAT.FOLIAGE && pal.mat !== MAT.FLAG;
          const extra = vol.extra[cellIndex];
          mask[i + j * nu] = {
            id, extra, ao, glow,
            key: mergeable ? ((id * 256 + extra) * 4 + ao[0]) * 16 + glow[0] : -1,
          };
          seen.add(cellIndex);
          any = true;
        }
      }
      if (!any) continue;
      for (let j = 0; j < nv; j++) {
        for (let i = 0; i < nu; i++) {
          const m = mask[i + j * nu];
          if (!m) continue;
          let w = 1, h = 1;
          // Merges never cross an 8-voxel block so the build-up animation stays coherent.
          const au = lo[u] + i, av = lo[v] + j;
          if (m.key >= 0) {
            while (i + w < nu && ((au + w) & 7) !== 0 && mask[i + w + j * nu]?.key === m.key) w++;
            grow: while (j + h < nv && ((av + h) & 7) !== 0) {
              for (let k = 0; k < w; k++) if (mask[i + k + (j + h) * nu]?.key !== m.key) break grow;
              h++;
            }
          }
          for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) mask[i + x + (j + y) * nu] = null;

          const plane = a + (sign > 0 ? 1 : 0);
          const corners = [[au, av], [au + w, av], [au + w, av + h], [au, av + h]].map(([cu, cv]) => {
            const c = [0, 0, 0];
            c[axis] = plane; c[u] = cu; c[v] = cv;
            return [c[0] * size, c[1] * size, c[2] * size];
          });
          let ao = m.ao, glow = m.glow;
          let flip = ao[0] + ao[2] < ao[1] + ao[3];
          if (sign < 0) {
            corners.reverse();
            ao = [ao[3], ao[2], ao[1], ao[0]];
            glow = [glow[3], glow[2], glow[1], glow[0]];
            flip = ao[0] + ao[2] < ao[1] + ao[3];
          }
          const pal = PALETTE[m.id];
          p[axis] = a; p[u] = au; p[v] = av;
          const delay = opts.assemble ? buildDelay(p[0] * size + origin[0], p[1] * size + origin[1], p[2] * size + origin[2]) : 0;
          const target = pal.mat === MAT.GLASS ? glass : opaque;
          target.quad(corners, n, pal, [pal.mat, glow.map((g) => g * 17), m.extra, delay], ao.map((x) => x * 85), flip);
        }
      }
    }
  }
  return { opaque: opaque.geometry(), glass: glass.geometry(), voxels: seen.size };
}

// When each 8x4x8 block lands during the opening build-up (0..255).
export function buildDelay(x, y, z) {
  const bx = Math.floor(x / 8), by = Math.floor(y / 5), bz = Math.floor(z / 8);
  const radial = Math.min(1, Math.hypot(bx * 8 + 4, bz * 8 + 4) / 150);
  const height = y > 2 ? 0.3 + Math.min(1, y / 70) * 0.3 : 0;
  const jitter = hash3(bx, by, bz) * 0.1;
  return Math.round(Math.min(1, radial * 0.34 + height + jitter) * 255);
}

// Baked glow from street lamps and lanterns, looked up per face corner.
export class LightGrid {
  constructor(radius = 7) {
    this.radius = radius;
    this.cells = new Map();
  }
  add(x, y, z, strength = 1) {
    const r = this.radius;
    for (let i = Math.floor((x - r) / r); i <= Math.floor((x + r) / r); i++)
      for (let k = Math.floor((z - r) / r); k <= Math.floor((z + r) / r); k++) {
        const key = i * 4096 + k;
        if (!this.cells.has(key)) this.cells.set(key, []);
        this.cells.get(key).push([x, y, z, strength]);
      }
  }
  sample(x, y, z, n) {
    const r = this.radius;
    const list = this.cells.get(Math.floor(x / r) * 4096 + Math.floor(z / r));
    if (!list) return 0;
    let total = 0;
    for (const [lx, ly, lz, s] of list) {
      const dx = lx - x, dy = ly - y, dz = lz - z;
      const d = Math.hypot(dx, dy, dz);
      if (d >= r) continue;
      const facing = d < 0.8 ? 1 : Math.max(0, (dx * n[0] + dy * n[1] + dz * n[2]) / d) * 0.75 + 0.25;
      total += (1 - d / r) ** 2 * facing * s;
    }
    return Math.min(15, Math.round(total * 16));
  }
}
