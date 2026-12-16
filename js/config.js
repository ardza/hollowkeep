/* Hollowkeep: game data that is NOT petitions (balance numbers, buildings, enemies, names).
   Pure data. Tweak numbers here; logic lives in engine.js and night.js. */
(function (root) {
  'use strict';
  const HK = (root.HK = root.HK || {});

  const config = {
    version: 1,
    days: 20,
    lanes: ['N', 'E', 'S', 'W'],
    laneNames: { N: 'North', E: 'East', S: 'South', W: 'West' },
    resources: ['gold', 'food', 'troops', 'loyalty'],
    resourceNames: { gold: 'Gold', food: 'Food', troops: 'Troops', loyalty: 'Loyalty' },

    balance: {
      start: { gold: 70, food: 40, troops: 14, loyalty: 55 },
      loyaltyMax: 100,
      // dawn
      incomeGoldBase: 20,        // + floor(loyalty / incomeGoldPerLoyalty)
      incomeGoldPerLoyalty: 10,
      incomeFood: 7,             // the home farms
      eatBase: 2,                // food eaten per day = eatBase + ceil(troops * eatPerTroop)
      eatPerTroop: 0.3,
      starveLoyalty: 8,
      starveTroops: 2,
      famineDays: 3,             // this many starving dawns in a row ends the run
      // court
      courtMin: 3,
      courtMax: 4,
      repeatCooldown: 5,         // days before a petitioner may return
      scoutStrayChance: 0.15,    // the scout misses a small raid this often
      // night
      keepHp: 220,
      gatePos: 14,               // enemies at or below this distance attack the keep
      slotPos: [80, 56, 32],     // distance of slot 0 (outer), 1, 2 (inner) from the keep
      nightSpawnSpan: 30,        // seconds over which raiders arrive
      nightMaxTime: 240,         // safety cap
      troopDps: 1.8,             // damage per second per soldier at the gate
      troopBonusTower: 0.02,     // tower damage +2% per soldier (cap below)
      troopBonusCap: 0.5,
      troopLossPerDamage: 0.06,  // soldiers lost per point of damage enemies deal at the gate
      refund: 0.5,
      score: { day: 100, kill: 2, gold: 0.5, food: 0.5, troops: 5, loyalty: 3, win: 1500 }
    },

    // number of raided lanes per night (index = day - 1)
    lanesByDay: [1, 1, 1, 1, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 3, 3, 3, 3, 3, 4],
    waves: {
      foot:  { base: 3,   perDay: 1.0,  from: 1 },
      rider: { base: 0,   perDay: 0.4, from: 4 },
      brute: { base: 0,   perDay: 0.34, from: 7 },
      bossDay: 20,
      bossEscort: { foot: 4, rider: 4, brute: 1 }
    },

    // permanent keep works, bought with gold between battles
    improvements: {
      walls:    { name: 'Thicker Walls',  per: 40, max: 3, cost: [40, 75, 120], desc: '+40 keep HP per level.' },
      turret:   { name: 'Gate Ballista',  per: 4,  max: 3, cost: [45, 80, 125], desc: 'The keep\'s own arrows hit +4 harder per level.' },
      barracks: { name: 'Barracks',       per: 1,  max: 3, cost: [40, 70, 110], desc: '+1 soldier each dawn per level.' },
      granary:  { name: 'Granary',        per: 3,  max: 3, cost: [35, 65, 100], desc: '+3 food each dawn per level.' }
    },

    buildings: {
      wall:     { name: 'Wall',         cost: 18, hp: 150, blocks: true,  desc: 'Stops raiders in their tracks while they chew on it.' },
      tower:    { name: 'Archer Tower', cost: 32, hp: 45, blocks: true,  range: 30, dmg: 11, rate: 0.8, desc: 'Shoots raiders on its lane. Better with more soldiers.' },
      trap:     { name: 'Spike Trap',   cost: 14, hp: 1,  blocks: false, charges: 4, dmg: 24, desc: 'Hurts the first few to step on it. Rebuilt free each dawn.' },
      barracks: { name: 'Barracks',     cost: 40, hp: 70, blocks: true,  troopsPerDay: 2, desc: '+2 soldiers every dawn. Raiders may sit on it.' },
      granary:  { name: 'Granary',      cost: 30, hp: 70, blocks: true,  foodPerDay: 5, desc: '+5 food every dawn. Raiders may sit on it.' }
    },
    buildingOrder: ['wall', 'tower', 'trap', 'barracks', 'granary'],

    enemies: {
      foot:  { name: 'Foot raider',  hp: 28,  speed: 6,   dmg: 4,  bMult: 1,   towerMult: 1,   trapMult: 1,   bounty: 3 },
      rider: { name: 'Rider',        hp: 20,  speed: 13,  dmg: 5,  bMult: 0.7, towerMult: 0.6, trapMult: 1.2, bounty: 3 },
      brute: { name: 'Siege brute',  hp: 120, speed: 3.4, dmg: 7,  bMult: 3.5, towerMult: 1,   trapMult: 0.3, bounty: 8 },
      boss:  { name: 'The Ashen Ram-Lord', hp: 340, speed: 2.6, dmg: 14, bMult: 4, towerMult: 0.8, trapMult: 0, bounty: 0 }
    },

    abilities: {
      rally: { name: 'Rally', cd: 22, dur: 8, troopMult: 2, towerMult: 1.3, lossMult: 0.5,
               desc: 'Soldiers fight twice as hard and towers shoot faster for a few seconds.' },
      oil:   { name: 'Pour the Oil', cd: 26, dmg: 55, reach: 45,
               desc: 'Scalds every raider near the keep on the busiest lane.' }
    },

    // epitaph / name parts (all original)
    names: {
      first: ['Oswin', 'Maud', 'Tamsin', 'Garrick', 'Hild', 'Bertram', 'Wystan', 'Ysmay', 'Corwin', 'Edda', 'Perrin', 'Isolt'],
      by: ['Thornwick', 'Marrowby', 'Ashgrave', 'Tolliver', 'Dunmere', 'Pottle', 'Grimsby-Low', 'Fallowfield']
    }
  };

  HK.config = config;
  if (typeof module !== 'undefined') module.exports = config;
})(typeof window !== 'undefined' ? window : globalThis);
