'use strict';
// ---------------------------------------------------------------------------
// Computer tanks: plan bank shots, dodge shells, hunt through the maze
// ---------------------------------------------------------------------------
const DODGE_STEP = 0.05, SAFE = 9;
// Escape manoeuvres: [fwd, turn] held, or [fwd, turn, fwd2, turn2, switchAt].
const DODGE_CANDS = [[1, 0], [1, 1], [1, -1], [-1, 0], [-1, 1], [-1, -1], [0, 1], [0, -1], [0, 0], [0.5, 1], [0.5, -1],
  [0, 1, 1, 0, 0.3], [0, -1, 1, 0, 0.3], [0, 1, -1, 0, 0.3], [0, -1, -1, 0, 0.3],
  [-1, 0, 1, 1, 0.25], [-1, 0, 1, -1, 0.25], [1, 0, -1, 0, 0.3], [-1, 0, 1, 0, 0.3]];
const _pts = [], _pts3 = [];

// Advance a projectile copy (x, y, dx, dy, r) by dist with wall bounces.
function simStep(p, walls, shields, dist) {
  for (let g = 0; g < 8 && dist > 1e-6; g++) {
    const h = traceWalls(walls, p.x, p.y, p.dx, p.dy, dist, p.r, shields);
    if (!h) { p.x += p.dx * dist; p.y += p.dy * dist; return; }
    p.x += p.dx * h.t; p.y += p.dy * h.t; dist -= h.t;
    const dot = p.dx * h.nx + p.dy * h.ny;
    p.dx -= 2 * dot * h.nx; p.dy -= 2 * dot * h.ny;
  }
}
// Distance from a point to a tank-shaped box at (x, y, a).
function boxDist(px, py, x, y, a) {
  const c = Math.cos(a), s = Math.sin(a), dx = px - x, dy = py - y;
  const lx = Math.abs(dx * c + dy * s) - T_HL, ly = Math.abs(-dx * s + dy * c) - T_HW;
  return Math.hypot(Math.max(lx, 0), Math.max(ly, 0)) + Math.min(Math.max(lx, ly), 0);
}

class Brain {
  constructor(t, skill) {
    this.t = t; this.s = skill;
    t.speedMul = skill.speed || 1;
    this.thinkT = Math.random() * skill.think;
    this.aim = null; this.aimTarget = null; this.seenT = 0; this.tol = 0.05;
    this.dodgeT = 0; this.dodgeCtl = null; this.dodgeAge = 0; this.lastDodge = null;
    this.wp = null; this.goal = -1; this.goalT = 0; this.mode = 'hunt';
    this.stuckT = 0.7; this.sx = t.x; this.sy = t.y; this.unstuckT = 0; this.unstuck = null;
    this.decided = new WeakMap();
    this.mineT = rand(1.5, 4); this.pulse = false;
    this._r = { min: 0, who: null }; this._c = { fwd: 0, turn: 0 };
  }

  update(g, dt) {
    const t = this.t, c = t.ctl;
    c.fire = false;
    this.thinkT -= dt;
    if (this.thinkT <= 0) { this.thinkT = this.s.think * rand(0.8, 1.25); this.think(g); }
    if (this.pulse) { this.pulse = false; if (!t.firePrev) c.fire = true; }

    // stuck detection: trying to drive but not getting anywhere
    this.stuckT -= dt;
    if (this.stuckT <= 0) {
      const moved = Math.hypot(t.x - this.sx, t.y - this.sy);
      if (moved < 4 && Math.abs(c.fwd) > 0.3 && this.unstuckT <= 0 && this.dodgeT <= 0) {
        this.unstuck = { fwd: -Math.sign(c.fwd || 1), turn: Math.random() < 0.5 ? -1 : 1 };
        this.unstuckT = rand(0.3, 0.55);
      }
      this.sx = t.x; this.sy = t.y; this.stuckT = 0.6;
    }
    if (this.unstuckT > 0) { this.unstuckT -= dt; c.fwd = this.unstuck.fwd; c.turn = this.unstuck.turn; return; }

    if (this.dodgeT > 0) {
      this.dodgeT -= dt;
      this.dodgeAge += dt;
      const d = this.dodgeCtl, two = d.length > 2 && this.dodgeAge >= d[4];
      c.fwd = two ? d[2] : d[0]; c.turn = two ? d[3] : d[1];
      return;
    }
    this.steer(c);
    if (this.aim != null) {
      const d = angDiff(this.aim, t.a);
      this.seenT += dt;
      if (t.gatT > 0 || t.chargeT > 0) return;
      if (Math.abs(d) < this.tol && this.seenT >= this.s.react && !t.firePrev && t.cool <= 0) {
        c.fire = true;
        // a railgun keeps aiming while it charges
        if (t.weapon !== 'rail') this.aim = null;
        this.thinkT = Math.min(this.thinkT, 0.08);
      }
    }
  }

  // Controls that follow the current aim or waypoint (also used to predict
  // where we're about to go when checking for danger).
  steer(c) {
    const t = this.t;
    if (this.aim != null) { c.turn = clamp(angDiff(this.aim, t.a) * 7, -1, 1); c.fwd = 0; return c; }
    c.fwd = 0; c.turn = 0;
    if (!this.wp) return c;
    const dx = this.wp.x - t.x, dy = this.wp.y - t.y;
    if (this.wp.done && dx * dx + dy * dy < 64) return c;
    const d = angDiff(Math.atan2(dy, dx), t.a), ad = Math.abs(d);
    c.turn = clamp(d * 5, -1, 1);
    c.fwd = ad < 0.45 ? 1 : ad < 1.1 ? 0.4 : 0;
    return c;
  }

  canShoot(g) {
    const t = this.t;
    if (t.chargeT > 0) return false;
    if (t.weapon === 'mine' || t.weapon === 'seeker') return false;
    if (t.weapon === 'cluster' && t.cluster && !t.cluster.dead) return false;
    if (t.weapon) return true;
    if (t.gatT > 0) return true;
    return t.cool <= 0.15 && g.shells(t) < (t.maxShells || SHELL.max);
  }
  shotParams(g) {
    const t = this.t, s = this.s;
    // full/fb: where the shot ends up if it keeps going past the target
    // (beams pierce, sprays linger, clusters burst at the end of their run).
    if (t.gatT > 0 || t.weapon === 'gatling') return { speed: 265, bounces: Math.min(1, s.bounces), range: 300, r: 2, full: 320, fb: 4 };
    switch (t.weapon) {
      case 'scatter': return { speed: 250, bounces: Math.min(1, s.bounces), range: 210, r: 2, full: 260, fb: 3 };
      case 'rail': return { speed: 4000, bounces: Math.max(2, s.bounces + 1), range: 2400, r: 0.5, full: 2400, fb: 4 };
      case 'cluster': return { speed: 150, bounces: Math.min(1, s.bounces), range: 250, r: 5, minLen: 170, full: 255, fb: 4, endClear: 170 };
    }
    // Fire discipline: long bank shots rarely land and then rattle around
    // the maze, so allow them only while no other shell of ours is out.
    const out = g.shells(t);
    return { speed: SHELL.speed, bounces: s.bounces, range: Math.min(s.range, out ? 240 : s.range), r: SHELL.r };
  }

  think(g) {
    const t = this.t, A = g.arena, s = this.s;
    if (g.state !== 'play' && g.state !== 'ending') return;
    // 1. threats: will what we're doing right now get us hit?
    const S = this.buildSims(g);
    // re-check sooner while shells are close
    if (S.near) this.thinkT = Math.min(this.thinkT, 0.06);
    const watch = S.sims.length > 0 && t.chargeT <= 0, r = this._r;
    if (watch && this.dodgeT > 0) {
      this.clearance(g, S, this.dodgeCtl, r, this.dodgeAge);
      if (r.min >= SAFE) return;              // current dodge is fine, keep it
      if (this.willDodge(g, r.who)) { this.planDodge(g, S); return; }
      this.dodgeT = 0;
    }
    // 2. decide what we'd like to do...
    this.decide(g);
    // 3. ...then make sure doing it won't drive us into something.
    if (watch) {
      const c = this.steer(this._c);
      this.clearance(g, S, [c.fwd, c.turn], r);
      if (r.min < SAFE && this.willDodge(g, r.who)) { this.planDodge(g, S); this.aim = null; }
    }
  }
  // Whether we react to this threat. A lapse is a short moment of not
  // noticing; afterwards we may spot it again.
  willDodge(g, who) {
    let d = this.decided.get(who);
    if (!d || g.time > d.until) {
      const yes = Math.random() < this.s.dodge;
      d = { yes, until: g.time + (yes ? 1 : 0.25 + (1 - this.s.dodge) * 0.6) };
      this.decided.set(who, d);
    }
    return d.yes;
  }

  decide(g) {
    const t = this.t, A = g.arena, s = this.s;
    // special weapons that need no aiming
    const foes = g.tanks.filter((o) => o.active && g.isFoe(t, o));
    if (t.weapon === 'seeker' && foes.length) {
      const dx = Math.cos(t.a), dy = Math.sin(t.a);
      if (A.clear(t.x + dx * 10, t.y + dy * 10, t.x + dx * 60, t.y + dy * 60, 5)) this.pulse = true;
    }
    if (t.weapon === 'mine') {
      this.mineT -= s.think;
      const f = A.field(A.cellOf(t.x, t.y));
      const near = foes.some((o) => { const d = f[A.cellOf(o.x, o.y)]; return d >= 0 && d <= 3; });
      if (this.mineT <= 0 || (near && Math.random() < 0.35)) { this.pulse = true; this.mineT = rand(2, 4); }
    }
    // shots
    if (foes.length && this.canShoot(g)) {
      const sol = this.findShot(g, foes, this.shotParams(g));
      if (sol) {
        if (sol.target !== this.aimTarget) this.seenT = 0;
        this.aimTarget = sol.target;
        this.aim = sol.a + gauss() * s.aimErr * (t.weapon === 'rail' ? 0.4 : 1);
        this.tol = clamp(7 / Math.max(40, sol.len), 0.012, 0.09);
        return;
      }
    }
    if (t.chargeT > 0) return;                 // keep the railgun steady
    if (t.gatT > 0) { this.aim = this.openHeading(g); return; } // nothing to hit: spray down the longest lane
    this.aim = null; this.aimTarget = null; this.seenT = 0;
    this.navigate(g, foes);
  }

  openHeading(g) {
    const t = this.t, P = this.shotParams(g), shields = g.shieldCircles(), selfR2 = (T_RAD + 2 + P.r) ** 2;
    let best = t.a, bs = -1e9;
    for (let k = 0; k < 16; k++) {
      const a = t.a + k * TAU / 16, h = traceWalls(g.arena.walls, t.x, t.y, Math.cos(a), Math.sin(a), 400, 3, null);
      const sc = (h ? h.t : 400) - Math.abs(angDiff(a, t.a)) * 40 - (this.comesBack(g, a, P, shields, selfR2) ? 500 : 0);
      if (sc > bs) { bs = sc; best = a; }
    }
    return best;
  }

  // Search firing angles; return the cheapest one that reaches a foe before
  // hitting ourselves or a teammate.
  findShot(g, foes, P) {
    const t = this.t, A = g.arena, s = this.s, pts = _pts;
    const shields = g.shieldCircles();
    const allies = g.mode === 'campaign' ? g.tanks.filter((o) => o.active && o !== t && o.team === t.team) : null;
    const targets = foes.filter((o) => o.shieldT <= 0.3);
    for (const m of g.missiles) if (m.target === t && m.age > 0.4) targets.push({ x: m.x, y: m.y, vx: Math.cos(m.a) * m.speed, vy: Math.sin(m.a) * m.speed, missile: true, rad: 5 });
    if (!targets.length) return null;
    const N = s.angles, cands = [];
    for (let k = 0; k < N; k++) cands.push(t.a + k * TAU / N);
    for (const o of targets) { const d = Math.atan2(o.y - t.y, o.x - t.x); cands.push(d, d - 0.03, d + 0.03); }
    let best = null;
    const selfR2 = (T_RAD + 2 + P.r) ** 2;
    for (const a of cands) {
      tracePath(A.walls, t.x, t.y, Math.cos(a), Math.sin(a), P.range, P.bounces, P.r, shields, pts);
      let cum = 0, res = null;
      for (let i = 0; i + 3 < pts.length; i += 2) {
        const x0 = pts[i], y0 = pts[i + 1], x1 = pts[i + 2], y1 = pts[i + 3];
        const len = Math.hypot(x1 - x0, y1 - y0);
        let bf = 2, hit = null;
        for (const o of targets) {
          let tt = (cum + Math.hypot(o.x - x0, o.y - y0)) / P.speed * s.lead;
          if (tt > 1.3) tt = 1.3;
          const ox = o.x + (o.vx || 0) * tt, oy = o.y + (o.vy || 0) * tt;
          const f = segCircle(x0, y0, x1, y1, ox, oy, (o.rad || 10) + P.r);
          if (f >= 0 && f < bf) { bf = f; hit = o; }
        }
        let other = 2;
        if (i > 0 && segDist2(t.x, t.y, x0, y0, x1, y1) < selfR2) {
          const dx = x1 - x0, dy = y1 - y0;
          other = clamp(((t.x - x0) * dx + (t.y - y0) * dy) / Math.max(1e-6, len * len), 0, 1) - 0.08;
        }
        if (allies) for (const o of allies) {
          const f = segCircle(x0, y0, x1, y1, o.x, o.y, T_RAD + P.r);
          if (f >= 0 && f < other) other = f;
        }
        if (hit && bf <= other) { res = { a, len: cum + bf * len, b: i / 2, target: hit.missile ? null : hit }; if (P.minLen && res.len < P.minLen) res = null; break; }
        if (other <= 1) break;
        cum += len;
      }
      if (!res) continue;
      if (P.full && (this.comesBack(g, a, P, shields, selfR2) ||
        (P.speed > 1000 && (this.comesBack(g, a - 0.01, P, shields, selfR2) || this.comesBack(g, a + 0.01, P, shields, selfR2))))) continue;
      let score = Math.abs(angDiff(a, t.a)) / T_TURN + res.len / P.speed * 0.35 + res.b * 0.07;
      // If it misses, where does it go? Shells that would come straight back
      // at us within ~1.2 s are a bad idea.
      if (P.speed < 1000 && !t.weapon && t.gatT <= 0) {
        tracePath(A.walls, t.x, t.y, Math.cos(a), Math.sin(a), Math.min(res.len + P.speed * 1.2, 900), 8, P.r, shields, _pts3);
        let c2 = 0;
        for (let i = 0; i + 3 < _pts3.length; i += 2) {
          const x0 = _pts3[i], y0 = _pts3[i + 1], x1 = _pts3[i + 2], y1 = _pts3[i + 3];
          if (i > 0 && c2 > res.len && segDist2(t.x, t.y, x0, y0, x1, y1) < selfR2 * 2.2) { score += 0.9 - Math.min(0.6, (c2 - res.len) / 600); break; }
          c2 += Math.hypot(x1 - x0, y1 - y0);
        }
      }
      if (!best || score < best.score) { res.score = score; best = res; }
    }
    return best;
  }

  // Would this shot, followed all the way, pass back over us?
  comesBack(g, a, P, shields, selfR2) {
    const t = this.t, q = _pts3;
    tracePath(g.arena.walls, t.x, t.y, Math.cos(a), Math.sin(a), P.full, P.fb, P.r, shields, q);
    for (let i = 2; i + 3 < q.length; i += 2) if (segDist2(t.x, t.y, q[i], q[i + 1], q[i + 2], q[i + 3]) < selfR2 * 2.5) return true;
    if (P.endClear) { const n = q.length; if (Math.hypot(q[n - 2] - t.x, q[n - 1] - t.y) < P.endClear) return true; }
    return false;
  }

  // Simulate everything dangerous near us for the next `look` seconds:
  // shells (with bounces), missiles, mines and charging railguns.
  buildSims(g) {
    const t = this.t, A = g.arena, H = this.s.look, shields = g.shieldCircles();
    const steps = Math.ceil(H / DODGE_STEP), sims = [];
    let near = false;
    for (const b of g.bullets) {
      if (b.dead) continue;
      const reach = (b.speed + T_SPEED) * H + 40;
      if (Math.abs(b.x - t.x) > reach || Math.abs(b.y - t.y) > reach) continue;
      const sp = Math.hypot(b.vx, b.vy), p = { x: b.x, y: b.y, dx: b.vx / sp, dy: b.vy / sp, r: b.r };
      const xs = new Float32Array(steps * 2);
      for (let k = 0; k < steps; k++) {
        const alive = b.life - (k + 1) * DODGE_STEP > 0;
        if (alive) simStep(p, A.walls, shields, b.speed * DODGE_STEP);
        xs[k * 2] = alive ? p.x : 1e6; xs[k * 2 + 1] = alive ? p.y : 1e6;
      }
      sims.push({ kind: 'b', obj: b, xs, r: b.r });
      // a cluster shell bursts where its run ends: stay well clear of that spot
      if (b.kind === 'cluster' && b.life < H) sims.push({ kind: 'burst', obj: b, x: p.x, y: p.y, at: b.life });
      if (Math.abs(b.x - t.x) < 130 && Math.abs(b.y - t.y) < 130) near = true;
    }
    for (const m of g.missiles) {
      const d = Math.hypot(m.x - t.x, m.y - t.y);
      if (d > 170 || (m.target !== t && d > 80)) continue;
      const xs = new Float32Array(steps * 2);
      for (let k = 0; k < steps; k++) {
        const dd = (k + 1) * DODGE_STEP * m.speed;
        const ang = m.target === t ? Math.atan2(t.y - m.y, t.x - m.x) : m.a;
        xs[k * 2] = m.x + Math.cos(ang) * dd; xs[k * 2 + 1] = m.y + Math.sin(ang) * dd;
      }
      sims.push({ kind: 'm', obj: m, xs, r: 9 });
    }
    for (const m of g.mines) if (Math.hypot(m.x - t.x, m.y - t.y) < 110) sims.push({ kind: 'mine', obj: m, x: m.x, y: m.y });
    for (const o of g.tanks) if (o.alive && o.chargeT > 0 && o.sight) sims.push({ kind: 'beam', obj: o, pts: o.sight.slice(), owner: o, at: o.chargeT });
    return { sims, steps, near };
  }

  // Smallest gap between our tank (driving with controls `cand`) and any
  // simulated threat. Returns the gap and the threat responsible.
  clearance(g, S, cand, out, t0 = 0) {
    const t = this.t, A = g.arena, g0 = { x: t.x, y: t.y, a: t.a };
    let minClear = 1e9, who = null;
    for (let k = 0; k < S.steps; k++) {
      const two = cand.length > 2 && t0 + k * DODGE_STEP >= cand[4];
      const fwd = two ? cand[2] : cand[0], turn = two ? cand[3] : cand[1];
      g0.a += turn * T_TURN * DODGE_STEP;
      const sp = (fwd >= 0 ? T_SPEED : T_REV) * fwd * t.speedMul;
      g0.x += Math.cos(g0.a) * sp * DODGE_STEP; g0.y += Math.sin(g0.a) * sp * DODGE_STEP;
      resolveBox(A.walls, g0, T_HL, T_HW);
      for (const s of S.sims) {
        let c;
        if (s.kind === 'b' || s.kind === 'm') {
          const bx = s.xs[k * 2], by = s.xs[k * 2 + 1];
          if (Math.abs(bx - g0.x) > 60 || Math.abs(by - g0.y) > 60) continue;
          c = boxDist(bx, by, g0.x, g0.y, g0.a) - s.r;
          // also check halfway to the previous sample so fast shells can't slip between samples
          if (k > 0) { const mx = (bx + s.xs[k * 2 - 2]) / 2, my = (by + s.xs[k * 2 - 1]) / 2; if (Math.abs(mx) < 1e5) c = Math.min(c, boxDist(mx, my, g0.x, g0.y, g0.a) - s.r); }
        } else if (s.kind === 'mine') c = Math.hypot(g0.x - s.x, g0.y - s.y) - (MINE_TRIG + 4);
        else if (s.kind === 'burst') { if ((k + 1) * DODGE_STEP < s.at - 0.1) continue; c = Math.hypot(g0.x - s.x, g0.y - s.y) - 115; }
        else {
          if ((k + 1) * DODGE_STEP < s.at - 0.08) continue;
          c = 1e9;
          for (let i = s.owner === t ? 2 : 0; i + 3 < s.pts.length; i += 2) c = Math.min(c, Math.sqrt(segDist2(g0.x, g0.y, s.pts[i], s.pts[i + 1], s.pts[i + 2], s.pts[i + 3])) - T_RAD);
        }
        if (c < minClear) { minClear = c; who = s.obj; }
      }
    }
    out.min = minClear; out.who = who;
    return out;
  }

  planDodge(g, S) {
    let best = null, bestScore = -1e9;
    const r = { min: 0, who: null };
    for (const cand of DODGE_CANDS) {
      this.clearance(g, S, cand, r);
      let score = Math.min(r.min, 24);
      if (cand[0] > 0) score += 0.6;
      if (cand.length > 2) score -= 0.4;
      if (this.lastDodge === cand) score += 0.8;
      if (score > bestScore) { bestScore = score; best = cand; }
    }
    if (!best) return;
    this.dodgeCtl = best; this.lastDodge = best; this.dodgeAge = 0;
    this.dodgeT = best.length > 2 ? Math.max(best[4] + 0.2, clamp(this.s.look * 0.45, 0.16, 0.38)) : clamp(this.s.look * 0.45, 0.16, 0.38);
  }

  navigate(g, foes) {
    const t = this.t, A = g.arena;
    const my = A.cellOf(t.x, t.y), f = A.field(my);
    let near = null, nd = 1e9;
    for (const o of foes) { const d = f[A.cellOf(o.x, o.y)]; if (d >= 0 && d < nd) { nd = d; near = o; } }
    let crate = null, cd = 1e9;
    if (!t.weapon) for (const c of g.crates) { const d = f[A.cellOf(c.x, c.y)]; if (d >= 0 && d < cd) { cd = d; crate = c; } }
    this.goalT -= this.s.think;
    let goal = -1;
    if (crate && (cd <= 2 || cd < nd * 0.7)) goal = A.cellOf(crate.x, crate.y);
    else if (near) {
      const busy = g.shells(t) >= (t.maxShells || SHELL.max) - 1;
      if (nd <= 1 || busy) {
        // Too close (or out of shells): reposition to a nearby cell that
        // isn't the foe's, which usually opens a new angle.
        if (this.goal < 0 || this.goalT <= 0 || this.goal === A.cellOf(near.x, near.y)) {
          const nf = A.field(A.cellOf(near.x, near.y)), cells = [];
          for (let i = 0; i < f.length; i++) if (f[i] >= 1 && f[i] <= 3 && nf[i] >= (busy ? 2 : 1)) cells.push(i);
          this.goal = cells.length ? pick(cells) : my;
          this.goalT = rand(1.2, 2.2);
        }
        goal = this.goal;
      } else goal = A.cellOf(near.x, near.y);
    } else {
      if (this.goal < 0 || this.goalT <= 0 || this.goal === my) { this.goal = (Math.random() * A.cols * A.rows) | 0; this.goalT = rand(3, 6); }
      goal = this.goal;
    }
    this.wp = A.waypoint(t.x, t.y, A.field(goal), 13);
  }
}
