/* Hollowkeep: decrees. Every 4th morning you choose 1 of 3. They last the rest of the reign.
   Reaching new depths unlocks decrees you can start a reign with (heirlooms).
   perks: goldDay, foodDay, troopsDay, loyDay (per dawn), eatMult, towerMult, keepHp, ally (per night),
          bountyMult, yesLoy (per Yes), noGold (per No), counterGold (per Counter). immediate: one-off fx. */
(function (root) {
  'use strict';
  const HK = (root.HK = root.HK || {});
  const DECREES = {
    tithe:    { name: 'Tithe Barns',     text: 'Everyone owes the keep a sack of something. +3 food each dawn.', perks: { foodDay: 3 } },
    chest:    { name: 'War Chest',       text: 'A locked box appears, and then a second one. +6 gold each dawn.', perks: { goldDay: 6 } },
    drill:    { name: 'Veteran Drill',   text: 'The archers are made to aim. Towers hit 25% harder.', perks: { towerMult: 1.25 } },
    irongate: { name: 'Iron Gate',       text: 'The gate is thickened until it is mostly gate. Keep +70 HP.', perks: { keepHp: 70 } },
    songs:    { name: 'Hearth Songs',    text: 'A bard is paid in beer to be cheerful. +2 loyalty each dawn.', perks: { loyDay: 2 } },
    archers:  { name: 'Hired Archers',   text: 'Four mercenaries arrive each night, leave by morning, and invoice no one. 4 allies every night.', perks: { ally: 4 } },
    lean:     { name: 'Lean Rations',    text: 'Portions are declared "sufficient". The keep eats 25% less.', perks: { eatMult: 0.75 } },
    bread:    { name: 'Barrack Bread',   text: 'Soldiers who are fed, stay. +2 troops each dawn.', perks: { troopsDay: 2 } },
    spoils:   { name: 'Right of Spoils', text: 'Whatever raiders drop is yours. Raider bounties +60%.', perks: { bountyMult: 1.6 } },
    openhand: { name: 'The Open Hand',   text: 'Saying Yes becomes a reputation. Each Yes gives +2 loyalty.', perks: { yesLoy: 2 } },
    hardhand: { name: 'The Hard Hand',   text: 'Saying No becomes a fee. Each No gives +4 gold.', perks: { noGold: 4 } },
    haggler:  { name: 'The Haggler',     text: 'Counter-offers are an art. Each Counter gives +4 gold.', perks: { counterGold: 4 } },
    speech:   { name: 'Rousing Speech',  text: 'You stand on a barrel and say words. +14 loyalty and +4 troops, now.', fx: { loyalty: 14, troops: 4 } },
    cellars:  { name: 'Open the Cellars',text: 'You find things in the cellars nobody wanted found. +70 gold now, -10 loyalty.', fx: { gold: 70, loyalty: -10 } },
    harvest:  { name: 'Early Harvest',   text: 'Crops are picked before they are ready. +40 food now.', fx: { food: 40 } }
  };
  const ORDER = Object.keys(DECREES);
  // decrees a reign can start with once unlocked (permanent perks only)
  const HEIRLOOMS = ORDER.filter(k => DECREES[k].perks);
  HK.decrees = { DECREES, ORDER, HEIRLOOMS, DECREE_DAYS: [4, 8, 12, 16] };
  if (typeof module !== 'undefined') module.exports = HK.decrees;
})(typeof window !== 'undefined' ? window : globalThis);
