/* 坚果要塞:游戏规则。不碰 DOM,整个局面是可 JSON 序列化的普通对象。 */
(function (root) {
  'use strict';
  const NK = root.NK;
  const { UNITS, ENEMIES, RECIPES, DIFF, COLS, ROWS, CELL_W, FIELD_X, FIELD_R, cellX, rowY } = NK;

  function rand(G) {
    let t = (G.rng = (G.rng + 0x6D2B79F5) | 0);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  const pick = (G, arr) => arr[Math.floor(rand(G) * arr.length)];
  const emit = (G, type, data) => G.events.push(Object.assign({ type }, data));

  const starHp = star => 1 + 0.6 * (star - 1);
  const starDmg = star => 1 + 0.45 * (star - 1);
  NK.maxHp = (type, star) => Math.round(UNITS[type].hp * starHp(star));

  const unitAt = (G, col, row) => G.units.find(u => u.col === col && u.row === row) || null;
  NK.unitAt = unitAt;

  NK.createGame = function (difficulty, seed) {
    const D = DIFF[difficulty];
    const G = {
      v: 1, difficulty, rng: seed | 0, t: 0, nextId: 1,
      units: [], enemies: [], shots: [], lobs: [], events: [],
      belt: [], beltTimer: D.beltEvery, lastShooter: 0, boxes: 0,
      bells: [true, true, true, true, true],
      wave: 0, waveTimer: D.firstWave, queue: [],
      vip: 0, kills: 0, fusions: 0, status: 'playing',
    };
    for (const type of ['hazel', 'hazel', 'walnut', 'hazel', 'box']) addCard(G, type);
    return G;
  };

  function addCard(G, type) {
    if (G.belt.length >= NK.BELT_MAX) return false;
    G.belt.push({ id: G.nextId++, type });
    return true;
  }

  function drawCard(G) {
    const table = NK.BASE.map(k => [k, UNITS[k].weight]);
    table.push(['box', 17]);
    let total = 0;
    for (const [, w] of table) total += w;
    let type;
    for (let tries = 0; tries < 4; tries++) {
      let r = rand(G) * total;
      for (const [k, w] of table) { r -= w; if (r <= 0) { type = k; break; } }
      const n = G.belt.length;
      if (!(n >= 2 && G.belt[n - 1].type === type && G.belt[n - 2].type === type)) break;
    }
    // 保底:连续四张都不是射手,就补一张射手。
    if (type !== 'box' && UNITS[type].shooter) G.lastShooter = 0;
    else if (++G.lastShooter >= 4) { type = pick(G, ['hazel', 'hazel', 'peanut', 'almond']); G.lastShooter = 0; }
    return type;
  }

  /* ---------- 放置 / 杂交 / 升星 ---------- */

  NK.check = function (G, type, col, row) {
    if (col < 0 || col >= COLS || row < 0 || row >= ROWS) return null;
    const u = unitAt(G, col, row);
    if (!u) return { kind: type === 'box' ? 'box' : 'place', result: type };
    if (type === 'box' || UNITS[u.type].bomb) return null;
    const hybrid = RECIPES[NK.pairKey(u.type, type)];
    if (hybrid) return { kind: 'fuse', result: hybrid, unit: u };
    const parts = UNITS[u.type].parts;
    if ((u.type === type || (parts && parts.includes(type))) && u.star < NK.STAR_MAX) {
      return { kind: 'star', result: u.type, unit: u };
    }
    return null;
  };

  function makeUnit(G, type, col, row, star) {
    const def = UNITS[type];
    const u = {
      id: G.nextId++, type, col, row, star: star || 1, hp: 0, maxHp: 0,
      cd: 0.4, burst: 0, burstT: 0, shots: 0, stun: 0, invul: 0, age: 0, hit: 0, recoil: 0,
      fuse: def.bomb ? def.bomb.delay : 0,
    };
    u.hp = u.maxHp = NK.maxHp(type, u.star);
    G.units.push(u);
    return u;
  }

  NK.place = function (G, cardId, col, row) {
    if (G.status !== 'playing') return false;
    const i = G.belt.findIndex(c => c.id === cardId);
    if (i < 0) return false;
    const type = G.belt[i].type;
    const res = NK.check(G, type, col, row);
    if (!res) return false;
    G.belt.splice(i, 1);
    const x = cellX(col), y = rowY(row);
    if (res.kind === 'box') openBox(G, col, row);
    else if (res.kind === 'place') { makeUnit(G, type, col, row); emit(G, 'place', { x, y }); }
    else if (res.kind === 'fuse') {
      const u = res.unit;
      u.type = res.result; u.hp = u.maxHp = NK.maxHp(u.type, u.star);
      u.cd = 0.3; u.burst = 0; u.stun = 0; u.age = 0;
      G.fusions++;
      emit(G, 'fuse', { x, y, unit: u.type });
    } else {
      const u = res.unit;
      u.star++; u.hp = u.maxHp = NK.maxHp(u.type, u.star); u.stun = 0; u.age = 0;
      emit(G, 'star', { x, y, star: u.star });
    }
    return true;
  };

  function openBox(G, col, row) {
    const D = DIFF[G.difficulty];
    const x = cellX(col), y = rowY(row);
    G.boxes++;
    const lucky = G.boxes % 5 === 0; // 每第五个礼盒必出好东西
    let r = rand(G);
    if (lucky) r = D.trap + 0.15 + rand(G) * 0.32;
    emit(G, 'box', { x, y });
    if ((r -= D.trap) < 0) {
      const late = G.wave > D.waves * 0.5;
      const foe = pick(G, late ? ['vole', 'hopper', 'mantis'] : ['vole', 'vole', 'hopper']);
      spawn(G, foe, row, x + 20);
      emit(G, 'label', { x, y, text: '糟糕,是捣蛋鬼!', color: '#ff8a7a' });
    } else if ((r -= 0.09) < 0) {
      G.vip = Math.min(NK.VIP_MAX, G.vip + 40);
      emit(G, 'label', { x, y, text: '至尊能量 +40', color: '#ffe27a' });
    } else if ((r -= 0.06) < 0) {
      for (const u of G.units) u.hp = u.maxHp;
      emit(G, 'heal', {});
      emit(G, 'label', { x, y, text: '全体修复!', color: '#9dffb0' });
    } else if ((r -= 0.07) < 0) {
      const type = rand(G) < 0.25 ? 'king' : pick(G, ['hazel', 'peanut', 'coconut', 'almond', 'burr']);
      makeUnit(G, type, col, row, type === 'king' ? 1 : 3);
      emit(G, 'jackpot', { x, y });
      emit(G, 'label', { x, y, text: '金色传说!' + UNITS[type].name, color: '#ffd24a' });
    } else if ((r -= 0.26) < 0) {
      const type = pick(G, NK.HYBRIDS.filter(k => k !== 'king'));
      makeUnit(G, type, col, row);
      emit(G, 'label', { x, y, text: UNITS[type].name + '!', color: '#c9b6ff' });
    } else {
      const type = pick(G, ['hazel', 'hazel', 'walnut', 'peanut', 'almond', 'coconut', 'burr']);
      makeUnit(G, type, col, row);
      emit(G, 'label', { x, y, text: UNITS[type].name, color: '#fff' });
    }
  }

  NK.shovel = function (G, col, row) {
    const u = unitAt(G, col, row);
    if (!u || G.status !== 'playing' || UNITS[u.type].bomb) return false;
    removeUnit(G, u);
    emit(G, 'shovel', { x: cellX(col), y: rowY(row) });
    return true;
  };

  function removeUnit(G, u) {
    const i = G.units.indexOf(u);
    if (i >= 0) G.units.splice(i, 1);
  }

  /* ---------- 技能与点击 ---------- */

  NK.canUseSkill = (G, id) =>
    G.status === 'playing' && G.vip >= NK.VIP_MAX && !(id === 'rain' && G.belt.length > NK.BELT_MAX - 3);

  NK.useSkill = function (G, id) {
    if (!NK.canUseSkill(G, id)) return false;
    G.vip = 0;
    if (id === 'gold') {
      for (const u of G.units) { u.hp = u.maxHp; u.invul = 8; u.stun = 0; }
    } else if (id === 'rain') {
      addCard(G, 'box'); addCard(G, 'box'); addCard(G, pick(G, ['hazel', 'walnut', 'peanut', 'pine']));
    } else if (id === 'quake') {
      for (const e of G.enemies.slice()) {
        if (e.dig || e.x > FIELD_R + 40) continue;
        e.stun = ENEMIES[e.type].boss ? 1.5 : 4;
        hurtEnemy(G, e, 260, 'boom');
      }
    }
    emit(G, 'skill', { id });
    return true;
  };

  /* 点击驱赶乌鸦。 */
  NK.tap = function (G, x, y) {
    if (G.status !== 'playing') return false;
    for (const e of G.enemies) {
      if (e.type === 'crow' && !e.dead && Math.abs(e.x - x) < 60 && Math.abs(rowY(e.row) - 30 - y) < 65) {
        hurtEnemy(G, e, 100, 'tap');
        emit(G, 'tap', { x, y });
        return true;
      }
    }
    return false;
  };

  /* ---------- 敌人生成 ---------- */

  function spawn(G, type, row, x) {
    const D = DIFF[G.difficulty], def = ENEMIES[type];
    const late = 1 + D.ramp * Math.pow(G.wave / D.waves, 2);
    const hp = Math.round(def.hp * D.hp * (def.boss ? D.bossHp : late));
    const e = {
      id: G.nextId++, type, row, x, hp, maxHp: hp, anim: rand(G) * 9, flash: 0, slow: 0, burn: 0, stun: 0,
      biteT: 0.5, eating: false, dead: false,
    };
    if (def.jumper) { e.jumped = false; e.jump = 0; e.jumpV = 0; }
    if (def.charger) e.charging = true;
    if (def.digger && x > FIELD_R) e.dig = true;
    if (def.healer) e.healT = 3;
    if (def.thief) { e.mode = 'seek'; e.target = 0; e.grabT = 0; e.alt = 0; }
    if (def.boss) { e.summonT = 8; e.stompT = 12; e.switchT = 10; e.rage = false; }
    G.enemies.push(e);
    return e;
  }
  NK.spawn = spawn;

  function startWave(G) {
    const D = DIFF[G.difficulty];
    const w = ++G.wave;
    const isFlag = D.flags.includes(w), isLast = w === D.waves;
    const prog = w / D.waves;
    let budget = 0.6 + w * D.budget + (isFlag ? D.flagBonus : 0);
    if (w <= 2) budget = 1;
    const pool = Object.keys(ENEMIES).filter(k => !ENEMIES[k].boss && ENEMIES[k].from <= prog);
    const used = [0, 0, 0, 0, 0];
    let delay = 0;
    const laneFor = () => {
      const a = Math.floor(rand(G) * ROWS), b = Math.floor(rand(G) * ROWS);
      const row = used[a] <= used[b] ? a : b;
      used[row]++;
      return row;
    };
    const add = (type, row, d) => G.queue.push({ type, row, delay: d });
    let guard = 0;
    while (budget >= 0.9 && guard++ < 60) {
      const ok = pool.filter(k => ENEMIES[k].cost * (ENEMIES[k].pack || 1) <= budget + 0.5);
      if (!ok.length) break;
      let total = 0;
      for (const k of ok) total += ENEMIES[k].w;
      let r = rand(G) * total, type = ok[0];
      for (const k of ok) { r -= ENEMIES[k].w; if (r <= 0) { type = k; break; } }
      const def = ENEMIES[type], row = laneFor();
      for (let i = 0; i < (def.pack || 1); i++) add(type, row, delay + i * 0.6);
      budget -= def.cost * (def.pack || 1);
      delay += 0.5 + rand(G) * (isFlag ? 0.7 : 1.6);
    }
    if (isLast) add('boss', 2, 4);
    G.waveTimer = D.waveGap + (isFlag ? 8 : 0);
    if (isLast) emit(G, 'banner', { text: '机关虫王降临!', big: true, boss: true });
    else if (isFlag) emit(G, 'banner', { text: '一大波虫鼠正在逼近!', big: true });
    else if (w === 1) emit(G, 'banner', { text: '它们来了!' });
  }

  /* ---------- 伤害 ---------- */

  function hurtEnemy(G, e, dmg, kind) {
    if (e.dead) return;
    const def = ENEMIES[e.type];
    if (def.armor && kind !== 'boom' && kind !== 'fire') dmg *= 1 - def.armor;
    e.hp -= dmg;
    e.flash = 0.1;
    if (kind === 'ice') { e.slow = def.boss ? 1.2 : 2.6; e.burn = 0; }
    if (kind === 'fire') { e.burn = 2.5; e.slow = 0; }
    if (e.hp <= 0) killEnemy(G, e);
  }

  function killEnemy(G, e) {
    if (e.dead) return;
    const D = DIFF[G.difficulty];
    e.dead = true;
    G.kills++;
    const def = ENEMIES[e.type];
    G.vip = Math.min(NK.VIP_MAX, G.vip + (def.cost || 10) * D.vipGain);
    emit(G, 'die', { x: e.x, y: rowY(e.row), foe: e.type });
  }

  function hurtUnit(G, u, dmg, attacker) {
    const def = UNITS[u.type];
    if (def.bomb) return;
    if (attacker) {
      if (def.thorns) hurtEnemy(G, attacker, def.thorns * starDmg(u.star), 'thorn');
      if (def.chill) { attacker.slow = 3; attacker.stun = Math.max(attacker.stun, 0.55); }
    }
    if (u.invul > 0) return;
    u.hp -= dmg;
    u.hit = 0.15;
    if (u.hp <= 0) {
      removeUnit(G, u);
      emit(G, 'broken', { x: cellX(u.col), y: rowY(u.row) });
      if (def.deathBoom) blast(G, u, def.deathBoom.dmg * starDmg(u.star), def.deathBoom.radius);
    }
  }

  function blast(G, u, dmg, radius) {
    const x = cellX(u.col);
    for (const e of G.enemies) {
      if (!e.dig && Math.abs(e.row - u.row) <= 1 && Math.abs(e.x - x) <= radius * CELL_W) hurtEnemy(G, e, dmg, 'boom');
    }
    emit(G, 'boom', { x, y: rowY(u.row), r: radius * CELL_W });
  }

  function explode(G, u) {
    const def = UNITS[u.type];
    removeUnit(G, u);
    if (def.bomb.lane) {
      for (const e of G.enemies) {
        const near = e.row === u.row || (ENEMIES[e.type].boss && Math.abs(e.row - u.row) <= 1);
        if (near && !e.dig && e.x < FIELD_R + 60) hurtEnemy(G, e, def.bomb.dmg * starDmg(u.star), 'fire');
      }
      emit(G, 'lanefire', { row: u.row });
    } else blast(G, u, def.bomb.dmg * starDmg(u.star), def.bomb.radius);
  }

  /* ---------- 守卫行动 ---------- */

  const covers = (e, row, spread) => Math.abs(e.row - row) <= spread + (ENEMIES[e.type].boss ? 1 : 0);
  const targetable = e => !e.dead && !e.dig && e.x < FIELD_R + 20;

  function fire(G, u) {
    const def = UNITS[u.type], a = def.atk;
    const x = cellX(u.col), y = rowY(u.row);
    const dmg = a.dmg * starDmg(u.star);
    u.recoil = 0.18;
    u.shots++;
    const kind = a.alt && u.shots % 2 ? a.alt : a.kind;
    if (a.type === 'shot') {
      const spread = def.threeLanes ? 1 : 0;
      for (let row = u.row - spread; row <= u.row + spread; row++) {
        if (row < 0 || row >= ROWS) continue;
        G.shots.push({ id: G.nextId++, x: x + 30, y: y - 14, row, dmg, kind, left: a.pierce || 1, hit: [] });
      }
      emit(G, 'shot', { kind });
    } else {
      let target = null;
      for (const e of G.enemies) {
        if (targetable(e) && covers(e, u.row, a.wide ? 1 : 0) && e.x > x - 45 && (!target || e.x < target.x)) target = e;
      }
      if (!target) return;
      const spd = target.eating || target.stun > 0 ? 0 : ENEMIES[target.type].speed;
      G.lobs.push({
        id: G.nextId++, sx: x, sy: y - 30, tx: Math.max(x, target.x - spd * 0.7), row: target.row,
        t: 0, dur: 0.85, dmg, splash: a.splash, wide: !!a.wide, kind,
      });
      emit(G, 'lob', {});
    }
  }

  function updateUnits(G, dt) {
    for (const u of G.units.slice()) {
      if (!G.units.includes(u)) continue;
      const def = UNITS[u.type];
      u.age += dt;
      if (u.hit > 0) u.hit -= dt;
      if (u.recoil > 0) u.recoil -= dt;
      if (u.invul > 0) u.invul -= dt;
      if (def.bomb) { u.fuse -= dt; if (u.fuse <= 0) explode(G, u); continue; }
      if (u.stun > 0) { u.stun -= dt; continue; }
      const x = cellX(u.col);
      if (def.aura) {
        for (const e of G.enemies) {
          if (!e.dead && !e.dig && Math.abs(e.row - u.row) <= 1 && Math.abs(e.x - x) < CELL_W * 1.35) {
            e.hp -= def.aura * starDmg(u.star) * dt;
            e.burn = Math.max(e.burn, 0.2);
            if (e.hp <= 0) killEnemy(G, e);
          }
        }
      }
      if (!def.atk) continue;
      u.cd -= dt;
      if (u.burst > 0) {
        u.burstT -= dt;
        if (u.burstT <= 0) { fire(G, u); u.burst--; u.burstT = 0.13; }
      }
      if (u.cd <= 0) {
        const spread = def.threeLanes || def.atk.wide ? 1 : 0;
        const has = G.enemies.some(e => targetable(e) && covers(e, u.row, spread) && e.x > x - 45);
        if (has) { u.cd = def.atk.cd * (0.94 + rand(G) * 0.12); u.burst = def.atk.burst || 1; u.burstT = 0; }
        else u.cd = 0;
      }
    }
  }

  function updateProjectiles(G, dt) {
    for (let i = G.shots.length - 1; i >= 0; i--) {
      const s = G.shots[i];
      s.x += 520 * dt;
      for (const e of G.enemies) {
        if (!targetable(e) || !covers(e, s.row, 0) || s.hit.includes(e.id)) continue;
        if (Math.abs(e.x - s.x) > (ENEMIES[e.type].boss ? 75 : 30)) continue;
        s.hit.push(e.id);
        hurtEnemy(G, e, s.dmg, s.kind);
        emit(G, 'hit', { x: s.x, y: s.y, kind: s.kind });
        if (--s.left <= 0) break;
      }
      if (s.left <= 0 || s.x > FIELD_R + 40) G.shots.splice(i, 1);
    }
    for (let i = G.lobs.length - 1; i >= 0; i--) {
      const l = G.lobs[i];
      l.t += dt;
      if (l.t < l.dur) continue;
      G.lobs.splice(i, 1);
      for (const e of G.enemies) {
        if (e.dig || e.dead || !covers(e, l.row, l.wide ? 1 : 0) || Math.abs(e.x - l.tx) > l.splash) continue;
        hurtEnemy(G, e, l.dmg, l.kind);
      }
      emit(G, l.kind === 'boom' ? 'boom' : 'smash', { x: l.tx, y: rowY(l.row), r: l.splash });
    }
  }

  /* ---------- 敌人行动 ---------- */

  function blockerFor(G, e) {
    const reach = ENEMIES[e.type].boss ? 100 : 52;
    let best = null;
    for (const u of G.units) {
      if (u.row !== e.row || UNITS[u.type].bomb) continue;
      const x = cellX(u.col);
      if (e.x <= x + reach && e.x >= x - 36 && (!best || u.col > best.col)) best = u;
    }
    return best;
  }

  function updateCrow(G, e, dt, spd) {
    if (e.mode === 'leave') {
      e.x -= spd * 0.6 * dt; e.alt += 160 * dt;
      if (e.alt > 420) {
        e.dead = true;
        if (e.loot) emit(G, 'label', { x: Math.max(e.x, 260), y: 170, text: '守卫被叼走了!', color: '#ff8a7a' });
      }
      return;
    }
    let u = G.units.find(v => v.id === e.target);
    if (!u) {
      if (e.mode === 'grab') e.mode = 'seek';
      const list = G.units.filter(v => !UNITS[v.type].bomb && cellX(v.col) < e.x);
      if (!list.length) { e.mode = 'leave'; return; }
      // 优先盯上更值钱的杂交单位。
      const fancy = list.filter(v => UNITS[v.type].parts);
      u = pick(G, fancy.length && rand(G) < 0.6 ? fancy : list);
      e.target = u.id; e.row = u.row; e.mode = 'seek';
    }
    const tx = cellX(u.col) + 8;
    if (e.mode === 'seek') {
      e.x -= spd * dt;
      if (e.x <= tx) { e.x = tx; e.mode = 'grab'; e.grabT = 5; emit(G, 'caw', {}); }
    } else {
      e.grabT -= dt;
      if (u.invul > 0) { e.mode = 'leave'; return; }
      if (e.grabT <= 0) { removeUnit(G, u); e.loot = u.type; e.mode = 'leave'; emit(G, 'caw', {}); }
    }
  }

  function updateBoss(G, e, dt) {
    e.summonT -= dt; e.stompT -= dt;
    if (!e.rage && e.hp < e.maxHp / 2) {
      e.rage = true; e.switchT = 2;
      emit(G, 'banner', { text: '虫王狂暴了!', boss: true });
    }
    if (e.summonT <= 0) {
      e.summonT = e.rage ? 7 : 10;
      for (let i = 0; i < 3; i++) spawn(G, 'ant', Math.floor(rand(G) * ROWS), FIELD_R + 30 + i * 25);
      emit(G, 'label', { x: e.x - 40, y: rowY(e.row) - 60, text: '虫王召唤!', color: '#ffb36b' });
    }
    if (e.stompT <= 0 && e.x < FIELD_R) {
      e.stompT = e.rage ? 10 : 13;
      for (const u of G.units.slice()) {
        const dx = e.x - cellX(u.col);
        if (Math.abs(u.row - e.row) <= 1 && dx > -60 && dx < CELL_W * 2.6 && u.invul <= 0) {
          u.stun = 3;
          hurtUnit(G, u, 140);
        }
      }
      emit(G, 'stomp', { x: e.x - 90, y: rowY(e.row) });
    }
    if (e.rage) {
      e.switchT -= dt;
      if (e.switchT <= 0) {
        e.switchT = 9;
        e.row = Math.max(0, Math.min(ROWS - 1, e.row + (e.row === 0 ? 1 : e.row === ROWS - 1 ? -1 : rand(G) < 0.5 ? -1 : 1)));
      }
    }
  }

  function ringBell(G, row) {
    G.bells[row] = false;
    for (const e of G.enemies) {
      const def = ENEMIES[e.type];
      if (def.boss && Math.abs(e.row - row) === 0) { e.x += 340; hurtEnemy(G, e, 900, 'boom'); }
      else if (!def.boss && e.row === row && e.x < FIELD_R + 80) killEnemy(G, e);
    }
    emit(G, 'bell', { row });
  }

  function updateEnemies(G, dt) {
    const D = DIFF[G.difficulty];
    for (const e of G.enemies.slice()) {
      if (e.dead) continue;
      const def = ENEMIES[e.type];
      const chill = e.slow > 0 ? 0.5 : 1;
      e.anim += dt * chill;
      if (e.flash > 0) e.flash -= dt;
      if (e.slow > 0) e.slow -= dt;
      if (e.burn > 0) {
        e.burn -= dt;
        e.hp -= 16 * dt;
        if (e.hp <= 0) { killEnemy(G, e); continue; }
      }
      if (e.stun > 0) { e.stun -= dt; e.eating = false; continue; }
      const spd = def.speed * D.speed * chill * (e.rage ? 1.5 : 1);
      if (def.thief) { updateCrow(G, e, dt, spd); continue; }
      if (e.dig) {
        e.x -= 80 * D.speed * dt;
        if (e.x <= FIELD_X + CELL_W * 2.15) { e.dig = false; e.stun = 0.9; emit(G, 'dirt', { x: e.x, y: rowY(e.row) }); }
        continue;
      }
      if (def.healer) {
        e.healT -= dt;
        if (e.healT <= 0) {
          e.healT = 3.5;
          let healed = false;
          for (const o of G.enemies) {
            if (!o.dead && o !== e && !ENEMIES[o.type].boss && Math.abs(o.row - e.row) <= 1 &&
                Math.abs(o.x - e.x) < CELL_W * 1.5 && o.hp < o.maxHp) {
              o.hp = Math.min(o.maxHp, o.hp + def.healer);
              healed = true;
              emit(G, 'mend', { x: o.x, y: rowY(o.row) });
            }
          }
          if (healed) emit(G, 'croak', {});
        }
      }
      if (def.boss) updateBoss(G, e, dt);
      if (e.jump > 0) { e.jump -= dt; e.x -= e.jumpV * dt; continue; }

      const u = def.fly ? null : blockerFor(G, e);
      if (u) {
        if (def.jumper && !e.jumped) {
          e.jumped = true; e.jump = 0.6; e.jumpV = (e.x - (cellX(u.col) - 76)) / 0.6;
          emit(G, 'hop', {});
          continue;
        }
        if (e.charging) {
          e.charging = false; e.stun = 0.7;
          emit(G, 'stomp', { x: e.x - 30, y: rowY(e.row) });
          hurtUnit(G, u, def.charger * D.dmg, e);
          continue;
        }
        e.eating = true;
        e.biteT -= dt * chill;
        if (e.biteT <= 0) {
          e.biteT = 0.9;
          emit(G, 'bite', {});
          hurtUnit(G, u, def.dmg * D.dmg, e);
        }
      } else {
        e.eating = false;
        e.x -= spd * (e.charging ? 2.6 : 1) * dt;
      }

      if (e.x < FIELD_X - 6) {
        if (G.bells[e.row]) ringBell(G, e.row);
        else if (e.x < FIELD_X - 70) { G.status = 'lose'; emit(G, 'lose', {}); return; }
      }
    }
  }

  NK.update = function (G, dt) {
    if (G.status !== 'playing') return;
    const D = DIFF[G.difficulty];
    G.t += dt;
    G.vip = Math.min(NK.VIP_MAX, G.vip + 0.35 * dt);

    G.beltTimer -= dt;
    if (G.beltTimer <= 0) {
      if (G.belt.length < NK.BELT_MAX) addCard(G, drawCard(G));
      G.beltTimer = D.beltEvery;
    }

    if (G.wave < D.waves) {
      G.waveTimer -= dt;
      // 场上清空后下一波提前到来。
      if (G.wave > 0 && !G.queue.length && !G.enemies.length && G.waveTimer > 5) G.waveTimer = 5;
      if (G.waveTimer <= 0) startWave(G);
    }
    for (let i = 0; i < G.queue.length; i++) {
      const q = G.queue[i];
      q.delay -= dt;
      if (q.delay <= 0) {
        spawn(G, q.type, q.row, FIELD_R + 40 + rand(G) * 40);
        G.queue.splice(i--, 1);
      }
    }

    updateUnits(G, dt);
    updateProjectiles(G, dt);
    updateEnemies(G, dt);
    G.enemies = G.enemies.filter(e => !e.dead);

    if (G.status === 'playing' && G.wave >= D.waves && !G.queue.length && !G.enemies.length) {
      G.status = 'win';
      emit(G, 'win', {});
    }
  };
})(typeof window !== 'undefined' ? window : globalThis);
