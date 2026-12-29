/* 窑变守夜人 — 声音全部由 WebAudio 现场合成：拨弦、瓷响、鼓、火。配乐是按五声音阶即兴生成的。 */
(function (root) {
'use strict';
let ac, master, music, sfx, noiseBuf, plucks = {}, timer, next = 0, stepN = 0, mood = 'calm', motif = [], muted = false, last = {};
const SCALE = [0, 3, 5, 7, 10]; // 羽调式五声
const freq = d => 146.83 * Math.pow(2, (Math.floor(d / 5) * 12 + SCALE[((d % 5) + 5) % 5]) / 12);
function init() {
  if (ac) { if (ac.state === 'suspended') ac.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
  ac = new AC(); master = ac.createGain(); master.gain.value = muted ? 0 : .8;
  const comp = ac.createDynamicsCompressor(); master.connect(comp); comp.connect(ac.destination);
  music = ac.createGain(); music.gain.value = .34; sfx = ac.createGain(); sfx.gain.value = .6; sfx.connect(master);
  const d = ac.createDelay(1), fb = ac.createGain(), lp = ac.createBiquadFilter(); d.delayTime.value = .31; fb.gain.value = .34; lp.type = 'lowpass'; lp.frequency.value = 1900; music.connect(master); music.connect(d); d.connect(lp); lp.connect(fb); fb.connect(d); lp.connect(master);
  noiseBuf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate); const nd = noiseBuf.getChannelData(0); for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
  next = ac.currentTime + .1; timer = setInterval(tick, 60);
}
function pluckBuf(deg) { // Karplus–Strong 拨弦
  if (plucks[deg]) return plucks[deg]; const sr = ac.sampleRate, f = freq(deg), N = Math.round(sr / f), len = sr * 1.7 | 0, b = ac.createBuffer(1, len, sr), o = b.getChannelData(0), ring = new Float32Array(N); let y = 0;
  for (let i = 0; i < N; i++) { y += ((Math.random() * 2 - 1) - y) * .55; ring[i] = y; }
  for (let i = 0, p = 0; i < len; i++) { const q = (p + 1) % N, v = ring[p]; ring[p] = (ring[p] + ring[q]) * .4982; o[i] = v * Math.min(1, (len - i) / 4000); p = q; }
  return plucks[deg] = b;
}
function pluck(deg, t, g) { const s = ac.createBufferSource(), v = ac.createGain(); s.buffer = pluckBuf(deg); v.gain.value = g; s.connect(v); v.connect(music); s.start(t); }
function tone(f0, f1, dur, g, type, t, out) { t = t || ac.currentTime; const o = ac.createOscillator(), v = ac.createGain(); o.type = type || 'sine'; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur); v.gain.setValueAtTime(0.0001, t); v.gain.linearRampToValueAtTime(g, t + .004); v.gain.exponentialRampToValueAtTime(.0001, t + dur); o.connect(v); v.connect(out || sfx); o.start(t); o.stop(t + dur + .02); }
function noise(dur, g, type, f0, f1, q, t, out) { t = t || ac.currentTime; const s = ac.createBufferSource(), fl = ac.createBiquadFilter(), v = ac.createGain(); s.buffer = noiseBuf; fl.type = type; fl.Q.value = q || .8; fl.frequency.setValueAtTime(f0, t); fl.frequency.exponentialRampToValueAtTime(f1, t + dur); v.gain.setValueAtTime(g, t); v.gain.exponentialRampToValueAtTime(.0001, t + dur); s.connect(fl); fl.connect(v); v.connect(out || sfx); s.start(t, Math.random() * .5, dur + .02); }
function newMotif() { let d = 5 + Math.floor(Math.random() * 4); motif = []; for (let i = 0; i < 8; i++) { motif.push(Math.random() < (i % 2 ? .45 : .82) ? d : null); d += [-2, -1, -1, 1, 1, 2, 3][Math.random() * 7 | 0]; d = Math.max(3, Math.min(13, d)); } }
function tick() {
  if (!ac || ac.state !== 'running') return; const bpm = mood === 'boss' ? 118 : mood === 'wave' ? 100 : 76, dt = 30 / bpm;
  if (next < ac.currentTime) next = ac.currentTime + .05;
  while (next < ac.currentTime + .2) {
    const s = stepN % 16; if (stepN % 32 === 0 || !motif.length) newMotif();
    if (stepN % 32 > 23 && s % 8 === 7 && motif[7] !== null) motif[7] = 5;
    const n = motif[s % 8]; if (n !== null && !(mood === 'calm' && s % 2 && Math.random() < .5)) pluck(n + (s > 7 && Math.random() < .25 ? 1 : 0), next + Math.random() * .012, .5 + (s % 4 === 0 ? .2 : 0));
    if (s % 8 === 0) pluck([0, 2, -2, 0][(stepN / 8 | 0) % 4], next, .62);
    if (mood !== 'calm') { if (s % 8 === 0 || s % 8 === 3 || (mood === 'boss' && s % 4 === 2)) tone(96, 44, .22, s % 8 ? .4 : .75, 'sine', next, music); if (s % 4 === 2) noise(.05, .14, 'highpass', 5000, 7000, .7, next, music); }
    if (mood === 'boss' && s === 0) tone(73.4, 72, dt * 15, .2, 'sawtooth', next, music);
    next += dt; stepN++;
  }
}
const FX = {
  place() { tone(1250, 900, .1, .28, 'triangle'); tone(420, 300, .12, .3); noise(.05, .2, 'bandpass', 2400, 1600, 2); },
  fuse() { noise(.5, .3, 'bandpass', 400, 2600, .9); [0, 5, 9, 12].forEach((d, i) => tone(freq(d + 5), freq(d + 5) * .995, .5, .15, 'triangle', ac.currentTime + .12 + i * .06)); },
  fresh() { [10, 12, 14, 17].forEach((d, i) => tone(freq(d), freq(d), .7, .14, 'sine', ac.currentTime + .3 + i * .09)); },
  mend() { [12, 15, 19].forEach((d, i) => tone(freq(d), freq(d), .8, .16, 'sine', ac.currentTime + i * .07)); },
  break() { for (let i = 0; i < 6; i++) tone(1500 + Math.random() * 2600, 900 + Math.random() * 900, .12 + Math.random() * .12, .13, 'triangle', ac.currentTime + Math.random() * .12); noise(.2, .45, 'highpass', 2200, 5000); },
  tea() { noise(.07, .1, 'bandpass', 1500, 700, 2.5); tone(620, 380, .06, .07); },
  ice() { tone(2400, 3200, .12, .07, 'triangle'); noise(.08, .06, 'highpass', 6000, 8000); },
  bomb() { noise(.14, .13, 'bandpass', 500, 1300, 1.2); },
  hit() { noise(.05, .12, 'lowpass', 900, 300); },
  ring() { for (const [f, g] of [[523, .16], [1047, .09], [1410, .06], [2093, .04]]) tone(f, f * .998, .9, g, 'sine'); },
  boom() { tone(120, 34, .4, .62); noise(.36, .5, 'lowpass', 1800, 160); },
  die() { noise(.16, .22, 'lowpass', 1300, 180); tone(210, 70, .15, .14); },
  shell() { noise(.18, .4, 'bandpass', 900, 300, 1.4); tone(180, 80, .16, .3, 'square'); },
  coin() { tone(1180, 1180, .07, .06, 'triangle'); tone(1580, 1580, .14, .06, 'triangle', ac.currentTime + .05); },
  stamp() { tone(140, 60, .14, .5); noise(.06, .4, 'lowpass', 700, 200); },
  deny() { tone(230, 170, .14, .16, 'square'); },
  click() { tone(900, 700, .04, .12, 'triangle'); },
  wave() { tone(98, 60, .7, .7); tone(98, 60, .7, .6, 'sine', ac.currentTime + .32); [5, 7, 10].forEach((d, i) => pluck(d, ac.currentTime + i * .1, .7)); },
  warn() { for (let i = 0; i < 3; i++) tone(330, 300, .1, .2, 'sawtooth', ac.currentTime + i * .15); },
  boss() { tone(65, 40, 1.6, .7, 'sawtooth'); noise(1.3, .3, 'lowpass', 200, 900); },
  breath() { noise(.7, .6, 'lowpass', 2400, 240); tone(90, 36, .6, .5); },
  kiln() { noise(1.3, .7, 'lowpass', 300, 3200); tone(60, 130, .8, .6); [0, 5, 10, 15].forEach((d, i) => tone(freq(d), freq(d), 1.1, .14, 'triangle', ac.currentTime + .2 + i * .07)); },
  leak() { tone(300, 70, .7, .4, 'sawtooth'); noise(.6, .35, 'highpass', 3000, 900); },
  clear() { [5, 7, 8, 10].forEach((d, i) => pluck(d, ac.currentTime + i * .09, .8)); },
  won() { [5, 7, 8, 10, 12, 15].forEach((d, i) => { pluck(d, ac.currentTime + i * .13, .9); tone(freq(d + 5), freq(d + 5), 1, .1, 'sine', ac.currentTime + i * .13); }); },
  lost() { [8, 7, 5, 3, 0].forEach((d, i) => pluck(d, ac.currentTime + i * .24, .9)); }
};
const GAP = { tea: .06, ice: .08, hit: .05, die: .05, coin: .08, boom: .06, ring: .12, break: .05, bomb: .07 };
root.Snd = {
  init, play(n) { if (!ac || muted || ac.state !== 'running') return; const t = ac.currentTime; if (last[n] && t - last[n] < (GAP[n] || .02)) return; last[n] = t; FX[n] && FX[n](); },
  mood(m) { mood = m; }, mute(v) { muted = v; if (master) master.gain.setTargetAtTime(v ? 0 : .8, ac.currentTime, .03); }, pause(v) { if (ac) v ? ac.suspend() : ac.resume(); }
};
})(window);
