// A finer-grained sculpture placed into the world (default: half-size voxels).
import { Volume } from '../voxel.js';

export function sculpt(ctx, { origin, size = 0.5, bounds, tag = 0 }) {
  const vol = new Volume(...bounds);
  vol.tag = tag;
  ctx.models.push({ vol, size, origin });
  return vol;
}
