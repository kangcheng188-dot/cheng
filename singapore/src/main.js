import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { U, showColor, showPhase } from './materials.js';
import { buildWorld, pickStatic } from './world/build.js';
import { createTraffic, createTrain, createFlyer, createCableCars } from './actors/transport.js';
import { createBoats } from './actors/boats.js';
import { createPeople } from './actors/people.js';
import { createAircraft, createBirds, createClouds } from './actors/skies.js';
import { createSky } from './fx/sky.js';
import { createWater, createWaterfall } from './fx/water.js';
import { createRain, createLightning } from './fx/weather.js';
import { createBeams, createFireworks } from './fx/show.js';
import { createAmbient } from './fx/ambient.js';
import { createPostFX } from './fx/postfx.js';
import { Environment } from './env.js';
import { createDirector } from './director.js';
import { createIntro } from './intro.js';
import { createAudio } from './audio.js';
import { createUI } from './ui.js';
import { byTag, viewPosition } from './landmarks.js';
import { WATER_Y } from './world/layout.js';
import { clamp } from './util.js';

const params = new URLSearchParams(location.search);
const $ = (id) => document.getElementById(id);

function progress(text, fraction) {
  $('loader-text').textContent = text;
  $('loader-fill').style.width = `${Math.round(fraction * 100)}%`;
}

async function main() {
  const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
  renderer.domElement.className = 'view';
  renderer.domElement.tabIndex = 0;
  document.body.prepend(renderer.domElement);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;
  renderer.info.autoReset = false;

  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0xffffff, 0.001);
  const camera = new THREE.PerspectiveCamera(30, window.innerWidth / window.innerHeight, 2, 2600);
  camera.layers.enable(1);

  const sun = new THREE.DirectionalLight(0xffffff, 2);
  sun.castShadow = true;
  const shadowSize = renderer.capabilities.maxTextureSize >= 4096 ? 4096 : 2048;
  sun.shadow.mapSize.set(shadowSize, shadowSize);
  Object.assign(sun.shadow.camera, { left: -200, right: 200, top: 155, bottom: -155, near: 80, far: 780 });
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.3;
  sun.shadow.radius = 2.2;
  sun.target.position.set(-18, 0, 2);
  const hemi = new THREE.HemisphereLight(0xffffff, 0x444444, 0.7);
  // Coloured pools of light that follow the night show.
  const showLights = [[79, 16, -6, 1], [28, 12, -28, 0.8], [-17, 14, 12, 0.7], [80, 16, -34, 0.9]].map(([x, y, z, power]) => {
    const light = new THREE.PointLight(0xffffff, 0, 70, 2);
    light.position.set(x, y, z);
    scene.add(light);
    return { light, x, y, power };
  });
  const burstLight = new THREE.PointLight(0xffffff, 0, 240, 1.7);
  scene.add(sun, sun.target, hemi, burstLight);

  const world = await buildWorld(scene, progress);
  progress('Waking the city', 0.93);
  await new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)));

  const sky = createSky(renderer, scene);
  const water = createWater(renderer, scene);
  const life = new THREE.Group();
  scene.add(life);
  const ambient = createAmbient(life, scene);
  const traffic = createTraffic(life);
  const train = createTrain(life);
  const flyer = createFlyer(life);
  const cable = createCableCars(life);
  const boats = createBoats(life, ambient.wake);
  const people = createPeople(life);
  const aircraft = createAircraft(life, ambient.smoke);
  const birds = createBirds(life);
  const clouds = createClouds(scene);
  const waterfall = createWaterfall(life, ambient.spray);
  const rain = createRain(scene, ambient.splashes);
  const lightning = createLightning(scene);
  const beams = createBeams(life);
  const fireworks = createFireworks(life, burstLight);
  const post = createPostFX(renderer);
  const audio = createAudio();
  lightning.onStrike = (distance) => audio.thunder(distance);
  fireworks.onBurst = () => audio.boom();

  const voxels = [world, traffic, train, flyer, cable, boats, people, aircraft, birds, clouds, fireworks]
    .reduce((sum, part) => sum + part.voxels, 0);

  const controls = new OrbitControls(camera, renderer.domElement);
  Object.assign(controls, {
    enableDamping: true, dampingFactor: 0.07, minDistance: 16, maxDistance: 760,
    maxPolarAngle: Math.PI * 0.64, screenSpacePanning: true, autoRotateSpeed: 0.55, zoomToCursor: false,
    rotateSpeed: 0.75, panSpeed: 0.8,
  });

  const director = createDirector(camera, controls, { train, boats });
  const env = new Environment(params.get('env') || 'morning');
  const state = {
    rotate: params.has('rotate'), labels: !params.has('nolabels'), lens: !params.has('nolens'),
    sound: false, stats: params.has('stats'), hidden: false,
  };

  // --- Intro -------------------------------------------------------------
  let waterRise = 0;
  const setBuild = (t) => {
    life.visible = t > 0.93;
    waterRise = clamp((t - 0.3) / 0.35, 0, 1);
    water.mesh.visible = waterRise > 0;
    water.mesh.position.y = (waterRise - 1) * 3.6;
  };
  const intro = createIntro(scene, camera, controls, director, {
    begin() {
      document.body.classList.add('intro');
      ui.select(null);
    },
    progress: setBuild,
    done() {
      document.body.classList.remove('intro');
      controls.autoRotate = state.rotate;
    },
  });

  // --- Actions -----------------------------------------------------------
  const resetView = (instant) => {
    const h = intro.hero;
    const look = [h.target.x, h.target.y, h.target.z];
    if (instant) director.apply(h);
    else director.flyTo(look, [h.az, h.el, h.dist]);
  };
  const liveAnchor = new THREE.Vector3();
  const moving = {
    otters: () => liveAnchor.copy(boats.otterSpheres[0].center),
    boats: () => liveAnchor.copy(boats.spheres[selectedIndex % boats.spheres.length].center),
    train: () => liveAnchor.copy(train.position).setY(train.position.y + 2),
  };
  let selectedIndex = 0;

  const actions = {
    setEnvironment(key) {
      env.set(key);
      ui.setEnvironment(env.key);
    },
    tour() {
      intro.skip();
      ui.select(null);
      controls.autoRotate = false;
      director.startTour();
    },
    endTour() { director.stopTour(); },
    setRotate(on) {
      state.rotate = on;
      ui.inputs.rotate.checked = on;
      controls.autoRotate = on;
    },
    setLabels(on) { state.labels = on; ui.inputs.labels.checked = on; },
    setLens(on) { state.lens = on; },
    setSound(on) { state.sound = on; ui.inputs.sound.checked = on; audio.setEnabled(on); },
    setStats(on) { state.stats = on; ui.inputs.stats.checked = on; ui.setStatsVisible(on); },
    fireworks() { fireworks.celebrate(12); },
    flypast() { aircraft.flypast(); },
    unbox() {
      director.cancel();
      controls.autoRotate = false;
      intro.start();
    },
    reset() { resetView(false); },
    setHidden(on) {
      state.hidden = on;
      ui.setHidden(on);
      ui.hover(null);
    },
    select(landmark, point, fly) {
      audio.pop();
      ui.select(landmark, point);
      if (landmark && fly) actions.visit(landmark);
    },
    visit(landmark) {
      let look = landmark.look;
      if (moving[landmark.id]) {
        const p = moving[landmark.id]();
        look = [p.x, p.y, p.z];
      }
      director.flyTo(look, landmark.view);
    },
  };

  const ui = createUI(actions, state);
  ui.setEnvironment(env.key);
  director.onShot = (shot, i, n) => ui.caption(shot, i, n);
  director.onTourEnd = () => {
    ui.caption(null);
    controls.autoRotate = state.rotate;
  };

  // --- Picking -----------------------------------------------------------
  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const tmp = new THREE.Vector3();
  function pick(x, y) {
    ndc.set((x / window.innerWidth) * 2 - 1, -(y / window.innerHeight) * 2 + 1);
    raycaster.setFromCamera(ndc, camera);
    const ray = raycaster.ray;
    let best = pickStatic(world.ctx, ray);
    if (best) best.point = ray.at(best.t, new THREE.Vector3());
    const groups = [[19, boats.otterSpheres], [20, boats.spheres], [21, train.spheres], [6, flyer.spheres], [16, cable.spheres]];
    for (const [tag, spheres] of groups) {
      spheres.forEach((s, index) => {
        const d2 = ray.distanceSqToPoint(s.center);
        if (d2 > s.radius * s.radius) return;
        const t = tmp.subVectors(s.center, ray.origin).dot(ray.direction) - Math.sqrt(s.radius * s.radius - d2);
        if (t > 0 && (!best || t < best.t)) best = { t, tag, index, point: s.center.clone().setY(s.center.y + s.radius * 0.6) };
      });
    }
    return best;
  }

  const canvas = renderer.domElement;
  let down = null, lastHover = 0, lastTap = 0;
  canvas.addEventListener('pointerdown', (e) => {
    canvas.focus({ preventScroll: true });
    if (intro.active) { intro.skip(); return; }
    if (director.busy) {
      director.cancel();
      controls.autoRotate = state.rotate;
    }
    down = e.isPrimary ? { x: e.clientX, y: e.clientY, t: e.timeStamp, button: e.button } : null;
    ui.hover(null);
  }, { capture: true });
  canvas.addEventListener('pointerup', (e) => {
    if (!down || !e.isPrimary) return;
    const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y);
    // Timed from the input events themselves, so a slow frame cannot swallow a tap.
    const quick = e.timeStamp - down.t < 500 && moved < 9 && down.button === 0;
    down = null;
    if (!quick) return;
    if (state.hidden) {
      if (e.timeStamp - lastTap < 400) actions.setHidden(false);
      lastTap = e.timeStamp;
      return;
    }
    const tagged = ui.labelAt(e.clientX, e.clientY);
    if (tagged) {
      actions.select(tagged, null, true);
      return;
    }
    const hit = pick(e.clientX, e.clientY);
    const landmark = hit && byTag.get(hit.tag);
    selectedIndex = hit?.index ?? 0;
    if (landmark) actions.select(landmark, hit.point, false);
    else ui.select(null);
  });
  canvas.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse' || down || intro.active || state.hidden || director.touring) return;
    const now = performance.now();
    if (now - lastHover < 90) return;
    lastHover = now;
    if (ui.labelAt(e.clientX, e.clientY)) {
      canvas.style.cursor = 'pointer';
      ui.hover(null);
      return;
    }
    const hit = pick(e.clientX, e.clientY);
    const landmark = hit && byTag.get(hit.tag);
    canvas.style.cursor = landmark ? 'pointer' : 'grab';
    ui.hover(landmark?.name, e.clientX, e.clientY);
  });
  canvas.addEventListener('pointerleave', () => ui.hover(null));
  canvas.addEventListener('wheel', () => {
    if (director.busy) director.cancel();
  }, { capture: true, passive: true });

  const envKeys = ['morning', 'golden', 'night', 'storm'];
  window.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (intro.active) { intro.skip(); return; }
    const k = e.key.toLowerCase();
    if (k >= '1' && k <= '4') actions.setEnvironment(envKeys[+k - 1]);
    else if (k === 'h') actions.setHidden(!state.hidden);
    else if (k === 't') director.touring ? actions.endTour() : actions.tour();
    else if (k === 'r') actions.setRotate(!state.rotate);
    else if (k === 'l') actions.setLabels(!state.labels);
    else if (k === 's') actions.setStats(!state.stats);
    else if (k === 'f') actions.fireworks();
    else if (k === 'm') actions.setSound(!state.sound);
    else if (k === 'escape') {
      if (director.touring) actions.endTour();
      else if (state.hidden) actions.setHidden(false);
      else ui.select(null);
    }
  });

  // --- Sizing and adaptive quality --------------------------------------
  const native = Math.min(window.devicePixelRatio || 1, 1.75);
  const ratios = [...new Set([native, Math.min(native, 1.35), 1, 0.8])];
  let level = 0;
  function resize() {
    const w = window.innerWidth, h = window.innerHeight;
    const ratio = ratios[level];
    camera.aspect = w / h;
    // Narrow screens widen the lens a little and stand a little further back to fit the island.
    const tight = Math.max(1, 1.5 / ((w - ui.inset) / h));
    const widen = Math.min(2, tight ** 0.75);
    camera.fov = 2 * THREE.MathUtils.RAD2DEG * Math.atan(Math.tan(15 * THREE.MathUtils.DEG2RAD) * widen);
    intro.hero.dist = 405 * Math.min(1.55, tight / widen);
    // ...and look down more steeply in portrait, so the island fills more of the height.
    intro.hero.el = 29 + Math.min(14, (tight - 1) * 7);
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(ratio);
    renderer.setSize(w, h);
    post.setSize(Math.round(w * ratio), Math.round(h * ratio));
    water.resize(w * ratio * 0.5, h * ratio * 0.5);
  }
  window.addEventListener('resize', resize);
  resize();

  // Slide the picture across so the open panel never hides the island.
  let shift = 0, shiftKey = '';
  function frameView(dt) {
    const w = window.innerWidth, h = window.innerHeight;
    const clear = state.hidden || intro.active || director.touring;
    const want = clear ? 0 : ui.inset * 0.62;
    shift += (want - shift) * Math.min(1, dt * 4);
    if (Math.abs(want - shift) < 0.5) shift = want;
    const key = `${w}x${h}:${shift.toFixed(1)}`;
    if (key === shiftKey) return;
    shiftKey = key;
    if (shift) camera.setViewOffset(w, h, -shift, 0, w, h);
    else camera.clearViewOffset();
  }

  // --- Environment -------------------------------------------------------
  const tint = new THREE.Color();
  function applyEnvironment(time, flash) {
    const s = env.state;
    sun.color.copy(s.sunColor);
    sun.intensity = s.sunIntensity + flash * 4;
    sun.position.copy(sun.target.position).addScaledVector(s.sunDir, 420);
    hemi.color.copy(s.hemiSky);
    hemi.groundColor.copy(s.hemiGround);
    hemi.intensity = s.hemi + flash * 2.6;
    scene.environmentIntensity = s.envIntensity;
    scene.fog.color.copy(s.fog);
    // Haze thins as the camera pulls back, so the island never washes out.
    scene.fog.density = s.fogDensity * Math.min(1, 430 / camera.position.distanceTo(controls.target));
    const k = sky.uniforms;
    k.uTime.value = time;
    for (const [u, key] of [['uZenith', 'zenith'], ['uHorizon', 'horizon'], ['uBottom', 'bottom'], ['uSea', 'sea'], ['uCloudTint', 'cloudTint'], ['uSunColor', 'skySun'], ['uGlow', 'glow']]) {
      k[u].value.copy(s[key]);
    }
    k.uSunDir.value.copy(s.sunDir);
    k.uDisc.value = s.disc;
    k.uMoon.value = s.moon;
    k.uStars.value = s.stars;
    k.uCloud.value = s.cloud;
    k.uFlash.value = flash;
    U.uNight.value = s.night;
    U.uWet.value = s.wet;
    U.uWind.value = s.wind;
    water.uniforms.uRain.value = s.rain;
    water.uniforms.uDeep.value.copy(s.waterDeep);
    water.uniforms.uShallow.value.copy(s.waterShallow);
    water.uniforms.uGlint.value.copy(s.glint);
    waterfall.uniforms.uColor.value.copy(s.fall);
    waterfall.uniforms.uFoam.value.copy(s.foam);
    const p = post.uniforms;
    p.uExposure.value = s.exposure;
    p.uBloomStrength.value = s.bloom;
    p.uSaturation.value = s.saturation;
    p.uContrast.value = s.contrast;
    p.uTint.value.copy(s.tint);
    p.uFlash.value = flash;
    post.threshold.value = s.threshold;

    const glow = Math.max(0, s.night - 0.3) / 0.7;
    for (const l of showLights) {
      l.light.intensity = glow * 560 * l.power;
      showColor(showPhase(time, l.x, l.y), tint);
      l.light.color.copy(tint);
    }
  }

  // --- Loop --------------------------------------------------------------
  let last = performance.now(), time = 0, bakeWait = 0;
  let frames = 0, windowStart = last, slowFor = 0, running = 0;
  const locked = params.has('hq');

  function frame(now) {
    const dt = Math.min(0.1, Math.max(0, (now - last) / 1000));
    last = now;
    time += dt;
    running += dt;
    U.uTime.value = time;

    const changing = env.update(dt);
    lightning.update(dt, env.state.rain);
    applyEnvironment(time, lightning.flash);
    bakeWait -= dt;
    if (env.dirty && (!changing || bakeWait <= 0)) {
      sky.bake();
      bakeWait = 0.35;
      if (!changing) env.dirty = false;
    }

    intro.update(dt, ambient.confetti);
    director.update(dt);
    if (!intro.active && !director.busy) {
      controls.update(dt);
      const t = controls.target;
      tmp.set(clamp(t.x, -175, 125), clamp(t.y, -40, 80), clamp(t.z, -105, 105)).sub(t);
      t.add(tmp);
      camera.position.add(tmp);
    }

    if (life.visible) {
      traffic.update(dt);
      train.update(dt);
      flyer.update(dt);
      cable.update(dt, time);
      boats.update(dt, time, env.state);
      people.update(dt, time, env.state);
      aircraft.update(dt, time, env.state);
      birds.update(dt, time, env.state);
      waterfall.update(dt);
      ambient.update(dt, time, env.state);
      beams.update(time, env.state.night, env.state.rain);
      fireworks.update(dt, env.state.night, env.state.rain);
    } else {
      ambient.updateConfetti(dt);
    }
    clouds.update(dt, time, env.state);
    rain.update(dt, env.state.rain * (intro.active ? 0 : 1));
    audio.update(dt, env.state);

    frameView(dt);
    camera.updateMatrixWorld();
    post.uniforms.uFocus.value = camera.position.distanceTo(controls.target);
    post.uniforms.uTilt.value = state.lens && !intro.active ? 0.8 : 0;
    post.uniforms.uNear.value = camera.near;
    post.uniforms.uFar.value = camera.far;

    renderer.info.reset();
    renderer.shadowMap.needsUpdate = true;
    if (water.mesh.visible) water.renderReflection(camera);
    renderer.setRenderTarget(post.sceneTarget);
    renderer.clear();
    renderer.render(scene, camera);
    post.render();

    const selected = ui.selected;
    if (!state.hidden && !director.touring && !intro.active) {
      ui.updateLabels(camera, window.innerWidth, window.innerHeight, state.labels,
        selected && moving[selected.id] ? moving[selected.id]() : null);
    }

    // Measured frame rate, refreshed twice a second.
    frames++;
    if (now - windowStart >= 500) {
      const fps = (frames * 1000) / (now - windowStart);
      const info = renderer.info.render;
      ui.stats({
        fps: fps.toFixed(fps < 10 ? 1 : 0),
        ms: `${(1000 / fps).toFixed(1)} ms`,
        voxels: voxels.toLocaleString('en-US'),
        tris: `${(info.triangles / 1e6).toFixed(2)} M`,
        calls: String(info.calls),
        scale: `${ratios[level].toFixed(2)}×`,
      });
      window.siab.measured = { fps, voxels, triangles: info.triangles, calls: info.calls };
      // Trade resolution for smoothness on machines that struggle.
      if (!locked && running > 12 && !document.hidden) {
        slowFor = fps < 40 ? slowFor + (now - windowStart) / 1000 : 0;
        if (slowFor > 3 && level < ratios.length - 1) {
          level++;
          slowFor = 0;
          resize();
        }
      }
      frames = 0;
      windowStart = now;
    }
  }

  // Small hook for scripted screenshots and curious visitors.
  window.siab = {
    measured: null,
    actions,
    view(az, el, dist, x, y, z) {
      director.cancel();
      director.apply({ az, el, dist, target: new THREE.Vector3(x, y, z) });
    },
    lookAt(look, view) { this.view(view[0], view[1], view[2], ...look); return viewPosition(look, view); },
    setEnvironment(key, instant) {
      env.set(key, instant);
      ui.setEnvironment(env.key);
    },
    director,
    intro,
    env,
    controls,
    renderer,
    lightning,
    pick: (x, y) => { const h = pick(x, y); return h && { tag: h.tag, name: byTag.get(h.tag)?.name ?? null }; },
    camera,
    waterY: WATER_Y,
  };

  resetView(true);
  controls.update();
  controls.autoRotate = state.rotate;
  if (state.stats) ui.setStatsVisible(true);
  if (params.get('ui') === '0') actions.setHidden(true);
  sky.bake();

  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!params.has('skip') && !reduced) intro.start();
  else setBuild(1);

  applyEnvironment(0, 0);
  progress('Ready', 1);
  renderer.setAnimationLoop(frame);
  requestAnimationFrame(() => requestAnimationFrame(() => {
    $('loader').classList.add('done');
    document.body.classList.remove('loading');
  }));
}

main().catch((error) => {
  console.error(error);
  const loader = $('loader');
  loader.classList.remove('done');
  $('loader-text').textContent = /webgl|context/i.test(String(error))
    ? 'This diorama needs WebGL 2 — try a current Chrome, Edge, Firefox or Safari.'
    : `Something went wrong: ${error.message}`;
});
