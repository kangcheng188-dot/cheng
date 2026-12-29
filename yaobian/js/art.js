/* 窑变守夜人 — 绘制。瓷器按坯组合：第一坯定器形，第二坯的釉从肩上流下来，每个坯再挂上自己的配件。
   墨祟用不规则墨团叠出来，每种画三张略有不同的底稿轮换，看起来像墨在纸上“活着”。 */
(function (root) {
'use strict';
const D = root.D;
const TAU = Math.PI * 2;
// 旧版平板浏览器没有 roundRect
if (!CanvasRenderingContext2D.prototype.roundRect) CanvasRenderingContext2D.prototype.roundRect = function (x, y, w, h, r) { r = Math.min(+r || 0, Math.abs(w) / 2, Math.abs(h) / 2); this.moveTo(x + r, y); this.arcTo(x + w, y, x + w, y + h, r); this.arcTo(x + w, y + h, x, y + h, r); this.arcTo(x, y + h, x, y, r); this.arcTo(x, y, x + w, y, r); this.closePath(); };
function rng(seed) { let s = seed | 0; return () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t ^= t + Math.imul(t ^ t >>> 7, 61 | t); return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const hash = s => { let h = 7; for (const c of s) h = Math.imul(h, 31) + c.charCodeAt(0) | 0; return h; };

/* ---------- 瓷器 ---------- */
const GLAZE = {
  G: { hi: '#ffffff', mid: '#eef1f3', lo: '#a3b2c6', line: '#1f479c', drip: '#3867c4', dripLo: '#1d3f8c' },
  L: { hi: '#ffb978', mid: '#d65a28', lo: '#74200f', line: '#571608', drip: '#e2612a', dripLo: '#96290f' },
  H: { hi: '#e6f4dc', mid: '#96c6a4', lo: '#477a62', line: '#28573f', drip: '#7fbd98', dripLo: '#3f7d61' },
  P: { hi: '#f4fdff', mid: '#aedfea', lo: '#5795b0', line: '#2f748f', drip: '#a4e1f0', dripLo: '#4f9cba' },
  B: { hi: '#fff3b8', mid: '#e0ab36', lo: '#85570f', line: '#66400a', drip: '#efbf45', dripLo: '#a3701a' },
  T: { hi: '#8d7970', mid: '#3a2d2a', lo: '#120b0b', line: '#d8432b', drip: '#4a3833', dripLo: '#1b1211' }
};
// 器形轮廓：[y, 半宽]，100 单位的格子，底边在 92
const BODY = {
  G: { pts: [[30, 23], [36, 21], [44, 33], [58, 41], [72, 38], [84, 29], [92, 25]], face: 58, mouth: 30 },
  L: { pts: [[42, 33], [47, 35], [58, 37], [70, 33], [80, 24]], face: 57, mouth: 42 },
  H: { pts: [[40, 14], [44, 22], [54, 33], [66, 36], [78, 31], [88, 21], [92, 20]], face: 62, mouth: 40 },
  P: { pts: [[20, 11], [25, 8], [31, 10], [40, 26], [50, 30], [64, 24], [80, 16], [92, 18]], face: 48, mouth: 20 },
  B: { pts: [[30, 13], [35, 21], [48, 26], [64, 28], [78, 32], [86, 36]], face: 56, mouth: 30 },
  T: { pts: [[36, 11], [41, 11], [47, 24], [58, 34], [70, 34], [82, 25], [92, 17]], face: 61, mouth: 36 }
};
const BODY_RANK = 'GTLPHB';
function shapeOf(comps) { const a = [...comps].sort((x, y) => BODY_RANK.indexOf(x) - BODY_RANK.indexOf(y)); return a; }
// 轮廓插值：带斜率的三次曲线，经过每个控制点且不起棱
function slope(p, i) { if (i === 0 || i === p.length - 1) { const j = i ? i : 1; return (p[j][1] - p[j - 1][1]) / (p[j][0] - p[j - 1][0]); } const a = (p[i][1] - p[i - 1][1]) / (p[i][0] - p[i - 1][0]), b = (p[i + 1][1] - p[i][1]) / (p[i + 1][0] - p[i][0]); return a * b <= 0 ? 0 : 2 * a * b / (a + b); }
function hwAt(pts, y) { if (y <= pts[0][0]) return pts[0][1]; for (let i = 1; i < pts.length; i++) if (y <= pts[i][0]) { const a = pts[i - 1], b = pts[i], d = b[0] - a[0], t = (y - a[0]) / d, t2 = t * t, t3 = t2 * t; return a[1] * (2 * t3 - 3 * t2 + 1) + slope(pts, i - 1) * d * (t3 - 2 * t2 + t) + b[1] * (3 * t2 - 2 * t3) + slope(pts, i) * d * (t3 - t2); } return pts[pts.length - 1][1]; }
function lathe(c, pts, cx) {
  const y0 = pts[0][0], y1 = pts[pts.length - 1][0]; c.beginPath();
  for (let y = y0; y <= y1; y += 1) c.lineTo(cx + hwAt(pts, y), y);
  c.quadraticCurveTo(cx, y1 + 5, cx - hwAt(pts, y1), y1);
  for (let y = y1; y >= y0; y -= 1) c.lineTo(cx - hwAt(pts, y), y);
  c.quadraticCurveTo(cx, y0 - 4, cx + hwAt(pts, y0), y0); c.closePath();
}
function crackPath(c, r, pts, n) {
  c.beginPath();
  for (let i = 0; i < n; i++) {
    let y = pts[1][0] + r() * (pts[pts.length - 1][0] - pts[1][0] - 8), a = r() * TAU, x = 50 + (r() * 2 - 1) * hwAt(pts, y) * .8;
    c.moveTo(x, y);
    for (let j = 0; j < 5; j++) { a += (r() - .5) * 1.7; const l = 4 + r() * 7; x += Math.cos(a) * l; y += Math.sin(a) * l; c.lineTo(x, y); if (r() < .35) { c.lineTo(x + Math.cos(a + 1.2) * l * .7, y + Math.sin(a + 1.2) * l * .7); c.moveTo(x, y); } }
  }
}
// o: stage 陈化, crack 0~3 裂纹, gold 金缮次数, raw 素坯剪影
function drawWare(c, comps, o) {
  o = o || {}; const sh = shapeOf(comps), a = sh[0], g = GLAZE[a], B = BODY[a], pts = B.pts, r = rng(hash(comps));
  const n = D.info(comps).n, cx = 50; c.save(); c.lineJoin = c.lineCap = 'round';
  if (o.raw) {
    // 未烧成的素坯：只给器形与配坯提示
    c.globalAlpha = .9; const rg = c.createLinearGradient(10, 0, 90, 0); rg.addColorStop(0, '#d9c4aa'); rg.addColorStop(.35, '#e9d9c2'); rg.addColorStop(1, '#a98d70');
    lathe(c, pts, cx); c.fillStyle = rg; c.fill(); c.strokeStyle = '#8a6d52'; c.lineWidth = 1.4; c.setLineDash([3, 3]); c.stroke(); c.restore(); return;
  }
  const ink = 'rgba(28,18,16,.85)';
  // 影子
  c.fillStyle = 'rgba(40,24,18,.2)'; c.beginPath(); c.ellipse(cx + 3, 93, 32, 5.5, 0, 0, TAU); c.fill();
  // 后层配件
  if (n.H) { // 把手（朝窑口一侧）
    const hy = Math.min(70, B.face + 4), hw = hwAt(pts, hy); c.strokeStyle = ink; c.lineWidth = 8.5; c.beginPath(); c.ellipse(cx + hw + 1, hy, 9, 13, 0, -1.7, 1.7); c.stroke(); c.strokeStyle = GLAZE.H.mid; c.lineWidth = 5.6; c.stroke(); c.strokeStyle = GLAZE.H.hi; c.lineWidth = 1.4; c.stroke();
    for (let i = 0; i < Math.min(2, n.H); i++) { // 壶嘴
      const sy = hy - i * 15 + 3, w = hwAt(pts, sy); c.fillStyle = GLAZE.H.mid; c.strokeStyle = ink; c.lineWidth = 1.5; c.beginPath(); c.moveTo(cx - w + 6, sy + 7); c.quadraticCurveTo(cx - w - 7, sy + 5, cx - w - 10, sy - 13); c.lineTo(cx - w - 4, sy - 15); c.quadraticCurveTo(cx - w - 1, sy - 4, cx - w + 6, sy - 5); c.closePath(); c.fill(); c.stroke();
      c.fillStyle = '#2f5d49'; c.beginPath(); c.ellipse(cx - w - 7, sy - 14, 3.4, 1.7, -.2, 0, TAU); c.fill();
    }
  }
  if (n.P && a !== 'P') { // 冰晶从口里长出来
    for (let i = 0; i < 2 + n.P; i++) { const t = (i - (1 + n.P) / 2), x = cx + t * 9, h = 20 - Math.abs(t) * 5; c.save(); c.translate(x, B.mouth + 2); c.rotate(t * .22); c.beginPath(); c.moveTo(-4, 0); c.lineTo(-3, -h * .7); c.lineTo(0, -h); c.lineTo(3.5, -h * .65); c.lineTo(4, 0); c.closePath(); c.fillStyle = '#c9f1fa'; c.fill(); c.fillStyle = 'rgba(80,160,190,.55)'; c.beginPath(); c.moveTo(0, -h); c.lineTo(3.5, -h * .65); c.lineTo(4, 0); c.lineTo(0, 0); c.fill(); c.strokeStyle = '#2f748f'; c.lineWidth = 1; c.beginPath(); c.moveTo(-4, 0); c.lineTo(-3, -h * .7); c.lineTo(0, -h); c.lineTo(3.5, -h * .65); c.lineTo(4, 0); c.stroke(); c.restore(); }
  }
  if (a === 'L') { c.fillStyle = '#6d1e0e'; c.strokeStyle = ink; c.lineWidth = 1.5; for (const [x, t] of [[-21, -.18], [21, .18], [0, 0]]) { c.save(); c.translate(cx + x, 77); c.rotate(-t); c.beginPath(); c.moveTo(-6, -4); c.lineTo(-3.5, 15); c.lineTo(3.5, 15); c.lineTo(6, -4); c.closePath(); c.fill(); c.stroke(); c.restore(); } }
  if (a === 'B') { c.strokeStyle = ink; c.lineWidth = 7; c.beginPath(); c.arc(cx, 25, 7, Math.PI * .85, Math.PI * 2.15); c.stroke(); c.strokeStyle = g.mid; c.lineWidth = 4; c.stroke(); c.fillStyle = '#6b430a'; c.beginPath(); c.ellipse(cx, 88, 7, 6, 0, 0, TAU); c.fill(); c.strokeStyle = ink; c.lineWidth = 1.3; c.stroke(); }
  // 主体
  lathe(c, pts, cx); const lg = c.createLinearGradient(cx - 42, 20, cx + 42, 34); lg.addColorStop(0, g.mid); lg.addColorStop(.26, g.hi); lg.addColorStop(.6, g.mid); lg.addColorStop(1, g.lo); c.fillStyle = lg; c.fill();
  c.save(); c.clip();
  if (a === 'G') { // 青花海水纹，陈化越久纹样越满
    c.strokeStyle = g.line; c.lineWidth = 1.5; for (const y of [42, 79]) { c.beginPath(); c.ellipse(cx, y - 3, hwAt(pts, y) + 1, 5, 0, 0, Math.PI); c.stroke(); }
    c.globalAlpha = .9; c.lineWidth = 1.2; const rows = 1 + Math.min(2, o.stage || 0);
    for (let k = 0; k < rows; k++) for (let x = 6; x < 100; x += 10) for (const q of [5.5, 3.3, 1.3]) { c.beginPath(); c.arc(x + (k % 2) * 5, 83 - k * 5, q, Math.PI, TAU); c.stroke(); }
    c.globalAlpha = 1;
  }
  if (a === 'L') { for (let i = -1; i <= 1; i++) { c.fillStyle = '#2a0b05'; c.beginPath(); c.ellipse(cx + i * 17, 72, 5.4, 4.2, 0, 0, TAU); c.fill(); c.fillStyle = '#ffb43c'; c.beginPath(); c.ellipse(cx + i * 17, 73, 3.8, 2.6, 0, 0, TAU); c.fill(); } }
  if (a === 'H') { c.strokeStyle = 'rgba(40,87,63,.55)'; c.lineWidth = 1.2; for (let i = -4; i <= 4; i++) { c.beginPath(); c.moveTo(cx + i * 4, 95); c.quadraticCurveTo(cx + i * 9.5, 82, cx + i * 8.6, 75); c.stroke(); } c.beginPath(); c.ellipse(cx, 45, 26, 4, 0, 0, Math.PI); c.stroke(); }
  if (n.P) { c.strokeStyle = a === 'P' ? 'rgba(47,116,143,.6)' : 'rgba(60,140,170,.5)'; c.lineWidth = .8; crackPath(c, rng(hash(comps) + 5), pts, 5 + 3 * n.P); c.stroke(); }
  if (a === 'B') { c.fillStyle = g.lo; for (let y = 66; y < 80; y += 6) for (let x = -3; x <= 3; x++) { c.beginPath(); c.arc(cx + x * (hwAt(pts, y) / 3.4), y, 1.7, 0, TAU); c.fill(); } c.strokeStyle = g.line; c.lineWidth = 1.4; c.beginPath(); c.ellipse(cx, 80, 36, 5, 0, 0, Math.PI); c.stroke(); }
  if (a === 'T') { for (let i = 0; i < 34; i++) { c.fillStyle = r() < .5 ? 'rgba(214,170,120,.5)' : 'rgba(160,170,190,.35)'; const y = 46 + r() * 44; c.beginPath(); c.arc(cx + (r() * 2 - 1) * hwAt(pts, y), y, .5 + r() * 1.3, 0, TAU); c.fill(); } }
  // 流釉：其余的坯依次从肩上淌下
  const others = sh.slice(1).filter(k => k !== a); const drips = [...new Set(others)];
  drips.forEach((k, idx) => {
    const q = GLAZE[k], top = pts[0][0] - 6, len = (idx ? 9 : 19), seed = rng(hash(comps + k)); c.beginPath(); c.moveTo(0, top); const base = B.mouth + len; let x = 4;
    c.lineTo(0, base); while (x < 100) { const w = 6 + seed() * 6, d = seed() * (idx ? 5 : 13); c.bezierCurveTo(x + w * .2, base + d * 1.5, x + w * .8, base + d * 1.5, x + w, base - 1); x += w; } c.lineTo(104, top); c.closePath();
    const dg = c.createLinearGradient(10, 0, 92, 0); dg.addColorStop(0, q.drip); dg.addColorStop(.3, q.hi); dg.addColorStop(.55, q.drip); dg.addColorStop(1, q.dripLo); c.fillStyle = dg; c.fill(); c.strokeStyle = q.dripLo; c.globalAlpha = .6; c.lineWidth = 1; c.stroke(); c.globalAlpha = 1;
  });
  // 右侧暗面与左侧高光
  const sd = c.createLinearGradient(cx, 0, cx + 42, 0); sd.addColorStop(0, 'rgba(30,12,20,0)'); sd.addColorStop(1, 'rgba(30,12,20,.34)'); c.fillStyle = sd; c.fillRect(0, 0, 100, 100);
  c.fillStyle = 'rgba(255,255,255,.62)'; c.beginPath(); const hy = pts[2][0] + 6; c.ellipse(cx - hwAt(pts, hy) * .62, hy + 4, 3, 9, .32, 0, TAU); c.fill(); c.beginPath(); c.arc(cx - hwAt(pts, hy + 18) * .66, hy + 19, 1.8, 0, TAU); c.fill();
  c.restore();
  lathe(c, pts, cx); c.strokeStyle = ink; c.lineWidth = 1.9; c.stroke();
  // 口沿
  if (a !== 'B') { c.beginPath(); c.ellipse(cx, B.mouth, pts[0][1], Math.max(2.6, pts[0][1] * .2), 0, 0, TAU); c.fillStyle = a === 'L' ? '#ff9a2e' : '#2b1a18'; c.fill(); c.lineWidth = 2.6; c.strokeStyle = g.mid; c.stroke(); c.lineWidth = 1; c.strokeStyle = ink; c.beginPath(); c.ellipse(cx, B.mouth, pts[0][1] + 1.4, Math.max(3.4, pts[0][1] * .2 + 1.2), 0, 0, TAU); c.stroke(); }
  if (a === 'H') { c.fillStyle = g.mid; c.strokeStyle = ink; c.lineWidth = 1.5; c.beginPath(); c.ellipse(cx, 39, 15, 6, 0, Math.PI, TAU); c.closePath(); c.fill(); c.stroke(); c.beginPath(); c.arc(cx, 31, 3.6, 0, TAU); c.fillStyle = '#d8432b'; c.fill(); c.stroke(); }
  // 前层配件
  if (n.G && a !== 'G' || (n.G || 0) > 1) { const y = pts[1][0] + 4, w = hwAt(pts, y) + 2; c.strokeStyle = ink; c.lineWidth = 6.4; c.beginPath(); c.ellipse(cx, y - 2, w, 4.5, 0, 0, Math.PI); c.stroke(); c.strokeStyle = '#c99d5c'; c.lineWidth = 4; c.stroke(); c.strokeStyle = '#8a6330'; c.lineWidth = 1; for (let i = 0; i < 9; i++) { const t = Math.PI * (i + .5) / 9; const x = cx + Math.cos(t) * w, yy = y - 2 + Math.sin(t) * 4.5; c.beginPath(); c.moveTo(x - 1.4, yy - 1.8); c.lineTo(x + 1.4, yy + 1.8); c.stroke(); } }
  if (n.T) { // 朱砂符
    for (let i = 0; i < Math.min(2, n.T); i++) { c.save(); c.translate(cx + (i ? 13 : (n.T > 1 ? -13 : 0)) + (a === 'P' ? 0 : 0), B.face + 17); c.rotate(i ? .16 : -.08); c.fillStyle = '#d8432b'; c.strokeStyle = '#5d1409'; c.lineWidth = 1; c.beginPath(); c.moveTo(0, -8.5); c.lineTo(8, 0); c.lineTo(0, 8.5); c.lineTo(-8, 0); c.closePath(); c.fill(); c.stroke(); c.strokeStyle = '#ffd98a'; c.lineWidth = 1.5; c.beginPath(); c.moveTo(1.8, -4.6); c.lineTo(-2.2, .4); c.lineTo(2, .2); c.lineTo(-1.6, 4.8); c.stroke(); c.restore(); }
    c.strokeStyle = '#cbb68e'; c.lineWidth = 2; c.beginPath(); c.moveTo(cx + 2, B.mouth); c.quadraticCurveTo(cx + 5, B.mouth - 10, cx + 13, B.mouth - 11); c.stroke();
  }
  if (n.B && a !== 'B') { const y = pts[2][0] + 5; for (let i = 0; i < 1 + n.B; i++) { const sgn = i === 0 ? -1 : i === 1 ? 1 : 0, x = cx + sgn * (hwAt(pts, y) - 1), yy = sgn ? y : B.mouth + 6; c.strokeStyle = '#c22f1c'; c.lineWidth = 1.8; c.beginPath(); c.moveTo(cx + sgn * (hwAt(pts, y - 10) - 2), y - 10); c.lineTo(x, yy); c.stroke(); c.fillStyle = '#f1c24a'; c.strokeStyle = ink; c.lineWidth = 1.2; c.beginPath(); c.moveTo(x - 3, yy); c.quadraticCurveTo(x - 5, yy + 7, x - 7.4, yy + 11); c.lineTo(x + 7.4, yy + 11); c.quadraticCurveTo(x + 5, yy + 7, x + 3, yy); c.closePath(); c.fill(); c.stroke(); c.fillStyle = '#6b430a'; c.beginPath(); c.arc(x, yy + 12, 2, 0, TAU); c.fill(); } }
  if (n.L && a !== 'L') { c.fillStyle = '#ff9d33'; c.globalAlpha = .55; c.beginPath(); c.ellipse(cx, B.mouth, Math.max(6, pts[0][1] - 2), 3, 0, 0, TAU); c.fill(); c.globalAlpha = 1; }
  if (o.stage >= 3) { c.strokeStyle = '#e8b53c'; c.lineWidth = 2; c.beginPath(); c.ellipse(cx, 41, hwAt(pts, 41), 5, 0, .1, Math.PI - .1); c.stroke(); }
  // 裂纹与金缮
  c.save(); lathe(c, pts, cx); c.clip();
  if (o.gold) { crackPath(c, rng(hash(comps) + 91), pts, 2 + o.gold * 2); c.strokeStyle = '#8a5a10'; c.lineWidth = 3.4; c.stroke(); c.strokeStyle = '#ffd35c'; c.lineWidth = 2.1; c.stroke(); }
  if (o.crack) { crackPath(c, rng(hash(comps) + 33), pts, o.crack * 3); c.strokeStyle = 'rgba(20,10,10,.85)'; c.lineWidth = 1 + o.crack * .35; c.stroke(); }
  c.restore(); c.restore();
}
// 眼睛单独画，方便眨眼与受伤表情
function drawFace(c, comps, o) {
  const a = shapeOf(comps)[0], y = BODY[a].face, dark = a === 'T' || a === 'L', ink = dark ? '#fff0d2' : '#1c1416', d = a === 'P' ? 7 : 10;
  c.save(); c.fillStyle = c.strokeStyle = ink; c.lineCap = 'round';
  for (const s of [-1, 1]) {
    const x = 50 + s * d - 2;
    if (o.blink || o.sil) { c.lineWidth = 2; c.beginPath(); c.moveTo(x - 3.4, y); c.quadraticCurveTo(x, y + 2, x + 3.4, y); c.stroke(); }
    else { c.beginPath(); c.ellipse(x, y, 2.9, 3.9, 0, 0, TAU); c.fill(); c.fillStyle = dark ? '#3a1a10' : '#fff'; c.beginPath(); c.arc(x - 1, y - 1.3, 1.1, 0, TAU); c.fill(); c.fillStyle = ink; }
    c.lineWidth = 2; const tilt = o.angry ? 2.6 : o.hurt ? -2 : .6; c.beginPath(); c.moveTo(x - 4.2, y - 7.6 + (s < 0 ? 0 : tilt)); c.lineTo(x + 4.2, y - 7.6 + (s < 0 ? tilt : 0)); c.stroke();
  }
  c.lineWidth = 1.7; c.beginPath(); if (o.hurt) { c.moveTo(45, y + 9); c.quadraticCurveTo(48, y + 6, 51, y + 9); } else { c.moveTo(45.4, y + 6.5); c.quadraticCurveTo(48, y + 9.4, 50.6, y + 6.5); } c.stroke(); c.restore();
}

/* ---------- 墨 ---------- */
function blob(c, x, y, rx, ry, r, rough, n) {
  n = n || 22; const p = []; for (let i = 0; i < n; i++) { const a = i / n * TAU, k = 1 + (r() - .5) * rough; p.push([x + Math.cos(a) * rx * k, y + Math.sin(a) * ry * k]); }
  c.beginPath(); c.moveTo((p[0][0] + p[n - 1][0]) / 2, (p[0][1] + p[n - 1][1]) / 2);
  for (let i = 0; i < n; i++) { const q = p[(i + 1) % n]; c.quadraticCurveTo(p[i][0], p[i][1], (p[i][0] + q[0]) / 2, (p[i][1] + q[1]) / 2); } c.closePath();
}
function wash(c, x, y, rx, ry, r, o) { // 晕、墨体、积墨边
  o = o || {}; const col = o.col || '22,20,26'; c.fillStyle = `rgba(${col},.16)`; blob(c, x, y, rx * 1.14, ry * 1.14, r, .34); c.fill(); c.fillStyle = `rgba(${col},${o.a || .82})`; blob(c, x, y, rx, ry, r, o.rough || .2); c.fill();
  c.strokeStyle = `rgba(${col},.55)`; c.lineWidth = o.edge || 1.4; c.stroke(); c.fillStyle = `rgba(${col},.4)`; blob(c, x + rx * .1, y + ry * .22, rx * .72, ry * .62, r, .3); c.fill();
}
function stroke(c, pts, w0, w1, r, o) { // 毛笔：沿折线铺圆点，粗细渐变；dry 时断续飞白
  o = o || {}; const col = o.col || '22,20,26'; for (let i = 0; i < pts.length - 1; i++) { const [x0, y0] = pts[i], [x1, y1] = pts[i + 1], L = Math.hypot(x1 - x0, y1 - y0), m = Math.max(2, L / 1.1 | 0);
    for (let j = 0; j < m; j++) { const t = j / m, u = (i + t) / (pts.length - 1), w = w0 + (w1 - w0) * u, d = o.dry ? u * o.dry : 0; const x = x0 + (x1 - x0) * t, y = y0 + (y1 - y0) * t;
      if (d > .25) { for (let k = 0; k < 4; k++) if (r() > d * .8) { c.fillStyle = `rgba(${col},${.75 - d * .35})`; c.fillRect(x, y + (k / 3 - .5) * w * 1.8, 2, w * .3); } } else { c.fillStyle = `rgba(${col},${o.a || .85})`; c.beginPath(); c.arc(x + (r() - .5) * .8, y + (r() - .5) * .8, Math.max(.4, w * (.92 + r() * .16)), 0, TAU); c.fill(); } } }
}
const curve = (a, b, d, e, n) => Array.from({ length: n + 1 }, (_, i) => { const t = i / n, u = 1 - t; return [u * u * u * a[0] + 3 * u * u * t * b[0] + 3 * u * t * t * d[0] + t * t * t * e[0], u * u * u * a[1] + 3 * u * u * t * b[1] + 3 * u * t * t * d[1] + t * t * t * e[1]]; });
function eyes(c, x, y, s, d, ang) { for (const k of [-1, 1]) { c.fillStyle = '#fbf6e6'; c.beginPath(); c.ellipse(x + k * d, y, s, s * 1.15, 0, 0, TAU); c.fill(); c.fillStyle = '#c22f1c'; c.beginPath(); c.arc(x + k * d + s * .3, y + s * .1, s * .42, 0, TAU); c.fill(); if (ang) { c.strokeStyle = 'rgba(22,20,26,1)'; c.lineWidth = s * .8; c.beginPath(); c.moveTo(x + k * d * .25, y - s * .5); c.lineTo(x + k * d * 1.9, y - s * 1.5); c.stroke(); } } }
function spatter(c, r, n, x, y, R, col) { for (let i = 0; i < n; i++) { const a = r() * TAU, d = R * (.7 + r() * .5); c.fillStyle = `rgba(${col || '22,20,26'},${.3 + r() * .5})`; c.beginPath(); c.arc(x + Math.cos(a) * d, y + Math.sin(a) * d * .8, .5 + r() * 1.8, 0, TAU); c.fill(); } }

const FOEART = {
  blot(c, r) { wash(c, 50, 62, 25, 24, r); stroke(c, [[50, 42], [54, 32], [49, 22]], 7, 1, r); for (const x of [36, 48, 62]) stroke(c, [[x, 82], [x + (r() - .5) * 4, 92]], 4.5, 2.4, r); spatter(c, r, 9, 50, 62, 30); eyes(c, 54, 59, 5, 9); },
  fox(c, r) { stroke(c, curve([72, 58], [45, 50], [26, 66], [2, 44], 12), 13, 5, r, { dry: 1.1 }); wash(c, 74, 56, 16, 13, r); stroke(c, [[66, 48], [62, 30]], 5, 1, r); stroke(c, [[78, 46], [80, 28]], 5, 1, r); stroke(c, [[86, 58], [97, 62]], 6, 1.5, r); for (const [x, k] of [[36, -8], [48, 6], [66, -6], [76, 9]]) stroke(c, [[x, 66], [x + k, 88]], 3.6, 1.4, r); eyes(c, 77, 54, 3.4, 6, 1); },
  rock(c, r, o) { stroke(c, [[38, 80], [36, 92]], 5, 3, r); stroke(c, [[62, 80], [64, 92]], 5, 3, r); wash(c, 52, 66, 24, 20, r); eyes(c, 58, 68, 4.4, 8, 1);
    if (!o.bare) { const P = [[14, 72], [20, 46], [34, 34], [42, 14], [56, 22], [66, 16], [78, 42], [88, 58], [84, 62], [50, 54], [22, 74]].map(p => [p[0] + (r() - .5) * 2.4, p[1] + (r() - .5) * 2.4]); c.beginPath(); P.forEach((p, i) => i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])); c.closePath(); const g = c.createLinearGradient(20, 14, 80, 72); g.addColorStop(0, '#b9b8b2'); g.addColorStop(1, '#55545a'); c.fillStyle = g; c.fill(); c.strokeStyle = '#17161a'; c.lineWidth = 3; c.lineJoin = 'round'; c.stroke(); c.lineWidth = 1.3; for (let i = 0; i < 17; i++) { const x = 26 + r() * 52, y = 28 + r() * 26; c.beginPath(); c.moveTo(x, y); c.lineTo(x + 3 + r() * 5, y + 7 + r() * 7); c.stroke(); } c.fillStyle = 'rgba(87,128,96,.75)'; for (let i = 0; i < 6; i++) { c.beginPath(); c.arc(28 + r() * 46, 30 + r() * 12, 1.5 + r() * 2, 0, TAU); c.fill(); } } },
  seep(c, r) { c.fillStyle = 'rgba(22,20,26,.22)'; blob(c, 48, 86, 42, 8, r, .3); c.fill(); stroke(c, curve([8, 86], [30, 90], [34, 56], [50, 62], 10).concat(curve([50, 62], [66, 68], [60, 34], [76, 34], 9)), 5, 14, r); wash(c, 77, 35, 14, 13, r); for (let i = 0; i < 4; i++) stroke(c, [[34 + i * 9, 70 - i * 6], [30 + i * 9, 58 - i * 7]], 3, .6, r); eyes(c, 80, 33, 4, 6.5); stroke(c, [[72, 44], [66, 54]], 2, .5, r); },
  crane(c, r, o) { const f = o.f; const up = [[-26, 6], [-6, -4], [-24, -16]][f % 3]; stroke(c, curve([44, 56], [30, 50], [20, 62], [4, 60], 8), 9, 2, r, { dry: .9 }); wash(c, 52, 56, 17, 10, r); for (let i = 0; i < 5; i++) stroke(c, [[52, 54], [40 - i * 3 + r() * 2, 54 + up[0] * (1 - i * .1)], [26 - i * 5, 50 + up[0] * 1.4 + i * 6]], 5, .8, r, { dry: .7 }); stroke(c, curve([64, 54], [78, 50], [70, 30], [82, 28], 8), 5, 3.4, r); wash(c, 84, 27, 6, 5, r); stroke(c, [[88, 28], [100, 32]], 2, .5, r); c.fillStyle = '#d23a22'; c.beginPath(); c.ellipse(83, 22, 4.4, 2.8, 0, 0, TAU); c.fill(); c.fillStyle = '#fbf6e6'; c.beginPath(); c.arc(86, 26, 1.7, 0, TAU); c.fill(); stroke(c, [[42, 62], [24, 78]], 1.5, 1, r); stroke(c, [[46, 64], [32, 82]], 1.5, 1, r); },
  seal(c, r) { stroke(c, [[36, 78], [32, 92]], 4.5, 2.6, r); stroke(c, [[62, 78], [66, 92]], 4.5, 2.6, r); c.save(); c.translate(50, 52); c.rotate((r() - .5) * .04); c.fillStyle = '#8f1d10'; c.fillRect(-25, -27, 52, 56); c.fillStyle = '#cf3a24'; c.fillRect(-28, -30, 52, 56); c.fillStyle = 'rgba(255,240,220,.18)'; c.fillRect(-28, -30, 9, 56); c.strokeStyle = '#fff0da'; c.lineWidth = 2.6; c.strokeRect(-23, -25, 42, 46); c.lineWidth = 3; c.beginPath(); c.moveTo(-15, -15); c.lineTo(11, -15); c.moveTo(-2, -15); c.lineTo(-2, -4); c.moveTo(-15, 14); c.lineTo(11, 14); c.stroke(); for (let i = 0; i < 9; i++) { c.fillStyle = '#f5efdf'; c.beginPath(); c.arc(-28 + r() * 52, r() < .5 ? -30 + r() * 3 : 26 - r() * 3, .6 + r() * 1.5, 0, TAU); c.fill(); } c.restore(); eyes(c, 48, 55, 5, 9, 1); stroke(c, [[26, 24], [48, 12], [72, 24]], 5, 5, r); },
  worm(c, r) { for (let i = 0; i < 6; i++) { const x = 18 + i * 11, y = 74 - Math.sin(i * .9) * 5; wash(c, x, y, 10 + i * .9, 10 + i, r, { a: .6 + i * .05 }); c.strokeStyle = 'rgba(240,235,220,.35)'; c.lineWidth = 1; c.beginPath(); c.arc(x - 2, y, 8 + i, -1.2, 1.2); c.stroke(); for (const s of [-1, 1]) stroke(c, [[x, y + 8], [x + s * 4, 92]], 1.8, .8, r); } stroke(c, curve([80, 64], [88, 50], [92, 46], [99, 48], 6), 1.8, .6, r); stroke(c, curve([76, 62], [78, 46], [84, 38], [92, 36], 6), 1.8, .6, r); eyes(c, 78, 68, 4, 6); },
  larva(c, r) { for (let i = 0; i < 3; i++) wash(c, 34 + i * 14, 78 - i, 9 + i * 1.4, 9 + i * 1.2, r, { a: .7 }); stroke(c, [[66, 70], [76, 58]], 1.6, .6, r); eyes(c, 64, 75, 3.2, 5); },
  turtle(c, r) { for (const x of [22, 40, 58, 72]) stroke(c, [[x, 78], [x + 1, 92]], 6, 4.4, r); wash(c, 84, 62, 12, 10, r); stroke(c, [[70, 68], [82, 63]], 7, 7, r); c.fillStyle = '#26242b'; c.strokeStyle = '#0f0e12'; c.lineWidth = 2; const j = (r() - .5) * 1.4; c.beginPath(); c.moveTo(8, 78); c.lineTo(12, 46 + j); c.quadraticCurveTo(44, 34, 74, 46 - j); c.lineTo(80, 78); c.quadraticCurveTo(44, 86, 8, 78); c.closePath(); c.fill(); c.stroke(); c.fillStyle = '#45424d'; c.beginPath(); c.ellipse(43, 46, 30, 8.5, 0, 0, TAU); c.fill(); c.stroke(); c.fillStyle = '#0c0b10'; c.beginPath(); c.ellipse(43, 47, 24, 6, 0, 0, TAU); c.fill(); c.fillStyle = 'rgba(150,150,190,.5)'; c.beginPath(); c.ellipse(35, 45.4, 9, 1.8, -.1, 0, TAU); c.fill(); c.strokeStyle = 'rgba(232,181,60,.7)'; c.lineWidth = 1.4; c.beginPath(); c.moveTo(16, 66); c.quadraticCurveTo(44, 74, 76, 66); c.stroke(); eyes(c, 87, 59, 3.6, 5.5, 1); },
  tiger(c, r) { stroke(c, curve([20, 58], [4, 50], [2, 26], [16, 18], 10), 6, 3, r); wash(c, 42, 62, 32, 20, r, { col: '46,42,48' }); for (const [x, k] of [[20, -4], [32, 3], [58, -2], [68, 5]]) stroke(c, [[x, 72], [x + k, 92]], 8, 6, r, { col: '36,33,39' }); for (let i = 0; i < 7; i++) stroke(c, [[18 + i * 7.5, 45 + (r() - .5) * 2], [22 + i * 7.5, 56], [18 + i * 7.5, 66]], 3.4, .8, r, { col: '8,7,10' }); wash(c, 76, 48, 20, 19, r, { col: '46,42,48' }); for (const x of [62, 88]) wash(c, x, 30, 6, 6, r); stroke(c, [[70, 34], [82, 34]], 2.6, 2.6, r, { col: '8,7,10' }); stroke(c, [[71, 39], [81, 39]], 2.4, 2.4, r, { col: '8,7,10' }); stroke(c, [[76, 32], [76, 44]], 2.4, 2, r, { col: '8,7,10' }); eyes(c, 77, 48, 5, 9, 1); c.fillStyle = '#c22f1c'; c.beginPath(); c.moveTo(66, 58); c.quadraticCurveTo(78, 54, 92, 58); c.quadraticCurveTo(80, 70, 66, 58); c.fill(); c.fillStyle = '#fbf6e6'; for (const x of [70, 86]) { c.beginPath(); c.moveTo(x - 2.4, 57); c.lineTo(x + 2.4, 57); c.lineTo(x, 65); c.fill(); } },
  mount(c, r, o) { const layer = (P, a, b) => { c.beginPath(); P.forEach((p, i) => { const q = [p[0] + (r() - .5) * 1.8, p[1] + (r() - .5) * 1.8]; i ? c.lineTo(q[0], q[1]) : c.moveTo(q[0], q[1]); }); c.closePath(); const g = c.createLinearGradient(0, 4, 0, 92); g.addColorStop(0, a); g.addColorStop(1, b); c.fillStyle = g; c.fill(); c.strokeStyle = '#17161a'; c.lineWidth = 2; c.lineJoin = 'round'; c.stroke(); };
    layer([[4, 90], [16, 46], [24, 50], [34, 20], [44, 34], [52, 90]], '#c4c4c0', '#77767c'); layer([[46, 90], [56, 38], [66, 26], [74, 40], [82, 36], [97, 90]], '#aeada9', '#605f66'); layer([[14, 92], [26, 54], [38, 34], [50, 4], [60, 28], [70, 50], [86, 92]], o.bare ? '#4b4950' : '#8d8c8c', '#1d1b21'); c.strokeStyle = 'rgba(10,9,12,.75)'; c.lineWidth = 1.2; for (let i = 0; i < 26; i++) { const x = 36 + r() * 30, y = 24 + r() * 56; c.beginPath(); c.moveTo(x, y); c.lineTo(x + (x > 50 ? 5 : -5), y + 9); c.stroke(); } c.fillStyle = 'rgba(247,243,234,.92)'; blob(c, 24, 80, 22, 4, r, .3); c.fill(); blob(c, 76, 84, 20, 4, r, .3); c.fill(); if (o.bare) { c.strokeStyle = '#e8b53c'; c.lineWidth = 2; c.beginPath(); c.moveTo(50, 10); c.lineTo(44, 30); c.lineTo(53, 40); c.lineTo(45, 52); c.stroke(); } eyes(c, 51, 62, 6, 11, 1); },
  dseg(c, r) { stroke(c, [[50, 30], [38, 8], [30, 2]], 8, 1, r); stroke(c, [[60, 32], [56, 10]], 7, 1, r); wash(c, 50, 52, 27, 25, r); c.strokeStyle = 'rgba(200,196,190,.32)'; c.lineWidth = 1.8; for (let y = 42; y < 72; y += 9) for (let x = 34; x < 70; x += 11) { c.beginPath(); c.arc(x + (y % 2) * 5, y, 5.5, .2, Math.PI - .2); c.stroke(); } },
  dhead(c, r) { for (const s of [-1, 1]) stroke(c, curve([44, 34], [38, 18 + s * 6], [26, 14 + s * 8], [12, 18 + s * 12], 10), 4.4, 1, r); for (let i = 0; i < 9; i++) stroke(c, [[34, 38 + i * 4], [14 - r() * 8, 30 + i * 7]], 4, .6, r, { dry: .6 }); wash(c, 52, 50, 26, 19, r); wash(c, 78, 56, 17, 10, r); c.fillStyle = '#c22f1c'; c.beginPath(); c.moveTo(58, 65); c.quadraticCurveTo(76, 62, 94, 66); c.quadraticCurveTo(76, 80, 58, 65); c.fill(); stroke(c, [[56, 72], [76, 79], [90, 74]], 4, 2.5, r); c.fillStyle = '#fbf6e6'; for (const x of [70, 79, 88]) { c.beginPath(); c.moveTo(x - 2.4, 64); c.lineTo(x + 2.4, 64); c.lineTo(x, 71); c.fill(); } stroke(c, curve([90, 52], [104, 42], [96, 26], [108, 20], 10), 1.8, .7, r); stroke(c, curve([88, 62], [104, 70], [100, 84], [112, 86], 10), 1.8, .7, r); c.fillStyle = '#ffd35c'; c.beginPath(); c.ellipse(60, 43, 7, 5.6, -.2, 0, TAU); c.fill(); c.fillStyle = '#17161a'; c.beginPath(); c.ellipse(62, 43, 2, 4.6, 0, 0, TAU); c.fill(); stroke(c, [[50, 38], [62, 34], [72, 40]], 3.4, 2, r); wash(c, 91, 48, 4, 3, r); }
};

/* ---------- 贴图缓存 ---------- */
let cache = new Map();
function sprite(key, px, fn) {
  const k = key + '@' + px; let s = cache.get(k); if (s) return s;
  if (cache.size > 520) cache = new Map([...cache].slice(260));
  s = document.createElement('canvas'); s.width = s.height = Math.ceil(px * 1.4); const c = s.getContext('2d'); c.scale(px / 100, px / 100); c.translate(20, 20); fn(c); cache.set(k, s); return s;
}
// 贴图四周各留 20% 空白，(x, y) 是 100 单位格子的中心
function put(c, s, x, y, size) { c.drawImage(s, x - size * .7, y - size * .7, size * 1.4, size * 1.4); }
const ware = (comps, px, o) => sprite('w' + comps + (o.raw ? 'r' : '') + (o.stage || 0) + (o.crack || 0) + (o.gold || 0), px, c => drawWare(c, comps, o));
const foe = (type, px, f, o) => sprite('f' + type + f + (o.bare ? 'b' : '') + (o.el ? 'e' : ''), px, c => {
  FOEART[type](c, rng(hash(type) + f * 77), { ...o, f });
  if (o.el) { c.globalCompositeOperation = 'source-atop'; c.fillStyle = 'rgba(190,38,18,.42)'; c.fillRect(-20, -20, 140, 140); c.globalCompositeOperation = 'source-over'; }
});
root.Art = { drawWare, drawFace, ware, foe, put, shapeOf, BODY, GLAZE, wash, blob, stroke, curve, eyes, spatter, rng, hash, TAU, clear() { cache.clear(); } };
})(window);
