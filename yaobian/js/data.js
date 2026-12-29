/* 窑变守夜人 — 数据表：六种坯、二十一种窑变、墨祟、秘诀、模式 */
(function (root) {
'use strict';
const LANES = 5, COLS = 8, BUILD_COLS = 7;

// 六种“坯”。任何器物都是 1~3 个坯的组合。
const ORDER = 'GLHPBT';
const COMP = {
  G: { name: '缸', full: '大肚缸', cost: 50, cd: 5, hp: 900, ep: '厚胎', act: '挡路。每 25 秒陈化一次，最多三次，越陈越厚，陈化后还会慢慢出炭。' },
  L: { name: '炉', full: '炭炉', cost: 60, cd: 7, hp: 260, ep: '赤焰', act: '每 9 秒产出 12 炭火。同场越多，新炉越贵。' },
  H: { name: '壶', full: '青釉壶', cost: 90, cd: 4, hp: 260, ep: '流泉', act: '沿本行喷出滚茶，单体、连续。' },
  P: { name: '瓶', full: '冰裂瓶', cost: 110, cd: 7, hp: 260, ep: '冰魄', act: '射出冰针，穿透整行并使墨祟迟缓。' },
  B: { name: '铃', full: '鎏金铃', cost: 100, cd: 7, hp: 260, ep: '玄音', act: '震出音环，伤及邻行，击退并短暂定身。' },
  T: { name: '雷', full: '霹雳罐', cost: 140, cd: 9, hp: 260, ep: '惊雷', act: '抛出火药罐，落点溅射。打不到飞在空中的。' }
};

// 二十一种两坯窑变；三坯器物会同时拥有它包含的每一种窑变
const PAIR = {
  GG: ['重胎巨缸', '受到的伤害减少 35%'],
  GL: ['暖炭缸', '挨打时把冲击烧成炭火'],
  GH: ['龙嘴缸', '被咬时喷出滚茶反击'],
  GP: ['冰纹缸', '咬它的墨祟会被冻慢'],
  GB: ['镇魂缸', '每 8 秒把邻行的墨祟引到自己这一行'],
  GT: ['震天缸', '碎裂时引爆，重创周围'],
  LL: ['龙窑炉', '产炭提高 50%'],
  LH: ['沸茶炉', '滚茶点燃目标，持续灼烧'],
  LP: ['琉璃灯', '冰针折射到相邻两行，伤害减半'],
  LB: ['更夫炉', '持续修补身边一格内的器物'],
  LT: ['炸窑炉', '被它炸死的墨祟会掉炭火'],
  HH: ['三江壶', '同时向相邻两行喷茶'],
  HP: ['冷泉壶', '滚茶变冷泉：附带迟缓，对迟缓目标增伤 60%'],
  HB: ['回音壶', '茶滴命中后弹向附近另一只墨祟'],
  HT: ['火龙壶', '每第 5 滴茶会爆炸'],
  PP: ['千片瓶', '命中叠加裂纹，每层使目标多受 6% 伤害'],
  PB: ['霜钟', '每第 3 次音环把目标彻底冻住'],
  PT: ['寒雷罐', '落点留下一片冰面'],
  BB: ['大编钟', '音环更大，并让身边器物出手更快'],
  BT: ['雷鸣钟', '爆炸定身，并跳出三道电弧'],
  TT: ['连珠雷', '每次抛掷再散出两枚小雷']
};
const PURE3 = { GGG: '镇海神缸', LLL: '万年龙窑', HHH: '九曲仙壶', PPP: '雨过天青', BBB: '太和金钟', TTT: '霹雳鼎' };

const infoMemo = {};
function sortComps(s) { return [...s].sort((a, b) => ORDER.indexOf(a) - ORDER.indexOf(b)).join(''); }
function info(comps) {
  if (infoMemo[comps]) return infoMemo[comps];
  const n = {}, pairs = {};
  for (const c of comps) n[c] = (n[c] || 0) + 1;
  for (let i = 0; i < comps.length; i++) for (let j = i + 1; j < comps.length; j++) pairs[comps[i] + comps[j]] = 1;
  let name;
  if (comps.length === 1) name = COMP[comps].full;
  else if (comps.length === 2) name = PAIR[comps][0];
  else if (PURE3[comps]) name = PURE3[comps];
  else {
    const dbl = Object.keys(n).find(k => n[k] === 2);
    name = dbl ? COMP[Object.keys(n).find(k => n[k] === 1)].ep + PAIR[dbl + dbl][0]
               : COMP[comps[2]].ep + PAIR[comps.slice(0, 2)][0];
  }
  let cost = 0; for (const c of comps) cost += COMP[c].cost;
  if (comps.length === 3) cost += 40;
  return infoMemo[comps] = { comps, n, pairs, name, cost };
}
const ALL = [];
for (const a of ORDER) ALL.push(a);
for (let i = 0; i < 6; i++) for (let j = i; j < 6; j++) ALL.push(ORDER[i] + ORDER[j]);
for (let i = 0; i < 6; i++) for (let j = i; j < 6; j++) for (let k = j; k < 6; k++) ALL.push(ORDER[i] + ORDER[j] + ORDER[k]);

// 墨祟
const FOE = {
  blot:   { name: '墨点', hp: 130, spd: .23, dps: 55, heat: 3, cost: 1, desc: '滴在纸上便长出脚来。没什么本事，就是多。' },
  fox:    { name: '飞白狐', hp: 95, spd: .52, dps: 45, heat: 3, cost: 1.4, desc: '一笔枯墨扫成的狐狸，跑得极快，专找没设防的一行。' },
  rock:   { name: '皴石怪', hp: 170, shell: 320, spd: .17, dps: 80, heat: 5, cost: 2.6, desc: '石壳会削弱每一次小伤害。用雷罐，或叠裂纹。' },
  seep:   { name: '渗墨鳗', hp: 190, spd: .3, dps: 60, heat: 4, cost: 2, desc: '碰到第一件器物时渗进纸里，从它背后钻出来。' },
  crane:  { name: '墨鹤', hp: 150, spd: .3, dps: 0, fly: 1, heat: 4, cost: 2.2, desc: '从缸顶上飞过去。雷罐打不到它，茶、冰针和音环可以。' },
  seal:   { name: '朱印', hp: 260, spd: .15, dps: 50, heat: 6, cost: 3, desc: '隔着四格盖章。被盖住的器物会停手五秒。' },
  worm:   { name: '画蠹', hp: 170, spd: .24, dps: 55, heat: 4, cost: 2.4, desc: '打散之后，会裂成三只小蠹继续往前爬。' },
  larva:  { name: '小蠹', hp: 45, spd: .38, dps: 25, heat: 1, cost: .5, desc: '画蠹裂出来的，单只很弱，成群时要用溅射。' },
  turtle: { name: '砚龟', hp: 620, spd: .12, dps: 90, heat: 8, cost: 4.5, desc: '背着一方砚台，不断给身边的墨祟添墨回血。先打它。' },
  tiger:  { name: '墨虎', hp: 1900, spd: .13, dps: 150, heat: 25, boss: 1, cost: 20, desc: '每隔几秒扑向另一行，落地重击。落点会提前标出朱圈。' },
  mount:  { name: '墨山', hp: 3000, shell: 1500, spd: .075, dps: 190, heat: 30, boss: 1, cost: 30, desc: '会走路的山。沿途抖落墨点；石壳破开后会僵住四秒。' },
  dragon: { name: '墨龙', hp: 9500, spd: .055, dps: 210, wide: 1, heat: 50, boss: 1, cost: 60, desc: '占据三行。吐墨前整行会泛红；半血之后一次吐两行，并唤来墨鹤。' }
};

const PERK = {
  glaze:  ['厚釉', '所有器物的耐久 +20%'],
  quick:  ['急火', '所有器物出手快 12%'],
  coal:   ['余烬', '自然积攒的炭火 +40%'],
  gold:   ['金缮匠', '金缮花费减半，碎瓷多留 12 秒'],
  aged:   ['陈年窖', '缸的陈化快 40%'],
  tea:    ['滚茶', '壶的伤害 +30%'],
  frost:  ['冰裂', '瓶的伤害 +30%，迟缓更强'],
  echo:   ['余音', '铃的伤害 +30%，音环大 25%'],
  powder: ['火药方', '雷的伤害 +25%，溅射大 25%'],
  bellow: ['风箱', '窑温上升快 35%'],
  wood:   ['添薪', '立刻多一盏窑火'],
  trine:  ['三昧', '三坯器物的伤害 +20%'],
  luck:   ['碎碎平安', '器物碎裂时返还 50 炭火，并定住周围的墨祟'],
  hands:  ['快手', '坯的冷却缩短 25%'],
  temper: ['回火', '没在挨打的器物每秒回复 1.5% 耐久'],
  fresh:  ['开片', '每次窑变都会修满耐久，并护体 4 秒']
};

// 模式。w 是逐波手写的来犯名单：[种类, 数量, 浓墨精英数]
const MODE = {
  apprentice: {
    name: '学徒夜', tag: '入门', sub: '六波 · 五盏窑火 · 任意摆放',
    lives: 5, ember: 260, passive: 4.2, jarOnly: false, prep: 16, hp0: .8, hpk: .04, picks: 2,
    w: [
      { t: '起笔', u: [['blot', 4]] },
      { t: '落墨', u: [['blot', 7]] },
      { t: '枯笔', u: [['blot', 5], ['fox', 4]] },
      { t: '叠石', u: [['blot', 6], ['rock', 3]] },
      { t: '点睛', u: [['blot', 6], ['crane', 3], ['fox', 3]] },
      { t: '虎啸', u: [['tiger', 1], ['blot', 8]] }
    ]
  },
  trial: {
    name: '万缸试炼', tag: '困难', sub: '十八波 · 三盏窑火 · 只有缸能直接落纸',
    lives: 3, ember: 300, passive: 4.6, jarOnly: true, prep: 13, hp0: 1, hpk: .18, hpq: .022, picks: 3,
    w: [
      { t: '洇', u: [['blot', 5]] },
      { t: '枯笔', u: [['blot', 6], ['fox', 3]] },
      { t: '叠石', u: [['blot', 7], ['rock', 3]] },
      { t: '过纸', u: [['seep', 5], ['blot', 6]] },
      { t: '钤印', u: [['seal', 2], ['blot', 8], ['fox', 4]] },
      { t: '虎踞', u: [['tiger', 1], ['blot', 8], ['rock', 2]] },
      { t: '鹤影', u: [['crane', 6], ['blot', 8]] },
      { t: '蛀卷', u: [['worm', 7], ['rock', 3]] },
      { t: '浓墨', u: [['blot', 10, 5], ['seep', 5], ['fox', 5]] },
      { t: '宿墨', u: [['turtle', 2], ['blot', 10], ['worm', 4]] },
      { t: '封卷', u: [['seal', 5], ['rock', 6], ['crane', 4]] },
      { t: '移山', u: [['mount', 1], ['fox', 8], ['seep', 5]] },
      { t: '疾书', u: [['fox', 18, 7], ['crane', 6]] },
      { t: '千皴', u: [['rock', 12, 4], ['turtle', 2]] },
      { t: '蚀骨', u: [['worm', 10, 3], ['seep', 9], ['seal', 3]] },
      { t: '乱云', u: [['crane', 12, 4], ['blot', 14, 7], ['turtle', 2]] },
      { t: '焦墨', u: [['tiger', 2], ['rock', 8], ['seal', 4], ['seep', 6]] },
      { t: '画龙', u: [['dragon', 1], ['blot', 14, 5], ['crane', 5], ['rock', 6], ['worm', 5]] }
    ]
  },
  endless: {
    name: '无尽长卷', tag: '无尽', sub: '没有尽头 · 三盏窑火 · 任意摆放',
    lives: 3, ember: 260, passive: 4.6, jarOnly: false, prep: 12, hp0: 1, hpk: .1, hpq: .016, picks: 3, endless: true
  }
};

const api = { LANES, COLS, BUILD_COLS, ORDER, COMP, PAIR, PURE3, ALL, FOE, PERK, MODE, info, sortComps };
if (typeof module !== 'undefined') module.exports = api; else root.D = api;
})(typeof window !== 'undefined' ? window : globalThis);
