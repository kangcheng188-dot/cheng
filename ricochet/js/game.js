'use strict';
// ---------------------------------------------------------------------------
// Game rules: tanks, ricocheting shells, weapons, rounds and missions
// ---------------------------------------------------------------------------
let NEXT_ID = 1;
const RAIL_CHARGE = 0.5, SHIELD_TIME = 7, SHIELD_R = 19;
const MINE_ARM = 1.1, MINE_TRIG = 17, MINE_R = 40, MISSILE_R = 26;

class Tank {
  constructor(o) {
    this.id = NEXT_ID++;
    this.x = 0; this.y = 0; this.a = 0;
    this.alive = true; this.hp = 1; this.maxHp = 1;
    this.ctl = { fwd: 0, turn: 0, fire: false };
    this.firePrev = false; this.holdT = 0; this.cool = 0;
    this.weapon = null; this.ammo = 0; this.cluster = null;
    this.shieldT = 0; this.spawnT = 0; this.spawnMax = 0.9; this.chargeT = 0; this.gatT = 0; this.gatCool = 0;
    this.tread = 0; this.recoil = 0; this.hitFlash = 0; this.vx = 0; this.vy = 0; this.moving = false;
    this.speedMul = 1; this.sight = null; this.brain = null; this.pi = -1; this.label = '';
    Object.assign(this, o);
    this.px = this.x; this.py = this.y; this.pa = this.a;
  }
  get active() { return this.alive && this.spawnT <= 0; }
}

class Game {
  // cfg: { mode: 'versus'|'campaign'|'demo', humans, bots, skill, target, diff, mission, aspect }
  constructor(cfg) {
    this.cfg = cfg;
    this.mode = cfg.mode;
    this.fx = new FX();
    this.texts = []; this.ev = []; this.decals = [];
    this.time = 0; this.shake = 0; this.aspect = cfg.aspect || 1.5;
    this.round = 0; this.mission = cfg.mission || 1;
    this.stats = { kills: 0, self: 0, shots: 0 };
    if (this.mode === 'campaign') {
      const d = DIFFS[cfg.diff != null ? cfg.diff : 1];
      this.diff = d;
      this.players = [];
      for (let i = 0; i < (cfg.humans || 1); i++) {
        this.players.push({ pi: i, slot: i, score: 0, lives: d.lives - 1, kills: {}, tank: null, respawnT: 0, out: false, lost: false, input: null });
      }
      for (const p of this.players) for (const k of ENEMY_KINDS) p.kills[k] = 0;
      this.startMission(this.mission);
    } else {
      const humans = this.mode === 'demo' ? 0 : cfg.humans;
      const bots = this.mode === 'demo' ? 4 : cfg.bots;
      this.target = cfg.target || 5;
      this.entrants = [];
      for (let i = 0; i < humans; i++) this.entrants.push({ slot: i, human: true, pi: i, score: 0, name: humans > 1 ? tr('p', i + 1) : tr('you') });
      for (let i = 0; i < bots; i++) this.entrants.push({ slot: 2 + (i % 3), human: false, pi: -1, score: 0, name: tr('cpu', i + 1), skill: this.mode === 'demo' ? 1 : cfg.skill });
      this.players = this.entrants.filter((e) => e.human);
      this.startRound();
    }
  }

  sfx(name, vol = 1) { if (this.mode !== 'demo') Sound.play(name, vol); }
  text(x, y, s, color = '#fff', size = 11, life = 1.1) { this.texts.push({ x, y, text: s, color, size, life, max: life }); }

  // --- setup -------------------------------------------------------------------
  resetEntities() {
    this.tanks = []; this.bullets = []; this.missiles = []; this.mines = []; this.crates = []; this.beams = []; this.wrecks = [];
    this.fx.p.length = 0; this.texts.length = 0;
    this.decals.push({ clear: true });
    this.endT = 0; this.crateT = rand(5, 9); this.shake = 0;
  }
  newArena(cells) {
    const [c, r] = mazeDims(cells, this.aspect);
    this.arena = new Arena(c, r, (Math.random() * 4294967296) >>> 0);
  }
  startRound() {
    this.round++;
    this.resetEntities();
    const n = this.entrants.length;
    const cells = [0, 24, 28, 36, 44, 52][n] || 52;
    this.newArena(randi(cells, cells + 12));
    const A = this.arena;
    const spawns = A.pickSpawns(n);
    this.entrants.forEach((e, k) => {
      const cell = spawns[k];
      const t = new Tank({ x: A.cx(cell), y: A.cy(cell), a: A.spawnAngle(cell), slot: e.slot, pal: SLOT_PAL[e.slot], kind: 'std',
        team: 'v' + k, human: e.human, pi: e.pi, entrant: e, label: e.name });
      if (!e.human) { t.brain = new Brain(t, SKILLS[e.skill]); t.maxShells = SKILLS[e.skill].max; }
      e.tank = t;
      this.tanks.push(t);
    });
    this.state = 'intro'; this.introT = 1.1;
  }
  startMission(n) {
    this.mission = n;
    this.resetEntities();
    this.newArena(clamp(20 + n * 4, 24, 110));
    const A = this.arena;
    this.queue = makeRoster(n);
    this.total = this.queue.length;
    this.cap = clamp(1 + Math.floor((n + 1) / 2), 2, 5) + (this.players.length > 1 ? 1 : 0);
    this.spawnGap = 0; this.enemySpawnT = 1.4;
    const cells = A.pickSpawns(this.players.length);
    this.pspawn = cells;
    for (const p of this.players) {
      p.lost = false;
      if (p.out && p.lives > 0) { p.out = false; p.lives--; }
      if (p.out) { p.tank = null; continue; }
      this.spawnPlayer(p, cells[p.pi] != null ? cells[p.pi] : cells[0], 0);
    }
    this.state = 'intro'; this.introT = 1.4;
  }
  spawnPlayer(p, cell, spawnT = 0.8) {
    const A = this.arena;
    const t = new Tank({ x: A.cx(cell), y: A.cy(cell), a: A.spawnAngle(cell), slot: p.slot, pal: SLOT_PAL[p.slot], kind: 'std',
      team: 'p', human: true, pi: p.pi, player: p, label: this.players.length > 1 ? tr('p', p.pi + 1) : tr('you') });
    t.spawnT = t.spawnMax = spawnT;
    if (spawnT > 0) t.shieldT = 2.6;
    p.tank = t;
    this.tanks.push(t);
    return t;
  }
  spawnEnemy() {
    const A = this.arena;
    const avoid = this.tanks.filter((t) => t.alive).map((t) => A.cellOf(t.x, t.y));
    const cell = A.pickSpawns(1, avoid)[0];
    const kind = this.queue.shift();
    const k = KINDS[kind], d = this.diff;
    const skill = Object.assign({}, k.skill, { aimErr: k.skill.aimErr * d.err, react: k.skill.react * d.react, dodge: Math.min(1, k.skill.dodge * d.dodge) });
    const t = new Tank({ x: A.cx(cell), y: A.cy(cell), a: A.spawnAngle(cell), pal: KIND_PAL[kind], kind, team: 'e', human: false,
      hp: k.hp, maxHp: k.hp, maxShells: k.max });
    t.spawnT = t.spawnMax = 0.9;
    t.brain = new Brain(t, skill);
    this.tanks.push(t);
    this.sfx('spawn', 0.8);
  }

  // --- queries -----------------------------------------------------------------
  isFoe(a, b) { return a !== b && (this.mode === 'campaign' ? a.team !== b.team : true); }
  shells(t) { let n = 0; for (const b of this.bullets) if (b.owner === t && b.kind === 'shell' && !b.dead) n++; return n; }
  shieldCircles() {
    let out = null;
    for (const t of this.tanks) if (t.alive && t.shieldT > 0) (out || (out = [])).push({ x: t.x, y: t.y, r: SHIELD_R, tank: t });
    return out;
  }
  enemiesLeft() { return this.mode === 'campaign' ? this.queue.length + this.tanks.filter((t) => t.alive && t.team === 'e').length : 0; }
  humansAlive() { return this.tanks.some((t) => t.alive && t.human); }

  // --- main update ---------------------------------------------------------------
  update(dt) {
    this.time += dt;
    for (const t of this.tanks) { t.px = t.x; t.py = t.y; t.pa = t.a; }
    for (const b of this.bullets) { b.px = b.x; b.py = b.y; }
    for (const m of this.missiles) { m.px = m.x; m.py = m.y; m.pa = m.a; }
    this.shake = Math.max(0, this.shake - dt * 22);
    this.fx.update(dt);
    for (let i = this.texts.length - 1; i >= 0; i--) { const f = this.texts[i]; f.life -= dt; f.y -= 14 * dt; if (f.life <= 0) this.texts.splice(i, 1); }
    for (let i = this.beams.length - 1; i >= 0; i--) { this.beams[i].life -= dt; if (this.beams[i].life <= 0) this.beams.splice(i, 1); }

    if (this.state === 'intro') {
      this.introT -= dt;
      for (const t of this.tanks) if (t.spawnT > 0) t.spawnT = Math.max(0, t.spawnT - dt);
      if (this.introT <= 0) { this.state = 'play'; this.playStart = this.time; if (this.mode !== 'demo') this.text(this.arena.W / 2, this.arena.H / 2, tr('fight'), '#fff', 26, 0.9); }
      return;
    }
    if (this.state !== 'play' && this.state !== 'ending') return;

    for (const w of this.wrecks) { w.t += dt; if (w.t < 6 && Math.random() < 0.12) this.fx.add(P_SMOKE, w.x + rand(-5, 5), w.y + rand(-5, 5), rand(-4, 4), rand(-12, -4), rand(0.8, 1.5), rand(3, 5), 'rgba(60,58,54,1)'); }
    if (this.mode === 'campaign') this.updateCampaign(dt);
    this.updateCrates(dt);

    for (const t of this.tanks) {
      if (!t.alive) continue;
      if (t.spawnT > 0) { t.spawnT -= dt; continue; }
      t.shieldT = Math.max(0, t.shieldT - dt);
      t.cool -= dt; t.recoil = Math.max(0, t.recoil - dt * 6); t.hitFlash = Math.max(0, t.hitFlash - dt);
      if (t.brain) t.brain.update(this, dt);
      else this.humanControl(t);
      this.driveTank(t, dt);
      this.handleFire(t, dt);
    }
    this.separateTanks();
    this.updateBullets(dt);
    this.updateMissiles(dt);
    this.updateMines(dt);
    this.checkEnd(dt);
  }

  humanControl(t) {
    const p = t.player || t.entrant, inp = p && p.input;
    const c = t.ctl;
    if (!inp || this.state === 'ending' && this.mode === 'campaign' && this.cleared) { c.fwd = 0; c.turn = 0; c.fire = false; return; }
    c.fire = !!inp.fire;
    if (inp.abs) {
      const mag = Math.min(1, Math.hypot(inp.ax, inp.ay));
      if (mag < 0.2) { c.fwd = 0; c.turn = 0; return; }
      const want = Math.atan2(inp.ay, inp.ax);
      let d = angDiff(want, t.a), dir = 1;
      if (Math.abs(d) > 2.45) { d = angDiff(want + Math.PI, t.a); dir = -1; }
      c.turn = clamp(d * 5, -1, 1);
      const ad = Math.abs(d);
      c.fwd = dir * (ad < 0.35 ? 1 : ad < 1.1 ? 0.5 : 0) * clamp((mag - 0.2) / 0.5, 0.35, 1);
    } else { c.fwd = inp.fwd; c.turn = inp.turn; }
  }

  driveTank(t, dt) {
    const c = t.ctl, A = this.arena;
    let fwd = clamp(c.fwd, -1, 1), turn = clamp(c.turn, -1, 1);
    if (t.chargeT > 0) { fwd = 0; turn *= 0.35; }
    const x0 = t.x, y0 = t.y;
    t.a += turn * T_TURN * dt;
    if (t.a > Math.PI) t.a -= TAU; else if (t.a < -Math.PI) t.a += TAU;
    const sp = (fwd >= 0 ? T_SPEED : T_REV) * fwd * t.speedMul;
    t.x += Math.cos(t.a) * sp * dt; t.y += Math.sin(t.a) * sp * dt;
    resolveBox(A.walls, t, T_HL, T_HW);
    t.x = clamp(t.x, 8, A.W - 8); t.y = clamp(t.y, 8, A.H - 8);
    const mx = t.x - x0, my = t.y - y0;
    t.vx = mx / dt; t.vy = my / dt;
    const along = mx * Math.cos(t.a) + my * Math.sin(t.a);
    t.tread += along * 0.5 + Math.abs(turn) * dt * 6;
    t.moving = Math.abs(fwd) > 0.05 || Math.abs(turn) > 0.05;
  }

  separateTanks() {
    const ts = this.tanks, R = T_RAD * 1.55;
    for (let i = 0; i < ts.length; i++) {
      const a = ts[i];
      if (!a.active) continue;
      for (let j = i + 1; j < ts.length; j++) {
        const b = ts[j];
        if (!b.active) continue;
        const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy);
        if (d >= R || d < 1e-6) continue;
        const push = (R - d) / 2, nx = dx / d, ny = dy / d;
        a.x -= nx * push; a.y -= ny * push; b.x += nx * push; b.y += ny * push;
        resolveBox(this.arena.walls, a, T_HL, T_HW); resolveBox(this.arena.walls, b, T_HL, T_HW);
      }
    }
  }

  // --- firing ----------------------------------------------------------------------
  handleFire(t, dt) {
    const fire = t.ctl.fire, edge = fire && !t.firePrev;
    t.firePrev = fire;
    if (this.state !== 'play' && this.state !== 'ending') return;
    if (t.chargeT > 0) {
      t.chargeT -= dt;
      t.sight = this.beamPath(t);
      if (t.chargeT <= 0) { t.chargeT = 0; t.sight = null; this.fireBeam(t); }
      return;
    }
    if (t.gatT > 0) {
      t.gatT -= dt; t.gatCool -= dt;
      if (t.gatCool <= 0) {
        t.gatCool = 0.07;
        this.spawnShell(t, t.a + gauss() * 0.04, { kind: 'gat', r: 2, speed: 265, life: 1.15 });
        this.sfx('gat', 0.7);
      }
      return;
    }
    if (fire) t.holdT += dt; else t.holdT = 0;
    if (t.weapon) {
      if (!edge) return;
      const w = t.weapon;
      if (w === 'scatter') {
        for (let k = 0; k < 9; k++) this.spawnShell(t, t.a + (k - 4) * 0.085 + gauss() * 0.02, { kind: 'pellet', r: 2, speed: rand(230, 280), life: rand(0.8, 1.05) });
        t.weapon = null; t.recoil = 1.4; this.shake = Math.max(this.shake, 3);
        this.sfx('scatter');
      } else if (w === 'gatling') {
        t.gatT = 2.0; t.gatCool = 0; t.weapon = null;
      } else if (w === 'rail') {
        t.chargeT = RAIL_CHARGE; t.weapon = null; t.sight = this.beamPath(t);
        this.sfx('charge');
      } else if (w === 'seeker') {
        this.launchMissile(t); t.weapon = null;
      } else if (w === 'cluster') {
        if (t.cluster && !t.cluster.dead) { this.burstCluster(t.cluster); t.cluster = null; t.weapon = null; }
        else { t.cluster = this.spawnShell(t, t.a, { kind: 'cluster', r: 5, speed: 150, life: 1.7 }); this.sfx('shoot', 1.2); }
      } else if (w === 'mine') {
        this.mines.push({ x: t.x - Math.cos(t.a) * 19, y: t.y - Math.sin(t.a) * 19, owner: t, slot: t.slot, pal: t.pal, armT: MINE_ARM, t: 0 });
        this.sfx('mine');
        if (--t.ammo <= 0) t.weapon = null;
      }
      return;
    }
    const max = t.maxShells || SHELL.max;
    if ((edge || (fire && t.holdT >= 0.34)) && t.cool <= 0 && this.shells(t) < max) {
      this.spawnShell(t, t.a, { kind: 'shell', r: SHELL.r, speed: SHELL.speed, life: SHELL.life });
      this.stats.shots++;
      t.cool = SHELL.cool; t.holdT = 0; t.recoil = 1;
      this.sfx(t.human ? 'shoot' : 'eshoot', t.human ? 1 : 0.8);
    }
  }

  // A projectile leaves the barrel. If the barrel is poking through a wall,
  // the shell bounces back from that wall — like it would in real life.
  spawnShell(t, a, o) {
    const dx = Math.cos(a), dy = Math.sin(a);
    const b = { kind: o.kind, r: o.r, speed: o.speed, life: o.life, max: o.life, owner: t, slot: t.slot, pal: t.pal,
      x: t.x, y: t.y, vx: dx * o.speed, vy: dy * o.speed, age: 0, bounces: 0, trail: [] };
    this.moveProjectile(b, MUZZLE, false);
    b.px = b.x; b.py = b.y;
    b.trail.push(b.x, b.y);
    this.bullets.push(b);
    this.fx.add(P_FLASH, t.x + dx * MUZZLE, t.y + dy * MUZZLE, 0, 0, 0.08, o.kind === 'pellet' ? 16 : 11, '#fff');
    for (let k = 0; k < 3; k++) this.fx.add(P_SMOKE, t.x + dx * MUZZLE, t.y + dy * MUZZLE, dx * 30 + rand(-10, 10), dy * 30 + rand(-10, 10), rand(0.3, 0.6), 2.5, 'rgba(90,90,90,1)');
    return b;
  }

  // Move a projectile along its velocity for `dist`, bouncing off walls and
  // shields. If `hits` is set, checks tanks, missiles and mines along the way.
  // Returns false if the projectile was used up.
  moveProjectile(b, dist, hits) {
    const A = this.arena, shields = this.shieldCircles();
    let sp = Math.hypot(b.vx, b.vy), dx = b.vx / sp, dy = b.vy / sp;
    for (let guard = 0; guard < 10 && dist > 1e-6; guard++) {
      const h = traceWalls(A.walls, b.x, b.y, dx, dy, dist, b.r, shields);
      const step = h ? h.t : dist;
      const ex = b.x + dx * step, ey = b.y + dy * step;
      if (hits && this.projectileHits(b, ex, ey)) return false;
      b.x = ex; b.y = ey; dist -= step;
      if (!h) break;
      const dot = dx * h.nx + dy * h.ny;
      dx -= 2 * dot * h.nx; dy -= 2 * dot * h.ny;
      b.bounces++;
      b.trail.push(b.x, b.y);
      if (hits) {
        if (h.wall && h.wall.tank) { this.fx.sparks(b.x, b.y, 4, '#bdf3ff', 90, 1); this.sfx('deflect', 0.6); }
        else if (b.kind !== 'gat' && b.kind !== 'frag' && b.kind !== 'pellet') this.sfx('bounce', 0.55);
      }
    }
    b.vx = dx * sp; b.vy = dy * sp;
    return true;
  }

  projectileHits(b, ex, ey) {
    let best = 2, hitT = null, hitM = null, hitMine = null;
    for (const t of this.tanks) {
      if (!t.active || t.shieldT > 0) continue;
      // a round that hasn't bounced yet is still leaving its own barrel
      if (t === b.owner && b.bounces === 0 && b.age < 0.2) continue;
      const f = segBox(b.x, b.y, ex, ey, t.x, t.y, t.a, T_HL, T_HW, b.r);
      if (f >= 0 && f < best) { best = f; hitT = t; hitM = hitMine = null; }
    }
    for (const m of this.missiles) {
      const f = segCircle(b.x, b.y, ex, ey, m.x, m.y, 5 + b.r);
      if (f >= 0 && f < best) { best = f; hitM = m; hitT = hitMine = null; }
    }
    for (const m of this.mines) {
      const f = segCircle(b.x, b.y, ex, ey, m.x, m.y, 6 + b.r);
      if (f >= 0 && f < best) { best = f; hitMine = m; hitT = hitM = null; }
    }
    if (best > 1) return false;
    const x = b.x + (ex - b.x) * best, y = b.y + (ey - b.y) * best;
    b.x = x; b.y = y;
    if (hitT) {
      if (b.kind === 'cluster') { this.burstCluster(b); return true; }
      this.damageTank(hitT, b.owner, Math.atan2(b.vy, b.vx));
    } else if (hitM) {
      this.missiles.splice(this.missiles.indexOf(hitM), 1);
      this.fx.explosion(hitM.x, hitM.y, 0.45, '#666'); this.sfx('pop');
    } else if (hitMine) this.detonateMine(hitMine);
    return true;
  }

  updateBullets(dt) {
    for (const b of this.bullets.slice()) {
      if (b.dead) continue;
      b.life -= dt; b.age += dt;
      if (b.life <= 0) {
        if (b.kind === 'cluster') this.burstCluster(b);
        else { b.dead = true; if (b.kind === 'shell') this.fx.add(P_SMOKE, b.x, b.y, 0, 0, 0.4, 2, 'rgba(90,90,90,1)'); }
        continue;
      }
      if (!this.moveProjectile(b, b.speed * dt, true)) { b.dead = true; continue; }
      b.trail.push(b.x, b.y);
      if (b.trail.length > 16) b.trail.splice(0, b.trail.length - 16);
    }
    this.bullets = this.bullets.filter((b) => !b.dead);
  }

  burstCluster(b) {
    if (b.dead) return;
    b.dead = true;
    if (b.owner.cluster === b) { b.owner.cluster = null; if (b.owner.weapon === 'cluster') b.owner.weapon = null; }
    const o = { kind: 'frag', r: 2, speed: 230, life: 0.5 };
    const fake = { x: b.x, y: b.y, a: 0, slot: b.slot, pal: b.pal };
    for (let i = 0; i < 14; i++) {
      const a = i * TAU / 14 + rand(-0.1, 0.1), dx = Math.cos(a), dy = Math.sin(a);
      const f = { kind: o.kind, r: o.r, speed: o.speed * rand(0.85, 1.1), life: o.life * rand(0.8, 1.15), max: o.life, owner: b.owner, slot: fake.slot, pal: fake.pal,
        x: b.x, y: b.y, vx: 0, vy: 0, age: 0, bounces: 0, trail: [b.x, b.y] };
      f.vx = dx * f.speed; f.vy = dy * f.speed; f.px = f.x; f.py = f.y;
      this.bullets.push(f);
    }
    this.fx.add(P_FLASH, b.x, b.y, 0, 0, 0.14, 24, '#fff');
    this.fx.add(P_RING, b.x, b.y, 0, 0, 0.3, 26, 'rgba(255,220,170,1)');
    this.fx.sparks(b.x, b.y, 12, '#ffd27a', 200, 1.2);
    this.shake = Math.max(this.shake, 4);
    this.sfx('burst');
  }

  // --- railgun ----------------------------------------------------------------------
  beamPath(t) {
    const pts = [];
    tracePath(this.arena.walls, t.x, t.y, Math.cos(t.a), Math.sin(t.a), 2400, 4, 0.5, this.shieldCircles(), pts);
    return pts;
  }
  fireBeam(t) {
    const pts = this.beamPath(t);
    this.beams.push({ pts, life: 0.45, max: 0.45, pal: t.pal });
    this.sfx('rail'); this.shake = Math.max(this.shake, 6);
    let travelled = 0;
    const killed = new Set();
    for (let i = 0; i + 3 < pts.length; i += 2) {
      const x0 = pts[i], y0 = pts[i + 1], x1 = pts[i + 2], y1 = pts[i + 3], len = Math.hypot(x1 - x0, y1 - y0);
      for (const o of this.tanks) {
        if (!o.active || o.shieldT > 0 || killed.has(o)) continue;
        const f = segBox(x0, y0, x1, y1, o.x, o.y, o.a, T_HL, T_HW, 1.5);
        if (f < 0) continue;
        if (o === t && travelled + f * len < MUZZLE + 6) continue;
        killed.add(o);
      }
      for (const m of this.mines.slice()) if (segDist2(m.x, m.y, x0, y0, x1, y1) < 64) this.detonateMine(m);
      for (const m of this.missiles.slice()) if (segDist2(m.x, m.y, x0, y0, x1, y1) < 64) { this.missiles.splice(this.missiles.indexOf(m), 1); this.fx.explosion(m.x, m.y, 0.45, '#666'); }
      travelled += len;
      this.fx.sparks(x1, y1, 6, '#ffffff', 160, 1.2);
    }
    for (const o of killed) this.damageTank(o, t, t.a, true);
  }

  // --- seeker missiles -------------------------------------------------------------
  launchMissile(t) {
    const dx = Math.cos(t.a), dy = Math.sin(t.a);
    const m = { x: t.x, y: t.y, a: t.a, speed: 150, life: 11, owner: t, slot: t.slot, pal: t.pal, age: 0, target: null, retarget: 0 };
    const h = traceWalls(this.arena.walls, t.x, t.y, dx, dy, MUZZLE, 4, null);
    const d = h ? Math.max(0, h.t - 1) : MUZZLE;
    m.x += dx * d; m.y += dy * d; m.px = m.x; m.py = m.y; m.pa = m.a;
    this.missiles.push(m);
    this.sfx('launch');
  }
  updateMissiles(dt) {
    const A = this.arena;
    for (let i = this.missiles.length - 1; i >= 0; i--) {
      const m = this.missiles[i];
      if (!m) continue;
      m.age += dt; m.life -= dt;
      if (m.life <= 0) { this.explode(m.x, m.y, MISSILE_R, m.owner); this.missiles.splice(i, 1); continue; }
      if (m.age > 0.45) {
        m.retarget -= dt;
        if (m.retarget <= 0 || !m.target || !m.target.alive) {
          m.retarget = 0.3;
          const cell = A.cellOf(m.x, m.y), f = A.field(cell);
          let best = null, bd = 1e9;
          const others = this.tanks.filter((o) => o.active && o !== m.owner);
          for (const o of (others.length ? others : this.tanks.filter((o) => o.active))) {
            const d = f[A.cellOf(o.x, o.y)];
            if (d >= 0 && d < bd) { bd = d; best = o; }
          }
          m.target = best;
        }
        if (m.target) {
          let tx = m.target.x, ty = m.target.y;
          if (!A.clear(m.x, m.y, tx, ty, 6)) { const wp = A.waypoint(m.x, m.y, A.field(A.cellOf(tx, ty)), 7); tx = wp.x; ty = wp.y; }
          const d = angDiff(Math.atan2(ty - m.y, tx - m.x), m.a);
          m.a += clamp(d, -4.6 * dt, 4.6 * dt);
        }
      }
      const dx = Math.cos(m.a), dy = Math.sin(m.a), step = m.speed * dt;
      const h = traceWalls(A.walls, m.x, m.y, dx, dy, step, 4, this.shieldCircles());
      const ex = m.x + dx * (h ? h.t : step), ey = m.y + dy * (h ? h.t : step);
      let hit = null;
      for (const t of this.tanks) {
        if (!t.active || (t === m.owner && m.age < 0.7)) continue;
        if (segBox(m.x, m.y, ex, ey, t.x, t.y, t.a, T_HL, T_HW, 4) >= 0) { hit = t; break; }
      }
      m.x = ex; m.y = ey;
      if (hit || h) { this.missiles.splice(i, 1); this.explode(m.x, m.y, MISSILE_R, m.owner); continue; }
      if (Math.random() < 0.7) this.fx.add(P_SMOKE, m.x - dx * 6, m.y - dy * 6, rand(-8, 8), rand(-8, 8), rand(0.4, 0.8), 2.4, 'rgba(120,120,120,1)');
    }
  }

  // --- mines -------------------------------------------------------------------------
  updateMines(dt) {
    for (const m of this.mines.slice()) {
      m.t += dt;
      if (m.armT > 0) { m.armT -= dt; if (m.armT <= 0) this.sfx('arm', 0.6); continue; }
      for (const t of this.tanks) {
        if (!t.active) continue;
        if (Math.hypot(t.x - m.x, t.y - m.y) < MINE_TRIG) { this.detonateMine(m); break; }
      }
    }
  }
  detonateMine(m) {
    const k = this.mines.indexOf(m);
    if (k < 0) return;
    this.mines.splice(k, 1);
    this.explode(m.x, m.y, MINE_R, m.owner);
  }
  explode(x, y, R, owner) {
    this.fx.explosion(x, y, R / 30, '#555');
    this.decals.push({ x, y, r: R * 0.55 });
    this.shake = Math.max(this.shake, 7);
    this.sfx('boom', 0.9);
    for (const t of this.tanks) {
      if (!t.active || t.shieldT > 0) continue;
      if (Math.hypot(t.x - x, t.y - y) < R + 6) this.damageTank(t, owner, Math.atan2(t.y - y, t.x - x), true);
    }
    for (const m of this.mines.slice()) if (Math.hypot(m.x - x, m.y - y) < R) this.detonateMine(m);
  }

  // --- damage ---------------------------------------------------------------------
  damageTank(t, by, ang, lethal = false) {
    if (!t.alive) return;
    if (t.hp > 1 && !lethal) {
      t.hp--; t.hitFlash = 0.2;
      this.fx.sparks(t.x, t.y, 14, '#ffe08a', 180, 1.3);
      this.sfx('armor');
      return;
    }
    this.killTank(t, by, ang);
  }
  killTank(t, by, ang) {
    t.alive = false;
    this.stats.kills++; if (by === t) this.stats.self++;
    t.sight = null; t.chargeT = 0; t.gatT = 0;
    this.fx.explosion(t.x, t.y, 1, t.pal.lo);
    this.wrecks.push({ x: t.x, y: t.y, a: t.a, pal: t.pal, kind: t.kind, t: 0 });
    this.decals.push({ x: t.x, y: t.y, r: 17 });
    this.shake = Math.max(this.shake, 9);
    this.sfx(t.human ? 'pboom' : 'boom');
    if (this.mode === 'campaign') {
      if (t.team === 'e') {
        const k = KINDS[t.kind];
        const p = by && by.player && by.team === 'p' ? by.player : null;
        if (p) {
          p.score += k.pts; p.kills[t.kind]++;
          this.text(t.x, t.y - 14, String(k.pts), SLOT_PAL[p.slot].glow, 11);
        }
      } else if (t.player) {
        const p = t.player;
        p.lost = true;
        if (p.lives > 0) p.respawnT = 1.8; else p.out = true;
      }
    } else if (by && by !== t && this.mode !== 'demo' && t.entrant) {
      // a small floating tag so you can see who got whom
      this.text(t.x, t.y - 16, by.label || '', by.pal.glow, 10, 1.2);
    }
  }

  // --- crates --------------------------------------------------------------------------
  updateCrates(dt) {
    const A = this.arena;
    for (let i = this.crates.length - 1; i >= 0; i--) {
      const c = this.crates[i];
      c.t += dt;
      if (c.t > 28) { this.crates.splice(i, 1); continue; }
      if (c.t < 0.5) continue;
      for (const t of this.tanks) {
        if (!t.active) continue;
        if (Math.hypot(t.x - c.x, t.y - c.y) < 19) { this.collect(t, c); this.crates.splice(i, 1); break; }
      }
    }
    if (this.state !== 'play') return;
    this.crateT -= dt;
    const max = this.mode === 'campaign' ? 2 : this.tanks.length <= 2 ? 2 : 3;
    if (this.crateT <= 0) {
      this.crateT = this.mode === 'campaign' ? rand(8, 13) : rand(6, 10);
      if (this.crates.length >= max) return;
      const total = A.cols * A.rows;
      for (let tries = 0; tries < 30; tries++) {
        const cell = (Math.random() * total) | 0, x = A.cx(cell), y = A.cy(cell);
        if (this.tanks.some((t) => t.alive && Math.hypot(t.x - x, t.y - y) < CS * 1.2)) continue;
        if (this.crates.some((c) => Math.hypot(c.x - x, c.y - y) < CS)) continue;
        this.crates.push({ x, y, type: wpick(W_WEIGHT), t: 0 });
        this.sfx('crate', 0.7);
        break;
      }
    }
  }
  collect(t, c) {
    if (c.type === 'shield') { t.shieldT = SHIELD_TIME; this.sfx('shield'); }
    else {
      t.weapon = c.type; t.ammo = c.type === 'mine' ? 2 : 1; t.cluster = null;
      this.sfx('pickup');
    }
    this.text(c.x, c.y - 14, tr('w_' + c.type), t.pal.glow, 10, 1.2);
    this.fx.add(P_RING, c.x, c.y, 0, 0, 0.35, 22, 'rgba(255,240,200,1)');
  }

  // --- campaign flow ----------------------------------------------------------------------
  updateCampaign(dt) {
    for (const p of this.players) {
      if (p.respawnT > 0) {
        p.respawnT -= dt;
        if (p.respawnT <= 0 && p.lives > 0 && this.state === 'play') {
          p.lives--;
          const A = this.arena;
          const foes = this.tanks.filter((t) => t.alive && t.team === 'e').map((t) => A.cellOf(t.x, t.y));
          const cell = foes.length ? A.pickSpawns(1, foes)[0] : this.pspawn[p.pi] || this.pspawn[0];
          this.spawnPlayer(p, cell, 0.8);
          this.sfx('pspawn');
        }
      }
    }
    if (this.state !== 'play') return;
    this.enemySpawnT -= dt;
    const active = this.tanks.filter((t) => t.alive && t.team === 'e').length;
    if (this.queue.length && active < this.cap && this.enemySpawnT <= 0) {
      this.spawnEnemy();
      this.enemySpawnT = 2.2;
    }
  }

  checkEnd(dt) {
    if (this.mode === 'campaign') {
      if (this.state === 'play') {
        const foes = this.enemiesLeft();
        const lost = this.players.every((p) => p.out && (!p.tank || !p.tank.alive));
        if (foes === 0) { this.state = 'ending'; this.endT = 1.6; this.cleared = true; this.sfx('win'); }
        else if (lost) { this.state = 'ending'; this.endT = 2.0; this.cleared = false; }
      } else if (this.state === 'ending') {
        if (this.cleared) for (const t of this.tanks) if (t.alive && t.team === 'p') t.shieldT = Math.max(t.shieldT, 0.5);
        this.endT -= dt;
        if (this.endT <= 0) {
          this.state = 'done';
          if (this.cleared) {
            for (const p of this.players) {
              p.bonusClear = 500 + 100 * this.mission;
              p.bonusFlawless = p.lost ? 0 : 1000;
              p.score += p.bonusClear + p.bonusFlawless;
            }
            this.lifeBonus = this.mission % 3 === 0;
            if (this.lifeBonus) for (const p of this.players) p.lives = Math.min(9, p.lives + 1);
            this.ev.push({ type: 'clear' });
          } else this.ev.push({ type: 'over' });
        }
      }
      return;
    }
    // versus / demo
    const alive = this.tanks.filter((t) => t.alive);
    if (this.state === 'play' && alive.length <= 1) { this.state = 'ending'; this.endT = 2.0; }
    else if (this.state === 'ending') {
      this.endT -= dt;
      if (this.endT <= 0) {
        this.state = 'done';
        const win = alive.length === 1 ? alive[0].entrant : null;
        if (win) win.score++;
        this.lastWinner = win;
        if (win) this.sfx(win.human ? 'win' : 'roundend');
        else this.sfx('roundend');
        const champ = this.entrants.find((e) => e.score >= this.target);
        this.ev.push({ type: champ && this.mode !== 'demo' ? 'match' : 'round', winner: win, champ });
      }
    }
  }
}

function makeRoster(n) {
  const count = clamp(3 + Math.ceil(n * 0.9), 4, 16);
  const w = {
    rookie: Math.max(0.2, 4 - n * 0.55),
    ranger: n >= 2 ? 1 + n * 0.12 : 0,
    hunter: n >= 4 ? 0.3 + (n - 4) * 0.22 : 0,
    warden: n >= 5 ? 0.25 + (n - 5) * 0.12 : 0,
  };
  const q = [];
  for (let i = 0; i < count; i++) q.push(wpick(w));
  // put the tougher ones later in the wave
  const order = { rookie: 0, ranger: 1, warden: 2, hunter: 3 };
  q.sort((a, b) => order[a] - order[b] + (Math.random() - 0.5) * 1.6);
  return q;
}
