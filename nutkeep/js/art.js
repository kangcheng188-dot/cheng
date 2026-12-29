/* 坚果要塞:原创矢量角色与场景。全部用 Canvas 路径绘制,并缓存成位图。 */
(function (root) {
  'use strict';
  const NK = root.NK;
  const TAU = Math.PI * 2;
  const INK = '#2a1a12';

  // 旧版 iPad / iPhone 的浏览器没有 roundRect,这里补上。
  const proto = root.CanvasRenderingContext2D && root.CanvasRenderingContext2D.prototype;
  if (proto && !proto.roundRect) {
    proto.roundRect = function (x, y, w, h, radii) {
      const [a, b = a, c = a, d = b] = [].concat(radii);
      this.moveTo(x + a, y);
      this.arcTo(x + w, y, x + w, y + h, b);
      this.arcTo(x + w, y + h, x, y + h, c);
      this.arcTo(x, y + h, x, y, d);
      this.arcTo(x, y, x + w, y, a);
      this.closePath();
    };
  }

  /* ---------- 基础图形 ---------- */
  function ell(c, x, y, rx, ry, fill, stroke, lw, rot) {
    c.beginPath(); c.ellipse(x, y, rx, ry, rot || 0, 0, TAU);
    if (fill) { c.fillStyle = fill; c.fill(); }
    if (stroke) { c.strokeStyle = stroke; c.lineWidth = lw || 3; c.stroke(); }
  }
  function poly(c, pts, fill, stroke, lw) {
    c.beginPath(); c.moveTo(pts[0], pts[1]);
    for (let i = 2; i < pts.length; i += 2) c.lineTo(pts[i], pts[i + 1]);
    c.closePath();
    if (fill) { c.fillStyle = fill; c.fill(); }
    if (stroke) { c.strokeStyle = stroke; c.lineWidth = lw || 3; c.lineJoin = 'round'; c.stroke(); }
  }
  function line(c, pts, color, lw) {
    c.beginPath(); c.moveTo(pts[0], pts[1]);
    for (let i = 2; i < pts.length; i += 2) c.lineTo(pts[i], pts[i + 1]);
    c.strokeStyle = color; c.lineWidth = lw; c.lineCap = 'round'; c.lineJoin = 'round'; c.stroke();
  }
  function grad(c, x, y, r, inner, outer) {
    const g = c.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r * 1.15);
    g.addColorStop(0, inner); g.addColorStop(1, outer);
    return g;
  }
  const shine = (c, x, y, rx, ry) => ell(c, x, y, rx, ry, 'rgba(255,255,255,.35)', null, 0, -0.6);

  function face(c, x, y, s, mood) {
    const gap = 11 * s, r = 6.5 * s;
    for (const d of [-1, 1]) {
      ell(c, x + d * gap, y, r, r * 1.1, '#fff', INK, 2 * s);
      ell(c, x + d * gap + 2 * s, y + 1 * s, r * 0.5, r * 0.55, INK);
      ell(c, x + d * gap + 3.2 * s, y - 1 * s, r * 0.16, r * 0.16, '#fff');
    }
    if (mood === 'angry') {
      line(c, [x - gap - 7 * s, y - 11 * s, x - gap + 6 * s, y - 6 * s], INK, 3 * s);
      line(c, [x + gap + 7 * s, y - 11 * s, x + gap - 6 * s, y - 6 * s], INK, 3 * s);
    }
    c.beginPath();
    if (mood === 'happy') c.arc(x + s, y + 9 * s, 6 * s, 0.15 * Math.PI, 0.85 * Math.PI);
    else if (mood === 'worried') c.arc(x, y + 17 * s, 5 * s, 1.2 * Math.PI, 1.8 * Math.PI);
    else { c.moveTo(x - 5 * s, y + 13 * s); c.quadraticCurveTo(x, y + 11 * s, x + 7 * s, y + 12 * s); }
    c.strokeStyle = INK; c.lineWidth = 2.6 * s; c.lineCap = 'round'; c.stroke();
  }

  /* ---------- 坚果外壳 ---------- */
  function walnutBody(c, x, y, r, light, dark) {
    c.beginPath();
    for (let i = 0; i <= 64; i++) {
      const a = i / 64 * TAU, k = 1 + 0.055 * Math.sin(a * 11);
      const px = x + Math.cos(a) * r * k, py = y + Math.sin(a) * r * 1.02 * k;
      i ? c.lineTo(px, py) : c.moveTo(px, py);
    }
    c.fillStyle = grad(c, x, y, r, light, dark); c.fill();
    c.strokeStyle = INK; c.lineWidth = 3; c.stroke();
    c.globalAlpha = 0.45;
    for (const d of [-1, 1]) {
      line(c, [x + d * r * 0.55, y - r * 0.55, x + d * r * 0.75, y - r * 0.2, x + d * r * 0.55, y + r * 0.1, x + d * r * 0.72, y + r * 0.45], '#5a3416', 3);
      line(c, [x + d * r * 0.2, y + r * 0.6, x + d * r * 0.4, y + r * 0.82], '#5a3416', 3);
    }
    line(c, [x, y + r * 0.55, x + 2, y + r * 0.95], '#5a3416', 3);
    c.globalAlpha = 1;
    shine(c, x - r * 0.4, y - r * 0.45, r * 0.22, r * 0.13);
  }

  function hazelBody(c, x, y, r, light, dark) {
    c.beginPath();
    c.moveTo(x, y - r * 1.12);
    c.bezierCurveTo(x + r * 0.5, y - r, x + r * 1.08, y - r * 0.45, x + r, y + r * 0.2);
    c.bezierCurveTo(x + r * 0.9, y + r * 1.15, x - r * 0.9, y + r * 1.15, x - r, y + r * 0.2);
    c.bezierCurveTo(x - r * 1.08, y - r * 0.45, x - r * 0.5, y - r, x, y - r * 1.12);
    c.fillStyle = grad(c, x, y, r, light, dark); c.fill();
    c.strokeStyle = INK; c.lineWidth = 3; c.stroke();
    shine(c, x - r * 0.45, y - r * 0.2, r * 0.18, r * 0.3);
  }

  function husk(c, x, y, r, color) {
    const pts = [x - r, y + 8];
    for (let i = 0; i <= 6; i++) {
      const px = x - r + (2 * r) * i / 6;
      pts.push(px, y - 6 - Math.sin(Math.PI * i / 6) * 12);
      if (i < 6) pts.push(px + r / 6, y + 3 - Math.sin(Math.PI * (i + 0.5) / 6) * 8);
    }
    pts.push(x + r, y + 8, x, y - 1);
    poly(c, pts, color, INK, 2.5);
    line(c, [x, y - 16, x + 4, y - 26], '#6b4a22', 4);
  }

  function slingshot(c, x, y, band, wood) {
    line(c, [x, y + 26, x, y + 4, x - 10, y - 12], wood, 6);
    line(c, [x, y + 4, x + 10, y - 12], wood, 6);
    line(c, [x - 10, y - 12, x - 22, y + 2, x + 10, y - 12], band, 3);
    ell(c, x - 21, y + 1, 5, 5, '#8a5a2b', INK, 2);
  }

  function peanutBody(c, x, y, s, light, dark) {
    c.beginPath();
    c.moveTo(x, y - 46 * s);
    c.bezierCurveTo(x + 32 * s, y - 46 * s, x + 31 * s, y - 12 * s, x + 18 * s, y - 4 * s);
    c.bezierCurveTo(x + 40 * s, y + 8 * s, x + 36 * s, y + 44 * s, x, y + 44 * s);
    c.bezierCurveTo(x - 36 * s, y + 44 * s, x - 40 * s, y + 8 * s, x - 18 * s, y - 4 * s);
    c.bezierCurveTo(x - 31 * s, y - 12 * s, x - 32 * s, y - 46 * s, x, y - 46 * s);
    c.fillStyle = grad(c, x, y, 40 * s, light, dark); c.fill();
    c.strokeStyle = INK; c.lineWidth = 3; c.stroke();
    c.fillStyle = 'rgba(110,70,30,.35)';
    for (const [dx, dy] of [[-18, -30], [16, -34], [-24, 22], [22, 18], [-6, 38], [12, 36], [-14, 2], [14, 4]]) {
      c.beginPath(); c.arc(x + dx * s, y + dy * s, 2.2 * s, 0, TAU); c.fill();
    }
  }

  function almondBody(c, x, y, r, light, dark) {
    c.beginPath();
    c.moveTo(x + 4, y - r * 1.4);
    c.bezierCurveTo(x + r, y - r * 0.6, x + r * 1.15, y + r, x, y + r * 1.1);
    c.bezierCurveTo(x - r * 1.15, y + r, x - r * 0.85, y - r * 0.6, x + 4, y - r * 1.4);
    c.fillStyle = grad(c, x, y, r, light, dark); c.fill();
    c.strokeStyle = INK; c.lineWidth = 3; c.stroke();
    c.globalAlpha = 0.3;
    for (const d of [-0.55, 0.55]) line(c, [x + d * r * 0.3, y - r * 0.85, x + d * r, y + r * 0.1, x + d * r * 0.8, y + r * 0.75], '#6b3a14', 2.5);
    c.globalAlpha = 1;
  }

  function cashewBody(c, x, y, s, light, dark) {
    c.beginPath();
    c.moveTo(x - 6 * s, y - 40 * s);
    c.bezierCurveTo(x + 30 * s, y - 46 * s, x + 44 * s, y - 2 * s, x + 26 * s, y + 24 * s);
    c.bezierCurveTo(x + 10 * s, y + 46 * s, x - 32 * s, y + 46 * s, x - 34 * s, y + 24 * s);
    c.bezierCurveTo(x - 34 * s, y + 6 * s, x - 8 * s, y + 18 * s, x - 4 * s, y + 2 * s);
    c.bezierCurveTo(x, y - 14 * s, x - 30 * s, y - 32 * s, x - 6 * s, y - 40 * s);
    c.fillStyle = grad(c, x, y, 40 * s, light, dark); c.fill();
    c.strokeStyle = INK; c.lineWidth = 3; c.stroke();
    shine(c, x + 18 * s, y - 22 * s, 5 * s, 11 * s);
  }

  function flameTuft(c, x, y, s) {
    for (const [k, col] of [[1, '#ff5a1f'], [0.68, '#ffa31f'], [0.38, '#ffe66b']]) {
      c.beginPath();
      c.moveTo(x - 15 * s * k, y);
      c.bezierCurveTo(x - 22 * s * k, y - 20 * s * k, x - 2 * s, y - 18 * s * k, x - 4 * s, y - 36 * s * k);
      c.bezierCurveTo(x + 10 * s * k, y - 24 * s * k, x + 8 * s * k, y - 14 * s * k, x + 16 * s * k, y - 24 * s * k);
      c.bezierCurveTo(x + 22 * s * k, y - 8 * s * k, x + 14 * s * k, y, x, y + 3);
      c.fillStyle = col; c.fill();
    }
  }

  function flake(c, x, y, r, color) {
    for (let i = 0; i < 3; i++) {
      const a = i * Math.PI / 3;
      line(c, [x - Math.cos(a) * r, y - Math.sin(a) * r, x + Math.cos(a) * r, y + Math.sin(a) * r], color, 3);
    }
  }

  function helmet(c, x, y, r, metal, plume) {
    if (plume) {
      c.beginPath(); c.moveTo(x, y - r * 0.62);
      c.quadraticCurveTo(x - r * 0.2, y - r * 1.35, x - r * 0.95, y - r * 0.85);
      c.quadraticCurveTo(x - r * 0.35, y - r * 0.85, x - 4, y - r * 0.52);
      c.fillStyle = plume; c.fill(); c.strokeStyle = INK; c.lineWidth = 2.5; c.stroke();
    }
    c.beginPath();
    c.arc(x, y, r * 0.82, Math.PI * 1.02, Math.PI * 1.98);
    c.quadraticCurveTo(x, y - r * 0.3, x - r * 0.82, y - r * 0.05);
    c.fillStyle = metal; c.fill(); c.strokeStyle = INK; c.lineWidth = 3; c.stroke();
    for (const d of [-0.5, 0, 0.5]) ell(c, x + d * r, y - r * 0.42 - (d ? 0 : 5), 2.5, 2.5, '#eef4ff');
  }

  function wheel(c, x, y, r) {
    ell(c, x, y, r, r, '#7a5230', INK, 3);
    for (let i = 0; i < 4; i++) {
      const a = i * Math.PI / 4;
      line(c, [x - Math.cos(a) * r * 0.8, y - Math.sin(a) * r * 0.8, x + Math.cos(a) * r * 0.8, y + Math.sin(a) * r * 0.8], '#3f2a16', 2);
    }
    ell(c, x, y, 3, 3, '#d9b36b', INK, 1.5);
  }

  function coconutBall(c, x, y, r) {
    ell(c, x, y, r, r, grad(c, x, y, r, '#a9764a', '#5c3a20'), INK, 3);
    for (let i = 0; i < 18; i++) {
      const a = i * 2.4, d = r * (0.62 + (i % 4) * 0.09);
      line(c, [x + Math.cos(a) * d, y + Math.sin(a) * d, x + Math.cos(a) * (d + 7), y + Math.sin(a) * (d + 7) - 2], '#3d2613', 1.6);
    }
  }

  function burrBody(c, x, y, r, outer, inner, tip) {
    const pts = [];
    for (let i = 0; i < 40; i++) {
      const a = i / 40 * TAU, k = i % 2 ? 0.98 : 1.3;
      pts.push(x + Math.cos(a) * r * k, y + Math.sin(a) * r * k);
    }
    poly(c, pts, outer, INK, 2.5);
    ell(c, x, y, r * 0.95, r * 0.95, grad(c, x, y, r, inner, outer));
    for (let i = 0; i < 14; i++) {
      const a = i * 2.39, d = r * 0.82;
      line(c, [x + Math.cos(a) * d * 0.85, y + Math.sin(a) * d * 0.85, x + Math.cos(a) * d * 1.08, y + Math.sin(a) * d * 1.08], tip, 2.5);
    }
  }

  function crown(c, x, y, w) {
    poly(c, [x - w, y, x - w * 1.12, y - 26, x - w * 0.5, y - 12, x, y - 32, x + w * 0.5, y - 12, x + w * 1.12, y - 26, x + w, y], '#ffd33d', INK, 3);
    for (const [dx, col] of [[-w * 0.55, '#e8455a'], [0, '#3fa9f5'], [w * 0.55, '#e8455a']]) ell(c, x + dx, y - 6, 3.6, 3.6, col, INK, 1.5);
  }

  /* ---------- 守卫(原点在格子中心) ---------- */
  const UNIT_ART = {
    hazel(c) {
      hazelBody(c, -6, 8, 32, '#e6ae6c', '#9c5f2a');
      husk(c, -6, -20, 25, '#8fbf4d');
      face(c, -6, 6, 1, 'angry');
      slingshot(c, 34, 6, '#e0473c', '#7b4f27');
    },
    walnut(c) {
      walnutBody(c, 0, 6, 38, '#dcae74', '#8a5a2c');
      face(c, 3, 8, 1, 'angry');
      helmet(c, 0, -5, 39, '#9fadc0', '#d9413b');
    },
    burr(c) {
      burrBody(c, 0, 6, 31, '#6f9a34', '#a9cc58', '#e9f2b4');
      ell(c, 2, 10, 23, 21, grad(c, 2, 10, 22, '#b8713c', '#6e3a18'), INK, 3);
      face(c, 3, 7, 0.82, 'angry');
    },
    peanut(c) {
      peanutBody(c, 0, 0, 1, '#f2cf94', '#bd8b4c');
      face(c, 1, -26, 0.72, 'happy');
      face(c, 1, 14, 0.85, 'angry');
      poly(c, [-24, -40, 25, -40, 26, -33, -25, -33], '#e0473c', INK, 2);
      line(c, [-24, -37, -36, -30], '#e0473c', 4);
      ell(c, 34, -8, 8, 6, '#6b4a22', INK, 2);
    },
    coconut(c) {
      line(c, [-34, 40, -8, 8, 22, 40], '#8a5a2b', 7);
      line(c, [-36, 40, 30, 40], '#8a5a2b', 7);
      line(c, [-8, 8, 26, -6], '#a8743d', 7);
      wheel(c, -30, 38, 10); wheel(c, 24, 38, 10);
      coconutBall(c, -12, -8, 27);
      face(c, -9, -10, 0.85, 'angry');
      ell(c, 30, -12, 11, 9, '#5c3a20', INK, 3);
    },
    almond(c) {
      almondBody(c, 0, 6, 29, '#f0c690', '#a96f37');
      face(c, 3, 2, 0.95, 'happy');
      for (const [x, r] of [[-19, -0.5], [2, 0], [22, 0.5]]) ell(c, x, 30, 15, 7, '#4fd1a5', INK, 2.5, r);
      flake(c, -30, -26, 9, '#bdf0ff');
      ell(c, 30, 6, 7, 7, '#a8ecff', INK, 2);
    },
    pine(c) {
      ell(c, 0, 8, 29, 34, '#6b4020', INK, 3);
      for (let row = 0; row < 5; row++) {
        const y = -18 + row * 13, w = 27 - Math.abs(row - 2) * 4;
        for (let x = -w + (row % 2) * 6; x <= w - 4; x += 13) {
          poly(c, [x - 8, y, x, y + 12, x + 8, y, x, y + 3], '#a86a34', '#4b2b12', 2);
        }
      }
      face(c, 1, 6, 0.9, 'worried');
      line(c, [0, -27, 6, -40, 16, -42], '#d9c9a3', 4);
      flameTuft(c, 18, -40, 0.45);
    },
    chili(c) {
      cashewBody(c, 0, 6, 1, '#ff8a5c', '#c2321f');
      face(c, 13, 0, 0.85, 'angry');
      flameTuft(c, 2, -32, 0.85);
    },

    turret(c) {
      poly(c, [-40, 30, 34, 30, 42, 44, -48, 44], '#56606e', INK, 3);
      for (const x of [-34, -14, 6, 26]) ell(c, x, 39, 7, 7, '#2e343d', '#9fadc0', 2);
      walnutBody(c, -6, 0, 34, '#dcae74', '#8a5a2c');
      face(c, -8, 2, 0.95, 'angry');
      poly(c, [14, -4, 46, -9, 46, 11, 14, 14], '#7d8a9d', INK, 3);
      ell(c, 46, 1, 6, 11, '#3a414d', INK, 3);
      helmet(c, -6, -9, 36, '#9fadc0', null);
      poly(c, [-6, -46, 0, -34, -12, -34], '#ffd33d', INK, 2);
    },
    gatling(c) {
      peanutBody(c, -10, 0, 0.98, '#f2cf94', '#bd8b4c');
      face(c, -10, -26, 0.72, 'angry');
      for (const y of [-2, 10, 22]) {
        poly(c, [6, y, 46, y, 46, y + 9, 6, y + 9], '#8d99ab', INK, 2.5);
        ell(c, 46, y + 4.5, 3.5, 5, '#333a46');
      }
      ell(c, 8, 14, 12, 18, '#56606e', INK, 3);
      helmet(c, -10, -28, 26, '#6f8f3e', null);
    },
    frostgun(c) {
      hazelBody(c, -6, 8, 32, '#e3f3ff', '#6ea6cf');
      face(c, -6, 6, 1, 'angry');
      for (const [x, h] of [[-24, 24], [-8, 36], [9, 26]]) poly(c, [x - 8, -18, x, -18 - h, x + 8, -18], '#bff0ff', '#2f6f95', 2.5);
      slingshot(c, 34, 6, '#4fc3f7', '#3d6f8f');
      flake(c, -34, 30, 8, '#fff');
    },
    flame(c) {
      hazelBody(c, -6, 8, 32, '#ffb26b', '#b53c1c');
      face(c, -6, 8, 1, 'angry');
      flameTuft(c, -6, -20, 1.15);
      slingshot(c, 34, 6, '#ffd33d', '#5a2a16');
    },
    fortress(c) {
      for (let i = 0; i < 16; i++) {
        const a = i / 16 * TAU;
        poly(c, [Math.cos(a - 0.14) * 36, 4 + Math.sin(a - 0.14) * 36, Math.cos(a) * 54, 4 + Math.sin(a) * 50,
          Math.cos(a + 0.14) * 36, 4 + Math.sin(a + 0.14) * 36], '#c9d3df', INK, 2.5);
      }
      walnutBody(c, 0, 4, 38, '#c99a64', '#6f441f');
      face(c, 3, 8, 1.05, 'angry');
      helmet(c, 0, -7, 39, '#5f7338', '#a9cc58');
    },
    bastion(c) {
      line(c, [-30, -14, -6, -40, 30, -34], '#8a5a2b', 7);
      coconutBall(c, 34, -32, 13);
      walnutBody(c, 0, -2, 29, '#dcae74', '#8a5a2c');
      face(c, 3, -4, 0.85, 'angry');
      poly(c, [-42, 8, -30, 8, -30, 17, -15, 17, -15, 8, -3, 8, -3, 17, 10, 17, 10, 8, 23, 8, 23, 17, 33, 17, 33, 8, 42, 8, 34, 44, -34, 44], '#7a4f2c', INK, 3);
      for (const x of [-22, 0, 20]) line(c, [x, 24, x + 6, 38], '#4d2f17', 3);
    },
    icewarden(c) {
      walnutBody(c, -4, 6, 37, '#cfe9ff', '#5b89ad');
      face(c, -4, 2, 1, 'angry');
      helmet(c, -4, -5, 38, '#bff0ff', '#4fc3f7');
      poly(c, [14, 8, 46, 2, 46, 30, 31, 46, 16, 32], 'rgba(190,240,255,.92)', '#2f6f95', 3);
      flake(c, 30, 21, 10, '#2f6f95');
    },
    mine(c) {
      walnutBody(c, 0, 8, 36, '#c98a5a', '#7a3b22');
      c.save(); c.beginPath(); c.arc(0, 8, 35, 0, TAU); c.clip();
      poly(c, [-40, 22, 40, 22, 40, 36, -40, 36], '#ffd33d', INK, 2);
      for (let x = -40; x < 40; x += 18) poly(c, [x, 36, x + 9, 22, x + 17, 22, x + 8, 36], INK);
      c.restore();
      face(c, 2, 0, 1, 'worried');
      line(c, [0, -28, 8, -40, 20, -40], '#d9c9a3', 4);
      flameTuft(c, 22, -38, 0.5);
    },
    cannon(c) {
      poly(c, [-36, 14, 20, 18, 28, 36, -40, 36], '#7a4f2c', INK, 3);
      c.save(); c.translate(0, -2); c.rotate(-0.28);
      poly(c, [-20, -20, 40, -15, 40, 15, -20, 22], '#6d4a2c', INK, 3);
      ell(c, 41, 0, 8, 18, '#2c1c10', INK, 3);
      poly(c, [12, -18, 20, -17, 20, 18, 12, 19], '#ffb02e', INK, 2);
      c.restore();
      coconutBall(c, -20, -2, 26);
      face(c, -18, -5, 0.82, 'angry');
      wheel(c, -20, 34, 14); wheel(c, 14, 36, 11);
      flameTuft(c, -30, -24, 0.55);
    },
    lava(c) {
      burrBody(c, 0, 6, 32, '#3b2622', '#6a4034', '#ff8a2a');
      for (const p of [[-24, -6, -12, 2, -18, 16], [20, -12, 14, 0, 24, 10], [-6, 26, 4, 34, 0, 40]]) line(c, p, '#ffb02e', 4);
      ell(c, 1, 8, 20, 19, grad(c, 1, 8, 20, '#ffd66b', '#e2461c'), INK, 3);
      face(c, 2, 5, 0.75, 'angry');
      flameTuft(c, 0, -30, 0.8);
    },
    legion(c) {
      for (const [x, y, s] of [[-28, 10, 0.62], [27, 12, 0.6], [0, 2, 0.92]]) {
        peanutBody(c, x, y, s, '#f2cf94', '#bd8b4c');
        face(c, x + 1, y + 6 * s, 0.75 * s + 0.08, 'angry');
        helmet(c, x, y - 24 * s, 26 * s, '#6f8f3e', null);
      }
      line(c, [-44, 40, -44, -34], '#7b4f27', 4);
      poly(c, [-44, -34, -20, -28, -44, -20], '#e0473c', INK, 2);
    },
    yinyang(c) {
      almondBody(c, -17, 10, 22, '#e3f3ff', '#5f9cc8');
      face(c, -16, 6, 0.68, 'happy');
      flake(c, -28, -28, 9, '#bff0ff');
      cashewBody(c, 20, 10, 0.72, '#ff8a5c', '#c2321f');
      face(c, 29, 5, 0.6, 'angry');
      flameTuft(c, 20, -18, 0.65);
    },
    king(c) {
      c.beginPath(); c.moveTo(-26, -20); c.quadraticCurveTo(-60, 14, -50, 44); c.lineTo(30, 44); c.quadraticCurveTo(46, 10, 24, -20);
      c.fillStyle = '#b5213a'; c.fill(); c.strokeStyle = INK; c.lineWidth = 3; c.stroke();
      walnutBody(c, 0, 8, 37, '#fff0a0', '#c98e12');
      face(c, 3, 8, 1.05, 'angry');
      crown(c, 1, -23, 24);
      ell(c, -30, 16, 3, 3, '#fff'); ell(c, 30, -6, 2.5, 2.5, '#fff');
    },
  };

  /* ---------- 敌人(脚底约在 y=+42,朝左) ---------- */
  function legs(c, xs, y, len, phase, color, w) {
    xs.forEach((x, i) => {
      const s = Math.sin(phase * TAU + i * Math.PI);
      line(c, [x, y, x + s * 7, y + len - Math.max(0, s) * 5], color, w);
    });
  }

  const FOE_ART = {
    vole(c, p) {
      line(c, [28, 22, 46, 16, 52, -2], '#c98f8f', 5);
      legs(c, [-10, 14], 26, 15, p, '#5a3f2e', 7);
      ell(c, 6, 14, 30, 23, grad(c, 6, 14, 28, '#a98567', '#6e503b'), INK, 3);
      ell(c, -18, -6, 23, 20, '#9a785c', INK, 3);
      ell(c, -6, -24, 9, 10, '#9a785c', INK, 3); ell(c, -6, -24, 4, 5, '#e6a9a9');
      poly(c, [-41, -14, -2, -16, -2, -3, -38, 0], '#2b2430', INK, 2);
      ell(c, -28, -8, 4.5, 4, '#ffe66b'); ell(c, -12, -9, 4.5, 4, '#ffe66b');
      ell(c, -40, 2, 4.5, 4, '#3a2420');
      poly(c, [-28, 9, -2, 9, 4, 20, -10, 16], '#d9413b', INK, 2.5);
    },
    ant(c, p) {
      for (const x of [-10, 2, 14]) {
        const s = Math.sin(p * TAU + x);
        line(c, [x, 24, x - 8 + s * 5, 32, x - 10 + s * 8, 41], '#2b120e', 3);
        line(c, [x, 24, x + 8 - s * 5, 32, x + 10 - s * 8, 41], '#2b120e', 3);
      }
      ell(c, 19, 21, 15, 12, '#8e2f22', INK, 2.5);
      ell(c, 1, 23, 9, 8, '#a63a2a', INK, 2.5);
      ell(c, -15, 16, 13, 12, '#8e2f22', INK, 2.5);
      line(c, [-18, 7, -24, -6, -32, -5], '#2b120e', 2.5);
      line(c, [-10, 6, -12, -9, -20, -12], '#2b120e', 2.5);
      ell(c, -21, 13, 3.5, 3.5, '#ffe66b');
    },
    snail(c, p) {
      const k = Math.sin(p * TAU) * 3;
      poly(c, [-38 - k, 42, -34, 14, -20, 10, -12, 30, 40 + k, 34, 46 + k, 42], '#a8b98a', INK, 3);
      for (const [x, y] of [[-35, -8], [-20, -10]]) { line(c, [-27, 16, x, y], '#a8b98a', 5); ell(c, x, y, 6, 6, '#fff', INK, 2); ell(c, x - 2, y, 2.5, 2.5, INK); }
      ell(c, 12, 8, 33, 30, grad(c, 12, 8, 31, '#c4ccd8', '#55606f'), INK, 3.5);
      c.beginPath();
      for (let a = 0; a < TAU * 2.1; a += 0.2) c.lineTo(12 + Math.cos(a) * (24 - a * 1.7), 8 + Math.sin(a) * (22 - a * 1.6));
      c.strokeStyle = '#3f4956'; c.lineWidth = 3; c.stroke();
      for (let i = 0; i < 8; i++) ell(c, 12 + Math.cos(i * 0.785) * 28, 8 + Math.sin(i * 0.785) * 25, 2.6, 2.6, '#e8eef6');
    },
    hopper(c, p) {
      const s = Math.sin(p * TAU) * 5;
      line(c, [8, 14, 34, -8 + s, 40, 41], '#3f7d2a', 7);
      legs(c, [-18, -2], 22, 19, p, '#3f7d2a', 4);
      ell(c, 6, 12, 31, 15, grad(c, 6, 12, 28, '#a6e06a', '#4b8f2c'), INK, 3, -0.1);
      ell(c, -24, 0, 17, 18, '#7fc24a', INK, 3);
      line(c, [-24, -16, -18, -34, -4, -38], '#2f5e1f', 2.5);
      poly(c, [-42, -8, -10, -10, -10, -5, -42, -3], '#5a3a22', INK, 1.5);
      for (const x of [-33, -19]) { ell(c, x, -4, 8, 8, '#9fe3ff', INK, 3); ell(c, x - 2, -5, 3, 3, INK); }
      line(c, [-36, 10, -28, 9], INK, 2.5);
    },
    moth(c, p) {
      const f = 0.55 + 0.45 * Math.abs(Math.sin(p * Math.PI));
      for (const d of [-1, 1]) {
        c.save(); c.translate(4, -8); c.scale(d, f);
        ell(c, 26, -16, 28, 19, '#7c5aa6', INK, 3, -0.45);
        ell(c, 20, 10, 19, 14, '#66468c', INK, 3, 0.4);
        ell(c, 30, -18, 8, 9, '#ffd33d', INK, 2); ell(c, 30, -18, 3, 5, INK);
        c.restore();
      }
      ell(c, 4, -2, 11, 24, '#3d2b52', INK, 3);
      for (const y of [2, 10, 18]) line(c, [-5, y, 13, y], '#b69ad6', 2.5);
      line(c, [0, -24, -12, -40], INK, 2.5); line(c, [8, -24, 16, -40], INK, 2.5);
      ell(c, -1, -14, 4, 5, '#ff5d5d'); ell(c, 9, -14, 4, 5, '#ff5d5d');
    },
    mole(c, p) {
      legs(c, [-12, 14], 28, 13, p, '#3a2b30', 8);
      ell(c, 4, 12, 29, 27, grad(c, 4, 12, 27, '#77606a', '#40303a'), INK, 3);
      ell(c, -24, 10, 17, 14, '#8a7079', INK, 3);
      ell(c, -40, 8, 7, 6, '#ff8fa3', INK, 2);
      line(c, [-30, 2, -24, 1], INK, 3);
      poly(c, [-22, 30, -36, 36, -34, 28, -40, 24, -20, 20], '#e8c2b0', INK, 2);
      c.beginPath(); c.arc(-8, -4, 22, Math.PI, TAU); c.closePath();
      c.fillStyle = '#f2b521'; c.fill(); c.strokeStyle = INK; c.lineWidth = 3; c.stroke();
      ell(c, -24, -13, 7, 7, '#fff8c4', INK, 2.5);
    },
    toad(c, p) {
      const s = Math.sin(p * TAU) * 2;
      legs(c, [-14, 16], 30, 11, p, '#5c6e2f', 9);
      ell(c, 2, 16 + s, 33, 26, grad(c, 2, 16, 30, '#b4c46a', '#68792f'), INK, 3);
      c.beginPath(); c.moveTo(-30, 4 + s); c.quadraticCurveTo(-18, -46 + s, 6, -34 + s); c.quadraticCurveTo(34, -18, 34, 22); c.quadraticCurveTo(12, -8, -30, 4 + s);
      c.fillStyle = '#6a3f8f'; c.fill(); c.strokeStyle = INK; c.lineWidth = 3; c.stroke();
      for (const x of [-22, -4]) { ell(c, x, -2 + s, 8, 8, '#f4e27a', INK, 2.5); line(c, [x - 4, -2 + s, x + 4, -2 + s], INK, 3); }
      line(c, [-26, 16 + s, -12, 20 + s, 4, 15 + s], INK, 2.5);
      line(c, [-36, 40, -34, -20], '#7b4f27', 5);
      ell(c, -34, -26, 9, 9, '#8dffb4', INK, 2.5); ell(c, -37, -29, 3, 3, '#fff');
    },
    crow(c, p) {
      const f = Math.sin(p * TAU);
      poly(c, [20, 6, 46, 0, 42, 12, 48, 20, 20, 16], '#1f1b2b', INK, 2);
      ell(c, 4, 6, 25, 18, grad(c, 4, 6, 23, '#4d4766', '#1f1b2b'), INK, 3);
      poly(c, [-4, 2, 30, -4 - f * 32, 24, 4 - f * 18, 36, 2 - f * 14, 16, 12], '#332e48', INK, 2.5);
      ell(c, -20, -6, 15, 14, '#2d2840', INK, 3);
      poly(c, [-32, -10, -52, -2, -32, 3], '#ffab2e', INK, 2.5);
      ell(c, -24, -9, 5, 5, '#fff', INK, 1.5); ell(c, -25, -9, 2.2, 2.2, '#d92f2f');
      line(c, [-2, 23, -8, 34], '#ffab2e', 3.5); line(c, [10, 23, 8, 34], '#ffab2e', 3.5);
    },
    mantis(c, p) {
      const s = Math.sin(p * TAU);
      legs(c, [0, 18], 20, 22, p, '#2f7a4a', 4);
      ell(c, 18, 18, 24, 11, '#57b86f', INK, 3, 0.25);
      poly(c, [-6, 20, -16, -18, -4, -20, 10, 14], '#6fd08a', INK, 3);
      poly(c, [-34, -26, -14, -42, 2, -24, -14, -16], '#7fe09a', INK, 3);
      ell(c, -22, -28, 5.5, 7, '#ff6b4a', INK, 2); ell(c, -5, -30, 5.5, 7, '#ff6b4a', INK, 2);
      line(c, [-14, -42, -26, -56], INK, 2); line(c, [-8, -42, -2, -58], INK, 2);
      for (const d of [0, 1]) {
        const y = -6 + d * 10 + s * (d ? -4 : 4);
        line(c, [-8, y, -26, y + 12], '#2f7a4a', 5);
        poly(c, [-24, y + 14, -48, y - 16, -34, y + 6], '#e8f3ff', INK, 2);
      }
    },
    rhino(c, p) {
      legs(c, [-22, -2, 20], 26, 16, p, '#14203a', 6);
      ell(c, 10, 8, 37, 30, grad(c, 10, 8, 34, '#5b78c2', '#1b2a55'), INK, 3.5);
      line(c, [8, -21, 14, 8, 12, 37], '#0f1a36', 3);
      ell(c, -26, 12, 19, 19, '#2c4078', INK, 3);
      c.beginPath(); c.moveTo(-34, 2); c.quadraticCurveTo(-58, -2, -54, -36); c.quadraticCurveTo(-44, -14, -24, -6);
      c.fillStyle = '#d9c9a3'; c.fill(); c.strokeStyle = INK; c.lineWidth = 3; c.stroke();
      ell(c, -32, 10, 5, 5, '#ff5d5d', INK, 1.5);
      shine(c, -2, -8, 7, 14);
    },
    boss(c, p) {
      for (let i = 0; i < 3; i++) {
        const x = -40 + i * 44, s = Math.sin(p * TAU + i * 2);
        line(c, [x, 20, x - 24 + s * 9, 30, x - 30 + s * 13, 58], '#4a3426', 11);
        line(c, [x, 20, x + 20 - s * 9, 34, x + 24 - s * 13, 58], '#4a3426', 11);
      }
      ell(c, 18, -10, 76, 58, grad(c, 18, -10, 70, '#e09a55', '#6e3418'), INK, 4);
      line(c, [18, -66, 24, -10, 20, 46], '#3a1c0c', 5);
      for (const [x, y, r] of [[52, -18, 17], [44, 22, 11]]) {
        for (let i = 0; i < 8; i++) { const a = i * 0.785 + p * 0.8; ell(c, x + Math.cos(a) * r, y + Math.sin(a) * r, 4.5, 4.5, '#c9d3df', INK, 2); }
        ell(c, x, y, r, r, '#8d99ab', INK, 3); ell(c, x, y, r * 0.35, r * 0.35, '#3a414d');
      }
      ell(c, -4, -14, 19, 19, grad(c, -4, -14, 18, '#fff2a0', '#ff3b2e'), INK, 4);
      ell(c, -62, 4, 36, 34, grad(c, -62, 4, 33, '#8d99ab', '#3a414d'), INK, 4);
      c.beginPath(); c.moveTo(-72, -22); c.quadraticCurveTo(-120, -34, -112, -82); c.quadraticCurveTo(-94, -48, -54, -30);
      c.fillStyle = '#d9c9a3'; c.fill(); c.strokeStyle = INK; c.lineWidth = 4; c.stroke();
      for (const y of [18, 32]) line(c, [-90, y - 8, -112, y], '#c9d3df', 7);
      poly(c, [-84, -10, -66, -2, -84, 4], '#ff3b2e', INK, 2.5);
      poly(c, [-52, -4, -38, -14, -40, 4], '#ff3b2e', INK, 2.5);
      for (let i = 0; i < 9; i++) ell(c, -38 + i * 14, -52 + Math.abs(i - 4) * 3.5, 3.4, 3.4, '#ffe0b8', INK, 1.5);
    },
  };

  /* ---------- 缓存 ---------- */
  const cache = new Map();
  function make(w, h, ox, oy, draw) {
    const cv = document.createElement('canvas');
    cv.width = w * 2; cv.height = h * 2;
    const c = cv.getContext('2d');
    c.scale(2, 2); c.translate(ox, oy);
    c.lineCap = 'round'; c.lineJoin = 'round';
    draw(c);
    return { cv, w, h, ox, oy };
  }
  function tinted(sprite, color) {
    const cv = document.createElement('canvas');
    cv.width = sprite.cv.width; cv.height = sprite.cv.height;
    const c = cv.getContext('2d');
    c.drawImage(sprite.cv, 0, 0);
    c.globalCompositeOperation = 'source-atop';
    c.fillStyle = color; c.fillRect(0, 0, cv.width, cv.height);
    return Object.assign({}, sprite, { cv });
  }
  function cached(key, build) {
    let v = cache.get(key);
    if (!v) { v = build(); cache.set(key, v); }
    return v;
  }

  function boxArt(c) {
    poly(c, [-32, -8, 32, -8, 29, 36, -29, 36], grad(c, 0, 14, 36, '#d94b63', '#7a1f36'), INK, 3);
    poly(c, [-37, -20, 37, -20, 37, -6, -37, -6], '#e85a72', INK, 3);
    poly(c, [-7, -20, 7, -20, 7, 36, -7, 36], '#ffd33d', INK, 2.5);
    for (const d of [-1, 1]) ell(c, d * 14, -28, 14, 9, '#ffd33d', INK, 2.5, d * 0.45);
    ell(c, 0, -23, 7, 7, '#ffb300', INK, 2.5);
    c.font = 'bold 24px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.lineWidth = 5; c.strokeStyle = INK; c.strokeText('?', 0, 14); c.fillStyle = '#fff'; c.fillText('?', 0, 14);
  }

  const art = NK.art = {
    unit: type => cached('u:' + type, () => make(130, 130, 65, 66, type === 'box' ? boxArt : UNIT_ART[type])),
    foe(type, frame, tint) {
      const boss = type === 'boss';
      const base = cached('e:' + type + frame, () =>
        boss ? make(280, 200, 148, 104, c => FOE_ART.boss(c, frame / 4)) : make(130, 130, 65, 72, c => FOE_ART[type](c, frame / 4)));
      if (!tint) return base;
      return cached('t:' + type + frame + tint, () => tinted(base, tint));
    },
    tintUnit: (type, tint) => cached('ut:' + type + tint, () => tinted(art.unit(type), tint)),
    draw(ctx, s, x, y, sx, sy, rot) {
      ctx.save(); ctx.translate(x, y);
      if (rot) ctx.rotate(rot);
      ctx.scale(sx || 1, sy || sx || 1);
      ctx.drawImage(s.cv, -s.ox, -s.oy, s.w, s.h);
      ctx.restore();
    },

    /* 夜晚果园晒场:左侧果仓,中间石板阵地,右侧树林。 */
    background() {
      const W = NK.VIEW_W, H = NK.VIEW_H, FX = NK.FIELD_X, FY = NK.FIELD_Y, R = NK.FIELD_R, CW = NK.CELL_W, CH = NK.CELL_H;
      const cv = document.createElement('canvas');
      cv.width = W * 1.5; cv.height = H * 1.5;
      const c = cv.getContext('2d');
      c.scale(1.5, 1.5);
      const sky = c.createLinearGradient(0, 0, 0, H);
      sky.addColorStop(0, '#0d1230'); sky.addColorStop(1, '#1d1a2e');
      c.fillStyle = sky; c.fillRect(0, 0, W, H);
      let seed = 7;
      const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
      for (let i = 0; i < 90; i++) ell(c, rnd() * W, rnd() * FY, 1.2, 1.2, 'rgba(255,255,255,' + (0.3 + rnd() * 0.6) + ')');
      c.fillStyle = '#2b2338'; c.fillRect(0, FY - 8, W, CH * NK.ROWS + 16);
      for (let r = 0; r < NK.ROWS; r++) {
        for (let col = 0; col < NK.COLS; col++) {
          const x = FX + col * CW, y = FY + r * CH, v = rnd() * 8;
          c.beginPath(); c.roundRect(x + 4, y + 4, CW - 8, CH - 8, 16);
          c.fillStyle = `hsl(${r % 2 ? 252 : 232}, 18%, ${(col + r) % 2 ? 29 + v / 3 : 25 + v / 3}%)`; c.fill();
          c.strokeStyle = 'rgba(190,190,235,.14)'; c.lineWidth = 2; c.stroke();
          for (let k = 0; k < 3; k++) ell(c, x + 12 + rnd() * (CW - 24), y + 12 + rnd() * (CH - 24), 2 + rnd() * 3, 1.5 + rnd() * 2, 'rgba(0,0,0,.14)');
        }
        if (r) line(c, [FX, FY + r * CH, R, FY + r * CH], 'rgba(120,82,48,.55)', 3);
      }
      // 果仓
      poly(c, [0, FY - 8, 150, FY - 8, 150, FY + CH * 5 + 8, 0, FY + CH * 5 + 8], '#5a3a22', INK, 4);
      for (let y = FY + 14; y < FY + CH * 5; y += 26) line(c, [4, y, 146, y], '#43290f', 2);
      for (let r = 0; r < NK.ROWS; r++) {
        const y = FY + r * CH;
        c.beginPath(); c.roundRect(20, y + 26, 82, 76, [40, 40, 6, 6]);
        c.fillStyle = '#2c1a0c'; c.fill(); c.strokeStyle = '#8a5a2b'; c.lineWidth = 6; c.stroke();
        for (let k = 0; k < 9; k++) {
          const nx = 32 + (k % 4) * 17 + (k > 3 ? 8 : 0) + (k > 6 ? 8 : 0), ny = y + 92 - Math.floor(k / 4) * 13;
          ell(c, nx, ny, 9, 8, ['#c98a4b', '#a86a34', '#dcae74'][k % 3], INK, 2);
        }
        ell(c, 126, y + 18, 9, 11, '#ffcf6b', '#8a5a2b', 3);
        const g = c.createRadialGradient(126, y + 18, 2, 126, y + 18, 46);
        g.addColorStop(0, 'rgba(255,200,90,.45)'); g.addColorStop(1, 'rgba(255,200,90,0)');
        c.fillStyle = g; c.fillRect(80, y - 28, 92, 92);
      }
      // 树林
      for (let i = 0; i < 26; i++) {
        const y = FY + rnd() * CH * 5, x = R + 34 + rnd() * 50;
        ell(c, x, y, 26 + rnd() * 22, 26 + rnd() * 22, `hsl(${150 + rnd() * 40}, 32%, ${9 + rnd() * 9}%)`);
      }
      const moon = c.createRadialGradient(1226, 34, 6, 1226, 34, 60);
      moon.addColorStop(0, 'rgba(255,244,200,.7)'); moon.addColorStop(1, 'rgba(255,244,200,0)');
      c.fillStyle = moon; c.fillRect(1160, 0, 120, 100);
      ell(c, 1226, 34, 20, 20, '#fdf0bd'); ell(c, 1219, 29, 4, 4, '#e8d695'); ell(c, 1232, 40, 6, 6, '#e8d695');
      c.fillStyle = '#141024'; c.fillRect(0, FY + CH * 5 + 4, W, H);
      return cv;
    },
    prims: { ell, poly, line },
  };
})(typeof window !== 'undefined' ? window : globalThis);
