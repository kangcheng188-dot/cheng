'use strict';
// ---------------------------------------------------------------------------
// Synthesised sound effects and music (Web Audio, no files)
// ---------------------------------------------------------------------------
const Sound = {
  ctx: null, master: null, sfx: null, mus: null, noise: null, last: {},
  eng: null, engGain: null, seq: null, muted: false,

  init() {
    if (this.ctx) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try { this.ctx = new AC(); } catch (e) { return; }
    const c = this.ctx;
    const comp = c.createDynamicsCompressor();
    comp.threshold.value = -14; comp.ratio.value = 5; comp.attack.value = 0.003; comp.release.value = 0.2;
    this.master = c.createGain(); this.master.gain.value = this.muted ? 0 : 0.9;
    this.master.connect(comp); comp.connect(c.destination);
    this.sfx = c.createGain(); this.sfx.gain.value = settings.sfx ? 0.85 : 0; this.sfx.connect(this.master);
    this.mus = c.createGain(); this.mus.gain.value = settings.music ? 0.3 : 0; this.mus.connect(this.master);
    const len = c.sampleRate;
    this.noise = c.createBuffer(1, len, c.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    // engine rumble
    this.engGain = c.createGain(); this.engGain.gain.value = 0;
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 260; lp.Q.value = 3;
    const o1 = c.createOscillator(); o1.type = 'sawtooth'; o1.frequency.value = 46;
    const o2 = c.createOscillator(); o2.type = 'square'; o2.frequency.value = 69;
    const lfo = c.createOscillator(); lfo.frequency.value = 11; const lfoG = c.createGain(); lfoG.gain.value = 6;
    lfo.connect(lfoG); lfoG.connect(o1.frequency); lfoG.connect(o2.frequency);
    const g2 = c.createGain(); g2.gain.value = 0.45;
    o1.connect(lp); o2.connect(g2); g2.connect(lp); lp.connect(this.engGain); this.engGain.connect(this.sfx);
    o1.start(); o2.start(); lfo.start();
    this.eng = { o1, o2, lp };
  },
  unlock() {
    this.init();
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
  },
  applySettings() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.sfx.gain.setTargetAtTime(settings.sfx ? 0.85 : 0, t, 0.02);
    this.mus.gain.setTargetAtTime(settings.music ? 0.3 : 0, t, 0.05);
    this.master.gain.setTargetAtTime(this.muted ? 0 : 0.9, t, 0.02);
  },
  toggleMute() { this.muted = !this.muted; this.applySettings(); return this.muted; },

  engine(level) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.engGain.gain.setTargetAtTime(level * 0.11, t, 0.08);
    const f = 46 + level * 14;
    this.eng.o1.frequency.setTargetAtTime(f, t, 0.1);
    this.eng.o2.frequency.setTargetAtTime(f * 1.5, t, 0.1);
  },

  // --- building blocks ----------------------------------------------------
  tone(type, f0, f1, dur, vol, at = 0, dest = this.sfx) {
    const c = this.ctx, t = c.currentTime + at;
    const o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(f0, t);
    if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(dest); o.start(t); o.stop(t + dur + 0.02);
  },
  hiss(dur, vol, ftype, f0, f1, q = 1, at = 0, dest = this.sfx) {
    const c = this.ctx, t = c.currentTime + at;
    const s = c.createBufferSource(); s.buffer = this.noise;
    const f = c.createBiquadFilter(); f.type = ftype; f.Q.value = q;
    f.frequency.setValueAtTime(f0, t); if (f1 !== f0) f.frequency.exponentialRampToValueAtTime(Math.max(10, f1), t + dur);
    const g = c.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(dest);
    s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.02);
  },
  notes(seq, type, vol, step, dest = this.sfx) {
    seq.forEach((n, i) => { if (n) this.tone(type, n, n, step * 1.6, vol, i * step, dest); });
  },

  play(name, vol = 1) {
    if (!this.ctx || !settings.sfx || this.muted) return;
    const now = this.ctx.currentTime;
    if (this.last[name] && now - this.last[name] < 0.035) return;
    this.last[name] = now;
    const f = SFX[name];
    if (f) f(this, vol);
  },

  // --- music ---------------------------------------------------------------
  music(mode) {
    if (!this.ctx) return;
    if (!mode) { if (this.seq) { clearInterval(this.seq.timer); this.seq = null; } return; }
    if (this.seq) { this.seq.mode = mode; return; }
    const s = { mode, step: 0, next: this.ctx.currentTime + 0.1 };
    s.timer = setInterval(() => this.schedule(), 30);
    this.seq = s;
  },
  schedule() {
    const s = this.seq, c = this.ctx;
    if (!s || !c) return;
    const dur = 60 / 132 / 4;
    while (s.next < c.currentTime + 0.15) {
      if (settings.music && !this.muted) this.musicStep(s.step, s.next - c.currentTime, s.mode, dur);
      s.next += dur; s.step = (s.step + 1) % 64;
    }
  },
  musicStep(step, at, mode, dur) {
    if (at < 0) return;
    const bar = (step >> 4) & 3, i = step & 15;
    // D minor · B-flat · F · C   (roots in Hz, bass octave)
    const roots = [73.42, 58.27, 87.31, 65.41];
    const r = roots[bar];
    const bassHits = [1, 0, 1, 0, 0, 1, 0, 1, 1, 0, 1, 0, 0, 1, 0, 1];
    const oct = [1, 0, 2, 0, 0, 1, 0, 2, 1, 0, 1, 0, 0, 2, 0, 1.5];
    if (bassHits[i]) this.bass(r * oct[i], at, dur * 1.7, mode === 'battle' ? 0.32 : 0.2, mode === 'battle' ? 900 : 500);
    const battle = mode === 'battle';
    if (battle) {
      if (i === 0 || i === 8 || (i === 10 && bar === 3)) this.kick(at);
      if (i === 4 || i === 12) this.snare(at);
    }
    if (i % 2 === 1) this.hat(at, i === 15 ? 0.09 : battle ? 0.05 : 0.03);
    if (battle && bar >= 2 && i % 2 === 0) {
      const arp = [2, 1.5, 1.2, 1.5, 2, 2.4, 3, 2.4];
      this.tone('triangle', r * 2 * arp[(i / 2) % 8], r * 2 * arp[(i / 2) % 8], dur * 1.2, 0.05, at, this.mus);
    }
    if (!battle && i === 0) this.pad(r * 2, at, dur * 15);
  },
  bass(f, at, dur, vol, cut) {
    const c = this.ctx, t = c.currentTime + at;
    const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f;
    const fl = c.createBiquadFilter(); fl.type = 'lowpass'; fl.Q.value = 6;
    fl.frequency.setValueAtTime(cut, t); fl.frequency.exponentialRampToValueAtTime(120, t + dur);
    const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(fl); fl.connect(g); g.connect(this.mus); o.start(t); o.stop(t + dur + 0.02);
  },
  kick(at) { this.tone('sine', 140, 38, 0.22, 0.7, at, this.mus); },
  snare(at) { this.hiss(0.16, 0.32, 'highpass', 1600, 1200, 0.8, at, this.mus); this.tone('triangle', 220, 160, 0.08, 0.15, at, this.mus); },
  hat(at, v) { this.hiss(0.04, v * 3, 'highpass', 7500, 7500, 1, at, this.mus); },
  pad(f, at, dur) {
    const c = this.ctx, t = c.currentTime + at;
    for (const m of [1, 1.2, 1.5]) {
      const o = c.createOscillator(); o.type = 'triangle'; o.frequency.value = f * m;
      const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.03, t + dur * 0.3); g.gain.linearRampToValueAtTime(0.0001, t + dur);
      o.connect(g); g.connect(this.mus); o.start(t); o.stop(t + dur + 0.05);
    }
  },
};

const SFX = {
  shoot(s, v) { s.tone('square', 620, 170, 0.08, 0.13 * v); s.hiss(0.05, 0.14 * v, 'highpass', 2600, 1600); s.tone('sine', 180, 60, 0.08, 0.12 * v); },
  eshoot(s, v) { s.tone('square', 420, 130, 0.07, 0.07 * v); s.hiss(0.05, 0.06 * v, 'highpass', 2000, 1200); },
  bounce(s, v) { s.tone('sine', 1500 + Math.random() * 500, 900, 0.045, 0.05 * v); },
  deflect(s, v) { s.tone('sine', 1500, 2600, 0.12, 0.08 * v); },
  gat(s, v) { s.tone('square', 900, 300, 0.035, 0.06 * v); s.hiss(0.03, 0.08 * v, 'highpass', 3000, 2000); },
  scatter(s, v) { s.hiss(0.25, 0.5 * v, 'lowpass', 4000, 300, 0.7); s.tone('square', 300, 60, 0.15, 0.14 * v); },
  charge(s, v) { s.tone('sawtooth', 200, 1800, RAIL_CHARGE, 0.06 * v); s.tone('sine', 400, 3200, RAIL_CHARGE, 0.05 * v); },
  rail(s, v) { s.tone('sawtooth', 2400, 120, 0.4, 0.12 * v); s.hiss(0.35, 0.35 * v, 'bandpass', 5000, 800, 2); s.tone('sine', 90, 40, 0.3, 0.3 * v); },
  launch(s, v) { s.hiss(0.5, 0.3 * v, 'bandpass', 800, 2400, 2); s.tone('sawtooth', 180, 420, 0.4, 0.05 * v); },
  mine(s, v) { s.tone('square', 220, 220, 0.05, 0.08 * v); s.tone('square', 330, 330, 0.05, 0.06 * v, 0.07); },
  arm(s, v) { s.tone('sine', 1800, 1800, 0.04, 0.05 * v); s.tone('sine', 2400, 2400, 0.05, 0.05 * v, 0.06); },
  burst(s, v) { s.hiss(0.4, 0.45 * v, 'lowpass', 3000, 200, 0.7); s.tone('square', 500, 80, 0.2, 0.1 * v); },
  pop(s, v) { s.hiss(0.25, 0.3 * v, 'lowpass', 2500, 300, 0.7); s.tone('sine', 300, 80, 0.15, 0.2 * v); },
  boom(s, v) { s.hiss(0.75, 0.6 * v, 'lowpass', 2400, 90, 0.7); s.tone('sine', 120, 32, 0.5, 0.55 * v); s.tone('square', 90, 40, 0.2, 0.08 * v); },
  pboom(s, v) { SFX.boom(s, v); s.tone('sawtooth', 420, 70, 0.7, 0.1 * v); },
  armor(s, v) { s.tone('square', 320, 240, 0.08, 0.1 * v); s.tone('sine', 980, 900, 0.14, 0.09 * v); s.hiss(0.06, 0.15 * v, 'bandpass', 3000, 1500, 2); },
  shield(s, v) { s.tone('sine', 400, 1600, 0.3, 0.08 * v); s.tone('triangle', 800, 2400, 0.25, 0.05 * v, 0.08); },
  pickup(s, v) { s.notes([523, 659, 784, 1047], 'square', 0.06 * v, 0.045); s.notes([262, 330, 392, 523], 'triangle', 0.08 * v, 0.05); },
  crate(s, v) { s.notes([660, 880, 1100], 'triangle', 0.08 * v, 0.05); },
  spawn(s, v) { s.tone('sine', 220, 880, 0.35, 0.05 * v); },
  pspawn(s, v) { s.tone('sine', 330, 1320, 0.3, 0.07 * v); s.tone('triangle', 660, 1320, 0.25, 0.04 * v, 0.08); },
  ui(s, v) { s.tone('square', 880, 880, 0.035, 0.05 * v); },
  ok(s, v) { s.tone('square', 660, 660, 0.05, 0.06 * v); s.tone('square', 990, 990, 0.08, 0.06 * v, 0.05); },
  back(s, v) { s.tone('square', 660, 440, 0.08, 0.05 * v); },
  pause(s, v) { s.notes([988, 0, 784, 0, 988], 'square', 0.05 * v, 0.06); },
  tick(s, v) { s.tone('square', 1320, 1320, 0.025, 0.04 * v); },
  start(s, v) {
    s.notes([294, 0, 294, 349, 0, 440, 0, 587], 'square', 0.06 * v, 0.075);
    s.notes([73, 0, 0, 0, 87, 0, 0, 147], 'triangle', 0.14 * v, 0.075);
  },
  win(s, v) { s.notes([587, 740, 880, 1175], 'square', 0.06 * v, 0.07); s.notes([147, 0, 220, 294], 'triangle', 0.12 * v, 0.07); },
  roundend(s, v) { s.notes([440, 0, 330], 'triangle', 0.08 * v, 0.09); },
  champion(s, v) {
    s.notes([587, 740, 880, 1175, 0, 1109, 1175, 1319, 1480], 'square', 0.06 * v, 0.085);
    s.notes([147, 0, 220, 0, 294, 0, 277, 0, 294], 'triangle', 0.14 * v, 0.085);
  },
  clear(s, v) {
    s.notes([523, 659, 784, 1047, 0, 988, 1047, 1175, 1319], 'square', 0.06 * v, 0.08);
    s.notes([131, 0, 196, 0, 262, 0, 247, 0, 262], 'triangle', 0.14 * v, 0.08);
  },
  over(s, v) {
    s.notes([392, 370, 349, 330, 0, 294, 0, 262], 'square', 0.06 * v, 0.16);
    s.notes([98, 0, 92, 0, 87, 0, 0, 65], 'triangle', 0.16 * v, 0.16);
  },
};
