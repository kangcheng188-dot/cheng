// The four selectable environments and the smooth cross-fade between them.
import * as THREE from 'three';
import { easeInOut } from './util.js';

export const ENVIRONMENTS = {
  morning: {
    name: 'Tropical Morning',
    sunDir: [0.56, 0.6, 0.57], sunColor: 0xfff0d2, sunIntensity: 2.7,
    hemiSky: 0xbfe2ff, hemiGround: 0x8a7a5c, hemi: 0.72, envIntensity: 0.5,
    zenith: 0x2474cc, horizon: 0xbfe6f4, bottom: 0x2f74b4, sea: 0xe4f4ff, cloudTint: 0xffffff,
    skySun: 0xfff2cf, glow: 0x000000, disc: 1, moon: 0, stars: 0, cloud: 0.34,
    fog: 0xbfe0ee, fogDensity: 0.00072,
    exposure: 0.95, bloom: 0.34, threshold: 1.15, saturation: 1.12, contrast: 1.05, tint: 0xffffff,
    night: 0, wet: 0, wind: 0.22, rain: 0,
    waterDeep: 0x0b566f, waterShallow: 0x2bb5ae, glint: 0x9fb4b0,
    cloudColor: 0xffffff, cloudGlow: 0x2a3440, fall: 0x52c4cc, foam: 0xf2feff,
  },
  golden: {
    name: 'Golden Hour',
    sunDir: [-0.8, 0.33, 0.5], sunColor: 0xffb257, sunIntensity: 3.5,
    hemiSky: 0x9fb2ee, hemiGround: 0x7c5c46, hemi: 0.68, envIntensity: 0.5,
    zenith: 0x4668b4, horizon: 0xffc57e, bottom: 0x55669e, sea: 0xf6bd90, cloudTint: 0xffd3a4,
    skySun: 0xffca74, glow: 0x241004, disc: 1.15, moon: 0, stars: 0.04, cloud: 0.4,
    fog: 0xe3ae84, fogDensity: 0.00055,
    exposure: 0.92, bloom: 0.34, threshold: 1.25, saturation: 1.08, contrast: 1.07, tint: 0xfff8ee,
    night: 0.2, wet: 0, wind: 0.2, rain: 0,
    waterDeep: 0x174a6c, waterShallow: 0x3c9c98, glint: 0xffc27a,
    cloudColor: 0xffe0bc, cloudGlow: 0x3a241c, fall: 0x6fb0bc, foam: 0xffedd6,
  },
  night: {
    name: 'Neon Night',
    sunDir: [-0.42, 0.68, 0.46], sunColor: 0x8fb0ff, sunIntensity: 0.85,
    hemiSky: 0x5263bc, hemiGround: 0x5c3c92, hemi: 0.95, envIntensity: 0.55,
    zenith: 0x050a22, horizon: 0x372470, bottom: 0x151a48, sea: 0x3b4288, cloudTint: 0x2c2b5c,
    skySun: 0xdfe8ff, glow: 0x2a0f3c, disc: 1, moon: 1, stars: 1, cloud: 0.26,
    fog: 0x171435, fogDensity: 0.00085,
    exposure: 1.05, bloom: 0.82, threshold: 0.92, saturation: 1.1, contrast: 1.03, tint: 0xf4f4ff,
    night: 1, wet: 0, wind: 0.18, rain: 0,
    waterDeep: 0x06152c, waterShallow: 0x0d3550, glint: 0x35508a,
    cloudColor: 0x5a62a8, cloudGlow: 0x221c4c, fall: 0x1d4d78, foam: 0x7fb4e0,
  },
  storm: {
    name: 'Tropical Thunderstorm',
    sunDir: [0.25, 0.9, 0.36], sunColor: 0xb4c6da, sunIntensity: 1.25,
    hemiSky: 0xa9bfd4, hemiGround: 0x454a50, hemi: 1.4, envIntensity: 0.72,
    zenith: 0x1a232f, horizon: 0x5a6977, bottom: 0x252e38, sea: 0x556270, cloudTint: 0x46525f,
    skySun: 0x8d9bab, glow: 0x000000, disc: 0, moon: 0, stars: 0, cloud: 0.98,
    fog: 0x53646f, fogDensity: 0.00135,
    exposure: 1.12, bloom: 0.6, threshold: 1.0, saturation: 0.86, contrast: 1.04, tint: 0xeaf2fa,
    night: 0.55, wet: 1, wind: 1, rain: 1,
    waterDeep: 0x13303a, waterShallow: 0x2c5a62, glint: 0x000000,
    cloudColor: 0x596574, cloudGlow: 0x0b0f15, fall: 0x4b7884, foam: 0xbfd3dc,
  },
};

const COLOR_KEYS = ['sunColor', 'hemiSky', 'hemiGround', 'zenith', 'horizon', 'bottom', 'sea', 'cloudTint', 'skySun', 'glow',
  'fog', 'tint', 'waterDeep', 'waterShallow', 'glint', 'cloudColor', 'cloudGlow', 'fall', 'foam'];
const NUMBER_KEYS = ['sunIntensity', 'hemi', 'envIntensity', 'disc', 'stars', 'cloud', 'fogDensity', 'exposure', 'bloom',
  'threshold', 'saturation', 'contrast', 'night', 'wet', 'wind', 'rain'];

function expand(preset) {
  const s = { sunDir: new THREE.Vector3(...preset.sunDir).normalize(), moon: preset.moon };
  for (const k of COLOR_KEYS) s[k] = new THREE.Color(preset[k]);
  for (const k of NUMBER_KEYS) s[k] = preset[k];
  return s;
}

export class Environment {
  constructor(initial = 'morning') {
    this.key = initial;
    this.state = expand(ENVIRONMENTS[initial]);
    this.from = expand(ENVIRONMENTS[initial]);
    this.to = expand(ENVIRONMENTS[initial]);
    this.t = 1;
    this.duration = 2.4;
    this.dirty = true;
  }
  set(key, instant = false) {
    if (!ENVIRONMENTS[key] || (key === this.key && !instant)) return;
    this.key = key;
    for (const k of COLOR_KEYS) this.from[k].copy(this.state[k]);
    for (const k of NUMBER_KEYS) this.from[k] = this.state[k];
    this.from.sunDir.copy(this.state.sunDir);
    this.to = expand(ENVIRONMENTS[key]);
    this.t = instant ? 0.9999 : 0;
    this.dirty = true;
  }
  // Returns true while anything is still changing.
  update(dt) {
    if (this.t >= 1) return false;
    this.t = Math.min(1, this.t + dt / this.duration);
    const e = easeInOut(this.t);
    const s = this.state;
    for (const k of COLOR_KEYS) s[k].lerpColors(this.from[k], this.to[k], e);
    for (const k of NUMBER_KEYS) s[k] = this.from[k] + (this.to[k] - this.from[k]) * e;
    s.sunDir.lerpVectors(this.from.sunDir, this.to.sunDir, e).normalize();
    if (e > 0.5) s.moon = this.to.moon;
    return true;
  }
}
