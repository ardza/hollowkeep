/* Mashup Mayhem: Survivors - v6 arsenal: 27 extra weapons with their own kinds (see docs/V6_SPEC.md section 1b), plus the
   signature weapons of the two shop-only mythic heroes. Loads after js/weapons.js and before js/survivor.js. Headless: no DOM.

   Data (HK.arsenal):
     WEAPONS (27; lib: true, arsenal: true): { id, name, kind, color, unit, evolvesWith, evolution, desc, levels (5 cumulative
       rows), icon: id, maxLevel: 5, glyph: '', glyph2: '' }.
     EVOLUTIONS (27): { id, name, from, needs, kind (= its weapon's kind), color, desc, stats, unit, icon: id, maxLevel: 1, evo: true }.
     SIGS / SIG_EVOS (2 each): signature weapons in the weapons.js SIGS / SIG_EVOS shape (sig: true / sigevo: true, hero, base =
       its own id: they behave like no generic weapon, arsenal: true, tweak: {}).
   weapons.js indexes these lists itself (HK.weapons.get / stats / isWeapon / sigOf). If it ever does not, install() below wraps
   those accessors. levelText is always routed here for these items (it knows their extra numbers).
   Kinds register with HK.run.registerKind, or HK._kindQueue before the engine has loaded.

   Shot fields per kind follow docs/V6_SPEC.md section 3. Notes beyond the spec:
     every kind: S.w / S.weapon / S.slot / S.color / S.evo come from the slot (newShot); glyph '' (arsenal weapons have none).
     leap      phase 0 airborne (z > 0, x,y follow the hero), phase 1 landed ring (evolved: r grows to maxR = aftershock).
     sticky    r = bomb size (small), maxR = pop radius, n = generation (0 = thrown by you, 1+ = passed on by a popped foe).
     chalk     i = 0: the live drawing (pts/n, phase 1 = fill flash); i = 1 (evolved): a finished painting left on the ground
               (pts/n polygon, phase 1, fades over life).
     stasis    phase 1 = it has rung (burst), fading out.
     cannon    i = ball index in a volley.
     swarm     phase 0 = hunting/stinging target, phase 2 = flying home.
     bubble    phase 0 = flying, 1 = holding foes (hits = captive uids), i = 1 for the evolution's mini bubbles.
     cage      r shrinks while phase === 1 (maxR = full half-size).
     echo      elem = source kind; the other fields are a copy of the source shot (so it can be drawn like it); i = echo
               generation (evolved echoes echo again). delay 1 s (not drawn while delay > 0).
     tide      (sig_b_kanye_best, a booming 808 bass ring) a full ring centred on the hero (x,y follow him): r = current radius,
               len = start radius (r0), maxR = full radius (rMax), wid = crest thickness, phase 0 rolling out / 1 rolling back in,
               progress t/life. Evolved: 2 rings, the second has delay 0.4.
     saber     (sig_b_dart_vapor) a spinning laser sword at x,y: ang = spin angle, len = blade length, phase 0 flying out on a
               curve, 1 hovering and spinning on its target, 2 flying back; tx,ty = where it is headed (target, or the hero).
   Sparks / popcorn bits / reflected or deflected bullets / served balls are ordinary 'projectile' or 'spread' shots of the
   slot (glyph ''); lightning (kite, static) is ordinary 'chain' shots (pts, n).
   Enemy flags go through the engine's K.fling / K.bubble / K.cage (E.flung + flingDmg for bowling ball, racket and lasso
   flings; E.bubbled for bubble gun captives; E.caged = the cage shot for mime box captives, cleared when the box closes).
   Without those helpers the arsenal falls back to its own handling (crash splash for flung foes); bubbles and cages also
   pin their captives themselves. Hostile bullets (kind 'eshot' / 'orb') caught by the mirror ball, the racket or the evolved
   saber are retired (life = t) and come back as the slot's own 'projectile' shots. */
(function (root) {
  'use strict';
  const HK = (root.HK = root.HK || {});
  const TAU = Math.PI * 2;
  const L = rows => rows.map(r => Object.assign({}, r));

  // ======================================================================== data
  // row fields: dmg, cd, count, area, speed, pierce, dur, knock like every weapon, plus the kind's own numbers (see each kind).
  // note: optional extra text for levelText.
  const DEFS = [
    // ---------------------------------------------------------------- leap: radius (landing ring), air (s airborne), speed (forward hop px/s), stun; evo: quake (aftershock radius x), quakeDmg
    ['pogo_stick', 'Pogo Stick Stomp', 'leap', '#ff9f1c', 'bounce', 'zero_g_boots',
      'Boing! You hop over trouble and land on it. Untouchable mid-air, unbearable on landing.', [
        { dmg: 30, cd: 2.4, count: 1, area: 1, speed: 70, pierce: 99, dur: 0, knock: 1.6, radius: 62, air: 0.42, stun: 0 },
        { dmg: 35, cd: 2.3, count: 1, area: 1.1, speed: 75, pierce: 99, dur: 0, knock: 1.7, radius: 64, air: 0.42, stun: 0 },
        { dmg: 40, cd: 2.2, count: 2, area: 1.1, speed: 80, pierce: 99, dur: 0, knock: 1.8, radius: 64, air: 0.4, stun: 0 },
        { dmg: 47, cd: 2.1, count: 2, area: 1.2, speed: 85, pierce: 99, dur: 0, knock: 1.9, radius: 66, air: 0.4, stun: 0.3, note: 'landings stun' },
        { dmg: 56, cd: 2.0, count: 2, area: 1.3, speed: 90, pierce: 99, dur: 0, knock: 2, radius: 68, air: 0.4, stun: 0.4 }
      ], 'pogo_quake', 'Pogo-Quake 9000', '#ffbf00',
      'Every landing cracks the ground into a rolling aftershock that stuns. Seismologists hate this one weird trick.',
      { dmg: 70, cd: 1.9, count: 2, area: 1.5, speed: 95, pierce: 99, dur: 0, knock: 2.4, radius: 68, air: 0.4, stun: 0.8, quake: 2.4, quakeDmg: 0.6 }],
    // ---------------------------------------------------------------- yoyo: dur (out and back s), range (string), radius (yo-yo), hitCd, string (dmg share)
    ['yo_yo', 'Yo-Yo Trick Shot', 'yoyo', '#3ad0ff', 'yo-yo', 'long_weekend',
      'Walks the dog. The dog is your enemies\' faces. The string bites too.', [
        { dmg: 16, cd: 1.4, count: 1, area: 1, speed: 0, pierce: 99, dur: 0.9, knock: 0.8, range: 120, radius: 11, hitCd: 0.3, string: 0.4 },
        { dmg: 19, cd: 1.35, count: 1, area: 1.05, speed: 0, pierce: 99, dur: 0.9, knock: 0.8, range: 130, radius: 11, hitCd: 0.3, string: 0.45 },
        { dmg: 21, cd: 1.3, count: 2, area: 1.1, speed: 0, pierce: 99, dur: 0.95, knock: 0.9, range: 135, radius: 12, hitCd: 0.28, string: 0.45 },
        { dmg: 25, cd: 1.25, count: 2, area: 1.15, speed: 0, pierce: 99, dur: 1.0, knock: 0.9, range: 140, radius: 12, hitCd: 0.28, string: 0.5 },
        { dmg: 29, cd: 1.15, count: 3, area: 1.2, speed: 0, pierce: 99, dur: 1.0, knock: 1, range: 145, radius: 13, hitCd: 0.26, string: 0.55 }
      ], 'around_the_world', 'Around the World', '#00f0ff',
      'Each yo-yo swings a full lap around you before it reels home. Tricks are for kids. And mayhem.',
      { dmg: 36, cd: 1.6, count: 3, area: 1.35, speed: 0, pierce: 99, dur: 2.0, knock: 1.1, range: 150, radius: 14, hitCd: 0.22, string: 0.6 }],
    // ---------------------------------------------------------------- roll: radius (ball), fling (px/s a hit foe flies), flingDmg (share of dmg a flung foe deals); evo: hook (rad/s), strike (blast radius x ball)
    ['bowling_ball', 'Bowling Ball', 'roll', '#7b5cff', 'ball', 'protein_shake',
      'Rolls a sixteen-pound ball through the crowd. Anything it hits goes flying into its friends.', [
        { dmg: 18, cd: 2.2, count: 1, area: 1, speed: 200, pierce: 99, dur: 2.2, knock: 2, radius: 16, fling: 380, flingDmg: 0.5 },
        { dmg: 21, cd: 2.1, count: 1, area: 1.1, speed: 205, pierce: 99, dur: 2.2, knock: 2, radius: 16, fling: 400, flingDmg: 0.55 },
        { dmg: 25, cd: 2.0, count: 2, area: 1.1, speed: 210, pierce: 99, dur: 2.3, knock: 2.1, radius: 16, fling: 420, flingDmg: 0.6 },
        { dmg: 29, cd: 1.85, count: 2, area: 1.2, speed: 215, pierce: 99, dur: 2.3, knock: 2.2, radius: 17, fling: 450, flingDmg: 0.65 },
        { dmg: 34, cd: 1.7, count: 2, area: 1.3, speed: 220, pierce: 99, dur: 2.4, knock: 2.3, radius: 17, fling: 460, flingDmg: 0.7 }
      ], 'perfect_strike', 'Perfect Strike', '#b388ff',
      'Balls with a wicked hook curve into the crowd and finish with a STRIKE! blast. Shoes not included.',
      { dmg: 43, cd: 1.5, count: 2, area: 1.55, speed: 230, pierce: 99, dur: 2.4, knock: 2.6, radius: 18, fling: 510, flingDmg: 0.8, hook: 1.8, strike: 3.4 }],
    // ---------------------------------------------------------------- sticky: radius (pop), fuse (s), gens (how many times a kill passes a bomb on), kids (bombs per pop), kidDmg, range
    ['glitter_bomb', 'Glitter Bomb', 'sticky', '#ff5ccd', 'bomb', 'lucky_sock',
      'Sticks a glitter bomb on a foe. Whoever the pop finishes off passes a fresh one along. Like a chain letter, but sparkly.', [
        { dmg: 19, cd: 1.8, count: 1, area: 1, speed: 0, pierce: 99, dur: 0, knock: 1.2, radius: 46, fuse: 1.8, gens: 1, kids: 1, kidDmg: 0.7, range: 280 },
        { dmg: 22, cd: 1.7, count: 1, area: 1.1, speed: 0, pierce: 99, dur: 0, knock: 1.2, radius: 48, fuse: 1.75, gens: 1, kids: 1, kidDmg: 0.7, range: 280 },
        { dmg: 24, cd: 1.6, count: 2, area: 1.1, speed: 0, pierce: 99, dur: 0, knock: 1.3, radius: 48, fuse: 1.7, gens: 1, kids: 2, kidDmg: 0.75, range: 290, note: 'pops pass on 2 bombs' },
        { dmg: 28, cd: 1.45, count: 2, area: 1.2, speed: 0, pierce: 99, dur: 0, knock: 1.3, radius: 50, fuse: 1.65, gens: 2, kids: 2, kidDmg: 0.75, range: 300, note: 'chains one step further' },
        { dmg: 32, cd: 1.3, count: 3, area: 1.25, speed: 0, pierce: 99, dur: 0, knock: 1.4, radius: 52, fuse: 1.6, gens: 2, kids: 2, kidDmg: 0.8, range: 300 }
      ], 'glitter_apocalypse', 'Glitterpocalypse', '#ff9ef0',
      'Glitter chain reactions three generations deep that blind and slow everyone nearby. You will be finding it for years.',
      { dmg: 48, cd: 1.15, count: 4, area: 1.45, speed: 0, pierce: 99, dur: 0, knock: 1.5, radius: 54, fuse: 1.5, gens: 3, kids: 2, kidDmg: 0.8, range: 310, slow: 0.45 }],
    // ---------------------------------------------------------------- charge: radius (cart), speed; evo: lanes, gap (px between lanes), stun
    ['shopping_cart', 'Runaway Shopping Cart', 'charge', '#c0c8d4', 'cart', 'mall_walker_sneakers',
      'A runaway cart barrels in from off-screen and bowls straight through the crowd. Wonky wheel, perfect aim.', [
        { dmg: 15, cd: 2.6, count: 1, area: 1, speed: 520, pierce: 99, dur: 0, knock: 2.5, radius: 20 },
        { dmg: 18, cd: 2.5, count: 1, area: 1.1, speed: 530, pierce: 99, dur: 0, knock: 2.6, radius: 20 },
        { dmg: 20, cd: 2.4, count: 2, area: 1.1, speed: 540, pierce: 99, dur: 0, knock: 2.7, radius: 21 },
        { dmg: 23, cd: 2.25, count: 2, area: 1.2, speed: 550, pierce: 99, dur: 0, knock: 2.8, radius: 21 },
        { dmg: 27, cd: 2.0, count: 3, area: 1.3, speed: 560, pierce: 99, dur: 0, knock: 3, radius: 22 }
      ], 'cart_stampede', 'Black Friday Stampede', '#e8f0ff',
      'A whole wall of carts tramples across the screen side by side and stuns everything flat. Doorbusters, literally.',
      { dmg: 43, cd: 2.2, count: 2, area: 1.4, speed: 580, pierce: 99, dur: 0, knock: 3.2, radius: 22, lanes: 5, gap: 54, stun: 0.7 }],
    // ---------------------------------------------------------------- popcorn: range (where kernels land), fuse (heat s), pieces, speed (piece px/s), bounce, pops
    ['popcorn_kernels', 'Popcorn Kernels', 'popcorn', '#ffe27a', 'kernel', 'free_refills',
      'Tosses kernels near foes. They sizzle, wobble, then POP into a hail of hot little bits.', [
        { dmg: 9, cd: 1.8, count: 2, area: 1, speed: 260, pierce: 1, dur: 0, knock: 0.3, range: 220, fuse: 1.0, pieces: 5, bounce: 1, pops: 1 },
        { dmg: 10, cd: 1.75, count: 2, area: 1.05, speed: 265, pierce: 1, dur: 0, knock: 0.3, range: 225, fuse: 1.0, pieces: 6, bounce: 1, pops: 1 },
        { dmg: 11, cd: 1.65, count: 3, area: 1.1, speed: 270, pierce: 1, dur: 0, knock: 0.3, range: 230, fuse: 0.95, pieces: 6, bounce: 1, pops: 1 },
        { dmg: 12, cd: 1.55, count: 3, area: 1.15, speed: 275, pierce: 1, dur: 0, knock: 0.35, range: 235, fuse: 0.9, pieces: 7, bounce: 2, pops: 1, note: 'bits bounce twice' },
        { dmg: 14, cd: 1.45, count: 4, area: 1.2, speed: 280, pierce: 1, dur: 0, knock: 0.35, range: 240, fuse: 0.9, pieces: 7, bounce: 2, pops: 1 }
      ], 'movie_night', 'Extra-Butter Movie Night', '#fff1b8',
      'Every kernel hops onto a new victim and pops three times. Please silence your phones.',
      { dmg: 22, cd: 1.4, count: 4, area: 1.3, speed: 290, pierce: 1, dur: 0, knock: 0.4, range: 250, fuse: 0.85, pieces: 8, bounce: 2, pops: 3 }],
    // ---------------------------------------------------------------- kite: radius (figure-eight size), speed (rad/s), size (kite), hitCd, string; evo: zap (s), arcs, zapMul
    ['kite_string', 'Kite String', 'kite', '#ff4f6d', 'kite', 'neighbourhood_watch',
      'A kite loops a figure-eight around you on a long string. Kite and string both slice.', [
        { dmg: 14, cd: 1, count: 1, area: 1, speed: 2.2, pierce: 99, dur: 0, knock: 0.8, radius: 130, size: 13, hitCd: 0.35, string: 0.45 },
        { dmg: 17, cd: 1, count: 1, area: 1.05, speed: 2.3, pierce: 99, dur: 0, knock: 0.8, radius: 135, size: 13, hitCd: 0.34, string: 0.5 },
        { dmg: 19, cd: 1, count: 2, area: 1.1, speed: 2.4, pierce: 99, dur: 0, knock: 0.9, radius: 140, size: 14, hitCd: 0.33, string: 0.5 },
        { dmg: 22, cd: 1, count: 2, area: 1.15, speed: 2.55, pierce: 99, dur: 0, knock: 0.9, radius: 145, size: 14, hitCd: 0.32, string: 0.55 },
        { dmg: 26, cd: 1, count: 2, area: 1.2, speed: 2.7, pierce: 99, dur: 0, knock: 1, radius: 150, size: 15, hitCd: 0.3, string: 0.6 }
      ], 'storm_kite', 'Lightning Kite', '#ffe14f',
      'Lightning keeps striking your kites and arcs into the crowd below. A famous founding father would be proud, and very concerned.',
      { dmg: 30, cd: 1, count: 2, area: 1.35, speed: 2.9, pierce: 99, dur: 0, knock: 1, radius: 155, size: 16, hitCd: 0.28, string: 0.6, zap: 0.8, arcs: 3, zapMul: 1.3 }],
    // ---------------------------------------------------------------- reflect: dmg (reflected bullet), cd (disco pulse), count (bullets per reflect), radius (catch + pulse), pulse (pulse dmg share), slow, speed; evo: sparks
    ['mirror_ball', 'Mirror Ball', 'reflect', '#d8e6ff', 'split', 'fridge_magnet',
      'A disco ball over your head bounces enemy bullets back as your own and dazzles nearby foes with every pulse.', [
        { dmg: 16, cd: 1.6, count: 1, area: 1, speed: 420, pierce: 2, dur: 0, knock: 0.6, radius: 90, pulse: 0.4, slow: 0.25 },
        { dmg: 19, cd: 1.5, count: 1, area: 1.1, speed: 430, pierce: 2, dur: 0, knock: 0.6, radius: 92, pulse: 0.42, slow: 0.27 },
        { dmg: 21, cd: 1.4, count: 2, area: 1.15, speed: 440, pierce: 2, dur: 0, knock: 0.7, radius: 94, pulse: 0.44, slow: 0.3, note: 'bullets come back doubled' },
        { dmg: 23, cd: 1.3, count: 2, area: 1.2, speed: 450, pierce: 3, dur: 0, knock: 0.7, radius: 96, pulse: 0.46, slow: 0.32 },
        { dmg: 25, cd: 1.2, count: 2, area: 1.3, speed: 460, pierce: 3, dur: 0, knock: 0.8, radius: 98, pulse: 0.48, slow: 0.35 }
      ], 'disco_inferno', 'Disco Inferno', '#ffb347',
      'Catches bullets from farther away, splits each into three, and every pulse sprays burning sparkles. Burn, baby, burn.',
      { dmg: 34, cd: 1.0, count: 3, area: 1.55, speed: 480, pierce: 3, dur: 0, knock: 0.8, radius: 100, pulse: 0.5, slow: 0.4, sparks: 8 }],
    // ---------------------------------------------------------------- chalk: cd (fill), wid (line hit width), line (dmg share on the line), maxPts; evo: dur (painting life), paintDmg, slow
    ['sidewalk_chalk', 'Sidewalk Chalk', 'chalk', '#9fffcb', 'line', 'participation_trophy',
      'You leave a chalk line wherever you walk. Every few seconds the doodle zaps foes on it, and anything you circled gets it worse.', [
        { dmg: 30, cd: 3.0, count: 1, area: 1, speed: 0, pierce: 99, dur: 0, knock: 0, wid: 26, line: 0.5, maxPts: 40 },
        { dmg: 36, cd: 2.9, count: 1, area: 1.1, speed: 0, pierce: 99, dur: 0, knock: 0, wid: 26, line: 0.55, maxPts: 42 },
        { dmg: 42, cd: 2.75, count: 1, area: 1.15, speed: 0, pierce: 99, dur: 0, knock: 0, wid: 27, line: 0.6, maxPts: 44, note: 'longer doodles' },
        { dmg: 48, cd: 2.6, count: 1, area: 1.2, speed: 0, pierce: 99, dur: 0, knock: 0, wid: 28, line: 0.65, maxPts: 46 },
        { dmg: 56, cd: 2.4, count: 1, area: 1.3, speed: 0, pierce: 99, dur: 0, knock: 0, wid: 28, line: 0.7, maxPts: 48 }
      ], 'chalk_masterpiece', 'Chalk Masterpiece', '#ffffff',
      'Every shape you close stays on the ground as a masterpiece that keeps zapping and slowing whoever stands in it. Art is pain.',
      { dmg: 90, cd: 1.9, count: 1, area: 1.5, speed: 0, pierce: 99, dur: 3.0, knock: 0, wid: 32, line: 0.85, maxPts: 56, paintDmg: 0.6, slow: 0.4 }],
    // ---------------------------------------------------------------- stasis: dmg (tick on frozen foes), radius, dur (freeze), tick, ring (burst dmg x dmg); evo: snooze
    ['alarm_clock', 'Snooze Alarm Clock', 'stasis', '#7fe0ff', 'clock', 'espresso',
      'Rings a time-stop bubble on a crowd: everyone inside freezes and gets rattled until it goes off.', [
        { dmg: 8, cd: 4.5, count: 1, area: 1, speed: 0, pierce: 99, dur: 2.0, knock: 1.5, radius: 60, tick: 0.4, ring: 3 },
        { dmg: 9, cd: 4.3, count: 1, area: 1.1, speed: 0, pierce: 99, dur: 2.1, knock: 1.5, radius: 62, tick: 0.4, ring: 3.2 },
        { dmg: 10, cd: 4.1, count: 2, area: 1.15, speed: 0, pierce: 99, dur: 2.2, knock: 1.6, radius: 62, tick: 0.38, ring: 3.4 },
        { dmg: 12, cd: 3.8, count: 2, area: 1.2, speed: 0, pierce: 99, dur: 2.3, knock: 1.7, radius: 64, tick: 0.36, ring: 3.7 },
        { dmg: 14, cd: 3.6, count: 2, area: 1.3, speed: 0, pierce: 99, dur: 2.4, knock: 1.8, radius: 66, tick: 0.34, ring: 4 }
      ], 'five_more_minutes', 'Five More Minutes', '#b8f3ff',
      'The bubble freezes anyone who wanders in, then hits snooze and rings again, bigger, twice. Nobody is getting up.',
      { dmg: 30, cd: 3.4, count: 2, area: 1.5, speed: 0, pierce: 99, dur: 2.6, knock: 2, radius: 66, tick: 0.32, ring: 4.2, snooze: 2 }],
    // ---------------------------------------------------------------- cannon: radius (ball), charge (s), recoil (px), speed, dur (flight); evo: shell (px between shells), shellDmg
    ['party_cannon', 'Party Cannon', 'cannon', '#ff6b3d', 'cannonball', 'copy_paste',
      'Charges up, then fires one huge, slow party cannonball that ploughs through everything. Recoil included.', [
        { dmg: 21, cd: 3.0, count: 1, area: 1, speed: 170, pierce: 99, dur: 2.6, knock: 2.5, radius: 22, charge: 0.9, recoil: 14 },
        { dmg: 25, cd: 2.9, count: 1, area: 1.1, speed: 175, pierce: 99, dur: 2.6, knock: 2.6, radius: 22, charge: 0.85, recoil: 14 },
        { dmg: 29, cd: 2.75, count: 1, area: 1.2, speed: 180, pierce: 99, dur: 2.7, knock: 2.8, radius: 23, charge: 0.8, recoil: 15 },
        { dmg: 34, cd: 2.6, count: 1, area: 1.3, speed: 185, pierce: 99, dur: 2.8, knock: 3, radius: 24, charge: 0.75, recoil: 16 },
        { dmg: 39, cd: 2.4, count: 1, area: 1.4, speed: 190, pierce: 99, dur: 2.9, knock: 3.2, radius: 25, charge: 0.7, recoil: 16 }
      ], 'confetti_artillery', 'Confetti Artillery', '#ff9d1c',
      'Three cannonballs at once, each popping confetti shells all along its path. Happy birthday, everybody.',
      { dmg: 76, cd: 2.4, count: 3, area: 1.5, speed: 200, pierce: 99, dur: 2.8, knock: 3.2, radius: 25, charge: 0.7, recoil: 18, shell: 70, shellDmg: 0.45 }],
    // ---------------------------------------------------------------- wander: radius (top), leash (max px from you), hitCd, speed, dur; evo: grow (size gain), sparkle (burst on bonk)
    ['spinning_tops', 'Spinning Tops', 'wander', '#ff3f8e', 'top', 'extra_life_coin',
      'Launches spinning tops that wander about, bonking foes and ricocheting off at silly angles.', [
        { dmg: 14, cd: 3.5, count: 2, area: 1, speed: 170, pierce: 99, dur: 3.5, knock: 1, radius: 12, leash: 170, hitCd: 0.4 },
        { dmg: 16, cd: 3.4, count: 2, area: 1.1, speed: 175, pierce: 99, dur: 3.7, knock: 1, radius: 12, leash: 175, hitCd: 0.4 },
        { dmg: 18, cd: 3.3, count: 3, area: 1.1, speed: 180, pierce: 99, dur: 3.9, knock: 1.1, radius: 13, leash: 180, hitCd: 0.38 },
        { dmg: 20, cd: 3.15, count: 3, area: 1.2, speed: 185, pierce: 99, dur: 4.0, knock: 1.1, radius: 13, leash: 185, hitCd: 0.36 },
        { dmg: 23, cd: 3.0, count: 4, area: 1.25, speed: 190, pierce: 99, dur: 4.2, knock: 1.2, radius: 14, leash: 190, hitCd: 0.35 }
      ], 'beyblade_brawl', 'Let It Rip', '#ff79c6',
      'Tops grow as they spin and every bonk sets off a spark burst. Three, two, one...',
      { dmg: 28, cd: 2.8, count: 5, area: 1.35, speed: 200, pierce: 99, dur: 4.6, knock: 1.3, radius: 14, leash: 200, hitCd: 0.33, grow: 0.7, sparkle: 0.5 }],
    // ---------------------------------------------------------------- swarm: stings (per bee), hitCd (sting gap), range, speed, dur; evo: slow, cap (most bees alive)
    ['bee_hive', 'Bee Hive', 'swarm', '#ffcc00', 'bee', 'chicken_soup',
      'A cloud of bees picks targets, stings them over and over, then flies home. Not the bees!', [
        { dmg: 7, cd: 2.6, count: 5, area: 1, speed: 230, pierce: 99, dur: 5, knock: 0, stings: 4, hitCd: 0.35, range: 260 },
        { dmg: 8, cd: 2.5, count: 6, area: 1, speed: 235, pierce: 99, dur: 5, knock: 0, stings: 4, hitCd: 0.34, range: 265 },
        { dmg: 8.5, cd: 2.4, count: 7, area: 1.1, speed: 240, pierce: 99, dur: 5, knock: 0, stings: 5, hitCd: 0.33, range: 270 },
        { dmg: 9, cd: 2.3, count: 8, area: 1.1, speed: 245, pierce: 99, dur: 5.5, knock: 0, stings: 5, hitCd: 0.32, range: 275 },
        { dmg: 10, cd: 2.2, count: 9, area: 1.2, speed: 250, pierce: 99, dur: 5.5, knock: 0, stings: 5, hitCd: 0.3, range: 280 }
      ], 'killer_bees', 'Killer Queen Bees', '#ff8c00',
      'Venomous stings slow foes, and every sting that kills hatches another bee. The hive keeps growing.',
      { dmg: 17, cd: 2.0, count: 12, area: 1.3, speed: 260, pierce: 99, dur: 6, knock: 0, stings: 6, hitCd: 0.28, range: 290, slow: 0.3, cap: 36 }],
    // ---------------------------------------------------------------- grid: cd (beat), wid (tile px), size (tiles from you each way); evo: drop (every Nth beat), stun
    ['disco_floor', 'Disco Floor', 'grid', '#c86bff', 'tile', 'heelys',
      'The floor around you lights up in alternating patterns. Lit tiles hurt. Dance or get danced on.', [
        { dmg: 14, cd: 0.7, count: 1, area: 1, speed: 0, pierce: 99, dur: 0, knock: 0, wid: 46, size: 1 },
        { dmg: 15, cd: 0.68, count: 1, area: 1, speed: 0, pierce: 99, dur: 0, knock: 0, wid: 46, size: 2, note: 'bigger dance floor' },
        { dmg: 18, cd: 0.64, count: 1, area: 1.05, speed: 0, pierce: 99, dur: 0, knock: 0, wid: 46, size: 2 },
        { dmg: 21, cd: 0.6, count: 1, area: 1.1, speed: 0, pierce: 99, dur: 0, knock: 0, wid: 46, size: 2 },
        { dmg: 25, cd: 0.55, count: 1, area: 1.2, speed: 0, pierce: 99, dur: 0, knock: 0, wid: 46, size: 2 }
      ], 'saturday_night', 'Saturday Night Fever', '#ff5ef7',
      'A bigger dance floor, and every fourth beat is the drop: every tile lights up for double damage and stuns.',
      { dmg: 28, cd: 0.5, count: 1, area: 1.25, speed: 0, pierce: 99, dur: 0, knock: 0, wid: 46, size: 3, drop: 4, stun: 0.6 }],
    // ---------------------------------------------------------------- focus: tick, heat (s to full heat), heatMul, speed (dot px/s), range; evo: ignite (splash radius)
    ['magnifying_glass', 'Magnifying Glass', 'focus', '#ffd84a', 'sunbeam', 'cucumber_eye_mask',
      'A sunbeam dot locks onto the toughest foe nearby and burns hotter the longer it stays put. Ants everywhere are terrified.', [
        { dmg: 10, cd: 1, count: 1, area: 1, speed: 520, pierce: 1, dur: 0, knock: 0, tick: 0.15, heat: 2.4, heatMul: 3, range: 260 },
        { dmg: 12, cd: 1, count: 1, area: 1, speed: 540, pierce: 1, dur: 0, knock: 0, tick: 0.15, heat: 2.3, heatMul: 3.2, range: 270 },
        { dmg: 13, cd: 1, count: 2, area: 1.05, speed: 560, pierce: 1, dur: 0, knock: 0, tick: 0.15, heat: 2.2, heatMul: 3.4, range: 280 },
        { dmg: 14, cd: 1, count: 2, area: 1.1, speed: 580, pierce: 1, dur: 0, knock: 0, tick: 0.14, heat: 2.1, heatMul: 3.7, range: 290 },
        { dmg: 16, cd: 1, count: 2, area: 1.15, speed: 600, pierce: 1, dur: 0, knock: 0, tick: 0.14, heat: 2.0, heatMul: 4, range: 300 }
      ], 'death_ray', 'Solar Death Ray', '#ff7a1a',
      'Three beams whose heat never cools between targets, and a fully heated beam ignites everything around its victim.',
      { dmg: 18, cd: 1, count: 3, area: 1.3, speed: 650, pierce: 1, dur: 0, knock: 0, tick: 0.13, heat: 1.8, heatMul: 4.5, range: 310, ignite: 46 }],
    // ---------------------------------------------------------------- snowball: radius (start), grow (px per foe), growDmg (x per foe), maxR, pierce (foes before it bursts), slow; evo: split
    ['snowball', 'Rolling Snowball', 'snowball', '#eaf6ff', 'snowball', 'xl_hoodie',
      'A snowball rolls into the crowd, growing bigger and meaner with every foe it flattens, then bursts.', [
        { dmg: 13, cd: 2.0, count: 1, area: 1, speed: 170, pierce: 8, dur: 3, knock: 0.8, radius: 10, grow: 1.6, growDmg: 1.07, maxR: 30, slow: 0.2 },
        { dmg: 15, cd: 1.95, count: 1, area: 1.05, speed: 175, pierce: 9, dur: 3, knock: 0.8, radius: 10, grow: 1.7, growDmg: 1.07, maxR: 32, slow: 0.22 },
        { dmg: 17, cd: 1.85, count: 2, area: 1.1, speed: 180, pierce: 10, dur: 3.1, knock: 0.9, radius: 11, grow: 1.7, growDmg: 1.07, maxR: 33, slow: 0.24 },
        { dmg: 19, cd: 1.75, count: 2, area: 1.15, speed: 185, pierce: 11, dur: 3.2, knock: 0.9, radius: 11, grow: 1.8, growDmg: 1.08, maxR: 35, slow: 0.26 },
        { dmg: 21, cd: 1.6, count: 2, area: 1.25, speed: 190, pierce: 12, dur: 3.3, knock: 1, radius: 12, grow: 1.8, growDmg: 1.08, maxR: 36, slow: 0.28 }
      ], 'avalanche', 'Avalanche', '#bfe6ff',
      'Snowballs plough through far more foes, and every burst splits into three new snowballs. Snow day!',
      { dmg: 30, cd: 1.5, count: 2, area: 1.4, speed: 200, pierce: 20, dur: 3.6, knock: 1.1, radius: 12, grow: 1.6, growDmg: 1.06, maxR: 44, slow: 0.35, split: 3 }],
    // ---------------------------------------------------------------- wave: speed (px/s the arc grows), range, arc (half-width radians); evo: stun, bounce
    ['megaphone', 'Megaphone', 'wave', '#ff4d4d', 'shout', 'big_energy',
      'SHOUTS a widening wave ahead of you that passes through everything and shoves it back. Inside voice? Never heard of her.', [
        { dmg: 16, cd: 1.8, count: 1, area: 1, speed: 300, pierce: 99, dur: 0, knock: 1.4, range: 200, arc: 0.55 },
        { dmg: 19, cd: 1.75, count: 1, area: 1.1, speed: 305, pierce: 99, dur: 0, knock: 1.5, range: 205, arc: 0.58 },
        { dmg: 21, cd: 1.65, count: 2, area: 1.1, speed: 310, pierce: 99, dur: 0, knock: 1.5, range: 210, arc: 0.62 },
        { dmg: 24, cd: 1.55, count: 2, area: 1.2, speed: 315, pierce: 99, dur: 0, knock: 1.6, range: 215, arc: 0.66 },
        { dmg: 27, cd: 1.4, count: 3, area: 1.25, speed: 320, pierce: 99, dur: 0, knock: 1.7, range: 220, arc: 0.7 }
      ], 'stadium_announcer', 'Stadium Announcer', '#ff9b9b',
      'Every shout booms out, bounces back toward you and hits everything again, stunning it. LET\'S GET READY TO...',
      { dmg: 32, cd: 1.4, count: 3, area: 1.4, speed: 340, pierce: 99, dur: 0, knock: 1.8, range: 230, arc: 0.8, stun: 0.5, bounce: 1 }],
    // ---------------------------------------------------------------- bubble: dmg (pop), dur (s a foe stays trapped), radius (pop), size (bubble), catch (foes per bubble), speed, range; evo: kids
    ['bubble_gun', 'Bubble Gun', 'bubble', '#8fe3ff', 'bubble', 'bubble_wrap',
      'Blows bubbles that trap foes inside. Trapped foes float around, harmless, until the bubble pops on them.', [
        { dmg: 34, cd: 2.2, count: 1, area: 1, speed: 170, pierce: 1, dur: 1.8, knock: 1.2, radius: 50, size: 12, catch: 1, range: 300 },
        { dmg: 40, cd: 2.1, count: 1, area: 1.1, speed: 175, pierce: 1, dur: 1.8, knock: 1.2, radius: 52, size: 12, catch: 1, range: 300 },
        { dmg: 44, cd: 2.0, count: 2, area: 1.1, speed: 180, pierce: 1, dur: 1.9, knock: 1.3, radius: 52, size: 13, catch: 1, range: 310 },
        { dmg: 50, cd: 1.85, count: 2, area: 1.2, speed: 185, pierce: 1, dur: 1.9, knock: 1.3, radius: 54, size: 13, catch: 1, range: 310 },
        { dmg: 56, cd: 1.7, count: 3, area: 1.25, speed: 190, pierce: 1, dur: 2.0, knock: 1.4, radius: 56, size: 14, catch: 1, range: 320 }
      ], 'bubble_bath', 'Bubble Bath of Doom', '#c5f4ff',
      'Big bubbles that scoop up three foes each, and every pop blows two more bubbles. Rubber duck sold separately.',
      { dmg: 64, cd: 1.6, count: 3, area: 1.5, speed: 200, pierce: 1, dur: 2.0, knock: 1.5, radius: 56, size: 15, catch: 3, range: 330, kids: 2 }],
    // ---------------------------------------------------------------- dash: len (px), wid (path), time (s); evo: boom (radius), boomDmg, stun
    ['dash_sneakers', 'Dash Sneakers', 'dash', '#4dffb8', 'dash', 'heelys',
      'While you run, you auto-dash forward through foes, untouchable mid-dash. Laces not tied. Never tied.', [
        { dmg: 32, cd: 2.4, count: 1, area: 1, speed: 0, pierce: 99, dur: 0, knock: 1.6, len: 100, wid: 34, time: 0.14 },
        { dmg: 37, cd: 2.3, count: 1, area: 1.05, speed: 0, pierce: 99, dur: 0, knock: 1.7, len: 105, wid: 34, time: 0.14 },
        { dmg: 43, cd: 2.15, count: 1, area: 1.1, speed: 0, pierce: 99, dur: 0, knock: 1.8, len: 112, wid: 36, time: 0.14, note: 'longer dash' },
        { dmg: 49, cd: 2.0, count: 1, area: 1.15, speed: 0, pierce: 99, dur: 0, knock: 1.9, len: 120, wid: 36, time: 0.15 },
        { dmg: 56, cd: 1.8, count: 1, area: 1.25, speed: 0, pierce: 99, dur: 0, knock: 2, len: 130, wid: 38, time: 0.15 }
      ], 'sonic_boom', 'Sound Barrier', '#b4fff0',
      'Every dash ends in a sonic boom that flattens and stuns the crowd. Ka-BOOM, and you are already gone.',
      { dmg: 66, cd: 1.6, count: 1, area: 1.4, speed: 0, pierce: 99, dur: 0, knock: 2.2, len: 150, wid: 40, time: 0.15, boom: 90, boomDmg: 1.2, stun: 0.7 }],
    // ---------------------------------------------------------------- static: dmg (per bolt at full charge), count (bolts), pierce (jumps per bolt), charge (px of walking to full), range, minQ; evo: tesla (s), teslaDmg, teslaR
    ['static_socks', 'Static Socks', 'static', '#9ad7ff', 'bolt', 'fridge_magnet',
      'Shuffle around to build static. Stop (or max out) and ZAP: bolts leap from you into nearby foes. Carpet recommended.', [
        { dmg: 26, cd: 1, count: 2, area: 1, speed: 0, pierce: 2, dur: 0, knock: 0.3, charge: 320, range: 230, minQ: 0.25 },
        { dmg: 29, cd: 1, count: 2, area: 1.05, speed: 0, pierce: 2, dur: 0, knock: 0.3, charge: 300, range: 235, minQ: 0.25 },
        { dmg: 31, cd: 1, count: 3, area: 1.1, speed: 0, pierce: 3, dur: 0, knock: 0.3, charge: 285, range: 240, minQ: 0.25 },
        { dmg: 34, cd: 1, count: 3, area: 1.15, speed: 0, pierce: 3, dur: 0, knock: 0.3, charge: 265, range: 245, minQ: 0.22, note: 'charges faster' },
        { dmg: 38, cd: 1, count: 4, area: 1.2, speed: 0, pierce: 3, dur: 0, knock: 0.35, charge: 245, range: 250, minQ: 0.2 }
      ], 'tesla_socks', 'Tesla Socks', '#e0f4ff',
      'A full charge turns you into a walking tesla coil that keeps arcing into foes for a while. Shocking, honestly.',
      { dmg: 44, cd: 1, count: 5, area: 1.35, speed: 0, pierce: 4, dur: 0, knock: 0.4, charge: 225, range: 260, minQ: 0.2, tesla: 1.5, teslaDmg: 0.45, teslaR: 170 }],
    // ---------------------------------------------------------------- wall: dmg (per contact tick), len, wid, dur, hitCd, dist (px in front of you); evo: fortR
    ['sticky_notes', 'Sticky-Note Wall', 'wall', '#fff36b', 'wall', 'bubble_wrap',
      'Slaps a wall of sticky notes between you and the horde. Foes pushing on it get paper cuts. So many paper cuts.', [
        { dmg: 10, cd: 4.0, count: 1, area: 1, speed: 0, pierce: 99, dur: 3.5, knock: 0, len: 90, wid: 14, hitCd: 0.4, dist: 70 },
        { dmg: 12, cd: 3.9, count: 1, area: 1.1, speed: 0, pierce: 99, dur: 3.7, knock: 0, len: 92, wid: 14, hitCd: 0.4, dist: 70 },
        { dmg: 13, cd: 3.7, count: 2, area: 1.1, speed: 0, pierce: 99, dur: 3.8, knock: 0, len: 94, wid: 14, hitCd: 0.38, dist: 72 },
        { dmg: 15, cd: 3.5, count: 2, area: 1.2, speed: 0, pierce: 99, dur: 4.0, knock: 0, len: 96, wid: 15, hitCd: 0.36, dist: 74 },
        { dmg: 18, cd: 3.2, count: 3, area: 1.25, speed: 0, pierce: 99, dur: 4.2, knock: 0, len: 98, wid: 15, hitCd: 0.35, dist: 76 }
      ], 'great_wall', 'The Great Wall of Post-Its', '#ffe066',
      'Builds a whole sticky-note fort around you. Nobody gets in without an appointment.',
      { dmg: 22, cd: 3.6, count: 6, area: 1.3, speed: 0, pierce: 99, dur: 4.0, knock: 0, len: 98, wid: 16, hitCd: 0.33, dist: 76, fortR: 96 }],
    // ---------------------------------------------------------------- firework: radius (burst), rise (s), sparks, spark (dmg share), speed (spark px/s), range; evo: cross (extra bursts)
    ['fireworks', 'Fireworks', 'firework', '#ff3df2', 'rocket', 'copy_paste',
      'Rockets shoot up off screen, then burst over foes in a ring of sparks. Ooooh. Aaaaah. Ow.', [
        { dmg: 18, cd: 2.2, count: 1, area: 1, speed: 280, pierce: 2, dur: 0, knock: 1, radius: 44, rise: 0.5, sparks: 6, spark: 0.45, range: 300 },
        { dmg: 20, cd: 2.15, count: 1, area: 1.1, speed: 285, pierce: 2, dur: 0, knock: 1, radius: 46, rise: 0.5, sparks: 7, spark: 0.45, range: 300 },
        { dmg: 22, cd: 2.05, count: 2, area: 1.1, speed: 290, pierce: 2, dur: 0, knock: 1.1, radius: 46, rise: 0.48, sparks: 7, spark: 0.5, range: 310 },
        { dmg: 25, cd: 1.95, count: 2, area: 1.2, speed: 295, pierce: 2, dur: 0, knock: 1.1, radius: 48, rise: 0.46, sparks: 8, spark: 0.5, range: 310 },
        { dmg: 28, cd: 1.8, count: 3, area: 1.25, speed: 300, pierce: 2, dur: 0, knock: 1.2, radius: 50, rise: 0.45, sparks: 8, spark: 0.5, range: 320 }
      ], 'grand_finale', 'Grand Finale', '#ffd1fb',
      'Every rocket bursts again and again in crackling chains. The neighbours have called the police.',
      { dmg: 42, cd: 1.7, count: 3, area: 1.35, speed: 310, pierce: 2, dur: 0, knock: 1.2, radius: 50, rise: 0.45, sparks: 8, spark: 0.5, range: 330, cross: 4 }],
    // ---------------------------------------------------------------- racket: len (reach), arc (half-angle), swing (s), fling, flingDmg; evo: serve (balls)
    ['tennis_racket', 'Tennis Racket', 'racket', '#c6ff3d', 'swing', 'protein_shake',
      'A big forehand that bats foes into next week and swats enemy bullets right back. Fifteen-love.', [
        { dmg: 19, cd: 1.6, count: 1, area: 1, speed: 0, pierce: 99, dur: 0, knock: 2.6, len: 72, arc: 1.0, swing: 0.24, fling: 490, flingDmg: 0.5 },
        { dmg: 22, cd: 1.55, count: 1, area: 1.05, speed: 0, pierce: 99, dur: 0, knock: 2.7, len: 74, arc: 1.05, swing: 0.24, fling: 500, flingDmg: 0.55 },
        { dmg: 25, cd: 1.45, count: 1, area: 1.15, speed: 0, pierce: 99, dur: 0, knock: 2.8, len: 76, arc: 1.1, swing: 0.24, fling: 510, flingDmg: 0.6, note: 'wider swing' },
        { dmg: 29, cd: 1.35, count: 1, area: 1.2, speed: 0, pierce: 99, dur: 0, knock: 2.9, len: 78, arc: 1.15, swing: 0.24, fling: 530, flingDmg: 0.65 },
        { dmg: 33, cd: 1.25, count: 1, area: 1.3, speed: 0, pierce: 99, dur: 0, knock: 3, len: 80, arc: 1.2, swing: 0.24, fling: 540, flingDmg: 0.7 }
      ], 'grand_slam', 'Grand Slam', '#eaff9e',
      'A full spinning swing that bats everything around you, then serves tennis balls that ricochet through the crowd. Game, set, match.',
      { dmg: 49, cd: 1.25, count: 1, area: 1.45, speed: 0, pierce: 99, dur: 0, knock: 3.2, len: 82, arc: 3.1416, swing: 0.3, fling: 570, flingDmg: 0.8, serve: 3 }],
    // ---------------------------------------------------------------- flail: radius (swing), speed (rad/s), dur, range (rope reach), hitCd, fling, flingDmg; evo: pull
    ['lasso', 'Lasso', 'flail', '#d9a066', 'rope', 'big_energy',
      'Ropes nearby foes and swings them around you as a living flail, then flings them. Yee-haw.', [
        { dmg: 35, cd: 3.6, count: 1, area: 1, speed: 5.0, pierce: 99, dur: 2.4, knock: 1.6, radius: 76, range: 180, hitCd: 0.35, fling: 490, flingDmg: 0.6 },
        { dmg: 40, cd: 3.5, count: 1, area: 1.05, speed: 5.2, pierce: 99, dur: 2.5, knock: 1.6, radius: 78, range: 185, hitCd: 0.35, fling: 500, flingDmg: 0.6 },
        { dmg: 45, cd: 3.4, count: 2, area: 1.1, speed: 5.4, pierce: 99, dur: 2.6, knock: 1.7, radius: 80, range: 190, hitCd: 0.34, fling: 510, flingDmg: 0.65 },
        { dmg: 50, cd: 3.2, count: 2, area: 1.15, speed: 5.6, pierce: 99, dur: 2.7, knock: 1.8, radius: 82, range: 195, hitCd: 0.33, fling: 530, flingDmg: 0.65 },
        { dmg: 56, cd: 3.0, count: 3, area: 1.2, speed: 5.8, pierce: 99, dur: 2.8, knock: 1.9, radius: 84, range: 200, hitCd: 0.32, fling: 540, flingDmg: 0.7 }
      ], 'rodeo_tornado', 'Rodeo Tornado', '#ffcf8a',
      'Ropes a whole herd, spirals them outward and drags every foe nearby into the whirlwind.',
      { dmg: 80, cd: 2.8, count: 5, area: 1.35, speed: 6.2, pierce: 99, dur: 3.0, knock: 2, radius: 86, range: 210, hitCd: 0.3, fling: 570, flingDmg: 0.8, pull: 110 }],
    // ---------------------------------------------------------------- cage: dmg (crush), radius (half-size), dur, close (s closing), bounce (px/s), max (foes); evo: zap (dmg share per wall bounce), shock (blast radius x)
    ['mime_box', 'Mime Box', 'cage', '#f2f2f2', 'box', 'long_weekend',
      'Traps a bunch of foes in an invisible box. They bounce around inside until it crushes shut. Not a word was said.', [
        { dmg: 30, cd: 4.2, count: 1, area: 1, speed: 0, pierce: 99, dur: 2.2, knock: 0, radius: 46, close: 0.4, bounce: 140, max: 8 },
        { dmg: 35, cd: 4.1, count: 1, area: 1.1, speed: 0, pierce: 99, dur: 2.2, knock: 0, radius: 47, close: 0.4, bounce: 140, max: 9 },
        { dmg: 40, cd: 3.9, count: 2, area: 1.1, speed: 0, pierce: 99, dur: 2.3, knock: 0, radius: 48, close: 0.4, bounce: 150, max: 10 },
        { dmg: 46, cd: 3.6, count: 2, area: 1.2, speed: 0, pierce: 99, dur: 2.3, knock: 0, radius: 49, close: 0.4, bounce: 150, max: 11 },
        { dmg: 53, cd: 3.4, count: 2, area: 1.25, speed: 0, pierce: 99, dur: 2.4, knock: 0, radius: 50, close: 0.4, bounce: 160, max: 12 }
      ], 'mime_prison', 'Maximum Mime Prison', '#ffffff',
      'Electrified invisible walls zap every bounce, and the crush blasts a shockwave outward. Still not a word.',
      { dmg: 93, cd: 3.2, count: 2, area: 1.45, speed: 0, pierce: 99, dur: 2.6, knock: 0, radius: 50, close: 0.4, bounce: 180, max: 16, zap: 0.25, shock: 2.2 }],
    // ---------------------------------------------------------------- tripwire: len (between posts), wid (laser hit width), dur, hitCd, dist; evo: gap (px from you to each line), slow
    ['tripwire', 'Laser Tripwire', 'tripwire', '#ff2d55', 'tripwire', 'lucky_sock',
      'Plants two posts with a laser between them that zaps every foe that crosses it. Mind the gap.', [
        { dmg: 14, cd: 3.4, count: 1, area: 1, speed: 0, pierce: 99, dur: 4.5, knock: 0, len: 130, wid: 10, hitCd: 0.45, dist: 70 },
        { dmg: 16, cd: 3.3, count: 1, area: 1.1, speed: 0, pierce: 99, dur: 4.6, knock: 0, len: 134, wid: 10, hitCd: 0.44, dist: 70 },
        { dmg: 18, cd: 3.15, count: 2, area: 1.1, speed: 0, pierce: 99, dur: 4.7, knock: 0, len: 138, wid: 11, hitCd: 0.42, dist: 72 },
        { dmg: 21, cd: 3.0, count: 2, area: 1.2, speed: 0, pierce: 99, dur: 4.8, knock: 0, len: 142, wid: 11, hitCd: 0.4, dist: 74 },
        { dmg: 24, cd: 2.8, count: 3, area: 1.25, speed: 0, pierce: 99, dur: 5.0, knock: 0, len: 146, wid: 12, hitCd: 0.38, dist: 76 }
      ], 'laser_grid', 'Laser Grid', '#ff7096',
      'Plants a hashtag of lasers around you that zap and slow everything caught in the mesh. #trapped',
      { dmg: 28, cd: 3.2, count: 4, area: 1.3, speed: 0, pierce: 99, dur: 5.0, knock: 0, len: 280, wid: 12, hitCd: 0.36, dist: 76, gap: 48, slow: 0.4 }],
    // ---------------------------------------------------------------- echo: dmg (% of the source shot), cd (s before the same weapon echoes again), count (shots echoed per fire), delay; evo: gens, again (x per generation)
    ['echo_chamber', 'Echo Chamber', 'echo', '#a78bfa', 'echo', 'espresso',
      'After your other weapons fire, a ghostly echo of the attack repeats a second later. echo... echo...', [
        { dmg: 35, cd: 1.4, count: 2, area: 1, speed: 0, pierce: 99, dur: 0, knock: 0, delay: 1 },
        { dmg: 40, cd: 1.3, count: 2, area: 1, speed: 0, pierce: 99, dur: 0, knock: 0, delay: 1 },
        { dmg: 44, cd: 1.2, count: 3, area: 1, speed: 0, pierce: 99, dur: 0, knock: 0, delay: 1 },
        { dmg: 50, cd: 1.05, count: 3, area: 1, speed: 0, pierce: 99, dur: 0, knock: 0, delay: 1 },
        { dmg: 55, cd: 0.9, count: 4, area: 1, speed: 0, pierce: 99, dur: 0, knock: 0, delay: 1 }
      ], 'infinite_echo', 'Infinite Echo', '#d6c8ff',
      'Echoes echo their own echoes, every single attack gets one, and they hit harder. echo... ECHO... ECHO!',
      { dmg: 62, cd: 0.01, count: 6, area: 1, speed: 0, pierce: 99, dur: 0, knock: 0, delay: 1, gens: 2, again: 0.6 }]
  ];

  // signature weapons of the shop-only mythic heroes: [hero, id, name, kind, color, unit, evolvesWith, desc, rows, evo id, evo name, evo color, evo desc, evo stats]
  const SIG_DEFS = [
    // tide: range (full radius), r0 (start), out (s rolling out), back (1 = rolls back in), backT, backMul (dmg share coming back), wid (crest),
    //       heal (HP per foe hit coming back), healCap (per wave), carry (share of the crest speed a foe rides along); evo: count (rings, 0.4 s apart), slow
    ['b_kanye_best', 'sig_b_kanye_best', '808 Shockwave', 'tide', '#c08bff', 'ring', 'big_energy',
      'His subwoofer drops a booming 808 ring that blasts the horde off its feet. He calls it humble. Nobody else does.', [
        { dmg: 26, cd: 2.4, count: 1, area: 1, speed: 0, pierce: 99, dur: 0, knock: 0.8, range: 220, r0: 20, out: 1.0, back: 0, backT: 0.8, backMul: 0.7, wid: 34, heal: 1, healCap: 8, carry: 0.6 },
        { dmg: 31, cd: 2.4, count: 1, area: 1.05, speed: 0, pierce: 99, dur: 0, knock: 0.85, range: 230, r0: 20, out: 1.0, back: 0, backT: 0.8, backMul: 0.7, wid: 35, heal: 1, healCap: 8, carry: 0.65 },
        { dmg: 34, cd: 2.35, count: 1, area: 1.1, speed: 0, pierce: 99, dur: 0, knock: 0.9, range: 235, r0: 20, out: 1.0, back: 1, backT: 0.8, backMul: 0.7, wid: 36, heal: 1, healCap: 8, carry: 0.65, note: 'the bass bounces back, and every foe it hits feeds his ego (heals)' },
        { dmg: 39, cd: 2.3, count: 1, area: 1.15, speed: 0, pierce: 99, dur: 0, knock: 0.95, range: 245, r0: 20, out: 1.0, back: 1, backT: 0.8, backMul: 0.75, wid: 37, heal: 1, healCap: 10, carry: 0.7 },
        { dmg: 45, cd: 2.2, count: 1, area: 1.2, speed: 0, pierce: 99, dur: 0, knock: 1, range: 255, r0: 20, out: 1.0, back: 1, backT: 0.8, backMul: 0.8, wid: 38, heal: 1, healCap: 10, carry: 0.7 }
      ], 'sigevo_b_kanye_best', 'Stadium Tour', '#e6ccff',
      'Two sold-out bass rings back to back, and the bounce-back slows the crowd so they can properly appreciate his genius. Encore? He insists.',
      { dmg: 25, cd: 2.2, count: 2, area: 1.3, speed: 0, pierce: 99, dur: 0, knock: 1.1, range: 260, r0: 20, out: 1.0, back: 1, backT: 0.8, backMul: 0.85, wid: 40, heal: 2, healCap: 16, carry: 0.75, slow: 0.4 }],
    // saber: speed (flight px/s), range, len (blade), hitCd (per foe in flight), dur (hover s), hoverCd (per foe while hovering), curve (px the path bows out);
    //        evo: deflect (1 = enemy bullets it touches fly back as your shots)
    ['b_dart_vapor', 'sig_b_dart_vapor', 'Heavy-Breathing Saber Toss', 'saber', '#ff2b2b', 'saber', 'espresso',
      'Hurls a spinning red laser sword at the toughest foe in sight, carving through everyone on the way there and back. *wheeze*',
      [
        { dmg: 28, cd: 2.0, count: 1, area: 1, speed: 480, pierce: 99, dur: 0.6, knock: 0.6, range: 300, len: 34, hitCd: 0.25, hoverCd: 0.1, curve: 70 },
        { dmg: 33, cd: 1.95, count: 1, area: 1.05, speed: 490, pierce: 99, dur: 0.6, knock: 0.6, range: 310, len: 35, hitCd: 0.25, hoverCd: 0.1, curve: 72 },
        { dmg: 34, cd: 1.9, count: 2, area: 1.1, speed: 500, pierce: 99, dur: 0.65, knock: 0.7, range: 320, len: 36, hitCd: 0.24, hoverCd: 0.1, curve: 74 },
        { dmg: 39, cd: 1.8, count: 2, area: 1.15, speed: 510, pierce: 99, dur: 0.65, knock: 0.7, range: 330, len: 37, hitCd: 0.23, hoverCd: 0.09, curve: 76 },
        { dmg: 45, cd: 1.7, count: 2, area: 1.2, speed: 520, pierce: 99, dur: 0.7, knock: 0.8, range: 340, len: 38, hitCd: 0.22, hoverCd: 0.09, curve: 78 }
      ], 'sigevo_b_dart_vapor', 'Dark Side Saber Storm', '#ff6b6b',
      'Three laser swords whirl out at once, hover longer, and bat enemy bullets straight back at whoever fired them. Your lack of dodging is disturbing.',
      { dmg: 56, cd: 1.6, count: 3, area: 1.35, speed: 540, pierce: 99, dur: 1.0, knock: 0.9, range: 350, len: 40, hitCd: 0.2, hoverCd: 0.08, curve: 80, deflect: 1 }]
  ];

  const WEAPONS = [], EVOLUTIONS = [], SIGS = [], SIG_EVOS = [], MINE = {};
  DEFS.forEach(d => {
    const [id, name, kind, color, unit, needs, desc, rows, eid, ename, ecolor, edesc, estats] = d;
    const W = { id, name, kind, color, unit, evolvesWith: needs, evolution: eid, desc, levels: L(rows), icon: id, maxLevel: 5, lib: true, arsenal: true, glyph: '', glyph2: '' };
    const E = { id: eid, name: ename, from: id, needs, kind, color: ecolor, desc: edesc, stats: Object.assign({}, estats), unit, icon: eid, maxLevel: 1, evo: true, lib: true, arsenal: true, glyph: '', glyph2: '' };
    WEAPONS.push(W); EVOLUTIONS.push(E); MINE[id] = W; MINE[eid] = E;
  });
  SIG_DEFS.forEach(d => {
    const [hero, id, name, kind, color, unit, needs, desc, rows, eid, ename, ecolor, edesc, estats] = d;
    const W = { id, name, desc, kind, levels: L(rows), maxLevel: 5, evolvesWith: needs, evolution: eid, color, icon: id, glyph: '', glyph2: '', sig: true, base: id, hero, tweak: {}, unit, arsenal: true };
    const E = { id: eid, name: ename, desc: edesc, from: id, needs, kind, color: ecolor, stats: Object.assign({}, estats), glyph: '', glyph2: '', icon: eid, maxLevel: 1, evo: true, sigevo: true, base: eid, hero, unit, arsenal: true };
    SIGS.push(W); SIG_EVOS.push(E); MINE[id] = W; MINE[eid] = E;
  });

  const plural = (u, n) => n === 1 ? u : /[^aeiou]y$/.test(u) ? u.slice(0, -1) + 'ies' : /(s|sh|ch|x)$/.test(u) ? u + 'es' : u + 's';
  function getMine(id) { return MINE[id] || null; }
  function statsMine(id, level) {
    const d = MINE[id]; if (!d) return null;
    if (d.evo) return d.stats;
    return d.levels[Math.max(0, Math.min(d.levels.length - 1, (level | 0) - 1))];
  }
  const PERSIST = { kite: 1, focus: 1, static: 1 };
  function levelTextMine(id, level) {
    const d = MINE[id]; if (!d) return '';
    if (d.evo || level <= 1) return d.desc;
    const a = statsMine(id, level - 1), b = statsMine(id, level), out = [];
    if (b.note) out.push(b.note);
    const nc = b.count - a.count;
    if (nc > 0) out.push('+' + nc + ' ' + plural(d.unit, nc));
    if (b.dmg > a.dmg) out.push('+' + Math.round((b.dmg / a.dmg - 1) * 100) + '% damage');
    if (b.pierce > a.pierce && b.pierce < 99) out.push('+' + (b.pierce - a.pierce) + (d.kind === 'static' ? ' jump' : d.kind === 'snowball' ? ' foe flattened' : ' pierce'));
    if (b.area > a.area) out.push('+' + Math.round((b.area / a.area - 1) * 100) + '% area');
    if (b.cd < a.cd && !PERSIST[d.kind]) out.push('-' + Math.round((1 - b.cd / a.cd) * 100) + '% cooldown');
    if (b.dur > a.dur) out.push('lasts longer');
    return out.length ? out.slice(0, 3).join(', ') : 'Stronger';
  }

  // ======================================================================== engine helpers
  let K = null; // HK.run.K, handed to every handler call
  const QA = new Int32Array(1024), QB = new Int32Array(1024), TGT = new Int32Array(64), HITU = new Int32Array(24);
  const EXTRA = { stun: 0, slow: 0 };
  let FL = null;
  function flags(E) { if (!FL) FL = { flung: 'flung' in E, bubbled: 'bubbled' in E, caged: 'caged' in E }; return FL; }
  function spawn(R, kind, w) { const S = K.newShot(R, kind, w); return S.w ? S : null; } // null when the shot pool is full
  function boom(R, x, y, r, w) { if (R.recordEvents) K.ev(R, { type: 'boom', x, y, r, weapon: w ? w.id : null }); }
  function cdOk(R, E, w, cd) { const s = w.slot; if (E.wcd[s] > R.t) return false; E.wcd[s] = R.t + cd; return true; }
  function aimAng(R, x, y, range) {
    const T = K.nearest(R, x, y, range, -1), H = R.hero;
    return T ? Math.atan2(T.y - y, T.x - x) : Math.atan2(H.dirY, H.dirX);
  }
  function liveOf(R, w, kind, i) {
    const sh = R.shots; let n = 0;
    for (let j = 0; j < sh.length; j++) { const S = sh[j]; if (S.w === w && S.kind === kind && S.t < S.life && (i < 0 || S.i === i)) n++; }
    return n;
  }
  function hasHit(S, uid) { const h = S.hits; for (let k = 0; k < h.length; k++) if (h[k] === uid) return true; return false; }
  function copyNear(R, x, y, range, k) { const m = K.nearestK(R, x, y, range, Math.min(k, TGT.length)); for (let i = 0; i < m; i++) TGT[i] = R._q2[i]; return m; }
  // a foe with many neighbours (samples a few random foes near the hero)
  function pickCluster(R, range, rad) {
    const H = R.hero; let best = null, bc = -1;
    for (let k = 0; k < 4; k++) {
      const T = K.randomNear(R, H.x, H.y, range); if (!T) return best;
      const c = K.query(R, T.x, T.y, rad, QB); if (c > bc) { bc = c; best = T; }
    }
    return best;
  }
  // knock a foe flying (it damages foes it crashes into: the engine's E.flung, or a crash splash as a fallback)
  function fling(R, E, dx, dy, sp, dmg, w) {
    if (E.dead || E.boss) return;
    if (K.fling) { K.fling(R, E, dx * sp, dy * sp, 0.5, dmg, w); return; } // the engine's flag: it bowls over what it hits
    const f = E.elite ? 0.4 : 1;
    E.kx = dx * sp * 3 * f; E.ky = dy * sp * 3 * f; E.knock = 0.45;
    K.splash(R, E.x + dx * 26, E.y + dy * 26, 30, dmg, w, 0.8, null);
  }
  // per-foe-cooldown hits in a circle
  function circleHits(R, w, x, y, r, dmg, cd, knock) {
    const n = K.query(R, x, y, r, QA), en = R.enemies;
    for (let k = 0; k < n; k++) { const E = en[QA[k]]; if (cdOk(R, E, w, cd)) K.hitFrom(R, E, dmg, w, x, y, knock, 0); }
    return n;
  }
  // per-foe-cooldown hits along a string from (ax,ay) in direction (c,s), length len
  function stringHits(R, w, ax, ay, c, s, len, dmg, cd) {
    if (len < 12) return;
    const n = K.query(R, ax + c * len / 2, ay + s * len / 2, len / 2 + 4, QB), en = R.enemies;
    for (let k = 0; k < n; k++) {
      const E = en[QB[k]];
      if (K.segDist(E.x, E.y, ax, ay, c, s, len) < E.r + 4 && cdOk(R, E, w, cd)) K.hitEnemy(R, E, dmg, w, 0, 0, 0, 0);
    }
  }
  function segPt(px, py, ax, ay, bx, by) {
    const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy;
    let u = l2 > 0 ? ((px - ax) * dx + (py - ay) * dy) / l2 : 0; u = u < 0 ? 0 : u > 1 ? 1 : u;
    const ex = px - ax - dx * u, ey = py - ay - dy * u; return Math.sqrt(ex * ex + ey * ey);
  }
  function inPoly(px, py, p, n) {
    let inside = false;
    for (let i = 0, j = n - 1; i < n; j = i++) {
      const xi = p[2 * i], yi = p[2 * i + 1], xj = p[2 * j], yj = p[2 * j + 1];
      if ((yi > py) !== (yj > py) && px < (xj - xi) * (py - yi) / (yj - yi) + xi) inside = !inside;
    }
    return inside;
  }
  function ensurePts(S, len) { if (S.pts.length < len) S.pts = new Float32Array(len); } // once per pooled shot object
  // a lightning bolt from (x0,y0) through up to `jumps` foes starting at T (an ordinary 'chain' shot for the look)
  function bolt(R, w, x0, y0, T, jumps, dmg, stun, hop) {
    const C = spawn(R, 'chain', w); if (!C) return;
    C.life = 0.24; C.x = x0; C.y = y0;
    const pts = C.pts; let np = 0, nh = 0;
    pts[np++] = x0; pts[np++] = y0;
    let px = x0, py = y0;
    for (let k = 0; k < jumps && T; k++) {
      pts[np++] = T.x; pts[np++] = T.y; HITU[nh++] = T.uid;
      K.hitFrom(R, T, dmg, w, px, py, 0.3, 0);
      if (stun) K.stunEnemy(T, stun);
      px = T.x; py = T.y;
      if (np >= pts.length - 2 || nh >= HITU.length) break;
      const q = K.query(R, px, py, hop, QA); let best = null, bd = Infinity;
      for (let j = 0; j < q; j++) {
        const O = R.enemies[QA[j]]; let seen = false;
        for (let h = 0; h < nh; h++) if (HITU[h] === O.uid) { seen = true; break; }
        if (seen) continue;
        const dx = O.x - px, dy = O.y - py, dd = dx * dx + dy * dy;
        if (dd < bd) { bd = dd; best = O; }
      }
      T = best;
    }
    C.n = np >> 1;
  }
  // persistent kinds (kite, mirror ball, chalk, magnifying glass, socks): one set of shots per slot, rebuilt when the slot changes
  function persistentFire(R, w, kind, n, init) {
    if (liveOf(R, w, kind, 0) > 0) { w.cdT = 1; return 'set'; }
    for (let i = 0; i < n; i++) { const S = spawn(R, kind, w); if (!S) break; S.i = i; S.n = n; S.life = 1e9; S.dmg = w.e.dmg; init(R, S, w); }
    w.cdT = 1;
    return 'set';
  }
  // the slot changed (level-up, passive, evolution): drop the persistent shot so fire() builds a fresh one next step
  function stale(S, w) { if (S.gen !== w.gen) { w.cdT = 0; return true; } return false; }

  // ======================================================================== kinds
  const KINDS = {};

  // ---------------------------------------------------------------- leap (pogo stick)
  function initHop(R, S, w, left) {
    const e = w.e, H = R.hero;
    S.phase = 0; S.armed = S.vang = e.air; S.life = e.air + 0.6; S.r = e.radius * e.area; S.dmg = e.dmg; S.knock = e.knock;
    S.n = left; S.z = 0; S.x = H.x; S.y = H.y; S.maxR = 0;
    if (H.inv.t < e.air + 0.05) H.inv.t = e.air + 0.05;
  }
  KINDS.leap = {
    fire(R, w, k) {
      K = k;
      const sh = R.shots, H = R.hero;
      if (!K.nearest(R, H.x, H.y, 260, -1)) return false;
      for (let j = 0; j < sh.length; j++) { const S = sh[j]; if (S.w === w && S.kind === 'leap' && S.phase === 0 && S.t < S.life) return false; }
      const S = spawn(R, 'leap', w); if (!S) return false;
      initHop(R, S, w, K.countFor(R, w.e, true) - 1);
      return true;
    },
    update(R, S, dt, k) {
      K = k; const w = S.w; if (!w) return true;
      const e = w.e, H = R.hero;
      if (S.phase === 0) {
        S.armed -= dt;
        const p = 1 - Math.max(0, S.armed) / S.vang;
        S.z = Math.sin(Math.PI * p) * (S.evo ? 58 : 44);
        if (H.moving) { H.x += H.dirX * e.speed * dt; H.y += H.dirY * e.speed * dt; }
        if (H.inv.t < S.armed) H.inv.t = S.armed;
        S.x = H.x; S.y = H.y;
        if (S.armed <= 0) {
          S.phase = 1; S.z = 0; S.life = S.t + (S.evo ? 0.45 : 0.32);
          EXTRA.stun = e.stun || 0; EXTRA.slow = 0;
          K.splash(R, S.x, S.y, S.r, S.dmg, w, S.knock, EXTRA.stun ? EXTRA : null);
          boom(R, S.x, S.y, S.r, w);
          if (S.evo && e.quake) { S.maxR = S.r * e.quake; S.rPrev = S.r; S.hits.length = 0; }
          if (S.n > 0) { const N = spawn(R, 'leap', w); if (N) initHop(R, N, w, S.n - 1); }
        }
      } else if (S.maxR > S.r) { // Pogo-Quake aftershock: the ring rolls outward and hits everything it passes
        S.rPrev = S.r; S.r = Math.min(S.maxR, S.r + e.radius * e.area * 3.2 * dt);
        const n = K.query(R, S.x, S.y, S.r, QA), en = R.enemies;
        for (let q = 0; q < n; q++) {
          const E = en[QA[q]], dx = E.x - S.x, dy = E.y - S.y;
          if (Math.sqrt(dx * dx + dy * dy) + E.r < S.rPrev * 0.98 || hasHit(S, E.uid)) continue;
          S.hits.push(E.uid);
          K.hitFrom(R, E, S.dmg * e.quakeDmg, w, S.x, S.y, 1.2, 0);
          K.stunEnemy(E, e.stun);
        }
      }
      return false;
    }
  };

  // ---------------------------------------------------------------- yoyo
  KINDS.yoyo = {
    fire(R, w, k) {
      K = k; const e = w.e, H = R.hero, range = e.range * e.area;
      if (!K.nearest(R, H.x, H.y, range * 1.6, -1)) return false;
      const a = aimAng(R, H.x, H.y, range * 1.6), n = K.countFor(R, e, false);
      for (let i = 0; i < n; i++) {
        const S = spawn(R, 'yoyo', w); if (!S) break;
        S.ang = S.vang = a + (n > 1 ? (i - (n - 1) / 2) * 0.6 : 0); S.len = range; S.life = e.dur; S.r = e.radius * e.area; S.dmg = e.dmg; S.knock = e.knock;
      }
      return true;
    },
    update(R, S, dt, k) {
      K = k; const w = S.w; if (!w) return true;
      const e = w.e, H = R.hero, p = S.t / S.life;
      let d, a = S.vang;
      if (!S.evo) d = S.len * Math.sin(Math.PI * p);
      else if (p < 0.22) d = S.len * Math.sin(p / 0.22 * Math.PI / 2);
      else if (p < 0.78) { d = S.len; a = S.vang + TAU * (p - 0.22) / 0.56; }
      else d = S.len * Math.cos((p - 0.78) / 0.22 * Math.PI / 2);
      S.ang = a;
      const c = Math.cos(a), s = Math.sin(a);
      S.x = H.x + c * d; S.y = H.y + s * d;
      circleHits(R, w, S.x, S.y, S.r, S.dmg, e.hitCd, S.knock);
      stringHits(R, w, H.x, H.y, c, s, d - S.r, S.dmg * e.string, e.hitCd);
      return false;
    }
  };

  // ---------------------------------------------------------------- roll (bowling ball)
  KINDS.roll = {
    fire(R, w, k) {
      K = k; const e = w.e, H = R.hero;
      if (!K.nearest(R, H.x, H.y, 460, -1)) return false;
      const n = K.countFor(R, e, false), a0 = aimAng(R, H.x, H.y, 460);
      for (let i = 0; i < n; i++) {
        const S = spawn(R, 'roll', w); if (!S) break;
        const a = a0 + (n > 1 ? (i - (n - 1) / 2) * 0.34 : 0);
        S.vx = Math.cos(a) * e.speed; S.vy = Math.sin(a) * e.speed; S.r = e.radius * e.area; S.life = e.dur; S.dmg = e.dmg; S.knock = e.knock; S.ang = 0;
        S.x = H.x + Math.cos(a) * 12; S.y = H.y + Math.sin(a) * 12; S.rt = 0.1;
      }
      return true;
    },
    update(R, S, dt, k) {
      K = k; const w = S.w; if (!w) return true;
      const e = w.e;
      const sp = Math.sqrt(S.vx * S.vx + S.vy * S.vy) || 1;
      if (S.evo && e.hook) { // the hook: curve gently into the nearest foe ahead
        S.rt -= dt;
        if (S.rt <= 0) { S.rt = 0.25; const T = K.nearest(R, S.x + S.vx * 0.45, S.y + S.vy * 0.45, 220, -1); S.target = T; S.tu = T ? T.uid : 0; }
        const T = S.target;
        if (T && !T.dead && T.uid === S.tu) {
          const cur = Math.atan2(S.vy, S.vx), da = K.angNorm(Math.atan2(T.y - S.y, T.x - S.x) - cur), mx = e.hook * dt;
          const na = cur + (da > mx ? mx : da < -mx ? -mx : da);
          S.vx = Math.cos(na) * sp; S.vy = Math.sin(na) * sp;
        }
      }
      S.x += S.vx * dt; S.y += S.vy * dt; S.ang += sp * dt / S.r;
      const ux = S.vx / sp, uy = S.vy / sp;
      const n = K.query(R, S.x, S.y, S.r, QA), en = R.enemies;
      for (let q = 0; q < n; q++) {
        const E = en[QA[q]];
        if (hasHit(S, E.uid)) continue;
        S.hits.push(E.uid);
        K.hitEnemy(R, E, S.dmg, w, ux, uy, S.knock, 0);
        if (!E.dead && !E.boss) {
          const side = (E.x - S.x) * -uy + (E.y - S.y) * ux >= 0 ? 1 : -1;
          let fx = ux * 0.55 - uy * side * 0.85, fy = uy * 0.55 + ux * side * 0.85; const fl = Math.sqrt(fx * fx + fy * fy); fx /= fl; fy /= fl;
          fling(R, E, fx, fy, e.fling, S.dmg * e.flingDmg, w);
        }
      }
      return false;
    },
    expire(R, S, k) {
      K = k; const w = S.w; S.target = null; if (!w || !S.evo || !w.e.strike) return;
      K.splash(R, S.x, S.y, S.r * w.e.strike, S.dmg * 1.3, w, 3, null); // STRIKE!
      boom(R, S.x, S.y, S.r * w.e.strike, w);
    }
  };

  // ---------------------------------------------------------------- sticky (glitter bomb)
  function plant(R, w, T, dmg, gen, fuse) {
    const S = spawn(R, 'sticky', w); if (!S) return;
    const e = w.e;
    S.target = T; S.tu = T.uid; S.x = T.x; S.y = T.y; S.armed = fuse; S.life = fuse + 1;
    S.r = (gen ? 5.5 : 7.5) * e.area; S.maxR = e.radius * e.area * (gen ? 0.8 : 1); S.dmg = dmg; S.n = gen; S.knock = e.knock;
  }
  function popSticky(R, S) {
    const w = S.w, e = w.e, n = K.query(R, S.x, S.y, S.maxR, QA), en = R.enemies;
    let kids = 0;
    for (let q = 0; q < n; q++) {
      const E = en[QA[q]];
      K.hitFrom(R, E, S.dmg, w, S.x, S.y, S.knock, 0);
      if (S.evo && e.slow) K.slowEnemy(E, e.slow, 1.5);
      if (E.dead && S.n < e.gens && kids < e.kids) { // whoever the pop finishes passes a fresh bomb on
        const T = K.nearest(R, E.x, E.y, 170, E.uid);
        if (T) { plant(R, w, T, S.dmg * e.kidDmg, S.n + 1, e.fuse * 0.55); kids++; }
      }
    }
    boom(R, S.x, S.y, S.maxR, w);
  }
  KINDS.sticky = {
    fire(R, w, k) {
      K = k; const e = w.e, H = R.hero, n = K.countFor(R, e, false);
      let any = false;
      for (let i = 0; i < n; i++) { const T = K.randomNear(R, H.x, H.y, e.range); if (!T) break; any = true; plant(R, w, T, e.dmg, 0, e.fuse); }
      return any;
    },
    update(R, S, dt, k) {
      K = k; if (!S.w) return true;
      const T = S.target;
      if (T) { if (T.dead || T.uid !== S.tu) S.target = null; else { S.x = T.x; S.y = T.y; } }
      S.armed -= dt;
      if (S.armed > 0) return false;
      popSticky(R, S);
      S.target = null;
      return true;
    },
    expire(R, S, k) { K = k; if (S.w) popSticky(R, S); S.target = null; }
  };

  // ---------------------------------------------------------------- charge (shopping cart)
  function launchCart(R, w, tx, ty, a, delay) {
    const S = spawn(R, 'charge', w); if (!S) return;
    const e = w.e, c = Math.cos(a), s = Math.sin(a), Ln = (R.view.w * 0.5 + 340) / Math.max(0.85, Math.abs(c));
    S.x = tx - c * Ln; S.y = ty - s * Ln; S.vx = c * e.speed; S.vy = s * e.speed; S.ang = a; S.r = e.radius * e.area;
    S.life = 2 * Ln / e.speed; S.dmg = e.dmg; S.knock = e.knock; S.delay = delay;
  }
  KINDS.charge = {
    fire(R, w, k) {
      K = k; const e = w.e, H = R.hero;
      const T = K.randomNear(R, H.x, H.y, 300); if (!T) return false;
      const n = K.countFor(R, e, false), tx = T.x, ty = T.y;
      for (let i = 0; i < n; i++) {
        let ux = tx, uy = ty;
        if (i > 0) { const U = K.randomNear(R, H.x, H.y, 300); if (U) { ux = U.x; uy = U.y; } }
        const a = (K.rnd(R) < 0.5 ? 0 : Math.PI) + (K.rnd(R) - 0.5) * 0.5;
        if (w.evo && e.lanes) { // Black Friday: a wall of carts side by side
          const px = -Math.sin(a), py = Math.cos(a), mid = (e.lanes - 1) / 2;
          for (let l = 0; l < e.lanes; l++) { const o = (l - mid) * e.gap; launchCart(R, w, ux + px * o, uy + py * o, a, i * 0.55 + Math.abs(l - mid) * 0.05); }
        } else launchCart(R, w, ux, uy, a, i * 0.35);
      }
      return true;
    },
    update(R, S, dt, k) {
      K = k; const w = S.w; if (!w) return true;
      S.x += S.vx * dt; S.y += S.vy * dt;
      const c = Math.cos(S.ang), s = Math.sin(S.ang), n = K.query(R, S.x, S.y, S.r, QA), en = R.enemies;
      for (let q = 0; q < n; q++) {
        const E = en[QA[q]];
        if (hasHit(S, E.uid)) continue;
        S.hits.push(E.uid);
        const side = (E.x - S.x) * -s + (E.y - S.y) * c >= 0 ? 1 : -1;
        K.hitEnemy(R, E, S.dmg, w, c * 0.5 - s * side * 0.85, s * 0.5 + c * side * 0.85, S.knock, 0);
        if (S.evo && w.e.stun) K.stunEnemy(E, w.e.stun);
      }
      return false;
    }
  };

  // ---------------------------------------------------------------- popcorn
  function popKernel(R, S) {
    const w = S.w, e = w.e;
    K.splash(R, S.x, S.y, 24 * e.area, S.dmg * 0.8, w, 0.5, null);
    const m = copyNear(R, S.x, S.y, 170, e.pieces);
    for (let j = 0; j < e.pieces; j++) {
      let a;
      if (j < m) { const E = R.enemies[TGT[j]]; a = Math.atan2(E.y - S.y, E.x - S.x) + (K.rnd(R) - 0.5) * 0.3; } else a = K.rnd(R) * TAU;
      const P = spawn(R, 'projectile', w); if (!P) break;
      const sp = e.speed * (0.85 + 0.3 * K.rnd(R));
      P.x = S.x; P.y = S.y; P.vx = Math.cos(a) * sp; P.vy = Math.sin(a) * sp; P.ang = a; P.r = 4 * e.area; P.life = 0.5;
      P.dmg = S.dmg; P.n = e.bounce; P.pierce = e.bounce + 1; P.knock = e.knock; P.glyph = ''; P.glyph2 = '';
    }
    boom(R, S.x, S.y, 24 * e.area, w);
  }
  KINDS.popcorn = {
    fire(R, w, k) {
      K = k; const e = w.e, H = R.hero;
      if (!K.nearest(R, H.x, H.y, e.range, -1)) return false;
      const n = K.countFor(R, e, false);
      for (let i = 0; i < n; i++) {
        const T = K.randomNear(R, H.x, H.y, e.range), S = spawn(R, 'popcorn', w); if (!S) break;
        if (T) { S.x = T.x + (K.rnd(R) - 0.5) * 50; S.y = T.y + (K.rnd(R) - 0.5) * 50; }
        else { const a = K.rnd(R) * TAU, d = 40 + K.rnd(R) * e.range * 0.5; S.x = H.x + Math.cos(a) * d; S.y = H.y + Math.sin(a) * d; }
        S.armed = e.fuse * (0.8 + 0.4 * K.rnd(R)); S.life = 30; S.r = 5 * e.area; S.dmg = e.dmg; S.n = w.evo ? (e.pops || 1) : 1;
      }
      return true;
    },
    update(R, S, dt, k) {
      K = k; const w = S.w; if (!w) return true;
      S.armed -= dt;
      if (S.armed > 0) return false;
      popKernel(R, S);
      if (--S.n > 0) { // Movie Night: the kernel hops onto a new victim and pops again
        const T = K.randomNear(R, S.x, S.y, 200);
        if (T) { S.x = T.x + (K.rnd(R) - 0.5) * 30; S.y = T.y + (K.rnd(R) - 0.5) * 30; }
        else { S.x += (K.rnd(R) - 0.5) * 120; S.y += (K.rnd(R) - 0.5) * 120; }
        S.armed = w.e.fuse * 0.45;
        return false;
      }
      return true;
    }
  };

  // ---------------------------------------------------------------- kite
  function initKite(R, S) { S.vang = 0; S.tickT = 0.5 + S.i * 0.4; S.x = R.hero.x; S.y = R.hero.y; }
  KINDS.kite = {
    fire(R, w, k) { K = k; return persistentFire(R, w, 'kite', K.countFor(R, w.e, true), initKite); },
    update(R, S, dt, k) {
      K = k; const w = S.w; if (!w || stale(S, w)) return true;
      const e = w.e, H = R.hero;
      S.vang += e.speed * dt;
      const th = S.vang + S.i / S.n * TAU, sn = Math.sin(th), cs = Math.cos(th), den = 1 + sn * sn, A = e.radius * e.area;
      let lx = A * 1.2 * cs / den, ly = A * sn * cs / den;
      if (S.i & 1) { const t = lx; lx = ly; ly = t; }
      S.x = H.x + lx; S.y = H.y + ly - 10; S.r = e.size * e.area; S.dmg = e.dmg;
      circleHits(R, w, S.x, S.y, S.r, S.dmg, e.hitCd, e.knock);
      const dx = S.x - H.x, dy = S.y - H.y, d = Math.sqrt(dx * dx + dy * dy) || 1;
      stringHits(R, w, H.x, H.y, dx / d, dy / d, d - S.r, S.dmg * e.string, e.hitCd);
      if (S.evo && e.zap) { // Lightning Kite: bolts strike the kite and arc into the crowd
        S.tickT -= dt;
        if (S.tickT <= 0) {
          S.tickT = e.zap;
          const T = K.nearest(R, S.x, S.y, 190, -1);
          if (T) bolt(R, w, S.x, S.y, T, e.arcs, S.dmg * e.zapMul, 0.25, 140);
        }
      }
      return false;
    }
  };

  // ---------------------------------------------------------------- reflect (mirror ball)
  function reflectShot(R, w, x, y, n) {
    const e = w.e, T = K.nearest(R, x, y, 420, -1), base = T ? Math.atan2(T.y - y, T.x - x) : K.rnd(R) * TAU;
    for (let j = 0; j < n; j++) {
      const P = spawn(R, 'projectile', w); if (!P) return;
      const a = base + (n > 1 ? (j - (n - 1) / 2) * 0.32 : 0);
      P.x = x; P.y = y; P.vx = Math.cos(a) * e.speed; P.vy = Math.sin(a) * e.speed; P.ang = a; P.r = 7 * e.area; P.life = 1.4;
      P.dmg = e.dmg; P.pierce = e.pierce; P.knock = e.knock; P.glyph = ''; P.glyph2 = '';
    }
  }
  // hostile bullets within rad of (x,y) (and, if arc > 0, inside the wedge ang +- arc) are removed and handed to cb
  function catchBullets(R, w, x, y, rad, ang, arc, cb, max) {
    const sh = R.shots, r2 = rad * rad; let got = 0;
    for (let j = 0; j < sh.length && got < max; j++) {
      const O = sh[j];
      if (!O.hostile || O.t >= O.life || O.delay > 0 || (O.kind !== 'eshot' && O.kind !== 'orb')) continue;
      const dx = O.x - x, dy = O.y - y; if (dx * dx + dy * dy > r2) continue;
      if (arc > 0 && Math.abs(K.angNorm(Math.atan2(dy, dx) - ang)) > arc) continue;
      O.life = O.t; got++;
      cb(R, w, O.x, O.y, dx, dy);
    }
    return got;
  }
  function onReflect(R, w, x, y) { reflectShot(R, w, x, y, w.e.count); }
  function initBall(R, S) { S.tickT = 0.6; S.phase = 0; S.x = R.hero.x; S.y = R.hero.y - 46; }
  KINDS.reflect = {
    fire(R, w, k) { K = k; return persistentFire(R, w, 'reflect', 1, initBall); },
    update(R, S, dt, k) {
      K = k; const w = S.w; if (!w || stale(S, w)) return true;
      const e = w.e, H = R.hero, rad = e.radius * e.area;
      S.x = H.x; S.y = H.y - 46; S.r = S.evo ? 13 : 10;
      if (S.phase > 0) S.phase = Math.max(0, S.phase - dt * 2.2);
      if (catchBullets(R, w, H.x, H.y, rad, 0, 0, onReflect, 6)) S.phase = 1;
      S.tickT -= dt;
      if (S.tickT <= 0) { // disco pulse: dazzle (slow) and sting everything near you
        S.tickT = e.cd;
        if (K.nearest(R, H.x, H.y, rad, -1)) {
          EXTRA.stun = 0; EXTRA.slow = e.slow;
          K.splash(R, H.x, H.y, rad, e.dmg * e.pulse, w, 0.5, EXTRA);
          S.phase = 1;
          if (S.evo && e.sparks) for (let j = 0; j < e.sparks; j++) { // Disco Inferno: burning sparkles in every direction
            const P = spawn(R, 'spread', w); if (!P) break;
            const a = j / e.sparks * TAU + S.t;
            P.x = S.x; P.y = S.y; P.vx = Math.cos(a) * 300; P.vy = Math.sin(a) * 300; P.ang = a; P.r = 6 * e.area; P.life = 0.55;
            P.dmg = e.dmg * 0.6; P.pierce = 2; P.knock = 0.5; P.glyph = ''; P.glyph2 = '';
          }
        }
      }
      return false;
    }
  };

  // ---------------------------------------------------------------- chalk
  function addPt(S, x, y, cap) {
    const p = S.pts;
    while (S.n >= cap) { p.copyWithin(0, 2, S.n * 2); S.n--; }
    p[S.n * 2] = x; p[S.n * 2 + 1] = y; S.n++;
  }
  function chalkFill(R, S, w) {
    const e = w.e, p = S.pts, n = S.n;
    let cx = 0, cy = 0;
    for (let i = 0; i < n; i++) { cx += p[2 * i]; cy += p[2 * i + 1]; }
    cx /= n; cy /= n;
    let rad = 0;
    for (let i = 0; i < n; i++) { const dx = p[2 * i] - cx, dy = p[2 * i + 1] - cy, d = dx * dx + dy * dy; if (d > rad) rad = d; }
    rad = Math.sqrt(rad);
    const wid = e.wid * e.area, q = K.query(R, cx, cy, rad + wid, QA), en = R.enemies;
    for (let j = 0; j < q; j++) {
      const E = en[QA[j]];
      if (inPoly(E.x, E.y, p, n)) { K.hitEnemy(R, E, e.dmg, w, 0, 0, 0, 0); continue; }
      let md = Infinity;
      for (let i = 1; i < n && md > wid; i++) { const d = segPt(E.x, E.y, p[2 * i - 2], p[2 * i - 1], p[2 * i], p[2 * i + 1]); if (d < md) md = d; }
      if (md <= wid * 0.5 + E.r) K.hitEnemy(R, E, e.dmg * e.line, w, 0, 0, 0, 0);
    }
    if (S.evo && e.dur > 0 && n >= 4) { // Masterpiece: the shape stays on the ground and keeps zapping
      const P = spawn(R, 'chalk', w);
      if (P) {
        ensurePts(P, n * 2); for (let i = 0; i < n * 2; i++) P.pts[i] = p[i];
        P.n = n; P.i = 1; P.phase = 1; P.life = e.dur; P.tickT = 0.5; P.dmg = e.dmg * e.paintDmg; P.x = cx; P.y = cy; P.r = rad;
      }
    }
  }
  function initChalk(R, S, w) { ensurePts(S, 128); S.n = 0; addPt(S, R.hero.x, R.hero.y, 64); S.sx = R.hero.x; S.sy = R.hero.y; S.tickT = w.e.cd; S.phase = 0; S.rt = 0; }
  KINDS.chalk = {
    fire(R, w, k) { K = k; return persistentFire(R, w, 'chalk', 1, initChalk); },
    update(R, S, dt, k) {
      K = k; const w = S.w; if (!w) return true;
      const e = w.e;
      if (S.i === 1) { // a finished painting
        S.tickT -= dt;
        if (S.tickT <= 0) {
          S.tickT = 0.5;
          const q = K.query(R, S.x, S.y, S.r, QA), en = R.enemies;
          for (let j = 0; j < q; j++) { const E = en[QA[j]]; if (inPoly(E.x, E.y, S.pts, S.n)) { K.hitEnemy(R, E, S.dmg, w, 0, 0, 0, 0); K.slowEnemy(E, e.slow || 0.3, 0.7); } }
        }
        return false;
      }
      if (stale(S, w)) return true;
      const H = R.hero;
      S.x = H.x; S.y = H.y;
      if (S.rt > 0) { S.rt -= dt; if (S.rt <= 0) { S.phase = 0; S.n = 0; addPt(S, H.x, H.y, 64); S.sx = H.x; S.sy = H.y; } return false; }
      const dx = H.x - S.sx, dy = H.y - S.sy;
      if (dx * dx + dy * dy > 256) { addPt(S, H.x, H.y, Math.min(64, e.maxPts)); S.sx = H.x; S.sy = H.y; }
      S.tickT -= dt;
      if (S.tickT <= 0) { S.tickT = e.cd; if (S.n >= 3) { chalkFill(R, S, w); S.phase = 1; S.rt = 0.35; } }
      return false;
    }
  };

  // ---------------------------------------------------------------- stasis (alarm clock)
  function freezeIn(R, S, t) {
    const n = K.query(R, S.x, S.y, S.r, QA), en = R.enemies;
    for (let q = 0; q < n; q++) {
      const E = en[QA[q]];
      if (E.boss) { K.slowEnemy(E, 0.5, t); continue; }
      const f = E.elite ? t * 0.5 : t;
      if (E.frozen < f) E.frozen = f;
      if (E.stunT < f) E.stunT = f;
      E.kx = E.ky = 0;
    }
  }
  function ringClock(R, w, x, y, r, dur, snooze, dmg) {
    const S = spawn(R, 'stasis', w); if (!S) return;
    S.x = x; S.y = y; S.r = r; S.life = dur + 0.35; S.dmg = dmg; S.n = snooze; S.tickT = w.e.tick; S.phase = 0; S.maxR = dur;
    freezeIn(R, S, dur);
  }
  KINDS.stasis = {
    fire(R, w, k) {
      K = k; const e = w.e, n = K.countFor(R, e, false), rad = e.radius * e.area;
      let any = false;
      for (let i = 0; i < n; i++) { const T = pickCluster(R, 300, rad); if (!T) break; any = true; ringClock(R, w, T.x, T.y, rad, e.dur, w.evo ? (e.snooze || 0) : 0, e.dmg); }
      return any;
    },
    update(R, S, dt, k) {
      K = k; const w = S.w; if (!w) return true;
      const e = w.e, left = S.maxR - S.t;
      if (S.phase === 0) {
        S.tickT -= dt;
        if (S.tickT <= 0 && left > 0) {
          S.tickT += e.tick;
          if (S.evo) freezeIn(R, S, left); // Five More Minutes: anyone wandering in freezes too
          const n = K.query(R, S.x, S.y, S.r, QA), en = R.enemies;
          for (let q = 0; q < n; q++) { const E = en[QA[q]]; if (E.frozen > 0 || E.boss) K.hitEnemy(R, E, S.dmg, w, 0, 0, 0, 0); }
        }
        if (left <= 0) { // RIIING
          S.phase = 1;
          K.splash(R, S.x, S.y, S.r, S.dmg * e.ring, w, e.knock, null);
          boom(R, S.x, S.y, S.r, w);
          if (S.n > 0) ringClock(R, w, S.x, S.y, S.r * 1.2, e.dur * 0.6, S.n - 1, S.dmg);
        }
      }
      return false;
    }
  };

  // ---------------------------------------------------------------- cannon
  KINDS.cannon = {
    fire(R, w, k) {
      K = k; const e = w.e, H = R.hero;
      if (!K.nearest(R, H.x, H.y, 480, -1)) return false;
      const n = K.countFor(R, e, false), a0 = aimAng(R, H.x, H.y, 480);
      for (let i = 0; i < n; i++) {
        const S = spawn(R, 'cannon', w); if (!S) break;
        S.ang = a0 + (n > 1 ? (i - (n - 1) / 2) * 0.28 : 0); S.armed = e.charge; S.x = H.x; S.y = H.y; S.r = e.radius * e.area;
        S.life = e.charge + e.dur; S.dmg = e.dmg; S.knock = e.knock; S.i = i; S.tickT = 0;
      }
      return true;
    },
    update(R, S, dt, k) {
      K = k; const w = S.w; if (!w) return true;
      const e = w.e, H = R.hero, c = Math.cos(S.ang), s = Math.sin(S.ang);
      if (S.armed > 0) {
        S.armed -= dt; S.x = H.x + c * 14; S.y = H.y + s * 14;
        if (S.armed <= 0) { S.vx = c * e.speed; S.vy = s * e.speed; if (S.i === 0) { H.x -= c * e.recoil; H.y -= s * e.recoil; } }
        return false;
      }
      S.x += S.vx * dt; S.y += S.vy * dt;
      const n = K.query(R, S.x, S.y, S.r, QA), en = R.enemies;
      for (let q = 0; q < n; q++) { const E = en[QA[q]]; if (hasHit(S, E.uid)) continue; S.hits.push(E.uid); K.hitEnemy(R, E, S.dmg, w, c, s, S.knock, 0); }
      if (S.evo && e.shell) { // Confetti Artillery: shells pop all along the path
        S.tickT += e.speed * dt;
        if (S.tickT >= e.shell) { S.tickT -= e.shell; K.splash(R, S.x, S.y, S.r * 1.8, S.dmg * e.shellDmg, w, 1, null); boom(R, S.x, S.y, S.r * 1.8, w); }
      }
      return false;
    }
  };

  // ---------------------------------------------------------------- wander (spinning tops)
  KINDS.wander = {
    fire(R, w, k) {
      K = k; const e = w.e, H = R.hero;
      if (!K.nearest(R, H.x, H.y, 400, -1)) return false;
      const n = K.countFor(R, e, false);
      for (let i = 0; i < n; i++) {
        const S = spawn(R, 'wander', w); if (!S) break;
        const a = K.rnd(R) * TAU;
        S.vx = Math.cos(a) * e.speed; S.vy = Math.sin(a) * e.speed; S.x = H.x + Math.cos(a) * 16; S.y = H.y + Math.sin(a) * 16;
        S.r = S.maxR = e.radius * e.area; S.life = e.dur; S.dmg = e.dmg; S.knock = e.knock; S.ang = 0;
      }
      return true;
    },
    update(R, S, dt, k) {
      K = k; const w = S.w; if (!w) return true;
      const e = w.e, H = R.hero, sp = e.speed;
      S.ang += 16 * dt;
      let vx = S.vx, vy = S.vy;
      const wob = (K.rnd(R) - 0.5) * 3 * dt, cw = Math.cos(wob), sw = Math.sin(wob), nx = vx * cw - vy * sw; vy = vx * sw + vy * cw; vx = nx;
      const dx = S.x - H.x, dy = S.y - H.y, d2 = dx * dx + dy * dy, Lm = e.leash;
      if (d2 > Lm * Lm) { const d = Math.sqrt(d2); vx -= dx / d * sp * 3 * dt; vy -= dy / d * sp * 3 * dt; }
      const l = Math.sqrt(vx * vx + vy * vy) || 1; S.vx = vx / l * sp; S.vy = vy / l * sp;
      S.x += S.vx * dt; S.y += S.vy * dt;
      if (S.evo && e.grow) S.r = S.maxR * (1 + e.grow * S.t / S.life);
      const n = K.query(R, S.x, S.y, S.r, QA), en = R.enemies;
      let bounced = false;
      for (let q = 0; q < n; q++) {
        const E = en[QA[q]];
        if (!cdOk(R, E, w, e.hitCd)) continue;
        K.hitFrom(R, E, S.dmg, w, S.x, S.y, S.knock, 0);
        if (!bounced) {
          bounced = true;
          const a = Math.atan2(S.y - E.y, S.x - E.x) + (K.rnd(R) - 0.5) * 1.8;
          S.vx = Math.cos(a) * sp; S.vy = Math.sin(a) * sp;
          if (S.evo && e.sparkle) { K.splash(R, S.x, S.y, 40 * e.area, S.dmg * e.sparkle, w, 0.8, null); boom(R, S.x, S.y, 40 * e.area, w); }
        }
      }
      return false;
    }
  };

  // ---------------------------------------------------------------- swarm (bee hive)
  function spawnBee(R, w, x, y, a) {
    const S = spawn(R, 'swarm', w); if (!S) return;
    const e = w.e;
    S.x = x + Math.cos(a) * 8; S.y = y + Math.sin(a) * 8; S.ang = a; S.r = 4 * e.area; S.life = e.dur; S.dmg = e.dmg; S.n = e.stings; S.phase = 0;
    const T = K.randomNear(R, x, y, e.range); S.target = T; S.tu = T ? T.uid : 0; S.tickT = 0; S.vang = K.rnd(R) * TAU;
  }
  KINDS.swarm = {
    fire(R, w, k) {
      K = k; const e = w.e, H = R.hero;
      if (!K.nearest(R, H.x, H.y, e.range, -1)) return false;
      const n = K.countFor(R, e, false);
      for (let i = 0; i < n; i++) spawnBee(R, w, H.x, H.y, K.rnd(R) * TAU);
      return true;
    },
    update(R, S, dt, k) {
      K = k; const w = S.w; if (!w) { S.target = null; return true; }
      const e = w.e, H = R.hero;
      let T = null, tx = H.x, ty = H.y;
      if (S.phase === 0) {
        T = S.target;
        if (!T || T.dead || T.uid !== S.tu) { T = K.randomNear(R, S.x, S.y, 220); S.target = T; S.tu = T ? T.uid : 0; if (!T) S.phase = 2; }
        if (T) { tx = T.x; ty = T.y; }
      }
      S.vang += dt * 9;
      const wx = tx + Math.cos(S.vang) * 14, wy = ty + Math.sin(S.vang * 1.3) * 14;
      const da = K.angNorm(Math.atan2(wy - S.y, wx - S.x) - S.ang), mx = 10 * dt;
      S.ang += da > mx ? mx : da < -mx ? -mx : da;
      S.x += Math.cos(S.ang) * e.speed * dt; S.y += Math.sin(S.ang) * e.speed * dt;
      if (T) {
        const dx = T.x - S.x, dy = T.y - S.y, rr = T.r + 10;
        if (dx * dx + dy * dy < rr * rr) {
          S.tickT -= dt;
          if (S.tickT <= 0) {
            S.tickT = e.hitCd;
            K.hitEnemy(R, T, S.dmg, w, 0, 0, 0, 0);
            if (S.evo && e.slow) {
              K.slowEnemy(T, e.slow, 1);
              if (T.dead && liveOf(R, w, 'swarm', -1) < e.cap) spawnBee(R, w, T.x, T.y, K.rnd(R) * TAU); // a new bee hatches
            }
            if (--S.n <= 0) { S.phase = 2; S.target = null; }
          }
        }
      }
      if (S.phase === 2) { S.target = null; const dx = H.x - S.x, dy = H.y - S.y; if (dx * dx + dy * dy < 324) return true; }
      return false;
    },
    expire(R, S) { S.target = null; }
  };

  // ---------------------------------------------------------------- grid (disco floor)
  function litTile(p, i, j) {
    if (p === 0) return ((i + j) & 1) === 0;
    if (p === 1) return ((i + j) & 1) === 1;
    const c = Math.max(Math.abs(i), Math.abs(j));
    return p === 2 ? (c & 1) === 0 : (c & 1) === 1;
  }
  KINDS.grid = {
    fire(R, w, k) {
      K = k; const e = w.e, H = R.hero, T = e.wid * e.area, sz = e.size;
      if (!K.nearest(R, H.x, H.y, (sz + 1) * T * 1.5, -1)) return false;
      const beat = w.seq++, drop = w.evo && e.drop > 0 && beat % e.drop === e.drop - 1, p = beat & 3;
      const cx = Math.floor(H.x / T), cy = Math.floor(H.y / T), en = R.enemies, h = T / 2;
      for (let i = -sz; i <= sz; i++) for (let j = -sz; j <= sz; j++) {
        if (!drop && !litTile(p, i, j)) continue;
        const S = spawn(R, 'grid', w); if (!S) return true;
        S.x = (cx + i + 0.5) * T; S.y = (cy + j + 0.5) * T; S.wid = T; S.r = h; S.phase = 1; S.life = Math.max(0.2, e.cd * 0.95); S.dmg = e.dmg * (drop ? 2 : 1);
        const n = K.query(R, S.x, S.y, T * 0.72, QA);
        for (let q = 0; q < n; q++) {
          const E = en[QA[q]];
          if (Math.abs(E.x - S.x) > h + E.r * 0.5 || Math.abs(E.y - S.y) > h + E.r * 0.5) continue;
          K.hitEnemy(R, E, S.dmg, w, 0, 0, 0, 0);
          if (drop && e.stun) K.stunEnemy(E, e.stun);
        }
      }
      if (drop) boom(R, H.x, H.y, (sz + 0.5) * T, w);
      return true;
    },
    update() { return false; }
  };

  // ---------------------------------------------------------------- focus (magnifying glass)
  function pickTough(R, x, y, range, i) {
    const n = K.query(R, x, y, range, QA), en = R.enemies;
    let b1 = null, b2 = null;
    for (let q = 0; q < n; q++) {
      const E = en[QA[q]];
      if (!b1 || E.hp > b1.hp) { b2 = b1; b1 = E; } else if (!b2 || E.hp > b2.hp) b2 = E;
    }
    if (i === 0 || !b2) return b1;
    if (i === 1) return b2;
    return n ? en[QA[(K.rnd(R) * n) | 0]] : null;
  }
  function initDot(R, S) { S.x = R.hero.x; S.y = R.hero.y - 30; S.phase = 0; S.rt = 0; S.tickT = 0; S.target = null; S.r = 9; }
  KINDS.focus = {
    fire(R, w, k) { K = k; return persistentFire(R, w, 'focus', K.countFor(R, w.e, true), initDot); },
    update(R, S, dt, k) {
      K = k; const w = S.w; if (!w || stale(S, w)) { S.target = null; return true; }
      const e = w.e, H = R.hero;
      S.r = 9 * e.area;
      let T = S.target;
      if (T) {
        const dx = T.x - H.x, dy = T.y - H.y, rr = e.range * 1.4;
        if (T.dead || T.uid !== S.tu || dx * dx + dy * dy > rr * rr) { T = null; S.target = null; if (!S.evo) S.phase = 0; }
      }
      if (!T) { S.rt -= dt; if (S.rt <= 0) { S.rt = 0.12; T = pickTough(R, H.x, H.y, e.range, S.i); S.target = T; S.tu = T ? T.uid : 0; } }
      if (T) {
        const dx = T.x - S.x, dy = T.y - S.y, d = Math.sqrt(dx * dx + dy * dy), step = e.speed * dt;
        if (d <= step + 4) {
          S.x = T.x; S.y = T.y;
          S.tickT -= dt;
          if (S.tickT <= 0) {
            S.tickT += e.tick;
            S.phase = Math.min(1, S.phase + e.tick / e.heat);
            const dmg = e.dmg * (1 + (e.heatMul - 1) * S.phase);
            K.hitEnemy(R, T, dmg, w, 0, 0, 0, 0);
            if (S.evo && e.ignite && S.phase >= 1) K.splash(R, S.x, S.y, e.ignite * e.area, dmg * 0.4, w, 0, null); // ignition
          }
        } else { S.x += dx / d * step; S.y += dy / d * step; }
      } else {
        const ox = H.x + 30 * Math.cos(S.i * 2.1) - S.x, oy = H.y - 30 + 20 * Math.sin(S.i * 2.1) - S.y;
        S.x += ox * Math.min(1, 6 * dt); S.y += oy * Math.min(1, 6 * dt);
        if (!S.evo) S.phase = Math.max(0, S.phase - dt * 0.6);
      }
      return false;
    },
    expire(R, S) { S.target = null; }
  };

  // ---------------------------------------------------------------- snowball
  function rollSnow(R, w, x, y, a, gen) {
    const S = spawn(R, 'snowball', w); if (!S) return;
    const e = w.e;
    S.x = x; S.y = y; S.vx = Math.cos(a) * e.speed; S.vy = Math.sin(a) * e.speed; S.r = e.radius * e.area; S.maxR = e.maxR * e.area * (gen ? 0.65 : 1);
    S.life = gen ? 1.8 : e.dur; S.dmg = e.dmg * (gen ? 0.8 : 1); S.n = gen ? 8 : e.pierce; S.knock = e.knock; S.i = gen; S.rt = 0;
  }
  function burstSnow(R, S) {
    const w = S.w, e = w.e;
    EXTRA.stun = 0; EXTRA.slow = e.slow;
    K.splash(R, S.x, S.y, S.r * 1.6, S.dmg * 0.6, w, 1.2, EXTRA);
    boom(R, S.x, S.y, S.r * 1.6, w);
    if (S.evo && e.split && S.i === 0) { // Avalanche: split into fresh snowballs
      const a0 = Math.atan2(S.vy, S.vx);
      for (let j = 0; j < e.split; j++) rollSnow(R, w, S.x, S.y, a0 + (j - (e.split - 1) / 2) * 0.9, 1);
    }
    S.target = null;
  }
  KINDS.snowball = {
    fire(R, w, k) {
      K = k; const e = w.e, H = R.hero;
      if (!K.nearest(R, H.x, H.y, 420, -1)) return false;
      const n = K.countFor(R, e, false), a0 = aimAng(R, H.x, H.y, 420);
      for (let i = 0; i < n; i++) rollSnow(R, w, H.x, H.y, a0 + (n > 1 ? (i - (n - 1) / 2) * 0.5 : 0), 0);
      return true;
    },
    update(R, S, dt, k) {
      K = k; const w = S.w; if (!w) { S.target = null; return true; }
      const e = w.e, sp = Math.sqrt(S.vx * S.vx + S.vy * S.vy) || 1;
      S.rt -= dt;
      if (S.rt <= 0) { S.rt = 0.3; const T = K.nearest(R, S.x + S.vx * 0.3, S.y + S.vy * 0.3, 200, -1); S.target = T; S.tu = T ? T.uid : 0; }
      const T = S.target;
      if (T && !T.dead && T.uid === S.tu) {
        const cur = Math.atan2(S.vy, S.vx), da = K.angNorm(Math.atan2(T.y - S.y, T.x - S.x) - cur), mx = 1.8 * dt;
        const na = cur + (da > mx ? mx : da < -mx ? -mx : da); S.vx = Math.cos(na) * sp; S.vy = Math.sin(na) * sp;
      }
      S.x += S.vx * dt; S.y += S.vy * dt;
      const ux = S.vx / sp, uy = S.vy / sp, n = K.query(R, S.x, S.y, S.r, QA), en = R.enemies;
      for (let q = 0; q < n; q++) {
        const E = en[QA[q]];
        if (hasHit(S, E.uid)) continue;
        S.hits.push(E.uid);
        K.hitEnemy(R, E, S.dmg, w, ux, uy, S.knock, 0);
        K.slowEnemy(E, e.slow, 1.2);
        if (S.r < S.maxR) S.r = Math.min(S.maxR, S.r + e.grow * e.area);
        if (S.dmg < e.dmg * 3) S.dmg *= e.growDmg;
        if (--S.n <= 0) { burstSnow(R, S); return true; }
      }
      return false;
    },
    expire(R, S, k) { K = k; if (S.w) burstSnow(R, S); S.target = null; }
  };

  // ---------------------------------------------------------------- wave (megaphone)
  function waveHits(R, S, w, knock, stun) {
    const lo = Math.min(S.rPrev, S.r) - 10, hi = Math.max(S.rPrev, S.r) + 4;
    const n = K.query(R, S.sx, S.sy, hi, QA), en = R.enemies;
    for (let q = 0; q < n; q++) {
      const E = en[QA[q]], dx = E.x - S.sx, dy = E.y - S.sy, d = Math.sqrt(dx * dx + dy * dy);
      if (d + E.r < lo || d - E.r > hi) continue;
      if (Math.abs(K.angNorm(Math.atan2(dy, dx) - S.ang)) > S.wid + E.r / (d + 1)) continue;
      if (hasHit(S, E.uid)) continue;
      S.hits.push(E.uid);
      K.hitFrom(R, E, S.dmg, w, S.sx, S.sy, knock, 0);
      if (stun) K.stunEnemy(E, stun);
    }
  }
  KINDS.wave = {
    fire(R, w, k) {
      K = k; const e = w.e, H = R.hero, range = e.range * e.area;
      if (!K.nearest(R, H.x, H.y, range, -1)) return false;
      const a0 = aimAng(R, H.x, H.y, range), n = K.countFor(R, e, false);
      for (let i = 0; i < n; i++) {
        const S = spawn(R, 'wave', w); if (!S) break;
        S.sx = H.x; S.sy = H.y; S.ang = a0; S.wid = e.arc; S.r = 12; S.rPrev = 0; S.maxR = range; S.delay = i * 0.2;
        S.life = range / e.speed * (w.evo && e.bounce ? 2 : 1) + 0.08; S.dmg = e.dmg; S.knock = e.knock; S.phase = 0;
      }
      return true;
    },
    update(R, S, dt, k) {
      K = k; const w = S.w; if (!w) return true;
      const e = w.e;
      S.rPrev = S.r;
      if (S.phase === 0) { S.r = Math.min(S.maxR, S.r + e.speed * dt); if (S.r >= S.maxR && S.evo && e.bounce) { S.phase = 1; S.hits.length = 0; } }
      else S.r = Math.max(10, S.r - e.speed * dt);
      S.x = S.sx + Math.cos(S.ang) * S.r; S.y = S.sy + Math.sin(S.ang) * S.r;
      waveHits(R, S, w, S.phase === 1 ? -0.6 * S.knock : S.knock, S.evo ? (e.stun || 0) : 0);
      return false;
    }
  };

  // ---------------------------------------------------------------- bubble (bubble gun)
  function blowBubble(R, w, x, y, a, gen) {
    const S = spawn(R, 'bubble', w); if (!S) return;
    const e = w.e;
    S.x = x; S.y = y; S.vx = Math.cos(a) * e.speed; S.vy = Math.sin(a) * e.speed; S.r = e.size * e.area * (gen ? 0.75 : 1);
    S.life = e.range / e.speed * 1.3; S.dmg = e.dmg * (gen ? 0.6 : 1); S.phase = 0; S.n = gen ? 1 : (w.evo ? e.catch : 1); S.i = gen; S.knock = e.knock;
  }
  function capture(S, E, w) {
    S.hits.push(E.uid);
    if (!S.target) { S.target = E; S.tu = E.uid; }
    if (S.phase === 0) { S.phase = 1; S.life = S.t + w.e.dur; S.vx *= 0.12; S.vy = S.vy * 0.12 - 14; }
    if (S.r < E.r + 8) S.r = E.r + 8; else S.r += 2;
    if (K.bubble) K.bubble(E, w.e.dur + 0.1); else if (flags(E).bubbled) E.bubbled = w.e.dur;
    if (E.stunT < 0.1) E.stunT = 0.1;
    if (E.atkT < 0.1) E.atkT = 0.1;
  }
  function popBubble(R, S) {
    const w = S.w, e = w.e;
    S.target = null;
    if (!S.hits.length) return;
    if (FL && FL.bubbled) { const n = K.query(R, S.x, S.y, S.r + 40, QB); for (let q = 0; q < n; q++) { const E = R.enemies[QB[q]]; if (hasHit(S, E.uid)) E.bubbled = 0; } }
    K.splash(R, S.x, S.y, e.radius * e.area * (S.i ? 0.75 : 1), S.dmg, w, S.knock, null);
    boom(R, S.x, S.y, e.radius * e.area, w);
    if (S.evo && e.kids && S.i === 0) for (let j = 0; j < e.kids; j++) { // Bubble Bath: every pop blows more bubbles
      const T = K.randomNear(R, S.x, S.y, 260);
      blowBubble(R, w, S.x, S.y, T ? Math.atan2(T.y - S.y, T.x - S.x) : K.rnd(R) * TAU, 1);
    }
  }
  KINDS.bubble = {
    fire(R, w, k) {
      K = k; const e = w.e, H = R.hero, n = K.countFor(R, e, false), m = copyNear(R, H.x, H.y, e.range, n);
      if (!m) return false;
      for (let i = 0; i < n; i++) {
        const T = R.enemies[TGT[i % m]];
        blowBubble(R, w, H.x, H.y, Math.atan2(T.y - H.y, T.x - H.x) + (i >= m ? (K.rnd(R) - 0.5) * 0.6 : 0), 0);
      }
      return true;
    },
    update(R, S, dt, k) {
      K = k; const w = S.w; if (!w) { S.target = null; return true; }
      S.x += S.vx * dt; S.y += S.vy * dt;
      const en = R.enemies;
      if (S.hits.length < S.n) {
        const n = K.query(R, S.x, S.y, S.r, QA);
        for (let q = 0; q < n && S.hits.length < S.n; q++) {
          const E = en[QA[q]];
          if (hasHit(S, E.uid)) continue;
          if (E.boss) { if (S.phase === 0) { S.hits.push(E.uid); popBubble(R, S); return true; } continue; }
          if (flags(E).bubbled && E.bubbled > 0) continue;
          capture(S, E, w);
        }
      }
      if (S.phase === 0) return false;
      // hold the captives: they float with the bubble, stunned and harmless
      const n = K.query(R, S.x, S.y, S.r + 40, QB);
      let found = 0, keep = null;
      for (let q = 0; q < n; q++) {
        const E = en[QB[q]];
        let idx = -1; for (let h = 0; h < S.hits.length; h++) if (S.hits[h] === E.uid) { idx = h; break; }
        if (idx < 0) continue;
        found++; if (!keep) keep = E;
        const ox = idx ? Math.cos(idx * 2.1) * S.r * 0.35 : 0, oy = idx ? Math.sin(idx * 2.1) * S.r * 0.35 : 0;
        E.x = S.x + ox; E.y = S.y + oy; E.kx = E.ky = 0;
        if (E.stunT < 0.1) E.stunT = 0.1;
        if (E.atkT < 0.1) E.atkT = 0.1;
      }
      if (S.target && (S.target.dead || S.target.uid !== S.tu)) { S.target = keep; S.tu = keep ? keep.uid : 0; }
      if (!found) { S.target = null; return true; } // every captive died: the bubble just floats off
      return false;
    },
    expire(R, S, k) { K = k; if (S.w) popBubble(R, S); S.target = null; }
  };

  // ---------------------------------------------------------------- dash (sneakers)
  function dashHits(R, S, w) {
    const dx = S.x - S.sx, dy = S.y - S.sy, Ln = Math.sqrt(dx * dx + dy * dy);
    if (Ln < 1) return;
    const c = dx / Ln, s = dy / Ln, n = K.query(R, (S.x + S.sx) / 2, (S.y + S.sy) / 2, Ln / 2 + S.wid, QA), en = R.enemies, e = w.e;
    for (let q = 0; q < n; q++) {
      const E = en[QA[q]];
      if (hasHit(S, E.uid) || K.segDist(E.x, E.y, S.sx, S.sy, c, s, Ln) > S.wid / 2 + E.r) continue;
      S.hits.push(E.uid);
      const side = (E.x - S.sx) * -s + (E.y - S.sy) * c >= 0 ? 1 : -1;
      K.hitEnemy(R, E, S.dmg, w, -s * side, c * side, S.knock, 0);
      if (S.evo && e.stun) K.stunEnemy(E, e.stun);
    }
  }
  KINDS.dash = {
    fire(R, w, k) {
      K = k; const e = w.e, H = R.hero;
      if (!H.moving || !K.nearest(R, H.x, H.y, 360, -1)) return false;
      const S = spawn(R, 'dash', w); if (!S) return false;
      S.sx = H.x; S.sy = H.y; S.x = H.x; S.y = H.y; S.vx = H.dirX; S.vy = H.dirY; S.armed = e.time; S.len = e.len * e.area; S.wid = e.wid * e.area;
      S.r = S.wid / 2; S.maxR = S.len / e.time; S.life = e.time + 0.3; S.dmg = e.dmg; S.knock = e.knock;
      if (H.inv.t < e.time + 0.1) H.inv.t = e.time + 0.1;
      return true;
    },
    update(R, S, dt, k) {
      K = k; const w = S.w; if (!w) return true;
      if (S.armed > 0) {
        const H = R.hero, st = Math.min(S.armed, dt);
        S.armed -= dt;
        H.x += S.vx * S.maxR * st; H.y += S.vy * S.maxR * st;
        if (H.inv.t < S.armed + 0.08) H.inv.t = S.armed + 0.08;
        S.x = H.x; S.y = H.y;
        dashHits(R, S, w);
        if (S.armed <= 0 && S.evo && w.e.boom) { // Sound Barrier: sonic boom where the dash ends
          const e = w.e; EXTRA.stun = e.stun; EXTRA.slow = 0;
          K.splash(R, S.x, S.y, e.boom * e.area, S.dmg * e.boomDmg, w, 3, EXTRA);
          boom(R, S.x, S.y, e.boom * e.area, w);
        }
      }
      return false;
    }
  };

  // ---------------------------------------------------------------- static (socks)
  function discharge(R, S, w, q) {
    const e = w.e, H = R.hero, m = copyNear(R, H.x, H.y, e.range, K.countFor(R, e, false));
    for (let j = 0; j < m; j++) { const T = R.enemies[TGT[j]]; if (!T.dead) bolt(R, w, H.x, H.y, T, e.pierce, e.dmg * q, 0, 130 * e.area); }
    if (m && S.evo && q >= 1 && e.tesla) { S.rt = e.tesla; S.tickT = 0; }
    return m;
  }
  function initSocks(R, S) { S.sx = R.hero.x; S.sy = R.hero.y; S.phase = 0; S.rt = 0; S.tickT = 0; S.x = R.hero.x; S.y = R.hero.y; S.r = 18; }
  KINDS.static = {
    fire(R, w, k) { K = k; return persistentFire(R, w, 'static', 1, initSocks); },
    update(R, S, dt, k) {
      K = k; const w = S.w; if (!w || stale(S, w)) return true;
      const e = w.e, H = R.hero;
      S.x = H.x; S.y = H.y;
      const dx = H.x - S.sx, dy = H.y - S.sy, moved = Math.sqrt(dx * dx + dy * dy);
      S.sx = H.x; S.sy = H.y;
      if (moved < 60) S.phase = Math.min(1, S.phase + moved / e.charge);
      if (S.phase >= 1 || (!H.moving && S.phase >= e.minQ)) { if (discharge(R, S, w, S.phase)) S.phase = 0; }
      if (S.rt > 0) { // Tesla Socks: a walking tesla coil for a while
        S.rt -= dt; S.tickT -= dt;
        if (S.tickT <= 0) {
          S.tickT = 0.2;
          for (let j = 0; j < 2; j++) { const T = K.randomNear(R, H.x, H.y, e.teslaR * e.area); if (T) bolt(R, w, H.x, H.y, T, 1, e.dmg * e.teslaDmg, 0.15, 1); }
        }
      }
      return false;
    }
  };

  // ---------------------------------------------------------------- wall (sticky notes)
  function placeWall(R, w, x, y, ang, len) {
    const S = spawn(R, 'wall', w); if (!S) return;
    const e = w.e;
    S.x = x; S.y = y; S.ang = ang; S.len = len; S.wid = e.wid; S.life = e.dur; S.dmg = e.dmg; S.r = len / 2; S.sx = Math.cos(ang); S.sy = Math.sin(ang);
  }
  KINDS.wall = {
    fire(R, w, k) {
      K = k; const e = w.e, H = R.hero;
      if (w.evo && e.fortR) { // The Great Wall: a hexagon fort around you
        if (!K.nearest(R, H.x, H.y, 360, -1)) return false;
        const rad = e.fortR * e.area, len = 2 * rad * Math.tan(Math.PI / 6) * 1.08, rot = (w.seq++ & 1) * Math.PI / 6;
        for (let i = 0; i < 6; i++) { const t = rot + i * TAU / 6; placeWall(R, w, H.x + Math.cos(t) * rad, H.y + Math.sin(t) * rad, t + Math.PI / 2, len); }
        return true;
      }
      const n = K.countFor(R, e, false), m = copyNear(R, H.x, H.y, 320, n);
      if (!m) return false;
      for (let i = 0; i < n; i++) {
        const T = R.enemies[TGT[i % m]], a = Math.atan2(T.y - H.y, T.x - H.x) + (i >= m ? (i - m + 1) * 1.1 : 0);
        placeWall(R, w, H.x + Math.cos(a) * e.dist, H.y + Math.sin(a) * e.dist, a + Math.PI / 2, e.len * e.area);
      }
      return true;
    },
    update(R, S, dt, k) {
      K = k; const w = S.w; if (!w) return true;
      const e = w.e, c = S.sx, s = S.sy, n = K.query(R, S.x, S.y, S.len / 2 + 30, QA), en = R.enemies;
      for (let q = 0; q < n; q++) {
        const E = en[QA[q]], dx = E.x - S.x, dy = E.y - S.y, u = dx * c + dy * s, v = -dx * s + dy * c;
        const hl = S.len / 2 + E.r * 0.6, hw = S.wid / 2 + E.r;
        if (Math.abs(u) > hl || Math.abs(v) > hw) continue;
        if (!E.boss) { // blocked: shove it back out on its own side and kill its push into the wall
          const side = v >= 0 ? 1 : -1, dv = side * hw - v;
          E.x += -s * dv; E.y += c * dv;
          const kn = E.kx * -s + E.ky * c; if (kn * side < 0) { E.kx -= -s * kn; E.ky -= c * kn; }
        }
        if (cdOk(R, E, w, e.hitCd)) K.hitEnemy(R, E, S.dmg, w, 0, 0, 0, 0);
      }
      return false;
    }
  };

  // ---------------------------------------------------------------- firework
  function fwBurst(R, S, x, y, r, dmg, k) {
    const w = S.w, e = w.e;
    K.splash(R, x, y, r, dmg, w, e.knock, null);
    boom(R, x, y, r, w);
    for (let j = 0; j < k; j++) {
      const P = spawn(R, 'spread', w); if (!P) return;
      const a = j / k * TAU + K.rnd(R) * 0.3;
      P.x = x; P.y = y; P.vx = Math.cos(a) * e.speed; P.vy = Math.sin(a) * e.speed; P.ang = a; P.r = 4.5 * e.area; P.life = 0.35;
      P.dmg = dmg * e.spark; P.pierce = e.pierce; P.knock = 0.3; P.glyph = ''; P.glyph2 = '';
    }
  }
  KINDS.firework = {
    fire(R, w, k) {
      K = k; const e = w.e, H = R.hero, n = K.countFor(R, e, false);
      let any = false;
      for (let i = 0; i < n; i++) {
        const T = K.randomNear(R, H.x, H.y, e.range); if (!T) break;
        const S = spawn(R, 'firework', w); if (!S) break;
        any = true;
        S.x = H.x + (K.rnd(R) - 0.5) * 16; S.y = H.y - 10; S.tx = T.x + T.kx * 0.1; S.ty = T.y + T.ky * 0.1; S.armed = e.rise + i * 0.12;
        S.r = e.radius * e.area; S.dmg = e.dmg; S.phase = 0; S.n = w.evo ? (e.cross || 0) : 0; S.life = S.armed + 0.5 + S.n * 0.22;
      }
      return any;
    },
    update(R, S, dt, k) {
      K = k; const w = S.w; if (!w) return true;
      if (S.phase === 0) {
        S.armed -= dt; S.y -= 760 * dt; S.x += (S.tx - S.x) * Math.min(1, dt * 1.5);
        if (S.armed <= 0) { S.x = S.tx; S.y = S.ty; S.phase = 1; S.rt = 0.25; fwBurst(R, S, S.x, S.y, S.r, S.dmg, w.e.sparks); }
        return false;
      }
      if (S.n > 0) { // Grand Finale: crackling follow-up bursts
        S.rt -= dt;
        if (S.rt <= 0) { S.rt = 0.22; S.n--; const a = K.rnd(R) * TAU, d = S.r * 1.1; fwBurst(R, S, S.tx + Math.cos(a) * d, S.ty + Math.sin(a) * d, S.r * 0.75, S.dmg * 0.6, 5); }
      }
      return false;
    }
  };

  // ---------------------------------------------------------------- racket (tennis)
  function swatBack(R, w, x, y, dx, dy) {
    const e = w.e, l = Math.sqrt(dx * dx + dy * dy) || 1, P = spawn(R, 'projectile', w); if (!P) return;
    P.x = x; P.y = y; P.vx = dx / l * 460; P.vy = dy / l * 460; P.ang = Math.atan2(dy, dx); P.r = 7 * e.area; P.life = 1.2;
    P.dmg = e.dmg * 0.9; P.pierce = 3; P.knock = 1; P.glyph = ''; P.glyph2 = '';
  }
  KINDS.racket = {
    fire(R, w, k) {
      K = k; const e = w.e, H = R.hero, reach = e.len * e.area;
      const T = K.nearest(R, H.x, H.y, reach * 1.6, -1); if (!T) return false;
      const S = spawn(R, 'racket', w); if (!S) return false;
      S.ang = Math.atan2(T.y - H.y, T.x - H.x); S.len = reach; S.wid = e.arc; S.life = e.swing; S.dmg = e.dmg; S.knock = e.knock; S.r = reach;
      return true;
    },
    update(R, S, dt, k) {
      K = k; const w = S.w; if (!w) return true;
      const e = w.e, H = R.hero;
      S.x = H.x; S.y = H.y;
      const p = Math.min(1, S.t / S.life), a0 = S.ang - S.wid, swept = 2 * S.wid * p, mid = a0 + swept / 2;
      const n = K.query(R, H.x, H.y, S.len, QA), en = R.enemies;
      for (let q = 0; q < n; q++) {
        const E = en[QA[q]];
        if (hasHit(S, E.uid)) continue;
        const dx = E.x - H.x, dy = E.y - H.y, d = Math.sqrt(dx * dx + dy * dy) || 1, tol = E.r / (d + 1);
        let da = K.angNorm(Math.atan2(dy, dx) - a0); if (da < 0) da += TAU;
        if (da > swept + tol && da < TAU - tol) continue;
        S.hits.push(E.uid);
        K.hitEnemy(R, E, S.dmg, w, dx / d, dy / d, S.knock, 0);
        fling(R, E, dx / d, dy / d, e.fling, S.dmg * e.flingDmg, w);
      }
      catchBullets(R, w, H.x, H.y, S.len + 12, mid, swept / 2 + 0.2, swatBack, 8);
      return false;
    },
    expire(R, S, k) {
      K = k; const w = S.w; if (!w || !S.evo || !w.e.serve) return;
      const e = w.e, H = R.hero, m = copyNear(R, H.x, H.y, 420, e.serve);
      for (let j = 0; j < e.serve; j++) { // Grand Slam: serve ricocheting tennis balls
        const P = spawn(R, 'projectile', w); if (!P) return;
        const a = j < m ? Math.atan2(R.enemies[TGT[j]].y - H.y, R.enemies[TGT[j]].x - H.x) : K.rnd(R) * TAU;
        P.x = H.x; P.y = H.y; P.vx = Math.cos(a) * 480; P.vy = Math.sin(a) * 480; P.ang = a; P.r = 6 * e.area; P.life = 1.4;
        P.dmg = S.dmg * 0.6; P.n = 3; P.pierce = 4; P.knock = 0.8; P.glyph = ''; P.glyph2 = '';
      }
    }
  };

  // ---------------------------------------------------------------- flail (lasso)
  KINDS.flail = {
    fire(R, w, k) {
      K = k; const e = w.e, H = R.hero, m = copyNear(R, H.x, H.y, e.range, 16), n = K.countFor(R, e, false), dir = (w.seq++ & 1) ? -1 : 1;
      let got = 0;
      for (let j = 0; j < m && got < n; j++) {
        const E = R.enemies[TGT[j]];
        if (E.boss || E.dead) continue;
        const S = spawn(R, 'flail', w); if (!S) break;
        const dx = E.x - H.x, dy = E.y - H.y;
        S.target = E; S.tu = E.uid; S.i = got; S.ang = Math.atan2(dy, dx); S.len = Math.sqrt(dx * dx + dy * dy); S.vang = e.speed * dir;
        S.life = e.dur; S.dmg = e.dmg; S.knock = e.knock; S.r = E.r; S.x = E.x; S.y = E.y;
        got++;
      }
      return got > 0;
    },
    update(R, S, dt, k) {
      K = k; const w = S.w; if (!w) { S.target = null; return true; }
      const T = S.target;
      if (!T || T.dead || T.uid !== S.tu) { S.target = null; return true; }
      const e = w.e, H = R.hero, rad = e.radius * e.area * (S.evo ? 0.6 + 0.8 * S.t / S.life : 1) + S.i * 10;
      S.len += (rad - S.len) * Math.min(1, 5 * dt);
      S.ang += S.vang * dt;
      S.x = H.x + Math.cos(S.ang) * S.len; S.y = H.y + Math.sin(S.ang) * S.len;
      T.x = S.x; T.y = S.y; T.kx = T.ky = 0;
      if (T.stunT < 0.1) T.stunT = 0.1;
      if (T.atkT < 0.1) T.atkT = 0.1;
      const n = K.query(R, S.x, S.y, T.r + 18 * e.area, QA), en = R.enemies;
      let hit = 0;
      for (let q = 0; q < n; q++) { const E = en[QA[q]]; if (E === T || !cdOk(R, E, w, e.hitCd)) continue; K.hitFrom(R, E, S.dmg, w, S.x, S.y, S.knock, 0); hit++; }
      if (hit && T.wcd[w.slot] <= R.t) { T.wcd[w.slot] = R.t + e.hitCd; K.hitEnemy(R, T, S.dmg * 0.3, w, 0, 0, 0, 0); }
      if (S.evo && e.pull && S.i === 0) { // Rodeo Tornado: drag nearby foes into the whirlwind
        const m = K.query(R, H.x, H.y, rad + 80, QB);
        for (let q = 0; q < m; q++) {
          const E = en[QB[q]]; if (E.boss || E === T) continue;
          const dx = E.x - H.x, dy = E.y - H.y, d = Math.sqrt(dx * dx + dy * dy) || 1;
          if (d > rad - 10) { E.x -= dx / d * e.pull * dt; E.y -= dy / d * e.pull * dt; K.slowEnemy(E, 0.3, 0.3); }
        }
      }
      return false;
    },
    expire(R, S, k) {
      K = k; const w = S.w, T = S.target; S.target = null;
      if (!w || !T || T.dead || T.uid !== S.tu) return;
      const sg = S.vang >= 0 ? 1 : -1;
      fling(R, T, -Math.sin(S.ang) * sg, Math.cos(S.ang) * sg, w.e.fling, S.dmg * w.e.flingDmg, w);
    }
  };

  // ---------------------------------------------------------------- cage (mime box)
  function kick(R, E, sp) { const a = K.rnd(R) * TAU; E.kx = Math.cos(a) * sp; E.ky = Math.sin(a) * sp; E.knock = 0.2; }
  KINDS.cage = {
    fire(R, w, k) {
      K = k; const e = w.e, n = K.countFor(R, e, false), rad = e.radius * e.area, en = R.enemies;
      let any = false;
      for (let i = 0; i < n; i++) {
        const T = pickCluster(R, 300, rad); if (!T) break;
        const S = spawn(R, 'cage', w); if (!S) break;
        any = true;
        S.x = T.x; S.y = T.y; S.r = S.maxR = rad; S.life = e.dur; S.dmg = e.dmg; S.phase = 0;
        const q = K.query(R, S.x, S.y, rad * 1.42, QA);
        for (let j = 0; j < q && S.hits.length < e.max; j++) {
          const E = en[QA[j]];
          if (E.boss || Math.abs(E.x - S.x) > rad || Math.abs(E.y - S.y) > rad) continue;
          const F = flags(E); if (F.caged && E.caged) continue;
          S.hits.push(E.uid); if (K.cage) K.cage(E, S); else if (F.caged) E.caged = S;
          kick(R, E, e.bounce);
        }
      }
      return any;
    },
    update(R, S, dt, k) {
      K = k; const w = S.w; if (!w) return true;
      const e = w.e, tc = S.life - (e.close || 0);
      if (e.close && S.t >= tc) { S.phase = 1; S.r = S.maxR * (1 - 0.65 * (S.t - tc) / e.close); }
      const h = S.r, n = K.query(R, S.x, S.y, S.maxR * 1.42 + 20, QA), en = R.enemies;
      let found = 0;
      for (let q = 0; q < n; q++) {
        const E = en[QA[q]];
        if (!hasHit(S, E.uid)) continue;
        found++;
        const lim = Math.max(2, h - E.r * 0.6);
        let b = false;
        if (E.x < S.x - lim) { E.x = S.x - lim; if (E.kx < 0) E.kx = -E.kx; b = true; } else if (E.x > S.x + lim) { E.x = S.x + lim; if (E.kx > 0) E.kx = -E.kx; b = true; }
        if (E.y < S.y - lim) { E.y = S.y - lim; if (E.ky < 0) E.ky = -E.ky; b = true; } else if (E.y > S.y + lim) { E.y = S.y + lim; if (E.ky > 0) E.ky = -E.ky; b = true; }
        if (b && S.evo && e.zap && cdOk(R, E, w, 0.3)) K.hitEnemy(R, E, S.dmg * e.zap, w, 0, 0, 0, 0); // electrified walls
        if (E.stunT < 0.1) E.stunT = 0.1;
        if (Math.abs(E.kx) + Math.abs(E.ky) < 50) kick(R, E, e.bounce);
      }
      if (S.t > 0.2 && S.hits.length && !found) { S.life = S.t; return true; } // every captive died: the box vanishes
      return false;
    },
    expire(R, S, k) {
      K = k; const w = S.w; if (!w) return;
      const e = w.e, n = K.query(R, S.x, S.y, S.maxR * 1.5 + 20, QA), en = R.enemies;
      for (let q = 0; q < n; q++) {
        const E = en[QA[q]];
        if (!hasHit(S, E.uid)) continue;
        if (FL && FL.caged && E.caged === S) E.caged = null;
        K.hitEnemy(R, E, S.dmg, w, 0, 0, 0, 0);
      }
      if (S.evo && e.shock) { K.splash(R, S.x, S.y, S.maxR * e.shock, S.dmg * 0.5, w, 2.5, null); boom(R, S.x, S.y, S.maxR * e.shock, w); }
    }
  };

  // ---------------------------------------------------------------- tripwire
  function plantWire(R, w, sx, sy, tx, ty) {
    const S = spawn(R, 'tripwire', w); if (!S) return;
    const e = w.e, dx = tx - sx, dy = ty - sy;
    S.sx = sx; S.sy = sy; S.tx = tx; S.ty = ty; S.x = (sx + tx) / 2; S.y = (sy + ty) / 2; S.len = Math.sqrt(dx * dx + dy * dy); S.ang = Math.atan2(dy, dx);
    S.wid = e.wid; S.life = e.dur; S.dmg = e.dmg; S.r = S.len / 2; S.vx = dx / (S.len || 1); S.vy = dy / (S.len || 1);
  }
  KINDS.tripwire = {
    fire(R, w, k) {
      K = k; const e = w.e, H = R.hero;
      if (w.evo && e.gap) { // Laser Grid: a hashtag of lasers around you
        if (!K.nearest(R, H.x, H.y, 360, -1)) return false;
        const g = e.gap * e.area, hl = e.len * e.area / 2;
        for (let j = -1; j <= 1; j += 2) { plantWire(R, w, H.x - hl, H.y + j * g, H.x + hl, H.y + j * g); plantWire(R, w, H.x + j * g, H.y - hl, H.x + j * g, H.y + hl); }
        return true;
      }
      const n = K.countFor(R, e, false), m = copyNear(R, H.x, H.y, 320, n);
      if (!m) return false;
      for (let i = 0; i < n; i++) {
        const T = R.enemies[TGT[i % m]], a = Math.atan2(T.y - H.y, T.x - H.x) + (i >= m ? (i - m + 1) * 1.2 : 0);
        const cx = H.x + Math.cos(a) * e.dist, cy = H.y + Math.sin(a) * e.dist, px = -Math.sin(a), py = Math.cos(a), hl = e.len * e.area / 2;
        plantWire(R, w, cx - px * hl, cy - py * hl, cx + px * hl, cy + py * hl);
      }
      return true;
    },
    update(R, S, dt, k) {
      K = k; const w = S.w; if (!w) return true;
      const e = w.e, n = K.query(R, S.x, S.y, S.len / 2 + 12, QA), en = R.enemies;
      for (let q = 0; q < n; q++) {
        const E = en[QA[q]];
        if (K.segDist(E.x, E.y, S.sx, S.sy, S.vx, S.vy, S.len) > S.wid / 2 + E.r) continue;
        if (S.evo && e.slow) K.slowEnemy(E, e.slow, 0.6);
        if (cdOk(R, E, w, e.hitCd)) K.hitEnemy(R, E, S.dmg, w, 0, 0, 0, 0);
      }
      return false;
    }
  };

  // ---------------------------------------------------------------- echo (echo chamber)
  // how an echo replays its source: 1 mover (flies on with vx,vy), 2 a shape anchored on the hero (along ang, len),
  // 3 an area at x,y (default), 4 a chain (pts), 5 an expanding arc (wave), 6 a segment (sx,sy -> tx,ty or x,y)
  const ECHO_CLASS = { projectile: 1, spread: 1, boomerang: 1, ricochet: 1, roll: 1, snowball: 1, charge: 1, wander: 1, swarm: 1, bubble: 1, skip: 1,
    beam: 2, whip: 2, cone: 2, sweep: 2, yoyo: 2, racket: 2, chain: 4, wave: 5, tripwire: 6, dash: 6, wall: 6, tether: 6 };
  const ECHO_NEXT = new WeakMap();
  function echoSlot(R) { const ws = R.weapons; for (let i = 0; i < ws.length; i++) if (ws[i] && ws[i].kind === 'echo') return ws[i]; return null; }
  function makeEcho(R, ew, O, dmg, gen, cls, elem) {
    const S = spawn(R, 'echo', ew); if (!S) return;
    S.elem = elem; S.x = O.x; S.y = O.y; S.vx = O.vx; S.vy = O.vy; S.r = O.r; S.ang = O.ang; S.len = O.len; S.wid = O.wid; S.z = O.z;
    S.sx = O.sx; S.sy = O.sy; S.tx = O.tx; S.ty = O.ty; S.maxR = O.maxR; S.rPrev = 0; S.n = O.n; S.phase = O.phase; S.armed = 0;
    S.glyph = O.glyph; S.glyph2 = O.glyph2; S.pierce = Math.max(1, Math.min(O.pierce, 12)); S.i = gen; S.rt = cls; S.done = false;
    S.dmg = dmg; S.delay = ew.e.delay;
    if (cls === 4) { const m = Math.min(O.n * 2, S.pts.length, O.pts.length); for (let j = 0; j < m; j++) S.pts[j] = O.pts[j]; S.n = m >> 1; }
    if (elem === 'dash' && O.kind === 'dash') { S.x = O.sx + O.vx * O.len; S.y = O.sy + O.vy * O.len; }
    if ((elem === 'lob' || elem === 'firework') && O.kind === elem) { S.x = O.tx; S.y = O.ty; }
    if (cls === 1 && O.vx * O.vx + O.vy * O.vy < 100) S.rt = 3;
    S.life = S.rt === 1 ? Math.min(O.life, 1.2) : S.rt === 5 ? Math.max(0.3, (O.maxR || 200) / 300) : 0.35;
    if (cls === 5) { S.r = 12; S.phase = 0; S.hits.length = 0; }
  }
  function echoHit(R, S, w, E, x, y) { if (hasHit(S, E.uid)) return false; S.hits.push(E.uid); K.hitFrom(R, E, S.dmg, w, x, y, 0.5, 0); return true; }
  KINDS.echo = {
    fire(R, w) { w.cdT = 1e9; return 'set'; },
    onFire(R, src, k) {
      if (!src || src.kind === 'echo') return;
      K = k;
      const ew = echoSlot(R); if (!ew || !ew.e) return;
      let nx = ECHO_NEXT.get(R); if (!nx) { nx = new Float64Array(8); ECHO_NEXT.set(R, nx); }
      if (nx[src.slot] > R.t) return;
      nx[src.slot] = R.t + ew.e.cd;
      const pct = statsMine(ew.id, ew.level).dmg / 100, sh = R.shots, lim = Math.max(0, sh.length - 80);
      let made = 0;
      for (let j = sh.length - 1; j >= lim && made < ew.e.count; j--) {
        const O = sh[j];
        if (O.w !== src || O.t !== 0 || O.hostile || O.kind === 'echo') continue;
        const base = O.dmg > 0 ? O.dmg : (src.e ? src.e.dmg : 0);
        makeEcho(R, ew, O, base * pct, 0, ECHO_CLASS[O.kind] || 3, O.kind);
        made++;
      }
    },
    update(R, S, dt, k) {
      K = k; const w = S.w; if (!w) return true;
      const e = w.e, H = R.hero, en = R.enemies, cls = S.rt;
      if (!S.done) {
        S.done = true;
        if (cls === 1) { // a mover repeats from where you are now, at whoever is nearest
          const sp = Math.sqrt(S.vx * S.vx + S.vy * S.vy) || 300, T = K.nearest(R, H.x, H.y, Math.max(200, sp * S.life), -1);
          S.x = H.x; S.y = H.y;
          if (T) { const a = Math.atan2(T.y - H.y, T.x - H.x); S.vx = Math.cos(a) * sp; S.vy = Math.sin(a) * sp; S.ang = a; }
        } else if (cls === 3) { // an area snaps onto a foe that has wandered just off the spot
          const T = K.nearest(R, S.x, S.y, 90, -1); if (T) { S.x = T.x; S.y = T.y; }
        }
        if (S.evo && e.gens && S.i < e.gens) makeEcho(R, w, S, S.dmg * e.again, S.i + 1, cls, S.elem); // Infinite Echo
        if (cls === 2) {
          const c = Math.cos(S.ang), s = Math.sin(S.ang), Ln = Math.max(30, S.len), hw = Math.max(10, S.wid > 3 ? S.wid / 2 : Ln * 0.25);
          const n = K.query(R, H.x + c * Ln / 2, H.y + s * Ln / 2, Ln / 2 + hw, QA);
          for (let q = 0; q < n; q++) { const E = en[QA[q]]; if (K.segDist(E.x, E.y, H.x, H.y, c, s, Ln) <= hw + E.r) echoHit(R, S, w, E, H.x, H.y); }
        } else if (cls === 4) {
          for (let p = 1; p < S.n; p++) { const n = K.query(R, S.pts[2 * p], S.pts[2 * p + 1], 22, QA); for (let q = 0; q < n; q++) echoHit(R, S, w, en[QA[q]], S.pts[2 * p], S.pts[2 * p + 1]); }
        } else if (cls === 6) {
          let ax = S.sx, ay = S.sy, bx = S.tx, by = S.ty;
          if (S.elem === 'dash') { bx = S.x; by = S.y; }
          else if (S.elem === 'wall') { const c = Math.cos(S.ang), s = Math.sin(S.ang); ax = S.x - c * S.len / 2; ay = S.y - s * S.len / 2; bx = S.x + c * S.len / 2; by = S.y + s * S.len / 2; }
          else if (S.elem === 'tether') { ax = H.x; ay = H.y; }
          const mx = (ax + bx) / 2, my = (ay + by) / 2, half = Math.sqrt((bx - ax) * (bx - ax) + (by - ay) * (by - ay)) / 2;
          const n = K.query(R, mx, my, half + 20, QA);
          for (let q = 0; q < n; q++) { const E = en[QA[q]]; if (segPt(E.x, E.y, ax, ay, bx, by) <= 16 + E.r) echoHit(R, S, w, E, mx, my); }
        } else if (cls === 3) {
          const rad = Math.max(20, S.r, S.maxR > S.r && S.maxR < 260 ? S.maxR : 0), n = K.query(R, S.x, S.y, rad, QA);
          for (let q = 0; q < n; q++) echoHit(R, S, w, en[QA[q]], S.x, S.y);
        }
      }
      if (cls === 1) {
        S.x += S.vx * dt; S.y += S.vy * dt;
        const n = K.query(R, S.x, S.y, Math.max(8, S.r), QA);
        for (let q = 0; q < n; q++) { if (echoHit(R, S, w, en[QA[q]], S.x - S.vx * 0.05, S.y - S.vy * 0.05) && --S.pierce <= 0) return true; }
      } else if (cls === 5) {
        S.rPrev = S.r; S.r = Math.min(S.maxR || 200, S.r + 300 * dt);
        waveHits(R, S, w, 0.5, 0);
      }
      return false;
    }
  };

  // ---------------------------------------------------------------- tide (sig_b_kanye_best: 808 Shockwave)
  function rollTide(R, w, delay) {
    const S = spawn(R, 'tide', w); if (!S) return;
    const e = w.e, H = R.hero;
    S.x = H.x; S.y = H.y; S.len = e.r0; S.r = e.r0; S.rPrev = e.r0; S.maxR = e.range * e.area; S.wid = e.wid * e.area; S.phase = 0;
    S.life = e.out + (e.back ? e.backT : 0); S.dmg = e.dmg; S.knock = e.knock; S.delay = delay; S.n = 0;
  }
  KINDS.tide = {
    fire(R, w, k) {
      K = k; const e = w.e, H = R.hero;
      if (!K.nearest(R, H.x, H.y, e.range * e.area, -1)) return false;
      const n = K.countFor(R, e, false);
      for (let i = 0; i < n; i++) rollTide(R, w, i * 0.4);
      return true;
    },
    update(R, S, dt, k) {
      K = k; const w = S.w; if (!w) return true;
      const e = w.e, H = R.hero, en = R.enemies;
      S.x = H.x; S.y = H.y;
      S.rPrev = S.r;
      if (S.phase === 0) {
        const p = Math.min(1, S.t / e.out), ease = 1 - (1 - p) * (1 - p);
        S.r = S.len + (S.maxR - S.len) * ease;
        if (p >= 1 && e.back) { S.phase = 1; S.hits.length = 0; }
      } else {
        const p = Math.min(1, (S.t - e.out) / e.backT);
        S.r = S.maxR - (S.maxR - S.len) * p * p;
      }
      const crestV = (S.r - S.rPrev) / Math.max(dt, 1e-4); // px/s the crest moves (negative coming back)
      const lo = Math.min(S.r, S.rPrev) - S.wid, hi = Math.max(S.r, S.rPrev) + 6;
      const n = K.query(R, H.x, H.y, hi, QA);
      for (let q = 0; q < n; q++) {
        const E = en[QA[q]], dx = E.x - H.x, dy = E.y - H.y, d = Math.sqrt(dx * dx + dy * dy) || 1;
        if (d + E.r < lo || d - E.r > hi) continue;
        if (S.phase === 0 && !E.boss && crestV > 0) { // the bass carries the foe outward while the ring passes
          const push = crestV * e.carry * dt; E.x += dx / d * push; E.y += dy / d * push;
        }
        if (hasHit(S, E.uid)) continue;
        S.hits.push(E.uid);
        if (S.phase === 0) K.hitEnemy(R, E, S.dmg, w, dx / d, dy / d, S.knock, 0);
        else {
          K.hitEnemy(R, E, S.dmg * e.backMul, w, 0, 0, 0, 0);
          if (S.evo && e.slow) K.slowEnemy(E, e.slow, 2);
          if (S.n < e.healCap) { S.n++; K.healHero(R, e.heal); } // ego boost
        }
      }
      return false;
    }
  };

  // ---------------------------------------------------------------- saber (sig_b_dart_vapor: Heavy-Breathing Saber Toss)
  function deflectSaber(R, w, x, y) { // a deflected bullet flies at the nearest foe as the slot's own shot
    const e = w.e, T = K.nearest(R, x, y, 420, -1), a = T ? Math.atan2(T.y - y, T.x - x) : K.rnd(R) * TAU, P = spawn(R, 'projectile', w); if (!P) return;
    P.x = x; P.y = y; P.vx = Math.cos(a) * 480; P.vy = Math.sin(a) * 480; P.ang = a; P.r = 7 * e.area; P.life = 1.2;
    P.dmg = e.dmg * 0.8; P.pierce = 2; P.knock = 0.6; P.glyph = ''; P.glyph2 = '';
  }
  KINDS.saber = {
    fire(R, w, k) {
      K = k; const e = w.e, H = R.hero, range = e.range * e.area;
      if (!K.nearest(R, H.x, H.y, range, -1)) return false;
      const n = K.countFor(R, e, false), en = R.enemies;
      // the toughest foes in range, one per saber (fewer foes than sabers: sabers share them, curving out on different sides)
      const q = K.query(R, H.x, H.y, range, QB);
      let m = 0;
      for (let j = 0; j < q && m < TGT.length; j++) TGT[m++] = QB[j];
      if (!m) return false;
      for (let i = 0; i < Math.min(n, m); i++) { // partial selection sort by hp, highest first
        let bi = i; for (let j = i + 1; j < m; j++) if (en[TGT[j]].hp > en[TGT[bi]].hp) bi = j;
        const t = TGT[i]; TGT[i] = TGT[bi]; TGT[bi] = t;
      }
      for (let i = 0; i < n; i++) {
        const T = en[TGT[i % m]], S = spawn(R, 'saber', w); if (!S) break;
        const dx = T.x - H.x, dy = T.y - H.y, d = Math.sqrt(dx * dx + dy * dy) || 1;
        S.x = S.sx = H.x; S.y = S.sy = H.y; S.tx = T.x; S.ty = T.y; S.target = T; S.tu = T.uid; S.phase = 0;
        S.vang = e.curve * (i & 1 ? -1 : 1) * (1 + (i >> 1) * 0.6); S.maxR = Math.max(0.25, d / e.speed); S.armed = e.dur;
        S.len = e.len * e.area; S.r = S.len * 0.6; S.dmg = e.dmg; S.knock = e.knock; S.life = 8; S.ang = 0;
      }
      return true;
    },
    update(R, S, dt, k) {
      K = k; const w = S.w; if (!w) { S.target = null; return true; }
      const e = w.e, H = R.hero;
      S.ang += 22 * dt;
      const T = S.target;
      if (T && (T.dead || T.uid !== S.tu)) S.target = null;
      else if (T) { S.tx = T.x; S.ty = T.y; }
      if (S.phase === 0) { // out along a bowed curve (quadratic bezier from the throw point to the target)
        const u = Math.min(1, S.t / S.maxR), dx = S.tx - S.sx, dy = S.ty - S.sy, d = Math.sqrt(dx * dx + dy * dy) || 1;
        const cx = (S.sx + S.tx) / 2 - dy / d * S.vang, cy = (S.sy + S.ty) / 2 + dx / d * S.vang, iu = 1 - u;
        S.x = iu * iu * S.sx + 2 * iu * u * cx + u * u * S.tx; S.y = iu * iu * S.sy + 2 * iu * u * cy + u * u * S.ty;
        circleHits(R, w, S.x, S.y, S.r, S.dmg, e.hitCd, S.knock);
        if (u >= 1) S.phase = 1;
      } else if (S.phase === 1) { // hover and spin on the target: rapid hits
        S.x = S.tx; S.y = S.ty;
        circleHits(R, w, S.x, S.y, S.r * 1.25, S.dmg * 0.6, e.hoverCd, 0.2);
        S.armed -= dt;
        if (S.armed <= 0) { S.phase = 2; S.target = null; }
      } else { // back to his hand, cutting through everything again
        S.tx = H.x; S.ty = H.y;
        const dx = H.x - S.x, dy = H.y - S.y, d = Math.sqrt(dx * dx + dy * dy), step = e.speed * 1.15 * dt;
        if (d <= step + 10) { S.target = null; return true; }
        S.x += dx / d * step; S.y += dy / d * step;
        circleHits(R, w, S.x, S.y, S.r, S.dmg, e.hitCd, S.knock);
      }
      if (S.evo && e.deflect) catchBullets(R, w, S.x, S.y, S.len + 6, 0, 0, deflectSaber, 3);
      return false;
    },
    expire(R, S) { S.target = null; }
  };

  // ======================================================================== register
  const api = { WEAPONS, EVOLUTIONS, SIGS, SIG_EVOS, KINDS, get: getMine, stats: statsMine, levelText: levelTextMine, ECHO_CLASS };
  HK.arsenal = api;
  // plug into HK.weapons: weapons.js indexes HK.arsenal itself; if it does not, wrap its accessors. levelText always comes from here.
  (function install() {
    const WP = HK.weapons; if (!WP || typeof WP.get !== 'function') return;
    const olt = WP.levelText;
    if (typeof olt === 'function') WP.levelText = (id, level) => (MINE[id] ? levelTextMine(id, level) : olt(id, level));
    if (WP.get(WEAPONS[0].id) && WP.get(SIGS[0].id)) return;
    const og = WP.get, os = WP.stats, oiw = WP.isWeapon, osig = WP.sigOf, oisig = WP.isSig;
    WP.get = id => MINE[id] || og(id);
    if (os) WP.stats = (id, level) => (MINE[id] ? statsMine(id, level) : os(id, level));
    if (oiw) WP.isWeapon = id => !!MINE[id] || oiw(id);
    if (osig) WP.sigOf = heroId => MINE['sig_' + heroId] || osig(heroId);
    if (oisig) WP.isSig = id => (MINE[id] ? !!(MINE[id].sig || MINE[id].sigevo) : oisig(id));
  })();
  Object.keys(KINDS).forEach(kind => {
    if (HK.run && typeof HK.run.registerKind === 'function') HK.run.registerKind(kind, KINDS[kind]);
    else (HK._kindQueue = HK._kindQueue || []).push([kind, KINDS[kind]]);
  });
  if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
