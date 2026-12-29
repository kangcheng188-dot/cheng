/* 窑变守夜人 — 界面与主循环 */
{
'use strict';
const { D, Sim, Art, Snd, View } = window, $ = id => document.getElementById(id), { COMP, PAIR, FOE, PERK, MODE } = D;
const KEY = 'yaobian-v1';
let store = { made: {}, met: {}, best: {}, won: {}, mute: false, run: null };
try { Object.assign(store, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) {}
const persist = () => { try { localStorage.setItem(KEY, JSON.stringify(store)); } catch (e) {} };

let S = null, ui = { sel: null, hover: null, info: null }, speed = 1, paused = false, modal = null, lastT = 0, acc = 0, tipI = 0, slow = 0, down = null;
View.setup($('board')); Snd.mute(store.mute);

/* ---------- 标题页 ---------- */
function thumb(comps, size, o) { const c = document.createElement('canvas'); c.width = c.height = size * 2; const g = c.getContext('2d'); g.scale(size / 50, size / 50); g.translate(2, 2); g.scale(.96, .96); Art.drawWare(g, comps, o || {}); if (!(o && o.raw)) Art.drawFace(g, comps, {}); return c; }
function menu() {
  S = null; $('game').hidden = true; $('menu').hidden = false; Snd.mood('calm');
  const box = $('modes'); box.replaceChildren();
  const add = (cls, name, tag, sub, side, fn) => { const b = document.createElement('button'); b.className = 'mode ' + cls; for (const [t, x] of [['b', name], ['i', tag], ['em', side], ['small', sub]]) { const n = document.createElement(t); n.textContent = x; b.append(n); } b.onclick = () => { Snd.init(); Snd.play('click'); fn(); }; box.append(b); };
  if (store.run) { try { const r = Sim.load(store.run); if (r) add('go', '接着守', MODE[r.mode].name, `第 ${r.wave + (r.phase === 'prep' ? 1 : 0)} 波 · 剩 ${r.lives} 盏窑火`, '', () => begin(r)); } catch (e) { store.run = null; } }
  for (const [k, cls] of [['trial', 'main'], ['apprentice', ''], ['endless', '']]) { const M = MODE[k], w = store.best[k]; add(cls, M.name, M.tag, M.sub, store.won[k] ? '已守住' : w ? `最远第 ${w} 波` : '', () => intro(k)); }
}
function intro(k) {
  if (k === 'apprentice') return begin(Sim.create(k, Date.now()));
  sheet(k === 'trial' ? '万缸试炼 · 困难' : '无尽长卷', el => {
    const L = k === 'trial' ? ['只有大肚缸能直接落在纸上。其余五种坯，必须烧进已经摆好的缸里。', '缸会陈化三次，越陈越厚，也会自己出炭。摆得早就是赚。', '只有三盏窑火。漏一只灭一盏，首领灭两盏，墨龙直接灭窑。', '十八波。第 6、12、18 波分别是墨虎、墨山、墨龙。', '每过三波，从三条秘诀里挑一条带走。'] : ['任意摆放，没有尽头，越往后墨越浓。', '每六波来一位首领，轮流是墨虎、墨山、墨龙。', '每过三波挑一条秘诀。'];
    const ul = document.createElement('ul'); ul.className = 'rules'; for (const t of L) { const li = document.createElement('li'); li.textContent = t; ul.append(li); } el.append(ul); row(el, [['开窑守夜', () => begin(Sim.create(k, Date.now())), 1], ['返回', close]]);
  });
}
function begin(s) {
  close(); S = s; ui = { sel: null, hover: null, info: null }; paused = false; acc = 0; tipI = 0; View.reset(); $('menu').hidden = true; $('game').hidden = false; $('info').hidden = true; hudWave = ''; livesKey = ''; View.resize(); Snd.init(); Snd.mood(S.phase === 'wave' ? 'wave' : 'calm'); if (S.pick) perks(); cards();
}

/* ---------- 弹层 ---------- */
function sheet(title, fill, lock) { modal = lock ? 'lock' : 'open'; const s = $('sheet'); s.replaceChildren(); const h = document.createElement('h2'); h.textContent = title; s.append(h); fill(s); $('over').hidden = false; const b = s.querySelector('button'); b && b.focus({ preventScroll: true }); }
function close() { modal = null; $('over').hidden = true; }
function row(el, list) { const r = document.createElement('div'); r.className = 'row'; for (const [t, fn, hot] of list) { const b = document.createElement('button'); b.className = 'btn' + (hot ? '' : ' alt'); b.textContent = t; b.onclick = () => { Snd.play('click'); fn(); }; r.append(b); } el.append(r); }
const para = (el, t) => { const p = document.createElement('p'); p.textContent = t; p.style.marginTop = '10px'; el.append(p); };
function perks() {
  sheet('挑一条秘诀', el => { const g = document.createElement('div'); g.className = 'perks'; S.pick.forEach((p, i) => { const b = document.createElement('button'); for (const [t, x] of [['b', PERK[p][0]], ['span', PERK[p][1]], ['kbd', '按 ' + (i + 1)]]) { const n = document.createElement(t); n.textContent = x; b.append(n); } b.onclick = () => { Sim.choose(S, p); Snd.play('mend'); close(); snapshot(); }; g.append(b); }); el.append(g); }, true);
}
function pause() { if (!S || modal) return; paused = true; snapshot(); sheet('歇一口气', el => { const have = Object.keys(S.perks).map(p => PERK[p][0]); para(el, `第 ${S.wave} 波，击散 ${S.stat.kills} 只墨祟。` + (have.length ? '已有秘诀：' + have.join('、') + '。' : '')); row(el, [['继续', () => { paused = false; close(); }, 1], ['重新开始', () => begin(Sim.create(S.mode, Date.now()))], ['图鉴', codex], ['声音：' + (store.mute ? '关' : '开'), () => { mute(); close(); pause(); }], ['回标题', () => { close(); menu(); }]]); }); }
function rules() { sheet('玩法', el => { const ul = document.createElement('ul'); ul.className = 'rules'; for (const t of ['选一张坯，点格子放下；也可以直接拖过去。', '把坯放到已有的器物上就是“窑变”，最多三坯合一。三坯器物同时拥有它包含的每一种窑变效果。', '器物碎了会留下碎瓷。趁它没散，点一下用“金缮”补回来，补过的更结实、更厉害。', '同种坯摆得越多越贵，搭配着来。', '击散墨祟会让窑温升高，满了就能“开窑”：烧遍全场，并修补所有器物。', '点已有的器物可以看它的本事，也能敲碎回收。', '键盘：1–6 选坯，空格开窑，P 暂停，Esc 取消。']) { const li = document.createElement('li'); li.textContent = t; ul.append(li); } el.append(ul); row(el, [['知道了', close, 1]]); }); }
function finish(win) {
  store.run = null; const m = S.mode, prev = store.best[m] || 0; store.best[m] = Math.max(prev, S.wave); if (win) store.won[m] = 1; Object.assign(store.made, S.made); Object.assign(store.met, S.met); persist();
  sheet(win ? '天亮了，窑火还在' : '窑火灭了', el => {
    para(el, win ? (m === 'trial' ? '十八波墨潮全数退回画里。这一窑，烧成了。' : '第一夜守住了。去试试“万缸试炼”吧。') : `守到第 ${S.wave} 波${S.title ? '「' + S.title + '」' : ''}。${S.wave > prev && prev ? '这是你走得最远的一次。' : '换一种配釉再来。'}`);
    const g = document.createElement('div'); g.className = 'stat'; for (const [n, t] of [[S.stat.kills, '击散墨祟'], [S.stat.fused, '次窑变'], [S.stat.mended, '次金缮'], [Object.keys(S.made).length, '种器物出窑']]) { const d = document.createElement('div'), b = document.createElement('b'), s = document.createElement('span'); b.textContent = n; s.textContent = t; d.append(b, s); g.append(d); } el.append(g);
    row(el, [['再守一夜', () => begin(Sim.create(m, Date.now())), 1], ['图鉴', codex], ['回标题', () => { close(); menu(); }]]);
  }, true);
}

/* ---------- 图鉴 ---------- */
let tab = 'w', pick = 'G';
function codex() { $('codex').hidden = false; if (S) { Object.assign(store.made, S.made); Object.assign(store.met, S.met); } drawCodex(); }
function drawCodex() {
  $('t-w').setAttribute('aria-pressed', tab === 'w'); $('t-f').setAttribute('aria-pressed', tab === 'f'); const g = $('grid'); g.replaceChildren(); const keys = tab === 'w' ? D.ALL : Object.keys(FOE), got = tab === 'w' ? store.made : store.met; if (!keys.includes(pick)) pick = keys[0];
  $('c-n').textContent = tab === 'w' ? `已烧出 ${D.ALL.filter(k => got[k]).length} / ${D.ALL.length} 种` : `已见过 ${keys.filter(k => got[k]).length} / ${keys.length} 种`;
  for (const k of keys) { const b = document.createElement('button'); b.className = got[k] ? '' : 'no'; b.setAttribute('aria-pressed', k === pick); b.append(tab === 'w' ? thumb(k, 76, { raw: !got[k] }) : foeThumb(k, 76)); b.append(tab === 'w' ? D.info(k).name : got[k] ? FOE[k].name : '未曾见过'); b.onclick = () => { pick = k; g.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b)); detail(); }; g.append(b); } detail();
}
function foeThumb(k, size) { const c = document.createElement('canvas'); c.width = c.height = size * 2; const g = c.getContext('2d'); g.globalAlpha = store.met[k] ? 1 : .18; Art.put(g, Art.foe(k === 'dragon' ? 'dhead' : k, 160, 0, {}), size, size, size * 1.55); return c; }
function detail() {
  const d = $('detail'); d.replaceChildren(); const wrap = document.createElement('div'); const put = (t, x, c) => { const n = document.createElement(t); n.textContent = x; if (c) n.className = c; wrap.append(n); return n; };
  if (tab === 'w') { const I = D.info(pick); d.append(thumb(pick, 180, { raw: !store.made[pick] })); put('h3', I.name); put('p', [...pick].map(c => COMP[c].name).join(' + ') + `，合计 ${I.cost} 炭起` + (store.made[pick] ? '' : '（还没烧出来过）'), 'k'); const ul = document.createElement('ul'); for (const t of effects(pick)) { const li = document.createElement('li'); li.textContent = t; ul.append(li); } wrap.append(ul); }
  else { const T = FOE[pick]; d.append(foeThumb(pick, 180)); put('h3', store.met[pick] ? T.name : '未曾见过'); if (store.met[pick]) { put('p', `耐久 ${T.hp}${T.shell ? ' + 石壳 ' + T.shell : ''}，${T.spd > .4 ? '极快' : T.spd > .25 ? '较快' : T.spd > .14 ? '一般' : '迟缓'}`, 'k'); put('p', T.desc).style.marginTop = '8px'; } else put('p', '在长卷里遇上它，这一页才会显形。', 'k'); }
  d.append(wrap);
}
function effects(comps) { const I = D.info(comps), out = []; for (const k in I.n) out.push(`${COMP[k].name}${I.n[k] > 1 ? '×' + I.n[k] : ''}：${COMP[k].act}`); for (const p in I.pairs) out.push(`窑变「${PAIR[p][0]}」：${PAIR[p][1]}。`); return out; }

/* ---------- 坯盘与 HUD ---------- */
const cardEl = {}; let hudWave = '', livesKey = '';
D.ORDER.split('').forEach((k, i) => { const b = document.createElement('button'); b.className = 'card'; b.setAttribute('aria-label', COMP[k].full); b.title = COMP[k].full + '：' + COMP[k].act; b.append(thumb(k, 60)); b.insertAdjacentHTML('beforeend', `<b>${COMP[k].name}<span class="num"></span></b><kbd>${i + 1}</kbd><i class="cd"></i>`); $('cards').append(b); cardEl[k] = { b, n: b.querySelector('span'), cd: b.querySelector('.cd'), last: '' };
  b.addEventListener('pointerdown', e => { if (e.pointerId !== undefined && b.hasPointerCapture && b.hasPointerCapture(e.pointerId)) b.releasePointerCapture(e.pointerId); const was = ui.sel === k; select(k); down = { card: k, was, x: e.clientX, y: e.clientY }; e.preventDefault(); });
  b.addEventListener('click', e => { if (e.detail === 0) select(ui.sel === k ? null : k); }); });
function select(k) { if (!S || modal) return; ui.sel = k; ui.info = null; $('info').hidden = true; if (k) Snd.play('click'); cards(); }
function cards() { if (!S) return; const only = MODE[S.mode].jarOnly; for (const k in cardEl) { const c = cardEl[k], p = Sim.price(S, k), poor = S.ember < p, cd = S.cards[k] / COMP[k].cd, key = [p, poor, ui.sel === k, only].join(); if (key !== c.last) { c.last = key; c.n.textContent = p; c.b.classList.toggle('poor', poor); c.b.classList.toggle('on', ui.sel === k); c.b.classList.toggle('lock', only && k !== 'G'); } c.cd.style.transform = `scaleY(${cd > 0 ? Math.min(1, cd) : 0})`; } }
function hud() {
  const M = MODE[S.mode]; $('e-n').textContent = Math.floor(S.ember); cards();
  const lk = S.lives + '/' + S.maxLives; if (lk !== livesKey) { livesKey = lk; $('lives').innerHTML = Array.from({ length: S.maxLives }, (_, i) => `<svg class="${i < S.lives ? '' : 'out'}"><use href="#fl"/></svg>`).join(''); }
  const boss = S.foes.find(f => FOE[f.type].boss), tot = M.endless ? '' : ' / ' + M.w.length; let t, s, v;
  if (boss) { t = FOE[boss.type].name; s = boss.sh > 0 ? '石壳未破' : Math.ceil(boss.hp / boss.max * 100) + '%'; v = boss.sh > 0 ? boss.sh / boss.shm : boss.hp / boss.max; } else if (S.phase === 'prep') { t = S.wave ? '喘息' : '备窑'; s = `第 ${S.wave + 1}${tot} 波，${Math.ceil(S.timer)} 秒后来`; v = 1 - S.timer / (M.prep + 8); } else { t = S.title; s = `第 ${S.wave}${tot} 波`; const n = S.queue.length + S.foes.length; ui.tot = Math.max(ui.tw === S.wave ? ui.tot || 1 : 1, n); ui.tw = S.wave; v = 1 - n / ui.tot; }
  if (hudWave !== t + s) { hudWave = t + s; $('w-t').textContent = t; $('w-s').textContent = s; } $('prog').className = boss ? 'boss' : ''; $('prog').firstElementChild.style.width = Math.max(0, Math.min(1, v)) * 100 + '%';
  const e = $('early'); e.hidden = S.phase !== 'prep' || !!modal; if (!e.hidden) e.textContent = `提前开卷，得 ${Math.max(0, Math.floor(S.timer * 2))} 炭`;
  const h = Math.floor(S.heat); $('kiln').classList.toggle('full', h >= 100); $('kiln').firstElementChild.style.height = h + '%'; $('kiln').querySelector('small').textContent = h >= 100 ? '点我' : h + '%';
  Snd.mood(boss ? 'boss' : S.phase === 'wave' ? 'wave' : 'calm');
}
let toastT; function toast(t, good) { if (!t) return; const e = $('toast'); e.textContent = t; e.className = 'on' + (good ? ' good' : ''); clearTimeout(toastT); toastT = setTimeout(() => e.className = '', 1500); }
function banner(a, b) { const e = $('banner'); e.children[0].textContent = a; e.children[1].textContent = b; e.classList.remove('on'); void e.offsetWidth; e.classList.add('on'); }

/* ---------- 引导 ---------- */
const TIPS = {
  apprentice: [['点下面的「壶」，再点纸上靠窑口的一格。它会朝墨爬来的方向喷茶。', s => s.units.some(u => u.comps.includes('H'))], ['再选「缸」，放在壶的前面挡路。', s => s.units.some(u => u.comps.includes('G'))], ['试试窑变：把另一张坯放到已有的器物上，两件会烧成一件新的。', s => s.stat.fused > 0], ['摆一座「炉」，它会一直产出炭火。', s => s.units.some(u => u.comps.includes('L'))], ['每一行都要有人守。点一下器物可以看它的本事。', s => s.wave >= 2]],
  trial: [['先选「缸」，在每一行都落下一口。它们是一切窑变的底胎。', s => s.units.length >= 2], ['把「壶」烧进缸里，就是会还手的龙嘴缸。橙框的格子都能窑变。', s => s.stat.fused > 0], ['炉也能进缸：暖炭缸挨打时还会出炭。', s => s.wave >= 2]]
};
function tips() { const L = TIPS[S.mode] || [], broke = S.shards.length && !store.tipMend; while (tipI < L.length && L[tipI][1](S)) tipI++; const t = broke ? '器物碎了！趁碎瓷没散，点它用金缮补回来，会比原来更强。' : S.heat >= 100 && !store.tipKiln ? '窑温满了，点「开窑」烧遍全场。' : tipI < L.length ? L[tipI][0] : ''; if (S.stat.mended) store.tipMend = 1; const e = $('tip'); e.hidden = !t; if (t && e.textContent !== t) e.textContent = t; }

/* ---------- 操作 ---------- */
function showInfo(u) {
  ui.info = u.id; const e = $('info'), I = D.info(u.comps); e.replaceChildren(); const h = document.createElement('h3'); h.textContent = I.name; const p = document.createElement('p'); p.className = 'num'; const ul = document.createElement('ul'); for (const t of effects(u.comps)) { const li = document.createElement('li'); li.textContent = t; ul.append(li); } const f = document.createElement('footer');
  const a = document.createElement('button'); a.className = 'btn'; a.textContent = '收起'; a.onclick = hideInfo; const b = document.createElement('button'); b.className = 'btn alt'; b.textContent = '敲碎回收'; b.onclick = () => { Sim.smash(S, u.lane, u.col); hideInfo(); }; f.append(a, b); e.append(h, p, ul, f); e.hidden = false; const [x] = View.pos(u.lane, u.col + .5); e.className = x > View.size[0] / 2 ? 'left' : ''; ui.infoP = p; refreshInfo();
}
function refreshInfo() { if (!ui.info) return; const u = S.units.find(u => u.id === ui.info); if (!u) return hideInfo(); ui.infoP.textContent = `耐久 ${Math.ceil(u.hp)} / ${u.max}` + (u.comps.includes('G') ? `，陈化 ${u.stage}/3` : '') + (u.gold ? `，金缮 ${u.gold} 次` : ''); }
function hideInfo() { ui.info = null; $('info').hidden = true; }
const cellOf = e => { const r = $('board').getBoundingClientRect(); return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom ? null : View.cellAt(e.clientX - r.left, e.clientY - r.top); };
function tap(h) {
  if (!S || modal || !h) return; if (ui.sel) { const r = Sim.place(S, ui.sel, h.lane, h.col); if (r.ok) { ui.sel = null; ui.hover = null; } else { toast(r.why); Snd.play('deny'); if (/炭火/.test(r.why)) { const e = $('ember'); e.classList.remove('no'); void e.offsetWidth; e.classList.add('no'); } } cards(); return; }
  if (Sim.shardAt(S, h.lane, h.col) && !Sim.unitAt(S, h.lane, h.col)) { const r = Sim.mend(S, h.lane, h.col); if (!r.ok) { toast(r.why); Snd.play('deny'); } return; }
  const u = Sim.unitAt(S, h.lane, h.col); if (u && ui.info !== u.id) showInfo(u); else hideInfo();
}
addEventListener('pointermove', e => { if (!S || modal) return; if (down && down.card && Math.hypot(e.clientX - down.x, e.clientY - down.y) > 14) down.drag = 1; ui.hover = ui.sel ? cellOf(e) : null; });
addEventListener('pointerup', e => { if (!S) return; Snd.init(); const d = down; down = null; if (d && d.card) { if (d.drag) { const h = cellOf(e); if (h) tap(h); else if (e.target !== cardEl[d.card].b) select(null); } else if (d.was) select(null); return; } if (d && d.board) tap(cellOf(e)); if (e.pointerType === 'touch') ui.hover = null; });
addEventListener('pointercancel', () => { down = null; ui.hover = null; });
$('board').addEventListener('pointerdown', e => { if (e.button) { select(null); return; } down = { board: 1 }; ui.hover = ui.sel ? cellOf(e) : null; });
$('board').addEventListener('contextmenu', e => { e.preventDefault(); select(null); });
function kiln() { if (!S || modal) return; if (Sim.openKiln(S)) { store.tipKiln = 1; persist(); } else { toast('窑温还不够'); Snd.play('deny'); } }
function mute() { store.mute = !store.mute; Snd.mute(store.mute); persist(); $('b-mute1').textContent = '声音：' + (store.mute ? '关' : '开'); }
function setSpeed() { speed = speed === 1 ? 2 : speed === 2 ? 3 : 1; $('b-speed').textContent = speed + '×'; }
$('kiln').onclick = kiln; $('b-pause').onclick = pause; $('b-speed').onclick = setSpeed; $('early').onclick = () => { if (S) { const n = Sim.callEarly(S); if (n) toast('提前开卷，得 ' + n + ' 炭', 1); } };
$('b-codex').onclick = codex; $('b-rules').onclick = rules; $('b-mute1').onclick = mute; $('b-mute1').textContent = '声音：' + (store.mute ? '关' : '开'); $('b-cx').onclick = () => { $('codex').hidden = true; persist(); }; $('t-w').onclick = () => { tab = 'w'; drawCodex(); }; $('t-f').onclick = () => { tab = 'f'; drawCodex(); };
$('over').addEventListener('pointerdown', e => { if (e.target === $('over') && modal === 'open') { paused = false; close(); } });
addEventListener('keydown', e => {
  if (e.ctrlKey || e.metaKey || e.altKey) return; if (!$('codex').hidden) { if (e.key === 'Escape') $('b-cx').click(); return; }
  if (S && S.pick && /^[123]$/.test(e.key)) { const b = $('sheet').querySelectorAll('.perks button')[+e.key - 1]; b && b.click(); return; }
  if (modal) { if (e.key === 'Escape' && modal === 'open') { paused = false; close(); } return; } if (!S) return;
  if (/^[1-6]$/.test(e.key)) { const k = D.ORDER[+e.key - 1]; select(ui.sel === k ? null : k); } else if (e.key === ' ') { e.preventDefault(); if (document.activeElement) document.activeElement.blur(); kiln(); } else if (e.key === 'p' || e.key === 'P') pause(); else if (e.key === 'Escape') { select(null); hideInfo(); } else if (e.key === 'f' || e.key === 'F') setSpeed();
});

/* ---------- 存档与主循环 ---------- */
function snapshot() { if (S && S.phase !== 'won' && S.phase !== 'lost') { store.run = Sim.save(S); Object.assign(store.made, S.made); Object.assign(store.met, S.met); persist(); } }
function handle(e) {
  View.onEvent(e, Snd);
  if (e.k === 'wave') { const M = MODE[S.mode]; banner(e.t, '第 ' + e.n + (M.endless ? '' : ' / ' + M.w.length) + ' 波'); snapshot(); }
  else if (e.k === 'clear') { snapshot(); store.best[S.mode] = Math.max(store.best[S.mode] || 0, S.wave); }
  else if (e.k === 'pick') setTimeout(() => S && S.pick && !modal && perks(), 700);
  else if (e.k === 'boss') banner(FOE[e.type].name, FOE[e.type].desc.split('。')[0]);
  else if (e.k === 'new') { if (!store.made[e.comps]) { store.made[e.comps] = 1; Snd.play('fresh'); if (e.comps.length > 1) toast('新器物：' + D.info(e.comps).name, 1); } }
  else if (e.k === 'tide') toast('涨墨了！剩下的墨祟越来越快'); else if (e.k === 'rage') toast('墨龙怒了，一次吐两行！'); else if (e.k === 'leak') toast('有墨祟钻进窑口了！');
  else if (e.k === 'won' || e.k === 'lost') { const cur = S; setTimeout(() => S === cur && finish(e.k === 'won'), 1300); }
}
const STEP = 1 / 60; let fN = 0, fT = 0;
function loop(t) {
  requestAnimationFrame(loop); const dt = Math.min(.1, (t - lastT) / 1000 || 0); lastT = t;
  if (!S) { if (!$('menu').hidden && t - slow > 32) { slow = t; View.title($('hero'), t / 1000); } return; }
  const run = !paused && !modal && $('codex').hidden;
  if (run) { fN++; fT += dt; if (fN >= 120) { if (fT / fN > 1 / 38) View.lower(); fN = fT = 0; } } // 平均低于 38 帧就降清晰度
  if (run) { acc += dt * speed; let n = 0; while (acc >= STEP && n++ < 20) { Sim.step(S, STEP); acc -= STEP; if (S.ev.length) { const L = S.ev; S.ev = []; L.forEach(handle); } } if (n >= 20) acc = 0; }
  if (S.ev.length) { const L = S.ev; S.ev = []; L.forEach(handle); }
  View.frame(S, run ? dt : 0, ui); hud(); tips(); refreshInfo();
}
new ResizeObserver(() => { if (S) View.resize(); }).observe($('stage'));
document.addEventListener('visibilitychange', () => { if (document.hidden) { snapshot(); if (S && !modal) pause(); Snd.pause(true); } else Snd.pause(false); });
if (window.claude && window.claude.hot && window.claude.hot.snapshot) window.claude.hot.snapshot(() => ({ run: S && S.phase !== 'won' && S.phase !== 'lost' ? Sim.save(S) : null }));
const boot = d => { menu(); if (d && d.run) { try { const r = Sim.load(d.run); if (r) { begin(r); pause(); } } catch (e) {} } requestAnimationFrame(loop); };
window.claude?.hot?.ready ? window.claude.hot.ready(boot) : boot(window.claude?.hot?.data ?? {});
window.YB = { get S() { return S; }, begin, handle, get modal() { return modal; } };
}
