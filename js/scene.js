/* ===========================================================
   FORGEMASTER — 主场景：竞技场、波次、Boss、流程
   =========================================================== */
(function () {
  'use strict';
  const { U, Save, rollItem, computeStats, Audio } = window.CORE;
  const D = window.DATA;
  const { FX, Player, Enemy, Projectile, Loot, FONT } = window.ENT;
  const ARENA = { l: 52, r: 908, t: 108, b: 492 };
  const CX = (ARENA.l + ARENA.r) / 2, CY = (ARENA.t + ARENA.b) / 2;

  class RunScene extends Phaser.Scene {
    constructor() { super('run'); }

    init(data) {
      this.data_ = data || {};
      this.zoneIdx = 0;
      this.roomIdx = 0;
      this.wave = 0;
      this.wavesTotal = 2;
      this.enemies = [];
      this.projectiles = [];
      this.loots = [];
      this.roomCleared = false;
      this.finished = false;
      this.ended = false;
      this.waitingReward = false;
      this.ready = false;
      this.wavePending = false;
      this.currentLoot = null;
      this.pendingCards = null;
      this.boss = null;
      this._hitstopUntil = 0;
      this._slowUntil = 0;
      this._ts = 1;
      this.time_ = 0;
    }

    create() {
      window.ART.makeAll(this);
      FX.setup(this);
      this.cameras.main.setBackgroundColor('#0a0810');
      this.ui = window.UI;

      const save = Save.data;
      const diff = D.DIFFICULTY[save.diff] || D.DIFFICULTY[0];
      const line = this.data_.weapon || 'blade';
      const startWeapon = rollItem({ slot: 'weapon', line, level: 1, rarity: 0 });
      startWeapon.enh = 1; CORE.recomputeItem(startWeapon); startWeapon.new = false;

      this.run = {
        hp: 0, zone: 0, room: 0, gold: 55 + (save.up.gold || 0) * 30,
        weapon: startWeapon, helm: null, chest: null, boots: null,
        runes: [], kills: 0, dmgDealt: 0, dmgTaken: 0, bestCombo: 0, time: 0,
        embers: 0, diff: save.diff, diffName: diff.name, revived: false,
      };
      this.run.stats = computeStats(this.run);
      this.run.hp = this.run.stats.maxHp;


      this.buildArena();
      this.player = new Player(this, CX, CY + 40, this.run);

      this.setupInput();
      this.setupCamera();
      this.ui.attachScene(this);
      this.ui.hud(this.run, this.player);
      Audio.musicStart(0);

      this.time.delayedCall(400, () => this.startRoom());
      if (save.runs === 0) {
        this.time.delayedCall(2600, () => this.ui.toast('J 攻击 · 长按 K 蓄力重击 · SPACE 闪避', '#ffd76a'));
        this.time.delayedCall(5200, () => this.ui.toast('敌人抬手变红的瞬间出手，就是弹反', '#ff9a5c'));
        this.time.delayedCall(8200, () => this.ui.toast('走到掉落物旁边，按 E 装备（会显示对比）', '#9fd0ff'));
      }
    }

    // ---------------- 输入 ----------------
    setupInput() {
      this.keys = this.input.keyboard.addKeys('W,A,S,D,UP,DOWN,LEFT,RIGHT,J,K,L,SPACE,SHIFT,E,ESC,TAB');
      this.pointerMovedAt = -9999;
      this.input.on('pointermove', (p) => {
        this.pointerMovedAt = this.time.now;
        this.pointer = { x: p.worldX, y: p.worldY };
      });
      this.input.on('pointerdown', (p) => {
        this.pointerMovedAt = this.time.now;
        this.pointer = { x: p.worldX, y: p.worldY };
        if (p.leftButtonDown()) this._attackQueued = true;
        if (p.rightButtonDown()) this._skillQueued = true;
      });
      this.input.mouse.disableContextMenu();
      this.inputState = {
        move: { x: 0, y: 0 }, attackPressed: false, skillPressed: false, dashPressed: false,
        heavyHeld: false, aim: { x: 0, y: 0, active: false }, interactPressed: false,
      };
      this.events.on('resume', () => { if (this.player) this.player.sprite.body.setVelocity(0, 0); });
    }

    readInput() {
      const s = this.inputState;
      const t = window.FM.touch || {};
      let mx = 0, my = 0;
      const K = this.keys;
      if (K.A.isDown || K.LEFT.isDown) mx -= 1;
      if (K.D.isDown || K.RIGHT.isDown) mx += 1;
      if (K.W.isDown || K.UP.isDown) my -= 1;
      if (K.S.isDown || K.DOWN.isDown) my += 1;
      if (t.active && (Math.abs(t.x) > 0.12 || Math.abs(t.y) > 0.12)) { mx = t.x; my = t.y; }
      const len = Math.hypot(mx, my);
      s.move = len > 1 ? { x: mx / len, y: my / len } : { x: mx, y: my };

      s.attackPressed = Phaser.Input.Keyboard.JustDown(K.J) || !!this._attackQueued || !!t.attack;
      s.skillPressed = Phaser.Input.Keyboard.JustDown(K.L) || !!this._skillQueued || !!t.skill;
      s.dashPressed = Phaser.Input.Keyboard.JustDown(K.SPACE) || Phaser.Input.Keyboard.JustDown(K.SHIFT) || !!this._dashQueued || !!t.dash;
      s.heavyHeld = K.K.isDown || !!t.heavy;
      s.interactPressed = Phaser.Input.Keyboard.JustDown(K.E) || !!this._interactQueued || !!t.interact;
      this._attackQueued = false; this._skillQueued = false; this._dashQueued = false; this._interactQueued = false;
      if (t) { t.attack = false; t.skill = false; t.dash = false; t.interact = false; }

      if (Phaser.Input.Keyboard.JustDown(K.ESC)) this.ui.openPause();
      if (Phaser.Input.Keyboard.JustDown(K.TAB)) { this.ui.openSheet(); return; }

      const mouseAim = this.pointer && (this.time.now - this.pointerMovedAt < 4000);
      const near = this.nearestEnemy(this.player.x, this.player.y, 520, null, 99);
      if (t.active) {
        // 触屏：自动索敌
        if (near) { s.aim.x = near.x; s.aim.y = near.y; s.aim.active = true; }
        else { s.aim.x = this.player.x + Math.cos(this.player.face) * 100; s.aim.y = this.player.y + Math.sin(this.player.face) * 100; s.aim.active = true; }
      } else if (mouseAim) {
        s.aim.x = this.pointer.x; s.aim.y = this.pointer.y; s.aim.active = true;
      } else if (near) {
        s.aim.x = near.x; s.aim.y = near.y; s.aim.active = true;
      } else { s.aim.active = false; }
    }

    // ---------------- 场景搭建 ----------------
    buildArena() {
      if (this.floorTile) this.floorTile.destroy();
      if (this.wallObjs) this.wallObjs.forEach(o => o.destroy());
      if (this.props) this.props.forEach(o => o.destroy());
      const z = D.ZONES[this.zoneIdx];
      this.currentZone = z;

      this.floorTile = this.add.tileSprite(480, 270, 960, 540, 'floor_' + z.floor).setDepth(-10).setAlpha(0.95);
      const floor2 = this.add.tileSprite(480, 270, 960, 540, 'floor2_' + z.floor).setDepth(-9).setAlpha(0.35);
      this.floorDecor = floor2;

      this.wallObjs = [
        this.add.tileSprite(480, 74, 960, 96, z.wall).setDepth(-5),
        this.add.tileSprite(480, 512, 960, 56, z.wall).setDepth(500),
        this.add.tileSprite(24, 300, 48, 560, z.wall).setDepth(400),
        this.add.tileSprite(936, 300, 48, 560, z.wall).setDepth(400),
      ];
      // 墙面压暗
      const shade = this.add.rectangle(480, 270, 960, 540, 0x000000, 0.12).setDepth(-8);
      this.props = [shade];

      // 火把
      const torchPos = [[92, 118], [480, 112], [868, 118], [92, 486], [868, 486]];
      torchPos.forEach(([x, y], i) => {
        const tor = this.add.image(x, y, 'torch').setScale(2).setDepth(300);
        const gl = this.add.image(x, y - 10, 'glow').setBlendMode(Phaser.BlendModes.ADD)
          .setTint(0xffa04a).setScale(1.1).setAlpha(0.35).setDepth(299);
        this.tweens.add({ targets: gl, alpha: { from: 0.25, to: 0.45 }, scale: { from: 1.0, to: 1.2 }, duration: 700 + i * 120, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
        const flame = this.add.particles(x, y - 22, 'spark', {
          speed: { min: 4, max: 18 }, lifespan: { min: 260, max: 520 }, scale: { start: 0.7, end: 0 },
          alpha: { start: 0.9, end: 0 }, tint: [0xffb347, 0xff7a3c], blendMode: 'ADD',
          frequency: 90, quantity: 1, gravityY: -40,
        }).setDepth(301);
        this.props.push(tor, gl, flame);
      });

      // 随机装饰
      const propTypes = ['bones', 'rock', 'mushroom', 'rock', 'bones'];
      const rnd = new Phaser.Math.RandomDataGenerator([String(this.zoneIdx * 17 + this.roomIdx)]);
      for (let i = 0; i < 8; i++) {
        const x = rnd.between(ARENA.l + 30, ARENA.r - 30);
        const y = rnd.between(ARENA.t + 30, ARENA.b - 20);
        if (Math.hypot(x - CX, y - CY) < 100) continue;
        const p = this.add.image(x, y, rnd.pick(propTypes)).setAlpha(0.55).setDepth(y - 2);
        p.setScale(1.6);
        this.props.push(p);
      }

      // 环境粒子
      if (this.motes) this.motes.destroy();
      const zid = this.currentZone.id;
      const moteCfg = zid === 'lava' ? {
        x: { min: ARENA.l, max: ARENA.r }, y: { min: ARENA.t, max: ARENA.b },
        speedY: { min: -34, max: -10 }, speedX: { min: -8, max: 8 },
        lifespan: 3000, scale: { start: 0.5, end: 0 }, tint: [0xff7a3c, 0xffd447],
        alpha: { start: 0.5, end: 0 }, frequency: 120, quantity: 1, blendMode: 'ADD',
      } : zid === 'forest' ? {
        x: { min: ARENA.l, max: ARENA.r }, y: { min: ARENA.t, max: ARENA.b },
        speedY: { min: 8, max: 22 }, speedX: { min: -14, max: 2 },
        lifespan: 5000, scale: { start: 0.4, end: 0.1 }, tint: [0x6fcf7a, 0xc8d46a],
        alpha: { start: 0.35, end: 0 }, frequency: 200, quantity: 1,
      } : {
        x: { min: ARENA.l, max: ARENA.r }, y: { min: ARENA.t, max: ARENA.b },
        speedY: { min: 3, max: 12 }, speedX: { min: -5, max: 5 },
        lifespan: 4500, scale: { start: 0.35, end: 0 }, tint: [0xb0a0d0, 0xffffff],
        alpha: { start: 0.25, end: 0 }, frequency: 150, quantity: 1, blendMode: 'ADD',
      };
      this.motes = this.add.particles(0, 0, 'dust', moteCfg).setDepth(7);

      // 首领房红色氛围
      if (this.roomIdx === 3) {
        const warn = this.add.rectangle(480, 270, 960, 540, 0x9a1a12, 0.10).setDepth(-7);
        this.tweens.add({ targets: warn, fillAlpha: 0.04, duration: 1800, yoyo: true, repeat: -1 });
        this.props.push(warn);
      }
      // 地面法阵
      const sigil = this.add.image(CX, CY, 'ring').setScale(2.6).setAlpha(0.10).setDepth(-6)
        .setTint(0xd0a060).setBlendMode(Phaser.BlendModes.ADD);
      this.tweens.add({ targets: sigil, angle: 360, duration: 60000, repeat: -1 });
      this.props.push(sigil);

      // 玩家光
      if (this.playerLight) this.playerLight.destroy();
      this.playerLight = this.add.image(CX, CY, 'glow').setBlendMode(Phaser.BlendModes.ADD)
        .setTint(0xffd9a0).setScale(2.6).setAlpha(0.14).setDepth(8);
    }

    setupCamera() {
      this.cameras.main.setBounds(0, 0, 960, 540);
      this.cameras.main.setZoom(1);
    }

    // ---------------- 房间流程 ----------------
    startRoom() {
      if (this.finished) return;
      this.roomCleared = false;
      this.ready = false;
      this.wavePending = false;
      this.wave = 0;
      this.roomIdxData = this.roomIdx;
      this.run.zone = this.zoneIdx;
      this.run.room = this.roomIdx;
      const z = D.ZONES[this.zoneIdx];
      this.buildArena();
      const isBoss = this.roomIdx === 3;
      this.wavesTotal = isBoss ? 1 : 2;

      if (isBoss) {
        this.ui.banner(z.name + ' · 首领', z.boss.name, true);
        Audio.sfx('boss');
        this.time.delayedCall(1200, () => this.spawnBoss());
      } else {
        this.ui.banner(z.name, z.sub + ' · 第 ' + (this.roomIdx + 1) + ' 间');
        this.time.delayedCall(900, () => this.spawnWave());
      }
      this.ui.hud(this.run, this.player);
    }

    spawnWave() {
      if (this.finished || this.roomCleared) return;
      this.wavePending = false;
      const z = D.ZONES[this.zoneIdx];
      const base = D.DIFFICULTY[this.run.diff];
      const count = Math.min(8, 3 + this.roomIdx + this.zoneIdx + this.wave);
      for (let i = 0; i < count; i++) {
        const id = U.pick(z.enemies);
        const def = D.ENEMIES[id];
        const pos = this.spawnPoint();
        const e = new Enemy(this, def, pos.x, pos.y, {
          hpMul: base.hp * (1 + this.zoneIdx * 0.3) * (1 + this.roomIdx * 0.05),
          dmgMul: base.dmg * (1 + this.zoneIdx * 0.2),
          tint: this.zoneIdx === 2 &&  Math.random() < 0.3 ? 0xffc0a0 : null,
        });
        this.enemies.push(e);
        this.spawnPortal(pos.x, pos.y, def.color);
      }
      this.ready = true;
      this.ui.waveInfo(this.wave + 1, this.wavesTotal);
    }

    spawnBoss() {
      this.ready = true;
      const z = D.ZONES[this.zoneIdx];
      const b = z.boss;
      const diff = D.DIFFICULTY[this.run.diff];
      const pos = { x: CX, y: ARENA.t + 80 };
      const boss = new Enemy(this, {
        ...D.ENEMIES[b.sprite === 'golem' ? 'golem' : b.sprite === 'wolf' ? 'wolf' : 'skel'],
        hp: b.hp, dmg: b.dmg, speed: b.speed, radius: b.radius, name: b.name,
      }, pos.x, pos.y, {
        boss: true, name: b.name, scale: b.scale, hpMul: diff.hp, dmgMul: diff.dmg,
        tint: b.tint,
      });
      boss.def = Object.assign({}, D.ENEMIES[b.sprite === 'golem' ? 'golem' : b.sprite === 'wolf' ? 'wolf' : 'skel'], {
        crown: b.crown, aura: b.aura,
      });
      boss.patterns = b.patterns;
      boss.sprite.setTint(b.tint || 0xffffff);
      boss.tintBase = b.tint || 0xffffff;
      if (b.crown && !boss.crownImg) {
        boss.crownImg = this.add.image(boss.x, boss.y - 40, 'crown').setScale(3).setDepth(boss.y + 40);
      }
      this.boss = boss;
      this.enemies.push(boss);
      this.spawnPortal(pos.x, pos.y, b.aura || 0xff5a4e, 1.4);
      this.cameras.main.shake(500, 0.008);
      this.ui.bossBar(boss);
      // 两个小怪
      const zz = D.ZONES[this.zoneIdx];
      for (let i = 0; i < 2; i++) {
        const def = D.ENEMIES[zz.enemies[i % zz.enemies.length]];
        const p = this.spawnPoint();
        const e = new Enemy(this, def, p.x, p.y, {
          hpMul: diff.hp * (1 + this.zoneIdx * 0.25), dmgMul: diff.dmg,
        });
        this.enemies.push(e);
        this.spawnPortal(p.x, p.y, def.color);
      }
    }

    spawnPortal(x, y, color, scale) {
      const g = this.add.image(x, y, 'ring').setTint(color || 0xff7a3c)
        .setBlendMode(Phaser.BlendModes.ADD).setScale(0.1 * (scale || 1)).setAlpha(0.9).setDepth(5);
      this.tweens.add({ targets: g, scale: 0.75 * (scale || 1), alpha: 0, duration: 520, ease: 'Cubic.easeOut', onComplete: () => g.destroy() });
      const gl = this.add.image(x, y, 'glow').setTint(color || 0xff7a3c).setBlendMode(Phaser.BlendModes.ADD)
        .setScale(0.2 * (scale || 1)).setAlpha(0.5).setDepth(4);
      this.tweens.add({ targets: gl, alpha: 0, scale: 0.05, duration: 520, onComplete: () => gl.destroy() });
    }

    spawnPoint() {
      let x, y, tries = 0;
      do {
        x = U.rand(ARENA.l + 40, ARENA.r - 40);
        y = U.rand(ARENA.t + 40, ARENA.b - 30);
        tries++;
      } while (U.dist({ x, y }, this.player) < 200 && tries < 30);
      return { x, y };
    }

    // ---------------- 主循环 ----------------
    update(time, delta) {
      if (this.finished) return;
      const raw = Math.min(delta, 48) / 1000;
      const hs = time < this._hitstopUntil;
      const slow = !hs && time < this._slowUntil;
      const ts = hs ? 0.06 : slow ? 0.36 : 1;
      if (ts !== this._ts) {
        this._ts = ts;
        this.time.timeScale = ts;
        this.tweens.timeScale = ts;
        if (this.physics && this.physics.world) this.physics.world.timeScale = 1 / ts;
      }
      const dt = raw * ts;
      this.time_ += raw;
      this.run.time += raw;

      this.readInput();
      this.player.update(dt, this.inputState);
      this.clampPlayer();

      for (const e of this.enemies) e.tick(dt);
      for (const p of this.projectiles) p.tick(dt);
      for (const l of this.loots) l.update(dt);

      // 角色间软碰撞
      this.separate();

      // 清理
      this.enemies = this.enemies.filter(e => !e.dead);
      this.projectiles = this.projectiles.filter(p => { if (p.dead) return false; return true; });
      this.loots = this.loots.filter(l => !l.dead);

      // 拾取
      this.checkLootPickup();
      if (this.inputState.interactPressed && this.currentLoot) this.pickupLoot(this.currentLoot);
      if (this.player.comboCount > this.run.bestCombo) this.run.bestCombo = this.player.comboCount;

      // 战斗区域特效
      if (this.playerLight) this.playerLight.setPosition(this.player.x, this.player.y);

      this.updateCombo();
      this.checkRoomState();
      this.ui.hud(this.run, this.player);
      if (this.boss) this.ui.bossBar(this.boss);
      this.updateSyncAim();
    }

    updateSyncAim() { }
    updateCombo() { }

    clampPlayer() {
      const p = this.player;
      if (!p || p.dead) return;
      p.sprite.x = U.clamp(p.sprite.x, ARENA.l + 12, ARENA.r - 12);
      p.sprite.y = U.clamp(p.sprite.y, ARENA.t + 12, ARENA.b - 12);
    }

    separate() {
      const p = this.player;
      for (const e of this.enemies) {
        if (e.dead) continue;
        const dx = e.x - p.x, dy = e.y - p.y;
        const d = Math.hypot(dx, dy);
        const min = e.radius + p.radius - 4;
        if (d < min && d > 0.01) {
          const push = (min - d) * 0.5;
          e.sprite.x += (dx / d) * push;
          e.sprite.y += (dy / d) * push;
        }
      }
    }

    checkLootPickup() {
      if (!this.player || this.player.dead) return;
      let near = null, nd = 76;
      for (const l of this.loots) {
        const d = U.dist(l, this.player);
        if (d < nd) { nd = d; near = l; }
      }
      this.currentLoot = near;
      if (near) {
        this.ui.lootPrompt(near.item, this.equippedFor(near.item.slot), () => this.pickupLoot(near));
      } else {
        this.ui.hideLoot();
      }
    }

    equippedFor(slot) {
      if (slot === 'weapon') return this.run.weapon;
      return this.run[slot] || null;
    }

    pickupLoot(loot) {
      this.equipItem(loot.item);
      loot.destroy();
      this.loots = this.loots.filter(l => l !== loot);
      this.ui.hideLoot();
    }

    equipItem(item) {
      const old = this.equippedFor(item.slot);
      if (old) this.run.gold += Math.max(6, Math.round(CORE.sellValue(old) * 0.4));
      if (item.slot === 'weapon') { this.run.weapon = item; this.player.weaponSprite.setTexture(D.WEAPONS[item.line].icon); }
      else this.run[item.slot] = item;
      this.run.stats = computeStats(this.run);
      this.player.stats = this.run.stats;
      this.run.hp = Math.min(this.run.hp, this.run.stats.maxHp);
      this.player.hp = this.run.hp;
      item.new = false;
      this.ui.toast('装备了 ' + CORE.itemFullName(item), D.RARITY[item.rarity].color);
      this.sfx('pickup');
      FX.ring(this, this.player.x, this.player.y, 60, 0xffe9a8, 260);
      this.ui.hud(this.run, this.player);
    }

    // ---------------- 战斗辅助 ----------------
    enemiesInArc(x, y, range, arcDeg, angle) {
      const half = (arcDeg * Math.PI / 180) / 2;
      const out = [];
      for (const e of this.enemies) {
        if (e.dead) continue;
        const d = U.dist({ x, y }, e.sprite);
        if (d > range + e.radius) continue;
        const a = Math.atan2(e.y - y, e.x - x);
        if (Math.abs(U.angDiff(a, angle)) <= half + (e.radius / Math.max(20, range)) * 0.5) out.push(e);
      }
      return out;
    }

    nearestEnemy(x, y, maxD, angle, spread) {
      let best = null, bd = maxD || 9999;
      for (const e of this.enemies) {
        if (e.dead) continue;
        const d = U.dist({ x, y }, e.sprite);
        if (d > bd) continue;
        if (angle != null) {
          const a = Math.atan2(e.y - y, e.x - x);
          if (Math.abs(U.angDiff(a, angle)) > (spread || 1)) continue;
        }
        bd = d; best = e;
      }
      return best;
    }

    fireProjectile(x, y, angle, cfg) {
      const p = new Projectile(this, x, y, angle, cfg);
      this.projectiles.push(p);
      return p;
    }

    shake(n) { if (Save.data.settings.shake) this.cameras.main.shake(90, n * 0.0016, false); }

    hitstop(ms) {
      this._hitstopUntil = Math.max(this._hitstopUntil, this.time.now + ms);
    }

    slowmo(ms) { this._slowUntil = this.time.now + ms; }

    sfx(n) { Audio.sfx(n); }

    // ---------------- 弹反 / 闪避 / 元素 ----------------
    doParry(enemy, dmg) {
      this.hitstop(140);
      this.cameras.main.flash(90, 255, 245, 220);
      this.slowmo(260);
      FX.ring(this, enemy.x, enemy.y, 90, 0xffe9a8, 300);
      FX.text(this, this.player.x, this.player.y - 46, '弹反!', '#ffe9a8', 26, true);
      this.player.skillCd = Math.max(0, this.player.skillCd - 2.5);
      this.player.iframes = 0.5;
      Audio.sfx('parry');
      this.ui.parryFlash();
      this.ui.hud(this.run, this.player);
    }

    checkPerfectDodge(player) {
      let found = null, bd = 150;
      for (const e of this.enemies) {
        if (e.dead) continue;
        if (!e.isDangerous()) continue;
        const d = U.dist(e.sprite, player.sprite);
        if (d < bd) { bd = d; found = e; }
      }
      if (found) {
        this.slowmo(700);
        this.player.skillCd = 0;
        this.player.critBuff = 4;
        this.player.iframes = 0.5;
        this.cameras.main.flash(80, 120, 200, 255);
        FX.text(this, this.player.x, this.player.y - 50, '完美闪避', '#8fe3ff', 24, true);
        FX.ring(this, this.player.x, this.player.y, 80, 0x8fe3ff, 380);
        Audio.sfx('perfect');
        this.ui.perfectFlash();
      }
    }

    thunderStrike(target, dmgObj) {
      const g = this.add.graphics().setDepth(800).setBlendMode(Phaser.BlendModes.ADD);
      g.lineStyle(3, 0xffe066, 1);
      g.beginPath();
      let x = target.x, y = target.y - 160;
      g.moveTo(x, y);
      for (let i = 0; i < 5; i++) {
        x += U.rand(-18, 18); y += 32;
        g.lineTo(x, y);
      }
      g.strokePath();
      this.tweens.add({ targets: g, alpha: 0, duration: 180, onComplete: () => g.destroy() });
      target.hurt(dmgObj, { angle: 0, knock: 0, element: ['bolt'], player: this.player });
      FX.ring(this, target.x, target.y, 46, 0xffe066, 200);
      Audio.sfx('crit');
    }

    elementBurst(enemy, elem) {
      const info = D.ELEM_INFO[elem];
      FX.ring(this, enemy.x, enemy.y, 54, info.color, 300);
      FX.text(this, enemy.x, enemy.y - 30, info.name, '#' + info.color.toString(16).padStart(6, '0'), 16, true);
      if (elem === 'bolt') {
        const near = this.nearestEnemy(enemy.x, enemy.y, 160, null, 99);
        if (near && near !== enemy) this.thunderStrike(near, { dmg: this.player.stats.atk * 0.7, crit: false });
      }
      if (info.dot) enemy.hurt({ dmg: 6, crit: false }, { element: [], noKnock: true });
    }

    elementReaction(enemy, e1, e2) {
      const key = [e1, e2].sort().join('+');
      const r = D.REACTIONS[key] || { name: '紊乱', color: 0xffffff, mult: 1.3 };
      const dmg = Math.round(this.player.stats.atk * r.mult * 1.6);
      enemy.hurt({ dmg, crit: true }, { element: [], knock: 60, angle: U.rand(0, 7) });
      FX.ring(this, enemy.x, enemy.y, r.aoe || 80, r.color, 340);
      FX.text(this, enemy.x, enemy.y - 56, r.name, '#' + r.color.toString(16).padStart(6, '0'), 24, true);
      this.cameras.main.flash(70, 255, 255, 255);
      this.shake(4);
      Audio.sfx('crit');
      if (r.aoe) {
        this.enemiesInArc(enemy.x, enemy.y, r.aoe, 360, 0).forEach(e => {
          if (e !== enemy) e.hurt({ dmg: dmg * 0.5, crit: false }, { element: [], knick: 60 });
        });
      }
    }

    // ---------------- 击杀与掉落 ----------------
    onEnemyDeath(enemy) {
      const z = D.ZONES[this.zoneIdx];
      const diff = D.DIFFICULTY[this.run.diff];
      this.run.gold += Math.round(enemy.gold * 1.35);
      this.run.embers += enemy.isBoss ? 28 : 1;
      FX.text(this, enemy.x, enemy.y - 20, '+' + Math.round(enemy.gold * 1.35) + ' 金', '#ffd76a', 14, false);
      this.sfx('coin');
      const dropChance = enemy.isBoss ? 1 : 0.16;
      const bossLootCount = enemy.isBoss ? 3 : 1;
      if (Math.random() < dropChance && !enemy.isBoss) {
        for (let i = 0; i < bossLootCount; i++) {
          const lvl = 1 + this.zoneIdx * 3 + this.roomIdx + Math.floor(Math.random() * 2);
          const item = rollItem({
            level: lvl, rarityBias: diff.loot + (enemy.isBoss ? 3 : 0),
            rarity: enemy.isBoss ? U.irand(2, 4) : undefined,
          });
          this.dropItem(item, enemy.x + U.rand(-24, 24), enemy.y + U.rand(-10, 10));
        }
      }
      if (Math.random() < 0.08 && !enemy.isBoss) {
        const id = U.pick(D.RUNE_IDS);
        this.dropRune(id, enemy.x + U.rand(-30, 30), enemy.y + U.rand(-20, 20));
      }
      if (enemy.isBoss) this.onBossDeath(enemy);
    }

    dropItem(item, x, y) {
      x = U.clamp(x, ARENA.l + 24, ARENA.r - 24);
      y = U.clamp(y, ARENA.t + 24, ARENA.b - 24);
      const loot = new Loot(this, x, y, item);
      this.loots.push(loot);
    }

    dropRune(id, x, y) {
      const rune = D.RUNES[id];
      const sprite = this.add.image(x, y, 'gem').setScale(3).setTint(Phaser.Display.Color.HexStringToColor(rune.color).color)
        .setBlendMode(Phaser.BlendModes.ADD).setDepth(y + 1);
      const gl = this.add.image(x, y, 'glow').setTint(Phaser.Display.Color.HexStringToColor(rune.color).color)
        .setBlendMode(Phaser.BlendModes.ADD).setScale(0.3).setAlpha(0.5).setDepth(y);
      this.tweens.add({ targets: sprite, y: y - 5, duration: 800, yoyo: true, repeat: -1 });
      const zone = this.add.zone(x, y, 40, 40).setDepth(999);
      this.tweens.add({ targets: gl, alpha: 0.25, duration: 700, yoyo: true, repeat: -1 });
      // 玩家靠近自动拾取
      const timer = this.time.addEvent({
        delay: 120, loop: true, callback: () => {
          if (!sprite.active) { timer.remove(); return; }
          if (this.player && U.dist({ x, y }, this.player) < 46) {
            this.run.runes.push({ id, ...rune });
            this.ui.toast('获得符文 · ' + rune.name + '：' + rune.desc, rune.color);
            FX.ring(this, x, y, 50, Phaser.Display.Color.HexStringToColor(rune.color).color, 240);
            sprite.destroy(); gl.destroy(); timer.remove();
            this.sfx('pickup');
            this.ui.hud(this.run, this.player);
          }
        },
      });
    }

    onBossDeath(boss) {
      this.boss = null;
      this.ui.bossBar(null);
      this.run.embers += 20;
      this.finished = true;
      this.enemies.forEach(e => { if (!e.dead) e.hurt({ dmg: 9999, crit: false }, { element: [] }); });
      this.cameras.main.flash(300, 255, 220, 160);
      this.ui.hideLoot();
      const last = this.zoneIdx >= D.ZONES.length - 1;
      const lvl = 1 + this.zoneIdx * 3 + 4;
      const item = rollItem({ level: lvl, rarityBias: 3, rarity: U.irand(3, 4) });
      const rune = D.RUNES[U.pick(D.RUNE_IDS)];
      this.run.runes.push(Object.assign({ id: rune.id }, rune));
      this.time.delayedCall(1000, () => {
        this.offerItem(item, () => {
          if (last) this.endRun(true);
          else this.ui.zoneClear(this.zoneIdx, () => this.nextZone());
        });
      });
    }

    nextZone() {
      this.loots.forEach(l => l.destroy());
      this.loots = [];
      this.zoneIdx++;
      this.roomIdx = 0;
      this.finished = false;
      this.run.hp = Math.min(this.run.stats.maxHp, this.run.hp + Math.round(this.run.stats.maxHp * 0.3));
      this.player.hp = this.run.hp;
      this.player.sprite.setAlpha(1);
      Audio.musicStart(this.zoneIdx);
      this.startRoom();
      this.ui.hud(this.run, this.player);
    }

    // ---------------- 房间状态 ----------------
    checkRoomState() {
      if (this.roomCleared || this.finished || !this.ready) return;
      if (this.boss) { this.ui.bossBar(this.boss); return; }
      if (this.enemies.length === 0 && !this.wavePending) {
        if (this.wave + 1 < this.wavesTotal) {
          this.wave++;
          this.wavePending = true;
          this.roomCleared = false;
          this.time.delayedCall(700, () => this.spawnWave());
          this.ui.waveInfo(this.wave + 1, this.wavesTotal);
        } else if (!this.waitingReward) {
          this.roomCleared = true;
          this.waitingReward = true;
          this.time.delayedCall(650, () => this.openReward());
        }
      }
    }

    openReward() {
      this.ui.hideLoot();
      // 房间通过：回复与金币
      this.player.heal(Math.round(this.run.stats.maxHp * 0.1));
      this.run.gold += 14 + this.zoneIdx * 6;
      FX.ring(this, this.player.x, this.player.y, 64, 0x8fcf5a, 420);
      this.ui.hud(this.run, this.player);
      const diff = D.DIFFICULTY[this.run.diff];
      const isBossNext = this.roomIdx + 1 === 3;
      const cards = [];
      cards.push({
        kind: 'item', title: '战利品', icon: 'chest_icon',
        desc: '获得一件 ' + (isBossNext ? '高品阶' : '') + '装备',
        color: '#ffd76a',
      });
      cards.push({
        kind: 'forge', title: '锻造台', icon: 'w_hammer',
        desc: '强化装备、镶嵌符文。失败会降级，+7 后可能碎裂。',
        color: '#ff9a5c',
      });
      cards.push(this.randomCard(isBossNext));
      this.pendingCards = cards;
      this.ui.showReward(cards, (i) => this.chooseReward(i));
    }

    randomCard(isBossNext) {
      const pool = [
        { kind: 'rune', title: '符文', icon: 'gem', desc: '获得一枚随机符文', color: '#b07de0' },
        { kind: 'heal', title: '篝火', icon: 'torch', desc: '恢复 35% 生命', color: '#ffb347' },
        { kind: 'gold', title: '金库', icon: 'chest_icon', desc: '获得 60 金币', color: '#ffd76a' },
        { kind: 'gamble', title: '赌局', icon: 'gem', desc: '50% 获得传说装备，50% 一无所有', color: '#e8453c' },
      ];
      if (isBossNext) pool.push({ kind: 'heal', title: '篝火', icon: 'torch', desc: '恢复 50% 生命', color: '#ffb347' });
      return U.pick(pool);
    }

    chooseReward(i) {
      const card = this.pendingCards[i];
      this.waitingReward = false;
      this.ui.hideReward();
      if (card.kind === 'forge') {
        this.scene.pause();
        this.ui.openForge(() => {
          this.scene.resume();
          this.nextRoom();
        });
        return;
      }
      const delayed = this.applyReward(card);
      if (!delayed) this.nextRoom();
    }

    offerItem(item, onClose) {
      this.ui.itemOffer(item, this.equippedFor(item.slot), (choice) => {
        if (choice === 'take') this.equipItem(item);
        else if (choice === 'sell') {
          const v = CORE.sellValue(item) * 2;
          this.run.gold += v;
          this.ui.toast('分解了 ' + item.name + '，+' + v + ' 金币', '#ffd76a');
        }
        this.ui.hideOffer();
        this.ui.hud(this.run, this.player);
        if (onClose) onClose();
      });
    }

    applyReward(card) {
      const diff = D.DIFFICULTY[this.run.diff];
      if (card.kind === 'item') {
        const item = rollItem({ level: 1 + this.zoneIdx * 3 + this.roomIdx + 1, rarityBias: diff.loot + 1 });
        this.offerItem(item, () => this.nextRoom());
        return true;
      } else if (card.kind === 'rune') {
        const id = U.pick(D.RUNE_IDS);
        const rune = D.RUNES[id];
        this.run.runes.push({ id, ...rune });
        this.ui.toast('获得符文 · ' + rune.name + '：' + rune.desc, rune.color);
        this.ui.hud(this.run, this.player);
      } else if (card.kind === 'heal') {
        this.player.heal(Math.round(this.run.stats.maxHp * 0.35));
        FX.ring(this, this.player.x, this.player.y, 70, 0x8fcf5a, 400);
        this.ui.hud(this.run, this.player);
      } else if (card.kind === 'gold') {
        this.run.gold += 60;
        this.ui.toast('+60 金币', '#ffd76a');
        this.ui.hud(this.run, this.player);
      } else if (card.kind === 'gamble') {
        if (Math.random() < 0.5) {
          const item = rollItem({ slot: U.pick(['weapon', 'helm', 'chest', 'boots']), level: 1 + this.zoneIdx * 3 + 3, rarity: 4 });
          this.ui.toast('赌赢了！传说装备', '#ffb347');
          Audio.sfx('levelup');
          this.offerItem(item, () => this.nextRoom());
          return true;
        } else {
          this.ui.toast('赌输了……什么也没有。', '#9aa0aa');
          Audio.sfx('forgefail');
        }
      }
    }

    nextRoom() {
      this.roomIdx++;
      if (this.roomIdx > 3) { this.nextZone(); return; }
      this.player.sprite.setPosition(CX, CY + 40);
      this.enemies = [];
      this.projectiles.forEach(p => p.kill());
      this.projectiles = [];
      this.loots.forEach(l => l.destroy());
      this.loots = [];
      this.startRoom();
      this.ui.hud(this.run, this.player);
    }

    // ---------------- 技能 ----------------
    castSkill(W, player) {
      const scene = this;
      const aim = this.inputState.aim;
      const angle = aim.active ? Math.atan2(aim.y - player.y, aim.x - player.x) : player.face;
      const px = player.x, py = player.y;
      this.shake(4);
      switch (W.id) {
        case 'blade': {
          let ticks = 0;
          const timer = this.time.addEvent({
            delay: 110, repeat: 9, callback: () => {
              if (player.dead) { timer.remove(); return; }
              ticks++;
              const a = U.rand(0, 7);
              FX.slash(scene, player.x, player.y, a, 92, W.color, ticks === 5);
              this.enemiesInArc(player.x, player.y, 92, 360, a).forEach(e => {
                e.hurt(player.rollDamage(0.55), { angle: a, knock: 60, element: player.stats.sockets, player });
              });
              if (ticks % 2 === 0) this.shake(3);
            },
          });
          this.slowmo(120);
          break;
        }
        case 'dagger': {
          const tx = U.clamp(px + Math.cos(angle) * 180, ARENA.l + 20, ARENA.r - 20);
          const ty = U.clamp(py + Math.sin(angle) * 180, ARENA.t + 20, ARENA.b - 20);
          for (let i = 0; i < 5; i++) {
            const g = this.add.image(U.lerp(px, tx, i / 5), U.lerp(py, ty, i / 5), 'hero').setScale(3)
              .setAlpha(0.5).setTint(0x9fe8ff).setDepth(player.y);
            this.tweens.add({ targets: g, alpha: 0, duration: 240, onComplete: () => g.destroy() });
          }
          this.enemiesInArc((px + tx) / 2, (py + ty) / 2, 100, 360, angle).forEach(e => {
            e.hurt(player.rollDamage(1.6, 0.35), { angle, knock: 120, element: player.stats.sockets, player });
          });
          player.sprite.setPosition(tx, ty);
          player.iframes = 0.4;
          FX.ring(this, tx, ty, 70, 0x9fe8ff, 300);
          break;
        }
        case 'hammer': {
          FX.ring(this, px, py, 150, 0xff9a5c, 380);
          this.cameras.main.shake(180, 0.012);
          this.hitstop(90);
          this.enemiesInArc(px, py, 130, 360, 0).forEach(e => {
            e.hurt(player.rollDamage(2.4), { angle: Math.atan2(e.y - py, e.x - px), knock: 320, element: player.stats.sockets, player });
            if (!e.isBoss) { e.state = 'stagger'; e.staggerT = 1.4; e.t = 0; }
          });
          Audio.sfx('hit');
          break;
        }
        case 'staff': {
          const tx = aim.active ? aim.x : px + Math.cos(angle) * 240;
          const ty = aim.active ? aim.y : py + Math.sin(angle) * 240;
          this.meteor(tx, ty, W.color, player.rollDamage(3.2), 100);
          break;
        }
        case 'bow': {
          const tx = aim.active ? aim.x : px + Math.cos(angle) * 280;
          const ty = aim.active ? aim.y : py + Math.sin(angle) * 280;
          for (let i = 0; i < 4; i++) {
            this.time.delayedCall(i * 140, () => {
              for (let k = -1; k <= 1; k++) {
                const a = angle + k * 0.22 + U.rand(-0.05, 0.05);
                this.fireProjectile(tx + U.rand(-60, 60), ty - 160, a + Math.PI / 2, {
                  dmg: player.rollDamage(0.9), owner: 'player', speed: 700, color: W.color, pierce: 0, size: 1, elem: player.stats.sockets,
                });
              }
              FX.ring(this, tx, ty, 70, W.color, 200);
            });
          }
          break;
        }
        case 'whip': {
          const targets = this.enemiesInArc(px, py, 260, 360, 0);
          targets.forEach(e => {
            e.hurt(player.rollDamage(1.3), { angle, knock: 0, element: player.stats.sockets, player });
            if (!e.isBoss) {
              const a = Math.atan2(py - e.y, px - e.x);
              e.sprite.body.setVelocity(Math.cos(a) * 700, Math.sin(a) * 700);
              this.time.delayedCall(120, () => { if (!e.dead) e.sprite.body.setVelocity(0, 0); });
            }
          });
          FX.ring(this, px, py, 200, W.color, 260);
          break;
        }
      }
      Audio.sfx('slash2');
    }

    meteor(x, y, color, dmgObj, radius) {
      const scene = this;
      FX.telegraphCircle(this, x, y, radius, 0.55, 0xff9a3c, () => {
        FX.ring(scene, x, y, radius + 40, color || 0xff9a3c, 400);
        FX.burst(scene, x, y, 30, 0xffb347, 320);
        scene.cameras.main.shake(140, 0.01);
        Audio.sfx('hit');
        scene.enemiesInArc(x, y, radius + 20, 360, 0).forEach(e => {
          e.hurt(dmgObj, { angle: Math.atan2(e.y - y, e.x - x), knock: 260, element: scene.player.stats.sockets, player: scene.player });
        });
      });
      const rock = this.add.image(x, y - 240, 'rock').setScale(3).setDepth(900).setAlpha(0.9);
      this.tweens.add({ targets: rock, y: y, alpha: 0.2, duration: 550, ease: 'Quad.easeIn', onComplete: () => rock.destroy() });
      const gl = this.add.image(x, y, 'glow').setTint(0xff7a3c).setBlendMode(Phaser.BlendModes.ADD).setScale(0.3).setAlpha(0.3).setDepth(5);
      this.tweens.add({ targets: gl, scale: 1.2, alpha: 0.6, duration: 550, onComplete: () => gl.destroy() });
    }

    // ---------------- Boss 招式 ----------------
    castPattern() {
      const b = this.boss;
      if (!b || b.dead) return;
      const list = b.patterns || ['cleave'];
      const name = list[b.patternIdx % list.length];
      b.patternIdx++;
      this.bossPattern(name, b);
    }

    bossPattern(name, b) {
      const scene = this;
      const p = this.player;
      const angTo = () => Math.atan2(p.y - b.y, p.x - b.x);
      const alive = () => b && !b.dead && !scene.finished;
      switch (name) {
        case 'cleave': {
          b.state = 'windup'; b.t = 0; b.windupDur = 0.95; b.patternBusy = true;
          const a = angTo();
          FX.telegraphCone(this, b.x, b.y, a, 150, 2.1, 0.95, 0xff3b30, () => {
            if (!alive()) return;
            FX.slash(scene, b.x, b.y, a, 160, 0xff7a5c, true);
            scene.shake(9);
            const d = U.dist(p, b);
            if (d < 160 && Math.abs(U.angDiff(Math.atan2(p.y - b.y, p.x - b.x), a)) < 1.15) {
              p.takeDamage(b.dmg * 1.4, b);
            }
          });
          this.time.delayedCall(1000, () => { if (alive()) { b.state = 'chase'; b.t = 0; b.patternBusy = false; } });
          break;
        }
        case 'summon': {
          b.state = 'recover'; b.t = 0; b.recoverDur = 0.6;
          FX.ring(this, b.x, b.y, 120, 0xb07de0, 500);
          for (let i = 0; i < 2; i++) {
            const def = D.ENEMIES[U.pick(D.ZONES[this.zoneIdx].enemies)];
            const pos = this.spawnPoint();
            this.time.delayedCall(300 + i * 120, () => {
              if (!alive()) return;
              const e = new Enemy(this, def, pos.x, pos.y, { hpMul: 1 + this.zoneIdx * 0.2, dmgMul: 1 });
              this.enemies.push(e); this.spawnPortal(pos.x, pos.y, def.color);
            });
          }
          break;
        }
        case 'volley': {
          b.state = 'windup'; b.t = 0; b.windupDur = 0.6; b.patternBusy = true;
          const a0 = angTo();
          for (let i = 0; i < 5; i++) {
            this.time.delayedCall(600 + i * 90, () => {
              if (!alive()) return;
              const a = a0 + (i - 2) * 0.18;
              this.fireProjectile(b.x, b.y, a, { dmg: b.dmg * 0.8, owner: 'enemy', speed: 300, color: 0xffe066, size: 1.3, life: 3 });
            });
          }
          this.time.delayedCall(1000, () => { if (alive()) { b.state = 'chase'; b.t = 0; b.patternBusy = false; } });
          break;
        }
        case 'lunge3': {
          let i = 0;
          const dash = () => {
            if (!alive() || i >= 3) { if (alive()) { b.state = 'chase'; b.t = 0; } return; }
            i++;
            const a = angTo();
            b.sprite.setFlipX(Math.cos(a) < 0);
            FX.telegraphCone(scene, b.x, b.y, a, 200, 1.0, 0.4, 0xff3b30);
            scene.time.delayedCall(400, () => {
              if (!alive()) return;
              b.sprite.body.setVelocity(Math.cos(a) * 780, Math.sin(a) * 780);
              FX.slash(scene, b.x, b.y, a, 70, 0xff9a9a);
              scene.time.delayedCall(260, () => {
                if (!alive()) return;
                b.sprite.body.setVelocity(0, 0);
                if (U.dist(p, b) < 70) p.takeDamage(b.dmg * 1.2, b);
                scene.time.delayedCall(220, dash);
              });
            });
          };
          dash();
          break;
        }
        case 'howl': {
          b.state = 'recover'; b.t = 0; b.recoverDur = 0.8;
          Audio.sfx('boss');
          for (let i = 0; i < 3; i++) {
            this.time.delayedCall(i * 320, () => {
              if (!alive()) return;
              const rad = 90 + i * 60;
              FX.ring(this, b.x, b.y, rad, 0xff5a4e, 500);
              if (U.dist(p, b) < rad + 20 && U.dist(p, b) > rad - 50) p.takeDamage(b.dmg * 0.7, b);
            });
          }
          const def = D.ENEMIES.wolf;
          const pos = this.spawnPoint();
          this.time.delayedCall(500, () => {
            if (!alive()) return;
            this.enemies.push(new Enemy(this, def, pos.x, pos.y, { hpMul: 1.1, dmgMul: 1 }));
            this.spawnPortal(pos.x, pos.y, def.color);
          });
          break;
        }
        case 'meteor': {
          b.state = 'recover'; b.t = 0; b.recoverDur = 1.0;
          for (let i = 0; i < 5; i++) {
            this.time.delayedCall(i * 240, () => {
              if (!alive()) return;
              const tx = U.clamp(p.x + U.rand(-120, 120), ARENA.l + 30, ARENA.r - 30);
              const ty = U.clamp(p.y + U.rand(-100, 100), ARENA.t + 30, ARENA.b - 30);
              this.meteor(tx, ty, 0xff7a3c, { dmg: b.dmg * 1.1, crit: false }, 70);
            });
          }
          break;
        }
        case 'wave': {
          b.state = 'recover'; b.t = 0; b.recoverDur = 1.0;
          for (let i = 0; i < 3; i++) {
            this.time.delayedCall(i * 380, () => {
              if (!alive()) return;
              const rad = 120 + i * 90;
              FX.ring(this, b.x, b.y, rad, 0xff7a3c, 520);
              this.shake(4);
              if (Math.abs(U.dist(p, b) - rad) < 46) p.takeDamage(b.dmg * 0.9, b);
            });
          }
          break;
        }
        case 'slam': {
          b.state = 'windup'; b.t = 0; b.windupDur = 1.1; b.patternBusy = true;
          FX.telegraphCircle(this, b.x, b.y, 150, 1.1, 0xff5a3c, () => {
            if (!alive()) return;
            FX.ring(scene, b.x, b.y, 170, 0xff9a3c, 420);
            scene.shake(12);
            Audio.sfx('hit');
            if (U.dist(p, b) < 165) p.takeDamage(b.dmg * 1.6, b);
            for (let i = 0; i < 6; i++) {
              const a = U.rand(0, 7), r = U.rand(50, 150);
              const fx = U.clamp(b.x + Math.cos(a) * r, ARENA.l, ARENA.r);
              const fy = U.clamp(b.y + Math.sin(a) * r, ARENA.t, ARENA.b);
              scene.meteor(fx, fy, 0xff7a3c, { dmg: b.dmg * 0.6, crit: false }, 46);
            }
          });
          this.time.delayedCall(1150, () => { if (alive()) { b.state = 'chase'; b.t = 0; b.patternBusy = false; } });
          break;
        }
      }
    }

    // ---------------- 结束 ----------------
    playerDied() {
      if (this.finished) return;
      const save = Save.data;
      if (save.up.revive && !this.run.revived) {
        this.run.revived = true;
        this.finished = true;
        this.cameras.main.flash(500, 255, 220, 160);
        this.ui.toast('不屈余烬燃起 —— 你重新站了起来', '#ffd76a');
        this.time.delayedCall(700, () => {
          this.player.dead = false;
          this.player.hp = Math.round(this.player.stats.maxHp * 0.5);
          this.run.hp = this.player.hp;
          this.player.sprite.setAlpha(1).setAngle(0);
          this.player.weaponSprite.setAlpha(1).setAngle(0);
          this.finished = false;
          this.player.iframes = 2;
          this.player.x = CX; this.player.y = CY;
          this.player.sprite.setPosition(CX, CY);
          this.enemies.forEach(e => { if (!e.dead) e.hurt({ dmg: 40, crit: false }, { element: [], knock: 200 }); });
          this.ui.hud(this.run, this.player);
        });
        return;
      }
      this.finished = true;
      this.ui.hideLoot();
      Audio.sfx('death');
      this.time.delayedCall(900, () => this.endRun(false));
    }

    endRun(win) {
      if (this.ended) return;
      this.ended = true;
      const save = Save.data;
      const earned = Math.max(5, Math.round(this.run.embers + (win ? 40 : 0)));
      save.embers += earned;
      save.runs++;
      if (win) save.wins++;
      save.bestZone = Math.max(save.bestZone, win ? 2 : this.zoneIdx - (this.roomIdx === 3 ? 1 : 0));
      if (save.bestZone < 0) save.bestZone = 0;
      // 难度解锁：通关一次开下一档
      if (win) save.maxDiff = Math.max(save.maxDiff || 0, Math.min(4, (save.diff || 0) + 1));
      Save.write();
      Audio.musicStop();
      this.scene.pause();
      this.ui.result({
        win, embers: earned, run: this.run, zone: this.zoneIdx, room: this.roomIdx,
      });
    }
  }

  // ------------------------------------------------------------
  // Boot 场景：标题（实际 UI 在 DOM）
  // ------------------------------------------------------------
  class BootScene extends Phaser.Scene {
    constructor() { super('boot'); }
    create() {
      window.ART.makeAll(this);
      this.scene.start('run', { weapon: window.FM.startWeapon || 'blade' });
    }
  }

  window.SCENE = { RunScene, BootScene };
})();
