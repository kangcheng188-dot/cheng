/* 窑变守夜人 — 棋盘画面。横屏是一幅手卷（窑在右、墨从左边画心里爬出），竖屏自动变成立轴（窑在下、墨从上来）。 */
(function (root) {
'use strict';
const { D, Sim, Art } = root, { LANES, COLS, BUILD_COLS, FOE } = D, TAU = Math.PI * 2;
let cv, c, W = 0, H = 0, dpr = 1, cell = 60, ox = 0, oy = 0, tall = false, bg, px = 64, now = 0, shake = 0, calm = false, maxDpr = 2;
let parts = [], stains = [], floats = [], waves = [], flash = 0, seen = new Map();
const SZ = { blot: .82, fox: .95, rock: .98, seep: .98, crane: 1.02, seal: .95, worm: .98, larva: .74, turtle: 1.12, tiger: 1.65, mount: 2, dragon: 2.1 };

function setup(canvas) { cv = canvas; c = cv.getContext('2d'); calm = matchMedia('(prefers-reduced-motion: reduce)').matches; }
function resize() {
  const r = cv.parentElement.getBoundingClientRect(); if (r.width < 10 || r.height < 10) return;
  dpr = Math.min(maxDpr, window.devicePixelRatio || 1); W = r.width; H = r.height; cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); cv.style.width = W + 'px'; cv.style.height = H + 'px';
  tall = H > W * 1.05;
  if (tall) { cell = Math.min(W / (LANES + .25), H / (COLS + 1.55)); ox = (W - cell * LANES) / 2; oy = (H - cell * (COLS + 1.45)) / 2 + cell * .5; }
  else { cell = Math.min(W / (COLS + 1.75), H / (LANES + .4)); ox = (W - cell * (COLS + 1.6)) / 2 + cell * .55; oy = (H - cell * LANES) / 2; }
  px = Math.max(32, Math.round(cell * dpr)); Art.clear(); paintBg();
}
const pos = (l, x) => tall ? [ox + (l + .5) * cell, oy + (COLS - x) * cell] : [ox + (COLS - x) * cell, oy + (l + .5) * cell];
function cellAt(mx, my) { let l, x; if (tall) { l = Math.floor((mx - ox) / cell); x = COLS - (my - oy) / cell; } else { l = Math.floor((my - oy) / cell); x = COLS - (mx - ox) / cell; } const k = Math.floor(x); return l >= 0 && l < LANES && k >= 0 && k < COLS ? { lane: l, col: k } : null; }
const along = (x, y, d) => tall ? [x, y - d] : [x - d, y]; // 朝墨祟来的方向

function paintBg() {
  bg = document.createElement('canvas'); bg.width = cv.width; bg.height = cv.height; const g = bg.getContext('2d'); g.scale(dpr, dpr); const r = Art.rng(42);
  const w = tall ? cell * LANES : cell * COLS, h = tall ? cell * COLS : cell * LANES, m = cell * .1;
  // 桌面上的投影与绫边
  g.fillStyle = 'rgba(40,5,2,.45)'; g.fillRect(ox - m + 5, oy - m + 8, w + m * 2, h + m * 2);
  g.fillStyle = '#54806c'; g.fillRect(ox - m, oy - m, w + m * 2, h + m * 2); g.strokeStyle = 'rgba(255,235,180,.35)'; g.lineWidth = 1; g.strokeRect(ox - m + 2.5, oy - m + 2.5, w + m * 2 - 5, h + m * 2 - 5);
  g.save(); g.beginPath(); g.rect(ox, oy, w, h); g.clip(); g.fillStyle = '#f7f4ea'; g.fillRect(ox, oy, w, h);
  // 纸纹
  for (let i = 0; i < 420; i++) { g.strokeStyle = `rgba(120,100,70,${.03 + r() * .06})`; g.lineWidth = .7; const x = ox + r() * w, y = oy + r() * h, a = r() * TAU, l = 4 + r() * 12; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + Math.cos(a) * l, y + Math.sin(a) * l, x + Math.cos(a + .6) * l * 1.6, y + Math.sin(a + .6) * l * 1.6); g.stroke(); }
  // 远山淡影，靠近墨源的一侧最浓
  for (let k = 0; k < 4; k++) { const base = oy + h * (.3 + k * .23), amp = cell * (.9 - k * .1); const gr = g.createLinearGradient(0, base - amp, 0, base + cell * .5); gr.addColorStop(0, `rgba(70,84,92,${.12 - k * .016})`); gr.addColorStop(1, 'rgba(70,84,92,0)'); g.fillStyle = gr; g.beginPath(); g.moveTo(ox, base + cell); let y = base; for (let x = 0; x <= w; x += 6) { y = base - amp * (.5 * Math.sin(x / cell * .9 + k * 2.1) + .32 * Math.sin(x / cell * 2.3 + k) + .12 * Math.sin(x / cell * 6 + k * 3)); g.lineTo(ox + x, y); } g.lineTo(ox + w, base + cell); g.fill(); }
  for (let l = 0; l < LANES; l++) { // 行
    if (l % 2) { g.fillStyle = 'rgba(150,120,80,.07)'; tall ? g.fillRect(ox + l * cell, oy, cell, h) : g.fillRect(ox, oy + l * cell, w, cell); }
    if (l) { g.strokeStyle = 'rgba(50,40,40,.2)'; g.lineWidth = 1; g.setLineDash([cell * .22, cell * .09]); g.beginPath(); tall ? (g.moveTo(ox + l * cell, oy), g.lineTo(ox + l * cell, oy + h)) : (g.moveTo(ox, oy + l * cell), g.lineTo(ox + w, oy + l * cell)); g.stroke(); g.setLineDash([]); }
    for (let k = 0; k < BUILD_COLS; k++) { const [x, y] = pos(l, k + .5), e = cell * .36; g.strokeStyle = 'rgba(158,42,28,.22)'; g.lineWidth = 1.2; for (const a of [-1, 1]) for (const b of [-1, 1]) { g.beginPath(); g.moveTo(x + a * e, y + b * (e - cell * .09)); g.lineTo(x + a * e, y + b * e); g.lineTo(x + a * (e - cell * .09), y + b * e); g.stroke(); } }
  }
  // 墨源：留白一侧洇开的浓墨
  for (let i = 0; i < 46; i++) { const l = r() * LANES - .5, d = r() * r() * .75, [x, y] = pos(l, COLS - d + .12); g.fillStyle = `rgba(22,20,26,${.07 + (1 - d) * .13})`; Art.blob(g, x, y, cell * (.12 + r() * .24), cell * (.12 + r() * .24), r, .5); g.fill(); }
  g.restore();
  // 卷轴
  const rod = (x, y, L, vert) => { g.save(); g.translate(x, y); if (vert) g.rotate(Math.PI / 2); const t = cell * .3, gr = g.createLinearGradient(0, -t / 2, 0, t / 2); gr.addColorStop(0, '#d9d2bf'); gr.addColorStop(.3, '#fffdf4'); gr.addColorStop(1, '#8f866f'); g.fillStyle = gr; g.fillRect(-L / 2, -t / 2, L, t); g.strokeStyle = 'rgba(40,20,10,.6)'; g.strokeRect(-L / 2, -t / 2, L, t); for (const s of [-1, 1]) { const g2 = g.createLinearGradient(0, -t * .36, 0, t * .36); g2.addColorStop(0, '#5d2c17'); g2.addColorStop(.35, '#c98948'); g2.addColorStop(1, '#3f1b0d'); g.fillStyle = g2; g.beginPath(); g.roundRect(s > 0 ? L / 2 : -L / 2 - t * .7, -t * .36, t * .7, t * .72, 3); g.fill(); g.stroke(); } g.restore(); };
  tall ? rod(ox + w / 2, oy - cell * .2, w * .97, false) : rod(ox - cell * .22, oy + h / 2, h * .97, true);
  // 窑墙
  const kw = cell * .94; g.save(); const kx = tall ? ox - m : ox + w + m * .6, ky = tall ? oy + h + m * .6 : oy - m, KW = tall ? w + m * 2 : kw, KH = tall ? kw : h + m * 2; g.beginPath(); g.roundRect(kx, ky, KW, KH, cell * .12); g.fillStyle = '#5a2114'; g.fill(); g.clip(); const bw = cell * .3, bh = cell * .15; for (let j = 0, y = ky; y < ky + KH; y += bh, j++) for (let x = kx - (j % 2) * bw / 2; x < kx + KW; x += bw) { const t = r(); g.fillStyle = `rgb(${128 + t * 50 | 0},${52 + t * 28 | 0},${34 + t * 16 | 0})`; g.fillRect(x + 1, y + 1, bw - 2, bh - 2); } g.restore(); g.strokeStyle = '#30100a'; g.lineWidth = 2; g.beginPath(); g.roundRect(kx, ky, KW, KH, cell * .12); g.stroke();
}
function kiln(S) {
  const lit = Math.max(0, S.lives) / Math.max(1, S.maxLives);
  for (let l = 0; l < LANES; l++) {
    const [x, y] = pos(l, -.56), s = cell * .3, fl = .85 + .15 * Math.sin(now * 7 + l * 2.2) * Math.sin(now * 11 + l); c.save(); c.translate(x, y + cell * .02); c.beginPath(); c.moveTo(-s, s); c.lineTo(-s, -s * .1); c.arc(0, -s * .1, s, Math.PI, TAU); c.lineTo(s, s); c.closePath(); c.fillStyle = '#1d0805'; c.fill(); c.save(); c.clip();
    const g = c.createRadialGradient(0, s * .8, 1, 0, s * .6, s * 1.7); g.addColorStop(0, `rgba(255,236,150,${.95 * fl})`); g.addColorStop(.35, `rgba(255,150,40,${(.3 + .6 * lit) * fl})`); g.addColorStop(1, 'rgba(160,30,10,0)'); c.fillStyle = g; c.fillRect(-s, -s * 1.2, s * 2, s * 2.3); flame(0, s, s * (.75 + .5 * lit) * fl, l); c.restore(); c.strokeStyle = '#dca67a'; c.lineWidth = cell * .045; c.beginPath(); c.moveTo(-s, s); c.lineTo(-s, -s * .1); c.arc(0, -s * .1, s, Math.PI, TAU); c.lineTo(s, s); c.stroke(); c.restore();
  }
}
function flame(x, y, s, sd) { for (const [k, col] of [[1, '#f2662a'], [.68, '#ffb13d'], [.38, '#fff0b0']]) { const w = Math.sin(now * 9 + sd * 1.7 + k) * s * .13; c.fillStyle = col; c.beginPath(); c.moveTo(x - s * .5 * k, y); c.bezierCurveTo(x - s * .62 * k, y - s * .5 * k, x - s * .1 * k + w, y - s * .7 * k, x + w, y - s * 1.35 * k); c.bezierCurveTo(x + s * .15 * k + w, y - s * .75 * k, x + s * .62 * k, y - s * .5 * k, x + s * .5 * k, y); c.quadraticCurveTo(x, y + s * .2 * k, x - s * .5 * k, y); c.fill(); } }

/* ---------- 粒子与事件 ---------- */
function P(o) { if (parts.length < 520) parts.push({ vx: 0, vy: 0, g: 0, life: .6, t: 0, r: 3, col: '#000', ...o }); }
function burst(x, y, n, o) { for (let i = 0; i < n; i++) { const a = Math.random() * TAU, v = (.3 + Math.random()) * (o.v || 1.6) * cell; P({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - (o.up || 0) * cell, ...o, r: (o.r || .05) * cell * (.5 + Math.random()), life: (o.life || .5) * (.6 + Math.random() * .7), rot: Math.random() * 6 }); } }
function float(l, x, txt, col) { const [a, b] = pos(l, x); floats.push({ x: a, y: b - cell * .3, txt, col, t: 0 }); if (floats.length > 40) floats.shift(); }
function stain(l, x, s) { const [a, b] = pos(l, x), q = cell * .25; stains.push({ x: a + (Math.random() - .5) * q, y: b + cell * .25 + (Math.random() - .5) * q, s: s * (.8 + Math.random() * .5), k: Math.random() * 4 | 0, t: 0 }); if (stains.length > 46) stains.shift(); }
const gcol = k => { const q = Art.GLAZE[k]; return [q.hi, q.mid, q.lo][Math.random() * 3 | 0]; };
function onEvent(e, snd) {
  const at = e.lane !== undefined && e.x !== undefined ? pos(e.lane, e.x) : [W / 2, H / 2], [x, y] = at; const play = n => snd && snd.play(n);
  switch (e.k) {
    case 'place': burst(x, y + cell * .3, 9, { col: '#cdbfa2', v: 1, life: .4, r: .045 }); play('place'); break;
    case 'fuse': for (let i = 0; i < 30; i++) { const a = i / 30 * TAU; P({ x: x + Math.cos(a) * cell * .5, y: y + Math.sin(a) * cell * .42, vx: -Math.sin(a) * cell * .9, vy: Math.cos(a) * cell * .8 - cell * .9, r: cell * .06, life: .6, col: i % 3 ? '#ff9a35' : gcol(e.comps[i % e.comps.length]) }); } waves.push({ x, y, r: cell * .9, t: 0, col: '#ff8a2b' }); play('fuse'); float(e.lane, e.x, D.info(e.comps).name, '#9e2a1c'); break;
    case 'mend': burst(x, y, 22, { col: '#ffcf52', v: 1.3, up: .6, life: .8, r: .05 }); waves.push({ x, y, r: cell * .8, t: 0, col: '#f0bd48' }); play('mend'); float(e.lane, e.x, '金缮', '#8a5a10'); break;
    case 'break': for (let i = 0; i < 16; i++) burst(x, y, 1, { shard: 1, col: gcol(e.comps[i % e.comps.length]), v: 2.2, up: 1.4, g: 9 * cell, life: .75, r: .1 }); shake = Math.max(shake, .25); play('break'); break;
    case 'age': waves.push({ x, y, r: cell * .6, t: 0, col: '#3867c4' }); float(e.lane, e.x, '陈化 ' + '一二三'[e.s - 1], '#1f479c'); break;
    case 'coin': if (e.n) float(e.lane, e.x, '+' + e.n, '#b34a10'); play('coin'); break;
    case 'shoot': play(e.s); break;
    case 'hit': burst(x, y, 4, { col: e.s === 'ice' ? '#7cc6dd' : '#b9702c', v: 1.1, life: .28, r: .045 }); play('hit'); break;
    case 'thorn': burst(x, y, 9, { col: '#b9702c', v: 1.5, up: .6, life: .4 }); break;
    case 'ring': waves.push({ x, y, r: e.r * cell, t: 0, col: e.ice ? '#58b4d4' : '#d39a22', thick: 1 }); play('ring'); break;
    case 'lure': waves.push({ x, y, r: cell * 1.6, t: 0, col: '#7d3aa0', inv: 1 }); play('ring'); break;
    case 'boom': burst(x, y, e.big ? 34 : 16, { col: e.ice ? '#8fd4e8' : '#ff8b2b', v: e.big ? 3 : 2, life: .45, r: .09 }); burst(x, y, 9, { col: 'rgba(60,45,45,.55)', v: 1, up: .4, life: .9, r: .16 }); waves.push({ x, y, r: e.r * cell, t: 0, col: e.ice ? '#58b4d4' : '#e2612a', fill: 1 }); shake = Math.max(shake, e.big ? .7 : .22); play('boom'); break;
    case 'arc': { const q = pos(e.l2, e.x2); waves.push({ arc: 1, x, y, x2: q[0], y2: q[1], t: 0, col: e.tea ? '#4f9a72' : '#6a59d8' }); break; }
    case 'die': burst(x, y, FOE[e.type].boss ? 60 : 13, { col: e.el ? '#7d1d10' : '#1b181e', v: FOE[e.type].boss ? 3.4 : 1.8, up: .5, g: 4 * cell, life: .6, r: .075 }); stain(e.lane, e.x, FOE[e.type].boss ? 1.9 : e.type === 'larva' ? .4 : .75); if (FOE[e.type].boss) { shake = 1; flash = .5; play('boom'); } play('die'); break;
    case 'shell': burst(x, y, 14, { shard: 1, col: '#77767c', v: 2, up: 1, g: 8 * cell, life: .6, r: .1 }); play('shell'); break;
    case 'stamp': { const q = pos(e.l2, e.x2); waves.push({ x: q[0], y: q[1], r: cell * .6, t: 0, col: '#c22f1c', inv: 1 }); shake = Math.max(shake, .15); play('stamp'); break; }
    case 'splash': burst(x, y + cell * .25, 13, { col: '#1b181e', v: 1.4, up: .9, g: 6 * cell, life: .5 }); stain(e.lane, e.x, .5); play('die'); break;
    case 'slam': burst(x, y + cell * .3, 24, { col: '#38343c', v: 2.6, life: .5, r: .08 }); waves.push({ x, y, r: cell * 1.2, t: 0, col: '#1b181e', thick: 1 }); shake = Math.max(shake, .8); play('boom'); break;
    case 'breath': { const n = 40; for (let i = 0; i < n; i++) { const q = pos(e.lane + (Math.random() - .5) * .5, e.x * (1 - i / n)); P({ x: q[0], y: q[1], vx: (Math.random() - .5) * cell, vy: (Math.random() - .5) * cell, r: cell * (.14 + Math.random() * .2), life: .4 + i / n * .5, col: 'rgba(22,20,26,.8)' }); } shake = 1; play('breath'); break; }
    case 'leak': shake = 1; flash = .7; play('leak'); break;
    case 'kiln': for (let l = 0; l < LANES; l++) for (let i = 0; i < 26; i++) { const q = pos(l + (Math.random() - .5) * .8, 0), sp = cell * (5 + Math.random() * 9), v = along(0, 0, sp); P({ x: q[0], y: q[1], vx: v[0], vy: v[1], r: cell * (.1 + Math.random() * .2), life: .55 + Math.random() * .5, col: ['#ff7a22', '#ffb23c', '#ffe48a', '#d8401c'][i % 4] }); } flash = .45; shake = .8; play('kiln'); break;
    case 'boss': play('boss'); shake = .6; break; case 'warn': play('warn'); break; case 'rage': shake = 1; play('boss'); break;
    case 'wave': play('wave'); break; case 'clear': play('clear'); break; case 'won': play('won'); break; case 'lost': play('lost'); break;
  }
}

/* ---------- 每帧 ---------- */
function drawUnit(S, u, o) {
  const [x, y] = pos(u.lane, u.col + .5), n = u.comps.length, size = cell * (n === 1 ? .9 : n === 2 ? .98 : 1.05), ra = u.hp / u.max, crack = ra > .75 ? 0 : ra > .5 ? 1 : ra > .25 ? 2 : 3, I = D.info(u.comps);
  const pop = S.t - u.pop, act = S.t - u.act, hurt = S.t - u.hurt < .14; let sx = 1, sy = 1; if (pop < .3) { const t = pop / .3; sx = 1 + .25 * (1 - t) * Math.cos(t * 9); sy = 1 - .25 * (1 - t) * Math.cos(t * 9); } else if (act < .22) { const t = act / .22; sy = 1 - .1 * Math.sin(t * Math.PI); sx = 1 + .08 * Math.sin(t * Math.PI); } else sy = 1 + .012 * Math.sin(now * 2.2 + u.id);
  c.save(); c.translate(x + (hurt && !calm ? (Math.random() - .5) * cell * .05 : 0), y + cell * .4); c.scale(sx, sy); c.translate(0, -cell * .4 - (n === 3 ? cell * .03 : 0));
  if (n === 3) { c.globalAlpha = .4 + .12 * Math.sin(now * 2 + u.id); const g = c.createRadialGradient(0, cell * .1, cell * .1, 0, cell * .1, cell * .62); g.addColorStop(0, '#ffc64d'); g.addColorStop(1, 'rgba(255,198,77,0)'); c.fillStyle = g; c.fillRect(-cell * .65, -cell * .55, cell * 1.3, cell * 1.3); c.globalAlpha = 1; }
  if (I.n.B && Art.shapeOf(u.comps)[0] === 'B' && act < .7) c.rotate(Math.sin(act * 22) * .12 * (1 - act / .7));
  Art.put(c, Art.ware(u.comps, px, { stage: u.stage, crack, gold: u.gold }), 0, 0, size);
  c.save(); c.scale(size / 100, size / 100); c.translate(-50, -50); Art.drawFace(c, u.comps, { hurt: ra < .3 || hurt, sil: u.sil > 0, blink: (now + u.id * 1.37) % 4 < .12, angry: act < .3 });
  if (I.n.L) { const b = Art.BODY[Art.shapeOf(u.comps)[0]]; if (u.sil <= 0) { c.restore(); c.save(); flame(0, (b.mouth - 50) / 100 * size, size * (.1 + .045 * I.n.L), u.id); } }
  c.restore();
  if (u.sil > 0) { c.globalAlpha = .82; c.strokeStyle = '#c22f1c'; c.lineWidth = cell * .05; c.strokeRect(-cell * .24, -cell * .2, cell * .48, cell * .48); c.beginPath(); c.moveTo(-cell * .15, -cell * .1); c.lineTo(cell * .15, cell * .19); c.moveTo(cell * .15, -cell * .1); c.lineTo(-cell * .15, cell * .19); c.stroke(); c.globalAlpha = 1; }
  if (u.inv > 0) { c.strokeStyle = 'rgba(240,189,72,.85)'; c.lineWidth = 2; c.beginPath(); c.ellipse(0, 0, cell * .5, cell * .5, 0, 0, TAU); c.stroke(); }
  c.restore();
  if (ra < .995) bar(x, y + cell * .46, cell * .62, ra, ra > .5 ? '#3e8a63' : ra > .25 ? '#d08a1e' : '#c22f1c');
}
function bar(x, y, w, v, col) { c.fillStyle = 'rgba(27,23,26,.75)'; c.fillRect(x - w / 2 - 1, y - 2.5, w + 2, 5); c.fillStyle = col; c.fillRect(x - w / 2, y - 1.5, w * Math.max(0, v), 3); }
function drawFoe(S, f) {
  const T = FOE[f.type]; let [x, y] = pos(f.vl === undefined ? f.lane : f.vl, f.x); const s = cell * SZ[f.type] * (f.el ? 1.12 : 1), still = f.stun > S.t, fr = still ? 0 : (now * 4 + f.ph | 0) % 3, o = { el: f.el, bare: f.shm > 0 && f.sh <= 0 };
  if (f.under) { c.fillStyle = 'rgba(22,20,26,.4)'; for (let i = 0; i < 3; i++) { c.beginPath(); c.ellipse(x + Math.sin(now * 6 + i * 2) * cell * .12, y + cell * .3, cell * (.3 - i * .07), cell * .08, 0, 0, TAU); c.fill(); } return; }
  const eat = f.eat > S.t - .1; let bob = still ? 0 : Math.abs(Math.sin(now * (4 + T.spd * 9) + f.ph)) * cell * .05; if (T.fly) { y -= cell * .22; bob = Math.sin(now * 3 + f.ph) * cell * .07; c.fillStyle = 'rgba(22,20,26,.16)'; c.beginPath(); c.ellipse(x, y + cell * .62, cell * .26, cell * .07, 0, 0, TAU); c.fill(); }
  if (f.air > S.t) bob += Math.sin((1 - (f.air - S.t) / .55) * Math.PI) * cell * 1.1;
  if (f.type === 'dragon') { for (let i = 15; i >= 1; i--) { const q = pos(f.lane + Math.sin(now * 1.5 - i * .52) * 1.05 * Math.min(1, i / 4), f.x + .2 + i * .27); if (q[0] < -cell * 2) continue; Art.put(c, Art.foe('dseg', px, (i + (now * 2 | 0)) % 3, {}), q[0], q[1], cell * (1.15 - i * .045)); } y += Math.sin(now * 1.5) * cell * .22; }
  if (f.type === 'turtle') { c.strokeStyle = 'rgba(40,36,60,.3)'; c.lineWidth = 1.5; c.setLineDash([4, 5]); c.beginPath(); c.arc(x, y, cell * 1.7 * (.94 + .06 * Math.sin(now * 3)), 0, TAU); c.stroke(); c.setLineDash([]); }
  const dy = (s - cell * .9) * -.42; c.save(); c.translate(x, y - bob + dy); if (eat) c.translate(Math.sin(now * 16 + f.ph) * cell * .05, 0); if (S.t - f.hitT < .07) c.globalAlpha = .62;
  Art.put(c, Art.foe(f.type === 'dragon' ? 'dhead' : f.type, Math.round(px * Math.max(1, SZ[f.type])), fr, o), 0, 0, s);
  c.globalAlpha = 1;
  if (f.frz > S.t) { c.fillStyle = 'rgba(150,215,235,.55)'; c.strokeStyle = '#2f748f'; c.lineWidth = 1.5; c.beginPath(); c.roundRect(-s * .42, -s * .42, s * .84, s * .9, 6); c.fill(); c.stroke(); } else if (f.slow > S.t) { c.strokeStyle = 'rgba(70,165,200,.9)'; c.lineWidth = 2; for (let i = 0; i < 3; i++) { const a = i * 2.1 + f.ph; c.beginPath(); c.moveTo(Math.cos(a) * s * .3, s * .42); c.lineTo(Math.cos(a) * s * .3 + 2, s * .3); c.stroke(); } c.beginPath(); c.ellipse(0, s * .42, s * .36, s * .08, 0, 0, TAU); c.stroke(); }
  if (still && f.frz !== f.stun) for (let i = 0; i < 3; i++) { const a = now * 5 + i * 2.09; c.fillStyle = '#d39a22'; c.beginPath(); c.arc(Math.cos(a) * s * .25, -s * .44 + Math.sin(a) * s * .06, cell * .035, 0, TAU); c.fill(); }
  if (f.crack) { c.strokeStyle = '#f7f4ea'; c.lineWidth = 1.4; for (let i = 0; i < Math.min(6, f.crack); i++) { const a = i * 1.9; c.beginPath(); c.moveTo(Math.cos(a) * s * .1, Math.sin(a) * s * .1); c.lineTo(Math.cos(a + .3) * s * .2, Math.sin(a + .3) * s * .2); c.lineTo(Math.cos(a) * s * .28, Math.sin(a) * s * .28); c.stroke(); } }
  c.restore();
  if (f.burn > S.t && Math.random() < .3) P({ x: x + (Math.random() - .5) * s * .5, y: y + (Math.random() - .5) * s * .3, vy: -cell * .9, r: cell * .05, life: .4, col: '#ff8b2b' });
  if (!T.boss) { const by = y - bob - s * .5; if (f.sh > 0) bar(x, by - 5, cell * .5, f.sh / f.shm, '#a9a8a4'); if (f.hp < f.max - .5) bar(x, by, cell * .5, f.hp / f.max, '#c22f1c'); }
}
function drawShot(s) {
  if (s.k === 'bomb') { const a = pos(s.l0, s.x0), b = pos(s.lane, s.x1), t = Math.min(1, s.p), x = a[0] + (b[0] - a[0]) * t, y = a[1] + (b[1] - a[1]) * t - Math.sin(t * Math.PI) * cell * 1.3, r = cell * (s.small ? .1 : .15); c.fillStyle = 'rgba(30,20,20,.18)'; c.beginPath(); c.ellipse(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t + cell * .3, r, r * .4, 0, 0, TAU); c.fill(); c.fillStyle = s.o.ice ? '#3f7d96' : '#2e2523'; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); c.strokeStyle = '#d8432b'; c.lineWidth = r * .4; c.beginPath(); c.arc(x, y, r * .7, .4, 2.6); c.stroke(); c.fillStyle = '#ffd35c'; c.beginPath(); c.arc(x + r * .5, y - r * 1.2, r * (.3 + Math.random() * .3), 0, TAU); c.fill(); return; }
  const q = pos(s.lane, s.x), k = Math.min(1, Math.max(0, .5)); let [x, y] = q; if (s.from !== s.lane && s.from !== undefined) { const o = pos(s.from, s.x); s.mix = Math.min(1, (s.mix || 0) + .14); x = o[0] + (q[0] - o[0]) * s.mix; y = o[1] + (q[1] - o[1]) * s.mix; } c.save(); c.translate(x, y - (tall ? 0 : cell * .06)); if (tall) c.rotate(Math.PI / 2);
  if (s.k === 'ice') { c.fillStyle = '#8fd9ec'; c.strokeStyle = '#2f748f'; c.lineWidth = 1.2; c.beginPath(); c.moveTo(-cell * .26, 0); c.lineTo(0, -cell * .065); c.lineTo(cell * .16, 0); c.lineTo(0, cell * .065); c.closePath(); c.fill(); c.stroke(); c.fillStyle = '#fff'; c.beginPath(); c.moveTo(-cell * .2, 0); c.lineTo(0, -cell * .03); c.lineTo(cell * .06, 0); c.fill(); }
  else { const col = s.cold ? ['#4fa9c6', '#d8f5fb'] : s.burn ? ['#df4a1c', '#ffd98a'] : ['#a35c1f', '#f0c078'], r = cell * (s.blast ? .12 : .085); c.fillStyle = col[0]; c.beginPath(); c.arc(-r * .3, 0, r, Math.PI / 2, -Math.PI / 2); c.quadraticCurveTo(r * 1.2, -r * .5, r * 2.6, 0); c.quadraticCurveTo(r * 1.2, r * .5, -r * .3, r); c.fill(); c.fillStyle = col[1]; c.beginPath(); c.arc(-r * .5, -r * .3, r * .36, 0, TAU); c.fill(); if (s.blast) { c.fillStyle = '#ffb23c'; c.beginPath(); c.arc(-r * .3, 0, r * .55, 0, TAU); c.fill(); } }
  c.restore();
}
function frame(S, dt, ui) {
  now += dt; if (!bg) return; c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, W, H); shake = Math.max(0, shake - dt * 2.2); flash = Math.max(0, flash - dt * 1.6);
  c.save(); if (shake > 0 && !calm) c.translate((Math.random() - .5) * shake * cell * .16, (Math.random() - .5) * shake * cell * .16);
  c.drawImage(bg, 0, 0, W, H); kiln(S);
  for (const s of stains) { s.t += dt; const a = Math.max(0, 1 - s.t / 38); c.globalAlpha = .34 * a; Art.put(c, stainSprite(s.k), s.x, s.y, cell * s.s * Math.min(1, .5 + s.t * 5)); } c.globalAlpha = 1; stains = stains.filter(s => s.t < 38);
  c.save(); c.beginPath(); tall ? c.rect(ox, oy, cell * LANES, cell * COLS) : c.rect(ox, oy, cell * COLS, cell * LANES); c.clip();
  for (const z of S.zones) { const [x, y] = pos(z.lane, z.x), a = Math.min(1, (z.until - S.t) * 1.5); c.globalAlpha = .55 * a; c.fillStyle = '#a4e1f0'; Art.blob(c, x, y + cell * .1, cell * z.r, cell * .4, Art.rng(z.x * 1000 | 0), .3); c.fill(); c.strokeStyle = '#4f9cba'; c.lineWidth = 1.5; c.stroke(); c.globalAlpha = 1; }
  c.restore();
  for (const m of S.marks) { const p = .5 + .5 * Math.sin(now * 14); if (m.row) { const a = pos(m.lane, 0), b = pos(m.lane, COLS), t = cell * .92; c.fillStyle = `rgba(200,45,25,${.18 + .2 * p})`; tall ? c.fillRect(a[0] - t / 2, b[1], t, a[1] - b[1]) : c.fillRect(b[0], a[1] - t / 2, a[0] - b[0], t); } else { const [x, y] = pos(m.lane, m.x); c.strokeStyle = `rgba(200,45,25,${.5 + .5 * p})`; c.lineWidth = 3; c.beginPath(); c.arc(x, y, cell * (.5 + .12 * p), 0, TAU); c.stroke(); c.fillStyle = 'rgba(200,45,25,.15)'; c.fill(); } }
  if (ui && ui.sel) { const p = .5 + .5 * Math.sin(now * 5); for (let l = 0; l < LANES; l++) for (let k = 0; k < BUILD_COLS; k++) { const u = Sim.unitAt(S, l, k); if (u ? u.comps.length >= 3 : D.MODE[S.mode].jarOnly && ui.sel !== 'G') continue; const [x, y] = pos(l, k + .5); c.strokeStyle = u ? `rgba(226,97,42,${.5 + .4 * p})` : `rgba(62,138,99,${.25 + .25 * p})`; c.lineWidth = u ? 2.4 : 1.5; c.beginPath(); c.roundRect(x - cell * .45, y - cell * .45, cell * .9, cell * .9, cell * .1); c.stroke(); } }
  for (const s of S.shards) { const [x, y] = pos(s.lane, s.col + .5), r = Art.rng(s.lane * 9 + s.col), fade = Math.min(1, s.ttl / 3), cost = Sim.mendCost(S, s), can = S.ember >= cost; c.globalAlpha = fade; for (let i = 0; i < 8; i++) { const a = r() * TAU, d = cell * (.08 + r() * .24), g = Art.GLAZE[s.comps[i % s.comps.length]]; c.save(); c.translate(x + Math.cos(a) * d, y + cell * .2 + Math.sin(a) * d * .5); c.rotate(r() * 6); const q = cell * (.07 + r() * .07); c.fillStyle = [g.mid, g.hi][i % 2]; c.strokeStyle = '#1b171a'; c.lineWidth = 1; c.beginPath(); c.moveTo(-q, q * .6); c.lineTo(-q * .2, -q); c.lineTo(q, -q * .1); c.lineTo(q * .4, q * .8); c.closePath(); c.fill(); c.stroke(); c.restore(); }
    c.strokeStyle = can ? '#c98a12' : 'rgba(90,70,50,.5)'; c.lineWidth = 2.4; c.beginPath(); c.arc(x, y, cell * .42, -Math.PI / 2, -Math.PI / 2 + TAU * Math.min(1, s.ttl / 20)); c.stroke(); label(x, y - cell * .14, '金缮 ' + cost, can ? '#8a5a10' : '#6d6259'); c.globalAlpha = 1; }
  const dir = tall ? (a, b) => (b.y - a.y) : 0; const list = [];
  for (const u of S.units) list.push({ y: tall ? -u.col : u.lane, z: 0, u }); for (const f of S.foes) list.push({ y: tall ? -f.x + .5 : f.lane + (FOE[f.type].fly ? 4 : .01), z: f.lane, f }); list.sort((a, b) => a.y - b.y || a.z - b.z);
  for (const q of list) q.u ? drawUnit(S, q.u) : drawFoe(S, q.f);
  for (const s of S.shots) drawShot(s);
  for (const w of waves) { w.t += dt * 2.4; const t = Math.min(1, w.t), e = 1 - (1 - t) * (1 - t); c.globalAlpha = 1 - t; c.strokeStyle = w.col; if (w.arc) { c.lineWidth = 3; c.beginPath(); c.moveTo(w.x, w.y); for (let i = 1; i < 5; i++) c.lineTo(w.x + (w.x2 - w.x) * i / 5 + (Math.random() - .5) * cell * .22, w.y + (w.y2 - w.y) * i / 5 + (Math.random() - .5) * cell * .22); c.lineTo(w.x2, w.y2); c.stroke(); } else { c.lineWidth = (w.thick ? 5 : 3) * (1 - t) + 1; c.beginPath(); c.arc(w.x, w.y, Math.max(1, w.r * (w.inv ? 1 - e : e)), 0, TAU); if (w.fill) { c.globalAlpha = (1 - t) * .35; c.fillStyle = w.col; c.fill(); c.globalAlpha = 1 - t; } c.stroke(); } } c.globalAlpha = 1; waves = waves.filter(w => w.t < 1);
  for (const p of parts) { p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += p.g * dt; const k = 1 - p.t / p.life; if (k <= 0) continue; c.globalAlpha = Math.min(1, k * 1.6); c.fillStyle = p.col; if (p.shard) { c.save(); c.translate(p.x, p.y); c.rotate(p.rot + p.t * 8); c.strokeStyle = 'rgba(27,23,26,.7)'; c.lineWidth = 1; c.beginPath(); c.moveTo(-p.r, p.r * .6); c.lineTo(0, -p.r); c.lineTo(p.r, p.r * .5); c.closePath(); c.fill(); c.stroke(); c.restore(); } else { c.beginPath(); c.arc(p.x, p.y, p.r * (.4 + .6 * k), 0, TAU); c.fill(); } } c.globalAlpha = 1; parts = parts.filter(p => p.t < p.life);
  if (ui && ui.sel && ui.hover) { const h = ui.hover, r = Sim.check(S, ui.sel, h.lane, h.col), [x, y] = pos(h.lane, h.col + .5); if (h.col < BUILD_COLS) { c.fillStyle = r.ok ? 'rgba(62,138,99,.2)' : 'rgba(200,45,25,.18)'; c.fillRect(x - cell / 2, y - cell / 2, cell, cell); if (r.comps) { c.globalAlpha = r.ok ? .82 : .4; Art.put(c, Art.ware(r.comps, px, {}), x, y - (r.fuse ? cell * .12 : 0), cell * (r.fuse ? 1.12 : .95)); c.globalAlpha = 1; label(x, y - cell * .68, D.info(r.comps).name + ' ' + r.cost, r.ok ? '#9e2a1c' : '#6d6259'); } } }
  else if (ui && ui.info) { const u = S.units.find(u => u.id === ui.info); if (u) { const [x, y] = pos(u.lane, u.col + .5); c.strokeStyle = '#9e2a1c'; c.lineWidth = 2.5; c.beginPath(); c.roundRect(x - cell * .48, y - cell * .48, cell * .96, cell * .96, cell * .1); c.stroke(); } }
  c.textAlign = 'center'; for (const f of floats) { f.t += dt; const t = f.t / 1.1; if (t > 1) continue; c.globalAlpha = Math.min(1, 2.4 * (1 - t)); c.font = `700 ${Math.max(12, cell * .2)}px "PingFang SC","Microsoft YaHei","Noto Sans SC",sans-serif`; c.lineWidth = 4; c.lineJoin = 'round'; c.strokeStyle = '#fffdf4'; c.strokeText(f.txt, f.x, f.y - t * cell * .5); c.fillStyle = f.col; c.fillText(f.txt, f.x, f.y - t * cell * .5); } c.globalAlpha = 1; floats = floats.filter(f => f.t < 1.1);
  c.restore();
  if (flash > 0) { c.fillStyle = `rgba(255,120,40,${flash * .4})`; c.fillRect(0, 0, W, H); }
}
function label(x, y, t, col) { c.font = `700 ${Math.max(12, cell * .19)}px "PingFang SC","Microsoft YaHei","Noto Sans SC",sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; const w = c.measureText(t).width + 12, h = Math.max(18, cell * .28); x = Math.max(w / 2 + 2, Math.min(W - w / 2 - 2, x)); y = Math.max(h / 2 + 1, y); c.fillStyle = '#fffdf4'; c.beginPath(); c.roundRect(x - w / 2, y - h / 2, w, h, 4); c.fill(); c.strokeStyle = col; c.lineWidth = 1.3; c.stroke(); c.fillStyle = col; c.fillText(t, x, y + 1); c.textBaseline = 'alphabetic'; }
let stainC = {}; function stainSprite(k) { if (stainC[k]) return stainC[k]; const s = document.createElement('canvas'); s.width = s.height = 140; const g = s.getContext('2d'); g.translate(20, 20); const r = Art.rng(k * 99 + 3); Art.wash(g, 50, 50, 30, 17, r, { a: .5, rough: .5 }); Art.spatter(g, r, 14, 50, 50, 36); return stainC[k] = s; }
function reset() { parts = []; stains = []; floats = []; waves = []; shake = flash = 0; }

/* ---------- 标题画 ---------- */
let hero; function title(canvas, t) {
  const r0 = canvas.parentElement.getBoundingClientRect(); if (r0.width < 10) return; const q = Math.min(2, devicePixelRatio || 1), w = r0.width, h = r0.height; if (canvas.width !== Math.round(w * q) || canvas.height !== Math.round(h * q)) { canvas.width = Math.round(w * q); canvas.height = Math.round(h * q); }
  const g = canvas.getContext('2d'); g.setTransform(q, 0, 0, q, 0, 0); g.clearRect(0, 0, w, h); const old = [c, cell, now]; c = g; now = t; const u = Math.min(w, h * 1.15) / 10; cell = u;
  const cx = w / 2, cy = h * .4; // 墨龙盘在画心里
  let ang = -2.4; const A = []; for (let i = 0; i < 52; i++) { A.push(ang); ang += .19 * Math.max(.3, 1 - i * .0145); }
  for (let i = 51; i >= 0; i--) { const a = A[i] + Math.sin(t * .5) * .05, R = u * (2.1 + i * .034 + Math.sin(t * 1.1 - i * .4) * .12), x = cx + Math.cos(a) * R * 1.35, y = cy + Math.sin(a) * R * .82, s = u * (2.5 - i * .041); if (i === 0) { g.save(); g.translate(x, y); g.scale(-1, 1); g.rotate(.35 + Math.sin(t) * .04); Art.put(g, Art.foe('dhead', 200, (t * 3 | 0) % 3, {}), 0, -u * .2, u * 4.5); g.restore(); } else Art.put(g, Art.foe('dseg', 120, (i + (t * 2 | 0)) % 3, {}), x, y, s); }
  const row = [['PPB', -3.35, .1, 2.2], ['HTT', 3.35, .1, 2.2], ['GHL', -1.75, .55, 2.7], ['GPT', 1.8, .55, 2.7], ['GGB', 0, .72, 3.2]];
  for (const [k, dx, dy, s] of row) { const comps = D.sortComps(k), x = cx + dx * u, y = h - u * (2.35 - dy), S = u * s, b = Math.sin(t * 2 + dx) * .012; g.save(); g.translate(x, y + S * .4); g.scale(1 - b, 1 + b); g.translate(0, -S * .4); Art.put(g, Art.ware(comps, 260, { stage: 3, gold: k === 'GPT' ? 2 : 0 }), 0, 0, S); g.save(); g.scale(S / 100, S / 100); g.translate(-50, -50); Art.drawFace(g, comps, { angry: 1, blink: (t + dx * 1.3 + 9) % 4 < .12 }); g.restore(); if (D.info(comps).n.L) flame(0, (Art.BODY[Art.shapeOf(comps)[0]].mouth - 50) / 100 * S, S * .16, 1); g.restore(); }
  [c, cell, now] = old;
}
// 画面跟不上时降一档清晰度；已经最低就返回 false
function lower() { if (dpr <= 1) return false; maxDpr = Math.max(1, dpr - .5); resize(); return true; }
root.View = { lower, setup, resize, frame, onEvent, cellAt, pos, reset, title, get cell() { return cell; }, get tall() { return tall; }, get size() { return [W, H]; } };
})(window);
