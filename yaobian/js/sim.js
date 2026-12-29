/* 窑变守夜人 — 规则核心。状态 S 是纯 JSON，可以直接存档；不碰 DOM，Node 里也能跑。
   坐标：lane 是行号，x 是离窑口的格数（窑口 = 0，墨祟从 x ≈ 8.6 出现）。 */
(function (root) {
'use strict';
const D = typeof module !== 'undefined' ? require('./data.js') : root.D;
const { LANES, COLS, BUILD_COLS, COMP, FOE, MODE, PERK, info, sortComps } = D;
const SHARD_TTL = 20, HEAT_MAX = 100, AGE = 25, EMBER_MAX = 999;

function rnd(S) {
  let t = S.rng = (S.rng + 0x6D2B79F5) | 0;
  t = Math.imul(t ^ t >>> 15, 1 | t);
  t ^= t + Math.imul(t ^ t >>> 7, 61 | t);
  return ((t ^ t >>> 14) >>> 0) / 4294967296;
}
const pickOf = (S, a) => a[Math.floor(rnd(S) * a.length)];

function create(mode, seed) {
  const M = MODE[mode];
  return {
    v: 1, mode, rng: seed | 0, t: 0, ember: M.ember, lives: M.lives, maxLives: M.lives,
    wave: 0, phase: 'prep', timer: M.prep + 8, wt: 0, idle: 0, title: '',
    units: [], shards: [], foes: [], shots: [], zones: [], marks: [], queue: [],
    cards: { G: 0, L: 0, H: 0, P: 0, B: 0, T: 0 }, heat: 0, perks: {}, pick: null,
    id: 1, stat: { kills: 0, broken: 0, mended: 0, fused: 0 }, made: {}, met: {}, ev: []
  };
}
const ev = (S, o) => { if (S.ev.length < 400) S.ev.push(o); };

/* ---------- 器物 ---------- */
function maxHp(S, u) {
  const I = info(u.comps); let h = 0;
  for (const k in I.n) h += COMP[k].hp * I.n[k];
  h += (I.n.G || 0) * 300 * u.stage;
  return Math.round(h * (1 + .15 * u.gold) * (S.perks.glaze ? 1.2 : 1));
}
function refreshHp(S, u) { const m = maxHp(S, u); u.hp += m - u.max; u.max = m; if (u.hp < 1) u.hp = 1; }
const unitAt = (S, l, c) => S.units.find(u => u.lane === l && u.col === c);
const shardAt = (S, l, c) => S.shards.find(s => s.lane === l && s.col === c);
const power = (S, u) => (1 + .2 * u.gold) * (S.perks.trine && u.comps.length === 3 ? 1.2 : 1);

// 坯价：场上同种坯越多越贵，逼着玩家搭配而不是堆一种
function price(S, k) { let n = 0; for (const u of S.units) for (const c of u.comps) if (c === k) n++; return Math.round(COMP[k].cost * (1 + (k === 'L' ? .16 : .05) * n) / 5) * 5; }
function check(S, k, l, c) {
  const M = MODE[S.mode];
  if (l < 0 || l >= LANES || c < 0 || c >= COLS) return { ok: false, why: '' };
  if (c >= BUILD_COLS) return { ok: false, why: '画边留白，放不了器物' };
  const u = unitAt(S, l, c); let cost = price(S, k), comps = k;
  if (u) {
    if (u.comps.length >= 3) return { ok: false, why: '已经烧满三坯了' };
    if (u.comps.length === 2) cost += 40;
    comps = sortComps(u.comps + k);
  } else if (M.jarOnly && k !== 'G') return { ok: false, why: '只有缸能直接落纸，请把它烧进缸里', comps, cost };
  if (S.cards[k] > 0) return { ok: false, why: '坯还没晾干', comps, cost };
  if (S.ember < cost) return { ok: false, why: '炭火不够，还差 ' + Math.ceil(cost - S.ember), comps, cost };
  return { ok: true, comps, cost, fuse: !!u };
}
function place(S, k, l, c) {
  const r = check(S, k, l, c); if (!r.ok) return r;
  S.ember -= r.cost; S.cards[k] = COMP[k].cd * (S.perks.hands ? .75 : 1);
  let u = unitAt(S, l, c);
  if (u) {
    u.comps = r.comps; refreshHp(S, u); u.cd[k] = u.cd[k] === undefined ? .6 : u.cd[k];
    if (S.perks.fresh) { u.hp = u.max; u.inv = 4; }
    S.stat.fused++; ev(S, { k: 'fuse', lane: l, x: c + .5, comps: r.comps });
  } else {
    S.shards = S.shards.filter(s => !(s.lane === l && s.col === c));
    u = { id: S.id++, lane: l, col: c, comps: k, hp: 0, max: 0, gold: 0, age: 0, stage: 0, cd: { [k]: .8 }, sil: 0, inv: 0, hurt: 0, n: 0, r: 0, acc: 0, pop: S.t, act: -9 };
    u.max = maxHp(S, u); u.hp = u.max; S.units.push(u);
    ev(S, { k: 'place', lane: l, x: c + .5, comps: k });
  }
  if (!S.made[u.comps]) { S.made[u.comps] = 1; ev(S, { k: 'new', comps: u.comps }); }
  return r;
}
const mendCost = (S, s) => Math.round(info(s.comps).cost * .45 * (S.perks.gold ? .5 : 1));
function mend(S, l, c) {
  const s = shardAt(S, l, c); if (!s) return { ok: false, why: '' };
  const cost = mendCost(S, s);
  if (S.ember < cost) return { ok: false, why: '金缮还差 ' + Math.ceil(cost - S.ember) + ' 炭火' };
  if (S.foes.some(f => !FOE[f.type].fly && f.lane === l && Math.abs(f.x - c - .5) < .5)) return { ok: false, why: '碎瓷上压着墨祟，先清开' };
  S.ember -= cost; S.shards.splice(S.shards.indexOf(s), 1);
  const u = { id: S.id++, lane: l, col: c, comps: s.comps, hp: 0, max: 0, gold: Math.min(3, s.gold + 1), age: s.age, stage: s.stage, cd: {}, sil: 0, inv: 1.5, hurt: 0, n: 0, r: 0, acc: 0, pop: S.t, act: -9 };
  for (const k of s.comps) u.cd[k] = .8;
  u.max = maxHp(S, u); u.hp = u.max * .8; S.units.push(u); S.stat.mended++;
  ev(S, { k: 'mend', lane: l, x: c + .5 });
  return { ok: true };
}
function smash(S, l, c) {
  const u = unitAt(S, l, c); if (!u) return { ok: false, why: '这里没有器物' };
  const back = Math.round(info(u.comps).cost * .4 * u.hp / u.max);
  S.ember += back; S.units.splice(S.units.indexOf(u), 1);
  ev(S, { k: 'break', lane: l, x: c + .5, comps: u.comps }); ev(S, { k: 'coin', lane: l, x: c + .5, n: back });
  return { ok: true };
}
function hurtUnit(S, u, amt, f) {
  if (u.inv > 0 || u.hp <= 0) return;
  const P = info(u.comps).pairs;
  if (P.GG) amt *= .65;
  u.hp -= amt; u.hurt = S.t;
  if (P.GL) { u.acc += Math.min(amt, u.max) / 90; if (u.acc >= 5) { const n = Math.floor(u.acc); u.acc -= n; S.ember += n; ev(S, { k: 'coin', lane: u.lane, x: u.col + .5, n }); } }
  if (f && !f.dead) {
    if (P.GH && (u.th || 0) < S.t) { u.th = S.t + .7; ev(S, { k: 'thorn', lane: f.lane, x: f.x }); hit(S, f, 38 * power(S, u), 'tea'); }
    if (P.GP) chill(S, f, 1.2);
  }
  if (u.hp <= 0) breakUnit(S, u);
}
function breakUnit(S, u) {
  const i = S.units.indexOf(u); if (i < 0) return;
  S.units.splice(i, 1); S.stat.broken++;
  S.shards = S.shards.filter(s => !(s.lane === u.lane && s.col === u.col));
  S.shards.push({ lane: u.lane, col: u.col, comps: u.comps, gold: u.gold, age: u.age, stage: u.stage, ttl: SHARD_TTL + (S.perks.gold ? 12 : 0) });
  ev(S, { k: 'break', lane: u.lane, x: u.col + .5, comps: u.comps });
  if (info(u.comps).pairs.GT) boom(S, u.lane, u.col + .5, 1.6, 420 * power(S, u) * waveMul(S), { big: 1 });
  if (S.perks.luck) { S.ember += 50; for (const f of near(S, u.lane, u.col + .5, 1.6)) stun(S, f, 1.5); }
}

/* ---------- 墨祟 ---------- */
const waveMul = S => 1 + .045 * Math.max(0, S.wave - 1); // 反伤、开窑等固定伤害随波次成长
const hpScale = S => { const M = MODE[S.mode], w = Math.max(0, S.wave - 1); return M.hp0 + M.hpk * w + (M.hpq || 0) * w * w; };
function spawn(S, type, lane, x, elite) {
  const T = FOE[type], m = hpScale(S) * (elite ? 1.9 : 1) * (T.boss && S.mode === 'apprentice' ? .5 : 1);
  const f = { id: S.id++, type, lane, x, hp: T.hp * m, max: T.hp * m, sh: (T.shell || 0) * m, shm: (T.shell || 0) * m, el: elite ? 1 : 0, slow: 0, stun: 0, burn: 0, bd: 0, crack: 0, cd: 4 + rnd(S) * 2, born: S.t, hitT: -9, eat: 0, ph: rnd(S) * 6 };
  if (T.wide) f.lane = 2;
  S.foes.push(f); S.met[type] = 1;
  if (T.boss) ev(S, { k: 'boss', type });
  return f;
}
const laneGap = (f, l) => Math.max(0, Math.abs(f.lane - l) - (FOE[f.type].wide || 0));
const live = f => !f.dead && !f.under && f.x < COLS + .35;
function near(S, l, x, r) { return S.foes.filter(f => live(f) && Math.hypot(laneGap(f, l), f.x - x) <= r + (FOE[f.type].boss ? .35 : 0)); }
function chill(S, f, d) { f.slow = Math.max(f.slow, S.t + d); }
// 定身抗性：每挨一次，下一次就短一截，防止整群被永远钉住
function stun(S, f, d) { const k = Math.pow(.86, f.res || 0); f.res = (f.res || 0) + 1; if (k < .12) return; f.stun = Math.max(f.stun, S.t + (FOE[f.type].boss ? d * .3 : d) * k); }
function hit(S, f, amt, src) {
  if (f.dead) return;
  amt *= 1 + .06 * f.crack; f.hitT = S.t;
  if (f.sh > 0) {
    const a = src === 'boom' ? amt * 1.25 : Math.max(amt * .35, amt - 12);
    f.sh -= a; if (f.sh <= 0) { f.sh = 0; ev(S, { k: 'shell', lane: f.lane, x: f.x }); if (f.type === 'mount') f.stun = S.t + 4; }
    return;
  }
  f.hp -= amt; if (f.hp <= 0) kill(S, f, src);
}
function kill(S, f, src) {
  if (f.dead) return; f.dead = 1; S.stat.kills++;
  S.heat = Math.min(HEAT_MAX, S.heat + FOE[f.type].heat * .62 * (f.el ? 1.5 : 1) * (S.perks.bellow ? 1.35 : 1));
  ev(S, { k: 'die', type: f.type, lane: f.lane, x: f.x, el: f.el });
  if (f.type === 'worm') for (let i = 0; i < 3; i++) spawn(S, 'larva', Math.max(0, Math.min(LANES - 1, f.lane + (i - 1) * (rnd(S) < .5 ? 1 : 0))), Math.min(COLS + .2, f.x + .15 + i * .18), 0);
}
function boom(S, l, x, r, dmg, o) {
  o = o || {}; ev(S, { k: 'boom', lane: l, x, r, big: o.big, ice: o.ice });
  const hitL = near(S, l, x, r).filter(f => !FOE[f.type].fly);
  for (const f of hitL) {
    const d = Math.hypot(laneGap(f, l), f.x - x);
    hit(S, f, dmg * (d < r * .55 ? 1 : .6), 'boom');
    if (o.stun) stun(S, f, o.stun);
    if (f.dead && o.coin) { S.ember += 8; ev(S, { k: 'coin', lane: f.lane, x: f.x, n: 8 }); }
  }
  if (o.arc) {
    const rest = S.foes.filter(f => live(f) && !hitL.includes(f)).sort((a, b) => Math.hypot(a.lane - l, a.x - x) - Math.hypot(b.lane - l, b.x - x)).slice(0, 3);
    for (const f of rest) { ev(S, { k: 'arc', lane: l, x, l2: f.lane, x2: f.x }); hit(S, f, dmg * .4, 'arc'); }
  }
  if (o.ice) S.zones.push({ lane: l, x, r: Math.max(.8, r * .85), until: S.t + 4 });
}

/* ---------- 波次 ---------- */
function plan(S) {
  const M = MODE[S.mode], w = S.wave;
  if (!M.endless) return M.w[w - 1];
  const pool = [['blot', 1], ['fox', 2], ['rock', 3], ['seep', 4], ['crane', 5], ['worm', 6], ['seal', 7], ['turtle', 9]].filter(p => p[1] <= w).map(p => p[0]);
  let b = 4.5 + w * 2.4 + w * w * .07; const got = {};
  if (w % 6 === 0) { const t = w % 18 === 0 ? 'dragon' : w % 12 === 0 ? 'mount' : 'tiger'; got[t] = 1; b *= .65; }
  while (b > .9) { const t = pickOf(S, pool); if (FOE[t].cost > b + .5) { b -= .4; continue; } got[t] = (got[t] || 0) + 1; b -= FOE[t].cost; }
  const names = ['润', '渴', '浓', '淡', '焦', '破', '积', '泼'];
  return { t: names[(w - 1) % 8] + '墨 · ' + w, u: Object.keys(got).map(t => [t, got[t], w > 7 && !FOE[t].boss ? Math.floor(got[t] * Math.min(.6, (w - 7) * .05)) : 0]) };
}
function startWave(S) {
  S.wave++; const p = plan(S), M = MODE[S.mode]; S.phase = 'wave'; S.wt = 0; S.idle = 0; S.title = p.t;
  const list = [];
  for (const [t, n, e] of p.u) for (let i = 0; i < n; i++) list.push({ type: t, el: i < (e || 0) ? 1 : 0 });
  const bosses = list.filter(q => FOE[q.type].boss), rest = list.filter(q => !FOE[q.type].boss);
  for (let i = rest.length - 1; i > 0; i--) { const j = Math.floor(rnd(S) * (i + 1)); [rest[i], rest[j]] = [rest[j], rest[i]]; }
  const span = 12 + rest.length * (M.endless || S.mode === 'trial' ? 1.25 : 1.7);
  let bag = [];
  S.queue = rest.map((q, i) => {
    if (!bag.length) { bag = [0, 1, 2, 3, 4]; for (let a = 4; a > 0; a--) { const b = Math.floor(rnd(S) * (a + 1)); [bag[a], bag[b]] = [bag[b], bag[a]]; } }
    const u = i / Math.max(1, rest.length - 1); // 越往后越密
    return { ...q, lane: bag.pop(), at: 1 + span * Math.pow(u, .82) + rnd(S) * .8 };
  });
  bosses.forEach((q, i) => S.queue.push({ ...q, lane: q.type === 'dragon' ? 2 : pickOf(S, [1, 2, 3]), at: 6 + i * 9 }));
  S.queue.sort((a, b) => a.at - b.at);
  ev(S, { k: 'wave', n: S.wave, t: S.title });
}
function callEarly(S) {
  if (S.phase !== 'prep') return 0;
  const n = Math.max(0, Math.floor(S.timer * 2)); S.ember += n; S.timer = 0; return n;
}
function endWave(S) {
  const M = MODE[S.mode]; ev(S, { k: 'clear', n: S.wave });
  if (!M.endless && S.wave >= M.w.length && !S.foes.some(f => !f.dead)) { S.phase = 'won'; ev(S, { k: 'won' }); return; }
  S.phase = 'prep'; S.timer = M.prep;
  if (S.wave % M.picks === 0) {
    const pool = Object.keys(PERK).filter(p => !S.perks[p]); const out = [];
    while (out.length < 3 && pool.length) out.push(pool.splice(Math.floor(rnd(S) * pool.length), 1)[0]);
    if (out.length) { S.pick = out; ev(S, { k: 'pick' }); }
  }
}
function choose(S, p) {
  if (!S.pick || !S.pick.includes(p)) return;
  S.perks[p] = 1; S.pick = null;
  if (p === 'wood') { S.lives++; S.maxLives = Math.max(S.maxLives, S.lives); }
  if (p === 'glaze') for (const u of S.units) refreshHp(S, u);
}
function openKiln(S) {
  if (S.heat < HEAT_MAX || S.phase === 'won' || S.phase === 'lost') return false;
  S.heat = 0; ev(S, { k: 'kiln' });
  for (const f of S.foes.slice()) if (!f.dead && f.x < COLS + .4) { f.under = 0; hit(S, f, 210 * waveMul(S), 'boom'); f.burn = S.t + 4; f.bd = 20 * waveMul(S); }
  for (const u of S.units) { u.hp = Math.min(u.max, u.hp + u.max * .3); u.sil = 0; }
  return true;
}

/* ---------- 推进 ---------- */
function stepUnits(S, dt) {
  const quick = S.perks.quick ? 1.12 : 1, chor = S.units.filter(u => info(u.comps).pairs.BB);
  for (const u of S.units.slice()) {
    if (u.hp <= 0) continue;
    const I = info(u.comps), n = I.n, P = I.pairs, x = u.col + .5, pw = power(S, u);
    if (u.inv > 0) u.inv -= dt;
    if (n.G && u.stage < 3) {
      u.age += dt * (S.perks.aged ? 1.4 : 1);
      if (u.age >= AGE * (u.stage + 1)) { u.stage++; refreshHp(S, u); ev(S, { k: 'age', lane: u.lane, x, s: u.stage }); }
    }
    if (S.perks.temper && S.t - u.hurt > 3) u.hp = Math.min(u.max, u.hp + u.max * .015 * dt);
    if (u.sil > 0) { u.sil -= dt; continue; }
    let sp = quick; for (const c of chor) if (c !== u && Math.max(Math.abs(c.lane - u.lane), Math.abs(c.col - u.col)) <= 1) { sp *= 1.2; break; }
    if (n.G && u.stage) { u.cd.g = (u.cd.g === undefined ? 12 : u.cd.g) - dt; if (u.cd.g <= 0) { u.cd.g = 15; const v = 2 * u.stage * n.G; S.ember += v; ev(S, { k: 'coin', lane: u.lane, x, n: v }); } }
    if (n.L && (u.cd.L -= dt) <= 0) { u.cd.L = 9; const v = Math.round(12 * n.L * (P.LL ? 1.5 : 1)); S.ember += v; u.act = S.t; ev(S, { k: 'coin', lane: u.lane, x, n: v }); }
    if (P.LB) for (const v of S.units) if (Math.max(Math.abs(v.lane - u.lane), Math.abs(v.col - u.col)) <= 1) v.hp = Math.min(v.max, v.hp + 14 * n.B * n.L * dt);
    if (n.H && (u.cd.H -= dt * sp) <= 0) {
      const lanes = (P.HH ? [u.lane, u.lane - 1, u.lane + 1] : [u.lane]).filter(l => l >= 0 && l < LANES);
      if (S.foes.some(f => live(f) && f.x > u.col + .2 && lanes.some(l => laneGap(f, l) === 0))) {
        u.cd.H = 1.25; u.act = S.t; const m = n.H === 3 ? 1.6 : n.H === 2 ? 1.25 : 1;
        for (const l of lanes) {
          u.n++;
          S.shots.push({ k: 'tea', lane: l, x: x + .2, from: u.lane, v: 6.5, dmg: 25 * m * pw * (S.perks.tea ? 1.3 : 1), burn: P.LH ? 14 * pw : 0, cold: P.HP ? 1 : 0, hop: P.HB ? 2 : 0, blast: P.HT && u.n % 5 === 0 ? 1 : 0, last: 0 });
        }
        ev(S, { k: 'shoot', lane: u.lane, x, s: 'tea' });
      }
    }
    if (n.P && (u.cd.P -= dt * sp) <= 0) {
      const lanes = P.LP ? [u.lane, u.lane - 1, u.lane + 1] : [u.lane];
      if (S.foes.some(f => live(f) && f.x > u.col + .2 && lanes.some(l => laneGap(f, l) === 0))) {
        u.cd.P = 2.1; u.act = S.t;
        lanes.forEach((l, i) => { if (l >= 0 && l < LANES) S.shots.push({ k: 'ice', lane: l, x: x + .2, from: u.lane, v: 8, dmg: 24 * (1 + .75 * (n.P - 1)) * pw * (i ? .5 : 1) * (S.perks.frost ? 1.3 : 1), crack: P.PP ? 1 : 0, hit: [] }); });
        ev(S, { k: 'shoot', lane: u.lane, x, s: 'ice' });
      }
    }
    if (n.B && (u.cd.B -= dt * sp) <= 0) {
      const r = 1.75 * (P.BB ? 1.4 : 1) * (S.perks.echo ? 1.25 : 1), list = near(S, u.lane, x, r);
      if (list.length) {
        u.cd.B = 2.9; u.act = S.t; u.r++; const frz = P.PB && u.r % 3 === 0;
        ev(S, { k: 'ring', lane: u.lane, x, r, ice: frz });
        for (const f of list) {
          hit(S, f, 30 * (1 + .6 * (n.B - 1)) * pw * (S.perks.echo ? 1.3 : 1), 'ring');
          if (!FOE[f.type].boss) f.x = Math.min(COLS + .3, f.x + .22 * Math.pow(.86, f.res || 0));
          stun(S, f, frz ? 1.7 : .45); if (frz) f.frz = S.t + 1.7;
        }
      }
    }
    if (P.GB) { u.cd.lure = (u.cd.lure === undefined ? 3 : u.cd.lure) - dt; if (u.cd.lure <= 0) {
      const l = S.foes.filter(f => live(f) && !FOE[f.type].boss && !FOE[f.type].fly && Math.abs(f.lane - u.lane) === 1 && f.x > u.col + .4 && f.x < u.col + 3.2);
      if (l.length) { u.cd.lure = 8; ev(S, { k: 'lure', lane: u.lane, x }); for (const f of l) { f.lane = u.lane; stun(S, f, .6); } } } }
    if (n.T && (u.cd.T -= dt * sp) <= 0) {
      const l = S.foes.filter(f => live(f) && !FOE[f.type].fly && laneGap(f, u.lane) === 0 && f.x > u.col - .4).sort((a, b) => a.x - b.x);
      if (l.length) {
        u.cd.T = 4.2; u.act = S.t; const f = l[0], v = f.stun > S.t ? 0 : FOE[f.type].spd * .7, tx = Math.max(.2, f.eat > S.t - .3 ? f.x : f.x - v);
        const o = { coin: P.LT ? 1 : 0, ice: P.PT ? 1 : 0, stun: P.BT ? 1 : 0, arc: P.BT ? 1 : 0 };
        const dmg = 105 * (1 + .7 * (n.T - 1)) * pw * (S.perks.powder ? 1.25 : 1), r = 1.05 * (S.perks.powder ? 1.25 : 1);
        S.shots.push({ k: 'bomb', lane: u.lane, l0: u.lane, x0: x, x1: tx, x, p: 0, dur: .8, dmg, r, o });
        if (P.TT) for (let i = 0; i < 2; i++) S.shots.push({ k: 'bomb', lane: Math.max(0, Math.min(LANES - 1, u.lane + (i ? 1 : -1))), l0: u.lane, x0: x, x1: Math.min(COLS, Math.max(.3, tx + rnd(S) * 1.4 - .4)), x, p: 0, dur: .95 + i * .12, dmg: dmg * .5, r: r * .8, o: { ...o, arc: 0 }, small: 1 });
        ev(S, { k: 'shoot', lane: u.lane, x, s: 'bomb' });
      }
    }
  }
}
function stepShots(S, dt) {
  for (const s of S.shots) {
    if (s.k === 'bomb') { s.p += dt / s.dur; s.x = s.x0 + (s.x1 - s.x0) * Math.min(1, s.p); if (s.p >= 1) { s.end = 1; boom(S, s.lane, s.x1, s.r, s.dmg, s.o); } continue; }
    const x0 = s.x; s.x += s.v * dt;
    const l = S.foes.filter(f => live(f) && laneGap(f, s.lane) === 0 && f.x + .3 >= x0 && f.x - .3 <= s.x && f.id !== s.last).sort((a, b) => a.x - b.x);
    if (s.k === 'ice') {
      for (const f of l) if (!s.hit.includes(f.id)) { s.hit.push(f.id); if (s.crack) f.crack = Math.min(10, f.crack + 1); chill(S, f, 2.6); hit(S, f, s.dmg, 'ice'); ev(S, { k: 'hit', lane: s.lane, x: f.x, s: 'ice' }); }
    } else if (l.length) {
      const f = l[0]; let d = s.dmg;
      if (s.cold) { if (f.slow > S.t) d *= 1.6; chill(S, f, 1.6); }
      if (s.burn) { f.burn = S.t + 3; f.bd = Math.max(f.bd, s.burn); }
      hit(S, f, d, 'tea'); ev(S, { k: 'hit', lane: s.lane, x: f.x, s: s.cold ? 'ice' : 'tea' });
      if (s.blast) boom(S, s.lane, f.x, .95, s.dmg * 2.6, {});
      s.end = 1;
      if (s.hop > 0) {
        const g = S.foes.filter(h => live(h) && h !== f && Math.hypot(h.lane - f.lane, h.x - f.x) < 2.2).sort((a, b) => Math.hypot(a.lane - f.lane, a.x - f.x) - Math.hypot(b.lane - f.lane, b.x - f.x))[0];
        if (g) { s.end = 0; s.hop--; s.last = f.id; s.from = s.lane; s.lane = g.lane; s.x = Math.min(f.x, g.x) - .35; s.dmg *= .75; ev(S, { k: 'arc', lane: f.lane, x: f.x, l2: g.lane, x2: g.x, tea: 1 }); }
      }
    }
    if (s.x > COLS + .6) s.end = 1;
  }
  S.shots = S.shots.filter(s => !s.end);
}
function stepFoes(S, dt) {
  const slowK = S.perks.frost ? .42 : .58;
  for (const f of S.foes.slice()) {
    if (f.dead) continue; const T = FOE[f.type];
    if (f.burn > S.t) { hit(S, f, f.bd * dt, 'burn'); if (f.dead) continue; }
    if (f.type === 'turtle') for (const g of S.foes) if (!g.dead && g.type !== 'turtle' && g.heal !== S.t && Math.hypot(g.lane - f.lane, g.x - f.x) < 1.7) { g.heal = S.t; g.hp = Math.min(g.max, g.hp + g.max * (FOE[g.type].boss ? .003 : .035) * dt); }
    if (f.stun > S.t) continue;
    let k = f.slow > S.t ? slowK : 1; if (S.zones.some(z => laneGap(f, z.lane) === 0 && Math.abs(f.x - z.x) < z.r && !T.fly)) k = Math.min(k, .4);
    if (f.el) k *= 1.08;
    if (S.idle > 45) k *= 1 + (S.idle - 45) * .03; // 涨墨：拖得太久，剩下的墨祟越来越快、越来越狠
    if (f.air > S.t) { const u = 1 - (f.air - S.t) / .55; f.x = f.jx0 + (f.jx1 - f.jx0) * u; f.vl = f.jl0 + (f.lane - f.jl0) * u; continue; }
    if (f.jx1 !== undefined) { // 墨虎落地
      f.x = f.jx1; delete f.jx1; delete f.vl; ev(S, { k: 'slam', lane: f.lane, x: f.x });
      for (const u of S.units.slice()) if (Math.hypot(u.lane - f.lane, u.col + .5 - f.x) < 1.15) hurtUnit(S, u, u.lane === f.lane ? 420 : 220, null);
    }
    // 特技
    if (f.type === 'seal' && f.x < COLS && (f.cd -= dt * k) <= 0) {
      const u = S.units.filter(u => Math.abs(u.lane - f.lane) <= 1 && u.sil <= 0 && f.x - u.col < 4.5 && f.x - u.col > -.5).sort((a, b) => b.comps.length - a.comps.length)[0];
      if (u) { f.cd = 7; u.sil = 5; ev(S, { k: 'stamp', lane: f.lane, x: f.x, l2: u.lane, x2: u.col + .5 }); } else f.cd = 1;
    }
    if (f.type === 'tiger' && (f.cd -= dt * k) <= 0) {
      if (f.tl === undefined) { let l = pickOf(S, [0, 1, 2, 3, 4].filter(l => l !== f.lane)); f.tl = l; f.tx = Math.max(.9, f.x - 1.1); f.cd = 1.1; S.marks.push({ lane: l, x: f.tx, until: S.t + 1.6, r: 1 }); ev(S, { k: 'warn' }); }
      else { f.jl0 = f.lane; f.jx0 = f.x; f.jx1 = f.tx; f.lane = f.tl; delete f.tl; f.air = S.t + .55; f.cd = 7; continue; }
    }
    if (f.type === 'mount' && f.x < COLS && (f.cd -= dt) <= 0) { f.cd = 8.5; for (let i = 0; i < 2; i++) spawn(S, 'blot', Math.max(0, Math.min(LANES - 1, f.lane + (i ? 1 : -1))), f.x + .1, 0); ev(S, { k: 'slam', lane: f.lane, x: f.x }); }
    if (f.type === 'dragon') {
      const rage = f.hp < f.max * .5;
      if (rage && !f.rage) { f.rage = 1; ev(S, { k: 'rage' }); for (let l = 0; l < LANES; l += 2) spawn(S, 'crane', l, COLS + .2, 0); }
      if ((f.cd -= dt) <= 0) {
        if (!f.aim) {
          const c = [0, 1, 2, 3, 4], n = rage ? 2 : 1; f.aim = [];
          for (let i = 0; i < n; i++) f.aim.push(c.splice(Math.floor(rnd(S) * c.length), 1)[0]);
          f.cd = 1.7; for (const l of f.aim) S.marks.push({ lane: l, row: 1, until: S.t + 1.7 }); ev(S, { k: 'warn' });
        } else {
          for (const l of f.aim) { ev(S, { k: 'breath', lane: l, x: f.x }); for (const u of S.units.slice()) if (u.lane === l && u.col < f.x) { u.sil = Math.max(u.sil, 2.5); hurtUnit(S, u, 400, null); } }
          f.aim = null; f.cd = rage ? 7 : 8.5;
        }
      }
    }
    // 走路或啃咬
    const w = T.wide || 0;
    let block = null;
    if (!T.fly) for (const u of S.units) if (Math.abs(u.lane - f.lane) <= w) { const d = f.x - (u.col + .5); if (d > -.25 && d < .62 && (!block || u.col > block.col)) block = u; }
    if (f.under) { f.x -= T.spd * 1.7 * dt * k; if (f.x <= f.under) { f.under = 0; f.x = Math.max(f.x, .05); ev(S, { k: 'splash', lane: f.lane, x: f.x }); } continue; }
    if (block && f.type === 'seep' && !f.used) { f.used = 1; f.under = Math.max(.06, block.col - .12); ev(S, { k: 'splash', lane: f.lane, x: f.x }); continue; }
    if (block) {
      f.eat = S.t; hurtUnit(S, block, T.dps * dt * k * (f.el ? 1.4 : 1) * (1 + .02 * S.wave), f);
      if (w) for (const u of S.units.slice()) if (u !== block && Math.abs(u.lane - f.lane) <= w && Math.abs(f.x - u.col - .5) < .62) hurtUnit(S, u, T.dps * dt * k, null);
    } else f.x -= T.spd * dt * k;
    if (f.x < -.1) {
      f.dead = 1; const lose = f.type === 'dragon' ? 99 : T.boss ? 2 : 1; S.lives = Math.max(0, S.lives - lose);
      ev(S, { k: 'leak', lane: f.lane }); if (S.lives <= 0) { S.phase = 'lost'; ev(S, { k: 'lost' }); return; }
    }
  }
  S.foes = S.foes.filter(f => !f.dead);
}
function step(S, dt) {
  if (S.pick || S.phase === 'won' || S.phase === 'lost') return;
  const M = MODE[S.mode]; S.t += dt;
  S.ember += M.passive * (S.perks.coal ? 1.4 : 1) * dt;
  for (const k in S.cards) if (S.cards[k] > 0) S.cards[k] = Math.max(0, S.cards[k] - dt);
  for (const s of S.shards) s.ttl -= dt;
  S.shards = S.shards.filter(s => s.ttl > 0); S.zones = S.zones.filter(z => z.until > S.t); S.marks = S.marks.filter(z => z.until > S.t);
  if (S.phase === 'prep') { S.timer -= dt; if (S.timer <= 0) startWave(S); }
  else {
    S.wt += dt;
    while (S.queue.length && S.queue[0].at <= S.wt) { const q = S.queue.shift(); spawn(S, q.type, q.lane, COLS + .55, q.el); }
  }
  stepUnits(S, dt); stepShots(S, dt); stepFoes(S, dt);
  if (S.ember > EMBER_MAX) S.ember = EMBER_MAX; // 炭仓上限，囤着不花没有好处
  if (S.phase === 'wave' && !S.queue.length) {
    if (S.idle < 45 && S.idle + dt >= 45 && S.foes.length) ev(S, { k: 'tide' });
    S.idle += dt; const last = !M.endless && S.wave >= M.w.length;
    if (!S.foes.length || (S.idle > 60 && !last && !S.foes.some(f => FOE[f.type].boss))) endWave(S);
  }
}
function save(S) { return JSON.stringify({ ...S, ev: [] }); }
function load(str) { const S = typeof str === 'string' ? JSON.parse(str) : str; if (!S || S.v !== 1 || !MODE[S.mode]) return null; S.ev = []; return S; }

const api = { create, step, check, price, place, mend, mendCost, smash, choose, openKiln, callEarly, unitAt, shardAt, save, load, plan, HEAT_MAX, EMBER_MAX };
if (typeof module !== 'undefined') module.exports = api; else root.Sim = api;
})(typeof window !== 'undefined' ? window : globalThis);
