'use strict';
// ---------------------------------------------------------------------------
// App shell: layout, input, HUD, menus and the main loop
// ---------------------------------------------------------------------------
const $ = (s, r = document) => r.querySelector(s);
const cv = $('#cv'), ctx = cv.getContext('2d'), ov = $('#ov');
const isTouch = (window.matchMedia && matchMedia('(pointer: coarse)').matches) || navigator.maxTouchPoints > 0;
document.body.classList.toggle('touch', isTouch);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const TARGETS = [3, 5, 7, 10];

const App = {
  state: 'menu', screen: null, game: null, demo: null, cfg: null, time: 0,
  maxMission: Math.max(1, store.get('maxMission', 1) | 0), best: store.get('best', 0) | 0,
  sel: { mission: 1 }, focusMemo: {}, settingsFrom: 'main', newBest: false, timers: [],
  roundT: 0, demoNextT: 0, layoutArena: null,
};
App.sel.mission = clamp(store.get('lastMission', 1) | 0, 1, App.maxMission);
if (!TARGETS.includes(settings.target)) settings.target = 5;
settings.humans = clamp(settings.humans | 0, 1, 2); settings.bots = clamp(settings.bots | 0, 0, 3);
if (settings.humans + settings.bots < 2) settings.bots = 1;

// ---------------------------------------------------------------------------
// Layout
// ---------------------------------------------------------------------------
function orient() {
  const port = innerHeight > innerWidth * 1.05;
  document.body.classList.toggle('port', port);
  document.body.classList.toggle('land', !port);
}
App.aspect = function () {
  orient();
  const r = $('#scr').getBoundingClientRect();
  return Math.max(1, r.width - 22) / Math.max(1, r.height - 22);
};
function layout() {
  orient();
  const g = App.game || App.demo;
  if (!g) return;
  const A = g.arena, LW = A.W + ARENA_M * 2, LH = A.H + ARENA_M * 2;
  const area = $('#scr').getBoundingClientRect();
  const dpr = Math.min(window.devicePixelRatio || 1, 3);
  const pad = 22;
  const scale = Math.max(0.2, Math.min((area.width - pad) / LW, (area.height - pad) / LH));
  const rs = clamp(Math.floor(scale * dpr * 8) / 8, 0.5, 4);
  cv.width = Math.round(LW * rs); cv.height = Math.round(LH * rs);
  const scr = $('#screen');
  scr.style.width = (LW * rs / dpr) + 'px'; scr.style.height = (LH * rs / dpr) + 'px';
  Art.setScale(rs);
  App.layoutArena = A;
}
let layoutTimer = 0;
window.addEventListener('resize', () => { clearTimeout(layoutTimer); layoutTimer = setTimeout(layout, 120); });

// ---------------------------------------------------------------------------
// Input
// ---------------------------------------------------------------------------
const KEY1 = { KeyW: 'u', KeyS: 'd', KeyA: 'l', KeyD: 'r' };
const KEY2 = { ArrowUp: 'u', ArrowDown: 'd', ArrowLeft: 'l', ArrowRight: 'r' };
const FIRE1 = ['Space', 'KeyF', 'KeyG', 'KeyQ'];
const FIRE2 = ['Enter', 'NumpadEnter', 'Numpad0', 'ShiftRight', 'Slash', 'ControlRight', 'Period'];
// `tap` latches fire presses so a quick tap between two frames still counts.
const Input = { down: new Set(), tap: new Set(), touch: { ax: 0, ay: 0, mag: 0, fire: false, tap: false }, pads: [], prevPads: [] };

function playerInput(i, two) {
  const d = Input.down, tp = Input.tap;
  let u = 0, dn = 0, l = 0, r = 0, fire = false;
  const map = (m) => { for (const c in m) if (d.has(c)) { const k = m[c]; if (k === 'u') u = 1; else if (k === 'd') dn = 1; else if (k === 'l') l = 1; else r = 1; } };
  if (i === 0) { map(KEY1); for (const f of FIRE1) if (d.has(f) || tp.has(f)) fire = true; }
  if (i === 1 || !two) { map(KEY2); for (const f of FIRE2) if (d.has(f) || tp.has(f)) fire = true; }
  let inp = settings.steer === 'direct' ? { abs: true, ax: r - l, ay: dn - u, fire } : { fwd: u - dn, turn: r - l, fire };
  const pad = two ? Input.pads[i] : Input.pads[0];
  if (pad) {
    if (pad.mag > 0.3) inp = { abs: true, ax: pad.ax, ay: pad.ay, fire: inp.fire };
    else if (pad.du || pad.dd || pad.dl || pad.dr) inp = { fwd: pad.du - pad.dd, turn: pad.dr - pad.dl, fire: inp.fire };
    if (pad.fire) inp.fire = true;
  }
  if (i === 0 && Input.touch.mag > 0.12) inp = { abs: true, ax: Input.touch.ax, ay: Input.touch.ay, fire: inp.fire };
  if (i === 0 && (Input.touch.fire || Input.touch.tap)) inp.fire = true;
  return inp;
}

function pollPads() {
  const raw = navigator.getGamepads ? navigator.getGamepads() : [];
  const list = [];
  for (const p of raw || []) {
    if (!p || !p.connected) continue;
    const b = (i) => !!(p.buttons[i] && p.buttons[i].pressed);
    const ax = p.axes[0] || 0, ay = p.axes[1] || 0, mag = Math.hypot(ax, ay);
    const du = b(12) ? 1 : 0, dd = b(13) ? 1 : 0, dl = b(14) ? 1 : 0, dr = b(15) ? 1 : 0;
    let dir = -1;
    if (du) dir = 0; else if (dr) dir = 1; else if (dd) dir = 2; else if (dl) dir = 3;
    else if (mag > 0.5) dir = Math.abs(ax) > Math.abs(ay) ? (ax > 0 ? 1 : 3) : (ay > 0 ? 2 : 0);
    list.push({ ax, ay, mag, du, dd, dl, dr, dir, fire: b(0) || b(1) || b(2) || b(3) || b(4) || b(5) || b(6) || b(7), a: b(0), back: b(1) || b(8), start: b(9) });
  }
  const prev = Input.prevPads;
  Input.pads = list; Input.prevPads = list;
  list.forEach((p, i) => {
    const q = prev[i] || {};
    const fake = (code) => onKey({ code, repeat: false, preventDefault() {}, synthetic: true });
    if (p.start && !q.start) fake(App.state === 'play' ? 'Escape' : 'Enter');
    if (!ov.hidden) {
      if (p.dir !== q.dir && p.dir >= 0) fake(['ArrowUp', 'ArrowRight', 'ArrowDown', 'ArrowLeft'][p.dir]);
      if (p.a && !q.a) fake('Enter');
      if (p.back && !q.back) fake('Escape');
    }
  });
}

function onKey(e) {
  if (!e.synthetic) Sound.unlock();
  if (!ov.hidden) { menuKey(e); return; }
  const code = e.code;
  if (code === 'Escape' || code === 'KeyP') { if (!e.repeat) App.pause(); e.preventDefault(); return; }
  if (code === 'KeyM') { if (!e.repeat) toggleMute(); return; }
  if (code in KEY1 || code in KEY2 || FIRE1.includes(code) || FIRE2.includes(code)) { e.preventDefault(); Input.down.add(code); if (!e.repeat && (FIRE1.includes(code) || FIRE2.includes(code))) Input.tap.add(code); }
}
window.addEventListener('keydown', onKey);
window.addEventListener('keyup', (e) => {
  Input.down.delete(e.code);
  if (!ov.hidden && (e.code === 'Space' || e.code === 'Enter')) e.preventDefault();
});
window.addEventListener('blur', () => { Input.down.clear(); Input.tap.clear(); Input.touch.mag = 0; Input.touch.fire = false; });
document.addEventListener('visibilitychange', () => { if (document.hidden) App.pause(); });

(function touchControls() {
  const stick = $('#stick'), knob = $('#knob'), fire = $('#fire');
  let id = null;
  const update = (e) => {
    const r = stick.getBoundingClientRect();
    let dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2);
    const d = Math.hypot(dx, dy), max = r.width / 2 - 18;
    if (d > max) { dx *= max / d; dy *= max / d; }
    knob.style.transform = `translate(${dx}px, ${dy}px)`;
    Input.touch.ax = dx / max; Input.touch.ay = dy / max; Input.touch.mag = Math.min(1, d / max);
  };
  const end = (e) => {
    if (e.pointerId !== id) return;
    id = null; Input.touch.mag = 0; knob.style.transform = '';
  };
  stick.addEventListener('pointerdown', (e) => { Sound.unlock(); id = e.pointerId; stick.setPointerCapture(id); update(e); e.preventDefault(); });
  stick.addEventListener('pointermove', (e) => { if (e.pointerId === id) update(e); });
  stick.addEventListener('pointerup', end); stick.addEventListener('pointercancel', end);
  const fdown = (e) => { Sound.unlock(); Input.touch.fire = true; Input.touch.tap = true; fire.classList.add('on'); fire.setPointerCapture(e.pointerId); e.preventDefault(); };
  const fup = () => { Input.touch.fire = false; fire.classList.remove('on'); };
  fire.addEventListener('pointerdown', fdown);
  fire.addEventListener('pointerup', fup); fire.addEventListener('pointercancel', fup);
  for (const el of [stick, fire, cv]) el.addEventListener('contextmenu', (e) => e.preventDefault());
})();

function toggleMute() { $('#b-sound').classList.toggle('off', Sound.toggleMute()); }

// ---------------------------------------------------------------------------
// Icons drawn with the game's own art
// ---------------------------------------------------------------------------
function paintIcon(c) {
  const dpr = Math.min(window.devicePixelRatio || 1, 3);
  const size = +(c.dataset.size || 36), k = c.dataset.icon || '';
  c.width = size * dpr; c.height = size * dpr; c.style.width = size + 'px'; c.style.height = size + 'px';
  const g = c.getContext('2d');
  g.setTransform(dpr * size / 36, 0, 0, dpr * size / 36, 0, 0);
  g.clearRect(0, 0, 36, 36);
  if (k.startsWith('w-')) {
    g.translate(18, 18);
    g.fillStyle = '#2a2a22'; rr(g, -15, -15, 30, 30, 5); g.fill();
    g.fillStyle = '#efe5c6'; rr(g, -13.6, -13.6, 27.2, 27.2, 4); g.fill();
    drawWIcon(g, k.slice(2), 22);
  } else if (k.startsWith('wi-')) {
    g.translate(18, 18); drawWIcon(g, k.slice(3), 32);
  } else if (k.startsWith('slot-')) {
    g.scale(1.25, 1.25);
    drawTank(g, { pal: SLOT_PAL[+k.slice(5)], x: 14.4, y: 14.8, a: -Math.PI / 2, tread: 0, recoil: 0, kind: 'std', time: 0 });
  } else if (k.startsWith('kind-')) {
    g.scale(1.25, 1.25);
    const kind = k.slice(5);
    drawTank(g, { pal: KIND_PAL[kind], x: 14.4, y: 14.8, a: -Math.PI / 2, tread: 0, recoil: 0, kind, hp: 2, time: 0 });
  }
}
function paintIcons(root) { for (const c of root.querySelectorAll('canvas[data-icon]')) paintIcon(c); }

// ---------------------------------------------------------------------------
// Overlay screens
// ---------------------------------------------------------------------------
const SVG_PAUSE = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/></svg>';
const onOff = (v) => (v ? tr('on') : tr('off'));
const selRow = (key, label, value, sub) => `<div class="sel" data-nav tabindex="0" data-sel="${key}"><button tabindex="-1" data-act="${key}-" aria-label="−">‹</button><span>${esc(label)} <b>${esc(value)}</b>${sub ? `<small>${esc(sub)}</small>` : ''}</span><button tabindex="-1" data-act="${key}+" aria-label="+">›</button></div>`;
const pips = (n, on, fresh = -1) => `<span class="pips">${Array.from({ length: n }, (_, i) => `<i class="${i < on ? 'on' : ''}${i === fresh ? ' new' : ''}"></i>`).join('')}</span>`;

const Screens = {
  main() {
    const other = settings.lang === 'zh' ? 'Iron Bastion: Ricochet' : '钢铁堡垒：反弹';
    return `<div class="title"><p class="kick">${esc(tr('kicker'))}</p><h1>${esc(tr('title'))}</h1><p class="alt">${esc(other)}</p><p class="tag">${esc(tr('tag'))}</p></div>
    <div class="panel menu">
      <button data-nav data-act="versus" class="primary">${esc(tr('versus'))}</button>
      <button data-nav data-act="campaign">${esc(tr('campaign'))}</button>
      <div class="pair"><button data-nav data-act="help">${esc(tr('help'))}</button><button data-nav data-act="settings">${esc(tr('settings'))}</button></div>
      ${App.best ? `<p class="best">${esc(tr('campaign'))} · ${esc(tr('best'))} <b>${App.best.toLocaleString()}</b></p>` : ''}
    </div>
    <p class="hint">${esc(isTouch ? '' : tr('startHint'))}</p>`;
  },
  versus() {
    return `<div class="panel small"><h2>${esc(tr('versus'))}</h2>
      ${selRow('hum', tr('humans'), settings.humans)}
      ${selRow('bots', tr('bots'), settings.bots || tr('none'))}
      ${selRow('skill', tr('skill'), tr('s' + settings.skill))}
      ${selRow('target', tr('target'), settings.target)}
      <button data-nav data-act="go-versus" class="primary">${esc(tr('startBattle'))}</button>
      <button data-nav data-act="back">${esc(tr('back'))}</button></div>`;
  },
  campaign() {
    return `<div class="panel small"><h2>${esc(tr('campaign'))}</h2>
      ${selRow('pl', tr('players'), settings.coop > 1 ? tr('coop') : tr('solo'))}
      ${selRow('mis', tr('mission'), App.sel.mission)}
      ${selRow('diff', tr('diff'), tr(DIFFS[settings.diff].key))}
      <button data-nav data-act="go-campaign" class="primary">${esc(tr('start'))}</button>
      <button data-nav data-act="back">${esc(tr('back'))}</button></div>`;
  },
  settings() {
    const row = (k, v) => `<button data-nav data-act="set-${k}" class="row"><span>${esc(tr(k))}</span><b>${esc(v)}</b></button>`;
    return `<div class="panel small"><h2>${esc(tr('settings'))}</h2>
      ${row('music', onOff(settings.music))}${row('sfx', onOff(settings.sfx))}${row('shake', onOff(settings.shake))}
      ${row('steer', tr('steer_' + settings.steer))}${row('lang', tr('langName'))}
      <button data-nav data-act="back" class="primary">${esc(tr('back'))}</button></div>`;
  },
  help() {
    const ws = WEAPONS.map((w) => `<li><canvas data-icon="w-${w}" data-size="34"></canvas><div><b>${esc(tr('w_' + w))}</b><span>${esc(tr('wd_' + w))}</span></div></li>`).join('');
    const foes = ENEMY_KINDS.map((k) => `<li><canvas data-icon="kind-${k}" data-size="34"></canvas><div><b>${esc(tr('k_' + k))} <em>${KINDS[k].pts}</em></b><span>${esc(tr('kd_' + k))}</span></div></li>`).join('');
    return `<div class="panel wide help"><h2>${esc(tr('help'))}</h2>
      <section><h3>${esc(tr('goalTitle'))}</h3><ul class="plain"><li>${esc(tr('goal1'))}</li><li>${esc(tr('goal2'))}</li><li>${esc(tr('goal3'))}</li></ul></section>
      <section><h3>${esc(tr('ctlTitle'))}</h3><ul class="plain">
        ${isTouch ? `<li>${esc(tr('ctlTouch'))}</li>` : ''}<li>${esc(tr('ctl1'))}</li><li>${esc(tr('ctl2'))}</li><li>${esc(tr('ctl3'))}</li><li>${esc(tr('ctlPad'))}</li></ul></section>
      <section><h3>${esc(tr('weapons'))}</h3><ul class="icons">${ws}</ul></section>
      <section><h3>${esc(tr('foes'))}</h3><ul class="icons">${foes}</ul></section>
      <button data-nav data-act="back" class="primary">${esc(tr('back'))}</button></div>`;
  },
  pause() {
    const g = App.game;
    const sub = g.mode === 'campaign' ? tr('missionN', g.mission) : tr('roundN', g.round) + ' · ' + tr('firstTo', g.target);
    return `<div class="panel small"><h2>${esc(tr('paused'))}</h2><p class="sub">${esc(sub)}</p>
      <button data-nav data-act="resume" class="primary">${esc(tr('resume'))}</button>
      <button data-nav data-act="restart">${esc(tr('restart'))}</button>
      <button data-nav data-act="settings">${esc(tr('settings'))}</button>
      <button data-nav data-act="quit">${esc(tr('quit'))}</button></div>`;
  },
  round() {
    const g = App.game, w = g.lastWinner;
    const rows = g.entrants.map((e) => `<div class="st${e === w ? ' win' : ''}" style="--c:${SLOT_PAL[e.slot].ui}"><canvas data-icon="slot-${e.slot}" data-size="30"></canvas><div><div class="nm">${esc(e.name)}</div>${pips(g.target, e.score, e === w ? e.score - 1 : -1)}</div><b>${e.score}</b></div>`).join('');
    return `<div class="panel small"><h2>${esc(w ? (w.human && g.players.length === 1 ? tr('youScore') : tr('scores', w.name)) : tr('draw'))}</h2><p class="sub">${esc(tr('roundN', g.round))} · ${esc(tr('firstTo', g.target))}</p>
      <div class="standings">${rows}</div>
      <button data-nav data-act="continue" class="primary">${esc(tr('fight'))}</button></div>`;
  },
  match() {
    const g = App.game, champ = g.entrants.find((e) => e.score >= g.target);
    const list = g.entrants.slice().sort((a, b) => b.score - a.score);
    const rows = list.map((e) => `<div class="st${e === champ ? ' win' : ''}" style="--c:${SLOT_PAL[e.slot].ui}"><canvas data-icon="slot-${e.slot}" data-size="30"></canvas><div><div class="nm">${esc(e.name)}</div>${pips(g.target, e.score)}</div><b>${e.score}</b></div>`).join('');
    return `<div class="panel small"><h2>${esc(champ && champ.human && g.players.length === 1 ? tr('youWin') : tr('wins', champ ? champ.name : '—'))}</h2><p class="sub">${esc(tr('matchOver'))} · ${esc(tr('roundN', g.round))}</p>
      <div class="standings">${rows}</div>
      <button data-nav data-act="rematch" class="primary">${esc(tr('rematch'))}</button>
      <button data-nav data-act="quit">${esc(tr('quit'))}</button></div>`;
  },
  tally() {
    const g = App.game, ps = g.players;
    const head = ps.length > 1 ? `<tr><th></th><th></th>${ps.map((p) => `<th>${esc(tr('p', p.pi + 1))}</th>`).join('')}</tr>` : '';
    let delay = 200;
    const kinds = ENEMY_KINDS.filter((k) => ps.some((p) => p.kills[k] > 0) || g.mission >= { rookie: 1, ranger: 2, hunter: 4, warden: 5 }[k]);
    const rows = kinds.map((k) => {
      delay += 260;
      return `<tr style="animation-delay:${delay}ms"><td><canvas data-icon="kind-${k}" data-size="30"></canvas></td><td class="nm">${esc(tr('k_' + k))}<small>${KINDS[k].pts}</small></td>${ps.map((p) => `<td class="n">${p.kills[k]}<small>${(p.kills[k] * KINDS[k].pts).toLocaleString()}</small></td>`).join('')}</tr>`;
    }).join('');
    delay += 300;
    const b1 = `<tr class="bonus" style="animation-delay:${delay}ms"><td></td><td class="nm">${esc(tr('bonusClear'))}</td>${ps.map((p) => `<td class="n">+${(p.bonusClear || 0).toLocaleString()}</td>`).join('')}</tr>`;
    delay += 260;
    const b2 = ps.some((p) => p.bonusFlawless) ? `<tr class="bonus" style="animation-delay:${delay}ms"><td></td><td class="nm">${esc(tr('bonusFlawless'))}</td>${ps.map((p) => `<td class="n">${p.bonusFlawless ? '+' + p.bonusFlawless.toLocaleString() : '—'}</td>`).join('')}</tr>` : '';
    delay += 300;
    const total = `<tr class="total" style="animation-delay:${delay}ms"><td></td><td class="nm">${esc(tr('score'))}</td>${ps.map((p) => `<td class="n">${p.score.toLocaleString()}</td>`).join('')}</tr>`;
    const life = g.lifeBonus ? `<tr class="bonus" style="animation-delay:${delay + 260}ms"><td></td><td class="nm">${esc(tr('life'))}</td>${ps.map(() => '<td class="n">+1</td>').join('')}</tr>` : '';
    App.tallyTicks = [];
    for (let t = 460; t <= delay + 260; t += 260) App.tallyTicks.push(t);
    return `<div class="panel tally"><h2>${esc(tr('clear', g.mission))}</h2>
      <table>${head}${rows}${b1}${b2}${total}${life}</table>
      <button data-nav data-act="next" class="primary">${esc(tr('next'))}</button></div>`;
  },
  over() {
    const g = App.game;
    const scores = g.players.map((p) => `<div class="sc"><small>${esc(g.players.length > 1 ? tr('player', p.pi + 1) : tr('score'))}</small><b>${p.score.toLocaleString()}</b></div>`).join('');
    return `<div class="panel small over"><h2>${esc(tr('over'))}</h2><p class="sub">${esc(tr('overSub', g.mission))}</p>
      <div class="scores">${scores}</div>
      <p class="best">${App.newBest ? `<span class="nb">${esc(tr('newBest'))}</span> ` : ''}${esc(tr('best'))} <b>${App.best.toLocaleString()}</b></p>
      <button data-nav data-act="retry" class="primary">${esc(tr('retry'))}</button>
      <button data-nav data-act="quit">${esc(tr('quit'))}</button></div>`;
  },
};

function show(screen) {
  if (App.screen && document.activeElement && ov.contains(document.activeElement)) App.focusMemo[App.screen] = navItems().indexOf(document.activeElement);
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
  const step = (k, d) => (a.endsWith('+') ? d : -d);
  switch (a) {
    case 'versus': Sound.play('ok'); return show('versus');
    case 'campaign': Sound.play('ok'); return show('campaign');
    case 'help': Sound.play('ok'); return show('help');
    case 'settings': Sound.play('ok'); App.settingsFrom = App.screen; return show('settings');
    case 'back':
      Sound.play('back');
      if (App.screen === 'settings') return show(App.settingsFrom === 'pause' ? 'pause' : 'main');
      return show(App.game && App.state === 'pause' ? 'pause' : 'main');
    case 'hum-': case 'hum+':
      settings.humans = settings.humans === 1 ? 2 : 1;
      if (settings.humans + settings.bots < 2) settings.bots = 1;
      break;
    case 'bots-': case 'bots+':
      settings.bots = (settings.bots + step(a, 1) + 4) % 4;
      if (settings.humans + settings.bots < 2) settings.bots = a.endsWith('+') ? 1 : 3;
      break;
    case 'skill-': case 'skill+': settings.skill = (settings.skill + step(a, 1) + 3) % 3; break;
    case 'target-': case 'target+': settings.target = TARGETS[(TARGETS.indexOf(settings.target) + step(a, 1) + TARGETS.length) % TARGETS.length]; break;
    case 'pl-': case 'pl+': settings.coop = settings.coop > 1 ? 1 : 2; break;
    case 'mis-': case 'mis+':
      App.sel.mission = clamp(App.sel.mission + step(a, 1), 1, App.maxMission);
      store.set('lastMission', App.sel.mission); Sound.play('ui'); return refresh();
    case 'diff-': case 'diff+': settings.diff = (settings.diff + step(a, 1) + 3) % 3; break;
    case 'go-versus': return App.start({ mode: 'versus', humans: settings.humans, bots: settings.bots, skill: settings.skill, target: settings.target });
    case 'go-campaign': return App.start({ mode: 'campaign', humans: settings.coop, diff: settings.diff, mission: App.sel.mission });
    case 'set-music': settings.music = !settings.music; break;
    case 'set-sfx': settings.sfx = !settings.sfx; break;
    case 'set-shake': settings.shake = !settings.shake; break;
    case 'set-steer': settings.steer = settings.steer === 'tank' ? 'direct' : 'tank'; break;
    case 'set-lang': settings.lang = settings.lang === 'zh' ? 'en' : 'zh'; document.documentElement.lang = settings.lang === 'zh' ? 'zh-CN' : 'en'; break;
    case 'resume': return App.resume();
    case 'restart': return App.restartGame();
    case 'quit': Sound.play('back'); return App.toMenu();
    case 'continue': return App.nextRound();
    case 'rematch': return App.restartGame();
    case 'next': return App.nextMission();
    case 'retry': return App.restartGame();
    default: return;
  }
  saveSettings(); Sound.applySettings(); Sound.play('ui');
  if (a === 'set-lang') labels();
  refresh();
}

function menuKey(e) {
  const items = navItems(), n = items.length, el = document.activeElement;
  let i = items.indexOf(el);
  const go = (k) => { const t = items[(k + n) % n]; if (t) { t.focus({ preventScroll: true }); Sound.play('ui'); } };
  if (App.screen === 'round' && (FIRE1.includes(e.code) || FIRE2.includes(e.code)) && !e.repeat) { e.preventDefault(); App.nextRound(); return; }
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
      else if (['help', 'settings', 'versus', 'campaign'].includes(App.screen)) act('back');
      break;
    case 'KeyM': toggleMute(); break;
  }
}

// ---------------------------------------------------------------------------
// HUD
// ---------------------------------------------------------------------------
const hud = { sig: '', struct: '', cards: [] };
function labels() {
  for (const e of document.querySelectorAll('[data-t]')) e.textContent = tr(e.dataset.t);
  hud.sig = ''; hud.struct = '';
}
function buildHUD(g) {
  const list = $('#h-list');
  const card = (pal, icon, name, i) => `<div class="pc" data-i="${i}" style="--c:${pal.ui}"><canvas class="ic" data-icon="${icon}" data-size="28"></canvas><div class="nm">${esc(name)}</div><b class="sc">0</b><div class="meta"><span class="mx"></span><canvas class="wp" data-size="16"></canvas></div></div>`;
  let html = '';
  if (g.mode === 'campaign') html = g.players.map((p, i) => card(SLOT_PAL[p.slot], 'slot-' + p.slot, g.players.length > 1 ? tr('player', p.pi + 1) : tr('score'), i)).join('');
  else html = g.entrants.map((e, i) => card(SLOT_PAL[e.slot], 'slot-' + e.slot, e.name, i)).join('');
  list.innerHTML = html;
  paintIcons(list);
  hud.cards = [...list.querySelectorAll('.pc')].map((el) => ({ el, sc: el.querySelector('.sc'), mx: el.querySelector('.mx'), wp: el.querySelector('.wp'), w: null }));
  $('#h-bestbox').hidden = g.mode !== 'campaign';
}
function updateHUD() {
  const g = App.game;
  if (!g) return;
  const camp = g.mode === 'campaign';
  const struct = [g.mode, settings.lang, camp ? g.players.length : g.entrants.length].join('|');
  if (struct !== hud.struct) { hud.struct = struct; hud.sig = ''; buildHUD(g); }
  const ents = camp ? g.players : g.entrants;
  const sig = [camp ? g.mission : g.round, camp ? g.enemiesLeft() : g.target, App.best,
    ...ents.map((e) => { const t = e.tank; return [e.score, e.lives, e.out ? 1 : 0, t && t.alive ? 1 : 0, t && t.alive ? (t.weapon || (t.shieldT > 0 ? 'shield' : '')) : ''].join(':'); })].join('|');
  if (sig === hud.sig) return;
  hud.sig = sig;
  $('#h-lbl').textContent = camp ? tr('mission') : tr('round');
  $('#h-num').textContent = camp ? g.mission : g.round;
  $('#h-sub').textContent = camp ? tr('foesLeft', g.enemiesLeft()) : tr('firstTo', g.target);
  const lead = camp ? -1 : Math.max(...ents.map((e) => e.score));
  ents.forEach((e, i) => {
    const c = hud.cards[i];
    if (!c) return;
    const t = e.tank;
    c.sc.textContent = e.score.toLocaleString();
    if (camp) c.mx.innerHTML = e.out ? esc(tr('out')) : `${esc(tr('lives'))} <b>${Math.max(0, e.lives)}</b>`;
    else c.mx.innerHTML = pips(g.target, e.score);
    const dead = camp ? (e.out && !(t && t.alive)) : !(t && t.alive);
    c.el.classList.toggle('dead', dead);
    c.el.classList.toggle('lead', !camp && lead > 0 && e.score === lead);
    const w = t && t.alive ? (t.weapon || (t.shieldT > 0 ? 'shield' : null)) : null;
    if (w !== c.w) {
      c.w = w;
      c.wp.classList.toggle('on', !!w);
      if (w) { c.wp.dataset.icon = 'wi-' + w; paintIcon(c.wp); }
    }
  });
  if (camp) $('#h-best').textContent = Math.max(App.best, ...g.players.map((p) => p.score)).toLocaleString();
}

// ---------------------------------------------------------------------------
// Flow
// ---------------------------------------------------------------------------
App.setState = function (s) { this.state = s; document.body.dataset.state = s; };
App.start = function (cfg) {
  Sound.unlock();
  this.setState('play');
  cfg = Object.assign({}, cfg, { aspect: this.aspect() });
  this.cfg = cfg;
  this.game = new Game(cfg);
  this.demo = null;
  Input.down.clear();
  hud.sig = ''; hud.struct = '';
  show(null);
  layout();
  this.banner();
  Sound.music('battle'); Sound.play('start');
};
App.banner = function () {
  const g = this.game, bn = $('#banner');
  if (g.mode === 'campaign') { $('#bn-a').textContent = tr('foesLeft', g.total); $('#bn-b').textContent = tr('missionN', g.mission); }
  else { $('#bn-a').textContent = tr('firstTo', g.target); $('#bn-b').textContent = tr('roundN', g.round); }
  bn.classList.remove('go'); void bn.offsetWidth; bn.classList.add('go');
};
App.pause = function () {
  if (this.state !== 'play') return;
  this.setState('pause'); show('pause');
  Sound.music(null); Sound.engine(0); Sound.play('pause');
};
App.resume = function () {
  show(null); this.setState('play');
  Sound.music('battle'); Sound.play('ok');
};
App.restartGame = function () {
  const g = this.game;
  const cfg = Object.assign({}, this.cfg);
  if (g && g.mode === 'campaign') cfg.mission = g.mission;
  this.start(cfg);
};
App.onRound = function () { this.setState('round'); show('round'); this.roundT = 3.2; };
App.nextRound = function () {
  if (this.state !== 'round') return;
  const g = this.game;
  g.aspect = this.aspect();
  g.startRound();
  show(null); this.setState('play'); layout(); this.banner();
};
App.onMatch = function () {
  this.setState('match'); show('match');
  Sound.music(null); Sound.engine(0); Sound.play('champion');
};
App.onClear = function () {
  const g = this.game;
  this.maxMission = Math.max(this.maxMission, g.mission + 1); store.set('maxMission', this.maxMission);
  this.sel.mission = Math.min(this.maxMission, g.mission + 1); store.set('lastMission', this.sel.mission);
  this.saveBest();
  this.setState('tally'); show('tally');
  Sound.music(null); Sound.engine(0); Sound.play('clear');
};
App.nextMission = function () {
  const g = this.game;
  g.aspect = this.aspect();
  g.startMission(g.mission + 1);
  show(null); this.setState('play'); layout(); this.banner();
  Sound.music('battle'); Sound.play('start');
};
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
App.toMenu = function () {
  this.game = null;
  this.setState('menu');
  this.demo = new Game({ mode: 'demo', aspect: this.aspect() });
  this.demoNextT = 0;
  layout();
  show('main');
  $('#ff').hidden = true;
  Sound.music('menu'); Sound.engine(0);
};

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
  const g = App.game || App.demo;
  if (!g) return;
  if (g.arena !== App.layoutArena) layout();
  let alpha = 1;
  if (App.state !== 'pause') {
    const G = App.game;
    if (G && App.state === 'play') {
      const two = G.players.length > 1;
      for (const p of G.players) p.input = playerInput(p.pi, two);
    } else if (G) for (const p of G.players) p.input = null;
    const fast = G && G.mode === 'versus' && G.players.length > 0 && G.state === 'play' && !G.humansAlive();
    $('#ff').hidden = !fast;
    if (fast) $('#ff').textContent = '» ' + tr('fast');
    acc += dt;
    let n = 0;
    while (acc >= STEP && n < 6) { g.update(STEP); if (fast) g.update(STEP); acc -= STEP; n++; }
    if (n >= 6) acc = 0;
    if (n > 0) { Input.tap.clear(); Input.touch.tap = false; }
    alpha = acc / STEP;
    if (G) {
      while (G.ev.length) {
        const e = G.ev.shift();
        if (e.type === 'round') App.onRound(e);
        else if (e.type === 'match') App.onMatch(e);
        else if (e.type === 'clear') App.onClear();
        else if (e.type === 'over') App.onOver();
      }
    } else if (App.demo) {
      while (App.demo.ev.length) { App.demo.ev.shift(); App.demoNextT = 1.4; }
      if (App.demoNextT > 0) {
        App.demoNextT -= dt;
        if (App.demoNextT <= 0) { App.demo.aspect = App.aspect(); App.demo.startRound(); }
      }
    }
    if (App.state === 'round') { App.roundT -= dt; if (App.roundT <= 0) App.nextRound(); }
  }
  renderGame(ctx, g, alpha, App.time, cv);
  updateHUD();
  let lvl = 0;
  if (App.game && App.state === 'play') for (const p of App.game.players) { const t = p.tank; if (t && t.active) lvl = Math.max(lvl, t.moving ? 1 : 0.35); }
  Sound.engine(lvl);
}

// ---------------------------------------------------------------------------
// Boot
// ---------------------------------------------------------------------------
function boot() {
  document.documentElement.lang = settings.lang === 'zh' ? 'zh-CN' : 'en';
  labels();
  App.toMenu();
  const unlock = () => { Sound.unlock(); if (App.state === 'menu') Sound.music('menu'); };
  window.addEventListener('pointerdown', unlock, { once: true });
  window.addEventListener('keydown', unlock, { once: true });
  requestAnimationFrame((t) => { last = t; frame(t); });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { hud.sig = ''; });
  window.__rc = { App, Input, Art, get game() { return App.game || App.demo; } };
}
boot();
