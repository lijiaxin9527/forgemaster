/* ===========================================================
   FORGEMASTER — 启动与胶水
   =========================================================== */
(function () {
  'use strict';
  const { Save, Audio } = window.CORE;

  Save.load();

  const stage = document.getElementById('stage');
  function fit() {
    const vw = window.innerWidth, vh = window.innerHeight;
    const s = Math.min(vw / 960, vh / 540);
    stage.style.transform = 'scale(' + s + ')';
    const portrait = vh > vw * 1.12;
    document.getElementById('rotateHint').classList.toggle('hidden', !portrait);
  }
  window.addEventListener('resize', fit);
  window.addEventListener('orientationchange', () => setTimeout(fit, 120));
  fit();

  // ---------------- 启动场景（菜单背景） ----------------
  class Boot extends Phaser.Scene {
    constructor() { super('boot'); }
    create() {
      ART.makeAll(this);
      this.add.rectangle(480, 270, 960, 540, 0x0a0710).setDepth(-10);
      // 背景余烬
      this.add.particles(0, 0, 'spark', {
        x: { min: 0, max: 960 }, y: 560,
        speedY: { min: -55, max: -18 }, speedX: { min: -12, max: 12 },
        lifespan: { min: 4000, max: 8000 }, scale: { start: 0.7, end: 0 },
        alpha: { start: 0.7, end: 0 }, tint: [0xff8a3c, 0xffd447, 0xffb347],
        frequency: 90, quantity: 1, blendMode: 'ADD',
      }).setDepth(-5);
      // 锻炉火光
      const glow = this.add.image(480, 620, 'glow').setTint(0xff7a3c).setBlendMode(Phaser.BlendModes.ADD)
        .setScale(7, 2.2).setAlpha(0.22).setDepth(-8);
      this.tweens.add({ targets: glow, alpha: 0.32, scaleX: 7.6, duration: 2600, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
      const top = this.add.rectangle(480, 270, 960, 540, 0x000000, 0).setDepth(-3);
      this.tweens.add({ targets: top, fillAlpha: 0.2, duration: 4000, yoyo: true, repeat: -1 });
      // 标题背景的角色剪影
      const hero = this.add.sprite(104, 432, 'hero').setScale(7).setAlpha(0.9).setDepth(1);
      this.tweens.add({ targets: hero, y: 440, duration: 2400, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
      const wo = this.add.image(136, 424, 'w_blade').setScale(5).setAlpha(0.85).setDepth(2).setRotation(0.5);
      this.tweens.add({ targets: wo, y: 430, duration: 2400, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
      const foe = this.add.sprite(866, 442, 'wolf').setScale(6).setAlpha(0.5).setDepth(1).setFlipX(true);
      this.tweens.add({ targets: foe, y: 448, duration: 3000, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
      const emberGlow = this.add.image(110, 470, 'glow').setTint(0xff8a3c).setBlendMode(Phaser.BlendModes.ADD)
        .setScale(2.4).setAlpha(0.16).setDepth(0);
      this.tweens.add({ targets: emberGlow, alpha: 0.26, duration: 2200, yoyo: true, repeat: -1 });
      window.UI.initTouch();
      window.UI.showTitle();
      window.FM.booted = true;
    }
  }

  const game = new Phaser.Game({
    type: location.search.includes('canvas=1') ? Phaser.CANVAS : Phaser.AUTO,
    width: 960, height: 540,
    parent: 'stage',
    backgroundColor: '#0a0710',
    pixelArt: true,
    roundPixels: true,
    scale: { mode: Phaser.Scale.NONE, width: 960, height: 540 },
    physics: { default: 'arcade', arcade: { debug: false, gravity: { x: 0, y: 0 } } },
    scene: [Boot, window.SCENE.RunScene],
  });

  window.game = game;

  const FM = window.FM = {
    game, startWeapon: 'blade', touch: {},
    showTitle() { UI.showTitle(); },
    showHub() { UI.showHub(); },
    startRun(weapon) {
      this.startWeapon = weapon || UI.selWeapon || 'blade';
      Audio.init(); Audio.resume();
      UI.closeOverlay();
      document.getElementById('hud').classList.remove('hidden');
      if (game.scene.isActive('run') || game.scene.isPaused('run')) game.scene.stop('run');
      UI.cache = {};
      game.scene.start('run', { weapon: this.startWeapon });
      if (UI.touchMode) UI.showTouch(true);
    },
    get scene() { return game.scene.getScene('run'); },
  };

  // 全局快捷键：奖励 / 进化三选一
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Tab') {
      e.preventDefault();
      if (document.getElementById('btnSheetClose')) { UI.closeSheet(); return; }
      const s = UI.scene;
      if (s && !s.scene.isPaused() && !s.finished) UI.openSheet();
      return;
    }
    if (e.key === 'Escape' && document.getElementById('btnSheetClose')) { UI.closeSheet(); return; }
    if (e.key === 'Escape' && document.querySelector('.pause')) { UI.resume(); return; }
    if (e.key === 'Escape' && UI.scene && !UI.scene.scene.isPaused() && !document.getElementById('overlay').classList.contains('show')) {
      UI.openPause();
      return;
    }
    if (UI.uiEvoKeyHandler && ['1', '2', '3'].includes(e.key)) { UI.uiEvoKeyHandler(e); return; }
    if (UI.rewardCb && ['1', '2', '3'].includes(e.key)) {
      UI.rewardCb(+e.key - 1);
    }
    if ([' ', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) e.preventDefault();
  });

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && UI.scene && !UI.scene.finished && !UI.scene.scene.isPaused() &&
      !document.getElementById('overlay').classList.contains('show')) UI.openPause();
  });

  // 防止触屏滚动/缩放
  document.addEventListener('gesturestart', (e) => e.preventDefault());
  document.addEventListener('contextmenu', (e) => e.preventDefault());
  document.addEventListener('dblclick', (e) => e.preventDefault());

  // ---------------- 调试接口（也给自动化测试用） ----------------
  FM.debug = {
    get scene() { return game.scene.getScene('run'); },
    get run() { const s = this.scene; return s && s.run; },
    state() {
      const s = this.scene;
      if (!s || !s.run) return { active: false };
      return {
        active: true, paused: s.scene.isPaused ? s.scene.isPaused() : false,
        hp: s.run.hp, maxHp: s.run.stats.maxHp, gold: s.run.gold, embers: s.run.embers,
        zone: s.zoneIdx, room: s.roomIdx, enemies: s.enemies.filter(e => !e.dead).length,
        loots: s.loots.length, projectiles: s.projectiles.length,
        player: s.player ? { x: s.player.x, y: s.player.y, dead: s.player.dead, attacking: !!s.player.atk } : null,
        screen: document.getElementById('overlay').classList.contains('show'),
        weapon: s.run.weapon ? s.run.weapon.name + ' +' + s.run.weapon.enh : null,
        stats: { atk: Math.round(s.run.stats.atk), crit: s.run.stats.crit },
        enemiesArr: s.enemies.filter(e => !e.dead).map(e => ({ name: e.name, hp: Math.round(e.hp), state: e.state, x: Math.round(e.x), y: Math.round(e.y) })),
      };
    },
    spawn(id, n) {
      const s = this.scene; if (!s) return;
      const { Enemy } = window.ENT;
      for (let i = 0; i < (n || 1); i++) {
        const def = window.DATA.ENEMIES[id || 'skel'];
        const e = new Enemy(s, def, 480 + (Math.random() - 0.5) * 300, 300 + (Math.random() - 0.5) * 150, {});
        s.enemies.push(e);
      }
      s.ready = true;
    },
    killAll() {
      const s = this.scene; if (!s) return;
      s.enemies.slice().forEach(e => e.hurt({ dmg: 99999, crit: true }, { element: [] }));
    },
    gold(n) { const s = this.scene; if (s) s.run.gold += n; },
    hp(n) { const s = this.scene; if (s) { s.player.hp = s.run.hp = n; } },
    rune(id) { const s = this.scene; if (s) s.run.runes.push(Object.assign({ id }, window.DATA.RUNES[id])); },
    item(override) {
      const s = this.scene; if (!s) return null;
      const it = window.CORE.rollItem(Object.assign({ level: 6, rarity: 3 }, override || {}));
      s.dropItem(it, s.player.x + 50, s.player.y);
      return it;
    },
    forge() { const s = this.scene; if (s) s.ui.openForge(() => {}); },
    reward() { const s = this.scene; if (s) s.openReward(); },
    toBoss() { const s = this.scene; if (s) { s.roomIdx = 3; s.startRoom(); } },
    clearRoom() { const s = this.scene; if (s) this.killAll(); },
    forceLevel(zone, room) {
      const s = this.scene; if (!s) return;
      s.zoneIdx = zone; s.roomIdx = room; s.finished = false; s.startRoom();
    },
  };
})();
