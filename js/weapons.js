/* Mashup Mayhem: Survivors - weapon, passive and evolution data + hero kits. Data only, no DOM, no sound.
   Weapon level rows are cumulative (row i = the stats at level i+1). Units: dmg per hit, cd seconds, area = size multiplier,
   speed px/s (or rad/s for orbits), dur seconds, pierce = enemies a shot can hit, knock = knockback strength.
   Ids are stable: icons and saves key off them. */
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

  // ---------------- lookups ----------------
  const MAP = {};
  WEAPONS.forEach(w => { MAP[w.id] = w; });
  PASSIVES.forEach(p => { MAP[p.id] = p; });
  EVOLUTIONS.forEach(e => { MAP[e.id] = e; });
  const get = id => MAP[id] || null;
  const isWeapon = id => !!(MAP[id] && (MAP[id].levels || MAP[id].evo));
  const isPassive = id => !!(MAP[id] && MAP[id].stat);
  // stats of a weapon slot at a given level (evolutions ignore level)
  function stats(id, level) {
    const d = MAP[id]; if (!d) return null;
    if (d.evo) return d.stats;
    return d.levels[Math.max(0, Math.min(d.levels.length - 1, (level | 0) - 1))];
  }
  const UNIT = { dodgeball: 'ball', paper_planes: 'plane', confetti_cannon: 'shot', ramen_orbit: 'bowl', bad_vibes: 'aura', sticky_fan_mail: 'puddle',
    group_chat: 'chain', spare_plumbing: 'wrench', barrel_toss: 'barrel', laser_pointer: 'laser', rubber_chicken: 'ring', intern_army: 'intern',
    selfie_stick: 'slap', pizza_rain: 'pizza', banana_mines: 'peel' };
  // human-readable "what changes at this level" (at most 3 items)
  function levelText(id, level) {
    const d = MAP[id]; if (!d || d.evo) return d ? d.desc : '';
    if (d.stat) return d.desc;
    if (level <= 1) return d.desc;
    const a = stats(id, level - 1), b = stats(id, level), out = [];
    const u = UNIT[d.id] || 'shot', nc = b.count - a.count;
    if (nc > 0) out.push('+' + nc + ' ' + u + (nc > 1 ? 's' : ''));
    if (b.dmg > a.dmg) out.push('+' + Math.round((b.dmg / a.dmg - 1) * 100) + '% damage');
    if (b.pierce > a.pierce && b.pierce < 99) { const np = b.pierce - a.pierce; out.push('+' + np + (d.kind === 'chain' ? ' jump' + (np > 1 ? 's' : '') : ' pierce')); }
    if ((b.splash || 0) > (a.splash || 0)) out.push(a.splash ? 'bigger splash' : 'bonks now splash');
    if ((b.slow || 0) > (a.slow || 0)) out.push('slows more');
    if ((b.crit || 0) > (a.crit || 0)) out.push('+crit');
    if (b.area > a.area) out.push('+' + Math.round((b.area / a.area - 1) * 100) + '% area');
    if (b.cd < a.cd) out.push('-' + Math.round((1 - b.cd / a.cd) * 100) + '% cooldown');
    if ((b.stun || 0) > (a.stun || 0)) out.push('longer slip');
    if (b.dur > a.dur && d.kind !== 'mine') out.push('lasts longer');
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
  const RAR = { common: 1, rare: 1.2, epic: 1.4, legendary: 1.7 };
  const RAR_HP = { common: 0, rare: 5, epic: 10, legendary: 15 };
  function hash(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  const kitCache = {};
  function heroKit(charId) {
    if (kitCache[charId]) return kitCache[charId];
    const c = (HK.cards && HK.cards.byId && HK.cards.byId(charId)) || { id: String(charId || 'hero'), role: 'melee', rarity: 'common', ability: null, speed: 45 };
    const role = ROLE[c.role] || ROLE.melee;
    const ab = c.ability && ABILITY[c.ability.kind];
    const h = hash(String(c.id));
    let start = ab && ab[0];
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
    if (c.rarity === 'epic' || c.rarity === 'legendary') {
      const extra = c.rarity === 'legendary' ? 0.08 : 0.04;
      bonus.might = Math.round(((bonus.might || 0) + extra) * 100) / 100;
    }
    const spd = Math.max(-12, Math.min(12, ((+c.speed || 45) - 45) * 0.4));
    const kit = { startWeapon: start, bonus, hp: role.hp + (RAR_HP[c.rarity] || 0), speed: Math.round(role.speed + spd), role: c.role };
    kitCache[charId] = kit;
    return kit;
  }
  // short description of a bonus object, e.g. "+10% damage, +1 armour"
  function bonusText(b) {
    const pc = v => Math.round(v * 100) + '%';
    const T = { might: v => '+' + pc(v) + ' damage', haste: v => '-' + pc(v) + ' cooldown', area: v => '+' + pc(v) + ' area',
      speed: v => '+' + pc(v) + ' speed', maxhp: v => '+' + v + ' max HP', regen: v => '+' + v + ' HP/s', magnet: v => '+' + pc(v) + ' pickup range',
      armor: v => '+' + v + ' armour', luck: v => '+' + pc(v) + ' luck', growth: v => '+' + pc(v) + ' XP', amount: v => '+' + v + ' projectiles',
      duration: v => '+' + pc(v) + ' duration', revive: () => '1 extra revive' };
    return Object.keys(b || {}).map(k => (T[k] ? T[k](b[k]) : k)).join(', ');
  }

  const api = { WEAPONS, PASSIVES, EVOLUTIONS, heroKit, get, stats, isWeapon, isPassive, levelText, bonusText, MAX_WEAPONS: 6, MAX_PASSIVES: 6 };
  HK.weapons = api;
  if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
