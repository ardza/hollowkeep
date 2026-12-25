/* Mashup Mayhem: Survivors - weapon, passive and evolution data, hero kits and hero supers. Data only, no DOM, no sound.
   Supers: HK.weapons.SUPERS (9 types { id, name, desc, color, icon: 'super_<id>' }), getSuper(type),
   heroSuper(charId) -> { type, name (hero-specific), desc, power (rarity: 1 / 1.15 / 1.3 / 1.5), color, icon }.
   Weapon level rows are cumulative (row i = the stats at level i+1). Units: dmg per hit, cd seconds, area = size multiplier,
   speed px/s (or rad/s for orbits), dur seconds, pierce = enemies a shot can hit, knock = knockback strength.
   Ids are stable: icons and saves key off them.
   Signature weapons (v3, docs/V3_SPEC.md): one per hero, built from SIG_TABLE below.
     HK.weapons.SIGS[] / get('sig_<heroId>') -> { id, name, desc, kind, levels, maxLevel: 5, evolvesWith, evolution: 'sigevo_<heroId>',
       color, icon: id, glyph, glyph2 ('' = none), sig: true, base (generic weapon id it behaves like), hero, tweak, unit }.
       kind / evolvesWith come from the base; levels are the base's rows with tweak and the per-base SIG_BASE_TRIM applied
       (see SIG_TABLE for the rules). unit = what "+1 ..." says in level-up text.
     HK.weapons.SIG_EVOS[] / get('sigevo_<heroId>') -> { id, name, desc, from: 'sig_<heroId>', needs, kind, stats (the base evolution's
       stats, tweaked), color, glyph, glyph2, icon: id, maxLevel: 1, evo: true, sigevo: true, base (generic evolution id), hero }.
     sigOf(heroId) -> the hero's sig or null; isSig(id) -> true for sig and sigevo ids. isWeapon/stats/levelText work on both.
     SIG_BASE_TRIM { baseId: damage multiplier } is exported for tests and tooling.
     heroKit(charId).startWeapon = 'sig_<charId>'. WEAPONS / EVOLUTIONS still hold only the 15 generic weapons and evolutions.
   Map gear (v4, docs/V4_SPEC.md): MAP_WEAPONS (12: 2 per stage, kinds turret / sweep / geyser / trail / ricochet / tether),
     MAP_EVOLUTIONS (12) and MAP_PASSIVES (6: 1 per stage). Each has stage: '<stage id>' and map: true; map weapons and their
     evolutions have color, glyph, glyph2 (like sigs) and unit. A map passive raises stat by perLevel AND stat2 by perLevel2.
     stageGear(stageId) -> { weapons: [ids] (in order: weapon 1, weapon 2), passives: [ids] }: what level-ups offer on that stage
     only. get/stats/levelText, isWeapon/isPassive work on all of them. */
(function (root) {
  'use strict';
  const HK = (root.HK = root.HK || {});

  const L = rows => rows.map(r => Object.assign({}, r));

  // ---------------- weapons ----------------
  const WEAPONS = [
    { id: 'dodgeball', name: 'Dodgeball of Fury', kind: 'projectile', evolvesWith: 'protein_shake', evolution: 'world_champ', color: '#ff5a4e',
      desc: 'Hurls dodgeballs at the nearest foe. Gym class trauma, weaponised.',
      levels: L([
        { dmg: 15, cd: 0.95, count: 1, area: 1, speed: 360, pierce: 1, dur: 1.1, knock: 1.2 },
        { dmg: 15, cd: 0.9, count: 2, area: 1, speed: 360, pierce: 2, dur: 1.1, knock: 1.2 },
        { dmg: 21, cd: 0.85, count: 2, area: 1.1, speed: 380, pierce: 3, dur: 1.1, knock: 1.3 },
        { dmg: 23, cd: 0.8, count: 3, area: 1.1, speed: 380, pierce: 3, dur: 1.2, knock: 1.3 },
        { dmg: 30, cd: 0.7, count: 3, area: 1.2, speed: 400, pierce: 4, dur: 1.2, knock: 1.5 }
      ]) },
    { id: 'paper_planes', name: 'Passive-Aggressive Paper Planes', kind: 'projectile', evolvesWith: 'heelys', evolution: 'strongly_worded', color: '#f4f1e6',
      desc: 'Homing paper planes, each one a note about the dishes.',
      levels: L([
        { dmg: 18, cd: 1.3, count: 2, area: 1, speed: 240, pierce: 2, dur: 2.4, knock: 0.6, homing: 4 },
        { dmg: 22, cd: 1.25, count: 2, area: 1, speed: 250, pierce: 2, dur: 2.4, knock: 0.6, homing: 4.5 },
        { dmg: 23, cd: 1.2, count: 3, area: 1, speed: 260, pierce: 3, dur: 2.6, knock: 0.6, homing: 5 },
        { dmg: 26, cd: 1.1, count: 4, area: 1.1, speed: 270, pierce: 3, dur: 2.6, knock: 0.7, homing: 5 },
        { dmg: 34, cd: 1.0, count: 5, area: 1.1, speed: 280, pierce: 4, dur: 2.8, knock: 0.7, homing: 5.5 }
      ]) },
    { id: 'confetti_cannon', name: 'Confetti Shotgun', kind: 'spread', evolvesWith: 'copy_paste', evolution: 'confetti_apocalypse', color: '#ffd23f',
      desc: 'A fan of party shrapnel in the direction you face. Surprise!',
      levels: L([
        { dmg: 13, cd: 1.1, count: 4, area: 1, speed: 330, pierce: 1, dur: 0.55, knock: 1, spread: 0.7 },
        { dmg: 14, cd: 1.05, count: 5, area: 1, speed: 330, pierce: 2, dur: 0.55, knock: 1, spread: 0.8 },
        { dmg: 17, cd: 1.0, count: 6, area: 1.1, speed: 340, pierce: 3, dur: 0.6, knock: 1.1, spread: 0.85 },
        { dmg: 20, cd: 0.95, count: 7, area: 1.1, speed: 350, pierce: 3, dur: 0.6, knock: 1.1, spread: 0.9 },
        { dmg: 24, cd: 0.85, count: 8, area: 1.2, speed: 360, pierce: 4, dur: 0.65, knock: 1.2, spread: 1.0 }
      ]) },
    { id: 'ramen_orbit', name: 'Spicy Ramen Orbit', kind: 'orbit', evolvesWith: 'long_weekend', evolution: 'bottomless_noodles', color: '#ff8c2a',
      desc: 'Scalding ramen bowls circle you. Do not ask who is holding them.',
      levels: L([
        { dmg: 17, cd: 2.2, count: 1, area: 1, speed: 3.4, pierce: 99, dur: 3.0, knock: 1.6, radius: 76, hitCd: 0.4 },
        { dmg: 18, cd: 2.2, count: 2, area: 1, speed: 3.5, pierce: 99, dur: 3.2, knock: 1.6, radius: 78, hitCd: 0.4 },
        { dmg: 22, cd: 2.1, count: 3, area: 1.1, speed: 3.6, pierce: 99, dur: 3.4, knock: 1.7, radius: 80, hitCd: 0.35 },
        { dmg: 26, cd: 2.0, count: 4, area: 1.15, speed: 3.8, pierce: 99, dur: 3.7, knock: 1.8, radius: 84, hitCd: 0.35 },
        { dmg: 33, cd: 1.9, count: 5, area: 1.25, speed: 4.0, pierce: 99, dur: 4.0, knock: 2, radius: 88, hitCd: 0.3 }
      ]) },
    { id: 'bad_vibes', name: 'Aura of Bad Vibes', kind: 'aura', evolvesWith: 'xl_hoodie', evolution: 'toxic_positivity', color: '#9b5de5',
      desc: 'A cloud of pure Monday energy hurts everything near you.',
      levels: L([
        { dmg: 8, cd: 0.45, count: 1, area: 1, speed: 0, pierce: 99, dur: 0, knock: 0.5, radius: 74 },
        { dmg: 10, cd: 0.43, count: 1, area: 1.1, speed: 0, pierce: 99, dur: 0, knock: 0.5, radius: 74 },
        { dmg: 13, cd: 0.4, count: 1, area: 1.2, speed: 0, pierce: 99, dur: 0, knock: 0.6, radius: 74 },
        { dmg: 16, cd: 0.37, count: 1, area: 1.3, speed: 0, pierce: 99, dur: 0, knock: 0.6, radius: 74 },
        { dmg: 20, cd: 0.33, count: 1, area: 1.45, speed: 0, pierce: 99, dur: 0, knock: 0.7, radius: 74, slow: 0.15 }
      ]) },
    { id: 'sticky_fan_mail', name: 'Sticky Fan Mail', kind: 'zone', evolvesWith: 'big_energy', evolution: 'restraining_order', color: '#ff70a6',
      desc: 'Drops a gooey puddle of love letters on a foe. Slows and hurts.',
      levels: L([
        { dmg: 3, cd: 2.8, count: 1, area: 1, speed: 0, pierce: 99, dur: 2.6, knock: 0, radius: 42, tick: 0.5, slow: 0.35 },
        { dmg: 4, cd: 2.7, count: 1, area: 1.1, speed: 0, pierce: 99, dur: 2.8, knock: 0, radius: 42, tick: 0.5, slow: 0.35 },
        { dmg: 4, cd: 2.6, count: 2, area: 1.1, speed: 0, pierce: 99, dur: 3.0, knock: 0, radius: 44, tick: 0.5, slow: 0.4 },
        { dmg: 5, cd: 2.5, count: 2, area: 1.15, speed: 0, pierce: 99, dur: 3.2, knock: 0, radius: 46, tick: 0.5, slow: 0.4 },
        { dmg: 7, cd: 2.4, count: 3, area: 1.25, speed: 0, pierce: 99, dur: 3.4, knock: 0, radius: 48, tick: 0.5, slow: 0.45 }
      ]) },
    { id: 'group_chat', name: 'Group Chat Lightning', kind: 'chain', evolvesWith: 'espresso', evolution: 'reply_all_storm', color: '#6fe3ff',
      desc: 'A zap that jumps from foe to foe like an unwanted notification.',
      levels: L([
        { dmg: 16, cd: 1.6, count: 1, area: 1, speed: 0, pierce: 4, dur: 0.25, knock: 0.3, range: 130 },
        { dmg: 18, cd: 1.5, count: 1, area: 1, speed: 0, pierce: 5, dur: 0.25, knock: 0.3, range: 135 },
        { dmg: 22, cd: 1.45, count: 1, area: 1.1, speed: 0, pierce: 6, dur: 0.25, knock: 0.3, range: 140 },
        { dmg: 24, cd: 1.35, count: 2, area: 1.1, speed: 0, pierce: 7, dur: 0.25, knock: 0.3, range: 145 },
        { dmg: 29, cd: 1.25, count: 2, area: 1.2, speed: 0, pierce: 9, dur: 0.25, knock: 0.4, range: 150 }
      ]) },
    { id: 'spare_plumbing', name: 'Spare Plumbing', kind: 'boomerang', evolvesWith: 'protein_shake', evolution: 'pipe_dream', color: '#c0c8d2',
      desc: 'Spinning wrenches fly out and come back. Mostly.',
      levels: L([
        { dmg: 21, cd: 1.4, count: 1, area: 1, speed: 340, pierce: 99, dur: 1.4, knock: 1.4, hitCd: 0.3 },
        { dmg: 24, cd: 1.35, count: 2, area: 1.1, speed: 350, pierce: 99, dur: 1.4, knock: 1.4, hitCd: 0.3 },
        { dmg: 28, cd: 1.3, count: 2, area: 1.2, speed: 360, pierce: 99, dur: 1.45, knock: 1.5, hitCd: 0.3 },
        { dmg: 32, cd: 1.25, count: 3, area: 1.3, speed: 370, pierce: 99, dur: 1.5, knock: 1.5, hitCd: 0.28 },
        { dmg: 38, cd: 1.15, count: 3, area: 1.4, speed: 380, pierce: 99, dur: 1.6, knock: 1.6, hitCd: 0.25 }
      ]) },
    { id: 'barrel_toss', name: 'Barrel Toss', kind: 'lob', evolvesWith: 'bubble_wrap', evolution: 'barrelpocalypse', color: '#a0522d',
      desc: 'Lobs explosive barrels at the crowd. Classic.',
      levels: L([
        { dmg: 18, cd: 2.0, count: 1, area: 1, speed: 0, pierce: 99, dur: 0.75, knock: 2, radius: 52, range: 240 },
        { dmg: 20, cd: 1.9, count: 2, area: 1, speed: 0, pierce: 99, dur: 0.75, knock: 2, radius: 52, range: 250 },
        { dmg: 22, cd: 1.85, count: 2, area: 1.15, speed: 0, pierce: 99, dur: 0.75, knock: 2.2, radius: 54, range: 260 },
        { dmg: 26, cd: 1.75, count: 3, area: 1.2, speed: 0, pierce: 99, dur: 0.75, knock: 2.3, radius: 56, range: 270 },
        { dmg: 30, cd: 1.6, count: 3, area: 1.35, speed: 0, pierce: 99, dur: 0.75, knock: 2.5, radius: 58, range: 280 }
      ]) },
    { id: 'laser_pointer', name: 'Laser Pointer of Destiny', kind: 'beam', evolvesWith: 'lucky_sock', evolution: 'laser_doom', color: '#ff2d55',
      desc: 'A piercing laser where you face. Cats everywhere are concerned.',
      levels: L([
        { dmg: 18, cd: 1.5, count: 1, area: 1, speed: 0, pierce: 99, dur: 0.3, knock: 0.6, length: 250, width: 12, crit: 0.05 },
        { dmg: 22, cd: 1.45, count: 1, area: 1.1, speed: 0, pierce: 99, dur: 0.3, knock: 0.6, length: 260, width: 12, crit: 0.08 },
        { dmg: 24, cd: 1.4, count: 2, area: 1.1, speed: 0, pierce: 99, dur: 0.3, knock: 0.7, length: 270, width: 13, crit: 0.1 },
        { dmg: 29, cd: 1.3, count: 2, area: 1.2, speed: 0, pierce: 99, dur: 0.32, knock: 0.7, length: 280, width: 14, crit: 0.12 },
        { dmg: 34, cd: 1.2, count: 3, area: 1.3, speed: 0, pierce: 99, dur: 0.35, knock: 0.8, length: 300, width: 15, crit: 0.15 }
      ]) },
    { id: 'rubber_chicken', name: 'Rubber Chicken Nova', kind: 'nova', evolvesWith: 'chicken_soup', evolution: 'chicken_supernova', color: '#ffe14d',
      desc: 'A ring of squeak bursts out of you and shoves foes back.',
      levels: L([
        { dmg: 10, cd: 2.6, count: 1, area: 1, speed: 280, pierce: 99, dur: 0.45, knock: 3, radius: 120 },
        { dmg: 13, cd: 2.5, count: 1, area: 1.1, speed: 290, pierce: 99, dur: 0.45, knock: 3, radius: 120 },
        { dmg: 15, cd: 2.4, count: 1, area: 1.2, speed: 300, pierce: 99, dur: 0.45, knock: 3.2, radius: 120 },
        { dmg: 18, cd: 2.3, count: 2, area: 1.25, speed: 310, pierce: 99, dur: 0.45, knock: 3.4, radius: 120 },
        { dmg: 22, cd: 2.1, count: 2, area: 1.4, speed: 320, pierce: 99, dur: 0.45, knock: 3.6, radius: 120 }
      ]) },
    { id: 'intern_army', name: 'Tiny Intern Army', kind: 'summon', evolvesWith: 'participation_trophy', evolution: 'unpaid_overtime', color: '#4ecdc4',
      desc: 'Tiny interns rush foes and bonk them. They are paid in exposure.',
      levels: L([
        { dmg: 16, cd: 0.55, count: 1, area: 1, speed: 200, pierce: 99, dur: 0, knock: 0.6, range: 280 },
        { dmg: 18, cd: 0.55, count: 2, area: 1, speed: 205, pierce: 99, dur: 0, knock: 0.6, range: 290 },
        { dmg: 22, cd: 0.5, count: 2, area: 1.1, speed: 210, pierce: 99, dur: 0, knock: 0.7, range: 300, splash: 24 },
        { dmg: 26, cd: 0.5, count: 3, area: 1.1, speed: 220, pierce: 99, dur: 0, knock: 0.7, range: 310, splash: 28 },
        { dmg: 32, cd: 0.45, count: 5, area: 1.2, speed: 230, pierce: 99, dur: 0, knock: 0.8, range: 320, splash: 32 }
      ]) },
    { id: 'selfie_stick', name: 'Selfie Stick Slap', kind: 'whip', evolvesWith: 'big_energy', evolution: 'influencer_slap', color: '#e0e0e0',
      desc: 'Slaps everything to your left and right. Like and subscribe.',
      levels: L([
        { dmg: 18, cd: 1.25, count: 1, area: 1, speed: 0, pierce: 99, dur: 0.2, knock: 1.6, length: 135, width: 44 },
        { dmg: 18, cd: 1.2, count: 2, area: 1, speed: 0, pierce: 99, dur: 0.2, knock: 1.6, length: 135, width: 44 },
        { dmg: 24, cd: 1.15, count: 2, area: 1.1, speed: 0, pierce: 99, dur: 0.2, knock: 1.7, length: 140, width: 46 },
        { dmg: 29, cd: 1.1, count: 2, area: 1.2, speed: 0, pierce: 99, dur: 0.2, knock: 1.8, length: 145, width: 48 },
        { dmg: 36, cd: 1.0, count: 3, area: 1.35, speed: 0, pierce: 99, dur: 0.2, knock: 2, length: 150, width: 50 }
      ]) },
    { id: 'pizza_rain', name: 'Pizza Delivery from Above', kind: 'rain', evolvesWith: 'copy_paste', evolution: 'pizza_party', color: '#ffb347',
      desc: 'Pizzas fall from the sky onto random foes. Thirty minutes or less.',
      levels: L([
        { dmg: 20, cd: 2.2, count: 2, area: 1, speed: 0, pierce: 99, dur: 0.55, knock: 1, radius: 36 },
        { dmg: 22, cd: 2.1, count: 3, area: 1, speed: 0, pierce: 99, dur: 0.55, knock: 1, radius: 36 },
        { dmg: 26, cd: 2.0, count: 3, area: 1.1, speed: 0, pierce: 99, dur: 0.55, knock: 1.1, radius: 38 },
        { dmg: 28, cd: 1.9, count: 4, area: 1.15, speed: 0, pierce: 99, dur: 0.55, knock: 1.1, radius: 40 },
        { dmg: 33, cd: 1.75, count: 5, area: 1.25, speed: 0, pierce: 99, dur: 0.55, knock: 1.2, radius: 42 }
      ]) },
    { id: 'banana_mines', name: 'Banana Peel Mines', kind: 'mine', evolvesWith: 'fridge_magnet', evolution: 'banana_republic', color: '#ffe135',
      desc: 'Drops banana peels behind you. Foes slip, then explode. Physics!',
      levels: L([
        { dmg: 26, cd: 1.5, count: 1, area: 1, speed: 0, pierce: 99, dur: 12, knock: 2, radius: 48, stun: 0.6, max: 6 },
        { dmg: 30, cd: 1.45, count: 1, area: 1.1, speed: 0, pierce: 99, dur: 12, knock: 2, radius: 48, stun: 0.7, max: 7 },
        { dmg: 34, cd: 1.4, count: 2, area: 1.15, speed: 0, pierce: 99, dur: 13, knock: 2.1, radius: 50, stun: 0.8, max: 9 },
        { dmg: 40, cd: 1.3, count: 2, area: 1.2, speed: 0, pierce: 99, dur: 14, knock: 2.2, radius: 52, stun: 0.9, max: 10 },
        { dmg: 46, cd: 1.2, count: 2, area: 1.35, speed: 0, pierce: 99, dur: 15, knock: 2.4, radius: 54, stun: 1.0, max: 12 }
      ]) }
  ].map(w => Object.assign({ icon: w.id, maxLevel: 5 }, w));

  // ---------------- passives ----------------
  // perLevel is added per level; stat units: might/haste/area/speed/magnet/luck/growth/duration are fractions (0.1 = +10%),
  // maxhp flat HP, regen HP/s, armor flat damage reduction per hit, amount extra projectiles (fractions = chance of one more).
  const PASSIVES = [
    { id: 'protein_shake', name: 'Protein Shake', stat: 'might', perLevel: 0.1, desc: '+10% damage. Tastes like chalk and ambition.' },
    { id: 'espresso', name: 'Triple Espresso', stat: 'haste', perLevel: 0.08, desc: '-8% weapon cooldown. Sleep is a myth.' },
    { id: 'big_energy', name: 'Big Energy', stat: 'area', perLevel: 0.1, desc: '+10% weapon area. Main character behaviour.' },
    { id: 'heelys', name: 'Light-Up Heelys', stat: 'speed', perLevel: 0.1, desc: '+10% move speed. They still light up.' },
    { id: 'xl_hoodie', name: 'XXL Hoodie', stat: 'maxhp', perLevel: 20, desc: '+20 max HP. Room for snacks inside.' },
    { id: 'chicken_soup', name: 'Grandma\'s Chicken Soup', stat: 'regen', perLevel: 0.3, desc: 'Regenerate +0.3 HP per second.' },
    { id: 'fridge_magnet', name: 'Industrial Fridge Magnet', stat: 'magnet', perLevel: 0.3, desc: '+30% pickup range. Holds up drawings too.' },
    { id: 'bubble_wrap', name: 'Bubble Wrap Armour', stat: 'armor', perLevel: 1, desc: '-1 damage taken per hit. Pop pop.' },
    { id: 'lucky_sock', name: 'Unwashed Lucky Sock', stat: 'luck', perLevel: 0.1, desc: '+10% luck: crits, drops and better choices.' },
    { id: 'participation_trophy', name: 'Participation Trophy', stat: 'growth', perLevel: 0.08, desc: '+8% XP. Everyone is a winner.' },
    { id: 'copy_paste', name: 'Ctrl+C Ctrl+V', stat: 'amount', perLevel: 0.5, desc: '+0.5 projectiles (half a shot = 50% chance of one more).' },
    { id: 'long_weekend', name: 'Long Weekend', stat: 'duration', perLevel: 0.12, desc: '+12% effect duration. Out of office.' }
  ].map(p => Object.assign({ icon: p.id, maxLevel: 5 }, p));

  // ---------------- evolutions ----------------
  // stats has the same fields as a weapon level row, plus flags the engine reads (bounce, omni, heal, follow, ...).
  const EVOLUTIONS = [
    { id: 'world_champ', name: 'Dodgeball World Champion', from: 'dodgeball', needs: 'protein_shake', kind: 'projectile', color: '#ff2a1a',
      desc: 'Giant dodgeballs that ricochet from foe to foe.',
      stats: { dmg: 34, cd: 0.55, count: 4, area: 1.5, speed: 430, pierce: 3, dur: 1.4, knock: 2, bounce: 4 } },
    { id: 'strongly_worded', name: 'Strongly Worded Squadron', from: 'paper_planes', needs: 'heelys', kind: 'projectile', color: '#ffffff',
      desc: 'A swarm of furious paper jets that never miss.',
      stats: { dmg: 36, cd: 0.8, count: 9, area: 1.3, speed: 330, pierce: 3, dur: 3.2, knock: 0.9, homing: 8 } },
    { id: 'confetti_apocalypse', name: 'Confetti Apocalypse', from: 'confetti_cannon', needs: 'copy_paste', kind: 'spread', color: '#ff4fd8',
      desc: 'Confetti in every direction. The cleaning bill is cosmic.',
      stats: { dmg: 28, cd: 0.7, count: 18, area: 1.35, speed: 380, pierce: 3, dur: 0.75, knock: 1.4, spread: 6.283, omni: 1 } },
    { id: 'bottomless_noodles', name: 'Bottomless Noodle Halo', from: 'ramen_orbit', needs: 'long_weekend', kind: 'orbit', color: '#ff3b1f',
      desc: 'Seven ramen bowls orbit forever. Refills are free.',
      stats: { dmg: 36, cd: 0.1, count: 7, area: 1.5, speed: 4.6, pierce: 99, dur: 0, knock: 2.4, radius: 92, hitCd: 0.35, permanent: 1 } },
    { id: 'toxic_positivity', name: 'Toxic Positivity', from: 'bad_vibes', needs: 'xl_hoodie', kind: 'aura', color: '#e056fd',
      desc: 'Huge aura that slows foes and heals you a little per foe hurt.',
      stats: { dmg: 26, cd: 0.3, count: 1, area: 2.0, speed: 0, pierce: 99, dur: 0, knock: 0.8, radius: 74, slow: 0.35, heal: 0.08 } },
    { id: 'restraining_order', name: 'Restraining Order Avalanche', from: 'sticky_fan_mail', needs: 'big_energy', kind: 'zone', color: '#ff3d7f',
      desc: 'Massive sticky puddles that crawl after foes and glue them in place.',
      stats: { dmg: 11, cd: 2.0, count: 4, area: 1.7, speed: 40, pierce: 99, dur: 4.5, knock: 0, radius: 50, tick: 0.4, slow: 0.65, follow: 1 } },
    { id: 'reply_all_storm', name: 'Reply-All Storm', from: 'group_chat', needs: 'espresso', kind: 'chain', color: '#a0f0ff',
      desc: 'Four chains of lightning that stun. Nobody can unsubscribe.',
      stats: { dmg: 36, cd: 0.8, count: 4, area: 1.3, speed: 0, pierce: 9, dur: 0.3, knock: 0.5, range: 170, stun: 0.35 } },
    { id: 'pipe_dream', name: 'Pipe Dream', from: 'spare_plumbing', needs: 'protein_shake', kind: 'boomerang', color: '#e8eef5',
      desc: 'Five giant pipe wrenches that boomerang through everything.',
      stats: { dmg: 40, cd: 0.95, count: 5, area: 1.8, speed: 420, pierce: 99, dur: 1.7, knock: 2.2, hitCd: 0.22 } },
    { id: 'barrelpocalypse', name: 'Barrelpocalypse', from: 'barrel_toss', needs: 'bubble_wrap', kind: 'lob', color: '#ff6a00',
      desc: 'Barrels rain in clusters and leave burning puddles.',
      stats: { dmg: 58, cd: 1.3, count: 5, area: 1.7, speed: 0, pierce: 99, dur: 0.7, knock: 3, radius: 60, range: 300, fire: 10 } },
    { id: 'laser_doom', name: 'Laser Pointer of Total Doom', from: 'laser_pointer', needs: 'lucky_sock', kind: 'beam', color: '#ff0040',
      desc: 'Four sweeping lasers that crit like crazy.',
      stats: { dmg: 46, cd: 1.0, count: 4, area: 1.5, speed: 2.2, pierce: 99, dur: 0.6, knock: 1, length: 380, width: 18, crit: 0.35, sweep: 1 } },
    { id: 'chicken_supernova', name: 'Rubber Chicken Supernova', from: 'rubber_chicken', needs: 'chicken_soup', kind: 'nova', color: '#fff36b',
      desc: 'Triple squeak-waves that flatten the horde and heal you.',
      stats: { dmg: 36, cd: 1.7, count: 3, area: 1.8, speed: 360, pierce: 99, dur: 0.5, knock: 4.5, radius: 120, heal: 4 } },
    { id: 'unpaid_overtime', name: 'Unpaid Overtime Legion', from: 'intern_army', needs: 'participation_trophy', kind: 'summon', color: '#00f5d4',
      desc: 'Seven caffeinated interns whose bonks splash nearby foes.',
      stats: { dmg: 32, cd: 0.38, count: 7, area: 1.4, speed: 260, pierce: 99, dur: 0, knock: 1, range: 360, splash: 40 } },
    { id: 'influencer_slap', name: 'Influencer Mega-Slap', from: 'selfie_stick', needs: 'big_energy', kind: 'whip', color: '#ffffff',
      desc: 'Slaps in all four directions at once. Going viral.',
      stats: { dmg: 44, cd: 0.85, count: 4, area: 1.7, speed: 0, pierce: 99, dur: 0.22, knock: 2.4, length: 140, width: 46 } },
    { id: 'pizza_party', name: 'Pizza Party Apocalypse', from: 'pizza_rain', needs: 'copy_paste', kind: 'rain', color: '#ff7b00',
      desc: 'A full catering order of falling pizzas, extra cheese.',
      stats: { dmg: 42, cd: 1.3, count: 9, area: 1.45, speed: 0, pierce: 99, dur: 0.5, knock: 1.5, radius: 44 } },
    { id: 'banana_republic', name: 'Banana Republic', from: 'banana_mines', needs: 'fridge_magnet', kind: 'mine', color: '#fff200',
      desc: 'Magnetised peels slide toward foes and blow up in big slippery blasts.',
      stats: { dmg: 62, cd: 0.9, count: 2, area: 1.7, speed: 110, pierce: 99, dur: 16, knock: 2.8, radius: 56, stun: 1.2, max: 16, seek: 1 } }
  ].map(e => Object.assign({ icon: e.id, maxLevel: 1, evo: true }, e));

  // ---------------- signature weapons (v3) ----------------
  // One per hero: [heroId, base weapon, glyph, glyph2, color, tweak, name, desc, evolution name, evolution desc, (evolution tweak)].
  // The optional 11th entry is a second tweak applied to the evolution only (v4: Mykl, Drunk White Girl).
  // The sig behaves exactly like its base (same kind, levels, evolvesWith); tweak nudges the numbers so two heroes on the same
  // base still feel different. Tweak keys: 'dmg' multiplies damage (the only real power change); '+key' adds to a stat
  // ('+count', '+pierce' (ignored when pierce is 99), '+bounce', '+slow', '+stun', '+crit', '+fire'; v4 puddle stats for spread:
  // '+puddle', '+tick', '+radius', '+pdur'; projectile fire splash: '+burn'); any other key multiplies that
  // stat where the row has it (cd, area, speed, dur, knock, radius, range, length, width, homing, spread, hitCd, max...).
  // '+count' and 'cd' are power-neutral: dmg is rescaled so dmg * count / cd stays the same (orbits: count only).
  // On top of the tweak, SIG_BASE_TRIM scales the damage of every sig on a base (balance, see below).
  // A negative knock multiplier pulls foes in (inhale, tractor beam). Glyph ids: see docs/V3_SPEC.md.
  const SIG_TABLE = [
    ['a_gokoo', 'laser_pointer', 'sun', '', '#ffb52e', { width: 1.25, dmg: 0.93 }, 'Ka-Meal-Ha-Meal Wave',
      'Cups both hands, yells for a whole episode, then fires a lunch-powered energy beam.', 'Ka-Meal-Ha-Meal Family Feast',
      'Four sweeping energy beams, each one powered by a different buffet.'],
    ['a_okay_punch', 'selfie_stick', 'star', '', '#ffe14d', { cd: 1.35, knock: 1.3, dmg: 0.8 }, 'Casual Bored Punch',
      'One lazy, heavy punch to the left and right. It is always enough, and that is the problem.', 'Seriously Consecutive Punches',
      'Bored punches in all four directions at once. Still yawning.'],
    ['a_gandalf_greige', 'sticky_fan_mail', 'iceball', 'star', '#bfe8ff', { '+slow': 0.1, dmg: 0.9 }, 'Bridge Closed Frost',
      'Drops a frosty no-entry patch under foes. It hurts and slows. Nobody passes.', 'Greige-ful Gridlock',
      'Huge frozen road closures that creep after foes and glue them in place.'],
    ['a_smugg', 'confetti_cannon', 'fireball', '', '#ff7a1a', { '+count': 1, spread: 1.15 }, 'Hoard Breath',
      'Breathes a fan of fireballs, mostly to keep people away from the gold.', 'Gold-Plated Inferno',
      'Fireballs in every direction. The mountain is now a sauna.'],
    ['a_thanoes', 'ramen_orbit', 'gem', '', '#b05cff', { '+count': 1, dmg: 1.08 }, 'Six-ish Shiny Rocks',
      'Colourful gems orbit you. Collected very, very aggressively.', 'Snap-Happy Gem Halo',
      'A permanent halo of gems. One snap and half the horde forgets lunch.'],
    ['a_seffy_roast', 'selfie_stick', 'feather', '', '#d6d6ff', { length: 1.35, width: 0.8, dmg: 0.85 }, 'Nine-Foot Overcompensation',
      'An absurdly long sword swipe. He is compensating for nothing, thank you.', 'One-Winged Feather Duster',
      'Long slashes in all four directions, in a storm of dramatic feathers.'],
    ['a_speedhog', 'spare_plumbing', 'coin', '', '#ffd700', { speed: 1.3, dur: 0.85, dmg: 0.97 }, 'Ring-a-Ding Zoomerang',
      'Flings golden rings that zip out and back way too fast. He collects them again, obviously.', 'Speed-Limit-Violating Rings',
      'Five giant rings boomerang through everything at very ticketable speeds.'],
    ['a_bonkey_kong', 'barrel_toss', 'banana', 'rock', '#ffcf3a', { '+count': 1, area: 0.92, dmg: 1.08 }, 'Banana Bunch Bombardment',
      'Lobs whole bunches of bananas that land with a thud. Organic artillery.', 'Necktie Banana Barrage',
      'Banana clusters rain down and leave smoking, slippery craters.'],
    ['a_subpar_zero', 'dodgeball', 'iceball', '', '#7fd6ff', { '+slow': 0.25, dmg: 0.9 }, 'Lukewarm Ice Ball',
      'Throws ice balls that chill foes a bit. They could be colder. He is trying.', 'Freezer-Burn Finisher',
      'Giant ice balls that ricochet and leave everything shivering.'],
    ['a_cloudy_strife', 'selfie_stick', 'dagger', '', '#9fb7d0', { width: 1.3, cd: 1.15, dmg: 0.85 }, 'Door-Sized Swing',
      'Swings a sword the size of a door. It also opens doors.', 'Over-the-Limit Door Slam',
      'Door-sword slams in all four directions. Nobody is getting in.'],
    ['a_king_browser', 'rubber_chicken', 'fireball', '', '#ff5a1a', { radius: 1.1, dmg: 0.94 }, 'Fire-Belch Belly Flop',
      'A shell-first belly flop sends a fiery ring rolling out of you.', 'Royal Spiked-Shell Supernova',
      'Triple fiery shockwaves. The castle insurance does not cover this.'],
    ['a_vegetable_prince', 'dodgeball', 'carrot', '', '#ff9933', { speed: 1.15, dmg: 0.97 }, 'Garlic Gun',
      'Fires proud, crunchy carrots at the nearest foe. Eat your vegetables.', 'Final Flash-Fried Medley',
      'Giant ricocheting carrots, flash-fried at nine thousand degrees.'],
    ['a_dork_knight', 'spare_plumbing', 'bat', '', '#4a4f6a', { speed: 1.1, dur: 0.95 }, 'Brood-a-rang',
      'Bat-shaped boomerangs, sold separately at a huge markup.', 'Overpriced Gadget Belt',
      'Five giant bat-boomerangs. Billionaire money, well wasted.'],
    ['a_irony_man', 'paper_planes', 'rocket', 'bomb', '#ff3b30', { speed: 1.2, homing: 1.1, dmg: 0.95 }, 'Self-Promoting Micro Missiles',
      'Homing mini-missiles, each one engraved with his own name.', 'Billionaire Missile Swarm',
      'A cloud of homing missiles. The press release is longer than the fight.'],
    ['a_incredible_bulk', 'rubber_chicken', 'rock', '', '#5bd16a', { knock: 1.25, cd: 1.1 }, 'Bulk Smash Quake',
      'Stomps so hard the ground ripples out in a ring of rubble.', 'Stretchy-Pants Tectonic Tantrum',
      'Triple earthquakes. The pants survive. Science cannot explain it.'],
    ['a_lord_moldymort', 'group_chat', 'skull', '', '#55ff7a', { '+pierce': 1, dmg: 0.9 }, 'Nose-Free Hex Chain',
      'A green hex that hops from foe to foe. Sniffing is optional.', 'Soul-Splitting Hex Storm',
      'Four chains of green hexes that stun. He split his soul for this.'],
    ['a_plumbo', 'dodgeball', 'fireball', '', '#ff4b2b', { '+bounce': 1, dmg: 0.9 }, 'Bouncy Flower Fireball',
      'Bouncing fireballs, picked fresh from a very suspicious flower.', 'Fire Flower Power Hour',
      'Giant fireballs that ricochet like they are late for work.'],
    ['a_tailz', 'intern_army', 'wrench', '', '#ffb347', { speed: 1.15, range: 1.1, dmg: 0.93 }, 'Spare-Part Robo Buddies',
      'Tiny propeller robots built from spare parts zip out and bonk foes.', 'Twin-Tail Drone Workshop',
      'Seven upgraded drones whose bonks splash. Warranty void.'],
    ['a_puffbelly', 'bad_vibes', 'star', '', '#ff9ccf', { radius: 1.12, knock: -0.6, dmg: 0.88 }, 'Inhale-a-Palooza',
      'A sparkly vacuum field that hurts nearby foes and slurps them closer. Chew carefully.', 'Bottomless Buffet Black Hole',
      'A huge inhale field that slows foes and heals you a little per bite.'],
    ['a_linky', 'laser_pointer', 'star', '', '#7cff6b', { length: 1.15, dmg: 0.93 }, 'Full-Health Sword Beam',
      'Every sword swing shoots a beam. Supposedly only at full health. Nobody checks.', 'Master-ish Sword Light Show',
      'Four sweeping sword beams. The pots never stood a chance.'],
    ['a_sam_u_arms', 'laser_pointer', 'plasma', '', '#ff8a1f', { cd: 1.2, width: 1.15, dmg: 0.95 }, 'Arm Cannon Charge Shot',
      'Charges up, then fires a fat plasma beam. Patience is a weapon.', 'Fully Charged Bounty Beam',
      'Four sweeping charge beams that crit like a bounty payout.'],
    ['a_master_chef', 'barrel_toss', 'grenade', 'fireball', '#6a9a44', { dur: 0.85, radius: 1.1, dmg: 0.92 }, 'Frag-ile Grenades',
      'Lobs quick grenades that explode in a big boom. Handle with oven mitts.', 'Five-Star Frag Buffet',
      'Grenade clusters served hot, with burning leftovers.'],
    ['a_fireball_ryo', 'dodgeball', 'plasma', '', '#6fc3ff', { speed: 0.8, area: 1.4, '+pierce': 1, dmg: 0.95 }, 'Had-Okay-Ken',
      'Throws a slow, chunky energy ball that punches through foes. Shouting optional.', 'Shin-Splint Had-Okay-Ken',
      'Huge energy balls that ricochet. His shins are killing him.'],
    ['a_zapachu', 'group_chat', 'lightning', '', '#ffe600', { range: 1.15, dmg: 0.94 }, 'Static Cling Bolt',
      'A cheek-powered zap that jumps between foes. Rub a balloon first.', 'Thunder-Mouse Mega Shock',
      'Four stunning chains of lightning. Every TV in town just died.'],
    ['a_narutoast', 'intern_army', 'kunai', '', '#ff8c1a', { '+count': 1 }, 'Shadow Toast Clones',
      'Loud orange clones of you charge foes and bonk them. Extra butter.', 'Thousand-Toast Clone Rush',
      'A crowd of clones whose bonks splash. Nobody can tell which one is real.'],
    ['a_stretchy_lunchy', 'selfie_stick', 'burger', '', '#e8443a', { length: 1.3, width: 0.85 }, 'Rubber-Arm Lunch Grab',
      'Stretchy punches that reach way too far, mostly to grab burgers.', 'Bottomless Rubber Buffet',
      'Stretchy punches in all four directions. The burgers are in orbit.'],
    ['a_harold_potty', 'paper_planes', 'feather', '', '#c9a26b', { '+count': 1, homing: 1.1 }, 'Owl-Mail Barrage',
      'Homing owls deliver overdue letters straight into foes.', 'Overnight Owl Express',
      'A blizzard of furious owls. Every letter is a detention slip.'],
    ['a_neck_romancer', 'intern_army', 'bone', '', '#d8d4c0', { cd: 0.85, knock: 0.8 }, 'Skeleton Crew',
      'Rattly skeleton helpers march out and bonk foes. Union rules apply.', 'Undead Union Local 404',
      'Seven skeleton workers whose bonks splash. Overtime: forever.'],
    ['a_blunder_woman', 'selfie_stick', 'chain', '', '#ffcc33', { length: 1.15, knock: 0.6, dmg: 0.95 }, 'Lasso of Slight Fibs',
      'A golden lasso cracks left and right. Foes confess to small lies.', 'Lasso of Brutal Honesty',
      'Lasso cracks in all four directions. Everyone admits everything.'],
    ['a_spider_meh', 'sticky_fan_mail', 'web', '', '#e23b3b', { '+count': 1, radius: 1.1, dmg: 1.05 }, 'Sticky Web Shooters',
      'Sprays sticky webs under foes. Homework can wait.', 'Friendly Neighbourhood Web Swamp',
      'Huge webs that crawl after foes and glue them flat.'],
    ['a_captain_americano', 'spare_plumbing', 'frisbee', '', '#3a6df0', { knock: 1.3, cd: 1.1 }, 'Foam-Shield Frisbee',
      'Throws his round shield like a frisbee. It always comes back, like heartburn.', 'Star-Spangled Ricochet Latte',
      'Five giant shields boomerang through everything. Extra foam.'],
    ['a_lullabelle', 'rubber_chicken', 'note', '', '#ffa6d8', { radius: 1.15, dmg: 0.9 }, 'Lullaby Shockwave',
      'A ring of sleepy notes rolls out and shoves foes back. Try not to yawn.', 'Encore of Eternal Naptime',
      'Triple lullaby rings that flatten the horde and soothe you.'],
    ['a_weegee', 'bad_vibes', 'ghost', '', '#5ee37a', { radius: 1.1, dmg: 0.92 }, 'Nervous Ghost Hoover',
      'A haunted vacuum field. The ghosts are more scared than he is. Barely.', 'Panic-Mode Poltergeist Vac',
      'A giant ghostly field that slows foes and heals you per scare.'],
    ['a_chomp_man', 'selfie_stick', 'candy', '', '#ffe000', { cd: 0.85, width: 1.1, dmg: 0.95 }, 'Pellet-Muncher Chomps',
      'Quick chomps to the left and right, like the maze owes him money. Pellet crumbs everywhere.', 'Bottomless Pellet Buffet',
      'Chomps in all four directions at once. The ghosts have filed a complaint.'],
    ['a_tetromino_tim', 'pizza_rain', 'dice', '', '#4fd1ff', { radius: 1.15, dmg: 0.97 }, 'Falling Block Party',
      'Blocky pieces drop from the sky onto foes. Lines not included.', 'Four-Line Clear Downpour',
      'A full screen of falling blocks. Everything clears at once.'],
    ['a_hissy_cube', 'banana_mines', 'bomb', 'fireball', '#5bd14b', { radius: 1.15, cd: 1.1 }, 'Sssurprise Party',
      'Leaves hissing green surprises behind. Foes step close, then boom.', 'Housewarming Hiss-plosion',
      'Hissing bombs slide toward foes and blow up whole neighbourhoods.'],
    ['a_steve_digg', 'barrel_toss', 'rock', 'rock', '#8a8a8a', { range: 1.15, knock: 1.2, dmg: 1.05 }, 'Cobble-Lobber',
      'Lobs freshly punched cobblestone at the crowd. Some assembly required.', 'Bedrock Bombardment',
      'Cobblestone clusters fall and leave smoking craters.'],
    ['a_chocoboi', 'rubber_chicken', 'wind', '', '#ffd84a', { cd: 0.88, speed: 1.15 }, 'Kweh-ke Quake',
      'A big-bird stomp that sends out a quick ring of dust and feathers.', 'Bird-Taxi Rush-Hour Rings',
      'Triple stomp rings. The meter is still running.'],
    ['a_slimey_blues', 'intern_army', 'slime', '', '#3d8bff', { '+count': 1, speed: 0.9 }, 'Slimy Coworkers',
      'Blue slimes bounce out and bonk foes. They never level up.', 'Slime Stack Overflow',
      'A tower of slimes whose bonks splash goo everywhere.'],
    ['a_ash_catchem', 'dodgeball', 'baseball', '', '#ff4040', { knock: 1.3, speed: 1.1, dmg: 0.96 }, 'Pocket Ball Fastball',
      'Pitches capture balls at foes. Nothing has been caught yet.', 'Master-ish Ball Curveball',
      'Huge capture balls ricochet from foe to foe.'],
    ['a_pixel_pests', 'pizza_rain', 'laser', '', '#7dff5b', { '+count': 1, radius: 0.92, dmg: 1.08 }, 'Descending Pew-Pew',
      'Pixel lasers drop from the top of the screen. Retro, but rude.', 'High-Score Bombardment',
      'A full arcade cabinet of pixel blasts from above.'],
    ['a_smash_bandicrunch', 'bad_vibes', 'wind', '', '#ff8a2b', { cd: 0.85, radius: 0.92, knock: 1.4 }, 'Spin-Cycle Tantrum',
      'Spins in place so hard that everything nearby gets whacked.', 'Crate-Smash Cyclone',
      'A huge spinning field that slows foes and heals you per whack.'],
    ['a_shellbies', 'dodgeball', 'bowling', '', '#3fb950', { '+pierce': 1, speed: 0.9, dmg: 0.9 }, 'Kicked Shell Bowling',
      'Kicks shells that bowl straight through foes. Strike!', 'Minion Shell Reunion Tour',
      'Giant shells ricochet off everything. Gutterballs are impossible.'],
    ['a_tsun_tsun', 'selfie_stick', 'heart', '', '#ff5fa2', { cd: 0.85, knock: 1.2 }, 'Not-Like-I-Care Slap',
      'Quick, furious slaps left and right. It is not like she wanted to hit you.', 'Tsundere Thunder Slaps',
      'Slaps in all four directions. Totally not blushing.'],
    ['a_background_ninjas', 'confetti_cannon', 'shuriken', '', '#9aa3b5', { '+count': 2, spread: 0.9 }, 'Unnamed Shuriken Fan',
      'A fan of throwing stars from ninjas who never got any lines.', 'Credits-Roll Shuriken Storm',
      'Shuriken in every direction. Still uncredited.'],
    ['a_frumpo', 'banana_mines', 'cake', '', '#d9a066', { cd: 0.85, radius: 0.95, dmg: 1.05 }, 'Booby-Trapped Elevenses',
      'Drops second-breakfast snacks behind him. They are not for you.', 'Second-Breakfast Minefield',
      'Snack traps slide toward foes and blow up in a shower of crumbs.'],
    ['a_gimmie_axeson', 'spare_plumbing', 'axe', '', '#c0392b', { cd: 1.15, area: 1.1, dmg: 0.97 }, 'Toss-Me-Not Axe',
      'Throws his axe and yells until it comes back. Nobody tosses him.', 'Beard-Bait Axe Tornado',
      'Five spinning axes boomerang through everything.'],
    ['a_sir_lance', 'dodgeball', 'spear', '', '#c8c8d8', { '+pierce': 2, dmg: 0.85 }, 'Lance-a-Little Javelin',
      'Throws a tiny lance that skewers a whole line of foes. Size is not everything.', 'Lance-a-Lot',
      'Giant lances that ricochet. He is still five feet tall.'],
    ['a_treasure_chomp', 'banana_mines', 'coin', 'tooth', '#ffcf40', { stun: 1.3, dmg: 0.95 }, 'Totally Real Gold Coins',
      'Leaves shiny coins behind. Greedy foes bend down, then get bitten.', 'Surprise Dental Plan',
      'Coin traps slide after foes and chomp in big blasts.'],
    ['a_leggylass', 'paper_planes', 'arrow', '', '#e8f5a0', { speed: 1.3, dmg: 0.95 }, 'Show-Off Trick Arrows',
      'Homing arrows, fired mid-flip while surfing down the stairs on a shield.', 'Elf-Shot Arrow Squadron',
      'A sky full of homing arrows. Hair still perfect.'],
    ['a_robbin', 'spare_plumbing', 'boomerang', '', '#2ecc71', { '+count': 1 }, 'Hand-Me-Down Boomerang',
      'More, smaller boomerangs his mentor did not want any more. They still come back.', 'Sidekick Spotlight Spinners',
      'A flock of giant boomerangs. Finally, top billing.'],
    ['a_deadpun', 'pizza_rain', 'taco', '', '#d63031', { '+count': 1, radius: 0.95, dmg: 1.08 }, 'Chimi-Chunga Air Drop',
      'Calls in an airstrike of tacos. He breaks the fourth wall to order them.', 'Fourth-Wall Food Truck',
      'A whole food truck of tacos rains from above. Extra hot sauce.'],
    // v6: b_dart_vapor and b_kanye_best (shop-only mythics) get their sigs from js/arsenal.js (HK.arsenal.SIGS / SIG_EVOS)
    ['b_yodel', 'bad_vibes', 'leaf', '', '#8bd17c', { radius: 1.15, dmg: 0.85 }, 'Swamp Vibes, Strong They Are',
      'A calm, swampy aura that hurts nearby foes. Meditate, you must.', 'Big Swamp Energy, Hmm',
      'A huge swamp aura that slows foes and heals you. Wise, it is.'],
    ['b_terminutter', 'confetti_cannon', 'plasma', '', '#ff3030', { speed: 1.15, spread: 0.75, dmg: 0.86 }, 'Future Shotgun',
      'A tight blast of red plasma from the future. Return policy: unstoppable.', 'Judgement-Ish Day Spray',
      'Plasma shards in every direction. The robots have unionised.'],
    ['b_godzirra', 'laser_pointer', 'lava', '', '#5cf2ff', { width: 1.3, length: 0.85, dmg: 1.05 }, 'Atomic Bad Breath',
      'A wide blue atomic breath beam. The mints did not help.', 'Downtown Demolition Breath',
      'Four sweeping atomic beams. Property values plummet.'],
    ['b_zeuss', 'pizza_rain', 'lightning', '', '#fff04d', { dur: 0.6, dmg: 0.95 }, 'Smite-From-Above',
      'Lightning bolts strike random foes almost instantly. He calls it delegating.', 'Thunderbolt Tantrum Storm',
      'A sky full of lightning bolts. Olympus is grounded.'],
    ['b_fairy_godmum', 'sticky_fan_mail', 'star', 'potion', '#ff9ff3', { dur: 1.2, radius: 1.1, dmg: 0.85 }, 'Midnight Glitter Puddle',
      'Sprinkles glitter puddles that slow foes. Everything turns back at midnight.', 'Pumpkin-Coach Glitter Flood',
      'Giant glitter puddles that chase foes down. Glass slippers optional.'],
    ['b_xeno_queen', 'intern_army', 'tooth', '', '#6d8a4a', { cd: 0.85, speed: 1.1, dmg: 1.05 }, 'Hive Hatchlings',
      'Snappy little hatchlings skitter out and bite foes. Do not pet.', 'Acid-Spit Nursery',
      'Seven hatchlings whose bites splash acid. Daycare is closed.'],
    ['b_doc_flux', 'group_chat', 'plasma', '', '#ff9f1c', { range: 1.2, dmg: 0.92 }, 'Jigga-What Arc',
      'A crackling time-circuit arc that jumps foe to foe. Requires 88 of something.', 'Paradox Power Surge',
      'Four stunning time arcs. Tomorrow\'s foes are hurt today.'],
    ['b_spook_sweepers', 'laser_pointer', 'slime', '', '#7dff3b', { width: 1.2, dur: 1.2, dmg: 0.95 }, 'Ecto-Stream Hose',
      'Backpack beams that hose foes down in green goo. Do not cross them.', 'Total Protonic Mop-Up',
      'Four sweeping goo streams. Crossing them is now company policy.'],
    ['b_count_snackula', 'paper_planes', 'bat', '', '#b0203a', { homing: 1.2, speed: 1.1, dmg: 0.92 }, 'Snack-Seeking Bats',
      'Homing bats flutter out for a midnight bite.', 'Midnight Bat Buffet',
      'A swarm of homing bats. Garlic not included.'],
    ['b_frankenbolt', 'bad_vibes', 'lightning', '', '#b4ff5a', { cd: 0.85, radius: 0.95 }, 'Jumper-Cable Static Field',
      'Crackling static zaps everything near him, fast. Do not touch the neck bolts.', 'Lightning-Rod Lullaby',
      'A huge storm field that slows foes and recharges you.'],
    ['b_robocopier', 'confetti_cannon', 'card', '', '#9fb3c8', { '+count': 1, speed: 1.1 }, 'Photocopied Paperwork Spray',
      'Fires a fan of freshly copied forms. In triplicate.', 'Collated Copy Storm',
      'Paperwork in every direction. There is toner everywhere.'],
    ['b_medusa', 'laser_pointer', 'eye', '', '#7ed957', { '+crit': 0.05, dmg: 0.92 }, 'Petrifying Side-Eye',
      'A stony glare beam that crits more. It is not personal. It is just her face.', 'Statue-Garden Stare',
      'Four sweeping stares that crit. The garden is getting crowded.'],
    ['b_minnowtaur', 'paper_planes', 'fish', '', '#5ab0ff', { speed: 0.9, knock: 1.6 }, 'Heat-Seeking Minnows',
      'Hurls homing minnows that knock foes back. Half bull, half fish, all confusion.', 'Labyrinth Fish Stampede',
      'A school of furious homing fish. Nobody finds the exit.'],
    ['b_jawsome', 'paper_planes', 'tooth', '', '#8fa7b8', { speed: 1.15, '+pierce': 1, dmg: 0.9 }, 'Heat-Seeking Chompers',
      'Sends homing sets of teeth after foes. The beach is closed.', 'Feeding-Frenzy Squadron',
      'A storm of homing chompers. The lifeguards have quit.'],
    ['b_han_soloist', 'dodgeball', 'laser', '', '#ff4444', { speed: 1.3, cd: 0.85 }, 'Shoots-First Blaster',
      'Quick blaster bolts at the nearest foe. He fired before you finished reading this.', 'Twelve-ish Parsec Quickdraw',
      'Huge ricocheting blaster bolts. He still says it was fair.'],
    ['b_prey_dator', 'spare_plumbing', 'saw', '', '#c0c0c0', { speed: 1.2, area: 0.9 }, 'Smart-ish Disc',
      'Throws a spinning disc that hunts out and back. Mostly back.', 'Trophy-Hunter Disc Storm',
      'Five giant discs. He is redecorating the trophy room.'],
    ['b_captain_smirk', 'laser_pointer', 'laser', '', '#ffd23f', { cd: 0.85, length: 0.9, dmg: 1.05 }, 'Set-to-Smirk Phaser',
      'Quick phaser shots where he faces. The dramatic pause is sold separately.', 'Dramatic... Pause... Phasers',
      'Four sweeping phasers. He... will... not... stop.'],
    ['b_chewbarka', 'dodgeball', 'arrow', '', '#a0522d', { knock: 1.6, cd: 1.15 }, 'Bow-Wow-Caster',
      'Fires heavy, fur-powered bolts that knock foes flat. RAWRGH.', 'Hairy Roar Rampage Bolts',
      'Giant ricocheting bolts. Let him win at board games.'],
    ['b_mr_spork', 'group_chat', 'star', '', '#4fa3ff', { '+stun': 0.2, dmg: 0.97 }, 'Logical Nerve-Pinch Relay',
      'A neck pinch passed from foe to foe. Highly logical. Briefly stunning.', 'Mind-Meld Mega Relay',
      'Four stunning relays. Resistance is illogical.'],
    ['b_tin_can_man', 'ramen_orbit', 'heart', '', '#c0c8d2', { radius: 1.1, dmg: 0.95 }, 'Heart-Shaped Orbit',
      'Shiny hearts circle him. None of them fit. He keeps looking.', 'Oil-Can Heart Halo',
      'Seven hearts orbit forever. He finally feels something.'],
    ['b_pharaoh_fannypack', 'sticky_fan_mail', 'poison', '', '#c9b37e', { dur: 1.2, dmg: 0.95 }, 'Curse of the Comfy Fannypack',
      'Long-lasting cursed puddles that slow foes. The fannypack stays on.', 'Bandage-Burrito Sandstorm',
      'Huge cursed puddles that drag themselves after foes. Wrapped to go.'],
    ['b_werewoof', 'selfie_stick', 'paw', '', '#8d6e63', { cd: 0.85, length: 1.1 }, 'Full-Moon Paw Swipes',
      'Quick, long-reaching paw swipes left and right. He is a good boy. Mostly.', 'Howl-o-ween Swipe Spree',
      'Paw swipes in all four directions. Somebody check the moon.'],
    ['b_big_bad_woofington', 'confetti_cannon', 'wind', '', '#c8e6ff', { knock: 1.6, spread: 1.2, dmg: 0.93 }, 'Huff-and-Puff Gust',
      'Huffs a wide gust that shoves foes over. Houses too.', 'Gale-Force Housing Crash',
      'Gusts in every direction. The housing market collapsed.'],
    ['b_blobsworth', 'sticky_fan_mail', 'slime', '', '#e84393', { radius: 1.2, dmg: 0.85 }, 'Ever-Growing Goo',
      'Plops big sticky goo under foes. It keeps getting bigger. Concerning.', 'The Goo That Ate the Town',
      'Gigantic goo puddles that ooze after foes. The town is now goo.'],
    ['b_arty_dee2', 'banana_mines', 'water', '', '#4a90e2', { '+stun': 0.3, radius: 1.05, dmg: 0.9 }, 'Emergency Oil Slick',
      'Dribbles oil slicks behind him. Foes skid, spark and pop. Beep.', 'Astro-Droid Grease Fire',
      'Self-steering oil slicks slide to foes and blow up. Boop.'],
    ['b_probe_a_lot', 'laser_pointer', 'magnet', '', '#a3ff8f', { knock: -0.5, width: 1.15, dmg: 0.92 }, 'Tractor Beam (Ouch)',
      'A green beam that zaps foes and tugs them closer for a probing.', 'Mass Abduction Beams',
      'Four sweeping tractor beams. Nobody is getting home tonight.'],
    ['b_eetee', 'paper_planes', 'candy', '', '#ffb703', { '+count': 1, speed: 0.9 }, 'Trail of Candy',
      'Homing candies fly at foes. Sweet, sticky, surprisingly painful.', 'Phone-Home Candy Swarm',
      'A cloud of homing candies. Long-distance charges apply.'],
    ['b_indiana_bones', 'dodgeball', 'rock', '', '#a1887f', { area: 1.6, speed: 0.7, '+pierce': 3, dmg: 0.85 }, 'Rolling Boulder Problem',
      'Rolls a giant, slow boulder at foes. It flattens a whole line of them.', 'Temple-Trap Avalanche',
      'Huge ricocheting boulders. Should have taken the other idol.'],
    ['b_john_mcblame', 'banana_mines', 'gem', '', '#9be7ff', { cd: 0.9, max: 1.2 }, 'Barefoot Glass Mines',
      'Leaves broken glass behind him. He learned this the hard way.', 'Skyscraper Shard Party',
      'Glass traps slide toward foes and shatter in big blasts. Happy holidays.'],
    ['b_rambrow', 'confetti_cannon', 'arrow', 'fireball', '#6b8e23', { speed: 1.25, '+pierce': 1, dmg: 0.9 }, 'Exploding-ish Arrow Fan',
      'A fan of arrows that whistle through foes. One-man-army stuff.', 'One-Man Arrow Apocalypse',
      'Arrows in every direction. The jungle filed a complaint.'],
    ['b_jack_swallow', 'barrel_toss', 'molotov', 'lava', '#ff8c00', { '+fire': 3, dmg: 0.95 }, 'Flaming Rum Molotovs',
      'Lobs flaming bottles that leave burning puddles. Shame about the rum.', 'Molotov Cocktail Party',
      'Bottle clusters rain down and set the whole beach on fire.'],
    ['b_stormtroopsies', 'confetti_cannon', 'laser', '', '#f2f2f2', { '+count': 2, spread: 1.6, dmg: 1.05 }, 'Wildly Inaccurate Blasters',
      'A massive, wobbly spray of blaster bolts. Volume over aim.', 'Still-Missing Laser Storm',
      'Blaster bolts in every direction. Statistically, some hit.'],
    ['b_mini_yuns', 'intern_army', 'banana', '', '#ffe14d', { '+count': 1, speed: 1.1, dmg: 0.95 }, 'Goggled Henchmen',
      'Tiny yellow henchmen waddle out and bonk foes for bananas.', 'Banana-Break Stampede',
      'A crowd of henchmen whose bonks splash. Nobody is supervising.'],
    ['b_dohmer', 'pizza_rain', 'donut', '', '#ff7eb6', { '+count': 1, radius: 1.05, dmg: 1.05 }, 'Donut Delivery from Above',
      'Pink frosted donuts drop onto foes. Mmm, gravity.', 'Glazed Meteor Shower',
      'A whole bakery of donuts falls from the sky. Sprinkles everywhere.'],
    ['b_scoopy_dont', 'banana_mines', 'bone', '', '#a0704b', { cd: 0.85, radius: 0.9, dmg: 1.05 }, 'Panic-Dropped Snacks',
      'Drops dog snacks while fleeing. Foes bend down to look. Boom.', 'Mystery-Van Snack Trap',
      'Snack traps slide after foes. Mystery solved: it was the snacks.'],
    ['b_spongeblob', 'bad_vibes', 'bubble', '', '#ffe74c', { cd: 0.9, radius: 1.05, dmg: 0.93 }, 'Bubble-Blowing Break',
      'A cloud of bubbles pops on everything nearby. Squeaky clean.', 'Fry-Cook Foam Party',
      'A huge bubble field that slows foes and heals you per pop.'],
    ['b_vile_e_coyote', 'pizza_rain', 'anvil', '', '#8d8d8d', { cd: 1.15, radius: 1.15 }, 'Mail-Order Anvil Drop',
      'Heavy anvils fall onto foes. For once, they miss him.', 'Bulk-Order Anvil Avalanche',
      'Nine anvils at a time. The catalogue sent him a loyalty card.'],
    ['b_bugsy_bunions', 'banana_mines', 'carrot', '', '#ff9f43', { '+count': 1, dmg: 1.1 }, 'Carrot Decoy Traps',
      'Plants tempting carrots behind him. Foes take a bite. Should have turned left.', 'Wrong-Turn Carrot Patch',
      'Carrot traps tunnel toward foes and pop in big blasts.'],
    ['b_tigaroni', 'confetti_cannon', 'cereal', '', '#ff8f1f', { cd: 0.85, spread: 0.9 }, 'Grr-anola Flake Blast',
      'A quick fan of frosted flakes. Part of a balanced, explosive breakfast.', 'Sugar-Rush Flake Storm',
      'Flakes in every direction. The milk is terrified.'],
    ['b_lucky_mcmallow', 'group_chat', 'candy', '', '#c56cf0', { '+pierce': 2, dmg: 0.92 }, 'Rainbow Marshmallow Hop',
      'Charm-shaped sparks hop from foe to foe. Shapes and colours vary.', 'Pot-of-Gold Lightning',
      'Four stunning rainbow chains. The leprechaun keeps the change.'],
    ['b_capn_crumbs', 'barrel_toss', 'cereal', 'water', '#f9ca24', { range: 1.15, dur: 1.15 }, 'Soggy Cereal Cannonball',
      'Lobs long-range cereal cannonballs that splash milk. Crunch optional.', 'Full-Broadside Breakfast',
      'Cereal clusters bombard the deck and leave burning... milk? Hot milk.'],
    ['b_snip_crinkle_plop', 'rubber_chicken', 'cereal', '', '#ffd166', { '+count': 1, dmg: 1.1 }, 'Snip-Crinkle Pop Wave',
      'Three tiny pops ring out, one after another. Listen closely.', 'Rice-Pop Sonic Boom',
      'A rapid barrage of popping rings that flatten foes and heal you.'],
    ['b_punch_bowlington', 'rubber_chicken', 'water', '', '#e74c3c', { knock: 1.3, radius: 1.1, dmg: 0.9 }, 'Wall-Crash Punch Splash',
      'Bursts through a wall and splashes fruit punch everywhere.', 'Fruit-Punch Tidal Wave',
      'Triple waves of punch. The carpet is ruined.'],
    ['b_doughford', 'ramen_orbit', 'cake', '', '#f5deb3', { area: 1.15, speed: 0.85 }, 'Crescent-Roll Orbit',
      'Big warm pastries circle him slowly. Poke one and it giggles.', 'Bottomless Bake Sale',
      'Seven pastries orbit forever, fresh from the oven.'],
    ['b_pork_chops', 'pizza_rain', 'hammer', 'rock', '#e17055', { '+count': 1, radius: 1.1, dmg: 1.05 }, 'Brick-House Air Drop',
      'Building supplies drop onto foes. Huff all you want.', 'Three-Pig Housing Boom',
      'Hammers and bricks rain down nonstop. Permits pending.'],
    ['b_gingerbread_ran', 'banana_mines', 'candy', '', '#c27c4a', { cd: 0.8, radius: 0.9, dmg: 1.08 }, 'Gumdrop Getaway Trail',
      'Drops gumdrops while running. You cannot catch him, but you can step on these.', 'Candy-Cane Chase Scene',
      'Gumdrops that chase foes and burst in sugary blasts.'],
    ['b_humpty_dumpsterfire', 'barrel_toss', 'egg', 'lava', '#fff1c1', { '+fire': 2, radius: 1.05, dmg: 0.88 }, 'Hard-Boiled Grenade',
      'Lobs eggs that crack, explode and catch fire. He relates.', 'Great-Fall Omelette Inferno',
      'Egg clusters fall from a great height and leave flaming omelettes.'],
    ['b_red_hoodie', 'dodgeball', 'pie', 'pie', '#d63031', { area: 1.2, speed: 0.9, dmg: 0.95 }, 'Picnic Pie Pitch',
      'Throws grandma\'s pies at foes. My, what big splats they make.', 'Basket of Infinite Pies',
      'Huge pies ricochet from foe to foe. Grandma is still baking.'],
    ['b_zom_bob', 'sticky_fan_mail', 'coffee', '', '#8b5a3c', { '+count': 1, dur: 1.1 }, 'Spilled Office Coffee',
      'Knocks over cold coffee puddles that slow foes. It is always Monday.', 'Endless Break-Room Flood',
      'Giant coffee floods chase foes around the office.'],
    ['b_fluffle_tribs', 'intern_army', 'paw', '', '#d4a373', { '+count': 2, speed: 1.1, dmg: 1.08 }, 'Multiplying Furballs',
      'Purring furballs roll out and nibble foes. There are more of them now.', 'Exponential Purr Storm',
      'So many furballs, and their nibbles splash. Do not feed them.'],
    ['b_dah_leeks', 'laser_pointer', 'lightning', '', '#ffd23f', { cd: 0.9, knock: 1.3 }, 'Plunger-Ray of Disapproval',
      'A zappy ray from a pepperpot. It disapproves of you specifically.', 'Ex-Terminating Plunger Storm',
      'Four sweeping plunger rays. Very shouty.'],
    // v4: Mykl (b_mykl), an original mythic (the only one). 11th entry = an extra tweak for the evolution only (bigger, faster rings that stun).
    ['b_mykl', 'rubber_chicken', 'booty', '', '#3fd28a', { '+count': 1, knock: 1.35 }, 'Booty Quake',
      'Turns around, shakes it at the horde, and the shockwaves do the rest. Two or three rumbling rings per shake, with a big shove.',
      'Richter-Scale Rumpshaker', 'Bigger, faster rumble rings that briefly stun everything they roll over. The seismographs are blushing.',
      { radius: 1.2, speed: 1.2, '+stun': 0.35 }],
    // v4: Drunk White Girl (b_becky), epic. Fewer, chunkier, shorter-range blobs in a wide cone; every blob leaves a slowing puddle
    // (puddle = puddle damage per tick as a share of dmg, radius / tick / pdur = puddle size, tick and life, slow = its slow).
    ['b_becky', 'confetti_cannon', 'slime', '', '#a8d84a',
      { '+count': -1, dur: 0.75, speed: 0.85, area: 1.35, spread: 1.4, dmg: 0.95, '+puddle': 0.35, '+slow': 0.3, '+tick': 0.5, '+radius': 24, '+pdur': 1.6 },
      'Bottomless Brunch', 'Had one too many mimosas. Aims it at the horde. Mostly. Every splat leaves a slippery puddle that slows.',
      'Bottomless Brunch: Round Two', 'A much wider spray of chunkier splats, and bigger puddles that linger. Somebody get her a water.',
      { omni: 0, spread: 0.2, '+count': -8, '+radius': 12, '+pdur': 1.2 }],
    // v4: Donald Rump (b_rump), legendary. Fireballs at the nearest foes; burn = radius of a small fire splash on every hit
    // (35% of the hit's damage to foes around it).
    ['b_rump', 'dodgeball', 'fireball', '', '#ff8a1e', { dmg: 0.85, speed: 0.92, '+burn': 34 },
      "You're Fired!", 'Points dramatically. The horde is fired. Effective immediately. Every fireball splashes a little burn around it.',
      'Tremendous Firing', 'More fireballs, and they are huge, and they explode. Tremendous explosions. Believe it.',
      { '+count': 2, area: 1.35, '+burn': 30 }]
  ];

  const BASE_W = {}, BASE_E = {};
  WEAPONS.forEach(w => { BASE_W[w.id] = w; });
  EVOLUTIONS.forEach(e => { BASE_E[e.id] = e; });
  const INT_KEYS = { count: 1, pierce: 1, max: 1, bounce: 1 };
  // Per-base damage trim for signature weapons (and their evolutions), from bot runs over all 104 heroes (4 seeds each, stage 1):
  // as a STARTING weapon some bases carry a run far more than others (untrimmed: mines/nova/spread starters won ~95%, lob/boomerang/
  // chain ~70%). Nova and lob barely respond to damage (nova's shove keeps you safe), so they stay partly apart.
  // This evens heroes out without touching the generic weapons. 1 = no trim.
  const SIG_BASE_TRIM = { rubber_chicken: 0.8, banana_mines: 0.82, confetti_cannon: 0.85, sticky_fan_mail: 0.9, ramen_orbit: 0.95, bad_vibes: 0.95,
    intern_army: 0.97, dodgeball: 0.97, paper_planes: 1, pizza_rain: 1.03, selfie_stick: 1.03, laser_pointer: 1.05, group_chat: 1.12,
    spare_plumbing: 1.12, barrel_toss: 1.15 };
  // a level row (or evolution stats) with a sig tweak applied; see the SIG_TABLE comment for the rules
  function tweakRow(row, tw, kind, trim) {
    const r = Object.assign({}, row);
    tw = tw || {};
    Object.keys(tw).forEach(key => {
      const v = tw[key];
      if (key === 'dmg') return;
      if (key[0] === '+') { const f = key.slice(1); if (f === 'pierce' && r.pierce >= 99) return; r[f] = (r[f] || 0) + v; }
      else if (typeof r[key] === 'number') r[key] *= v;
    });
    let k = (tw.dmg || 1) * (trim || 1);
    if (r.count !== row.count) k *= row.count / r.count;
    if (kind !== 'orbit' && r.cd !== row.cd) k *= r.cd / row.cd;
    r.dmg = row.dmg * k;
    Object.keys(r).forEach(f => {
      if (typeof r[f] !== 'number') return;
      r[f] = INT_KEYS[f] ? Math.max(f === 'count' ? 1 : 0, Math.round(r[f])) : f === 'dmg' ? Math.round(r[f] * 10) / 10 : Math.round(r[f] * 1000) / 1000;
    });
    return r;
  }
  function lighten(hex, k) {
    const n = parseInt(hex.slice(1), 16), c = s => Math.round(((n >> s) & 255) + (255 - ((n >> s) & 255)) * k);
    return '#' + ((1 << 24) | (c(16) << 16) | (c(8) << 8) | c(0)).toString(16).slice(1);
  }
  // what one more of this weapon is called in level-up text ("+1 molotov")
  const GLYPH_UNIT = { wind: 'gust', water: 'splash', plasma: 'blast', lightning: 'bolt', laser: 'bolt', cereal: 'flake', dice: 'block', fireball: 'fireball',
    iceball: 'ice ball', sun: 'beam', poison: 'curse', slime: 'puddle', web: 'web', coffee: 'puddle', star: 'star', bubble: 'bubble', leaf: 'leaf', ghost: 'ghost' };
  const plural = (u, n) => n === 1 ? u : u === 'fish' ? u : u === 'leaf' ? 'leaves' : /[^aeiou]y$/.test(u) ? u.slice(0, -1) + 'ies' : /(s|sh|ch|x)$/.test(u) ? u + 'es' : u + 's';
  const COUNTED = { projectile: 1, spread: 1, boomerang: 1, lob: 1, rain: 1, mine: 1, orbit: 1 };
  const KIND_UNIT = { summon: 'helper', beam: 'beam', zone: 'puddle', nova: 'ring', whip: 'swipe', chain: 'chain', aura: 'aura' };
  const SIGS = [], SIG_EVOS = [];
  SIG_TABLE.forEach(t => {
    const [hero, baseId, glyph, glyph2, color, tweak, name, desc, evoName, evoDesc, evoTweak] = t;
    const B = BASE_W[baseId], E = BASE_E[B.evolution], id = 'sig_' + hero, eid = 'sigevo_' + hero;
    SIGS.push({ id, name, desc, kind: B.kind, levels: B.levels.map(r => tweakRow(r, tweak, B.kind, SIG_BASE_TRIM[baseId])), maxLevel: 5, evolvesWith: B.evolvesWith,
      evolution: eid, color, icon: id, glyph, glyph2: glyph2 || '', sig: true, base: baseId, hero, tweak: tweak || {},
      unit: COUNTED[B.kind] ? GLYPH_UNIT[glyph] || glyph : KIND_UNIT[B.kind] });
    SIG_EVOS.push({ id: eid, name: evoName, desc: evoDesc, from: id, needs: B.evolvesWith, kind: E.kind, color: lighten(color, 0.3),
      stats: evoTweak ? tweakRow(tweakRow(E.stats, tweak, E.kind, SIG_BASE_TRIM[baseId]), evoTweak, E.kind, 1) : tweakRow(E.stats, tweak, E.kind, SIG_BASE_TRIM[baseId]), glyph, glyph2: glyph2 || '', icon: eid, maxLevel: 1, evo: true, sigevo: true, base: E.id, hero });
  });

  // ---------------- map gear (v4, docs/V4_SPEC.md) ----------------
  // 12 former stage weapons, each with a themed evolution, and 6 former stage passives. Since v5 they are part of the one shared
  // library on every stage (stageGear is kept for reference). v6: the 6 that shared a kind with another map weapon got kinds of
  // their own, so all 12 differ:
  //   decoy (possessed_mannequin)  range = taunt radius, radius = burst radius, tick, nip = contact damage multiplier, dur = life;
  //                                evolution: tags = price tags thrown on the burst.
  //   cone (steam_vent)            length, angle = half-angle (rad), tick, slow, dur; evolution: count 2 = front + back.
  //   serpent (pixel_snake)        count = starting segments, max = most segments (grows per kill), speed, radius, tick, range,
  //                                turn (rad/s); evolution: clear = explodes and restarts at max length.
  //   grab (claw_machine)          range, radius = slam radius, drop = slam damage multiplier, stun; evolution: zap = chain jumps.
  //   skip (hot_stone)             speed, hopT = s per hop, hops, radius (splash per touchdown); dur = hops x hopT;
  //                                evolution: split = small stones the last hop breaks into.
  //   vortex (tractor_beam)        range, radius, dur = pull time, pull (px/s), slow, stun; evolution: hops = crowds it moves on to.
  // The v4 row fields of the other 6 kinds (on top of dmg cd count area speed pierce dur knock):
  //   turret   count = sentries alive at once, dur = sentry life, tick = seconds between volleys, range, speed (ammo px/s),
  //            burst = ammo per volley (spread = fan angle when > 1), pierce (ammo).
  //   sweep    count = jets, speed = turn rad/s, length, width, hitCd (per foe); permanent: 1 = always on, else it sweeps for dur.
  //            knock < 0 pulls foes toward you; slow, stun.
  //   geyser   count = eruptions per volley, radius, arm = telegraph s, lift = launch s, range; cloud: 1 = lingers as a damaging
  //            cloud for dur (tick s between hits, slow).
  //   trail    radius = blob radius, dur = blob life, tick = s between hits per foe (one hit per tick across the whole trail),
  //            cd = drop check interval; fire: 1 = burning; slow.
  //   ricochet count, speed, dur = life, bounce = wall bounces, hitCd (per foe); fire = burn dmg of the puddle each bounce leaves.
  //   tether   count = links, range, dur = link life, tick, pull = reel-in px/s, slow, heal (HP per tick, capped); drop = burst
  //            damage multiplier when the link ends (radius = burst radius, stun).
  const MW = (id, name, stage, kind, glyph, glyph2, color, unit, evolvesWith, evolution, desc, rows) =>
    ({ id, name, stage, map: true, kind, glyph, glyph2, color, unit, evolvesWith, evolution, desc, levels: L(rows), icon: id, maxLevel: 5 });
  const MAP_WEAPONS = [
    MW('lawn_sprinkler', 'Lawn Sprinkler', 'cul_de_sac', 'sweep', 'sprinkler', 'water', '#4fc3ff', 'jet', 'neighbourhood_watch', 'hoa_monsoon',
      'A sprinkler jet spins around you, soaking and shoving everything. Watering ban? Never heard of it.', [
        { dmg: 11.7, cd: 1, count: 1, area: 1, speed: 2.6, pierce: 99, dur: 0, knock: 1.3, length: 125, width: 18, hitCd: 0.45, permanent: 1 },
        { dmg: 13.5, cd: 1, count: 2, area: 1, speed: 2.6, pierce: 99, dur: 0, knock: 1.3, length: 130, width: 18, hitCd: 0.45, permanent: 1 },
        { dmg: 16.2, cd: 1, count: 2, area: 1.1, speed: 2.8, pierce: 99, dur: 0, knock: 1.4, length: 135, width: 19, hitCd: 0.42, permanent: 1 },
        { dmg: 18.9, cd: 1, count: 3, area: 1.1, speed: 2.9, pierce: 99, dur: 0, knock: 1.4, length: 140, width: 20, hitCd: 0.4, permanent: 1 },
        { dmg: 22.5, cd: 1, count: 3, area: 1.2, speed: 3.0, pierce: 99, dur: 0, knock: 1.6, length: 150, width: 22, hitCd: 0.38, permanent: 1 }
      ]),
    MW('gnome_sentry', 'Garden Gnome Sentry', 'cul_de_sac', 'turret', 'gnome', 'rock', '#e0453a', 'gnome', 'espresso', 'gnome_militia',
      'Plants a garden gnome that flicks pebbles at the nearest foe. It has seen things.', [
        { dmg: 11, cd: 2.6, count: 1, area: 1, speed: 360, pierce: 1, dur: 7, knock: 0.8, tick: 0.75, range: 250, burst: 1 },
        { dmg: 12, cd: 2.5, count: 2, area: 1, speed: 360, pierce: 1, dur: 7.5, knock: 0.8, tick: 0.72, range: 255, burst: 1 },
        { dmg: 14.7, cd: 2.4, count: 2, area: 1.1, speed: 370, pierce: 2, dur: 8, knock: 0.9, tick: 0.68, range: 260, burst: 1 },
        { dmg: 16.6, cd: 2.3, count: 3, area: 1.1, speed: 380, pierce: 2, dur: 8.5, knock: 0.9, tick: 0.64, range: 270, burst: 1 },
        { dmg: 20.2, cd: 2.2, count: 3, area: 1.2, speed: 400, pierce: 3, dur: 9, knock: 1, tick: 0.6, range: 280, burst: 1 }
      ]),
    MW('soda_geyser', 'Soda Geyser', 'food_court', 'geyser', 'soda', 'bubble', '#b5651d', 'geyser', 'free_refills', 'mint_cola_eruption',
      'The ground fizzes under a foe, then a soda geyser launches it skyward. Shake well.', [
        { dmg: 24, cd: 2.4, count: 1, area: 1, speed: 0, pierce: 99, dur: 0.55, knock: 0.6, radius: 44, arm: 0.45, lift: 0.6, range: 300 },
        { dmg: 26, cd: 2.3, count: 2, area: 1, speed: 0, pierce: 99, dur: 0.55, knock: 0.6, radius: 44, arm: 0.45, lift: 0.6, range: 310 },
        { dmg: 31, cd: 2.2, count: 2, area: 1.1, speed: 0, pierce: 99, dur: 0.55, knock: 0.7, radius: 46, arm: 0.42, lift: 0.65, range: 320 },
        { dmg: 34, cd: 2.1, count: 3, area: 1.15, speed: 0, pierce: 99, dur: 0.55, knock: 0.7, radius: 48, arm: 0.4, lift: 0.7, range: 330 },
        { dmg: 40, cd: 1.95, count: 3, area: 1.25, speed: 0, pierce: 99, dur: 0.55, knock: 0.8, radius: 50, arm: 0.4, lift: 0.75, range: 340 }
      ]),
    MW('hot_sauce_trail', 'Hot Sauce Trail', 'food_court', 'trail', 'hotsauce', 'fireball', '#ff4a1c', 'trail', 'heelys', 'ghost_pepper_highway',
      'You leak extra-hot sauce wherever you run. Anything following you regrets it.', [
        { dmg: 8, cd: 0.12, count: 1, area: 1, speed: 0, pierce: 99, dur: 1.6, knock: 0, radius: 20, tick: 0.36, fire: 1 },
        { dmg: 9, cd: 0.12, count: 1, area: 1.05, speed: 0, pierce: 99, dur: 1.8, knock: 0, radius: 21, tick: 0.34, fire: 1 },
        { dmg: 12, cd: 0.12, count: 1, area: 1.1, speed: 0, pierce: 99, dur: 2.0, knock: 0, radius: 22, tick: 0.33, fire: 1 },
        { dmg: 13, cd: 0.11, count: 1, area: 1.15, speed: 0, pierce: 99, dur: 2.2, knock: 0, radius: 24, tick: 0.31, fire: 1, slow: 0.1 },
        { dmg: 16, cd: 0.1, count: 1, area: 1.25, speed: 0, pierce: 99, dur: 2.4, knock: 0, radius: 26, tick: 0.3, fire: 1, slow: 0.15 }
      ]),
    MW('possessed_mannequin', 'Possessed Mannequin', 'haunted_mall', 'decoy', 'mannequin', 'card', '#d9c7b8', 'mannequin', 'mall_walker_sneakers', 'clearance_sale_uprising',
      'Props up a haunted mannequin that every nearby foe has to go and stare at. Then it bursts in a blast of price tags.', [
        { dmg: 23.5, cd: 4.0, count: 1, area: 1, speed: 0, pierce: 99, dur: 3.5, knock: 2, range: 150, radius: 70, tick: 0.5, nip: 0.2 },
        { dmg: 26.5, cd: 3.8, count: 1, area: 1, speed: 0, pierce: 99, dur: 3.7, knock: 2, range: 160, radius: 72, tick: 0.5, nip: 0.2 },
        { dmg: 32, cd: 3.6, count: 2, area: 1.05, speed: 0, pierce: 99, dur: 3.9, knock: 2.1, range: 165, radius: 76, tick: 0.5, nip: 0.2 },
        { dmg: 36.5, cd: 3.4, count: 2, area: 1.1, speed: 0, pierce: 99, dur: 4.1, knock: 2.2, range: 175, radius: 80, tick: 0.48, nip: 0.22 },
        { dmg: 44, cd: 3.2, count: 3, area: 1.15, speed: 0, pierce: 99, dur: 4.3, knock: 2.4, range: 185, radius: 86, tick: 0.45, nip: 0.25 }
      ]),
    MW('ghost_tether', 'Ghost Tether', 'haunted_mall', 'tether', 'lantern', 'ghost', '#9ff0d8', 'link', 'long_weekend', 'poltergeist_conga',
      'Your lantern chains a nearby foe with a spirit link that drains it and drags it closer. Spooky, but in a cosy way.', [
        { dmg: 7, cd: 2.6, count: 1, area: 1, speed: 0, pierce: 99, dur: 2.5, knock: 0, range: 200, tick: 0.3, pull: 22, slow: 0.25 },
        { dmg: 8, cd: 2.5, count: 2, area: 1, speed: 0, pierce: 99, dur: 2.6, knock: 0, range: 205, tick: 0.3, pull: 22, slow: 0.25 },
        { dmg: 9, cd: 2.4, count: 2, area: 1.1, speed: 0, pierce: 99, dur: 2.8, knock: 0, range: 215, tick: 0.28, pull: 24, slow: 0.3 },
        { dmg: 10, cd: 2.3, count: 3, area: 1.1, speed: 0, pierce: 99, dur: 2.9, knock: 0, range: 225, tick: 0.28, pull: 26, slow: 0.3 },
        { dmg: 12, cd: 2.2, count: 3, area: 1.2, speed: 0, pierce: 99, dur: 3.0, knock: 0, range: 235, tick: 0.26, pull: 28, slow: 0.35 }
      ]),
    MW('space_junk', 'Space Junk Ricochet', 'space_dump', 'ricochet', 'satellite', '', '#a9b4c2', 'satellite', 'zero_g_boots', 'kessler_pinball',
      'Hurls a busted satellite that pinballs off the edges of the screen. Somebody else will clean it up.', [
        { dmg: 15, cd: 1.8, count: 1, area: 1, speed: 300, pierce: 99, dur: 3.5, knock: 1.4, bounce: 3, hitCd: 0.5 },
        { dmg: 17, cd: 1.75, count: 2, area: 1, speed: 305, pierce: 99, dur: 3.6, knock: 1.4, bounce: 3, hitCd: 0.5 },
        { dmg: 20, cd: 1.7, count: 2, area: 1.1, speed: 315, pierce: 99, dur: 3.8, knock: 1.5, bounce: 4, hitCd: 0.48 },
        { dmg: 23, cd: 1.65, count: 3, area: 1.15, speed: 325, pierce: 99, dur: 4.0, knock: 1.5, bounce: 4, hitCd: 0.46 },
        { dmg: 27, cd: 1.55, count: 3, area: 1.25, speed: 335, pierce: 99, dur: 4.2, knock: 1.6, bounce: 5, hitCd: 0.45 }
      ]),
    MW('tractor_beam', 'Tractor Beam', 'space_dump', 'vortex', 'magnet', 'laser', '#7dff9b', 'beam', 'fridge_magnet', 'alien_abduction',
      'A UFO beam marks a spot in the crowd, sucks every foe there into the middle, then zaps the whole pile. Abduct responsibly.', [
        { dmg: 26, cd: 3.0, count: 1, area: 1, speed: 0, pierce: 99, dur: 1.2, knock: 0.6, range: 260, radius: 70, pull: 120, slow: 0.3, stun: 0.4 },
        { dmg: 30, cd: 2.9, count: 1, area: 1.03, speed: 0, pierce: 99, dur: 1.2, knock: 0.6, range: 265, radius: 72, pull: 125, slow: 0.3, stun: 0.4 },
        { dmg: 34, cd: 2.8, count: 2, area: 1.06, speed: 0, pierce: 99, dur: 1.2, knock: 0.7, range: 270, radius: 75, pull: 130, slow: 0.32, stun: 0.45 },
        { dmg: 40, cd: 2.65, count: 2, area: 1.1, speed: 0, pierce: 99, dur: 1.2, knock: 0.7, range: 280, radius: 80, pull: 140, slow: 0.34, stun: 0.45 },
        { dmg: 46, cd: 2.5, count: 2, area: 1.15, speed: 0, pierce: 99, dur: 1.2, knock: 0.8, range: 290, radius: 86, pull: 150, slow: 0.36, stun: 0.5 }
      ]),
    MW('hot_stone', 'Hot Stone Massage', 'volcano_spa', 'skip', 'rock', 'lava', '#ff7a3d', 'stone', 'cucumber_eye_mask', 'deep_tissue_eruption',
      'Skips scalding spa stones across the ground at foes. Every hop lands with a little sizzle. Very relaxing. For you.', [
        { dmg: 14, cd: 1.7, count: 1, area: 1, speed: 260, pierce: 99, dur: 0.84, knock: 0.8, hops: 3, hopT: 0.28, radius: 30 },
        { dmg: 16, cd: 1.65, count: 2, area: 1, speed: 260, pierce: 99, dur: 0.84, knock: 0.8, hops: 3, hopT: 0.28, radius: 30 },
        { dmg: 19, cd: 1.6, count: 2, area: 1.05, speed: 270, pierce: 99, dur: 1.12, knock: 0.9, hops: 4, hopT: 0.28, radius: 32 },
        { dmg: 21, cd: 1.55, count: 3, area: 1.1, speed: 270, pierce: 99, dur: 1.12, knock: 0.9, hops: 4, hopT: 0.28, radius: 34 },
        { dmg: 25, cd: 1.45, count: 3, area: 1.15, speed: 280, pierce: 99, dur: 1.12, knock: 1, hops: 4, hopT: 0.28, radius: 36 }
      ]),
    MW('steam_vent', 'Steam Vent', 'volcano_spa', 'cone', 'steam', 'water', '#e8f4ff', 'vent', 'xl_hoodie', 'sauna_apocalypse',
      'Blasts a cone of scalding sauna steam at the crowd in front of you. It stews them and shoves them away.', [
        { dmg: 15.5, cd: 2.4, count: 1, area: 1, speed: 0, pierce: 99, dur: 1.2, knock: 1.2, length: 130, angle: 0.45, tick: 0.25, slow: 0.2 },
        { dmg: 17, cd: 2.3, count: 1, area: 1, speed: 0, pierce: 99, dur: 1.3, knock: 1.2, length: 135, angle: 0.45, tick: 0.25, slow: 0.2 },
        { dmg: 20.5, cd: 2.2, count: 1, area: 1.05, speed: 0, pierce: 99, dur: 1.4, knock: 1.3, length: 145, angle: 0.5, tick: 0.25, slow: 0.22 },
        { dmg: 24, cd: 2.1, count: 1, area: 1.1, speed: 0, pierce: 99, dur: 1.5, knock: 1.3, length: 150, angle: 0.5, tick: 0.24, slow: 0.25 },
        { dmg: 29, cd: 2.0, count: 1, area: 1.15, speed: 0, pierce: 99, dur: 1.7, knock: 1.4, length: 160, angle: 0.55, tick: 0.23, slow: 0.3 }
      ]),
    MW('pixel_snake', 'Pixel Snake', 'retro_arcade', 'serpent', 'pixel', '', '#39ff5a', 'segment', 'extra_life_coin', 'high_score_serpent',
      'A blocky pixel snake slithers off to hunt on its own. Every foe it finishes adds a segment, and every segment bonks. Do not eat yourself.', [
        { dmg: 9, cd: 1, count: 3, area: 1, speed: 170, pierce: 99, dur: 0, knock: 1, max: 8, radius: 12, tick: 0.5, range: 260, turn: 4 },
        { dmg: 10.5, cd: 1, count: 3, area: 1, speed: 175, pierce: 99, dur: 0, knock: 1, max: 9, radius: 12.5, tick: 0.5, range: 265, turn: 4 },
        { dmg: 13, cd: 1, count: 4, area: 1.05, speed: 185, pierce: 99, dur: 0, knock: 1.1, max: 10, radius: 13, tick: 0.48, range: 270, turn: 4.2 },
        { dmg: 14, cd: 1, count: 4, area: 1.1, speed: 195, pierce: 99, dur: 0, knock: 1.1, max: 11, radius: 14, tick: 0.46, range: 280, turn: 4.4 },
        { dmg: 17, cd: 1, count: 5, area: 1.15, speed: 205, pierce: 99, dur: 0, knock: 1.2, max: 12, radius: 15, tick: 0.44, range: 290, turn: 4.6 }
      ]),
    MW('claw_machine', 'Claw Machine', 'retro_arcade', 'grab', 'claw', 'joystick', '#ff4fd8', 'claw', 'lucky_sock', 'rigged_claw',
      'A prize claw drops on the toughest foe nearby, hauls it up and spikes it into the crowd. Rigged? Never.', [
        { dmg: 13.5, cd: 2.8, count: 1, area: 1, speed: 0, pierce: 99, dur: 0, knock: 1.5, range: 240, radius: 52, drop: 2, stun: 0.5 },
        { dmg: 15.5, cd: 2.7, count: 1, area: 1.03, speed: 0, pierce: 99, dur: 0, knock: 1.5, range: 245, radius: 54, drop: 2, stun: 0.5 },
        { dmg: 18, cd: 2.6, count: 2, area: 1.06, speed: 0, pierce: 99, dur: 0, knock: 1.6, range: 250, radius: 56, drop: 2, stun: 0.6 },
        { dmg: 20.5, cd: 2.5, count: 2, area: 1.1, speed: 0, pierce: 99, dur: 0, knock: 1.6, range: 260, radius: 60, drop: 2.1, stun: 0.6 },
        { dmg: 24.5, cd: 2.35, count: 3, area: 1.15, speed: 0, pierce: 99, dur: 0, knock: 1.7, range: 270, radius: 64, drop: 2.2, stun: 0.7 }
      ])
  ];
  const MAP_PASSIVES = [
    { id: 'neighbourhood_watch', name: 'Neighbourhood Watch', stage: 'cul_de_sac', stat: 'area', perLevel: 0.05, stat2: 'magnet', perLevel2: 0.12,
      desc: '+5% area, +12% pickup range. Nosy neighbours see everything.' },
    { id: 'free_refills', name: 'Free Refills', stage: 'food_court', stat: 'haste', perLevel: 0.04, stat2: 'regen', perLevel2: 0.15,
      desc: '-4% cooldown, regenerate +0.15 HP/s. The cup is bottomless.' },
    { id: 'mall_walker_sneakers', name: 'Mall-Walker Sneakers', stage: 'haunted_mall', stat: 'speed', perLevel: 0.05, stat2: 'armor', perLevel2: 0.5,
      desc: '+5% move speed, -0.5 damage taken per hit. Orthopaedic and proud.' },
    { id: 'zero_g_boots', name: 'Zero-G Boots', stage: 'space_dump', stat: 'duration', perLevel: 0.06, stat2: 'amount', perLevel2: 0.2,
      desc: '+6% effect duration, +0.2 projectiles. Everything floats a bit longer.' },
    { id: 'cucumber_eye_mask', name: 'Cucumber Eye Mask', stage: 'volcano_spa', stat: 'regen', perLevel: 0.12, stat2: 'luck', perLevel2: 0.05,
      desc: 'Regenerate +0.12 HP/s, +5% luck. Deeply refreshed.' },
    { id: 'extra_life_coin', name: 'Extra Life Coin', stage: 'retro_arcade', stat: 'might', perLevel: 0.04, stat2: 'growth', perLevel2: 0.04,
      desc: '+4% damage, +4% XP. Insert coin to continue.' }
  ].map(p => Object.assign({ icon: p.id, maxLevel: 5, map: true }, p));
  // ---------------- effect passives (v6, docs/V6_SPEC.md 1c) ----------------
  // Each does something no stat can (the engine hooks it by `effect`). v / v2 = the numbers at levels 1..5; `text` is the
  // level-up line ({v} {v2} = the number, {v%} {v2%} = as a percent). desc = the level-1 card text (numbers included).
  const EP = (id, name, v, v2, desc, text) => ({ id, name, effect: id, v, v2: v2 || null, desc, text, icon: id, maxLevel: 5, perk: true });
  const EFFECT_PASSIVES = [
    EP('cactus_suit', 'Cactus Onesie', [8, 12, 16, 21, 27], [0.5, 0.45, 0.4, 0.36, 0.32],
      'Foes that touch you take 8 damage (once every 0.5 s each). Hugs are now a weapon.', 'Thorns: {v} damage to foes that touch you, every {v2} s'),
    EP('vampire_fangs', 'Plastic Vampire Fangs', [0.01, 0.015, 0.02, 0.025, 0.03], [0.6, 0.9, 1.2, 1.6, 2],
      'Heal 1% of the damage you deal (up to 0.6 HP per second). They glow in the dark.', 'Heal {v%} of damage dealt, up to {v2} HP/s'),
    EP('lucky_penny', 'Lucky Penny', [0.3, 0.36, 0.42, 0.5, 0.6], [32, 36, 40, 45, 52],
      'Critical hits explode for 30% of their damage around the foe. Heads you win, tails they lose.', 'Crits explode for {v%} of their damage (radius {v2})'),
    EP('snack_pockets', 'Snack Pockets', [0.25, 0.4, 0.55, 0.7, 0.9], [1.3, 1.5, 1.7, 1.9, 2.2],
      'Heal snacks heal 25% more and drop 1.3x as often. Every pocket has a pocket.', 'Heal snacks heal +{v%} and drop {v2}x as often'),
    EP('second_wind', 'Second Wind', [3, 3, 3.5, 3.5, 4], [90, 78, 66, 56, 45],
      'Dropping below 30% HP gives you a 3 s shield. Recharges in 90 s. Deep breaths.', 'Below 30% HP: a {v} s shield, recharges in {v2} s'),
    EP('adrenaline', 'Adrenaline Rush', [0.2, 0.28, 0.36, 0.45, 0.55], null,
      'Up to +20% damage the lower your HP gets (full bonus near 0 HP). Panic, but productive.', 'Up to +{v%} damage the lower your HP'),
    EP('hype_man', 'Hype Man', [0.02, 0.025, 0.03, 0.035, 0.04], [0.12, 0.17, 0.22, 0.27, 0.32],
      '+2% damage for every 50 combo, up to +12%. Resets when your combo breaks. "LET\'S GOOO!"', '+{v%} damage per 50 combo, up to +{v2%}'),
    EP('bounty_hunter', 'Bounty Hunter', [1.6, 2.2, 2.8, 3.4, 4], [2, 3, 4, 5, 6],
      'Elites drop chests 1.6x as often and their coins are worth +2 gold. Wanted: everyone.', 'Elites: chests {v}x as often, coins +{v2} gold'),
    EP('overclock', 'Overclocked', [6, 5, 4, 3, 2], null,
      'Every 6th attack of each weapon hits for double damage. Warranty void.', 'Every {vth} attack of each weapon deals double damage'),
    EP('momentum', 'Momentum', [0.1, 0.15, 0.2, 0.25, 0.3], [2, 2, 1.8, 1.6, 1.4],
      'Up to +10% damage while you keep moving (builds over 2 s, fades when you stop). Never skip leg day.', 'Up to +{v%} damage while moving (full after {v2} s)'),
    EP('chill_aura', 'Air Conditioner', [0.15, 0.2, 0.25, 0.3, 0.35], [90, 100, 110, 120, 132],
      'Foes within 90 px of you move 15% slower. Somebody set it to arctic.', 'Foes within {v2} px move {v%} slower'),
    EP('sugar_rush', 'Sugar Rush', [0.1, 0.13, 0.16, 0.2, 0.25], [1.2, 1.4, 1.6, 1.8, 2],
      'Picking up XP gems gives +10% move speed for 1.2 s. Zoom.', 'Gems give +{v%} move speed for {v2} s'),
    EP('thick_skull', 'Thick Skull', [0.05, 0.08, 0.11, 0.14, 0.18], null,
      'A 5% chance to completely block a hit. Nothing up there to hurt anyway.', '{v%} chance to completely block a hit'),
    EP('glass_cannon', 'Glass Cannon', [0.18, 0.26, 0.34, 0.42, 0.5], [0.12, 0.16, 0.2, 0.25, 0.3],
      '+18% damage, but -12% max HP. Downside included, handle with care.', '+{v%} damage, but -{v2%} max HP (downside!)'),
    EP('treasure_map', 'Treasure Map', [1.4, 1.7, 2, 2.4, 2.8], [1, 1, 1, 1, 1],
      'Landmarks claim 1.4x faster and every chest gives one more pick. X marks the snack.', 'Landmarks claim {v}x faster, chests give +{v2} pick'),
    EP('overtime', 'Overtime', [0.12, 0.18, 0.24, 0.3, 0.38], null,
      'Your Super charges 12% faster. Clocking out is for quitters.', 'Super charges {v%} faster'),
    EP('piggy_bank', 'Piggy Bank', [1, 1.5, 2, 2.5, 3], null,
      'Earn interest: +1 gold for every 100 kills from now on. Compound violence.', '+{v} gold for every 100 kills'),
    EP('phoenix_feather', 'Phoenix Feather', [200, 235, 270, 305, 340], [0.5, 0.6, 0.7, 0.8, 1],
      'Comes with one spare life. When you revive, a fiery blast clears foes within 200 px. Smells like burnt chicken.', 'On revive: a fiery blast clears foes within {v} px, and you get back up with {v2%} HP')
  ];
  const ME = (id, name, from, needs, kind, color, desc, stats) => {
    const B = MAP_WEAPONS.find(w => w.id === from);
    return { id, name, from, needs, kind, color, desc, stats, stage: B.stage, glyph: B.glyph, glyph2: B.glyph2, unit: B.unit, map: true, icon: id, maxLevel: 1, evo: true };
  };
  const MAP_EVOLUTIONS = [
    ME('hoa_monsoon', 'HOA-Approved Monsoon', 'lawn_sprinkler', 'neighbourhood_watch', 'sweep', '#9be3ff',
      'Five high-pressure jets spin around you, blasting foes back and slowing them. Fully within code.',
      { dmg: 29.7, cd: 1, count: 5, area: 1.45, speed: 3.2, pierce: 99, dur: 0, knock: 2, length: 155, width: 26, hitCd: 0.34, permanent: 1, slow: 0.25 }),
    ME('gnome_militia', 'Gnome Home Defense League', 'gnome_sentry', 'espresso', 'turret', '#ff6b5e',
      'Five battle-hardened gnomes fire double pebble bursts that punch through. The lawn is theirs now.',
      { dmg: 25.8, cd: 1.6, count: 5, area: 1.35, speed: 430, pierce: 3, dur: 10, knock: 1.1, tick: 0.45, range: 300, burst: 2, spread: 0.18 }),
    ME('mint_cola_eruption', 'Mint-and-Cola Supereruption', 'soda_geyser', 'free_refills', 'geyser', '#e8a25a',
      'Six huge fizzing eruptions per burst that launch everything sky-high. Do not try this at home.',
      { dmg: 52, cd: 1.5, count: 6, area: 1.5, speed: 0, pierce: 99, dur: 0.6, knock: 1, radius: 52, arm: 0.38, lift: 0.9, range: 360 }),
    ME('ghost_pepper_highway', 'Ghost Pepper Highway', 'hot_sauce_trail', 'heelys', 'trail', '#ff2a00',
      'A wide, long-burning lane of ghost-pepper sauce that slows and scorches. Run laps.',
      { dmg: 23, cd: 0.09, count: 1, area: 1.5, speed: 0, pierce: 99, dur: 3.2, knock: 0, radius: 26, tick: 0.25, fire: 1, slow: 0.25 }),
    ME('clearance_sale_uprising', 'Clearance Sale Uprising', 'possessed_mannequin', 'mall_walker_sneakers', 'decoy', '#fff0e0',
      'Four mannequins pull the whole crowd in, then burst into rings of razor-sharp price tags. Everything must go.',
      { dmg: 53, cd: 2.6, count: 4, area: 1.3, speed: 0, pierce: 99, dur: 4.5, knock: 2.6, range: 210, radius: 96, tick: 0.45, nip: 0.3, tags: 12 }),
    ME('poltergeist_conga', 'Poltergeist Conga Line', 'ghost_tether', 'long_weekend', 'tether', '#c8fff0',
      'Six spirit chains drain foes, drag them into a conga line and heal you a little per tick.',
      { dmg: 15, cd: 1.6, count: 6, area: 1.35, speed: 0, pierce: 99, dur: 3.5, knock: 0, range: 270, tick: 0.24, pull: 34, slow: 0.45, heal: 0.06 }),
    ME('kessler_pinball', 'Kessler Syndrome Pinball', 'space_junk', 'zero_g_boots', 'ricochet', '#d8e2f0',
      'Six huge chunks of orbital debris ricochet around the screen for ages. Space traffic control has resigned.',
      { dmg: 34, cd: 1.3, count: 6, area: 1.5, speed: 360, pierce: 99, dur: 5, knock: 2, bounce: 8, hitCd: 0.4 }),
    ME('alien_abduction', 'Unscheduled Alien Abduction', 'tractor_beam', 'fridge_magnet', 'vortex', '#b6ffc6',
      'Two abduction beams suck up a crowd, zap it, then hop to the next crowd. Three stops per trip. Nobody gets home tonight.',
      { dmg: 54, cd: 2.0, count: 2, area: 1.3, speed: 0, pierce: 99, dur: 1.0, knock: 0.9, range: 300, radius: 95, pull: 190, slow: 0.45, stun: 0.6, hops: 3 }),
    ME('deep_tissue_eruption', 'Deep-Tissue Magma Massage', 'hot_stone', 'cucumber_eye_mask', 'skip', '#ffb067',
      'Four molten stones skip into the crowd, and on their last hop each one shatters into three smaller stones that keep skipping. Book a second session.',
      { dmg: 34, cd: 1.1, count: 4, area: 1.3, speed: 300, pierce: 99, dur: 1.04, knock: 1.2, hops: 4, hopT: 0.26, radius: 40, split: 3 }),
    ME('sauna_apocalypse', 'Sauna Mode: Apocalypse', 'steam_vent', 'xl_hoodie', 'cone', '#ffffff',
      'Twin steam blasts out front and out back, stewing everything until it can barely move. The hoodie stays on.',
      { dmg: 34, cd: 1.4, count: 2, area: 1.3, speed: 0, pierce: 99, dur: 2.0, knock: 1.6, length: 185, angle: 0.6, tick: 0.22, slow: 0.5 }),
    ME('high_score_serpent', 'High-Score Mega Serpent', 'pixel_snake', 'extra_life_coin', 'serpent', '#9dff6b',
      'A mega snake that grows with every bonk. At full length it clears the line: every segment explodes and it starts over. New high score!',
      { dmg: 21, cd: 1, count: 6, area: 1.3, speed: 240, pierce: 99, dur: 0, knock: 1.6, max: 18, radius: 17, tick: 0.4, range: 320, turn: 5, clear: 2 }),
    ME('rigged_claw', 'Totally-Not-Rigged Claw', 'claw_machine', 'lucky_sock', 'grab', '#ff9cf0',
      'Three rigged claws snatch the toughest foes and spike them into the crowd, and every slam shorts out in a chain of sparks. Every play wins!',
      { dmg: 31, cd: 1.8, count: 3, area: 1.3, speed: 0, pierce: 99, dur: 0, knock: 1.9, range: 290, radius: 72, drop: 2.5, stun: 0.9, zap: 5 })
  ];
  const STAGE_GEAR = {};
  MAP_WEAPONS.forEach(w => { (STAGE_GEAR[w.stage] = STAGE_GEAR[w.stage] || { weapons: [], passives: [] }).weapons.push(w.id); });
  MAP_PASSIVES.forEach(p => { (STAGE_GEAR[p.stage] = STAGE_GEAR[p.stage] || { weapons: [], passives: [] }).passives.push(p.id); });
  const NO_GEAR = { weapons: [], passives: [] };
  // { weapons: [ids] (weapon 1, weapon 2), passives: [ids] } offered in level-ups on this stage only (unknown stage: none). Do not mutate.
  const stageGear = stageId => STAGE_GEAR[stageId] || NO_GEAR;

  // ---------------- lookups ----------------
  const MAP = {};
  WEAPONS.forEach(w => { MAP[w.id] = w; });
  PASSIVES.forEach(p => { MAP[p.id] = p; });
  EVOLUTIONS.forEach(e => { MAP[e.id] = e; });
  SIGS.forEach(w => { MAP[w.id] = w; });
  SIG_EVOS.forEach(e => { MAP[e.id] = e; });
  MAP_WEAPONS.forEach(w => { MAP[w.id] = w; });
  MAP_PASSIVES.forEach(p => { MAP[p.id] = p; });
  MAP_EVOLUTIONS.forEach(e => { MAP[e.id] = e; });
  EFFECT_PASSIVES.forEach(p => { MAP[p.id] = p; });
  // v6: js/arsenal.js (loaded after this file) adds 27 weapons + evolutions. They are found through addDefs (if arsenal calls it)
  // or, lazily, straight from HK.arsenal.WEAPONS / EVOLUTIONS (re-indexed whenever those lists grow).
  // HK.arsenal.SIGS / SIG_EVOS (the shop-only heroes' signature weapons) win over any same-id entry here: one source per sig.
  function addDefs(list, override) { (list || []).forEach(d => { if (d && d.id && (override || !MAP[d.id])) MAP[d.id] = d; }); }
  let arsN = -1;
  function arsenalIndex() {
    const A = HK.arsenal; if (!A) return;
    const len = l => (l ? l.length : 0), n = len(A.WEAPONS) + len(A.EVOLUTIONS) + len(A.SIGS) + len(A.SIG_EVOS);
    if (n === arsN) return;
    arsN = n; addDefs(A.SIGS, true); addDefs(A.SIG_EVOS, true); addDefs(A.WEAPONS); addDefs(A.EVOLUTIONS);
  }
  const get = id => (arsenalIndex(), MAP[id]) || null; // arsenalIndex is a cheap length check once indexed
  const isSig = id => { const d = get(id); return !!(d && (d.sig || d.sigevo)); };
  // a hero's own signature weapon (null for unknown ids)
  const sigOf = heroId => get('sig_' + heroId);
  const isWeapon = id => { const d = get(id); return !!(d && (d.levels || d.evo)); };
  const isPassive = id => { const d = get(id); return !!(d && (d.stat || d.effect)); };
  // stats of a weapon slot at a given level (evolutions ignore level)
  function stats(id, level) {
    const d = get(id); if (!d) return null;
    if (d.evo) return d.stats;
    return d.levels[Math.max(0, Math.min(d.levels.length - 1, (level | 0) - 1))];
  }
  const UNIT = { dodgeball: 'ball', paper_planes: 'plane', confetti_cannon: 'shot', ramen_orbit: 'bowl', bad_vibes: 'aura', sticky_fan_mail: 'puddle',
    group_chat: 'chain', spare_plumbing: 'wrench', barrel_toss: 'barrel', laser_pointer: 'laser', rubber_chicken: 'ring', intern_army: 'intern',
    selfie_stick: 'slap', pizza_rain: 'pizza', banana_mines: 'peel' };
  // human-readable "what changes at this level" (at most 3 items)
  // an effect passive's line for a level: {v} {v2} numbers, {v%} {v2%} percents, {vth} an ordinal ("4th")
  const fmtNum = x => String(Math.round(x * 100) / 100);
  const ordinal = n => n + (n % 10 === 1 && n % 100 !== 11 ? 'st' : n % 10 === 2 && n % 100 !== 12 ? 'nd' : n % 10 === 3 && n % 100 !== 13 ? 'rd' : 'th');
  function perkText(d, level) {
    const i = Math.max(0, Math.min(4, (level | 0) - 1)), v = d.v[i], v2 = d.v2 ? d.v2[i] : 0;
    return d.text.replace(/\{(v2?)(%|th)?\}/g, (m, k, f) => { const x = k === 'v2' ? v2 : v; return f === '%' ? Math.round(x * 100) + '%' : f === 'th' ? ordinal(x) : fmtNum(x); });
  }
  // the numbers of an effect passive at a level: { v, v2 } (null for other ids)
  function perkValues(id, level) {
    const d = get(id); if (!d || !d.effect) return null;
    const i = Math.max(0, Math.min(4, (level | 0) - 1));
    return { v: d.v[i], v2: d.v2 ? d.v2[i] : 0 };
  }
  function levelText(id, level) {
    const d = get(id); if (!d || d.evo) return d ? d.desc : '';
    if (d.effect) return level <= 1 ? d.desc : perkText(d, level);
    if (d.stat) return d.desc;
    if (level <= 1) return d.desc;
    const a = stats(id, level - 1), b = stats(id, level), out = [];
    const u = d.unit || UNIT[d.base || d.id] || 'shot', nc = b.count - a.count;
    if (nc > 0) out.push('+' + nc + ' ' + plural(u, nc));
    if (b.dmg > a.dmg) out.push('+' + Math.round((b.dmg / a.dmg - 1) * 100) + '% damage');
    if (b.pierce > a.pierce && b.pierce < 99) { const np = b.pierce - a.pierce; out.push('+' + np + (d.kind === 'chain' ? ' jump' + (np > 1 ? 's' : '') : ' pierce')); }
    if ((b.splash || 0) > (a.splash || 0)) out.push(a.splash ? 'bigger splash' : 'bonks now splash');
    if ((b.slow || 0) > (a.slow || 0)) out.push('slows more');
    if ((b.crit || 0) > (a.crit || 0)) out.push('+crit');
    if (b.area > a.area) out.push('+' + Math.round((b.area / a.area - 1) * 100) + '% area');
    if (b.cd < a.cd) out.push('-' + Math.round((1 - b.cd / a.cd) * 100) + '% cooldown');
    if ((b.stun || 0) > (a.stun || 0)) out.push('longer slip');
    if ((b.hops || 0) > (a.hops || 0)) out.push('+' + (b.hops - a.hops) + ' hop');
    if (d.kind === 'serpent' && b.max > a.max) out.push('grows longer');
    if (b.dur > a.dur && d.kind !== 'mine' && d.kind !== 'skip') out.push('lasts longer');
    return out.length ? out.slice(0, 3).join(', ') : 'Stronger';
  }

  // ---------------- hero kits ----------------
  const ROLE = {
    tank: { hp: 150, speed: 104, weapons: ['rubber_chicken', 'ramen_orbit', 'bad_vibes', 'banana_mines'], bonus: { armor: 1 } },
    melee: { hp: 125, speed: 118, weapons: ['selfie_stick', 'spare_plumbing', 'dodgeball', 'rubber_chicken'], bonus: { might: 0.08 } },
    ranged: { hp: 100, speed: 120, weapons: ['dodgeball', 'confetti_cannon', 'laser_pointer', 'paper_planes'], bonus: { haste: 0.05 } },
    support: { hp: 112, speed: 118, weapons: ['bad_vibes', 'ramen_orbit', 'intern_army', 'sticky_fan_mail'], bonus: { regen: 0.25 } },
    siege: { hp: 115, speed: 108, weapons: ['barrel_toss', 'pizza_rain'], bonus: { area: 0.08 } },
    swarm: { hp: 105, speed: 124, weapons: ['intern_army', 'rubber_chicken', 'confetti_cannon'], bonus: { amount: 0.25 } },
    assassin: { hp: 90, speed: 138, weapons: ['paper_planes', 'spare_plumbing', 'banana_mines', 'selfie_stick'], bonus: { speed: 0.08 } }
  };
  // ability kind -> [preferred start weapon or null, innate bonus]
  const ABILITY = {
    heal: [null, { regen: 0.3 }], freeze: ['sticky_fan_mail', { area: 0.08 }], slow: ['sticky_fan_mail', { duration: 0.1 }],
    charge: [null, { speed: 0.08 }], summon: ['intern_army', { amount: 0.25 }], volley: ['confetti_cannon', { amount: 0.25 }],
    stomp: ['rubber_chicken', { area: 0.1 }], rage: [null, { might: 0.1 }], aura: ['bad_vibes', { area: 0.1 }],
    snipe: ['laser_pointer', { luck: 0.15 }], blink: [null, { speed: 0.1 }], stun: ['group_chat', { haste: 0.06 }],
    pull: [null, { magnet: 0.3 }], clone: [null, { amount: 0.25 }], shield: [null, { armor: 1 }], taunt: [null, { maxhp: 20 }],
    lifesteal: [null, { regen: 0.3 }], explode: ['barrel_toss', { might: 0.08 }], energy: ['group_chat', { haste: 0.06 }],
    drain: [null, { growth: 0.08 }], revive: [null, { revive: 1 }], fear: [null, { speed: 0.08 }]
  };
  const RAR = { common: 1, rare: 1.2, epic: 1.4, legendary: 1.7, mythic: 1.9 };
  const RAR_HP = { common: 0, rare: 5, epic: 10, legendary: 15, mythic: 20 };
  function hash(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  const kitCache = {};
  // ---------------- v6: rarity means something ----------------
  /* Every hero gets four 1-10 ratings: fame (popularity), power, speed and skill. Each rarity owns a band of the scale and the
     bands never overlap, so every rating of a higher-rarity hero is >= the same rating of any lower-rarity hero. The role decides
     where in the band a hero sits (tanks: power, assassins: speed, ranged: skill...). Max HP comes from power, move speed from
     speed, bonus damage from skill. */
  const RATING_BAND = { common: [2, 4], rare: [4, 5.8], epic: [5.8, 7.4], legendary: [7.4, 9], mythic: [9.4, 10] };
  const ROLE_POS = { // [power, speed, skill] position inside the rarity band, 0..1
    tank: [1, 0.1, 0.3], melee: [0.8, 0.55, 0.5], support: [0.55, 0.5, 0.6], siege: [0.6, 0.25, 0.7],
    swarm: [0.35, 0.8, 0.45], ranged: [0.3, 0.65, 0.9], assassin: [0.1, 1, 0.85] };
  const RARITY_REASON = {
    common: 'Background regulars. Not famous, not fast, but they show up for every fight.',
    rare: 'Local favourites: a bit tougher, a bit quicker, and people know their name.',
    epic: 'Fan favourites: strong, fast and recognised everywhere they go.',
    legendary: 'Icons. Everybody knows them, and they hit, move and soak damage like it.',
    mythic: 'One of a kind. Stronger, faster, more skilled and more famous than anyone else.' };
  const ratingCache = {};
  function heroRatings(charId) {
    if (ratingCache[charId]) return ratingCache[charId];
    const c = (HK.cards && HK.cards.byId && HK.cards.byId(charId)) || { id: String(charId || 'hero'), role: 'melee', rarity: 'common' };
    const band = RATING_BAND[c.rarity] || RATING_BAND.common, pos = ROLE_POS[c.role] || ROLE_POS.melee;
    const h = hash('rate|' + c.id), jit = k => (((h >>> (k * 8)) & 255) / 255 - 0.5) * 0.24;
    const at = (p, k) => { const q = Math.max(0, Math.min(1, p + jit(k))); return Math.round((band[0] + (band[1] - band[0]) * q) * 10) / 10; };
    const r = { fame: at(0.5, 3), power: at(pos[0], 0), speed: at(pos[1], 1), skill: at(pos[2], 2) };
    r.total = Math.round((r.fame + r.power + r.speed + r.skill) * 10) / 10;
    r.rarity = c.rarity; r.reason = RARITY_REASON[c.rarity] || RARITY_REASON.common;
    ratingCache[charId] = r;
    return r;
  }
  const hpFromPower = p => Math.round(80 + p * 11);        // common ~102-124 ... legendary ~161-179, mythic 183-190
  const speedFromRating = v => Math.round(96 + v * 5.2);   // common ~106-117 ... legendary ~134-143, mythic 145-148
  const mightFromSkill = v => Math.round((v - 3) * 0.015 * 100) / 100; // common -0.02..+0.02 ... mythic ~+0.1
  function heroKit(charId) {
    if (kitCache[charId]) return kitCache[charId];
    const c = (HK.cards && HK.cards.byId && HK.cards.byId(charId)) || { id: String(charId || 'hero'), role: 'melee', rarity: 'common', ability: null, speed: 45 };
    const role = ROLE[c.role] || ROLE.melee;
    const ab = c.ability && ABILITY[c.ability.kind];
    const h = hash(String(c.id));
    // v3: every hero starts with its own signature weapon; the old role/ability pick is the fallback for unknown ids
    let start = get('sig_' + c.id) ? 'sig_' + c.id : ab && ab[0];
    if (!start) {
      const p = c.look && c.look.prop;
      if (p === 'bomb') start = 'barrel_toss';
      else if (p === 'banana') start = 'banana_mines';
      else if (p === 'pizza') start = 'pizza_rain';
      else if (p === 'whip') start = 'selfie_stick';
      else if (p === 'phone') start = 'group_chat';
      else if ((p === 'blaster' || p === 'bow') && c.role !== 'tank') start = h % 2 ? 'dodgeball' : 'laser_pointer';
      else start = role.weapons[h % role.weapons.length];
    }
    const mult = RAR[c.rarity] || 1;
    const src = (ab && ab[1]) || role.bonus, bonus = {};
    Object.keys(src).forEach(k => {
      const v = src[k] * (k === 'revive' ? 1 : mult);
      bonus[k] = k === 'armor' || k === 'maxhp' ? Math.round(v) : k === 'revive' ? 1 : Math.round(v * 100) / 100;
    });
    // v6: HP, speed and a damage bonus come from the hero's ratings (rarity bands), not from the role alone
    const rt = heroRatings(c.id);
    bonus.might = Math.round(((bonus.might || 0) + mightFromSkill(rt.skill)) * 100) / 100;
    const kit = { startWeapon: start, bonus, hp: hpFromPower(rt.power), speed: speedFromRating(rt.speed), role: c.role, ratings: rt };
    if (!c.shopOnly || start === 'sig_' + c.id) kitCache[charId] = kit; // a shop hero's arsenal sig may not be loaded yet
    return kit;
  }
  // ---------------- hero supers ----------------
  // One signature super per hero. The type comes from the character's ability kind (or its role when it has none);
  // the name is hand-written per hero. power scales the super's damage/heal with rarity. The engine (HK.run.useSuper)
  // does the rest; see the header of js/survivor.js for what each type does and the R.fx records it leaves.
  const SUPERS = [
    { id: 'nova', name: 'Shockwave', color: '#ffd23f', desc: 'A screen-wide shockwave that flattens the horde and shoves survivors far back.' },
    { id: 'dash', name: 'Triple Dash', color: '#ff7b2a', desc: 'Three lightning dashes where you steer. Invulnerable, and everything on the path gets bowled over.' },
    { id: 'freeze', name: 'Big Chill', color: '#7fdcff', desc: 'Freezes every foe on screen solid for 3.5 s, then shatters them for more damage.' },
    { id: 'barrage', name: 'Barrage', color: '#ff4fd8', desc: '40 homing bolts over 2 s, each one bursting on impact.' },
    { id: 'heal', name: 'Second Wind', color: '#5dff8a', desc: 'Heal half your HP, get a short shield, and drain life from every foe nearby.' },
    { id: 'rage', name: 'Frenzy', color: '#ff3b3b', desc: 'A roar that blasts foes back, then 6 s of double damage, double fire rate, extra speed and half damage taken.' },
    { id: 'army', name: 'Clone Army', color: '#4ecdc4', desc: 'Six mini copies of you drop in with a slam and brawl for 8 s.' },
    { id: 'vortex', name: 'Vortex', color: '#9b5de5', desc: 'Sucks every foe on screen into one point, holds them there, then detonates the pile.' },
    { id: 'bubble', name: 'Bubble Fortress', color: '#6fe3ff', desc: 'A bursting bubble blasts foes away, then 5 s of invulnerability in a bubble that hurts and repels.' },
    { id: 'choke', name: 'Force Choke', color: '#b23cff', desc: 'Grips every foe on screen: they float up helpless, take heavy damage for 3 s, then drop stunned.' }
  ].map(s => Object.assign({ icon: 'super_' + s.id }, s));
  const SUPER_MAP = {};
  SUPERS.forEach(s => { SUPER_MAP[s.id] = s; });
  const SUPER_BY_KIND = {
    stomp: 'nova', explode: 'nova', aura: 'nova', charge: 'dash', blink: 'dash',
    freeze: 'freeze', slow: 'freeze', stun: 'freeze', fear: 'freeze', volley: 'barrage', snipe: 'barrage', energy: 'barrage',
    heal: 'heal', lifesteal: 'heal', drain: 'heal', revive: 'heal', rage: 'rage', summon: 'army', clone: 'army',
    pull: 'vortex', taunt: 'vortex', shield: 'bubble', choke: 'choke'
  };
  const SUPER_BY_ROLE = { tank: 'bubble', melee: 'nova', ranged: 'barrage', support: 'heal', swarm: 'army', siege: 'vortex', assassin: 'dash' };
  const SUPER_POWER = { common: 1, rare: 1.15, epic: 1.3, legendary: 1.5, mythic: 1.65 };
  // hero id -> signature super name (parody puns, no lines lifted from the source works)
  const SUPER_NAMES = {
    a_gokoo: 'Over-Nine-Thousand Yell', a_okay_punch: 'Three Punches, Zero Effort', a_gandalf_greige: 'Bridge Closed for Maintenance',
    a_smugg: 'Hoarder\'s Hailstorm', a_thanoes: 'Gauntlet Spa Day', a_seffy_roast: 'Overcompensating Sword Spin',
    a_speedhog: 'Ring-Hoarder Zoomies', a_bonkey_kong: 'Necktie Ground Pound', a_subpar_zero: 'Ice Cube Tray of Doom',
    a_cloudy_strife: 'Door-Sized Sword Sprint', a_king_browser: 'Spiked Shell Belly Flop', a_vegetable_prince: 'Prince of All Salads Rush',
    a_dork_knight: 'Overpriced Gadget Freeze', a_irony_man: 'Mini-Missile Monologue', a_incredible_bulk: 'Stretchy Purple Pants Quake',
    a_lord_moldymort: 'Nose-Free Life Siphon', a_plumbo: 'Wrench Tornado', a_tailz: 'Double-Tail Propeller Gust',
    a_puffbelly: 'Bottomless Buffet Inhale', a_linky: 'Pottery Vendetta Spin', a_sam_u_arms: 'Arm Cannon Overtime',
    a_master_chef: 'Five-Course Grenade Buffet', a_fireball_ryo: 'Headband Hurry-Up Kick', a_zapachu: 'Static Cling Overload',
    a_narutoast: 'Way Too Many Me\'s', a_stretchy_lunchy: 'Rubber Arm Group Hug', a_harold_potty: 'Detention Charm',
    a_neck_romancer: 'Skeleton Crew Call-In', a_blunder_woman: 'Lasso of Mild Honesty', a_spider_meh: 'Web of Inconvenience',
    a_captain_americano: 'Double-Shot Foam Shield', a_lullabelle: 'Mandatory Nap Time', a_weegee: 'Panic Attack Shockwave',
    a_chomp_man: 'Power Pellet Binge', a_tetromino_tim: 'Four-Line Safe Room', a_hissy_cube: 'Hiss-and-Boom Housewarming',
    a_steve_digg: 'Cobblestone Hailstorm', a_chocoboi: 'Bird Taxi Rush Hour', a_slimey_blues: 'Level-One Slime Union',
    a_ash_catchem: 'Every Pocket at Once', a_pixel_pests: 'Descending Formation Party', a_smash_bandicrunch: 'Crate-Smash Tornado Run',
    a_shellbies: 'Minion Shell Reunion', a_tsun_tsun: 'Not-Like-I-Care Tantrum', a_background_ninjas: 'Unnamed Extras Ambush',
    a_frumpo: 'Second-Breakfast Dash', a_gimmie_axeson: 'Beard-Bait Battle Cry', a_sir_lance: 'Overconfident Tiny Twirl',
    a_treasure_chomp: 'Surprise, It\'s Teeth', a_leggylass: 'Show-Off Arrow Shower', a_robbin: 'Sidekick Spotlight Burst',
    a_deadpun: 'Fourth-Wall Band-Aid',
    b_dart_vapor: 'Asthmatic Force Choke', b_kanye_best: 'Mic Drop', b_yodel: 'Swamp Wave, Unleash I Shall', b_terminutter: 'Chrome Skeleton Reboot',
    b_godzirra: 'Atomic Belly Flop', b_zeuss: 'Thunderbolt Tantrum', b_fairy_godmum: 'Midnight Pumpkin Patch-Up',
    b_xeno_queen: 'Hive Daycare Rush', b_doc_flux: 'Paradox Pinball Barrage', b_spook_sweepers: 'Ecto-Slime Mop-Up',
    b_count_snackula: 'Midnight Snack Attack', b_frankenbolt: 'Jumper Cable Pick-Me-Up', b_robocopier: 'Photocopied Precinct',
    b_medusa: 'Bad Hair Day Stare', b_minnowtaur: 'Labyrinth Shortcut Charge', b_jawsome: 'Land Shark Belly Slide',
    b_han_soloist: 'Shoots-First Spree', b_prey_dator: 'Invisible Trophy Run', b_captain_smirk: 'Dramatic... Pause... Shockwave',
    b_chewbarka: 'Hairy Roar Rampage', b_mr_spork: 'Highly Logical Freeze', b_tin_can_man: 'Oil Can Safe Space',
    b_pharaoh_fannypack: 'Bandage Burrito Wrap', b_werewoof: 'Full Moon Howl-o-ween', b_big_bad_woofington: 'Reverse Huff-and-Puff',
    b_blobsworth: 'Spin-Off Blobs', b_arty_dee2: 'Beep-Boop Force Bubble', b_probe_a_lot: 'Tractor Beam Abduction',
    b_eetee: 'Glowy Finger First Aid', b_indiana_bones: 'Whip-Crack Round-Up', b_john_mcblame: 'Barefoot Bait-and-Switch',
    b_rambrow: 'One-Man Fireworks Show', b_jack_swallow: 'Tipsy Pirate Stumble', b_stormtroopsies: 'Squad That Always Misses',
    b_mini_yuns: 'Banana Break Stampede', b_dohmer: 'All-You-Can-Eat Donut Break', b_scoopy_dont: 'Scaredy-Dog Panic Blast',
    b_spongeblob: 'Fry-Cook Bubble Blower', b_vile_e_coyote: 'Mail-Order Mega Boom', b_bugsy_bunions: 'Wrong-Turn Tunnel Dash',
    b_tigaroni: 'Sugar Rush Frenzy', b_lucky_mcmallow: 'Marshmallow Meteor Shower', b_capn_crumbs: 'Soggy Cereal Shockwave',
    b_snip_crinkle_plop: 'Triple Rice Pop Blast', b_punch_bowlington: 'Fruit Punch Whirlpool', b_doughford: 'Giggly Dough Cushion',
    b_pork_chops: 'Three-Pig Housing Project', b_gingerbread_ran: 'Can\'t-Catch-Me Cookie Sprint', b_humpty_dumpsterfire: 'Great Fall Splatter',
    b_red_hoodie: 'Picnic Basket Barrage', b_zom_bob: 'Brain Break Lunch Hour', b_fluffle_tribs: 'Exponential Purr-liferation',
    b_dah_leeks: 'Pepperpot Plunger Freeze', b_mykl: 'The Encore', b_becky: 'Last Call', b_rump: 'Mass Layoffs'
  };
  // the ability kind as written in the char files: HK.cards drops kinds it does not know as battle abilities (e.g. 'choke'),
  // but the super still follows them
  function rawAbilityKind(id) {
    const L = [HK.charsA, HK.charsB, HK.charsX];
    for (let i = 0; i < L.length; i++) if (Array.isArray(L[i])) for (let j = 0; j < L[i].length; j++) {
      const c = L[i][j]; if (c && c.id === id) return c.ability && c.ability.kind || '';
    }
    return '';
  }
  const superCache = {};
  // -> { type, name, desc, power, color, icon }
  function heroSuper(charId) {
    if (superCache[charId]) return superCache[charId];
    const c = (HK.cards && HK.cards.byId && HK.cards.byId(charId)) || { id: String(charId || 'hero'), role: 'melee', rarity: 'common', ability: null };
    const type = (c.ability && SUPER_BY_KIND[c.ability.kind]) || SUPER_BY_KIND[rawAbilityKind(c.id)] || SUPER_BY_ROLE[c.role] || 'nova';
    const T = SUPER_MAP[type];
    const out = { type, name: SUPER_NAMES[c.id] || T.name, desc: T.desc, power: SUPER_POWER[c.rarity] || 1, color: T.color, icon: T.icon };
    superCache[charId] = out;
    return out;
  }
  const getSuper = id => SUPER_MAP[id] || null;

  // short description of a bonus object, e.g. "+10% damage, +1 armour"
  function bonusText(b) {
    const pc = v => Math.round(v * 100) + '%';
    const T = { might: v => '+' + pc(v) + ' damage', haste: v => '-' + pc(v) + ' cooldown', area: v => '+' + pc(v) + ' area',
      speed: v => '+' + pc(v) + ' speed', maxhp: v => '+' + v + ' max HP', regen: v => '+' + v + ' HP/s', magnet: v => '+' + pc(v) + ' pickup range',
      armor: v => '+' + v + ' armour', luck: v => '+' + pc(v) + ' luck', growth: v => '+' + pc(v) + ' XP', amount: v => '+' + v + ' projectiles',
      duration: v => '+' + pc(v) + ' duration', revive: () => '1 extra revive' };
    return Object.keys(b || {}).map(k => (T[k] ? T[k](b[k]) : k)).join(', ');
  }

  const api = { WEAPONS, PASSIVES, EVOLUTIONS, MAP_WEAPONS, MAP_PASSIVES, MAP_EVOLUTIONS, EFFECT_PASSIVES, addDefs, perkValues, stageGear, SIGS, SIG_EVOS, SIG_BASE_TRIM, SUPERS, sigOf, isSig, heroKit, heroRatings, RARITY_REASON, RATING_BAND, heroSuper, getSuper, get, stats, isWeapon, isPassive, levelText, bonusText, MAX_WEAPONS: 6, MAX_PASSIVES: 6 };
  HK.weapons = api;
  if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
