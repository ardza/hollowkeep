/* Mashup Mayhem: Survivors. Progression + save: heroes, summons, permanent upgrades, stages, best times. No DOM. */
(function (root) {
  'use strict';
  const HK = (root.HK = root.HK || {});
  const KEY = 'mashup.surv.v1';

  // ---------------------------------------------------------------- helpers
  function hash(str) { let h = 2166136261; str = String(str); for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  function rng(seed) { let s = seed >>> 0 || 1; return () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const heroes = () => (HK.cards && HK.cards.CHARACTERS) || [];
  const byId = id => heroes().find(c => c.id === id) || null;
  const RARITIES = ['common', 'rare', 'epic', 'legendary'];
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  // ---------------------------------------------------------------- starters: one per role flavour
  const STARTER_PREF = ['a_weegee', 'a_tetromino_tim', 'b_red_hoodie', 'a_ash_catchem', 'a_hissy_cube', 'b_bugsy_bunions'];
  function starters() {
    const out = STARTER_PREF.filter(id => { const c = byId(id); return c && c.rarity === 'common'; });
    const roles = ['melee', 'tank', 'ranged', 'support', 'siege', 'assassin', 'swarm'];
    const commons = heroes().filter(c => c.rarity === 'common').sort((a, b) => a.id.localeCompare(b.id));
    roles.forEach(r => { if (out.length >= 6) return; if (out.some(id => (byId(id) || {}).role === r)) return; const c = commons.find(x => x.role === r && !out.includes(x.id)); if (c) out.push(c.id); });
    commons.forEach(c => { if (out.length < 6 && !out.includes(c.id)) out.push(c.id); });
    return out.slice(0, 6);
  }

  // ---------------------------------------------------------------- stages: the six arenas
  const STAGE_DEF = [
    ['cul_de_sac', 'Cul-de-Sac', 'Freshly mowed lawns and very nosy neighbours.', 1.0],
    ['food_court', 'Food Court', 'Sticky tiles, a river of soda, zero napkins.', 1.25],
    ['haunted_mall', 'Haunted Mall', 'Closed since 1997. The mannequins disagree.', 1.55],
    ['space_dump', 'Space Dump', 'Where satellites go to retire. Loudly.', 1.9],
    ['volcano_spa', 'Volcano Spa', 'Hot springs, cucumber slices, mild eruptions.', 2.3],
    ['retro_arcade', 'Retro Arcade', 'Neon, sticky joysticks, final boss energy.', 2.8]
  ];
  const STAGES = STAGE_DEF.map(([id, name, desc, mult], i) => {
    const ar = HK.art && HK.art.ARENAS && HK.art.ARENAS[id];
    return { index: i, id, arena: id, name: (ar && ar.name) || name, short: name, desc: (ar && ar.desc) || desc, mult, stars: i + 1,
      clearGold: 150 + 100 * i, reward: i % 2 === 0 ? 'epic' : 'legendary' };
  });

  // ---------------------------------------------------------------- permanent upgrades
  const UPGRADES = [
    { id: 'might',  name: 'Gym Membership',    stat: 'Damage',       per: 0.05, unit: '%', max: 5, base: 150, desc: 'Every weapon hits harder.' },
    { id: 'maxhp',  name: 'Extra Snacks',      stat: 'Max HP',       per: 10,   unit: '',  max: 5, base: 120, desc: 'More health at the start of every run.' },
    { id: 'speed',  name: 'Fresh Sneakers',    stat: 'Move speed',   per: 0.04, unit: '%', max: 5, base: 120, desc: 'Run away faster. With style.' },
    { id: 'magnet', name: 'Fridge Magnet',     stat: 'Pickup range', per: 0.15, unit: '%', max: 5, base: 90,  desc: 'XP gems and gold come to you.' },
    { id: 'luck',   name: 'Lucky Sock',        stat: 'Luck',         per: 0.05, unit: '%', max: 5, base: 160, desc: 'Better level-up choices and drops.' },
    { id: 'growth', name: 'Self-Help Book',    stat: 'XP gain',      per: 0.05, unit: '%', max: 5, base: 160, desc: 'Level up quicker.' },
    { id: 'revive', name: 'Spare Life (Used)', stat: 'Revives',      per: 1,    unit: '',  max: 2, base: 900, desc: 'Get back up once with half HP.' }
  ];
  const COST_STEPS = [1, 2, 3.5, 5.5, 8];
  const upgDef = id => UPGRADES.find(u => u.id === id);
  const stepCost = (u, l) => Math.round(u.base * COST_STEPS[Math.min(l, COST_STEPS.length - 1)] / 10) * 10;
  function upgradeCost(id) {
    const u = upgDef(id); if (!u) return null;
    const l = st().upgrades[id] || 0;
    return l >= u.max ? null : stepCost(u, l);
  }
  function upgradeValue(id, level) { const u = upgDef(id); return u ? u.per * (level == null ? (st().upgrades[id] || 0) : level) : 0; }
  function fmtUpgrade(id, level) {
    const u = upgDef(id); if (!u) return '';
    const v = upgradeValue(id, level);
    return u.unit === '%' ? '+' + Math.round(v * 100) + '%' : '+' + v;
  }
  function buyUpgrade(id) {
    const c = upgradeCost(id); if (c == null || S.gold < c) return false;
    S.gold -= c; S.upgrades[id] = (S.upgrades[id] || 0) + 1; S.stats.goldSpent += c; save(); return true;
  }
  function refundUpgrades() {
    let back = 0;
    UPGRADES.forEach(u => { const l = st().upgrades[u.id] || 0; for (let k = 0; k < l; k++) back += stepCost(u, k); S.upgrades[u.id] = 0; });
    S.gold += back; S.stats.goldSpent = Math.max(0, S.stats.goldSpent - back); save(); return back;
  }

  // ---------------------------------------------------------------- summons
  const SUMMON_COST = 300, SUMMON10_COST = 2700;
  const ODDS = { common: 60, rare: 28, epic: 10, legendary: 2 };
  const DUP_GOLD = { common: 60, rare: 120, epic: 250, legendary: 500 };
  function rollRarity(r, min) {
    const tot = RARITIES.reduce((a, k) => a + ODDS[k], 0); let x = r() * tot, out = 'common';
    for (const k of RARITIES) { if ((x -= ODDS[k]) < 0) { out = k; break; } }
    if (min && RARITIES.indexOf(out) < RARITIES.indexOf(min)) out = min;
    return out;
  }
  function grant(id) {
    const c = byId(id); if (!c) return null;
    const isNew = !S.unlocked.includes(id);
    const out = { id, name: c.name, rarity: c.rarity, isNew, gold: 0 };
    if (isNew) S.unlocked.push(id); else { out.gold = DUP_GOLD[c.rarity] || 50; S.gold += out.gold; }
    return out;
  }
  function pickHero(r, rarity) {
    let pool = heroes().filter(c => c.rarity === rarity);
    if (!pool.length) pool = heroes();
    const fresh = pool.filter(c => !S.unlocked.includes(c.id));
    // a gentle nudge towards new faces: a duplicate is rerolled some of the time
    if (fresh.length && r() < 0.4) pool = fresh;
    return pool[Math.floor(r() * pool.length)];
  }
  function summon(n, seed) {
    st();
    n = n === 10 ? 10 : 1;
    const cost = n === 10 ? SUMMON10_COST : SUMMON_COST;
    if (S.gold < cost) return null;
    S.gold -= cost; S.stats.goldSpent += cost;
    const r = rng(seed == null ? ((Date.now() ^ hash('s' + S.stats.summons)) >>> 0) : seed);
    const res = [];
    for (let i = 0; i < n; i++) {
      const rar = rollRarity(r, n === 10 && i === n - 1 ? 'epic' : null);
      S.stats.summons++;
      res.push(grant(pickHero(r, rar).id));
    }
    save();
    return { n, cost, results: res, goldBack: res.reduce((a, x) => a + x.gold, 0) };
  }

  // ---------------------------------------------------------------- milestones (free heroes)
  const MILESTONES = [
    { id: 'surv3',   text: 'Survive 3:00 in any stage',     reward: 'rare', test: (s, run) => !!run && run.time >= 180 },
    { id: 'surv5',   text: 'Survive 5:00 in any stage',     reward: 'rare', test: (s, run) => !!run && run.time >= 300 },
    { id: 'kills2k', text: 'Defeat 2,000 baddies in total', reward: 'epic', test: s => s.stats.kills >= 2000 },
    { id: 'lvl30',   text: 'Reach level 30 in one run',     reward: 'epic', test: (s, run) => !!run && run.level >= 30 }
  ].concat(STAGES.map(sg => ({ id: 'clear_' + sg.id, text: 'Clear ' + sg.short, reward: sg.reward, stage: sg.index, test: s => s.cleared.includes(sg.id) })));
  function milestoneHero(m) {
    const r = rng(hash(m.id + '|' + S.unlocked.length));
    const i = RARITIES.indexOf(m.reward);
    const order = RARITIES.slice(i).concat(RARITIES.slice(0, i).reverse());
    for (const rar of order) { const pool = heroes().filter(c => c.rarity === rar && !S.unlocked.includes(c.id)); if (pool.length) return pool[Math.floor(r() * pool.length)]; }
    const any = heroes().filter(c => c.rarity === m.reward); return any[Math.floor(r() * any.length)] || heroes()[0];
  }
  function checkMilestones(run) {
    const got = [];
    MILESTONES.forEach(m => {
      if (S.milestones[m.id] || !m.test(S, run)) return;
      const c = milestoneHero(m); if (!c) return;
      const g = grant(c.id); S.milestones[m.id] = c.id;
      got.push(Object.assign({ milestone: m.id, text: m.text }, g));
    });
    return got;
  }
  const milestoneDone = id => !!st().milestones[id];

  // ---------------------------------------------------------------- state
  let S = null;
  function fresh() {
    const sts = starters();
    return { v: 1, gold: 150, gems: 0, unlocked: sts.slice(), hero: sts[0] || (heroes()[0] || {}).id, stage: 0, sel: 0, best: {}, cleared: [],
      upgrades: { might: 0, maxhp: 0, speed: 0, magnet: 0, luck: 0, growth: 0, revive: 0 }, milestones: {}, seen: {},
      stats: { runs: 0, wins: 0, kills: 0, bestLevel: 0, timePlayed: 0, summons: 0, goldEarned: 0, goldSpent: 0 } };
  }
  function repair(j) {
    const f = fresh();
    const s = Object.assign({}, f, j);
    s.upgrades = Object.assign({}, f.upgrades, j.upgrades || {});
    s.stats = Object.assign({}, f.stats, j.stats || {});
    s.best = j.best && typeof j.best === 'object' ? j.best : {};
    s.milestones = j.milestones && typeof j.milestones === 'object' ? j.milestones : {};
    s.seen = j.seen && typeof j.seen === 'object' ? j.seen : {};
    s.cleared = Array.isArray(j.cleared) ? j.cleared : [];
    s.unlocked = Array.isArray(j.unlocked) ? j.unlocked.filter(id => byId(id)) : f.unlocked;
    if (!s.unlocked.length) s.unlocked = f.unlocked;
    if (!s.unlocked.includes(s.hero)) s.hero = s.unlocked[0];
    s.gold = Math.max(0, Math.floor(+s.gold || 0));
    s.stage = clamp(Math.floor(+s.stage || 0), 0, STAGES.length - 1);
    s.sel = clamp(Math.floor(+s.sel || 0), 0, s.stage);
    UPGRADES.forEach(u => { s.upgrades[u.id] = clamp(Math.floor(+s.upgrades[u.id] || 0), 0, u.max); });
    return s;
  }
  function load() {
    let j = null;
    try { j = JSON.parse((root.localStorage && root.localStorage.getItem(KEY)) || 'null'); } catch (e) { j = null; }
    S = j && j.v === 1 ? repair(j) : fresh();
    api.state = S; return S;
  }
  function save() { try { if (root.localStorage) root.localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* private mode */ } }
  function reset() { S = fresh(); api.state = S; save(); return S; }
  function st() { if (!S) load(); return S; }

  // ---------------------------------------------------------------- heroes and stages
  const isUnlocked = id => st().unlocked.includes(id);
  function selectHero(id) { if (!isUnlocked(id)) return false; S.hero = id; save(); return true; }
  const hero = () => byId(st().hero) || byId(S.unlocked[0]);
  const stageUnlocked = i => i >= 0 && i < STAGES.length && i <= st().stage;
  function selectStage(i) { if (!stageUnlocked(i)) return false; S.sel = i; save(); return true; }
  const stage = () => STAGES[clamp(st().sel, 0, STAGES.length - 1)];
  const bestTime = i => { const s = STAGES[i]; return s ? (st().best[s.id] || 0) : 0; };
  const isCleared = i => { const s = STAGES[i]; return !!s && st().cleared.includes(s.id); };
  function fmtTime(sec) { sec = Math.max(0, Math.floor(+sec || 0)); return Math.floor(sec / 60) + ':' + String(sec % 60).padStart(2, '0'); }

  // ---------------------------------------------------------------- runs
  /* meta: upgrade LEVELS (0..5, revive 0..2); metaValues: the same as real bonuses (0.1 = +10%, maxhp flat, revive count) */
  function metaLevels() { const u = st().upgrades, o = {}; UPGRADES.forEach(d => { o[d.id] = u[d.id] || 0; }); return o; }
  function metaValues() { const o = {}; UPGRADES.forEach(d => { o[d.id] = upgradeValue(d.id); }); return o; }
  let lastOpts = null;
  function runOpts() {
    const s = st(), sg = stage();
    lastOpts = { seed: ((Date.now() & 0x7fffffff) ^ Math.imul(s.stats.runs + 1, 2654435761)) >>> 0, heroId: hero().id, stage: sg.id, stageIndex: sg.index,
      difficulty: sg.mult, meta: metaLevels(), metaValues: metaValues() };
    return lastOpts;
  }
  function recordRun(result, opts) {
    const s = st(), r = result || {};
    opts = opts || lastOpts || {};
    const sg = STAGES.find(x => x.id === opts.stage) || stage();
    const time = Math.max(0, +(r.time != null ? r.time : r.t) || 0);
    const kills = Math.max(0, Math.floor(+r.kills || 0)), level = Math.max(1, Math.floor(+r.level || 1));
    const won = !!r.won, quit = !!(r.quit || r.gaveUp);
    const runGold = Math.max(0, Math.floor(+r.gold || 0));
    const timeBonus = Math.floor(time / 60) * Math.round(25 * sg.mult);
    const killBonus = Math.floor(kills / 10);
    const clearBonus = won ? sg.clearGold : 0;
    const total = runGold + timeBonus + killBonus + clearBonus;
    const prevBest = s.best[sg.id] || 0;
    const newBest = time >= prevBest + 1;
    if (newBest) s.best[sg.id] = Math.floor(time);
    s.gold += total;
    s.stats.runs++; s.stats.kills += kills; s.stats.timePlayed += Math.floor(time); s.stats.goldEarned += total;
    s.stats.bestLevel = Math.max(s.stats.bestLevel, level);
    let unlockedStage = null, firstClear = false;
    if (won) {
      s.stats.wins++;
      if (!s.cleared.includes(sg.id)) { s.cleared.push(sg.id); firstClear = true; }
      if (sg.index >= s.stage && sg.index + 1 < STAGES.length) { s.stage = sg.index + 1; unlockedStage = STAGES[s.stage]; }
    }
    const heroesGot = checkMilestones({ time, kills, level, won });
    save();
    lastOpts = null;
    return { won, quit, time, kills, level, heroId: opts.heroId || r.heroId || s.hero, stage: sg, stageIndex: sg.index,
      gold: { run: runGold, time: timeBonus, kills: killBonus, clear: clearBonus, total }, totalGold: s.gold,
      best: Math.max(prevBest, Math.floor(time)), prevBest, newBest: newBest && time > 0, firstClear, unlockedStage, heroes: heroesGot,
      weapons: Array.isArray(r.weapons) ? r.weapons.slice() : [], passives: Array.isArray(r.passives) ? r.passives.slice() : [], result: r, opts };
  }

  const api = {
    KEY, state: null, load, save, reset, byId, starters,
    STAGES, UPGRADES, MILESTONES, ODDS, DUP_GOLD, SUMMON_COST, SUMMON10_COST, RARITIES,
    isUnlocked, selectHero, hero, stageUnlocked, selectStage, stage, bestTime, isCleared, fmtTime, milestoneDone,
    upgradeCost, upgradeValue, fmtUpgrade, buyUpgrade, refundUpgrades,
    summon, runOpts, recordRun, metaLevels, metaValues
  };
  HK.meta = api;
  if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
