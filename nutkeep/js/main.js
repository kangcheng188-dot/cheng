/* 坚果要塞:画面、触屏操作和菜单。 */
(function () {
  'use strict';
  const NK = window.NK;
  const { UNITS, ENEMIES, DIFF, art, audio } = NK;
  const W = NK.VIEW_W, H = NK.VIEW_H, FX = NK.FIELD_X, FY = NK.FIELD_Y, CW = NK.CELL_W, CH = NK.CELL_H;
  const $ = s => document.querySelector(s);
  const stage = $('#stage'), canvas = $('#game'), ctx = canvas.getContext('2d');

  const TRAY = { x: 200, y: 636, step: 96, w: 90, h: 80 };
  const BTN = {
    pause: { x: 8, y: 6, w: 72, h: 58 }, speed: { x: 88, y: 6, w: 72, h: 58 },
    mute: { x: 168, y: 6, w: 72, h: 58 }, full: { x: 248, y: 6, w: 72, h: 58 },
    vip: { x: 8, y: 636, w: 182, h: 80 }, shovel: { x: 1172, y: 636, w: 100, h: 80 },
  };
  const canFull = !!(document.documentElement.requestFullscreen || document.documentElement.webkitRequestFullscreen);

  let G = null, screen = 'title', speed = 1;
  let selected = null, drag = null, hover = null, info = null;
  let parts = [], floats = [], banner = null, shake = 0, flash = 0;
  let cardX = new Map(), rotated = false, scale = 1, clock = 0;
  const bg = art.background();

  /* ---------- 适配屏幕:竖着拿时自动把画面横过来 ---------- */
  function resize() {
    const vw = window.innerWidth, vh = window.innerHeight;
    rotated = vh > vw * 1.05 && matchMedia('(pointer: coarse)').matches;
    scale = rotated ? Math.min(vh / W, vw / H) : Math.min(vw / W, vh / H);
    stage.style.transform = `translate(-50%,-50%) ${rotated ? 'rotate(90deg) ' : ''}scale(${scale})`;
    const dpr = Math.min(2, (window.devicePixelRatio || 1) * scale);
    canvas.width = Math.round(W * Math.max(0.6, dpr));
    canvas.height = Math.round(H * Math.max(0.6, dpr));
  }
  function toLogical(e) {
    const r = canvas.getBoundingClientRect();
    return rotated
      ? { x: (e.clientY - r.top) * W / r.height, y: (r.right - e.clientX) * H / r.width }
      : { x: (e.clientX - r.left) * W / r.width, y: (e.clientY - r.top) * H / r.height };
  }
  window.addEventListener('resize', resize);
  window.addEventListener('orientationchange', () => setTimeout(resize, 200));

  /* ---------- 菜单 ---------- */
  const best = (() => {
    let data = {};
    try { data = JSON.parse(localStorage.getItem('nutkeep.best') || '{}') || {}; } catch (_) { /* 无存储时忽略 */ }
    return {
      get: k => data[k],
      set(k, v) { data[k] = v; try { localStorage.setItem('nutkeep.best', JSON.stringify(data)); } catch (_) { /* 同上 */ } },
    };
  })();

  function show(name) {
    screen = name;
    for (const el of document.querySelectorAll('.panel')) el.hidden = el.id !== name;
    if (name === 'title') {
      for (const k of ['hard', 'normal']) {
        const b = best.get(k);
        $('#best-' + k).textContent = !b ? '尚未挑战' : b.win ? '已通关' : `最远第 ${b.wave} 波`;
      }
    }
  }

  function start(difficulty) {
    G = NK.createGame(difficulty, (Math.random() * 1e9) | 0);
    selected = drag = hover = info = null;
    parts = []; floats = []; banner = null; cardX = new Map(); speed = 1;
    show('play');
    audio.startMusic();
    banner = { text: '点下面的卡,再点格子放置', t: 4.5, max: 4.5 };
  }

  function finish() {
    const win = G.status === 'win';
    const prev = best.get(G.difficulty);
    if (!prev || (!prev.win && (win || G.wave > prev.wave))) best.set(G.difficulty, { win, wave: G.wave });
    $('#end-title').textContent = win ? '果仓守住了!' : '果仓失守';
    $('#end').classList.toggle('win', win);
    const m = Math.floor(G.t / 60), s = String(Math.floor(G.t % 60)).padStart(2, '0');
    $('#end-stats').textContent = `${DIFF[G.difficulty].name}模式 · 第 ${G.wave}/${DIFF[G.difficulty].waves} 波 · 击退 ${G.kills} 个 · 杂交 ${G.fusions} 次 · 用时 ${m}:${s}`;
    audio.stopMusic();
    show('end');
  }

  function fillAlmanac(tab) {
    const box = $('#alm-body');
    box.textContent = '';
    box.className = 'alm-' + tab;
    for (const b of document.querySelectorAll('[data-tab]')) b.classList.toggle('on', b.dataset.tab === tab);
    const icon = (sprite, size) => {
      const cv = document.createElement('canvas');
      cv.width = sprite.w * 2; cv.height = sprite.h * 2;
      cv.getContext('2d').drawImage(sprite.cv, 0, 0, cv.width, cv.height);
      cv.style.width = size * sprite.w / sprite.h + 'px'; cv.style.height = size + 'px';
      return cv;
    };
    const item = (nodes, title, text) => {
      const d = document.createElement('div');
      d.className = 'item';
      const t = document.createElement('div');
      const b = document.createElement('b'); b.textContent = title;
      const p = document.createElement('p'); p.textContent = text;
      t.append(b, p);
      d.append(...nodes, t);
      box.append(d);
    };
    if (tab === 'units') {
      item([icon(art.unit('box'), 82)], '神秘礼盒', '开出坚果、杂交单位、金色三星,也可能蹦出捣蛋鬼。每第五个必出好货。');
      for (const k of NK.BASE) item([icon(art.unit(k), 82)], UNITS[k].name, UNITS[k].desc);
    } else if (tab === 'hybrids') {
      for (const k of NK.HYBRIDS) {
        const [a, b] = UNITS[k].parts;
        item([icon(art.unit(k), 72)], UNITS[k].name, `${UNITS[a].name} + ${UNITS[b].name}。${UNITS[k].desc}`);
      }
    } else {
      for (const k of Object.keys(ENEMIES)) item([icon(art.foe(k, 1), k === 'boss' ? 66 : 82)], ENEMIES[k].name, ENEMIES[k].desc);
    }
  }

  document.addEventListener('click', e => {
    const b = e.target.closest('button[data-act]');
    if (!b) return;
    audio.unlock(); audio.play('select');
    const act = b.dataset.act;
    if (act === 'hard' || act === 'normal') start(act);
    else if (act === 'almanac') { fillAlmanac('units'); show('almanac'); }
    else if (act === 'tab') fillAlmanac(b.dataset.tab);
    else if (act === 'help') show('help');
    else if (act === 'back') { if (G && G.status === 'playing') show('pause'); else show('title'); }
    else if (act === 'resume') { show('play'); audio.startMusic(); }
    else if (act === 'restart') start(G.difficulty);
    else if (act === 'quit') { G = null; audio.stopMusic(); show('title'); }
    else if (act.startsWith('skill-')) { NK.useSkill(G, act.slice(6)); show('play'); }
  });

  function pause() {
    if (screen !== 'play') return;
    selected = drag = null;
    show('pause');
  }
  document.addEventListener('visibilitychange', () => { if (document.hidden) { pause(); audio.suspend(); } else audio.unlock(); });

  /* ---------- 触屏与鼠标 ---------- */
  const inRect = (p, r) => p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h;
  const cellAt = p => {
    const col = Math.floor((p.x - FX) / CW), row = Math.floor((p.y - FY) / CH);
    return col >= 0 && col < NK.COLS && row >= 0 && row < NK.ROWS ? { col, row } : null;
  };
  const cardAt = p => G.belt.find(c => {
    const x = cardX.get(c.id);
    return x !== undefined && inRect(p, { x: x - 3, y: TRAY.y - 6, w: TRAY.step, h: TRAY.h + 12 });
  });

  function tryPlace(cell) {
    if (selected === 'shovel') {
      if (NK.shovel(G, cell.col, cell.row)) selected = null; else audio.play('deny');
      return;
    }
    if (NK.place(G, selected, cell.col, cell.row)) selected = null;
    else audio.play('deny');
  }

  canvas.addEventListener('pointerdown', e => {
    e.preventDefault();
    audio.unlock();
    if (screen !== 'play') return;
    const p = toLogical(e);
    if (inRect(p, BTN.pause)) return pause();
    if (inRect(p, BTN.speed)) { speed = speed === 1 ? 2 : 1; audio.play('select'); return; }
    if (inRect(p, BTN.mute)) { audio.setMuted(!audio.muted); return; }
    if (canFull && inRect(p, BTN.full)) return toggleFull();
    if (inRect(p, BTN.vip)) {
      if (G.vip >= NK.VIP_MAX) {
        $('[data-act="skill-rain"]').disabled = !NK.canUseSkill(G, 'rain');
        selected = null; show('skills');
      } else audio.play('deny');
      return;
    }
    if (inRect(p, BTN.shovel)) { selected = selected === 'shovel' ? null : 'shovel'; audio.play('select'); return; }
    const card = cardAt(p);
    if (card) {
      const was = selected === card.id;
      selected = card.id; info = null;
      drag = { from: p, moved: false, was };
      hover = null;
      audio.play('select');
      try { canvas.setPointerCapture(e.pointerId); } catch (_) { /* 个别浏览器不支持 */ }
      return;
    }
    if (NK.tap(G, p.x, p.y)) return;
    const cell = cellAt(p);
    if (!cell) { selected = null; info = null; return; }
    if (selected !== null) return tryPlace(cell);
    const u = NK.unitAt(G, cell.col, cell.row);
    info = u ? { id: u.id, t: 3.5 } : null;
  });

  canvas.addEventListener('pointermove', e => {
    if (screen !== 'play') return;
    const p = toLogical(e);
    if (drag && Math.hypot(p.x - drag.from.x, p.y - drag.from.y) > 16) drag.moved = true;
    hover = cellAt(p);
  });

  function release(e, cancelled) {
    if (!drag || screen !== 'play') { drag = null; return; }
    const cell = cellAt(toLogical(e));
    if (!cancelled && drag.moved) {
      if (cell) tryPlace(cell); else selected = null;
    } else if (drag.was) selected = null;
    drag = null;
  }
  canvas.addEventListener('pointerup', e => release(e, false));
  canvas.addEventListener('pointercancel', e => release(e, true));
  canvas.addEventListener('contextmenu', e => { e.preventDefault(); selected = null; });

  function toggleFull() {
    const d = document, el = d.documentElement;
    const on = d.fullscreenElement || d.webkitFullscreenElement;
    const fn = on ? (d.exitFullscreen || d.webkitExitFullscreen) : (el.requestFullscreen || el.webkitRequestFullscreen);
    try { const r = fn.call(on ? d : el); if (r && r.catch) r.catch(() => {}); } catch (_) { /* 宿主页面可能禁止全屏 */ }
  }

  document.addEventListener('keydown', e => {
    if (screen === 'pause' && (e.code === 'Space' || e.code === 'Escape')) { e.preventDefault(); show('play'); return; }
    if (screen !== 'play') return;
    if (e.code === 'Space' || e.code === 'Escape') { e.preventDefault(); pause(); }
    else if (e.key >= '0' && e.key <= '9') { const c = G.belt[(+e.key + 9) % 10]; if (c) selected = c.id; }
    else if (e.key === 's' || e.key === 'S') selected = 'shovel';
  });

  /* ---------- 事件 -> 特效与声音 ---------- */
  function burst(x, y, color, n, spd, size, gravity) {
    for (let i = 0; i < n && parts.length < 450; i++) {
      const a = Math.random() * Math.PI * 2, v = spd * (0.3 + Math.random() * 0.7);
      const life = 0.35 + Math.random() * 0.45;
      parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - spd * 0.3, g: gravity === undefined ? 380 : gravity, life, max: life, size: size * (0.5 + Math.random()), color });
    }
  }
  const ring = (x, y, r, color) => parts.push({ ring: true, x, y, r, color, life: 0.45, max: 0.45 });

  function consume() {
    for (const ev of G.events) {
      const { type, x, y } = ev;
      switch (type) {
        case 'shot': case 'lob': case 'bite': case 'hop': case 'caw': case 'croak': audio.play(type); break;
        case 'hit': burst(x, y, ev.kind === 'ice' ? '#bff0ff' : ev.kind === 'fire' ? '#ff9a3c' : ev.kind === 'gold' ? '#ffe27a' : '#e8c79a', 5, 130, 4); audio.play('hit'); break;
        case 'die': burst(x, y, '#8c7a9e', 12, 170, 7, 120); audio.play('die'); break;
        case 'smash': burst(x, y + 20, '#c9a57a', 12, 190, 6); ring(x, y + 20, ev.r, '#e8c79a'); audio.play('smash'); break;
        case 'boom': burst(x, y, '#ff9a3c', 34, 360, 9); burst(x, y, '#ffe27a', 16, 240, 6); ring(x, y, ev.r, '#ffd36b'); shake = 9; audio.play('boom'); break;
        case 'lanefire':
          for (let i = 0; i < 18; i++) burst(FX + i * 58 + 20, NK.rowY(ev.row) + 20, i % 2 ? '#ff6a1f' : '#ffc23c', 6, 150, 11, -220);
          shake = 7; audio.play('boom'); break;
        case 'place': burst(x, y + 36, '#b8a98f', 10, 130, 5); audio.play('place'); break;
        case 'shovel': burst(x, y + 30, '#8a6a4a', 12, 160, 6); audio.play('smash'); break;
        case 'fuse': burst(x, y, '#ffe27a', 34, 260, 6, 0); ring(x, y, 85, '#fff1a8'); floats.push({ x, y: y - 40, text: '杂交:' + UNITS[ev.unit].name, color: '#ffe27a', t: 1.6 }); audio.play('fuse'); break;
        case 'star': burst(x, y, '#fff', 22, 220, 5, 0); floats.push({ x, y: y - 40, text: '升到 ' + '★'.repeat(ev.star), color: '#fff', t: 1.4 }); audio.play('star'); break;
        case 'box': burst(x, y, '#e85a72', 14, 230, 7); burst(x, y, '#ffd33d', 14, 230, 6); audio.play('box'); break;
        case 'jackpot': for (const c of ['#ffd33d', '#ff6bd6', '#6bd6ff', '#8dff9a']) burst(x, y, c, 16, 340, 6); audio.play('jackpot'); break;
        case 'label': floats.push({ x, y: y - 40, text: ev.text, color: ev.color, t: 1.5 }); break;
        case 'heal': for (const u of G.units) burst(NK.cellX(u.col), NK.rowY(u.row), '#8dff9a', 6, 90, 5, -120); audio.play('star'); break;
        case 'mend': floats.push({ x, y: y - 36, text: '+', color: '#8dff9a', t: 0.8 }); break;
        case 'broken': burst(x, y, '#c98a4b', 22, 220, 8); audio.play('broken'); break;
        case 'stomp': ring(x, y + 30, 120, '#d9c9a3'); burst(x, y + 36, '#8a7a6a', 16, 200, 7); shake = 8; audio.play('stomp'); break;
        case 'dirt': burst(x, y + 30, '#7a5a3a', 20, 220, 7); audio.play('smash'); break;
        case 'tap': burst(x, y, '#2d2840', 10, 180, 6); audio.play('hit'); break;
        case 'bell':
          for (let i = 0; i < 9; i++) ring(FX + 40 + i * CW, NK.rowY(ev.row), 56, '#ffe9a8');
          shake = 6; floats.push({ x: FX + 130, y: NK.rowY(ev.row) - 30, text: '守仓铜钟!', color: '#ffe27a', t: 1.4 }); audio.play('bell'); break;
        case 'banner':
          banner = { text: ev.text, t: 2.8, max: 2.8, big: ev.big, boss: ev.boss };
          if (ev.big || ev.boss) audio.play('banner');
          break;
        case 'skill': flash = 0.5; floats.push({ x: W / 2, y: H / 2 - 80, text: NK.SKILLS[ev.id].name + '!', color: '#ffe27a', t: 1.8 }); audio.play('skill'); if (ev.id === 'quake') shake = 14; break;
        case 'win': case 'lose': audio.play(type); break;
        default: break;
      }
    }
    G.events.length = 0;
  }

  /* ---------- 绘制 ---------- */
  function text(str, x, y, size, color, align, stroke) {
    ctx.font = `bold ${size}px "PingFang SC","Microsoft YaHei",sans-serif`;
    ctx.textAlign = align || 'center'; ctx.textBaseline = 'middle';
    if (stroke !== false) { ctx.lineWidth = Math.max(3, size / 6); ctx.strokeStyle = 'rgba(20,10,8,.85)'; ctx.lineJoin = 'round'; ctx.strokeText(str, x, y); }
    ctx.fillStyle = color; ctx.fillText(str, x, y);
  }
  function box(x, y, w, h, r, fill, stroke, lw) {
    ctx.beginPath(); ctx.roundRect(x, y, w, h, r);
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw || 2; ctx.stroke(); }
  }
  function bar(x, y, w, frac, color) {
    box(x - w / 2 - 1, y - 1, w + 2, 8, 4, 'rgba(0,0,0,.65)');
    box(x - w / 2, y, Math.max(3, w * Math.max(0, frac)), 6, 3, color);
  }
  function shadow(x, y, rx) {
    ctx.fillStyle = 'rgba(0,0,0,.32)';
    ctx.beginPath(); ctx.ellipse(x, y, rx, rx * 0.26, 0, 0, Math.PI * 2); ctx.fill();
  }

  function drawUnit(u) {
    const def = UNITS[u.type];
    const x = NK.cellX(u.col), y = NK.rowY(u.row);
    const pop = u.age < 0.25 ? 0.55 + 1.8 * u.age : 1;
    const breathe = Math.sin(clock * 3 + u.id) * 0.025;
    const kick = u.recoil > 0 ? u.recoil * 40 : 0;
    let sx = pop * (1 - breathe), sy = pop * (1 + breathe);
    if (def.bomb) { const k = 1 + (1 - u.fuse / def.bomb.delay) * 0.3 + Math.sin(clock * 40) * 0.04; sx *= k; sy *= k; }
    if (u.type === 'king') { sx *= 1.06; sy *= 1.06; }
    shadow(x, y + 44, 38);
    if (def.aura) {
      ctx.fillStyle = `rgba(255,110,30,${0.08 + Math.sin(clock * 5) * 0.03})`;
      ctx.beginPath(); ctx.arc(x, y, CW * 1.2, 0, Math.PI * 2); ctx.fill();
    }
    const sprite = u.hit > 0 ? art.tintUnit(u.type, 'rgba(255,255,255,.6)') : art.unit(u.type);
    art.draw(ctx, sprite, x - kick, y - (sy - 1) * 40, sx, sy);
    if (u.invul > 0) {
      ctx.strokeStyle = `rgba(255,215,70,${0.5 + Math.sin(clock * 10) * 0.3})`; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.ellipse(x, y, 52, 52, 0, 0, Math.PI * 2); ctx.stroke();
    }
    if (u.stun > 0) for (let i = 0; i < 3; i++) text('✦', x + Math.cos(clock * 5 + i * 2.1) * 26, y - 40 + Math.sin(clock * 5 + i * 2.1) * 7, 18, '#ffe27a');
    if (u.star > 1) text('★'.repeat(u.star), x, y + 46, 15, '#ffd33d');
    if (u.hp < u.maxHp && !def.bomb) bar(x, y - 54, 62, u.hp / u.maxHp, u.hp / u.maxHp > 0.4 ? '#7ee06a' : '#ff6b5a');
  }

  function drawFoe(e) {
    const def = ENEMIES[e.type];
    const x = e.x, base = NK.rowY(e.row);
    if (e.dig) {
      ctx.fillStyle = '#6b4a30';
      ctx.beginPath(); ctx.ellipse(x, base + 34, 36, 20 + Math.sin(e.anim * 14) * 4, 0, Math.PI, 0); ctx.fill();
      for (let i = 0; i < 4; i++) { ctx.fillStyle = '#8a6544'; ctx.fillRect(x - 24 + i * 15, base + 10 + Math.sin(e.anim * 11 + i) * 9, 7, 7); }
      return;
    }
    const moving = e.stun <= 0 && !e.eating;
    const frame = Math.floor(e.anim * (def.fly ? 9 : moving ? 6 : 2)) & 3;
    let y = base, rot = 0, dx = 0;
    if (def.fly) y -= 22 + Math.sin(e.anim * 4) * 6 + (e.alt || 0);
    if (e.jump > 0) y -= Math.sin((1 - e.jump / 0.6) * Math.PI) * 85;
    if (e.eating) { dx = -Math.max(0, Math.sin(e.anim * 9)) * 9; rot = -Math.max(0, Math.sin(e.anim * 9)) * 0.1; }
    if (def.boss) y -= 12;
    shadow(x, base + (def.boss ? 46 : 43), def.boss ? 90 : e.type === 'ant' ? 24 : 34);
    const tint = e.flash > 0 ? 'rgba(255,255,255,.65)' : e.slow > 0 ? 'rgba(90,190,255,.45)' : e.rage ? 'rgba(255,40,30,.25)' : null;
    art.draw(ctx, art.foe(e.type, frame, tint), x + dx, y, 1, 1, rot);
    if (e.burn > 0 && Math.random() < 0.3) burst(x + Math.random() * 30 - 15, y, '#ff8a2a', 1, 50, 6, -160);
    if (e.stun > 0) text('✦', x, y - 52, 20, '#ffe27a');
    if (e.mode === 'grab') {
      text('点我!', x, y - 66, 22, Math.sin(clock * 9) > 0 ? '#ffe27a' : '#ff8a7a');
      bar(x, y - 50, 60, e.grabT / 5, '#ff8a7a');
    } else if (!def.boss && e.hp < e.maxHp) bar(x, y - 56, 44, e.hp / e.maxHp, '#ff6b5a');
  }

  function drawBells() {
    for (let r = 0; r < NK.ROWS; r++) {
      const x = 174, y = NK.rowY(r) + 8, on = G.bells[r];
      ctx.globalAlpha = on ? 1 : 0.22;
      art.prims.line(ctx, [x - 20, y - 30, x + 20, y - 30], '#8a5a2b', 7);
      art.prims.line(ctx, [x, y - 30, x, y - 20], '#3f2a16', 4);
      art.prims.poly(ctx, [x - 9, y - 20, x + 9, y - 20, x + 15, y + 6, x + 20, y + 14, x - 20, y + 14, x - 15, y + 6], '#e8b23a', '#4b2b12', 3);
      art.prims.ell(ctx, x, y + 18, 5, 5, '#a8741d', '#4b2b12', 2);
      ctx.globalAlpha = 1;
    }
  }

  function drawProjectiles() {
    for (const s of G.shots) {
      const c = { nut: '#c98a4b', iron: '#b8c4d4', ice: '#a8ecff', fire: '#ff8a2a', gold: '#ffd33d' }[s.kind] || '#c98a4b';
      if (s.kind !== 'nut') art.prims.ell(ctx, s.x - 12, s.y, 16, 6, c.length === 7 ? c + '66' : c);
      const big = s.kind === 'iron' || s.kind === 'gold' ? 12 : 9;
      art.prims.ell(ctx, s.x, s.y, big, big * 0.85, c, '#2a1a12', 2.5);
    }
    for (const l of G.lobs) {
      const k = l.t / l.dur;
      const x = l.sx + (l.tx - l.sx) * k;
      const y = l.sy + (NK.rowY(l.row) - l.sy) * k - Math.sin(k * Math.PI) * 130;
      const r = l.kind === 'boom' ? 18 : 14;
      art.prims.ell(ctx, x, y, r, r, l.kind === 'boom' ? '#3d2613' : '#7a5030', l.kind === 'boom' ? '#ff9a3c' : '#2a1a12', 3);
    }
  }

  function drawHints(sel) {
    const type = sel.type;
    for (let row = 0; row < NK.ROWS; row++) {
      for (let col = 0; col < NK.COLS; col++) {
        const res = NK.check(G, type, col, row);
        if (!res || (res.kind !== 'fuse' && res.kind !== 'star')) continue;
        const x = FX + col * CW, y = FY + row * CH, pulse = 0.55 + Math.sin(clock * 7) * 0.35;
        box(x + 6, y + 6, CW - 12, CH - 12, 16, null, res.kind === 'fuse' ? `rgba(255,212,60,${pulse})` : `rgba(230,240,255,${pulse})`, 5);
        text(res.kind === 'fuse' ? '→' + UNITS[res.result].name : '升星', x + CW / 2, y + 17, 16, res.kind === 'fuse' ? '#ffe27a' : '#eaf2ff');
      }
    }
    if (!hover) return;
    const res = NK.check(G, type, hover.col, hover.row);
    const x = FX + hover.col * CW, y = FY + hover.row * CH;
    box(x + 4, y + 4, CW - 8, CH - 8, 16, res ? 'rgba(255,255,255,.14)' : 'rgba(255,60,60,.2)', res ? '#fff' : '#ff6b5a', 2);
    if (res) {
      ctx.globalAlpha = 0.55;
      art.draw(ctx, art.unit(res.result), x + CW / 2, y + CH / 2);
      ctx.globalAlpha = 1;
    }
  }

  function button(r, label, size, active) {
    box(r.x, r.y, r.w, r.h, 12, active ? '#b5791f' : 'rgba(62,42,30,.94)', active ? '#ffe27a' : '#8a6a4a', 2.5);
    text(label, r.x + r.w / 2, r.y + r.h / 2 + 1, size, '#fff3d8');
  }

  function drawHud(dt) {
    const D = DIFF[G.difficulty];
    button(BTN.pause, 'Ⅱ', 28);
    button(BTN.speed, speed + '×', 26, speed > 1);
    button(BTN.mute, audio.muted ? '静音' : '声音', 20);
    if (canFull) button(BTN.full, '全屏', 20);

    const px = 370, pw = 600, frac = Math.min(1, G.wave / D.waves);
    text(`${D.name} · 第 ${G.wave}/${D.waves} 波`, px + pw / 2, 22, 22, G.difficulty === 'hard' ? '#ffb3a0' : '#c9f5b0');
    box(px, 42, pw, 14, 7, 'rgba(0,0,0,.55)', '#8a6a4a', 2);
    if (frac) box(px + 2, 44, Math.max(10, (pw - 4) * frac), 10, 5, '#e8873a');
    for (const f of D.flags) {
      const x = px + pw * f / D.waves, done = G.wave >= f;
      art.prims.line(ctx, [x, 56, x, 30], '#d9c9a3', 3);
      art.prims.poly(ctx, [x, 30, x + 17, 36, x, 43], done ? '#8a7a7a' : f === D.waves ? '#b04ae0' : '#e0473c', '#2a1a12', 2);
    }
    const boss = G.enemies.find(e => e.type === 'boss');
    if (boss) {
      box(380, 78, 580, 22, 11, 'rgba(0,0,0,.7)', '#c9a0ff', 2);
      box(383, 81, Math.max(8, 574 * boss.hp / boss.maxHp), 16, 8, boss.rage ? '#ff4a3a' : '#b04ae0');
      text('机关虫王', 670, 90, 16, '#fff');
    }

    const full = G.vip >= NK.VIP_MAX, v = BTN.vip;
    box(v.x, v.y, v.w, v.h, 14, 'rgba(46,30,48,.96)', full ? '#ffe27a' : '#8a6a9a', full ? 4 : 2);
    ctx.save(); ctx.beginPath(); ctx.roundRect(v.x + 3, v.y + 3, v.w - 6, v.h - 6, 11); ctx.clip();
    ctx.fillStyle = full ? `rgba(255,190,50,${0.6 + Math.sin(clock * 6) * 0.3})` : 'rgba(176,74,224,.55)';
    const fh = (v.h - 6) * G.vip / NK.VIP_MAX;
    ctx.fillRect(v.x, v.y + v.h - 3 - fh, v.w, fh);
    ctx.restore();
    text('至尊技能', v.x + v.w / 2, v.y + 28, 26, '#fff3d8');
    text(full ? '点我发动!' : `能量 ${Math.floor(G.vip)}%`, v.x + v.w / 2, v.y + 60, 18, full ? '#fff' : '#d9c4ec');

    box(TRAY.x - 6, TRAY.y - 4, TRAY.step * NK.BELT_MAX + 4, TRAY.h + 8, 14, '#3b2a22', '#7a5a3a', 3);
    ctx.fillStyle = 'rgba(0,0,0,.25)';
    for (let x = TRAY.x + ((-clock * 40) % 30 + 30) % 30; x < TRAY.x + 950; x += 30) ctx.fillRect(x, TRAY.y, 4, TRAY.h);
    G.belt.forEach((c, i) => {
      const target = TRAY.x + i * TRAY.step;
      let x = cardX.has(c.id) ? cardX.get(c.id) : Math.max(target, 1100);
      x = Math.max(target, x - 700 * dt);
      cardX.set(c.id, x);
      const sel = selected === c.id, y = TRAY.y - (sel ? 8 : 0);
      const gift = c.type === 'box', hybrid = !gift && UNITS[c.type].parts;
      box(x, y, TRAY.w, TRAY.h, 10, gift ? '#7d3350' : hybrid ? '#59417a' : '#e8d2a6', sel ? '#fff36b' : '#3f2a16', sel ? 5 : 2.5);
      art.draw(ctx, art.unit(c.type), x + TRAY.w / 2, y + 34, 0.6);
      text(gift ? '礼盒' : UNITS[c.type].name, x + TRAY.w / 2, y + TRAY.h - 11, 15, '#fff');
    });

    button(BTN.shovel, '铲子', 26, selected === 'shovel');

    const card = G.belt.find(c => c.id === selected);
    let tip = null;
    if (card) tip = card.type === 'box' ? '神秘礼盒:放到空格子上开启,可能开出惊喜,也可能是捣蛋鬼' : `${UNITS[card.type].name}:${UNITS[card.type].desc}`;
    else if (selected === 'shovel') tip = '铲子:点一个守卫把它移走';
    else if (info) {
      const u = G.units.find(q => q.id === info.id);
      if (u) tip = `${UNITS[u.type].name} ${'★'.repeat(u.star)}  耐久 ${Math.ceil(u.hp)}/${u.maxHp}  ${UNITS[u.type].desc}`;
    }
    if (tip) {
      ctx.font = 'bold 18px sans-serif';
      const w = ctx.measureText(tip).width + 34;
      box(W / 2 - w / 2, 598, w, 30, 15, 'rgba(20,12,20,.88)', '#b89a6a', 1.5);
      text(tip, W / 2, 614, 18, '#fff3d8', 'center', false);
    }
  }

  function render(dt) {
    ctx.setTransform(canvas.width / W, 0, 0, canvas.height / H, 0, 0);
    ctx.drawImage(bg, 0, 0, W, H);
    // 萤火虫
    for (let i = 0; i < 16; i++) {
      const x = (i * 197 + Math.sin(clock * 0.3 + i) * 60 + W) % W, y = 90 + (i * 89) % 520 + Math.cos(clock * 0.5 + i * 2) * 30;
      art.prims.ell(ctx, x, y, 2.4, 2.4, `rgba(220,255,140,${0.3 + 0.3 * Math.sin(clock * 2 + i)})`);
    }
    if (!G) return;
    ctx.save();
    if (shake > 0) ctx.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake);
    drawBells();
    const sel = G.belt.find(c => c.id === selected);
    for (let r = 0; r < NK.ROWS; r++) {
      for (const u of G.units) if (u.row === r) drawUnit(u);
      for (const e of G.enemies.filter(q => q.row === r && !ENEMIES[q.type].fly).sort((a, b) => b.x - a.x)) drawFoe(e);
    }
    for (const e of G.enemies) if (ENEMIES[e.type].fly) drawFoe(e);
    drawProjectiles();
    if (sel) drawHints(sel);
    if (selected === 'shovel' && hover) box(FX + hover.col * CW + 4, FY + hover.row * CH + 4, CW - 8, CH - 8, 16, 'rgba(255,120,80,.2)', '#ff8a5a', 3);

    for (let i = parts.length - 1; i >= 0; i--) {
      const p = parts[i];
      p.life -= dt;
      if (p.life <= 0) { parts.splice(i, 1); continue; }
      const k = p.life / p.max;
      ctx.globalAlpha = Math.min(1, k * 1.4);
      if (p.ring) {
        ctx.strokeStyle = p.color; ctx.lineWidth = 6 * k;
        ctx.beginPath(); ctx.arc(p.x, p.y, p.r * (1.1 - k), 0, Math.PI * 2); ctx.stroke();
      } else {
        p.x += p.vx * dt; p.y += p.vy * dt; p.vy += p.g * dt;
        ctx.fillStyle = p.color;
        ctx.beginPath(); ctx.arc(p.x, p.y, p.size * (0.4 + k * 0.6), 0, Math.PI * 2); ctx.fill();
      }
      ctx.globalAlpha = 1;
    }
    ctx.restore();

    if (flash > 0) { ctx.fillStyle = `rgba(255,230,150,${flash * 0.6})`; ctx.fillRect(0, 0, W, H); flash -= dt; }
    for (let i = floats.length - 1; i >= 0; i--) {
      const f = floats[i];
      f.t -= dt; f.y -= 28 * dt;
      if (f.t <= 0) { floats.splice(i, 1); continue; }
      ctx.globalAlpha = Math.min(1, f.t * 2);
      text(f.text, Math.max(90, Math.min(W - 90, f.x)), Math.max(84, f.y), 22, f.color);
      ctx.globalAlpha = 1;
    }
    drawHud(dt);
    if (banner) {
      banner.t -= dt;
      const a = Math.min(1, banner.t * 2, (banner.max - banner.t) * 5);
      if (banner.t <= 0) banner = null;
      else {
        ctx.globalAlpha = Math.max(0, a);
        const big = banner.big || banner.boss;
        ctx.fillStyle = 'rgba(12,6,16,.62)'; ctx.fillRect(0, big ? 250 : 130, W, big ? 100 : 56);
        text(banner.text, W / 2, big ? 300 : 158, big ? 56 : 28, banner.boss ? '#e0a8ff' : big ? '#ff8a6a' : '#fff3d8');
        ctx.globalAlpha = 1;
      }
    }
  }

  /* ---------- 主循环 ---------- */
  let prev = 0, acc = 0;
  function loop(now) {
    const dt = Math.min(0.1, (now - prev) / 1000 || 0);
    prev = now;
    const playing = screen === 'play' && G;
    if (playing) {
      clock += dt;
      acc += dt * speed;
      while (acc >= 1 / 60) { NK.update(G, 1 / 60); acc -= 1 / 60; }
      consume();
      if (info && (info.t -= dt) <= 0) info = null;
      shake = Math.max(0, shake - 30 * dt);
      audio.setIntense(G.enemies.some(e => e.type === 'boss') || (G.wave > 0 && DIFF[G.difficulty].flags.includes(G.wave)));
      if (G.status !== 'playing') { render(dt); finish(); }
    } else acc = 0;
    if (screen === 'title') { clock += dt; }
    render(playing ? dt : 0);
    requestAnimationFrame(loop);
  }

  // 页面更新后保留当前这一局。
  const hot = window.claude && window.claude.hot;
  function boot(saved) {
    resize();
    if (saved && saved.G && saved.G.v === 1 && saved.G.status === 'playing') { G = saved.G; show('pause'); }
    else show('title');
    requestAnimationFrame(loop);
  }
  if (hot && hot.snapshot) hot.snapshot(() => ({ G }));
  if (hot && hot.ready) hot.ready(boot); else boot((hot && hot.data) || null);

  window.__nk = { get G() { return G; }, get screen() { return screen; }, toLogical, start };
})();
