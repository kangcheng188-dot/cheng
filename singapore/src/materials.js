// Voxel materials: MeshStandardMaterial (so shadows, fog and reflections come
// for free) extended with per-voxel tone, bevel lines, night lighting, wind,
// wet surfaces and the opening build-up.
import * as THREE from 'three';

export const U = {
  uTime: { value: 0 },
  uNight: { value: 0 },
  uWet: { value: 0 },
  uWind: { value: 0.25 },
  uBuild: { value: 2 },
};

// The city-wide light show. The GLSL and JS versions must stay in step.
const SHOW_STOPS = [
  [1.0, 0.06, 0.42], [0.42, 0.12, 1.0], [0.0, 0.62, 1.0], [0.05, 1.0, 0.55], [1.0, 0.58, 0.06],
];
export function showColor(t, out = new THREE.Color()) {
  const x = (((t % 1) + 1) % 1) * 5;
  const i = Math.floor(x) % 5;
  let f = x - Math.floor(x);
  f = f * f * (3 - 2 * f);
  const a = SHOW_STOPS[i], b = SHOW_STOPS[(i + 1) % 5];
  return out.setRGB(a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f);
}
export const showPhase = (time, x, y) => time * 0.06 - x * 0.0032 + y * 0.009;

export const SHOW_GLSL = /* glsl */ `
vec3 showStop(float i) {
  if (i < 0.5) return vec3(1.0, 0.06, 0.42);
  if (i < 1.5) return vec3(0.42, 0.12, 1.0);
  if (i < 2.5) return vec3(0.0, 0.62, 1.0);
  if (i < 3.5) return vec3(0.05, 1.0, 0.55);
  return vec3(1.0, 0.58, 0.06);
}
vec3 showColor(float t) {
  float x = fract(t) * 5.0;
  float i = floor(x);
  float f = x - i;
  f = f * f * (3.0 - 2.0 * f);
  return mix(showStop(i), showStop(mod(i + 1.0, 5.0)), f);
}
`;

const VERT_PARS = /* glsl */ `
attribute vec4 aColor;
attribute vec4 aInfo;
varying vec4 vColorAO;
varying vec4 vInfo;
varying vec3 vObj;
varying vec3 vObjN;
varying vec3 vWorldP;
uniform float uTime;
uniform float uWind;
uniform float uBuild;
`;

const VERT_DISPLACE = /* glsl */ `
float vmat = aInfo.x;
if (vmat > 4.5 && vmat < 5.5) {
  float sw = aInfo.z / 255.0;
  float ph = position.x * 0.19 + position.z * 0.15;
  float gust = uTime * (1.2 + uWind * 2.2);
  transformed.x += (sin(gust + ph) + uWind * 0.8) * sw * (0.12 + uWind * 0.75);
  transformed.z += cos(gust * 0.83 + ph * 1.4) * sw * (0.1 + uWind * 0.45);
  transformed.y += sin(gust * 1.3 + ph) * sw * uWind * 0.25;
}
if (vmat > 9.5 && vmat < 10.5) {
  float d = aInfo.z / 255.0;
  transformed.z += sin(position.x * 1.5 - uTime * (3.0 + uWind * 5.0)) * d * (0.6 + uWind * 0.5);
  transformed.y += sin(position.x * 0.9 - uTime * 3.0) * d * 0.2;
}
#ifdef ASSEMBLE
  float bp = clamp((uBuild * 1.3 - aInfo.w / 255.0) / 0.3, 0.0, 1.0);
  float be = 1.0 - pow(1.0 - bp, 3.0);
  transformed.y += (1.0 - be) * (26.0 + aInfo.w * 0.14);
#endif
`;

const VERT_CULL = /* glsl */ `
#ifdef ASSEMBLE
  if (bp <= 0.0) gl_Position = vec4(0.0, 0.0, -2.0, 1.0);
#endif
`;

const VERT_VARYINGS = /* glsl */ `
vColorAO = aColor;
vInfo = aInfo;
vObj = position;
vObjN = normal;
{
  vec4 wp = vec4(transformed, 1.0);
  #ifdef USE_INSTANCING
    wp = instanceMatrix * wp;
  #endif
  vWorldP = (modelMatrix * wp).xyz;
}
`;

const FRAG_PARS = /* glsl */ `
varying vec4 vColorAO;
varying vec4 vInfo;
varying vec3 vObj;
varying vec3 vObjN;
varying vec3 vWorldP;
uniform float uTime;
uniform float uNight;
uniform float uWet;
uniform float uVox;
float vhash(vec3 p) {
  p = fract(p * 0.3183099 + vec3(0.11, 0.17, 0.23));
  p *= 17.0;
  return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
}
${SHOW_GLSL}
`;

const FRAG_COLOR = /* glsl */ `
float vmat = floor(vInfo.x + 0.5);
vec3 srgb = vColorAO.rgb;
vec3 base = pow(srgb, vec3(2.2));
vec3 cell = floor(vObj / uVox - vObjN * 0.5 + 0.001);
float h1 = vhash(mod(cell, 289.0));
float jit = 0.13;
if (vmat == 5.0) jit = 0.34;
if (vmat == 1.0 || vmat == 3.0 || vmat == 2.0 || vmat == 6.0) jit = 0.06;
if (vmat == 8.0) jit = 0.11;
base *= 1.0 + (h1 - 0.5) * jit * 2.0;

// Fine bevel line around every voxel, faded out before it can shimmer.
vec3 fc = vObj / uVox;
vec3 fw = fwidth(fc);
vec3 dc = abs(fract(fc - 0.5) - 0.5);
vec3 ln = vec3(1.0) - smoothstep(vec3(0.03), vec3(0.03) + max(fw * 1.3, vec3(0.035)), dc);
ln *= vec3(1.0) - abs(vObjN);
float edge = max(ln.x, max(ln.y, ln.z));
float edgeFade = 1.0 - smoothstep(0.14, 0.5, max(fw.x, max(fw.y, fw.z)));
edge *= edgeFade;

float upFace = step(0.5, vObjN.y);
#ifdef GLASSY
  base = mix(base, vec3(0.85, 0.95, 1.0), edge * 0.7);
#else
  base *= 1.0 - edge * 0.17;
  base *= 1.0 + upFace * 0.03;
#endif
base *= mix(0.4, 1.0, vColorAO.a);
if (vmat != 1.0 && vmat != 3.0) base *= 1.0 - uWet * 0.28 * (0.4 + 0.6 * upFace);
if (vmat == 3.0) base *= mix(1.0, 0.25, uNight);
diffuseColor.rgb = base;
#ifdef GLASSY
  diffuseColor.a = opacity + edge * 0.22;
#endif
`;

const FRAG_ROUGH = /* glsl */ `
float roughnessFactor = roughness;
if (vmat == 1.0) roughnessFactor = 0.16;
else if (vmat == 7.0) roughnessFactor = 0.3;
else if (vmat == 4.0) roughnessFactor = 0.06;
else if (vmat == 11.0) roughnessFactor = 0.08;
roughnessFactor = mix(roughnessFactor, 0.1, uWet * (0.35 + 0.55 * upFace));
`;

const FRAG_METAL = /* glsl */ `
float metalnessFactor = metalness;
if (vmat == 1.0) metalnessFactor = 0.5;
else if (vmat == 7.0) metalnessFactor = 0.55;
`;

const FRAG_EMISSIVE = /* glsl */ `
{
  vec3 raw = pow(srgb, vec3(2.2));
  float ao = mix(0.5, 1.0, vColorAO.a);
  if (vmat == 1.0) {
    float room = vhash(mod(floor(cell * vec3(0.5, 1.0, 0.5)), 289.0) + 3.0);
    float r = vhash(mod(cell, 289.0) + 7.0);
    float lit = step(0.46, room);
    vec3 warm = mix(vec3(1.0, 0.56, 0.18), vec3(0.62, 0.8, 1.0), step(0.78, vhash(mod(floor(cell / 7.0), 289.0) + 11.0)));
    totalEmissiveRadiance += warm * lit * (0.5 + 0.9 * r) * uNight * 1.35 * (1.0 - edge * 0.5);
    totalEmissiveRadiance += raw * uNight * 0.12;
  } else if (vmat == 2.0) {
    totalEmissiveRadiance += raw * (0.12 + uNight * 3.2);
  } else if (vmat == 6.0) {
    totalEmissiveRadiance += raw * (uNight * 1.9);
  } else if (vmat == 3.0) {
    float ph = uTime * 0.06 - vWorldP.x * 0.0032 + vWorldP.y * 0.009 + vInfo.z / 255.0;
    float pulse = 0.82 + 0.45 * pow(0.5 + 0.5 * sin(vWorldP.y * 0.55 - uTime * 3.1), 3.0);
    totalEmissiveRadiance += showColor(ph) * uNight * 1.65 * pulse;
  } else if (vmat == 9.0) {
    totalEmissiveRadiance += raw * (0.18 + uNight * (1.3 + 0.5 * sin(uTime * 1.7 + cell.x + cell.z)));
  } else if (vmat == 11.0) {
    float sh = sin(vWorldP.x * 2.3 + uTime * 2.1) * sin(vWorldP.z * 2.9 - uTime * 1.7);
    totalEmissiveRadiance += vec3(0.02, 0.5, 0.62) * (0.08 + uNight * 0.85) * (1.0 + sh * 0.45);
  } else if (vmat == 12.0) {
    totalEmissiveRadiance += raw * uNight * 1.25;
  } else if (vmat == 4.0) {
    totalEmissiveRadiance += vec3(1.0, 0.72, 0.4) * uNight * (0.09 + edge * 0.25);
  }
  // Baked pools of lamp light.
  totalEmissiveRadiance += (raw + 0.015) * vec3(1.0, 0.6, 0.26) * (vInfo.y / 255.0) * uNight * 2.3 * ao;
}
`;

function patchVertex(shader) {
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', `#include <common>\n${VERT_PARS}`)
    .replace('#include <begin_vertex>', `#include <begin_vertex>\n${VERT_DISPLACE}`)
    .replace('#include <project_vertex>', `#include <project_vertex>\n${VERT_CULL}`);
}

const cache = new Map();

export function voxelMaterial({ size = 1, assemble = false, glass = false } = {}) {
  const key = `${size}|${assemble}|${glass}`;
  if (cache.has(key)) return cache.get(key);
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.86, metalness: 0 });
  if (glass) {
    mat.transparent = true;
    mat.opacity = 0.11;
    mat.depthWrite = false;
    mat.metalness = 0.15;
  }
  const defines = {};
  if (assemble) defines.ASSEMBLE = '';
  if (glass) defines.GLASSY = '';
  Object.assign(mat.defines, defines);
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, U);
    shader.uniforms.uVox = { value: size };
    patchVertex(shader);
    shader.vertexShader = shader.vertexShader.replace('#include <fog_vertex>', `#include <fog_vertex>\n${VERT_VARYINGS}`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${FRAG_PARS}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n${FRAG_COLOR}`)
      .replace('#include <roughnessmap_fragment>', FRAG_ROUGH)
      .replace('#include <metalnessmap_fragment>', FRAG_METAL)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n${FRAG_EMISSIVE}`);
  };
  mat.customProgramCacheKey = () => `voxel-${key}`;
  cache.set(key, mat);
  return mat;
}

let depthAssemble = null;
export function assemblyDepthMaterial() {
  if (depthAssemble) return depthAssemble;
  const mat = new THREE.MeshDepthMaterial();
  mat.defines = { ASSEMBLE: '' };
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, U);
    patchVertex(shader);
  };
  mat.customProgramCacheKey = () => 'voxel-depth';
  depthAssemble = mat;
  return mat;
}
