// Runs every builder, then turns the volumes into meshes.
import * as THREE from 'three';
import { meshVolume } from '../voxel.js';
import { voxelMaterial, assemblyDepthMaterial } from '../materials.js';
import { createContext, WORLD } from './context.js';
import { buildTerrain } from './terrain.js';
import { buildMBS } from './mbs.js';
import { buildCBD } from './cbd.js';
import { buildGardens } from './gardens.js';
import { buildIcons } from './icons.js';
import { buildHeritage } from './heritage.js';
import { buildInfrastructure } from './infrastructure.js';
import { buildNature } from './nature.js';
import { buildPlaque, buildFlag } from './plaque.js';

const nextFrame = () => new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)));

export async function buildWorld(scene, progress) {
  const ctx = createContext();
  const steps = [
    ['Raising the island', buildTerrain],
    ['Stacking the skyline', (c) => { buildMBS(c); buildCBD(c); }],
    ['Growing Supertrees', buildGardens],
    ['Carving the Merlion', buildIcons],
    ['Painting shophouses', buildHeritage],
    ['Laying rails and bridges', buildInfrastructure],
    ['Planting palms', (c) => { buildFlag(c); buildNature(c); buildPlaque(c); }],
  ];
  for (let i = 0; i < steps.length; i++) {
    progress(steps[i][0], (i / (steps.length + 3)));
    await nextFrame();
    steps[i][1](ctx);
  }

  const group = new THREE.Group();
  scene.add(group);
  let voxels = 0;
  const addMesh = (geo, size, glass, origin) => {
    if (!geo) return;
    const mesh = new THREE.Mesh(geo, voxelMaterial({ size, assemble: true, glass }));
    mesh.position.set(...origin);
    mesh.castShadow = !glass;
    mesh.receiveShadow = true;
    if (!glass) mesh.customDepthMaterial = assemblyDepthMaterial();
    else mesh.renderOrder = 3;
    // Voxels drop in from above during the build-up, so pad the culling sphere.
    geo.boundingSphere.radius += 30;
    mesh.matrixAutoUpdate = false;
    mesh.updateMatrix();
    group.add(mesh);
  };

  // The main grid is meshed in square regions so off-screen parts are culled.
  const REGION = 76;
  const regions = [];
  for (let z = WORLD.z0; z <= WORLD.z1; z += REGION)
    for (let x = WORLD.x0; x <= WORLD.x1; x += REGION) regions.push([x, z, x + REGION - 1, z + REGION - 1]);
  for (let i = 0; i < regions.length; i++) {
    if (i % 3 === 0) {
      progress('Setting voxels', (steps.length + (i / regions.length) * 2) / (steps.length + 3));
      await nextFrame();
    }
    const out = meshVolume(ctx.vol, { region: regions[i], lights: ctx.lights, assemble: true });
    voxels += out.voxels;
    addMesh(out.opaque, 1, false, [0, 0, 0]);
    addMesh(out.glass, 1, true, [0, 0, 0]);
  }
  progress('Polishing details', (steps.length + 2.2) / (steps.length + 3));
  await nextFrame();
  for (const m of ctx.models) {
    const out = meshVolume(m.vol, { size: m.size, origin: m.origin, lights: ctx.lights, assemble: true });
    voxels += out.voxels;
    addMesh(out.opaque, m.size, false, m.origin);
    addMesh(out.glass, m.size, true, m.origin);
  }
  return { ctx, group, voxels };
}

// Walks a ray through one voxel grid and returns the first tagged hit.
function marchVolume(vol, size, origin, ro, rd, maxDist) {
  const o = [(ro.x - origin[0]) / size, (ro.y - origin[1]) / size, (ro.z - origin[2]) / size];
  const d = [rd.x, rd.y, rd.z];
  const lo = [vol.x0, vol.y0, vol.z0], hi = [vol.x0 + vol.sx, vol.y0 + vol.sy, vol.z0 + vol.sz];
  let t0 = 0, t1 = maxDist / size;
  for (let a = 0; a < 3; a++) {
    const inv = 1 / (d[a] || 1e-9);
    let ta = (lo[a] - o[a]) * inv, tb = (hi[a] - o[a]) * inv;
    if (ta > tb) [ta, tb] = [tb, ta];
    t0 = Math.max(t0, ta);
    t1 = Math.min(t1, tb);
  }
  if (t0 > t1) return null;
  const p = [0, 1, 2].map((a) => o[a] + d[a] * (t0 + 1e-4));
  const cell = p.map(Math.floor);
  const step = d.map((v) => (v > 0 ? 1 : -1));
  const delta = d.map((v) => Math.abs(1 / (v || 1e-9)));
  const next = [0, 1, 2].map((a) => t0 + (step[a] > 0 ? cell[a] + 1 - p[a] : p[a] - cell[a]) * delta[a]);
  let t = t0;
  while (t <= t1) {
    if (vol.get(cell[0], cell[1], cell[2])) return { t: t * size, tag: vol.tagAt(cell[0], cell[1], cell[2]) };
    const a = next[0] < next[1] ? (next[0] < next[2] ? 0 : 2) : next[1] < next[2] ? 1 : 2;
    cell[a] += step[a];
    t = next[a];
    next[a] += delta[a];
  }
  return null;
}

// Nearest static voxel under a ray, across the world grid and all sculptures.
export function pickStatic(ctx, ray) {
  let best = marchVolume(ctx.vol, 1, [0, 0, 0], ray.origin, ray.direction, 2000);
  for (const m of ctx.models) {
    const hit = marchVolume(m.vol, m.size, m.origin, ray.origin, ray.direction, best ? best.t : 2000);
    if (hit && (!best || hit.t < best.t)) best = hit;
  }
  return best;
}
