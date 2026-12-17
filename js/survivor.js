/* Mashup Mayhem: Survivors - headless, deterministic run engine (no DOM, no sound). See docs/SURVIVOR_SPEC.md.
   Hot loops avoid allocations: enemies, shots and gems are pooled constructor objects, collisions use a uniform grid
   (cell 64) centred on the hero.

   API (HK.run):
     create({ seed, heroId, stage, meta, metaValues, recordEvents }) -> R   stage = arena id (or stageIndex); metaValues
       (real bonuses) wins over meta (shop levels 0..5, converted with the shop's per-level values).
     step(R, dt)          dt clamped to 1/30; no-op while R.pending or R.over.
     setMove(R, dx, dy)   joystick vector, length clamped to 1.
     setView(R, w, h)     visible world size (CSS px). Spawns appear just outside it; bombs clear it. Default 420x760.
     choose(R, i)         level-up: applies R.choices[i]. Chest: grants ALL R.choices (any index confirms).
     giveUp(R)            ends the run (result.quit = true).
   R.hero: x, y, hp, max, speed, face(-1|1), dirX/dirY (facing unit vector), moving, level, xp, xpNext, inv.t (i-frames),
     hurtT, kills, gold, revives.
   R.weapons[]: { id (evolution id once evolved), base (original weapon id), level, evo, kind, dmgDealt }.
   R.passives[]: { id, level }.   R.boss: the current boss/mini-boss E (null when none), E.name for the HP bar.
   E: id (char/token id), x, y, hp, max, r, size (draw height), speed, dmg, elite, boss, mini, final, tint, hurtT, slowT,
     stunT, knock (knockback timer), shoots, ev (event swarm), straight (>0 = stampede runner).
   S (R.shots) by kind; all have kind, x, y, vx, vy, r, t, life, weapon (id), evo, color, delay (skip drawing while > 0):
     projectile  ball / paper plane (weapon tells which), ang = heading
     spread      confetti shard, ang
     orbit       ramen bowl circling the hero, ang
     aura        field centred on the hero, r = radius
     zone        puddle at x,y with radius r; fire = true for burning barrel puddles
     chain       lightning: pts (Float32Array) holds n points x0,y0,x1,y1..., fades over life
     boomerang   wrench, ang spins
     lob         barrel: x,y on the ground track, z = height above it, sx,sy -> tx,ty
     beam        laser from the hero: ang, len, wid
     nova        ring centred on the hero, r grows to maxR
     summon      intern helper at x,y (id = token id to draw), ang 0|PI facing
     whip        slap rectangle from the hero: ang (0, PI, -PI/2, PI/2), len, wid
     rain        pizza falling onto x,y; z = height, r = splash radius
     mine        banana peel at x,y; maxR = blast radius; armed > 0 while arming
     eshot       hostile bullet (hostile = true; boss = true for boss rings; id = shooter id)
   R.fx[]: { kind:'dash', x, y, ang, len, w, t, life } boss dash telegraphs.
   R.gems[]: { x, y, v, size 1|2|3, fly, merged }.  R.pickups[]: { kind:'chest'|'magnet'|'heal'|'bomb'|'coin', x, y, v }.
   Events (R.recordEvents; drain with R.events.splice(0)), each { type, ... }: hit{x,y,dmg,crit,weapon}, kill{x,y,id,elite,boss},
     levelup{level}, pickup{kind,x,y,v}, chest, bosswarn{name,final}, bossspawn{name,id,final}, herohit{dmg,x,y}, revive{x,y},
     evolve{id,from}, swarm{text,kind,id}, boom{x,y,r,weapon}, over{won}.
   R.result (when over): { won, quit, time, kills, level, gold, heroId, stage, weapons:[{id,base,name,level,evo,dmg}], passives }. */
(function (root) {
  'use strict';
  const HK = (root.HK = root.HK || {});
  const WD = () => HK.weapons;
  const TAU = Math.PI * 2;
  const CELL = 64, GN = 48, GSIZE = GN * GN, MAXR = 24, MAXE = 560, MAXS = 900, HERO_R = 14;
  const MAGNET_BASE = 100, GEM_DRIFT_T = 12, RUN_LEN = 600, MINI_T = [180, 360], BOSS_T = 540;

  // ---------------------------------------------------------------- rng
  function rnd(R) {
    let a = (R.rs = (R.rs + 0x6D2B79F5) | 0);
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  function hash(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }

  // ---------------------------------------------------------------- stages, enemies, waves
  const STAGE_IDS = ['cul_de_sac', 'food_court', 'haunted_mall', 'space_dump', 'volcano_spa', 'retro_arcade'];
  // hp/dmg/rate multipliers per stage (stage 1 = index 0)
  const STAGES = STAGE_IDS.map((id, i) => ({ id, index: i, hp: 1 + 0.11 * i + 0.012 * i * i, dmg: 1 + 0.08 * i, rate: 1 + 0.03 * i, speed: 1 + 0.015 * i }));

  // fodder tokens (survivor scale). xp = gem value.
  const FODDER = {
    pip: { hp: 5, speed: 52, dmg: 3, xp: 1, size: 30 },
    imp: { hp: 7, speed: 68, dmg: 3, xp: 1, size: 30 },
    drone: { hp: 6, speed: 58, dmg: 2, xp: 1, size: 30, shoots: 1 },
    skelly: { hp: 15, speed: 48, dmg: 4, xp: 2, size: 34 },
    goo: { hp: 32, speed: 36, dmg: 5, xp: 2, size: 38 },
    bot: { hp: 44, speed: 40, dmg: 6, xp: 3, size: 38 }
  };
  // minute-by-minute wave table: spawns per second (interpolated toward the next minute), live cap, weighted enemy mix.
  // 'common' = a common parody character of the stage, 'rare' = an elite (rare character).
  const WAVES = [
    { rate: 2.5, cap: 90, mix: [['pip', 7], ['imp', 2]] },
    { rate: 9, cap: 150, mix: [['pip', 4], ['imp', 3], ['drone', 3], ['skelly', 1]] },
    { rate: 12, cap: 200, mix: [['imp', 3], ['skelly', 3], ['drone', 2], ['goo', 1], ['common', 2]] },
    { rate: 14, cap: 250, mix: [['skelly', 3], ['goo', 2], ['bot', 1], ['common', 3]] },
    { rate: 16, cap: 300, mix: [['imp', 2], ['skelly', 2], ['goo', 2], ['bot', 2], ['common', 4], ['rare', 0.14]] },
    { rate: 18, cap: 340, mix: [['imp', 2], ['goo', 2], ['bot', 2], ['common', 5], ['rare', 0.18]] },
    { rate: 20, cap: 380, mix: [['skelly', 2], ['bot', 3], ['common', 6], ['rare', 0.22]] },
    { rate: 22, cap: 400, mix: [['imp', 3], ['bot', 3], ['common', 7], ['rare', 0.26]] },
    { rate: 25, cap: 400, mix: [['imp', 3], ['goo', 2], ['bot', 3], ['common', 8], ['rare', 0.3]] },
    { rate: 28, cap: 400, mix: [['imp', 4], ['bot', 3], ['common', 9], ['rare', 0.34]] }
  ];
  // themed swarm events (~every 70-90 s)
  const EVENTS = [
    { t: 60, kind: 'ring', id: 'pip', n: 28, text: 'Surrounded by Pips!' },
    { t: 125, kind: 'stampede', id: 'b_mini_yuns', n: 30, text: 'A stampede of Mini-Yuns!' },
    { t: 195, kind: 'swarm', id: 'b_fluffle_tribs', n: 44, text: 'The Fluffle Tribs are multiplying!' },
    { t: 260, kind: 'stampede', id: 'b_stormtroopsies', n: 40, text: 'Stormtroopsies charge! They still miss.' },
    { t: 325, kind: 'ring', id: 'a_background_ninjas', n: 44, text: 'Every background ninja at once!' },
    { t: 395, kind: 'swarm', id: 'a_pixel_pests', n: 56, text: 'Pixel Pest infestation!' },
    { t: 460, kind: 'stampede', id: 'b_mini_yuns', n: 54, text: 'The Mini-Yuns are back. Angrier.' },
    { t: 520, kind: 'ring', id: 'skelly', n: 60, text: 'Skelly conga line!' },
    { t: 575, kind: 'swarm', id: 'b_fluffle_tribs', n: 70, text: 'Fluffle Tribs: the sequel nobody asked for.' }
  ];
  const BOSSES = [
    { t: MINI_T[0], kind: "mini", hp: 2000, dmg: 12, speed: 54, size: 100, xp: 60 },
    { t: MINI_T[1], kind: "mini", hp: 4000, dmg: 17, speed: 58, size: 112, xp: 120 },
    { t: BOSS_T, kind: "final", hp: 27000, dmg: 22, speed: 60, size: 140, xp: 200 }
  ];
  const hpScale = m => HP_K * (1 + 0.35 * m + 0.08 * m * m + (m > 6 ? 0.85 * (m - 6) * (m - 6) : 0));
  const dmgScale = m => DMG_K * (1 + 0.3 * m);
  const stageRamp = m => Math.min(1, 0.2 + 0.12 * m);
  const HP_K = 1.2, DMG_K = 0.45, INV_T = 0.5, SPEED_GROW = 0.05, SHOOT_CD = 7, SHOOT_RANGE = 330, ESHOT_SPEED = 150;

  const poolCache = {};
  function stagePool(idx) {
    if (poolCache[idx]) return poolCache[idx];
    const chars = (HK.cards && HK.cards.CHARACTERS) || [];
    const sid = STAGE_IDS[idx] || 'x';
    const EXCL = { b_mini_yuns: 1, b_fluffle_tribs: 1, b_stormtroopsies: 1, a_background_ninjas: 1, a_pixel_pests: 1 };
    const by = r => chars.filter(c => c.rarity === r && !EXCL[c.id]).sort((a, b) => hash(sid + a.id) - hash(sid + b.id));
    const byG = r => chars.filter(c => c.rarity === r && !EXCL[c.id]).sort((a, b) => hash(a.id) - hash(b.id)); // global order
    const shooter = c => c.role === 'ranged' || c.role === 'siege';
    const co = by('common'), ra = by('rare'), ep = byG('epic'), le = byG('legendary');
    // every stage: 7 brawlers + 3 shooters among the commons, 6 rare elites, its own 2 epic mini-bosses and legendary boss
    const p = {
      common: co.filter(c => !shooter(c)).slice(0, 7).concat(co.filter(shooter).slice(0, 3)),
      rare: ra.filter(c => !shooter(c)).slice(0, 4).concat(ra.filter(shooter).slice(0, 2)),
      mini: [ep[(2 * idx) % ep.length] || ra[0], ep[(2 * idx + 1) % ep.length] || ra[1]], boss: le[idx % le.length] || ep[0]
    };
    poolCache[idx] = p;
    return p;
  }
  const nameOf = id => { const c = HK.cards && HK.cards.byId && HK.cards.byId(id); return (c && c.name) || id; };

  // ---------------------------------------------------------------- xp curve
  function xpFor(level) {
    if (level < 10) return 5 + 15 * (level - 1);
    if (level < 20) return 150 + 26 * (level - 10);
    if (level < 40) return 420 + 40 * (level - 20);
    return 1220 + 50 * (level - 40);
  }

  // ---------------------------------------------------------------- create
  const META_PER = { might: 0.05, maxhp: 10, speed: 0.04, magnet: 0.15, luck: 0.05, growth: 0.05, revive: 1 };
  const STATS = ['might', 'haste', 'area', 'speed', 'maxhp', 'regen', 'magnet', 'armor', 'luck', 'growth', 'amount', 'duration', 'revive'];

  function create(opts) {
    opts = opts || {};
    let sIdx = STAGE_IDS.indexOf(opts.stage);
    if (sIdx < 0) sIdx = Math.max(0, Math.min(5, (opts.stageIndex | 0) || (typeof opts.stage === 'number' ? opts.stage : 0)));
    const heroId = opts.heroId || 'a_plumbo';
    const kit = WD().heroKit(heroId);
    const base = {};
    STATS.forEach(k => { base[k] = 0; });
    // meta: prefer metaValues (real values), else meta levels converted with the shop's per-level values
    const mv = opts.metaValues, ml = opts.meta || {};
    Object.keys(META_PER).forEach(k => {
      const v = mv && mv[k] != null ? +mv[k] : (+ml[k] || 0) * META_PER[k];
      if (isFinite(v)) base[k] += v;
    });
    Object.keys(kit.bonus).forEach(k => { if (k in base) base[k] += kit.bonus[k]; });
    const R = {
      seed: opts.seed >>> 0, rs: (opts.seed >>> 0) || 1, heroId, stage: STAGE_IDS[sIdx], stageIndex: sIdx, S: STAGES[sIdx], pool: stagePool(sIdx),
      kit, base, st: Object.assign({}, base), crit: 0.05, magnetR: 60,
      t: 0, over: false, won: false, quit: false,
      hero: { id: heroId, x: 0, y: 0, hp: kit.hp, max: kit.hp, speed: kit.speed, face: 1, dirX: 1, dirY: 0, mx: 0, my: 0, moving: false,
        level: 1, xp: 0, xpNext: xpFor(1), inv: { t: 0 }, kills: 0, gold: 0, revives: 0, r: HERO_R, hurtT: 0 },
      weapons: [], passives: [], enemies: [], shots: [], gems: [], pickups: [], fx: [], events: [], recordEvents: !!opts.recordEvents,
      pending: null, choices: [], levelQueue: 0, chestQueue: 0, boss: null, wave: 0, eventText: null,
      stats: { kills: 0, dmgByWeapon: {}, timeAlive: 0, dmgTaken: 0, healed: 0, picks: {}, bossKills: [] }, result: null,
      view: { w: 420, h: 760 },
      // internals
      _uid: 1, _spawnAcc: 3, _bossIdx: 0, _evIdx: 0, _warned: 0, _finalSpawned: false, _finalDead: false, _mergeT: 0,
      _epool: [], _spool: [], _gpool: [], _bigs: [],
      _head: new Int32Array(GSIZE), _next: new Int32Array(1024), _ox: 0, _oy: 0,
      _q: new Int32Array(1024), _q2: new Int32Array(1024), _qd: new Float32Array(1024), _hit: new Int32Array(32)
    };
    recompute(R);
    R.hero.hp = R.hero.max;
    R.hero.revives = Math.round(R.st.revive);
    addWeapon(R, kit.startWeapon);
    return R;
  }

  // ---------------------------------------------------------------- stats
  function recompute(R) {
    const st = R.st, b = R.base;
    STATS.forEach(k => { st[k] = b[k]; });
    R.passives.forEach(p => { const d = WD().get(p.id); if (d) st[d.stat] += d.perLevel * p.level; });
    const H = R.hero, oldMax = H.max;
    H.max = Math.round(R.kit.hp + st.maxhp);
    if (H.max > oldMax) H.hp += H.max - oldMax;
    H.hp = Math.min(H.hp, H.max);
    H.speed = R.kit.speed * (1 + st.speed);
    R.crit = 0.05 + 0.25 * st.luck;
    R.magnetR = MAGNET_BASE * (1 + st.magnet);
    R.weapons.forEach(w => slotEff(R, w));
  }
  function slotEff(R, w) {
    const s = WD().stats(w.id, w.level), st = R.st, e = Object.assign({}, s);
    e.dmg = s.dmg * (1 + st.might);
    e.cd = s.cd * Math.max(0.35, 1 - st.haste);
    e.area = s.area * (1 + st.area);
    e.dur = s.dur * (1 + st.duration);
    e.crit = s.crit || 0;
    w.e = e;
    w.gen++;
    if (w.kind === 'orbit' || w.kind === 'aura' || w.kind === 'summon') w.cdT = 0;
  }
  // projectiles to fire this volley (fractional amount = chance of one more)
  function countFor(R, e, persistent) {
    const a = R.st.amount, f = Math.floor(a);
    if (persistent) return e.count + Math.round(a);
    return e.count + f + (rnd(R) < a - f ? 1 : 0);
  }

  function addWeapon(R, id) {
    const d = WD().get(id);
    const w = { id, base: d.from || id, level: 1, dmgDealt: 0, kind: d.kind, evo: !!d.evo, slot: R.weapons.length, cdT: 0.4, tickT: 0, gen: 0, ang: 0, e: null };
    R.weapons.push(w);
    slotEff(R, w);
    return w;
  }

  // ---------------------------------------------------------------- pools
  // Constructors declare every field up front; numeric fields are seeded with doubles (0.5) so V8 keeps them unboxed
  // in-object and the hot loops do not allocate HeapNumbers. newEnemy/newShot/dropGem reset every field on reuse.
  function Enemy() {
    this.wcd = new Float64Array(8); this.uid = 0; this.dead = false; this.id = ''; this.name = null; this.tint = null;
    this.x = 0.5; this.y = 0.5; this.hp = 0.5; this.max = 0.5; this.r = 0.5; this.size = 0.5; this.speed = 0.5; this.dmg = 0.5; this.xp = 0.5;
    this.hurtT = 0.5; this.slowT = 0.5; this.slowF = 0.5; this.stunT = 0.5; this.knock = 0.5; this.kx = 0.5; this.ky = 0.5; this.atkT = 0.5;
    this.elite = false; this.boss = false; this.mini = false; this.final = false; this.straight = 0.5; this.sdx = 0.5; this.sdy = 0.5; this.ev = false;
    this.ai = 0; this.aiT = 0.5; this.shootT = 0.5; this.shoots = 0; this.sumT = 0.5; this.dashX = 0.5; this.dashY = 0.5; this.cell = -1; this.spdMul = 0.5;
  }
  function Shot() {
    this.hits = []; this.pts = new Float32Array(40); this.kind = ''; this.w = null; this.weapon = null; this.slot = -1; this.gen = 0;
    this.x = 0.5; this.y = 0.5; this.vx = 0.5; this.vy = 0.5; this.r = 0.5; this.t = 0.5; this.life = 0.5; this.dmg = 0.5; this.pierce = 0.5; this.knock = 0.5;
    this.ang = 0.5; this.len = 0.5; this.wid = 0.5; this.z = 0.5; this.sx = 0.5; this.sy = 0.5; this.tx = 0.5; this.ty = 0.5; this.n = 0; this.i = 0;
    this.target = null; this.tu = 0; this.rt = 0.5; this.tickT = 0.5; this.delay = 0.5; this.armed = 0.5; this.hostile = false; this.color = null;
    this.evo = false; this.boss = false; this.id = null; this.fire = false; this.done = false; this.phase = 0; this.rPrev = 0.5; this.maxR = 0.5; this.vang = 0.5;
  }
  function Pickup() { this.kind = ''; this.x = 0.5; this.y = 0.5; this.v = 0.5; this.t = 0.5; }
  function Gem() { this.x = 0.5; this.y = 0.5; this.v = 0.5; this.size = 1; this.fly = 0.5; this.merged = 0; this.t = 0.5; }
  function newEnemy(R) {
    const E = R._epool.pop() || new Enemy();
    E.id = ''; E.x = 0; E.y = 0; E.hp = 0; E.max = 0; E.r = 0; E.size = 0; E.speed = 0; E.dmg = 0; E.xp = 0;
    E.uid = R._uid++; E.dead = false; E.hurtT = 0; E.slowT = 0; E.slowF = 0; E.stunT = 0; E.knock = 0; E.kx = 0; E.ky = 0; E.atkT = 0;
    E.elite = false; E.boss = false; E.mini = false; E.final = false; E.straight = 0; E.sdx = 0; E.sdy = 0; E.tint = null; E.ev = false;
    E.ai = 0; E.aiT = 0; E.shootT = 0; E.shoots = 0; E.sumT = 0; E.dashX = 0; E.dashY = 0; E.name = null; E.cell = -1; E.spdMul = 1;
    E.wcd.fill(-1);
    return E;
  }
  function newShot(R, kind, w) {
    const S = R._spool.pop() || new Shot();
    S.kind = kind; S.w = w || null; S.weapon = w ? w.id : null; S.slot = w ? w.slot : -1; S.gen = w ? w.gen : 0;
    S.x = R.hero.x; S.y = R.hero.y; S.vx = 0; S.vy = 0; S.r = 8; S.t = 0; S.life = 1; S.dmg = 0; S.pierce = 1; S.knock = 0;
    S.ang = 0; S.len = 0; S.wid = 0; S.z = 0; S.sx = 0; S.sy = 0; S.tx = 0; S.ty = 0; S.n = 0; S.i = 0; S.target = null; S.tu = 0;
    S.rt = 0; S.tickT = 0; S.delay = 0; S.armed = 0; S.hostile = false; S.color = w && w.e ? (WD().get(w.id).color || null) : null;
    S.evo = w ? w.evo : false; S.boss = false; S.id = null; S.fire = false; S.done = false; S.phase = 0; S.rPrev = 0; S.maxR = 0; S.vang = 0;
    S.hits.length = 0;
    if (R.shots.length >= MAXS) { S.life = 0; S.w = null; }
    R.shots.push(S);
    return S;
  }

  // ---------------------------------------------------------------- grid
  function gridBuild(R) {
    const head = R._head, next = R._next, en = R.enemies, H = R.hero;
    head.fill(-1);
    R._ox = Math.floor(H.x / CELL) - (GN >> 1); R._oy = Math.floor(H.y / CELL) - (GN >> 1);
    R._bigs.length = 0;
    for (let i = 0; i < en.length; i++) {
      const E = en[i];
      if (E.dead) continue;
      if (E.r > MAXR) { R._bigs.push(i); E.cell = -1; continue; }
      const cx = Math.floor(E.x / CELL) - R._ox, cy = Math.floor(E.y / CELL) - R._oy;
      if (cx < 0 || cy < 0 || cx >= GN || cy >= GN) { E.cell = -1; continue; }
      const c = cy * GN + cx;
      E.cell = c; next[i] = head[c]; head[c] = i;
    }
  }
  // indices of live enemies overlapping circle (x,y,rad) -> out[0..n)
  function query(R, x, y, rad, out) {
    const head = R._head, next = R._next, en = R.enemies;
    let n = 0;
    const ext = rad + MAXR;
    let x0 = Math.floor((x - ext) / CELL) - R._ox, x1 = Math.floor((x + ext) / CELL) - R._ox;
    let y0 = Math.floor((y - ext) / CELL) - R._oy, y1 = Math.floor((y + ext) / CELL) - R._oy;
    if (x0 < 0) x0 = 0; if (y0 < 0) y0 = 0; if (x1 >= GN) x1 = GN - 1; if (y1 >= GN) y1 = GN - 1;
    for (let cy = y0; cy <= y1; cy++) {
      for (let cx = x0; cx <= x1; cx++) {
        let j = head[cy * GN + cx];
        while (j >= 0) {
          const E = en[j];
          if (!E.dead) {
            const dx = E.x - x, dy = E.y - y, rr = rad + E.r;
            if (dx * dx + dy * dy < rr * rr && n < out.length) out[n++] = j;
          }
          j = next[j];
        }
      }
    }
    const bg = R._bigs;
    for (let k = 0; k < bg.length; k++) {
      const E = en[bg[k]];
      if (E.dead) continue;
      const dx = E.x - x, dy = E.y - y, rr = rad + E.r;
      if (dx * dx + dy * dy < rr * rr && n < out.length) out[n++] = bg[k];
    }
    return n;
  }
  function nearest(R, x, y, maxR, skipUid) {
    let best = null, bd = Infinity;
    for (let rad = Math.min(160, maxR); ; rad = Math.min(maxR, rad * 2)) {
      const n = query(R, x, y, rad, R._q);
      for (let k = 0; k < n; k++) {
        const E = R.enemies[R._q[k]];
        if (E.uid === skipUid) continue;
        const dx = E.x - x, dy = E.y - y, d = dx * dx + dy * dy;
        if (d < bd) { bd = d; best = E; }
      }
      if (best || rad >= maxR) return best;
    }
  }
  // k nearest enemies to (x,y) within maxR -> R._q2[0..n)
  function nearestK(R, x, y, maxR, k) {
    const n = query(R, x, y, maxR, R._q), qd = R._qd, q = R._q, out = R._q2;
    for (let i = 0; i < n; i++) { const E = R.enemies[q[i]], dx = E.x - x, dy = E.y - y; qd[i] = dx * dx + dy * dy; }
    const m = Math.min(k, n);
    for (let i = 0; i < m; i++) {
      let bi = i;
      for (let j = i + 1; j < n; j++) if (qd[j] < qd[bi]) bi = j;
      const td = qd[i]; qd[i] = qd[bi]; qd[bi] = td;
      const tq = q[i]; q[i] = q[bi]; q[bi] = tq;
      out[i] = q[i];
    }
    return m;
  }
  function randomNear(R, x, y, rad) {
    const n = query(R, x, y, rad, R._q);
    return n ? R.enemies[R._q[(rnd(R) * n) | 0]] : null;
  }

  // ---------------------------------------------------------------- events
  function ev(R, o) { if (R.recordEvents && R.events.length < 400) R.events.push(o); }

  // ---------------------------------------------------------------- damage
  const KNOCK = 90;
  function hitEnemy(R, E, base, w, nx, ny, knock, critBonus) {
    if (E.dead) return 0;
    let d = base * (0.9 + 0.2 * rnd(R)), crit = false;
    if (rnd(R) < R.crit + (critBonus || 0)) { d *= 2; crit = true; }
    d = Math.max(1, Math.round(d));
    E.hp -= d; E.hurtT = 0.15;
    if (w) {
      w.dmgDealt += d;
      const k = w.base, m = R.stats.dmgByWeapon; m[k] = (m[k] || 0) + d;
    }
    if (knock && !E.boss) {
      const kk = knock * KNOCK * (E.elite ? 0.3 : 1);
      E.kx += nx * kk; E.ky += ny * kk; E.knock = 0.18;
    }
    if (R.recordEvents && R.events.length < 300) R.events.push({ type: 'hit', x: E.x, y: E.y - E.r, dmg: d, crit, weapon: w ? w.id : null });
    if (E.hp <= 0) killEnemy(R, E, true);
    return d;
  }
  function hitFrom(R, E, base, w, fx, fy, knock, critBonus) {
    let dx = E.x - fx, dy = E.y - fy; const l = Math.sqrt(dx * dx + dy * dy) || 1;
    return hitEnemy(R, E, base, w, dx / l, dy / l, knock, critBonus);
  }
  function slowEnemy(E, pct, t) {
    if (E.boss) pct *= 0.5;
    if (pct > E.slowF || E.slowT <= 0) E.slowF = Math.max(pct, E.slowT > 0 ? E.slowF : 0);
    E.slowT = Math.max(E.slowT, t);
  }
  function stunEnemy(E, t) { if (!E.boss) E.stunT = Math.max(E.stunT, t * (E.elite ? 0.5 : 1)); }
  function splash(R, x, y, rad, dmg, w, knock, extra) {
    const n = query(R, x, y, rad, R._q2);
    for (let k = 0; k < n; k++) {
      const E = R.enemies[R._q2[k]];
      hitFrom(R, E, dmg, w, x, y, knock, 0);
      if (extra) { if (extra.stun) stunEnemy(E, extra.stun); if (extra.slow) slowEnemy(E, extra.slow, 1.5); }
    }
    return n;
  }

  function killEnemy(R, E, drops) {
    if (E.dead) return;
    E.dead = true;
    if (!drops) return;
    const H = R.hero;
    H.kills++; R.stats.kills++;
    ev(R, { type: 'kill', x: E.x, y: E.y, id: E.id, elite: E.elite, boss: E.boss });
    dropGem(R, E.x, E.y, E.xp);
    const luck = 1 + R.st.luck;
    if (E.boss) {
      addPickup(R, 'chest', E.x, E.y);
      for (let i = 0; i < 6; i++) addPickup(R, 'coin', E.x + (rnd(R) - 0.5) * 80, E.y + (rnd(R) - 0.5) * 80, 5);
      dropGem(R, E.x + 30, E.y, E.xp); dropGem(R, E.x - 30, E.y, E.xp);
      if (R.boss === E) R.boss = null;
      if (E.final) R._finalDead = true;
      R.stats.bossKills.push({ id: E.id, t: Math.round(R.t), final: E.final });
      return;
    }
    if (E.elite) {
      const r = rnd(R);
      if (r < 0.03 * luck) addPickup(R, 'chest', E.x, E.y);
      else if (r < 0.55) addPickup(R, 'coin', E.x, E.y, 10);
      else if (r < 0.7) addPickup(R, H.hp < H.max * 0.6 ? 'heal' : 'magnet', E.x, E.y);
      return;
    }
    const r = rnd(R);
    const healP = 0.002 + 0.012 * (1 - H.hp / H.max);
    if (r < healP * luck) addPickup(R, 'heal', E.x, E.y);
    else if (r < healP * luck + 0.0022 * luck) addPickup(R, 'magnet', E.x, E.y);
    else if (r < healP * luck + 0.0036 * luck) addPickup(R, 'bomb', E.x, E.y);
    else if (r < healP * luck + 0.0036 * luck + 0.03 * luck) addPickup(R, 'coin', E.x, E.y, 1);
  }
  function dropGem(R, x, y, v) {
    if (!(v > 0)) v = 1;
    const G = R._gpool.pop() || new Gem();
    G.x = x; G.y = y; G.v = v; G.size = v >= 16 ? 3 : v >= 3 ? 2 : 1; G.fly = 0; G.merged = 0; G.t = 0;
    R.gems.push(G);
    return G;
  }
  function addPickup(R, kind, x, y, v) {
    if (kind !== 'chest' && R.pickups.length >= 60) return;
    const P = new Pickup(); P.kind = kind; P.x = x; P.y = y; P.v = v || 0; P.t = 0;
    R.pickups.push(P);
  }

  function hurtHero(R, dmg, src) {
    const H = R.hero;
    if (H.inv.t > 0 || R.over) return 0;
    const d = Math.max(1, Math.round(dmg - R.st.armor));
    H.hp -= d; H.inv.t = INV_T; H.hurtT = 0.25;
    R.stats.dmgTaken += d; R.stats.lastHit = src || 'contact';
    ev(R, { type: 'herohit', dmg: d, x: H.x, y: H.y });
    if (H.hp <= 0) {
      if (H.revives > 0) {
        H.revives--; H.hp = Math.round(H.max * 0.5); H.inv.t = 2.5;
        ev(R, { type: 'revive', x: H.x, y: H.y });
        // shove everything back
        const en = R.enemies;
        for (let i = 0; i < en.length; i++) {
          const E = en[i]; if (E.dead) continue;
          const dx = E.x - H.x, dy = E.y - H.y, d2 = dx * dx + dy * dy;
          if (d2 < 260 * 260 && !E.boss) { const l = Math.sqrt(d2) || 1; E.kx += dx / l * 600; E.ky += dy / l * 600; E.stunT = 1; }
        }
      } else {
        H.hp = 0;
        endRun(R, false);
      }
    }
    return d;
  }
  function healHero(R, amt) {
    const H = R.hero, before = H.hp;
    H.hp = Math.min(H.max, H.hp + amt);
    R.stats.healed += H.hp - before;
  }

  // ---------------------------------------------------------------- spawning
  function viewEdgePoint(R, out) {
    // a point just outside the view rectangle; half the time on the side the hero is heading
    const H = R.hero, hw = R.view.w / 2 + 50, hh = R.view.h / 2 + 50;
    let ang;
    if (H.moving && rnd(R) < 0.45) ang = Math.atan2(H.dirY, H.dirX) + (rnd(R) - 0.5) * 1.6;
    else ang = rnd(R) * TAU;
    const c = Math.cos(ang), s = Math.sin(ang);
    const k = Math.min(hw / Math.abs(c || 1e-6), hh / Math.abs(s || 1e-6));
    out.x = H.x + c * k; out.y = H.y + s * k;
    return out;
  }
  const _pt = { x: 0, y: 0 };
  function makeEnemy(R, id, x, y, m) {
    const E = newEnemy(R), S = R.S, rp = stageRamp(m), hs = hpScale(m) * (1 + (S.hp - 1) * rp), ds = dmgScale(m) * (1 + (S.dmg - 1) * rp), sp = (1 + SPEED_GROW * m) * S.speed;
    E.id = id; E.x = x; E.y = y;
    const f = FODDER[id];
    if (f) { E.hp = f.hp * hs; E.speed = f.speed * sp; E.dmg = f.dmg * ds; E.xp = f.xp; E.size = f.size; E.shoots = f.shoots ? 1 : 0; }
    else { // a common parody character; ranged/siege ones throw things
      const c = (HK.cards && HK.cards.byId(id)) || { hp: 400, speed: 45 };
      E.hp = (34 + c.hp * 0.02) * hs; E.speed = (34 + (c.speed || 45) * 0.3) * sp; E.dmg = 5 * ds; E.xp = 2; E.size = 44;
      E.shoots = c.role === 'ranged' || c.role === 'siege' ? 1 : 0;
      if (E.shoots) E.speed *= 0.9;
    }
    E.shootT = 1 + rnd(R) * SHOOT_CD;
    E.max = E.hp; E.r = E.size / 3;
    R.enemies.push(E);
    return E;
  }
  function spawnOne(R, m) {
    const W = WAVES[m];
    let tot = 0;
    for (let i = 0; i < W.mix.length; i++) tot += W.mix[i][1];
    let r = rnd(R) * tot, key = W.mix[0][0];
    for (let i = 0; i < W.mix.length; i++) { r -= W.mix[i][1]; if (r <= 0) { key = W.mix[i][0]; break; } }
    viewEdgePoint(R, _pt);
    const P = R.pool;
    if (key === 'common') {
      const c = P.common.length ? P.common[(rnd(R) * P.common.length) | 0].id : 'skelly';
      return makeEnemy(R, c, _pt.x, _pt.y, R.t / 60);
    }
    if (key === 'rare') {
      if (!P.rare.length) key = 'bot';
      else {
        const c = P.rare[(rnd(R) * P.rare.length) | 0];
        const E = makeEnemy(R, c.id, _pt.x, _pt.y, R.t / 60);
        E.elite = true; E.hp = E.max = (190 + c.hp * 0.06) * hpScale(R.t / 60) * (1 + (R.S.hp - 1) * stageRamp(R.t / 60)); E.speed *= 0.85; E.dmg *= 2;
        E.size = 62; E.r = E.size / 3; E.xp = 20; E.tint = '#ffd23f';
        return E;
      }
    }
    return makeEnemy(R, key, _pt.x, _pt.y, R.t / 60);
  }
  function eventEnemy(R, id, x, y, m) {
    const E = newEnemy(R), S = R.S, rp = stageRamp(m), hs = hpScale(m) * (1 + (S.hp - 1) * rp), ds = dmgScale(m) * (1 + (S.dmg - 1) * rp);
    E.id = id; E.x = x; E.y = y; E.ev = true;
    E.hp = E.max = 8 * hs; E.speed = 62 * S.speed; E.dmg = 4 * ds; E.xp = 1;
    if (FODDER[id]) { E.hp = E.max = FODDER[id].hp * hs; E.dmg = FODDER[id].dmg * ds; E.xp = FODDER[id].xp; }
    E.size = FODDER[id] ? FODDER[id].size : 32; E.r = E.size / 3;
    R.enemies.push(E);
    return E;
  }
  function runEvent(R, X) {
    const H = R.hero, m = R.t / 60, room = MAXE - R.enemies.length, n = Math.min(X.n, room);
    if (n <= 0) return;
    R.eventText = X.text;
    ev(R, { type: 'swarm', text: X.text, kind: X.kind, id: X.id });
    if (X.kind === 'ring') {
      const rad = 330;
      for (let i = 0; i < n; i++) {
        const a = i / n * TAU;
        const E = eventEnemy(R, X.id, H.x + Math.cos(a) * rad, H.y + Math.sin(a) * rad, m);
        E.speed *= 0.85;
      }
    } else if (X.kind === 'stampede') {
      const a = rnd(R) * TAU, c = Math.cos(a), s = Math.sin(a), px = -s, py = c;
      const span = Math.max(R.view.w, R.view.h) * 0.9;
      for (let i = 0; i < n; i++) {
        const lat = (i / (n - 1 || 1) - 0.5) * span, back = 520 + rnd(R) * 160;
        const E = eventEnemy(R, X.id, H.x - c * back + px * lat, H.y - s * back + py * lat, m);
        E.straight = 9; E.sdx = c; E.sdy = s; E.speed = 175 * R.S.speed;
      }
    } else { // swarm: dense blob from one side
      const a = rnd(R) * TAU, cx = H.x + Math.cos(a) * 480, cy = H.y + Math.sin(a) * 480;
      for (let i = 0; i < n; i++) {
        const rr = Math.sqrt(rnd(R)) * 90, aa = rnd(R) * TAU;
        const E = eventEnemy(R, X.id, cx + Math.cos(aa) * rr, cy + Math.sin(aa) * rr, m);
        E.speed *= 1.25;
      }
    }
  }
  function spawnBoss(R, B) {
    const P = R.pool, c = B.kind === 'final' ? P.boss : P.mini[R._bossIdx] || P.mini[0];
    viewEdgePoint(R, _pt);
    const E = newEnemy(R);
    E.id = c ? c.id : 'bot'; E.name = c ? c.name : 'Mega Bot';
    E.x = _pt.x; E.y = _pt.y; E.boss = true; E.mini = B.kind === 'mini'; E.final = B.kind === 'final';
    const rp = stageRamp(R.t / 60); E.hp = E.max = B.hp * (1 + (R.S.hp - 1) * rp); E.dmg = B.dmg * (1 + (R.S.dmg - 1) * rp); E.speed = B.speed * R.S.speed; E.size = B.size; E.r = E.size / 3; E.xp = B.xp;
    E.ai = 0; E.aiT = 3; E.shootT = 3; E.sumT = 10; E.tint = E.final ? '#ff3b3b' : '#ff9f1c';
    R.enemies.push(E);
    R.boss = E;
    if (E.final) R._finalSpawned = true;
    ev(R, { type: 'bossspawn', name: E.name, id: E.id, final: E.final });
  }
  function director(R, dt) {
    const t = R.t, m = Math.min(9, Math.floor(t / 60));
    R.wave = m;
    // bosses (+ 5 s warning)
    const B = BOSSES[R._bossIdx];
    if (B) {
      if (R._warned <= R._bossIdx && t >= B.t - 5) {
        R._warned = R._bossIdx + 1;
        const P = R.pool, c = B.kind === 'final' ? P.boss : P.mini[R._bossIdx];
        ev(R, { type: 'bosswarn', name: c ? c.name : 'Mega Bot', final: B.kind === 'final' });
      }
      if (t >= B.t) { spawnBoss(R, B); R._bossIdx++; }
    }
    const X = EVENTS[R._evIdx];
    if (X && t >= X.t) { R._evIdx++; runEvent(R, X); }
    // past 10:00 with the boss alive: no more spawns
    if (t >= RUN_LEN) return;
    const W = WAVES[m], W2 = WAVES[Math.min(9, m + 1)], f = t / 60 - m;
    const rate = (W.rate + (W2.rate - W.rate) * f) * R.S.rate;
    const cap = W.cap + (W2.cap - W.cap) * f;
    R._spawnAcc += rate * dt;
    let live = R.enemies.length;
    while (R._spawnAcc >= 1) {
      R._spawnAcc -= 1;
      if (live < cap && live < MAXE) { spawnOne(R, m); live++; }
    }
  }

  // ---------------------------------------------------------------- enemies
  function updateEnemies(R, dt) {
    const H = R.hero, en = R.enemies, head = R._head, next = R._next;
    const hw = R.view.w / 2 + 320, hh = R.view.h / 2 + 320;
    const kd = Math.exp(-9 * dt);
    let cMax = 0, cSum = 0, cBoss = false;
    for (let i = 0; i < en.length; i++) {
      const E = en[i];
      if (E.dead) continue;
      if (E.hurtT > 0) E.hurtT -= dt;
      if (E.atkT > 0) E.atkT -= dt;
      if (E.knock > 0) E.knock -= dt;
      if (E.slowT > 0) { E.slowT -= dt; if (E.slowT <= 0) E.slowF = 0; }
      let dx = H.x - E.x, dy = H.y - E.y;
      const d2 = dx * dx + dy * dy, d = Math.sqrt(d2) || 1;
      let vx = 0, vy = 0;
      if (E.boss) bossAI(R, E, dt, dx / d, dy / d, d);
      else if (E.shoots && E.stunT <= 0) {
        E.shootT -= dt;
        if (E.shootT <= 0) {
          E.shootT = SHOOT_CD * (0.8 + 0.4 * rnd(R));
          if (d < SHOOT_RANGE && R.shots.length < MAXS - 50) {
            const S = newShot(R, 'eshot', null);
            S.hostile = true; S.x = E.x; S.y = E.y; S.vx = dx / d * ESHOT_SPEED; S.vy = dy / d * ESHOT_SPEED; S.r = 6; S.life = 3.5;
            S.dmg = E.dmg * 0.6; S.color = "#ff7b54"; S.ang = Math.atan2(dy, dx); S.id = E.id;
          }
        }
      }
      if (E.stunT > 0) E.stunT -= dt;
      else if (E.straight > 0) {
        E.straight -= dt;
        vx = E.sdx * E.speed; vy = E.sdy * E.speed;
        if (E.straight <= 0) { killEnemy(R, E, false); continue; }
      } else if (E.boss) {
        if (E.ai === 2) { vx = E.dashX; vy = E.dashY; }
        else if (E.ai === 0) { const s = E.speed * (E.spdMul || 1) * (1 - E.slowF); vx = dx / d * s; vy = dy / d * s; }
      } else {
        const s = E.speed * (1 - E.slowF);
        vx = dx / d * s; vy = dy / d * s;
      }
      E.x += (vx + E.kx) * dt; E.y += (vy + E.ky) * dt;
      E.kx *= kd; E.ky *= kd;
      // light separation via the grid (own + neighbour cells, capped)
      if (E.cell >= 0 && !E.boss) {
        const cx0 = E.cell % GN, cy0 = (E.cell / GN) | 0;
        let checked = 0;
        for (let oy = -1; oy <= 1 && checked < 14; oy++) {
          const cy = cy0 + oy; if (cy < 0 || cy >= GN) continue;
          for (let ox = -1; ox <= 1 && checked < 14; ox++) {
            const cx = cx0 + ox; if (cx < 0 || cx >= GN) continue;
            let j = head[cy * GN + cx];
            while (j >= 0 && checked < 14) {
              if (j !== i) {
                const O = en[j];
                const sx = E.x - O.x, sy = E.y - O.y, rr = (E.r + O.r) * 0.85, s2 = sx * sx + sy * sy;
                if (s2 < rr * rr) {
                  checked++;
                  if (s2 > 0.01) { const sd = Math.sqrt(s2), push = (rr - sd) * 0.35; E.x += sx / sd * push; E.y += sy / sd * push; }
                  else { E.x += (rnd(R) - 0.5) * 2; E.y += (rnd(R) - 0.5) * 2; }
                }
              }
              j = next[j];
            }
          }
        }
      }
      // touching the hero
      const cx = H.x - E.x, cy = H.y - E.y, cr = E.r + HERO_R - 2;
      if (cx * cx + cy * cy < cr * cr) {
        if (E.atkT <= 0) {
          const ed = E.boss ? E.dmg * (E.spdMul > 1 ? E.spdMul : 1) * (E.ai === 2 ? 2 : 1) : E.dmg; // dashes hit twice as hard
          if (ed > cMax) { cMax = ed; cBoss = E.boss; }
          cSum += ed;
          if (H.inv.t <= 0) E.atkT = 0.5;
        }
        if (E.boss) { // bosses shove the hero a little
          const l = Math.sqrt(cx * cx + cy * cy) || 1; H.x += cx / l * 60 * dt; H.y += cy / l * 60 * dt;
        }
      } else if (!E.boss && (Math.abs(dx) > hw || Math.abs(dy) > hh)) {
        // recycle stragglers to the front edge
        if (E.ev) { killEnemy(R, E, false); continue; }
        viewEdgePoint(R, _pt); E.x = _pt.x; E.y = _pt.y; E.kx = E.ky = 0;
      }
    }
    if (cMax > 0 && H.inv.t <= 0) hurtHero(R, Math.min(cMax * 1.6, cMax + 0.12 * (cSum - cMax)), cBoss ? 'boss' : 'contact');
  }
  function bossAI(R, E, dt, nx, ny, d) {
    // overtime: past 10:00 the boss gets steadily faster and angrier
    const ot = R.t > RUN_LEN ? 1 + (R.t - RUN_LEN) / 40 : 1;
    const enr = (E.hp < E.max * 0.4 ? 1.4 : 1) * ot;
    E.spdMul = ot;
    if (d > 760 && E.ai !== 2) { viewEdgePoint(R, _pt); E.x = _pt.x; E.y = _pt.y; E.ai = 0; }
    E.aiT -= dt * enr;
    if (E.ai === 0 && E.aiT <= 0) { // telegraph a dash
      E.ai = 1; E.aiT = 0.9; E.dashX = nx; E.dashY = ny;
      R.fx.push({ kind: 'dash', x: E.x, y: E.y, ang: Math.atan2(ny, nx), len: E.speed * 4.2 * 0.75, w: E.r * 2, t: 0, life: 0.9, e: E.uid });
    } else if (E.ai === 1) {
      if (E.aiT <= 0) { E.ai = 2; E.aiT = 0.75; const s = E.speed * 4.2 * Math.min(2, E.spdMul || 1); E.dashX *= s; E.dashY *= s; }
    } else if (E.ai === 2 && E.aiT <= 0) { E.ai = 0; E.aiT = (E.final ? 4 : 5) + rnd(R) * 2; }
    if (E.final || (E.mini && R._bossIdx >= 2)) {
      E.shootT -= dt * enr;
      if (E.shootT <= 0) {
        E.shootT = E.final ? 4.2 : 6;
        const n = E.final ? 16 : 10, off = rnd(R) * TAU;
        for (let k = 0; k < n; k++) {
          const a = off + k / n * TAU, S = newShot(R, 'eshot', null);
          S.hostile = true; S.x = E.x; S.y = E.y; S.vx = Math.cos(a) * 125; S.vy = Math.sin(a) * 125; S.r = 8; S.life = 5;
          S.dmg = E.dmg * 0.6; S.color = '#ff4f6d'; S.boss = true;
        }
      }
    }
    if (E.final) {
      E.sumT -= dt;
      if (E.sumT <= 0) {
        E.sumT = 12;
        const room = Math.min(14, MAXE - R.enemies.length);
        for (let k = 0; k < room; k++) {
          const a = k / 14 * TAU;
          eventEnemy(R, 'imp', E.x + Math.cos(a) * 70, E.y + Math.sin(a) * 70, R.t / 60);
        }
      }
    }
  }

  // ---------------------------------------------------------------- weapons: firing
  function aimDir(R, out) {
    const H = R.hero;
    out.x = H.dirX; out.y = H.dirY;
    return out;
  }
  const _d = { x: 0, y: 0 };
  function fireWeapon(R, w) {
    const e = w.e, H = R.hero;
    switch (w.kind) {
      case 'projectile': {
        const n = countFor(R, e, false), nt = nearestK(R, H.x, H.y, 480, n);
        if (!nt) return false;
        for (let i = 0; i < n; i++) {
          const T = R.enemies[R._q2[i % nt]];
          let a = Math.atan2(T.y - H.y, T.x - H.x);
          if (i >= nt) a += (rnd(R) - 0.5) * 0.5;
          if (e.homing) a += (i - (n - 1) / 2) * 0.35;
          const S = newShot(R, 'projectile', w);
          S.vx = Math.cos(a) * e.speed; S.vy = Math.sin(a) * e.speed; S.ang = a;
          S.r = (e.homing ? 6 : 8) * e.area; S.life = e.dur; S.dmg = e.dmg; S.pierce = e.pierce; S.knock = e.knock;
          S.n = e.bounce || 0; S.target = T; S.tu = T.uid;
        }
        return true;
      }
      case 'spread': {
        const n = countFor(R, e, false);
        aimDir(R, _d);
        let base = Math.atan2(_d.y, _d.x);
        const T = nearest(R, H.x, H.y, e.speed * e.dur * 0.9, -1);
        if (T) base = Math.atan2(T.y - H.y, T.x - H.x);
        for (let i = 0; i < n; i++) {
          const a = e.omni ? base + i / n * TAU : base + (n > 1 ? (i / (n - 1) - 0.5) * e.spread : 0) + (rnd(R) - 0.5) * 0.08;
          const sp = e.speed * (0.9 + rnd(R) * 0.2), S = newShot(R, 'spread', w);
          S.vx = Math.cos(a) * sp; S.vy = Math.sin(a) * sp; S.ang = a;
          S.r = 6 * e.area; S.life = e.dur; S.dmg = e.dmg; S.pierce = e.pierce; S.knock = e.knock;
        }
        return true;
      }
      case 'orbit': {
        const n = countFor(R, e, true);
        w.gen++;
        for (let i = 0; i < n; i++) {
          const S = newShot(R, 'orbit', w);
          S.i = i; S.n = n; S.r = 13 * e.area; S.life = e.permanent ? 1e9 : e.dur; S.dmg = e.dmg; S.knock = e.knock; S.len = e.radius * e.area;
          S.gen = w.gen;
        }
        w.cdT = e.permanent ? 1e9 : e.cd + e.dur;
        return 'set';
      }
      case 'aura': {
        w.gen++;
        const S = newShot(R, 'aura', w);
        S.life = 1e9; S.r = e.radius * e.area; S.gen = w.gen;
        w.cdT = 1e9;
        return 'set';
      }
      case 'zone': {
        const n = countFor(R, e, false);
        let any = false;
        for (let i = 0; i < n; i++) {
          const T = randomNear(R, H.x, H.y, 300);
          if (!T) break;
          any = true;
          const S = newShot(R, 'zone', w);
          S.x = T.x + (rnd(R) - 0.5) * 20; S.y = T.y + (rnd(R) - 0.5) * 20; S.r = e.radius * e.area; S.life = e.dur; S.dmg = e.dmg;
          S.tickT = 0; S.vang = e.follow ? e.speed : 0;
        }
        return any;
      }
      case 'chain': {
        const n = countFor(R, e, false);
        let any = false;
        for (let c = 0; c < n; c++) {
          let T = c === 0 ? nearest(R, H.x, H.y, 280, -1) : randomNear(R, H.x, H.y, 300);
          if (!T) break;
          any = true;
          const S = newShot(R, 'chain', w);
          S.life = e.dur; S.x = H.x; S.y = H.y;
          const pts = S.pts; let np = 0;
          pts[np++] = H.x; pts[np++] = H.y;
          const hit = R._hit; let nh = 0;
          for (let k = 0; k < e.pierce && T; k++) {
            pts[np++] = T.x; pts[np++] = T.y;
            hit[nh++] = T.uid;
            const fx = k === 0 ? H.x : pts[np - 4], fy = k === 0 ? H.y : pts[np - 3];
            hitFrom(R, T, e.dmg, w, fx, fy, e.knock, 0);
            if (e.stun) stunEnemy(T, e.stun);
            if (np >= pts.length - 2 || nh >= hit.length) break;
            // next: nearest not yet hit
            const q = query(R, T.x, T.y, e.range * e.area, R._q);
            let best = null, bd = Infinity;
            for (let j = 0; j < q; j++) {
              const O = R.enemies[R._q[j]];
              let seen = false;
              for (let h = 0; h < nh; h++) if (hit[h] === O.uid) { seen = true; break; }
              if (seen) continue;
              const dx = O.x - T.x, dy = O.y - T.y, dd = dx * dx + dy * dy;
              if (dd < bd) { bd = dd; best = O; }
            }
            T = best;
          }
          S.n = np >> 1;
        }
        return any;
      }
      case 'boomerang': {
        const n = countFor(R, e, false);
        const T = nearest(R, H.x, H.y, 400, -1);
        let a;
        if (T) a = Math.atan2(T.y - H.y, T.x - H.x); else { aimDir(R, _d); a = Math.atan2(_d.y, _d.x); }
        for (let i = 0; i < n; i++) {
          const aa = a + (i - (n - 1) / 2) * 0.45, S = newShot(R, 'boomerang', w);
          S.sx = Math.cos(aa); S.sy = Math.sin(aa); S.vx = S.sx * e.speed; S.vy = S.sy * e.speed;
          S.r = 15 * e.area; S.life = e.dur * 2.5; S.len = e.dur; S.dmg = e.dmg; S.knock = e.knock;
        }
        return true;
      }
      case 'lob': {
        const n = countFor(R, e, false);
        let any = false;
        for (let i = 0; i < n; i++) {
          const T = randomNear(R, H.x, H.y, e.range);
          if (!T) break;
          any = true;
          const S = newShot(R, 'lob', w);
          S.sx = H.x; S.sy = H.y; S.tx = T.x + T.kx * 0.2 + (rnd(R) - 0.5) * 30; S.ty = T.y + T.ky * 0.2 + (rnd(R) - 0.5) * 30;
          S.life = e.dur + i * 0.08; S.r = e.radius * e.area; S.dmg = e.dmg; S.knock = e.knock;
        }
        return any;
      }
      case 'beam': {
        const n = countFor(R, e, false);
        aimDir(R, _d);
        let base = Math.atan2(_d.y, _d.x);
        const T = nearest(R, H.x, H.y, e.length * 0.9, -1);
        if (T) base = Math.atan2(T.y - H.y, T.x - H.x);
        const OFF = [0, Math.PI, Math.PI / 2, -Math.PI / 2, Math.PI / 4, -3 * Math.PI / 4, 3 * Math.PI / 4, -Math.PI / 4];
        for (let i = 0; i < n; i++) {
          const S = newShot(R, 'beam', w);
          S.ang = base + (e.sweep ? i / n * TAU : OFF[i % OFF.length]); S.len = e.length * (0.85 + 0.15 * e.area); S.wid = e.width * e.area;
          S.life = e.dur; S.dmg = e.dmg; S.knock = e.knock; S.vang = e.sweep ? e.speed : 0;
          if (!e.sweep) beamHit(R, S, w, true);
        }
        return true;
      }
      case 'nova': {
        const n = countFor(R, e, false);
        for (let i = 0; i < n; i++) {
          const S = newShot(R, 'nova', w);
          S.delay = i * 0.22; S.r = 0; S.maxR = e.radius * e.area; S.vang = e.speed * (0.9 + 0.1 * e.area); S.life = S.maxR / S.vang + 0.1;
          S.dmg = e.dmg; S.knock = e.knock;
        }
        if (e.heal) healHero(R, e.heal);
        return true;
      }
      case 'summon': {
        const n = countFor(R, e, true);
        w.gen++;
        for (let i = 0; i < n; i++) {
          const S = newShot(R, 'summon', w);
          const a = i / n * TAU;
          S.x = H.x + Math.cos(a) * 30; S.y = H.y + Math.sin(a) * 30; S.i = i; S.n = n; S.life = 1e9; S.r = 10 * e.area;
          S.dmg = e.dmg; S.knock = e.knock; S.gen = w.gen; S.id = 'pip';
        }
        w.cdT = 1e9;
        return 'set';
      }
      case 'whip': {
        const n = countFor(R, e, false);
        const DIRS = [H.face, -H.face, 2, -2];
        for (let i = 0; i < n; i++) {
          const dd = DIRS[i % 4], S = newShot(R, 'whip', w);
          S.ang = dd === 1 ? 0 : dd === -1 ? Math.PI : dd === 2 ? -Math.PI / 2 : Math.PI / 2;
          S.len = e.length * e.area; S.wid = e.width * e.area; S.life = e.dur; S.delay = i < 2 ? i * 0.12 : 0.24 + (i - 2) * 0.1;
          S.dmg = e.dmg; S.knock = e.knock;
        }
        return true;
      }
      case 'rain': {
        const n = countFor(R, e, false);
        let any = false;
        for (let i = 0; i < n; i++) {
          const T = randomNear(R, H.x, H.y, 380);
          if (!T) break;
          any = true;
          const S = newShot(R, 'rain', w);
          S.tx = S.x = T.x + (rnd(R) - 0.5) * 24; S.ty = S.y = T.y + (rnd(R) - 0.5) * 24;
          S.life = e.dur + i * 0.07; S.r = e.radius * e.area; S.dmg = e.dmg; S.knock = e.knock; S.z = 240;
        }
        return any;
      }
      case 'mine': {
        const n = countFor(R, e, false);
        aimDir(R, _d);
        let live = 0, oldest = null;
        for (let i = 0; i < R.shots.length; i++) { const S = R.shots[i]; if (S.w === w && S.kind === 'mine' && S.life > S.t) { live++; if (!oldest || S.t > oldest.t) oldest = S; } }
        for (let i = 0; i < n; i++) {
          if (live >= e.max && oldest) { oldest.life = 0; oldest = null; } else live++;
          const S = newShot(R, 'mine', w);
          S.x = H.x - _d.x * 18 + (rnd(R) - 0.5) * 24; S.y = H.y - _d.y * 18 + (rnd(R) - 0.5) * 24;
          S.r = 14 * Math.sqrt(e.area); S.maxR = e.radius * e.area; S.life = e.dur; S.dmg = e.dmg; S.knock = e.knock; S.armed = 0.35;
          S.vang = e.seek ? e.speed : 0;
        }
        return true;
      }
    }
    return false;
  }

  function beamHit(R, S, w, once) {
    const H = R.hero, c = Math.cos(S.ang), s = Math.sin(S.ang), half = S.len / 2;
    const mx = H.x + c * half, my = H.y + s * half;
    const n = query(R, mx, my, half + S.wid, R._q2);
    const e = w.e;
    for (let k = 0; k < n; k++) {
      const E = R.enemies[R._q2[k]];
      const dx = E.x - H.x, dy = E.y - H.y, u = dx * c + dy * s;
      if (u < -E.r || u > S.len + E.r) continue;
      const perp = Math.abs(-dx * s + dy * c);
      if (perp > S.wid / 2 + E.r) continue;
      if (!once) { if (E.wcd[w.slot] > R.t) continue; E.wcd[w.slot] = R.t + S.life; }
      hitEnemy(R, E, S.dmg, w, c, s, S.knock, e.crit);
    }
  }
  function whipHit(R, S, w) {
    const H = R.hero, c = Math.round(Math.cos(S.ang)), s = Math.round(Math.sin(S.ang));
    // rectangle starting just behind the hero, extending S.len in direction (c,s), width S.wid
    const half = S.len / 2, mx = H.x + c * (half - 10), my = H.y + s * (half - 10);
    const n = query(R, mx, my, half + S.wid / 2, R._q2);
    for (let k = 0; k < n; k++) {
      const E = R.enemies[R._q2[k]];
      const dx = E.x - H.x, dy = E.y - H.y, u = dx * c + dy * s, perp = Math.abs(-dx * s + dy * c);
      if (u < -10 - E.r || u > S.len + E.r || perp > S.wid / 2 + E.r) continue;
      hitEnemy(R, E, S.dmg, w, c, s, S.knock, 0);
    }
  }

  // ---------------------------------------------------------------- weapons: shots update
  function updateShots(R, dt) {
    const H = R.hero, sh = R.shots, en = R.enemies, q = R._q;
    for (let i = 0; i < sh.length; i++) {
      const S = sh[i];
      let dead = false;
      if (S.delay > 0) { S.delay -= dt; if (S.delay > 0) continue; S.delay = 0; }
      S.t += dt;
      const w = S.w;
      if (w && S.gen !== w.gen && (S.kind === 'orbit' || S.kind === 'aura' || S.kind === 'summon')) dead = true;
      else if (S.t >= S.life) {
        dead = true;
        if (S.kind === 'lob' || S.kind === 'rain') landSplash(R, S);
      } else switch (S.kind) {
        case 'projectile': case 'spread': {
          if (w && w.e.homing && S.target) {
            S.rt -= dt;
            if (S.target.dead || S.target.uid !== S.tu || S.rt <= 0) {
              S.rt = 0.2; const T = nearest(R, S.x, S.y, 300, -1); S.target = T; S.tu = T ? T.uid : 0;
            }
            const T = S.target;
            if (T && !T.dead) {
              const want = Math.atan2(T.y - S.y, T.x - S.x);
              let da = want - S.ang; while (da > Math.PI) da -= TAU; while (da < -Math.PI) da += TAU;
              const mx = w.e.homing * dt; S.ang += da > mx ? mx : da < -mx ? -mx : da;
              const sp = Math.sqrt(S.vx * S.vx + S.vy * S.vy);
              S.vx = Math.cos(S.ang) * sp; S.vy = Math.sin(S.ang) * sp;
            }
          }
          S.x += S.vx * dt; S.y += S.vy * dt;
          const n = query(R, S.x, S.y, S.r, q);
          for (let k = 0; k < n && !dead; k++) {
            const E = en[q[k]];
            if (S.hits.indexOf(E.uid) >= 0) continue;
            S.hits.push(E.uid);
            const sp = Math.sqrt(S.vx * S.vx + S.vy * S.vy) || 1;
            hitEnemy(R, E, S.dmg, w, S.vx / sp, S.vy / sp, S.knock, 0);
            if (S.n > 0) { // ricochet
              S.n--;
              const T = nearest(R, E.x, E.y, 260, E.uid);
              if (T) { const a = Math.atan2(T.y - S.y, T.x - S.x); S.vx = Math.cos(a) * sp; S.vy = Math.sin(a) * sp; S.ang = a; S.t = Math.min(S.t, S.life * 0.3); break; }
            }
            if (--S.pierce <= 0) dead = true;
          }
          break;
        }
        case 'orbit': {
          const e = w.e;
          if (S.i === 0) w.ang += e.speed * dt;
          const a = w.ang + S.i / S.n * TAU;
          S.x = H.x + Math.cos(a) * S.len; S.y = H.y + Math.sin(a) * S.len; S.ang = a;
          const n = query(R, S.x, S.y, S.r, q);
          for (let k = 0; k < n; k++) {
            const E = en[q[k]];
            if (E.wcd[w.slot] > R.t) continue;
            E.wcd[w.slot] = R.t + e.hitCd;
            hitFrom(R, E, S.dmg, w, H.x, H.y, S.knock, 0);
          }
          break;
        }
        case 'aura': {
          const e = w.e;
          S.x = H.x; S.y = H.y; S.r = e.radius * e.area;
          S.tickT -= dt;
          if (S.tickT <= 0) {
            S.tickT += e.cd;
            const n = query(R, H.x, H.y, S.r, R._q2);
            let healed = 0;
            for (let k = 0; k < n; k++) {
              const E = en[R._q2[k]];
              hitFrom(R, E, e.dmg, w, H.x, H.y, e.knock, 0);
              if (e.slow) slowEnemy(E, e.slow, 0.6);
              healed++;
            }
            if (e.heal && healed) healHero(R, Math.min(1.5, e.heal * healed));
          }
          break;
        }
        case 'zone': {
          if (S.vang > 0) { // follow foes
            S.rt -= dt;
            if (!S.target || S.target.dead || S.rt <= 0) { S.rt = 0.5; S.target = nearest(R, S.x, S.y, 260, -1); }
            const T = S.target;
            if (T && !T.dead) { const dx = T.x - S.x, dy = T.y - S.y, d = Math.sqrt(dx * dx + dy * dy) || 1; S.x += dx / d * S.vang * dt; S.y += dy / d * S.vang * dt; }
          }
          S.tickT -= dt;
          if (S.tickT <= 0) {
            const e = w.e;
            S.tickT += S.fire ? 0.4 : e.tick;
            const n = query(R, S.x, S.y, S.r, R._q2);
            for (let k = 0; k < n; k++) {
              const E = en[R._q2[k]];
              hitEnemy(R, E, S.dmg, w, 0, 0, 0, 0);
              if (!S.fire && e.slow) slowEnemy(E, e.slow, (S.fire ? 0.4 : e.tick) + 0.2);
            }
          }
          break;
        }
        case 'boomerang': {
          const half = S.len * 0.5;
          if (S.t < half) {
            const sp = w.e.speed * (1 - S.t / half);
            S.vx = S.sx * sp; S.vy = S.sy * sp;
          } else {
            const dx = H.x - S.x, dy = H.y - S.y, d = Math.sqrt(dx * dx + dy * dy) || 1;
            const sp = Math.min(w.e.speed * 1.15, w.e.speed * (S.t - half) / half * 1.15 + 60);
            S.vx = dx / d * sp; S.vy = dy / d * sp;
            if (d < 22) dead = true;
          }
          S.x += S.vx * dt; S.y += S.vy * dt; S.ang += 14 * dt;
          const n = query(R, S.x, S.y, S.r, q);
          for (let k = 0; k < n; k++) {
            const E = en[q[k]];
            if (E.wcd[w.slot] > R.t) continue;
            E.wcd[w.slot] = R.t + w.e.hitCd;
            hitFrom(R, E, S.dmg, w, S.x - S.vx, S.y - S.vy, S.knock, 0);
          }
          break;
        }
        case 'lob': {
          const p = Math.min(1, S.t / S.life);
          S.x = S.sx + (S.tx - S.sx) * p; S.y = S.sy + (S.ty - S.sy) * p; S.z = Math.sin(Math.PI * p) * 80;
          S.ang += 8 * dt;
          break;
        }
        case 'rain': {
          S.z = 240 * (1 - S.t / S.life);
          break;
        }
        case 'beam': {
          S.x = H.x; S.y = H.y;
          if (S.vang) { S.ang += S.vang * dt; beamHit(R, S, w, false); }
          break;
        }
        case 'chain': break;
        case 'nova': {
          S.x = H.x; S.y = H.y;
          S.rPrev = S.r; S.r = Math.min(S.maxR, S.r + S.vang * dt);
          const n = query(R, S.x, S.y, S.r, q);
          for (let k = 0; k < n; k++) {
            const E = en[q[k]];
            const dx = E.x - S.x, dy = E.y - S.y, d = Math.sqrt(dx * dx + dy * dy);
            if (d + E.r < S.rPrev - 4) continue; // already inside the ring
            if (E.wcd[w.slot] > R.t) continue;
            E.wcd[w.slot] = R.t + 0.2;
            hitEnemy(R, E, S.dmg, w, dx / (d || 1), dy / (d || 1), S.knock, 0);
          }
          if (S.r >= S.maxR) dead = true;
          break;
        }
        case 'summon': updateSummon(R, S, w, dt); break;
        case 'whip': {
          if (!S.done) { S.done = true; whipHit(R, S, w); }
          S.x = H.x; S.y = H.y;
          break;
        }
        case 'mine': {
          if (S.armed > 0) { S.armed -= dt; break; }
          if (S.vang > 0) {
            S.rt -= dt;
            if (!S.target || S.target.dead || S.rt <= 0) { S.rt = 0.3; S.target = nearest(R, S.x, S.y, 220, -1); }
            const T = S.target;
            if (T && !T.dead) { const dx = T.x - S.x, dy = T.y - S.y, d = Math.sqrt(dx * dx + dy * dy) || 1; S.x += dx / d * S.vang * dt; S.y += dy / d * S.vang * dt; }
          }
          if (query(R, S.x, S.y, S.r, q) > 0) {
            const e = w.e;
            splash(R, S.x, S.y, S.maxR, S.dmg, w, S.knock, { stun: e.stun });
            ev(R, { type: 'boom', x: S.x, y: S.y, r: S.maxR, weapon: w.id });
            dead = true;
          }
          break;
        }
        case 'eshot': {
          S.x += S.vx * dt; S.y += S.vy * dt;
          const dx = S.x - H.x, dy = S.y - H.y, rr = S.r + HERO_R;
          if (dx * dx + dy * dy < rr * rr) { hurtHero(R, S.dmg, S.boss ? 'bossshot' : 'shot'); dead = true; }
          break;
        }
      }
      if (dead || R.over) {
        if (dead) { sh[i] = sh[sh.length - 1]; sh.pop(); S.target = null; S.w = null; R._spool.push(S); i--; }
        if (R.over) return;
      }
    }
  }
  function landSplash(R, S) {
    const w = S.w; if (!w) return;
    const e = w.e;
    splash(R, S.x, S.y, S.r, S.dmg, w, S.knock, null);
    ev(R, { type: 'boom', x: S.x, y: S.y, r: S.r, weapon: w.id });
    if (S.kind === 'lob' && e.fire) {
      const Z = newShot(R, 'zone', w);
      Z.fire = true; Z.x = S.x; Z.y = S.y; Z.r = S.r * 0.8; Z.life = 2 * (1 + R.st.duration); Z.dmg = e.fire * (1 + R.st.might); Z.tickT = 0.2;
      Z.color = '#ff6a00';
    }
  }
  function updateSummon(R, S, w, dt) {
    const H = R.hero, e = w.e;
    S.rt -= dt;
    if (S.armed > 0) S.armed -= dt;
    let T = S.target;
    if (T && (T.dead || T.uid !== S.tu)) T = S.target = null;
    if (S.rt <= 0) {
      S.rt = 0.3;
      const N = nearest(R, S.x, S.y, 220, -1);
      if (N) { const dx = N.x - H.x, dy = N.y - H.y; if (dx * dx + dy * dy < e.range * e.range) { T = S.target = N; S.tu = N.uid; } }
    }
    let tx, ty;
    if (T) { tx = T.x; ty = T.y; }
    else { const a = R.t * 1.4 + S.i / S.n * TAU; tx = H.x + Math.cos(a) * 42; ty = H.y + Math.sin(a) * 42; }
    const dx = tx - S.x, dy = ty - S.y, d = Math.sqrt(dx * dx + dy * dy) || 1;
    const hx = S.x - H.x, hy = S.y - H.y;
    if (hx * hx + hy * hy > (e.range + 160) * (e.range + 160)) { S.x = H.x; S.y = H.y; S.target = null; return; }
    const reach = T ? T.r + S.r : 4;
    if (d > reach) { const sp = Math.min(d - reach + 1, e.speed * dt * (T ? 1 : 1.2)); S.x += dx / d * sp; S.y += dy / d * sp; S.vx = dx / d; }
    S.ang = S.vx < 0 ? Math.PI : 0;
    if (T && d <= reach + 4 && S.armed <= 0) {
      S.armed = e.cd;
      hitFrom(R, T, S.dmg, w, S.x, S.y, S.knock, 0);
      if (e.splash) {
        const n = query(R, T.x, T.y, e.splash * e.area, R._q2);
        for (let k = 0; k < n; k++) { const O = R.enemies[R._q2[k]]; if (O !== T) hitFrom(R, O, S.dmg * 0.5, w, T.x, T.y, S.knock, 0); }
      }
    }
  }

  // ---------------------------------------------------------------- gems + pickups
  function updateGems(R, dt) {
    const H = R.hero, g = R.gems, mr = R.magnetR, mr2 = mr * mr, growth = 1 + R.st.growth;
    for (let i = 0; i < g.length; i++) {
      const G = g[i];
      const dx = H.x - G.x, dy = H.y - G.y, d2 = dx * dx + dy * dy;
      G.t += dt;
      if (!G.fly && d2 < mr2) G.fly = 1;
      else if (!G.fly && G.t > GEM_DRIFT_T && d2 < 700 * 700) { // old gems slowly drift in
        const d = Math.sqrt(d2) || 1, sp = Math.min(d, (30 + 15 * (G.t - GEM_DRIFT_T)) * dt);
        G.x += dx / d * sp; G.y += dy / d * sp;
      }
      if (G.fly) {
        G.fly += dt * 3;
        const d = Math.sqrt(d2) || 1, sp = Math.min(d, (220 + 380 * G.fly) * dt);
        G.x += dx / d * sp; G.y += dy / d * sp;
        if (d < 18) {
          H.xp += G.v * growth;
          g[i] = g[g.length - 1]; g.pop(); i--; R._gpool.push(G);
        }
      }
    }
    // merge distant gems when there are too many
    R._mergeT -= dt;
    if (R._mergeT <= 0 && g.length > 220) {
      R._mergeT = 1;
      let sum = 0, mx = 0, my = 0, cnt = 0;
      for (let i = 0; i < g.length; i++) {
        const G = g[i];
        if (G.fly) continue;
        const dx = G.x - H.x, dy = G.y - H.y;
        if (dx * dx + dy * dy > 520 * 520) {
          if (!cnt) { mx = G.x; my = G.y; }
          sum += G.v; cnt++;
          g[i] = g[g.length - 1]; g.pop(); i--; R._gpool.push(G);
        }
      }
      if (cnt) { const M = dropGem(R, mx, my, sum); M.size = 3; M.merged = cnt; }
      if (g.length > 300) { // still too many: fold the oldest into one
        let s2 = 0; const k = g.length - 250;
        for (let i = 0; i < k; i++) s2 += g[i].v;
        const G0 = g[0], gx = G0.x, gy = G0.y;
        for (let i = 0; i < k; i++) R._gpool.push(g[i]);
        g.splice(0, k);
        const M = dropGem(R, gx, gy, s2); M.size = 3; M.merged = k;
      }
    }
    while (H.xp >= H.xpNext) {
      H.xp -= H.xpNext; H.level++; H.xpNext = xpFor(H.level); R.levelQueue++;
      ev(R, { type: 'levelup', level: H.level });
    }
    // pickups
    const P = R.pickups;
    for (let i = 0; i < P.length; i++) {
      const p = P[i];
      p.t += dt;
      const dx = H.x - p.x, dy = H.y - p.y, d2 = dx * dx + dy * dy;
      const grab = p.kind === 'chest' ? 30 : 26 + (p.kind === 'coin' ? mr * 0.5 : 0);
      if (p.kind === 'coin' && d2 < grab * grab * 4) { const d = Math.sqrt(d2) || 1, sp = Math.min(d, 400 * dt); p.x += dx / d * sp; p.y += dy / d * sp; }
      if (d2 < grab * grab) {
        P[i] = P[P.length - 1]; P.pop(); i--;
        collectPickup(R, p);
      }
    }
  }
  function collectPickup(R, p) {
    const H = R.hero;
    ev(R, { type: 'pickup', kind: p.kind, x: p.x, y: p.y, v: p.v });
    switch (p.kind) {
      case 'heal': healHero(R, H.max * 0.25); break;
      case 'magnet': for (let i = 0; i < R.gems.length; i++) R.gems[i].fly = 1; break;
      case 'coin': H.gold += p.v || 1; break;
      case 'chest': R.chestQueue++; ev(R, { type: 'chest' }); break;
      case 'bomb': {
        const hw = R.view.w / 2 + 20, hh = R.view.h / 2 + 20, en = R.enemies;
        for (let i = 0; i < en.length; i++) {
          const E = en[i]; if (E.dead) continue;
          if (Math.abs(E.x - H.x) > hw || Math.abs(E.y - H.y) > hh) continue;
          if (E.boss) hitEnemy(R, E, E.max * 0.05, null, 0, 0, 0, -1);
          else { E.hp = 0; killEnemy(R, E, true); }
        }
        break;
      }
    }
  }

  // ---------------------------------------------------------------- choices
  function slotOf(R, id) { for (let i = 0; i < R.weapons.length; i++) if (R.weapons[i].id === id || R.weapons[i].base === id) return R.weapons[i]; return null; }
  function passiveOf(R, id) { for (let i = 0; i < R.passives.length; i++) if (R.passives[i].id === id) return R.passives[i]; return null; }
  function mkChoice(R, type, id, level) {
    const d = WD().get(id);
    return { type, id, level, name: d ? d.name : id, desc: type === 'evolve' ? d.desc : WD().levelText(id, level), icon: d ? d.icon : id, isNew: level === 1 && type !== 'evolve', kind: d && d.kind };
  }
  function evolvable(R) {
    const out = [];
    R.weapons.forEach(w => {
      if (w.evo || w.level < 5) return;
      const d = WD().get(w.id);
      if (passiveOf(R, d.evolvesWith)) out.push(w);
    });
    return out;
  }
  // weighted candidate list. sim = {weapons:{id:level}, passives:{id:level}} when generating several picks at once
  function candidates(R, sim) {
    const out = [], WP = WD(), luck = R.st.luck;
    const wl = id => (sim.w[id] != null ? sim.w[id] : 0), pl = id => (sim.p[id] != null ? sim.p[id] : 0);
    const nW = Object.keys(sim.w).length, nP = Object.keys(sim.p).length;
    const wantPassive = {};
    Object.keys(sim.w).forEach(id => { const d = WP.get(id); if (d && !d.evo) wantPassive[d.evolvesWith] = 1; });
    WP.WEAPONS.forEach(d => {
      const l = wl(d.id), evoed = sim.evo[d.id];
      if (evoed) return;
      if (l > 0 && l < 5) out.push({ cat: 'up', type: 'weapon', id: d.id, level: l + 1, wt: 3 + l * 0.4 });
      else if (l === 0 && nW < WP.MAX_WEAPONS) out.push({ cat: 'new', type: 'weapon', id: d.id, level: 1, wt: nW < 3 ? 2.2 : 1.2 });
    });
    WP.PASSIVES.forEach(d => {
      const l = pl(d.id);
      const pair = wantPassive[d.id] ? 1.5 + luck * 3 : 0;
      if (l > 0 && l < 5) out.push({ cat: 'up', type: 'passive', id: d.id, level: l + 1, wt: 1.6 + pair });
      else if (l === 0 && nP < WP.MAX_PASSIVES) out.push({ cat: 'new', type: 'passive', id: d.id, level: 1, wt: 0.9 + pair });
    });
    return out;
  }
  function pickW(R, list, filter) {
    let tot = 0;
    for (let i = 0; i < list.length; i++) if (!filter || filter(list[i])) tot += list[i].wt;
    if (tot <= 0) return -1;
    let r = rnd(R) * tot;
    for (let i = 0; i < list.length; i++) if (!filter || filter(list[i])) { r -= list[i].wt; if (r <= 0) return i; }
    for (let i = list.length - 1; i >= 0; i--) if (!filter || filter(list[i])) return i;
    return -1;
  }
  function simState(R) {
    const sim = { w: {}, p: {}, evo: {} };
    R.weapons.forEach(w => { if (w.evo) sim.evo[w.base] = 1; sim.w[w.base] = w.evo ? 5 : w.level; });
    R.passives.forEach(p => { sim.p[p.id] = p.level; });
    return sim;
  }
  function levelChoices(R) {
    const sim = simState(R), list = candidates(R, sim), picks = [];
    const take = i => { if (i >= 0) { picks.push(list[i]); list.splice(i, 1); } };
    // 1: an upgrade for an owned weapon if possible; 2: something new if possible; 3: anything
    take(pickW(R, list, c => c.cat === 'up' && c.type === 'weapon'));
    take(pickW(R, list, c => c.cat === 'new'));
    while (picks.length < 3 && list.length) take(pickW(R, list, null));
    // shuffle
    for (let i = picks.length - 1; i > 0; i--) { const j = (rnd(R) * (i + 1)) | 0; const t = picks[i]; picks[i] = picks[j]; picks[j] = t; }
    const out = picks.map(c => mkChoice(R, c.type, c.id, c.level));
    if (out.length < 3) out.push({ type: 'heal', id: 'heal', level: 0, name: 'Emergency Snack', desc: 'Heal 30% HP.', icon: 'heal' });
    if (out.length < 3) out.push({ type: 'gold', id: 'gold', level: 0, name: 'Loose Change', desc: '+25 gold.', icon: 'coin' });
    return out;
  }
  function chestChoices(R) {
    const evs = evolvable(R), out = [];
    if (evs.length) {
      const w = evs[(rnd(R) * evs.length) | 0], d = WD().get(w.id);
      out.push(mkChoice(R, 'evolve', d.evolution, 1));
      out[0].from = w.id;
    }
    const luck = R.st.luck, r = rnd(R);
    let n = r < 0.12 + luck * 0.3 ? 3 : r < 0.4 + luck * 0.3 ? 2 : 1;
    if (out.length) n = Math.max(0, n - 1);
    const sim = simState(R);
    for (let k = 0; k < n; k++) {
      const list = candidates(R, sim);
      let i = pickW(R, list, c => c.cat === 'up');
      if (i < 0) i = pickW(R, list, null);
      if (i < 0) break;
      const c = list[i];
      out.push(mkChoice(R, c.type, c.id, c.level));
      if (c.type === 'weapon') sim.w[c.id] = c.level; else sim.p[c.id] = c.level;
    }
    if (!out.length) out.push({ type: 'gold', id: 'gold', level: 0, name: 'Bag of Gold', desc: '+50 gold.', icon: 'coin', amount: 50 });
    return out;
  }
  function applyChoice(R, c) {
    const H = R.hero;
    R.stats.picks[c.id] = (R.stats.picks[c.id] || 0) + 1;
    if (c.type === 'weapon') {
      const w = slotOf(R, c.id);
      if (w) { w.level = Math.min(5, w.level + 1); slotEff(R, w); }
      else if (R.weapons.length < WD().MAX_WEAPONS) addWeapon(R, c.id);
    } else if (c.type === 'passive') {
      const p = passiveOf(R, c.id);
      if (p) p.level = Math.min(5, p.level + 1);
      else if (R.passives.length < WD().MAX_PASSIVES) R.passives.push({ id: c.id, level: 1 });
      recompute(R);
    } else if (c.type === 'evolve') {
      const d = WD().get(c.id), w = slotOf(R, d.from);
      if (w && !w.evo) { w.id = d.id; w.evo = true; w.kind = d.kind; slotEff(R, w); ev(R, { type: 'evolve', id: d.id, from: d.from }); }
    } else if (c.type === 'heal') healHero(R, H.max * 0.3);
    else if (c.type === 'gold') H.gold += c.amount || 25;
  }
  function openNext(R) {
    if (R.over) { R.pending = null; R.choices = []; return; }
    if (R.chestQueue > 0) { R.chestQueue--; R.pending = 'chest'; R.choices = chestChoices(R); return; }
    if (R.levelQueue > 0) { R.levelQueue--; R.pending = 'levelup'; R.choices = levelChoices(R); return; }
    R.pending = null; R.choices = [];
  }
  function choose(R, index) {
    if (!R.pending) return false;
    const cs = R.choices;
    if (R.pending === 'chest') cs.forEach(c => applyChoice(R, c)); // chests grant everything shown
    else { const c = cs[Math.max(0, Math.min(cs.length - 1, index | 0))]; if (c) applyChoice(R, c); }
    R.pending = null; R.choices = [];
    openNext(R);
    return true;
  }

  // ---------------------------------------------------------------- step
  function setMove(R, dx, dy) {
    dx = +dx || 0; dy = +dy || 0;
    const l = Math.sqrt(dx * dx + dy * dy);
    if (l > 1) { dx /= l; dy /= l; }
    R.hero.mx = dx; R.hero.my = dy;
  }
  function setView(R, w, h) { if (w > 0 && h > 0) { R.view.w = w; R.view.h = h; } }

  function step(R, dt) {
    if (R.over || R.pending) return R;
    dt = Math.max(0, Math.min(1 / 30, +dt || 0));
    if (!dt) return R;
    const H = R.hero;
    R.t += dt; R.stats.timeAlive = R.t;
    // hero
    const ml = Math.sqrt(H.mx * H.mx + H.my * H.my);
    H.moving = ml > 0.05;
    if (H.moving) {
      H.x += H.mx * H.speed * dt; H.y += H.my * H.speed * dt;
      H.dirX = H.mx / ml; H.dirY = H.my / ml;
      if (Math.abs(H.mx) > 0.05) H.face = H.mx > 0 ? 1 : -1;
    }
    if (H.inv.t > 0) H.inv.t -= dt;
    if (H.hurtT > 0) H.hurtT -= dt;
    if (R.st.regen > 0 && H.hp < H.max) healHero(R, R.st.regen * dt);
    director(R, dt);
    gridBuild(R);
    updateEnemies(R, dt);
    if (R.over) return R;
    // weapons
    for (let i = 0; i < R.weapons.length; i++) {
      const w = R.weapons[i];
      w.cdT -= dt;
      if (w.cdT <= 0) {
        const r = fireWeapon(R, w);
        if (r === true) w.cdT = w.e.cd;
        else if (!r) w.cdT = 0.15;
      }
    }
    updateShots(R, dt);
    if (R.over) return R;
    // fx
    for (let i = 0; i < R.fx.length; i++) { const f = R.fx[i]; f.t += dt; if (f.t >= f.life) { R.fx[i] = R.fx[R.fx.length - 1]; R.fx.pop(); i--; } }
    // compact dead enemies
    const en = R.enemies;
    for (let i = 0; i < en.length; i++) if (en[i].dead) { const E = en[i]; en[i] = en[en.length - 1]; en.pop(); R._epool.push(E); i--; }
    if (R.boss && R.boss.dead) R.boss = null;
    updateGems(R, dt);
    // end conditions
    if (R.t >= RUN_LEN && R._finalSpawned && R._finalDead) { endRun(R, true); return R; }
    if (!R.pending && (R.chestQueue > 0 || R.levelQueue > 0)) openNext(R);
    return R;
  }

  function endRun(R, won, quit) {
    if (R.over) return;
    R.over = true; R.won = !!won; R.quit = !!quit; R.pending = null; R.choices = [];
    const H = R.hero;
    R.result = {
      won: R.won, quit: R.quit, time: Math.round(R.t * 10) / 10, kills: H.kills, level: H.level, gold: H.gold, heroId: R.heroId, stage: R.stage,
      weapons: R.weapons.map(w => { const d = WD().get(w.id); return { id: w.id, base: w.base, name: d ? d.name : w.id, level: w.level, evo: w.evo, dmg: Math.round(w.dmgDealt) }; }),
      passives: R.passives.map(p => { const d = WD().get(p.id); return { id: p.id, name: d ? d.name : p.id, level: p.level }; })
    };
    ev(R, { type: 'over', won: R.won });
  }
  function giveUp(R) { endRun(R, false, true); return R.result; }

  const api = {
    create, step, setMove, setView, choose, giveUp,
    xpFor, STAGES, STAGE_IDS, WAVES, EVENTS, BOSSES, FODDER, RUN_LEN,
    stagePool, nearest: (R, x, y, r) => { gridBuild(R); return nearest(R, x, y, r, -1); },
    _rnd: rnd,
    _test: { addWeapon, spawnOne, makeEnemy, applyChoice, mkChoice, newShot, recompute, evolvable }
  };
  HK.run = api;
  if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
