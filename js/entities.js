/* ===========================================================
   FORGEMASTER — 实体：特效 / 玩家 / 敌人 / 弹幕 / 掉落
   =========================================================== */
(function () {
  'use strict';
  const { U, Audio } = window.CORE;
  const D = window.DATA;
  const FONT = '"Microsoft YaHei", "PingFang SC", "Noto Sans CJK SC", sans-serif';

  // ------------------------------------------------------------
  // 特效
  // ------------------------------------------------------------
  const FX = {
    setup(scene) {
      scene.sparks = scene.add.particles(0, 0, 'spark', {
        speed: { min: 40, max: 260 }, lifespan: { min: 120, max: 380 },
        scale: { start: 1.1, end: 0 }, quantity: 1, emitting: false,
        blendMode: 'ADD', gravityY: 220,
      }).setDepth(900);
      scene.dust = scene.add.particles(0, 0, 'dust', {
        speed: { min: 10, max: 60 }, lifespan: { min: 180, max: 420 },
        scale: { start: 0.9, end: 0 }, alpha: { start: 0.5, end: 0 },
        quantity: 1, emitting: false,
      }).setDepth(120);
    },
    burst(scene, x, y, n, color, speed) {
      if (!scene.sparks) return;
      scene.sparks.setParticleTint(color);
      scene.sparks.explode(n, x, y);
    },
    dust(scene, x, y, n) {
      if (scene.dust) scene.dust.explode(n, x, y);
    },
    ring(scene, x, y, radius, color, dur) {
      const img = scene.add.image(x, y, 'ring').setBlendMode(Phaser.BlendModes.ADD)
        .setDepth(850).setTint(color).setScale(0.12).setAlpha(0.95);
      scene.tweens.add({
        targets: img, scale: radius / 60, alpha: 0, duration: dur || 320, ease: 'Cubic.easeOut',
        onComplete: () => img.destroy(),
      });
    },
    slash(scene, x, y, angle, range, color, big) {
      const img = scene.add.image(x, y, 'slash').setBlendMode(Phaser.BlendModes.ADD)
        .setDepth(860).setTint(color).setScale((range / 95) * (big ? 1.25 : 1))
        .setRotation(angle).setAlpha(big ? 0.95 : 0.8);
      img.setOrigin(0.235, 0.5);
      scene.tweens.add({
        targets: img, alpha: 0, scaleX: img.scaleX * 1.06, scaleY: img.scaleY * 1.1,
        duration: big ? 190 : 140, ease: 'Cubic.easeOut', onComplete: () => img.destroy(),
      });
    },
    text(scene, x, y, str, color, size, crit) {
      const t = scene.add.text(x, y, str, {
        fontFamily: FONT, fontSize: (size || 16) + 'px', color: color || '#fff',
        stroke: '#0b0710', strokeThickness: 4, fontStyle: 'bold',
      }).setOrigin(0.5).setDepth(950);
      if (crit) t.setScale(1.35);
      scene.tweens.add({
        targets: t, y: y - (crit ? 46 : 32), alpha: 0, scale: crit ? 0.9 : 0.85,
        duration: 620, ease: 'Cubic.easeOut', onComplete: () => t.destroy(),
      });
    },
    flash(scene, color, alpha, dur) {
      const r = scene.add.rectangle(480, 270, 960, 540, color, alpha || 0.25).setDepth(940).setScrollFactor(0);
      scene.tweens.add({ targets: r, alpha: 0, duration: dur || 180, onComplete: () => r.destroy() });
    },
    telegraphCone(scene, x, y, angle, range, arc, dur, color, onDone) {
      const g = scene.add.graphics().setDepth(6);
      g.fillStyle(color || 0xff3b30, 0.12);
      g.slice(x, y, range, angle - arc / 2, angle + arc / 2, false);
      g.fillPath();
      g.lineStyle(2, color || 0xff3b30, 0.65);
      g.beginPath(); g.arc(x, y, range, angle - arc / 2, angle + arc / 2, false); g.strokePath();
      scene.tweens.add({ targets: g, alpha: { from: 0.55, to: 1 }, duration: dur * 1000, ease: 'Linear' });
      scene.time.delayedCall(dur * 1000, () => {
        if (!g.active) return;
        g.destroy();
        if (onDone) onDone();
      });
      return g;
    },
    telegraphCircle(scene, x, y, radius, dur, color, onDone, follow) {
      const g = scene.add.graphics().setDepth(6);
      const draw = (r) => {
        g.clear();
        g.lineStyle(3, color || 0xff3b30, 0.8);
        g.strokeCircle(0, 0, r);
        g.fillStyle(color || 0xff3b30, 0.12);
        g.beginPath(); g.arc(0, 0, r, 0, 7); g.fillPath();
      };
      draw(radius);
      g.setPosition(x, y);
      scene.tweens.add({ targets: g, alpha: { from: 0.4, to: 1 }, duration: Math.max(80, dur * 1000), ease: 'Linear' });
      const timer = scene.time.delayedCall(dur * 1000, () => {
        const px = g.x, py = g.y;
        g.destroy();
        if (onDone) onDone(px, py);
      });
      if (follow) {
        const ev = scene.events.on('update', () => { if (g.active) g.setPosition(follow.x, follow.y); });
        g.on('destroy', () => scene.events.off('update', ev));
      }
      return g;
    },
  };

  // ------------------------------------------------------------
  // 玩家
  // ------------------------------------------------------------
  class Player {
    constructor(scene, x, y, run) {
      this.scene = scene; this.run = run;
      if (!run.weapon) {
        run.weapon = window.CORE.rollItem({ slot: 'weapon', line: 'blade', level: 1, rarity: 0 });
        run.stats = window.CORE.computeStats(run);
        run.hp = run.stats.maxHp;
      }
      this.sprite = scene.physics.add.sprite(x, y, 'hero').setScale(3).setDepth(y);
      this.sprite.body.setCircle(5.2, 2.8, 6.5);
      this.sprite.body.setAllowGravity(false);
      this.shadow = scene.add.image(x, y + 22, 'shadow').setScale(0.55).setDepth(y - 1).setAlpha(0.7);
      this.weaponSprite = scene.add.image(x, y, D.WEAPONS[run.weapon.line].icon).setScale(2.4).setDepth(y + 1);

      this.face = Math.PI / 2;
      this.moving = false;
      this.walkT = 0;
      this.frameFlip = false;
      this.atk = null;
      this.buffer = null;
      this.comboCount = 1; this.comboTimer = 0;
      this.dashT = 0; this.dashCd = 0; this.dashDir = { x: 0, y: 0 };
      this.iframes = 0;
      this.skillCd = 0;
      this.charging = false; this.chargeT = 0;
      this.gcd = 0;
      this.dead = false;
      this.critBuff = 0;
      this.speedBuff = 0;
      this.skillSpin = null;
      this.ghosts = [];
      this.hp = run.hp;
      this.stats = run.stats;
    }

    get x() { return this.sprite.x; }
    get y() { return this.sprite.y; }
    get radius() { return 15; }

    refreshStats() {
      this.stats = this.run.stats;
      this.weaponSprite.setTexture(D.WEAPONS[this.run.weapon.line].icon);
    }

    faceTo(angle) { this.face = angle; }

    aimAngle(aim) {
      if (aim && aim.active) return Math.atan2(aim.y - this.y, aim.x - this.x);
      return this.face;
    }

    update(dt, input) {
      if (this.dead) return;
      const W = DATA.WEAPONS[this.run.weapon.line];
      this.gcd -= dt; this.dashCd -= dt; this.skillCd = Math.max(-0.01, this.skillCd - dt); this.iframes -= dt;
      this.critBuff -= dt; this.speedBuff -= dt;
      if (this.comboTimer > 0) { this.comboTimer -= dt; if (this.comboTimer <= 0) this.comboCount = 1; }

      const mv = input.move;
      const len = Math.hypot(mv.x, mv.y);
      const wantMove = len > 0.1;
      if (wantMove && !this.atk) {
        const a = Math.atan2(mv.y, mv.x);
        this.face = a;
      }
      // 攻击/蓄力时转向比较迟钝
      if (this.atk && input.aim && input.aim.active) this.face = Math.atan2(input.aim.y - this.y, input.aim.x - this.x);

      // 冲刺
      if (input.dashPressed && this.dashCd <= 0 && this.dashT <= 0) {
        const dir = wantMove ? { x: mv.x / len, y: mv.y / len } : { x: Math.cos(this.face), y: Math.sin(this.face) };
        this.startDash(dir);
        input.dashPressed = false;
      }

      if (this.dashT > 0) {
        this.dashT -= dt;
        const sp = 720;
        this.sprite.body.setVelocity(this.dashDir.x * sp, this.dashDir.y * sp);
        if (Math.random() < 0.7) this.spawnGhost();
        if (this.dashT <= 0) this.sprite.body.setVelocity(0, 0);
      } else if (this.atk) {
        this.sprite.body.setVelocity(mv.x * this.moveSpeed() * 0.28, mv.y * this.moveSpeed() * 0.28);
      } else if (this.charging) {
        this.sprite.body.setVelocity(mv.x * this.moveSpeed() * 0.4, mv.y * this.moveSpeed() * 0.4);
      } else {
        this.sprite.body.setVelocity(mv.x * this.moveSpeed(), mv.y * this.moveSpeed());
      }

      // 蓄力
      if (input.heavyHeld && this.canAct() && !this.charging && this.dashT <= 0) {
        this.charging = true; this.chargeT = 0;
      }
      if (this.charging) {
        this.chargeT += dt;
        if (this.chargeT > 1.1) this.chargeT = 1.1;
        if (!input.heavyHeld) {
          this.charging = false;
          this.startHeavy(this.chargeT);
        }
        if (input.dashPressed) { this.charging = false; }
      }

      if (input.attackPressed) {
        if (this.dashT <= 0 && !this.charging) this.queueAttack('light');
        input.attackPressed = false;
      }
      if (input.skillPressed) {
        if (this.skillCd <= 0 && this.dashT <= 0 && !this.dead) this.castSkill();
        input.skillPressed = false;
      }

      this.tickAttack(dt, input);

      // 动画
      const speedNow = Math.hypot(this.sprite.body.velocity.x, this.sprite.body.velocity.y);
      this.moving = speedNow > 40;
      if (this.moving) {
        this.walkT += dt * (8 + speedNow / 60);
        const f = Math.sin(this.walkT) > 0;
        if (f !== this.frameFlip) {
          this.frameFlip = f;
          this.sprite.setTexture(f ? 'hero_walk' : 'hero');
        }
      } else this.sprite.setTexture('hero');
      this.sprite.setFlipX(Math.cos(this.face) < -0.15);
      this.sprite.setScale(3, 3 + Math.sin(this.walkT) * 0.04);
      this.sprite.setDepth(this.y);
      this.shadow.setPosition(this.x, this.y + 22).setDepth(this.y - 1);

      // 武器定位
      const w = this.charging ? 1.35 : 1;
      const hx = this.x + Math.cos(this.face + 0.55) * 20 * w + (this.sprite.flipX ? -2 : 2);
      const hy = this.y + Math.sin(this.face + 0.55) * 14 * w + 4;
      this.weaponSprite.setPosition(hx, hy).setDepth(this.y + 2);
      this.weaponSprite.setRotation(this.face + (this.atk ? Math.sin(Math.min(1, this.atk.t / this.atk.dur) * Math.PI) * 0.9 * (this.sprite.flipX ? -1 : 1) : 0.25));
      this.weaponSprite.setScale(W.kind === 'ranged' ? 2.2 : 2.4);
      this.weaponSprite.setAlpha(this.dashT > 0 ? 0.4 : 1);
      if (this.charging) {
        const p = this.chargeT / 1.1;
        if (!this.chargeGlow) this.chargeGlow = this.scene.add.image(0, 0, 'glow').setBlendMode(Phaser.BlendModes.ADD).setDepth(this.y + 3);
        this.chargeGlow.setVisible(true).setPosition(this.x, this.y).setTint(W.color)
          .setScale(0.25 + p * 0.35).setAlpha(0.25 + p * 0.5);
      } else if (this.chargeGlow) this.chargeGlow.setVisible(false);

      // 低血量
      if (this.hp / this.stats.maxHp < 0.3) {
        this.sprite.setTint(0xff8080);
      } else this.sprite.clearTint();
    }

    moveSpeed() {
      let s = 215 * (1 + this.stats.move);
      if (this.speedBuff > 0) s *= 1.15;
      return s;
    }

    canAct() { return !this.atk && this.dashT <= 0 && !this.dead; }

    queueAttack(kind) {
      if (!this.canAct()) { this.buffer = kind; return; }
      if (this.charging) { this.charging = false; if (this.chargeGlow) this.chargeGlow.setVisible(false); }
      this.startLight();
    }

    startLight() {
      const W = D.WEAPONS[this.run.weapon.line];
      if (this.moving && W.kind === 'melee') this.sprite.body.velocity.x += Math.cos(this.face) * 90, this.sprite.body.velocity.y += Math.sin(this.face) * 90;
      const comboIdx = this.comboCount;
      const finisher = comboIdx % W.combo === 0;
      const dur = W.atkTime * (finisher ? 1.25 : 1) / (1 + this.stats.aspd);
      this.atk = {
        kind: 'light', t: 0, dur, hitAt: dur * 0.32, hitDone: false,
        combo: comboIdx, finisher, w: W,
      };
      this.comboCount = comboIdx + 1;
      this.comboTimer = 0.7;
      this.scene.sfx('slash');
    }

    startHeavy(charge) {
      const W = D.WEAPONS[this.run.weapon.line];
      const p = Math.min(1, charge / 1.1);
      const dur = 0.52;
      this.atk = {
        kind: 'heavy', t: 0, dur, hitAt: 0.22, hitDone: false,
        w: W, charge: p, mult: 1.5 + p * 1.3, finisher: true, combo: 0,
      };
      this.scene.sfx('slash2');
    }

    tickAttack(dt, input) {
      if (!this.atk) {
        if (this.buffer && this.canAct()) {
          const b = this.buffer; this.buffer = null;
          if (b === 'light') this.startLight();
        }
        return;
      }
      const a = this.atk;
      a.t += dt;
      if (a.t >= a.hitAt && !a.hitDone) { a.hitDone = true; this.doHit(a); }
      if (a.t >= a.dur) {
        this.atk = null;
        if (this.buffer) {
          const b = this.buffer; this.buffer = null;
          if (b === 'light') this.startLight();
        }
      }
    }

    doHit(a) {
      const W = a.w;
      const scene = this.scene;
      const aim = this.scene.inputState.aim;
      const angle = aim && aim.active ? Math.atan2(aim.y - this.y, aim.x - this.x) : this.face;
      this.face = angle;
      const mult = a.kind === 'heavy' ? a.mult : (a.finisher ? 1.45 : 1.0);
      const critBonus = this.critBuff > 0 ? 0.35 : 0;
      if (W.kind === 'ranged') {
        const n = a.kind === 'heavy' ? 3 : 1;
        for (let i = 0; i < n; i++) {
          const spread = a.kind === 'heavy' ? (i - 1) * 0.16 : 0;
          scene.fireProjectile(this.x, this.y, angle + spread, {
            dmg: this.rollDamage(mult * 0.9, critBonus), owner: 'player',
            speed: W.projSpeed, color: W.color, pierce: W.pierce || 0, size: 1,
            elem: this.stats.sockets,
          });
        }
        FX.slash(scene, this.x, this.y, angle, 40, W.color);
        Audio.sfx('slash');
      } else {
        const range = W.range * (a.kind === 'heavy' ? 1.22 : 1) * (a.finisher ? 1.06 : 1);
        FX.slash(scene, this.x, this.y, angle, range, W.color, a.kind === 'heavy' || a.finisher);
        scene.shake(a.kind === 'heavy' ? 4 : 2);
        const targets = scene.enemiesInArc(this.x, this.y, range, W.arc, angle);
        let any = false;
        targets.forEach(e => {
          const dmg = this.rollDamage(mult, critBonus);
          const isParry = e.isDangerous();
          e.hurt(dmg, {
            crit: dmg.crit, angle, knock: W.knock * (a.kind === 'heavy' ? 2 : 1),
            element: this.stats.sockets, parry: isParry, player: this,
          });
          any = true;
          if (isParry) scene.doParry(e, dmg);
        });
        if (any) {
          const px = this.x + Math.cos(angle) * range * 0.55;
          const py = this.y + Math.sin(angle) * range * 0.55;
          FX.burst(scene, px, py, 6, W.color, 180);
        }
        if (a.kind === 'heavy') {
          const sx = this.x + Math.cos(angle) * 46, sy = this.y + Math.sin(angle) * 46;
          FX.ring(scene, sx, sy, 70, W.color, 260);
          scene.shake(6);
        }
      }
      // 进化：剑风
      if (this.stats.wave && W.kind === 'melee') {
        scene.fireProjectile(this.x, this.y, angle, {
          dmg: this.rollDamage(0.55, critBonus), owner: 'player',
          speed: 560, color: W.color, pierce: 1, size: 0.9, elem: this.stats.sockets,
        });
      }
      // 进化：雷霆
      if (this.stats.thunder && Math.random() < this.stats.thunder) {
        const t = scene.nearestEnemy(this.x, this.y, 220, angle, 2.2);
        if (t) scene.thunderStrike(t, this.rollDamage(0.8, 0));
      }
      // 进化：烈焰
      if (this.stats.fire && W.kind === 'melee') {
        scene.enemiesInArc(this.x, this.y, W.range, W.arc, angle).forEach(e => e.addElement('fire', 20));
      }
    }

    rollDamage(mult, critBonus) {
      let dmg = this.stats.atk * mult;
      if (this.stats.fury) {
        const missing = 1 - this.hp / this.stats.maxHp;
        dmg *= 1 + missing * 0.4;
      }
      const critChance = Math.min(0.95, this.stats.crit + (critBonus || 0));
      const crit = Math.random() < critChance;
      if (crit) dmg *= this.stats.critdmg;
      dmg *= 1 + this.stats.elem * 0;
      return { dmg, crit };
    }

    startDash(dir) {
      this.atk = null;
      this.buffer = null;
      this.charging = false;
      if (this.chargeGlow) this.chargeGlow.setVisible(false);
      this.dashDir = dir;
      this.dashT = 0.16;
      this.iframes = 0.24;
      this.dashCd = Math.max(0.5, 1.15 - this.stats.dashcd);
      this.scene.sfx('dash');
      FX.dust(this.scene, this.x, this.y + 18, 5);
      this.scene.checkPerfectDodge(this);
    }

    spawnGhost() {
      const g = this.scene.add.image(this.x, this.y, 'hero').setScale(3).setDepth(this.y - 1)
        .setAlpha(0.35).setTint(0x6fd6ff).setFlipX(this.sprite.flipX);
      this.scene.tweens.add({ targets: g, alpha: 0, duration: 220, onComplete: () => g.destroy() });
    }

    castSkill() {
      const W = D.WEAPONS[this.run.weapon.line];
      this.skillCd = Math.max(0, W.skill.cd * (1 - this.stats.cdr));
      this.scene.castSkill(W, this);
      this.scene.ui.skillFlash(W.skill.name);
    }

    takeDamage(amount, src) {
      if (this.dead || this.iframes > 0 || this.dashT > 0) return false;
      const dmg = Math.max(1, Math.round(amount * (1 - this.stats.dr) * (1 - Math.min(0.6, this.stats.armor / (this.stats.armor + 70)))));
      this.hp -= dmg;
      this.iframes = 0.55;
      this.run.hp = Math.max(0, this.hp);
      this.run.dmgTaken += dmg;
      this.scene.shake(7);
      this.scene.hitstop(70);
      FX.text(this.scene, this.x, this.y - 30, '-' + dmg, '#ff6b6b', 20, false);
      FX.burst(this.scene, this.x, this.y, 10, 0xff5a4e, 240);
      this.sprite.setTint(0xffffff);
      this.scene.time.delayedCall(80, () => { if (!this.dead) this.sprite.clearTint(); });
      Audio.sfx('hurt');
      if (this.stats.thorn && src && src.hurt) {
        src.hurt({ dmg: dmg * this.stats.thorn, crit: false }, { angle: Math.random() * 7, knock: 0, element: [], player: this });
      }
      if (this.hp <= 0) { this.die(); }
      return true;
    }

    heal(n) {
      this.hp = Math.min(this.stats.maxHp, this.hp + n);
      this.run.hp = this.hp;
    }

    die() {
      this.dead = true;
      this.sprite.body.setVelocity(0, 0);
      this.scene.tweens.add({ targets: [this.sprite, this.weaponSprite], alpha: 0, angle: 90, duration: 600 });
      this.scene.playerDied();
    }
  }

  // ------------------------------------------------------------
  // 敌人
  // ------------------------------------------------------------
  class Enemy {
    constructor(scene, def, x, y, opts) {
      opts = opts || {};
      this.scene = scene;
      this.def = def;
      this.isBoss = !!opts.boss;
      this.name = opts.name || def.name;
      this.scale = opts.scale || def.scale || 3;
      this.sprite = scene.physics.add.sprite(x, y, def.sprite).setScale(this.scale).setDepth(y);
      this.sprite.body.setCircle(def.radius / this.scale, (this.sprite.width - def.radius / this.scale * 2) / 2, (this.sprite.height - def.radius / this.scale * 2) / 2);
      this.sprite.body.setAllowGravity(false);
      this.sprite.setFlipX(false);
      this.shadow = scene.add.image(x, y + 18 * (this.scale / 3), 'shadow')
        .setScale(this.scale / 6).setDepth(y - 1).setAlpha(0.6);

      const hpMul = opts.hpMul || 1;
      this.maxHp = Math.round((opts.hp || def.hp) * hpMul);
      this.hp = this.maxHp;
      this.dmg = (opts.dmg || def.dmg) * (opts.dmgMul || 1);
      this.speed = def.speed * (opts.speedMul || 1);
      this.radius = def.radius;
      this.armor = def.armor || 0;
      this.ai = opts.ai || def.ai;
      this.windupDur = def.windup || 0.6;
      this.recoverDur = def.recover || 0.5;
      this.range = def.range || 60;
      this.gold = Math.round((def.gold || 6) * (opts.goldMul || 1));
      this.tintBase = opts.tint || 0xffffff;
      this.sprite.setTint(this.tintBase);
      this.state = 'spawn';
      this.t = 0;
      this.staggerT = 0;
      this.dead = false;
      this.elements = {};
      this.elemDecay = 0;
      this.slowT = 0; this.dotT = 0; this.dotDmg = 0;
      this.attackCd = U.rand(0.2, 0.8);
      this.telegraph = null;
      this.spawnT = 0.45;
      this.sprite.setAlpha(0);
      this.tweens = [];
      this.patternT = 2.2;
      this.patternIdx = 0;
      this.phase = 0;
      this.crownImg = null;
      if (def.crown) {
        this.crownImg = scene.add.image(x, y - 34, 'crown').setScale(2.4).setDepth(y + 40);
      }
      if (this.isBoss) {
        this.aura = scene.add.image(x, y, 'glow').setBlendMode(Phaser.BlendModes.ADD)
          .setTint(def.aura || 0xff7a3c).setScale(1.4).setAlpha(0.25).setDepth(y - 2);
      }
      scene.tweens.add({ targets: this.sprite, alpha: 1, duration: 220 });
    }

    get x() { return this.sprite.x; }
    get y() { return this.sprite.y; }

    isDangerous() {
      return this.state === 'windup' && this.t > this.windupDur - 0.24 && this.t < this.windupDur + 0.02;
    }

    tick(dt) {
      if (this.dead) return;
      this.t += dt;
      this.attackCd -= dt;
      this.patternT -= dt;
      this.slowT -= dt;
      this.elemDecay += dt;
      if (this.elemDecay > 0.5) {
        this.elemDecay = 0;
        Object.keys(this.elements).forEach(k => {
          this.elements[k] = Math.max(0, this.elements[k] - 8);
          if (this.elements[k] <= 0) delete this.elements[k];
        });
      }
      if (this.dotT > 0) {
        this.dotT -= dt;
        this.dotAcc = (this.dotAcc || 0) + dt;
        if (this.dotAcc > 0.5) { this.dotAcc = 0; this.hurt({ dmg: this.dotDmg * 0.5, crit: false, dot: true }, { element: [], noKnock: true }); }
      }

      if (this.state === 'spawn') {
        this.spawnT -= dt;
        this.sprite.setAlpha(1 - Math.max(0, this.spawnT / 0.45));
        if (this.spawnT <= 0) { this.state = 'chase'; this.sprite.setAlpha(1); }
        return;
      }

      if (this.state === 'stagger') {
        this.staggerT -= dt;
        this.sprite.body.setVelocity(0, 0);
        this.sprite.setAngle(Math.sin(this.staggerT * 40) * 6);
        if (this.staggerT <= 0) { this.state = 'chase'; this.sprite.setAngle(0); }
        this.syncShadow();
        return;
      }

      if (this.state === 'windup') {
        if (this.isBoss) this.bossWindupTick(dt);
        const p = this.t / this.windupDur;
        if (this.telegraph && this.telegraph.setScale) this.telegraph.setScale(1 + Math.sin(p * Math.PI) * 0.01);
        if (this.t >= this.windupDur - 0.24) {
          this.flashFill(this.isBoss ? 0xffd0d0 : 0xff5a4e);
        }
        if (!this.patternBusy && this.t >= this.windupDur) {
          this.state = 'strike';
          this.t = 0;
          this.doStrike();
        }
        this.sprite.body.setVelocity(0, 0);
        this.syncShadow();
        return;
      }

      if (this.state === 'strike') {
        if (this.ai === 'lunge' && !this.lungeHit) {
          const pp = this.scene.player;
          if (!pp.dead && U.dist(this.sprite, pp.sprite) < this.radius + pp.radius + 8) {
            pp.takeDamage(this.dmg, this);
            this.lungeHit = true;
          }
        }
        if (this.t > (this.strikeDur || 0.12)) { this.state = 'recover'; this.t = 0; this.restoreTint(); }
        this.syncShadow();
        return;
      }

      if (this.state === 'recover') {
        if (this.t > this.recoverDur) { this.state = 'chase'; this.t = 0; this.attackCd = U.rand(0.4, 1.1); }
        this.sprite.body.setVelocity(0, 0);
        this.syncShadow();
        return;
      }

      // chase
      const p = this.scene.player;
      const d = Math.hypot(p.x - this.x, p.y - this.y);
      const ang = Math.atan2(p.y - this.y, p.x - this.x);
      const speed = this.speed * (this.slowT > 0 ? 0.55 : 1);
      this.sprite.setFlipX(Math.cos(ang) < -0.1);
      if (this.isBoss) {
        if (this.patternT <= 0 && !this.scene.roomCleared) { this.patternT = U.rand(2.2, 3.4); this.scene.castPattern(); }
        // 缓慢逼近
        if (d > 150) this.sprite.body.setVelocity(Math.cos(ang) * speed * 0.6, Math.sin(ang) * speed * 0.6);
        else this.sprite.body.setVelocity(0, 0);
        this.syncShadow();
        return;
      }
      if (this.ai === 'ranged') {
        const want = 230;
        if (d > want + 40) this.sprite.body.setVelocity(Math.cos(ang) * speed, Math.sin(ang) * speed);
        else if (d < want - 60) this.sprite.body.setVelocity(-Math.cos(ang) * speed, -Math.sin(ang) * speed);
        else this.sprite.body.setVelocity(Math.cos(ang + 1.5) * speed * 0.6, Math.sin(ang + 1.5) * speed * 0.6);
        if (this.attackCd <= 0 && d < 330) this.beginWindup(ang);
      } else {
        if (d > this.range * 0.78) {
          const sep = this.separation();
          this.sprite.body.setVelocity(Math.cos(ang) * speed + sep.x, Math.sin(ang) * speed + sep.y);
        } else {
          this.sprite.body.setVelocity(0, 0);
          if (this.attackCd <= 0) this.beginWindup(ang);
        }
      }
      this.syncShadow();
    }

    separation() {
      let sx = 0, sy = 0;
      for (const e of this.scene.enemies) {
        if (e === this || e.dead) continue;
        const dx = this.x - e.x, dy = this.y - e.y;
        const d = Math.hypot(dx, dy);
        if (d < 34 && d > 0.1) { sx += (dx / d) * 40; sy += (dy / d) * 40; }
      }
      return { x: sx, y: sy };
    }

    beginWindup(ang) {
      this.state = 'windup'; this.t = 0;
      this.sprite.body.setVelocity(0, 0);
      this.faceAng = ang;
      const p = this.scene.player;
      if (this.ai === 'ranged') {
        this.arc = null;
        this.lineAng = Math.atan2(p.y - this.y, p.x - this.x);
      } else if (this.ai === 'brute') {
        this.arc = { range: this.range, half: Math.PI };
        FX.telegraphCircle(this.scene, this.x, this.y, this.range, this.windupDur, 0xff5a3c);
      } else {
        this.arc = { range: this.range, half: 0.9 };
        FX.telegraphCone(this.scene, this.x, this.y, ang, this.range, 1.8, this.windupDur, 0xff3b30);
      }
    }

    doStrike() {
      const scene = this.scene;
      const p = scene.player;
      this.strikeDur = 0.1;
      if (this.ai === 'ranged') {
        scene.fireProjectile(this.x, this.y - 8, this.lineAng, {
          dmg: this.dmg, owner: 'enemy', speed: 260, color: 0xb07de0, size: 1.1, life: 3,
        });
        Audio.sfx('warn');
      } else if (this.ai === 'brute') {
        FX.ring(scene, this.x, this.y, this.range + 20, 0xff7a3c, 300);
        scene.shake(6);
        if (U.dist(p, this) < this.range + p.radius) p.takeDamage(this.dmg, this);
      } else if (this.ai === 'lunge') {
        const a = Math.atan2(p.y - this.y, p.x - this.x);
        this.sprite.body.setVelocity(Math.cos(a) * 620, Math.sin(a) * 620);
        this.strikeDur = 0.24;
        this.lungeAng = a;
        this.lungeHit = false;
        FX.slash(scene, this.x, this.y, a, 50, 0xff9a9a);
      } else {
        const a = Math.atan2(p.y - this.y, p.x - this.x);
        const d = U.dist(p, this);
        if (d < this.range + p.radius && Math.abs(U.angDiff(a, this.faceAng)) < 1.0) {
          p.takeDamage(this.dmg, this);
        }
        FX.slash(scene, this.x, this.y, this.faceAng, this.range * 1.1, 0xffb0b0);
        Audio.sfx('slash');
      }
      if (this.ai === 'lunge') {
        this.scene.time.delayedCall(240, () => { if (!this.dead && this.state === 'strike') this.sprite.body.setVelocity(0, 0); });
      }
    }

    flashFill(color) {
      if (!this.sprite || !this.sprite.active) return;
      this.sprite.setTintMode(Phaser.TintModes.FILL);
      this.sprite.setTint(color);
    }

    restoreTint() {
      if (!this.sprite || !this.sprite.active) return;
      this.sprite.setTintMode(Phaser.TintModes.MULTIPLY);
      this.sprite.clearTint();
      this.sprite.setTint(this.tintBase);
    }

    syncShadow() {
      const AR = { l: 62, r: 898, t: 118, b: 482 };
      this.sprite.x = U.clamp(this.sprite.x, AR.l, AR.r);
      this.sprite.y = U.clamp(this.sprite.y, AR.t, AR.b);
      this.shadow.setPosition(this.x, this.y + 18 * (this.scale / 3)).setDepth(this.y - 1);
      this.sprite.setDepth(this.y);
      if (this.crownImg) this.crownImg.setPosition(this.x, this.y - this.sprite.displayHeight * 0.5 + 4).setDepth(this.y + 40);
      if (this.aura) this.aura.setPosition(this.x, this.y).setDepth(this.y - 2);
    }

    addElement(elem, amount) {
      if (!elem || !this.elements) return;
      this.elements[elem] = (this.elements[elem] || 0) + amount;
      if (this.elements[elem] >= 45) {
        const others = Object.keys(this.elements).filter(k => k !== elem && this.elements[k] >= 45);
        if (others.length) {
          this.scene.elementReaction(this, elem, others[0]);
          this.elements = {};
          return;
        }
      }
      const info = D.ELEM_INFO[elem];
      if (info) {
        if (info.dot) { this.dotDmg = Math.max(this.dotDmg, info.dot * (1 + this.scene.zoneIdx * 0.15)); this.dotT = info.dur; }
        if (info.slow) this.slowT = info.dur;
        if (this.elements[elem] >= 100) {
          this.elements[elem] = 0;
          this.scene.elementBurst(this, elem);
        }
      }
    }

    hurt(dmgObj, opts) {
      if (this.dead) return 0;
      opts = opts || {};
      let dmg = typeof dmgObj === 'number' ? dmgObj : dmgObj.dmg;
      const crit = typeof dmgObj === 'object' ? dmgObj.crit : opts.crit;
      dmg *= (1 - this.armor);
      dmg = Math.max(1, Math.round(dmg));
      this.hp -= dmg;
      this.scene.run.dmgDealt += dmg;
      const col = opts.parry ? '#ffe9a8' : crit ? '#ffd447' : '#ffffff';
      FX.text(this.scene, this.x + U.rand(-8, 8), this.y - this.sprite.displayHeight * 0.45, (crit ? '' : '') + dmg, col, crit ? 24 : 16, crit);
      if (crit) FX.burst(this.scene, this.x, this.y - 10, 10, 0xffd447, 260);
      FX.burst(this.scene, this.x, this.y - 8, 4, opts.parry ? 0xffe9a8 : 0xff8080, 160);
      this.scene.hitstop(crit ? 60 : 38);
      this.scene.shake(crit ? 5 : 2.4);
      if (!opts.noKnock) {
        const a = opts.angle == null ? Math.atan2(this.y - this.scene.player.y, this.x - this.scene.player.x) : opts.angle;
        const k = (opts.knock || 100) * (this.isBoss ? 0.25 : 1);
        this.sprite.body.velocity.x += Math.cos(a) * k;
        this.sprite.body.velocity.y += Math.sin(a) * k;
      }
      this.flashFill(0xffffff);
      this.scene.time.delayedCall(70, () => { if (!this.dead) this.restoreTint(); });
      Audio.sfx(crit ? 'crit' : 'hit');
      if (opts.element && opts.element.length) {
        opts.element.forEach(e => {
          if (typeof e === 'string' && D.ELEM_INFO[e]) this.addElement(e, 22);
        });
      }
      if (opts.player) opts.player.heal(dmg * opts.player.stats.lifesteal);
      if (this.hp <= 0) this.die(opts);
      else if (opts.parry) {
        this.state = 'stagger'; this.staggerT = 1.7; this.t = 0;
      }
      return dmg;
    }

    die(opts) {
      if (this.dead) return;
      this.dead = true;
      this.scene.run.kills++;
      FX.burst(this.scene, this.x, this.y, this.isBoss ? 60 : 16, this.isBoss ? 0xffb347 : 0xff8a6a, 300);
      FX.ring(this.scene, this.x, this.y, this.isBoss ? 160 : 40, 0xffd0a0, 400);
      Audio.sfx(this.isBoss ? 'boss' : 'kill');
      this.scene.tweens.add({
        targets: [this.sprite, this.shadow], alpha: 0, scaleX: this.sprite.scaleX * 1.15,
        duration: 260, onComplete: () => { this.sprite.destroy(); this.shadow.destroy(); },
      });
      if (this.crownImg) this.crownImg.destroy();
      if (this.aura) this.aura.destroy();
      this.scene.onEnemyDeath(this);
    }

    bossWindupTick() {}
    castPattern() { }
  }

  // ------------------------------------------------------------
  // 投射物
  // ------------------------------------------------------------
  class Projectile {
    constructor(scene, x, y, angle, cfg) {
      this.scene = scene;
      this.owner = cfg.owner;
      this.dmgObj = (cfg.dmg && typeof cfg.dmg === 'object') ? cfg.dmg : { dmg: cfg.dmg, crit: !!cfg.crit };
      this.pierce = cfg.pierce || 0;
      this.hitList = new Set();
      this.life = cfg.life || 2.2;
      this.elem = cfg.elem || [];
      this.isBoss = !!cfg.boss;
      this.size = cfg.size || 1;
      const color = cfg.color == null ? 0xffffff : cfg.color;
      this.sprite = scene.add.image(x, y, cfg.texture || 'spark')
        .setTint(color).setBlendMode(Phaser.BlendModes.ADD).setScale(2.6 * this.size).setDepth(700);
      this.glow = scene.add.image(x, y, 'glow').setTint(color).setBlendMode(Phaser.BlendModes.ADD)
        .setScale(0.16 * this.size).setAlpha(0.6).setDepth(699);
      this.vx = Math.cos(angle) * cfg.speed;
      this.vy = Math.sin(angle) * cfg.speed;
      this.dead = false;
    }
    tick(dt) {
      if (this.dead) return;
      this.sprite.x += this.vx * dt; this.sprite.y += this.vy * dt;
      this.glow.setPosition(this.sprite.x, this.sprite.y);
      this.life -= dt;
      if (this.life <= 0) return this.kill();
      const s = this.scene;
      if (this.sprite.x < 30 || this.sprite.x > 930 || this.sprite.y < 80 || this.sprite.y > 520) return this.kill();
      if (this.owner === 'player') {
        for (const e of s.enemies) {
          if (e.dead || this.hitList.has(e)) continue;
          if (U.dist(this.sprite, e.sprite) < e.radius + 12) {
            e.hurt(this.dmgObj, {
              angle: Math.atan2(this.vy, this.vx), knock: 80, element: this.elem,
              player: s.player, projectile: true,
            });
            this.hitList.add(e);
            FX.burst(s, this.sprite.x, this.sprite.y, 5, 0xffe0a0, 200);
            if (this.pierce > 0) this.pierce--; else return this.kill();
          }
        }
      } else {
        const p = s.player;
        if (!p.dead && U.dist(this.sprite, p.sprite) < p.radius + 10) {
          p.takeDamage(this.dmgObj.dmg, null);
          FX.burst(s, this.sprite.x, this.sprite.y, 6, 0xff6060, 200);
          return this.kill();
        }
      }
    }
    kill() {
      if (this.dead) return;
      this.dead = true;
      this.sprite.destroy(); this.glow.destroy();
    }
  }

  // ------------------------------------------------------------
  // 掉落物
  // ------------------------------------------------------------
  class Loot {
    constructor(scene, x, y, item) {
      this.scene = scene; this.item = item;
      this.sprite = scene.add.image(x, y, item.slot === 'weapon' ? D.WEAPONS[item.line].icon : ('slot_' + item.slot))
        .setScale(3).setDepth(y);
      const rc = Phaser.Display.Color.HexStringToColor(D.RARITY[item.rarity].color).color;
      this.beam = scene.add.image(x, y + 30, 'beam').setTint(rc).setBlendMode(Phaser.BlendModes.ADD)
        .setOrigin(0.5, 1).setScale(1.4, 1).setDepth(y - 1).setAlpha(0.55);
      this.glow = scene.add.image(x, y, 'glow').setTint(rc).setBlendMode(Phaser.BlendModes.ADD)
        .setScale(0.28).setAlpha(0.45).setDepth(y - 1);
      this.x = x; this.y = y; this.dead = false; this.t = 0;
      scene.tweens.add({ targets: this.sprite, y: y - 6, duration: 700, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    }
    update(dt) {
      this.t += dt;
      this.glow.setAlpha(0.35 + Math.sin(this.t * 3) * 0.15);
      this.beam.setAlpha(0.4 + Math.sin(this.t * 2) * 0.12);
    }
    destroy() {
      this.dead = true;
      this.sprite.destroy(); this.beam.destroy(); this.glow.destroy();
    }
  }

  window.ENT = { FX, Player, Enemy, Projectile, Loot, FONT };
})();
