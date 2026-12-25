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
  // heroes you can get by playing: shop exclusives (paid) never come from summons, jackpots or rewards
  const earnable = () => heroes().filter(c => !c.shopOnly);
  const RARITIES = ['common', 'rare', 'epic', 'legendary', 'mythic'];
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
      clearGold: 100 + 60 * i, reward: i % 2 === 0 ? 'epic' : 'legendary' };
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
  // heroes are meant to be earned: about one summon per two stage-1 wins (plus the daily free ticket)
  const SUMMON_COST = 1000, SUMMON10_COST = 9000;
  const ODDS = { common: 59.75, rare: 28, epic: 10, legendary: 2, mythic: 0.25 }; // mythic: rarer than legendary (Mykl)
  const DUP_GOLD_V1 = { common: 60, rare: 120, epic: 250, legendary: 500, mythic: 1000 };
  // v2: a duplicate mostly becomes hero shards; a little gold (about 30% of the old amount) still comes back
  const DUP_GOLD = { common: 20, rare: 35, epic: 75, legendary: 150, mythic: 300 };
  const DUP_SHARDS = { common: 5, rare: 8, epic: 12, legendary: 20, mythic: 30 };
  function rollRarity(r, min) {
    const tot = RARITIES.reduce((a, k) => a + ODDS[k], 0); let x = r() * tot, out = 'common';
    for (const k of RARITIES) { if ((x -= ODDS[k]) < 0) { out = k; break; } }
    if (min && RARITIES.indexOf(out) < RARITIES.indexOf(min)) out = min;
    return out;
  }
  function grant(id) {
    const c = byId(id); if (!c) return null;
    const isNew = !S.unlocked.includes(id);
    const out = { id, name: c.name, rarity: c.rarity, isNew, gold: 0, shards: 0 };
    if (isNew) S.unlocked.push(id);
    else {
      out.gold = DUP_GOLD[c.rarity] || 20; S.gold += out.gold;
      out.shards = DUP_SHARDS[c.rarity] || 5; S.shards[id] = (S.shards[id] || 0) + out.shards;
      out.level = heroLevel(id); out.shardsNow = S.shards[id]; out.shardsNeed = levelShards(out.level); out.canLevel = canLevelUp(id);
    }
    return out;
  }
  function pickHero(r, rarity) {
    let pool = earnable().filter(c => c.rarity === rarity);
    if (!pool.length) pool = earnable();
    const fresh = pool.filter(c => !S.unlocked.includes(c.id));
    // a gentle nudge towards new faces: a duplicate is rerolled some of the time
    if (fresh.length && r() < 0.4) pool = fresh;
    return pool[Math.floor(r() * pool.length)];
  }
  /* summon(n, seed, opts): opts.ticket (x1 only) pays with a free summon ticket instead of gold */
  function summon(n, seed, opts) {
    st();
    n = n === 10 ? 10 : 1;
    const useTicket = n === 1 && !!(opts && opts.ticket);
    const cost = useTicket ? 0 : n === 10 ? SUMMON10_COST : SUMMON_COST;
    if (useTicket) { if (S.tickets < 1) return null; S.tickets--; }
    else { if (S.gold < cost) return null; S.gold -= cost; S.stats.goldSpent += cost; }
    const r = rng(seed == null ? ((Date.now() ^ hash('s' + S.stats.summons)) >>> 0) : seed);
    const res = [];
    for (let i = 0; i < n; i++) {
      const rar = rollRarity(r, n === 10 && i === n - 1 ? 'epic' : null);
      S.stats.summons++;
      res.push(grant(pickHero(r, rar).id));
    }
    bumpMission('summon', n);
    save();
    return { n, cost, ticket: useTicket, results: res, goldBack: res.reduce((a, x) => a + x.gold, 0), shards: res.reduce((a, x) => a + (x.shards || 0), 0) };
  }

  // ---------------------------------------------------------------- hero levels (duplicates -> shards -> levels)
  const MAX_HERO_LEVEL = 10;
  const LEVEL_SHARDS = [0, 5, 10, 15, 20, 30, 40, 50, 65, 80]; // shards to go from level L to L+1 (index L)
  const LEVEL_STEP = 0.06; // +6% damage and +6% max HP per level above 1
  const heroLevel = id => clamp(Math.floor(+(st().levels[id]) || 1), 1, MAX_HERO_LEVEL);
  const heroShards = id => Math.max(0, Math.floor(+(st().shards[id]) || 0));
  const levelShards = l => (l >= MAX_HERO_LEVEL ? 0 : LEVEL_SHARDS[clamp(l, 1, MAX_HERO_LEVEL - 1)]);
  const levelGold = l => (l >= MAX_HERO_LEVEL ? 0 : l * 120);
  const levelBonus = l => LEVEL_STEP * (clamp(Math.floor(+l || 1), 1, MAX_HERO_LEVEL) - 1);
  /* levelUpCost(id): { level, next, shards, gold, haveShards, haveGold, ok } or null at max level */
  function levelUpCost(id) {
    const l = heroLevel(id);
    if (l >= MAX_HERO_LEVEL) return null;
    const sh = levelShards(l), g = levelGold(l), hs = heroShards(id);
    return { level: l, next: l + 1, shards: sh, gold: g, haveShards: hs, haveGold: S.gold, ok: isUnlocked(id) && hs >= sh && S.gold >= g };
  }
  function canLevelUp(id) { const c = levelUpCost(id); return !!(c && c.ok); }
  function levelUpHero(id) {
    const c = levelUpCost(id); if (!c || !c.ok) return false;
    S.shards[id] = c.haveShards - c.shards; S.gold -= c.gold; S.stats.goldSpent += c.gold;
    S.levels[id] = c.next; S.stats.heroLevelUps = (S.stats.heroLevelUps || 0) + 1;
    bumpMission('levelup', 1);
    save(); return true;
  }
  const anyCanLevel = () => st().unlocked.some(canLevelUp);

  // ---------------------------------------------------------------- supers (engine data when present, a sensible stand-in otherwise)
  const SUPER_BASE = {
    nova:    { name: 'Mega Shockwave',   color: '#ffb347', desc: 'A huge shockwave blasts out from you and flings every foe back.' },
    dash:    { name: 'Triple Dash',      color: '#6fe3ff', desc: 'Three lightning dashes. Untouchable while dashing, and everything in the way gets flattened.' },
    freeze:  { name: 'Deep Freeze',      color: '#9fe4ff', desc: 'Freezes every foe on screen solid for a few seconds and chips them.' },
    barrage: { name: 'Missile Barrage',  color: '#ff7a4c', desc: 'A storm of homing shots hunts down everything nearby.' },
    heal:    { name: 'Second Wind',      color: '#62d36f', desc: 'Heals half your HP, adds a shield and drains foes around you.' },
    rage:    { name: 'Total Frenzy',     color: '#ff4d5e', desc: 'Six seconds of double damage, faster weapons and quick feet.' },
    army:    { name: 'Clone Party',      color: '#4ecdc4', desc: 'Six tiny copies of you join the fight for a while.' },
    vortex:  { name: 'Black-Hole Sun',   color: '#b366ff', desc: 'Sucks every foe on screen into one spot, then it goes boom.' },
    bubble:  { name: 'Bubble Fortress',  color: '#7fb8ff', desc: 'Five seconds in an invincible bubble that bonks and repels foes.' }
  };
  const KIND_SUPER = { stomp: 'nova', explode: 'nova', aura: 'nova', charge: 'dash', blink: 'dash', freeze: 'freeze', slow: 'freeze', stun: 'freeze', fear: 'freeze',
    volley: 'barrage', snipe: 'barrage', energy: 'barrage', heal: 'heal', lifesteal: 'heal', drain: 'heal', revive: 'heal', rage: 'rage', summon: 'army', clone: 'army',
    pull: 'vortex', taunt: 'vortex', shield: 'bubble' };
  const ROLE_SUPER = { tank: 'bubble', melee: 'nova', ranged: 'barrage', support: 'heal', swarm: 'army', siege: 'vortex', assassin: 'dash' };
  const RAR_POWER = { common: 1, rare: 1.15, epic: 1.3, legendary: 1.5, mythic: 1.65 };
  /* heroSuper(id): { type, name, desc, power, color, typeName } — HK.weapons.heroSuper when the engine has it */
  function heroSuper(id) {
    const c = byId(id) || {};
    let out = null;
    try { if (HK.weapons && typeof HK.weapons.heroSuper === 'function') out = HK.weapons.heroSuper(id); } catch (e) { out = null; }
    const kind = c.ability && c.ability.kind;
    const type = (out && SUPER_BASE[out.type] ? out.type : null) || KIND_SUPER[kind] || ROLE_SUPER[c.role] || 'nova';
    const base = SUPER_BASE[type];
    let typeName = base.name;
    try { const d = HK.weapons && HK.weapons.SUPERS && [].concat(HK.weapons.SUPERS).find(x => x && x.id === type); if (d && d.name) typeName = d.name; } catch (e) { /* stand-in */ }
    return {
      type, typeName,
      name: (out && out.name) || typeName,
      desc: (out && out.desc) || base.desc,
      power: +(out && out.power) || RAR_POWER[c.rarity] || 1,
      color: (out && out.color) || base.color,
      engine: !!out
    };
  }

  // ---------------------------------------------------------------- daily missions
  /* t: template id; m: how progress counts (sum over today's runs, or the best single run); tiers: [target, reward] */
  const MISSION_TPL = [
    { id: 'kills',    m: 'sum', text: n => `Defeat ${fmtN(n)} foes`,                tiers: [[400, 60], [800, 90], [1500, 140]], val: r => r.kills },
    { id: 'killrun',  m: 'max', text: n => `Defeat ${fmtN(n)} foes in one run`,     tiers: [[300, 80], [600, 120], [1000, 170]], val: r => r.kills },
    { id: 'survive',  m: 'max', text: n => `Survive ${n}:00 in one run`,            tiers: [[3, 70], [5, 110], [8, 180]], val: r => Math.floor(r.time / 60) },
    { id: 'minutes',  m: 'sum', text: n => `Play for ${n} minutes`,                  tiers: [[8, 60], [15, 100], [25, 150]], val: r => r.time / 60, fmtP: v => Math.floor(v) },
    { id: 'level',    m: 'max', text: n => `Reach level ${n} in a run`,              tiers: [[12, 70], [20, 110], [28, 170]], val: r => r.level },
    { id: 'evolve',   m: 'sum', text: n => n > 1 ? `Evolve ${n} weapons` : 'Evolve a weapon', tiers: [[1, 120], [2, 180]], val: r => r.evolutions, needs: 'evo' },
    { id: 'supers',   m: 'sum', text: n => `Use your SUPER ${n} times`,              tiers: [[3, 70], [6, 110], [10, 160]], val: r => r.supersUsed, needs: 'super' },
    { id: 'piggy',    m: 'sum', text: n => n > 1 ? `Catch ${n} Piggy Bandits` : 'Catch a Piggy Bandit', tiers: [[1, 110], [2, 170]], val: r => r.piggies, needs: 'super' },
    { id: 'miniboss', m: 'sum', text: n => n > 1 ? `Beat ${n} mini-bosses` : 'Beat a mini-boss', tiers: [[1, 100], [3, 170]], val: r => r.minibossKills, needs: 'super' },
    { id: 'gold',     m: 'sum', text: n => `Collect ${fmtN(n)} gold in runs`,        tiers: [[150, 60], [300, 100], [500, 150]], val: r => r.runGold },
    { id: 'rareplus', m: 'sum', text: n => n > 1 ? `Play ${n} runs with a Rare+ hero` : 'Play a run with a Rare+ hero', tiers: [[1, 70], [2, 110]], val: r => (r.rarity >= 1 && r.time >= 30 ? 1 : 0), needs: 'rare' },
    { id: 'combo',    m: 'max', text: n => `Reach a ${n} combo`,                     tiers: [[100, 90], [250, 140], [500, 200]], val: r => r.comboBest, needs: 'super' },
    { id: 'runs',     m: 'sum', text: n => `Play ${n} runs`,                         tiers: [[2, 60], [3, 80], [5, 120]], val: r => (r.time >= 20 ? 1 : 0) },
    { id: 'summon',   m: 'sum', text: n => n > 1 ? `Summon ${n} heroes` : 'Summon a hero', tiers: [[1, 60], [3, 90]], meta: true },
    { id: 'levelup',  m: 'sum', text: () => 'Level up any hero',                     tiers: [[1, 120]], meta: true, needs: 'shards' }
  ];
  const fmtN = n => Math.round(n).toLocaleString('en-US');
  function todayKey(d) { d = d || new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
  function tplOk(t) {
    if (t.needs === 'super') return !!(HK.run && typeof HK.run.useSuper === 'function');
    if (t.needs === 'rare') return S.unlocked.some(id => { const c = byId(id); return c && c.rarity !== 'common'; });
    if (t.needs === 'shards') return S.unlocked.some(id => heroLevel(id) < MAX_HERO_LEVEL && heroShards(id) >= levelShards(heroLevel(id)));
    return true;
  }
  /* the same three for everyone on a given local date (eligibility aside); stored so they never shift mid-day */
  function genMissions(date) {
    // shuffle every template with the date as the seed, then take the first three the player can do:
    // a template the player can't do yet only shifts the picks after it
    const r = rng(hash('missions|' + date));
    const order = MISSION_TPL.map(t => ({ t, k: r() })).sort((x, y) => x.k - y.k).map(x => x.t);
    const out = [];
    for (const t of order) {
      if (out.length >= 3) break;
      if (!tplOk(t)) continue;
      // at most one 'meta' (non-run) mission, so every day still needs you to play
      if (t.meta && out.some(x => tplOf(x).meta)) continue;
      // later slots lean harder: slot 0 easy, slot 1 easy/mid, slot 2 any
      const maxTier = Math.min(t.tiers.length - 1, out.length);
      const tier = Math.floor(rng(hash(date + '|' + t.id))() * (maxTier + 1));
      out.push({ t: t.id, tier, target: t.tiers[tier][0], reward: t.tiers[tier][1], prog: 0, claimed: false });
    }
    out.sort((a, b) => a.reward - b.reward);
    return { date, list: out, bonus: false };
  }
  function missions() {
    const s = st(), d = todayKey();
    if (!s.missions || s.missions.date !== d || !Array.isArray(s.missions.list) || !s.missions.list.length) { s.missions = genMissions(d); save(); }
    return s.missions;
  }
  const tplOf = m => MISSION_TPL.find(t => t.id === m.t) || MISSION_TPL[0];
  /* missionList(): display rows for today */
  function missionList() {
    const ms = missions();
    return ms.list.map((m, i) => {
      const t = tplOf(m), p = Math.min(m.target, m.prog);
      return { i, id: m.t, text: t.text(m.target), target: m.target, prog: t.fmtP ? t.fmtP(p) : Math.floor(p), frac: m.target ? Math.min(1, m.prog / m.target) : 0,
        reward: m.reward, done: m.prog >= m.target, claimed: !!m.claimed };
    });
  }
  const missionsClaimable = () => missionList().filter(m => m.done && !m.claimed).length + (bonusReady() ? 1 : 0);
  function bonusReady() { const ms = missions(); return !ms.bonus && ms.list.length > 0 && ms.list.every(m => m.claimed); }
  function claimMission(i) {
    const ms = missions(), m = ms.list[i];
    if (!m || m.claimed || m.prog < m.target) return 0;
    m.claimed = true; S.gold += m.reward; S.stats.goldEarned += m.reward; S.stats.missions = (S.stats.missions || 0) + 1;
    save(); return m.reward;
  }
  function claimMissionBonus() {
    if (!bonusReady()) return false;
    S.missions.bonus = true; S.tickets += 1; save(); return true;
  }
  function bumpMission(id, n) {
    if (!S) return;
    missions().list.forEach(m => { if (m.t === id && !m.claimed) m.prog = Math.min(m.target, m.prog + n); });
  }
  /* feed one run into today's missions; returns the rows that moved */
  function missionsFromRun(rv) {
    const ms = missions(), moved = [];
    ms.list.forEach((m, i) => {
      const t = tplOf(m); if (t.meta || m.claimed) return;
      const v = Math.max(0, +t.val(rv) || 0), before = m.prog;
      m.prog = Math.min(m.target, t.m === 'max' ? Math.max(m.prog, v) : m.prog + v);
      if (m.prog > before) {
        const f = x => (t.fmtP ? t.fmtP(x) : Math.floor(x));
        moved.push({ i, id: m.t, text: t.text(m.target), target: m.target, before: f(before), after: f(m.prog), fracBefore: before / m.target, frac: m.prog / m.target,
          done: m.prog >= m.target, newlyDone: m.prog >= m.target && before < m.target, reward: m.reward });
      }
    });
    return moved;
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
    const order = RARITIES.slice(i).concat(RARITIES.slice(0, i).reverse()).filter(k => k !== 'mythic' || m.reward === 'mythic'); // stage rewards never hand out a mythic
    for (const rar of order) { const pool = earnable().filter(c => c.rarity === rar && !S.unlocked.includes(c.id)); if (pool.length) return pool[Math.floor(r() * pool.length)]; }
    const any = earnable().filter(c => c.rarity === m.reward); return any[Math.floor(r() * any.length)] || earnable()[0];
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

  // ---------------------------------------------------------------- map challenges + landmarks
  /* Each stage has 6 challenges, checked once a run on that stage ends; each pays out once. Rewards are only { gold:n } or
     { tickets:n } (no hero recruits, no gear unlocks). Landmarks (HK.run.stagePois) are the stage's 5 fixed points of interest;
     the save remembers every landmark you have ever claimed (S.pois[stageId] = [ids]) so the stage sheet can list them. */
  const CH_STAGE = [
    { id: 'cul_de_sac',   bosses: ['b_minnowtaur', 'a_speedhog', 'b_fairy_godmum'] },
    { id: 'food_court',   bosses: ['a_subpar_zero', 'b_robocopier', 'a_gokoo'] },
    { id: 'haunted_mall', bosses: ['b_jawsome', 'a_vegetable_prince', 'b_xeno_queen'] },
    { id: 'space_dump',   bosses: ['a_king_browser', 'b_captain_smirk', 'a_seffy_roast'] },
    { id: 'volcano_spa',  bosses: ['b_prey_dator', 'a_incredible_bulk', 'b_yodel'] },
    { id: 'retro_arcade', bosses: ['b_medusa', 'b_spook_sweepers', 'b_doc_flux'] }
  ];
  const bossFast = (slot, sec) => rv => (rv.bossFights || []).some(b => b.slot === slot && b.killT >= 0 && b.killT - b.spawnT <= sec);
  const poisAtLeast = n => rv => rv.pois >= n;
  // [stage index]: [name, text, test, reward]  ({b0} {b1} {b2} = boss names, {relic} = the stage relic's name)
  const CH_DEF = [
    [['Nosy Neighbour', 'Claim 3 landmarks in one run.', poisAtLeast(3), { gold: 200 }],
     ['Gnome Is Where the Heart Is', 'Claim {relic}.', rv => rv.relic, { tickets: 1 }],
     ['Take the Bull by the Horns', 'Defeat {b0} within 40 seconds of it appearing.', bossFast(0, 40), { gold: 250 }],
     ['Mow Them Down', 'Defeat 5,000 enemies in one run.', rv => rv.kills >= 5000, { gold: 250 }],
     ['Happily Ever After', 'Clear the stage taking 250 damage or less.', rv => rv.won && rv.dmgTaken <= 250, { tickets: 2 }],
     ['Block Party', 'Claim all 5 landmarks in one run.', poisAtLeast(5), { tickets: 1, gold: 200 }]],
    [['Window Shopping', 'Claim 3 landmarks in one run.', poisAtLeast(3), { gold: 250 }],
     ['Carb Loading', 'Claim {relic}.', rv => rv.relic, { tickets: 1 }],
     ['Brain Freeze', 'Defeat {b0} within 45 seconds of it appearing.', bossFast(0, 45), { gold: 300 }],
     ['Combo Meal', 'Reach a 150 kill combo.', rv => rv.comboBest >= 150, { gold: 300 }],
     ['Inside Voice', 'Clear the stage without using your Super.', rv => rv.won && rv.supersUsed === 0, { tickets: 2 }],
     ['Grand Tour', 'Claim all 5 landmarks in one run.', poisAtLeast(5), { tickets: 1, gold: 250 }]],
    [['Mall Walker', 'Claim 3 landmarks in one run.', poisAtLeast(3), { gold: 300 }],
     ['Monocle Mystery', 'Claim {relic}.', rv => rv.relic, { tickets: 1 }],
     ['Bigger Boat', 'Defeat {b0} within 45 seconds of it appearing.', bossFast(0, 45), { gold: 350 }],
     ['Ghost Mode', 'Go 60 seconds without getting hit.', rv => rv.noHitBest >= 60, { gold: 350 }],
     ['Underdog', 'Clear the stage with a Common hero.', rv => rv.won && rv.rarity === 0, { tickets: 2 }],
     ['After Hours Tour', 'Claim all 5 landmarks in one run.', poisAtLeast(5), { tickets: 1, gold: 300 }]],
    [['Space Junkie', 'Claim 3 landmarks in one run.', poisAtLeast(3), { gold: 350 }],
     ['Rubber Duck Debugging', 'Claim {relic}.', rv => rv.relic, { tickets: 1 }],
     ['Shell Shocked', 'Defeat {b0} within 50 seconds of it appearing.', bossFast(0, 50), { gold: 400 }],
     ['Recycling Day', 'Defeat 7,000 enemies in one run.', rv => rv.kills >= 7000, { gold: 400 }],
     ['One-Winged Wonder', 'Clear the stage taking 400 damage or less.', rv => rv.won && rv.dmgTaken <= 400, { tickets: 2 }],
     ['Grand Salvage', 'Claim all 5 landmarks in one run.', poisAtLeast(5), { tickets: 2 }]],
    [['Spa Day', 'Claim 3 landmarks in one run.', poisAtLeast(3), { gold: 400 }],
     ['Idol Hands', 'Claim {relic}.', rv => rv.relic, { tickets: 1 }],
     ['Hide and Seek', 'Defeat {b0} within 55 seconds of it appearing.', bossFast(0, 55), { gold: 450 }],
     ['Treat Yourself', 'Open 3 chests in one run.', rv => rv.chests >= 3, { gold: 450 }],
     ['Patience, Young One', 'Clear the stage without using your Super.', rv => rv.won && rv.supersUsed === 0, { tickets: 2 }],
     ['Full Treatment', 'Claim all 5 landmarks in one run.', poisAtLeast(5), { tickets: 2 }]],
    [['Arcade Rat', 'Claim 3 landmarks in one run.', poisAtLeast(3), { gold: 450 }],
     ['Joystick Jockey', 'Claim {relic}.', rv => rv.relic, { tickets: 1 }],
     ['Stone Cold', 'Defeat {b0} within 60 seconds of it appearing.', bossFast(0, 60), { gold: 500 }],
     ['High Score', 'Reach level 40.', rv => rv.level >= 40, { gold: 500 }],
     ['Great Scott', 'Clear the stage taking 600 damage or less.', rv => rv.won && rv.dmgTaken <= 600, { tickets: 3 }],
     ['Completionist', 'Claim all 5 landmarks in one run.', poisAtLeast(5), { tickets: 3 }]]
  ];
  const stagePois = stageId => { try { return (HK.run && HK.run.stagePois) ? HK.run.stagePois(stageId) : []; } catch (e) { return []; } };
  const CHALLENGES = [];
  CH_DEF.forEach((list, si) => list.forEach(([name, text, test, reward], k) => {
    const cs = CH_STAGE[si], rw = Object.assign({}, reward);
    CHALLENGES.push({ id: cs.id + '.' + (k + 1), stage: cs.id, stageIndex: si, name, test, reward: rw,
      get text() {
        return text.replace(/\{b(\d)\}/g, (m, d) => { const c = byId(cs.bosses[+d]); return c ? c.name : 'the boss'; })
          .replace('{relic}', () => { const r = stagePois(cs.id).find(p => p.kind === 'relic'); return r ? r.name : 'the relic'; });
      } });
  }));
  const challengeDone = id => !!st().challenges[id];
  function rewardText(rw) {
    const bits = [];
    if (rw.tickets) bits.push(rw.tickets + ' summon ticket' + (rw.tickets > 1 ? 's' : ''));
    if (rw.gold) bits.push(rw.gold + ' gold');
    return bits.join(' + ');
  }
  function challengeList(stageIndex) {
    return CHALLENGES.filter(c => c.stageIndex === stageIndex).map(c => ({ id: c.id, name: c.name, text: c.text, reward: c.reward, rewardText: rewardText(c.reward), done: challengeDone(c.id) }));
  }
  const challengeCount = i => challengeList(i).filter(c => c.done).length;
  // landmarks ever claimed on a stage, and the stage's landmark list with found flags
  const poisFound = stageId => (st().pois[stageId] || []).slice();
  const landmarkList = stageId => { const f = st().pois[stageId] || []; return stagePois(stageId).map(p => Object.assign({}, p, { found: f.includes(p.id) })); };
  function checkChallenges(stageId, rv) {
    const got = [];
    CHALLENGES.forEach(c => {
      if (c.stage !== stageId || challengeDone(c.id)) return;
      let ok = false; try { ok = !!c.test(rv); } catch (e) { ok = false; }
      if (!ok) return;
      S.challenges[c.id] = 1;
      const rw = c.reward;
      if (rw.gold) S.gold += rw.gold;
      if (rw.tickets) S.tickets = Math.min(99, S.tickets + rw.tickets);
      got.push({ id: c.id, name: c.name, text: c.text, rewardText: rewardText(rw), reward: rw });
    });
    return got;
  }

  // ---------------------------------------------------------------- prize arcade (Prize Tokens: slots + scratch cards)
  /* Tokens are earned in runs (tokensForRun) and from a free daily spin. Every prize is rolled from a weighted table first,
     then the reels / card are dressed to match, so the odds shown in the Odds sheet are exactly the real odds. */
  const SLOT_COST = 1, SCRATCH_COST = 3, START_TOKENS = 3;
  const SLOT_SYMS = ['banana', 'pizza', 'coin', 'shard', 'ticket', 'crown'];
  const SLOT_TABLE = [ // w out of 1000
    { id: 'none', w: 562, label: 'No match' },
    { id: 'pair', w: 220, gold: 10, label: 'Any pair' },
    { id: 'banana', w: 90, gold: 40, label: '3 bananas' },
    { id: 'pizza', w: 60, gold: 80, label: '3 pizzas' },
    { id: 'coin', w: 36, gold: 200, label: '3 coins' },
    { id: 'shard', w: 16, shards: 10, label: '3 shards' },
    { id: 'ticket', w: 12, tickets: 1, label: '3 tickets' },
    { id: 'crown', w: 4, hero: true, label: '3 crowns: JACKPOT' }
  ];
  const SCRATCH_SYMS = ['g50', 'g120', 'g300', 'shard', 'ticket', 'crown'];
  const SCRATCH_TABLE = [
    { id: 'none', w: 330, label: 'No three alike' },
    { id: 'g50', w: 300, gold: 50, label: '3 × 50 gold' },
    { id: 'g120', w: 200, gold: 120, label: '3 × 120 gold' },
    { id: 'g300', w: 80, gold: 300, label: '3 × 300 gold' },
    { id: 'shard', w: 50, shards: 20, label: '3 shards' },
    { id: 'ticket', w: 32, tickets: 1, label: '3 tickets' },
    { id: 'crown', w: 8, hero: true, label: '3 crowns: JACKPOT' }
  ];
  const JACKPOT_ODDS = { rare: 55, epic: 33, legendary: 11, mythic: 1 };
  let arcadeN = 0;
  const arcadeRng = seed => rng(seed != null ? seed >>> 0 : (Date.now() ^ Math.imul(++arcadeN, 2654435761)) >>> 0);
  function rollTable(t, r) { let x = r() * t.reduce((a, o) => a + o.w, 0); for (const o of t) { x -= o.w; if (x < 0) return o; } return t[0]; }
  const tokens = () => st().tokens;
  function tokensForRun(time, minibossKills, won) { return (time >= 180 ? 1 : 0) + Math.min(2, minibossKills || 0) + (won ? 2 : 0); }
  const freeSpinReady = () => st().freeSpin !== todayKey();
  function jackpotHero(r) {
    const owned = new Set(S.unlocked);
    let rar = 'rare', x = r() * 100;
    for (const k of ['rare', 'epic', 'legendary', 'mythic']) { x -= JACKPOT_ODDS[k]; if (x < 0) { rar = k; break; } }
    // a mythic only comes from its own 1% roll, or once every other hero is owned
    const order = [rar].concat(['legendary', 'epic', 'rare', 'common', 'mythic'].filter(k => k !== rar));
    for (const k of order) { const pool = earnable().filter(c => c.rarity === k && !owned.has(c.id)); if (pool.length) return pool[Math.floor(r() * pool.length)]; }
    return null;
  }
  function payPrize(o, r) {
    const out = { id: o.id, label: o.label, gold: 0, shards: 0, tickets: 0, hero: null, win: o.id !== 'none' };
    if (o.gold) { out.gold = o.gold; S.gold += o.gold; }
    if (o.shards) { const h = S.hero; out.shards = o.shards; out.shardHero = h; S.shards[h] = (S.shards[h] || 0) + o.shards; }
    if (o.tickets) { out.tickets = o.tickets; S.tickets = Math.min(99, S.tickets + o.tickets); }
    if (o.hero) {
      const c = jackpotHero(r);
      if (c) out.hero = grant(c.id);
      else { out.gold = 1000; S.gold += 1000; } // every hero owned: cash jackpot instead
    }
    S.stats.arcadeWon = (S.stats.arcadeWon || 0) + out.gold;
    return out;
  }
  // one pull of the slot machine; opts.free uses today's free spin
  function spin(opts) {
    opts = opts || {}; const s = st();
    const free = !!opts.free;
    if (free) { if (!freeSpinReady()) return null; s.freeSpin = todayKey(); }
    else { if (s.tokens < SLOT_COST) return null; s.tokens -= SLOT_COST; }
    const r = arcadeRng(opts.seed), o = rollTable(SLOT_TABLE, r);
    const pickOther = ex => { const l = SLOT_SYMS.filter(x => !ex.includes(x)); return l[Math.floor(r() * l.length)]; };
    let reels;
    if (o.id === 'none') { const a = pickOther([]), b = pickOther([a]); reels = [a, b, pickOther([a, b])]; }
    else if (o.id === 'pair') { const a = pickOther(['crown']), b = pickOther([a]); reels = [a, a, b]; const k = Math.floor(r() * 3); [reels[k], reels[2]] = [reels[2], reels[k]]; }
    else reels = [o.id, o.id, o.id];
    const prize = payPrize(o, r);
    s.stats.spins = (s.stats.spins || 0) + 1;
    save();
    return { reels, prize, free, tokens: s.tokens };
  }
  // one scratch card: 9 cells; exactly one symbol shows 3 times on a winning card, none does on a losing one
  function scratch(opts) {
    opts = opts || {}; const s = st();
    if (s.tokens < SCRATCH_COST) return null;
    s.tokens -= SCRATCH_COST;
    const r = arcadeRng(opts.seed), o = rollTable(SCRATCH_TABLE, r);
    const cells = [];
    if (o.id !== 'none') cells.push(o.id, o.id, o.id);
    const count = {}; cells.forEach(c => { count[c] = (count[c] || 0) + 1; });
    while (cells.length < 9) {
      const l = SCRATCH_SYMS.filter(x => x !== o.id && (count[x] || 0) < 2);
      const c = l[Math.floor(r() * l.length)]; cells.push(c); count[c] = (count[c] || 0) + 1;
    }
    for (let i = cells.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [cells[i], cells[j]] = [cells[j], cells[i]]; }
    const prize = payPrize(o, r);
    s.stats.scratches = (s.stats.scratches || 0) + 1;
    save();
    return { cells, win: o.id === 'none' ? null : o.id, prize, tokens: s.tokens };
  }
  const oddsOf = t => { const tot = t.reduce((a, o) => a + o.w, 0); return t.map(o => ({ id: o.id, label: o.label, pct: o.w / tot * 100, gold: o.gold || 0, shards: o.shards || 0, tickets: o.tickets || 0, hero: !!o.hero })); };

  // ---------------------------------------------------------------- locker codes (Settings)
  /* Codes are stored as hashes, never plain text: a 64-bit hash of 'code|' + the code (capitals and digits only), so codes
     can't be read from or easily forged against this public file. Redeemed codes are remembered under their own storage key,
     which Reset account does not clear, so each code works once per device. maxHeroes: only works while you own at most that
     many heroes. Shop purchase codes (one batch per pack) are handed out by Zach after a Venmo payment. */
  const CODES_KEY = 'mashup.surv.codes';
  // the owner's test code: reusable, unlocks every hero (shop exclusives included); never recorded as used
  const CODES_ADMIN = { 'd6b1d130de187aaf': { allHeroes: true, reusable: true, label: 'All heroes unlocked' } };
  const CODES_LEGACY = { 1622145300: { gold: 9000, label: '9,000 gold' } }; // MERRYMAYHEM (32-bit hash, kept so its use stays recorded)
  const CODES = {"5eeb512356013d35":{"label":"5,000 gold","pack":"gold5k","gold":5000},"5e1ef1713b20eb30":{"label":"5,000 gold","pack":"gold5k","gold":5000},"53a2039dd5f9a527":{"label":"5,000 gold","pack":"gold5k","gold":5000},"9d2ed73cdf5f1422":{"label":"5,000 gold","pack":"gold5k","gold":5000},"8eb019720a869b76":{"label":"5,000 gold","pack":"gold5k","gold":5000},"a26ac2e27f19e553":{"label":"5,000 gold","pack":"gold5k","gold":5000},"f1921df9a352ac92":{"label":"5,000 gold","pack":"gold5k","gold":5000},"ac63f0baa1597685":{"label":"5,000 gold","pack":"gold5k","gold":5000},"a47efd2b62e7324b":{"label":"5,000 gold","pack":"gold5k","gold":5000},"c65c016044663a4e":{"label":"5,000 gold","pack":"gold5k","gold":5000},"632605b12e3ae334":{"label":"5,000 gold","pack":"gold5k","gold":5000},"80440ef4affbcba5":{"label":"5,000 gold","pack":"gold5k","gold":5000},"de2750f1c39d135e":{"label":"5,000 gold","pack":"gold5k","gold":5000},"bb45d1bf02d72274":{"label":"5,000 gold","pack":"gold5k","gold":5000},"f1cef31aedd22708":{"label":"5,000 gold","pack":"gold5k","gold":5000},"cb58b8acd1b89cbe":{"label":"5,000 gold","pack":"gold5k","gold":5000},"4aca8dd89ab85a3c":{"label":"5,000 gold","pack":"gold5k","gold":5000},"4b5374c1da86453c":{"label":"5,000 gold","pack":"gold5k","gold":5000},"9ad32e3e0b1a2e05":{"label":"5,000 gold","pack":"gold5k","gold":5000},"00d648a5f4d700d8":{"label":"5,000 gold","pack":"gold5k","gold":5000},"c7c047e8c0d53237":{"label":"20,000 gold","pack":"gold20k","gold":20000},"2ee853381378cb27":{"label":"20,000 gold","pack":"gold20k","gold":20000},"da7a5358ab6b9963":{"label":"20,000 gold","pack":"gold20k","gold":20000},"87b6faf34ffd3b33":{"label":"20,000 gold","pack":"gold20k","gold":20000},"1332daa14101be4c":{"label":"20,000 gold","pack":"gold20k","gold":20000},"18e28036d52c5e9d":{"label":"20,000 gold","pack":"gold20k","gold":20000},"323d8e3a710951ae":{"label":"20,000 gold","pack":"gold20k","gold":20000},"9b448d0a1875342f":{"label":"20,000 gold","pack":"gold20k","gold":20000},"42ac0748d5a7d94a":{"label":"20,000 gold","pack":"gold20k","gold":20000},"0d0b7c500c2fc52a":{"label":"20,000 gold","pack":"gold20k","gold":20000},"f9e8a24231e71f46":{"label":"20,000 gold","pack":"gold20k","gold":20000},"a3f4edc689911f53":{"label":"20,000 gold","pack":"gold20k","gold":20000},"edd7bf2ef9d562ff":{"label":"20,000 gold","pack":"gold20k","gold":20000},"fe75f5cea27ee54e":{"label":"20,000 gold","pack":"gold20k","gold":20000},"5bb6e87a48ec078a":{"label":"20,000 gold","pack":"gold20k","gold":20000},"3ab0bee009c7ad55":{"label":"20,000 gold","pack":"gold20k","gold":20000},"8f361c7a0aeb64c2":{"label":"20,000 gold","pack":"gold20k","gold":20000},"ec3130f1be8ddfbf":{"label":"20,000 gold","pack":"gold20k","gold":20000},"be924fbc2f3eec57":{"label":"20,000 gold","pack":"gold20k","gold":20000},"d48a3810a454fa52":{"label":"20,000 gold","pack":"gold20k","gold":20000},"58f9ce2286aa68c8":{"label":"Kanye Best (hero)","pack":"hero_ye","hero":"b_kanye_best"},"687c6d71f35c1578":{"label":"Kanye Best (hero)","pack":"hero_ye","hero":"b_kanye_best"},"b2d8db3dbeb6885b":{"label":"Kanye Best (hero)","pack":"hero_ye","hero":"b_kanye_best"},"b1b8d42f07af33ab":{"label":"Kanye Best (hero)","pack":"hero_ye","hero":"b_kanye_best"},"af389e672332c166":{"label":"Kanye Best (hero)","pack":"hero_ye","hero":"b_kanye_best"},"347c60c931c95079":{"label":"Kanye Best (hero)","pack":"hero_ye","hero":"b_kanye_best"},"1517e8f149bf20f6":{"label":"Kanye Best (hero)","pack":"hero_ye","hero":"b_kanye_best"},"0b4c9b4ca2b5c771":{"label":"Kanye Best (hero)","pack":"hero_ye","hero":"b_kanye_best"},"3cfa3d3695634630":{"label":"Kanye Best (hero)","pack":"hero_ye","hero":"b_kanye_best"},"b2a303d25c3821ab":{"label":"Kanye Best (hero)","pack":"hero_ye","hero":"b_kanye_best"},"90a534f39a0502b7":{"label":"Kanye Best (hero)","pack":"hero_ye","hero":"b_kanye_best"},"f1b89f045f96d0f7":{"label":"Kanye Best (hero)","pack":"hero_ye","hero":"b_kanye_best"},"6161ed8e089873de":{"label":"Kanye Best (hero)","pack":"hero_ye","hero":"b_kanye_best"},"bcdede9a9932e509":{"label":"Kanye Best (hero)","pack":"hero_ye","hero":"b_kanye_best"},"5619b2b6b19d8cb6":{"label":"Kanye Best (hero)","pack":"hero_ye","hero":"b_kanye_best"},"55c92430556180d8":{"label":"Kanye Best (hero)","pack":"hero_ye","hero":"b_kanye_best"},"db02b7c4bd4e6e6f":{"label":"Kanye Best (hero)","pack":"hero_ye","hero":"b_kanye_best"},"f27ad83c353425d1":{"label":"Kanye Best (hero)","pack":"hero_ye","hero":"b_kanye_best"},"3bfe1b5a83d79b7e":{"label":"Kanye Best (hero)","pack":"hero_ye","hero":"b_kanye_best"},"92c9867bd9d8d345":{"label":"Kanye Best (hero)","pack":"hero_ye","hero":"b_kanye_best"},"970b01c50e6349c4":{"label":"Dart Vapor (hero)","pack":"hero_vapor","hero":"b_dart_vapor"},"e57e58b75489cf0c":{"label":"Dart Vapor (hero)","pack":"hero_vapor","hero":"b_dart_vapor"},"a563f9e682203766":{"label":"Dart Vapor (hero)","pack":"hero_vapor","hero":"b_dart_vapor"},"4c7b82a26a9d60a0":{"label":"Dart Vapor (hero)","pack":"hero_vapor","hero":"b_dart_vapor"},"e4834c752b3ae0f5":{"label":"Dart Vapor (hero)","pack":"hero_vapor","hero":"b_dart_vapor"},"fb04ebd06b5d7b33":{"label":"Dart Vapor (hero)","pack":"hero_vapor","hero":"b_dart_vapor"},"dc01d5e302c9f5b4":{"label":"Dart Vapor (hero)","pack":"hero_vapor","hero":"b_dart_vapor"},"1b57d46b44d13cad":{"label":"Dart Vapor (hero)","pack":"hero_vapor","hero":"b_dart_vapor"},"6b628cd541933ef5":{"label":"Dart Vapor (hero)","pack":"hero_vapor","hero":"b_dart_vapor"},"d48e306d506a84cd":{"label":"Dart Vapor (hero)","pack":"hero_vapor","hero":"b_dart_vapor"},"e672c171b62cfa96":{"label":"Dart Vapor (hero)","pack":"hero_vapor","hero":"b_dart_vapor"},"7bba6577f3cf2e61":{"label":"Dart Vapor (hero)","pack":"hero_vapor","hero":"b_dart_vapor"},"b98514d2f357f6da":{"label":"Dart Vapor (hero)","pack":"hero_vapor","hero":"b_dart_vapor"},"2884a97840797bae":{"label":"Dart Vapor (hero)","pack":"hero_vapor","hero":"b_dart_vapor"},"bfa06d276bc0e962":{"label":"Dart Vapor (hero)","pack":"hero_vapor","hero":"b_dart_vapor"},"b6870137d8acb4b3":{"label":"Dart Vapor (hero)","pack":"hero_vapor","hero":"b_dart_vapor"},"5a14c90de45c2523":{"label":"Dart Vapor (hero)","pack":"hero_vapor","hero":"b_dart_vapor"},"c7cf1ef0a61fddcb":{"label":"Dart Vapor (hero)","pack":"hero_vapor","hero":"b_dart_vapor"},"c57ece8c3d5b72d1":{"label":"Dart Vapor (hero)","pack":"hero_vapor","hero":"b_dart_vapor"},"5e12ba7cf451b2fe":{"label":"Dart Vapor (hero)","pack":"hero_vapor","hero":"b_dart_vapor"},"f5344a26830a89cc":{"label":"10 Prize Tokens","pack":"tok10","tokens":10},"b4ffd8ed388498b2":{"label":"10 Prize Tokens","pack":"tok10","tokens":10},"37186080b2b4c8f8":{"label":"10 Prize Tokens","pack":"tok10","tokens":10},"6d703ce09c13c62b":{"label":"10 Prize Tokens","pack":"tok10","tokens":10},"b7fbffdc0723838f":{"label":"10 Prize Tokens","pack":"tok10","tokens":10},"f525d14188e89ed7":{"label":"10 Prize Tokens","pack":"tok10","tokens":10},"fcba3aeb27e77129":{"label":"10 Prize Tokens","pack":"tok10","tokens":10},"a928f68446ff2157":{"label":"10 Prize Tokens","pack":"tok10","tokens":10},"d666b8bbc14bcd04":{"label":"10 Prize Tokens","pack":"tok10","tokens":10},"0d9a27904efd010d":{"label":"10 Prize Tokens","pack":"tok10","tokens":10},"130865151c13c8e0":{"label":"10 Prize Tokens","pack":"tok10","tokens":10},"61ae153857411670":{"label":"10 Prize Tokens","pack":"tok10","tokens":10},"918d333241ce4e4c":{"label":"10 Prize Tokens","pack":"tok10","tokens":10},"479a74b9a2908638":{"label":"10 Prize Tokens","pack":"tok10","tokens":10},"21d93ac2ebdf1179":{"label":"10 Prize Tokens","pack":"tok10","tokens":10},"9bdf45353328bdce":{"label":"10 Prize Tokens","pack":"tok10","tokens":10},"51d137004161f8ee":{"label":"10 Prize Tokens","pack":"tok10","tokens":10},"5ad19456baaf741b":{"label":"10 Prize Tokens","pack":"tok10","tokens":10},"9d61d2dd7ac2e0f0":{"label":"10 Prize Tokens","pack":"tok10","tokens":10},"f7dfd0bc7c23b816":{"label":"10 Prize Tokens","pack":"tok10","tokens":10},"ffc40eef2d8b890f":{"label":"60 Prize Tokens","pack":"tok60","tokens":60},"6552f75e125f1294":{"label":"60 Prize Tokens","pack":"tok60","tokens":60},"7042c816fe488ca7":{"label":"60 Prize Tokens","pack":"tok60","tokens":60},"83876701e91eeda2":{"label":"60 Prize Tokens","pack":"tok60","tokens":60},"001215e07437103b":{"label":"60 Prize Tokens","pack":"tok60","tokens":60},"2c82a6221999f917":{"label":"60 Prize Tokens","pack":"tok60","tokens":60},"748a7b9c31b60d40":{"label":"60 Prize Tokens","pack":"tok60","tokens":60},"53b872406c7eb585":{"label":"60 Prize Tokens","pack":"tok60","tokens":60},"16babbce060fc9e2":{"label":"60 Prize Tokens","pack":"tok60","tokens":60},"f463df10e69f941b":{"label":"60 Prize Tokens","pack":"tok60","tokens":60},"05275fbd03ea3188":{"label":"60 Prize Tokens","pack":"tok60","tokens":60},"63d69f7e61acb444":{"label":"60 Prize Tokens","pack":"tok60","tokens":60},"122aff7c95a55ae1":{"label":"60 Prize Tokens","pack":"tok60","tokens":60},"5195916e31855691":{"label":"60 Prize Tokens","pack":"tok60","tokens":60},"0bd295882561b126":{"label":"60 Prize Tokens","pack":"tok60","tokens":60},"355130898735d80c":{"label":"60 Prize Tokens","pack":"tok60","tokens":60},"13ef7120f3d0f3a7":{"label":"60 Prize Tokens","pack":"tok60","tokens":60},"e5f265b774876789":{"label":"60 Prize Tokens","pack":"tok60","tokens":60},"702ef6ac7bd4dc4d":{"label":"60 Prize Tokens","pack":"tok60","tokens":60},"2e62bc245302190c":{"label":"60 Prize Tokens","pack":"tok60","tokens":60},"d82e4ec7f8b52a44":{"label":"20,000 gold","gold":20000,"maxHeroes":6}};
  function hash64(str) {
    let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
    for (let i = 0; i < str.length; i++) { const ch = str.charCodeAt(i); h1 = Math.imul(h1 ^ ch, 2654435761); h2 = Math.imul(h2 ^ ch, 1597334677); }
    h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507); h1 ^= Math.imul(h2 ^ (h2 >>> 13), 3266489909);
    h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507); h2 ^= Math.imul(h1 ^ (h1 >>> 13), 3266489909);
    return (h2 >>> 0).toString(16).padStart(8, '0') + (h1 >>> 0).toString(16).padStart(8, '0');
  }
  const normCode = c => String(c || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  function usedCodes() { try { const j = JSON.parse((root.localStorage && root.localStorage.getItem(CODES_KEY)) || '[]'); return Array.isArray(j) ? j : []; } catch (e) { return []; } }
  function redeemCode(input) {
    const c = normCode(input);
    if (!c) return { ok: false, reason: 'empty' };
    const h32 = hash('code|' + c), h = hash64('code|' + c);
    const key = CODES[h] ? h : CODES_LEGACY[h32] ? h32 : null, def = key == null ? null : (CODES[h] || CODES_LEGACY[h32]);
    const adm = CODES_ADMIN[h];
    if (adm) {
      const s = st(), before = s.unlocked.length;
      heroes().forEach(c => { if (!s.unlocked.includes(c.id)) s.unlocked.push(c.id); });
      save();
      return { ok: true, gold: 0, tokens: 0, label: adm.label, admin: true, heroesAdded: s.unlocked.length - before, total: s.gold };
    }
    if (!def) return { ok: false, reason: 'invalid' };
    const used = usedCodes();
    if (used.includes(key)) return { ok: false, reason: 'used' };
    const s = st();
    if (def.maxHeroes != null && s.unlocked.length > def.maxHeroes) return { ok: false, reason: 'toomany', max: def.maxHeroes };
    if (def.hero && !byId(def.hero)) return { ok: false, reason: 'invalid' };
    used.push(key);
    try { if (root.localStorage) root.localStorage.setItem(CODES_KEY, JSON.stringify(used)); } catch (e) { return { ok: false, reason: 'storage' }; }
    if (def.gold) s.gold += def.gold;
    if (def.tokens) s.tokens = Math.min(999, s.tokens + def.tokens);
    let hero = null, heroGold = 0;
    if (def.hero) {
      hero = byId(def.hero);
      if (s.unlocked.includes(def.hero)) { heroGold = 20000; s.gold += heroGold; } // already owned (e.g. bought twice): refund as gold
      else { s.unlocked.push(def.hero); s.owned = s.owned || {}; s.owned[def.hero] = 1; }
    }
    save();
    return { ok: true, gold: (def.gold || 0) + heroGold, tokens: def.tokens || 0, hero, label: def.label, total: s.gold };
  }

  // ---------------------------------------------------------------- shop (real money, paid by Venmo; delivered as a locker code)
  /* No payment code runs in the game. Buy opens a Venmo payment to Zach with the pack in the note; Zach then sends the buyer a
     code for that pack, redeemed in Settings > Locker codes. Set VENMO_USER to the Venmo username (without @) to open the shop. */
  const VENMO_USER = 'Zach-Ardagna';
  const SHOP = [
    { id: 'gold5k', kind: 'gold', amount: 5000, price: '$5.99', usd: 5.99, label: '5,000 gold', bonus: '' },
    { id: 'gold20k', kind: 'gold', amount: 20000, price: '$18.99', usd: 18.99, label: '20,000 gold', bonus: '', best: true },
    { id: 'hero_ye', kind: 'hero', heroId: 'b_kanye_best', amount: 1, price: '$9.99', usd: 9.99, label: 'Kanye Best', bonus: 'Shop exclusive · Mythic', featured: true },
    { id: 'hero_vapor', kind: 'hero', heroId: 'b_dart_vapor', amount: 1, price: '$9.99', usd: 9.99, label: 'Dart Vapor', bonus: 'Shop exclusive · Mythic', featured: true },
    { id: 'tok10', kind: 'tokens', amount: 10, price: '$0.99', usd: 0.99, label: '10 Prize Tokens', bonus: '' },
    { id: 'tok60', kind: 'tokens', amount: 60, price: '$4.99', usd: 4.99, label: '60 Prize Tokens', bonus: '+20% bonus', best: true }
  ];
  const SHOP_READY = !!VENMO_USER;
  function shopLink(id) {
    const p = SHOP.find(x => x.id === id);
    if (!p || !SHOP_READY) return '';
    const note = 'Mashup Mayhem: ' + p.label + ' (' + p.id + ')';
    return 'https://venmo.com/?txn=pay&audience=private&recipients=' + encodeURIComponent(VENMO_USER) + '&amount=' + p.usd.toFixed(2) + '&note=' + encodeURIComponent(note);
  }

  // ---------------------------------------------------------------- bets (coin wager on the next run)
  /* Pay the bet up front. Win: your run lasts at least `sec` (dying after the mark still wins) -> get amount x mult back.
     Lose (dying or quitting before the mark): the coins are gone AND your highest unlocked hero is relocked (highest rarity,
     then highest level, then name; never your last hero). Levels and shards of a relocked hero are kept for when you get it back. */
  const BET_AMOUNTS = [100, 250, 500, 1000, 2500, 5000, 10000];
  const BET_TARGETS = [{ sec: 240, label: '4:00', mult: 2 }, { sec: 480, label: '8:00', mult: 3 }];
  function atRiskHero() {
    const s = st(); if (s.unlocked.length < 2) return null;
    const list = s.unlocked.map(byId).filter(c => c && !c.shopOnly); // a hero bought in the Shop is never put at risk
    if (!list.length) return null; // (2+ heroes owned, so relocking one never leaves you with none)
    list.sort((a, b) => (RARITIES.indexOf(b.rarity) - RARITIES.indexOf(a.rarity)) || (heroLevel(b.id) - heroLevel(a.id)) || a.name.localeCompare(b.name));
    return list[0] || null;
  }
  function betInfo() {
    const s = st(), hero = atRiskHero(), amounts = BET_AMOUNTS.filter(a => a <= s.gold);
    let reason = '';
    if (s.bet) reason = 'You already have a bet on your next run.';
    else if (!hero) reason = 'You need at least 2 heroes to bet (one of them is on the line).';
    else if (!amounts.length) reason = 'You need at least ' + BET_AMOUNTS[0] + ' gold to bet.';
    return { canBet: !reason, reason, atRisk: hero, amounts, allAmounts: BET_AMOUNTS.slice(), targets: BET_TARGETS.map(t => Object.assign({}, t)), gold: s.gold };
  }
  function placeBet(amount, sec) {
    const s = st(), info = betInfo(), t = BET_TARGETS.find(x => x.sec === sec);
    amount = Math.floor(+amount || 0);
    if (!info.canBet || !t || !BET_AMOUNTS.includes(amount) || amount > s.gold) return false;
    s.gold -= amount; s.bet = { amount, sec: t.sec, mult: t.mult, atRisk: info.atRisk.id };
    save(); return true;
  }
  function clearBet() { const s = st(); if (!s.bet) return false; s.gold += s.bet.amount; s.bet = null; save(); return true; }
  function currentBet() { const b = st().bet; return b ? { amount: b.amount, sec: b.sec, mult: b.mult, label: (BET_TARGETS.find(t => t.sec === b.sec) || {}).label, atRisk: byId(b.atRisk) || null } : null; }
  function settleBet(time) {
    const s = st(), b = s.bet; if (!b) return null;
    s.bet = null;
    const won = time >= b.sec, out = { amount: b.amount, sec: b.sec, mult: b.mult, won, payout: 0, lostHero: null };
    if (won) { out.payout = b.amount * b.mult; s.gold += out.payout; s.stats.goldEarned += out.payout - b.amount; s.stats.betsWon = (s.stats.betsWon || 0) + 1; }
    else {
      s.stats.betsLost = (s.stats.betsLost || 0) + 1;
      // the hero shown when the bet was placed; if it is gone by now, the current highest one (never the last hero)
      const keep = byId(b.atRisk), h = s.unlocked.length < 2 ? null : (s.unlocked.includes(b.atRisk) && keep && !keep.shopOnly && keep) || atRiskHero();
      if (h) {
        s.unlocked = s.unlocked.filter(id => id !== h.id);
        if (s.hero === h.id) s.hero = s.unlocked[0];
        out.lostHero = h;
      }
    }
    return out;
  }

  // ---------------------------------------------------------------- state
  let S = null;
  function fresh() {
    const sts = starters();
    return { v: 1, gold: 150, gems: 0, unlocked: sts.slice(), hero: sts[0] || (heroes()[0] || {}).id, stage: 0, sel: 0, best: {}, cleared: [],
      upgrades: { might: 0, maxhp: 0, speed: 0, magnet: 0, luck: 0, growth: 0, revive: 0 }, milestones: {}, seen: {},
      // v2 fields (added to old saves with these defaults; the save key and v stay the same so nothing is wiped)
      levels: {}, shards: {}, tickets: 0, missions: null, challenges: {}, tokens: START_TOKENS, freeSpin: '', pois: {}, bet: null,
      stats: { runs: 0, wins: 0, kills: 0, bestLevel: 0, timePlayed: 0, summons: 0, goldEarned: 0, goldSpent: 0,
        bestCombo: 0, supersUsed: 0, piggies: 0, minibossKills: 0, evolutions: 0, missions: 0, heroLevelUps: 0 } };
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
    // v2: hero levels / shards / tickets / missions
    const obj = o => (o && typeof o === 'object' && !Array.isArray(o) ? o : {});
    s.levels = {}; Object.keys(obj(j.levels)).forEach(id => { const l = Math.floor(+j.levels[id] || 1); if (byId(id) && l > 1) s.levels[id] = clamp(l, 1, MAX_HERO_LEVEL); });
    s.shards = {}; Object.keys(obj(j.shards)).forEach(id => { const n = Math.floor(+j.shards[id] || 0); if (byId(id) && n > 0) s.shards[id] = n; });
    s.tickets = clamp(Math.floor(+j.tickets || 0), 0, 99);
    s.tokens = j.tokens == null ? START_TOKENS : clamp(Math.floor(+j.tokens || 0), 0, 999);
    s.freeSpin = typeof j.freeSpin === 'string' ? j.freeSpin : '';
    const bj = j.bet; s.bet = bj && typeof bj === 'object' && BET_AMOUNTS.includes(+bj.amount) && BET_TARGETS.some(t => t.sec === +bj.sec) ? { amount: +bj.amount, sec: +bj.sec, mult: BET_TARGETS.find(t => t.sec === +bj.sec).mult, atRisk: String(bj.atRisk || '') } : null;
    s.challenges = {}; Object.keys(obj(j.challenges)).forEach(id => { if (CHALLENGES.some(c => c.id === id)) s.challenges[id] = 1; });
    s.pois = {}; Object.keys(obj(j.pois)).forEach(sid => { if (STAGES.some(x => x.id === sid) && Array.isArray(j.pois[sid])) s.pois[sid] = j.pois[sid].filter(id => typeof id === 'string' && id.indexOf(sid + '.') === 0).slice(0, 10); });
    const ms = j.missions;
    s.missions = ms && typeof ms === 'object' && typeof ms.date === 'string' && Array.isArray(ms.list)
      ? { date: ms.date, bonus: !!ms.bonus, list: ms.list.filter(m => m && MISSION_TPL.some(t => t.id === m.t)).slice(0, 3).map(m => ({
          t: m.t, tier: Math.floor(+m.tier || 0), target: Math.max(1, +m.target || 1), reward: clamp(Math.floor(+m.reward || 60), 0, 500), prog: Math.max(0, +m.prog || 0), claimed: !!m.claimed })) }
      : null;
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
      difficulty: sg.mult, meta: metaLevels(), metaValues: metaValues(), heroLevel: heroLevel(hero().id) };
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
    const timeBonus = Math.floor(time / 60) * Math.round(10 * sg.mult);
    const killBonus = Math.floor(kills / 100);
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
    // v2 result fields (0 when the engine does not report them)
    const n0 = v => Math.max(0, Math.floor(+v || 0));
    const comboBest = n0(r.comboBest), supersUsed = n0(r.supersUsed), piggies = n0(r.piggies), minibossKills = n0(r.minibossKills);
    const evolutions = r.evolutions != null ? n0(r.evolutions) : (Array.isArray(r.weapons) ? r.weapons.filter(w => w && w.evo).length : 0);
    const prevCombo = s.stats.bestCombo || 0;
    s.stats.bestCombo = Math.max(prevCombo, comboBest); s.stats.supersUsed += supersUsed; s.stats.piggies += piggies;
    s.stats.minibossKills += minibossKills; s.stats.evolutions += evolutions;
    const heroIdRun = opts.heroId || r.heroId || s.hero, hc = byId(heroIdRun);
    const missionsMoved = missionsFromRun({ time, kills, level, won, runGold, comboBest, supersUsed, piggies, minibossKills, evolutions,
      rarity: hc ? RARITIES.indexOf(hc.rarity) : 0 });
    const arr = v => (Array.isArray(v) ? v : []);
    const challengesGot = quit ? [] : checkChallenges(sg.id, { time, kills, level, won, comboBest, supersUsed, piggies, minibossKills, evolutions,
      rarity: hc ? RARITIES.indexOf(hc.rarity) : 0, dmgTaken: +r.dmgTaken >= 0 ? +r.dmgTaken : 1e9, healed: n0(r.healed), noHitBest: +r.noHitBest || 0,
      chests: n0(r.chests), bossFights: arr(r.bossFights), pois: n0(r.pois), poiIds: arr(r.poiIds), relic: !!r.relic });
    // remember landmarks found (any run, even a quit one)
    const newPois = [];
    arr(r.poiIds).forEach(id => { if (typeof id !== 'string' || id.indexOf(sg.id + '.') !== 0) return; const L = s.pois[sg.id] || (s.pois[sg.id] = []); if (!L.includes(id)) { L.push(id); newPois.push(id); } });
    const shardsGot = heroesGot.reduce((a, h) => a + (h.shards || 0), 0);
    const tokensGot = quit && time < 180 ? 0 : tokensForRun(time, minibossKills, won);
    const bet = settleBet(time);
    s.tokens = Math.min(999, s.tokens + tokensGot);
    save();
    lastOpts = null;
    return { won, quit, time, kills, level, heroId: heroIdRun, stage: sg, stageIndex: sg.index,
      comboBest, newBestCombo: comboBest > prevCombo && comboBest >= 10, supersUsed, piggies, minibossKills, evolutions,
      heroLevel: opts.heroLevel || heroLevel(heroIdRun), missions: missionsMoved, missionsClaimable: missionsClaimable(), shards: shardsGot,
      canLevel: canLevelUp(heroIdRun), challenges: challengesGot, tokens: tokensGot, pois: n0(r.pois), newPois, bet,
      gold: { run: runGold, time: timeBonus, kills: killBonus, clear: clearBonus, total }, totalGold: s.gold,
      best: Math.max(prevBest, Math.floor(time)), prevBest, newBest: newBest && time > 0, firstClear, unlockedStage, heroes: heroesGot,
      weapons: Array.isArray(r.weapons) ? r.weapons.slice() : [], passives: Array.isArray(r.passives) ? r.passives.slice() : [], result: r, opts };
  }

  const api = {
    KEY, state: null, load, save, reset, byId, starters,
    STAGES, UPGRADES, MILESTONES, milestoneHero, ODDS, DUP_GOLD, DUP_GOLD_V1, DUP_SHARDS, SUMMON_COST, SUMMON10_COST, RARITIES,
    MAX_HERO_LEVEL, LEVEL_SHARDS, LEVEL_STEP, heroLevel, heroShards, levelShards, levelGold, levelBonus, levelUpCost, canLevelUp, levelUpHero, anyCanLevel,
    SUPER_TYPES: SUPER_BASE, heroSuper,
    MISSION_TPL, todayKey, missions, missionList, missionsClaimable, missionBonusReady: bonusReady, claimMission, claimMissionBonus,
    isUnlocked, selectHero, hero, stageUnlocked, selectStage, stage, bestTime, isCleared, fmtTime, milestoneDone,
    upgradeCost, upgradeValue, fmtUpgrade, buyUpgrade, refundUpgrades,
    summon, runOpts, recordRun, metaLevels, metaValues,
    CHALLENGES, challengeList, challengeCount, challengeDone, poisFound, landmarkList,
    SLOT_COST, SCRATCH_COST, SLOT_SYMS, SCRATCH_SYMS, JACKPOT_ODDS, tokens, tokensForRun, freeSpinReady, spin, scratch,
    slotOdds: () => oddsOf(SLOT_TABLE), scratchOdds: () => oddsOf(SCRATCH_TABLE), redeemCode,
    _test: { addCode: (code, def) => { CODES[hash64('code|' + normCode(code))] = def; } }, earnable,
    SHOP, SHOP_READY, shopLink, BET_AMOUNTS, BET_TARGETS, betInfo, placeBet, clearBet, currentBet, atRiskHero
  };
  HK.meta = api;
  if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
