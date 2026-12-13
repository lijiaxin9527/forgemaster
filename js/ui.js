/* ===========================================================
   FORGEMASTER — DOM 界面层
   =========================================================== */
(function () {
  'use strict';
  const { U, Save, computeStats, itemStats, itemScore, itemFullName, Audio } = window.CORE;
  const D = window.DATA;

  const overlay = document.getElementById('overlay');
  const hudEl = document.getElementById('hud');
  const iconCache = {};

  function iconURL(key) {
    if (iconCache[key]) return iconCache[key];
    let canvas = null;
    if (window.ART.ICONS[key]) canvas = ART.drawASCII(ART.ICONS[key]);
    else if (window.game && game.textures && game.textures.exists(key)) {
      const src = game.textures.get(key).getSourceImage();
      if (src && src.toDataURL) canvas = src;
    }
    let url = '';
    if (canvas && canvas.toDataURL) url = canvas.toDataURL();
    iconCache[key] = url;
    return url;
  }

  function iconFor(item) {
    if (!item) return '';
    return iconURL(item.slot === 'weapon' ? D.WEAPONS[item.line].icon : 'slot_' + item.slot);
  }

  function slotIcon(slot) {
    return iconURL(slot === 'weapon' ? 'w_blade' : 'slot_' + slot);
  }

  function h(html) {
    const d = document.createElement('div');
    d.innerHTML = html.trim();
    return d.firstElementChild;
  }

  function pct(v) { return (v * 100).toFixed(Math.abs(v * 100 % 1) > 0.05 ? 1 : 0) + '%'; }
  function num(v) { return typeof v === 'number' ? (v >= 100 ? Math.round(v) : Math.round(v * 10) / 10) : v; }

  function itemRows(item) {
    const rows = [];
    if (!item) return rows;
    if (item.slot === 'weapon') rows.push(['攻击', num(item.stats.atkFlat)]);
    else {
      if (item.stats.hpFlat) rows.push(['生命', Math.round(item.stats.hpFlat)]);
      if (item.stats.armorFlat) rows.push(['护甲', Math.round(item.stats.armorFlat)]);
      if (item.stats.move) rows.push(['移速', pct(item.stats.move)]);
    }
    (item.affixes || []).forEach(a => rows.push([a.name, a.pct ? pct(a.v) : num(a.v), true]));
    return rows;
  }

  function socketDots(item) {
    if (!item) return '';
    return (item.sockets || []).map(s => {
      if (!s) return '<span class="gem-slot empty"></span>';
      const r = D.RUNES[s];
      return '<span class="gem-slot" style="background:' + (r ? r.color : '#888') + '"></span>';
    }).join('');
  }

  const UI = {
    scene: null, run: null, player: null,
    cache: {}, lootKey: '', selWeapon: 'blade', selectedGear: null, forgeCtx: null,
    rewardCb: null,

    // ---------------- 通用 ----------------
    attachScene(scene) {
      this.scene = scene;
      this.run = scene.run;
      this.player = scene.player;
      this.cache = {};
      overlay.classList.remove('show');
      overlay.innerHTML = '';
      hudEl.classList.remove('hidden');
      document.getElementById('hints').style.opacity = 1;
      setTimeout(() => { const e = document.getElementById('hints'); if (e) e.style.opacity = 0; }, 14000);
      if (this.touchMode) this.showTouch(true);
    },

    closeOverlay() {
      overlay.classList.remove('show');
      overlay.innerHTML = '';
    },

    toast(msg, color) {
      const box = document.getElementById('toasts');
      const t = document.createElement('div');
      t.className = 'toast';
      t.style.color = color || '#e9e2d4';
      t.style.borderColor = color || '#57466e';
      t.innerHTML = msg;
      box.appendChild(t);
      while (box.children.length > 4) box.removeChild(box.firstChild);
      setTimeout(() => { t.style.transition = 'opacity .4s'; t.style.opacity = 0; setTimeout(() => t.remove(), 420); }, 2300);
    },

    hud(run, player) {
      if (!run) return;
      const stats = run.stats;
      const hpPct = Math.max(0, Math.min(1, run.hp / stats.maxHp));
      const c = this.cache;
      if (c.hp !== hpPct) {
        c.hp = hpPct;
        document.getElementById('hpFill').style.transform = 'scaleX(' + hpPct + ')';
        document.getElementById('hpFill').classList.toggle('low', hpPct < 0.3);
        document.getElementById('hpText').textContent = Math.ceil(run.hp) + ' / ' + Math.round(stats.maxHp);
      }
      if (c.gold !== run.gold) { c.gold = run.gold; document.getElementById('goldText').textContent = run.gold; }
      if (c.embers !== run.embers) { c.embers = run.embers; document.getElementById('emberText').textContent = run.embers; }
      const info = D.ZONES[run.zone].name + (run.room >= 3 ? ' · <b>首领</b>' : ' · 第 ' + (run.room + 1) + ' 间');
      const infoHTML = info + '<span class="diff-tag">' + run.diffName + '</span>';
      if (c.info !== infoHTML) { c.info = infoHTML; document.getElementById('runInfo').innerHTML = infoHTML; }

      const w = run.weapon;
      const wKey = w ? w.id + '_' + w.enh + '_' + (w.sockets || []).join('') + '_' + Math.round(w.stats.atkFlat * 10) : 'none';
      if (c.weapon !== wKey) {
        c.weapon = wKey;
        document.getElementById('weaponCard').innerHTML = w ? `
          <img class="wc-icon" src="${iconFor(w)}" alt="">
          <div>
            <div class="wc-name">${w.name} +${w.enh}</div>
            <div class="wc-sub"><span>攻击 ${num(w.stats.atkFlat)}</span><span>${socketDots(w)}</span></div>
          </div>` : '<div class="wc-name">赤手空拳</div>';
      }

      const W = D.WEAPONS[w ? w.line : 'blade'];
      if (!player) return;
      const dashMax = Math.max(0.5, 1.15 - stats.dashcd);
      const dashPct = U.clamp(player.dashCd / dashMax, 0, 1);
      const skillMax = W.skill.cd * (1 - stats.cdr);
      const skillPct = U.clamp(player.skillCd / skillMax, 0, 1);
      if (c.dash !== dashPct.toFixed(2)) {
        c.dash = dashPct.toFixed(2);
        document.querySelector('#cdDash .cd-ring').style.transform = 'scaleY(' + dashPct + ')';
        document.getElementById('cdDash').classList.toggle('ready', dashPct <= 0.01);
      }
      if (c.skill !== skillPct.toFixed(2) + W.skill.name) {
        c.skill = skillPct.toFixed(2) + W.skill.name;
        document.querySelector('#cdSkill .cd-ring').style.transform = 'scaleY(' + skillPct + ')';
        document.getElementById('skillName').textContent = W.skill.name;
        document.getElementById('cdSkill').classList.toggle('ready', skillPct <= 0.01);
      }
      const low = hpPct < 0.3 && !player.dead;
      if (c.low !== low) { c.low = low; document.getElementById('lowhp').classList.toggle('on', low); }
      const combo = player.comboCount || 1;
      if (c.combo !== combo) {
        c.combo = combo;
        const tag = document.getElementById('comboTag');
        if (combo >= 2) {
          tag.classList.remove('hidden');
          document.getElementById('comboNum').textContent = combo;
          tag.style.animation = 'none'; tag.offsetHeight; tag.style.animation = '';
        } else tag.classList.add('hidden');
      }
    },

    showTouch(on) {
      const el = document.getElementById('touchUI');
      if (!el) return;
      el.classList.toggle('hidden', !on);
      document.body.classList.toggle('touch', on);
      if (on) document.getElementById('hints').style.display = 'none';
    },

    banner(title, sub, boss) {
      const b = document.getElementById('banner');
      document.getElementById('bannerTitle').textContent = title;
      document.getElementById('bannerSub').textContent = sub || '';
      b.classList.remove('hidden');
      b.style.animation = 'none'; b.offsetHeight; b.style.animation = '';
      clearTimeout(this._bt);
      this._bt = setTimeout(() => b.classList.add('hidden'), 2500);
    },

    waveInfo(i, n) {
      const e = document.getElementById('waveTag');
      e.textContent = '波次 ' + i + ' / ' + n;
      e.classList.remove('hidden');
    },

    bossBar(boss) {
      const bar = document.getElementById('bossBar');
      if (!boss || boss.dead) { bar.classList.add('hidden'); this.bossKey = null; return; }
      bar.classList.remove('hidden');
      const p = Math.max(0, boss.hp / boss.maxHp);
      if (this.bossKey !== boss.name) { this.bossKey = boss.name; document.getElementById('bossName').textContent = boss.name; }
      document.getElementById('bossFill').style.transform = 'scaleX(' + p + ')';
      document.getElementById('bossGhost').style.transform = 'scaleX(' + p + ')';
    },

    skillFlash(name) {
      const el = document.getElementById('cdSkill');
      el.style.boxShadow = '0 0 30px rgba(224,169,59,.7)';
      setTimeout(() => { el.style.boxShadow = ''; }, 260);
    },

    parryFlash() {
      const el = document.createElement('div');
      el.style.cssText = 'position:absolute;inset:0;z-index:26;pointer-events:none;box-shadow:inset 0 0 80px rgba(255,230,180,.55);transition:opacity .3s;';
      document.getElementById('stage').appendChild(el);
      setTimeout(() => { el.style.opacity = 0; setTimeout(() => el.remove(), 320); }, 90);
    },
    perfectFlash() {
      const el = document.createElement('div');
      el.style.cssText = 'position:absolute;inset:0;z-index:26;pointer-events:none;box-shadow:inset 0 0 90px rgba(120,210,255,.45);transition:opacity .4s;';
      document.getElementById('stage').appendChild(el);
      setTimeout(() => { el.style.opacity = 0; setTimeout(() => el.remove(), 420); }, 120);
    },

    // ---------------- 掉落对比 ----------------
    lootPrompt(item, equipped, onPick) {
      if (this.lootItem && this.lootItem.id === item.id) { this.lootPick = onPick; return; }
      this.lootItem = item; this.lootPick = onPick;
      const box = document.getElementById('lootCard');
      const rarity = D.RARITY[item.rarity];
      const rows = itemRows(item);
      const eq = equipped;
      const eqRows = itemRows(eq);
      let html = `<div class="lc-head">
        <img class="lc-icon" src="${iconFor(item)}">
        <div class="lc-name" style="color:${rarity.color}">${item.name}${item.enh ? ' +' + item.enh : ''}</div>
        <div class="lc-tag" style="color:${rarity.color}">${rarity.name}</div>
      </div>`;
      const keys = { '攻击': 'atkFlat', '生命': 'hpFlat', '护甲': 'armorFlat', '移速': 'move' };
      rows.forEach(r => {
        let delta = '';
        if (keys[r[0]] && eq) {
          const a = item.stats[keys[r[0]]] || 0, b = eq.stats[keys[r[0]]] || 0;
          const d = a - b;
          if (Math.abs(d) > 0.001) delta = ` <span class="${d > 0 ? 'up' : 'down'}">${d > 0 ? '▲+' : '▼'}${Math.abs(d) < 1 ? Math.abs(d).toFixed(1) : Math.round(Math.abs(d))}</span>`;
        }
        html += `<div class="lc-row"><span>${r[0]}</span><span>${r[1]}${delta}</span></div>`;
      });
      const sNow = itemScore(item), sEq = itemScore(eq);
      const diff = Math.round(sNow - sEq);
      if (eq) {
        html += `<div class="lc-row" style="margin-top:4px;border-top:1px dashed #3b2f4d;padding-top:5px">
          <span>装备评分</span><span>${Math.round(sNow)} <span class="${diff >= 0 ? 'up' : 'down'}">(${diff >= 0 ? '+' : ''}${diff})</span></span></div>`;
      }
      html += `<div class="lc-key">${this.touchMode ? '点右下「拾取」装备' : 'E 装备'}${eq ? ' · 替换后旧装备自动折价' : ''}</div>`;
      box.innerHTML = html;
      box.classList.remove('hidden');
    },

    hideLoot() {
      if (!this.lootItem) return;
      this.lootItem = null;
      document.getElementById('lootCard').classList.add('hidden');
    },

    // ---------------- 单件战利品 ----------------
    itemOffer(item, equipped, cb) {
      this.offerCb = cb;
      overlay.classList.add('show');
      const rarity = D.RARITY[item.rarity];
      const rows = itemRows(item);
      const eqRows = itemRows(equipped);
      const keys = { '攻击': 'atkFlat', '生命': 'hpFlat', '护甲': 'armorFlat', '移速': 'move' };
      const eqMap = {};
      (equipped ? equipped.stats : {});
      const sells = Math.round(CORE.sellValue(item) * 2);
      overlay.innerHTML = `<div class="screen result" style="background:rgba(5,4,9,.86)">
        <div class="panel result-panel" style="width:470px;text-align:left">
          <div style="font-size:10px;letter-spacing:6px;color:#e0a93b;text-align:center;margin-bottom:14px">战 利 品</div>
          <div class="id-head">
            <img class="id-icon" src="${iconFor(item)}">
            <div>
              <div class="id-name" style="color:${rarity.color}">${item.name}${item.enh ? ' +' + item.enh : ''}</div>
              <div style="margin-top:3px"><span class="id-tag" style="color:${rarity.color}">${rarity.name} · ${D.SLOTS[item.slot].name}${item.slot === 'weapon' ? ' · ' + D.WEAPONS[item.line].name : ''}</span></div>
            </div>
          </div>
          <div class="id-stats">
            ${rows.map(r => {
              let delta = '';
              if (keys[r[0]] && equipped) {
                const a = item.stats[keys[r[0]]] || 0, b = equipped.stats[keys[r[0]]] || 0;
                const d = a - b;
                if (Math.abs(d) > 0.001) delta = ` <span style="color:${d > 0 ? '#6fcf7a' : '#e8453c'};font-size:10px">${d > 0 ? '▲+' : '▼'}${Math.abs(d) < 1 ? Math.abs(d).toFixed(1) : Math.round(Math.abs(d))}</span>`;
              }
              return `<div class="id-stat"><span>${r[0]}</span><b class="${r[2] ? 'affix' : ''}">${r[1]}${delta}</b></div>`;
            }).join('')}
          </div>
          ${item.sockets && item.sockets.length ? `<div style="font-size:10px;color:#9a90a8;margin-top:8px">符文孔：${item.sockets.length} 个</div>` : ''}
          <div style="font-size:11px;color:${itemScore(item) >= itemScore(equipped) ? '#6fcf7a' : '#9a90a8'};margin-top:8px">装备评分 ${Math.round(itemScore(item))}${equipped ? '（当前 ' + Math.round(itemScore(equipped)) + '）' : ''}</div>
          <div class="result-actions" style="margin-top:18px">
            <button class="btn primary" data-offer="take">装 备</button>
            <button class="btn" data-offer="sell">分解 +${sells} 金</button>
          </div>
        </div>
      </div>`;
      overlay.querySelectorAll('[data-offer]').forEach(el => {
        el.onclick = () => { Audio.sfx('ui'); const f = this.offerCb; this.offerCb = null; if (f) f(el.dataset.offer); };
      });
    },

    hideOffer() { this.offerCb = null; this.closeOverlay(); },

    // ---------------- 奖励三选一 ----------------
    showReward(cards, cb) {
      this.rewardCb = cb;
      overlay.classList.add('show');
      overlay.innerHTML = `<div class="screen reward">
        <div class="reward-title">选择你的收获</div>
        <div class="reward-sub">按 1 / 2 / 3 也可以选择</div>
        <div class="cards">${cards.map((c, i) => `
          <div class="card" data-card="${i}">
            <div class="c-icon"><img src="${iconURL(c.icon)}" alt=""></div>
            <div class="c-title" style="color:${c.color}">${c.title}</div>
            <div class="c-desc">${c.desc}</div>
            <div class="c-key">按 ${i + 1} 选择</div>
          </div>`).join('')}</div>
      </div>`;
      overlay.querySelectorAll('[data-card]').forEach(el => {
        el.onclick = () => { if (this.rewardCb) this.rewardCb(+el.dataset.card); };
      });
    },

    hideReward() { this.rewardCb = null; this.closeOverlay(); },

    // ---------------- 锻炉 ----------------
    openForge(onClose) {
      this.forgeCtx = { onClose: onClose || null, log: '选定装备，然后决定要不要赌。' };
      this.selectedGear = 'weapon';
      overlay.classList.add('show');
      this.renderForge();
    },

    renderForge() {
      const run = this.run;
      const ctx = this.forgeCtx;
      if (!run || !ctx) return;
      const items = [
        { slot: 'weapon', item: run.weapon },
        { slot: 'helm', item: run.helm },
        { slot: 'chest', item: run.chest },
        { slot: 'boots', item: run.boots },
      ];
      if (!this.selectedGear) this.selectedGear = 'weapon';
      const sel = items.find(i => i.slot === this.selectedGear) || items[0];
      const item = sel.item;
      const rarity = item ? D.RARITY[item.rarity] : null;

      const gearHTML = items.map(i => {
        const it = i.item;
        const r = it ? D.RARITY[it.rarity] : null;
        return `<button class="gear-item ${i.slot === sel.slot ? 'sel' : ''}" data-gear="${i.slot}">
          <img class="gi-icon" src="${it ? iconFor(it) : slotIcon(i.slot)}" style="opacity:${it ? 1 : 0.3}">
          <div>
            <div class="gi-name" style="color:${r ? r.color : '#5b5268'}">${it ? it.name : '（空）'}${it && it.enh ? ' +' + it.enh : ''}</div>
            <div class="gi-sub">${it ? D.SLOTS[i.slot].name + ' · ' + r.name : D.SLOTS[i.slot].name + ' · 未装备'}</div>
          </div>
        </button>`;
      }).join('');

      const runeList = (run.runes || []).map((r, i) =>
        `<button class="rune-btn" data-rune="${i}" style="color:${r.color}">${r.name}</button>`).join('') ||
        '<span style="font-size:10px;color:#5b5268">还没有符文。地图里打怪会掉。</span>';

      let detail = '';
      if (item) {
        const rows = itemRows(item);
        detail = `
          <div class="id-head">
            <img class="id-icon" src="${iconFor(item)}">
            <div>
              <div class="id-name" style="color:${rarity.color}">${item.name}${item.enh ? ' +' + item.enh : ''}</div>
              <div><span class="id-tag" style="color:${rarity.color}">${rarity.name} · ${D.SLOTS[item.slot].name}</span></div>
            </div>
          </div>
          <div class="id-stats">
            ${rows.map(r => `<div class="id-stat"><span>${r[0]}</span><b class="${r[2] ? 'affix' : ''}">${r[1]}</b></div>`).join('')}
          </div>
          <div style="font-size:10px;color:#9a90a8;letter-spacing:2px;margin-bottom:4px">符文孔 ${item.sockets.length}</div>
          <div class="id-sockets" data-sockets>
            ${item.sockets.map((s, i) => s
              ? `<button class="socket filled" data-unsocket="${i}" title="点击取下" style="border-color:${D.RUNES[s] ? D.RUNES[s].color : '#888'};color:${D.RUNES[s] ? D.RUNES[s].color : '#fff'}">${D.RUNES[s] ? D.RUNES[s].name : '?'}</button>`
              : '<span class="socket">空</span>').join('')}
          </div>
          ${item.evos && item.evos.length ? `<div class="evo-list">${item.evos.map(id => {
            const e = (D.EVOLUTIONS[item.slot] || []).find(x => x.id === id);
            return e ? `<span class="evo-tag">${e.name} · ${e.desc}</span>` : '';
          }).join('')}</div>` : ''}
        `;
      } else {
        detail = `<div style="color:#5b5268;font-size:12px;padding:40px 0;text-align:center">这个部位还没有装备。<br>去地图里捡一件，或者打赢一场。</div>`;
      }

      const cost = item ? CORE.enhanceCost(item) : 0;
      const chance = item ? CORE.enhanceChance(item) : 0;
      const canEnh = item && item.enh < 10 && run.gold >= cost;

      overlay.innerHTML = `<div class="screen forge">
        <div class="forge-head">
          <h2>锻 造 台</h2>
          <div class="fh-sub">强化会失败。失败降级，+7 之后可能碎裂。</div>
          <div class="spacer"></div>
          <div class="hub-ember">金币 <b>${run.gold}</b></div>
        </div>
        <div class="forge-body">
          <div class="panel hub-box">
            <h3>装备</h3>
            <div class="gear-list">${gearHTML}</div>
            <h3 style="margin-top:10px">符文 <small>点击镶嵌</small></h3>
            <div class="rune-pick">${runeList}</div>
          </div>
          <div class="panel item-detail">${detail}</div>
          <div class="panel forge-actions">
            <h4>强化</h4>
            <div class="odds">
              成功率 <b>${item ? pct(chance) : '—'}</b><br>
              费用 <b>${item ? cost : '—'}</b> 金币<br>
              ${item && item.enh >= 7 ? '<span class="risk">+7 以上失败有 30% 概率碎裂</span>' : '<span style="color:#5b5268">失败只会降一级</span>'}<br>
              <span style="color:#5b5268">+3 / +5 / +7 / +10 触发进化</span>
            </div>
            <button class="btn primary" id="btnEnhance" ${canEnh ? '' : 'disabled'}>${item && item.enh >= 10 ? '已强化至 +10' : '锻造 (+1)'}</button>
            <div class="forge-log" id="forgeLog">${ctx.log}</div>
            <div style="flex:1"></div>
            <button class="btn" id="btnForgeClose">${ctx.onClose ? '离开锻造台' : '关闭'}</button>
          </div>
        </div>
      </div>`;

      overlay.querySelectorAll('[data-gear]').forEach(el => {
        el.onclick = () => { this.selectedGear = el.dataset.gear; this.renderForge(); Audio.sfx('ui'); };
      });
      overlay.querySelectorAll('[data-rune]').forEach(el => {
        el.onclick = () => this.socketRune(+el.dataset.rune);
      });
      overlay.querySelectorAll('[data-unsocket]').forEach(el => {
        el.onclick = () => this.unsocket(+el.dataset.unsocket);
      });
      const be = document.getElementById('btnEnhance');
      if (be) be.onclick = () => this.doEnhance();
      document.getElementById('btnForgeClose').onclick = () => this.closeForge();
    },

    currentItem() {
      const run = this.run;
      if (!run) return null;
      if (this.selectedGear === 'weapon') return run.weapon;
      return run[this.selectedGear] || null;
    },

    refreshAfterGear() {
      const scene = this.scene, run = this.run;
      run.stats = computeStats(run);
      if (scene && scene.player) {
        scene.player.stats = run.stats;
        run.hp = Math.min(run.hp, run.stats.maxHp);
        scene.player.hp = run.hp;
      }
      this.cache = {};
      this.hud(run, scene ? scene.player : null);
    },

    doEnhance() {
      const ctx = this.forgeCtx;
      const run = this.run;
      const item = this.currentItem();
      if (!item || !ctx) return;
      if (item.enh >= 10) { ctx.log = '<span class="gold">已经 +10 了。</span>'; this.renderForge(); return; }
      const cost = CORE.enhanceCost(item), chance = CORE.enhanceChance(item);
      if (run.gold < cost) { ctx.log = '<span class="bad">金币不够。去下一间房多打几只。</span>'; this.renderForge(); return; }
      run.gold -= cost;
      const res = CORE.enhanceItem(item);
      if (res.result === 'up') {
        Audio.sfx('forge');
        ctx.log = `<span class="ok">锻造成功！${item.name} +${item.enh}</span>`;
        if (res.evo) this.showEvoChoice(item, res.evoChoices);
      } else if (res.result === 'down') {
        Audio.sfx('forgefail');
        ctx.log = `<span class="bad">锻造失败…… 掉到了 +${item.enh}</span>`;
      } else if (res.result === 'break') {
        Audio.sfx('break');
        run[item.slot] = null;
        ctx.log = `<span class="bad">装备碎裂了。${item.name} 变成了一堆废铁，回收 ${res.refund} 金币。</span>`;
        run.gold += res.refund;
        if (item.slot === 'weapon') {
          const spare = CORE.rollItem({ slot: 'weapon', line: item.line, level: 1, rarity: 0 });
          spare.name = '备用·' + spare.name;
          run.weapon = spare;
          ctx.log += '<br><span class="gold">锻炉给你递来一把备用武器。</span>';
        }
        this.selectedGear = item.slot;
      }
      this.refreshAfterGear();
      this.saveForgeLog(ctx.log);
      this.renderForge();
    },

    saveForgeLog(msg) {
      const el = document.getElementById('forgeLog');
      if (el) el.innerHTML = msg;
      if (this.forgeCtx) this.forgeCtx.log = msg;
    },

    showEvoChoice(item, choices) {
      const ctx = this.forgeCtx;
      const box = document.createElement('div');
      box.style.cssText = 'position:absolute;inset:0;z-index:60;background:rgba(5,4,9,.88);display:flex;flex-direction:column;align-items:center;justify-content:center;';
      box.innerHTML = `<div style="font-size:11px;letter-spacing:6px;color:#e0a93b;margin-bottom:6px">装 备 进 化</div>
        <div style="font-family:'Noto Serif CJK SC',serif;font-size:24px;letter-spacing:6px;margin-bottom:6px;color:#f3e6c8">${item.name} +${item.enh}</div>
        <div style="font-size:11px;color:#9a90a8;margin-bottom:24px">选择一条进化方向，永久改变这件装备</div>
        <div class="cards" style="gap:14px">
          ${choices.map((e, i) => `<div class="card" data-evo="${i}" style="width:180px;height:180px;padding:18px 12px">
            <div class="c-title" style="font-size:20px;color:#c07dff">${e.name}</div>
            <div class="c-desc">${e.desc}</div>
            <div class="c-key">按 ${i + 1} 选择</div></div>`).join('')}
        </div>`;
      document.getElementById('overlay').appendChild(box);
      const pick = (i) => {
        const e = choices[i];
        if (!e) return;
        item.evos.push(e.id);
        Audio.sfx('levelup');
        box.remove();
        this.refreshAfterGear();
        this.saveForgeLog(`<span class="gold">进化：${e.name} —— ${e.desc}</span>`);
        this.renderForge();
        this.uiEvoKeyHandler = null;
      };
      box.querySelectorAll('[data-evo]').forEach(el => { el.onclick = () => pick(+el.dataset.evo); });
      this.uiEvoKeyHandler = (ev) => { if (['1', '2', '3'].includes(ev.key)) pick(+ev.key - 1); };
    },

    socketRune(idx) {
      const run = this.run;
      const item = this.currentItem();
      if (!run || !item) return;
      const rune = run.runes[idx];
      if (!rune) return;
      const slot = item.sockets.indexOf(null);
      if (slot < 0) { this.saveForgeLog('<span class="bad">这件装备没有空余的符文孔。</span>'); return; }
      item.sockets[slot] = rune.id;
      run.runes.splice(idx, 1);
      Audio.sfx('forge');
      this.refreshAfterGear();
      this.saveForgeLog(`<span class="ok">镶嵌了符文「${rune.name}」：${rune.desc}</span>`);
      this.renderForge();
    },

    unsocket(slotIdx) {
      const run = this.run;
      const item = this.currentItem();
      if (!run || !item || !item.sockets[slotIdx]) return;
      const id = item.sockets[slotIdx];
      item.sockets[slotIdx] = null;
      const rune = D.RUNES[id];
      run.runes.push({ id, ...rune });
      Audio.sfx('ui');
      this.refreshAfterGear();
      this.saveForgeLog(`取下了「${rune.name}」符文。`);
      this.renderForge();
    },

    closeForge() {
      const ctx = this.forgeCtx;
      this.forgeCtx = null;
      this.selectedGear = null;
      this.closeOverlay();
      this.cache = {};
      this.hud(this.run, this.player);
      if (ctx && ctx.onClose) ctx.onClose();
    },

    // ---------------- 角色面板 ----------------
    openSheet() {
      if (!this.scene || this.scene.finished) return;
      if (overlay.classList.contains('show')) return;
      this.scene.scene.pause();
      const run = this.run;
      const st = run.stats;
      const items = [
        ['weapon', run.weapon], ['helm', run.helm], ['chest', run.chest], ['boots', run.boots],
      ];
      const gearHTML = items.map(([slot, it]) => {
        if (!it) return `<div class="gear-item" style="opacity:.45"><img class="gi-icon" src="${slotIcon(slot)}"><div><div class="gi-name" style="color:#5b5268">（空）</div><div class="gi-sub">${D.SLOTS[slot].name}</div></div></div>`;
        const r = D.RARITY[it.rarity];
        return `<div class="gear-item"><img class="gi-icon" src="${iconFor(it)}"><div style="flex:1">
            <div class="gi-name" style="color:${r.color}">${it.name}${it.enh ? ' +' + it.enh : ''}</div>
            <div class="gi-sub">${D.SLOTS[slot].name} · ${r.name}${it.evos.length ? ' · ' + it.evos.map(id => { const e = (D.EVOLUTIONS[slot] || []).find(x => x.id === id); return e ? e.name : ''; }).join('/') : ''}</div>
          </div><div style="display:flex;gap:3px">${(it.sockets || []).map(x => x ? `<span style="width:8px;height:8px;transform:rotate(45deg);background:${D.RUNES[x] ? D.RUNES[x].color : '#888'}"></span>` : '<span style="width:8px;height:8px;border:1px solid #3b2f4d"></span>').join('')}</div></div>`;
      }).join('');
      const runes = (run.runes || []).length
        ? run.runes.map(r => `<span class="evo-tag" style="border-color:${r.color};color:${r.color}">${r.name} · ${r.desc}</span>`).join('')
        : '<span style="font-size:10px;color:#5b5268">没有未镶嵌的符文</span>';
      overlay.classList.add('show');
      overlay.innerHTML = `<div class="screen forge">
        <div class="forge-head">
          <h2>角 色</h2>
          <div class="fh-sub">Tab 关闭 · 装备与属性</div>
          <div class="spacer"></div>
          <div class="hub-ember">金币 <b>${run.gold}</b></div>
        </div>
        <div class="forge-body" style="grid-template-columns:1fr 380px">
          <div class="panel hub-box">
            <h3>装备</h3>
            <div class="gear-list">${gearHTML}</div>
            <h3 style="margin-top:12px">未镶嵌符文</h3>
            <div class="rune-pick">${runes}</div>
          </div>
          <div class="panel hub-box">
            <h3>属性</h3>
            <div class="stat-line"><span>攻击力</span><b>${st.atk.toFixed(1)}</b></div>
            <div class="stat-line"><span>生命上限</span><b>${Math.round(st.maxHp)}</b></div>
            <div class="stat-line"><span>暴击率 / 暴伤</span><b>${pct(st.crit)} / ${st.critdmg.toFixed(2)}×</b></div>
            <div class="stat-line"><span>攻速 / 移速</span><b>+${pct(st.aspd)} / +${pct(st.move)}</b></div>
            <div class="stat-line"><span>护甲 / 减伤</span><b>${Math.round(st.armor)} / ${pct(Math.min(0.6, st.armor / (st.armor + 70)))}</b></div>
            <div class="stat-line"><span>吸血</span><b>${pct(st.lifesteal)}</b></div>
            <div class="stat-line"><span>冷却缩减</span><b>${pct(st.cdr)}</b></div>
            <div class="stat-line"><span>元素</span><b>${st.sockets.filter(x => D.ELEM_INFO[x]).map(x => D.ELEM_INFO[x].name).join(' / ') || '—'}</b></div>
            <div class="stat-line"><span>击杀 / 造成伤害</span><b>${run.kills} / ${Math.round(run.dmgDealt)}</b></div>
            <div style="flex:1"></div>
            <button class="btn" id="btnSheetClose" style="margin-top:14px">关闭 (Tab)</button>
          </div>
        </div>
      </div>`;
      document.getElementById('btnSheetClose').onclick = () => this.closeSheet();
    },

    closeSheet() {
      this.closeOverlay();
      if (this.scene && this.scene.scene.isPaused()) this.scene.scene.resume();
      this.cache = {};
    },

    // ---------------- 暂停 ----------------
    openPause() {
      if (!this.scene || this.scene.finished) return;
      if (overlay.classList.contains('show')) return;
      this.scene.scene.pause();
      overlay.classList.add('show');
      overlay.innerHTML = `<div class="screen pause">
        <div class="panel pause-panel">
          <h2>暂 停</h2>
          <button class="btn" id="btnResume">继续下矿</button>
          <button class="btn" id="btnHelp">操作说明</button>
          <div class="setting-row"><span>音乐</span><button id="btnMusic">${Save.data.settings.music ? '开' : '关'}</button></div>
          <div class="setting-row"><span>音效</span><button id="btnSfx">${Save.data.settings.sfx ? '开' : '关'}</button></div>
          <div class="setting-row"><span>震屏</span><button id="btnShake">${Save.data.settings.shake ? '开' : '关'}</button></div>
          <button class="btn danger" id="btnGiveUp">放弃这局</button>
          <div class="pause-tip">余烬会保留 —— 死了也带得走。</div>
        </div>
      </div>`;
      document.getElementById('btnResume').onclick = () => this.resume();
      document.getElementById('btnMusic').onclick = (e) => {
        Save.data.settings.music = !Save.data.settings.music; Save.write();
        e.target.textContent = Save.data.settings.music ? '开' : '关';
        e.target.classList.toggle('off', !Save.data.settings.music);
        if (Save.data.settings.music) Audio.musicStart(this.scene ? this.scene.zoneIdx : 0); else Audio.musicStop();
      };
      document.getElementById('btnSfx').onclick = (e) => {
        Save.data.settings.sfx = !Save.data.settings.sfx; Save.write();
        e.target.textContent = Save.data.settings.sfx ? '开' : '关';
        e.target.classList.toggle('off', !Save.data.settings.sfx);
      };
      document.getElementById('btnShake').onclick = (e) => {
        Save.data.settings.shake = !Save.data.settings.shake; Save.write();
        e.target.textContent = Save.data.settings.shake ? '开' : '关';
        e.target.classList.toggle('off', !Save.data.settings.shake);
      };
      document.getElementById('btnHelp').onclick = () => this.showHelp(() => this.openPause());
      document.getElementById('btnGiveUp').onclick = () => {
        this.closeOverlay();
        this.scene.ended = false;
        this.scene.finished = true;
        this.scene.endRun(false);
      };
    },

    resume() {
      this.closeOverlay();
      if (this.scene && this.scene.scene.isPaused()) this.scene.scene.resume();
      this.cache = {};
    },

    // ---------------- 区域通过 ----------------
    zoneClear(zoneIdx, cb) {
      const z = D.ZONES[zoneIdx];
      const next = D.ZONES[zoneIdx + 1];
      overlay.classList.add('show');
      overlay.innerHTML = `<div class="screen result">
        <div class="panel result-panel" style="width:520px">
          <h1 class="win">净 化</h1>
          <div class="result-sub">${z.name} · 首领已倒下</div>
          <div style="font-size:12px;color:#9a90a8;line-height:2;margin-bottom:22px">
            锻炉的火焰更旺了一点。<br>
            ${next ? `下一层：<b style="color:#f7d47a">${next.name}</b> — ${next.intro}` : '你走到了最深处。'}
          </div>
          <div class="result-ember">获得余烬 <b>+${25 + zoneIdx * 10}</b></div>
          <div class="result-actions">
            <button class="btn primary" id="btnNextZone">继续深入</button>
          </div>
        </div>
      </div>`;
      this.scene.run.embers += 25 + zoneIdx * 10;
      document.getElementById('btnNextZone').onclick = () => {
        this.closeOverlay();
        cb();
      };
    },

    // ---------------- 结算 ----------------
    result(data) {
      const run = data.run;
      const mm = Math.floor(run.time / 60), ss = Math.floor(run.time % 60);
      const dps = run.time > 0 ? Math.round(run.dmgDealt / run.time) : 0;
      const zone = D.ZONES[data.zone] ? D.ZONES[data.zone].name : '地窖';
      overlay.classList.add('show');
      const where = data.win ? zone + ' · 通关' : zone + (run.room >= 3 ? ' · 首领' : ' · 第 ' + (run.room + 1) + ' 间');
      overlay.innerHTML = `<div class="screen result">
        <div class="panel result-panel">
          <h1 class="${data.win ? 'win' : 'lose'}">${data.win ? '锻 成' : '熄 灭'}</h1>
          <div class="result-sub">${data.win ? '你成为了锻炉大师' : '锻炉记住了你的名字'}</div>
          <div class="result-stats">
            <div class="rs"><span>抵达</span><b>${where}</b></div>
            <div class="rs"><span>用时</span><b>${mm}:${String(ss).padStart(2, '0')}</b></div>
            <div class="rs"><span>击杀</span><b>${run.kills}</b></div>
            <div class="rs"><span>造成伤害</span><b>${Math.round(run.dmgDealt)}</b></div>
            <div class="rs"><span>承受伤害</span><b>${Math.round(run.dmgTaken)}</b></div>
            <div class="rs"><span>DPS</span><b>${dps}</b></div>
            <div class="rs"><span>最高连段</span><b>${run.bestCombo || 0}</b></div>
            <div class="rs"><span>装备</span><b>${run.weapon ? run.weapon.name + ' +' + run.weapon.enh : '无'}</b></div>
          </div>
          <div class="result-ember">获得余烬 <b>+${data.embers}</b></div>
          <div class="result-actions">
            <button class="btn primary" id="btnHub">回到锻炉</button>
            <button class="btn" id="btnAgain">再战一局</button>
          </div>
        </div>
      </div>`;
      document.getElementById('btnHub').onclick = () => { this.closeOverlay(); window.FM.showHub(); };
      document.getElementById('btnAgain').onclick = () => { this.closeOverlay(); window.FM.startRun(this.selWeapon); };
    },

    // ---------------- 标题 ----------------
    showTitle() {
      hudEl.classList.add('hidden');
      overlay.classList.add('show');
      overlay.innerHTML = `<div class="screen title-screen" style="background:radial-gradient(ellipse at 50% 42%, rgba(25,17,34,.46), rgba(8,6,12,.9))">
        <div class="title-embers">余烬 <b style="color:#ffd0a0">${Save.data.embers}</b></div>
        <div class="title-logo">
          <div class="t-en">F O R G E M A S T E R</div>
          <div class="t-cn">锻炉大师</div>
          <div class="t-sub">带上一把武器，走进会吃掉你的矿坑</div>
        </div>
        <div class="title-actions">
          <button class="btn primary" id="btnStart" style="padding:13px 46px;font-size:15px;letter-spacing:8px">进 入 锻 炉</button>
          <button class="btn" id="btnHelpTitle">玩 法</button>
        </div>
        <div class="title-foot">
          像素动作肉鸽 · 锻造有风险 · 余烬永久保留<br>
          键盘/手柄式操作，也支持触屏
        </div>
      </div>`;
      document.getElementById('btnStart').onclick = () => {
        Audio.init(); Audio.resume(); Audio.sfx('uiBig');
        this.showHub();
      };
      document.getElementById('btnHelpTitle').onclick = () => this.showHelp(() => this.showTitle());
    },

    // ---------------- 局外 ----------------
    showHub() {
      hudEl.classList.add('hidden');
      overlay.classList.add('show');
      const save = Save.data;
      const maxHp = 120 + (save.up.hp || 0) * 15;
      const atkMul = 1 + (save.up.atk || 0) * 0.05;
      const dashCd = Math.max(0.5, 1.15 - (save.up.dash || 0) * 0.06);
      const diff = D.DIFFICULTY[save.diff] || D.DIFFICULTY[0];

      const weapons = D.WEAPON_ORDER.map(id => {
        const w = D.WEAPONS[id];
        const unlocked = save.unlocked.includes(id);
        const sel = this.selWeapon === id;
        const cost = D.UNLOCK_COST[id];
        return `<button class="weapon-item ${sel && unlocked ? 'sel' : ''} ${unlocked ? '' : 'locked'}" data-weapon="${id}" ${unlocked ? '' : 'data-locked="1"'}>
          <img src="${iconURL(w.icon)}">
          <div style="flex:1">
            <div class="wi-name">${w.name}</div>
            <div class="wi-desc">${w.kind === 'ranged' ? '远程' : '近战'} · ${w.desc}</div>
          </div>
          ${unlocked ? '' : `<div class="wi-cost">解锁 ${cost} 余烬</div>`}
        </button>`;
      }).join('');

      const upgrades = D.UPGRADES.map(u => {
        const lv = save.up[u.id] || 0;
        const max = u.max;
        const cost = lv >= max ? 0 : u.cost(lv);
        const pips = Array.from({ length: max }, (_, i) => `<span class="pip ${i < lv ? 'on' : ''}"></span>`).join('');
        return `<div class="upg">
          <div style="flex:1">
            <div class="u-name">${u.name}</div>
            <div class="u-desc">${u.desc}</div>
          </div>
          <div class="u-lv">${pips}</div>
          <button data-upgrade="${u.id}" ${lv >= max || save.embers < cost ? 'disabled' : ''}>${lv >= max ? '满' : cost + ' 余烬'}</button>
        </div>`;
      }).join('');

      const maxDiff = save.maxDiff || 0;
      const diffs = D.DIFFICULTY.map((d, i) => {
        const locked = i > maxDiff;
        return `<button class="diff-pill ${i === save.diff ? 'on' : ''} ${locked ? 'locked' : ''}" data-diff="${i}" ${locked ? 'disabled' : ''}>${locked ? '🔒 ' : ''}${d.name}</button>`;
      }).join('');

      overlay.innerHTML = `<div class="screen hub">
        <div class="hub-head">
          <div>
            <div class="hub-title">锻 炉</div>
            <div class="hub-sub">在出发之前，把余烬花掉</div>
          </div>
          <div class="hub-ember">余烬 <b>${save.embers}</b></div>
        </div>
        <div class="hub-body">
          <div class="hub-col">
            <div class="panel hub-box">
              <h3>角色 <small>永久强化</small></h3>
              <div class="stat-line"><span>生命上限</span><b>${maxHp}</b></div>
              <div class="stat-line"><span>伤害倍率</span><b>${atkMul.toFixed(2)}×</b></div>
              <div class="stat-line"><span>冲刺冷却</span><b>${dashCd.toFixed(2)}s</b></div>
              <div class="stat-line"><span>掉落品质</span><b>+${save.up.luck || 0}</b></div>
              <div class="stat-line"><span>复活</span><b>${save.up.revive ? '1 次' : '—'}</b></div>
              <div class="stat-line"><span>出击 / 通关</span><b>${save.runs} / ${save.wins}</b></div>
            </div>
            <div class="panel hub-box" style="flex:1">
              <h3>难度 <small>通关一档解锁下一档</small></h3>
              <div class="diff-row">${diffs}</div>
              <div class="diff-desc">${diff.desc} 敌人生命 ×${diff.hp}，伤害 ×${diff.dmg}。</div>
              <div class="start-row">
                <button class="btn primary start-btn" id="btnGo">下 矿</button>
              </div>
            </div>
          </div>
          <div class="hub-col">
            <div class="panel hub-box" style="flex:1;display:flex;flex-direction:column;min-height:0">
              <h3>武器 <small>${save.unlocked.length} / 6 解锁</small></h3>
              <div class="weapon-list">${weapons}</div>
            </div>
          </div>
          <div class="hub-col">
            <div class="panel hub-box" style="flex:1;display:flex;flex-direction:column;min-height:0">
              <h3>余烬强化 <small>永久生效</small></h3>
              <div class="upg-list">${upgrades}</div>
            </div>
          </div>
        </div>
        <div class="hub-foot">
          <div>操作：WASD 移动 · J 攻击 · 长按 K 蓄力重击 · SPACE 闪避 · L 技能 · E 拾取 · ESC 暂停</div>
          <div><span class="link" id="lnkHelp">玩法说明</span> · <span class="link" id="lnkReset">重置存档</span></div>
        </div>
      </div>`;

      overlay.querySelectorAll('[data-weapon]').forEach(el => {
        el.onclick = () => {
          const id = el.dataset.weapon;
          if (save.unlocked.includes(id)) {
            this.selWeapon = id; Audio.sfx('ui'); this.showHub();
          } else {
            if (Save.unlockWeapon(id)) {
              this.selWeapon = id; Audio.sfx('levelup'); this.toast('解锁武器：' + D.WEAPONS[id].name, '#ffd76a');
            } else this.toast('余烬不够，继续下矿吧。', '#ff8a7a');
            this.showHub();
          }
        };
      });
      overlay.querySelectorAll('[data-upgrade]').forEach(el => {
        el.onclick = () => {
          if (Save.buyUpgrade(el.dataset.upgrade)) { Audio.sfx('levelup'); }
          else Audio.sfx('ui');
          this.showHub();
        };
      });
      overlay.querySelectorAll('[data-diff]').forEach(el => {
        el.onclick = () => {
          const i = +el.dataset.diff;
          if (i > (save.maxDiff || 0)) { this.toast('先通关当前难度才能解锁。', '#ff8a7a'); return; }
          save.diff = i; Save.write(); Audio.sfx('ui'); this.showHub();
        };
      });
      document.getElementById('btnGo').onclick = () => {
        Audio.sfx('uiBig');
        window.FM.startRun(this.selWeapon);
      };
      document.getElementById('lnkHelp').onclick = () => this.showHelp(() => this.showHub());
      document.getElementById('lnkReset').onclick = () => {
        if (confirm('重置所有进度？余烬、解锁、强化都会清空。')) { Save.reset(); this.selWeapon = 'blade'; this.showHub(); }
      };
    },

    // ---------------- 帮助 ----------------
    showHelp(back) {
      overlay.classList.add('show');
      const prev = overlay.innerHTML;
      overlay.innerHTML = `<div class="screen help">
        <div class="panel help-panel">
          <h2>怎 么 玩</h2>
          <div class="help-grid">
            <div class="help-row"><kbd>WASD</kbd><span>移动。也可以按住鼠标方向攻击。</span></div>
            <div class="help-row"><kbd>J / 左键</kbd><span>攻击。连按打出三段连招，第三段挑空。</span></div>
            <div class="help-row"><kbd>长按 K</kbd><span>蓄力重击，最多蓄 1.1 秒，伤害翻倍。</span></div>
            <div class="help-row"><kbd>SPACE</kbd><span>冲刺闪避，有无敌帧。红光亮起时闪避 = 完美闪避。</span></div>
            <div class="help-row"><kbd>L / 右键</kbd><span>武器技能。每把武器的技能完全不同。</span></div>
            <div class="help-row"><kbd>E</kbd><span>拾取地上的装备，会和身上的自动对比。</span></div>
            <div class="help-row"><kbd>红光</kbd><span>敌人抬手时头顶变红，此刻出手 = <b style="color:#ffd76a">弹反</b>。</span></div>
            <div class="help-row"><kbd>ESC</kbd><span>暂停 / 放弃这一局。</span></div>
          </div>
          <div class="help-note">
            核心循环：清房间 → 三选一奖励 → 锻造台赌强化 → 打首领 → 拿余烬 → 死在更深处。<br>
            强化 +3/+5/+7/+10 会触发进化三选一；两枚不同元素符文会引发元素反应。<br>
            装备碎裂就没了，但余烬永远属于你。
          </div>
          <div class="help-actions"><button class="btn" id="btnHelpBack">返回</button></div>
        </div>
      </div>`;
      document.getElementById('btnHelpBack').onclick = () => {
        this.closeOverlay();
        if (back) back(); else this.showTitle();
      };
    },

    // ---------------- 触屏 ----------------
    touchMode: false,
    initTouch() {
      this.touchMode = ('ontouchstart' in window) || navigator.maxTouchPoints > 0;
      if (location.search.includes('touch=1')) this.touchMode = true;
      window.FM.touch = { active: false, x: 0, y: 0, attack: false, heavy: false, skill: false, dash: false, interact: false };
      const zone = document.getElementById('stickZone');
      const nub = document.getElementById('stickNub');
      let stickId = null, cx = 0, cy = 0;
      const reset = () => {
        stickId = null; window.FM.touch.x = 0; window.FM.touch.y = 0; window.FM.touch.active = false;
        nub.style.transform = '';
      };
      zone.addEventListener('pointerdown', (e) => {
        stickId = e.pointerId;
        try { zone.setPointerCapture(e.pointerId); } catch (err) { }
        const r = zone.getBoundingClientRect();
        cx = r.left + r.width / 2; cy = r.top + r.height / 2;
        window.FM.touch.active = true;
        move(e);
      });
      const move = (e) => {
        const max = 52;
        let dx = e.clientX - cx, dy = e.clientY - cy;
        const d = Math.hypot(dx, dy);
        if (d > max) { dx = dx / d * max; dy = dy / d * max; }
        nub.style.transform = `translate(${dx}px, ${dy}px)`;
        window.FM.touch.x = dx / max; window.FM.touch.y = dy / max;
      };
      zone.addEventListener('pointermove', (e) => { if (stickId === e.pointerId) move(e); });
      zone.addEventListener('pointerup', reset);
      zone.addEventListener('pointercancel', reset);
      window.addEventListener('pointerup', (e) => { if (stickId === e.pointerId) reset(); });

      document.querySelectorAll('#touchUI .tbtn').forEach(btn => {
        const kind = btn.dataset.touch;
        btn.addEventListener('pointerdown', (e) => {
          e.preventDefault();
          if (kind === 'heavy') window.FM.touch.heavy = true;
          else window.FM.touch[kind] = true;
          btn.style.transform = 'scale(.94)';
        });
        const up = () => {
          if (kind === 'heavy') window.FM.touch.heavy = false;
          btn.style.transform = '';
        };
        btn.addEventListener('pointerup', up);
        btn.addEventListener('pointercancel', up);
        btn.addEventListener('pointerleave', up);
      });
    },
  };

  window.UI = UI;
})();
