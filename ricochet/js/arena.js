'use strict';
// ---------------------------------------------------------------------------
// Maze arena: generation, wall geometry, ray tracing, collision and paths
// ---------------------------------------------------------------------------
// Cell (c, r) spans [c*CS, (c+1)*CS] x [r*CS, (r+1)*CS]. Walls are thin
// rectangles on the grid lines; h[r*cols+c] is the wall on the top edge of
// cell (c, r) (r = 0..rows), v[r*(cols+1)+c] is the wall on its left edge.

const HIT = { t: 0, nx: 0, ny: 0, wall: null };
const DIRS = [[1, 0], [0, 1], [-1, 0], [0, -1]];   // right, down, left, up

class Arena {
  constructor(cols, rows, seed, opts = {}) {
    this.cols = cols; this.rows = rows;
    this.W = cols * CS; this.H = rows * CS;
    this.seed = seed >>> 0;
    this.theme = THEMES[opts.theme != null ? opts.theme : this.seed % THEMES.length];
    this.themeIdx = THEMES.indexOf(this.theme);
    this.h = new Uint8Array((rows + 1) * cols);
    this.v = new Uint8Array(rows * (cols + 1));
    this.fields = new Map();
    this.generate(mulberry32(this.seed), opts);
    this.buildWalls();
  }

  // --- generation ------------------------------------------------------------
  generate(rng, opts) {
    const { cols, rows, h, v } = this;
    h.fill(1); v.fill(1);
    const n = cols * rows, seen = new Uint8Array(n);
    const straight = opts.straight != null ? opts.straight : 0.35 + rng() * 0.3;
    // Randomised depth-first spanning tree, with a bias to keep going straight.
    const stack = [((rng() * n) | 0)];
    seen[stack[0]] = 1;
    let lastDir = -1;
    while (stack.length) {
      const cur = stack[stack.length - 1], c = cur % cols, r = (cur / cols) | 0;
      const opts2 = [];
      for (let d = 0; d < 4; d++) {
        const nc = c + DIRS[d][0], nr = r + DIRS[d][1];
        if (nc < 0 || nr < 0 || nc >= cols || nr >= rows || seen[nr * cols + nc]) continue;
        opts2.push(d);
      }
      if (!opts2.length) { stack.pop(); lastDir = -1; continue; }
      let d = opts2.includes(lastDir) && rng() < straight ? lastDir : opts2[(rng() * opts2.length) | 0];
      this.setWall(c, r, d, 0);
      const nc = c + DIRS[d][0], nr = r + DIRS[d][1];
      seen[nr * cols + nc] = 1; stack.push(nr * cols + nc); lastDir = d;
    }
    // Braid: knock out extra walls so there are loops and several routes.
    const braid = opts.braid != null ? opts.braid : 0.1 + rng() * 0.14;
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      if (c < cols - 1 && v[r * (cols + 1) + c + 1] && rng() < braid) v[r * (cols + 1) + c + 1] = 0;
      if (r < rows - 1 && h[(r + 1) * cols + c] && rng() < braid) h[(r + 1) * cols + c] = 0;
    }
    // A few open rooms.
    const rooms = opts.rooms != null ? opts.rooms : Math.floor(rng() * (1 + n / 40));
    for (let k = 0; k < rooms; k++) {
      const rw = 2 + ((rng() * 2) | 0), rh = 2;
      const c0 = (rng() * (cols - rw + 1)) | 0, r0 = (rng() * (rows - rh + 1)) | 0;
      for (let r = r0; r < r0 + rh; r++) for (let c = c0; c < c0 + rw; c++) {
        if (c < c0 + rw - 1) v[r * (cols + 1) + c + 1] = 0;
        if (r < r0 + rh - 1) h[(r + 1) * cols + c] = 0;
      }
    }
    // Every grid point inside should not be a lone dot: drop 1-segment
    // stubs that float free only rarely matter, so leave them — they make
    // great bank-shot posts.
  }
  setWall(c, r, d, val) {
    const { cols } = this;
    if (d === 0) this.v[r * (cols + 1) + c + 1] = val;
    else if (d === 2) this.v[r * (cols + 1) + c] = val;
    else if (d === 1) this.h[(r + 1) * cols + c] = val;
    else this.h[r * cols + c] = val;
  }
  open(i, d) {
    const { cols, rows } = this, c = i % cols, r = (i / cols) | 0;
    if (d === 0) return c < cols - 1 && !this.v[r * (cols + 1) + c + 1];
    if (d === 2) return c > 0 && !this.v[r * (cols + 1) + c];
    if (d === 1) return r < rows - 1 && !this.h[(r + 1) * cols + c];
    return r > 0 && !this.h[r * cols + c];
  }
  buildWalls() {
    const { cols, rows, h, v } = this, hw = WT / 2, walls = [];
    for (let r = 0; r <= rows; r++) {
      let c = 0;
      while (c < cols) {
        if (!h[r * cols + c]) { c++; continue; }
        let c1 = c;
        while (c1 + 1 < cols && h[r * cols + c1 + 1]) c1++;
        walls.push(mkWall(c * CS - hw, r * CS - hw, (c1 + 1) * CS + hw, r * CS + hw, 0));
        c = c1 + 1;
      }
    }
    for (let c = 0; c <= cols; c++) {
      let r = 0;
      while (r < rows) {
        if (!v[r * (cols + 1) + c]) { r++; continue; }
        let r1 = r;
        while (r1 + 1 < rows && v[(r1 + 1) * (cols + 1) + c]) r1++;
        walls.push(mkWall(c * CS - hw, r * CS - hw, c * CS + hw, (r1 + 1) * CS + hw, 1));
        r = r1 + 1;
      }
    }
    this.walls = walls;
  }

  // --- cells -----------------------------------------------------------------
  cellOf(x, y) {
    const c = clamp(Math.floor(x / CS), 0, this.cols - 1), r = clamp(Math.floor(y / CS), 0, this.rows - 1);
    return r * this.cols + c;
  }
  cx(i) { return (i % this.cols) * CS + CS / 2; }
  cy(i) { return ((i / this.cols) | 0) * CS + CS / 2; }
  neighbors(i, out) {
    out.length = 0;
    for (let d = 0; d < 4; d++) if (this.open(i, d)) out.push(i + DIRS[d][0] + DIRS[d][1] * this.cols);
    return out;
  }
  // BFS distance (in cells) from a goal cell to every cell. Cached per goal.
  field(goal) {
    let f = this.fields.get(goal);
    if (f) return f;
    const n = this.cols * this.rows;
    f = new Int16Array(n).fill(-1);
    const q = new Int32Array(n), nb = [];
    let qh = 0, qt = 0;
    f[goal] = 0; q[qt++] = goal;
    while (qh < qt) {
      const i = q[qh++];
      for (const j of this.neighbors(i, nb)) if (f[j] < 0) { f[j] = f[i] + 1; q[qt++] = j; }
    }
    this.fields.set(goal, f);
    return f;
  }
  // Farthest-point spawn cells for n tanks (optionally away from given cells).
  pickSpawns(n, avoid = [], rng = Math.random) {
    const total = this.cols * this.rows, chosen = [];
    const md = new Int16Array(total).fill(9999);
    const mark = (i) => { const f = this.field(i); for (let k = 0; k < total; k++) md[k] = Math.min(md[k], f[k] < 0 ? 9999 : f[k]); };
    for (const a of avoid) mark(a);
    for (let s = 0; s < n; s++) {
      let i;
      if (!chosen.length && !avoid.length) i = (rng() * total) | 0;
      else {
        const order = [...Array(total).keys()].filter((k) => !chosen.includes(k)).sort((a, b) => md[b] - md[a]);
        i = order[(rng() * Math.min(3, order.length)) | 0];
      }
      chosen.push(i); mark(i);
    }
    return chosen;
  }
  // A heading that faces an open neighbour (prefer the longest straight run).
  spawnAngle(i) {
    let best = 0, bestLen = -1;
    for (let d = 0; d < 4; d++) {
      let len = 0, k = i;
      while (this.open(k, d) && len < 6) { k += DIRS[d][0] + DIRS[d][1] * this.cols; len++; }
      if (len > bestLen || (len === bestLen && Math.random() < 0.5)) { bestLen = len; best = d; }
    }
    return best * Math.PI / 2;
  }
  // Next steering point toward a goal field, pulled as far ahead as a
  // body of radius rad can travel in a straight line.
  waypoint(x, y, f, rad, rng = Math.random) {
    let i = this.cellOf(x, y);
    if (f[i] <= 0) return { x: this.cx(i), y: this.cy(i), cell: i, done: f[i] === 0 };
    const path = [i], nb = [];
    for (let k = 0; k < 4 && f[i] > 0; k++) {
      const opts = this.neighbors(i, nb).filter((j) => f[j] >= 0 && f[j] < f[i]);
      if (!opts.length) break;
      i = opts.length > 1 ? opts[(rng() * opts.length) | 0] : opts[0];
      path.push(i);
    }
    for (let k = path.length - 1; k >= 1; k--) {
      const tx = this.cx(path[k]), ty = this.cy(path[k]);
      if (k === 1 || this.clear(x, y, tx, ty, rad)) return { x: tx, y: ty, cell: path[k], done: false };
    }
    return { x: this.cx(path[0]), y: this.cy(path[0]), cell: path[0], done: false };
  }
  clear(x0, y0, x1, y1, r) {
    const dx = x1 - x0, dy = y1 - y0, d = Math.hypot(dx, dy);
    if (d < 1e-6) return true;
    return !traceWalls(this.walls, x0, y0, dx / d, dy / d, d, r, null);
  }
}

function mkWall(x0, y0, x1, y1, vert) {
  return { x0, y0, x1, y1, cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, hx: (x1 - x0) / 2, hy: (y1 - y0) / 2, vert };
}

// ---------------------------------------------------------------------------
// Ray vs walls (inflated by r) and optional reflective circles (shields).
// Returns the nearest entry hit with t in [0, maxT), or null.
// ---------------------------------------------------------------------------
function traceWalls(walls, x, y, dx, dy, maxT, r, circles) {
  let best = maxT, nx = 0, ny = 0, found = null;
  const ex = x + dx * maxT, ey = y + dy * maxT;
  const bx0 = (x < ex ? x : ex) - r, bx1 = (x > ex ? x : ex) + r, by0 = (y < ey ? y : ey) - r, by1 = (y > ey ? y : ey) + r;
  for (let i = 0; i < walls.length; i++) {
    const w = walls[i];
    if (w.x1 < bx0 || w.x0 > bx1 || w.y1 < by0 || w.y0 > by1) continue;
    const x0 = w.x0 - r, x1 = w.x1 + r, y0 = w.y0 - r, y1 = w.y1 + r;
    let tmin, tmax, ax = 0;
    if (dx > 1e-9) { tmin = (x0 - x) / dx; tmax = (x1 - x) / dx; }
    else if (dx < -1e-9) { tmin = (x1 - x) / dx; tmax = (x0 - x) / dx; }
    else { if (x <= x0 || x >= x1) continue; tmin = -Infinity; tmax = Infinity; }
    let t0, t1;
    if (dy > 1e-9) { t0 = (y0 - y) / dy; t1 = (y1 - y) / dy; }
    else if (dy < -1e-9) { t0 = (y1 - y) / dy; t1 = (y0 - y) / dy; }
    else { if (y <= y0 || y >= y1) continue; t0 = -Infinity; t1 = Infinity; }
    if (t0 > tmin) { tmin = t0; ax = 1; }
    if (t1 < tmax) tmax = t1;
    if (tmax < tmin || tmin < 0 || tmin >= best) continue;
    best = tmin; found = w;
    if (ax === 0) { nx = dx > 0 ? -1 : 1; ny = 0; } else { nx = 0; ny = dy > 0 ? -1 : 1; }
  }
  if (circles) {
    for (let i = 0; i < circles.length; i++) {
      const c = circles[i], R = c.r + r;
      const fx = x - c.x, fy = y - c.y;
      const cc = fx * fx + fy * fy - R * R;
      if (cc <= 0) continue;                      // starting inside: let it out
      const b = fx * dx + fy * dy;
      if (b >= 0) continue;
      const disc = b * b - cc;
      if (disc < 0) continue;
      const t = -b - Math.sqrt(disc);
      if (t < 0 || t >= best) continue;
      best = t; found = c;
      nx = (fx + dx * t) / R; ny = (fy + dy * t) / R;
    }
  }
  if (!found) return null;
  HIT.t = best; HIT.nx = nx; HIT.ny = ny; HIT.wall = found;
  return HIT;
}

// Follow a ray with reflections. Pushes x,y pairs into out (start included).
// Returns the number of bounces taken.
function tracePath(walls, x, y, dx, dy, maxLen, maxBounce, r, circles, out) {
  out.length = 0; out.push(x, y);
  let left = maxLen, b = 0;
  for (let guard = 0; guard < 16 && left > 0; guard++) {
    const h = traceWalls(walls, x, y, dx, dy, left, r, circles);
    if (!h) { x += dx * left; y += dy * left; out.push(x, y); break; }
    x += dx * h.t; y += dy * h.t; left -= h.t; out.push(x, y);
    if (b >= maxBounce) break;
    const dot = dx * h.nx + dy * h.ny;
    dx -= 2 * dot * h.nx; dy -= 2 * dot * h.ny;
    b++;
  }
  return b;
}

// ---------------------------------------------------------------------------
// Oriented tank box vs wall rectangles: push the tank out along the axis of
// least penetration (SAT). Returns true if it touched anything.
// ---------------------------------------------------------------------------
function resolveBox(walls, o, hl, hw) {
  let touched = false;
  const ax = Math.cos(o.a), ay = Math.sin(o.a), aax = Math.abs(ax), aay = Math.abs(ay);
  const ex = aax * hl + aay * hw, ey = aay * hl + aax * hw;
  for (let iter = 0; iter < 4; iter++) {
    let any = false;
    for (let i = 0; i < walls.length; i++) {
      const w = walls[i];
      const dx = o.x - w.cx, px = ex + w.hx - Math.abs(dx);
      if (px <= 0) continue;
      const dy = o.y - w.cy, py = ey + w.hy - Math.abs(dy);
      if (py <= 0) continue;
      const du = dx * ax + dy * ay, pu = hl + w.hx * aax + w.hy * aay - Math.abs(du);
      if (pu <= 0) continue;
      const dv = -dx * ay + dy * ax, pv = hw + w.hx * aay + w.hy * aax - Math.abs(dv);
      if (pv <= 0) continue;
      let m = px, mx = dx < 0 ? -px : px, my = 0;
      if (py < m) { m = py; mx = 0; my = dy < 0 ? -py : py; }
      if (pu < m) { m = pu; const s = du < 0 ? -pu : pu; mx = ax * s; my = ay * s; }
      if (pv < m) { m = pv; const s = dv < 0 ? -pv : pv; mx = -ay * s; my = ax * s; }
      o.x += mx * 1.001; o.y += my * 1.001;
      any = touched = true;
    }
    if (!any) break;
  }
  return touched;
}

// Segment (x0,y0)->(x1,y1) vs oriented box inflated by r. Returns entry
// fraction in [0,1] or -1.
function segBox(x0, y0, x1, y1, cx, cy, a, hl, hw, r) {
  const c = Math.cos(a), s = Math.sin(a);
  const ax = x0 - cx, ay = y0 - cy, bx = x1 - cx, by = y1 - cy;
  const lx0 = ax * c + ay * s, ly0 = -ax * s + ay * c;
  const lx1 = bx * c + by * s, ly1 = -bx * s + by * c;
  const ex = hl + r, ey = hw + r, dx = lx1 - lx0, dy = ly1 - ly0;
  let tmin = 0, tmax = 1;
  if (Math.abs(dx) < 1e-9) { if (lx0 < -ex || lx0 > ex) return -1; }
  else { let t0 = (-ex - lx0) / dx, t1 = (ex - lx0) / dx; if (t0 > t1) { const q = t0; t0 = t1; t1 = q; } tmin = Math.max(tmin, t0); tmax = Math.min(tmax, t1); if (tmin > tmax) return -1; }
  if (Math.abs(dy) < 1e-9) { if (ly0 < -ey || ly0 > ey) return -1; }
  else { let t0 = (-ey - ly0) / dy, t1 = (ey - ly0) / dy; if (t0 > t1) { const q = t0; t0 = t1; t1 = q; } tmin = Math.max(tmin, t0); tmax = Math.min(tmax, t1); if (tmin > tmax) return -1; }
  return tmin;
}

// Segment vs circle. Returns entry fraction in [0,1] (0 if starting inside) or -1.
function segCircle(x0, y0, x1, y1, cx, cy, R) {
  const dx = x1 - x0, dy = y1 - y0, fx = x0 - cx, fy = y0 - cy;
  const c = fx * fx + fy * fy - R * R;
  if (c <= 0) return 0;
  const a = dx * dx + dy * dy;
  if (a < 1e-12) return -1;
  const b = fx * dx + fy * dy;
  if (b >= 0) return -1;
  const disc = b * b - a * c;
  if (disc < 0) return -1;
  const t = (-b - Math.sqrt(disc)) / a;
  return t <= 1 ? t : -1;
}

// Point to segment distance squared.
function segDist2(px, py, x0, y0, x1, y1) {
  const dx = x1 - x0, dy = y1 - y0, l = dx * dx + dy * dy;
  let t = l > 0 ? ((px - x0) * dx + (py - y0) * dy) / l : 0;
  t = t < 0 ? 0 : t > 1 ? 1 : t;
  const qx = x0 + dx * t - px, qy = y0 + dy * t - py;
  return qx * qx + qy * qy;
}

// Choose maze dimensions that suit the screen's shape.
function mazeDims(cells, aspect) {
  aspect = clamp(aspect || 1.5, 0.55, 2.2);
  let cols = Math.round(Math.sqrt(cells * aspect)), rows = Math.round(cells / Math.max(1, cols));
  cols = clamp(cols, 3, 15); rows = clamp(rows, 3, 11);
  return [cols, rows];
}
