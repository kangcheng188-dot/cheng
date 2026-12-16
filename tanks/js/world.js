'use strict';
// ---------------------------------------------------------------------------
// Terrain grid, collision queries and path fields for the AI
// ---------------------------------------------------------------------------
const CHAR2T = { '#': BRICK, '@': STEEL, '~': WATER, '%': BUSH, '-': ICE };
const T2CHAR = ['.', '#', '@', '~', '%', '-'];
const M_TANK = (1 << BRICK) | (1 << STEEL) | (1 << WATER);
const M_SHOT = (1 << BRICK) | (1 << STEEL);

class MinHeap {
  constructor() { this.k = []; this.v = []; }
  get size() { return this.k.length; }
  push(key, val) {
    const k = this.k, v = this.v; let i = k.length; k.push(key); v.push(val);
    while (i > 0) {
      const p = (i - 1) >> 1; if (k[p] <= key) break;
      k[i] = k[p]; v[i] = v[p]; i = p;
    }
    k[i] = key; v[i] = val;
  }
  pop() {
    const k = this.k, v = this.v, top = v[0], lk = k.pop(), lv = v.pop(), n = k.length;
    if (n > 0) {
      let i = 0;
      for (;;) {
        let c = 2 * i + 1; if (c >= n) break;
        if (c + 1 < n && k[c + 1] < k[c]) c++;
        if (k[c] >= lk) break;
        k[i] = k[c]; v[i] = v[c]; i = c;
      }
      k[i] = lk; v[i] = lv;
    }
    return top;
  }
}

// Node positions next to the beacon: where an attacker would stand.
const BASE_GOALS = (() => {
  const out = [];
  for (let ny = 0; ny < NH; ny++) for (let nx = 0; nx < NW; nx++) {
    const x = nx * CELL, y = ny * CELL;
    if (!rectOv(x, y, TS, TS, BASE) && rectOv(x - 1, y - 1, TS + 2, TS + 2, BASE)) out.push(ny * NW + nx);
  }
  return out;
})();

function isReservedCell(cx, cy) {
  if (cx >= 14 && cx <= 17 && cy >= 21) return true; // beacon + fort
  for (const [x, y] of ESPAWN) if (cx >= x && cx < x + 2 && cy >= y && cy < y + 2) return true;
  for (const [x, y] of PSPAWN) if (cx >= x && cx < x + 2 && cy >= y && cy < y + 2) return true;
  return false;
}

class World {
  constructor() {
    this.g = new Uint8Array(SC * SR);
    this.ver = 1; this.bushVer = 1; this.dirty = []; this.full = true;
    this.themeIdx = 0; this.theme = THEMES[0];
    this.cost = new Float32Array(NW * NH); this.costVer = -1;
  }
  at(sx, sy) { return sx < 0 || sy < 0 || sx >= SC || sy >= SR ? -1 : this.g[sy * SC + sx]; }
  set(sx, sy, v) {
    if (sx < 0 || sy < 0 || sx >= SC || sy >= SR) return;
    const i = sy * SC + sx, o = this.g[i];
    if (o === v) return;
    if (o === BUSH || v === BUSH) this.bushVer++;
    this.g[i] = v; this.dirty.push(i); this.ver++;
  }
  setCell(cx, cy, v) { for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) this.set(cx * 2 + i, cy * 2 + j, v); }
  cellAt(cx, cy) { return this.at(cx * 2, cy * 2); }

  load(rows, themeIdx) {
    this.g.fill(EMPTY);
    for (let cy = 0; cy < ROWS; cy++) {
      const row = rows[cy] || '';
      for (let cx = 0; cx < COLS; cx++) {
        const v = CHAR2T[row[cx]] || EMPTY;
        if (!v) continue;
        for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) this.g[(cy * 2 + j) * SC + cx * 2 + i] = v;
      }
    }
    this.themeIdx = themeIdx | 0; this.theme = THEMES[this.themeIdx % THEMES.length];
    this.prepare();
    this.full = true; this.dirty.length = 0; this.ver++; this.bushVer++;
  }

  rawCell(cx, cy, v) { for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) this.g[(cy * 2 + j) * SC + cx * 2 + i] = v; }

  prepare() {
    for (const [x, y] of ESPAWN.concat(PSPAWN)) for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) this.rawCell(x + i, y + j, EMPTY);
    this.rawCell(15, 22, EMPTY); this.rawCell(16, 22, EMPTY); this.rawCell(15, 23, EMPTY); this.rawCell(16, 23, EMPTY);
    for (const [x, y] of FORT) this.rawCell(x, y, BRICK);
    this.ver++;
    this.ensureConnected();
  }

  toRows() {
    const out = [];
    for (let cy = 0; cy < ROWS; cy++) {
      let s = '';
      for (let cx = 0; cx < COLS; cx++) s += T2CHAR[this.cellAt(cx, cy)] || '.';
      out.push(s);
    }
    return out;
  }

  // Does the rectangle touch any terrain in the mask? (out of bounds ignored)
  rectHas(x, y, w, h, mask) {
    const sx0 = Math.max(0, Math.floor(x / SUB)), sy0 = Math.max(0, Math.floor(y / SUB));
    const sx1 = Math.min(SC - 1, Math.floor((x + w - 0.001) / SUB)), sy1 = Math.min(SR - 1, Math.floor((y + h - 0.001) / SUB));
    for (let sy = sy0; sy <= sy1; sy++) for (let sx = sx0; sx <= sx1; sx++) {
      const v = this.g[sy * SC + sx];
      if (v && (mask >> v) & 1) return true;
    }
    return false;
  }
  countIn(x, y, w, h, type) {
    let n = 0;
    const sx0 = Math.max(0, Math.floor(x / SUB)), sy0 = Math.max(0, Math.floor(y / SUB));
    const sx1 = Math.min(SC - 1, Math.floor((x + w - 0.001) / SUB)), sy1 = Math.min(SR - 1, Math.floor((y + h - 0.001) / SUB));
    for (let sy = sy0; sy <= sy1; sy++) for (let sx = sx0; sx <= sx1; sx++) if (this.g[sy * SC + sx] === type) n++;
    return n;
  }

  // Movement cost of standing at each AI node (tank top-left on the 16 px grid).
  nodeCosts() {
    if (this.costVer === this.ver) return this.cost;
    const c = this.cost;
    for (let ny = 0; ny < NH; ny++) for (let nx = 0; nx < NW; nx++) {
      let bricks = 0, blocked = false;
      for (let j = 0; j < 4 && !blocked; j++) for (let i = 0; i < 4; i++) {
        const v = this.g[(ny * 2 + j) * SC + nx * 2 + i];
        if (v === STEEL || v === WATER) { blocked = true; break; }
        if (v === BRICK) bricks++;
      }
      if (!blocked && rectOv(nx * CELL, ny * CELL, TS, TS, BASE)) blocked = true;
      c[ny * NW + nx] = blocked ? Infinity : 1 + bricks * 0.4;
    }
    this.costVer = this.ver;
    return c;
  }

  // Dijkstra distance field from goal nodes. `soft` lets steel/water be crossed at a high price.
  field(goals, soft = false) {
    const cost = soft ? this.softCosts() : this.nodeCosts();
    const dist = new Float32Array(NW * NH).fill(Infinity);
    const heap = new MinHeap();
    for (const gn of goals) { dist[gn] = 0; heap.push(0, gn); }
    while (heap.size) {
      const n = heap.pop();
      const d = dist[n], nx = n % NW, ny = (n / NW) | 0;
      for (let k = 0; k < 4; k++) {
        const mx = nx + DX[k], my = ny + DY[k];
        if (mx < 0 || my < 0 || mx >= NW || my >= NH) continue;
        const m = my * NW + mx, cm = cost[m];
        if (cm === Infinity) continue;
        const nd = d + cm;
        if (nd < dist[m] - 1e-6) { dist[m] = nd; heap.push(nd, m); }
      }
    }
    return dist;
  }
  softCosts() {
    const base = this.nodeCosts(), c = new Float32Array(base.length);
    for (let n = 0; n < c.length; n++) {
      const nx = n % NW, ny = (n / NW) | 0;
      c[n] = base[n] !== Infinity ? base[n] : rectOv(nx * CELL, ny * CELL, TS, TS, BASE) ? Infinity : 60;
    }
    return c;
  }

  // Guarantee every spawn pad can reach the beacon (bricks count as passable).
  ensureConnected() {
    const dist = this.field(BASE_GOALS, true);
    const starts = ESPAWN.concat(PSPAWN);
    for (const [sx, sy] of starts) {
      let n = sy * NW + sx;
      for (let guard = 0; guard < 2000 && dist[n] > 0; guard++) {
        const nx = n % NW, ny = (n / NW) | 0;
        // carve this node if it is impassable
        if (this.nodeCosts()[n] === Infinity && !rectOv(nx * CELL, ny * CELL, TS, TS, BASE)) {
          for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) {
            const k = (ny * 2 + j) * SC + nx * 2 + i;
            if (this.g[k] === STEEL) this.g[k] = BRICK;
            else if (this.g[k] === WATER) this.g[k] = EMPTY;
          }
          this.ver++;
        }
        let best = n, bd = dist[n];
        for (let k = 0; k < 4; k++) {
          const mx = nx + DX[k], my = ny + DY[k];
          if (mx < 0 || my < 0 || mx >= NW || my >= NH) continue;
          const m = my * NW + mx;
          if (dist[m] < bd) { bd = dist[m]; best = m; }
        }
        if (best === n) break;
        n = best;
      }
    }
  }
}
