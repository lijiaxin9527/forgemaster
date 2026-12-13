/* ===========================================================
   FORGEMASTER — 内容数据
   =========================================================== */
(function () {
  'use strict';

  const WEAPONS = {
    blade: {
      id: 'blade', name: '长刀', icon: 'w_blade', color: 0xffd27a, kind: 'melee',
      dmg: 14, atkTime: 0.30, combo: 3, range: 80, arc: 115, knock: 150,
      desc: '三段连斩，第三段挑空重击。',
      skill: { name: '旋风斩', cd: 7, desc: '旋身连斩，切割周围所有敌人' },
    },
    dagger: {
      id: 'dagger', name: '双匕', icon: 'w_dagger', color: 0x9fe8ff, kind: 'melee',
      dmg: 7.5, atkTime: 0.19, combo: 4, range: 58, arc: 80, knock: 90,
      desc: '极速四连刺，暴击率 +8%。', bonus: { crit: 0.08 },
      skill: { name: '影袭', cd: 5, desc: '瞬步穿过敌群，必定暴击' },
    },
    hammer: {
      id: 'hammer', name: '战锤', icon: 'w_hammer', color: 0xff9a5c, kind: 'melee',
      dmg: 27, atkTime: 0.52, combo: 2, range: 92, arc: 130, knock: 320,
      desc: '沉重两连砸，第三击震地。', bonus: { armor: 6 },
      skill: { name: '震地', cd: 9, desc: '砸裂地面，击晕并击退全场敌人' },
    },
    staff: {
      id: 'staff', name: '法杖', icon: 'w_staff', color: 0xb07de0, kind: 'ranged',
      dmg: 13, atkTime: 0.34, combo: 1, range: 460, arc: 20, knock: 60, projSpeed: 430,
      desc: '发射奥术弹，射程极远。',
      skill: { name: '陨星', cd: 8, desc: '在光标处砸下陨星，范围爆炸' },
    },
    bow: {
      id: 'bow', name: '长弓', icon: 'w_bow', color: 0x8fcf5a, kind: 'ranged',
      dmg: 11, atkTime: 0.26, combo: 1, range: 560, arc: 12, knock: 40, projSpeed: 680, pierce: 1,
      desc: '高速穿甲箭，可穿透一个敌人。',
      skill: { name: '箭雨', cd: 9, desc: '向光标区域倾泻箭雨' },
    },
    whip: {
      id: 'whip', name: '长鞭', icon: 'w_whip', color: 0xe8a0ff, kind: 'melee',
      dmg: 9.5, atkTime: 0.26, combo: 3, range: 122, arc: 160, knock: 100,
      desc: '大范围横扫，攻击距离极长。',
      skill: { name: '缠魂', cd: 8, desc: '抽出灵魂锁链，把敌人拽到面前' },
    },
  };

  const WEAPON_ORDER = ['blade', 'dagger', 'hammer', 'staff', 'bow', 'whip'];

  const UNLOCK_COST = { blade: 0, dagger: 60, hammer: 90, staff: 120, bow: 150, whip: 180 };

  const SLOTS = {
    weapon: { name: '武器', icon: 'w_blade' },
    helm: { name: '头盔', icon: 'slot_helm' },
    chest: { name: '胸甲', icon: 'slot_chest' },
    boots: { name: '靴子', icon: 'slot_boots' },
  };

  const RARITY = [
    { name: '粗制', color: '#9aa0aa', affix: 1, sockets: 0, mult: 1.0 },
    { name: '精良', color: '#6fcf7a', affix: 2, sockets: 1, mult: 1.15 },
    { name: '稀有', color: '#6aa7ff', affix: 3, sockets: 2, mult: 1.32 },
    { name: '史诗', color: '#c07dff', affix: 4, sockets: 3, mult: 1.55 },
    { name: '传说', color: '#ffb347', affix: 5, sockets: 4, mult: 1.85 },
  ];

  const BASE_NAMES = {
    weapon: {
      blade: ['长刀', '斩骨刀', '月牙刃'],
      dagger: ['双匕', '影牙', '毒吻'],
      hammer: ['战锤', '碎颅锤', '锻炉锤'],
      staff: ['法杖', '灰烬杖', '星辉杖'],
      bow: ['长弓', '猎骨弓', '风弦'],
      whip: ['长鞭', '缚魂索', '血藤'],
    },
    helm: ['头盔', '铁盔', '骨面盔', '鸦羽冠'],
    chest: ['胸甲', '锁子甲', '熔渣胸铠', '龙鳞甲'],
    boots: ['靴子', '皮靴', '疾风靴', '踏火履'],
  };

  const PREFIX = ['锈蚀的', '磨损的', '沉重的', '轻巧的', '嗜血的', '灼热的', '霜寒的', '雷鸣的', '古老的', '亡者的', '炉火的', '深渊的'];

  const RARITY_PREFIX = ['', '精工', '大师', '传世', '神话'];

  const AFFIXES = [
    { k: 'atk', name: '攻击', pct: true, base: 0.055, w: 10 },
    { k: 'hp', name: '生命', pct: false, base: 9, w: 10 },
    { k: 'crit', name: '暴击率', pct: true, base: 0.028, w: 7 },
    { k: 'critdmg', name: '暴击伤害', pct: true, base: 0.10, w: 7 },
    { k: 'aspd', name: '攻击速度', pct: true, base: 0.045, w: 6 },
    { k: 'move', name: '移动速度', pct: true, base: 0.035, w: 6 },
    { k: 'lifesteal', name: '生命偷取', pct: true, base: 0.018, w: 4 },
    { k: 'elem', name: '元素伤害', pct: true, base: 0.06, w: 4 },
    { k: 'armor', name: '护甲', pct: false, base: 4, w: 6 },
    { k: 'gold', name: '金币获取', pct: true, base: 0.08, w: 3 },
    { k: 'cdr', name: '冷却缩减', pct: true, base: 0.04, w: 4 },
  ];

  const EVOLUTIONS = {
    weapon: [
      { id: 'sharp', name: '锋锐', desc: '伤害 +12%', mod: { atk: 0.12 } },
      { id: 'swift', name: '疾风', desc: '攻击速度 +15%', mod: { aspd: 0.15 } },
      { id: 'wave', name: '裂空', desc: '每次攻击射出剑风', mod: { wave: 1 } },
      { id: 'blood', name: '嗜血', desc: '生命偷取 +8%', mod: { lifesteal: 0.08 } },
      { id: 'thunder', name: '雷霆', desc: '12% 概率落雷', mod: { thunder: 0.12 } },
      { id: 'flame', name: '烈焰', desc: '攻击附加灼烧', mod: { fire: 1 } },
      { id: 'breaker', name: '破甲', desc: '暴击伤害 +35%', mod: { critdmg: 0.35 } },
      { id: 'fury', name: '狂怒', desc: '生命越低伤害越高(最多+40%)', mod: { fury: 1 } },
    ],
    helm: [
      { id: 'insight', name: '洞察', desc: '暴击率 +8%', mod: { crit: 0.08 } },
      { id: 'focus', name: '灵光', desc: '技能冷却 -12%', mod: { cdr: 0.12 } },
      { id: 'tough', name: '坚韧', desc: '护甲 +15', mod: { armor: 15 } },
    ],
    chest: [
      { id: 'wall', name: '坚壁', desc: '受到伤害 -8%', mod: { dr: 0.08 } },
      { id: 'regen', name: '回春', desc: '每秒回复 0.8% 生命', mod: { regen: 0.008 } },
      { id: 'thorn', name: '荆棘', desc: '反弹 30% 伤害', mod: { thorn: 0.3 } },
    ],
    boots: [
      { id: 'sprint', name: '疾行', desc: '移动速度 +12%', mod: { move: 0.12 } },
      { id: 'phantom', name: '幻步', desc: '冲刺冷却 -25%', mod: { dashcd: 0.25 } },
      { id: 'rush', name: '疾影', desc: '冲刺后 2 秒攻速 +20%', mod: { rush: 1 } },
    ],
  };

  const RUNES = {
    fire: { id: 'fire', name: '火', color: '#ff7a3c', desc: '攻击附加灼烧', elem: 'fire' },
    ice: { id: 'ice', name: '冰', color: '#7fd8ff', desc: '攻击附带减速', elem: 'ice' },
    bolt: { id: 'bolt', name: '雷', color: '#ffe066', desc: '攻击连锁闪电', elem: 'bolt' },
    poison: { id: 'poison', name: '毒', color: '#9fdf5a', desc: '攻击附毒', elem: 'poison' },
    rage: { id: 'rage', name: '狂怒', color: '#ff5a4e', desc: '伤害 +9%', mod: { atk: 0.09 } },
    haste: { id: 'haste', name: '疾风', color: '#8fe3ff', desc: '攻速 +10%', mod: { aspd: 0.10 } },
    leech: { id: 'leech', name: '汲取', color: '#c07dff', desc: '生命偷取 +6%', mod: { lifesteal: 0.06 } },
    ward: { id: 'ward', name: '坚壁', color: '#b8c4d4', desc: '护甲 +8', mod: { armor: 8 } },
    coin: { id: 'coin', name: '贪婪', color: '#ffd76a', desc: '金币获取 +20%', mod: { gold: 0.20 } },
  };

  const RUNE_IDS = ['fire', 'ice', 'bolt', 'poison', 'rage', 'haste', 'leech', 'ward', 'coin'];

  const ENEMIES = {
    skel: {
      id: 'skel', name: '骷髅剑士', sprite: 'skel', scale: 3.2,
      hp: 46, dmg: 8, speed: 82, range: 52, windup: 0.58, recover: 0.55, radius: 16,
      ai: 'melee', gold: 6, color: 0xc9b28a,
    },
    wolf: {
      id: 'wolf', name: '影狼', sprite: 'wolf', scale: 3.0,
      hp: 34, dmg: 6, speed: 148, range: 44, windup: 0.38, recover: 0.45, radius: 16,
      ai: 'lunge', gold: 5, color: 0x8a7fa8,
    },
    mage: {
      id: 'mage', name: '灰袍术士', sprite: 'mage', scale: 3.1,
      hp: 40, dmg: 7, speed: 62, range: 280, windup: 0.85, recover: 0.7, radius: 15,
      ai: 'ranged', gold: 8, color: 0xb07de0,
    },
    golem: {
      id: 'golem', name: '熔岩傀儡', sprite: 'golem', scale: 3.0,
      hp: 130, dmg: 14, speed: 52, range: 74, windup: 1.0, recover: 0.75, radius: 24,
      ai: 'brute', gold: 14, color: 0xff8a3c, armor: 0.2,
    },
  };

  const ZONES = [
    {
      id: 'cellar', name: '地窖', sub: '第一层 · 潮湿的回廊', floor: 'cellar', wall: 'wall_cellar',
      tint: 0x8a7fb0, ambient: 0x2a2440,
      enemies: ['skel', 'skel', 'wolf'], waves: [3, 4, 5],
      boss: {
        id: 'boss_skel', name: '骨王 · 莫尔登', sprite: 'skel', scale: 6.4, tint: 0xffe0b0,
        hp: 620, dmg: 14, speed: 74, radius: 34, crown: true, aura: 0xffb347,
        patterns: ['cleave', 'summon', 'volley'],
      },
      intro: '骨王在骸骨王座上等你。',
    },
    {
      id: 'forest', name: '幽林', sub: '第二层 · 没有回声的树林', floor: 'forest', wall: 'wall_forest',
      tint: 0x7fa08a, ambient: 0x1b2a20,
      enemies: ['wolf', 'wolf', 'mage'], waves: [4, 5, 5],
      boss: {
        id: 'boss_wolf', name: '狼王 · 血牙', sprite: 'wolf', scale: 6.0, tint: 0xff9a9a,
        hp: 880, dmg: 16, speed: 128, radius: 34, aura: 0xff5a4e,
        patterns: ['lunge3', 'howl', 'summon'],
      },
      intro: '树叶安静了。它在看着你。',
    },
    {
      id: 'lava', name: '熔岩矿坑', sub: '第三层 · 锻炉的心脏', floor: 'lava', wall: 'wall_lava',
      tint: 0xff9a6a, ambient: 0x2e1a18,
      enemies: ['golem', 'mage', 'wolf'], waves: [4, 5, 6],
      boss: {
        id: 'boss_golem', name: '炉主 · 卡戎', sprite: 'golem', scale: 6.2, tint: 0xffc08a,
        hp: 1250, dmg: 19, speed: 60, radius: 38, aura: 0xff7a3c,
        patterns: ['meteor', 'wave', 'slam'],
      },
      intro: '锻炉的心跳，越来越近。',
    },
  ];

  const DIFFICULTY = [
    { name: '学徒', hp: 1.0, dmg: 1.0, loot: 0, desc: '适合第一次下矿。' },
    { name: '熟手', hp: 1.35, dmg: 1.18, loot: 1, desc: '敌人更硬，掉落更好。' },
    { name: '老手', hp: 1.75, dmg: 1.42, loot: 2, desc: '容错率开始变低。' },
    { name: '噩梦', hp: 2.2, dmg: 1.68, loot: 3, desc: '一次失误就是半条命。' },
    { name: '地狱', hp: 2.8, dmg: 2.0, loot: 4, desc: '锻炉只记得强者的名字。' },
  ];

  const UPGRADES = [
    { id: 'hp', name: '强健体魄', desc: '最大生命 +15', max: 8, cost: l => 40 + l * 25 },
    { id: 'atk', name: '锻炉之怒', desc: '伤害 +5%', max: 8, cost: l => 50 + l * 30 },
    { id: 'dash', name: '风之步', desc: '冲刺冷却 -0.06s', max: 5, cost: l => 55 + l * 35 },
    { id: 'gold', name: '贪婪之手', desc: '开局金币 +30', max: 6, cost: l => 35 + l * 20 },
    { id: 'luck', name: '幸运星', desc: '掉落品质 +1', max: 4, cost: l => 90 + l * 60 },
    { id: 'revive', name: '不屈余烬', desc: '每局复活 1 次', max: 1, cost: () => 320 },
  ];

  const TIPS = [
    '敌人头顶亮起<b>红光</b>的瞬间出手，就是<b>弹反</b>——它会被打断并眩晕。',
    '在红光亮起时冲刺，可以触发<b>完美闪避</b>：时间变慢，技能立即冷却。',
    '锻造 +3 / +5 / +7 / +10 时，装备会迎来一次<b>进化三选一</b>。',
    '两件不同元素的符文会引发<b>元素反应</b>，造成额外爆发伤害。',
    '装备碎掉就真的没了。+7 以后强化前，先看看金币够不够再赌。',
    '余烬会保留到下一局——死了也带得走。',
  ];

  const REACTIONS = {
    'fire+ice': { name: '蒸发', color: 0xffd0a0, mult: 1.9 },
    'fire+bolt': { name: '超载', color: 0xffe066, mult: 2.2, aoe: 70 },
    'ice+bolt': { name: '超导', color: 0x9fdcff, mult: 1.7, shred: 0.2 },
    'bolt+poison': { name: '蚀雷', color: 0xb0ff8a, mult: 1.8, chain: 2 },
    'fire+poison': { name: '爆燃', color: 0xff9a3c, mult: 2.4, aoe: 60 },
    'ice+poison': { name: '凝滞', color: 0x9fe8c0, mult: 1.5, slow: 0.5 },
  };

  const ELEM_INFO = {
    fire: { name: '灼烧', color: 0xff7a3c, dot: 5, dur: 3 },
    ice: { name: '冰缓', color: 0x7fd8ff, slow: 0.35, dur: 2.5 },
    bolt: { name: '感电', color: 0xffe066, chain: 1 },
    poison: { name: '中毒', color: 0x9fdf5a, dot: 3.5, dur: 5 },
  };

  window.DATA = {
    WEAPONS, WEAPON_ORDER, UNLOCK_COST, SLOTS, RARITY, BASE_NAMES, PREFIX, RARITY_PREFIX,
    AFFIXES, EVOLUTIONS, RUNES, RUNE_IDS, ENEMIES, ZONES, DIFFICULTY, UPGRADES, TIPS,
    REACTIONS, ELEM_INFO,
  };
})();
