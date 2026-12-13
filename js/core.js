/* ===========================================================
   FORGEMASTER — 核心：存档、随机、装备生成、音效
   =========================================================== */
(function () {
  'use strict';
  const D = window.DATA;

  // ---------------- 工具 ----------------
  const U = {
    rand(a, b) { return a + Math.random() * (b - a); },
    irand(a, b) { return Math.floor(a + Math.random() * (b - a + 1)); },
    pick(a) { return a[(Math.random() * a.length) | 0]; },
    chance(p) { return Math.random() < p; },
    clamp(v, a, b) { return v < a ? a : v > b ? b : v; },
    lerp(a, b, t) { return a + (b - a) * t; },
    wpick(list, key) {
      let total = 0;
      for (const it of list) total += (it[key] || 1);
      let r = Math.random() * total;
      for (const it of list) { r -= (it[key] || 1); if (r <= 0) return it; }
      return list[list.length - 1];
    },
    dist(a, b) { return Math.hypot(a.x - b.x, a.y - b.y); },
    angDiff(a, b) {
      let d = (a - b) % (Math.PI * 2);
      if (d > Math.PI) d -= Math.PI * 2;
      if (d < -Math.PI) d += Math.PI * 2;
      return d;
    },
    fmt(n) { return n >= 10000 ? (n / 1000).toFixed(1) + 'k' : Math.round(n).toString(); },
    pct(v) { return (v * 100).toFixed(v * 100 % 1 === 0 ? 0 : 1) + '%'; },
    uid() { return Math.random().toString(36).slice(2, 10); },
  };

  // ---------------- 存档 ----------------
  const KEY = 'forgemaster.save.v1';
  const DEFAULT_SAVE = () => ({
    v: 1, embers: 0, unlocked: ['blade'], up: {}, diff: 0, maxDiff: 0,
    runs: 0, wins: 0, bestZone: -1, bestRoom: 0,
    settings: { music: true, sfx: true, shake: true },
  });

  const Save = {
    data: null,
    load() {
      try {
        const raw = localStorage.getItem(KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          this.data = Object.assign(DEFAULT_SAVE(), parsed);
          this.data.settings = Object.assign({ music: true, sfx: true, shake: true }, parsed.settings || {});
          this.data.up = parsed.up || {};
          if (!Array.isArray(this.data.unlocked) || !this.data.unlocked.includes('blade')) this.data.unlocked = ['blade'];
          this.data.unlocked = this.data.unlocked.filter(id => !!D.WEAPONS[id]);
          this.data.diff = U.clamp(this.data.diff | 0, 0, 4);
          this.data.maxDiff = U.clamp((this.data.maxDiff | 0), 0, 4);
        } else this.data = DEFAULT_SAVE();
      } catch (e) { this.data = DEFAULT_SAVE(); }
      return this.data;
    },
    write() {
      try { localStorage.setItem(KEY, JSON.stringify(this.data)); } catch (e) { /* 隐私模式 */ }
    },
    reset() { this.data = DEFAULT_SAVE(); this.write(); },
    up(id) { return this.data.up[id] || 0; },
    buyUpgrade(id) {
      const def = D.UPGRADES.find(u => u.id === id);
      if (!def) return false;
      const lv = this.up(id);
      if (lv >= def.max) return false;
      const cost = def.cost(lv);
      if (this.data.embers < cost) return false;
      this.data.embers -= cost;
      this.data.up[id] = lv + 1;
      this.write();
      return true;
    },
    unlockWeapon(id) {
      if (this.data.unlocked.includes(id)) return false;
      const cost = D.UNLOCK_COST[id] || 999;
      if (this.data.embers < cost) return false;
      this.data.embers -= cost;
      this.data.unlocked.push(id);
      this.write();
      return true;
    },
    setDiff(i) {
      if (i > (this.data.maxDiff || 0)) return false; // 一档一档解锁
      this.data.diff = i; this.write(); return true;
    },
  };

  // ---------------- 装备 ----------------
  let ITEM_ID = 1;

  function affixValue(def, lvl, rarity) {
    const scale = 1 + lvl * 0.055 + rarity * 0.10;
    const v = def.base * scale * U.rand(0.85, 1.18);
    return def.pct ? v : Math.round(v);
  }

  function weaponBase(line, rarity, enh) {
    const w = D.WEAPONS[line];
    return w.dmg * (1 + enh * 0.14) * D.RARITY[rarity].mult;
  }

  function itemStats(item) {
    const s = {
      atkFlat: 0, hpFlat: 0, armorFlat: 0, move: 0, atkPct: 0, hpPct: 0, crit: 0, critdmg: 0,
      aspd: 0, lifesteal: 0, elem: 0, gold: 0, cdr: 0, dr: 0, regen: 0, thorn: 0,
      dashcd: 0, wave: 0, thunder: 0, fire: 0, fury: 0, rush: 0,
    };
    if (!item) return s;
    const st = item.stats || {};
    Object.keys(st).forEach(k => { if (typeof s[k] === 'number') s[k] += st[k]; });
    (item.affixes || []).forEach(a => {
      if (typeof s[a.k] === 'number') s[a.k] += a.v;
      else s[a.k] = (s[a.k] || 0) + a.v;
    });
    (item.evos || []).forEach(id => {
      const def = (D.EVOLUTIONS[item.slot] || []).find(e => e.id === id);
      if (def && def.mod) Object.keys(def.mod).forEach(k => {
        if (typeof s[k] === 'number') s[k] += def.mod[k]; else s[k] = def.mod[k];
      });
    });
    return s;
  }

  function rollItem(opts) {
    opts = opts || {};
    const slot = opts.slot || U.pick(['weapon', 'helm', 'chest', 'boots']);
    const lvl = Math.max(1, Math.round(opts.level || 1));
    let rarity = opts.rarity;
    if (rarity == null) {
      const bias = opts.rarityBias || 0;
      const roll = Math.random() * 100 + bias * 14 + lvl * 1.6;
      rarity = roll > 96 ? 4 : roll > 84 ? 3 : roll > 62 ? 2 : roll > 34 ? 1 : 0;
    }
    rarity = U.clamp(rarity, 0, 4);
    const line = slot === 'weapon' ? (opts.line || U.pick(Save.data.unlocked)) : null;
    const r = D.RARITY[rarity];
    const bonuses = {};
    (slot === 'weapon' ? D.WEAPONS[line].bonus : null) && Object.assign(bonuses, D.WEAPONS[line].bonus);

    const stats = {};
    let base = null;
    if (slot === 'weapon') {
      stats.atkFlat = Math.round(weaponBase(line, rarity, 0) * 10) / 10;
    } else {
      if (slot === 'helm') { stats.hpFlat = (10 + lvl * 5) * r.mult; stats.armorFlat = (2 + lvl * 1.2) * r.mult; }
      if (slot === 'chest') { stats.hpFlat = (14 + lvl * 7) * r.mult; stats.armorFlat = (4 + lvl * 2.0) * r.mult; }
      if (slot === 'boots') { stats.move = (0.03 + lvl * 0.006) * r.mult; stats.armorFlat = (1 + lvl * 0.8) * r.mult; }
      base = { hp: stats.hpFlat || 0, armor: stats.armorFlat || 0, move: stats.move || 0 };
      Object.keys(stats).forEach(k => { if (k !== 'move') stats[k] = Math.round(stats[k]); });
      if (stats.move) stats.move = Math.round(stats.move * 1000) / 1000;
    }
    Object.keys(bonuses).forEach(k => { stats[k] = (stats[k] || 0) + bonuses[k]; });

    const affixes = [];
    const pool = D.AFFIXES.slice();
    for (let i = 0; i < r.affix; i++) {
      const def = U.wpick(pool, 'w');
      const idx = pool.indexOf(def);
      if (idx >= 0) pool.splice(idx, 1);
      if (!def) break;
      affixes.push({ k: def.k, v: affixValue(def, lvl, rarity), pct: def.pct, name: def.name });
    }

    const sockets = new Array(r.sockets).fill(null);
    // 运气词条影响：小概率多一个孔
    if (Save.data.up.luck && U.chance(0.06 * Save.data.up.luck)) sockets.push(null);

    let baseName;
    if (slot === 'weapon') baseName = U.pick(D.BASE_NAMES.weapon[line]);
    else baseName = U.pick(D.BASE_NAMES[slot]);
    const name = rarity >= 1
      ? (D.RARITY_PREFIX[rarity] ? D.RARITY_PREFIX[rarity] + '·' : '') + baseName
      : U.pick(D.PREFIX) + baseName;
    const item = {
      id: ITEM_ID++, slot, line, lvl, rarity, name,
      enh: opts.enh || 0, evos: [], affixes, sockets, stats, base,
      new: rarity >= 2,
    };
    if (item.enh) recomputeItem(item);
    return item;
  }

  function recomputeItem(item) {
    // 强化只放大基础属性，词条不变
    const s = Object.assign({}, item.stats);
    if (item.slot === 'weapon') {
      const w = D.WEAPONS[item.line];
      s.atkFlat = Math.round(w.dmg * (1 + item.enh * 0.14) * D.RARITY[item.rarity].mult * 10) / 10;
    } else if (item.base) {
      s.hpFlat = Math.round(item.base.hp * (1 + item.enh * 0.10));
      s.armorFlat = Math.round(item.base.armor * (1 + item.enh * 0.12));
      if (item.base.move) s.move = Math.round(item.base.move * (1 + item.enh * 0.08) * 1000) / 1000;
    }
    item.stats = s;
    return s;
  }

  function itemScore(item) {
    if (!item) return 0;
    const st = itemStats(item);
    return st.atkFlat * 3.2 + st.hpFlat * 0.35 + st.armorFlat * 1.4 + st.crit * 260 +
      st.critdmg * 90 + st.aspd * 220 + st.move * 260 + st.lifesteal * 400 + st.elem * 120 +
      (item.enh || 0) * 2;
  }

  function itemFullName(item) {
    if (!item) return '';
    return (item.name || '装备') + (item.enh ? ' +' + item.enh : '');
  }

  function sellValue(item) {
    return Math.round((12 + item.lvl * 9 + item.rarity * 18) * (1 + item.enh * 0.25));
  }

  // 强化：返回 {cost, chance, result}
  function enhanceCost(item) {
    return Math.round(32 * Math.pow(item.enh + 1, 1.42) + item.rarity * 12 + item.lvl * 3);
  }
  function enhanceChance(item) {
    return U.clamp(0.95 - item.enh * 0.072, 0.18, 0.95);
  }
  function enhanceItem(item) {
    const cost = enhanceCost(item), chance = enhanceChance(item);
    const res = { cost, chance, result: 'none', evo: false };
    if (item.enh >= 10) { res.result = 'max'; return res; }
    if (Math.random() < chance) {
      item.enh++;
      recomputeItem(item);
      res.result = 'up';
      if ([3, 5, 7, 10].includes(item.enh)) { res.evo = true; res.evoChoices = pickEvolutions(item); }
    } else {
      if (item.enh >= 7 && Math.random() < 0.3) {
        res.result = 'break';
        res.refund = Math.round(sellValue(item) * 0.6);
      } else {
        item.enh = Math.max(0, item.enh - 1);
        recomputeItem(item);
        res.result = 'down';
      }
    }
    return res;
  }
  function pickEvolutions(item) {
    const pool = (D.EVOLUTIONS[item.slot] || []).filter(e => !item.evos.includes(e.id));
    const out = [];
    while (out.length < 3 && pool.length) out.push(pool.splice((Math.random() * pool.length) | 0, 1)[0]);
    return out;
  }

  // ---------------- 角色属性 ----------------
  function computeStats(run) {
    const s = {
      atk: 0, maxHp: 120, crit: 0.05, critdmg: 1.6, aspd: 0, move: 0, lifesteal: 0, elem: 0,
      armor: 0, gold: 0, cdr: 0, dr: 0, regen: 0, thorn: 0, dashcd: 0, wave: 0, thunder: 0,
      fire: 0, fury: 0, rush: 0, weapon: null, sockets: [],
    };
    const gear = [run.weapon, run.helm, run.chest, run.boots].filter(Boolean);
    const acc = {};
    gear.forEach(it => {
      const st = itemStats(it);
      Object.keys(st).forEach(k => { acc[k] = (acc[k] || 0) + st[k]; });
      (it.sockets || []).forEach(r => {
        if (!r) return;
        const rune = D.RUNES[r];
        if (!rune) return;
        if (rune.mod) Object.keys(rune.mod).forEach(k => { acc[k] = (acc[k] || 0) + rune.mod[k]; });
        if (rune.elem) s.sockets.push(rune.elem);
        s.sockets.push('rune:' + r);
      });
    });
    const up = Save.data.up || {};
    s.atkFlat = acc.atkFlat || 0;
    s.atk = s.atkFlat * (1 + (acc.atk || 0)) * (1 + (up.atk || 0) * 0.05);
    s.maxHp = Math.round(120 + (acc.hpFlat || 0) + (acc.hp || 0) + (up.hp || 0) * 15);
    s.crit = U.clamp(0.05 + (acc.crit || 0), 0, 0.85);
    s.critdmg = 1.6 + (acc.critdmg || 0);
    s.aspd = acc.aspd || 0;
    s.move = acc.move || 0;
    s.lifesteal = acc.lifesteal || 0;
    s.elem = acc.elem || 0;
    s.armor = acc.armor || 0;
    s.gold = acc.gold || 0;
    s.cdr = U.clamp(acc.cdr || 0, 0, 0.6);
    s.dr = acc.dr || 0;
    s.regen = acc.regen || 0;
    s.thorn = acc.thorn || 0;
    s.dashcd = (acc.dashcd || 0) + (up.dash || 0) * 0.06;
    s.wave = acc.wave || 0;
    s.thunder = acc.thunder || 0;
    s.fire = acc.fire || 0;
    s.fury = acc.fury || 0;
    s.rush = acc.rush || 0;
    return s;
  }

  // ---------------- 音效 ----------------
  const Audio2 = {
    ctx: null, master: null, musicGain: null, sfxGain: null, timer: null, step: 0, on: false,
    init() {
      if (this.ctx) return;
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      try { this.ctx = new AC(); } catch (e) { return; }
      this.master = this.ctx.createGain(); this.master.gain.value = 0.9; this.master.connect(this.ctx.destination);
      this.sfxGain = this.ctx.createGain(); this.sfxGain.gain.value = 0.55; this.sfxGain.connect(this.master);
      this.musicGain = this.ctx.createGain(); this.musicGain.gain.value = 0.18; this.musicGain.connect(this.master);
    },
    resume() { if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume(); },
    get t() { return this.ctx ? this.ctx.currentTime : 0; },
    tone(o) {
      if (!this.ctx) return;
      const t = this.ctx.currentTime + (o.delay || 0);
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = o.type || 'sine';
      osc.frequency.setValueAtTime(o.f0, t);
      if (o.f1) osc.frequency.exponentialRampToValueAtTime(Math.max(20, o.f1), t + (o.dur || 0.2));
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime((o.gain || 0.2), t + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0001, t + (o.dur || 0.2));
      let node = osc;
      if (o.filter) {
        const f = this.ctx.createBiquadFilter();
        f.type = o.filter; f.frequency.value = o.freq || 1200;
        node.connect(f); f.connect(g);
      } else node.connect(g);
      g.connect(this.sfxGain);
      osc.start(t); osc.stop(t + (o.dur || 0.2) + 0.02);
    },
    noise(o) {
      if (!this.ctx) return;
      const dur = o.dur || 0.15, t = this.ctx.currentTime + (o.delay || 0);
      const len = Math.floor(this.ctx.sampleRate * dur);
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
      const src = this.ctx.createBufferSource(); src.buffer = buf;
      const f = this.ctx.createBiquadFilter(); f.type = o.type || 'bandpass'; f.Q.value = o.q || 1;
      f.frequency.setValueAtTime(o.f0 || 1200, t);
      if (o.f1) f.frequency.exponentialRampToValueAtTime(Math.max(60, o.f1), t + dur);
      const g = this.ctx.createGain(); g.gain.value = o.gain || 0.15;
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      src.connect(f); f.connect(g); g.connect(this.sfxGain);
      src.start(t); src.stop(t + dur);
    },
    sfx(name, opts) {
      if (!this.ctx) return;
      if (!Save.data.settings.sfx) return;
      opts = opts || {};
      switch (name) {
        case 'slash':
          this.noise({ f0: 2600 + Math.random() * 900, f1: 600, dur: 0.13, gain: 0.14, type: 'bandpass', q: 0.8 });
          break;
        case 'slash2':
          this.noise({ f0: 1800, f1: 400, dur: 0.18, gain: 0.18, type: 'bandpass', q: 0.7 });
          break;
        case 'hit':
          this.tone({ type: 'sine', f0: 180, f1: 60, dur: 0.14, gain: 0.32 });
          this.noise({ f0: 900, f1: 300, dur: 0.08, gain: 0.14 });
          break;
        case 'crit':
          this.tone({ type: 'square', f0: 520, f1: 180, dur: 0.12, gain: 0.12 });
          this.noise({ f0: 2200, f1: 500, dur: 0.14, gain: 0.16 });
          break;
        case 'hurt':
          this.tone({ type: 'sawtooth', f0: 220, f1: 70, dur: 0.24, gain: 0.22 });
          break;
        case 'dash':
          this.noise({ f0: 400, f1: 1800, dur: 0.16, gain: 0.10, type: 'bandpass', q: 1.4 });
          break;
        case 'parry':
          this.tone({ type: 'triangle', f0: 1600, f1: 900, dur: 0.35, gain: 0.24 });
          this.tone({ type: 'sine', f0: 2400, f1: 1200, dur: 0.5, gain: 0.12 });
          this.noise({ f0: 4000, f1: 800, dur: 0.2, gain: 0.12 });
          break;
        case 'perfect':
          this.tone({ type: 'sine', f0: 700, f1: 1400, dur: 0.4, gain: 0.16 });
          this.tone({ type: 'sine', f0: 1050, f1: 2100, dur: 0.5, gain: 0.10, delay: 0.05 });
          break;
        case 'kill':
          this.tone({ type: 'square', f0: 320, f1: 90, dur: 0.18, gain: 0.12 });
          this.noise({ f0: 1400, f1: 200, dur: 0.2, gain: 0.14 });
          break;
        case 'coin':
          this.tone({ type: 'square', f0: 1180, dur: 0.06, gain: 0.06 });
          this.tone({ type: 'square', f0: 1560, dur: 0.09, gain: 0.05, delay: 0.05 });
          break;
        case 'pickup':
          this.tone({ type: 'triangle', f0: 520, f1: 880, dur: 0.16, gain: 0.12 });
          break;
        case 'ui':
          this.tone({ type: 'square', f0: 700, f1: 500, dur: 0.05, gain: 0.05 });
          break;
        case 'uiBig':
          this.tone({ type: 'triangle', f0: 300, f1: 600, dur: 0.18, gain: 0.12 });
          break;
        case 'forge':
          [0, 4, 7, 12].forEach((n, i) => this.tone({ type: 'triangle', f0: 440 * Math.pow(2, n / 12), dur: 0.25, gain: 0.10, delay: i * 0.07 }));
          break;
        case 'forgefail':
          this.tone({ type: 'sawtooth', f0: 180, f1: 70, dur: 0.5, gain: 0.18 });
          this.noise({ f0: 600, f1: 120, dur: 0.4, gain: 0.12 });
          break;
        case 'break':
          this.noise({ f0: 3000, f1: 120, dur: 0.7, gain: 0.3, type: 'lowpass' });
          this.tone({ type: 'square', f0: 90, f1: 40, dur: 0.6, gain: 0.2 });
          break;
        case 'levelup':
          [0, 7, 12, 19].forEach((n, i) => this.tone({ type: 'sine', f0: 330 * Math.pow(2, n / 12), dur: 0.4, gain: 0.10, delay: i * 0.09 }));
          break;
        case 'boss':
          this.tone({ type: 'sawtooth', f0: 55, f1: 110, dur: 1.2, gain: 0.25 });
          this.noise({ f0: 200, f1: 60, dur: 1.4, gain: 0.2, type: 'lowpass' });
          break;
        case 'death':
          this.tone({ type: 'sawtooth', f0: 220, f1: 40, dur: 1.4, gain: 0.22 });
          break;
        case 'victory':
          [0, 4, 7, 12, 16].forEach((n, i) => this.tone({ type: 'triangle', f0: 392 * Math.pow(2, n / 12), dur: 0.6, gain: 0.11, delay: i * 0.12 }));
          break;
        case 'warn':
          this.tone({ type: 'square', f0: 880, f1: 660, dur: 0.18, gain: 0.08 });
          break;
      }
    },
    musicStart(zone) {
      this.init();
      if (!this.ctx || !Save.data.settings.music) return;
      if (this.timer && this.musicZone === zone) return;
      if (this.timer) this.musicStop();
      this.musicZone = zone;
      this.on = true; this.step = 0;
      const scales = [
        [0, 2, 3, 5, 7, 8, 11],
        [0, 2, 3, 5, 7, 9, 10],
        [0, 1, 3, 5, 7, 8, 10],
      ];
      const scale = scales[zone % 3];
      const root = [110, 98, 87][zone % 3];
      const seq = [0, 2, 4, 2, 3, 1, 4, 5, 0, 2, 4, 6, 4, 2, 3, 1];
      this.timer = setInterval(() => {
        if (!this.on || !this.ctx) return;
        if (!Save.data.settings.music) return;
        const s = this.step++;
        const n = scale[seq[s % seq.length] % scale.length] + (s % 32 > 15 ? 12 : 0);
        const f = root * Math.pow(2, n / 12);
        const t = this.ctx.currentTime;
        const osc = this.ctx.createOscillator(), g = this.ctx.createGain();
        osc.type = s % 4 === 0 ? 'triangle' : 'sine';
        osc.frequency.value = f;
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(0.12, t + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.55);
        osc.connect(g); g.connect(this.musicGain);
        osc.start(t); osc.stop(t + 0.6);
        if (s % 8 === 0) {
          const b = this.ctx.createOscillator(), bg = this.ctx.createGain();
          b.type = 'sine'; b.frequency.value = root / 2;
          bg.gain.setValueAtTime(0.0001, t); bg.gain.linearRampToValueAtTime(0.22, t + 0.3);
          bg.gain.exponentialRampToValueAtTime(0.0001, t + 2.4);
          b.connect(bg); bg.connect(this.musicGain); b.start(t); b.stop(t + 2.5);
        }
      }, 320);
    },
    musicStop() { this.on = false; if (this.timer) { clearInterval(this.timer); this.timer = null; } },
  };

  window.CORE = {
    U, Save, rollItem, itemStats, itemScore, itemFullName, sellValue, computeStats,
    enhanceCost, enhanceChance, enhanceItem, pickEvolutions, recomputeItem, Audio: Audio2,
  };
})();
