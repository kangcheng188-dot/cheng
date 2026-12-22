// A small synthesised soundscape (off until asked for): water, birdsong,
// crickets, rain, thunder and fireworks.
export function createAudio() {
  let ctx = null, master = null, noise = null, gains = null, enabled = false, chirp = 2;

  const loop = (type, freq, q = 0.7) => {
    const src = ctx.createBufferSource();
    src.buffer = noise;
    src.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = freq;
    filter.Q.value = q;
    const gain = ctx.createGain();
    gain.gain.value = 0;
    src.connect(filter).connect(gain).connect(master);
    src.start(0, Math.random() * 2);
    return gain;
  };

  function init() {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    master = ctx.createGain();
    master.gain.value = 0;
    master.connect(ctx.destination);
    noise = ctx.createBuffer(1, ctx.sampleRate * 4, ctx.sampleRate);
    const data = noise.getChannelData(0);
    let brown = 0;
    for (let i = 0; i < data.length; i++) {
      const white = Math.random() * 2 - 1;
      brown = (brown + white * 0.04) / 1.02;
      data[i] = white * 0.6 + brown * 2.2;
    }
    gains = { water: loop('lowpass', 420), city: loop('lowpass', 150), rain: loop('bandpass', 2600, 0.35) };
  }

  const tone = (freq, to, at, length, level, type = 'sine') => {
    const osc = ctx.createOscillator(), gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, at);
    osc.frequency.exponentialRampToValueAtTime(to, at + length);
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(level, at + length * 0.2);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
    osc.connect(gain).connect(master);
    osc.start(at);
    osc.stop(at + length + 0.05);
  };

  const rumble = (delay, cutoff, length, level) => {
    if (!enabled) return;
    const at = ctx.currentTime + delay;
    const src = ctx.createBufferSource();
    src.buffer = noise;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(cutoff, at);
    filter.frequency.exponentialRampToValueAtTime(cutoff * 0.25, at + length);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(level, at + 0.04);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
    src.connect(filter).connect(gain).connect(master);
    src.start(at, Math.random());
    src.stop(at + length + 0.1);
  };

  return {
    get enabled() { return enabled; },
    setEnabled(on) {
      if (on && !ctx) init();
      enabled = on;
      if (!ctx) return;
      if (on) ctx.resume();
      master.gain.setTargetAtTime(on ? 0.9 : 0, ctx.currentTime, 0.25);
    },
    thunder(distance) { rumble(distance / 260, 380, 3.4, 0.6); },
    boom() { rumble(0.05 + Math.random() * 0.1, 900, 1.3, 0.16); },
    pop() { if (enabled) tone(520, 880, ctx.currentTime, 0.16, 0.08, 'triangle'); },
    update(dt, env) {
      if (!enabled) return;
      const now = ctx.currentTime;
      gains.water.gain.setTargetAtTime(0.06 + Math.sin(now * 0.7) * 0.02, now, 0.2);
      gains.city.gain.setTargetAtTime(0.05 + env.night * 0.02, now, 0.4);
      gains.rain.gain.setTargetAtTime(env.rain * 0.22, now, 0.3);
      chirp -= dt;
      if (chirp > 0 || env.rain > 0.3) return;
      if (env.night > 0.7) {
        chirp = 0.55 + Math.random() * 0.4;
        for (let i = 0; i < 4; i++) tone(4400, 4300, now + i * 0.06, 0.035, 0.012);
      } else {
        chirp = 0.6 + Math.random() * 2.6;
        const base = 2100 + Math.random() * 1500;
        const n = 2 + Math.floor(Math.random() * 3);
        for (let i = 0; i < n; i++) tone(base, base * (1.2 + Math.random() * 0.35), now + i * 0.13, 0.09, 0.025);
      }
    },
  };
}
