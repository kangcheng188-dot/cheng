'use strict';
// ---------------------------------------------------------------------------
// App shell: layout, input, HUD, menus, map editor and the main loop
// ---------------------------------------------------------------------------
const $ = (s, r = document) => r.querySelector(s);
const cv = $('#cv'), ctx = cv.getContext('2d'), ov = $('#ov');
const isTouch = (window.matchMedia && matchMedia('(pointer: coarse)').matches) || navigator.maxTouchPoints > 0;
document.body.classList.toggle('touch', isTouch);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const App = {
  state: 'menu', screen: null, game: null, demo: null, custom: null, time: 0, introT: 0,
  sel: { stage: 1 }, maxStage: Math.max(1, store.get('maxStage', 1) | 0), best: store.get('best', 0) | 0,
  focusMemo: {}, prev: 'play', settingsFrom: 'main', newBest: false, timers: [],
};
App.sel.stage = Math.min(App.maxStage, Math.max(1, store.get('lastStage', 1) | 0));

// ---------------------------------------------------------------------------
// Layout
// ---------------------------------------------------------------------------
function layout() {
  const port = innerHeight > innerWidth * 1.05;
  document.body.classList.toggle('port', port);
  document.body.classList.toggle('land', !port);
  const area = $('#scr').getBoundingClientRect();
  const dpr = Math.min(window.devicePixelRatio || 1, 3);
  const pad = 22;
  const scale = Math.max(0.2, Math.min((area.width - pad) / W, (area.height - pad) / H));
  const rs = clamp(Math.floor(scale * dpr * 8) / 8, 0.5, 4);
  cv.width = Math.round(W * rs); cv.height = Math.round(H * rs);
  const scr = $('#screen');
  scr.style.width = (W * rs / dpr) + 'px'; scr.style.height = (H * rs / dpr) + 'px';
  Art.setScale(rs);
  ctx.imageSmoothingEnabled = true;
}
let layoutTimer = 0;
window.addEventListener('resize', () => { clearTimeout(layoutTimer); layoutTimer = setTimeout(layout, 120); });

// ---------------------------------------------------------------------------
// Input
// ---------------------------------------------------------------------------
const KEY1 = { KeyW: 0, KeyD: 1, KeyS: 2, KeyA: 3 };
const KEY2 = { ArrowUp: 0, ArrowRight: 1, ArrowDown: 2, ArrowLeft: 3 };
const FIRE1 = ['Space', 'KeyJ', 'KeyF', 'KeyK'];
const FIRE2 = ['Enter', 'NumpadEnter', 'Numpad0', 'ShiftRight', 'Slash', 'ControlRight', 'Period'];
const Input = { order: [], touch: { dir: -1, fire: false }, pads: [], prevPads: [] };

function playerInput(i, two) {
  let dir = -1, fire = false;
  for (let k = Input.order.length - 1; k >= 0 && dir < 0; k--) {
    const c = Input.order[k];
    if (i === 0 && c in KEY1) dir = KEY1[c];
    else if (c in KEY2 && (two ? i === 1 : i === 0)) dir = KEY2[c];
  }
  for (const c of Input.order) {
    if (i === 0 && FIRE1.includes(c)) fire = true;
    if (FIRE2.includes(c) && (two ? i === 1 : i === 0)) fire = true;
  }
  const pads = Input.pads;
  const pad = two ? pads[i] : (pads[0] || null);
  if (pad) { if (pad.dir >= 0) dir = pad.dir; if (pad.fire) fire = true; }
  if (two && !pads[1] && i === 0 && pads[0]) { /* single pad drives P1 */ }
  if (i === 0) { if (Input.touch.dir >= 0) dir = Input.touch.dir; if (Input.touch.fire) fire = true; }
  return { dir, fire };
}

function pollPads() {
  const raw = navigator.getGamepads ? navigator.getGamepads() : [];
  const list = [];
  for (const p of raw || []) {
    if (!p || !p.connected) continue;
    const b = (i) => !!(p.buttons[i] && p.buttons[i].pressed);
    let dir = -1;
    const ax = p.axes[0] || 0, ay = p.axes[1] || 0;
    if (b(12)) dir = 0; else if (b(15)) dir = 1; else if (b(13)) dir = 2; else if (b(14)) dir = 3;
    else if (Math.max(Math.abs(ax), Math.abs(ay)) > 0.45) dir = Math.abs(ax) > Math.abs(ay) ? (ax > 0 ? 1 : 3) : (ay > 0 ? 2 : 0);
    list.push({ dir, fire: b(0) || b(1) || b(2) || b(3) || b(5) || b(7), a: b(0), back: b(1) || b(8), start: b(9) });
  }
  const prev = Input.prevPads;
  Input.pads = list;
  Input.prevPads = list;
  // Edge-triggered navigation for menus and pause
  list.forEach((p, i) => {
    const q = prev[i] || {};
    const fake = (code) => onKey({ code, repeat: false, preventDefault() {}, synthetic: true });
    if (p.start && !q.start) fake(App.state === 'play' || App.state === 'intro' ? 'Escape' : 'Enter');
    if (!ov.hidden || App.state === 'editor') {
      if (p.dir !== q.dir && p.dir >= 0) fake(['ArrowUp', 'ArrowRight', 'ArrowDown', 'ArrowLeft'][p.dir]);
      if (p.a && !q.a) fake('Enter');
      if (p.back && !q.back) fake('Escape');
    }
  });
}

function onKey(e) {
  if (!e.synthetic) Sound.unlock();
  if (App.state === 'editor') { if (e.code === 'Escape') Editor.close(); return; }
  if (!ov.hidden) { menuKey(e); return; }
  const code = e.code;
  if (code === 'Escape' || code === 'KeyP') { if (!e.repeat) App.pause(); e.preventDefault(); return; }
  if (code === 'KeyM') { if (!e.repeat) toggleMute(); return; }
  if (code in KEY1 || code in KEY2 || FIRE1.includes(code) || FIRE2.includes(code)) {
    e.preventDefault();
    const i = Input.order.indexOf(code);
    if (i >= 0) Input.order.splice(i, 1);
    Input.order.push(code);
  }
}
window.addEventListener('keydown', onKey);
window.addEventListener('keyup', (e) => {
  const i = Input.order.indexOf(e.code);
  if (i >= 0) Input.order.splice(i, 1);
  if (!ov.hidden && (e.code === 'Space' || e.code === 'Enter')) e.preventDefault();
});
window.addEventListener('blur', () => { Input.order.length = 0; Input.touch.dir = -1; Input.touch.fire = false; });
document.addEventListener('visibilitychange', () => { if (document.hidden) App.pause(); });

// Touch: stick + fire button
(function touchControls() {
  const stick = $('#stick'), knob = $('#knob'), fire = $('#fire');
  let id = null;
  const update = (e) => {
    const r = stick.getBoundingClientRect();
    let dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2);
    const d = Math.hypot(dx, dy), max = r.width / 2 - 18;
    if (d > max) { dx *= max / d; dy *= max / d; }
    knob.style.transform = `translate(${dx}px, ${dy}px)`;
    Input.touch.dir = d < 12 ? -1 : Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 1 : 3) : (dy > 0 ? 2 : 0);
    stick.dataset.dir = Input.touch.dir;
  };
  const end = (e) => {
    if (e.pointerId !== id) return;
    id = null; Input.touch.dir = -1; knob.style.transform = ''; stick.dataset.dir = -1;
  };
  stick.addEventListener('pointerdown', (e) => { Sound.unlock(); id = e.pointerId; stick.setPointerCapture(id); update(e); e.preventDefault(); });
  stick.addEventListener('pointermove', (e) => { if (e.pointerId === id) update(e); });
  stick.addEventListener('pointerup', end); stick.addEventListener('pointercancel', end);
  const fdown = (e) => { Sound.unlock(); Input.touch.fire = true; fire.classList.add('on'); fire.setPointerCapture(e.pointerId); e.preventDefault(); };
  const fup = () => { Input.touch.fire = false; fire.classList.remove('on'); };
  fire.addEventListener('pointerdown', fdown);
  fire.addEventListener('pointerup', fup); fire.addEventListener('pointercancel', fup);
  for (const el of [stick, fire, cv]) el.addEventListener('contextmenu', (e) => e.preventDefault());
})();

function toggleMute() {
  const m = Sound.toggleMute();
  $('#b-sound').classList.toggle('off', m);
}

// ---------------------------------------------------------------------------
// Icons drawn with the game's own art
// ---------------------------------------------------------------------------
function paintIcons(root) {
  const dpr = Math.min(window.devicePixelRatio || 1, 3);
  for (const c of root.querySelectorAll('canvas[data-icon]')) {
    const size = +(c.dataset.size || 40), k = c.dataset.icon;
    c.width = size * dpr; c.height = size * dpr; c.style.width = size + 'px'; c.style.height = size + 'px';
    const g = c.getContext('2d');
    g.setTransform(dpr * size / 36, 0, 0, dpr * size / 36, 0, 0);
    if (k.startsWith('pu-')) {
      g.translate(18, 18);
      g.fillStyle = '#2a2a22'; rr(g, -14, -14, 28, 28, 5); g.fill();
      g.fillStyle = '#efe5c6'; rr(g, -12.6, -12.6, 25.2, 25.2, 4); g.fill();
      drawPUIcon(g, k.slice(3), 20);
    } else if (k === 'p0' || k === 'p1') {
      drawTank(g, { kind: 'player', cx: 18, cy: 18, dir: 0, tread: 0, recoil: 0, lvl: 0, hp: 1, pi: +k[1], time: 0 });
    } else if (KINDS[k]) {
      drawTank(g, { kind: k, cx: 18, cy: 18, dir: 0, tread: 0, recoil: 0, lvl: 0, hp: 4, pi: 0, time: 0 });
    }
  }
}

// ---------------------------------------------------------------------------
// Overlay screens
// ---------------------------------------------------------------------------
const SVG_PAUSE = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/></svg>';
const onOff = (v) => (v ? tr('on') : tr('off'));
const Screens = {
  main() {
    const other = settings.lang === 'zh' ? 'Iron Bastion' : '钢铁堡垒';
    return `<div class="title"><h1>${esc(tr('title'))}</h1><p class="alt">${esc(other)}</p><p class="tag">${esc(tr('tag'))}</p></div>
    <div class="panel menu">
      <button data-nav data-act="p1" class="primary">${esc(tr('p1'))}</button>
      <button data-nav data-act="p2">${esc(tr('p2'))}</button>
      <div class="sel" data-nav tabindex="0" data-sel="stage"><button tabindex="-1" data-act="stage-" aria-label="−">‹</button><span>${esc(tr('stage'))} <b>${App.sel.stage}</b><small>${esc(getStage(App.sel.stage).name)}</small></span><button tabindex="-1" data-act="stage+" aria-label="+">›</button></div>
      <div class="sel" data-nav tabindex="0" data-sel="diff"><button tabindex="-1" data-act="diff-" aria-label="−">‹</button><span>${esc(tr('diff'))} <b>${esc(tr(DIFFS[settings.diff].key))}</b></span><button tabindex="-1" data-act="diff+" aria-label="+">›</button></div>
      <div class="pair"><button data-nav data-act="help">${esc(tr('help'))}</button><button data-nav data-act="settings">${esc(tr('settings'))}</button></div>
      <button data-nav data-act="editor">${esc(tr('editor'))}</button>
      ${App.best ? `<p class="best">${esc(tr('best'))} <b>${App.best.toLocaleString()}</b></p>` : ''}
    </div>
    <p class="hint">${esc(isTouch ? '' : tr('startHint'))}</p>`;
  },
  settings() {
    const row = (k, v) => `<button data-nav data-act="set-${k}" class="row"><span>${esc(tr(k))}</span><b>${esc(v)}</b></button>`;
    return `<div class="panel small"><h2>${esc(tr('settings'))}</h2>
      ${row('music', onOff(settings.music))}${row('sfx', onOff(settings.sfx))}${row('shake', onOff(settings.shake))}
      ${row('lang', tr('langName'))}
      <button data-nav data-act="back" class="primary">${esc(tr('back'))}</button></div>`;
  },
  help() {
    const pu = PU_TYPES.map((p) => `<li><canvas data-icon="pu-${p}" data-size="34"></canvas><div><b>${esc(tr('pu_' + p))}</b><span>${esc(tr('pud_' + p))}</span></div></li>`).join('');
    const foes = ENEMY_KINDS.map((k) => `<li><canvas data-icon="${k}" data-size="34"></canvas><div><b>${esc(tr('k_' + k))} <em>${KINDS[k].pts}</em></b><span>${esc(tr('kd_' + k))}</span></div></li>`).join('');
    return `<div class="panel wide help"><h2>${esc(tr('help'))}</h2>
      <section><h3>${esc(tr('goalTitle'))}</h3><p>${esc(tr('goal'))}</p></section>
      <section><h3>${esc(tr('ctlTitle'))}</h3><ul class="plain">
        ${isTouch ? `<li>${esc(tr('ctlTouch'))}</li>` : ''}<li>${esc(tr('ctl1'))}</li><li>${esc(tr('ctl2'))}</li><li>${esc(tr('ctl3'))}</li><li>${esc(tr('ctlPad'))}</li></ul></section>
      <div class="cols"><section><h3>${esc(tr('pickups'))}</h3><ul class="icons">${pu}</ul></section>
      <section><h3>${esc(tr('foes'))}</h3><ul class="icons">${foes}</ul></section></div>
      <button data-nav data-act="back" class="primary">${esc(tr('back'))}</button></div>`;
  },
  pause() {
    const g = App.game;
    return `<div class="panel small"><h2>${esc(tr('paused'))}</h2><p class="sub">${esc(tr('stageN', g.stage))} · ${esc(g.stageName)}</p>
      <button data-nav data-act="resume" class="primary">${esc(tr('resume'))}</button>
      <button data-nav data-act="restart">${esc(tr('restart'))}</button>
      <button data-nav data-act="settings">${esc(tr('settings'))}</button>
      <button data-nav data-act="quit">${esc(tr('quit'))}</button></div>`;
  },
  tally() {
    const g = App.game, ps = g.players;
    const head = ps.length > 1 ? `<tr><th></th><th></th>${ps.map((p) => `<th class="p${p.i}">${esc(tr('player', p.i + 1))}</th>`).join('')}</tr>` : '';
    let delay = 250;
    const rows = ENEMY_KINDS.map((k) => {
      delay += 320;
      return `<tr style="animation-delay:${delay}ms"><td><canvas data-icon="${k}" data-size="30"></canvas></td><td class="nm">${esc(tr('k_' + k))}<small>${KINDS[k].pts}</small></td>${ps.map((p) => `<td class="n">${p.kills[k]}<small>${(p.kills[k] * KINDS[k].pts).toLocaleString()}</small></td>`).join('')}</tr>`;
    }).join('');
    delay += 380;
    const bonus = ps.some((p) => p.bonus) ? `<tr class="bonus" style="animation-delay:${delay + 300}ms"><td></td><td class="nm">${esc(tr('bonus'))}</td>${ps.map((p) => `<td class="n">${p.bonus ? '+' + p.bonus.toLocaleString() : '—'}</td>`).join('')}</tr>` : '';
    const total = `<tr class="total" style="animation-delay:${delay}ms"><td></td><td class="nm">${esc(tr('score'))}</td>${ps.map((p) => `<td class="n">${p.score.toLocaleString()}</td>`).join('')}</tr>`;
    App.tallyTicks = [570, 890, 1210, 1530, delay];
    return `<div class="panel tally"><h2>${esc(tr('clear', g.stage))}</h2><p class="sub">${esc(g.stageName)}</p>
      <table>${head}${rows}${total}${bonus}</table>
      <button data-nav data-act="next" class="primary">${esc(tr('next'))}</button></div>`;
  },
  over() {
    const g = App.game;
    const scores = g.players.map((p) => `<div class="sc p${p.i}"><small>${esc(g.players.length > 1 ? tr('player', p.i + 1) : tr('score'))}</small><b>${p.score.toLocaleString()}</b></div>`).join('');
    return `<div class="panel small over"><h2>${esc(tr('over'))}</h2><p class="sub">${esc(g.lostReason === 'base' ? tr('overBase') : tr('overTanks'))}</p>
      <div class="scores">${scores}</div>
      <p class="best">${App.newBest ? `<span class="nb">${esc(tr('newBest'))}</span> ` : ''}${esc(tr('best'))} <b>${App.best.toLocaleString()}</b> · ${esc(tr('stageN', g.stage))}</p>
      <button data-nav data-act="retry" class="primary">${esc(tr('retry'))}</button>
      ${App.custom ? `<button data-nav data-act="editor">${esc(tr('editor'))}</button>` : ''}
      <button data-nav data-act="quit">${esc(tr('quit'))}</button></div>`;
  },
};

function show(screen) {
  if (App.screen && document.activeElement && ov.contains(document.activeElement)) {
    App.focusMemo[App.screen] = navItems().indexOf(document.activeElement);
  }
  App.screen = screen;
  App.timers.forEach(clearTimeout); App.timers = [];
  if (!screen) { ov.hidden = true; ov.innerHTML = ''; cv.focus({ preventScroll: true }); return; }
  ov.hidden = false;
  ov.className = 'ov-' + screen;
  ov.innerHTML = Screens[screen]();
  paintIcons(ov);
  const items = navItems();
  const f = items[clamp(App.focusMemo[screen] || 0, 0, items.length - 1)];
  if (f) f.focus({ preventScroll: true });
  if (screen === 'tally') for (const t of App.tallyTicks) App.timers.push(setTimeout(() => Sound.play('tick'), t));
}
function refresh() { if (App.screen) { App.focusMemo[App.screen] = navItems().indexOf(document.activeElement); const s = App.screen; App.screen = null; show(s); } }
function navItems() { return [...ov.querySelectorAll('[data-nav]')]; }

ov.addEventListener('click', (e) => {
  const b = e.target.closest('[data-act]');
  if (!b) return;
  Sound.unlock();
  act(b.dataset.act);
});
ov.addEventListener('pointermove', (e) => {
  const n = e.target.closest('[data-nav]');
  if (n && document.activeElement !== n && e.pointerType === 'mouse') n.focus({ preventScroll: true });
});

function act(a) {
  switch (a) {
    case 'p1': return App.newGame(1);
    case 'p2': return App.newGame(2);
    case 'stage-': case 'stage+':
      App.sel.stage = clamp(App.sel.stage + (a === 'stage+' ? 1 : -1), 1, App.maxStage);
      store.set('lastStage', App.sel.stage); Sound.play('ui'); return refresh();
    case 'diff-': case 'diff+':
      settings.diff = (settings.diff + (a === 'diff+' ? 1 : 2)) % 3; saveSettings(); Sound.play('ui'); return refresh();
    case 'help': Sound.play('ok'); return show('help');
    case 'settings': Sound.play('ok'); App.settingsFrom = App.screen; return show('settings');
    case 'back':
      Sound.play('back');
      if (App.screen === 'settings') return show(App.settingsFrom || 'main');
      return show(App.game ? 'pause' : 'main');
    case 'set-music': settings.music = !settings.music; break;
    case 'set-sfx': settings.sfx = !settings.sfx; break;
    case 'set-shake': settings.shake = !settings.shake; break;
    case 'set-lang': settings.lang = settings.lang === 'zh' ? 'en' : 'zh'; document.documentElement.lang = settings.lang === 'zh' ? 'zh-CN' : 'en'; break;
    case 'resume': return App.resume();
    case 'restart': return App.restart();
    case 'quit': Sound.play('back'); return App.toMenu();
    case 'next': return App.next();
    case 'retry': return App.retry();
    case 'editor': return Editor.open();
  }
  if (a.startsWith('set-')) {
    saveSettings(); Sound.applySettings(); Sound.play('ui');
    if (a === 'set-lang') { labels(); if (App.game) App.game.stageName = App.custom ? tr('custom') : getStage(App.game.stage).name; }
    refresh();
  }
}

function menuKey(e) {
  const items = navItems(), n = items.length, el = document.activeElement;
  let i = items.indexOf(el);
  const go = (k) => { const t = items[(k + n) % n]; if (t) { t.focus({ preventScroll: true }); Sound.play('ui'); } };
  switch (e.code) {
    case 'ArrowDown': case 'KeyS': e.preventDefault(); go(i + 1); break;
    case 'ArrowUp': case 'KeyW': e.preventDefault(); go(i < 0 ? 0 : i - 1); break;
    case 'ArrowLeft': case 'KeyA': case 'ArrowRight': case 'KeyD': {
      e.preventDefault();
      const right = e.code === 'ArrowRight' || e.code === 'KeyD';
      if (el && el.dataset && el.dataset.sel) act(el.dataset.sel + (right ? '+' : '-'));
      else if (el && el.parentElement && el.parentElement.classList.contains('pair')) go(i + (right ? 1 : -1));
      break;
    }
    case 'Enter': case 'NumpadEnter': case 'Space':
      e.preventDefault();
      if (e.repeat) break;
      if (i < 0) { if (items[0]) items[0].click(); break; }
      if (el.dataset.sel) act(el.dataset.sel + '+'); else el.click();
      break;
    case 'Escape':
      e.preventDefault();
      if (App.screen === 'pause') App.resume();
      else if (App.screen === 'help' || App.screen === 'settings') act('back');
      break;
    case 'KeyM': toggleMute(); break;
  }
}

// ---------------------------------------------------------------------------
// HUD
// ---------------------------------------------------------------------------
const hud = { sig: '' };
function labels() {
  for (const e of document.querySelectorAll('[data-t]')) e.textContent = tr(e.dataset.t);
  hud.sig = '';
}
function updateHUD() {
  const g = App.game;
  if (!g || App.state === 'editor') return;
  const ps = g.players;
  const sig = [g.stage, g.stageName, g.queue.length, g.enemiesLeft(), App.best, settings.lang,
    ...ps.map((p) => [p.score, p.lives, p.lvl, p.out ? 1 : 0].join(':'))].join('|');
  if (sig === hud.sig) return;
  hud.sig = sig;
  $('#h-stage').textContent = g.stage;
  $('#h-stname').textContent = g.stageName;
  $('#h-foes').textContent = g.enemiesLeft();
  const icons = $('#h-icons');
  if (icons.childElementCount !== g.queue.length) icons.innerHTML = '<i></i>'.repeat(g.queue.length);
  for (let i = 0; i < 2; i++) {
    const card = $('#h-p' + i), p = ps[i];
    card.hidden = !p;
    if (!p) continue;
    card.querySelector('.nm').textContent = tr('player', i + 1);
    card.querySelector('.sc').textContent = p.score.toLocaleString();
    card.querySelector('.lv b').textContent = p.out ? tr('out') : Math.max(0, p.lives);
    card.classList.toggle('out', p.out);
    card.querySelectorAll('.pips i').forEach((e, k) => e.classList.toggle('on', k < p.lvl));
  }
  $('#h-best').textContent = Math.max(App.best, ...ps.map((p) => p.score)).toLocaleString();
}

// ---------------------------------------------------------------------------
// Flow
// ---------------------------------------------------------------------------
App.setState = function (s) { this.state = s; document.body.dataset.state = s; };
App.newGame = function (players, opts = {}) {
  Sound.unlock();
  const custom = opts.custom || null;
  this.custom = custom;
  const stage = opts.stage || (custom ? 1 : this.sel.stage);
  this.game = new Game({ players, stage, diff: settings.diff, custom: custom ? custom.rows : null, customTheme: custom ? custom.theme : 0 });
  this.players = players;
  Art.attach(this.game.world);
  Input.order.length = 0;
  hud.sig = '';
  show(null);
  this.intro();
};
App.intro = function () {
  const g = this.game;
  this.setState('intro'); this.introT = 2.2; g.hold = true;
  const bn = $('#banner');
  $('#bn-stage').textContent = tr('stageN', g.stage);
  $('#bn-name').textContent = g.stageName;
  bn.classList.remove('go'); void bn.offsetWidth; bn.classList.add('go');
  Sound.music('battle'); Sound.play('start');
};
App.pause = function () {
  if (this.state !== 'play' && this.state !== 'intro') return;
  this.prev = this.state;
  this.setState('pause'); show('pause');
  Sound.music(null); Sound.engine(0); Sound.play('pause');
};
App.resume = function () {
  show(null); this.setState(this.prev || 'play');
  Sound.music('battle'); Sound.play('ok');
};
App.restart = function () {
  this.game.restartStage(); hud.sig = ''; Input.order.length = 0; show(null); this.intro();
};
App.onClear = function () {
  const g = this.game;
  if (!this.custom) {
    this.maxStage = Math.max(this.maxStage, g.stage + 1); store.set('maxStage', this.maxStage);
    this.sel.stage = Math.min(this.maxStage, g.stage + 1); store.set('lastStage', this.sel.stage);
  }
  this.saveBest();
  this.setState('tally'); show('tally');
  Sound.music(null); Sound.engine(0); Sound.play('clear');
};
App.next = function () { this.game.nextStage(); hud.sig = ''; Input.order.length = 0; show(null); this.intro(); };
App.saveBest = function () {
  const top = Math.max(0, ...this.game.players.map((p) => p.score));
  this.newBest = top > this.best;
  if (this.newBest) { this.best = top; store.set('best', top); }
};
App.onOver = function () {
  this.saveBest();
  this.setState('over'); show('over');
  Sound.music(null); Sound.engine(0); Sound.play('over');
};
App.retry = function () {
  const g = this.game;
  this.newGame(g.players.length, { custom: this.custom, stage: this.custom ? 1 : g.stage });
};
App.toMenu = function () {
  this.game = null; this.custom = null;
  this.setState('menu');
  this.demo = new Game({ players: 2, demo: true, stage: randi(1, STAGES.length), diff: 1 });
  Art.attach(this.demo.world);
  show('main');
  Sound.music('menu'); Sound.engine(0);
};

// ---------------------------------------------------------------------------
// Map editor
// ---------------------------------------------------------------------------
const TOOLS = [[BRICK, 'ed_brick'], [STEEL, 'ed_steel'], [WATER, 'ed_water'], [BUSH, 'ed_bush'], [ICE, 'ed_ice'], [EMPTY, 'ed_erase']];
const THEME_NAMES = { en: ['Dusk', 'Jungle', 'Desert', 'Tundra'], zh: ['黄昏', '丛林', '沙漠', '冻原'] };
const Editor = {
  world: null, tool: BRICK, brush: 2, mirror: true, theme: 0, copy: 1, paint: null, hover: null, saveT: 0,
  open() {
    Sound.unlock();
    this.prevGame = App.game;
    App.game = null;
    App.setState('editor'); show(null);
    const saved = store.get('custom', null);
    this.world = new World();
    if (saved && Array.isArray(saved.rows)) { this.theme = saved.theme | 0; this.world.load(saved.rows, this.theme); }
    else this.world.load(Array(ROWS).fill('.'.repeat(COLS)), this.theme);
    Art.attach(this.world);
    this.panel();
    Sound.music('menu');
  },
  close() { this.save(); App.toMenu(); },
  save() { store.set('custom', { rows: this.world.toRows(), theme: this.theme }); },
  panel() {
    const tn = THEME_NAMES[settings.lang] || THEME_NAMES.en;
    $('#edit').innerHTML = `
      <div class="tools">${TOOLS.map(([v, k]) => `<button class="tool${this.tool === v ? ' on' : ''}" data-tool="${v}"><i class="sw sw${v}"></i>${esc(tr(k))}</button>`).join('')}</div>
      <div class="opts">
        <button data-ed="brush">${esc(tr('ed_brush'))} <b>${this.brush}×${this.brush}</b></button>
        <button data-ed="mirror">${esc(tr('ed_mirror'))} <b>${esc(onOff(this.mirror))}</b></button>
        <button data-ed="theme"><b>${esc(tn[this.theme])}</b></button>
        <span class="copy"><button data-ed="copy-" aria-label="−">‹</button><button data-ed="copy">${esc(tr('ed_load'))} <b>${this.copy}</b></button><button data-ed="copy+" aria-label="+">›</button></span>
        <button data-ed="clear">${esc(tr('ed_clear'))}</button>
      </div>
      <button data-ed="play" class="primary">${esc(tr('ed_play'))}</button>
      <button data-ed="done">${esc(tr('ed_done'))}</button>
      <p class="hint">${esc(tr('ed_hint'))}</p>`;
  },
  action(a) {
    Sound.play('ui');
    if (a === 'brush') this.brush = this.brush === 2 ? 1 : 2;
    else if (a === 'mirror') this.mirror = !this.mirror;
    else if (a === 'theme') { this.theme = (this.theme + 1) % THEMES.length; this.world.themeIdx = this.theme; this.world.theme = THEMES[this.theme]; this.world.full = true; this.save(); }
    else if (a === 'copy-' || a === 'copy+') this.copy = clamp(this.copy + (a === 'copy+' ? 1 : -1), 1, STAGES.length);
    else if (a === 'copy') { const st = getStage(this.copy); this.theme = st.theme; this.world.load(st.rows, st.theme); this.save(); }
    else if (a === 'clear') { this.world.load(Array(ROWS).fill('.'.repeat(COLS)), this.theme); this.save(); }
    else if (a === 'play') { this.save(); App.newGame(1, { custom: { rows: this.world.toRows(), theme: this.theme } }); return; }
    else if (a === 'done') return this.close();
    this.panel();
  },
  cellAt(e) {
    const r = cv.getBoundingClientRect();
    return { x: (e.clientX - r.left) / r.width * W, y: (e.clientY - r.top) / r.height * H };
  },
  cells(p) {
    const b = this.brush, out = [];
    const cx0 = Math.floor(p.x / CELL - (b === 2 ? 0.5 : 0)), cy0 = Math.floor(p.y / CELL - (b === 2 ? 0.5 : 0));
    for (let j = 0; j < b; j++) for (let i = 0; i < b; i++) {
      const cx = cx0 + i, cy = cy0 + j;
      if (cx < 0 || cy < 0 || cx >= COLS || cy >= ROWS) continue;
      out.push([cx, cy]);
      if (this.mirror && COLS - 1 - cx !== cx) out.push([COLS - 1 - cx, cy]);
    }
    return out;
  },
  apply(p, erase) {
    const v = erase ? EMPTY : this.tool;
    let changed = false;
    for (const [cx, cy] of this.cells(p)) {
      if (isReservedCell(cx, cy)) continue;
      if (this.world.cellAt(cx, cy) !== v || this.world.at(cx * 2 + 1, cy * 2 + 1) !== v) { this.world.setCell(cx, cy, v); changed = true; }
    }
    if (changed) { clearTimeout(this.saveT); this.saveT = setTimeout(() => this.save(), 400); }
  },
  render(time) {
    const rs = Art.rs;
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.fillStyle = '#15160f'; ctx.fillRect(0, 0, cv.width, cv.height);
    ctx.setTransform(rs, 0, 0, rs, 0, 0);
    Art.sync();
    ctx.drawImage(Art.ground, 0, 0, W, H);
    ctx.drawImage(Art.terr, 0, 0, W, H);
    Art.drawWater(ctx, time);
    drawBase(ctx, true, time);
    ctx.drawImage(Art.bush, 0, 0, W, H);
    ctx.strokeStyle = 'rgba(255,255,255,0.07)'; ctx.lineWidth = 0.5; ctx.beginPath();
    for (let x = 16; x < W; x += 16) { ctx.moveTo(x, 0); ctx.lineTo(x, H); }
    for (let y = 16; y < H; y += 16) { ctx.moveTo(0, y); ctx.lineTo(W, y); }
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.12)'; ctx.beginPath(); ctx.moveTo(W / 2, 0); ctx.lineTo(W / 2, H); ctx.stroke();
    ctx.setLineDash([3, 3]); ctx.lineWidth = 1.2;
    for (const [x, y] of ESPAWN) { ctx.strokeStyle = '#ff6a4a'; ctx.strokeRect(x * CELL + 1, y * CELL + 1, 30, 30); }
    PSPAWN.forEach(([x, y], i) => { ctx.strokeStyle = i ? '#5ff0d9' : '#ffd75a'; ctx.strokeRect(x * CELL + 1, y * CELL + 1, 30, 30); });
    ctx.setLineDash([]);
    if (this.hover) {
      ctx.strokeStyle = this.tool === EMPTY ? '#ff6a4a' : '#fff'; ctx.lineWidth = 1;
      for (const [cx, cy] of this.cells(this.hover)) ctx.strokeRect(cx * CELL + 0.5, cy * CELL + 0.5, CELL - 1, CELL - 1);
    }
  },
};
$('#edit').addEventListener('click', (e) => {
  const t = e.target.closest('[data-tool]');
  if (t) { Editor.tool = +t.dataset.tool; Sound.play('ui'); Editor.panel(); return; }
  const b = e.target.closest('[data-ed]');
  if (b) Editor.action(b.dataset.ed);
});
cv.addEventListener('pointerdown', (e) => {
  if (App.state !== 'editor') return;
  cv.setPointerCapture(e.pointerId);
  Editor.paint = { erase: e.button === 2 || Editor.tool === EMPTY };
  const p = Editor.cellAt(e); Editor.hover = p; Editor.apply(p, Editor.paint.erase);
  e.preventDefault();
});
cv.addEventListener('pointermove', (e) => {
  if (App.state !== 'editor') return;
  const p = Editor.cellAt(e); Editor.hover = p;
  if (Editor.paint) Editor.apply(p, Editor.paint.erase);
});
const endPaint = () => { Editor.paint = null; };
cv.addEventListener('pointerup', endPaint); cv.addEventListener('pointercancel', endPaint);
cv.addEventListener('pointerleave', () => { if (!Editor.paint) Editor.hover = null; });

// ---------------------------------------------------------------------------
// HUD buttons
// ---------------------------------------------------------------------------
$('#b-pause').innerHTML = SVG_PAUSE;
$('#b-pause').addEventListener('click', () => { Sound.unlock(); App.pause(); });
$('#b-sound').addEventListener('click', () => { Sound.unlock(); toggleMute(); });

// ---------------------------------------------------------------------------
// Main loop
// ---------------------------------------------------------------------------
const STEP = 1 / 60;
let last = performance.now(), acc = 0;
function frame(now) {
  requestAnimationFrame(frame);
  let dt = (now - last) / 1000; last = now;
  if (!(dt > 0)) dt = 0;
  if (dt > 0.1) dt = 0.1;
  App.time += dt;
  pollPads();
  if (App.state === 'editor') { Editor.render(App.time); return; }
  const g = App.game || App.demo;
  if (!g) return;
  const running = App.state === 'play' || App.state === 'intro' || App.state === 'over' || App.state === 'menu';
  let alpha = 1;
  if (running) {
    if (App.game && App.state === 'play') {
      const two = App.game.players.length > 1;
      for (const p of App.game.players) p.input = playerInput(p.i, two);
    } else if (App.game) for (const p of App.game.players) p.input = { dir: -1, fire: false };
    acc += dt;
    let n = 0;
    while (acc >= STEP && n < 6) { g.update(STEP); acc -= STEP; n++; }
    if (n >= 6) acc = 0;
    alpha = acc / STEP;
    Art.fadeDecals(dt);
    if (App.game) {
      while (App.game.ev.length) {
        const e = App.game.ev.shift();
        if (e.type === 'clear') App.onClear();
        else if (e.type === 'over') App.onOver();
        else if (e.type === 'lost') { Sound.music(null); }
      }
    } else g.ev.length = 0;
  }
  if (App.state === 'intro') {
    App.introT -= dt;
    if (App.introT <= 0) { App.setState('play'); App.game.hold = false; }
  }
  renderGame(ctx, g, alpha, App.time, cv);
  updateHUD();
  // engine rumble follows the players' tanks
  let lvl = 0;
  if (App.game && App.state === 'play') for (const p of App.game.players) if (p.tank && p.tank.spawnT <= 0) lvl = Math.max(lvl, p.tank.moving ? 1 : 0.35);
  Sound.engine(lvl);
}

// ---------------------------------------------------------------------------
// Boot
// ---------------------------------------------------------------------------
function boot() {
  document.documentElement.lang = settings.lang === 'zh' ? 'zh-CN' : 'en';
  labels();
  layout();
  App.toMenu();
  // First user gesture unlocks audio; start menu music then.
  const unlock = () => { Sound.unlock(); if (App.state === 'menu' || App.state === 'editor') Sound.music('menu'); };
  window.addEventListener('pointerdown', unlock, { once: true });
  window.addEventListener('keydown', unlock, { once: true });
  requestAnimationFrame((t) => { last = t; frame(t); });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { hud.sig = ''; });
  window.__ib = { App, Editor, Input, Art, get game() { return App.game; } };
}
boot();
