/* Mashup Mayhem: card database core. Characters come from js/chars_a.js (HK.charsA) and js/chars_b.js (HK.charsB);
   this file adds the gag spells, the summonable tokens, normalisation and the progression helpers. No DOM, no sound. */
(function (root) {
  'use strict';
  const HK = (root.HK = root.HK || {});

  const ROLES = ['tank', 'melee', 'ranged', 'swarm', 'support', 'siege', 'assassin'];
  const RARITIES = ['common', 'rare', 'epic', 'legendary', 'mythic'];
  const PASSIVES = { aura: 1, explode: 1, lifesteal: 1, revive: 1 };
  const KINDS = ['taunt', 'charge', 'heal', 'shield', 'stomp', 'summon', 'rage', 'aura', 'slow', 'volley', 'snipe', 'blink',
    'stun', 'freeze', 'energy', 'drain', 'explode', 'lifesteal', 'revive', 'clone', 'fear', 'pull', 'choke'];

  // ---------- spells: ~10 original gags ----------
  // kind: aoe | slow | heal | rage | freeze | poison | summon | knockback.  dmg is at level 1 (x levelMult), r in px, dur in s.
  // Damage spells do baseMult (default 0.35) of their damage to a base.
  const SPELLS = [
    { id: 'spicy_meatball', name: 'Spicy Meatball', rarity: 'common', cost: 4, kind: 'aoe', r: 55, dmg: 330, icon: 'fireball',
      quip: 'Grandma\'s recipe. Now with structural damage.' },
    { id: 'banana_peel', name: 'Banana Peel Party', rarity: 'common', cost: 2, kind: 'slow', r: 75, dur: 4, pct: 0.45, dmg: 40, icon: 'banana',
      quip: 'Comedy is 90% gravity.' },
    { id: 'group_hug', name: 'Mandatory Group Hug', rarity: 'common', cost: 3, kind: 'heal', r: 80, amt: 0.45, icon: 'hug',
      quip: 'Nobody leaves until everyone feels better.' },
    { id: 'triple_espresso', name: 'Triple Espresso', rarity: 'rare', cost: 3, kind: 'rage', r: 80, dur: 6, atk: 0.4, spd: 0.4, icon: 'coffee',
      quip: 'Sleep is for people without deadlines.' },
    { id: 'brain_freeze', name: 'Brain Freeze', rarity: 'rare', cost: 4, kind: 'freeze', r: 70, dur: 3, dmg: 70, icon: 'ice',
      quip: 'Slurped the whole slushie in one go. Regrets.' },
    { id: 'burrito_cloud', name: 'Questionable Burrito Cloud', rarity: 'rare', cost: 3, kind: 'poison', r: 70, dur: 6, dps: 60, icon: 'cloud',
      quip: 'Gas station sushi\'s angrier cousin.' },
    { id: 'meteor_mild', name: 'Meteor of Mild Inconvenience', rarity: 'epic', cost: 6, kind: 'aoe', r: 60, dmg: 720, delay: 1.2, icon: 'meteor',
      quip: 'Space called. It wants to speak to your manager.' },
    { id: 'party_poppers', name: 'Surprise Party Poppers', rarity: 'common', cost: 3, kind: 'summon', r: 30, token: 'pip', n: 4, icon: 'confetti',
      quip: 'SURPRISE! Also, they bite.' },
    { id: 'fridge_magnet', name: 'Industrial Fridge Magnet', rarity: 'epic', cost: 3, kind: 'knockback', r: 90, dist: -60, dmg: 80, icon: 'magnet',
      quip: 'Holds up your drawings. And your enemies.' },
    { id: 'leaf_blower', name: 'Leaf Blower 9000', rarity: 'legendary', cost: 4, kind: 'knockback', r: 75, dist: 80, dmg: 160, stun: 1, icon: 'storm',
      quip: 'Your neighbours already hate you. Commit.' }
  ].map(s => Object.assign({ type: 'spell', role: 'spell', franchise: 'Spell', parodyOf: 'original gag spell' }, s));

  // ---------- tokens (engine-defined, summonable; never in chests or decks) ----------
  const TOKENS = [
    { id: 'pip', name: 'Pip', role: 'swarm', hp: 70, dmg: 20, rate: 1.0, range: 18, speed: 65,
      quip: 'Small. Loud. Pointy.', look: { body: 'tiny', skin: '#ffd29a', outfit: '#ff6b6b', outfit2: '#ffe066', head: 'cap', hairColor: '#5a3b1f', face: 'grin', prop: 'sword', propColor: '#cfd8e3', extra: 'none', size: 0.8 } },
    { id: 'drone', name: 'Drone', role: 'ranged', hp: 50, dmg: 18, rate: 1.0, range: 100, speed: 55, proj: 'bolt',
      quip: 'Firmware update pending.', look: { body: 'robot', skin: '#b8c4d0', outfit: '#4b5d73', outfit2: '#6fe3ff', head: 'antennae', hairColor: '#6fe3ff', face: 'visor', prop: 'blaster', propColor: '#ff4f6d', extra: 'jetpack', size: 0.8 } },
    { id: 'goo', name: 'Goo', role: 'tank', hp: 240, dmg: 22, rate: 1.4, range: 18, speed: 30,
      quip: 'Gloop.', look: { body: 'blob', skin: '#7be07b', outfit: '#4fbf4f', outfit2: '#a6ff9e', head: 'none', hairColor: '#4fbf4f', face: 'derp', prop: 'none', propColor: '#000000', extra: 'none', size: 0.9 } },
    { id: 'bot', name: 'Mini Bot', role: 'tank', hp: 280, dmg: 32, rate: 1.2, range: 20, speed: 40,
      quip: 'BEEP. Also BOOP.', look: { body: 'robot', skin: '#9aa7b5', outfit: '#e0a72e', outfit2: '#3a4250', head: 'bucket', hairColor: '#3a4250', face: 'robot', prop: 'fists', propColor: '#9aa7b5', extra: 'armor', size: 0.9 } },
    { id: 'imp', name: 'Imp', role: 'assassin', hp: 80, dmg: 24, rate: 0.8, range: 18, speed: 85,
      quip: 'Bites ankles professionally.', look: { body: 'beast', skin: '#e2523b', outfit: '#7a1f1f', outfit2: '#ffb347', head: 'horns', hairColor: '#2b1010', face: 'fangs', prop: 'claws', propColor: '#fff3d6', extra: 'tail', size: 0.8 } },
    { id: 'skelly', name: 'Skelly', role: 'melee', hp: 90, dmg: 30, rate: 1.0, range: 20, speed: 50,
      quip: 'Has a bone to pick.', look: { body: 'slim', skin: '#f1ede1', outfit: '#d8d2bf', outfit2: '#2b2b2b', head: 'bald', hairColor: '#f1ede1', face: 'grin', prop: 'sword', propColor: '#b9c2cc', extra: 'none', size: 0.85 } },
    { id: 'piggy', name: 'Piggy Bandit', role: 'swarm', hp: 300, dmg: 0, rate: 1.0, range: 10, speed: 95,
      quip: 'Oink. Also, that loot is mine.', look: { body: 'round', skin: '#ffb3c7', outfit: '#2b2b3a', outfit2: '#ffd34d', head: 'ears', hairColor: '#ff8fb0', face: 'snout', prop: 'none', propColor: '#000000', extra: 'mask', size: 0.9 } }
  ].map(t => Object.assign({ type: 'token', token: true, rarity: 'common', cost: 0, count: 1, targets: 'any', splash: 0, ability: null, franchise: 'Token', parodyOf: 'engine token' }, t));

  // ---------- balance patches (from AI-vs-AI testing; applied on top of the character files) ----------
  const BALANCE = {
    a_smugg:             { ability: { kind: 'volley', cd: 6, n: 4, dmgMult: 0.9 }, splash: 20, hpMult: 0.85, dmgMult: 0.85 },
    b_godzirra:          { ability: { kind: 'stomp', cd: 9, r: 75, dmgMult: 1.6, stun: 0.8 }, hpMult: 0.85 },
    b_zeuss:             { ability: { kind: 'volley', cd: 6, n: 3, dmgMult: 1.3 }, hpMult: 0.9 },
    b_terminutter:       { ability: { kind: 'revive', cd: 0, hpFrac: 0.4 } },
    a_gokoo:             { ability: { kind: 'rage', cd: 6, dur: 4, atk: 1.6, spd: 1.4 } },
    a_smash_bandicrunch: { speed: 65, hpMult: 1.35, dmgMult: 1.15 },
    b_lucky_mcmallow:    { ability: { kind: 'energy', cd: 8, amt: 1 }, hpMult: 1.3 },
    b_punch_bowlington:  { hpMult: 1.25, dmgMult: 1.2 },
    a_tailz:             { ability: { kind: 'aura', cd: 0, r: 70, spd: 0.25, atk: 0.15 } },
    b_pork_chops: { hpMult: 1.1 }, a_robbin: { hpMult: 1.1 }, a_slimey_blues: { hpMult: 1.1 }, b_snip_crinkle_plop: { hpMult: 1.1 },
    b_werewoof:          { ability: { kind: 'fear', cd: 8, r: 80, dur: 2 } }
  };
  function patchChar(c) {
    const b = BALANCE[c.id]; if (!b) return c;
    const o = Object.assign({}, c);
    Object.keys(b).forEach(k => { if (k !== 'hpMult' && k !== 'dmgMult') o[k] = b[k]; });
    if (b.hpMult) o.hp = Math.round(o.hp * b.hpMult);
    if (b.dmgMult) o.dmg = Math.round(o.dmg * b.dmgMult);
    return o;
  }

  // ---------- normalisation (protects the engine from data slips) ----------
  const num = (v, d, lo, hi) => { v = Number(v); if (!isFinite(v)) v = d; return Math.max(lo, Math.min(hi, v)); };
  function projFor(c) {
    if (c.proj) return c.proj;
    const p = c.look && c.look.prop;
    if (p === 'bow' || p === 'spear' || p === 'trident') return 'arrow';
    if (p === 'blaster' || p === 'phone' || p === 'mic' || p === 'guitar') return 'bullet';
    if (p === 'staff' || p === 'wand' || p === 'book' || p === 'broom' || p === 'umbrella') return 'magic';
    if (p === 'bomb' || p === 'hammer' || p === 'pizza' || p === 'banana' || p === 'pan') return 'rock';
    return 'bolt';
  }
  function normChar(c) {
    const o = Object.assign({}, c);
    o.type = o.type || 'char';
    o.rarity = RARITIES.includes(o.rarity) ? o.rarity : 'common';
    o.role = ROLES.includes(o.role) ? o.role : 'melee';
    o.cost = Math.round(num(o.cost, 3, 1, 10));
    o.hp = num(o.hp, 150 * o.cost, 1, 1e6);
    o.dmg = num(o.dmg, 18 * o.cost, 0, 1e5);
    o.rate = num(o.rate, 1, 0.2, 10);
    o.range = num(o.range, 20, 10, 260);
    o.speed = num(o.speed, 45, 0, 140);
    o.count = Math.round(num(o.count, 1, 1, 20));
    o.targets = o.targets === 'base' ? 'base' : 'any';
    o.splash = num(o.splash, 0, 0, 150);
    o.look = Object.assign({ body: 'round', skin: '#f2c79b', outfit: '#888888', outfit2: '#555555', head: 'none', hairColor: '#333333',
      face: 'smile', prop: 'none', propColor: '#999999', extra: 'none', size: 1 }, o.look || {});
    o.look.size = num(o.look.size, 1, 0.6, 1.8);
    o.proj = projFor(o);
    let a = o.ability;
    if (a && typeof a === 'object' && KINDS.includes(a.kind)) {
      a = Object.assign({}, a);
      a.cd = PASSIVES[a.kind] ? 0 : num(a.cd, 6, 1, 120);
      o.ability = a;
    } else o.ability = null;
    return o;
  }

  // ---------- character index (rebuilt lazily when the char files change) ----------
  let built = null, sig = '';
  function srcs() { return [HK.charsA, HK.charsB, HK.charsX].map(a => (Array.isArray(a) ? a : [])); }
  function build() {
    const s = srcs(), k = s.map(a => a.length).join(',') + '|' + s.map(a => (a[0] && a[0].id) || '').join(',');
    if (built && k === sig) return built;
    sig = k;
    const seen = {}, chars = [];
    s.forEach(arr => arr.forEach(c => {
      if (!c || typeof c.id !== 'string' || seen[c.id]) return;
      seen[c.id] = 1; chars.push(normChar(patchChar(c)));
    }));
    const map = {};
    chars.forEach(c => { map[c.id] = c; });
    SPELLS.forEach(c => { map[c.id] = c; });
    TOKENS.forEach(c => { map[c.id] = c; });
    built = { chars, all: chars.concat(SPELLS), map };
    return built;
  }
  const TOKEN_N = TOKENS.map(normChar);
  TOKEN_N.forEach((t, i) => { TOKENS[i].proj = t.proj; });

  const COPIES = [0, 2, 4, 10, 20, 50, 100, 200, 400, 800];
  const GOLD = [0, 5, 20, 50, 150, 400, 1000, 2000, 4000, 8000];

  // rage params are multipliers per spec (atk 1.5 = +50%); values below 1 are read as fractions (0.5 = +50%)
  const mult = v => { v = Number(v) || 0; return v >= 1 ? v : 1 + Math.max(0, v); };
  function abilityText(a) {
    if (!a) return '';
    const pc = v => Math.round((v || 0) * 100) + '%';
    switch (a.kind) {
      case 'taunt': return 'Taunt: nearby foes must attack me for ' + a.dur + 's';
      case 'charge': return 'Charge: dash ' + a.dist + 'px and hit for x' + a.dmgMult + (a.stun ? ', stun ' + a.stun + 's' : '');
      case 'heal': return 'Heal: allies nearby regain ' + pc(a.amt) + ' HP';
      case 'shield': return 'Shield: ' + pc(a.amt) + ' HP shield' + (a.self ? ' on self' : ' on nearby allies') + ' for ' + a.dur + 's';
      case 'stomp': return 'Stomp: area hit for x' + a.dmgMult + (a.stun ? ', stun ' + a.stun + 's' : '');
      case 'summon': return 'Summon: ' + (a.n || 1) + ' ' + a.token + (a.n > 1 ? 's' : '');
      case 'rage': return 'Rage: +' + pc(mult(a.atk) - 1) + ' damage' + (a.spd ? ', +' + pc(mult(a.spd) - 1) + ' speed' : '') + ' for ' + a.dur + 's';
      case 'aura': return 'Aura: allies nearby get' + (a.atk ? ' +' + pc(a.atk) + ' dmg' : '') + (a.spd ? ' +' + pc(a.spd) + ' speed' : '') + (a.regen ? ' +' + pc(a.regen) + ' HP/s' : '');
      case 'slow': return 'Slow: foes nearby ' + pc(a.pct) + ' slower for ' + a.dur + 's';
      case 'volley': return 'Volley: ' + a.n + ' shots at x' + a.dmgMult;
      case 'snipe': return 'Snipe: long shot at the beefiest foe, x' + a.dmgMult;
      case 'blink': return 'Blink: teleport ' + a.dist + 'px';
      case 'stun': return 'Stun: target stunned ' + a.dur + 's';
      case 'freeze': return 'Freeze: foes nearby frozen ' + a.dur + 's';
      case 'energy': return 'Energy: +' + a.amt + ' energy';
      case 'drain': return 'Drain: foe loses ' + a.amt + ' energy';
      case 'explode': return 'Death blast: x' + a.dmgMult + ' area damage';
      case 'lifesteal': return 'Lifesteal: heals ' + pc(a.pct) + ' of damage dealt';
      case 'revive': return 'Revive once with ' + pc(a.hpFrac) + ' HP';
      case 'clone': return 'Clone: spawns a ' + pc(a.hpFrac) + ' copy';
      case 'fear': return 'Fear: foes nearby flee for ' + a.dur + 's';
      case 'pull': return 'Pull: yanks foes in';
      case 'choke': return 'Force Choke: grips everything on screen';
      default: return a.kind;
    }
  }

  const api = {
    get CHARACTERS() { return build().chars; },
    SPELLS, TOKENS, KINDS, PASSIVES,
    get ALL() { return build().all; },
    byId(id) { const b = build(); return b.map[id] || null; },
    // engine-side normalised token stats
    token(id) { return TOKEN_N.find(t => t.id === id) || TOKEN_N[0]; },
    isSpell(id) { const c = api.byId(id); return !!(c && c.type === 'spell'); },
    levelMult(level) { return 1 + 0.10 * ((Number(level) || 1) - 1); },
    MAX_LEVEL: 10,
    copiesNeeded(level) { return COPIES[Math.max(1, Math.min(9, level | 0))]; },
    upgradeGold(level) { return GOLD[Math.max(1, Math.min(9, level | 0))]; },
    RARITY: { common: { startLevel: 1 }, rare: { startLevel: 3 }, epic: { startLevel: 6 }, legendary: { startLevel: 9 }, mythic: { startLevel: 10 } },
    abilityText, mult,
    normChar,
    rebuild() { built = null; return build(); }
  };
  HK.cards = api;
  if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
