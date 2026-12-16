'use strict';
// ---------------------------------------------------------------------------
// Iron Bastion — core constants, helpers, settings and strings
// ---------------------------------------------------------------------------

// The arena is 32 x 24 cells of 16 px. Terrain is stored at half-cell
// resolution (8 px "subcells") so shells can chip walls away bit by bit.
const CELL = 16, SUB = 8, COLS = 32, ROWS = 24;
const SC = COLS * 2, SR = ROWS * 2;          // subcell grid size
const W = COLS * CELL, H = ROWS * CELL;      // logical arena size (512 x 384)
const TS = 32;                               // tank size
const NW = COLS - 1, NH = ROWS - 1;          // AI node grid (tank top-left on 16 px)

const EMPTY = 0, BRICK = 1, STEEL = 2, WATER = 3, BUSH = 4, ICE = 5;
const DX = [0, 1, 0, -1], DY = [-1, 0, 1, 0]; // up, right, down, left

const BASE = { x: 15 * CELL, y: 22 * CELL, w: 32, h: 32 };
const FORT = [[14, 21], [15, 21], [16, 21], [17, 21], [14, 22], [17, 22], [14, 23], [17, 23]];
const PSPAWN = [[11, 22], [19, 22]];
const ESPAWN = [[15, 0], [0, 0], [30, 0]];

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const rand = (a, b) => a + Math.random() * (b - a);
const randi = (a, b) => Math.floor(a + Math.random() * (b - a + 1));
const pick = (a) => a[(Math.random() * a.length) | 0];
const overlap = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
const rectOv = (x, y, w, h, b) => x < b.x + b.w && x + w > b.x && y < b.y + b.h && y + h > b.y;

function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function hash2(x, y, s = 0) {
  let h = (x * 374761393 + y * 668265263 + s * 2147483647) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
function wpick(weights, r = Math.random()) {
  let sum = 0;
  for (const k in weights) sum += weights[k];
  let v = r * sum;
  for (const k in weights) { v -= weights[k]; if (v <= 0) return k; }
  return Object.keys(weights)[0];
}
function shuffle(a, rng = Math.random) {
  for (let i = a.length - 1; i > 0; i--) { const j = (rng() * (i + 1)) | 0; [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

// ---------------------------------------------------------------------------
// Storage (may be unavailable — everything degrades gracefully)
// ---------------------------------------------------------------------------
const store = {
  get(k, d) { try { const v = localStorage.getItem('ironbastion.' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem('ironbastion.' + k, JSON.stringify(v)); } catch (e) { /* ignore */ } },
};
const settings = Object.assign({ music: true, sfx: true, shake: true, lang: null, diff: 1 }, store.get('settings', {}));
if (settings.lang !== 'en' && settings.lang !== 'zh') settings.lang = /^zh/i.test(navigator.language || '') ? 'zh' : 'en';
const saveSettings = () => store.set('settings', settings);

// ---------------------------------------------------------------------------
// Difficulty and themes
// ---------------------------------------------------------------------------
const DIFFS = [
  { key: 'd0', smart: 0.26, fire: 0.5, field: 3, count: 16, gap: 3.4, heavy: -2, bullet: 0.9, speed: 0.9, lives: 4 },
  { key: 'd1', smart: 0.45, fire: 0.75, field: 4, count: 20, gap: 2.8, heavy: 0, bullet: 1, speed: 1, lives: 3 },
  { key: 'd2', smart: 0.68, fire: 1.05, field: 5, count: 20, gap: 2.2, heavy: 3, bullet: 1.12, speed: 1.08, lives: 3 },
];

const THEMES = [
  { key: 'dusk', ground: ['#4a4a3c', '#3f4034', '#56564a', '#36372d'], grid: 'rgba(255,255,240,0.035)',
    brick: { tones: ['#b5532f', '#a7492a', '#bf6038'], mortar: '#3d2015', hi: '#e2936a', lo: '#5c2614' },
    steel: { hi: '#cfd5da', mid: '#8f99a2', lo: '#525a62', rivet: '#3a4047' },
    water: ['#1a4b63', '#22617f', '#7fcbe6'], ice: ['#bfe1ea', '#eaf8fb', '#9cc7d3'],
    bush: ['#1f4a1d', '#2f6a28', '#4b9139', '#86c95a'], snow: false },
  { key: 'jungle', ground: ['#3d4a2d', '#354127', '#4b5a37', '#2e3922'], grid: 'rgba(240,255,220,0.035)',
    brick: { tones: ['#a95a34', '#9a4f2d', '#b6663c'], mortar: '#3b2414', hi: '#d99367', lo: '#55290f' },
    steel: { hi: '#c9d2cf', mid: '#87948f', lo: '#4c5754', rivet: '#353e3b' },
    water: ['#16455a', '#1d5b73', '#7cc6d9'], ice: ['#bfe1ea', '#eaf8fb', '#9cc7d3'],
    bush: ['#163f18', '#235f22', '#3c8a33', '#7fcd5b'], snow: false },
  { key: 'desert', ground: ['#b59b6b', '#a98f60', '#c4ab7c', '#9c8255'], grid: 'rgba(60,40,10,0.05)',
    brick: { tones: ['#bf6a39', '#b05f33', '#c97544'], mortar: '#5a3017', hi: '#eba574', lo: '#6d3516' },
    steel: { hi: '#d8dcdc', mid: '#9aa2a3', lo: '#5b6364', rivet: '#3f4546' },
    water: ['#1f5f72', '#2a7a8c', '#97dbe6'], ice: ['#cfe8ec', '#f1fafb', '#a8cfd6'],
    bush: ['#4a5e25', '#5f7a31', '#7d9b43', '#b4cf72'], snow: false },
  { key: 'tundra', ground: ['#8f9ba2', '#85919a', '#a3aeb4', '#7a868e'], grid: 'rgba(255,255,255,0.06)',
    brick: { tones: ['#9d4c3c', '#8f4436', '#a95646'], mortar: '#3a1f1a', hi: '#d18b7a', lo: '#552219' },
    steel: { hi: '#e0e6ea', mid: '#9ea9b1', lo: '#5d6870', rivet: '#3e474e' },
    water: ['#1b4a66', '#235f82', '#8ad0ee'], ice: ['#d3edf5', '#f6fcfe', '#acd4e2'],
    bush: ['#1d4236', '#285a49', '#3d7a63', '#e8f2f4'], snow: true },
];

// ---------------------------------------------------------------------------
// Strings
// ---------------------------------------------------------------------------
const STR = {
  en: {
    title: 'Iron Bastion', tag: 'Tank combat · hold the beacon',
    p1: '1 Player', p2: '2 Players', stage: 'Stage', diff: 'Difficulty',
    d0: 'Recruit', d1: 'Veteran', d2: 'Elite',
    editor: 'Map editor', settings: 'Settings', help: 'How to play',
    music: 'Music', sfx: 'Sound effects', shake: 'Screen shake', lang: 'Language', langName: 'English',
    on: 'On', off: 'Off', back: 'Back', close: 'Close',
    resume: 'Resume', restart: 'Restart stage', quit: 'Main menu', paused: 'Paused',
    over: 'Game over', overBase: 'The beacon was destroyed.', overTanks: 'No tanks left.',
    retry: 'Try again', clear: 'Stage {0} clear', next: 'Next stage', total: 'Total', bonus: 'Flawless bonus',
    score: 'Score', best: 'Best', newBest: 'New record!', lives: 'Tanks', enemies: 'Enemies', cannon: 'Cannon',
    player: 'Player {0}', out: 'Out',
    k_scout: 'Scout', k_trooper: 'Trooper', k_striker: 'Striker', k_juggernaut: 'Juggernaut',
    kd_scout: 'Fast and fragile.', kd_trooper: 'Standard issue.', kd_striker: 'High-velocity shells.', kd_juggernaut: 'Takes four hits.',
    pu_shield: 'Shield', pu_upgrade: 'Cannon upgrade', pu_freeze: 'Freeze', pu_fortify: 'Fortify', pu_nuke: 'Airstrike', pu_life: 'Extra tank',
    pud_shield: 'Blocks all damage for 12 seconds.', pud_upgrade: 'Faster shells, then double shots, then steel-piercing rounds.',
    pud_freeze: 'Every enemy stops for 10 seconds.', pud_fortify: 'Steel walls around the beacon for 20 seconds.',
    pud_nuke: 'Destroys every enemy on the field.', pud_life: 'One more tank.',
    ctlTitle: 'Controls',
    ctl1: 'Player 1 — WASD to drive, Space to fire. In 1-player games the arrow keys drive too.',
    ctl2: 'Player 2 — arrow keys to drive, Enter to fire.',
    ctl3: 'P or Esc pauses · M mutes everything.',
    ctlPad: 'Gamepads work: stick or D-pad to drive, any face button fires.',
    ctlTouch: 'Touch: drag the left pad to drive, hold Fire to shoot.',
    goalTitle: 'Mission',
    goal: 'Destroy every enemy tank in the stage and keep the beacon at the bottom of the map safe. Enemies that glow drop a supply crate when hit.',
    pickups: 'Supply crates', foes: 'Enemy tanks', startHint: 'Enter starts · arrow keys choose',
    fire: 'Fire', stageN: 'Stage {0}', ready: 'Get ready', custom: 'Custom map',
    ed_brick: 'Brick', ed_steel: 'Steel', ed_water: 'Water', ed_bush: 'Forest', ed_ice: 'Ice', ed_erase: 'Erase',
    ed_brush: 'Brush', ed_mirror: 'Mirror', ed_clear: 'Clear', ed_load: 'Copy stage', ed_play: 'Play this map', ed_done: 'Done',
    ed_hint: 'Click or drag to paint, right-click to erase. The map saves itself.',
    tally: 'Kills', life: '+1 tank', pause: 'Pause', sound: 'Sound',
  },
  zh: {
    title: '钢铁堡垒', tag: '坦克对决 · 守住信标',
    p1: '单人游戏', p2: '双人合作', stage: '关卡', diff: '难度',
    d0: '新兵', d1: '老兵', d2: '精英',
    editor: '地图编辑器', settings: '设置', help: '玩法说明',
    music: '音乐', sfx: '音效', shake: '屏幕震动', lang: '语言', langName: '中文',
    on: '开', off: '关', back: '返回', close: '关闭',
    resume: '继续', restart: '重玩本关', quit: '主菜单', paused: '暂停',
    over: '游戏结束', overBase: '信标被摧毁了。', overTanks: '坦克全部阵亡。',
    retry: '再试一次', clear: '第 {0} 关 完成', next: '下一关', total: '合计', bonus: '无伤奖励',
    score: '得分', best: '最高分', newBest: '新纪录！', lives: '坦克', enemies: '敌军', cannon: '火炮',
    player: '玩家 {0}', out: '出局',
    k_scout: '侦察车', k_trooper: '步兵坦克', k_striker: '突击炮', k_juggernaut: '重装坦克',
    kd_scout: '速度快，装甲薄。', kd_trooper: '标准配置。', kd_striker: '炮弹速度极快。', kd_juggernaut: '需要击中四次。',
    pu_shield: '护盾', pu_upgrade: '火炮升级', pu_freeze: '冰冻', pu_fortify: '加固', pu_nuke: '空袭', pu_life: '增援坦克',
    pud_shield: '12 秒内免疫一切伤害。', pud_upgrade: '依次获得：更快的炮弹、双发、能击穿钢板的穿甲弹。',
    pud_freeze: '所有敌人停止行动 10 秒。', pud_fortify: '信标四周变为钢墙，持续 20 秒。',
    pud_nuke: '摧毁场上所有敌人。', pud_life: '多一辆坦克。',
    ctlTitle: '操作',
    ctl1: '玩家 1：WASD 移动，空格开火。单人游戏时方向键也能移动。',
    ctl2: '玩家 2：方向键移动，回车开火。',
    ctl3: 'P 或 Esc 暂停 · M 静音。',
    ctlPad: '支持手柄：摇杆或十字键移动，任意按键开火。',
    ctlTouch: '触屏：拖动左侧摇杆移动，按住“开火”射击。',
    goalTitle: '任务',
    goal: '消灭本关所有敌方坦克，同时保护地图底部的信标。闪光的敌人被击中时会掉落补给箱。',
    pickups: '补给箱', foes: '敌方坦克', startHint: '回车开始 · 方向键选择',
    fire: '开火', stageN: '第 {0} 关', ready: '准备', custom: '自定义地图',
    ed_brick: '砖墙', ed_steel: '钢墙', ed_water: '水域', ed_bush: '树林', ed_ice: '冰面', ed_erase: '橡皮',
    ed_brush: '笔刷', ed_mirror: '镜像', ed_clear: '清空', ed_load: '复制关卡', ed_play: '试玩此图', ed_done: '完成',
    ed_hint: '点击或拖动绘制，右键擦除。地图会自动保存。',
    tally: '击毁', life: '+1 坦克', pause: '暂停', sound: '声音',
  },
};
function tr(k, ...args) {
  let s = (STR[settings.lang] && STR[settings.lang][k]) ?? STR.en[k] ?? k;
  args.forEach((a, i) => { s = s.replace('{' + i + '}', a); });
  return s;
}
