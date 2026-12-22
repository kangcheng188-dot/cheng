// Small deterministic helpers shared by the whole diorama.
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hash3(x, y, z) {
  let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(z | 0, 2147483647);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
export const hash2 = (x, z) => hash3(x, 17, z);

export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (t) => t * t * (3 - 2 * t);
export const smoothstep = (a, b, v) => smooth(clamp((v - a) / (b - a), 0, 1));
export const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

export function noise2(x, z) {
  const xi = Math.floor(x), zi = Math.floor(z);
  const xf = smooth(x - xi), zf = smooth(z - zi);
  const a = hash2(xi, zi), b = hash2(xi + 1, zi), c = hash2(xi, zi + 1), d = hash2(xi + 1, zi + 1);
  return lerp(lerp(a, b, xf), lerp(c, d, xf), zf);
}
export function fbm2(x, z, oct = 3) {
  let v = 0, amp = 0.5, f = 1, n = 0;
  for (let i = 0; i < oct; i++) {
    v += noise2(x * f + i * 17.3, z * f - i * 9.1) * amp;
    n += amp;
    amp *= 0.5;
    f *= 2.03;
  }
  return v / n;
}

export function pointInPolygon(x, z, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, zi] = poly[i], [xj, zj] = poly[j];
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside;
  }
  return inside;
}

export function distToSegment(px, pz, ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az;
  const l2 = dx * dx + dz * dz || 1;
  const t = clamp(((px - ax) * dx + (pz - az) * dz) / l2, 0, 1);
  return Math.hypot(px - ax - dx * t, pz - az - dz * t);
}

export function distToPolyline(px, pz, pts, closed = false) {
  let d = Infinity;
  const n = closed ? pts.length : pts.length - 1;
  for (let i = 0; i < n; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length];
    d = Math.min(d, distToSegment(px, pz, a[0], a[1], b[0], b[1]));
  }
  return d;
}

// Catmull-Rom through 2D or 3D control points, returned as a dense polyline.
export function spline(points, closed = false, step = 1) {
  const n = points.length;
  const dim = points[0].length;
  const out = [];
  const at = (i) => points[closed ? (i + n) % n : clamp(i, 0, n - 1)];
  const segs = closed ? n : n - 1;
  for (let i = 0; i < segs; i++) {
    const p0 = at(i - 1), p1 = at(i), p2 = at(i + 1), p3 = at(i + 2);
    const len = Math.hypot(...p1.map((v, k) => p2[k] - v));
    const steps = Math.max(1, Math.ceil(len / step));
    for (let s = 0; s < steps; s++) {
      const t = s / steps, t2 = t * t, t3 = t2 * t;
      const p = new Array(dim);
      for (let k = 0; k < dim; k++) {
        p[k] = 0.5 * (2 * p1[k] + (p2[k] - p0[k]) * t + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t2 +
          (3 * p1[k] - p0[k] - 3 * p2[k] + p3[k]) * t3);
      }
      out.push(p);
    }
  }
  if (!closed) out.push(points[n - 1].slice());
  return out;
}

// Arc-length parameterised path for anything that travels.
export class Path {
  constructor(points, closed = false) {
    this.pts = points.map((p) => (p.length === 2 ? [p[0], 0, p[1]] : p.slice()));
    this.closed = closed;
    if (closed) this.pts.push(this.pts[0].slice());
    this.cum = [0];
    for (let i = 1; i < this.pts.length; i++) {
      const a = this.pts[i - 1], b = this.pts[i];
      this.cum.push(this.cum[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]));
    }
    this.length = this.cum[this.cum.length - 1];
  }
  // Writes position into out and returns [dirX, dirY, dirZ].
  sample(s, out) {
    const L = this.length;
    s = this.closed ? ((s % L) + L) % L : clamp(s, 0, L);
    let lo = 0, hi = this.cum.length - 1;
    while (lo + 1 < hi) {
      const mid = (lo + hi) >> 1;
      if (this.cum[mid] <= s) lo = mid;
      else hi = mid;
    }
    const a = this.pts[lo], b = this.pts[hi];
    const segLen = this.cum[hi] - this.cum[lo] || 1;
    const t = (s - this.cum[lo]) / segLen;
    out.x = a[0] + (b[0] - a[0]) * t;
    out.y = a[1] + (b[1] - a[1]) * t;
    out.z = a[2] + (b[2] - a[2]) * t;
    const d = this._d || (this._d = [0, 0, 0]);
    d[0] = (b[0] - a[0]) / segLen;
    d[1] = (b[1] - a[1]) / segLen;
    d[2] = (b[2] - a[2]) / segLen;
    return d;
  }
}
