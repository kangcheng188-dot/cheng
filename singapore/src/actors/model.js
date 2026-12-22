// Builds the small voxel models used by everything that moves.
import * as THREE from 'three';
import { Volume, meshVolume } from '../voxel.js';
import { voxelMaterial } from '../materials.js';

export function voxelModel(size, bounds, sculpt) {
  const vol = new Volume(...bounds);
  sculpt(vol);
  const out = meshVolume(vol, { size });
  return { geometry: out.opaque, glass: out.glass, voxels: out.voxels, material: voxelMaterial({ size }) };
}

export function modelMesh(model, shadows = true) {
  const mesh = new THREE.Mesh(model.geometry, model.material);
  mesh.castShadow = shadows;
  mesh.receiveShadow = true;
  if (model.glass) {
    const glass = new THREE.Mesh(model.glass, voxelMaterial({ size: 0.5, glass: true }));
    glass.renderOrder = 3;
    mesh.add(glass);
  }
  return mesh;
}

export function instanced(model, count, shadows = true) {
  const mesh = new THREE.InstancedMesh(model.geometry, model.material, count);
  mesh.castShadow = shadows;
  mesh.receiveShadow = true;
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  // Instances roam the whole island, so skip per-mesh culling.
  mesh.frustumCulled = false;
  return mesh;
}

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();

export function place(mesh, i, x, y, z, yaw = 0, pitch = 0, roll = 0, scale = 1) {
  _e.set(roll, yaw, pitch, 'YZX');
  _q.setFromEuler(_e);
  _m.compose(_p.set(x, y, z), _q, _s.set(scale, scale, scale));
  mesh.setMatrixAt(i, _m);
}

// Yaw/pitch for a model whose front faces +x.
export const yawOf = (dx, dz) => Math.atan2(-dz, dx);
export const pitchOf = (dx, dy, dz) => Math.atan2(dy, Math.hypot(dx, dz));
