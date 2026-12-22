// Camera choreography: smooth flights to landmarks and the guided tour.
import * as THREE from 'three';
import { easeInOut, clamp, lerp } from './util.js';
import { byId } from './landmarks.js';

const DEG = Math.PI / 180;

export function createDirector(camera, controls, actors) {
  const pose = () => {
    const offset = camera.position.clone().sub(controls.target);
    const dist = offset.length();
    return {
      target: controls.target.clone(),
      az: Math.atan2(offset.x, offset.z) / DEG,
      el: Math.asin(clamp(offset.y / dist, -1, 1)) / DEG,
      dist,
    };
  };
  const apply = (p) => {
    const a = p.az * DEG, e = p.el * DEG;
    controls.target.copy(p.target);
    camera.position.set(
      p.target.x + Math.sin(a) * Math.cos(e) * p.dist,
      p.target.y + Math.sin(e) * p.dist,
      p.target.z + Math.cos(a) * Math.cos(e) * p.dist,
    );
    camera.lookAt(controls.target);
  };
  // Blend two poses, turning the short way round and lifting over the skyline.
  const blend = (a, b, t, lift = 1) => {
    const e = easeInOut(clamp(t, 0, 1));
    const turn = ((((b.az - a.az) % 360) + 540) % 360) - 180;
    const arc = Math.sin(Math.PI * e) * lift;
    const travel = a.target.distanceTo(b.target);
    return {
      target: a.target.clone().lerp(b.target, e),
      az: a.az + turn * e,
      el: lerp(a.el, b.el, e) + arc * Math.min(14, travel * 0.12),
      dist: lerp(a.dist, b.dist, e) + arc * Math.min(60, travel * 0.45),
    };
  };

  const v = (x, y, z) => new THREE.Vector3(x, y, z);
  const shot = (id, title, text, look, from, to, dur = 7, follow = null) =>
    ({ id, title, text, look: v(...look), from, to, dur, follow });
  const L = (id) => byId.get(id);
  const SHOTS = [
    shot('overview', 'Singapore in a Box', 'One island city, built voxel by voxel.', [-10, 8, 4], [-42, 24, 420], [-8, 29, 330], 8),
    shot('merlion', L('merlion').name, L('merlion').note, [-19, 12, 7], [58, 9, 52], [14, 14, 46], 7),
    shot('mbs', L('mbs').name, L('mbs').note, [28, 29, -44], [-34, 11, 138], [20, 19, 122], 8),
    shot('skypark', L('skypark').name, L('skypark').note, [28, 59, -46], [-72, 25, 76], [18, 34, 66], 8),
    shot('artscience', L('artscience').name, L('artscience').note, [31, 10, -17], [-58, 27, 60], [-6, 34, 56], 6.5),
    shot('gardens', L('gardens').name, L('gardens').note, [78, 19, -9], [62, 9, 82], [10, 17, 70], 8),
    shot('cloudforest', 'The Glass Conservatories', 'Flower Dome and Cloud Forest, side by side.', [77, 9, 44], [62, 33, 96], [14, 26, 88], 7),
    shot('flyer', L('flyer').name, L('flyer').note, [80, 30, -48], [-44, 5, 104], [6, 16, 96], 7),
    shot('esplanade', L('esplanade').name, L('esplanade').note, [-14, 7, -46], [-46, 30, 64], [4, 36, 56], 6),
    shot('cbd', L('cbd').name, L('cbd').note, [-66, 28, -28], [58, 16, 150], [14, 28, 128], 8),
    shot('shophouses', L('shophouses').name, L('shophouses').note, [-61, 8, 29], [-30, 18, 54], [22, 16, 48], 7),
    shot('hawker', L('hawker').name, L('hawker').note, [-60, 6, 66], [34, 30, 56], [-18, 36, 48], 7),
    shot('train', L('train').name, L('train').note, [0, 12, 0], [34, 18, 46], [-30, 22, 52], 9, 'train'),
    shot('boats', L('boats').name, L('boats').note, [0, 3, 0], [-40, 24, 42], [30, 20, 38], 8, 'boat'),
    shot('sentosa', L('sentosa').name, L('sentosa').note, [-144, 7, 56], [-62, 22, 96], [-14, 28, 80], 7),
    shot('finale', 'Majulah Singapura', 'Onward, Singapore.', [-6, 16, 0], [26, 17, 300], [-18, 26, 360], 10),
  ];

  let flight = null, tour = null;
  const api = {
    onShot: null,
    onTourEnd: null,
    get touring() { return !!tour; },
    get busy() { return !!(tour || flight); },
    get shots() { return SHOTS; },
    pose,
    apply,
    blend,
    flyTo(look, [az, el, dist], duration = 1.9) {
      tour && api.stopTour();
      flight = { from: pose(), to: { target: v(...look), az, el, dist }, t: 0, duration };
    },
    startTour(index = 0) {
      flight = null;
      tour = { i: index, t: 0, from: pose() };
      controls.enabled = true;
      api.onShot?.(SHOTS[index], index, SHOTS.length);
    },
    stopTour() {
      if (!tour) return;
      tour = null;
      api.onTourEnd?.();
    },
    cancel() {
      flight = null;
      api.stopTour();
    },
    update(dt) {
      if (tour) {
        const s = SHOTS[tour.i];
        tour.t += dt;
        const k = clamp(tour.t / (s.dur + 2.4), 0, 1);
        const target = s.look.clone();
        if (s.follow === 'train') target.copy(actors.train.position).setY(actors.train.position.y + 2);
        if (s.follow === 'boat') target.copy(actors.boats.spheres[0].center).setY(3);
        const current = {
          target,
          az: lerp(s.from[0], s.to[0], k),
          el: lerp(s.from[1], s.to[1], k),
          dist: lerp(s.from[2], s.to[2], k),
        };
        const t = tour.t / 3;
        apply(t < 1 ? blend(tour.from, current, t) : current);
        if (tour.t >= s.dur + 2.4) {
          tour.i++;
          if (tour.i >= SHOTS.length) return api.stopTour();
          tour.t = 0;
          tour.from = pose();
          api.onShot?.(SHOTS[tour.i], tour.i, SHOTS.length);
        }
      } else if (flight) {
        flight.t += dt / flight.duration;
        apply(blend(flight.from, flight.to, flight.t));
        if (flight.t >= 1) flight = null;
      }
    },
  };
  return api;
}
