'use strict';
// ---------------------------------------------------------------------------
// Rendering: cached arena layers, vector sprites and particles
// ---------------------------------------------------------------------------
const ARENA_M = 10;   // dark margin around the maze (logical px)
function mkCanvas(w, h) { const c = document.createElement('canvas'); c.width = Math.max(1, w); c.height = Math.max(1, h); return c; }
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

const Art = {
  rs: 2, arena: null, floor: null, walls: null, decal: null, dx: null, builtRs: 0,
  lw: 0, lh: 0,
  setScale(rs) { if (rs !== this.rs) { this.rs = rs; this.arena = null; } },
  sync(A) {
    if (A === this.arena && this.builtRs === this.rs) return;
    const keepDecal = A === this.arena && this.decal;
    const old = this.decal;
    this.arena = A; this.builtRs = this.rs;
    const rs = this.rs, M = ARENA_M, LW = A.W + M * 2, LH = A.H + M * 2;
    this.lw = LW; this.lh = LH;
    const W = Math.round(LW * rs), H = Math.round(LH * rs);
    this.floor = mkCanvas(W, H); this.walls = mkCanvas(W, H); this.decal = mkCanvas(W, H);
    const f = this.floor.getContext('2d'), w = this.walls.getContext('2d');
    this.dx = this.decal.getContext('2d');
    for (const c of [f, w, this.dx]) c.setTransform(rs, 0, 0, rs, M * rs, M * rs);
    if (keepDecal && old) { this.dx.save(); this.dx.setTransform(1, 0, 0, 1, 0, 0); this.dx.drawImage(old, 0, 0, W, H); this.dx.restore(); }
    this.buildFloor(f, A);
    this.buildWalls(w, A);
  },
  buildFloor(x, A) {
    const th = A.theme, M = ARENA_M, s = A.seed;
    x.fillStyle = '#23251b'; x.fillRect(-M, -M, A.W + M * 2, A.H + M * 2);
    x.fillStyle = th.floor[0]; x.fillRect(0, 0, A.W, A.H);
    // tiles
    const T = CS / 2;
    for (let ty = 0; ty < A.H; ty += T) for (let tx = 0; tx < A.W; tx += T) {
      const h = hash2(tx, ty, s);
      x.globalAlpha = 0.55; x.fillStyle = th.floor[1 + ((h * 2) | 0)];
      x.fillRect(tx, ty, T, T);
    }
    x.globalAlpha = 1;
    x.strokeStyle = th.line; x.lineWidth = 0.7; x.beginPath();
    for (let tx = T; tx < A.W; tx += T) { x.moveTo(tx, 0); x.lineTo(tx, A.H); }
    for (let ty = T; ty < A.H; ty += T) { x.moveTo(0, ty); x.lineTo(A.W, ty); }
    x.stroke();
    // stains and specks
    const rng = mulberry32(s ^ 0x9e3779b9);
    for (let i = 0; i < (A.W * A.H) / 9000; i++) {
      const cx = rng() * A.W, cy = rng() * A.H, r = 10 + rng() * 34;
      const g = x.createRadialGradient(cx, cy, 0, cx, cy, r);
      g.addColorStop(0, th.speck); g.addColorStop(1, 'rgba(0,0,0,0)');
      x.fillStyle = g; x.fillRect(cx - r, cy - r, r * 2, r * 2);
    }
    x.fillStyle = th.speck;
    for (let i = 0; i < (A.W * A.H) / 260; i++) x.fillRect(rng() * A.W, rng() * A.H, 0.9 + rng(), 0.9 + rng());
    // a few hairline cracks
    x.strokeStyle = th.line; x.lineWidth = 0.6;
    for (let i = 0; i < (A.W * A.H) / 40000; i++) {
      let px = rng() * A.W, py = rng() * A.H;
      x.beginPath(); x.moveTo(px, py);
      for (let k = 0; k < 4; k++) { px += (rng() - 0.5) * 16; py += (rng() - 0.5) * 16; x.lineTo(px, py); }
      x.stroke();
    }
    // wall shadows
    x.fillStyle = th.shadow;
    for (const w of A.walls) { rr(x, w.x0 + 2.5, w.y0 + 3.5, w.x1 - w.x0, w.y1 - w.y0, 3); x.fill(); }
  },
  buildWalls(x, A) {
    const th = A.theme;
    x.fillStyle = th.wall;
    for (const w of A.walls) { rr(x, w.x0, w.y0, w.x1 - w.x0, w.y1 - w.y0, 2); x.fill(); }
    x.fillStyle = th.top;
    for (const w of A.walls) { rr(x, w.x0 + 0.9, w.y0 + 0.7, w.x1 - w.x0 - 1.8, w.y1 - w.y0 - 2.2, 1.5); x.fill(); }
    x.fillStyle = th.edge;
    for (const w of A.walls) x.fillRect(w.x0 + 1.4, w.y0 + 1, w.x1 - w.x0 - 2.8, 0.8);
    x.fillStyle = 'rgba(0,0,0,0.25)';
    for (const w of A.walls) {
      if (w.vert) for (let y = w.y0 + CS / 2; y < w.y1 - 4; y += CS / 2) x.fillRect(w.x0 + 1.5, y, w.x1 - w.x0 - 3, 0.7);
      else for (let xx = w.x0 + CS / 2; xx < w.x1 - 4; xx += CS / 2) x.fillRect(xx, w.y0 + 1.5, 0.7, w.y1 - w.y0 - 3);
    }
  },
  consume(decals) {
    if (!decals.length || !this.dx) { decals.length = 0; return; }
    const x = this.dx, A = this.arena;
    for (const d of decals) {
      if (d.clear) { x.save(); x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, this.decal.width, this.decal.height); x.restore(); continue; }
      const g = x.createRadialGradient(d.x, d.y, 0, d.x, d.y, d.r * 1.6);
      g.addColorStop(0, 'rgba(20,16,10,0.55)'); g.addColorStop(0.55, 'rgba(30,24,14,0.3)'); g.addColorStop(1, 'rgba(30,24,14,0)');
      x.fillStyle = g; x.fillRect(d.x - d.r * 1.6, d.y - d.r * 1.6, d.r * 3.2, d.r * 3.2);
      x.fillStyle = 'rgba(20,16,10,0.35)';
      for (let k = 0; k < 7; k++) { const a = Math.random() * TAU, r = d.r * rand(0.6, 1.3); circle(x, d.x + Math.cos(a) * r, d.y + Math.sin(a) * r, rand(0.8, 2)); x.fill(); }
    }
    decals.length = 0;
    void A;
  },
};

// ---------------------------------------------------------------------------
// Tanks
// ---------------------------------------------------------------------------
const PAL_WHITE = { hull: '#ffffff', hi: '#ffffff', lo: '#c8c8c8', tur: '#ffffff', trk: '#777', link: '#aaa', glow: '#fff' };
const PAL_WRECK = { hull: '#3b3833', hi: '#5a554d', lo: '#1e1c19', tur: '#45413b', trk: '#191816', link: '#2c2a26', glow: '#000' };
const TANK_SCALE = 0.82;

// o: { pal, x, y, a, tread, recoil, weapon, kind, hp, maxHp, flash, alpha, time, charge }
function drawTank(ctx, o) {
  const pal = o.flash > 0 ? PAL_WHITE : o.pal;
  ctx.save();
  ctx.translate(o.x, o.y);
  if (o.alpha != null) ctx.globalAlpha *= o.alpha;
  const a0 = ctx.globalAlpha;
  // drop shadow
  ctx.save(); ctx.translate(2.2, 3.2); ctx.rotate(o.a + Math.PI / 2); ctx.scale(TANK_SCALE, TANK_SCALE);
  ctx.globalAlpha = a0 * 0.24; ctx.fillStyle = '#000'; rr(ctx, -14.5, -15.5, 29, 31, 6); ctx.fill();
  ctx.restore(); ctx.globalAlpha = a0;
  ctx.rotate(o.a + Math.PI / 2); ctx.scale(TANK_SCALE, TANK_SCALE);
  const kind = o.kind || 'std';
  // tracks
  const tx = 10.5, tw = 7.2;
  const ph = (((-o.tread || 0) % 4) + 4) % 4;
  for (const s of [-1, 1]) {
    const x0 = s * tx - tw / 2;
    ctx.fillStyle = pal.trk; rr(ctx, x0, -15, tw, 30, 2.2); ctx.fill();
    ctx.fillStyle = pal.link;
    for (let yy = -14.5 + ph; yy < 14; yy += 4) ctx.fillRect(x0 + 0.7, yy, tw - 1.4, 1.4);
  }
  // hull
  const hw = kind === 'hunter' ? 15 : 17, hh = kind === 'rookie' ? 22 : 24;
  ctx.fillStyle = pal.lo; rr(ctx, -hw / 2, -hh / 2, hw, hh, 3); ctx.fill();
  ctx.fillStyle = pal.hull; rr(ctx, -hw / 2 + 1, -hh / 2 + 0.8, hw - 2, hh - 2.6, 2.4); ctx.fill();
  if (kind === 'hunter') { ctx.fillStyle = pal.lo; poly(ctx, [-hw / 2 + 1, -hh / 2 + 5, 0, -hh / 2 + 0.5, hw / 2 - 1, -hh / 2 + 5, hw / 2 - 1, -hh / 2 + 7, -hw / 2 + 1, -hh / 2 + 7]); ctx.fill(); }
  ctx.globalAlpha = a0 * 0.6; ctx.fillStyle = pal.hi; rr(ctx, -hw / 2 + 1.6, -hh / 2 + 1.4, hw - 3.2, 1.8, 0.9); ctx.fill();
  ctx.globalAlpha = a0;
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  for (let i = 0; i < 3; i++) ctx.fillRect(-hw / 2 + 3, hh / 2 - 3.6 - i * 1.8, hw - 6, 0.8);
  if (kind === 'warden') {
    const armored = (o.hp || 1) > 1;
    ctx.fillStyle = armored ? pal.hi : pal.lo;
    for (const s of [-1, 1]) { rr(ctx, s * tx - tw / 2 - 0.6, -11, tw + 1.2, 22, 1.5); ctx.fill(); }
    if (armored) { ctx.fillStyle = pal.lo; for (const s of [-1, 1]) for (let k = -7; k <= 7; k += 7) ctx.fillRect(s * tx - 1.2, k, 2.4, 1.2); }
  }
  if (o.weapon === 'mine') {
    ctx.fillStyle = '#2a2a24'; ctx.fillRect(-6.5, 9.5, 13, 4);
    ctx.fillStyle = '#c7352a'; circle(ctx, -3, 11.5, 1.4); ctx.fill(); circle(ctx, 3, 11.5, 1.4); ctx.fill();
  }

  // barrel by weapon
  const rec = (o.recoil || 0) * 3;
  const w = o.weapon;
  const plain = (bl, bw) => {
    ctx.fillStyle = pal.lo; ctx.fillRect(-bw / 2, -bl + rec, bw, bl - 1);
    ctx.fillStyle = 'rgba(255,255,255,0.28)'; ctx.fillRect(-bw / 2 + 0.5, -bl + rec + 1, 0.9, bl - 4);
    ctx.fillStyle = pal.lo; ctx.fillRect(-bw / 2 - 0.5, -bl + rec, bw + 1, 2);
  };
  if (w === 'scatter') {
    ctx.fillStyle = pal.lo; poly(ctx, [-2.4, -2, 2.4, -2, 5.2, -15 + rec, -5.2, -15 + rec]); ctx.fill();
    ctx.fillStyle = '#1b1a16'; ctx.fillRect(-4.2, -15 + rec, 8.4, 1.6);
  } else if (w === 'gatling' || (o.gat)) {
    ctx.fillStyle = pal.lo;
    for (const ox of [-2.6, 0, 2.6]) ctx.fillRect(ox - 0.9, -17 + rec, 1.8, 15);
    ctx.fillRect(-4, -9 + rec, 8, 2.2);
  } else if (w === 'rail' || o.charge > 0) {
    ctx.fillStyle = pal.lo; ctx.fillRect(-1.6, -21 + rec, 3.2, 20);
    const glow = o.charge > 0 ? 0.6 + 0.4 * Math.sin(o.time * 40) : 0.55;
    ctx.globalAlpha = a0 * glow; ctx.fillStyle = '#9ff3ff';
    ctx.fillRect(-2.8, -16 + rec, 5.6, 1.6); ctx.fillRect(-2.8, -11 + rec, 5.6, 1.6);
    ctx.globalAlpha = a0;
  } else if (w === 'seeker') {
    ctx.fillStyle = pal.lo; rr(ctx, -4.6, -15 + rec, 9.2, 12, 1.5); ctx.fill();
    ctx.fillStyle = '#d8d4c8'; ctx.fillRect(-3.2, -14 + rec, 2.4, 6); ctx.fillRect(0.8, -14 + rec, 2.4, 6);
    ctx.fillStyle = '#d23c2c'; ctx.fillRect(-3.2, -14.8 + rec, 2.4, 1.6); ctx.fillRect(0.8, -14.8 + rec, 2.4, 1.6);
  } else if (w === 'cluster') {
    plain(14, 6.6);
    ctx.fillStyle = '#d23c2c'; ctx.fillRect(-3.8, -8 + rec, 7.6, 1.4);
  } else plain(kind === 'rookie' ? 13 : 15, 4);

  // turret
  const r = kind === 'warden' ? 7.4 : kind === 'rookie' ? 6 : 6.6;
  ctx.fillStyle = pal.lo;
  if (kind === 'rookie' || kind === 'warden') { rr(ctx, -r - 1, -r, (r + 1) * 2, (r + 1) * 2, r * 0.45); ctx.fill(); ctx.fillStyle = pal.tur; rr(ctx, -r, -r + 1, r * 2, r * 2, r * 0.45); ctx.fill(); }
  else if (kind === 'ranger') {
    const hex = (rad) => { const p = []; for (let i = 0; i < 6; i++) { const aa = i * TAU / 6 + Math.PI / 6; p.push(Math.cos(aa) * rad, Math.sin(aa) * rad * 1.1 + 1); } poly(ctx, p); };
    hex(r + 1); ctx.fill(); ctx.fillStyle = pal.tur; hex(r); ctx.fill();
  } else { circle(ctx, 0, 1, r + 1); ctx.fill(); ctx.fillStyle = pal.tur; circle(ctx, 0, 1, r); ctx.fill(); }
  ctx.globalAlpha = a0 * 0.55; ctx.fillStyle = pal.hi; circle(ctx, -r * 0.3, -r * 0.25 + 1, r * 0.45); ctx.fill();
  ctx.globalAlpha = a0;
  ctx.fillStyle = pal.lo; circle(ctx, r * 0.25, r * 0.35 + 1, Math.max(1.4, r * 0.26)); ctx.fill();
  ctx.restore();
}

function drawShield(ctx, cx, cy, time, fade) {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const r = SHIELD_R + Math.sin(time * 7) * 0.7;
  ctx.globalAlpha = fade;
  const gr = ctx.createRadialGradient(cx, cy, r * 0.5, cx, cy, r);
  gr.addColorStop(0, 'rgba(110,210,255,0)'); gr.addColorStop(0.75, 'rgba(110,210,255,0.16)'); gr.addColorStop(1, 'rgba(170,240,255,0.6)');
  ctx.fillStyle = gr; circle(ctx, cx, cy, r); ctx.fill();
  ctx.strokeStyle = 'rgba(200,248,255,0.85)'; ctx.lineWidth = 1.2;
  for (let k = 0; k < 3; k++) { const a = time * 2.6 + k * TAU / 3; ctx.beginPath(); ctx.arc(cx, cy, r - 1, a, a + 0.9); ctx.stroke(); }
  ctx.restore();
}

function drawSpawn(ctx, cx, cy, p, time, color) {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const r = 22 * (1 - p) + 7;
  ctx.globalAlpha = 0.9 - p * 0.4;
  ctx.strokeStyle = color; ctx.lineWidth = 1.8; circle(ctx, cx, cy, r); ctx.stroke();
  ctx.translate(cx, cy); ctx.rotate(time * 4 * (p + 0.4));
  ctx.lineWidth = 2;
  for (let k = 0; k < 4; k++) {
    ctx.rotate(Math.PI / 2);
    ctx.beginPath(); ctx.moveTo(r + 3, -4); ctx.lineTo(r + 7, 0); ctx.lineTo(r + 3, 4); ctx.stroke();
  }
  ctx.restore();
}

// ---------------------------------------------------------------------------
// Weapons and crates
// ---------------------------------------------------------------------------
const W_COLORS = { scatter: '#d9772b', gatling: '#a0692a', rail: '#1f9fc4', seeker: '#c7352a', cluster: '#b8452c', mine: '#4f5b2e', shield: '#2b8fd8' };
function drawWIcon(ctx, type, s) {
  const c = W_COLORS[type] || '#333';
  ctx.save();
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  if (type === 'scatter') {
    ctx.fillStyle = c;
    for (let k = -2; k <= 2; k++) { const a = -Math.PI / 2 + k * 0.32; circle(ctx, Math.cos(a) * s * 0.34, Math.sin(a) * s * 0.34 + s * 0.2, s * 0.075); ctx.fill(); }
    ctx.fillStyle = '#2a2a24'; poly(ctx, [-s * 0.1, s * 0.42, s * 0.1, s * 0.42, s * 0.16, s * 0.12, -s * 0.16, s * 0.12]); ctx.fill();
  } else if (type === 'gatling') {
    ctx.fillStyle = c;
    for (const ox of [-0.2, 0, 0.2]) ctx.fillRect(ox * s - s * 0.06, -s * 0.42, s * 0.12, s * 0.62);
    ctx.fillStyle = '#2a2a24'; rr(ctx, -s * 0.3, s * 0.12, s * 0.6, s * 0.28, s * 0.06); ctx.fill();
  } else if (type === 'rail') {
    ctx.strokeStyle = c; ctx.lineWidth = s * 0.11;
    ctx.beginPath(); ctx.moveTo(-s * 0.4, s * 0.38); ctx.lineTo(s * 0.05, -s * 0.38); ctx.lineTo(s * 0.4, s * 0.12); ctx.stroke();
    ctx.fillStyle = c; circle(ctx, -s * 0.4, s * 0.38, s * 0.1); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.7)'; ctx.lineWidth = s * 0.04;
    ctx.beginPath(); ctx.moveTo(-s * 0.4, s * 0.38); ctx.lineTo(s * 0.05, -s * 0.38); ctx.lineTo(s * 0.4, s * 0.12); ctx.stroke();
  } else if (type === 'seeker') {
    ctx.rotate(Math.PI / 4);
    ctx.fillStyle = '#d8d4c8'; rr(ctx, -s * 0.1, -s * 0.36, s * 0.2, s * 0.62, s * 0.06); ctx.fill();
    ctx.fillStyle = c; poly(ctx, [-s * 0.1, -s * 0.36, 0, -s * 0.52, s * 0.1, -s * 0.36]); ctx.fill();
    ctx.fillStyle = '#2a2a24'; poly(ctx, [-s * 0.1, s * 0.1, -s * 0.24, s * 0.3, -s * 0.1, s * 0.26]); ctx.fill(); poly(ctx, [s * 0.1, s * 0.1, s * 0.24, s * 0.3, s * 0.1, s * 0.26]); ctx.fill();
    ctx.fillStyle = '#ffb347'; poly(ctx, [-s * 0.07, s * 0.27, 0, s * 0.46, s * 0.07, s * 0.27]); ctx.fill();
  } else if (type === 'cluster') {
    ctx.fillStyle = c; circle(ctx, 0, 0, s * 0.2); ctx.fill();
    for (let k = 0; k < 6; k++) { const a = k * TAU / 6; circle(ctx, Math.cos(a) * s * 0.36, Math.sin(a) * s * 0.36, s * 0.07); ctx.fill(); }
  } else if (type === 'mine') {
    ctx.fillStyle = c;
    for (let k = 0; k < 8; k++) { const a = k * TAU / 8; ctx.save(); ctx.rotate(a); ctx.fillRect(-s * 0.04, -s * 0.42, s * 0.08, s * 0.14); ctx.restore(); }
    circle(ctx, 0, 0, s * 0.3); ctx.fill();
    ctx.fillStyle = '#e03a2a'; circle(ctx, 0, 0, s * 0.09); ctx.fill();
  } else if (type === 'shield') {
    ctx.fillStyle = c;
    ctx.beginPath(); ctx.moveTo(0, -s * 0.46); ctx.lineTo(s * 0.38, -s * 0.3); ctx.lineTo(s * 0.34, s * 0.08);
    ctx.quadraticCurveTo(s * 0.26, s * 0.36, 0, s * 0.48); ctx.quadraticCurveTo(-s * 0.26, s * 0.36, -s * 0.34, s * 0.08);
    ctx.lineTo(-s * 0.38, -s * 0.3); ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.45)';
    ctx.beginPath(); ctx.moveTo(0, -s * 0.36); ctx.lineTo(s * 0.27, -s * 0.24); ctx.lineTo(s * 0.24, 0); ctx.lineTo(0, 0); ctx.closePath(); ctx.fill();
  }
  ctx.restore();
}
function drawCrate(ctx, c, time) {
  if (c.t > 25 && (Math.floor(time * 8) & 1)) return;
  const pop = c.t < 0.35 ? Math.sin((c.t / 0.35) * Math.PI * 0.5) * 1.15 : 1;
  const cx = c.x, cy = c.y + Math.sin(time * 4 + c.x) * 1;
  ctx.save();
  ctx.translate(cx, cy); ctx.scale(pop, pop);
  ctx.globalCompositeOperation = 'lighter';
  const gr = ctx.createRadialGradient(0, 0, 5, 0, 0, 20);
  gr.addColorStop(0, 'rgba(255,240,190,0.35)'); gr.addColorStop(1, 'rgba(255,220,150,0)');
  ctx.fillStyle = gr; circle(ctx, 0, 0, 20); ctx.fill();
  ctx.globalCompositeOperation = 'source-over';
  ctx.fillStyle = 'rgba(0,0,0,0.28)'; rr(ctx, -9, -8, 21, 21, 4); ctx.fill();
  ctx.fillStyle = '#2a2a22'; rr(ctx, -11, -11, 22, 22, 4); ctx.fill();
  ctx.fillStyle = '#efe5c6'; rr(ctx, -9.8, -9.8, 19.6, 19.6, 3.2); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.7)'; ctx.fillRect(-8.6, -9, 17.2, 1.1);
  drawWIcon(ctx, c.type, 15);
  ctx.restore();
}

function drawBullet(ctx, b, x, y) {
  const fade = b.life < 0.6 ? (Math.floor(b.life * 12) & 1 ? 0.35 : 1) : 1;
  // trail along the recorded path (includes bounce points)
  const tr = b.trail, glow = b.pal.glow;
  let len = b.kind === 'shell' ? 22 : b.kind === 'cluster' ? 18 : 12;
  ctx.save();
  ctx.globalCompositeOperation = 'source-over';
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.strokeStyle = glow; ctx.globalAlpha = 0.55 * fade; ctx.lineWidth = b.r * 1.3;
  ctx.beginPath(); ctx.moveTo(x, y);
  let px = x, py = y;
  for (let i = tr.length - 2; i >= 0 && len > 0; i -= 2) {
    const qx = tr[i], qy = tr[i + 1], d = Math.hypot(qx - px, qy - py);
    if (d < 1e-3) continue;
    if (d > len) { ctx.lineTo(px + (qx - px) * len / d, py + (qy - py) * len / d); len = 0; break; }
    ctx.lineTo(qx, qy); len -= d; px = qx; py = qy;
  }
  ctx.stroke();
  ctx.globalAlpha = fade;
  if (b.kind === 'cluster') {
    ctx.fillStyle = '#2a2522'; circle(ctx, x, y, b.r); ctx.fill();
    ctx.fillStyle = Math.floor(b.age * 10) & 1 ? '#ff4a32' : '#7a1d14'; circle(ctx, x, y, 1.8); ctx.fill();
  } else {
    ctx.fillStyle = b.kind === 'shell' ? '#24231f' : '#3a352c'; circle(ctx, x, y, b.r); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.55)'; circle(ctx, x - b.r * 0.32, y - b.r * 0.32, b.r * 0.38); ctx.fill();
  }
  ctx.restore();
}
function drawMissile(ctx, m, x, y, a, time) {
  ctx.save();
  ctx.translate(x, y); ctx.rotate(a);
  ctx.fillStyle = 'rgba(0,0,0,0.25)'; rr(ctx, -5, -1, 12, 5, 2); ctx.fill();
  ctx.globalCompositeOperation = 'lighter';
  const fl = 4 + Math.random() * 3;
  ctx.fillStyle = 'rgba(255,170,60,0.9)'; poly(ctx, [-6, -1.6, -6 - fl, 0, -6, 1.6]); ctx.fill();
  ctx.globalCompositeOperation = 'source-over';
  ctx.fillStyle = '#e6e1d3'; rr(ctx, -6, -2, 11, 4, 1.6); ctx.fill();
  ctx.fillStyle = '#d23c2c'; poly(ctx, [5, -2, 8, 0, 5, 2]); ctx.fill();
  ctx.fillStyle = m.pal.hull; ctx.fillRect(-2, -2, 2, 4);
  ctx.fillStyle = '#3a3833'; poly(ctx, [-6, -2, -4, -2, -6.5, -4.2]); ctx.fill(); poly(ctx, [-6, 2, -4, 2, -6.5, 4.2]); ctx.fill();
  ctx.restore();
}
function drawMine(ctx, m, time) {
  const armed = m.armT <= 0;
  const blink = (Math.floor(m.t * 3) & 1) === 0;
  ctx.save();
  ctx.globalAlpha = armed ? 0.2 + (blink ? 0.12 : 0) : 1;
  ctx.translate(m.x, m.y);
  ctx.fillStyle = '#2f3328';
  for (let k = 0; k < 8; k++) { ctx.save(); ctx.rotate(k * TAU / 8); ctx.fillRect(-0.7, -7.6, 1.4, 2.4); ctx.restore(); }
  circle(ctx, 0, 0, 5.8); ctx.fill();
  ctx.strokeStyle = m.pal.hull; ctx.lineWidth = 1.2; circle(ctx, 0, 0, 4.2); ctx.stroke();
  ctx.fillStyle = armed ? (blink ? '#ff4a32' : '#6b1a12') : '#ffd23f';
  circle(ctx, 0, 0, 1.6); ctx.fill();
  ctx.restore();
}
function drawPolyline(ctx, pts) { ctx.beginPath(); ctx.moveTo(pts[0], pts[1]); for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]); }
function drawBeam(ctx, b) {
  const t = b.life / b.max;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.strokeStyle = b.pal.glow; ctx.globalAlpha = 0.45 * t; ctx.lineWidth = 9 * t + 2; drawPolyline(ctx, b.pts); ctx.stroke();
  ctx.strokeStyle = '#bff6ff'; ctx.globalAlpha = 0.8 * t; ctx.lineWidth = 3.5 * t + 1; drawPolyline(ctx, b.pts); ctx.stroke();
  ctx.strokeStyle = '#ffffff'; ctx.globalAlpha = t; ctx.lineWidth = 1.2; drawPolyline(ctx, b.pts); ctx.stroke();
  ctx.restore();
}
function drawSight(ctx, pts, pal, time) {
  ctx.save();
  ctx.strokeStyle = pal.glow; ctx.lineWidth = 1;
  ctx.globalAlpha = 0.55 + 0.3 * Math.sin(time * 30);
  ctx.setLineDash([5, 4]); ctx.lineDashOffset = -time * 40;
  drawPolyline(ctx, pts); ctx.stroke();
  ctx.restore();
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
        ctx.globalAlpha = 0.45 * t; ctx.fillStyle = q.color;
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
function tankLook(t, alpha, time) {
  return { pal: t.pal, x: lerp(t.px, t.x, alpha), y: lerp(t.py, t.y, alpha), a: t.pa + angDiff(t.a, t.pa) * alpha, tread: t.tread, recoil: t.recoil,
    weapon: t.weapon, kind: t.kind, hp: t.hp, maxHp: t.maxHp, flash: t.hitFlash, time, charge: t.chargeT, gat: t.gatT > 0 };
}
function renderGame(ctx, g, alpha, time, canvas) {
  const rs = Art.rs, A = g.arena, M = ARENA_M;
  let sx = 0, sy = 0;
  if (g.shake > 0 && settings.shake) { sx = (Math.random() - 0.5) * g.shake; sy = (Math.random() - 0.5) * g.shake; }
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#15160f'; ctx.fillRect(0, 0, canvas.width, canvas.height);
  Art.sync(A);
  Art.consume(g.decals);
  ctx.setTransform(rs, 0, 0, rs, sx * rs, sy * rs);
  ctx.drawImage(Art.floor, 0, 0, Art.lw, Art.lh);
  ctx.drawImage(Art.decal, 0, 0, Art.lw, Art.lh);
  ctx.translate(M, M);

  for (const c of g.crates) drawCrate(ctx, c, time);
  for (const m of g.mines) drawMine(ctx, m, time);
  for (const w of g.wrecks) drawTank(ctx, { pal: PAL_WRECK, x: w.x, y: w.y, a: w.a, kind: w.kind, tread: 0, recoil: 0, time });

  for (const t of g.tanks) {
    if (!t.alive) continue;
    const o = tankLook(t, alpha, time);
    if (t.spawnT > 0 && g.state !== 'intro') {
      const p = 1 - t.spawnT / t.spawnMax;
      drawSpawn(ctx, o.x, o.y, p, time, t.pal.glow);
      if (p > 0.45) { o.alpha = (p - 0.45) * 1.8; drawTank(ctx, o); }
      continue;
    }
    drawTank(ctx, o);
    if (t.shieldT > 0) drawShield(ctx, o.x, o.y, time, t.shieldT > 1.5 || (Math.floor(time * 10) & 1) ? 1 : 0.35);
  }
  for (const t of g.tanks) if (t.alive && t.sight) drawSight(ctx, t.sight, t.pal, time);

  for (const b of g.bullets) drawBullet(ctx, b, lerp(b.px, b.x, alpha), lerp(b.py, b.y, alpha));
  for (const m of g.missiles) drawMissile(ctx, m, lerp(m.px, m.x, alpha), lerp(m.py, m.y, alpha), m.pa + angDiff(m.a, m.pa) * alpha, time);

  ctx.translate(-M, -M);
  ctx.drawImage(Art.walls, 0, 0, Art.lw, Art.lh);
  ctx.translate(M, M);
  for (const b of g.beams) drawBeam(ctx, b);
  g.fx.draw(ctx);

  // name tags at the start of a round so everyone can find their tank
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const tagT = g.state === 'intro' ? 1 : clamp(2.2 - (g.time - (g.playStart || 0)), 0, 1);
  if (tagT > 0 && g.mode !== 'demo') {
    for (const t of g.tanks) {
      if (!t.alive || !t.human) continue;
      const x = lerp(t.px, t.x, alpha), y = lerp(t.py, t.y, alpha) - 25 - Math.sin(time * 6) * 1.5;
      ctx.globalAlpha = tagT;
      ctx.font = '800 10px "Saira SC", "PingFang SC", "Microsoft YaHei", sans-serif';
      const w = ctx.measureText(t.label).width + 10;
      ctx.fillStyle = t.pal.hull; rr(ctx, x - w / 2, y - 7, w, 14, 3); ctx.fill();
      poly(ctx, [x - 4, y + 6.5, x + 4, y + 6.5, x, y + 11]); ctx.fill();
      ctx.fillStyle = '#15160f'; ctx.fillText(t.label, x, y + 0.5);
    }
    ctx.globalAlpha = 1;
  }
  for (const f of g.texts) {
    const t = f.life / f.max;
    ctx.globalAlpha = Math.min(1, t * 2.5);
    ctx.font = '800 ' + (f.size || 10) + 'px "Saira SC", "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(20,18,12,0.75)'; ctx.lineJoin = 'round';
    ctx.strokeText(f.text, f.x, f.y); ctx.fillStyle = f.color; ctx.fillText(f.text, f.x, f.y);
  }
  ctx.globalAlpha = 1;
}
