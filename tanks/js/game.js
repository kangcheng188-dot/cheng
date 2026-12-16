'use strict';
// ---------------------------------------------------------------------------
// Game rules, entities and enemy AI
// ---------------------------------------------------------------------------
const KINDS = {
  player: { speed: 88, hp: 1 },
  scout: { speed: 122, hp: 1, bs: 235, cool: 1.1, pts: 200, smart: 0.85, modes: { hunt: 5, base: 1.5, wander: 3.5 } },
  trooper: { speed: 64, hp: 1, bs: 235, cool: 0.95, pts: 100, smart: 1, modes: { base: 2.5, hunt: 3, wander: 4.5 } },
  striker: { speed: 78, hp: 1, bs: 375, cool: 0.6, pts: 300, smart: 1, modes: { hunt: 5, base: 2, wander: 3 } },
  juggernaut: { speed: 54, hp: 4, bs: 265, cool: 0.8, pts: 400, smart: 1.15, modes: { base: 4.5, hunt: 2.5, wander: 3 } },
};
const ENEMY_KINDS = ['scout', 'trooper', 'striker', 'juggernaut'];
const PLAYER_LV = [
  { bs: 275, max: 1, power: false }, { bs: 395, max: 1, power: false },
  { bs: 395, max: 2, power: false }, { bs: 415, max: 2, power: true }];
const PU_TYPES = ['shield', 'upgrade', 'freeze', 'fortify', 'nuke', 'life'];
const PU_WEIGHTS = { shield: 17, upgrade: 24, freeze: 14, fortify: 14, nuke: 12, life: 8 };
const PTS_PICKUP = 500, EXTRA_LIFE = 20000, FLAWLESS = 1000;

class Player {
  constructor(i, lives) {
    this.i = i; this.lives = lives; this.score = 0; this.lvl = 0; this.tank = null;
    this.respawnT = 0; this.out = false; this.nextLife = EXTRA_LIFE; this.input = { dir: -1, fire: false };
    this.resetStage();
  }
  resetStage() { this.kills = { scout: 0, trooper: 0, striker: 0, juggernaut: 0 }; this.deaths = 0; this.bonus = 0; }
}

class Game {
  constructor(opts) {
    this.opts = opts;
    this.demo = !!opts.demo;
    this.diff = DIFFS[opts.diff ?? 1];
    this.world = new World();
    this.players = [];
    for (let i = 0; i < (opts.players || 0); i++) this.players.push(new Player(i, this.diff.lives));
    this.ev = []; this.shake = 0; this.hold = false;
    this.loadStage(opts.stage || 1);
  }
  get baseAlive() { return this._baseAlive; }

  loadStage(n) {
    this.stage = n;
    const st = this.opts.custom
      ? { name: tr('custom'), theme: this.opts.customTheme || 0, rows: this.opts.custom }
      : getStage(n);
    this.stageName = st.name;
    this.world.load(st.rows, st.theme);
    this.tanks = []; this.bullets = []; this.pu = null;
    this.fx = new FX(); this.texts = []; this.decals = [];
    this.queue = makeRoster(n, this.diff);
    this.total = this.queue.length;
    this.spawned = 0; this.killed = 0;
    this.spawnT = 0.5; this.spawnIdx = 0;
    this.carriers = new Set([3, 8, 13, 17]);
    this.freezeT = 0; this.fortT = 0; this.fortState = BRICK;
    this._baseAlive = true; this.state = 'play'; this.endT = 0; this.lostReason = '';
    this.fields = {}; this.fieldCount = 0;
    this.time = 0; this.smokeT = 0;
    for (const p of this.players) {
      if (p.out && !this.demo) { p.out = false; p.lives = 1; } // a cleared stage revives a fallen partner
      p.resetStage(); p.tank = null; p.respawnT = 0;
      this.spawnPlayer(p);
    }
    this.snap = this.players.map((p) => ({ lives: p.lives, score: p.score, lvl: p.lvl, nextLife: p.nextLife }));
  }
  restartStage() {
    this.players.forEach((p, i) => Object.assign(p, this.snap[i], { out: false }));
    this.loadStage(this.stage);
  }
  nextStage() { this.loadStage(this.stage + 1); }

  sfx(name, vol = 1) { if (!this.demo) Sound.play(name, vol); }
  text(s, x, y, color, size = 9, life = 1.1) { this.texts.push({ text: s, x, y, color, size, life, max: life }); }

  // --- entities -------------------------------------------------------------
  makeTank(kind, x, y, dir, team) {
    const K = KINDS[kind];
    return {
      kind, team, x, y, px: x, py: y, w: TS, h: TS, dir, speed: K.speed, hp: K.hp, alive: true,
      spawnT: 0.9, spawnMax: 0.9, shieldT: 0, stunT: 0, cool: 0, tread: 0, recoil: 0, hitFlash: 0,
      moving: false, slide: 0, markAcc: 0, carrier: false, frozen: false, atNode: false, pi: 0, ps: null,
      ai: { mode: 'base', modeT: 0, blockT: 0 },
    };
  }
  spawnPlayer(p) {
    const [cx, cy] = PSPAWN[p.i];
    const t = this.makeTank('player', cx * CELL, cy * CELL, 0, 'p');
    t.pi = p.i; t.ps = p; p.tank = t;
    if (this.demo) this.pickMode(t);
    this.tanks.push(t);
    this.sfx('pspawn');
  }
  trySpawnEnemy() {
    let onField = 0;
    for (const t of this.tanks) if (t.team === 'e') onField++;
    const max = this.diff.field + (this.players.length > 1 && !this.demo ? 2 : 0);
    if (onField >= max || !this.queue.length) return false;
    for (let k = 0; k < 3; k++) {
      const idx = (this.spawnIdx + k) % 3, [cx, cy] = ESPAWN[idx];
      const x = cx * CELL, y = cy * CELL;
      if (this.tanks.some((t) => rectOv(x, y, TS, TS, t))) continue;
      this.spawnIdx = (idx + 1) % 3;
      const t = this.makeTank(this.queue.shift(), x, y, 2, 'e');
      t.speed *= this.diff.speed;
      t.carrier = this.carriers.has(this.spawned);
      this.spawned++;
      this.pickMode(t);
      this.tanks.push(t);
      this.sfx('spawn', 0.6);
      return true;
    }
    return false;
  }

  // --- main step --------------------------------------------------------------
  update(dt) {
    this.time += dt;
    this.shake = Math.max(0, this.shake - dt * 40);
    if (this.freezeT > 0) this.freezeT = Math.max(0, this.freezeT - dt);
    this.updateFort(dt);

    if (this.demo && this.queue.length < 4) this.queue.push(...makeRoster(randi(1, 14), this.diff));
    if ((this.state === 'play') && !this.hold) {
      this.spawnT -= dt;
      if (this.spawnT <= 0) {
        if (this.trySpawnEnemy()) this.spawnT = Math.max(1, this.diff.gap - this.stage * 0.05) * (this.spawned <= 3 ? 0.3 : 1);
        else this.spawnT = 0.25;
      }
    }
    if (this.pu) { this.pu.t -= dt; if (this.pu.t <= 0) this.pu = null; }
    for (const p of this.players) {
      if (!p.tank && !p.out && p.respawnT > 0) {
        p.respawnT -= dt;
        if (p.respawnT <= 0 && (this.state === 'play' || this.state === 'won')) this.spawnPlayer(p);
      }
    }
    for (const t of this.tanks) if (t.alive) this.updateTank(t, dt);
    this.updateBullets(dt);
    if (this.pu) {
      const box = { x: this.pu.x + 3, y: this.pu.y + 3, w: 26, h: 26 };
      for (const t of this.tanks) {
        if (t.alive && t.team === 'p' && t.spawnT <= 0 && overlap(t, box)) { const pu = this.pu; this.pu = null; this.collect(t, pu); break; }
      }
    }
    this.tanks = this.tanks.filter((t) => t.alive);
    this.fx.update(dt);
    for (const f of this.texts) { f.life -= dt; f.y -= dt * 14; }
    this.texts = this.texts.filter((f) => f.life > 0);
    if (!this._baseAlive) {
      this.smokeT -= dt;
      if (this.smokeT <= 0) {
        this.smokeT = 0.07;
        this.fx.add(P_SMOKE, BASE.x + 16 + rand(-6, 6), BASE.y + 14 + rand(-4, 4), rand(-6, 6), rand(-24, -10), rand(1, 1.8), rand(4, 7), Math.random() < 0.5 ? '#2c2a27' : '#45413c');
        if (Math.random() < 0.35) this.fx.add(P_FIRE, BASE.x + 16 + rand(-5, 5), BASE.y + 16 + rand(-5, 5), rand(-5, 5), rand(-20, -5), rand(0.2, 0.45), rand(2.5, 4.5), '#f80');
      }
    }
    this.checkEnd(dt);
  }

  checkEnd(dt) {
    if (this.demo) return;
    if (this.state === 'play') {
      if (this.players.length && this.players.every((p) => p.out)) {
        this.state = 'lost'; this.lostReason = 'tanks'; this.endT = 2.6; this.ev.push({ type: 'lost' });
      } else if (!this.queue.length && !this.tanks.some((t) => t.team === 'e')) {
        this.state = 'won'; this.endT = 2.4;
      }
    } else if (this.state === 'won' || this.state === 'lost') {
      this.endT -= dt;
      if (this.endT <= 0) {
        if (this.state === 'won') {
          for (const p of this.players) if (!p.out && p.deaths === 0) { p.bonus = FLAWLESS; this.addScore(p, FLAWLESS); }
          this.state = 'cleared'; this.ev.push({ type: 'clear' });
        } else { this.state = 'ended'; this.ev.push({ type: 'over' }); }
      }
    }
  }

  updateTank(t, dt) {
    t.px = t.x; t.py = t.y;
    if (t.spawnT > 0) {
      t.spawnT -= dt;
      if (t.spawnT <= 0) { t.spawnT = 0; if (t.team === 'p') t.shieldT = 3.5; }
      return;
    }
    t.recoil = Math.max(0, t.recoil - dt * 7);
    t.hitFlash -= dt; t.cool -= dt;
    if (t.shieldT > 0) t.shieldT = Math.max(0, t.shieldT - dt);
    const x0 = t.x, y0 = t.y;
    if (t.team === 'p' && !this.demo) this.updatePlayer(t, dt); else this.updateAI(t, dt);
    const moved = Math.abs(t.x - x0) + Math.abs(t.y - y0);
    t.moving = moved > 0.01;
    if (moved > 0) {
      t.tread += moved; t.markAcc += moved;
      if (t.markAcc >= 4) { t.markAcc = 0; this.decals.push({ t: 'track', x: t.x + 16, y: t.y + 16, dir: t.dir }); }
    }
  }

  updatePlayer(t, dt) {
    const p = t.ps, inp = p.input;
    if (this.state !== 'play' && this.state !== 'won') return;
    if (t.stunT > 0) { t.stunT -= dt; return; }
    const onIce = this.world.countIn(t.x, t.y, TS, TS, ICE) >= 6;
    const sp = t.speed * dt;
    if (inp.dir >= 0) {
      this.moveTank(t, inp.dir, sp, false);
      t.slide = onIce ? 30 : 0;
    } else if (t.slide > 0 && onIce) {
      const d = Math.min(t.slide, sp);
      const m = this.moveTank(t, t.dir, d, false);
      t.slide = m > 0 ? t.slide - d : 0;
    } else t.slide = 0;
    if (inp.fire) this.playerFire(t);
  }

  // --- movement ---------------------------------------------------------------
  blocked(t, nx, ny) {
    if (nx < 0 || ny < 0 || nx + TS > W || ny + TS > H) return true;
    if (this.world.rectHas(nx, ny, TS, TS, M_TANK)) return true;
    if (rectOv(nx, ny, TS, TS, BASE)) return true;
    for (const o of this.tanks) {
      if (o === t || !o.alive) continue;
      if (rectOv(nx, ny, TS, TS, o) && !overlap(t, o)) return true;
    }
    return false;
  }

  // Moves along `dir`, easing sideways onto the 16 px lane grid. With `grid`
  // set, stops exactly on the next lane crossing so the AI can decide there.
  moveTank(t, dir, dist, grid) {
    t.dir = dir;
    const lat = dir % 2 === 0 ? 'x' : 'y';
    const target = Math.round(t[lat] / CELL) * CELL;
    const off = target - t[lat];
    if (Math.abs(off) > 1e-4) {
      const step = Math.sign(off) * Math.min(Math.abs(off), dist);
      const nx = lat === 'x' ? t.x + step : t.x, ny = lat === 'y' ? t.y + step : t.y;
      if (!this.blocked(t, nx, ny)) { t.x = nx; t.y = ny; }
      if (Math.abs(target - t[lat]) < 1e-3) t[lat] = target;
    }
    let remain = dist;
    if (grid) {
      const pos = dir % 2 === 0 ? t.y : t.x, fwd = dir === 1 || dir === 2;
      const next = fwd ? Math.floor(pos / CELL + 1e-6) * CELL + CELL : Math.ceil(pos / CELL - 1e-6) * CELL - CELL;
      remain = Math.min(remain, Math.abs(next - pos));
    }
    let moved = 0;
    const dx = DX[dir], dy = DY[dir];
    while (remain > 1e-6) {
      const s = Math.min(1, remain);
      if (this.blocked(t, t.x + dx * s, t.y + dy * s)) {
        let lo = 0, hi = s;
        for (let k = 0; k < 6; k++) { const m = (lo + hi) / 2; if (this.blocked(t, t.x + dx * m, t.y + dy * m)) hi = m; else lo = m; }
        t.x += dx * lo; t.y += dy * lo; moved += lo;
        break;
      }
      t.x += dx * s; t.y += dy * s; remain -= s; moved += s;
    }
    const rx = Math.round(t.x), ry = Math.round(t.y);
    if (Math.abs(t.x - rx) < 1e-3) t.x = rx;
    if (Math.abs(t.y - ry) < 1e-3) t.y = ry;
    if (grid && moved > 0 && t.x % CELL === 0 && t.y % CELL === 0) t.atNode = true;
    return moved;
  }

  // What lies directly ahead: BRICK, STEEL, WATER, -1 for the arena edge, 0 if clear.
  frontSolid(t, d = t.dir) {
    let x, y, w, h;
    if (d === 0) { x = t.x; y = t.y - 2; w = TS; h = 2; }
    else if (d === 2) { x = t.x; y = t.y + TS; w = TS; h = 2; }
    else if (d === 1) { x = t.x + TS; y = t.y; w = 2; h = TS; }
    else { x = t.x - 2; y = t.y; w = 2; h = TS; }
    if (x < 0 || y < 0 || x + w > W || y + h > H) return -1;
    const wd = this.world;
    if (wd.rectHas(x, y, w, h, 1 << STEEL)) return STEEL;
    if (wd.rectHas(x, y, w, h, 1 << WATER)) return WATER;
    if (wd.rectHas(x, y, w, h, 1 << BRICK)) return BRICK;
    return 0;
  }

  // --- AI ---------------------------------------------------------------------
  pickMode(t) {
    if (t.team === 'p') { t.ai.mode = 'hunt'; t.ai.modeT = 999; return; }
    const w = Object.assign({}, KINDS[t.kind].modes);
    if (!this.players.length) w.hunt = 0;
    if (this.demo) w.base *= 0.3;
    if (this.time < 35) w.base *= 0.35; // the opening waves probe before they push
    w.base *= Math.min(1, 0.45 + this.stage * 0.11); // early stages are gentler
    w.wander *= 1.4 - this.diff.smart;
    t.ai.mode = wpick(w);
    t.ai.modeT = rand(7, 14);
  }

  nearest(t, team) {
    let best = null, bd = Infinity;
    for (const o of this.tanks) {
      if (o.team !== team || !o.alive || o.spawnT > 0) continue;
      const d = Math.abs(o.x - t.x) + Math.abs(o.y - t.y);
      if (d < bd) { bd = d; best = o; }
    }
    return best;
  }
  getField(key, goals) {
    const f = this.fields[key];
    if (f && (f.ver === this.world.ver || this.time - f.time < 0.5)) return f.dist;
    if (++this.fieldCount > 60) { this.fields = {}; this.fieldCount = 0; }
    const dist = this.world.field(goals);
    this.fields[key] = { dist, ver: this.world.ver, time: this.time };
    return dist;
  }
  aiField(t) {
    const team = t.team === 'e' ? 'p' : 'e';
    if (t.team === 'e' && t.ai.mode === 'base') return this.getField('base', BASE_GOALS);
    if (t.ai.mode === 'hunt') {
      const tgt = this.nearest(t, team);
      if (!tgt) return t.team === 'e' ? this.getField('base', BASE_GOALS) : null;
      const n = clamp(Math.round(tgt.y / CELL), 0, NH - 1) * NW + clamp(Math.round(tgt.x / CELL), 0, NW - 1);
      return this.getField('n' + n, [n]);
    }
    return null;
  }

  updateAI(t, dt) {
    const ai = t.ai;
    t.frozen = t.team === 'e' && this.freezeT > 0;
    if (t.frozen) return;
    if (t.stunT > 0) { t.stunT -= dt; return; }
    ai.modeT -= dt;
    if (ai.modeT <= 0) this.pickMode(t);
    const dist = t.speed * dt;
    const moved = this.moveTank(t, t.dir, dist, true);
    if (t.atNode) {
      t.atNode = false; ai.blockT = 0;
      this.aiDecide(t, false);
    } else if (moved < dist * 0.3) {
      ai.blockT += dt;
      const front = this.frontSolid(t);
      if (front !== BRICK && ai.blockT > 0.35) { this.aiDecide(t, true); ai.blockT = 0; }
      else if (ai.blockT > 3) { this.aiDecide(t, true); ai.blockT = 0; }
    } else ai.blockT = 0;
    this.aiFire(t, dt);
  }

  aiDecide(t, blocked) {
    const smart = this.diff.smart * KINDS[t.kind].smart * (t.team === 'e' ? Math.min(1, 0.7 + this.stage * 0.06) : 1);
    const nx = Math.round(t.x / CELL), ny = Math.round(t.y / CELL);
    const ad = this.alignedTarget(t);
    if (ad >= 0 && Math.random() < smart * 0.85) { t.dir = ad; return; }
    if (t.ai.mode !== 'wander' && Math.random() < 0.3 + smart * 0.6) {
      const field = this.aiField(t);
      if (field) {
        let best = Infinity, opts = [];
        for (let d = 0; d < 4; d++) {
          if (blocked && d === t.dir) continue;
          const mx = nx + DX[d], my = ny + DY[d];
          if (mx < 0 || my < 0 || mx >= NW || my >= NH) continue;
          const v = field[my * NW + mx];
          if (v < best - 1e-4) { best = v; opts = [d]; } else if (Math.abs(v - best) < 1e-4) opts.push(d);
        }
        if (opts.length && best < Infinity) { t.dir = pick(opts); return; }
      }
    }
    const ws = [1, 1, 1, 1];
    if (t.team === 'e') ws[2] = 1.4;
    ws[(t.dir + 2) % 4] *= 0.35;
    ws[t.dir] = blocked ? 0 : 3.2;
    for (let d = 0; d < 4; d++) {
      if (d === t.dir) continue;
      const f = this.frontSolid(t, d);
      if (f === -1 || f === STEEL || f === WATER) ws[d] *= 0.12;
    }
    t.dir = +wpick({ 0: ws[0], 1: ws[1], 2: ws[2], 3: ws[3] });
  }

  // A target lined up with this tank and close enough to engage: its direction or -1.
  alignedTarget(t) {
    const cx = t.x + 16, cy = t.y + 16, team = t.team === 'e' ? 'p' : 'e';
    for (const o of this.tanks) {
      if (o.team !== team || !o.alive || o.spawnT > 0) continue;
      const ox = o.x + 16, oy = o.y + 16;
      let d = -1, dist = 0;
      if (Math.abs(ox - cx) < 10) { d = oy < cy ? 0 : 2; dist = Math.abs(oy - cy); }
      else if (Math.abs(oy - cy) < 10) { d = ox < cx ? 3 : 1; dist = Math.abs(ox - cx); }
      if (d < 0 || dist > 260) continue;
      if (this.lineClear(cx, cy, d, dist, 2)) return d;
    }
    return -1;
  }
  lineClear(cx, cy, d, dist, maxBrick) {
    let b = 0;
    for (let s = 12; s < dist - 12; s += 4) {
      const v = this.world.at(Math.floor((cx + DX[d] * s) / SUB), Math.floor((cy + DY[d] * s) / SUB));
      if (v === STEEL) return false;
      if (v === BRICK && ++b > maxBrick * 2) return false;
    }
    return true;
  }
  // Is something worth shooting straight ahead? 2 = the beacon, 1 = a tank, 0 = nothing.
  losTarget(t) {
    const cx = t.x + 16, cy = t.y + 16, d = t.dir, team = t.team === 'e' ? 'p' : 'e';
    let bricks = 0;
    for (let s = 12; s < 640; s += 4) {
      const x = cx + DX[d] * s, y = cy + DY[d] * s;
      if (x < 0 || y < 0 || x >= W || y >= H) return 0;
      const v = this.world.g[Math.floor(y / SUB) * SC + Math.floor(x / SUB)];
      if (v === STEEL) return 0;
      if (v === BRICK) bricks++;
      if (t.team === 'e' && this._baseAlive && bricks <= 6 && s < 170 && x >= BASE.x && x < BASE.x + BASE.w && y >= BASE.y && y < BASE.y + BASE.h) return 2;
      if (bricks <= 4) {
        for (const o of this.tanks) {
          if (o.team === team && o.alive && o.spawnT <= 0 && x >= o.x && x < o.x + TS && y >= o.y && y < o.y + TS) return 1;
        }
      }
    }
    return 0;
  }
  aiFire(t, dt) {
    if (t.cool > 0 || this.countBullets(t) >= 1) return;
    if (this.state === 'cleared' || this.state === 'ended') return;
    let p = this.diff.fire * 0.55 * dt;
    const los = this.losTarget(t);
    if (los === 2) p = (t.ai.mode === 'base' ? 1.3 : 0.45) * dt * this.diff.fire;
    else if (los === 1) p = 4 * dt * this.diff.fire;
    if (t.ai.blockT > 0.12 && this.frontSolid(t) === BRICK) p = 1;
    if (t.team === 'p') p = Math.min(1, p * 1.6 + (los ? 0.2 : 0));
    if (Math.random() < p) this.fire(t);
  }

  // --- shooting ---------------------------------------------------------------
  countBullets(t) { let n = 0; for (const b of this.bullets) if (b.owner === t && !b.dead) n++; return n; }
  playerFire(t) {
    if (t.cool > 0) return;
    if (this.countBullets(t) >= PLAYER_LV[t.ps.lvl].max) return;
    this.fire(t);
  }
  fire(t) {
    const lv = t.ps ? PLAYER_LV[t.ps.lvl] : null;
    const speed = lv ? lv.bs : KINDS[t.kind].bs * this.diff.bullet;
    const cx = t.x + 16 + DX[t.dir] * 13, cy = t.y + 16 + DY[t.dir] * 13;
    const b = { x: cx, y: cy, px: cx, py: cy, rx: cx, ry: cy, dir: t.dir, speed, team: t.team, owner: t, power: !!(lv && lv.power), dead: false };
    t.recoil = 1;
    t.cool = lv ? 0.12 : KINDS[t.kind].cool * rand(0.85, 1.25) / Math.max(0.6, this.diff.fire);
    const mx = t.x + 16 + DX[t.dir] * 20, my = t.y + 16 + DY[t.dir] * 20;
    this.fx.add(P_FLASH, mx, my, 0, 0, 0.07, 9, '#fff');
    this.fx.add(P_SMOKE, mx, my, DX[t.dir] * 20 + rand(-6, 6), DY[t.dir] * 20 + rand(-6, 6), 0.45, 2.5, 'rgba(200,190,170,1)');
    this.sfx(t.team === 'p' ? 'shoot' : 'eshoot', t.team === 'p' ? 1 : 0.8);
    if (this.bulletHit(b)) b.dead = true; else this.bullets.push(b);
  }
  updateBullets(dt) {
    for (const b of this.bullets) {
      if (b.dead) continue;
      b.px = b.x; b.py = b.y;
      const total = b.speed * dt, steps = Math.ceil(total / 3), s = total / steps;
      for (let i = 0; i < steps; i++) {
        b.x += DX[b.dir] * s; b.y += DY[b.dir] * s;
        if (this.bulletHit(b)) { b.dead = true; break; }
      }
    }
    this.bullets = this.bullets.filter((b) => !b.dead);
  }

  // Resolves a shell's contact this instant. Returns true when the shell is spent.
  bulletHit(b) {
    const r = 3, bx = b.x - r, by = b.y - r, bw = r * 2;
    if (b.x < 0 || b.y < 0 || b.x > W || b.y > H) {
      this.fx.burst(clamp(b.x, 1, W - 1), clamp(b.y, 1, H - 1), b.dir, 5, '#ffd9a0', 90);
      if (b.team === 'p') this.sfx('wall', 0.8);
      return true;
    }
    if (this.world.rectHas(bx, by, bw, bw, M_SHOT)) { this.impact(b); return true; }
    if (this._baseAlive && rectOv(bx, by, bw, bw, BASE)) {
      if (b.team === 'e' && !this.demo) this.destroyBase();
      else { this.fx.burst(b.x, b.y, b.dir, 6, '#ffe0b0', 100); this.sfx('steel', 0.5); }
      return true;
    }
    for (const t of this.tanks) {
      if (!t.alive || t.spawnT > 0 || t === b.owner || !rectOv(bx, by, bw, bw, t)) continue;
      if (t.team === b.team) {
        if (t.team === 'e') continue;
        t.stunT = 1.6; this.sfx('stun'); this.fx.sparks(b.x, b.y, 8, '#9fe8ff', 120);
        return true;
      }
      this.hitTank(t, b);
      return true;
    }
    for (const o of this.bullets) {
      if (o === b || o.dead || o.team === b.team) continue;
      if (Math.abs(o.x - b.x) < 6 && Math.abs(o.y - b.y) < 6) {
        o.dead = true;
        this.fx.sparks(b.x, b.y, 8, '#fff0c0', 120);
        this.fx.add(P_FLASH, b.x, b.y, 0, 0, 0.08, 8, '#fff');
        return true;
      }
    }
    return false;
  }

  // Shell meets terrain: chew a tank-wide strip out of brick (and steel with heavy rounds).
  impact(b) {
    const wd = this.world, d = b.dir, r = 3, vert = d % 2 === 0;
    const sx0 = Math.floor((b.x - r) / SUB), sx1 = Math.floor((b.x + r - 0.001) / SUB);
    const sy0 = Math.floor((b.y - r) / SUB), sy1 = Math.floor((b.y + r - 0.001) / SUB);
    let line = null;
    const solid = (sx, sy) => { const v = wd.at(sx, sy); return v === BRICK || v === STEEL; };
    if (vert) {
      for (let k = 0; k <= sy1 - sy0 && line === null; k++) {
        const sy = d === 0 ? sy1 - k : sy0 + k;
        for (let sx = sx0; sx <= sx1; sx++) if (solid(sx, sy)) { line = sy; break; }
      }
    } else {
      for (let k = 0; k <= sx1 - sx0 && line === null; k++) {
        const sx = d === 3 ? sx1 - k : sx0 + k;
        for (let sy = sy0; sy <= sy1; sy++) if (solid(sx, sy)) { line = sx; break; }
      }
    }
    if (line === null) return;
    const depth = b.power ? 2 : 1;
    const c0 = Math.round(((vert ? b.x : b.y) - 16) / SUB);
    const step = vert ? DY[d] : DX[d];
    const mine = b.team === 'p';
    let broke = 0, steelHit = false, steelBroke = false;
    const B = wd.theme.brick;
    for (let k = 0; k < depth; k++) {
      const ln = line + step * k;
      for (let c = c0; c < c0 + 4; c++) {
        const sx = vert ? c : ln, sy = vert ? ln : c, v = wd.at(sx, sy);
        if (v === BRICK) {
          wd.set(sx, sy, EMPTY); broke++;
          const px = sx * SUB + 4, py = sy * SUB + 4;
          for (let i = 0; i < 2; i++) {
            const a = Math.atan2(-DY[d], -DX[d]) + rand(-1.1, 1.1), sp = rand(30, 110);
            this.fx.add(P_DEBRIS, px, py, Math.cos(a) * sp, Math.sin(a) * sp, rand(0.35, 0.7), rand(1.5, 2.6), pick(B.tones), rand(-14, 14));
          }
          if (Math.random() < 0.5) this.fx.add(P_SMOKE, px, py, rand(-10, 10), rand(-10, 10), rand(0.5, 0.9), rand(2.5, 4), 'rgba(150,120,95,1)');
          this.decals.push({ t: 'rubble', x: sx * SUB, y: sy * SUB, c: B.lo });
        } else if (v === STEEL) {
          if (b.power) { wd.set(sx, sy, EMPTY); steelBroke = true; broke++; this.fx.sparks(sx * SUB + 4, sy * SUB + 4, 3, '#e6f0ff', 160); }
          else steelHit = true;
        }
      }
    }
    if (broke) {
      this.sfx('brick', mine ? 1 : 0.45);
      if (steelBroke) this.sfx('steel', 0.8);
      this.fx.burst(b.x, b.y, d, 4, '#ffcf8a', 90);
    } else if (steelHit) {
      this.fx.burst(b.x, b.y, d, 9, '#f4f8ff', 160);
      this.fx.add(P_FLASH, b.x, b.y, 0, 0, 0.06, 7, '#fff');
      this.sfx('steel', mine ? 0.9 : 0.35);
    }
  }

  hitTank(t, b) {
    if (t.team === 'p') {
      if (t.shieldT > 0) { this.fx.sparks(b.x, b.y, 10, '#bff4ff', 140); this.sfx('deflect'); return; }
      this.killTank(t, b.owner);
      return;
    }
    if (t.carrier) { t.carrier = false; this.spawnPU(); }
    t.hp--;
    if (t.hp > 0) {
      t.hitFlash = 0.1;
      this.fx.sparks(b.x, b.y, 12, '#ffe7b0', 160);
      this.sfx('armor', b.team === 'p' ? 1 : 0.5);
      return;
    }
    this.killTank(t, b.owner);
  }

  killTank(t, killer) {
    if (!t.alive) return;
    t.alive = false;
    const cx = t.x + 16, cy = t.y + 16, s = t.kind === 'juggernaut' ? 1.3 : 1;
    const pal = t.kind === 'player' ? PAL['p' + t.pi] : t.kind === 'juggernaut' ? PAL.jug[4] : PAL[t.kind];
    this.fx.explosion(cx, cy, s, pal.lo);
    this.decals.push({ t: 'scorch', x: cx, y: cy, r: 19 * s });
    this.shake = Math.max(this.shake, t.team === 'p' ? 9 : 6);
    if (t.team === 'e') {
      this.killed++;
      const ps = killer && killer.ps;
      if (ps && !this.demo) {
        ps.kills[t.kind]++;
        this.addScore(ps, KINDS[t.kind].pts, cx, cy - 4);
      }
      this.sfx('boom');
    } else {
      const ps = t.ps;
      ps.tank = null; ps.lvl = 0;
      this.sfx('pboom');
      if (this.demo) { ps.respawnT = 2; return; }
      ps.lives--; ps.deaths++;
      if (ps.lives > 0) ps.respawnT = 1.6; else ps.out = true;
    }
  }

  addScore(ps, pts, x, y) {
    ps.score += pts;
    if (x != null) this.text('+' + pts, x, y, ps.i ? '#9af2e4' : '#ffe486');
    while (ps.score >= ps.nextLife) {
      ps.nextLife += EXTRA_LIFE; ps.lives++;
      this.sfx('life');
      if (ps.tank) this.text(tr('life'), ps.tank.x + 16, ps.tank.y - 4, '#ffffff', 9, 1.6);
    }
  }

  // --- supply crates ------------------------------------------------------------
  spawnPU() {
    const w = Object.assign({}, PU_WEIGHTS);
    if (this.demo) w.life = 0;
    if (this.fortT > 0) w.fortify *= 0.3;
    const type = wpick(w);
    for (let tries = 0; tries < 80; tries++) {
      const x = randi(0, NW - 1) * CELL, y = randi(1, NH - 3) * CELL;
      if (rectOv(x, y, TS, TS, { x: BASE.x - 24, y: BASE.y - 24, w: 80, h: 56 })) continue;
      const bad = this.world.countIn(x, y, TS, TS, STEEL) + this.world.countIn(x, y, TS, TS, WATER);
      if (bad > 4) continue;
      this.pu = { type, x, y, t: 16 };
      this.sfx('puSpawn');
      return;
    }
  }
  collect(t, pu) {
    const ps = t.ps, cx = pu.x + 16, cy = pu.y + 16;
    if (!this.demo) this.addScore(ps, PTS_PICKUP);
    this.text(tr('pu_' + pu.type), cx, cy - 8, '#fff1b3', 9, 1.5);
    this.fx.add(P_RING, cx, cy, 0, 0, 0.45, 34, 'rgba(255,240,180,1)');
    this.fx.sparks(cx, cy, 16, '#fff3b0', 130);
    switch (pu.type) {
      case 'shield': t.shieldT = 12; this.sfx('pickup'); break;
      case 'upgrade': ps.lvl = Math.min(3, ps.lvl + 1); this.sfx('pickup'); break;
      case 'freeze': this.freezeT = 10; this.sfx('freeze'); break;
      case 'fortify': this.fortT = 20; this.setFort(STEEL); this.sfx('fortify'); break;
      case 'nuke':
        this.sfx('nuke');
        for (const e of this.tanks) if (e.team === 'e' && e.alive && e.spawnT <= 0) this.killTank(e, t);
        this.shake = 16;
        break;
      case 'life': ps.lives++; this.sfx('life'); break;
    }
    this.ev.push({ type: 'pickup', pu: pu.type, player: ps.i });
  }
  setFort(type) {
    this.fortState = type;
    for (const [cx, cy] of FORT) for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) {
      const sx = cx * 2 + i, sy = cy * 2 + j;
      if (this.tanks.some((t) => t.alive && rectOv(sx * SUB, sy * SUB, SUB, SUB, t))) continue;
      this.world.set(sx, sy, type);
    }
  }
  updateFort(dt) {
    if (this.fortT <= 0) return;
    this.fortT -= dt;
    if (this.fortT <= 0) { this.fortT = 0; this.setFort(BRICK); return; }
    if (this.fortT < 3) {
      const want = (Math.floor(this.fortT * 5) & 1) ? BRICK : STEEL;
      if (want !== this.fortState) this.setFort(want);
    }
  }
  destroyBase() {
    if (!this._baseAlive) return;
    this._baseAlive = false;
    const cx = BASE.x + 16, cy = BASE.y + 16;
    this.fx.explosion(cx, cy, 2.2, '#4a5058');
    this.decals.push({ t: 'scorch', x: cx, y: cy, r: 44 });
    this.shake = 20;
    this.sfx('bigboom');
    if (this.state === 'play' || this.state === 'won') {
      this.state = 'lost'; this.lostReason = 'base'; this.endT = 3; this.ev.push({ type: 'lost' });
    }
  }

  // Remaining enemies, waiting + on the field.
  enemiesLeft() { let n = this.queue.length; for (const t of this.tanks) if (t.team === 'e') n++; return n; }
}
