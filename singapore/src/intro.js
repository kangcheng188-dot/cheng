// The unboxing: a lacquered gift box lifts its lid, the walls fold away and
// the city drops into place block by block.
import * as THREE from 'three';
import { U } from './materials.js';
import { easeInOut, clamp, mulberry32 } from './util.js';

// Box extents, a little larger than the island and everything under it.
const BOX = { x0: -182, x1: 130, z0: -112, z1: 114, y0: -70, y1: 92 };

function artwork(w, h, variant) {
  const scale = 1024 / Math.max(w, h);
  const c = document.createElement('canvas');
  c.width = Math.round(w * scale);
  c.height = Math.round(h * scale);
  const g = c.getContext('2d');
  const W = c.width, H = c.height;
  const base = g.createLinearGradient(0, 0, W, H);
  base.addColorStop(0, '#8d1a26');
  base.addColorStop(0.5, '#a4232d');
  base.addColorStop(1, '#6d101d');
  g.fillStyle = base;
  g.fillRect(0, 0, W, H);
  // Faint Peranakan tile pattern.
  g.strokeStyle = 'rgba(255, 214, 140, 0.13)';
  g.lineWidth = 1.5;
  const tile = 54;
  for (let y = 0; y < H + tile; y += tile)
    for (let x = 0; x < W + tile; x += tile) {
      for (let k = 0; k < 4; k++) {
        g.beginPath();
        g.ellipse(x + Math.cos((k * Math.PI) / 2) * 13, y + Math.sin((k * Math.PI) / 2) * 13, 13, 6, (k * Math.PI) / 2, 0, Math.PI * 2);
        g.stroke();
      }
      g.strokeRect(x - tile / 2, y - tile / 2, tile, tile);
    }
  const gold = g.createLinearGradient(0, 0, W, H);
  gold.addColorStop(0, '#f7dc92');
  gold.addColorStop(0.45, '#c9983f');
  gold.addColorStop(0.7, '#ffe9ab');
  gold.addColorStop(1, '#b7832f');
  g.strokeStyle = gold;
  g.lineWidth = 12;
  g.strokeRect(22, 22, W - 44, H - 44);
  g.lineWidth = 3;
  g.strokeRect(42, 42, W - 84, H - 84);

  const serif = '"Iowan Old Style", "Palatino Linotype", Palatino, "Book Antiqua", Georgia, serif';
  g.fillStyle = gold;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const fit = (text, y, size, spacing = 0) => {
    g.font = `${size}px ${serif}`;
    if ('letterSpacing' in g) g.letterSpacing = `${spacing}px`;
    const width = g.measureText(text).width;
    if (width > W - 140) g.font = `${Math.floor((size * (W - 140)) / width)}px ${serif}`;
    g.fillText(text, W / 2 + spacing / 2, y);
  };
  if (variant === 'side') {
    fit('MARINA BAY', H / 2, H * 0.13, 14);
  } else {
    // Crescent and five stars.
    const cy = H * (variant === 'lid' ? 0.26 : 0.24), r = H * 0.085;
    g.beginPath();
    g.arc(W / 2 - r * 0.85, cy, r, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#9d202b';
    g.beginPath();
    g.arc(W / 2 - r * 0.42, cy, r * 0.86, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = gold;
    for (let i = 0; i < 5; i++) {
      const a = -Math.PI / 2 + (i * Math.PI * 2) / 5;
      const sx = W / 2 + r * 0.7 + Math.cos(a) * r * 0.55, sy = cy + Math.sin(a) * r * 0.55;
      g.beginPath();
      for (let k = 0; k < 10; k++) {
        const b = -Math.PI / 2 + (k * Math.PI) / 5, rr = k % 2 ? r * 0.08 : r * 0.2;
        g.lineTo(sx + Math.cos(b) * rr, sy + Math.sin(b) * rr);
      }
      g.fill();
    }
    fit('SINGAPORE', H * 0.49, H * 0.2, 16);
    fit('— IN A BOX —', H * 0.67, H * 0.09, 10);
    fit("VOXEL COLLECTOR'S EDITION  ·  No. 1965", H * 0.82, H * 0.045, 4);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

export function createIntro(scene, camera, controls, director, hooks) {
  const group = new THREE.Group();
  group.visible = false;
  scene.add(group);
  const W = BOX.x1 - BOX.x0, D = BOX.z1 - BOX.z0, H = BOX.y1 - BOX.y0;
  const cx = (BOX.x0 + BOX.x1) / 2, cz = (BOX.z0 + BOX.z1) / 2;
  const inside = () => new THREE.MeshBasicMaterial({ color: 0x1a1016, transparent: true, fog: false, side: THREE.BackSide });
  // Printed faces are unlit so the lettering stays legible in every weather.
  const printed = (w, h, variant) => new THREE.MeshBasicMaterial({ map: artwork(w, h, variant), transparent: true, fog: false });
  const edge = new THREE.MeshBasicMaterial({ color: 0xc9983f, transparent: true, fog: false });

  const panel = (w, h, variant) => {
    const holder = new THREE.Group();
    const front = new THREE.Mesh(new THREE.PlaneGeometry(w, h), printed(w, h, variant));
    const back = new THREE.Mesh(new THREE.PlaneGeometry(w, h), inside());
    holder.add(front, back);
    for (const [ew, eh, x, y] of [[w, 2.4, 0, h / 2], [w, 2.4, 0, -h / 2], [2.4, h, w / 2, 0], [2.4, h, -w / 2, 0]]) {
      const trim = new THREE.Mesh(new THREE.BoxGeometry(ew, eh, 2.4), edge);
      trim.position.set(x, y, 0);
      holder.add(trim);
    }
    return holder;
  };

  // Four walls, each hinged along the bottom edge.
  const walls = [
    [W, 'front', cx, BOX.z1, 0], [W, 'front', cx, BOX.z0, Math.PI],
    [D, 'side', BOX.x1, cz, Math.PI / 2], [D, 'side', BOX.x0, cz, -Math.PI / 2],
  ].map(([width, variant, x, z, yaw]) => {
    const hinge = new THREE.Group();
    hinge.position.set(x, BOX.y0, z);
    hinge.rotation.order = 'YXZ';
    hinge.rotation.y = yaw;
    const p = panel(width, H, variant);
    p.position.y = H / 2;
    hinge.add(p);
    group.add(hinge);
    return hinge;
  });
  const lid = panel(W + 6, D + 6, 'lid');
  lid.rotation.x = -Math.PI / 2;
  const lidHolder = new THREE.Group();
  lidHolder.add(lid);
  group.add(lidHolder);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(W, D), new THREE.MeshBasicMaterial({ color: 0x2a1620, transparent: true, fog: false }));
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(cx, BOX.y0, cz);
  group.add(floor);

  const materials = [];
  group.traverse((o) => { if (o.material) materials.push(o.material); });
  const setOpacity = (object, value) => object.traverse((o) => {
    if (o.material) {
      o.material.opacity = value;
      o.visible = value > 0.01;
    }
  });

  const rand = mulberry32(12);
  const confetti = Array.from({ length: 140 }, () => ({
    x: (rand() - 0.5) * W * 0.8, z: (rand() - 0.5) * D * 0.8, vx: (rand() - 0.5) * 40, vy: 55 + rand() * 75, vz: (rand() - 0.5) * 40,
    color: [0xf7dc92, 0xffffff, 0xff5a68][Math.floor(rand() * 3)],
  }));

  let t = -1, burst = false;
  const start = { target: new THREE.Vector3(cx, 8, cz), az: -32, el: 27, dist: 900 };
  const hero = { target: new THREE.Vector3(-12, 3, 4), az: -13, el: 29, dist: 405 };

  const finish = () => {
    t = -1;
    group.visible = false;
    U.uBuild.value = 2;
    hooks.progress(1);
    director.apply(hero);
    controls.enabled = true;
    hooks.done();
  };

  return {
    hero,
    get active() { return t >= 0; },
    start() {
      t = 0;
      burst = false;
      group.visible = true;
      lidHolder.position.set(cx, BOX.y1, cz);
      lidHolder.rotation.set(0, 0, 0);
      walls.forEach((w) => { w.rotation.x = 0; });
      materials.forEach((m) => { m.opacity = 1; });
      group.traverse((o) => { o.visible = true; });
      U.uBuild.value = 0;
      controls.enabled = false;
      director.cancel();
      director.apply(start);
      hooks.begin();
    },
    skip() { if (t >= 0) finish(); },
    update(dt, confettiPool) {
      if (t < 0) return;
      t += dt;
      // Lid: a little hop, then up and away.
      const lift = clamp((t - 1.5) / 2, 0, 1);
      const e = easeInOut(lift);
      lidHolder.position.set(cx - e * 40, BOX.y1 + Math.sin(clamp((t - 1.15) / 0.35, 0, 1) * Math.PI) * 5 + e * 190, cz - e * 190);
      lidHolder.rotation.set(-e * 1.15, 0, e * 0.22);
      setOpacity(lidHolder, 1 - clamp((lift - 0.55) / 0.45, 0, 1));
      const fold = clamp((t - 2.3) / 1.5, 0, 1);
      walls.forEach((w, i) => {
        const k = easeInOut(clamp(fold * 1.15 - i * 0.05, 0, 1));
        w.rotation.x = k * Math.PI * 0.62;
        setOpacity(w, 1 - clamp((fold - 0.45) / 0.55, 0, 1));
      });
      setOpacity(floor, 1 - clamp((t - 2.8) / 1.2, 0, 1));
      if (t > 2.35 && !burst) {
        burst = true;
        for (const p of confetti) confettiPool.spawn(cx + p.x * 0.5, 10, cz + p.z * 0.5, p.vx, p.vy, p.vz, 2.6, 2.4, p.color, 1.6);
      }
      const build = clamp((t - 2.3) / 5.2, 0, 1);
      U.uBuild.value = build * 1.32;
      hooks.progress(build);
      director.apply(director.blend(start, hero, clamp((t - 1.3) / 5.6, 0, 1), 0));
      if (t > 7.6) finish();
    },
  };
}
