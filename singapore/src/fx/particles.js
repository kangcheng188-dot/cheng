// A compact instanced-cube particle pool used for spray, smoke, wakes and sparks.
import * as THREE from 'three';

const box = new THREE.BoxGeometry(1, 1, 1);
const _m = new THREE.Matrix4();
const _c = new THREE.Color();

export class Particles {
  constructor(scene, capacity, material, { gravity = 0, drag = 0, fade = 'shrink', flat = 1, layer = 0 } = {}) {
    this.capacity = capacity;
    this.count = 0;
    this.gravity = gravity;
    this.drag = drag;
    this.fade = fade;
    this.flat = flat;
    // x y z vx vy vz age life size r g b
    this.data = new Float32Array(capacity * 12);
    this.mesh = new THREE.InstancedMesh(box, material, capacity);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 3), 3);
    this.mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
    this.mesh.layers.set(layer);
    scene.add(this.mesh);
    this.onDeath = null;
  }
  spawn(x, y, z, vx, vy, vz, life, size, color = 0xffffff, boost = 1) {
    if (this.count >= this.capacity) return;
    const d = this.data, o = this.count++ * 12;
    _c.set(color).multiplyScalar(boost);
    d[o] = x; d[o + 1] = y; d[o + 2] = z;
    d[o + 3] = vx; d[o + 4] = vy; d[o + 5] = vz;
    d[o + 6] = 0; d[o + 7] = life; d[o + 8] = size;
    d[o + 9] = _c.r; d[o + 10] = _c.g; d[o + 11] = _c.b;
  }
  update(dt) {
    const d = this.data;
    const keep = Math.max(0, 1 - this.drag * dt);
    const colors = this.mesh.instanceColor.array;
    let i = 0;
    while (i < this.count) {
      const o = i * 12;
      d[o + 6] += dt;
      if (d[o + 6] >= d[o + 7] || (this.floor !== undefined && d[o + 1] < this.floor && d[o + 4] < 0)) {
        if (this.onDeath) this.onDeath(d[o], d[o + 1], d[o + 2]);
        this.count--;
        d.copyWithin(o, this.count * 12, this.count * 12 + 12);
        continue;
      }
      d[o + 3] *= keep;
      d[o + 4] = d[o + 4] * keep + this.gravity * dt;
      d[o + 5] *= keep;
      d[o] += d[o + 3] * dt;
      d[o + 1] += d[o + 4] * dt;
      d[o + 2] += d[o + 5] * dt;
      const t = d[o + 6] / d[o + 7];
      let s = d[o + 8];
      if (this.fade === 'shrink') s *= 1 - t * t;
      else if (this.fade === 'puff') s *= (0.45 + t * 1.5) * (1 - t * t * t);
      else if (this.fade === 'wake') s *= (0.6 + t * 1.8) * (1 - t);
      else if (this.fade === 'spark') s *= t < 0.6 ? 1 : (1 - t) / 0.4;
      _m.makeScale(s, s * this.flat, s);
      _m.setPosition(d[o], d[o + 1], d[o + 2]);
      this.mesh.setMatrixAt(i, _m);
      colors[i * 3] = d[o + 9];
      colors[i * 3 + 1] = d[o + 10];
      colors[i * 3 + 2] = d[o + 11];
      i++;
    }
    this.mesh.count = this.count;
    this.mesh.instanceMatrix.needsUpdate = true;
    this.mesh.instanceColor.needsUpdate = true;
  }
}
