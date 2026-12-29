/* 坚果要塞:数值与内容表。纯数据,浏览器与 Node 通用。 */
(function (root) {
  'use strict';
  const NK = root.NK || (root.NK = {});

  Object.assign(NK, {
    VIEW_W: 1280, VIEW_H: 720,
    COLS: 9, ROWS: 5,
    CELL_W: 112, CELL_H: 112,
    FIELD_X: 200, FIELD_Y: 72,
    BELT_MAX: 10, VIP_MAX: 100, STAR_MAX: 3,
  });
  NK.FIELD_R = NK.FIELD_X + NK.COLS * NK.CELL_W;
  NK.cellX = c => NK.FIELD_X + c * NK.CELL_W + NK.CELL_W / 2;
  NK.rowY = r => NK.FIELD_Y + r * NK.CELL_H + NK.CELL_H / 2;

  /* 坚果家族。weight 是传送带发牌权重;parts 表示由哪两种材料杂交而成。 */
  NK.UNITS = {
    hazel:   { name: '榛子弹手', hp: 300, weight: 22, shooter: true,
      atk: { type: 'shot', dmg: 30, cd: 1.35, kind: 'nut' }, desc: '拉起弹弓打出果壳弹,最可靠的火力。' },
    walnut:  { name: '核桃盾卫', hp: 2600, weight: 13,
      desc: '顶着头盔的硬壳守卫,专门挡在最前面。' },
    burr:    { name: '板栗刺球', hp: 1300, thorns: 26, weight: 8,
      desc: '敌人每咬一口都会被刺扎伤。' },
    peanut:  { name: '花生双子', hp: 320, weight: 11, shooter: true,
      atk: { type: 'shot', dmg: 25, cd: 1.45, burst: 2, kind: 'nut' }, desc: '上下两兄弟,一次连发两弹。' },
    coconut: { name: '椰子投手', hp: 380, weight: 9, shooter: true,
      atk: { type: 'lob', dmg: 95, cd: 2.8, splash: 70, kind: 'nut' }, desc: '抛出椰子砸一小片,能打到盾后的敌人。' },
    almond:  { name: '薄荷杏仁', hp: 300, weight: 10, shooter: true,
      atk: { type: 'shot', dmg: 24, cd: 1.4, kind: 'ice' }, desc: '清凉弹让敌人减速。' },
    pine:    { name: '松果雷', hp: 9999, weight: 6, bomb: { delay: 0.8, dmg: 1600, radius: 1.45 },
      desc: '放下片刻后爆炸,波及周围九格。' },
    chili:   { name: '火椒腰果', hp: 9999, weight: 5, bomb: { delay: 0.7, dmg: 1300, lane: true },
      desc: '点燃整整一行。' },

    turret:  { name: '铁甲炮台', hp: 2200, parts: ['hazel', 'walnut'], shooter: true,
      atk: { type: 'shot', dmg: 52, cd: 1.3, kind: 'iron' }, desc: '又硬又能打的移动炮楼。' },
    gatling: { name: '连珠花生', hp: 420, parts: ['hazel', 'peanut'], shooter: true,
      atk: { type: 'shot', dmg: 30, cd: 1.35, burst: 4, kind: 'nut' }, desc: '一轮四连发,火力凶猛。' },
    frostgun:{ name: '霜晶弹手', hp: 420, parts: ['hazel', 'almond'], shooter: true,
      atk: { type: 'shot', dmg: 36, cd: 1.0, kind: 'ice' }, desc: '高速冰弹,敌人寸步难行。' },
    flame:   { name: '烈焰弹手', hp: 420, parts: ['hazel', 'chili'], shooter: true,
      atk: { type: 'shot', dmg: 46, cd: 1.2, kind: 'fire', pierce: 3 }, desc: '火弹能贯穿三个敌人并灼烧。' },
    fortress:{ name: '刺甲要塞', hp: 6000, thorns: 70, parts: ['walnut', 'burr'],
      desc: '极厚的刺壳,咬它等于自讨苦吃。' },
    bastion: { name: '椰壳堡垒', hp: 3200, parts: ['walnut', 'coconut'], shooter: true,
      atk: { type: 'lob', dmg: 130, cd: 2.5, splash: 85, kind: 'nut' }, desc: '能挨打的重型投石机。' },
    icewarden:{ name: '寒霜卫士', hp: 3600, parts: ['walnut', 'almond'], chill: true,
      desc: '凡是啃它的敌人都会被冻僵。' },
    mine:    { name: '爆壳核桃', hp: 1800, parts: ['walnut', 'pine'], deathBoom: { dmg: 1400, radius: 1.45 },
      desc: '壳一碎就轰然爆开。' },
    cannon:  { name: '爆裂椰炮', hp: 600, parts: ['coconut', 'pine'], shooter: true,
      atk: { type: 'lob', dmg: 210, cd: 2.9, splash: 120, wide: true, kind: 'boom' }, desc: '爆炸椰弹,波及上下三行,无视护甲。' },
    lava:    { name: '熔岩板栗', hp: 2400, thorns: 40, parts: ['burr', 'chili'], aura: 55,
      desc: '持续灼烧周围一圈的敌人。' },
    legion:  { name: '花生军团', hp: 600, parts: ['peanut', 'peanut'], shooter: true, threeLanes: true,
      atk: { type: 'shot', dmg: 28, cd: 1.35, burst: 2, kind: 'nut' }, desc: '同时向上中下三行开火。' },
    yinyang: { name: '冰火杏椒', hp: 500, parts: ['almond', 'chili'], shooter: true,
      atk: { type: 'shot', dmg: 56, cd: 1.05, kind: 'ice', alt: 'fire' }, desc: '冰弹与火弹轮番上阵。' },
    king:    { name: '至尊坚果王', hp: 7000, parts: ['walnut', 'walnut'], shooter: true, threeLanes: true,
      atk: { type: 'shot', dmg: 55, cd: 1.5, kind: 'gold', pierce: 2 }, desc: '黄金外壳,三行开火。两张核桃叠出的王者。' },
  };

  NK.BASE = Object.keys(NK.UNITS).filter(k => !NK.UNITS[k].parts);
  NK.HYBRIDS = Object.keys(NK.UNITS).filter(k => NK.UNITS[k].parts);
  NK.pairKey = (a, b) => (a < b ? a + '+' + b : b + '+' + a);
  NK.RECIPES = {};
  for (const k of NK.HYBRIDS) NK.RECIPES[NK.pairKey(...NK.UNITS[k].parts)] = k;

  /* 夜袭军团。cost 用于编排波次,from 是出现时机(总波数的比例)。 */
  NK.ENEMIES = {
    vole:   { name: '蒙面田鼠', hp: 210, speed: 22, dmg: 70, cost: 1, from: 0, w: 60, desc: '军团里最常见的小贼。' },
    ant:    { name: '蚂蚁突击队', hp: 80, speed: 38, dmg: 35, cost: 0.45, from: 0.08, w: 40, pack: 3, desc: '个头小,跑得快,成群结队。' },
    snail:  { name: '铁壳蜗牛', hp: 650, speed: 13, dmg: 90, armor: 0.35, cost: 2.6, from: 0.14, w: 30, desc: '铁壳能抵挡部分伤害,爆炸可破。' },
    hopper: { name: '风镜蚂蚱', hp: 280, speed: 32, dmg: 70, jumper: true, cost: 2, from: 0.22, w: 26, desc: '会跳过遇到的第一个守卫。' },
    moth:   { name: '鬼面夜蛾', hp: 190, speed: 25, dmg: 0, fly: true, cost: 2, from: 0.30, w: 22, desc: '飞在空中,挡不住,只能打下来。' },
    mole:   { name: '矿灯鼹鼠', hp: 340, speed: 20, dmg: 110, digger: true, cost: 3, from: 0.38, w: 18, desc: '从地下钻到后排,后方要留火力。' },
    toad:   { name: '蟾蜍医师', hp: 520, speed: 16, dmg: 60, healer: 90, cost: 3.6, from: 0.44, w: 12, desc: '定时治疗身边的同伙,优先打掉。' },
    crow:   { name: '偷果乌鸦', hp: 260, speed: 95, dmg: 0, fly: true, thief: true, cost: 3, from: 0.50, w: 14, desc: '要把守卫叼走!点击它可以驱赶。' },
    mantis: { name: '快刀螳螂', hp: 450, speed: 34, dmg: 190, cost: 3.6, from: 0.60, w: 18, desc: '双刀连斩,拆墙很快。' },
    rhino:  { name: '独角冲车', hp: 1200, speed: 20, dmg: 160, charger: 1100, armor: 0.15, cost: 5.5, from: 0.68, w: 14, desc: '高速冲撞第一个目标,之后慢下来。' },
    boss:   { name: '机关虫王', hp: 9500, speed: 6.5, dmg: 500, boss: true, cost: 0, from: 1, w: 0, desc: '最终首领:召唤蚂蚁、震地击晕,半血后狂暴换行。' },
  };

  NK.DIFF = {
    hard:   { name: '困难', waves: 24, flags: [8, 16, 24], firstWave: 20, waveGap: 15, beltEvery: 4.9,
      hp: 1.25, speed: 1.05, dmg: 1.1, budget: 1.3, flagBonus: 12, trap: 0.09, bossHp: 1.25, ramp: 2.4, vipGain: 1.3 },
    normal: { name: '普通', waves: 18, flags: [6, 12, 18], firstWave: 24, waveGap: 17, beltEvery: 3.5,
      hp: 0.9, speed: 0.93, dmg: 0.9, budget: 0.6, flagBonus: 5, trap: 0.03, bossHp: 0.8, ramp: 0.5, vipGain: 2.1 },
  };

  NK.SKILLS = {
    gold:  { name: '金甲时刻', desc: '全体回满血,8 秒无敌' },
    rain:  { name: '礼盒雨',   desc: '传送带立刻补 3 张,含 2 个礼盒' },
    quake: { name: '震地令',   desc: '全场敌人受伤并击晕 4 秒' },
  };
})(typeof window !== 'undefined' ? window : globalThis);
