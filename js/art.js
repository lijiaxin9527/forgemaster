/* ===========================================================
   FORGEMASTER — 程序化像素美术
   所有纹理都在运行时用 Canvas 画出来，零外部资源。
   =========================================================== */
(function () {
  'use strict';

  const PAL = {
    '.': null,
    k: '#120e18', // 描边
    d: '#2a2333',
    m: '#4a3f57',
    l: '#8c7f9c',
    w: '#efe9f5',
    s: '#d8b48f',
    S: '#f2ddb8',
    r: '#7e2b2b',
    R: '#e8453c',
    o: '#d97a2b',
    O: '#ffb347',
    y: '#e0a93b',
    y2: '#f7d47a',
    g: '#3f6b39',
    G: '#8fcf5a',
    b: '#2f5d8e',
    c: '#66d9e8',
    p: '#4e3268',
    P: '#a875d6',
    e: '#ffe9a8',
  };

  function cv(w, h) {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    c.getContext('2d').imageSmoothingEnabled = false;
    return c;
  }

  function drawASCII(rows, pal) {
    pal = pal || PAL;
    const w = Math.max.apply(null, rows.map(r => r.length));
    const h = rows.length;
    const c = cv(w, h);
    const ctx = c.getContext('2d');
    for (let y = 0; y < h; y++) {
      const row = rows[y];
      for (let x = 0; x < row.length; x++) {
        const col = pal[row[x]];
        if (!col) continue;
        ctx.fillStyle = col;
        ctx.fillRect(x, y, 1, 1);
      }
    }
    c._w = w; c._h = h;
    return c;
  }

  // 走路第二帧：下半身错开 1px，上半身轻微下沉
  function walkFrame(src) {
    const w = src.width, h = src.height;
    const c = cv(w, h);
    const ctx = c.getContext('2d');
    ctx.drawImage(src, 0, 0);
    const legTop = Math.floor(h * 0.68);
    // 擦掉腿部再错位重画
    ctx.clearRect(0, legTop, w, h - legTop);
    ctx.drawImage(src, 0, 0, w, h - legTop, 0, 0, w, h - legTop);
    ctx.drawImage(src, 0, legTop, w, h - legTop, 1, legTop + (h - legTop > 6 ? 1 : 0), w, h - legTop);
    return c;
  }

  // ---------- 角色 ----------
  const HERO = [
    '................',
    '.....kkkkkk.....',
    '....kwwwwwwk....',
    '...kwllllllwk...',
    '...kwlcccclwk...',
    '...kwllllllwk...',
    '....kwllllwk....',
    '.....kssssk.....',
    '...kkrrrrrrkk...',
    '..kddrrrrrrddk..',
    '..kddyyyyyyddk..',
    '..kddykGGkyddk..',
    '..kdddyyyydddk..',
    '...kddddddddk...',
    '...kddkddkddk...',
    '...kddk..kddk...',
    '...kkk....kkk...',
    '................',
  ];

  const SKEL = [
    '....kkkkkk....',
    '...kSSSSSSk...',
    '...kSkSSkSk...',
    '...kSSSSSSk...',
    '....kSkkSk....',
    '.....kSSk.....',
    '..kkkSSSSkkk..',
    '.kSSkSSSSkSSk.',
    '.kSk.kSSk.kSk.',
    '.kk..kSSk..kk.',
    '.....kSSk.....',
    '....kSkkSk....',
    '....kSk..kSk..',
    '...kSk....kSk.',
    '...kk......kk.',
  ];

  const WOLF = [
    '....................',
    '..kk...........kk...',
    '.klmk.........klmk..',
    '.kllmk.......klllmk.',
    '..klllkkkkkkklllllk.',
    '..klllllllllllllllk.',
    '...kllllllllllllmk..',
    '....kllllllllllRkk..',
    '.....kllllllllllk...',
    '......kllllllllkk...',
    '.....kmk...kmk......',
    '.....kk....kk.......',
  ].map(r => (r + '....................').slice(0, 20));

  const MAGE = [
    '....kkkkkk....',
    '...kPPPPPPk...',
    '..kPPPPPPPPk..',
    '..kPPPPPPPPk..',
    '..kPkkkkkkPk..',
    '..kPkkGGkkPk..',
    '..kPPPkkPPk...',
    '..kPPPPPPPPk..',
    '..kPPPPPPPPPk.',
    '..kPPPPPPPPPPk',
    '..kPPPPPPPPPPk',
    '..kPPPPPPPPk..',
    '..kPPPPPPPPk..',
    '..kPPkkkkPPk..',
    '..kPPk..kPPk..',
    '...kk....kk...',
  ];

  const GOLEM = [
    '....................',
    '......kkkkkkkk......',
    '....kkllllllllkk....',
    '...kllllllllllllk...',
    '..kllkllllllllkllk..',
    '..kllkllOOllllkllk..',
    '..klllllOOllllllllk.',
    '..klllllllllllllllk.',
    '.klllklllllllllkllk.',
    '.klllkllOOOllllkllk.',
    '.klllkllOOOllllkllk.',
    '.kllllllllllllllllk.',
    '..kllllllllllllllk..',
    '..kllklllllllllkllk.',
    '..kllklllllllllkllk.',
    '...klklllllllllkllk.',
    '...klklllllllllkkk..',
    '...kkklllllllllk....',
    '.....kllkkkklllk....',
    '.....kllk..klllk....',
    '.....kkkk..kkkkk....',
  ];

  // ---------- 图标 ----------
  const I_SWORD = [
    '..............',
    '...........kk.',
    '..........kwk.',
    '.........kwlk.',
    '........kwlk..',
    '.......kwlk...',
    '..k...kwlk....',
    '..kk.kwlk.....',
    '...kkwlk......',
    '....kyk.......',
    '...kykyk......',
    '..kdk.kyk.....',
    '.kdk...kk.....',
    'kk............',
  ];
  const I_DAGGER = [
    '..............',
    '.........kk...',
    '........kwk...',
    '.......kwlk...',
    '......kwlk....',
    '.....kwlk.....',
    '....kwlk......',
    '...kyyk.......',
    '..kdkyk.......',
    '.kdk..kk......',
    'kk............',
    '..............',
    '..............',
    '..............',
  ];
  const I_HAMMER = [
    '..............',
    '...kkkkkkkk...',
    '..kmmmmmmmmk..',
    '..kmyyyyyymk..',
    '..kmyyyyyymk..',
    '..kmmmmmmmmk..',
    '...kkkkdkkk...',
    '......kdk.....',
    '......kdk.....',
    '......kdk.....',
    '......kdk.....',
    '......kkk.....',
    '..............',
    '..............',
  ];
  const I_STAFF = [
    '..............',
    '.......kkk....',
    '......kcGck...',
    '.....kcGGGck..',
    '......kcGck...',
    '.......kkk....',
    '......kdk.....',
    '......kdk.....',
    '.....kdk......',
    '.....kdk......',
    '....kdk.......',
    '....kdk.......',
    '...kkk........',
    '..............',
  ];
  const I_BOW = [
    '..............',
    '....kkkk......',
    '...kyk..k.....',
    '..kyk....k....',
    '..kyk..k.k....',
    '..kyk...kk....',
    '..kyk..k.kk...',
    '..kyk.k...k...',
    '..kyk.k...k...',
    '..kykk....k...',
    '..kyk.....k...',
    '...kyk...k....',
    '....kkkk......',
    '..............',
  ];
  const I_WHIP = [
    '..............',
    '..........kk..',
    '.........kdk..',
    '........kdk...',
    '.......kdk....',
    '......kdk.....',
    '.....kdk......',
    '....kdk.......',
    '...kdk........',
    '..kdk.........',
    '.kyyk.........',
    'kykdkk........',
    'kk..kyk.......',
    '.....kk.......',
  ];
  const I_HELM = [
    '..........',
    '...kkkk...',
    '..kllllk..',
    '.klyyyylk.',
    '.klcccc lk.',
    '.kllllllk.',
    '..kllllk..',
    '...kkkk...',
    '..........',
    '..........',
  ];
  const I_CHEST = [
    '..........',
    '..kkkkkk..',
    '.kddddddk.',
    'kddyyyyddk',
    'kddyGGyddk',
    'kdddyydddk',
    'kddddddddk',
    'kddddddddk',
    '.kkkkkkkk.',
    '..........',
  ];
  const I_BOOTS = [
    '..........',
    '..........',
    '..kkkk....',
    '..kddk....',
    '..kddk....',
    '..kddkkk..',
    '..kddddkk.',
    '..kkkkkkk.',
    '..........',
    '..........',
  ];

  // ---------- 程序化贴图 ----------
  function rng(seed) {
    let s = seed >>> 0;
    return function () {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
  }

  function makeFloor(kind, seed) {
    const c = cv(48, 48), g = c.getContext('2d'), r = rng(seed);
    const base = kind === 'cellar' ? '#2c2635' : kind === 'forest' ? '#24301f' : '#33201c';
    g.fillStyle = base; g.fillRect(0, 0, 48, 48);
    // 石块
    const stone = kind === 'cellar' ? ['#342d40', '#393246', '#2e2739']
      : kind === 'forest' ? ['#2c3a24', '#314028', '#26321f']
        : ['#3c2621', '#442b25', '#2e1c18'];
    for (let y = 0; y < 48; y += 12) {
      for (let x = 0; x < 48; x += 12) {
        const o = (Math.floor(y / 12) % 2) * 6;
        g.fillStyle = stone[(r() * stone.length) | 0];
        g.fillRect(x + o - 6, y, 11, 11);
      }
    }
    // 纹理噪点
    for (let i = 0; i < 90; i++) {
      g.fillStyle = r() > 0.5 ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.18)';
      g.fillRect((r() * 48) | 0, (r() * 48) | 0, 1, 1);
    }
    if (kind === 'forest') {
      for (let i = 0; i < 14; i++) {
        g.fillStyle = r() > 0.5 ? '#3c5a2c' : '#2f4a24';
        const x = (r() * 46) | 0, y = (r() * 46) | 0;
        g.fillRect(x, y, 1, 2); g.fillRect(x + 1, y + 1, 1, 2);
      }
    }
    if (kind === 'lava') {
      for (let i = 0; i < 3; i++) {
        let x = (r() * 44) | 0, y = (r() * 44) | 0;
        for (let s = 0; s < 5; s++) {
          g.fillStyle = s < 2 ? '#ff8a3c' : '#c1451f';
          g.fillRect(x, y, 2, 1);
          x += (r() * 3 - 1) | 0; y += 1;
        }
      }
    }
    if (kind === 'cellar') {
      for (let i = 0; i < 10; i++) {
        g.fillStyle = 'rgba(0,0,0,0.25)';
        g.fillRect((r() * 48) | 0, (r() * 48) | 0, 2, 1);
      }
    }
    return c;
  }

  function makeWall(kind) {
    const c = cv(32, 32), g = c.getContext('2d'), r = rng(7);
    const base = kind === 'cellar' ? '#171320' : kind === 'forest' ? '#131a12' : '#1c1010';
    g.fillStyle = base; g.fillRect(0, 0, 32, 32);
    for (let y = 0; y < 32; y += 8) {
      for (let x = -8; x < 32; x += 16) {
        const o = (y / 8) % 2 ? 8 : 0;
        g.fillStyle = kind === 'cellar' ? (y < 8 ? '#312a3e' : '#2a2434')
          : kind === 'forest' ? (y < 8 ? '#243021' : '#1d271a')
            : (y < 8 ? '#2e1b17' : '#281613');
        g.fillRect(x + o, y, 15, 7);
        g.fillStyle = 'rgba(0,0,0,0.35)';
        g.fillRect(x + o, y + 7, 15, 1);
      }
    }
    for (let i = 0; i < 40; i++) {
      g.fillStyle = r() > 0.6 ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.2)';
      g.fillRect((r() * 32) | 0, (r() * 32) | 0, 1, 1);
    }
    // 顶部高光
    g.fillStyle = 'rgba(255,255,255,0.05)'; g.fillRect(0, 0, 32, 1);
    return c;
  }

  function makeTorch() {
    const c = cv(12, 24), g = c.getContext('2d');
    g.fillStyle = '#2a2333'; g.fillRect(5, 8, 2, 14);
    g.fillStyle = '#4a3f57'; g.fillRect(4, 20, 4, 4);
    g.fillStyle = '#d97a2b'; g.fillRect(4, 3, 4, 5);
    g.fillStyle = '#ffb347'; g.fillRect(5, 1, 2, 6);
    g.fillStyle = '#ffe9a8'; g.fillRect(5, 4, 1, 3);
    g.fillStyle = 'rgba(255,150,60,0.5)'; g.fillRect(3, 2, 6, 8);
    return c;
  }

  function makeBones() {
    const c = cv(20, 12), g = c.getContext('2d');
    g.fillStyle = '#c9b28a';
    g.fillRect(2, 6, 10, 2); g.fillRect(1, 5, 2, 4); g.fillRect(12, 5, 2, 4);
    g.fillStyle = '#e8dcc0';
    g.beginPath(); g.arc(16, 5, 3, 0, 7); g.fill();
    g.fillStyle = '#120e18'; g.fillRect(15, 4, 1, 1); g.fillRect(18, 4, 1, 1);
    g.fillStyle = 'rgba(0,0,0,0.4)'; g.fillRect(2, 9, 12, 1);
    return c;
  }

  function makeRock() {
    const c = cv(16, 12), g = c.getContext('2d');
    g.fillStyle = '#2a2333';
    g.beginPath(); g.moveTo(1, 11); g.lineTo(4, 3); g.lineTo(10, 1); g.lineTo(15, 6); g.lineTo(13, 11); g.closePath(); g.fill();
    g.fillStyle = '#3a3245';
    g.beginPath(); g.moveTo(4, 4); g.lineTo(9, 2); g.lineTo(13, 6); g.lineTo(8, 7); g.closePath(); g.fill();
    g.fillStyle = 'rgba(255,255,255,0.06)'; g.fillRect(5, 2, 3, 1);
    return c;
  }

  function makeMushroom() {
    const c = cv(10, 12), g = c.getContext('2d');
    g.fillStyle = '#d8d0c0'; g.fillRect(4, 6, 2, 5);
    g.fillStyle = '#7a4b9c'; g.beginPath(); g.ellipse(5, 6, 5, 4, 0, Math.PI, 0); g.fill();
    g.fillStyle = '#b07de0'; g.fillRect(3, 4, 1, 1); g.fillRect(6, 5, 1, 1);
    return c;
  }

  function makeGlow() {
    const c = cv(128, 128), g = c.getContext('2d');
    const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    gr.addColorStop(0, 'rgba(255,255,255,1)');
    gr.addColorStop(0.25, 'rgba(255,255,255,0.55)');
    gr.addColorStop(0.6, 'rgba(255,255,255,0.16)');
    gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
    return c;
  }

  // 新月形刀光
  function makeSlash() {
    const S = 128, c = cv(S, S), g = c.getContext('2d');
    const cx = 30, cy = 64;
    for (let i = 0; i < 220; i++) {
      const t = i / 220;
      const a0 = -1.05 + t * 2.1;
      const r0 = 62 + Math.sin(t * Math.PI) * 16;
      const thick = 2 + Math.sin(t * Math.PI) * 12;
      g.strokeStyle = 'rgba(255,255,255,' + (0.06 + Math.sin(t * Math.PI) * 0.5).toFixed(3) + ')';
      g.lineWidth = thick;
      g.beginPath();
      g.arc(cx, cy, r0, a0 - 0.02, a0 + 0.02);
      g.stroke();
    }
    return c;
  }

  function makeRing() {
    const c = cv(128, 128), g = c.getContext('2d');
    g.strokeStyle = 'rgba(255,255,255,0.9)'; g.lineWidth = 6;
    g.beginPath(); g.arc(64, 64, 58, 0, 7); g.stroke();
    g.strokeStyle = 'rgba(255,255,255,0.25)'; g.lineWidth = 12;
    g.beginPath(); g.arc(64, 64, 54, 0, 7); g.stroke();
    return c;
  }

  function makeGem() {
    const c = cv(12, 12), g = c.getContext('2d');
    g.fillStyle = '#ffffff';
    g.beginPath(); g.moveTo(6, 0); g.lineTo(11, 5); g.lineTo(6, 11); g.lineTo(1, 5); g.closePath(); g.fill();
    g.fillStyle = 'rgba(0,0,0,0.18)';
    g.beginPath(); g.moveTo(6, 0); g.lineTo(11, 5); g.lineTo(6, 6); g.closePath(); g.fill();
    return c;
  }

  function makeCrown() {
    const c = cv(20, 10), g = c.getContext('2d');
    g.fillStyle = '#e0a93b';
    g.beginPath(); g.moveTo(1, 9); g.lineTo(1, 3); g.lineTo(5, 6); g.lineTo(10, 1); g.lineTo(15, 6); g.lineTo(19, 3); g.lineTo(19, 9); g.closePath(); g.fill();
    g.fillStyle = '#f7d47a'; g.fillRect(2, 8, 16, 1);
    g.fillStyle = '#e8453c'; g.fillRect(9, 5, 2, 2);
    return c;
  }

  function makeChestIcon(open) {
    const c = cv(24, 20), g = c.getContext('2d');
    g.fillStyle = '#5a3a22'; g.fillRect(2, 7, 20, 11);
    g.fillStyle = '#7a4f2e'; g.fillRect(2, 7, 20, 2);
    g.fillStyle = '#e0a93b'; g.fillRect(10, 10, 4, 5); g.fillRect(2, 7, 20, 1);
    if (open) { g.fillStyle = '#2a1c12'; g.fillRect(3, 4, 18, 5); }
    else { g.fillStyle = '#6b4527'; g.fillRect(2, 3, 20, 5); g.fillStyle = '#e0a93b'; g.fillRect(10, 6, 4, 3); }
    return c;
  }

  const CHARS = {
    hero: { rows: HERO, sheet: true },
    skel: { rows: SKEL, sheet: true },
    wolf: { rows: WOLF, sheet: true },
    mage: { rows: MAGE, sheet: true },
    golem: { rows: GOLEM, sheet: true },
  };

  const ICONS = {
    w_blade: I_SWORD, w_dagger: I_DAGGER, w_hammer: I_HAMMER,
    w_staff: I_STAFF, w_bow: I_BOW, w_whip: I_WHIP,
    slot_helm: I_HELM, slot_chest: I_CHEST, slot_boots: I_BOOTS,
  };

  function makeAll(scene) {
    const T = scene.textures;
    const add = (key, canvas) => { if (!T.exists(key)) T.addCanvas(key, canvas); };

    Object.keys(CHARS).forEach(k => {
      const a = drawASCII(CHARS[k].rows);
      add(k, a);
      add(k + '_walk', walkFrame(a));
    });

    Object.keys(ICONS).forEach(k => add(k, drawASCII(ICONS[k])));

    ['cellar', 'forest', 'lava'].forEach((z, i) => {
      add('floor_' + z, makeFloor(z, 100 + i));
      add('floor2_' + z, makeFloor(z, 200 + i));
      add('wall_' + z, makeWall(z));
    });

    add('torch', makeTorch());
    add('bones', makeBones());
    add('rock', makeRock());
    add('mushroom', makeMushroom());
    add('glow', makeGlow());
    add('slash', makeSlash());
    add('ring', makeRing());
    add('gem', makeGem());
    add('crown', makeCrown());
    add('chest_icon', makeChestIcon(false));

    // 粒子
    const spark = cv(4, 4), sg = spark.getContext('2d');
    sg.fillStyle = '#ffffff'; sg.fillRect(1, 0, 2, 4); sg.fillRect(0, 1, 4, 2);
    add('spark', spark);

    const dust = cv(4, 4), dg = dust.getContext('2d');
    dg.fillStyle = 'rgba(255,255,255,0.8)'; dg.fillRect(0, 0, 3, 3);
    add('dust', dust);

    const px = cv(2, 2), pg = px.getContext('2d');
    pg.fillStyle = '#ffffff'; pg.fillRect(0, 0, 2, 2);
    add('px', px);

    const shadow = cv(48, 20), sh = shadow.getContext('2d');
    const grd = sh.createRadialGradient(24, 10, 0, 24, 10, 24);
    grd.addColorStop(0, 'rgba(0,0,0,0.55)');
    grd.addColorStop(1, 'rgba(0,0,0,0)');
    sh.fillStyle = grd; sh.fillRect(0, 0, 48, 20);
    add('shadow', shadow);

    // 装备图标（武器通用外观）
    add('beam', (() => {
      const c = cv(16, 64), g = c.getContext('2d');
      const gr = g.createLinearGradient(0, 0, 0, 64);
      gr.addColorStop(0, 'rgba(255,255,255,0)');
      gr.addColorStop(0.7, 'rgba(255,220,140,0.5)');
      gr.addColorStop(1, 'rgba(255,240,200,0.95)');
      g.fillStyle = gr; g.fillRect(6, 0, 4, 64);
      return c;
    })());
  }

  window.ART = { makeAll, cv, drawASCII, PAL, CHARS, ICONS };
})();
