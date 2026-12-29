/* 坚果要塞:实时合成的音效与原创配乐,不含任何外部音频。 */
(function (root) {
  'use strict';
  const NK = root.NK;
  let ac = null, sfxBus, musicBus, timer = null, step = 0, nextTime = 0;
  let muted = false, intense = false, playing = false;
  const last = {};

  const midi = n => 440 * Math.pow(2, (n - 69) / 12);

  function unlock() {
    const AC = root.AudioContext || root.webkitAudioContext;
    if (!AC) return;
    if (!ac) {
      ac = new AC();
      sfxBus = ac.createGain(); sfxBus.gain.value = muted ? 0 : 0.5; sfxBus.connect(ac.destination);
      musicBus = ac.createGain(); musicBus.gain.value = muted ? 0 : 0.22; musicBus.connect(ac.destination);
    }
    if (ac.state !== 'running') ac.resume().catch(() => {});
  }

  function tone(f, dur, type, vol, when, slide, bus) {
    const t = when || ac.currentTime, o = ac.createOscillator(), g = ac.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(slide, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(bus || sfxBus);
    o.start(t); o.stop(t + dur + 0.02);
  }

  let noiseBuf = null;
  function noise(dur, vol, freq, when, bus, kind) {
    if (!noiseBuf) {
      noiseBuf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
      const d = noiseBuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    const t = when || ac.currentTime, s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
    s.buffer = noiseBuf; f.type = kind || 'lowpass'; f.frequency.value = freq;
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(bus || sfxBus);
    s.start(t); s.stop(t + dur);
  }

  const arp = (notes, gap, dur, type, vol) => notes.forEach((n, i) => tone(midi(n), dur, type, vol, ac.currentTime + i * gap));

  const SFX = {
    shot: () => tone(520, 0.07, 'triangle', 0.12, 0, 240),
    lob: () => tone(220, 0.18, 'sine', 0.18, 0, 420),
    hit: () => noise(0.05, 0.14, 1800),
    bite: () => noise(0.09, 0.2, 700),
    die: () => tone(700, 0.14, 'square', 0.07, 0, 180),
    boom: () => { noise(0.7, 0.8, 500); tone(110, 0.5, 'sine', 0.5, 0, 35); },
    smash: () => { noise(0.18, 0.3, 900); tone(130, 0.14, 'sine', 0.25, 0, 60); },
    place: () => tone(300, 0.12, 'sine', 0.3, 0, 520),
    select: () => tone(660, 0.07, 'sine', 0.2, 0, 880),
    deny: () => tone(180, 0.16, 'square', 0.1, 0, 120),
    fuse: () => arp([62, 66, 69, 74, 78, 81], 0.06, 0.28, 'triangle', 0.22),
    star: () => arp([74, 81, 86], 0.08, 0.3, 'sine', 0.25),
    box: () => { noise(0.14, 0.25, 3000, 0, null, 'highpass'); arp([69, 76, 81], 0.07, 0.2, 'sine', 0.2); },
    jackpot: () => arp([72, 76, 79, 84, 79, 84, 88], 0.09, 0.3, 'square', 0.09),
    broken: () => { noise(0.25, 0.4, 1200); tone(200, 0.2, 'sawtooth', 0.1, 0, 70); },
    bell: () => { for (const [f, v] of [[523, 0.4], [788, 0.22], [1318, 0.14]]) tone(f, 1.4, 'sine', v); },
    stomp: () => { tone(90, 0.35, 'sine', 0.6, 0, 30); noise(0.2, 0.3, 300); },
    hop: () => tone(260, 0.2, 'sine', 0.18, 0, 700),
    caw: () => { tone(900, 0.13, 'sawtooth', 0.1, 0, 560); tone(820, 0.18, 'sawtooth', 0.1, ac.currentTime + 0.16, 470); },
    croak: () => tone(150, 0.2, 'sawtooth', 0.09, 0, 100),
    banner: () => arp([50, 50, 57], 0.22, 0.4, 'sawtooth', 0.14),
    skill: () => arp([60, 67, 72, 76, 79, 84], 0.05, 0.5, 'triangle', 0.22),
    win: () => arp([62, 66, 69, 74, 69, 74, 78, 81], 0.16, 0.45, 'triangle', 0.28),
    lose: () => arp([62, 61, 58, 53, 50], 0.28, 0.5, 'sawtooth', 0.14),
  };
  const GAP = { shot: 0.09, hit: 0.07, bite: 0.18, die: 0.08, smash: 0.1, lob: 0.12, boom: 0.12 };

  function play(name) {
    if (!ac || muted || ac.state !== 'running' || !SFX[name]) return;
    const now = ac.currentTime;
    if (now - (last[name] || -9) < (GAP[name] || 0.03)) return;
    last[name] = now;
    SFX[name]();
  }

  /* 原创小曲《果仓守夜》:D 多利亚调式,八小节循环,一格为八分音符。 */
  const LEAD = [
    74, 0, 69, 72, 74, 0, 77, 0, 76, 74, 72, 0, 69, 0, 0, 0,
    72, 0, 67, 71, 72, 0, 76, 0, 74, 72, 71, 0, 67, 0, 69, 71,
    74, 0, 77, 81, 79, 0, 77, 76, 74, 0, 72, 74, 69, 0, 0, 0,
    70, 0, 74, 77, 76, 0, 72, 0, 73, 0, 76, 73, 74, 0, 0, 0,
  ];
  const BASS = [38, 45, 36, 43, 38, 45, 34, 45];

  function schedule() {
    if (!ac || ac.state !== 'running') return;
    const beat = intense ? 0.21 : 0.27;
    if (nextTime < ac.currentTime) nextTime = ac.currentTime + 0.05;
    while (nextTime < ac.currentTime + 0.35) {
      const i = step % LEAD.length, bar = Math.floor(i / 8), pos = i % 8;
      if (LEAD[i]) tone(midi(LEAD[i]), beat * 1.6, 'triangle', 0.32, nextTime, 0, musicBus);
      if (pos % 4 === 0) tone(midi(BASS[bar]), beat * 3, 'sine', 0.6, nextTime, 0, musicBus);
      if (pos % 4 === 2) tone(midi(BASS[bar] + 19), beat, 'triangle', 0.18, nextTime, 0, musicBus);
      noise(0.04, pos % 2 ? 0.05 : 0.09, 6000, nextTime, musicBus, 'highpass');
      if (intense && pos % 4 === 0) tone(120, 0.16, 'sine', 0.6, nextTime, 45, musicBus);
      if (intense && pos % 4 === 2) noise(0.1, 0.25, 1500, nextTime, musicBus);
      nextTime += beat; step++;
    }
  }

  NK.audio = {
    unlock, play,
    startMusic() { unlock(); if (!ac || playing) return; playing = true; step = 0; timer = setInterval(schedule, 90); },
    stopMusic() { playing = false; clearInterval(timer); },
    setIntense(v) { intense = v; },
    get muted() { return muted; },
    setMuted(v) {
      muted = v;
      if (ac) { sfxBus.gain.value = v ? 0 : 0.5; musicBus.gain.value = v ? 0 : 0.22; }
    },
    suspend() { if (ac && ac.state === 'running') ac.suspend().catch(() => {}); },
  };
})(typeof window !== 'undefined' ? window : globalThis);
