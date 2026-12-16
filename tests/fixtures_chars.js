/* Test-only characters (12) following the SPEC schema. Used by tests when js/chars_a.js / js/chars_b.js are absent. */
(function (root) {
  'use strict';
  const HK = (root.HK = root.HK || {});
  const L = (body, head, face, prop, extra, size, skin, outfit) => ({ body, skin: skin || '#f2c79b', outfit: outfit || '#3366cc', outfit2: '#ffcc00',
    head, hairColor: '#442200', face, prop, propColor: '#cccccc', extra, size });
  HK.charsFixture = [
    { id: 'fx_knight', name: 'Sir Testalot', parodyOf: 'knight', franchise: 'Test-verse', rarity: 'common', cost: 3, role: 'melee',
      hp: 460, dmg: 60, rate: 1.1, range: 22, speed: 45, ability: { kind: 'shield', cd: 6, r: 0, amt: 0.3, dur: 4, self: true }, quip: 'Tests first.', look: L('stocky', 'knight', 'cool', 'sword', 'cape', 1.1) },
    { id: 'fx_archer', name: 'Robin Mood', parodyOf: 'archer', franchise: 'Test-verse', rarity: 'common', cost: 3, role: 'ranged',
      hp: 250, dmg: 50, rate: 1.0, range: 130, speed: 45, ability: { kind: 'volley', cd: 7, n: 3, dmgMult: 1 }, quip: 'Arrows!', look: L('slim', 'hood', 'cool', 'bow', 'none', 1) },
    { id: 'fx_tank', name: 'Big Mike', parodyOf: 'giant', franchise: 'Test-verse', rarity: 'rare', cost: 5, role: 'tank',
      hp: 1500, dmg: 60, rate: 1.5, range: 22, speed: 30, ability: { kind: 'taunt', cd: 6, r: 80, dur: 3 }, quip: 'Mine.', look: L('wide', 'bald', 'grumpy', 'fists', 'none', 1.5) },
    { id: 'fx_goblins', name: 'Gobbo Gang', parodyOf: 'goblins', franchise: 'Test-verse', rarity: 'common', cost: 2, role: 'swarm', count: 3,
      hp: 110, dmg: 13, rate: 0.8, range: 18, speed: 65, ability: null, quip: 'Stabby.', look: L('tiny', 'ears', 'evil', 'sword', 'none', 0.8, '#77cc55') },
    { id: 'fx_healer', name: 'Nurse Joyless', parodyOf: 'healer', franchise: 'Test-verse', rarity: 'rare', cost: 3, role: 'support',
      hp: 260, dmg: 30, rate: 1.2, range: 100, speed: 45, ability: { kind: 'heal', cd: 4, r: 90, amt: 0.2 }, quip: 'Say aah.', look: L('round', 'bun', 'smile', 'staff', 'none', 1) },
    { id: 'fx_ram', name: 'Battering Rambo', parodyOf: 'ram', franchise: 'Test-verse', rarity: 'common', cost: 4, role: 'siege', targets: 'base',
      hp: 720, dmg: 110, rate: 1, range: 22, speed: 45, ability: { kind: 'charge', cd: 5, dist: 70, dmgMult: 2, stun: 0.5 }, quip: 'Door?', look: L('beast', 'horns', 'angry', 'none', 'none', 1.2) },
    { id: 'fx_ninja', name: 'Ninjerk', parodyOf: 'ninja', franchise: 'Test-verse', rarity: 'epic', cost: 4, role: 'assassin',
      hp: 420, dmg: 80, rate: 0.8, range: 20, speed: 65, ability: { kind: 'blink', cd: 5, dist: 100 }, quip: 'Poof.', look: L('slim', 'mask', 'cool', 'sword', 'scarf', 1) },
    { id: 'fx_wizard', name: 'Gandalf the Beige', parodyOf: 'wizard', franchise: 'Test-verse', rarity: 'epic', cost: 5, role: 'ranged',
      hp: 380, dmg: 70, rate: 1.4, range: 120, speed: 40, splash: 35, ability: { kind: 'freeze', cd: 8, r: 60, dur: 1.5 }, quip: 'You shall not pass. Probably.', look: L('tall', 'wizard', 'grumpy', 'staff', 'beard', 1.1) },
    { id: 'fx_bomber', name: 'Kaboomer', parodyOf: 'bomber', franchise: 'Test-verse', rarity: 'common', cost: 2, role: 'melee',
      hp: 250, dmg: 30, rate: 1, range: 20, speed: 65, ability: { kind: 'explode', cd: 0, r: 50, dmgMult: 4 }, quip: 'Tick tock.', look: L('round', 'none', 'derp', 'bomb', 'none', 0.9) },
    { id: 'fx_vamp', name: 'Count Snackula', parodyOf: 'vampire', franchise: 'Test-verse', rarity: 'legendary', cost: 6, role: 'melee',
      hp: 820, dmg: 100, rate: 1, range: 22, speed: 45, ability: { kind: 'lifesteal', cd: 0, pct: 0.4 }, quip: 'Bleh.', look: L('tall', 'long', 'fangs', 'none', 'cape', 1.2) },
    { id: 'fx_bard', name: 'Lute Skywalker', parodyOf: 'bard', franchise: 'Test-verse', rarity: 'rare', cost: 4, role: 'support',
      hp: 400, dmg: 35, rate: 1, range: 90, speed: 45, ability: { kind: 'aura', cd: 0, r: 80, atk: 0.25, spd: 0.15 }, quip: 'Wonderwall incoming.', look: L('round', 'curly', 'grin', 'guitar', 'none', 1) },
    { id: 'fx_necro', name: 'Bonejangles', parodyOf: 'necromancer', franchise: 'Test-verse', rarity: 'legendary', cost: 5, role: 'support',
      hp: 500, dmg: 40, rate: 1.2, range: 100, speed: 40, ability: { kind: 'summon', cd: 6, token: 'skelly', n: 2 }, quip: 'Rise, mildly.', look: L('ghost', 'hood', 'evil', 'scythe', 'none', 1.1) }
  ];
  if (typeof module !== 'undefined') module.exports = HK.charsFixture;
})(typeof window !== 'undefined' ? window : globalThis);
