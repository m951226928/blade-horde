(() => {
  'use strict';

  // ==================== DOM ====================
  const $ = (id) => document.getElementById(id);
  const canvas = $('game');
  const ctx = canvas.getContext('2d');

  const hud = $('hud');
  const xpFill = $('xp-fill');
  const levelBadge = $('level-badge');
  const timerEl = $('timer');
  const hpFill = $('hp-fill');
  const hpText = $('hp-text');
  const killEl = $('kill-count');
  const stageNumEl = $('stage-num');
  const comboEl = $('combo');
  const announceEl = $('announce');
  const bossBar = $('boss-bar');
  const bossName = $('boss-name');
  const bossHpText = $('boss-hp-text');
  const bossHpFill = $('boss-hp-fill');

  const startScreen = $('start-screen');
  const levelupScreen = $('levelup-screen');
  const pauseScreen = $('pause-screen');
  const gameoverScreen = $('gameover-screen');
  const upgradeCards = $('upgrade-cards');
  const levelupLevel = $('levelup-level');
  const bestScoreEl = $('best-score');
  const muteBtn = $('mute-btn');
  const pauseBtn = $('pause-btn');

  // ==================== Constants ====================
  const TAU = Math.PI * 2;
  const WORLD = 1900;
  const MAX_ENEMIES = 650;
  const MAX_PARTICLES = 900;
  const MAX_GEMS = 420;
  const FRENZY_COMBO = 30;
  const BEST_KEY = 'blade_horde_best';
  const MUTE_KEY = 'blade_horde_muted';
  const STAGE_WARMUP = 26;
  const STAGE_CLEAR_TIME = 20;
  const BOSS_INTERVAL = 5;
  const FREEZE_TIME = 1.6;
  const STAGE_NAMES = ['熔岩火山 · 火焰世界', '极寒冰原 · 冰霜世界', '血月深渊 · 恶魔世界'];
  const BOSS_LIST = [
    { name: '熔岩领主', color: '#ff8c3a', color2: '#a63a00', skill: 'burn' },
    { name: '冰霜领主', color: '#6fd8ff', color2: '#1d6fa8', skill: 'freeze' },
    { name: '恶魔领主', color: '#c26bff', color2: '#4b1a8a', skill: 'summon' },
  ];
  const STAGE_THEMES = [
    ['rgba(255,90,30,0.11)', 'rgba(255,50,60,0.09)'],
    ['rgba(40,160,255,0.11)', 'rgba(110,190,255,0.08)'],
    ['rgba(160,60,255,0.11)', 'rgba(255,60,150,0.08)'],
  ];
  const DIFFICULTIES = {
    easy: { name: '轻松', dmgMul: 0.8, hpMul: 0.9 },
    normal: { name: '标准', dmgMul: 1.15, hpMul: 1.0 },
    hard: { name: '困难', dmgMul: 1.85, hpMul: 1.32 },
  };
  const DROP_TYPES = {
    shield: { color: '#5fdcff', glow: 'rgba(80,200,255,0.28)' },
    turret: { color: '#ffb347', glow: 'rgba(255,170,60,0.28)' },
    heal: { color: '#7dffa8', glow: 'rgba(110,255,160,0.26)' },
    magnet: { color: '#c49bff', glow: 'rgba(180,130,255,0.26)' },
    bomb: { color: '#ffd447', glow: 'rgba(255,210,70,0.3)' },
  };

  const STATE = { MENU: 0, PLAYING: 1, LEVELUP: 2, PAUSED: 3, GAMEOVER: 4 };

  // ==================== Canvas sizing ====================
  let W = window.innerWidth;
  let H = window.innerHeight;
  let DPR = Math.min(window.devicePixelRatio || 1, 2);
  let zoom = 1;

  function computeZoom() {
    zoom = Math.max(0.7, Math.min(1.3, Math.min(W / 950, H / 620)));
  }

  function resize() {
    W = window.innerWidth;
    H = window.innerHeight;
    DPR = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(W * DPR);
    canvas.height = Math.round(H * DPR);
    canvas.style.width = W + 'px';
    canvas.style.height = H + 'px';
    computeZoom();
  }

  resize();
  window.addEventListener('resize', resize);

  // ==================== Utils ====================
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

  // ==================== Game state ====================
  let state = STATE.MENU;
  let time = 0;
  let kills = 0;
  let score = 0;
  let combo = 0;
  let comboTimer = 0;
  let bestCombo = 0;
  let shake = 0;
  let flash = 0;
  let flashColor = '255,255,255';
  let hitstop = 0;
  let slowmo = 0;

  const camera = { x: 0, y: 0 };
  let player = null;
  let enemies = [];
  let bullets = [];
  let gems = [];
  let particles = [];
  let texts = [];
  let novas = [];
  let effects = [];
  let shouts = [];
  let drops = [];
  let turrets = [];
  let activeBoss = null;

  let nextId = 1;
  let spawnAcc = 0;
  let waveTimer = 0;
  let eliteTimer = 0;
  let stage = 1;
  let stageTimer = 0;
  let bossSpawned = false;
  let giantTimer = 0;
  let orbTimer = 0;
  let bossDropTimer = 8;
  let hazards = [];
  let difficulty = 'normal';
  let upgradeLevels = {};
  let pendingLevelUps = 0;
  let currentChoices = [];

  // ==================== Sound (WebAudio synth) ====================
  const Sound = (() => {
    let ctxA = null;
    let master = null;
    let muted = localStorage.getItem(MUTE_KEY) === '1';
    const lastPlayed = {};

    function ensure() {
      if (ctxA) return true;
      try {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return false;
        ctxA = new AC();
        master = ctxA.createGain();
        master.gain.value = muted ? 0 : 0.32;
        master.connect(ctxA.destination);
      } catch (err) {
        ctxA = null;
        return false;
      }
      return true;
    }

    function prepare() {
      if (ensure() && ctxA.state === 'suspended') {
        ctxA.resume().catch(() => {});
      }
    }

    function setMuted(m) {
      muted = m;
      try { localStorage.setItem(MUTE_KEY, m ? '1' : '0'); } catch (err) {}
      if (master) master.gain.value = m ? 0 : 0.32;
    }

    function toggleMute() {
      setMuted(!muted);
      return muted;
    }

    function osc(type, f0, f1, dur, vol, delay) {
      const t = ctxA.currentTime + (delay || 0);
      const o = ctxA.createOscillator();
      const g = ctxA.createGain();
      o.type = type;
      o.frequency.setValueAtTime(f0, t);
      if (f1 && f1 !== f0) {
        o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
      }
      g.gain.setValueAtTime(vol, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g);
      g.connect(master);
      o.start(t);
      o.stop(t + dur + 0.03);
    }

    function noiseBurst(dur, vol, freq, q, delay) {
      const t = ctxA.currentTime + (delay || 0);
      const len = Math.max(1, Math.floor(ctxA.sampleRate * dur));
      const buf = ctxA.createBuffer(1, len, ctxA.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        d[i] = (Math.random() * 2 - 1) * (1 - i / len);
      }
      const src = ctxA.createBufferSource();
      src.buffer = buf;
      const f = ctxA.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = freq;
      f.Q.value = q || 0.8;
      const g = ctxA.createGain();
      g.gain.setValueAtTime(vol, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      src.connect(f);
      f.connect(g);
      g.connect(master);
      src.start(t);
    }

    function voice(f0, f1, dur, vol, delay) {
      const t = ctxA.currentTime + (delay || 0);
      const o = ctxA.createOscillator();
      o.type = 'sawtooth';
      o.frequency.setValueAtTime(f0, t);
      o.frequency.linearRampToValueAtTime(f1, t + dur * 0.35);
      o.frequency.linearRampToValueAtTime(f0 * 0.82, t + dur);
      const f = ctxA.createBiquadFilter();
      f.type = 'bandpass';
      f.frequency.value = f0 * 2.6;
      f.Q.value = 1.4;
      const g = ctxA.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(vol, t + 0.05);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(f);
      f.connect(g);
      g.connect(master);
      o.start(t);
      o.stop(t + dur + 0.03);
    }

    const gaps = { shoot: 55, hit: 45, kill: 40, zap: 90, nova: 70, hurt: 220, levelup: 200, boss: 500, elite: 300, horn: 400, streak: 150, click: 40, gameover: 500, shout: 250, cheer: 700, shield: 200, turret: 150, heal: 200, warp: 180, bomb: 350, fire: 220, freeze: 300, summon: 300 };

    function play(name) {
      if (muted) return;
      if (!ensure()) return;
      const now = performance.now();
      const gap = gaps[name] || 50;
      if (lastPlayed[name] && now - lastPlayed[name] < gap) return;
      lastPlayed[name] = now;
      switch (name) {
        case 'shoot':
          osc('triangle', 920, 520, 0.06, 0.055, 0);
          break;
        case 'hit':
          osc('square', 300, 140, 0.05, 0.045, 0);
          break;
        case 'kill':
          noiseBurst(0.08, 0.12, 1200, 0.8, 0);
          osc('sine', 420, 170, 0.08, 0.07, 0);
          break;
        case 'nova':
          noiseBurst(0.3, 0.3, 800, 0.8, 0);
          osc('sine', 150, 42, 0.35, 0.24, 0);
          break;
        case 'hurt':
          osc('sawtooth', 180, 68, 0.22, 0.2, 0);
          noiseBurst(0.12, 0.18, 500, 0.8, 0);
          break;
        case 'levelup':
          [523, 659, 784, 1046].forEach((f, i) => osc('triangle', f, f, 0.16, 0.14, i * 0.07));
          break;
        case 'zap':
          noiseBurst(0.12, 0.15, 3800, 2, 0);
          osc('sawtooth', 1600, 300, 0.12, 0.07, 0);
          break;
        case 'boss':
          osc('sawtooth', 110, 55, 0.9, 0.22, 0);
          osc('sawtooth', 82, 41, 0.9, 0.18, 0.15);
          break;
        case 'elite':
          osc('triangle', 660, 330, 0.35, 0.16, 0);
          osc('triangle', 990, 495, 0.35, 0.1, 0.1);
          break;
        case 'horn':
          osc('sawtooth', 196, 147, 0.6, 0.18, 0);
          osc('sawtooth', 147, 110, 0.6, 0.14, 0.2);
          break;
        case 'streak':
          [660, 880, 1100].forEach((f, i) => osc('square', f, f, 0.08, 0.07, i * 0.05));
          break;
        case 'click':
          osc('triangle', 700, 900, 0.06, 0.09, 0);
          break;
        case 'gameover':
          [392, 330, 262, 196].forEach((f, i) => osc('triangle', f, f, 0.4, 0.15, i * 0.18));
          break;
        case 'shout':
          voice(360, 560, 0.3, 0.17, 0);
          voice(540, 720, 0.2, 0.06, 0.02);
          noiseBurst(0.14, 0.1, 2000, 1.4, 0);
          break;
        case 'cheer':
          noiseBurst(0.9, 0.2, 2400, 0.6, 0);
          voice(330, 470, 0.55, 0.11, 0);
          voice(430, 590, 0.6, 0.09, 0.07);
          voice(300, 420, 0.75, 0.1, 0.14);
          voice(520, 680, 0.45, 0.07, 0.2);
          break;
        case 'shield':
          osc('triangle', 520, 1040, 0.26, 0.16, 0);
          osc('sine', 780, 1560, 0.3, 0.1, 0.05);
          break;
        case 'turret':
          osc('square', 300, 520, 0.12, 0.13, 0);
          noiseBurst(0.08, 0.12, 1600, 1.2, 0);
          break;
        case 'heal':
          [523, 659, 784].forEach((f, i) => osc('triangle', f, f, 0.14, 0.13, i * 0.06));
          break;
        case 'warp':
          osc('sine', 220, 920, 0.3, 0.14, 0);
          noiseBurst(0.2, 0.1, 2600, 1.2, 0);
          break;
        case 'bomb':
          noiseBurst(0.55, 0.36, 700, 0.8, 0);
          osc('sine', 130, 30, 0.6, 0.3, 0);
          osc('sawtooth', 160, 40, 0.4, 0.16, 0);
          break;
        case 'fire':
          noiseBurst(0.4, 0.22, 900, 0.8, 0);
          osc('sawtooth', 220, 70, 0.32, 0.12, 0);
          break;
        case 'freeze':
          osc('sine', 1200, 400, 0.45, 0.14, 0);
          osc('triangle', 900, 250, 0.5, 0.1, 0.05);
          noiseBurst(0.25, 0.1, 5000, 2, 0);
          break;
        case 'summon':
          osc('sawtooth', 140, 90, 0.5, 0.16, 0);
          osc('sawtooth', 200, 120, 0.4, 0.1, 0.12);
          noiseBurst(0.3, 0.14, 600, 0.8, 0);
          break;
        default:
          break;
      }
    }

    return {
      prepare,
      play,
      toggleMute,
      isMuted: () => muted,
    };
  })();

  const sfx = (name) => Sound.play(name);

  // ==================== FX helpers ====================
  function flashScreen(r, g, b, amt) {
    flashColor = r + ',' + g + ',' + b;
    flash = Math.max(flash, amt);
  }

  let announceTimeout = 0;
  function announce(text) {
    announceEl.textContent = text;
    announceEl.classList.remove('show');
    // force reflow to restart the CSS animation
    void announceEl.offsetWidth;
    announceEl.classList.add('show');
    clearTimeout(announceTimeout);
    announceTimeout = setTimeout(() => announceEl.classList.remove('show'), 1800);
  }

  function pushParticle(p) {
    if (particles.length >= MAX_PARTICLES) particles.splice(0, particles.length - MAX_PARTICLES + 1);
    particles.push(p);
  }

  function burst(x, y, color, count, size) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * TAU;
      const sp = 60 + Math.random() * 260;
      pushParticle({
        x, y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        life: 0.28 + Math.random() * 0.32,
        maxLife: 0.6,
        size: (1.5 + Math.random() * 3) * (0.8 + size * 0.04),
        color,
        drag: 4,
      });
    }
  }

  function addText(x, y, str, crit, color) {
    if (texts.length > 70) texts.shift();
    texts.push({
      x: x + (Math.random() - 0.5) * 14,
      y,
      str: String(str),
      life: 0.65,
      maxLife: 0.65,
      crit: !!crit,
      color: color || '',
      vy: crit ? -72 : -56,
      vx: (Math.random() - 0.5) * 30,
    });
  }

  function addShout(x, y, str) {
    shouts.push({ x, y, str: String(str), life: 1.5, maxLife: 1.5, vy: -42 });
  }

  function updateShouts(dt) {
    for (let i = shouts.length - 1; i >= 0; i--) {
      const s = shouts[i];
      s.y += s.vy * dt;
      s.life -= dt;
      if (s.life <= 0) shouts.splice(i, 1);
    }
  }

  const SHOUT_LINES = ['大宝不行？那就喊出来！', '大宝说不行？偏要赢给你看！', '大宝不行！冲啊！', '大宝不行？用飞刃说话！'];
  let shoutTimer = 8;

  function updateShout(dt) {
    shoutTimer -= dt;
    if (shoutTimer > 0 || state !== STATE.PLAYING) return;
    shoutTimer = 10 + Math.random() * 5;
    const line = SHOUT_LINES[Math.floor(Math.random() * SHOUT_LINES.length)];
    announce(line);
    addShout(player.x, player.y - 54, line);
    sfx('cheer');
    flashScreen(255, 215, 120, 0.1);
  }

  function addNova(x, y, maxR, dmg, color, freeze) {
    novas.push({ x, y, r: 8, maxR, dmg, age: 0, dur: 0.38, hit: new Set(), color, freeze: !!freeze });
  }

  function addLightning(x1, y1, x2, y2) {
    const points = [{ x: x1, y: y1 }];
    const segs = 5;
    const dx = x2 - x1;
    const dy = y2 - y1;
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len;
    const ny = dx / len;
    for (let i = 1; i < segs; i++) {
      const t = i / segs;
      const off = (Math.random() * 2 - 1) * 16;
      points.push({ x: x1 + dx * t + nx * off, y: y1 + dy * t + ny * off });
    }
    points.push({ x: x2, y: y2 });
    effects.push({ points, life: 0.16, maxLife: 0.16 });
    for (let i = 0; i < 4; i++) {
      const a = Math.random() * TAU;
      const sp = 40 + Math.random() * 120;
      pushParticle({ x: x2, y: y2, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 0.25, maxLife: 0.25, size: 3, color: '#9fd8ff', drag: 3 });
    }
  }

  // ==================== Upgrades ====================
  const UPGRADES = [
    { id: 'dmg', name: '飞刃精通', desc: '飞刃伤害 +25%', max: 8, kind: 'stat', tags: ['blade', 'projectile'], apply(st) { st.damage *= 1.25; } },
    { id: 'rate', name: '疾速连射', desc: '攻击速度 +20%', max: 8, kind: 'stat', tags: ['blade', 'speed'], apply(st) { st.fireRate *= 1.2; } },
    { id: 'multi', name: '多重飞刃', desc: '每次射出的飞刃 +1', max: 6, kind: 'stat', tags: ['blade', 'projectile'], apply(st) { st.projectiles += 1; } },
    { id: 'pierce', name: '贯穿之刃', desc: '飞刃穿透 +1', max: 4, kind: 'stat', tags: ['blade', 'projectile', 'pierce'], apply(st) { st.pierce += 1; } },
    { id: 'orbit', name: '环刃护体', desc: '环绕飞刃 +1，旋转伤害提升', max: 5, kind: 'skill', tags: ['blade', 'aoe', 'orbit'], apply(st) { st.orbit += 1; st.orbitDamage *= 1.15; } },
    { id: 'lightning', name: '雷霆链', desc: '定时释放连锁闪电', max: 4, kind: 'skill', tags: ['lightning', 'chain'], apply(st) { st.lightning += 1; } },
    { id: 'explode', name: '爆裂收割', desc: '击杀敌人有概率引发爆炸', max: 5, kind: 'trigger', tags: ['fire', 'aoe', 'onKill'], apply(st) { st.explode += 1; } },
    { id: 'magnet', name: '磁力吸取', desc: '经验拾取范围 +45%', max: 5, kind: 'stat', tags: ['pickup', 'range'], apply(st) { st.pickupRadius *= 1.45; } },
    { id: 'speed', name: '迅捷步伐', desc: '移动速度 +12%', max: 5, kind: 'stat', tags: ['move', 'speed'], apply(st) { st.speed *= 1.12; } },
    { id: 'hp', name: '生命强化', desc: '生命上限 +25 并回复 25', max: 5, kind: 'stat', tags: ['hp', 'survive'], apply(st, p) { st.maxHp += 25; p.hp = Math.min(st.maxHp, p.hp + 25); } },
    { id: 'lifesteal', name: '嗜血', desc: '每次击杀回复 1 点生命', max: 4, kind: 'stat', tags: ['heal', 'onKill'], apply(st) { st.lifesteal += 1; } },
    { id: 'crit', name: '致命一击', desc: '暴击率 +8%，暴击伤害 +15%', max: 5, kind: 'stat', tags: ['crit', 'blade'], apply(st) { st.crit += 0.08; st.critMult += 0.15; } },
    { id: 'giant', name: '巨型飞刃', desc: '飞刃体积 +22%，伤害 +10%', max: 4, kind: 'stat', tags: ['blade', 'projectile', 'size'], apply(st) { st.projSize *= 1.22; st.damage *= 1.1; } },
    { id: 'xp', name: '经验增幅', desc: '经验获取 +30%', max: 4, kind: 'stat', tags: ['xp', 'growth'], apply(st) { st.xpGain += 0.3; } },
    { id: 'regen', name: '愈合', desc: '每秒回复 1 点生命', max: 4, kind: 'stat', tags: ['heal', 'survive'], apply(st) { st.regen += 1; } },
    { id: 'frost', name: '寒霜领域', desc: '周身寒气使范围内敌人减速（每级 +16% 减速）', max: 5, kind: 'skill', tags: ['ice', 'aoe', 'field'], apply(st) { st.frost += 1; } },
  ];

  // ==================== Variants ====================
  const VARIANTS = [
    {
      id: 'orbit_ring',
      name: '环刃',
      baseSkill: 'orbit',
      tags: ['blade', 'aoe', 'orbit'],
      desc: '飞刃改为环绕自身旋转，单次伤害降低但命中范围内全部敌人',
      rules: { projectileMode: 'orbit', hitAllInRadius: true, damageMul: 0.7 },
      unlock: { upgradeId: 'orbit', minLevel: 2 },
    },
    {
      id: 'lightning_frost',
      name: '冰雷链',
      baseSkill: 'lightning',
      tags: ['lightning', 'ice', 'chain'],
      desc: '雷霆链命中时冻结目标，对冻结目标伤害翻倍',
      rules: { chainFreeze: true, bonusVsFrozen: 2.0 },
      unlock: { upgradeId: 'lightning', minLevel: 2, requires: ['frost'] },
    },
    {
      id: 'explode_frost',
      name: '冰爆',
      baseSkill: 'explode',
      tags: ['ice', 'aoe', 'onKill'],
      desc: '击杀爆炸改为冻结周围敌人，伤害减半',
      rules: { explodeElement: 'ice', explodeFreeze: true, damageMul: 0.5 },
      unlock: { upgradeId: 'explode', minLevel: 2, requires: ['frost'] },
    },
  ];

  function mergeTags(target, source) {
    if (!target || !source) return target;
    for (let i = 0; i < source.length; i++) {
      if (target.indexOf(source[i]) === -1) target.push(source[i]);
    }
    return target;
  }

  function hasVariant(playerRef, variantId) {
    return !!(playerRef && playerRef.stats && playerRef.stats.activeVariants && playerRef.stats.activeVariants.indexOf(variantId) !== -1);
  }

  function activateVariant(playerRef, variantId) {
    const v = VARIANTS.find((x) => x.id === variantId);
    if (!v || !playerRef) return false;
    const st = playerRef.stats;
    st.activeVariants = st.activeVariants.filter((id) => {
      if (id === variantId) return true;
      const other = VARIANTS.find((x) => x.id === id);
      return !other || other.baseSkill !== v.baseSkill;
    });
    if (st.activeVariants.indexOf(variantId) === -1) st.activeVariants.push(variantId);
    mergeTags(st.tags, v.tags);
    return true;
  }

  function canUnlockVariant(playerRef, v) {
    if (!playerRef || !v || !v.unlock) return false;
    if (hasVariant(playerRef, v.id)) return false;
    const lv = upgradeLevels[v.unlock.upgradeId] || 0;
    if (lv < (v.unlock.minLevel || 1)) return false;
    const reqs = v.unlock.requires || [];
    for (let i = 0; i < reqs.length; i++) {
      if ((upgradeLevels[reqs[i]] || 0) < 1) return false;
    }
    return true;
  }

  // ==================== Trigger event bus ====================
  const Triggers = {
    onHit: [],
    onKill: [],
    onCrit: [],
    onFreeze: [],
    onDamageTaken: [],
    onShieldGain: [],
    onSummon: [],
    onMagnet: [],
    onBomb: [],
  };

  function on(event, fn) {
    if (!Triggers[event]) Triggers[event] = [];
    Triggers[event].push(fn);
  }

  function fireTrigger(event, ctx) {
    const list = Triggers[event] || [];
    for (let i = 0; i < list.length; i++) list[i](ctx);
  }

  function calcDamage(base, attacker, target, tags) {
    let dmg = base;
    const st = attacker && attacker.stats ? attacker.stats : null;
    if (!st) return dmg;
    const tagList = tags || [];
    for (let i = 0; i < st.conditionalBonus.length; i++) {
      const cb = st.conditionalBonus[i];
      if (!cb) continue;
      let ok = false;
      if (cb.when === 'targetFrozen') ok = !!(target && target.frozen > 0);
      else if (cb.when === 'targetBoss') ok = !!(target && target.boss);
      else ok = tagList.indexOf(cb.when) !== -1;
      if (ok) dmg *= cb.dmgMul || 1;
    }
    if (st.activeVariants.length) {
      for (let i = 0; i < st.activeVariants.length; i++) {
        const vid = st.activeVariants[i];
        const v = VARIANTS.find((x) => x.id === vid);
        if (!v || !v.rules) continue;
        const r = v.rules;
        if (vid === 'lightning_frost') {
          if (tagList.indexOf('lightning') !== -1 && target && target.frozen > 0) dmg *= r.bonusVsFrozen || 2.0;
        } else if (vid === 'orbit_ring') {
          if (tagList.indexOf('orbit') !== -1) dmg *= r.damageMul || 1;
        } else if (vid === 'explode_frost') {
          if (tagList.indexOf('explode') !== -1) dmg *= r.damageMul || 1;
        }
      }
    }
    return dmg;
  }

  function applyFrozen(e, dur, source) {
    if (!e || e.dead) return;
    const t = e.boss ? Math.min(dur, 0.8) : dur;
    e.frozen = Math.max(e.frozen || 0, t);
    fireTrigger('onFreeze', { enemy: e, player: player, source: source || 'freeze' });
  }

  // ==================== Enemy types ====================
  const ENEMY_TYPES = {
    slime: { r: 13, hp: 14, speed: 82, dmg: 8, xp: 1, color: '#3ff0c8', color2: '#0c8f78', shape: 'circle' },
    runner: { r: 11, hp: 20, speed: 155, dmg: 10, xp: 2, color: '#ffb14d', color2: '#c45a12', shape: 'tri' },
    brute: { r: 23, hp: 75, speed: 58, dmg: 18, xp: 4, color: '#b07bff', color2: '#5b2ba8', shape: 'hex' },
    elite: { r: 31, hp: 420, speed: 78, dmg: 24, xp: 16, color: '#ffd447', color2: '#b07a00', shape: 'diamond', elite: true },
    giant: { r: 40, hp: 520, speed: 44, dmg: 26, xp: 14, color: '#7dffb0', color2: '#0e7a4d', shape: 'giant' },
    orb: { r: 16, hp: 55, speed: 150, dmg: 14, xp: 3, color: '#ff2d3d', color2: '#7a0010', shape: 'orb' },
    boss: { r: 56, hp: 1150, speed: 62, dmg: 46, xp: 70, color: '#ff4d6d', color2: '#8a0f2a', shape: 'boss', boss: true },
  };

  function isBossStage(s) {
    return s % BOSS_INTERVAL === 0;
  }

  function bossOrder(s) {
    return Math.max(0, Math.floor(s / BOSS_INTERVAL) - 1);
  }

  function bossDefForStage(s) {
    return BOSS_LIST[bossOrder(s) % BOSS_LIST.length];
  }

  function stageTimeFor(s) {
    return isBossStage(s) ? STAGE_WARMUP : STAGE_CLEAR_TIME;
  }

  function getHpScale() {
    return (1 + time * 0.018 + Math.pow(time / 45, 1.5) * 0.16) * (1 + (stage - 1) * 0.2);
  }

  function stageTheme() {
    return STAGE_NAMES[(Math.max(1, stage) - 1) % STAGE_NAMES.length];
  }

  function viewRadius() {
    return Math.hypot(W / 2 / zoom, H / 2 / zoom) + 60;
  }

  // ==================== World setup ====================
  function createPlayer() {
    return {
      x: 0,
      y: 0,
      r: 15,
      hp: 100,
      level: 1,
      xp: 0,
      xpNext: 10,
      fireTimer: 0,
      lightningTimer: 0.8,
      invuln: 0,
      hurtFlash: 0,
      shieldTime: 0,
      freezeTime: 0,
      orbitAngle: 0,
      facing: { x: 1, y: 0 },
      stats: {
        damage: 13,
        fireRate: 6.5,
        projectiles: 1,
        pierce: 0,
        projSpeed: 660,
        projSize: 1,
        speed: 270,
        maxHp: 100,
        pickupRadius: 95,
        orbit: 0,
        orbitDamage: 20,
        orbitSpeed: 3.4,
        lightning: 0,
        explode: 0,
        lifesteal: 0,
        crit: 0.08,
        critMult: 2.0,
        xpGain: 1,
        regen: 0,
        frost: 0,
        tags: [],
        conditionalBonus: [],
        activeVariants: [],
      },
    };
  }

  function resetWorld() {
    time = 0;
    kills = 0;
    score = 0;
    combo = 0;
    comboTimer = 0;
    bestCombo = 0;
    shake = 0;
    flash = 0;
    hitstop = 0;
    slowmo = 0;
    enemies = [];
    bullets = [];
    gems = [];
    particles = [];
    texts = [];
    novas = [];
    effects = [];
    shouts = [];
    drops = [];
    turrets = [];
    activeBoss = null;
    nextId = 1;
    spawnAcc = 0;
    shoutTimer = 8;
    waveTimer = 14;
    eliteTimer = 20;
    stage = 1;
    stageTimer = stageTimeFor(stage);
    bossSpawned = false;
    giantTimer = 10;
    orbTimer = 14;
    bossDropTimer = 8;
    hazards = [];
    upgradeLevels = {};
    pendingLevelUps = 0;
    currentChoices = [];
    player = createPlayer();
    camera.x = 0;
    camera.y = 0;
    joy = null;
    updateHud();
  }

  // ==================== Input ====================
  const keys = new Set();
  let joy = null;

  window.addEventListener('keydown', (e) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
      e.preventDefault();
    }
    keys.add(e.code);

    if (e.code === 'KeyM' && !e.repeat) {
      toggleMute();
      return;
    }
    if (e.code === 'Space' || e.code === 'Escape') {
      if (!e.repeat) togglePause();
      return;
    }
    if (state === STATE.LEVELUP) {
      if (e.code === 'Digit1') chooseUpgrade(0);
      else if (e.code === 'Digit2') chooseUpgrade(1);
      else if (e.code === 'Digit3') chooseUpgrade(2);
      return;
    }
    if (state === STATE.MENU && e.code === 'Enter') {
      startGame();
      return;
    }
    if (state === STATE.GAMEOVER && (e.code === 'Enter' || e.code === 'KeyR')) {
      startGame();
    }
  });

  window.addEventListener('keyup', (e) => {
    keys.delete(e.code);
  });

  window.addEventListener('blur', () => {
    keys.clear();
  });

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && state === STATE.PLAYING) {
      togglePause();
    }
  });

  canvas.addEventListener('contextmenu', (e) => e.preventDefault());

  canvas.addEventListener('pointerdown', (e) => {
    if (state !== STATE.PLAYING) return;
    if (joy) return;
    try { canvas.setPointerCapture(e.pointerId); } catch (err) {}
    joy = { id: e.pointerId, ox: e.clientX, oy: e.clientY, x: e.clientX, y: e.clientY };
  });

  canvas.addEventListener('pointermove', (e) => {
    if (joy && e.pointerId === joy.id) {
      joy.x = e.clientX;
      joy.y = e.clientY;
    }
  });

  function endJoy(e) {
    if (joy && e.pointerId === joy.id) joy = null;
  }
  canvas.addEventListener('pointerup', endJoy);
  canvas.addEventListener('pointercancel', endJoy);

  function readMove() {
    let x = 0;
    let y = 0;
    if (keys.has('KeyA') || keys.has('ArrowLeft')) x -= 1;
    if (keys.has('KeyD') || keys.has('ArrowRight')) x += 1;
    if (keys.has('KeyW') || keys.has('ArrowUp')) y -= 1;
    if (keys.has('KeyS') || keys.has('ArrowDown')) y += 1;
    if (joy) {
      const dx = joy.x - joy.ox;
      const dy = joy.y - joy.oy;
      const len = Math.hypot(dx, dy);
      if (len > 8) {
        const k = Math.min(1, len / 60);
        x += (dx / len) * k;
        y += (dy / len) * k;
      }
    }
    const len = Math.hypot(x, y);
    if (len < 0.01) return { x: 0, y: 0, nx: 0, ny: 0, len: 0 };
    const k = len > 1 ? 1 / len : 1;
    x *= k;
    y *= k;
    return { x, y, nx: x / (len > 1 ? 1 : len), ny: y / (len > 1 ? 1 : len), len: Math.min(1, len) };
  }

  // ==================== Spawning ====================
  function pickSpawnType() {
    const r = Math.random();
    if (stage === 1 && time < 10) return 'slime';
    if (stage === 1) return r < 0.68 ? 'slime' : 'runner';
    if (stage === 2) return r < 0.46 ? 'slime' : r < 0.8 ? 'runner' : 'brute';
    return r < 0.32 ? 'slime' : r < 0.62 ? 'runner' : 'brute';
  }

  function randomSpawnPos() {
    const R = viewRadius();
    for (let i = 0; i < 16; i++) {
      const a = Math.random() * TAU;
      const x = player.x + Math.cos(a) * (R + Math.random() * 60);
      const y = player.y + Math.sin(a) * (R + Math.random() * 60);
      if (x > -WORLD + 50 && x < WORLD - 50 && y > -WORLD + 50 && y < WORLD - 50) {
        return { x, y };
      }
    }
    const toCenter = Math.atan2(-player.y, -player.x);
    for (let i = 0; i < 12; i++) {
      const a = toCenter + (Math.random() - 0.5) * Math.PI * 1.4;
      const x = clamp(player.x + Math.cos(a) * R, -WORLD + 60, WORLD - 60);
      const y = clamp(player.y + Math.sin(a) * R, -WORLD + 60, WORLD - 60);
      if (Math.hypot(x - player.x, y - player.y) > R * 0.55) return { x, y };
    }
    return { x: -WORLD + 80, y: -WORLD + 80 };
  }

  function spawnEnemy(type, x, y, opts) {
    opts = opts || {};
    if (!opts.force && enemies.length >= MAX_ENEMIES) return null;
    const t = ENEMY_TYPES[type];
    const hpScale = getHpScale();
    const diff = DIFFICULTIES[difficulty] || DIFFICULTIES.normal;
    let baseHp = t.hp;
    if (t.boss) baseHp = 1600 * Math.pow(1.6, bossOrder(stage));
    const finalHp = baseHp * hpScale * diff.hpMul;
    const e = {
      id: nextId++,
      type,
      x,
      y,
      r: t.r,
      hp: finalHp,
      maxHp: finalHp,
      baseSpeed: t.speed,
      speed: t.speed,
      dmg: t.dmg,
      xp: t.xp,
      color: t.color,
      color2: t.color2,
      shape: t.shape,
      elite: !!t.elite,
      boss: !!t.boss,
      flash: 0,
      frozen: 0,
      touchCd: 0,
      orbitCd: 0,
      kx: 0,
      ky: 0,
      rot: Math.random() * TAU,
      rotSpeed: (Math.random() - 0.5) * 2,
    };
    if (e.boss) {
      const def = bossDefForStage(stage);
      e.bossName = def.name;
      e.color = def.color;
      e.color2 = def.color2;
      e.r = 58 + Math.min(18, bossOrder(stage) * 4);
      e.xp = 80 + bossOrder(stage) * 40;
      e.dropsAt = [0.75, 0.5, 0.25];
      e.skill = def.skill;
      e.skillTimer = 4.5;
      e.chargeTimer = 2.4;
      e.chargeState = 0;
      e.chargeWind = 0;
      e.chargeTime = 0;
      e.cdvx = 0;
      e.cdvy = 0;
      activeBoss = e;
    }
    enemies.push(e);
    return e;
  }

  function spawnWave() {
    const count = 16 + Math.min(48, Math.floor(time / 5) + (stage - 1) * 3);
    const gapCenter = Math.random() * TAU;
    const gap = 1.5;
    const R = viewRadius() + 10;
    const arcStart = gapCenter + gap / 2;
    const arcLen = TAU - gap;
    for (let i = 0; i < count; i++) {
      if (enemies.length >= MAX_ENEMIES) break;
      const a = arcStart + (i / Math.max(1, count - 1)) * arcLen + (Math.random() - 0.5) * 0.05;
      const x = clamp(player.x + Math.cos(a) * (R + Math.random() * 40), -WORLD + 40, WORLD - 40);
      const y = clamp(player.y + Math.sin(a) * (R + Math.random() * 40), -WORLD + 40, WORLD - 40);
      const r = Math.random();
      let type = 'slime';
      if (stage >= 3 && r > 0.94) type = 'giant';
      else if (stage >= 2 && r > 0.8) type = 'brute';
      else if (r > 0.58) type = 'runner';
      spawnEnemy(type, x, y);
    }
    announce('敌潮来袭！');
    sfx('horn');
    flashScreen(255, 90, 110, 0.14);
  }

  function spawnOrb() {
    const p = randomSpawnPos();
    const e = spawnEnemy('orb', p.x, p.y, { force: true });
    if (!e) return;
    const a = Math.atan2(player.y - e.y, player.x - e.x) + (Math.random() - 0.5) * 1.8;
    e.vx = Math.cos(a) * e.speed;
    e.vy = Math.sin(a) * e.speed;
  }

  function updateSpawns(dt) {
    // regular horde
    const rate = Math.min(48, 3.0 + time * 0.2 + (stage - 1) * 2.2);
    spawnAcc += rate * dt;
    let guard = 0;
    while (spawnAcc >= 1 && guard < 8) {
      spawnAcc -= 1;
      guard++;
      if (enemies.length >= MAX_ENEMIES) break;
      const type = pickSpawnType();
      const pos = randomSpawnPos();
      spawnEnemy(type, pos.x, pos.y);
    }
    if (enemies.length >= MAX_ENEMIES) spawnAcc = Math.min(spawnAcc, 1);

    // enemy wave event
    waveTimer -= dt;
    if (waveTimer <= 0) {
      waveTimer = 22;
      spawnWave();
    }

    // elite
    eliteTimer -= dt;
    if (eliteTimer <= 0) {
      eliteTimer = 24;
      const p = randomSpawnPos();
      const e = spawnEnemy('elite', p.x, p.y, { force: true });
      if (e) {
        announce('精英怪出现！');
        sfx('elite');
      }
    }

    // giant monsters (from stage 2)
    giantTimer -= dt;
    if (giantTimer <= 0) {
      if (stage >= 2) {
        giantTimer = 17;
        const gp = randomSpawnPos();
        if (spawnEnemy('giant', gp.x, gp.y, { force: true })) {
          announce('大怪来袭！');
          sfx('elite');
          shake = Math.max(shake, 5);
        }
      } else {
        giantTimer = 4;
      }
    }

    // red bouncing orbs
    orbTimer -= dt;
    if (orbTimer <= 0) {
      let orbCount = 0;
      for (let i = 0; i < enemies.length; i++) {
        if (enemies[i].type === 'orb' && !enemies[i].dead) orbCount++;
      }
      const maxOrbs = Math.min(9, 2 + stage);
      if (orbCount < maxOrbs) {
        orbTimer = Math.max(3.5, 8.5 - stage * 0.6);
        const n = stage >= 4 ? 2 : 1;
        for (let k = 0; k < n; k++) spawnOrb();
      } else {
        orbTimer = 2;
      }
    }

    // stage progression: every BOSS_INTERVAL stages a boss shows up, other stages just clear
    if (!activeBoss || activeBoss.dead) {
      if (!bossSpawned) {
        stageTimer -= dt;
        if (stageTimer <= 0) {
          if (isBossStage(stage)) {
            bossSpawned = true;
            const def = bossDefForStage(stage);
            const bp = randomSpawnPos();
            spawnEnemy('boss', bp.x, bp.y, { force: true });
            announce('第 ' + stage + ' 关 BOSS 降临 · ' + def.name);
            sfx('boss');
            shake = Math.max(shake, 14);
            flashScreen(255, 70, 90, 0.25);
          } else {
            stageClear();
          }
        }
      }
    }

    // supply drops during boss fight
    if (activeBoss && !activeBoss.dead) {
      bossDropTimer -= dt;
      if (bossDropTimer <= 0) {
        bossDropTimer = 9;
        spawnDropNearPlayer(pickBossDropKind());
        announce('补给空投！');
        sfx('elite');
      }
    } else {
      bossDropTimer = 8;
    }
  }

  // ==================== Combat ====================
  function hitPlayer(dmg, sx, sy) {
    const p = player;
    if (p.invuln > 0) return false;
    if (p.shieldTime > 0) {
      p.invuln = 0.35;
      shake = Math.max(shake, 6);
      flashScreen(120, 220, 255, 0.18);
      addText(p.x, p.y - 28, '护盾!', false, '#7fe6ff');
      sfx('shield');
      return false;
    }
    const diff = DIFFICULTIES[difficulty] || DIFFICULTIES.normal;
    dmg = Math.max(1, Math.round(dmg * diff.dmgMul));
    p.hp -= dmg;
    fireTrigger('onDamageTaken', { player: p, damage: dmg, hp: p.hp });
    p.invuln = 0.55;
    p.hurtFlash = 0.3;
    shake = Math.max(shake, 12);
    flashScreen(255, 60, 80, 0.35);
    addText(p.x, p.y - 36, '-' + Math.round(dmg), false, '#ff5d6e');
    if (typeof sx === 'number' && typeof sy === 'number') {
      const kdx = p.x - sx;
      const kdy = p.y - sy;
      const kd = Math.hypot(kdx, kdy) || 1;
      p.x = clamp(p.x + (kdx / kd) * 22, -WORLD + 10, WORLD - 10);
      p.y = clamp(p.y + (kdy / kd) * 22, -WORLD + 10, WORLD - 10);
    }
    sfx('hurt');
    if (p.hp <= 0) {
      p.hp = 0;
      gameOver();
    }
    return true;
  }

  function hitEnemy(e, dmg, nx, ny, crit, knock, hitTags) {
    if (e.dead) return;
    e.hp -= dmg;
    e.flash = 0.08;
    const trigTags = hitTags || (player && player.stats ? player.stats.tags : []);
    fireTrigger('onHit', { enemy: e, player: player, damage: dmg, tags: trigTags });
    if (crit) fireTrigger('onCrit', { enemy: e, player: player, damage: dmg, tags: trigTags });
    if (e.boss && e.dropsAt && e.dropsAt.length && e.hp > 0 && e.hp / e.maxHp <= e.dropsAt[0]) {
      e.dropsAt.shift();
      spawnDropNearPlayer(pickBossDropKind());
      announce('BOSS 掉落补给！');
      sfx('elite');
    }
    if (knock) {
      const d = Math.hypot(nx, ny) || 1;
      const k = e.boss ? knock * 0.1 : e.elite || e.type === 'giant' ? knock * 0.25 : knock;
      e.kx += (nx / d) * k;
      e.ky += (ny / d) * k;
    }
    addText(e.x, e.y - e.r, Math.round(dmg), crit);
    sfx('hit');
    if (e.hp <= 0) killEnemy(e);
  }

  function dropGems(e) {
    if (e.boss) {
      const n = 14;
      const val = Math.max(2, Math.round((e.xp * 1.5) / n));
      for (let i = 0; i < n; i++) {
        const a = (i / n) * TAU + Math.random() * 0.4;
        const sp = 120 + Math.random() * 120;
        gems.push({ x: e.x, y: e.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, value: val, r: 7, age: 0, seed: Math.random() * 6, pulling: false });
      }
      return;
    }
    if (gems.length >= MAX_GEMS) return;
    const multi = e.elite || e.type === 'giant';
    const count = multi ? 4 : 1;
    const val = Math.max(1, Math.round(e.xp / count));
    for (let i = 0; i < count; i++) {
      const a = Math.random() * TAU;
      const sp = multi ? 100 + Math.random() * 80 : 0;
      gems.push({
        x: e.x + (Math.random() - 0.5) * 8,
        y: e.y + (Math.random() - 0.5) * 8,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        value: val,
        r: multi ? 6 : 4.5,
        age: 0,
        seed: Math.random() * 6,
        pulling: false,
      });
    }
  }

  function stageClear() {
    const cleared = stage;
    const heal = Math.ceil(player.stats.maxHp * 0.12);
    player.hp = Math.min(player.stats.maxHp, player.hp + heal);
    score += 60 * cleared;
    addText(player.x, player.y - 34, '+' + heal, true);

    stage++;
    stageTimer = stageTimeFor(stage);
    bossSpawned = false;
    flashScreen(120, 220, 255, 0.16);
    if (isBossStage(stage)) {
      announce('第 ' + cleared + ' 关通过！第 ' + stage + ' 关 · 领主即将降临');
      sfx('horn');
    } else {
      announce('第 ' + cleared + ' 关通过！进入第 ' + stage + ' 关');
      sfx('streak');
    }
  }

  function bossKill(e) {
    activeBoss = null;
    hitstop = Math.max(hitstop, 0.12);
    slowmo = 0.8;
    shake = 30;
    flashScreen(255, 220, 120, 0.5);
    sfx('nova');
    addNova(e.x, e.y, 360, e.maxHp * 0.5 + 400, '#ffd447');

    const cleared = stage;
    const heal = Math.ceil(player.stats.maxHp * 0.25);
    player.hp = Math.min(player.stats.maxHp, player.hp + heal);
    score += 200 * cleared;
    addText(player.x, player.y - 34, '+' + heal, true);

    stage++;
    stageTimer = stageTimeFor(stage);
    bossSpawned = false;
    announce('第 ' + cleared + ' 关通过！进入第 ' + stage + ' 关 · ' + stageTheme());
    sfx('cheer');
  }

  function killEnemy(e) {
    if (e.dead) return;
    e.dead = true;
    fireTrigger('onKill', { enemy: e, player: player });
    kills++;
    combo++;
    comboTimer = 2.2;
    if (combo > bestCombo) bestCombo = combo;
    score += Math.round(e.xp * 10);

    const st = player.stats;
    if (st.lifesteal > 0) {
      player.hp = Math.min(st.maxHp, player.hp + st.lifesteal);
    }

    burst(e.x, e.y, e.color, e.boss ? 70 : e.elite ? 34 : Math.min(14, 6 + Math.floor(e.r * 0.25)), e.r);
    dropGems(e);

    // supply drops
    if (e.boss) {
      spawnDropNearPlayer(pickBossDropKind());
      spawnDropNearPlayer(pickBossDropKind());
    } else if (e.elite) {
      if (Math.random() < 0.5) spawnDrop(e.x, e.y, pickBossDropKind());
      else if (Math.random() < 0.4) spawnDrop(e.x, e.y, pickDropKind());
    } else if (e.type === 'giant') {
      if (Math.random() < 0.45) spawnDrop(e.x, e.y, pickBossDropKind());
    } else if (Math.random() < 0.028) {
      spawnDrop(e.x, e.y, pickDropKind());
    }

    if (!e.boss && st.explode > 0 && Math.random() < 0.14 * st.explode) {
      const exTags = ['explode', 'fire', 'aoe', 'onKill'];
      const iceBoom = hasVariant(player, 'explode_frost');
      const exDmg = calcDamage(st.damage * (0.5 + 0.3 * st.explode), player, e, exTags);
      addNova(e.x, e.y, 70 + 18 * st.explode, exDmg, iceBoom ? '#8fe6ff' : '#ffd166', iceBoom);
      sfx('nova');
    }

    if (e.elite) {
      shake = Math.max(shake, 10);
      hitstop = Math.max(hitstop, 0.035);
      flashScreen(255, 215, 120, 0.18);
      announce('精英击破！');
      sfx('nova');
    }

    if (e.type === 'giant') {
      shake = Math.max(shake, 9);
      hitstop = Math.max(hitstop, 0.03);
      flashScreen(125, 255, 180, 0.16);
      addShout(player.x, player.y - 54, '大怪击破！');
      sfx('nova');
    }

    if (e.boss) {
      bossKill(e);
    }

    const milestones = [10, 20, 30, 50, 100, 200, 400, 800];
    if (milestones.includes(combo)) {
      if (combo === FRENZY_COMBO) announce('狂热状态！');
      else if (combo >= 20) announce('大宝不行？连杀 ' + combo + '！');
      else announce('连杀 ' + combo + '！');
      flashScreen(255, 215, 120, combo >= 30 ? 0.25 : 0.16);
      shake = Math.max(shake, 8);
      if (combo >= 20) sfx('cheer');
      else sfx('streak');
      if (combo >= 20) addShout(player.x, player.y - 54, '大宝不行？连杀 ' + combo + '！');
    } else if (!e.boss && !e.elite && e.type !== 'giant') {
      sfx('kill');
    }
  }

  // ==================== Player updates ====================
  function updatePlayer(dt) {
    const p = player;
    const st = p.stats;
    if (p.invuln > 0) p.invuln -= dt;
    if (p.hurtFlash > 0) p.hurtFlash -= dt;
    if (p.shieldTime > 0) p.shieldTime -= dt;
    if (p.freezeTime > 0) p.freezeTime -= dt;
    if (st.regen > 0) p.hp = Math.min(st.maxHp, p.hp + st.regen * dt);

    const mv = p.freezeTime > 0 ? { x: 0, y: 0, nx: 0, ny: 0, len: 0 } : readMove();
    if (mv.len > 0.05) {
      p.x += mv.x * st.speed * dt;
      p.y += mv.y * st.speed * dt;
      p.facing.x = mv.nx;
      p.facing.y = mv.ny;
      if (Math.random() < 0.6) {
        pushParticle({
          x: p.x + (Math.random() - 0.5) * 8,
          y: p.y + (Math.random() - 0.5) * 8,
          vx: -mv.nx * 30,
          vy: -mv.ny * 30,
          life: 0.3,
          maxLife: 0.3,
          size: 4 + Math.random() * 3,
          color: '#3fd8ff',
          drag: 2,
        });
      }
    }
    p.x = clamp(p.x, -WORLD + 10, WORLD - 10);
    p.y = clamp(p.y, -WORLD + 10, WORLD - 10);
  }

  function updateFiring(dt) {
    const p = player;
    const st = p.stats;
    p.fireTimer -= dt;
    if (p.fireTimer > 0) return;

    let best = null;
    let bestD = Infinity;
    const range = 760;
    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i];
      if (e.dead) continue;
      const dx = e.x - p.x;
      const dy = e.y - p.y;
      const d2 = dx * dx + dy * dy;
      if (d2 < bestD) {
        bestD = d2;
        best = e;
      }
    }
    if (!best || bestD > range * range) {
      p.fireTimer = 0;
      return;
    }

    const frenzy = combo >= FRENZY_COMBO;
    const fireRate = st.fireRate * (frenzy ? 1.3 : 1);
    const dmgMul = frenzy ? 1.2 : 1;
    p.fireTimer = 1 / fireRate;

    const base = Math.atan2(best.y - p.y, best.x - p.x);
    p.facing.x = Math.cos(base);
    p.facing.y = Math.sin(base);

    const n = st.projectiles;
    const spread = 0.13;
    for (let i = 0; i < n; i++) {
      const a = base + (i - (n - 1) / 2) * spread;
      const crit = Math.random() < st.crit;
      const bTags = ['blade', 'projectile'];
      const dmg = calcDamage(st.damage * dmgMul * (crit ? st.critMult : 1), p, best, bTags);
      bullets.push({
        x: p.x + Math.cos(a) * 16,
        y: p.y + Math.sin(a) * 16,
        vx: Math.cos(a) * st.projSpeed,
        vy: Math.sin(a) * st.projSpeed,
        r: 8 * st.projSize,
        dmg,
        crit,
        tags: bTags,
        pierce: st.pierce,
        life: 1.3,
        angle: a,
        hit: new Set(),
      });
    }
    sfx('shoot');
  }

  function updateOrbit(dt) {
    const p = player;
    const st = p.stats;
    if (st.orbit <= 0) return;
    p.orbitAngle += st.orbitSpeed * dt;
    const R = 74;
    for (let i = 0; i < st.orbit; i++) {
      const a = p.orbitAngle + (i * TAU) / st.orbit;
      const bx = p.x + Math.cos(a) * R;
      const by = p.y + Math.sin(a) * R;
      for (let j = 0; j < enemies.length; j++) {
        const e = enemies[j];
        if (e.dead || e.orbitCd > 0) continue;
        const dx = e.x - bx;
        const dy = e.y - by;
        const rr = e.r + 16;
        if (dx * dx + dy * dy <= rr * rr) {
          e.orbitCd = 0.32;
          const crit = Math.random() < st.crit;
          const oTags = ['blade', 'aoe', 'orbit'];
          const odmg = calcDamage(st.orbitDamage * (crit ? st.critMult : 1), p, e, oTags);
          hitEnemy(e, odmg, dx, dy, crit, 220, oTags);
        }
      }
    }
  }

  function updateLightning(dt) {
    const p = player;
    const st = p.stats;
    if (st.lightning <= 0) return;
    p.lightningTimer -= dt;
    if (p.lightningTimer > 0) return;
    p.lightningTimer = Math.max(0.55, 1.25 - 0.12 * st.lightning);
    castLightning();
  }

  function castLightning() {
    const p = player;
    const st = p.stats;
    const range = 520;
    const cands = [];
    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i];
      if (e.dead) continue;
      const dx = e.x - p.x;
      const dy = e.y - p.y;
      const d2 = dx * dx + dy * dy;
      if (d2 < range * range) cands.push({ e, d2 });
    }
    if (!cands.length) return;
    cands.sort((a, b) => a.d2 - b.d2);
    const n = Math.min(cands.length, 2 + st.lightning);
    const baseDmg = 20 * st.lightning + st.damage * 0.4;
    const lTags = ['lightning', 'chain'];
    let px = p.x;
    let py = p.y;
    for (let i = 0; i < n; i++) {
      const e = cands[i].e;
      addLightning(px, py, e.x, e.y);
      const dmg = calcDamage(baseDmg * (0.9 + Math.random() * 0.2), p, e, lTags);
      hitEnemy(e, dmg, e.x - px, e.y - py, false, 60, lTags);
      if (hasVariant(p, 'lightning_frost') && !e.dead) {
        applyFrozen(e, 1.2, 'lightning_frost');
      }
      px = e.x;
      py = e.y;
    }
    shake = Math.max(shake, 3);
    sfx('zap');
  }

  function updateEnemies(dt) {
    const p = player;
    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i];
      if (e.dead) continue;
      if (e.flash > 0) e.flash -= dt;
      if (e.frozen > 0) e.frozen -= dt;
      if (e.touchCd > 0) e.touchCd -= dt;
      if (e.orbitCd > 0) e.orbitCd -= dt;
      if (e.kx !== 0 || e.ky !== 0) {
        e.x += e.kx * dt;
        e.y += e.ky * dt;
        const dk = Math.exp(-9 * dt);
        e.kx *= dk;
        e.ky *= dk;
        if (Math.abs(e.kx) + Math.abs(e.ky) < 6) {
          e.kx = 0;
          e.ky = 0;
        }
      }
      const dx = p.x - e.x;
      const dy = p.y - e.y;
      const d = Math.hypot(dx, dy) || 1;

      let slowMul = 1;
      const stp = p.stats;
      if (e.frozen > 0) {
        slowMul = 0;
      } else if (stp.frost > 0 && !e.boss) {
        const fr = 150 + stp.frost * 30;
        if (d < fr) slowMul = Math.max(0.35, 1 - 0.16 * stp.frost);
      }
      let moved = false;
      if (e.type === 'orb') {
        moved = true;
        e.x += e.vx * slowMul * dt;
        e.y += e.vy * slowMul * dt;
        if (e.x < -WORLD + e.r) { e.x = -WORLD + e.r; e.vx = Math.abs(e.vx); }
        else if (e.x > WORLD - e.r) { e.x = WORLD - e.r; e.vx = -Math.abs(e.vx); }
        if (e.y < -WORLD + e.r) { e.y = -WORLD + e.r; e.vy = Math.abs(e.vy); }
        else if (e.y > WORLD - e.r) { e.y = WORLD - e.r; e.vy = -Math.abs(e.vy); }
      } else if (e.boss) {
        e.speed = e.baseSpeed * (e.hp / e.maxHp < 0.35 ? 1.35 : 1);
        updateBossSkill(e, dt);
        moved = updateBossMove(e, dx, dy, d, dt);
      }
      if (!moved) {
        e.x += (dx / d) * e.speed * slowMul * dt;
        e.y += (dy / d) * e.speed * slowMul * dt;
      }

      if (d < e.r + p.r && e.touchCd <= 0) {
        if (hitPlayer(e.dmg, e.x, e.y)) {
          e.touchCd = 0.65;
          if (e.type === 'orb') {
            const sp = Math.max(e.speed, Math.hypot(e.vx, e.vy));
            e.vx = (-dx / d) * sp;
            e.vy = (-dy / d) * sp;
          }
        }
      }
    }
  }

  function updateBossMove(e, dx, dy, d, dt) {
    if (e.chargeState === 1) {
      e.chargeWind -= dt;
      e.x += (dx / d) * e.speed * 0.25 * dt;
      e.y += (dy / d) * e.speed * 0.25 * dt;
      if (e.chargeWind <= 0) {
        e.chargeState = 2;
        e.chargeTime = 0.42;
        e.cdvx = (dx / d) * 620;
        e.cdvy = (dy / d) * 620;
      }
      return true;
    }
    if (e.chargeState === 2) {
      e.chargeTime -= dt;
      e.x += e.cdvx * dt;
      e.y += e.cdvy * dt;
      if (e.chargeTime <= 0) e.chargeState = 0;
      return true;
    }
    e.chargeTimer -= dt;
    if (e.chargeTimer <= 0 && d < 640) {
      e.chargeState = 1;
      e.chargeWind = 0.55;
      e.chargeTimer = 4.4;
    }
    return false;
  }

  function updateBullets(dt) {
    for (let i = bullets.length - 1; i >= 0; i--) {
      const b = bullets[i];
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.life -= dt;
      if (b.life <= 0 || Math.abs(b.x) > WORLD + 200 || Math.abs(b.y) > WORLD + 200) {
        bullets.splice(i, 1);
        continue;
      }
      for (let j = 0; j < enemies.length; j++) {
        const e = enemies[j];
        if (e.dead || b.hit.has(e.id)) continue;
        const dx = e.x - b.x;
        const dy = e.y - b.y;
        const rr = e.r + b.r;
        if (dx * dx + dy * dy <= rr * rr) {
          b.hit.add(e.id);
          hitEnemy(e, b.dmg, dx, dy, b.crit, 200, b.tags);
          b.pierce--;
          if (b.pierce < 0) {
            bullets.splice(i, 1);
            break;
          }
        }
      }
    }
  }

  // ==================== Boss skills & hazards ====================
  function updateBossSkill(e, dt) {
    if (!e.skill) return;
    e.skillTimer -= dt;
    if (e.skillTimer > 0) return;
    if (e.skill === 'burn') {
      e.skillTimer = Math.max(3.6, 5.4 - stage * 0.25);
      castBurn(e);
    } else if (e.skill === 'freeze') {
      e.skillTimer = Math.max(4.5, 7.0 - stage * 0.3);
      castFreeze(e);
    } else if (e.skill === 'summon') {
      e.skillTimer = Math.max(5.5, 8.5 - stage * 0.3);
      castSummon(e);
    }
  }

  const HAZARDS = {
    burn: {
      color: '#ff7a1a',
      windup: 0.8,
      tick: 0.55,
      tags: ['fire', 'burn', 'field'],
      onTick(zone, p) {
        const dx = p.x - zone.x;
        const dy = p.y - zone.y;
        if (dx * dx + dy * dy < zone.r * zone.r) {
          let dmg = zone.dmg;
          if (p && p.stats && p.stats.tags && p.stats.tags.indexOf('ice') !== -1) {
            dmg *= 0.5;
          }
          hitPlayer(dmg);
        }
      },
    },
    freeze: {
      color: '#7fe0ff',
      windup: 0.85,
      tick: 0.85,
      tags: ['ice', 'freeze', 'field'],
      onTick(zone, p) {
        const dx = p.x - zone.x;
        const dy = p.y - zone.y;
        if (dx * dx + dy * dy <= zone.r * zone.r) {
          p.freezeTime = zone.duration || FREEZE_TIME;
          addShout(p.x, p.y - 54, '冻结 ' + (zone.duration || FREEZE_TIME).toFixed(1) + ' 秒！');
          sfx('freeze');
          flashScreen(140, 220, 255, 0.25);
          fireTrigger('onFreeze', { enemy: null, player: p, source: 'hazard_freeze' });
        }
      },
    },
  };

  function spawnHazard(type, x, y, radius, duration) {
    const def = HAZARDS[type] || HAZARDS.burn;
    const h = {
      type,
      x,
      y,
      r: radius,
      t: 0,
      windup: def.windup || 0.8,
      duration: duration,
      life: type === 'freeze' ? 0 : duration,
      tick: def.tick,
      dmg: 0,
      seed: Math.random() * 6,
      done: false,
      tags: def.tags,
    };
    hazards.push(h);
    return h;
  }

  function castBurn() {
    const p = player;
    addShout(p.x, p.y - 54, '熔岩喷发！');
    sfx('fire');
    flashScreen(255, 110, 40, 0.14);
    const spots = [{ x: p.x, y: p.y }];
    for (let i = 0; i < 2; i++) {
      const a = Math.random() * TAU;
      const d = 110 + Math.random() * 140;
      spots.push({
        x: clamp(p.x + Math.cos(a) * d, -WORLD + 50, WORLD - 50),
        y: clamp(p.y + Math.sin(a) * d, -WORLD + 50, WORLD - 50),
      });
    }
    for (let i = 0; i < spots.length; i++) {
      const h = spawnHazard('burn', spots[i].x, spots[i].y, 72, 4.2);
      h.dmg = 7 + stage * 1.5;
    }
  }

  function castFreeze() {
    const p = player;
    spawnHazard('freeze', p.x, p.y, 82, FREEZE_TIME);
    addShout(p.x, p.y - 54, '冰霜冻结！');
    sfx('freeze');
  }

  function castSummon(e) {
    const n = Math.min(14, 6 + stage * 2);
    for (let i = 0; i < n; i++) {
      if (enemies.length >= MAX_ENEMIES) break;
      const a = (i / n) * TAU + Math.random() * 0.4;
      const d = 70 + Math.random() * 90;
      const sx = clamp(e.x + Math.cos(a) * d, -WORLD + 40, WORLD - 40);
      const sy = clamp(e.y + Math.sin(a) * d, -WORLD + 40, WORLD - 40);
      const r = Math.random();
      let type = 'slime';
      if (r > 0.86) type = 'brute';
      else if (r > 0.55) type = 'runner';
      spawnEnemy(type, sx, sy);
      burst(sx, sy, '#c26bff', 6, 8);
    }
    announce('恶魔领主召唤怪群！');
    sfx('summon');
    flashScreen(170, 70, 255, 0.18);
    shake = Math.max(shake, 8);
  }

  function updateHazards(dt) {
    const p = player;
    for (let i = hazards.length - 1; i >= 0; i--) {
      const h = hazards[i];
      const def = HAZARDS[h.type] || HAZARDS.burn;
      h.t += dt;
      if (h.type === 'freeze') {
        if (!h.done && h.t >= h.windup) {
          h.done = true;
          def.onTick(h, p);
        }
        if (h.t >= h.windup + 0.35) hazards.splice(i, 1);
        continue;
      }
      if (h.t < h.windup) continue;
      h.life -= dt;
      h.tick -= dt;
      if (h.tick <= 0) {
        h.tick = def.tick;
        def.onTick(h, p);
      }
      if (h.life <= 0) hazards.splice(i, 1);
    }
  }

  // ==================== Supply drops & turrets ====================
  function pickDropKind() {
    const r = Math.random();
    if (r < 0.25) return 'shield';
    if (r < 0.5) return 'heal';
    if (r < 0.7) return 'turret';
    if (r < 0.85) return 'magnet';
    return 'bomb';
  }

  function pickBossDropKind() {
    const r = Math.random();
    if (r < 0.3) return 'turret';
    if (r < 0.6) return 'shield';
    if (r < 0.85) return 'bomb';
    if (r < 0.95) return 'heal';
    return 'magnet';
  }

  function spawnDrop(x, y, kind) {
    if (drops.length >= 30) drops.shift();
    drops.push({
      kind,
      x,
      y,
      vx: 0,
      vy: 0,
      r: kind === 'bomb' ? 20 : 15,
      age: 0,
      seed: Math.random() * 6,
      life: 24,
      pulling: false,
    });
  }

  function spawnDropNearPlayer(kind) {
    const a = Math.random() * TAU;
    const dist = 110 + Math.random() * 60;
    const x = clamp(player.x + Math.cos(a) * dist, -WORLD + 60, WORLD - 60);
    const y = clamp(player.y + Math.sin(a) * dist, -WORLD + 60, WORLD - 60);
    spawnDrop(x, y, kind);
    burst(x, y, DROP_TYPES[kind].color, 10, 10);
  }

  function spawnTurret(x, y) {
    if (turrets.length >= 3) turrets.shift();
    turrets.push({ x, y, life: 14, maxLife: 14, fireTimer: 0.15, angle: -Math.PI / 2, seed: Math.random() * 6 });
  }

  function explodeBomb() {
    const p = player;
    const R = 780;
    const baseDmg = 220 + p.stats.damage * 5;
    const list = enemies.slice();
    for (let i = 0; i < list.length; i++) {
      const e = list[i];
      if (e.dead) continue;
      const dx = e.x - p.x;
      const dy = e.y - p.y;
      if (dx * dx + dy * dy > R * R) continue;
      let dmg = baseDmg;
      if (e.boss) dmg += e.maxHp * 0.08;
      hitEnemy(e, dmg, dx, dy, true, 260);
    }
    addNova(p.x, p.y, 320, 0, '#ffd447');
    addNova(p.x, p.y, 520, 0, '#ff8c3a');
    addNova(p.x, p.y, 760, 0, '#ffffff');
    shake = 34;
    flashScreen(255, 230, 150, 0.55);
    hitstop = Math.max(hitstop, 0.06);
    addShout(p.x, p.y - 54, '灭世轰炸！');
    sfx('bomb');
  }

  function applyDrop(kind, x, y) {
    const p = player;
    if (kind === 'shield') {
      p.shieldTime = 10;
      addShout(p.x, p.y - 50, '护盾开启！');
      flashScreen(90, 220, 255, 0.2);
      sfx('shield');
      fireTrigger('onShieldGain', { player: p });
    } else if (kind === 'turret') {
      spawnTurret(x, y);
      addShout(p.x, p.y - 50, '炮台就位！');
      flashScreen(255, 170, 60, 0.18);
      sfx('turret');
      fireTrigger('onSummon', { type: 'turret', player: p });
    } else if (kind === 'heal') {
      const heal = Math.ceil(p.stats.maxHp * 0.35);
      p.hp = Math.min(p.stats.maxHp, p.hp + heal);
      addText(p.x, p.y - 30, '+' + heal, true);
      addShout(p.x, p.y - 54, '生命恢复！');
      flashScreen(120, 255, 150, 0.18);
      sfx('heal');
    } else if (kind === 'magnet') {
      for (let i = 0; i < gems.length; i++) gems[i].pulling = true;
      addShout(p.x, p.y - 50, '磁力全收！');
      flashScreen(200, 130, 255, 0.18);
      sfx('warp');
      fireTrigger('onMagnet', { player: p });
    } else if (kind === 'bomb') {
      explodeBomb();
      fireTrigger('onBomb', { player: p });
    }
    updateHud();
  }

  function updateDrops(dt) {
    const p = player;
    const pullR = Math.max(140, p.stats.pickupRadius * 1.15);
    for (let i = drops.length - 1; i >= 0; i--) {
      const d = drops[i];
      d.age += dt;
      d.life -= dt;
      d.x += d.vx * dt;
      d.y += d.vy * dt;
      const dk = Math.exp(-4 * dt);
      d.vx *= dk;
      d.vy *= dk;
      const dx = p.x - d.x;
      const dy = p.y - d.y;
      const dist = Math.hypot(dx, dy) || 1;
      if (dist < pullR || d.pulling) {
        d.pulling = true;
        const pull = 420 + Math.min(600, d.age * 500);
        d.x += (dx / dist) * pull * dt;
        d.y += (dy / dist) * pull * dt;
      }
      if (dist < p.r + d.r) {
        drops.splice(i, 1);
        applyDrop(d.kind, d.x, d.y);
        continue;
      }
      if (d.life <= 0) drops.splice(i, 1);
    }
  }

  function updateTurrets(dt) {
    for (let i = turrets.length - 1; i >= 0; i--) {
      const t = turrets[i];
      t.life -= dt;
      if (t.life <= 0) {
        burst(t.x, t.y, '#ffb347', 12, 12);
        turrets.splice(i, 1);
        continue;
      }
      let best = null;
      let bestD = 560 * 560;
      for (let j = 0; j < enemies.length; j++) {
        const e = enemies[j];
        if (e.dead) continue;
        const dx = e.x - t.x;
        const dy = e.y - t.y;
        const d2 = dx * dx + dy * dy;
        if (d2 < bestD) {
          bestD = d2;
          best = e;
        }
      }
      if (!best) continue;
      const aim = Math.atan2(best.y - t.y, best.x - t.x);
      t.angle = aim;
      t.fireTimer -= dt;
      if (t.fireTimer <= 0) {
        t.fireTimer = 0.17;
        const dmg = 16 + player.stats.damage * 0.9;
        bullets.push({
          x: t.x + Math.cos(aim) * 20,
          y: t.y + Math.sin(aim) * 20,
          vx: Math.cos(aim) * 720,
          vy: Math.sin(aim) * 720,
          r: 7,
          dmg,
          crit: false,
          turret: true,
          pierce: 1,
          life: 1.1,
          angle: aim,
          hit: new Set(),
        });
        sfx('shoot');
      }
    }
  }

  function updateGems(dt) {
    const p = player;
    const pr = p.stats.pickupRadius;
    for (let i = gems.length - 1; i >= 0; i--) {
      const g = gems[i];
      g.age += dt;
      g.x += g.vx * dt;
      g.y += g.vy * dt;
      const dk = Math.exp(-4 * dt);
      g.vx *= dk;
      g.vy *= dk;
      const dx = p.x - g.x;
      const dy = p.y - g.y;
      const d = Math.hypot(dx, dy) || 1;
      if (d < pr || g.pulling) {
        g.pulling = true;
        const pull = 420 + Math.min(600, g.age * 600);
        g.x += (dx / d) * pull * dt;
        g.y += (dy / d) * pull * dt;
      }
      if (d < p.r + 12) {
        gems.splice(i, 1);
        addXp(g.value);
      }
    }
  }

  function updateNovas(dt) {
    for (let i = novas.length - 1; i >= 0; i--) {
      const n = novas[i];
      n.age += dt;
      const k = Math.min(1, n.age / n.dur);
      n.r = n.maxR * (1 - Math.pow(1 - k, 3));
      if (n.dmg > 0) {
        for (let j = 0; j < enemies.length; j++) {
          const e = enemies[j];
          if (e.dead || n.hit.has(e.id)) continue;
          const dx = e.x - n.x;
          const dy = e.y - n.y;
          const rr = n.r + e.r;
          if (dx * dx + dy * dy <= rr * rr) {
            n.hit.add(e.id);
            hitEnemy(e, n.dmg, dx, dy, false, 140);
            if (n.freeze && !e.dead) applyFrozen(e, 1.4, 'explode_frost');
          }
        }
      }
      if (n.age >= n.dur) novas.splice(i, 1);
    }
  }

  function updateParticles(dt) {
    for (let i = particles.length - 1; i >= 0; i--) {
      const pt = particles[i];
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      const dk = Math.exp(-(pt.drag || 3) * dt);
      pt.vx *= dk;
      pt.vy *= dk;
      pt.life -= dt;
      if (pt.life <= 0) particles.splice(i, 1);
    }
  }

  function updateTexts(dt) {
    for (let i = texts.length - 1; i >= 0; i--) {
      const t = texts[i];
      t.x += t.vx * dt;
      t.y += t.vy * dt;
      t.vy *= Math.exp(-1.6 * dt);
      t.life -= dt;
      if (t.life <= 0) texts.splice(i, 1);
    }
  }

  function updateEffects(dt) {
    for (let i = effects.length - 1; i >= 0; i--) {
      const fx = effects[i];
      fx.life -= dt;
      if (fx.life <= 0) effects.splice(i, 1);
    }
  }

  // ==================== XP & level up ====================
  function addXp(v) {
    const p = player;
    p.xp += v * p.stats.xpGain;
    while (p.xp >= p.xpNext) {
      p.xp -= p.xpNext;
      p.level++;
      p.xpNext = Math.floor(8 + p.level * 5 + Math.pow(p.level, 1.55));
      pendingLevelUps++;
    }
    if (pendingLevelUps > 0 && state === STATE.PLAYING) {
      showLevelUp();
    }
  }

  function rollUpgrades() {
    const pool = UPGRADES.filter((u) => (upgradeLevels[u.id] || 0) < u.max);
    const picked = [];
    const availVariants = VARIANTS.filter((v) => canUnlockVariant(player, v));
    const variantPicked = [];
    const variantSlots = Math.min(availVariants.length, 2);
    while (variantPicked.length < variantSlots && availVariants.length) {
      const i = Math.floor(Math.random() * availVariants.length);
      variantPicked.push(availVariants.splice(i, 1)[0]);
    }
    const upgradeSlots = 3 - variantPicked.length;
    while (picked.length < upgradeSlots && pool.length) {
      const i = Math.floor(Math.random() * pool.length);
      picked.push(pool.splice(i, 1)[0]);
    }
    const all = picked.concat(variantPicked.map((v) => ({
      id: v.id,
      name: v.name + '（变种）',
      desc: v.desc,
      max: 1,
      isVariant: true,
      variantId: v.id,
      tags: v.tags,
      apply() {},
    })));
    for (let i = all.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = all[i];
      all[i] = all[j];
      all[j] = tmp;
    }
    return all;
  }

  function showLevelUp() {
    const choices = rollUpgrades();
    if (!choices.length) {
      pendingLevelUps = 0;
      state = STATE.PLAYING;
      return;
    }
    state = STATE.LEVELUP;
    joy = null;
    currentChoices = choices;
    levelupLevel.textContent = 'Lv.' + player.level;
    upgradeCards.innerHTML = '';
    choices.forEach((u, idx) => {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = u.isVariant ? 'card variant' : 'card';

      const key = document.createElement('span');
      key.className = 'card-key';
      key.textContent = String(idx + 1);
      const name = document.createElement('span');
      name.className = 'card-name';
      name.textContent = u.name;
      const desc = document.createElement('span');
      desc.className = 'card-desc';
      desc.textContent = u.desc;
      const lv = document.createElement('span');
      lv.className = 'card-level';
      lv.textContent = u.isVariant ? '变种 · 可激活' : '强化 ' + ((upgradeLevels[u.id] || 0) + 1) + ' / ' + u.max;

      card.appendChild(key);
      card.appendChild(name);
      card.appendChild(desc);
      card.appendChild(lv);
      card.addEventListener('click', () => chooseUpgrade(idx));
      upgradeCards.appendChild(card);
    });
    levelupScreen.classList.remove('hidden');
    sfx('levelup');
    flashScreen(120, 200, 255, 0.16);
  }

  function chooseUpgrade(idx) {
    if (state !== STATE.LEVELUP) return;
    const u = currentChoices[idx];
    if (!u) return;
    if (u.isVariant) {
      activateVariant(player, u.variantId);
    } else {
      u.apply(player.stats, player);
      upgradeLevels[u.id] = (upgradeLevels[u.id] || 0) + 1;
      mergeTags(player.stats.tags, u.tags);
    }
    pendingLevelUps = Math.max(0, pendingLevelUps - 1);
    sfx('click');
    if (pendingLevelUps > 0) {
      showLevelUp();
    } else {
      levelupScreen.classList.add('hidden');
      state = STATE.PLAYING;
    }
    updateHud();
  }

  // ==================== Main update ====================
  function update(dt) {
    time += dt;

    updatePlayer(dt);
    updateFiring(dt);
    updateOrbit(dt);
    updateLightning(dt);
    updateTurrets(dt);
    updateSpawns(dt);
    updateEnemies(dt);
    updateBullets(dt);
    updateGems(dt);
    updateDrops(dt);
    updateHazards(dt);
    updateNovas(dt);
    updateParticles(dt);
    updateTexts(dt);
    updateEffects(dt);
    updateShouts(dt);
    updateShout(dt);

    if (comboTimer > 0) {
      comboTimer -= dt;
      if (comboTimer <= 0) combo = 0;
    }

    // camera follow
    const lerp = 1 - Math.exp(-8 * dt);
    camera.x += (player.x - camera.x) * lerp;
    camera.y += (player.y - camera.y) * lerp;

    // cleanup dead enemies
    let hasDead = false;
    for (let i = 0; i < enemies.length; i++) {
      if (enemies[i].dead) {
        hasDead = true;
        break;
      }
    }
    if (hasDead) enemies = enemies.filter((e) => !e.dead);

    updateHud();
  }

  function computeScore() {
    return kills * 10 + Math.floor(time) * 10 + player.level * 50;
  }

  function formatTime(t) {
    const m = Math.floor(t / 60);
    const s = Math.floor(t % 60);
    return String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0');
  }

  function getBest() {
    return Number(localStorage.getItem(BEST_KEY) || 0) || 0;
  }

  // ==================== HUD ====================
  function updateHud() {
    if (!player) return;
    const st = player.stats;
    xpFill.style.width = Math.min(100, (player.xp / player.xpNext) * 100) + '%';
    levelBadge.textContent = 'Lv.' + player.level;
    hpFill.style.width = Math.max(0, (player.hp / st.maxHp) * 100) + '%';
    hpText.textContent = Math.max(0, Math.ceil(player.hp)) + ' / ' + st.maxHp;
    killEl.textContent = String(kills);
    timerEl.textContent = formatTime(time);
    stageNumEl.textContent = String(stage);

    if (activeBoss && !activeBoss.dead) {
      bossBar.classList.remove('hidden');
      bossName.textContent = activeBoss.bossName + ' · 第 ' + stage + ' 关';
      bossHpText.textContent = Math.max(0, Math.ceil(activeBoss.hp)) + ' / ' + Math.ceil(activeBoss.maxHp);
      bossHpFill.style.width = Math.max(0, (activeBoss.hp / activeBoss.maxHp) * 100) + '%';
    } else {
      bossBar.classList.add('hidden');
    }

    if (combo >= 5) {
      comboEl.style.display = 'block';
      comboEl.textContent = '连杀 ×' + combo;
      comboEl.classList.toggle('frenzy', combo >= FRENZY_COMBO);
      comboEl.style.opacity = Math.max(0.25, Math.min(1, comboTimer / 1.6)).toFixed(2);
    } else {
      comboEl.style.display = 'none';
    }
  }

  // ==================== Flow control ====================
  function startGame() {
    Sound.prepare();
    resetWorld();
    state = STATE.PLAYING;
    startScreen.classList.add('hidden');
    levelupScreen.classList.add('hidden');
    pauseScreen.classList.add('hidden');
    gameoverScreen.classList.add('hidden');
    hud.classList.remove('hidden');
    updateHud();
    announce('第 1 关 · ' + stageTheme() + ' 开启！大宝不行？用飞刃说话！');
    addShout(player.x, player.y - 54, '大宝不行？');
    sfx('shout');
  }

  function goHome() {
    state = STATE.MENU;
    gameoverScreen.classList.add('hidden');
    levelupScreen.classList.add('hidden');
    pauseScreen.classList.add('hidden');
    hud.classList.add('hidden');
    startScreen.classList.remove('hidden');
    resetWorld();
    bestScoreEl.textContent = String(getBest());
  }

  function togglePause() {
    if (state === STATE.PLAYING) {
      state = STATE.PAUSED;
      joy = null;
      pauseScreen.classList.remove('hidden');
    } else if (state === STATE.PAUSED) {
      state = STATE.PLAYING;
      pauseScreen.classList.add('hidden');
      Sound.prepare();
    }
  }

  function gameOver() {
    if (state === STATE.GAMEOVER) return;
    state = STATE.GAMEOVER;
    joy = null;
    sfx('gameover');
    shake = Math.max(shake, 20);

    const finalScore = computeScore();
    const best = getBest();
    const isNew = finalScore > best;
    if (isNew) {
      try { localStorage.setItem(BEST_KEY, String(finalScore)); } catch (err) {}
    }

    $('go-time').textContent = formatTime(time);
    $('go-level').textContent = 'Lv.' + player.level;
    $('go-kills').textContent = String(kills);
    $('go-combo').textContent = '×' + bestCombo;
    $('go-score').textContent = String(finalScore);
    $('go-best').textContent = String(Math.max(best, finalScore));
    $('go-new').classList.toggle('hidden', !isNew);
    bestScoreEl.textContent = String(Math.max(best, finalScore));
    gameoverScreen.classList.remove('hidden');
  }

  function toggleMute() {
    const muted = Sound.toggleMute();
    muteBtn.textContent = muted ? '音效 关' : '音效 开';
    if (!muted) Sound.prepare();
  }

  $('start-btn').addEventListener('click', startGame);
  $('go-restart-btn').addEventListener('click', startGame);
  $('go-menu-btn').addEventListener('click', goHome);
  $('resume-btn').addEventListener('click', togglePause);
  $('restart-btn').addEventListener('click', startGame);
  pauseBtn.addEventListener('click', togglePause);
  muteBtn.addEventListener('click', toggleMute);

  // ==================== Rendering ====================
  function drawAmbient(t) {
    ctx.globalCompositeOperation = 'lighter';
    const theme = STAGE_THEMES[(Math.max(1, stage) - 1) % STAGE_THEMES.length];
    const blobs = [
      { x: W * (0.25 + 0.06 * Math.sin(t * 0.11)), y: H * (0.3 + 0.06 * Math.cos(t * 0.09)), r: Math.max(W, H) * 0.42, c: theme[0] },
      { x: W * (0.78 + 0.05 * Math.cos(t * 0.13)), y: H * (0.68 + 0.05 * Math.sin(t * 0.12)), r: Math.max(W, H) * 0.38, c: theme[1] },
    ];
    for (let i = 0; i < blobs.length; i++) {
      const b = blobs[i];
      const g = ctx.createRadialGradient(b.x, b.y, 0, b.x, b.y, b.r);
      g.addColorStop(0, b.c);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
    }
    ctx.globalCompositeOperation = 'source-over';
  }

  function drawGrid() {
    const hw = W / 2 / zoom + 40;
    const hh = H / 2 / zoom + 40;
    const x0 = camera.x - hw;
    const x1 = camera.x + hw;
    const y0 = camera.y - hh;
    const y1 = camera.y + hh;
    const step = 90;
    ctx.lineWidth = 1 / zoom;
    const startX = Math.floor(x0 / step) * step;
    for (let x = startX; x <= x1; x += step) {
      const major = Math.round(x / step) % 5 === 0;
      ctx.strokeStyle = major ? 'rgba(110,150,255,0.16)' : 'rgba(90,120,200,0.07)';
      ctx.beginPath();
      ctx.moveTo(x, y0);
      ctx.lineTo(x, y1);
      ctx.stroke();
    }
    const startY = Math.floor(y0 / step) * step;
    for (let y = startY; y <= y1; y += step) {
      const major = Math.round(y / step) % 5 === 0;
      ctx.strokeStyle = major ? 'rgba(110,150,255,0.16)' : 'rgba(90,120,200,0.07)';
      ctx.beginPath();
      ctx.moveTo(x0, y);
      ctx.lineTo(x1, y);
      ctx.stroke();
    }
  }

  function drawBounds() {
    ctx.save();
    ctx.strokeStyle = 'rgba(90, 150, 255, 0.4)';
    ctx.lineWidth = 4;
    ctx.shadowColor = 'rgba(90, 150, 255, 0.6)';
    ctx.shadowBlur = 18;
    ctx.strokeRect(-WORLD, -WORLD, WORLD * 2, WORLD * 2);
    ctx.restore();
  }

  function drawGems() {
    if (!gems.length) return;
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < gems.length; i++) {
      const g = gems[i];
      const pulse = 1 + Math.sin(g.age * 6 + g.seed) * 0.18;
      const col = g.value >= 12 ? '#ffd447' : g.value >= 4 ? '#8dff6a' : '#4fe8ff';
      ctx.globalAlpha = 0.28;
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.arc(g.x, g.y, g.r * 2.4, 0, TAU);
      ctx.fill();

      ctx.globalAlpha = 0.95;
      const r = g.r * pulse;
      ctx.save();
      ctx.translate(g.x, g.y);
      ctx.rotate(g.age * 2 + g.seed);
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.moveTo(0, -r);
      ctx.lineTo(r * 0.75, 0);
      ctx.lineTo(0, r);
      ctx.lineTo(-r * 0.75, 0);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }

  function drawHazards() {
    for (let i = 0; i < hazards.length; i++) {
      const z = hazards[i];
      ctx.save();
      ctx.translate(z.x, z.y);
      if (z.type === 'freeze') {
        const k = Math.min(1, z.t / z.windup);
        if (!z.done) {
          ctx.strokeStyle = 'rgba(140, 230, 255, 0.85)';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.arc(0, 0, z.r, 0, TAU);
          ctx.stroke();
          ctx.fillStyle = 'rgba(120, 210, 255, 0.18)';
          ctx.beginPath();
          ctx.arc(0, 0, z.r * k, 0, TAU);
          ctx.fill();
          ctx.strokeStyle = 'rgba(200, 245, 255, 0.9)';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(0, 0, z.r * k, 0, TAU);
          ctx.stroke();
        } else {
          ctx.strokeStyle = 'rgba(200, 245, 255, ' + Math.max(0, 1 - (z.t - z.windup) / 0.35).toFixed(2) + ')';
          ctx.lineWidth = 5;
          ctx.beginPath();
          ctx.arc(0, 0, z.r, 0, TAU);
          ctx.stroke();
        }
        ctx.restore();
        continue;
      }
      if (z.t < z.windup) {
        const k = z.t / z.windup;
        ctx.strokeStyle = 'rgba(255, 120, 40, ' + (0.4 + 0.5 * k).toFixed(2) + ')';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(0, 0, z.r, 0, TAU);
        ctx.stroke();
        ctx.fillStyle = 'rgba(255, 90, 30, 0.12)';
        ctx.beginPath();
        ctx.arc(0, 0, z.r * k, 0, TAU);
        ctx.fill();
        ctx.restore();
        continue;
      }
      const rem = Math.max(0, z.life / (z.duration || 4.2));
      const flick = 0.85 + Math.sin(time * 16 + z.seed) * 0.1;
      ctx.globalAlpha = Math.min(1, rem * 2);
      ctx.globalCompositeOperation = 'lighter';
      const fg = ctx.createRadialGradient(0, 0, 0, 0, 0, z.r * flick);
      fg.addColorStop(0, 'rgba(255, 200, 80, 0.55)');
      fg.addColorStop(0.55, 'rgba(255, 90, 20, 0.35)');
      fg.addColorStop(1, 'rgba(120, 10, 0, 0)');
      ctx.fillStyle = fg;
      ctx.beginPath();
      ctx.arc(0, 0, z.r * flick, 0, TAU);
      ctx.fill();
      ctx.globalCompositeOperation = 'source-over';
      ctx.strokeStyle = 'rgba(255, 140, 50, 0.8)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, z.r, 0, TAU);
      ctx.stroke();
      ctx.restore();
    }
  }

  function drawDrops() {
    if (!drops.length) return;
    for (let i = 0; i < drops.length; i++) {
      const d = drops[i];
      const info = DROP_TYPES[d.kind];
      const isBomb = d.kind === 'bomb';
      const pulse = 1 + Math.sin(time * (isBomb ? 8 : 6) + d.seed) * (isBomb ? 0.13 : 0.08);
      let alpha = 1;
      if (d.life < 4) alpha = 0.35 + 0.65 * Math.abs(Math.sin(time * 12 + d.seed));
      ctx.save();
      ctx.translate(d.x, d.y);
      ctx.globalAlpha = alpha;

      if (isBomb) {
        // 灭世轰炸：旋转金色光芒
        ctx.save();
        ctx.rotate(time * 1.6 + d.seed);
        ctx.globalCompositeOperation = 'lighter';
        for (let k = 0; k < 8; k++) {
          ctx.save();
          ctx.rotate((k / 8) * TAU);
          ctx.fillStyle = 'rgba(255, 190, 60, 0.22)';
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(46 * pulse, -7);
          ctx.lineTo(46 * pulse, 7);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        }
        ctx.restore();
      }

      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = info.glow;
      ctx.beginPath();
      ctx.arc(0, 0, (isBomb ? 46 : 34) * pulse, 0, TAU);
      ctx.fill();
      ctx.globalCompositeOperation = 'source-over';

      const br = isBomb ? 21 : 16;
      ctx.fillStyle = '#081020';
      ctx.beginPath();
      ctx.arc(0, 0, br, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = info.color;
      ctx.lineWidth = isBomb ? 3.5 : 2.5;
      ctx.beginPath();
      ctx.arc(0, 0, br * pulse, 0, TAU);
      ctx.stroke();
      if (isBomb) {
        ctx.strokeStyle = 'rgba(255, 240, 180, 0.75)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(0, 0, br * pulse + 5, 0, TAU);
        ctx.stroke();
      }

      if (d.kind === 'shield') {
        ctx.fillStyle = info.color;
        ctx.beginPath();
        ctx.moveTo(0, -9);
        ctx.lineTo(8, -5);
        ctx.lineTo(8, 2);
        ctx.quadraticCurveTo(8, 8, 0, 11);
        ctx.quadraticCurveTo(-8, 8, -8, 2);
        ctx.lineTo(-8, -5);
        ctx.closePath();
        ctx.fill();
      } else if (d.kind === 'turret') {
        ctx.fillStyle = info.color;
        ctx.beginPath();
        ctx.arc(0, 4, 5, 0, TAU);
        ctx.fill();
        ctx.fillRect(-2.5, -10, 5, 13);
      } else if (d.kind === 'heal') {
        ctx.fillStyle = info.color;
        ctx.fillRect(-3, -9, 6, 18);
        ctx.fillRect(-9, -3, 18, 6);
      } else if (d.kind === 'magnet') {
        ctx.strokeStyle = info.color;
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(-6, -7);
        ctx.lineTo(-6, 2);
        ctx.arc(0, 2, 6, Math.PI, 0, true);
        ctx.lineTo(6, -7);
        ctx.stroke();
      } else if (d.kind === 'bomb') {
        ctx.fillStyle = info.color;
        ctx.beginPath();
        for (let k = 0; k < 8; k++) {
          const a = (k / 8) * TAU;
          const rr = k % 2 === 0 ? 14 : 6;
          const px = Math.cos(a) * rr;
          const py = Math.sin(a) * rr;
          if (k === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#fff6c9';
        ctx.beginPath();
        ctx.arc(0, 0, 4, 0, TAU);
        ctx.fill();
      }
      ctx.restore();

      if (isBomb) {
        // 灭世轰炸：大号金色渐变文字标签
        const label = '灭世轰炸';
        const bob = Math.sin(time * 5 + d.seed) * 2;
        ctx.save();
        ctx.translate(d.x, d.y - 46 + bob);
        const sc = 1 + Math.sin(time * 7 + d.seed) * 0.06;
        ctx.scale(sc, sc);
        ctx.globalAlpha = alpha;
        ctx.textAlign = 'center';
        ctx.font = '900 24px "PingFang SC", "Microsoft YaHei", system-ui, sans-serif';
        ctx.lineWidth = 6;
        ctx.strokeStyle = 'rgba(40, 8, 0, 0.9)';
        ctx.strokeText(label, 0, 0);
        const tg = ctx.createLinearGradient(0, -20, 0, 6);
        tg.addColorStop(0, '#fff7c2');
        tg.addColorStop(0.5, '#ffd447');
        tg.addColorStop(1, '#ff7a1a');
        ctx.fillStyle = tg;
        ctx.fillText(label, 0, 0);
        ctx.strokeStyle = 'rgba(255, 220, 120, 0.85)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(-36, 7);
        ctx.lineTo(36, 7);
        ctx.stroke();
        ctx.restore();
      }
    }
    ctx.globalAlpha = 1;
  }

  function drawTurrets() {
    for (let i = 0; i < turrets.length; i++) {
      const t = turrets[i];
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = 'rgba(255, 170, 60, 0.22)';
      ctx.beginPath();
      ctx.arc(t.x, t.y, 30, 0, TAU);
      ctx.fill();
      ctx.globalCompositeOperation = 'source-over';
      ctx.save();
      ctx.translate(t.x, t.y);
      ctx.fillStyle = '#5a3a10';
      ctx.beginPath();
      ctx.arc(0, 0, 15, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#ffb347';
      ctx.beginPath();
      ctx.arc(0, 0, 11, 0, TAU);
      ctx.fill();
      ctx.rotate(t.angle);
      ctx.fillStyle = '#ffe2a8';
      ctx.fillRect(4, -4, 22, 8);
      ctx.fillStyle = '#5a3a10';
      ctx.fillRect(20, -5, 7, 10);
      ctx.rotate(-t.angle);
      const k = Math.max(0, t.life / t.maxLife);
      ctx.strokeStyle = 'rgba(255, 210, 120, 0.9)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, 19, -Math.PI / 2, -Math.PI / 2 + TAU * k);
      ctx.stroke();
      ctx.restore();
    }
  }

  function polygonPath(sides, radius, rotation) {
    ctx.beginPath();
    for (let i = 0; i < sides; i++) {
      const a = (rotation || 0) + (i * TAU) / sides - Math.PI / 2;
      const x = Math.cos(a) * radius;
      const y = Math.sin(a) * radius;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
  }

  function drawEnemies() {
    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i];
      if (e.dead) continue;
      const flashing = e.flash > 0;
      ctx.save();
      ctx.translate(e.x, e.y);
      const col = flashing ? '#ffffff' : e.color;
      const col2 = flashing ? '#ffffff' : e.color2;

      if (e.shape === 'circle') {
        ctx.fillStyle = col2;
        ctx.beginPath();
        ctx.arc(0, 0, e.r, 0, TAU);
        ctx.fill();
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.arc(0, 0, e.r * 0.8, 0, TAU);
        ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.25)';
        ctx.beginPath();
        ctx.arc(-e.r * 0.25, -e.r * 0.3, e.r * 0.3, 0, TAU);
        ctx.fill();
        if (e.r >= 10) {
          ctx.fillStyle = 'rgba(5,10,20,0.8)';
          ctx.beginPath();
          ctx.arc(-e.r * 0.28, -e.r * 0.05, e.r * 0.13, 0, TAU);
          ctx.fill();
          ctx.beginPath();
          ctx.arc(e.r * 0.28, -e.r * 0.05, e.r * 0.13, 0, TAU);
          ctx.fill();
        }
      } else if (e.shape === 'tri') {
        const ang = Math.atan2(player.y - e.y, player.x - e.x);
        ctx.rotate(ang);
        ctx.fillStyle = col2;
        ctx.beginPath();
        ctx.moveTo(e.r * 1.2, 0);
        ctx.lineTo(-e.r, e.r * 0.95);
        ctx.lineTo(-e.r * 0.45, 0);
        ctx.lineTo(-e.r, -e.r * 0.95);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.moveTo(e.r * 0.85, 0);
        ctx.lineTo(-e.r * 0.7, e.r * 0.6);
        ctx.lineTo(-e.r * 0.3, 0);
        ctx.lineTo(-e.r * 0.7, -e.r * 0.6);
        ctx.closePath();
        ctx.fill();
      } else if (e.shape === 'hex') {
        ctx.rotate(e.rot + time * 0.4);
        ctx.fillStyle = col2;
        polygonPath(6, e.r, 0);
        ctx.fill();
        ctx.fillStyle = col;
        polygonPath(6, e.r * 0.78, 0);
        ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.2)';
        polygonPath(6, e.r * 0.3, 0);
        ctx.fill();
      } else if (e.shape === 'diamond') {
        ctx.strokeStyle = 'rgba(255,210,70,0.45)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(0, 0, e.r * 1.35 + Math.sin(time * 4) * 3, 0, TAU);
        ctx.stroke();
        ctx.rotate(e.rot + time * 1.2);
        ctx.fillStyle = col2;
        ctx.beginPath();
        ctx.moveTo(0, -e.r * 1.15);
        ctx.lineTo(e.r, 0);
        ctx.lineTo(0, e.r * 1.15);
        ctx.lineTo(-e.r, 0);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.moveTo(0, -e.r * 0.8);
        ctx.lineTo(e.r * 0.7, 0);
        ctx.lineTo(0, e.r * 0.8);
        ctx.lineTo(-e.r * 0.7, 0);
        ctx.closePath();
        ctx.fill();
      } else if (e.shape === 'giant') {
        ctx.rotate(Math.sin(time * 1.4 + e.rot) * 0.12);
        ctx.fillStyle = col2;
        polygonPath(8, e.r, 0);
        ctx.fill();
        ctx.fillStyle = col;
        polygonPath(8, e.r * 0.8, 0);
        ctx.fill();
        ctx.fillStyle = 'rgba(6,14,24,0.8)';
        ctx.beginPath();
        ctx.arc(0, 0, e.r * 0.32, 0, TAU);
        ctx.fill();
        ctx.fillStyle = flashing ? '#ffffff' : '#eafff4';
        ctx.beginPath();
        ctx.arc(-e.r * 0.26, -e.r * 0.16, e.r * 0.11, 0, TAU);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(e.r * 0.26, -e.r * 0.16, e.r * 0.11, 0, TAU);
        ctx.fill();
      } else if (e.shape === 'orb') {
        const pulse = 1 + Math.sin(time * 8 + e.rot) * 0.08;
        ctx.globalCompositeOperation = 'lighter';
        ctx.fillStyle = 'rgba(255,40,60,0.26)';
        ctx.beginPath();
        ctx.arc(0, 0, e.r * 2.1 * pulse, 0, TAU);
        ctx.fill();
        ctx.globalCompositeOperation = 'source-over';
        const og = ctx.createRadialGradient(-e.r * 0.3, -e.r * 0.35, e.r * 0.1, 0, 0, e.r);
        og.addColorStop(0, flashing ? '#ffffff' : '#ffb3b8');
        og.addColorStop(0.45, flashing ? '#ffffff' : '#ff3346');
        og.addColorStop(1, flashing ? '#ffffff' : '#8a0012');
        ctx.fillStyle = og;
        ctx.beginPath();
        ctx.arc(0, 0, e.r * pulse, 0, TAU);
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,120,130,0.85)';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(0, 0, e.r * pulse + 2, 0, TAU);
        ctx.stroke();
        ctx.fillStyle = 'rgba(255,255,255,0.75)';
        ctx.beginPath();
        ctx.arc(-e.r * 0.32, -e.r * 0.38, e.r * 0.2, 0, TAU);
        ctx.fill();
      } else if (e.shape === 'boss') {
        if (e.chargeState === 1) {
          ctx.strokeStyle = 'rgba(255, 80, 110, 0.85)';
          ctx.lineWidth = 5;
          ctx.beginPath();
          ctx.arc(0, 0, e.r * 1.6 + Math.sin(time * 30) * 4, 0, TAU);
          ctx.stroke();
        }
        const pulse = 1 + Math.sin(time * 5) * 0.03;
        ctx.rotate(e.rot + time * 0.5);
        ctx.fillStyle = col2;
        for (let k = 0; k < 10; k++) {
          ctx.save();
          ctx.rotate((k / 10) * TAU);
          ctx.beginPath();
          ctx.moveTo(e.r * 0.92, -e.r * 0.16);
          ctx.lineTo(e.r * 1.3 * pulse, 0);
          ctx.lineTo(e.r * 0.92, e.r * 0.16);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        }
        ctx.fillStyle = col2;
        ctx.beginPath();
        ctx.arc(0, 0, e.r, 0, TAU);
        ctx.fill();
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.arc(0, 0, e.r * 0.8, 0, TAU);
        ctx.fill();
        ctx.fillStyle = flashing ? '#ffffff' : '#2a0410';
        ctx.beginPath();
        ctx.arc(0, 0, e.r * 0.34, 0, TAU);
        ctx.fill();
        ctx.fillStyle = flashing ? '#ffffff' : '#ffd447';
        ctx.beginPath();
        ctx.arc(0, 0, e.r * 0.16, 0, TAU);
        ctx.fill();
      }
      ctx.restore();

      if ((e.elite || e.type === 'giant') && e.hp < e.maxHp) {
        ctx.save();
        ctx.translate(e.x, e.y - e.r - 14);
        ctx.fillStyle = 'rgba(0,0,0,0.55)';
        ctx.fillRect(-e.r, -3, e.r * 2, 6);
        ctx.fillStyle = e.type === 'giant' ? '#7dffb0' : '#ffd447';
        ctx.fillRect(-e.r, -3, e.r * 2 * Math.max(0, e.hp / e.maxHp), 6);
        ctx.restore();
      }
    }
  }

  function drawNovas() {
    if (!novas.length) return;
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < novas.length; i++) {
      const n = novas[i];
      const k = Math.min(1, n.age / n.dur);
      const alpha = 1 - k;
      ctx.strokeStyle = n.color;
      ctx.globalAlpha = alpha * 0.9;
      ctx.lineWidth = 5 + 10 * (1 - k);
      ctx.beginPath();
      ctx.arc(n.x, n.y, n.r, 0, TAU);
      ctx.stroke();
      ctx.globalAlpha = alpha * 0.2;
      ctx.fillStyle = n.color;
      ctx.beginPath();
      ctx.arc(n.x, n.y, n.r, 0, TAU);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }

  function drawOrbitBlades() {
    const st = player.stats;
    if (st.orbit <= 0) return;
    const R = 74;
    for (let i = 0; i < st.orbit; i++) {
      const a = player.orbitAngle + (i * TAU) / st.orbit;
      const bx = player.x + Math.cos(a) * R;
      const by = player.y + Math.sin(a) * R;
      ctx.save();
      ctx.translate(bx, by);
      ctx.rotate(a + Math.PI / 2 + time * 12);
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = 'rgba(90,200,255,0.22)';
      ctx.beginPath();
      ctx.arc(0, 0, 20, 0, TAU);
      ctx.fill();
      ctx.globalCompositeOperation = 'source-over';
      ctx.fillStyle = '#9fe8ff';
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(0, -16);
      ctx.quadraticCurveTo(7, -3, 0, 16);
      ctx.quadraticCurveTo(-7, -3, 0, -16);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  }

  function drawBullets() {
    if (!bullets.length) return;
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = 'rgba(60,180,255,0.32)';
    for (let i = 0; i < bullets.length; i++) {
      const b = bullets[i];
      ctx.beginPath();
      ctx.arc(b.x - b.vx * 0.018, b.y - b.vy * 0.018, b.r * 1.05, 0, TAU);
      ctx.fill();
    }
    ctx.globalCompositeOperation = 'source-over';
    for (let i = 0; i < bullets.length; i++) {
      const b = bullets[i];
      ctx.save();
      ctx.translate(b.x, b.y);
      ctx.rotate(b.angle);
      const r = b.r;
      ctx.fillStyle = b.crit ? '#ffe066' : b.turret ? '#ffb347' : '#aef3ff';
      ctx.beginPath();
      ctx.moveTo(r * 2.1, 0);
      ctx.quadraticCurveTo(0, r * 1.1, -r * 1.2, 0);
      ctx.quadraticCurveTo(0, -r * 1.1, r * 2.1, 0);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(r * 1.3, 0);
      ctx.quadraticCurveTo(0, r * 0.45, -r * 0.6, 0);
      ctx.quadraticCurveTo(0, -r * 0.45, r * 1.3, 0);
      ctx.fill();
      ctx.restore();
    }
  }

  function drawPlayerHpBar() {
    const p = player;
    const w = 46;
    const h = 6;
    const x = p.x - w / 2;
    const y = p.y - p.r - 20;
    const ratio = Math.max(0, Math.min(1, p.hp / p.stats.maxHp));
    ctx.save();
    ctx.fillStyle = 'rgba(6, 10, 20, 0.78)';
    ctx.fillRect(x - 1, y - 1, w + 2, h + 2);
    ctx.fillStyle = p.hurtFlash > 0 ? '#ffffff' : ratio > 0.5 ? '#5dff9d' : ratio > 0.25 ? '#ffd447' : '#ff5d6e';
    ctx.fillRect(x, y, w * ratio, h);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.6)';
    ctx.lineWidth = 1;
    ctx.strokeRect(x - 1, y - 1, w + 2, h + 2);
    if (p.shieldTime > 0) {
      ctx.fillStyle = 'rgba(95, 220, 255, 0.9)';
      ctx.fillRect(x, y - 7, w * Math.min(1, p.shieldTime / 10), 3);
    }
    ctx.restore();
  }

  function drawPlayer() {
    const p = player;
    const blink = p.invuln > 0 && Math.floor(p.invuln * 20) % 2 === 0;
    const frenzy = combo >= FRENZY_COMBO;

    ctx.save();
    ctx.translate(p.x, p.y);

    // outer glow
    ctx.globalCompositeOperation = 'lighter';
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 48);
    if (frenzy) {
      g.addColorStop(0, 'rgba(255,190,80,0.6)');
      g.addColorStop(1, 'rgba(255,140,40,0)');
    } else {
      g.addColorStop(0, 'rgba(80,220,255,0.55)');
      g.addColorStop(1, 'rgba(80,220,255,0)');
    }
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, 48, 0, TAU);
    ctx.fill();
    ctx.globalCompositeOperation = 'source-over';

    ctx.globalAlpha = blink ? 0.45 : 1;
    ctx.fillStyle = '#eafcff';
    ctx.beginPath();
    ctx.arc(0, 0, p.r, 0, TAU);
    ctx.fill();
    ctx.fillStyle = frenzy ? '#ffb347' : '#28c8ff';
    ctx.beginPath();
    ctx.arc(0, 0, p.r - 4, 0, TAU);
    ctx.fill();

    // facing pointer
    const ang = Math.atan2(p.facing.y, p.facing.x);
    ctx.rotate(ang);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(p.r + 8, 0);
    ctx.lineTo(p.r - 4, -5);
    ctx.lineTo(p.r - 4, 5);
    ctx.closePath();
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.restore();

    if (p.shieldTime > 0) {
      ctx.save();
      ctx.translate(p.x, p.y);
      const sr = (p.r + 16) * (1 + Math.sin(time * 8) * 0.05);
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = 'rgba(60, 180, 255, 0.12)';
      ctx.beginPath();
      ctx.arc(0, 0, sr, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = 'rgba(160, 240, 255, 0.4)';
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.arc(0, 0, sr, 0, TAU);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(90, 220, 255, 0.85)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(0, 0, sr, 0, TAU);
      ctx.stroke();
      ctx.globalCompositeOperation = 'source-over';
      ctx.restore();
    }

    if (p.stats.frost > 0) {
      const fr = 150 + p.stats.frost * 30;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.strokeStyle = 'rgba(120, 220, 255, 0.35)';
      ctx.lineWidth = 2;
      ctx.setLineDash([8, 10]);
      ctx.beginPath();
      ctx.arc(0, 0, fr, 0, TAU);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = 'rgba(100, 200, 255, 0.05)';
      ctx.beginPath();
      ctx.arc(0, 0, fr, 0, TAU);
      ctx.fill();
      ctx.restore();
    }

    if (p.freezeTime > 0) {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.fillStyle = 'rgba(140, 220, 255, 0.35)';
      ctx.strokeStyle = 'rgba(220, 250, 255, 0.85)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(0, -p.r - 14);
      ctx.lineTo(p.r + 12, -6);
      ctx.lineTo(p.r + 8, p.r + 8);
      ctx.lineTo(-p.r - 8, p.r + 8);
      ctx.lineTo(-p.r - 12, -6);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.6)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(-p.r * 0.5, -p.r);
      ctx.lineTo(p.r * 0.3, p.r * 0.6);
      ctx.moveTo(p.r * 0.6, -p.r * 0.6);
      ctx.lineTo(-p.r * 0.3, p.r * 0.7);
      ctx.stroke();
      ctx.restore();

      ctx.save();
      ctx.textAlign = 'center';
      ctx.font = 'bold 14px system-ui, -apple-system, "Segoe UI", sans-serif';
      ctx.lineWidth = 3;
      ctx.strokeStyle = 'rgba(5, 10, 20, 0.8)';
      ctx.strokeText('冻结 ' + p.freezeTime.toFixed(1) + 's', p.x, p.y - p.r - 30);
      ctx.fillStyle = '#9fe8ff';
      ctx.fillText('冻结 ' + p.freezeTime.toFixed(1) + 's', p.x, p.y - p.r - 30);
      ctx.restore();
    }

    if (p.hurtFlash > 0) {
      ctx.save();
      ctx.strokeStyle = 'rgba(255,70,90,' + Math.min(1, p.hurtFlash * 3).toFixed(2) + ')';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r + 10 + (0.3 - p.hurtFlash) * 40, 0, TAU);
      ctx.stroke();
      ctx.restore();
    }

    drawPlayerHpBar();
  }

  function strokePolyline(points) {
    ctx.beginPath();
    for (let i = 0; i < points.length; i++) {
      if (i === 0) ctx.moveTo(points[i].x, points[i].y);
      else ctx.lineTo(points[i].x, points[i].y);
    }
    ctx.stroke();
  }

  function drawEffects() {
    if (!effects.length) return;
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineJoin = 'round';
    for (let i = 0; i < effects.length; i++) {
      const fx = effects[i];
      const k = fx.life / fx.maxLife;
      ctx.globalAlpha = k;
      ctx.strokeStyle = 'rgba(120,210,255,0.75)';
      ctx.lineWidth = 9;
      strokePolyline(fx.points);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2.5;
      strokePolyline(fx.points);
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }

  function drawParticles() {
    if (!particles.length) return;
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < particles.length; i++) {
      const pt = particles[i];
      const k = Math.max(0, pt.life / pt.maxLife);
      ctx.globalAlpha = k;
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.size * (0.4 + 0.6 * k), 0, TAU);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }

  function drawTexts() {
    if (!texts.length) return;
    ctx.textAlign = 'center';
    for (let i = 0; i < texts.length; i++) {
      const t = texts[i];
      const k = t.life / t.maxLife;
      ctx.globalAlpha = Math.min(1, k * 1.6);
      ctx.font = 'bold ' + (t.crit ? 20 : 14) + 'px system-ui, -apple-system, "Segoe UI", sans-serif';
      ctx.lineWidth = 3;
      ctx.strokeStyle = 'rgba(5,10,20,0.75)';
      ctx.strokeText(t.str, t.x, t.y);
      ctx.fillStyle = t.color || (t.crit ? '#ffe066' : '#ffffff');
      ctx.fillText(t.str, t.x, t.y);
    }
    ctx.globalAlpha = 1;
  }

  function drawShouts() {
    if (!shouts.length) return;
    ctx.textAlign = 'center';
    for (let i = 0; i < shouts.length; i++) {
      const s = shouts[i];
      const k = s.life / s.maxLife;
      const alpha = Math.min(1, k * 2.2);
      const scale = 1 + (1 - k) * 0.22;
      ctx.save();
      ctx.translate(s.x, s.y);
      ctx.scale(scale, scale);
      ctx.globalAlpha = alpha;
      ctx.font = '900 36px "PingFang SC", "Microsoft YaHei", system-ui, sans-serif';
      ctx.lineWidth = 8;
      ctx.strokeStyle = 'rgba(40, 10, 0, 0.85)';
      ctx.strokeText(s.str, 0, 0);
      ctx.fillStyle = '#ffd447';
      ctx.fillText(s.str, 0, 0);
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  }

  function drawJoystick() {
    let dx = joy.x - joy.ox;
    let dy = joy.y - joy.oy;
    const len = Math.hypot(dx, dy);
    const max = 52;
    if (len > max) {
      dx = (dx / len) * max;
      dy = (dy / len) * max;
    }
    ctx.save();
    ctx.strokeStyle = 'rgba(120, 200, 255, 0.5)';
    ctx.fillStyle = 'rgba(20, 40, 80, 0.35)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(joy.ox, joy.oy, max, 0, TAU);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = 'rgba(120, 220, 255, 0.75)';
    ctx.beginPath();
    ctx.arc(joy.ox + dx, joy.oy + dy, 22, 0, TAU);
    ctx.fill();
    ctx.restore();
  }

  function render() {
    // screen-space background
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    const bg = ctx.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, Math.max(W, H) * 0.78);
    bg.addColorStop(0, '#0b1226');
    bg.addColorStop(1, '#05070f');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    drawAmbient(performance.now() / 1000);

    let shx = 0;
    let shy = 0;
    if (shake > 0.1) {
      shx = (Math.random() * 2 - 1) * shake;
      shy = (Math.random() * 2 - 1) * shake;
    }

    ctx.save();
    ctx.translate(W / 2 + shx, H / 2 + shy);
    ctx.scale(zoom, zoom);
    ctx.translate(-camera.x, -camera.y);

    drawGrid();

    if (player) {
      drawBounds();
      drawHazards();
      drawGems();
      drawDrops();
      drawEnemies();
      drawNovas();
      drawOrbitBlades();
      drawTurrets();
      drawBullets();
      drawPlayer();
      drawEffects();
      drawParticles();
      drawTexts();
      drawShouts();
    }

    ctx.restore();

    if (joy) drawJoystick();

    if (flash > 0.01) {
      ctx.fillStyle = 'rgba(' + flashColor + ',' + Math.min(0.65, flash).toFixed(3) + ')';
      ctx.fillRect(0, 0, W, H);
    }
  }

  // ==================== Main loop ====================
  let lastTs = 0;

  function loop(ts) {
    requestAnimationFrame(loop);
    if (!lastTs) lastTs = ts;
    let dt = (ts - lastTs) / 1000;
    lastTs = ts;
    if (dt > 0.1) dt = 0.033;
    if (dt <= 0) dt = 0.016;

    if (state !== STATE.PLAYING) joy = null;

    if (state === STATE.PLAYING) {
      if (shake > 0) shake = Math.max(0, shake - dt * 55);
      if (flash > 0) flash = Math.max(0, flash - dt * 2.4);
      if (hitstop > 0) {
        hitstop -= dt;
      } else {
        let sdt = dt;
        if (slowmo > 0) {
          slowmo -= dt;
          sdt = dt * 0.35;
        }
        update(sdt);
      }
    } else if (state === STATE.GAMEOVER) {
      if (shake > 0) shake = Math.max(0, shake - dt * 55);
      if (flash > 0) flash = Math.max(0, flash - dt * 2.4);
    }

    render();
  }

  // ==================== Init ====================
  const diffBtns = Array.from(document.querySelectorAll('.diff-btn'));
  function syncDiffUI() {
    for (let i = 0; i < diffBtns.length; i++) {
      diffBtns[i].classList.toggle('active', diffBtns[i].dataset.diff === difficulty);
    }
  }
  diffBtns.forEach((b) => {
    b.addEventListener('click', () => {
      difficulty = b.dataset.diff;
      try { localStorage.setItem('blade_horde_diff', difficulty); } catch (err) {}
      syncDiffUI();
      sfx('click');
    });
  });
  try {
    const savedDiff = localStorage.getItem('blade_horde_diff');
    if (savedDiff && DIFFICULTIES[savedDiff]) difficulty = savedDiff;
  } catch (err) {}
  syncDiffUI();
  muteBtn.textContent = Sound.isMuted() ? '音效 关' : '音效 开';
  resetWorld();
  bestScoreEl.textContent = String(getBest());
  requestAnimationFrame(loop);
})();
