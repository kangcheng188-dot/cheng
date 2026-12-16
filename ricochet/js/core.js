'use strict';
// ---------------------------------------------------------------------------
// Iron Bastion: Ricochet — constants, helpers, settings and strings
// ---------------------------------------------------------------------------

const CS = 64;          // maze cell size (logical px)
const WT = 6;           // wall thickness
const TAU = Math.PI * 2;

// Tank body (oriented box) and handling
const T_HL = 12.5, T_HW = 11.5;      // half length (along heading), half width
const T_RAD = 15.5;                  // rough radius for tank-vs-tank and AI
const MUZZLE = 17;                   // barrel tip distance from centre
const T_SPEED = 96, T_REV = 70, T_TURN = 3.5;

// Standard shell
const SHELL = { r: 3, speed: 200, life: 8, max: 5, cool: 0.12 };

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const rand = (a, b) => a + Math.random() * (b - a);
const randi = (a, b) => Math.floor(a + Math.random() * (b - a + 1));
const pick = (a) => a[(Math.random() * a.length) | 0];
const angDiff = (a, b) => { let d = (a - b) % TAU; if (d > Math.PI) d -= TAU; else if (d < -Math.PI) d += TAU; return d; };
const gauss = () => { let s = 0; for (let i = 0; i < 4; i++) s += Math.random(); return (s - 2) * 1.73; };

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
  get(k, d) { try { const v = localStorage.getItem('ibricochet.' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem('ibricochet.' + k, JSON.stringify(v)); } catch (e) { /* ignore */ } },
};
const settings = Object.assign({
  music: true, sfx: true, shake: true, lang: null, steer: 'tank',
  diff: 1, coop: 1,                          // campaign
  humans: 1, bots: 1, skill: 1, target: 5,   // versus
}, store.get('settings', {}));
if (settings.lang !== 'en' && settings.lang !== 'zh') settings.lang = /^zh/i.test(navigator.language || '') ? 'zh' : 'en';
const saveSettings = () => store.set('settings', settings);

// ---------------------------------------------------------------------------
// Tank colours (versus slots) and campaign enemy kinds
// ---------------------------------------------------------------------------
const SLOT_PAL = [
  { hull: '#e6b228', hi: '#ffe486', lo: '#8c690c', tur: '#f2c540', trk: '#2a271f', link: '#5b5341', glow: '#ffd75a', ui: '#e6b228' },
  { hull: '#2bb4a1', hi: '#9af2e4', lo: '#135f55', tur: '#3fcab6', trk: '#1f2928', link: '#46625c', glow: '#5ff0d9', ui: '#2bb4a1' },
  { hull: '#c8413c', hi: '#f39a8f', lo: '#681a18', tur: '#d9544c', trk: '#272122', link: '#54413f', glow: '#ff7a66', ui: '#d24a42' },
  { hull: '#7b58c4', hi: '#c4adf2', lo: '#3a2468', tur: '#8d6bd6', trk: '#231f2a', link: '#4c4360', glow: '#b48cff', ui: '#8a68d0' },
  { hull: '#3a7fd0', hi: '#a6cdf7', lo: '#183e6b', tur: '#4b90df', trk: '#1f2329', link: '#434f60', glow: '#7cc0ff', ui: '#4489d8' },
];
const KIND_PAL = {
  rookie: { hull: '#7f8c3b', hi: '#c9d488', lo: '#3c4416', tur: '#8f9c48', trk: '#25261f', link: '#4f5240', glow: '#c9e06a', ui: '#7f8c3b' },
  ranger: { hull: '#d8693a', hi: '#f8ad80', lo: '#83321a', tur: '#e67f4d', trk: '#2a2421', link: '#57473e', glow: '#ff9a5c', ui: '#d8693a' },
  hunter: { hull: '#b3263f', hi: '#ec8195', lo: '#560c1b', tur: '#c63a52', trk: '#251f22', link: '#523d44', glow: '#ff5c78', ui: '#b3263f' },
  warden: { hull: '#56606e', hi: '#b2bccb', lo: '#262b33', tur: '#67717f', trk: '#202226', link: '#4a4e56', glow: '#a9c4e6', ui: '#56606e' },
};

// Bot skill: react = delay before firing at a new solution, bounces = how many
// wall bounces it plans, angles = aim samples, aimErr = radians of noise,
// dodge = chance to react to a threat, look = threat horizon (s).
const SKILLS = [
  { react: 0.42, bounces: 1, angles: 56, aimErr: 0.055, dodge: 0.35, look: 0.55, think: 0.26, lead: 0.4, range: 480, speed: 0.92, max: 2 },
  { react: 0.26, bounces: 2, angles: 96, aimErr: 0.03, dodge: 0.7, look: 0.75, think: 0.19, lead: 0.75, range: 680, speed: 1, max: 3 },
  { react: 0.14, bounces: 3, angles: 150, aimErr: 0.012, dodge: 0.95, look: 0.95, think: 0.13, lead: 1, range: 860, speed: 1.06, max: 3 },
];
const KINDS = {
  rookie: { pts: 100, hp: 1, max: 2, skill: { react: 0.6, bounces: 0, angles: 40, aimErr: 0.09, dodge: 0.12, look: 0.45, think: 0.34, lead: 0.2, range: 420, speed: 0.82 } },
  ranger: { pts: 200, hp: 1, max: 3, skill: { react: 0.36, bounces: 1, angles: 72, aimErr: 0.05, dodge: 0.45, look: 0.6, think: 0.24, lead: 0.6, range: 600, speed: 0.98 } },
  hunter: { pts: 300, hp: 1, max: 4, skill: { react: 0.2, bounces: 3, angles: 132, aimErr: 0.02, dodge: 0.88, look: 0.9, think: 0.15, lead: 0.95, range: 820, speed: 1.1 } },
  warden: { pts: 400, hp: 2, max: 3, skill: { react: 0.3, bounces: 2, angles: 96, aimErr: 0.035, dodge: 0.35, look: 0.7, think: 0.22, lead: 0.7, range: 700, speed: 0.8 } },
};
const ENEMY_KINDS = ['rookie', 'ranger', 'hunter', 'warden'];
// campaign difficulty: scales enemy aim noise / reactions, and player lives
const DIFFS = [
  { key: 'd0', err: 1.6, react: 1.45, dodge: 0.7, lives: 5 },
  { key: 'd1', err: 1, react: 1, dodge: 1, lives: 4 },
  { key: 'd2', err: 0.7, react: 0.75, dodge: 1.1, lives: 3 },
];

// Weapons in supply crates
const WEAPONS = ['scatter', 'gatling', 'rail', 'seeker', 'cluster', 'mine', 'shield'];
const W_WEIGHT = { scatter: 1, gatling: 1, rail: 0.8, seeker: 0.85, cluster: 0.9, mine: 0.7, shield: 0.7 };

// Floor/wall themes
const THEMES = [
  { key: 'depot', floor: ['#cdc5ae', '#c6bea6', '#d4ccb6'], line: 'rgba(70,60,40,0.10)', speck: 'rgba(60,50,30,0.10)', wall: '#3a3e33', top: '#596050', edge: '#7c846f', shadow: 'rgba(40,34,20,0.28)' },
  { key: 'dune', floor: ['#dcc493', '#d4bb88', '#e2cc9e'], line: 'rgba(110,80,30,0.12)', speck: 'rgba(120,85,30,0.12)', wall: '#563f2a', top: '#7a5c3e', edge: '#a07c55', shadow: 'rgba(80,50,20,0.28)' },
  { key: 'frost', floor: ['#dde6ea', '#d4dee3', '#e6eef1'], line: 'rgba(50,80,100,0.10)', speck: 'rgba(60,90,110,0.10)', wall: '#34404d', top: '#4f6071', edge: '#7890a6', shadow: 'rgba(30,50,70,0.26)' },
  { key: 'moss', floor: ['#c4c9b4', '#bcc2ab', '#cbcfbc'], line: 'rgba(40,60,20,0.12)', speck: 'rgba(40,60,20,0.12)', wall: '#2f3a28', top: '#4a5a3d', edge: '#6e8159', shadow: 'rgba(25,40,15,0.3)' },
];

// ---------------------------------------------------------------------------
// Strings
// ---------------------------------------------------------------------------
const STR = {
  en: {
    kicker: 'Iron Bastion', title: 'Ricochet', tag: 'Bouncing-shell tank duels in shifting mazes',
    campaign: 'Campaign', versus: 'Versus', settings: 'Settings', help: 'How to play',
    players: 'Players', solo: '1 player', coop: '2 players (co-op)', mission: 'Mission', diff: 'Difficulty',
    d0: 'Recruit', d1: 'Veteran', d2: 'Elite', start: 'Start', startBattle: 'Start battle',
    humans: 'Human players', bots: 'Computer tanks', skill: 'Computer skill', target: 'Points to win',
    s0: 'Easy', s1: 'Normal', s2: 'Hard', none: 'None',
    music: 'Music', sfx: 'Sound effects', shake: 'Screen shake', lang: 'Language', langName: 'English',
    steer: 'Keyboard steering', steer_tank: 'Rotate & drive', steer_direct: 'Point & go',
    on: 'On', off: 'Off', back: 'Back',
    resume: 'Resume', restart: 'Restart', quit: 'Main menu', paused: 'Paused',
    round: 'Round', roundN: 'Round {0}', missionN: 'Mission {0}', firstTo: 'First to {0}', foesLeft: '{0} enemies',
    fight: 'Fight!', scores: '{0} scores', youScore: 'You score!', draw: 'Draw — nobody scores', wins: '{0} wins!', youWin: 'You win!', matchOver: 'Match over',
    rematch: 'Rematch', next: 'Next mission', retry: 'Try again', clear: 'Mission {0} complete',
    over: 'Game over', overSub: 'All tanks lost on mission {0}.',
    score: 'Score', best: 'Best', newBest: 'New record!', lives: 'Tanks', enemies: 'Enemies', kills: 'Kills',
    bonusClear: 'Mission bonus', bonusFlawless: 'Flawless bonus', total: 'Total',
    p: 'P{0}', cpu: 'CPU {0}', player: 'Player {0}', you: 'You', out: 'Out', life: '+1 tank', skip: 'Fire or Enter to continue',
    fast: 'Fast-forward',
    k_rookie: 'Rookie', k_ranger: 'Ranger', k_hunter: 'Hunter', k_warden: 'Warden',
    kd_rookie: 'Only takes straight shots.', kd_ranger: 'Banks shots off one wall.', kd_hunter: 'Plans multi-bounce shots and dodges.', kd_warden: 'Armoured — needs two hits.',
    w_scatter: 'Scattershot', w_gatling: 'Chaingun', w_rail: 'Railgun', w_seeker: 'Seeker', w_cluster: 'Cluster shell', w_mine: 'Mines', w_shield: 'Deflector',
    wd_scatter: 'Nine pellets in a wide cone. Short range.',
    wd_gatling: 'A two-second stream of fast rounds.',
    wd_rail: 'Charges for a moment, then fires a beam that bounces four times.',
    wd_seeker: 'A missile that finds its own way to the nearest enemy. Shells can shoot it down.',
    wd_cluster: 'Bursts into fragments after a moment — or when you fire again.',
    wd_mine: 'Drop two mines behind you. They fade out once armed.',
    wd_shield: 'Shells glance off you for 7 seconds.',
    goalTitle: 'How it works',
    goal1: 'Shells bounce off every wall and keep flying for several seconds. They hit anyone — including you.',
    goal2: 'Versus: last tank standing scores a point. Each round is a new maze.',
    goal3: 'Campaign: clear every enemy tank in each mission. Missions get bigger and the enemies get smarter.',
    ctlTitle: 'Controls',
    ctl1: 'Player 1 — W/S drive, A/D turn, Space fires. In 1-player games the arrow keys and Enter work too.',
    ctl2: 'Player 2 — arrow keys drive and turn, Enter fires.',
    ctl3: 'P or Esc pauses · M mutes everything.',
    ctlPad: 'Gamepads work: left stick points the tank, D-pad drives and turns, any face button fires.',
    ctlTouch: 'Touch: drag the pad toward where you want to go, tap Fire to shoot.',
    weapons: 'Supply crates', foes: 'Campaign enemies', startHint: 'Enter selects · arrow keys choose',
    fire: 'Fire', pause: 'Pause', sound: 'Sound',
  },
  zh: {
    kicker: '钢铁堡垒', title: '反弹', tag: '炮弹会反弹的迷宫坦克对决',
    campaign: '闯关模式', versus: '对战模式', settings: '设置', help: '玩法说明',
    players: '玩家人数', solo: '单人', coop: '双人合作', mission: '任务', diff: '难度',
    d0: '新兵', d1: '老兵', d2: '精英', start: '开始', startBattle: '开始对战',
    humans: '真人玩家', bots: '电脑坦克', skill: '电脑水平', target: '获胜分数',
    s0: '简单', s1: '普通', s2: '困难', none: '无',
    music: '音乐', sfx: '音效', shake: '屏幕震动', lang: '语言', langName: '中文',
    steer: '键盘操控', steer_tank: '旋转行驶', steer_direct: '指向行驶',
    on: '开', off: '关', back: '返回',
    resume: '继续', restart: '重新开始', quit: '主菜单', paused: '暂停',
    round: '回合', roundN: '第 {0} 回合', missionN: '任务 {0}', firstTo: '先得 {0} 分获胜', foesLeft: '敌军 {0} 辆',
    fight: '开战！', scores: '{0} 得分', youScore: '你得分！', draw: '平局，无人得分', wins: '{0} 获胜！', youWin: '你赢了！', matchOver: '比赛结束',
    rematch: '再来一局', next: '下一个任务', retry: '再试一次', clear: '任务 {0} 完成',
    over: '游戏结束', overSub: '在任务 {0} 中全军覆没。',
    score: '得分', best: '最高分', newBest: '新纪录！', lives: '坦克', enemies: '敌军', kills: '击毁',
    bonusClear: '任务奖励', bonusFlawless: '无伤奖励', total: '合计',
    p: '玩家{0}', cpu: '电脑 {0}', player: '玩家 {0}', you: '你', out: '出局', life: '+1 坦克', skip: '按开火或回车继续',
    fast: '快进',
    k_rookie: '新兵', k_ranger: '游骑兵', k_hunter: '猎手', k_warden: '守卫',
    kd_rookie: '只会直线射击。', kd_ranger: '会利用一次反弹射击。', kd_hunter: '会计算多次反弹，还会躲闪。', kd_warden: '装甲坦克，需要击中两次。',
    w_scatter: '霰弹', w_gatling: '机枪', w_rail: '磁轨炮', w_seeker: '追踪导弹', w_cluster: '集束弹', w_mine: '地雷', w_shield: '偏导护盾',
    wd_scatter: '九枚弹丸扇形射出，射程短。',
    wd_gatling: '持续两秒的高速连射。',
    wd_rail: '短暂蓄能后射出光束，可反弹四次。',
    wd_seeker: '自动寻路追踪最近的敌人，可以被炮弹击落。',
    wd_cluster: '片刻后炸裂成碎片，再按一次开火可提前引爆。',
    wd_mine: '在身后布下两枚地雷，启动后会隐去。',
    wd_shield: '7 秒内炮弹会从你身上弹开。',
    goalTitle: '玩法',
    goal1: '炮弹碰到墙会反弹，并持续飞行好几秒。它会击中任何坦克——包括你自己。',
    goal2: '对战：最后存活的坦克得一分。每回合都是新的迷宫。',
    goal3: '闯关：消灭每个任务中的所有敌方坦克。迷宫越来越大，敌人也越来越聪明。',
    ctlTitle: '操作',
    ctl1: '玩家 1：W/S 前进后退，A/D 转向，空格开火。单人游戏时方向键和回车也可以用。',
    ctl2: '玩家 2：方向键移动和转向，回车开火。',
    ctl3: 'P 或 Esc 暂停 · M 静音。',
    ctlPad: '支持手柄：左摇杆指向行驶，十字键前进和转向，任意按键开火。',
    ctlTouch: '触屏：朝想去的方向拖动摇杆，点“开火”射击。',
    weapons: '补给箱', foes: '闯关敌人', startHint: '回车确认 · 方向键选择',
    fire: '开火', pause: '暂停', sound: '声音',
  },
};
function tr(k, ...args) {
  let s = (STR[settings.lang] && STR[settings.lang][k]) ?? STR.en[k] ?? k;
  args.forEach((a, i) => { s = s.replace('{' + i + '}', a); });
  return s;
}
