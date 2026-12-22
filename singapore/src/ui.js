// The control panel, floating labels, info card, tour captions and statistics.
import * as THREE from 'three';
import { LANDMARKS } from './landmarks.js';

const el = (tag, cls, parent, html) => {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (html !== undefined) node.innerHTML = html;
  if (parent) parent.appendChild(node);
  return node;
};

const ICONS = {
  tour: '<path d="M8 5.5v13l11-6.5z"/>',
  rotate: '<path d="M19 12a7 7 0 1 1-2.1-5M17 3v4h-4" fill="none"/>',
  reset: '<path d="M4 11l8-7 8 7M6.5 9.5V20h11V9.5" fill="none"/>',
  eye: '<path d="M2.5 12S6 5.5 12 5.5 21.500 12 21.5 12 18 18.5 12 18.500 2.500 12 2.500 12z" fill="none"/><circle cx="12" cy="12" r="2.600" fill="none"/>',
};
const icon = (name) => `<svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[name]}</svg>`;

const ENV_BUTTONS = [
  ['morning', 'Tropical Morning', 'linear-gradient(160deg,#2c86d8,#bfeaf4 62%,#66b84a)'],
  ['golden', 'Golden Hour', 'linear-gradient(160deg,#43508f,#ff9c62 60%,#ffd98a)'],
  ['night', 'Neon Night', 'linear-gradient(160deg,#060a22,#41237a 55%,#ff3f9e 80%,#27e0d8)'],
  ['storm', 'Thunderstorm', 'linear-gradient(160deg,#1c2530,#66788a 58%,#e9f3ff 62%,#3c4a56 70%)'],
];

export function createUI(actions, state) {
  const root = el('div', 'ui', document.body);

  const panel = el('aside', 'panel', root);
  const head = el('header', 'panel-head', panel);
  el('div', 'title', head, '<h1>Singapore <em>in a</em> Box</h1><p>Voxel collector\'s diorama</p>');
  const collapse = el('button', 'collapse', head, '<svg viewBox="0 0 24 24"><path d="M6 9l6 6 6-6" fill="none"/></svg>');
  collapse.title = 'Collapse panel';
  collapse.setAttribute('aria-label', 'Collapse or expand the control panel');
  const body = el('div', 'panel-body', panel);
  const inner = el('div', 'panel-inner', body);
  const setCollapsed = (v) => {
    panel.classList.toggle('collapsed', v);
    collapse.setAttribute('aria-expanded', String(!v));
  };
  collapse.addEventListener('click', () => setCollapsed(!panel.classList.contains('collapsed')));
  if (window.innerWidth < 760 || window.innerHeight < 620) setCollapsed(true);

  el('h2', '', inner, 'Atmosphere');
  const envGrid = el('div', 'envs', inner);
  const envButtons = new Map();
  ENV_BUTTONS.forEach(([key, name, swatch], i) => {
    const b = el('button', 'env', envGrid, `<i style="background:${swatch}"></i><span>${name}</span>`);
    b.title = `${name} (key ${i + 1})`;
    b.addEventListener('click', () => actions.setEnvironment(key));
    envButtons.set(key, b);
  });

  el('h2', '', inner, 'Camera');
  const tourButton = el('button', 'primary', inner, `${icon('tour')}<span>Guided cinematic tour</span>`);
  tourButton.addEventListener('click', () => actions.tour());
  const toggles = el('div', 'toggles', inner);
  const makeToggle = (label, key, onChange) => {
    const row = el('label', 'toggle', toggles, `<span>${label}</span>`);
    const input = el('input', '', row);
    input.type = 'checkbox';
    input.checked = !!state[key];
    el('b', '', row);
    input.addEventListener('change', () => onChange(input.checked));
    return input;
  };
  const inputs = {
    rotate: makeToggle('Auto-rotate', 'rotate', actions.setRotate),
    labels: makeToggle('Landmark labels', 'labels', actions.setLabels),
    lens: makeToggle('Miniature lens', 'lens', actions.setLens),
    sound: makeToggle('Ambient sound', 'sound', actions.setSound),
    stats: makeToggle('Statistics', 'stats', actions.setStats),
  };

  el('h2', '', inner, 'Moments');
  const chips = el('div', 'chips', inner);
  const chip = (label, fn) => el('button', 'chip', chips, label).addEventListener('click', fn);
  chip('Fireworks', actions.fireworks);
  chip('Flypast', actions.flypast);
  chip('Unbox again', actions.unbox);
  chip('Reset view', actions.reset);

  const hide = el('button', 'hide', inner, `${icon('eye')}<span>Hide interface</span><kbd>H</kbd>`);
  hide.addEventListener('click', () => actions.setHidden(true));
  el('p', 'hint', inner, 'Drag to orbit · Scroll or pinch to zoom · Right-drag or two fingers to pan · Click a landmark');

  // Statistics.
  const stats = el('div', 'stats', root);
  stats.hidden = !state.stats;
  const statRows = {};
  for (const [key, label] of [['fps', 'Frames / s'], ['ms', 'Frame time'], ['voxels', 'Voxels'], ['tris', 'Triangles / frame'], ['calls', 'Draw calls'], ['scale', 'Render scale']]) {
    const row = el('div', '', stats, `<span>${label}</span>`);
    statRows[key] = el('strong', '', row, '–');
  }

  // Floating labels.
  const labelLayer = el('div', 'labels', root);
  const labels = LANDMARKS.filter((l) => l.anchor).map((l) => {
    const node = el('button', 'label', labelLayer, `<span>${l.name}</span>`);
    node.addEventListener('click', () => actions.select(l, null, true));
    return { landmark: l, node, pos: new THREE.Vector3(...l.anchor), w: 0 };
  });

  // Info card for the selected landmark.
  const card = el('div', 'card', root);
  const cardTitle = el('h3', '', card);
  const cardNote = el('p', '', card);
  const cardRow = el('div', 'card-row', card);
  const visit = el('button', '', cardRow, 'Take me there');
  const close = el('button', 'ghost', cardRow, 'Close');
  const pin = el('button', 'label pinned', labelLayer, '<span></span>');
  let selected = null, pinPoint = null;
  visit.addEventListener('click', () => selected && actions.visit(selected));
  close.addEventListener('click', () => api.select(null));

  const hover = el('div', 'hover', root);

  // Tour captions.
  const cinema = el('div', 'cinema', document.body, '<div class="bar top"></div><div class="bar bottom"></div>');
  const caption = el('div', 'caption', cinema);
  const exit = el('button', 'exit', cinema, 'End tour <kbd>Esc</kbd>');
  exit.addEventListener('click', () => actions.endTour());

  const restore = el('div', 'restore', document.body, 'Press <kbd>H</kbd> or double-tap to bring back the controls');
  let restoreTimer = 0;

  const v = new THREE.Vector3();
  const api = {
    inputs,
    setEnvironment(key) {
      envButtons.forEach((b, k) => {
        b.classList.toggle('active', k === key);
        b.setAttribute('aria-pressed', String(k === key));
      });
    },
    setHidden(hidden) {
      document.body.classList.toggle('no-ui', hidden);
      clearTimeout(restoreTimer);
      restore.classList.toggle('show', hidden);
      if (hidden) restoreTimer = setTimeout(() => restore.classList.remove('show'), 2200);
    },
    setStatsVisible(on) { stats.hidden = !on; },
    stats(values) { for (const k in values) if (statRows[k]) statRows[k].textContent = values[k]; },
    select(landmark, point = null) {
      selected = landmark;
      card.classList.toggle('show', !!landmark);
      if (landmark) {
        cardTitle.textContent = landmark.name;
        cardNote.textContent = landmark.note;
        pin.firstChild.textContent = landmark.name;
        pinPoint = point;
      }
    },
    get selected() { return selected; },
    hover(text, x, y) {
      hover.classList.toggle('show', !!text);
      if (text) {
        hover.textContent = text;
        hover.style.transform = `translate(${x + 14}px, ${y + 16}px)`;
      }
    },
    caption(shot, index, total) {
      document.body.classList.toggle('touring', !!shot);
      if (!shot) return;
      caption.classList.remove('show');
      void caption.offsetWidth;
      caption.innerHTML = `<small>${String(index + 1).padStart(2, '0')} / ${String(total).padStart(2, '0')}</small><h3>${shot.title}</h3><p>${shot.text}</p>`;
      caption.classList.add('show');
    },
    // The landmark whose floating label is under the pointer, if any.
    labelAt(x, y) {
      let found = null;
      for (const l of labels) {
        const r = l.node.classList.contains('show') && l.node.firstChild.getBoundingClientRect();
        const hit = !!r && x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
        l.node.classList.toggle('hot', hit && !found);
        if (hit && !found) found = l.landmark;
      }
      return found;
    },
    // How far the open control panel reaches in from the left edge.
    get inset() { return panel.classList.contains('collapsed') || window.innerWidth < 760 ? 0 : panel.offsetLeft + panel.offsetWidth; },
    updateLabels(camera, width, height, showAll, liveAnchor) {
      const taken = [];
      // Labels stay clear of the panels.
      const blocked = [panel, stats, card]
        .filter((node) => node === card ? selected : !node.hidden)
        .map((node) => node.getBoundingClientRect());
      const covered = ([x, y], w) => blocked.some((r) => x + w / 2 > r.left && x - w / 2 < r.right && y > r.top && y - 30 < r.bottom);
      const project = (world) => {
        v.copy(world).project(camera);
        if (v.z > 1 || v.z < -1 || Math.abs(v.x) > 1.05 || Math.abs(v.y) > 1.05) return null;
        return [(v.x * 0.5 + 0.5) * width, (-v.y * 0.5 + 0.5) * height];
      };
      // The selected landmark's label is always shown and placed first.
      let pinned = null;
      if (selected) {
        const world = liveAnchor || pinPoint || (selected.anchor && v.set(...selected.anchor).clone());
        if (world) pinned = project(world);
      }
      pin.classList.toggle('show', !!pinned);
      if (pinned) {
        pin.style.transform = `translate(-50%, -100%) translate(${pinned[0]}px, ${pinned[1]}px)`;
        taken.push([pinned[0], pinned[1], 170]);
      }
      for (const l of labels) {
        let p = null;
        if (showAll && l.landmark.label && l.landmark !== selected) p = project(l.pos);
        if (p) {
          if (!l.w) l.w = l.node.offsetWidth || 120;
          if (covered(p, l.w) || taken.some(([x, y, w]) => Math.abs(x - p[0]) < (w + l.w) / 2 + 4 && Math.abs(y - p[1]) < 30)) p = null;
        }
        l.node.classList.toggle('show', !!p);
        if (p) {
          taken.push([p[0], p[1], l.w]);
          l.node.style.transform = `translate(-50%, -100%) translate(${p[0]}px, ${p[1]}px)`;
        }
      }
    },
  };
  return api;
}
