// Everything small that drifts: the Merlion's jet, spray, wakes, kitchen smoke,
// contrails and opening confetti.
import * as THREE from 'three';
import { Particles } from './particles.js';
import { showColor, showPhase } from '../materials.js';
import { MERLION_MOUTH } from '../world/icons.js';
import { STEAM_SPOTS, SATAY_SPOTS } from '../world/heritage.js';
import { WATER_Y, GROUND_Y, CLOUD_FOREST } from '../world/layout.js';

export function createAmbient(life, scene) {
  const water = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.25, emissive: 0x3d5c66 });
  const foam = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.6, transparent: true, opacity: 0.72, depthWrite: false });
  const fume = new THREE.MeshLambertMaterial({ color: 0xffffff, transparent: true, opacity: 0.34, depthWrite: false });
  const trail = new THREE.MeshLambertMaterial({ color: 0xffffff, emissive: 0x555555, transparent: true, opacity: 0.55, depthWrite: false });
  const drop = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.55, depthWrite: false });
  const paper = new THREE.MeshBasicMaterial({ color: 0xffffff, fog: false });

  const jet = new Particles(life, 700, water, { gravity: -14, fade: 'none' });
  jet.floor = WATER_Y;
  const spray = new Particles(life, 900, water, { gravity: -15, drag: 0.6, fade: 'shrink' });
  const wake = new Particles(life, 500, foam, { fade: 'wake', flat: 0.12 });
  const smoke = new Particles(life, 260, fume, { fade: 'puff', drag: 0.25 });
  const contrail = new Particles(life, 1400, trail, { fade: 'puff' });
  const splashes = new Particles(scene, 400, drop, { fade: 'wake', flat: 0.15, layer: 1 });
  const confetti = new Particles(scene, 200, paper, { gravity: -46, drag: 0.55, fade: 'spark', flat: 0.3 });

  jet.onDeath = (x, y, z) => {
    for (let i = 0; i < 2; i++) {
      spray.spawn(x + (Math.random() - 0.5), WATER_Y + 0.1, z + (Math.random() - 0.5) * 1.6,
        (Math.random() - 0.3) * 4, 2 + Math.random() * 4.5, (Math.random() - 0.5) * 4, 0.55 + Math.random() * 0.3, 0.32 + Math.random() * 0.25, 0xeefcff);
    }
    if (Math.random() < 0.1) wake.spawn(x, WATER_Y + 0.03, z, (Math.random() - 0.5) * 2, 0, (Math.random() - 0.5) * 2, 1.4, 0.55);
  };

  let jetAcc = 0, fallAcc = 0, smokeAcc = 0;
  const tint = new THREE.Color(), glow = new THREE.Color();
  return {
    wake, smoke: contrail, splashes, confetti, spray,
    update(dt, time, env) {
      jetAcc += dt * 280;
      const [mx, my, mz] = MERLION_MOUTH;
      const born = Math.floor(jetAcc);
      for (let i = 0; i < born; i++) {
        const age = ((i + Math.random()) / born) * dt;
        const vx = 9.6 + (Math.random() - 0.5) * 1.3, vy = 3.4 + (Math.random() - 0.5) * 1.1;
        const vz = (Math.random() - 0.5) * 0.9 - env.wind * env.rain * 1.2;
        jet.spawn(mx + vx * age, my + vy * age - 7 * age * age + (Math.random() - 0.5) * 0.25, mz + vz * age + (Math.random() - 0.5) * 0.3,
          vx, vy - 14 * age, vz, 3, 0.24 + Math.random() * 0.3, Math.random() > 0.55 ? 0xbfe9fa : Math.random() > 0.4 ? 0xe4f8ff : 0xffffff);
      }
      jetAcc -= born;
      // The jet picks up the colours of the night show.
      glow.set(0x33525c).lerp(showColor(showPhase(time, -20, 12), tint).multiplyScalar(0.9), env.night * env.night * (1 - env.rain));
      water.emissive.copy(glow);

      fallAcc += dt * 45;
      const D = CLOUD_FOREST;
      while (fallAcc > 1) {
        fallAcc -= 1;
        spray.spawn(D.x + 0.25 + (Math.random() - 0.5) * 1.2, GROUND_Y + 15.5, D.z + 2.6,
          (Math.random() - 0.5) * 0.3, -1.5 - Math.random(), 2.7 + Math.random() * 0.3, 0.95, 0.34, 0xdff6ff);
      }

      smokeAcc += dt;
      if (smokeAcc > 0.16) {
        smokeAcc = 0;
        for (const [x, y, z] of SATAY_SPOTS) {
          contrailSafe(x + (Math.random() - 0.5) * 3, y + 0.3, z, 0xb9b2aa, 0.8, 2.6);
        }
        const s = STEAM_SPOTS[Math.floor(Math.random() * STEAM_SPOTS.length)];
        if (s) contrailSafe(s[0], s[1], s[2], 0xf4f4f4, 0.55, 2);
      }
      for (const p of [jet, spray, wake, smoke, contrail, splashes, confetti]) p.update(dt);
    },
    updateConfetti(dt) { confetti.update(dt); },
  };
  function contrailSafe(x, y, z, color, size, lifetime) {
    smoke.spawn(x, y, z, 0.3 + Math.random() * 0.4, 1.5 + Math.random(), (Math.random() - 0.5) * 0.5, lifetime, size, color);
  }
}
