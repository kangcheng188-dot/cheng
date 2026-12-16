'use strict';
// ---------------------------------------------------------------------------
// Rendering: cached terrain layers, vector sprites and particles
// ---------------------------------------------------------------------------
const TAU = Math.PI * 2;
function mkCanvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
function rr(ctx, x, y, w, h, r) {
  r = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.lineTo(x + w - r, y); ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r); ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h); ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r); ctx.quadraticCurveTo(x, y, x + r, y); ctx.closePath();
}
function circle(ctx, x, y, r) { ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); }
function poly(ctx, pts) { ctx.beginPath(); ctx.moveTo(pts[0], pts[1]); for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]); ctx.closePath(); }

// ---------------------------------------------------------------------------
// Terrain layers
// ---------------------------------------------------------------------------
const Art = {
  rs: 2, world: null, ground: null, decal: null, terr: null, bush: null,
  gx: null, dx: null, tx: null, bx: null, water: [], bushVer: -1, fadeT: 0,

  setScale(rs) {
    if (this.ground && rs === this.rs) return;
    const old = this.decal;
    this.rs = rs;
    const w = Math.round(W * rs), h = Math.round(H * rs);
    for (const k of ['ground', 'decal', 'terr', 'bush']) {
      const c = mkCanvas(w, h);
      this[k] = c;
      const x = c.getContext('2d');
      x.setTransform(rs, 0, 0, rs, 0, 0);
      this[k[0] + 'x'] = x;
    }
    this.gx = this.ground.getContext('2d'); this.dx = this.decal.getContext('2d');
    this.tx = this.terr.getContext('2d'); this.bx = this.bush.getContext('2d');
    if (old) { this.dx.drawImage(old, 0, 0, W, H); }
    if (this.world) this.world.full = true;
  },
  attach(world) { this.world = world; world.full = true; this.sync(); },

  sync() {
    const wd = this.world;
    if (!wd || !this.ground) return;
    if (wd.full) {
      wd.full = false; wd.dirty.length = 0;
      this.buildGround(); this.drawTerrainAll(); this.buildBush(); this.listWater();
      return;
    }
    if (wd.dirty.length) {
      const set = new Set();
      for (const i of wd.dirty) {
        const sx = i % SC, sy = (i / SC) | 0;
        for (let j = -1; j <= 1; j++) for (let k = -1; k <= 1; k++) {
          const x = sx + k, y = sy + j;
          if (x >= 0 && y >= 0 && x < SC && y < SR) set.add(y * SC + x);
        }
      }
      wd.dirty.length = 0;
      for (const i of set) this.drawSub(i % SC, (i / SC) | 0);
      this.listWater();
    }
    if (wd.bushVer !== this.bushVer) this.buildBush();
  },

  clearDecals() { this.dx.clearRect(0, 0, W, H); },
  fadeDecals(dt) {
    this.fadeT += dt;
    if (this.fadeT < 0.5) return;
    this.fadeT = 0;
    const g = this.dx;
    g.globalCompositeOperation = 'destination-out';
    g.fillStyle = 'rgba(0,0,0,0.035)'; g.fillRect(0, 0, W, H);
    g.globalCompositeOperation = 'source-over';
  },
  consume(list) {
    const g = this.dx;
    for (const d of list) {
      if (d.t === 'track') {
        g.fillStyle = 'rgba(20,16,8,0.1)';
        if (d.dir % 2 === 0) { g.fillRect(d.x - 14, d.y - 1, 5.5, 1.6); g.fillRect(d.x + 8.5, d.y - 1, 5.5, 1.6); }
        else { g.fillRect(d.x - 1, d.y - 14, 1.6, 5.5); g.fillRect(d.x - 1, d.y + 8.5, 1.6, 5.5); }
      } else if (d.t === 'scorch') {
        const gr = g.createRadialGradient(d.x, d.y, 0, d.x, d.y, d.r);
        gr.addColorStop(0, 'rgba(12,8,4,0.55)'); gr.addColorStop(0.6, 'rgba(20,14,8,0.3)'); gr.addColorStop(1, 'rgba(20,14,8,0)');
        g.fillStyle = gr; circle(g, d.x, d.y, d.r); g.fill();
      } else if (d.t === 'rubble') {
        g.fillStyle = d.c;
        for (let i = 0; i < 4; i++) { g.globalAlpha = 0.5; g.fillRect(d.x + Math.random() * 8 - 1, d.y + Math.random() * 8 - 1, 1.3, 1.3); }
        g.globalAlpha = 1;
      }
    }
    list.length = 0;
  },

  listWater() {
    const wd = this.world, out = [];
    for (let sy = 0; sy < SR; sy++) for (let sx = 0; sx < SC; sx++) if (wd.g[sy * SC + sx] === WATER) out.push([sx, sy, hash2(sx, sy, 5)]);
    this.water = out;
  },

  buildGround() {
    const g = this.gx, wd = this.world, th = wd.theme, r = mulberry32(wd.themeIdx * 101 + 5);
    g.fillStyle = th.ground[0]; g.fillRect(0, 0, W, H);
    for (let i = 0; i < 110; i++) {
      const x = r() * W, y = r() * H, rad = 8 + r() * 34;
      g.globalAlpha = 0.18 + r() * 0.25;
      g.fillStyle = r() < 0.5 ? th.ground[1] : th.ground[2];
      g.beginPath(); g.ellipse(x, y, rad, rad * (0.45 + r() * 0.5), r() * 3, 0, TAU); g.fill();
    }
    for (let i = 0; i < 3200; i++) {
      g.globalAlpha = 0.2 + r() * 0.45;
      g.fillStyle = r() < 0.5 ? th.ground[2] : th.ground[3];
      const s = r() < 0.85 ? 0.6 : 1.3;
      g.fillRect(r() * W, r() * H, s, s);
    }
    for (let i = 0; i < 80; i++) {
      const x = r() * W, y = r() * H, s = 0.8 + r() * 1.6;
      g.globalAlpha = 0.5; g.fillStyle = th.ground[3]; g.beginPath(); g.ellipse(x + 0.4, y + 0.5, s, s * 0.7, 0, 0, TAU); g.fill();
      g.globalAlpha = 0.6; g.fillStyle = th.ground[2]; g.beginPath(); g.ellipse(x, y, s, s * 0.7, 0, 0, TAU); g.fill();
    }
    g.globalAlpha = 1;
    if (th.key === 'dusk') {
      g.strokeStyle = 'rgba(15,12,6,0.35)'; g.lineWidth = 0.6;
      for (let i = 0; i < 16; i++) {
        let x = r() * W, y = r() * H; g.beginPath(); g.moveTo(x, y);
        for (let k = 0; k < 7; k++) { x += (r() - 0.5) * 18; y += (r() - 0.5) * 18; g.lineTo(x, y); }
        g.stroke();
      }
    } else if (th.key === 'jungle') {
      g.strokeStyle = th.bush[2]; g.lineWidth = 0.6;
      for (let i = 0; i < 220; i++) {
        const x = r() * W, y = r() * H; g.globalAlpha = 0.35 + r() * 0.3; g.beginPath();
        g.moveTo(x, y); g.lineTo(x - 1.2, y - 2.5); g.moveTo(x, y); g.lineTo(x + 0.2, y - 3); g.moveTo(x, y); g.lineTo(x + 1.4, y - 2.2); g.stroke();
      }
    } else if (th.key === 'desert') {
      g.strokeStyle = th.ground[2]; g.lineWidth = 0.8;
      for (let i = 0; i < 70; i++) {
        const x = r() * W, y = r() * H, l = 10 + r() * 24; g.globalAlpha = 0.35 + r() * 0.3;
        g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + l / 2, y - 3, x + l, y); g.stroke();
      }
    } else if (th.key === 'tundra') {
      for (let i = 0; i < 60; i++) {
        const x = r() * W, y = r() * H, rad = 6 + r() * 20; g.globalAlpha = 0.2 + r() * 0.2; g.fillStyle = '#eef4f6';
        g.beginPath(); g.ellipse(x, y, rad, rad * 0.4, r() * 0.6 - 0.3, 0, TAU); g.fill();
      }
    }
    g.globalAlpha = 1;
    g.strokeStyle = th.grid; g.lineWidth = 0.5; g.beginPath();
    for (let x = 32; x < W; x += 32) { g.moveTo(x, 0); g.lineTo(x, H); }
    for (let y = 32; y < H; y += 32) { g.moveTo(0, y); g.lineTo(W, y); }
    g.stroke();
    const vg = g.createRadialGradient(W / 2, H / 2, H * 0.3, W / 2, H / 2, H * 0.9);
    vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,0.3)');
    g.fillStyle = vg; g.fillRect(0, 0, W, H);
  },

  drawTerrainAll() {
    this.tx.clearRect(0, 0, W, H);
    for (let sy = 0; sy < SR; sy++) for (let sx = 0; sx < SC; sx++) this.drawSub(sx, sy, true);
  },

  drawSub(sx, sy, noClear) {
    const g = this.tx, wd = this.world, th = wd.theme, v = wd.g[sy * SC + sx];
    const x = sx * SUB, y = sy * SUB;
    if (!noClear) g.clearRect(x, y, SUB, SUB);
    if (v === BRICK) return this.brick(g, sx, sy, x, y, th);
    if (v === STEEL) return this.steel(g, sx, sy, x, y, th);
    if (v === WATER) {
      g.fillStyle = th.water[0]; g.fillRect(x, y, 8, 8);
      g.fillStyle = th.water[1]; g.globalAlpha = 0.6;
      const h = hash2(sx, sy, 2); g.fillRect(x, y + 1 + h * 4, 8, 2.5);
      g.fillStyle = th.water[2]; g.globalAlpha = 0.55;
      const other = (a, b) => { const q = wd.at(a, b); return q !== WATER && q !== -1; };
      if (other(sx, sy - 1)) g.fillRect(x, y, 8, 1.3);
      if (other(sx, sy + 1)) g.fillRect(x, y + 6.7, 8, 1.3);
      if (other(sx - 1, sy)) g.fillRect(x, y, 1.3, 8);
      if (other(sx + 1, sy)) g.fillRect(x + 6.7, y, 1.3, 8);
      g.globalAlpha = 1;
    } else if (v === ICE) {
      g.fillStyle = th.ice[0]; g.fillRect(x, y, 8, 8);
      const h = hash2(sx, sy, 3);
      g.strokeStyle = th.ice[1]; g.lineWidth = 0.9;
      g.beginPath(); g.moveTo(x + h * 5, y + 8); g.lineTo(x + h * 5 + 3, y); g.stroke();
      if (h > 0.6) { g.beginPath(); g.moveTo(x + 1, y + 6); g.lineTo(x + 4, y + 1); g.stroke(); }
      g.fillStyle = th.ice[2];
      const other = (a, b) => { const q = wd.at(a, b); return q !== ICE && q !== -1; };
      if (other(sx, sy + 1)) g.fillRect(x, y + 7.2, 8, 0.8);
      if (other(sx + 1, sy)) g.fillRect(x + 7.2, y, 0.8, 8);
    }
    // Walls cast a soft shadow down-right.
    const solid = (a, b) => { const q = wd.at(a, b); return q === BRICK || q === STEEL; };
    const L = solid(sx - 1, sy), U = solid(sx, sy - 1), UL = solid(sx - 1, sy - 1);
    if (L || U || UL) {
      g.fillStyle = 'rgba(0,0,0,0.3)';
      if (L) g.fillRect(x, y, 2.5, 8);
      if (U) g.fillRect(x + (L ? 2.5 : 0), y, 8 - (L ? 2.5 : 0), 2.5);
      if (UL && !L && !U) g.fillRect(x, y, 2.5, 2.5);
    }
  },

  brick(g, sx, sy, x, y, th) {
    const B = th.brick, wd = this.world;
    g.fillStyle = B.mortar; g.fillRect(x, y, 8, 8);
    for (let k = 0; k < 2; k++) {
      const yy = y + k * 4, course = sy * 2 + k, odd = course & 1;
      const segs = odd ? [[x, 4, false, true], [x + 4, 4, true, false]] : [[x, 8, true, true]];
      for (const [x0, w, jl, jr] of segs) {
        const id = Math.floor((x0 - (odd ? 4 : 0)) / 8);
        g.fillStyle = B.tones[(hash2(id, course, 11) * 3) | 0];
        const l = x0 + (jl ? 0.55 : 0), r = x0 + w - (jr ? 0.55 : 0);
        g.fillRect(l, yy + 0.55, r - l, 2.9);
        g.globalAlpha = 0.5; g.fillStyle = B.hi; g.fillRect(l, yy + 0.55, r - l, 0.65);
        g.globalAlpha = 0.45; g.fillStyle = B.lo; g.fillRect(l, yy + 2.8, r - l, 0.65);
        g.globalAlpha = 1;
      }
    }
    const nb = (a, b) => wd.at(a, b) === BRICK;
    if (!nb(sx, sy - 1)) { g.globalAlpha = 0.75; g.fillStyle = B.hi; g.fillRect(x, y, 8, 1); }
    if (!nb(sx - 1, sy)) { g.globalAlpha = 0.45; g.fillStyle = B.hi; g.fillRect(x, y, 1, 8); }
    if (!nb(sx, sy + 1)) { g.globalAlpha = 0.9; g.fillStyle = B.lo; g.fillRect(x, y + 6.8, 8, 1.2); }
    if (!nb(sx + 1, sy)) { g.globalAlpha = 0.75; g.fillStyle = B.lo; g.fillRect(x + 7, y, 1, 8); }
    g.globalAlpha = 1;
  },

  steel(g, sx, sy, x, y, th) {
    const S = th.steel, wd = this.world, st = (a, b) => wd.at(a, b) === STEEL;
    const cx0 = (sx >> 1) * 16, cy0 = (sy >> 1) * 16;
    const gr = g.createLinearGradient(cx0, cy0, cx0 + 16, cy0 + 16);
    gr.addColorStop(0, S.hi); gr.addColorStop(0.5, S.mid); gr.addColorStop(1, S.lo);
    g.fillStyle = gr; g.fillRect(x, y, 8, 8);
    g.globalAlpha = 0.18; g.fillStyle = '#fff';
    g.fillRect(x, y + ((sx + sy) & 1 ? 2 : 5), 8, 0.5);
    g.globalAlpha = 1;
    const top = !(sy & 1) || !st(sx, sy - 1), left = !(sx & 1) || !st(sx - 1, sy);
    const bot = (sy & 1) || !st(sx, sy + 1), right = (sx & 1) || !st(sx + 1, sy);
    g.fillStyle = 'rgba(255,255,255,0.6)';
    if (top) g.fillRect(x, y, 8, 1);
    if (left) g.fillRect(x, y, 1, 8);
    g.fillStyle = 'rgba(0,0,0,0.5)';
    if (bot) g.fillRect(x, y + 7, 8, 1);
    if (right) g.fillRect(x + 7, y, 1, 8);
    const rx = x + ((sx & 1) ? 4.6 : 3.4), ry = y + ((sy & 1) ? 4.6 : 3.4);
    g.fillStyle = S.rivet; circle(g, rx, ry, 1.1); g.fill();
    g.fillStyle = 'rgba(255,255,255,0.75)'; g.fillRect(rx - 0.8, ry - 0.8, 0.7, 0.7);
  },

  buildBush() {
    const g = this.bx, wd = this.world, th = wd.theme;
    this.bushVer = wd.bushVer;
    g.clearRect(0, 0, W, H);
    const list = [];
    for (let sy = 0; sy < SR; sy++) for (let sx = 0; sx < SC; sx++) if (wd.g[sy * SC + sx] === BUSH) list.push([sx, sy]);
    if (!list.length) return;
    const j = (sx, sy, s) => (hash2(sx, sy, s) - 0.5);
    g.fillStyle = 'rgba(0,0,0,0.22)';
    for (const [sx, sy] of list) { circle(g, sx * 8 + 5.5, sy * 8 + 6, 5.4); g.fill(); }
    g.fillStyle = th.bush[0];
    for (const [sx, sy] of list) { circle(g, sx * 8 + 4 + j(sx, sy, 1) * 2, sy * 8 + 4 + j(sx, sy, 2) * 2, 5.4); g.fill(); }
    g.fillStyle = th.bush[1];
    for (const [sx, sy] of list) {
      circle(g, sx * 8 + 2.6 + j(sx, sy, 3) * 2, sy * 8 + 3 + j(sx, sy, 4) * 2, 3.4); g.fill();
      circle(g, sx * 8 + 5.6 + j(sx, sy, 5) * 2, sy * 8 + 5 + j(sx, sy, 6) * 2, 3.2); g.fill();
    }
    g.fillStyle = th.bush[2];
    for (const [sx, sy] of list) {
      circle(g, sx * 8 + 2.4 + j(sx, sy, 7) * 2, sy * 8 + 2.2 + j(sx, sy, 8) * 2, 1.9); g.fill();
      if (hash2(sx, sy, 9) > 0.4) { circle(g, sx * 8 + 5.4 + j(sx, sy, 10), sy * 8 + 4 + j(sx, sy, 12), 1.5); g.fill(); }
    }
    g.fillStyle = th.bush[3];
    for (const [sx, sy] of list) {
      if (th.snow) { g.globalAlpha = 0.85; circle(g, sx * 8 + 3 + j(sx, sy, 13) * 3, sy * 8 + 2 + j(sx, sy, 14) * 2, 1.6); g.fill(); }
      else if (hash2(sx, sy, 15) > 0.5) { g.globalAlpha = 0.7; circle(g, sx * 8 + 2 + j(sx, sy, 16) * 3, sy * 8 + 2 + j(sx, sy, 17) * 3, 0.8); g.fill(); }
    }
    g.globalAlpha = 1;
  },

  drawWater(ctx, time) {
    if (!this.water.length) return;
    ctx.fillStyle = this.world.theme.water[2];
    for (const [sx, sy, h] of this.water) {
      const p = (time * 0.45 + h) % 1;
      ctx.globalAlpha = 0.45 * Math.sin(p * Math.PI);
      ctx.fillRect(sx * 8 + 0.5 + h * 4, sy * 8 + 1.5 + p * 4.5, 3.2, 0.7);
    }
    ctx.globalAlpha = 1;
  },
};

// ---------------------------------------------------------------------------
// Tanks
// ---------------------------------------------------------------------------
const PAL = {
  p0: { hull: '#e6b228', hi: '#ffe486', lo: '#8c690c', tur: '#f2c540', trk: '#2a271f', link: '#5b5341', glow: '#ffd75a' },
  p1: { hull: '#2bb4a1', hi: '#9af2e4', lo: '#135f55', tur: '#3fcab6', trk: '#1f2928', link: '#46625c', glow: '#5ff0d9' },
  scout: { hull: '#d8693a', hi: '#f8ad80', lo: '#83321a', tur: '#e67f4d', trk: '#2a2421', link: '#57473e' },
  trooper: { hull: '#b9373a', hi: '#ee8a80', lo: '#62171a', tur: '#cb4946', trk: '#272122', link: '#54413f' },
  striker: { hull: '#8d2a4c', hi: '#d77396', lo: '#440d21', tur: '#a73b60', trk: '#251f23', link: '#503d47' },
  carrier: { hull: '#f05ad0', hi: '#ffd0f4', lo: '#7a1d68', tur: '#ff7fe0', trk: '#2a1f28', link: '#6b4a63' },
  white: { hull: '#ffffff', hi: '#ffffff', lo: '#c8c8c8', tur: '#ffffff', trk: '#777', link: '#aaa' },
  jug: [null,
    { hull: '#b9373a', hi: '#ee8a80', lo: '#62171a', tur: '#cb4946', trk: '#272122', link: '#54413f' },
    { hull: '#9a4258', hi: '#dc8aa0', lo: '#4c1526', tur: '#ad5068', trk: '#252022', link: '#514047' },
    { hull: '#6e5270', hi: '#b79bc0', lo: '#35233a', tur: '#7f6383', trk: '#232025', link: '#4c4350' },
    { hull: '#555d6b', hi: '#a8b2c2', lo: '#272c35', tur: '#667080', trk: '#202226', link: '#4a4e56' }],
};
const SHAPE = {
  player: { tx: 10.5, tw: 7, hw: 17, hh: 24, tr: 6.6, bl: 15, bw: 4 },
  scout: { tx: 9.6, tw: 5.6, hw: 14, hh: 25, tr: 5, bl: 12, bw: 3, wedge: true },
  trooper: { tx: 10.5, tw: 7, hw: 17, hh: 22, tr: 6.4, bl: 13.5, bw: 4, sq: true },
  striker: { tx: 10, tw: 6.4, hw: 15, hh: 26, tr: 6, bl: 19, bw: 3.3, brake: true, hex: true },
  juggernaut: { tx: 11.4, tw: 8.6, hw: 19, hh: 27, tr: 8, bl: 14.5, bw: 6, sq: true, armor: true },
};

function turretPath(ctx, sh, r) {
  if (sh.sq) rr(ctx, -r, -r + 1, r * 2, r * 2, r * 0.45);
  else if (sh.hex) { const p = []; for (let i = 0; i < 6; i++) { const a = i * TAU / 6 + Math.PI / 6; p.push(Math.cos(a) * r, Math.sin(a) * r * 1.1 + 1); } poly(ctx, p); }
  else circle(ctx, 0, 1, r);
}

// o: { kind, cx, cy, dir, tread, recoil, lvl, hp, pi, carrier, flash, frozen, alpha, time }
function drawTank(ctx, o) {
  const kind = o.kind, sh = SHAPE[kind];
  let pal = kind === 'player' ? PAL['p' + o.pi] : kind === 'juggernaut' ? PAL.jug[clamp(o.hp, 1, 4)] : PAL[kind];
  if (o.carrier && (Math.floor(o.time * 7) & 1)) pal = PAL.carrier;
  if (o.flash > 0) pal = PAL.white;
  const lvl = o.lvl || 0;
  ctx.save();
  ctx.translate(o.cx, o.cy);
  if (o.alpha != null) ctx.globalAlpha = o.alpha;
  const a0 = ctx.globalAlpha;
  ctx.fillStyle = 'rgba(0,0,0,0.33)'; rr(ctx, -12.5, -12, 28, 29, 6); ctx.fill();
  ctx.rotate(o.dir * Math.PI / 2);

  // tracks
  const ph = ((-o.tread % 4) + 4) % 4;
  for (const s of [-1, 1]) {
    const x0 = s * sh.tx - sh.tw / 2;
    ctx.fillStyle = pal.trk; rr(ctx, x0, -15, sh.tw, 30, 2.2); ctx.fill();
    ctx.fillStyle = pal.link;
    for (let yy = -14.5 + ph; yy < 14; yy += 4) ctx.fillRect(x0 + 0.7, yy, sh.tw - 1.4, 1.4);
    ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.fillRect(x0 + (s < 0 ? sh.tw - 1 : 0), -14, 1, 28);
  }
  if (sh.armor) {
    ctx.fillStyle = pal.lo;
    for (const s of [-1, 1]) rr(ctx, s * sh.tx - sh.tw / 2 - 0.5, -11, sh.tw + 1, 22, 1.5), ctx.fill();
    ctx.fillStyle = pal.hull;
    for (const s of [-1, 1]) rr(ctx, s * sh.tx - sh.tw / 2 + 0.6, -10, sh.tw - 1.2, 20, 1.2), ctx.fill();
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    for (const s of [-1, 1]) for (let k = -6; k <= 6; k += 6) ctx.fillRect(s * sh.tx - 1, k, 2, 1);
  }

  // hull
  const hw = sh.hw, hh = sh.hh;
  ctx.fillStyle = pal.lo; rr(ctx, -hw / 2, -hh / 2, hw, hh, 3); ctx.fill();
  ctx.fillStyle = pal.hull; rr(ctx, -hw / 2 + 1, -hh / 2 + 0.8, hw - 2, hh - 2.6, 2.4); ctx.fill();
  if (sh.wedge) {
    ctx.fillStyle = pal.lo; poly(ctx, [-hw / 2 + 1, -hh / 2 + 5, 0, -hh / 2 + 0.5, hw / 2 - 1, -hh / 2 + 5, hw / 2 - 1, -hh / 2 + 7, -hw / 2 + 1, -hh / 2 + 7]); ctx.fill();
  }
  ctx.globalAlpha = a0 * 0.6; ctx.fillStyle = pal.hi; rr(ctx, -hw / 2 + 1.6, -hh / 2 + 1.4, hw - 3.2, 1.8, 0.9); ctx.fill();
  ctx.globalAlpha = a0;
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  for (let i = 0; i < 3; i++) ctx.fillRect(-hw / 2 + 3, hh / 2 - 3.6 - i * 1.8, hw - 6, 0.8);
  if (kind === 'player' && lvl >= 3) {
    ctx.fillStyle = pal.glow; ctx.globalAlpha = a0 * (0.6 + 0.4 * Math.sin(o.time * 8));
    ctx.fillRect(-hw / 2 + 1.5, -4, 1.3, 9); ctx.fillRect(hw / 2 - 2.8, -4, 1.3, 9);
    ctx.globalAlpha = a0;
  }

  // barrel(s)
  const rec = (o.recoil || 0) * 3;
  let bl = sh.bl, bw = sh.bw, twin = false, brake = sh.brake;
  if (kind === 'player') {
    if (lvl >= 1) bl += 3;
    if (lvl === 2) twin = true;
    if (lvl >= 3) { bw = 5.4; brake = true; bl += 1; }
  }
  const barrel = (ox, w) => {
    ctx.fillStyle = pal.lo; ctx.fillRect(ox - w / 2, -bl + rec, w, bl - 1);
    ctx.fillStyle = 'rgba(255,255,255,0.28)'; ctx.fillRect(ox - w / 2 + 0.5, -bl + rec + 1, 0.9, bl - 4);
    ctx.fillStyle = pal.lo; ctx.fillRect(ox - w / 2 - 0.5, -bl + rec, w + 1, 2);
  };
  if (twin) { barrel(-2.3, 2.8); barrel(2.3, 2.8); } else barrel(0, bw);
  if (brake) { ctx.fillStyle = pal.lo; ctx.fillRect(-bw / 2 - 1.3, -bl + rec, bw + 2.6, 3.2); ctx.fillStyle = 'rgba(0,0,0,0.4)'; ctx.fillRect(-bw / 2 - 1.3, -bl + rec + 1.3, bw + 2.6, 0.6); }

  // turret
  const r = sh.tr;
  ctx.fillStyle = pal.lo; turretPath(ctx, sh, r + 1); ctx.fill();
  ctx.fillStyle = pal.tur; turretPath(ctx, sh, r); ctx.fill();
  ctx.globalAlpha = a0 * 0.55; ctx.fillStyle = pal.hi; circle(ctx, -r * 0.3, -r * 0.25 + 1, r * 0.45); ctx.fill();
  ctx.globalAlpha = a0;
  ctx.fillStyle = pal.lo; circle(ctx, r * 0.25, r * 0.35 + 1, Math.max(1.4, r * 0.26)); ctx.fill();

  if (o.frozen) {
    ctx.globalAlpha = a0 * 0.5; ctx.fillStyle = '#bfeaff'; rr(ctx, -15, -15, 30, 30, 5); ctx.fill();
    ctx.globalAlpha = a0 * 0.9; ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 0.8; ctx.beginPath();
    ctx.moveTo(-9, -6); ctx.lineTo(-4, -11); ctx.moveTo(6, 8); ctx.lineTo(11, 2); ctx.moveTo(-2, 9); ctx.lineTo(3, 4); ctx.stroke();
  }
  ctx.restore();
}

function drawShield(ctx, cx, cy, time) {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const r = 21 + Math.sin(time * 7) * 0.8;
  const gr = ctx.createRadialGradient(cx, cy, r * 0.5, cx, cy, r);
  gr.addColorStop(0, 'rgba(110,210,255,0)'); gr.addColorStop(0.75, 'rgba(110,210,255,0.14)'); gr.addColorStop(1, 'rgba(170,240,255,0.5)');
  ctx.fillStyle = gr; circle(ctx, cx, cy, r); ctx.fill();
  ctx.strokeStyle = 'rgba(200,248,255,0.85)'; ctx.lineWidth = 1.3;
  for (let k = 0; k < 3; k++) { const a = time * 2.6 + k * TAU / 3; ctx.beginPath(); ctx.arc(cx, cy, r - 1, a, a + 0.9); ctx.stroke(); }
  ctx.restore();
}

function drawSpawn(ctx, cx, cy, p, time, color) {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const r = 24 * (1 - p) + 7;
  ctx.globalAlpha = 0.9 - p * 0.4;
  ctx.strokeStyle = color; ctx.lineWidth = 1.8; circle(ctx, cx, cy, r); ctx.stroke();
  ctx.translate(cx, cy); ctx.rotate(time * 4 * (p + 0.4));
  ctx.lineWidth = 2;
  for (let k = 0; k < 4; k++) {
    ctx.rotate(Math.PI / 2);
    ctx.beginPath(); ctx.moveTo(r + 3, -4); ctx.lineTo(r + 7, 0); ctx.lineTo(r + 3, 4); ctx.stroke();
  }
  const gr = ctx.createRadialGradient(0, 0, 0, 0, 0, 16);
  gr.addColorStop(0, 'rgba(255,255,255,' + (0.5 * p) + ')'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = gr; circle(ctx, 0, 0, 16); ctx.fill();
  ctx.restore();
}

function drawStun(ctx, cx, cy, time) {
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  ctx.strokeStyle = '#9fe8ff'; ctx.lineWidth = 1.2;
  for (let k = 0; k < 3; k++) {
    const a = time * 5 + k * TAU / 3, x = cx + Math.cos(a) * 12, y = cy - 4 + Math.sin(a) * 5;
    ctx.beginPath(); ctx.moveTo(x - 2, y - 2); ctx.lineTo(x + 1, y); ctx.lineTo(x - 1, y + 1); ctx.lineTo(x + 2, y + 3); ctx.stroke();
  }
  ctx.restore();
}

// ---------------------------------------------------------------------------
// Beacon (the base you protect)
// ---------------------------------------------------------------------------
function octPts(r) { const p = []; for (let i = 0; i < 8; i++) { const a = i * TAU / 8 + TAU / 16; p.push(Math.cos(a) * r, Math.sin(a) * r); } return p; }
function drawBase(ctx, alive, time) {
  const cx = BASE.x + 16, cy = BASE.y + 16;
  ctx.save(); ctx.translate(cx, cy);
  if (alive) {
    ctx.fillStyle = 'rgba(0,0,0,0.35)'; poly(ctx, octPts(16).map((v, i) => v + (i & 1 ? 2.5 : 2))); ctx.fill();
    ctx.fillStyle = '#1b1d20'; poly(ctx, octPts(15.5)); ctx.fill();
    for (let i = 0; i < 16; i++) {
      const a0 = i * TAU / 16, a1 = a0 + TAU / 16;
      ctx.fillStyle = i & 1 ? '#1b1d20' : '#e8b923';
      ctx.beginPath(); ctx.arc(0, 0, 14.6, a0, a1); ctx.arc(0, 0, 11.4, a1, a0, true); ctx.closePath(); ctx.fill();
    }
    ctx.fillStyle = '#4a5058'; poly(ctx, octPts(11.2)); ctx.fill();
    ctx.strokeStyle = '#1d2024'; ctx.lineWidth = 0.8; poly(ctx, octPts(11.2)); ctx.stroke();
    ctx.fillStyle = '#5c636c'; poly(ctx, octPts(8.5)); ctx.fill();
    const pulse = 0.5 + 0.5 * Math.sin(time * 3.2);
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    const gr = ctx.createRadialGradient(0, 0, 0, 0, 0, 17);
    gr.addColorStop(0, 'rgba(255,120,70,' + (0.45 + pulse * 0.3) + ')'); gr.addColorStop(1, 'rgba(255,80,40,0)');
    ctx.fillStyle = gr; circle(ctx, 0, 0, 17); ctx.fill();
    ctx.restore();
    ctx.fillStyle = '#ff5733'; poly(ctx, [0, -8, 5.5, 0, 0, 8, -5.5, 0]); ctx.fill();
    ctx.fillStyle = '#ffb199'; poly(ctx, [0, -8, 5.5, 0, 0, 0]); ctx.fill();
    ctx.fillStyle = '#b8321b'; poly(ctx, [0, 8, -5.5, 0, 0, 0]); ctx.fill();
    ctx.fillStyle = '#fff'; circle(ctx, 0, 0, 1.4 + pulse * 0.6); ctx.fill();
    ctx.save(); ctx.rotate(time * 1.6); ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = 'rgba(255,200,160,0.35)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(0, 0, 13, 0, 0.8); ctx.stroke();
    ctx.restore();
  } else {
    ctx.fillStyle = 'rgba(10,8,6,0.75)'; poly(ctx, octPts(16)); ctx.fill();
    ctx.fillStyle = '#2b2622';
    poly(ctx, [-12, -6, -4, -12, -1, -4, -8, 2]); ctx.fill();
    poly(ctx, [4, -10, 13, -3, 7, 5, 1, -2]); ctx.fill();
    poly(ctx, [-6, 6, 2, 3, 9, 12, -4, 13]); ctx.fill();
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    const f = 0.5 + 0.5 * Math.sin(time * 9) * Math.sin(time * 5.3);
    const gr = ctx.createRadialGradient(0, 0, 0, 0, 0, 9);
    gr.addColorStop(0, 'rgba(255,110,40,' + (0.35 + f * 0.25) + ')'); gr.addColorStop(1, 'rgba(255,60,20,0)');
    ctx.fillStyle = gr; circle(ctx, 0, 0, 9); ctx.fill();
    ctx.restore();
  }
  ctx.restore();
}

// ---------------------------------------------------------------------------
// Supply crates
// ---------------------------------------------------------------------------
const PU_COLORS = { shield: '#2a9fc4', upgrade: '#e0531d', freeze: '#3a8fd6', fortify: '#6f7b87', nuke: '#cf2f24', life: '#d7a514' };
function drawPUIcon(ctx, type, s) {
  const c = PU_COLORS[type];
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  if (type === 'shield') {
    ctx.fillStyle = c;
    ctx.beginPath(); ctx.moveTo(0, -s * 0.46); ctx.lineTo(s * 0.38, -s * 0.3); ctx.lineTo(s * 0.34, s * 0.08);
    ctx.quadraticCurveTo(s * 0.26, s * 0.36, 0, s * 0.48); ctx.quadraticCurveTo(-s * 0.26, s * 0.36, -s * 0.34, s * 0.08);
    ctx.lineTo(-s * 0.38, -s * 0.3); ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.45)';
    ctx.beginPath(); ctx.moveTo(0, -s * 0.36); ctx.lineTo(s * 0.27, -s * 0.24); ctx.lineTo(s * 0.24, 0); ctx.lineTo(0, 0); ctx.closePath(); ctx.fill();
  } else if (type === 'upgrade') {
    ctx.strokeStyle = c; ctx.lineWidth = s * 0.15;
    for (const oy of [s * 0.1, -s * 0.2]) { ctx.beginPath(); ctx.moveTo(-s * 0.3, oy + s * 0.16); ctx.lineTo(0, oy - s * 0.14); ctx.lineTo(s * 0.3, oy + s * 0.16); ctx.stroke(); }
    ctx.fillStyle = c; ctx.fillRect(-s * 0.3, s * 0.32, s * 0.6, s * 0.1);
  } else if (type === 'freeze') {
    ctx.strokeStyle = c; ctx.lineWidth = s * 0.08;
    for (let k = 0; k < 3; k++) {
      const a = k * Math.PI / 3 + Math.PI / 2, cx = Math.cos(a), cy = Math.sin(a);
      ctx.beginPath(); ctx.moveTo(-cx * s * 0.42, -cy * s * 0.42); ctx.lineTo(cx * s * 0.42, cy * s * 0.42); ctx.stroke();
      for (const e of [-1, 1]) {
        const bx = cx * s * 0.27 * e, by = cy * s * 0.27 * e;
        const px = -cy * s * 0.12, py = cx * s * 0.12;
        ctx.beginPath(); ctx.moveTo(bx + px, by + py); ctx.lineTo(bx + cx * s * 0.1 * e, by + cy * s * 0.1 * e); ctx.lineTo(bx - px, by - py); ctx.stroke();
      }
    }
  } else if (type === 'fortify') {
    ctx.fillStyle = c;
    ctx.beginPath(); ctx.moveTo(-s * 0.42, s * 0.42); ctx.lineTo(-s * 0.42, -s * 0.3); ctx.lineTo(-s * 0.24, -s * 0.3); ctx.lineTo(-s * 0.24, -s * 0.12);
    ctx.lineTo(-s * 0.09, -s * 0.12); ctx.lineTo(-s * 0.09, -s * 0.3); ctx.lineTo(s * 0.09, -s * 0.3); ctx.lineTo(s * 0.09, -s * 0.12);
    ctx.lineTo(s * 0.24, -s * 0.12); ctx.lineTo(s * 0.24, -s * 0.3); ctx.lineTo(s * 0.42, -s * 0.3); ctx.lineTo(s * 0.42, s * 0.42); ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.5)';
    ctx.fillRect(-s * 0.36, -s * 0.02, s * 0.72, s * 0.05); ctx.fillRect(-s * 0.36, s * 0.18, s * 0.72, s * 0.05);
    ctx.fillStyle = '#2a2d31'; rr(ctx, -s * 0.1, s * 0.14, s * 0.2, s * 0.28, s * 0.08); ctx.fill();
  } else if (type === 'nuke') {
    ctx.strokeStyle = c; ctx.lineWidth = s * 0.09;
    circle(ctx, 0, 0, s * 0.3); ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, -s * 0.46); ctx.lineTo(0, -s * 0.16); ctx.moveTo(0, s * 0.16); ctx.lineTo(0, s * 0.46);
    ctx.moveTo(-s * 0.46, 0); ctx.lineTo(-s * 0.16, 0); ctx.moveTo(s * 0.16, 0); ctx.lineTo(s * 0.46, 0); ctx.stroke();
    ctx.fillStyle = c; circle(ctx, 0, 0, s * 0.08); ctx.fill();
  } else if (type === 'life') {
    ctx.fillStyle = '#2a271f'; ctx.fillRect(-s * 0.4, -s * 0.38, s * 0.22, s * 0.76); ctx.fillRect(s * 0.18, -s * 0.38, s * 0.22, s * 0.76);
    ctx.fillStyle = c; rr(ctx, -s * 0.26, -s * 0.3, s * 0.52, s * 0.66, s * 0.08); ctx.fill();
    ctx.fillStyle = '#8c690c'; ctx.fillRect(-s * 0.06, -s * 0.52, s * 0.12, s * 0.4);
    ctx.fillStyle = '#f2c540'; circle(ctx, 0, s * 0.06, s * 0.18); ctx.fill();
  }
}
function drawPU(ctx, pu, time) {
  if (pu.t < 3 && (Math.floor(time * 8) & 1)) return;
  const cx = pu.x + 16, cy = pu.y + 16 + Math.sin(time * 4) * 1.2;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const gr = ctx.createRadialGradient(cx, cy, 6, cx, cy, 22);
  gr.addColorStop(0, 'rgba(255,240,190,0.45)'); gr.addColorStop(1, 'rgba(255,220,150,0)');
  ctx.fillStyle = gr; circle(ctx, cx, cy, 22); ctx.fill();
  ctx.globalCompositeOperation = 'source-over';
  ctx.translate(cx, cy);
  ctx.fillStyle = 'rgba(0,0,0,0.35)'; rr(ctx, -11, -10, 25, 25, 4); ctx.fill();
  ctx.fillStyle = '#2a2a22'; rr(ctx, -12.5, -12.5, 25, 25, 4.5); ctx.fill();
  ctx.fillStyle = '#efe5c6'; rr(ctx, -11.3, -11.3, 22.6, 22.6, 3.5); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.7)'; ctx.fillRect(-10, -10.3, 20, 1.2);
  drawPUIcon(ctx, pu.type, 18);
  ctx.restore();
}

// ---------------------------------------------------------------------------
// Shells
// ---------------------------------------------------------------------------
function drawBullet(ctx, b) {
  const x = b.rx, y = b.ry, dx = DX[b.dir], dy = DY[b.dir];
  const mine = b.team === 'p';
  const core = mine ? '#fff8db' : '#ffe2d8', mid = mine ? '#ffc23d' : '#ff5a3a';
  ctx.strokeStyle = mid; ctx.lineCap = 'round';
  ctx.globalAlpha = 0.5; ctx.lineWidth = b.power ? 4.2 : 3;
  ctx.beginPath(); ctx.moveTo(x - dx * 13, y - dy * 13); ctx.lineTo(x, y); ctx.stroke();
  ctx.globalAlpha = 0.35; ctx.fillStyle = mid; circle(ctx, x, y, b.power ? 7 : 5.5); ctx.fill();
  ctx.globalAlpha = 1; ctx.fillStyle = core; circle(ctx, x, y, b.power ? 3 : 2.2); ctx.fill();
}

// ---------------------------------------------------------------------------
// Particles
// ---------------------------------------------------------------------------
const P_SPARK = 0, P_SMOKE = 1, P_FIRE = 2, P_DEBRIS = 3, P_RING = 4, P_FLASH = 5;
const DRAG = [0.9, 0.95, 0.9, 0.9, 1, 1];
class FX {
  constructor() { this.p = []; }
  add(type, x, y, vx, vy, life, size, color, spin = 0) {
    if (this.p.length > 900) return;
    this.p.push({ type, x, y, vx, vy, life, max: life, size, color, rot: Math.random() * TAU, spin });
  }
  update(dt) {
    const p = this.p, f = dt * 60;
    for (let i = p.length - 1; i >= 0; i--) {
      const q = p[i];
      q.life -= dt;
      if (q.life <= 0) { p[i] = p[p.length - 1]; p.pop(); continue; }
      q.x += q.vx * dt; q.y += q.vy * dt;
      const d = Math.pow(DRAG[q.type], f); q.vx *= d; q.vy *= d;
      q.rot += q.spin * dt;
      if (q.type === P_SMOKE) q.vy -= 4 * dt;
    }
  }
  draw(ctx) {
    const p = this.p;
    for (const q of p) {
      const t = q.life / q.max;
      if (q.type === P_SMOKE) {
        ctx.globalAlpha = 0.5 * t; ctx.fillStyle = q.color;
        circle(ctx, q.x, q.y, q.size * (1.8 - t)); ctx.fill();
      } else if (q.type === P_DEBRIS) {
        ctx.globalAlpha = Math.min(1, t * 2); ctx.fillStyle = q.color;
        ctx.save(); ctx.translate(q.x, q.y); ctx.rotate(q.rot); ctx.fillRect(-q.size / 2, -q.size / 2, q.size, q.size * 0.7); ctx.restore();
      }
    }
    ctx.globalCompositeOperation = 'lighter';
    for (const q of p) {
      const t = q.life / q.max;
      if (q.type === P_SPARK) {
        ctx.globalAlpha = t; ctx.strokeStyle = q.color; ctx.lineWidth = q.size; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(q.x, q.y); ctx.lineTo(q.x - q.vx * 0.035, q.y - q.vy * 0.035); ctx.stroke();
      } else if (q.type === P_FIRE) {
        ctx.globalAlpha = t * 0.9;
        ctx.fillStyle = t > 0.65 ? '#fff2b0' : t > 0.35 ? '#ffae3d' : '#e5481f';
        circle(ctx, q.x, q.y, q.size * (0.5 + t * 0.6)); ctx.fill();
      } else if (q.type === P_RING) {
        ctx.globalAlpha = t * 0.7; ctx.strokeStyle = q.color; ctx.lineWidth = 2.5 * t + 0.5;
        circle(ctx, q.x, q.y, q.size * (1 - t) + 3); ctx.stroke();
      } else if (q.type === P_FLASH) {
        const r = q.size * (0.6 + 0.4 * t);
        const gr = ctx.createRadialGradient(q.x, q.y, 0, q.x, q.y, r);
        gr.addColorStop(0, 'rgba(255,250,220,' + t + ')'); gr.addColorStop(0.4, 'rgba(255,190,90,' + (t * 0.6) + ')'); gr.addColorStop(1, 'rgba(255,120,40,0)');
        ctx.globalAlpha = 1; ctx.fillStyle = gr; circle(ctx, q.x, q.y, r); ctx.fill();
      }
    }
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
  }
  sparks(x, y, n, color, sp = 140, size = 1.2) {
    for (let i = 0; i < n; i++) { const a = Math.random() * TAU, v = sp * (0.4 + Math.random() * 0.8); this.add(P_SPARK, x, y, Math.cos(a) * v, Math.sin(a) * v, 0.15 + Math.random() * 0.25, size, color); }
  }
  burst(x, y, dir, n, color, sp = 120) {
    for (let i = 0; i < n; i++) {
      const a = Math.atan2(-DY[dir], -DX[dir]) + (Math.random() - 0.5) * 2.2, v = sp * (0.4 + Math.random() * 0.9);
      this.add(P_SPARK, x, y, Math.cos(a) * v, Math.sin(a) * v, 0.12 + Math.random() * 0.2, 1.1, color);
    }
  }
  explosion(x, y, s = 1, metal = '#555') {
    this.add(P_FLASH, x, y, 0, 0, 0.16, 30 * s, '#fff');
    this.add(P_RING, x, y, 0, 0, 0.38, 36 * s, 'rgba(255,220,170,1)');
    for (let i = 0; i < 16 * s; i++) { const a = Math.random() * TAU, v = rand(15, 95) * s; this.add(P_FIRE, x + rand(-4, 4), y + rand(-4, 4), Math.cos(a) * v, Math.sin(a) * v, rand(0.25, 0.6), rand(3.5, 7.5) * Math.sqrt(s), '#f80'); }
    for (let i = 0; i < 12 * s; i++) { const a = Math.random() * TAU, v = rand(8, 40) * s; this.add(P_SMOKE, x + rand(-6, 6), y + rand(-6, 6), Math.cos(a) * v, Math.sin(a) * v, rand(0.8, 1.7), rand(4, 8) * Math.sqrt(s), Math.random() < 0.5 ? '#2c2a27' : '#4a4642'); }
    this.sparks(x, y, 18 * s, '#ffd27a', 230 * s, 1.3);
    for (let i = 0; i < 9 * s; i++) { const a = Math.random() * TAU, v = rand(40, 150) * s; this.add(P_DEBRIS, x, y, Math.cos(a) * v, Math.sin(a) * v, rand(0.5, 0.95), rand(1.6, 3.2), Math.random() < 0.5 ? metal : '#2a2a2a', rand(-12, 12)); }
  }
}

// ---------------------------------------------------------------------------
// Frame
// ---------------------------------------------------------------------------
function renderGame(ctx, game, alpha, time, canvas) {
  const rs = Art.rs;
  let sx = 0, sy = 0;
  if (game.shake > 0 && settings.shake) { sx = (Math.random() - 0.5) * game.shake; sy = (Math.random() - 0.5) * game.shake; }
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#15160f'; ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.setTransform(rs, 0, 0, rs, sx * rs, sy * rs);
  Art.sync();
  Art.consume(game.decals);
  ctx.drawImage(Art.ground, 0, 0, W, H);
  ctx.drawImage(Art.decal, 0, 0, W, H);
  ctx.drawImage(Art.terr, 0, 0, W, H);
  Art.drawWater(ctx, time);
  drawBase(ctx, game.baseAlive, time);

  for (const t of game.tanks) {
    const cx = lerp(t.px, t.x, alpha) + 16, cy = lerp(t.py, t.y, alpha) + 16;
    const color = t.team === 'p' ? (t.pi ? '#5ff0d9' : '#ffd75a') : '#ff6a4a';
    if (t.spawnT > 0) {
      const p = 1 - t.spawnT / t.spawnMax;
      drawSpawn(ctx, cx, cy, p, time, color);
      if (p > 0.5 && (Math.floor(time * 30) & 1)) drawTank(ctx, tankLook(t, cx, cy, time, (p - 0.5) * 1.4));
      continue;
    }
    drawTank(ctx, tankLook(t, cx, cy, time));
    if (t.shieldT > 0 && (t.shieldT > 2 || (Math.floor(time * 10) & 1))) drawShield(ctx, cx, cy, time);
    if (t.stunT > 0) drawStun(ctx, cx, cy, time);
  }

  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  for (const b of game.bullets) { b.rx = lerp(b.px, b.x, alpha); b.ry = lerp(b.py, b.y, alpha); drawBullet(ctx, b); }
  ctx.restore();

  ctx.drawImage(Art.bush, 0, 0, W, H);
  if (game.pu) drawPU(ctx, game.pu, time);
  game.fx.draw(ctx);

  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  for (const f of game.texts) {
    const t = f.life / f.max;
    ctx.globalAlpha = Math.min(1, t * 2.5);
    ctx.font = '700 ' + (f.size || 9) + 'px "Saira Semi Condensed", "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.lineWidth = 2.5; ctx.strokeStyle = 'rgba(0,0,0,0.65)'; ctx.lineJoin = 'round';
    ctx.strokeText(f.text, f.x, f.y); ctx.fillStyle = f.color; ctx.fillText(f.text, f.x, f.y);
  }
  ctx.globalAlpha = 1;

  if (game.freezeT > 0) {
    const a = Math.min(1, game.freezeT) * 0.18;
    const vg = ctx.createRadialGradient(W / 2, H / 2, H * 0.3, W / 2, H / 2, H * 0.8);
    vg.addColorStop(0, 'rgba(150,220,255,0)'); vg.addColorStop(1, 'rgba(150,220,255,' + a * 2 + ')');
    ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H);
  }
}
function tankLook(t, cx, cy, time, alpha) {
  return { kind: t.kind, cx, cy, dir: t.dir, tread: t.tread, recoil: t.recoil, lvl: t.ps ? t.ps.lvl : 0, hp: t.hp, pi: t.pi,
    carrier: t.carrier, flash: t.hitFlash, frozen: t.team === 'e' && t.frozen, alpha, time };
}
