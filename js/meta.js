/* Mashup Mayhem: progression, save, stages, chests. No DOM. */
(function (root) {
  'use strict';
  const HK = (root.HK = root.HK || {});
  const KEY = 'mashup.v1';
  const CH = () => HK.cards;

  // ---------- small deterministic helpers ----------
  function hash(str) { let h = 2166136261; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  function rng(seed) { let s = seed >>> 0 || 1; return () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const chars = () => (CH() && CH().CHARACTERS) || [];
  const spells = () => (CH() && CH().SPELLS) || [];
  const all = () => chars().concat(spells());
  const byId = id => all().find(c => c.id === id);

  // ---------- starter deck: 8 cheap, varied commons + 1 spell ----------
  function starter() {
    const cs = chars().filter(c => c.rarity === 'common').slice().sort((a, b) => a.cost - b.cost || a.id.localeCompare(b.id));
    const want = ['tank', 'melee', 'ranged', 'swarm', 'support', 'melee', 'ranged', 'assassin', 'siege'];
    const out = [];
    want.forEach(role => { const c = cs.find(x => x.role === role && x.cost <= 4 && !out.includes(x.id)); if (c && out.length < 7) out.push(c.id); });
    cs.forEach(c => { if (out.length < 7 && !out.includes(c.id) && c.cost <= 4) out.push(c.id); });
    const sp = spells().filter(s => s.rarity === 'common').sort((a, b) => a.cost - b.cost)[0] || spells()[0];
    if (sp) out.push(sp.id);
    cs.forEach(c => { if (out.length < 8 && !out.includes(c.id)) out.push(c.id); });
    return out.slice(0, 8);
  }

  // ---------- stages: 60, a boss every 10 ----------
  const GANG = ['Posse', 'Crew', 'Syndicate', 'Fan Club', 'Book Club', 'Bowling League', 'Support Group', 'Homeowners Association', 'Group Chat', 'Tribute Band'];
  const ARENAS = ['cul_de_sac', 'food_court', 'haunted_mall', 'space_dump', 'volcano_spa', 'retro_arcade'];
  const TAUNTS = ['We brought snacks. None for you.', 'Our lawyer says this is fine.', 'We practised in a mirror.', 'Prepare to be mildly inconvenienced.',
    'This is our final form. Probably.', 'We read the manual. Twice.', 'Nothing personal. Okay, a bit personal.', 'Your deck smells of participation trophies.',
    'We were promised there would be cake.', 'Somebody call our agent.', 'We came here to fight and eat nachos. We are out of nachos.', 'You are the side quest.'];
  let STAGES = null;
  function buildStages() {
    const cs = chars(); if (!cs.length) return [];
    const fr = {}; cs.forEach(c => { (fr[c.franchise] = fr[c.franchise] || []).push(c); });
    const frs = Object.keys(fr).sort();
    const r = rng(1234567);
    const out = [];
    for (let n = 1; n <= 60; n++) {
      const boss = n % 10 === 0;
      const f = frs[Math.floor(r() * frs.length)];
      const lvl = Math.min(10, 1 + Math.floor((n - 1) / 6));
      const ai = Math.min(10, 1 + Math.floor((n - 1) / 6) + (boss ? 1 : 0));
      // deck: themed core from the franchise, filled with sensible picks; bosses lean on legendaries
      const pool = cs.filter(c => n >= 8 || c.rarity === 'common' || c.rarity === 'rare');
      const deck = [];
      const add = c => { if (c && deck.length < 8 && !deck.includes(c.id)) deck.push(c.id); };
      (fr[f] || []).filter(c => pool.includes(c)).sort(() => r() - 0.5).slice(0, 4).forEach(add);
      if (boss) cs.filter(c => c.rarity === 'legendary').sort(() => r() - 0.5).slice(0, 1 + Math.floor(n / 20)).forEach(add);
      const roles = ['tank', 'ranged', 'swarm', 'support', 'melee', 'siege', 'assassin', 'melee'];
      roles.forEach(role => add(pool.filter(c => c.role === role && !deck.includes(c.id))[Math.floor(r() * 6)]));
      if (spells().length && deck.length >= 8) deck[7] = spells()[Math.floor(r() * spells().length)].id;
      while (deck.length < 8) add(pool[Math.floor(r() * pool.length)]);
      const lead = byId(deck[0]);
      const name = boss ? 'BOSS: ' + (cs.filter(c => c.rarity === 'legendary')[(n / 10 - 1) % Math.max(1, cs.filter(c => c.rarity === 'legendary').length)] || lead).name
                        : 'The ' + (f || 'Mystery') + ' ' + GANG[n % GANG.length];
      out.push({ n, name, foeName: name, boss, arena: ARENAS[Math.floor((n - 1) / 10) % ARENAS.length], ai, level: lvl,
        deck: deck.map(id => ({ id, level: lvl })), taunt: TAUNTS[n % TAUNTS.length],
        reward: { chest: boss ? (n % 20 === 0 ? 'legendary' : 'magic') : n < 8 ? 'wood' : n < 25 ? 'silver' : 'gold', gold: 15 + n * 4 } });
    }
    return out;
  }
  function stages() { if (!STAGES || !STAGES.length) STAGES = buildStages(); return STAGES; }

  // ---------- state ----------
  let S = null;
  function fresh() {
    const st = { v: 1, gold: 100, gems: 0, trophies: 0, stage: 0, coll: {}, deck: [], chests: [{ type: 'wood' }], stats: { wins: 0, losses: 0, played: 0, best: 0 }, seen: {} };
    const d = starter();
    d.forEach(id => { st.coll[id] = { level: 1, count: 0 }; });
    st.deck = d.slice();
    return st;
  }
  function load() {
    try { const j = JSON.parse(localStorage.getItem(KEY) || 'null'); S = j && j.v === 1 ? j : fresh(); } catch (e) { S = fresh(); }
    // repair: deck must be 8 owned cards
    S.deck = S.deck.filter(id => S.coll[id] && byId(id));
    if (S.deck.length < 8) Object.keys(S.coll).forEach(id => { if (S.deck.length < 8 && !S.deck.includes(id) && byId(id)) S.deck.push(id); });
    api.state = S; return S;
  }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* private mode */ } }
  function reset() { S = fresh(); api.state = S; save(); return S; }

  // ---------- cards ----------
  const owned = id => !!S.coll[id];
  const cardLevel = id => (S.coll[id] ? S.coll[id].level : 0);
  function canUpgrade(id) {
    const c = S.coll[id]; if (!c) return { ok: false };
    if (c.level >= CH().MAX_LEVEL) return { ok: false, max: true, copies: 0, gold: 0 };
    const copies = CH().copiesNeeded(c.level), gold = CH().upgradeGold(c.level);
    return { ok: c.count >= copies && S.gold >= gold, copies, gold, have: c.count, enoughCopies: c.count >= copies };
  }
  function upgrade(id) {
    const u = canUpgrade(id); if (!u.ok) return false;
    const c = S.coll[id]; c.count -= u.copies; S.gold -= u.gold; c.level++; save(); return true;
  }
  function setDeck(ids) {
    if (!Array.isArray(ids) || ids.length !== 8 || new Set(ids).size !== 8 || !ids.every(owned)) return false;
    S.deck = ids.slice(); save(); return true;
  }
  const deckCards = () => S.deck.map(id => ({ id, level: cardLevel(id) }));

  // ---------- chests ----------
  const CHESTS = {
    wood:      { name: 'Cardboard Box',     drops: 3,  gold: [15, 30],   weights: { common: 80, rare: 18, epic: 2, legendary: 0 } },
    silver:    { name: 'Lunchbox',          drops: 5,  gold: [30, 60],   weights: { common: 70, rare: 24, epic: 5, legendary: 1 } },
    gold:      { name: 'Treasure Cooler',   drops: 8,  gold: [60, 120],  weights: { common: 60, rare: 28, epic: 10, legendary: 2 } },
    magic:     { name: 'Suspicious Crate',  drops: 12, gold: [120, 220], weights: { common: 45, rare: 33, epic: 18, legendary: 4 }, guarantee: 'epic' },
    legendary: { name: 'Golden Fridge',     drops: 10, gold: [200, 400], weights: { common: 40, rare: 30, epic: 20, legendary: 10 }, guarantee: 'legendary' }
  };
  const COPIES = { common: [3, 8], rare: [1, 3], epic: [1, 1], legendary: [1, 1] };
  function openChest(type, seed) {
    const ch = CHESTS[type] || CHESTS.wood;
    const r = rng(seed == null ? (Date.now() ^ hash(type)) : seed);
    const res = { type, name: ch.name, gold: Math.round(ch.gold[0] + r() * (ch.gold[1] - ch.gold[0])), cards: [] };
    const pickR = () => { const w = ch.weights, tot = w.common + w.rare + w.epic + w.legendary; let x = r() * tot; for (const k of ['common', 'rare', 'epic', 'legendary']) { if ((x -= w[k]) < 0) return k; } return 'common'; };
    const pool = all();
    const ownedCount = Object.keys(S.coll).length;
    for (let i = 0; i < ch.drops; i++) {
      let rar = i === ch.drops - 1 && ch.guarantee ? ch.guarantee : pickR();
      let cand = pool.filter(c => c.rarity === rar);
      if (!cand.length) cand = pool;
      // early game: favour new cards so the collection grows fast
      const fresh = cand.filter(c => !owned(c.id));
      if (fresh.length && (ownedCount < 40 ? r() < 0.75 : r() < 0.35)) cand = fresh;
      const c = cand[Math.floor(r() * cand.length)];
      const [a, b] = COPIES[c.rarity] || [1, 1];
      const n = a + Math.floor(r() * (b - a + 1));
      const existing = res.cards.find(x => x.id === c.id);
      if (existing) { existing.count += n; continue; }
      res.cards.push({ id: c.id, count: n, isNew: !owned(c.id), rarity: c.rarity });
    }
    // apply
    S.gold += res.gold;
    res.cards.forEach(x => {
      if (!S.coll[x.id]) S.coll[x.id] = { level: 1, count: x.count - 1 };
      else S.coll[x.id].count += x.count;
    });
    save();
    return res;
  }
  function takeChest(i) { const c = S.chests.splice(i, 1)[0]; save(); return c ? openChest(c.type) : null; }

  // ---------- battles ----------
  function battleOpts(i) {
    const st = stages()[i]; if (!st) return null;
    return { seed: (hash('stage' + i) ^ (S.stats.played * 2654435761)) | 0, arena: st.arena, duration: 180,
      me: { deck: deckCards(), baseLevel: 1 }, foe: { deck: st.deck.map(d => ({ id: d.id, level: d.level })), baseLevel: 1, ai: st.ai, name: st.name } };
  }
  function recordResult(i, result) {
    const st = stages()[i], out = { won: !!result.won, trophies: 0, gold: 0, chest: null, unlocked: false, stage: i };
    S.stats.played++;
    if (result.won) {
      S.stats.wins++;
      const first = i >= S.stage;
      out.trophies = 30 + (st && st.boss ? 20 : 0);
      out.gold = st ? (first ? st.reward.gold : Math.round(st.reward.gold / 3)) : 10;
      const chest = st ? (first ? st.reward.chest : 'wood') : 'wood';
      if (S.chests.length < 4) { S.chests.push({ type: chest }); out.chest = chest; }
      if (first) { S.stage = Math.min(stages().length - 1, i + 1); out.unlocked = i + 1 < stages().length; }
    } else {
      S.stats.losses++;
      out.trophies = -Math.min(S.trophies, 12);
      out.gold = 5;
    }
    S.trophies += out.trophies; S.gold += out.gold;
    S.stats.best = Math.max(S.stats.best, S.trophies);
    save();
    return out;
  }

  const api = { state: null, load, save, reset, owned, cardLevel, canUpgrade, upgrade, setDeck, deckCards, CHESTS, openChest, takeChest,
    get STAGES() { return stages(); }, battleOpts, recordResult, starter, byId };
  HK.meta = api;
  if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
