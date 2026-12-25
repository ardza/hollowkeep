/* Mashup Mayhem: Survivors - headless, deterministic run engine (no DOM, no sound). See docs/SURVIVOR_SPEC.md, docs/V2_SPEC.md
   docs/V3_SPEC.md (signature weapons) and docs/V4_SPEC.md (unique boss moves, map weapons).
   Hot loops avoid allocations: enemies, shots and gems are pooled constructor objects, collisions use a uniform grid
   (cell 64) centred on the hero.

   API (HK.run):
     create({ seed, heroId, stage, meta, metaValues, recordEvents, heroLevel }) -> R   stage = arena id (or stageIndex); metaValues
       (real bonuses) wins over meta (shop levels 0..5, converted with the shop's per-level values). heroLevel 1..10: +6% damage
       (weapons and super) and +6% max HP per level above 1 (multiplicative). opts.superType overrides the super type (tests).
       opts.locked: array of weapon / passive ids never offered in level-ups or chests this run (map challenges lock a stage's
       second map weapon; a locked weapon's evolution is never offered either). The start weapon is never locked.
     step(R, dt)          dt clamped to 1/30; no-op while R.pending or R.over.
     setMove(R, dx, dy)   joystick vector, length clamped to 1.
     setView(R, w, h)     visible world size (CSS px). Spawns appear just outside it; bombs and supers cover it. Default 420x760.
     choose(R, i)         level-up: applies R.choices[i]. Chest: grants ALL R.choices (any index confirms).
     useSuper(R) -> bool  fires the hero's super if R.hero.superReady, nothing is pending, no super is running and the run is not over.
     giveUp(R)            ends the run (result.quit = true).
   R.hero: x, y, hp, max, speed, face(-1|1), dirX/dirY (facing unit vector), moving, level, xp, xpNext, inv.t (i-frames),
     hurtT, kills, gold, revives, superCharge (0..1), superReady, shieldT (> 0: a super makes the hero invulnerable; draw a
     shield/bubble), dashing (true mid-dash).
   R.superInfo: { type, name, desc, power, color, icon } (HK.weapons.heroSuper). R.supersUsed. R.rageT (> 0 during rage).
   R.combo (kills with no gap > 1.6 s), R.comboBest, R.comboAt (R.t of the last kill; the combo breaks when R.t - R.comboAt > 1.6).
   R.piggy: the live Piggy Bandit E or null (E.piggy = true, E.life = seconds left before it escapes).
   R.weapons[]: { id (evolution id once evolved), base (original weapon id), level, evo, kind, dmgDealt, color, glyph, glyph2 }.
     Signature weapons (v3): every hero starts with 'sig_<heroId>' (HK.weapons.heroKit). A sig fires exactly like its base weapon
     (w.kind is the base's kind); its slot's base is the sig id, so R.stats.dmgByWeapon / result.weapons key off 'sig_<heroId>'.
     Level-ups offer a hero its own sig (never other heroes' sigs) next to the 15 generic weapons. At level 5 with the base's
     evolvesWith passive, a chest evolves it into 'sigevo_<heroId>' (w.id changes, w.base stays the sig id).
     color/glyph/glyph2 are the slot's look (from the weapon definition; glyph '' for generic weapons), copied onto every shot.
     Upgrade library (v5): level-ups and chests draw from ONE library on every stage: the 15 generic weapons, the 12 former map
     weapons (HK.weapons.MAP_WEAPONS) and all passives, plus the hero's own sig. They all evolve the same way (level 5 +
     evolvesWith passive -> chest). Former map passives raise two stats. HK.weapons.stageGear is kept only for reference.
   R.pois[] (v5 landmarks, see stagePois): { id, kind 'cache'|'fountain'|'vault'|'relic', name, x, y, r, claim 0..1, done, doneT,
     cdT (fountain refill), uses }. Events: poiclaim{id,kind,name,x,y,again}, poiguard{id,name,x,y}, poiready{id,name,x,y}.
     Result: pois (count claimed), poiIds, relic (bool).
   R.passives[]: { id, level }.   R.boss: the current boss/mini-boss E (null when none), E.name for the HP bar.
   E: id (char/token id), x, y, hp, max, r, size (draw height), speed, dmg, elite, boss, mini, final, tint, hurtT, slowT,
     stunT, knock (knockback timer), shoots, ev (event swarm), straight (>0 = stampede runner), frozen (> 0: frozen solid by a
     super, draw icy; it cannot move or hurt), piggy.
     v6 flags (draw hints): flung > 0 (knocked flying, spin it; flingDmg = what it deals to foes it crashes into), bubbled > 0
     (floating up in a bubble: cannot walk, shoot or hurt), caged (the 'cage' shot holding it, or null), tauntT > 0 (walking to
     tx,ty instead of the hero), choked > 0 (held by the choke super) and chokeY (px it floats above its spot, 0..16, eases back
     to 0 after release). Bosses are never flung, bubbled or caged; a taunt holds one for at most 1 s (then 3 s immune).
   v6 effect passives (HK.weapons.EFFECT_PASSIVES, 18): live state in R.perks (mom 0..1 momentum build, sugarLeft s of speed
     boost, swLeft s of second-wind cooldown, chillR / chillF aura radius and slow, thorns, ...). R.perkMul = current damage
     multiplier from adrenaline + hype + momentum. Their damage (thorns, lucky-penny and phoenix blasts) counts on R._perkW
     (weapon id 'passive', in result dmgByWeapon.passive). Event perk{id, x, y, gold?, r?, t?} when one triggers (second wind,
     thick-skull block, piggy-bank payout, phoenix blast, ...); booms carry weapon 'lucky_penny' / 'phoenix_feather'.
     Treasure Map adds a chest pick, so chest choices can be up to 4.
   S (R.shots) by kind; all have kind, x, y, vx, vy, r, t, life, weapon (id), evo, color, glyph, glyph2, delay (skip drawing while > 0), sup.
   color/glyph/glyph2 are strings ('' = none). Weapon shots copy them from their slot, so a sig or sigevo shot says which glyph to
   draw (see the glyph list and per-kind use in docs/V3_SPEC.md); generic weapons have glyph ''. Hostile and super shots set only color.
     projectile  ball / paper plane (weapon tells which), ang = heading
     spread      confetti shard, ang
     orbit       ramen bowl circling the hero, ang
     aura        field centred on the hero, r = radius
     zone        puddle at x,y with radius r; fire = true for burning lob puddles (color '#ff6a00'; a sig's glyph2 says the flavour)
     chain       lightning: pts (Float32Array) holds n points x0,y0,x1,y1..., fades over life
     boomerang   wrench, ang spins
     lob         barrel: x,y on the ground track, z = height above it, sx,sy -> tx,ty
     beam        laser from the hero: ang, len, wid
     nova        ring centred on the hero, r grows to maxR
     summon      intern helper at x,y (id = token id to draw), ang 0|PI facing. sup = true: an ARMY super clone of the hero
                 (id = hero id, weapon 'super', color = super color): draw the hero's chibi at about 0.7x scale; it slams down
                 when its delay ends (t ~ 0) and lives until life.
     whip        slap rectangle from the hero: ang (0, PI, -PI/2, PI/2), len, wid
     rain        pizza falling onto x,y; z = height, r = splash radius
     mine        banana peel at x,y; maxR = blast radius; armed > 0 while arming
     superbolt   BARRAGE super bolt (sup = true, weapon 'super', id = hero id, color = super color): homing star at x,y heading ang
     eshot       hostile bullet (hostile = true; id = shooter id). Boss bullets also have boss = true, move = the boss move id
                 ('ring' | 'spiral' | 'fan'), glyph = the boss kit's bullet glyph ('' = plain ball), color = kit colour; ang = heading.
     orb         hostile homing orb from the boss move 'homing' (hostile, boss, move 'homing', glyph, color): x,y, ang = heading,
                 r = radius. Slow (slower than any hero), turns toward the hero, expires at life (fade out over the last 0.4 s).
     puddle      hostile ground puddle from the boss move 'trail' (hostile, boss, move 'trail'): x,y, r = radius, elem
                 ('fire' | 'ice' | 'gas' | 'water'), color. armed > 0 while it is still forming (harmless; draw it faint), then it
                 hurts a hero standing in it until life (fade out over the last 0.5 s).
   MAP WEAPON shot kinds (v4: 12 stage-only weapons, see HK.weapons.MAP_WEAPONS). Like sig shots, they carry weapon (slot id),
   evo, color, glyph, glyph2 from the slot (see each weapon's glyph/glyph2 in js/weapons.js):
     turret      a sentry standing at x,y (glyph = the sentry, e.g. gnome / mannequin). ang = where it aims (toward its last target),
                 i = slot-local index, life = lifetime (t counts up; fade the last 0.3 s). armed = seconds to its next shot; it
                 "kicks" when it fires. It fires ordinary 'projectile' shots of the same weapon from x,y, whose glyph is the
                 slot's glyph2 (the ammo, e.g. rock / card) and glyph2 ''.
     trail       a blob of the hero's trail at x,y, radius r, dropped while the hero moves. ang = hero heading at the drop, n = a
                 per-slot drop counter (consecutive n are neighbours: draw the blobs as one ribbon/snake), fire = true for a
                 burning trail. Lives life s (fade the last 0.4 s).
     sweep       a beam turning around the hero: x,y = hero, ang = its angle now, len, wid, vang = turn speed (rad/s, sign =
                 direction), i/n = jet index / jets. life 1e9 for a permanent sprinkler, else it sweeps for life s.
     ricochet    a projectile bouncing off the view edges: x,y, vx,vy, ang = spin angle, r, n = bounces left. When fire = true
                 (hot stones) every wall bounce leaves a short 'zone' fire puddle.
     geyser      an eruption at x,y with radius r. armed > 0 = telegraph (bubbling ground, seconds left), then it erupts: z = the
                 column height (px, falls back to 0), foes inside are launched (E.lift). maxR > 0: it lingers as a cloud of radius
                 maxR until life (steam), ticking damage.
     tether      a beam from the hero (x,y) to a foe at tx,ty (updated every step); target = the foe. i/n = link index / links,
                 life (snaps at life or when it gets too far; when its foe dies it hops to the nearest foe in range).
                 vang > 0: it reels the foe in (claw); maxR > 0: at life it drops the foe with a burst of radius maxR (a 'boom' event).
     v6 reworked map weapons (each its own kind; docs/V6_SPEC.md section 3):
     decoy       a mannequin standing at x,y, r = body radius, len = taunt radius (foes in it walk to it: E.tauntT/tx/ty),
                 phase 0 = standing, phase 1 = bursting (the last 0.35 s; a 'boom' event of radius maxR). n > 0 (evolution):
                 the burst throws n 'spread' price tags (glyph = the slot's glyph2).
     cone        a steam cone from the hero: x,y = hero, ang = heading, len = length (= r), wid = half-angle (rad). Ticks damage +
                 slow + push. The evolution keeps two cones, front and back (ang and ang + PI).
     serpent     one persistent snake: pts (Float32Array) holds n segments x0,y0,x1,y1,... (head first), r = segment radius,
                 ang = head heading. It grows by one segment per kill up to its max; the evolution clears at max length (every
                 segment explodes: 'boom' events) and starts again short.
     grab        a claw at x,y with z = height (drops from 160 to 0 in phase 0, rises carrying target), target = the held foe
                 (toughest in range), phase 1 = the slam (a 'boom' event; the evolution also fires a 'chain' of sparks).
     skip        a skipping stone at x,y heading ang, z = hop height (0 = touching down), n = hops left, r. Every touchdown
                 splashes ('boom'). done = true marks the evolution's smaller split stones.
     vortex      a UFO beam spot at x,y, radius r: phase 0 pulls foes in (for dur), phase 1 = the zap; delay > 0 = still arriving.
                 The evolution hops on to the next crowd (several spots alive at once).
     cage        (from Engine A's kinds) a box at x,y, half-size r, holding the foes whose E.caged points at it until life.
     (nova rings of a weapon with a stun stat, e.g. Mykl's Richter-Scale Rumpshaker, also stun what they roll over: E.stunT.)
     (spread blobs of a weapon with a puddle stat, i.e. Drunk White Girl's Bottomless Brunch, leave a 'zone' shot where they end:
      a small slowing puddle, same fields as any zone, glyph 'slime', color '#a8d84a'; at most 10 per slot, oldest go first.)
     (projectiles of a weapon with a burn stat, i.e. Donald Rump's fireballs, splash fire around each foe they hit; the
      evolution, Tremendous Firing, also sends a 'boom' event per hit for an explosion puff.)
   R.fx[]: boss move records ({ kind:'boss', ... } below) and one super record per super use:
     { kind:'super', type, x, y, t, life, r, color, name, heroId, follow, maxR, ring, n, pts, pull, blastR, r0, w, h }
     t runs 0 -> life (the record is removed at life). follow = true: the engine keeps x,y on the hero every step.
     nova     x,y = where it fired. r = shockwave radius, grows to maxR (reaches past every screen corner) in ~0.55 s; fade after.
     dash     pts (Float32Array) holds n points x0,y0,x1,y1,...: the start, then the end of each dash so far; while a dash runs
              its last point is the hero's current position, so draw the polyline pts[0..n) as the trail. r = trail half-width.
              3 dashes over ~0.6 s; each dash end makes a small burst (a 'boom' event, r 130). After the third, ring = radius of a
              finale shockwave centred on the last point, growing to maxR over 0.35 s.
     freeze   x,y = hero at fire; w,h = the view size it covers (r = its half-diagonal). Lasts life (~3.8 s): tint the screen
              icy and draw frozen foes (E.frozen > 0) as ice blocks. For 3.5 s every foe on or entering the screen freezes too.
              At t ~ 3.5 everything still frozen shatters ('boom') and stays chilled (slowed) for 2.5 s.
     barrage  follow. n = number of bolts (40), fired over 2 s as R.shots of kind 'superbolt'. Draw a glow around the hero.
     heal     follow. r = drain radius. pts holds n (<= 24) foe positions drained at fire time: draw life streams from them to
              the hero for life (~1.4 s) plus a green burst. The hero is shielded (R.hero.shieldT) for 2.5 s.
     rage     follow. life = 6 s frenzy: red aura on the hero. ring = roar shockwave radius, grows to maxR in the first 0.35 s.
     army     follow. n = 6 clones; the clones themselves are R.shots of kind 'summon' with sup = true (see above). life = 8 s.
     vortex   x,y = the vortex centre (fixed, ahead of the hero). For t < pull (1.2 s) r shrinks from r0 (whole screen) to ~36
              while every on-screen foe is dragged into the centre in a spiral (draw a swirl of radius r). At t = pull it
              explodes: r = blastR (190), a 'boom' event fires; fade until life (1.8 s).
     bubble   follow. r = bubble radius (74) around the hero for life (5 s): invulnerable, foes touching it are hurt and pushed out.
     choke    (v6) follow. r = the view's half-diagonal, n = foes gripped. For 3 s every foe on screen at fire time hangs in the
              air (E.choked, E.chokeY; bosses only 1 s) taking damage every 0.25 s (1.6x the nova in all), then drops with a 1 s
              stun. life ~3.4 s: draw a purple grip / tendrils on held foes.
              ring = the opening pop shockwave radius, grows to maxR in the first 0.35 s.
   BOSS MOVES (v4, docs/V4_SPEC.md). HK.run.BOSS_KITS[charId] = { moves: [move ids in rotation order], names: { moveId: 'Themed
     Name' }, sig: moveId, p2: moveId | null (finals: unlocked below 50% HP, also the last entry of moves), elem ('fire' | 'ice' |
     'gas': breath / trail flavour), glyph (bullet glyph, from the worldart glyph list), minion (summon token id), color }.
     HK.run.BOSS_MOVES[moveId] = { id, tell (s), dmg (x boss dmg) }. 16 moves: charge leap slam ring spiral fan homing summon blink
     breath trail shield pull sweep meteor clone. A boss walks at the hero for a gap (shorter as its HP drops), then plays the next
     move of its rotation (signature first; never the same move twice in a row). Every move telegraphs (phase 'tell', 0.6-1.2 s)
     and then resolves (phase 'hit'). Damage is resolved against the exact geometry of the record (HK.run.zoneDepth(f, x, y) =
     how deep x,y is inside the danger zone, <= 0 outside), so a hero whose body is outside the drawn zone takes nothing.
     E extras (bosses): mv (current move id, '' while walking), mvPh (0 walking, 1 tell, 2 hit), shieldT (> 0: the shield move:
       draw a bubble; it takes 80% less damage), air (0..1: mid-leap height: draw it raised, with its shadow at x,y), vanish (> 0:
       blinked out: draw a smoke puff / nothing at x,y), p2 (true: a final boss in phase 2: angrier tint). E.decoy = true: a
       'clone' copy (draw exactly like the boss, maybe a faint shimmer; 8% HP, not R.boss, no HP bar). E.summ = true: a summoned
       minion (E.ev too). Any E: lift > 0 = launched by a geyser (draw raised by about sin(PI * lift / 0.6) * 30 px).
     R.hero.slowT > 0: chilled by an ice breath (slowF = share of speed lost): draw frosty.
   R.fx boss records, one per move use (created when it starts, removed at life):
     { kind:'boss', move, name (themed move name), id (boss char id), e (boss uid), color (kit colour), elem ('' | 'fire' | 'ice' |
       'gas'), phase: 'tell' | 'hit' (flips when t >= tell), t (0 -> life), tell, life, x, y, ang, r, w, len, n, pts
       (Float32Array x0,y0,x1,y1... or null), sx, sy, a0, sweep, at, follow (true: the engine keeps x,y on the boss every step) }
     Telegraph progress = t / tell (pulse harder as it nears 1); impact progress = (t - tell) / (life - tell).
     charge   a lane from x,y along ang, length len, full width w. At tell the boss dashes down it (contact hurts double).
     leap     x,y = landing circle (radius r) where the hero stood; sx,sy = take-off point. During the tell the boss arcs from sx,sy
              to x,y (E.air); the shockwave hits inside r at tell.
     slam     follow. A ground-pound circle of radius r around the boss; hits at tell.
     ring     follow during the tell. n bullet lanes from x,y: lane k at ang + k * 2PI / n (lane 0 points at the hero). At tell n
              'eshot' bullets fly out along them; x,y freeze there and the record lasts until they reach r (where they expire).
     spiral   follow. n arms; ang = arm 0's angle now (arm k at ang + k * 2PI / n), turning at sweep rad/s. During hit each arm
              streams 'eshot' bullets; r = their reach. The boss is rooted.
     fan      x,y = the boss when it aimed. n bullets spread evenly over the total angle w, centred on ang; r = reach. The record
              lasts until the bullets reach r.
     homing   follow. At tell n 'orb' shots pop out to the boss's sides and curve in at the hero (5 s, sidestep them late).
     summon   pts = n spawn markers around the boss, r = marker radius. At tell minions rise there (E.summ; harmless for 0.6 s).
     blink    sx,sy = where the boss vanished (E.vanish during the tell), x,y = where it reappears (beside the hero). At tell it
              appears and swipes a cone: apex x,y, centre angle ang, half-angle w, radius len.
     breath   follow. A cone from x,y along ang (fixed for the move), half-angle w, length len, elem fire / ice / gas. Hurts during
              the whole hit phase; ice also slows the hero.
     trail    follow. r = puddle radius. During hit (life - tell s) the boss walks fast and drops 'puddle' shots behind it.
     shield   follow. r = pulse radius. During hit E.shieldT > 0 and the bubble pulses (hurts inside r) at tell and every 0.6 s;
              each pulse is a 'bossimpact' event.
     pull     x,y = the boss (rooted). During hit the hero is dragged toward x,y while within len (draw wind lines); at t = at
              (just before life) the boss chomps: a circle of radius r (draw it as the warning during the whole hit phase).
     sweep    x,y = the boss (rooted). A laser of length len, width w. a0 = start angle, sweep = signed total angle (~130 deg, starting ~20 deg to one side of the hero);
              ang = the beam angle now (a0 during the tell; turns to a0 + sweep during hit). Draw the wedge during the tell.
     meteor   pts = n impact centres (one on the hero), r = impact radius; all land at tell.
     clone    pts = 2 spawn markers on the hero's flanks (150 px out), r = marker radius; at tell 2 decoys (E.decoy) appear
              there and close in like a pincer.
   R.gems[]: { x, y, v, size 1|2|3, fly, merged }.  R.pickups[]: { kind:'chest'|'magnet'|'heal'|'bomb'|'coin', x, y, v }.
   Events (R.recordEvents; drain with R.events.splice(0)), each { type, ... }. Floods (hit, kill, pickup, boom) stop at 400 per
     drain; rare important ones (banners, boss/piggy kills, herohit, super booms) always get through: hit{x,y,dmg,crit,weapon ('super' for supers)},
     kill{x,y,id,elite,boss}, levelup{level}, pickup{kind,x,y,v}, chest, bosswarn{name,final}, bossspawn{name,id,final},
     herohit{dmg,x,y,src ('contact' | 'boss' | 'shot' | 'boss:<move id>')}, revive{x,y}, evolve{id,from}, swarm{text,kind,id}, boom{x,y,r,weapon}, over{won},
     superReady, super{super (type), x, y, name, color}, superEnd{super}, combo{n, gold} (at 100/250/500/1000 in every streak;
     gold 3/8/20/50 is paid once per run per milestone, repeats say gold 0), comboEnd{n}, piggy{x,y} (spawned),
     piggyEscape{x,y}, piggyLoot{x,y,coins,gold} (killed: 22-30 coin pickups of value 1 + a chest burst out around x,y).
     Boss moves (v4): bossmove{id (move id), name (themed move name), x, y, boss (E.uid), charId, sig (true for its signature
     move)} when a move starts (pop the name over the boss, e.g. "MAZE QUAKE!"); bossphase{name (boss name), boss (uid), charId,
     move (the unlocked move id), moveName} when a final boss drops below 50% HP ("PHASE 2!"); bossimpact{move, x, y, r, boss}
     when a move lands an impact (leap, slam, blink swipe, meteor (one per circle), pull chomp, shield pulse): debris / shake.
   Supers: damage is a multiple of D = 50 * enemy HP scale at the current minute * rarity power * hero level * (1 + might), so a
     super one-shots ordinary foes at any minute; bosses take half, and at most 8% of their max HP per super.
     Charge: +1/160 per second, + a little per kill (less as the kill rate climbs), elites 5%, mini-boss 35%, boss 50%,
     piggy 20%, and 40% of each hit's share of max HP; nothing while a super runs. First super ~0:50-0:55, then every ~40-45 s.
   Piggy Bandit (token 'piggy'): at 1:30, 4:30, 7:30 and a 15% chance per swarm event. Spawns inside the view near its edge,
     flees with a zig-zag (slows down once it is far), never hurts, escapes after 20 s.
   R.result (when over): { won, quit, time, kills, level, gold, heroId, stage, weapons:[{id,base,name,level,evo,dmg}], passives,
     supersUsed, piggies, piggyEscapes, comboBest, evolutions, minibossKills, superDmg, superKills, heroLevel,
     v4 (map challenges): dmgTaken (rounded), healed (rounded), bossFights: [{ id (boss char id), slot (0, 1 = mini-bosses,
     2 = final), spawnT, killT (-1 if not killed) }] (one per boss that spawned, in order), mapPicks: [ids of former map weapons
     and passives taken this run (each once)], mapEvolved: [ids of map evolutions obtained], noHitBest (longest stretch in
     seconds without taking damage, including the stretch running at the end), chests (chests opened) }. */
(function (root) {
  'use strict';
  const HK = (root.HK = root.HK || {});
  const WD = () => HK.weapons;
  const TAU = Math.PI * 2;
  const CELL = 64, GN = 48, GSIZE = GN * GN, MAXR = 24, MAXE = 560, MAXS = 900, HERO_R = 14;
  const MAGNET_BASE = 100, GEM_DRIFT_T = 12, RUN_LEN = 600, MINI_T = [180, 360], BOSS_T = 540;

  // ---------------------------------------------------------------- rng
  function rnd(R) {
    let a = (R.rs = (R.rs + 0x6D2B79F5) | 0);
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  function hash(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }

  // ---------------------------------------------------------------- stages, enemies, waves
  const STAGE_IDS = ['cul_de_sac', 'food_court', 'haunted_mall', 'space_dump', 'volcano_spa', 'retro_arcade'];
  // hp/dmg/rate multipliers per stage (stage 1 = index 0)
  // v5: the last stage is 6% tougher (the shared upgrade library made it a little easier)
  const STAGES = STAGE_IDS.map((id, i) => ({ id, index: i, hp: (1 + 0.12 * i + 0.016 * i * i) * (i === 5 ? 1.16 : i === 4 ? 1.05 : 1), dmg: (1 + 0.08 * i) * (i === 5 ? 1.06 : 1), rate: 1 + 0.03 * i, speed: 1 + 0.015 * i }));

  // fodder tokens (survivor scale). xp = gem value.
  const FODDER = {
    pip: { hp: 5, speed: 52, dmg: 3, xp: 1, size: 30 },
    imp: { hp: 7, speed: 68, dmg: 3, xp: 1, size: 30 },
    drone: { hp: 6, speed: 58, dmg: 2, xp: 1, size: 30, shoots: 1 },
    skelly: { hp: 15, speed: 48, dmg: 4, xp: 2, size: 34 },
    goo: { hp: 32, speed: 36, dmg: 5, xp: 2, size: 38 },
    bot: { hp: 44, speed: 40, dmg: 6, xp: 3, size: 38 }
  };
  // minute-by-minute wave table: spawns per second (interpolated toward the next minute), live cap, weighted enemy mix.
  // 'common' = a common parody character of the stage, 'rare' = an elite (rare character).
  const WAVES = [
    { rate: 2.5, cap: 90, mix: [['pip', 7], ['imp', 2]] },
    { rate: 9, cap: 150, mix: [['pip', 4], ['imp', 3], ['drone', 3], ['skelly', 1]] },
    { rate: 12, cap: 200, mix: [['imp', 3], ['skelly', 3], ['drone', 2], ['goo', 1], ['common', 2]] },
    { rate: 14, cap: 250, mix: [['skelly', 3], ['goo', 2], ['bot', 1], ['common', 3]] },
    { rate: 16, cap: 300, mix: [['imp', 2], ['skelly', 2], ['goo', 2], ['bot', 2], ['common', 4], ['rare', 0.14]] },
    { rate: 18, cap: 340, mix: [['imp', 2], ['goo', 2], ['bot', 2], ['common', 5], ['rare', 0.18]] },
    { rate: 20, cap: 380, mix: [['skelly', 2], ['bot', 3], ['common', 6], ['rare', 0.22]] },
    { rate: 22, cap: 400, mix: [['imp', 3], ['bot', 3], ['common', 7], ['rare', 0.26]] },
    { rate: 25, cap: 400, mix: [['imp', 3], ['goo', 2], ['bot', 3], ['common', 8], ['rare', 0.3]] },
    { rate: 28, cap: 400, mix: [['imp', 4], ['bot', 3], ['common', 9], ['rare', 0.34]] }
  ];
  // themed swarm events (~every 70-90 s)
  const EVENTS = [
    { t: 60, kind: 'ring', id: 'pip', n: 28, text: 'Surrounded by Pips!' },
    { t: 125, kind: 'stampede', id: 'b_mini_yuns', n: 30, text: 'A stampede of Mini-Yuns!' },
    { t: 195, kind: 'swarm', id: 'b_fluffle_tribs', n: 44, text: 'The Fluffle Tribs are multiplying!' },
    { t: 260, kind: 'stampede', id: 'b_stormtroopsies', n: 40, text: 'Stormtroopsies charge! They still miss.' },
    { t: 325, kind: 'ring', id: 'a_background_ninjas', n: 44, text: 'Every background ninja at once!' },
    { t: 395, kind: 'swarm', id: 'a_pixel_pests', n: 56, text: 'Pixel Pest infestation!' },
    { t: 460, kind: 'stampede', id: 'b_mini_yuns', n: 54, text: 'The Mini-Yuns are back. Angrier.' },
    { t: 520, kind: 'ring', id: 'skelly', n: 60, text: 'Skelly conga line!' },
    { t: 575, kind: 'swarm', id: 'b_fluffle_tribs', n: 70, text: 'Fluffle Tribs: the sequel nobody asked for.' }
  ];
  const BOSSES = [
    { t: MINI_T[0], kind: "mini", hp: 2300, dmg: 12, speed: 54, size: 100, xp: 60 },
    { t: MINI_T[1], kind: "mini", hp: 4600, dmg: 17, speed: 58, size: 112, xp: 120 },
    { t: BOSS_T, kind: "final", hp: 31000, dmg: 22, speed: 60, size: 140, xp: 200 }
  ];
  // ---------------------------------------------------------------- boss moves (v4)
  // tell = telegraph seconds (0.6-1.2); dmg = multiple of the boss's dmg per hit (bullets: per bullet);
  // walkTell / walkHit = walk speed multiplier during each phase (0 = rooted). src = the hurtHero source tag.
  const BOSS_MOVES = {
    charge: { tell: 0.9, dmg: 1.6, walkTell: 0, walkHit: 0 },
    leap: { tell: 1.1, dmg: 1.5, walkTell: 0, walkHit: 0 },
    slam: { tell: 1.0, dmg: 1.4, walkTell: 0, walkHit: 0 },
    ring: { tell: 0.8, dmg: 0.6, walkTell: 0, walkHit: 0.3 },
    spiral: { tell: 0.9, dmg: 0.5, walkTell: 0, walkHit: 0 },
    fan: { tell: 0.8, dmg: 0.6, walkTell: 0, walkHit: 0.3 },
    homing: { tell: 0.8, dmg: 0.8, walkTell: 0.3, walkHit: 0.5 },
    summon: { tell: 0.9, dmg: 1, walkTell: 0.3, walkHit: 0.3 },
    blink: { tell: 0.9, dmg: 1.4, walkTell: 0, walkHit: 0 },
    breath: { tell: 1.0, dmg: 0.55, walkTell: 0, walkHit: 0 },
    trail: { tell: 0.7, dmg: 0.45, walkTell: 0.5, walkHit: 1.35 },
    shield: { tell: 0.7, dmg: 0.8, walkTell: 0.3, walkHit: 0.45 },
    pull: { tell: 0.8, dmg: 1.6, walkTell: 0, walkHit: 0 },
    sweep: { tell: 1.0, dmg: 1.1, walkTell: 0, walkHit: 0 },
    meteor: { tell: 1.1, dmg: 1.2, walkTell: 0.5, walkHit: 0.5 },
    clone: { tell: 0.9, dmg: 0.6, walkTell: 0.4, walkHit: 0.4 }
  };
  Object.keys(BOSS_MOVES).forEach(id => { BOSS_MOVES[id].id = id; BOSS_MOVES[id].src = 'boss:' + id; });
  // hand-written kits: moves rotate (signature first, never the same twice in a row); finals unlock p2 below 50% HP.
  // Within a stage no two bosses share a signature, and any two share at most one move.
  const BK = (moves, names, sig, o) => Object.assign({ moves, names, sig, p2: null, elem: 'fire', glyph: '', minion: 'imp', color: '#ff6b3d' }, o || {});
  const BOSS_KITS = {
    // stage 1: cul_de_sac
    b_minnowtaur: BK(['charge', 'slam', 'fan'], { charge: 'Labyrinth Bull Rush', slam: 'Maze Quake', fan: 'Horn Toss' }, 'charge',
      { glyph: 'tooth', color: '#c0532a' }),
    a_speedhog: BK(['blink', 'trail', 'ring'], { blink: 'Gotta-Blink-Fast Swipe', trail: 'Burnt Rubber Skid Marks', ring: 'Ring Spill Panic' }, 'blink',
      { elem: 'fire', glyph: 'coin', color: '#2f7bff' }),
    b_fairy_godmum: BK(['spiral', 'meteor', 'shield', 'summon'], { spiral: 'Glass Slipper Spiral', meteor: 'Pumpkin Bombs', shield: 'Bibbidi-Barrier',
      summon: 'Midnight Mice Coachmen' }, 'spiral', { p2: 'summon', glyph: 'star', minion: 'pip', color: '#a98bff' }),
    // stage 2: food_court
    a_subpar_zero: BK(['breath', 'fan', 'blink'], { breath: 'Brain Freeze Breath', fan: 'Ice Ball Fan', blink: 'Cold Shoulder Blink' }, 'breath',
      { elem: 'ice', glyph: 'iceball', color: '#6fd3ff' }),
    b_robocopier: BK(['clone', 'sweep', 'ring'], { clone: 'Photocopied Precinct', sweep: 'Toner Laser Sweep', ring: 'Paper Jam Spray' }, 'clone',
      { glyph: 'card', color: '#9aa4b0' }),
    a_gokoo: BK(['sweep', 'charge', 'homing', 'leap'], { sweep: 'Ka-Meal-Ha-Meal Wave', charge: 'Instant Lunch-Port Tackle', homing: 'Spirit Snack Bombs',
      leap: 'Over-Nine-Thousand Belly Flop' }, 'sweep', { p2: 'leap', glyph: 'donut', color: '#ffb52e' }),
    // stage 3: haunted_mall
    b_jawsome: BK(['blink', 'charge', 'trail'], { blink: 'Dun-Dun Land Ambush', charge: 'Feeding Frenzy Rush', trail: 'Chum Slick' }, 'blink',
      { elem: 'gas', color: '#7f8fa0' }),
    a_vegetable_prince: BK(['meteor', 'fan', 'leap'], { meteor: 'Big Bang Brussels Sprouts', fan: 'Garlic Gun Volley', leap: 'Prince of All Salads Pounce' }, 'meteor',
      { glyph: 'carrot', color: '#3d6bff' }),
    b_xeno_queen: BK(['summon', 'spiral', 'pull', 'trail'], { summon: 'Hive Daycare Drop-Off', spiral: 'Acid Spit Spiral', pull: 'Tail-Whip Reel-In',
      trail: 'Acid Blood Puddles' }, 'summon', { p2: 'trail', elem: 'gas', glyph: 'slime', minion: 'imp', color: '#5fd35f' }),
    // stage 4: space_dump
    a_king_browser: BK(['breath', 'slam', 'shield'], { breath: 'Castle-Toast Fire Breath', slam: 'Shell Stomp Quake', shield: 'Spiked Shell Spin' }, 'breath',
      { elem: 'fire', color: '#ff5a1a' }),
    b_captain_smirk: BK(['sweep', 'summon', 'ring'], { sweep: 'Phaser Set to Smug', summon: 'Red Shirt Reinforcements', ring: 'Dramatic... Pause... Burst' }, 'sweep',
      { glyph: 'star', minion: 'skelly', color: '#e8c547' }),
    a_seffy_roast: BK(['meteor', 'blink', 'fan', 'clone'], { meteor: 'Supernova (Abridged)', blink: 'Nine-Foot Lunge', fan: 'One-Winged Feather Fan',
      clone: 'Reunion Tour Doubles' }, 'meteor', { p2: 'clone', glyph: 'feather', color: '#b9b9ff' }),
    // stage 5: volcano_spa
    b_prey_dator: BK(['homing', 'blink', 'pull'], { homing: 'Three-Dot Shoulder Cannon', blink: 'Cloaked Pounce', pull: 'Trophy Net Reel-In' }, 'homing',
      { glyph: 'plasma', color: '#ff3b30' }),
    a_incredible_bulk: BK(['leap', 'slam', 'meteor'], { leap: 'Gamma Cannonball Leap', slam: 'Stretchy-Pants Quake', meteor: 'Boulder Juggling' }, 'leap',
      { glyph: 'rock', color: '#5bd16a' }),
    b_yodel: BK(['pull', 'clone', 'spiral', 'sweep'], { pull: 'Swamp Force Pull, This Is', clone: 'Mind Trick Doubles', spiral: 'Wise Little Spiral',
      sweep: 'Lightblade Tantrum' }, 'pull', { p2: 'sweep', glyph: 'leaf', color: '#7cff6b' }),
    // stage 6: retro_arcade
    b_medusa: BK(['sweep', 'breath', 'fan'], { sweep: 'Stone-Cold Stare', breath: 'Extra-Hold Hairspray', fan: 'Snake Hair Spit' }, 'sweep',
      { elem: 'gas', glyph: 'poison', color: '#9be05a' }),
    b_spook_sweepers: BK(['pull', 'trail', 'summon'], { pull: 'Proton Vacuum Pack', trail: 'Ecto-Slime Trail', summon: 'Containment Breach' }, 'pull',
      { elem: 'gas', minion: 'pip', color: '#7dff9b' }),
    b_doc_flux: BK(['meteor', 'clone', 'ring', 'charge'], { meteor: 'Great Scott Lightning', clone: 'Time-Paradox Doubles', ring: 'Flux Capacitor Burst',
      charge: '88 MPH Drive-By' }, 'meteor', { p2: 'charge', glyph: 'lightning', color: '#f5b041' })
  };
  const DEFAULT_KIT = BK(['charge', 'ring', 'slam'], { charge: 'Charge', ring: 'Bullet Ring', slam: 'Ground Pound' }, 'charge');
  const kitOf = id => BOSS_KITS[id] || DEFAULT_KIT;
  const hpScale = m => HP_K * (1 + 0.35 * m + 0.11 * m * m + (m > 6 ? 0.85 * (m - 6) * (m - 6) : 0));
  const dmgScale = m => DMG_K * (1 + 0.3 * m);
  const stageRamp = m => Math.min(1, 0.2 + 0.12 * m);
  const HP_K = 1.5, DMG_K = 0.62, INV_T = 0.5, SPEED_GROW = 0.055, SHOOT_CD = 7, SHOOT_RANGE = 330, ESHOT_SPEED = 150;
  // supers: D = SUPER_K * enemy-HP scale * rarity power * hero level * (1 + might); every effect is a multiple of D.
  // Bosses take SUPER_BOSS of it. Charge: time + kills + damage taken, none while a super is running.
  const SUPER_K = 50, SUPER_BOSS = 0.5, SUPER_BOSS_CAP = 0.08, CHARGE_T = 160, CHARGE_HURT = 0.4, SUP_SLOT = 7, PERK_SLOT = 6;
  const RAGE_T = 6, RAGE_DMG = 2, RAGE_RATE = 2, RAGE_SPEED = 1.3, RAGE_TAKEN = 0.5;
  const DASH_N = 3, DASH_LEN = 200, DASH_SPEED = 1300, DASH_GAP = 0.07, DASH_W = 58, DASH_BURST = 130;
  const FREEZE_T = 3.5, BARRAGE_N = 40, BARRAGE_T = 2, ARMY_N = 6, ARMY_T = 8, PULL_T = 1.2, BLAST_R = 190;
  const BUBBLE_T = 5, BUBBLE_R = 74, HEAL_SHIELD = 2.5, RING_T = 0.35;
  // v6 choke super: every foe on screen is held for CHOKE_T (bosses CHOKE_BOSS_T), hit every CHOKE_TICK for CHOKE_MULT x D in all
  // (the nova ring is 2.2 x D, so 1.6x the nova), then dropped with a CHOKE_STUN stun. E.chokeY = how high it floats (px, for drawing).
  const CHOKE_T = 3, CHOKE_BOSS_T = 1, CHOKE_TICK = 0.25, CHOKE_MULT = 2.2 * 1.6, CHOKE_STUN = 1, CHOKE_Y = 16;
  const COMBO_GAP = 1.6, COMBO_N = [100, 250, 500, 1000], COMBO_GOLD = [3, 8, 20, 50];
  // in-run gold (v3 economy: a stage-1 win pays ~250-350, a 5-minute death ~100-150). Coins are pickups worth v gold.
  // COIN_P: ordinary-kill coin chance (x luck), worth 1. ELITE_COIN_P / ELITE_COIN: elite coin chance and value.
  // BOSS_COINS x BOSS_COIN: the coin ring a (mini-)boss drops. PIGGY_COINS + rnd * PIGGY_COINS_RND coins of 1 gold burst from a piggy.
  const COIN_P = 0.003, ELITE_COIN_P = 0.25, ELITE_COIN = 4, BOSS_COINS = 6, BOSS_COIN = 2, PIGGY_COINS = 22, PIGGY_COINS_RND = 9;
  const PIGGY_T = [90, 270, 450], PIGGY_LIFE = 20, PIGGY_HP = 35, PIGGY_SWARM = 0.15;

  const poolCache = {};
  function stagePool(idx) {
    if (poolCache[idx]) return poolCache[idx];
    const chars = (HK.cards && HK.cards.CHARACTERS) || [];
    const sid = STAGE_IDS[idx] || 'x';
    // b_mykl (v4 hero) is excluded so adding him changes no stage's foes or bosses (the V4 boss table is fixed)
    const EXCL = { b_mini_yuns: 1, b_fluffle_tribs: 1, b_stormtroopsies: 1, a_background_ninjas: 1, a_pixel_pests: 1, b_mykl: 1, b_becky: 1, b_rump: 1 };
    // v6: shop-only heroes (c.shopOnly) never show up as foes or bosses either
    const by = r => chars.filter(c => c.rarity === r && !EXCL[c.id] && !c.shopOnly).sort((a, b) => hash(sid + a.id) - hash(sid + b.id));
    const byG = r => chars.filter(c => c.rarity === r && !EXCL[c.id] && !c.shopOnly).sort((a, b) => hash(a.id) - hash(b.id)); // global order
    const shooter = c => c.role === 'ranged' || c.role === 'siege';
    const co = by('common'), ra = by('rare'), ep = byG('epic'), le = byG('legendary');
    // every stage: 7 brawlers + 3 shooters among the commons, 6 rare elites, its own 2 epic mini-bosses and legendary boss
    const p = {
      common: co.filter(c => !shooter(c)).slice(0, 7).concat(co.filter(shooter).slice(0, 3)),
      rare: ra.filter(c => !shooter(c)).slice(0, 4).concat(ra.filter(shooter).slice(0, 2)),
      mini: [ep[(2 * idx) % ep.length] || ra[0], ep[(2 * idx + 1) % ep.length] || ra[1]], boss: le[idx % le.length] || ep[0]
    };
    poolCache[idx] = p;
    return p;
  }
  const nameOf = id => { const c = HK.cards && HK.cards.byId && HK.cards.byId(id); return (c && c.name) || id; };

  // ---------------------------------------------------------------- xp curve
  function xpFor(level) {
    if (level < 10) return 5 + 15 * (level - 1);
    if (level < 20) return 150 + 26 * (level - 10);
    if (level < 40) return 420 + 40 * (level - 20);
    return 1220 + 50 * (level - 40);
  }

  // ---------------------------------------------------------------- create
  const META_PER = { might: 0.05, maxhp: 10, speed: 0.04, magnet: 0.15, luck: 0.05, growth: 0.05, revive: 1 };
  // ---------------------------------------------------------------- landmarks (v5): fixed points of interest on every map
  /* Each stage has 5 landmarks at fixed spots (same every run, so players learn the map), 600-1750 px from the start.
     Stand inside one (r = POI_R) for POI_CLAIM seconds to claim it; stepping out lets the progress drain.
       cache    : drops a chest (evolution / upgrades) and a few coins
       fountain : heals 50% max HP and gives 2 s of shield; refills every POI_FOUNTAIN_CD seconds (reusable)
       vault    : a burst of coins (POI_VAULT_COINS x POI_VAULT_COIN gold) and pulls in every gem on the map
       relic    : guarded (POI_GUARDS elites spawn when you get within POI_GUARD_R); +12% damage and +15 max HP for the run
     names: [cache, fountain, vault, relic, cache2] per stage. */
  const POI_R = 70, POI_CLAIM = 1.2, POI_FOUNTAIN_CD = 60, POI_VAULT_COINS = 12, POI_VAULT_COIN = 5, POI_GUARDS = 4, POI_GUARD_R = 380;
  const POI_KINDS = ['cache', 'fountain', 'vault', 'relic', 'cache'];
  const POI_DIST = [600, 850, 1100, 1400, 1750];
  const POI_NAMES = {
    cul_de_sac:   ['Garage Sale Stash', 'Birdbath Fountain', "Porch Piggy Bank", 'The Golden Garden Gnome', 'Lost Mail Truck'],
    food_court:   ['Lost & Found Bin', 'Soda Fountain', 'Tip Jar of Destiny', 'The Eternal Breadstick', 'Forgotten Food Cart'],
    haunted_mall: ['Abandoned Kiosk', 'Wishing Well', 'Cursed Cash Register', "The Mannequin's Monocle", 'Clearance Bin'],
    space_dump:   ['Crashed Cargo Pod', 'Coolant Spring', 'Asteroid Piggy Bank', 'The Alien Rubber Duck', 'Junked Satellite'],
    volcano_spa:  ['Towel Hut', 'Hot Spring', 'Lava Lamp Safe', 'The Obsidian Idol', 'Robe Rack Stash'],
    retro_arcade: ['Prize Counter Crate', 'Fizzy Fountain', 'Token Vault', 'The Golden Joystick', 'High-Score Cabinet']
  };
  const POI_DESC = { cache: 'A chest and some coins', fountain: 'Heals 50% HP; refills every minute', vault: 'A pile of coins; pulls in every gem',
    relic: 'Guarded. +12% damage and +15 max HP for the run' };
  const poiCache = {};
  function stagePois(stage) {
    const sid = typeof stage === 'number' ? STAGE_IDS[stage] : stage;
    if (poiCache[sid]) return poiCache[sid];
    const names = POI_NAMES[sid] || POI_NAMES.cul_de_sac, h0 = hash('poi|' + sid), a0 = (h0 % 6283) / 1000;
    // spread around the start: 5 sectors, a stage-fixed rotation and order, a little jitter
    const order = [0, 1, 2, 3, 4].sort((a, b) => hash(sid + '|o' + a) - hash(sid + '|o' + b));
    const out = POI_KINDS.map((kind, i) => {
      const j = hash(sid + '|j' + i), sector = order[i];
      const ang = a0 + sector * TAU / 5 + ((j % 1000) / 1000 - 0.5) * 0.6, d = POI_DIST[i] * (0.92 + ((j >>> 10) % 1000) / 6250);
      return { id: sid + '.' + (i + 1), i, kind, name: names[i], desc: POI_DESC[kind], x: Math.round(Math.cos(ang) * d), y: Math.round(Math.sin(ang) * d) };
    });
    poiCache[sid] = out;
    return out;
  }
  const STATS = ['might', 'haste', 'area', 'speed', 'maxhp', 'regen', 'magnet', 'armor', 'luck', 'growth', 'amount', 'duration', 'revive'];

  function create(opts) {
    opts = opts || {};
    let sIdx = STAGE_IDS.indexOf(opts.stage);
    if (sIdx < 0) sIdx = Math.max(0, Math.min(5, (opts.stageIndex | 0) || (typeof opts.stage === 'number' ? opts.stage : 0)));
    const heroId = opts.heroId || 'a_plumbo';
    const kit = WD().heroKit(heroId);
    const heroLevel = Math.max(1, Math.min(10, (opts.heroLevel | 0) || 1)), lvlK = 1 + 0.06 * (heroLevel - 1);
    const base = {};
    STATS.forEach(k => { base[k] = 0; });
    // meta: prefer metaValues (real values), else meta levels converted with the shop's per-level values
    const mv = opts.metaValues, ml = opts.meta || {};
    Object.keys(META_PER).forEach(k => {
      const v = mv && mv[k] != null ? +mv[k] : (+ml[k] || 0) * META_PER[k];
      if (isFinite(v)) base[k] += v;
    });
    Object.keys(kit.bonus).forEach(k => { if (k in base) base[k] += kit.bonus[k]; });
    const R = {
      seed: opts.seed >>> 0, rs: (opts.seed >>> 0) || 1, heroId, stage: STAGE_IDS[sIdx], stageIndex: sIdx, S: STAGES[sIdx], pool: stagePool(sIdx),
      kit, base, st: Object.assign({}, base), crit: 0.05, magnetR: 60, heroLevel, lvlDmg: lvlK, lvlHp: lvlK,
      superInfo: superFor(heroId, opts.superType), supersUsed: 0, rageT: 0, combo: 0, comboBest: 0, comboAt: -9, piggy: null,
      t: 0, over: false, won: false, quit: false,
      hero: { id: heroId, x: 0, y: 0, hp: kit.hp, max: kit.hp, speed: kit.speed, face: 1, dirX: 1, dirY: 0, mx: 0, my: 0, moving: false,
        level: 1, xp: 0, xpNext: xpFor(1), inv: { t: 0 }, kills: 0, gold: 0, revives: 0, r: HERO_R, hurtT: 0,
        superCharge: 0, superReady: false, shieldT: 0, dashing: false, slowT: 0, slowF: 0 },
      weapons: [], passives: [], enemies: [], shots: [], gems: [], pickups: [], fx: [], events: [], recordEvents: !!opts.recordEvents,
      pending: null, choices: [], levelQueue: 0, chestQueue: 0, boss: null, wave: 0, eventText: null,
      stats: { kills: 0, dmgByWeapon: {}, timeAlive: 0, dmgTaken: 0, healed: 0, picks: {}, bossKills: [], evolutions: 0, minibossKills: 0, superKills: 0,
        piggySpawns: 0, piggies: 0, piggyEscapes: 0, superFirst: -1,
        bossFights: [], mapPicks: [], mapEvolved: [], noHitBest: 0, chests: 0, pois: [] }, result: null,
      locked: {},
      pois: stagePois(STAGE_IDS[sIdx]).map(d => ({ id: d.id, i: d.i, kind: d.kind, name: d.name, x: d.x, y: d.y, r: POI_R, claim: 0, done: false, doneT: -1, cdT: 0, guarded: d.kind !== 'relic', uses: 0 })),
      view: { w: 420, h: 760 },
      // internals
      _uid: 1, _spawnAcc: 3, _bossIdx: 0, _evIdx: 0, _warned: 0, _finalSpawned: false, _finalDead: false, _mergeT: 0,
      _sup: null, _stamp: 0, _supD: 0, _supBoss: 0, _comboIdx: 0, _comboPaid: 0, _pigIdx: 0, _hitAt: 0,
      // pseudo weapon slot for super damage (hit events say weapon 'super'; stats.dmgByWeapon.super)
      _supW: { id: 'super', base: 'super', level: 1, dmgDealt: 0, kind: 'super', evo: false, slot: SUP_SLOT, cdT: 0, tickT: 0, gen: 0, ang: 0, e: null, color: '', glyph: '', glyph2: '', lx: 0, ly: 0, seq: 0, ocN: 0 },
      // pseudo weapon slot for effect-passive damage (thorns, lucky-penny blasts): hit events say weapon 'passive'
      _perkW: { id: 'passive', base: 'passive', level: 1, dmgDealt: 0, kind: 'passive', evo: false, slot: PERK_SLOT, cdT: 0, tickT: 0, gen: 0, ang: 0, e: null, color: '', glyph: '', glyph2: '', lx: 0, ly: 0, seq: 0, ocN: 0 },
      perks: newPerks(), perkMul: 1, perkDmgK: 1, _pennyN: 0,
      _epool: [], _spool: [], _gpool: [], _bigs: [],
      _head: new Int32Array(GSIZE), _next: new Int32Array(1024), _ox: 0, _oy: 0,
      _q: new Int32Array(1024), _q2: new Int32Array(1024), _qd: new Float32Array(1024), _hit: new Int32Array(32),
      _qf: new Int32Array(64), _qc: new Int32Array(256)
    };
    if (Array.isArray(opts.locked)) opts.locked.forEach(id => { if (id !== kit.startWeapon) R.locked[id] = 1; });
    recompute(R);
    R.hero.hp = R.hero.max;
    R.hero.revives = Math.round(R.st.revive);
    addWeapon(R, kit.startWeapon);
    return R;
  }

  // the hero's super; opts.superType (tests/debug) swaps the type but keeps the hero's name and power
  function superFor(heroId, type) {
    const h = WD().heroSuper(heroId), T = type && WD().getSuper(type);
    return T ? { type: T.id, name: h.name, desc: T.desc, power: h.power, color: T.color, icon: T.icon } : h;
  }
  // ---------------------------------------------------------------- stats
  function recompute(R) {
    const st = R.st, b = R.base, pk = R.perks;
    STATS.forEach(k => { st[k] = b[k]; });
    resetPerks(pk);
    R.passives.forEach(p => {
      const d = WD().get(p.id); if (!d) return;
      if (d.effect) { setPerk(pk, d, p.level); return; }
      st[d.stat] += d.perLevel * p.level; if (d.stat2) st[d.stat2] += d.perLevel2 * p.level;
    });
    st.might += pk.glassDmg;
    const H = R.hero, oldMax = H.max;
    H.max = Math.max(1, Math.round((R.kit.hp + st.maxhp) * R.lvlHp * (1 - pk.glassHp)));
    if (H.max > oldMax) H.hp += H.max - oldMax;
    H.hp = Math.min(H.hp, H.max);
    H.speed = R.kit.speed * (1 + st.speed);
    R.crit = 0.05 + 0.25 * st.luck;
    R.magnetR = MAGNET_BASE * (1 + st.magnet);
    R.perkDmgK = (1 + st.might) * R.lvlDmg;
    R.weapons.forEach(w => slotEff(R, w));
  }
  // ---------------------------------------------------------------- effect passives (v6, docs/V6_SPEC.md 1c)
  // R.perks: the numbers of the effect passives held (0 = not held), plus live state (mom, sugarLeft, swLeft, ...).
  // Every field is declared here (doubles) so the hot paths read a stable object.
  function newPerks() {
    return { thorns: 0.5, thornsCd: 0.5, leechPct: 0.5, leechCap: 0.5, pennyPct: 0.5, pennyR: 0.5, snackHeal: 0.5, snackDrop: 0.5, swShield: 0.5, swCd: 0.5,
      adren: 0.5, hypePer: 0.5, hypeCap: 0.5, bountyChest: 0.5, bountyGold: 0.5, ocN: 0, momMax: 0.5, momT: 0.5, chillF: 0.5, chillR: 0.5,
      sugarF: 0.5, sugarT: 0.5, block: 0.5, glassDmg: 0.5, glassHp: 0.5, mapClaim: 0.5, mapPick: 0, overtime: 0.5, piggyGold: 0.5, phoenixR: 0.5, phoenixHp: 0.5,
      // live state
      mom: 0, sugarLeft: 0, swLeft: 0, leech: 0, piggyKills: 0, piggyAcc: 0, bonus: 0 };
  }
  function resetPerks(pk) {
    pk.thorns = 0; pk.thornsCd = 0.5; pk.leechPct = 0; pk.leechCap = 0; pk.pennyPct = 0; pk.pennyR = 0; pk.snackHeal = 0; pk.snackDrop = 1; pk.swShield = 0; pk.swCd = 0;
    pk.adren = 0; pk.hypePer = 0; pk.hypeCap = 0; pk.bountyChest = 1; pk.bountyGold = 0; pk.ocN = 0; pk.momMax = 0; pk.momT = 2; pk.chillF = 0; pk.chillR = 0;
    pk.sugarF = 0; pk.sugarT = 0; pk.block = 0; pk.glassDmg = 0; pk.glassHp = 0; pk.mapClaim = 1; pk.mapPick = 0; pk.overtime = 0; pk.piggyGold = 0; pk.phoenixR = 0; pk.phoenixHp = 0.5;
  }
  function setPerk(pk, d, level) {
    const i = Math.max(0, Math.min(4, (level | 0) - 1)), v = d.v[i], v2 = d.v2 ? d.v2[i] : 0;
    switch (d.effect) {
      case 'cactus_suit': pk.thorns = v; pk.thornsCd = v2; break;
      case 'vampire_fangs': pk.leechPct = v; pk.leechCap = v2; break;
      case 'lucky_penny': pk.pennyPct = v; pk.pennyR = v2; break;
      case 'snack_pockets': pk.snackHeal = v; pk.snackDrop = v2; break;
      case 'second_wind': pk.swShield = v; pk.swCd = v2; break;
      case 'adrenaline': pk.adren = v; break;
      case 'hype_man': pk.hypePer = v; pk.hypeCap = v2; break;
      case 'bounty_hunter': pk.bountyChest = v; pk.bountyGold = v2; break;
      case 'overclock': pk.ocN = v | 0; break;
      case 'momentum': pk.momMax = v; pk.momT = v2; break;
      case 'chill_aura': pk.chillF = v; pk.chillR = v2; break;
      case 'sugar_rush': pk.sugarF = v; pk.sugarT = v2; break;
      case 'thick_skull': pk.block = v; break;
      case 'glass_cannon': pk.glassDmg = v; pk.glassHp = v2; break;
      case 'treasure_map': pk.mapClaim = v; pk.mapPick = v2 | 0; break;
      case 'overtime': pk.overtime = v; break;
      case 'piggy_bank': pk.piggyGold = v; break;
      case 'phoenix_feather': pk.phoenixR = v; pk.phoenixHp = v2; break;
    }
  }
  // per step: the live damage bonus (adrenaline + hype man + momentum), momentum build-up, timers, vampire-fang healing
  function updatePerks(R, dt) {
    const pk = R.perks, H = R.hero;
    if (pk.momMax > 0) pk.mom = H.moving ? Math.min(1, pk.mom + dt / pk.momT) : Math.max(0, pk.mom - dt * 1.5);
    let b = 0;
    if (pk.adren > 0) b += pk.adren * Math.max(0, 1 - H.hp / H.max);
    if (pk.hypePer > 0 && R.combo >= 50) b += Math.min(pk.hypeCap, Math.floor(R.combo / 50) * pk.hypePer);
    if (pk.momMax > 0) b += pk.momMax * pk.mom;
    pk.bonus = b; R.perkMul = 1 + b;
    if (pk.sugarLeft > 0) pk.sugarLeft -= dt;
    if (pk.swLeft > 0) pk.swLeft -= dt;
    if (pk.leech > 0) { // banked lifesteal drains at up to leechCap HP/s; at most 1 s worth stays banked (bursty weapons still count)
      const h = Math.min(pk.leech, pk.leechCap * dt); healHero(R, h); pk.leech = Math.min(pk.leech - h, pk.leechCap);
    }
    R._pennyN = 0;
  }
  // a revive with the Phoenix Feather: a fiery blast clears ordinary foes nearby; bosses take a chunk
  function phoenixBlast(R) {
    const H = R.hero, r = R.perks.phoenixR, en = R.enemies;
    for (let i = 0; i < en.length; i++) {
      const E = en[i]; if (E.dead) continue;
      const dx = E.x - H.x, dy = E.y - H.y; if (dx * dx + dy * dy > r * r) continue;
      if (E.boss) hitEnemy(R, E, E.max * 0.05, R._perkW, 0, 0, 0, -1);
      else { E.hp = 0; killEnemy(R, E, true); }
    }
    ev(R, { type: 'boom', x: H.x, y: H.y, r, weapon: 'phoenix_feather' }, 1);
    ev(R, { type: 'perk', id: 'phoenix_feather', x: H.x, y: H.y, r }, 1);
  }
  function slotEff(R, w) {
    const s = WD().stats(w.id, w.level), st = R.st, e = Object.assign({}, s);
    e.dmg = s.dmg * (1 + st.might) * R.lvlDmg;
    e.cd = s.cd * Math.max(0.35, 1 - st.haste);
    e.area = s.area * (1 + st.area);
    e.dur = s.dur * (1 + st.duration);
    e.crit = s.crit || 0;
    w.e = e;
    w.gen++;
    if (w.kind === 'orbit' || w.kind === 'aura' || w.kind === 'summon' || w.kind === 'serpent' || (w.kind === 'sweep' && e.permanent) || (EXT[w.kind] && EXT[w.kind].persistent)) w.cdT = 0;
  }
  // projectiles to fire this volley (fractional amount = chance of one more)
  function countFor(R, e, persistent) {
    const a = R.st.amount, f = Math.floor(a);
    if (persistent) return e.count + Math.round(a);
    return e.count + f + (rnd(R) < a - f ? 1 : 0);
  }

  function addWeapon(R, id) {
    const d = WD().get(id);
    const w = { id, base: d.from || id, level: 1, dmgDealt: 0, kind: d.kind, evo: !!d.evo, slot: R.weapons.length, cdT: 0.4, tickT: 0, gen: 0, ang: 0, e: null,
      color: '', glyph: '', glyph2: '', lx: R.hero.x + 1e4, ly: R.hero.y, seq: 0, ocN: 0 };
    slotLook(w, d);
    R.weapons.push(w);
    slotEff(R, w);
    return w;
  }

  // cache the look every shot of this slot carries (generic weapons have no glyph)
  function slotLook(w, d) { w.color = d.color || ''; w.glyph = d.glyph || ''; w.glyph2 = d.glyph2 || ''; }

  // ---------------------------------------------------------------- pools
  // Constructors declare every field up front; numeric fields are seeded with doubles (0.5) so V8 keeps them unboxed
  // in-object and the hot loops do not allocate HeapNumbers. newEnemy/newShot/dropGem reset every field on reuse.
  function Enemy() {
    this.wcd = new Float64Array(8); this.uid = 0; this.dead = false; this.id = ''; this.name = null; this.tint = null;
    this.x = 0.5; this.y = 0.5; this.hp = 0.5; this.max = 0.5; this.r = 0.5; this.size = 0.5; this.speed = 0.5; this.dmg = 0.5; this.xp = 0.5;
    this.hurtT = 0.5; this.slowT = 0.5; this.slowF = 0.5; this.stunT = 0.5; this.knock = 0.5; this.kx = 0.5; this.ky = 0.5; this.atkT = 0.5;
    this.elite = false; this.boss = false; this.mini = false; this.final = false; this.straight = 0.5; this.sdx = 0.5; this.sdy = 0.5; this.ev = false;
    this.ai = 0; this.aiT = 0.5; this.shootT = 0.5; this.shoots = 0; this.sumT = 0.5; this.dashX = 0.5; this.dashY = 0.5; this.cell = -1; this.spdMul = 0.5;
    this.frozen = 0.5; this.piggy = false; this.life = 0.5; this.zig = 0.5;
    // v4 boss moves (see the header) + geyser launch
    this.kit = null; this.mv = ''; this.mvPh = 0; this.mvT = 0.5; this.mvK = 0.5; this.mvA = 0.5; this.mvN = 0; this.mvLast = -1; this.mvNext = -1;
    this.fxr = null; this.ord = new Int8Array(8); this.ordN = 0; this.ordI = 0; this.shieldT = 0.5; this.air = 0.5; this.vanish = 0.5; this.p2 = false;
    this.decoy = false; this.summ = false; this.lift = 0.5; this.bslot = -1;
    // v6 flags (docs/V6_SPEC.md section 2; set them through HK.run.K.fling / taunt / bubble / cage)
    this.flung = 0.5; this.flingDmg = 0.5; this.flingW = null; this.flingBy = -1; this.flingSt = 0; this.bubbled = 0.5; this.caged = null;
    this.tauntT = 0.5; this.tx = 0.5; this.ty = 0.5; this.tauntAcc = 0.5; this.tauntCd = 0.5; this.thornT = 0.5;
    this.choked = 0.5; this.chokeY = 0.5;
  }
  function Shot() {
    this.hits = []; this.pts = new Float32Array(40); this.kind = ''; this.w = null; this.weapon = null; this.slot = -1; this.gen = 0;
    this.x = 0.5; this.y = 0.5; this.vx = 0.5; this.vy = 0.5; this.r = 0.5; this.t = 0.5; this.life = 0.5; this.dmg = 0.5; this.pierce = 0.5; this.knock = 0.5;
    this.ang = 0.5; this.len = 0.5; this.wid = 0.5; this.z = 0.5; this.sx = 0.5; this.sy = 0.5; this.tx = 0.5; this.ty = 0.5; this.n = 0; this.i = 0;
    this.target = null; this.tu = 0; this.rt = 0.5; this.tickT = 0.5; this.delay = 0.5; this.armed = 0.5; this.hostile = false; this.color = '';
    this.evo = false; this.boss = false; this.id = null; this.fire = false; this.done = false; this.phase = 0; this.rPrev = 0.5; this.maxR = 0.5; this.vang = 0.5;
    this.sup = false; this.glyph = ''; this.glyph2 = ''; this.move = ''; this.elem = '';
  }
  function Pickup() { this.kind = ''; this.x = 0.5; this.y = 0.5; this.v = 0.5; this.t = 0.5; }
  function Gem() { this.x = 0.5; this.y = 0.5; this.v = 0.5; this.size = 1; this.fly = 0.5; this.merged = 0; this.t = 0.5; }
  function newEnemy(R) {
    const E = R._epool.pop() || new Enemy();
    E.id = ''; E.x = 0; E.y = 0; E.hp = 0; E.max = 0; E.r = 0; E.size = 0; E.speed = 0; E.dmg = 0; E.xp = 0;
    E.uid = R._uid++; E.dead = false; E.hurtT = 0; E.slowT = 0; E.slowF = 0; E.stunT = 0; E.knock = 0; E.kx = 0; E.ky = 0; E.atkT = 0;
    E.elite = false; E.boss = false; E.mini = false; E.final = false; E.straight = 0; E.sdx = 0; E.sdy = 0; E.tint = null; E.ev = false;
    E.ai = 0; E.aiT = 0; E.shootT = 0; E.shoots = 0; E.sumT = 0; E.dashX = 0; E.dashY = 0; E.name = null; E.cell = -1; E.spdMul = 1;
    E.frozen = 0; E.piggy = false; E.life = 0; E.zig = 0;
    E.kit = null; E.mv = ''; E.mvPh = 0; E.mvT = 0; E.mvK = 0; E.mvA = 0; E.mvN = 0; E.mvLast = -1; E.mvNext = -1; E.fxr = null; E.ordN = 0; E.ordI = 0;
    E.shieldT = 0; E.air = 0; E.vanish = 0; E.p2 = false; E.decoy = false; E.summ = false; E.lift = 0; E.bslot = -1;
    E.flung = 0; E.flingDmg = 0; E.flingW = null; E.flingBy = -1; E.flingSt = 0; E.bubbled = 0; E.caged = null;
    E.tauntT = 0; E.tx = 0; E.ty = 0; E.tauntAcc = 0; E.tauntCd = 0; E.thornT = 0; E.choked = 0; E.chokeY = 0;
    E.wcd.fill(-1);
    return E;
  }
  function newShot(R, kind, w) {
    const S = R._spool.pop() || new Shot();
    S.kind = kind; S.w = w || null; S.weapon = w ? w.id : null; S.slot = w ? w.slot : -1; S.gen = w ? w.gen : 0;
    S.x = R.hero.x; S.y = R.hero.y; S.vx = 0; S.vy = 0; S.r = 8; S.t = 0; S.life = 1; S.dmg = 0; S.pierce = 1; S.knock = 0;
    S.ang = 0; S.len = 0; S.wid = 0; S.z = 0; S.sx = 0; S.sy = 0; S.tx = 0; S.ty = 0; S.n = 0; S.i = 0; S.target = null; S.tu = 0;
    S.rt = 0; S.tickT = 0; S.delay = 0; S.armed = 0; S.hostile = false; S.color = w ? w.color : ''; S.glyph = w ? w.glyph : ''; S.glyph2 = w ? w.glyph2 : '';
    S.evo = w ? w.evo : false; S.boss = false; S.id = null; S.fire = false; S.done = false; S.phase = 0; S.rPrev = 0; S.maxR = 0; S.vang = 0;
    S.sup = false; S.move = ''; S.elem = ''; S.hits.length = 0;
    if (R.shots.length >= MAXS) { S.life = 0; S.w = null; }
    R.shots.push(S);
    return S;
  }

  // ---------------------------------------------------------------- grid
  function gridBuild(R) {
    const head = R._head, next = R._next, en = R.enemies, H = R.hero;
    head.fill(-1);
    R._ox = Math.floor(H.x / CELL) - (GN >> 1); R._oy = Math.floor(H.y / CELL) - (GN >> 1);
    R._bigs.length = 0;
    for (let i = 0; i < en.length; i++) {
      const E = en[i];
      if (E.dead) continue;
      if (E.r > MAXR) { R._bigs.push(i); E.cell = -1; continue; }
      const cx = Math.floor(E.x / CELL) - R._ox, cy = Math.floor(E.y / CELL) - R._oy;
      if (cx < 0 || cy < 0 || cx >= GN || cy >= GN) { E.cell = -1; continue; }
      const c = cy * GN + cx;
      E.cell = c; next[i] = head[c]; head[c] = i;
    }
  }
  // indices of live enemies overlapping circle (x,y,rad) -> out[0..n)
  function query(R, x, y, rad, out) {
    const head = R._head, next = R._next, en = R.enemies;
    let n = 0;
    const ext = rad + MAXR;
    let x0 = Math.floor((x - ext) / CELL) - R._ox, x1 = Math.floor((x + ext) / CELL) - R._ox;
    let y0 = Math.floor((y - ext) / CELL) - R._oy, y1 = Math.floor((y + ext) / CELL) - R._oy;
    if (x0 < 0) x0 = 0; if (y0 < 0) y0 = 0; if (x1 >= GN) x1 = GN - 1; if (y1 >= GN) y1 = GN - 1;
    for (let cy = y0; cy <= y1; cy++) {
      for (let cx = x0; cx <= x1; cx++) {
        let j = head[cy * GN + cx];
        while (j >= 0) {
          const E = en[j];
          if (!E.dead) {
            const dx = E.x - x, dy = E.y - y, rr = rad + E.r;
            if (dx * dx + dy * dy < rr * rr && n < out.length) out[n++] = j;
          }
          j = next[j];
        }
      }
    }
    const bg = R._bigs;
    for (let k = 0; k < bg.length; k++) {
      const E = en[bg[k]];
      if (E.dead) continue;
      const dx = E.x - x, dy = E.y - y, rr = rad + E.r;
      if (dx * dx + dy * dy < rr * rr && n < out.length) out[n++] = bg[k];
    }
    return n;
  }
  function nearest(R, x, y, maxR, skipUid) {
    let best = null, bd = Infinity;
    for (let rad = Math.min(160, maxR); ; rad = Math.min(maxR, rad * 2)) {
      const n = query(R, x, y, rad, R._q);
      for (let k = 0; k < n; k++) {
        const E = R.enemies[R._q[k]];
        if (E.uid === skipUid) continue;
        const dx = E.x - x, dy = E.y - y, d = dx * dx + dy * dy;
        if (d < bd) { bd = d; best = E; }
      }
      if (best || rad >= maxR) return best;
    }
  }
  // k nearest enemies to (x,y) within maxR -> R._q2[0..n)
  function nearestK(R, x, y, maxR, k) {
    const n = query(R, x, y, maxR, R._q), qd = R._qd, q = R._q, out = R._q2;
    for (let i = 0; i < n; i++) { const E = R.enemies[q[i]], dx = E.x - x, dy = E.y - y; qd[i] = dx * dx + dy * dy; }
    const m = Math.min(k, n);
    for (let i = 0; i < m; i++) {
      let bi = i;
      for (let j = i + 1; j < n; j++) if (qd[j] < qd[bi]) bi = j;
      const td = qd[i]; qd[i] = qd[bi]; qd[bi] = td;
      const tq = q[i]; q[i] = q[bi]; q[bi] = tq;
      out[i] = q[i];
    }
    return m;
  }
  function randomNear(R, x, y, rad) {
    const n = query(R, x, y, rad, R._q);
    return n ? R.enemies[R._q[(rnd(R) * n) | 0]] : null;
  }

  // ---------------------------------------------------------------- events
  // imp: rare, important events (UI banners, results) get headroom past the cap that hit/kill floods fill up
  function ev(R, o, imp) { if (R.recordEvents && (R.events.length < 400 || (imp && R.events.length < 1200))) R.events.push(o); }

  // ---------------------------------------------------------------- damage
  const KNOCK = 90;
  function hitEnemy(R, E, base, w, nx, ny, knock, critBonus) {
    if (E.dead) return 0;
    const own = w !== null && w.slot < PERK_SLOT; // a real weapon slot (not a super or an effect passive)
    if (own) { if (R.rageT > 0) base *= RAGE_DMG; base *= R.perkMul; }
    if (E.shieldT > 0) base *= 0.2; // boss 'shield' move
    let d = base * (0.9 + 0.2 * rnd(R)), crit = false;
    if (rnd(R) < R.crit + (critBonus || 0)) { d *= 2; crit = true; }
    d = Math.max(1, Math.round(d));
    E.hp -= d; E.hurtT = 0.15;
    if (w) w.dmgDealt += d; // R.stats.dmgByWeapon is synced from the slots once per step (syncDmg): no per-hit boxing
    if (own) {
      const pk = R.perks;
      if (pk.leechPct > 0) pk.leech += d * pk.leechPct;
      if (crit && pk.pennyPct > 0 && R._pennyN < 12) pennyBoom(R, E, d * pk.pennyPct);
    }
    if (knock && !E.boss) {
      const kk = knock * KNOCK * (E.elite ? 0.3 : 1);
      E.kx += nx * kk; E.ky += ny * kk; E.knock = 0.18;
    }
    if (R.recordEvents && R.events.length < 300) R.events.push({ type: 'hit', x: E.x, y: E.y - E.r, dmg: d, crit, weapon: w ? w.id : null });
    if (E.hp <= 0) { if (w && w.slot === SUP_SLOT) R.stats.superKills++; killEnemy(R, E, true); }
    return d;
  }
  // Lucky Penny: a crit explodes around its foe (its own query buffer, at most 12 per step, the blast itself never crits)
  function pennyBoom(R, E, dmg) {
    R._pennyN++;
    const r = R.perks.pennyR, n = query(R, E.x, E.y, r, R._qc), en = R.enemies;
    for (let k = 0; k < n; k++) { const O = en[R._qc[k]]; if (O !== E) hitFrom(R, O, dmg, R._perkW, E.x, E.y, 0.5, -1); }
    ev(R, { type: 'boom', x: E.x, y: E.y, r, weapon: 'lucky_penny' });
  }
  // R.stats.dmgByWeapon[base id] = the slot's damage so far (slots never go away mid-run; supers use the _supW slot)
  function syncDmg(R) {
    const m = R.stats.dmgByWeapon, ws = R.weapons;
    for (let i = 0; i < ws.length; i++) { const w = ws[i]; if (w.dmgDealt > 0 && m[w.base] !== w.dmgDealt) m[w.base] = w.dmgDealt; }
    const S = R._supW; if (S.dmgDealt > 0 && m.super !== S.dmgDealt) m.super = S.dmgDealt;
    const P = R._perkW; if (P.dmgDealt > 0 && m.passive !== P.dmgDealt) m.passive = P.dmgDealt;
  }
  function hitFrom(R, E, base, w, fx, fy, knock, critBonus) {
    let dx = E.x - fx, dy = E.y - fy; const l = Math.sqrt(dx * dx + dy * dy) || 1;
    return hitEnemy(R, E, base, w, dx / l, dy / l, knock, critBonus);
  }
  function slowEnemy(E, pct, t) {
    if (E.boss) pct *= 0.5;
    if (pct > E.slowF || E.slowT <= 0) E.slowF = Math.max(pct, E.slowT > 0 ? E.slowF : 0);
    E.slowT = Math.max(E.slowT, t);
  }
  function stunEnemy(E, t) { if (!E.boss) E.stunT = Math.max(E.stunT, t * (E.elite ? 0.5 : 1)); }
  // v6 enemy flags (see the Enemy constructor). Bosses: never flung, bubbled or caged; a taunt holds one for at most 1 s.
  // taunt: walk to (x,y) instead of the hero for t s.
  function taunt(E, x, y, t) { if (t > E.tauntT) E.tauntT = t; E.tx = x; E.ty = y; }
  // fling: knocked flying at (vx,vy) px/s for t s; it keeps its momentum (slow drag) and every other foe it crashes into takes
  // dmg once (credited to slot w). Elites fly half as far. Returns false for bosses.
  function fling(R, E, vx, vy, t, dmg, w) {
    if (E.dead || E.boss) return false;
    const k = E.elite ? 0.5 : 1;
    E.kx = vx * k; E.ky = vy * k; E.knock = Math.max(E.knock, t); E.flung = Math.max(E.flung, t * k);
    E.flingDmg = dmg || 0; E.flingW = w || null; E.flingSt = ++R._stamp;
    return true;
  }
  // bubble: floats in a bubble for t s (drifts up, cannot walk, shoot or hurt)
  function bubble(E, t) { if (E.dead || E.boss) return false; if (t > E.bubbled) E.bubbled = t; E.kx = E.ky = 0; return true; }
  // cage: kept inside the box of cage shot S (S.x, S.y, half-size S.r) while S lives (kind 'cage')
  function cage(E, S) { if (E.dead || E.boss) return false; E.caged = S; return true; }
  function splash(R, x, y, rad, dmg, w, knock, extra) {
    const n = query(R, x, y, rad, R._q2);
    for (let k = 0; k < n; k++) {
      const E = R.enemies[R._q2[k]];
      hitFrom(R, E, dmg, w, x, y, knock, 0);
      if (extra) { if (extra.stun) stunEnemy(E, extra.stun); if (extra.slow) slowEnemy(E, extra.slow, 1.5); }
    }
    return n;
  }

  function killEnemy(R, E, drops) {
    if (E.dead) return;
    E.dead = true;
    if (E.fxr) { E.fxr.life = E.fxr.t; E.fxr = null; } // a dead boss's telegraph goes away
    if (E.bslot >= 0 && R.stats.bossFights[E.bslot]) R.stats.bossFights[E.bslot].killT = Math.round(R.t * 10) / 10;
    if (!drops || R.over) return; // the run already ended this frame (e.g. thorns kill after the hero fell): no score after the result
    const H = R.hero;
    H.kills++; R.stats.kills++;
    ev(R, { type: 'kill', x: E.x, y: E.y, id: E.id, elite: E.elite, boss: E.boss }, E.boss || E.piggy);
    comboKill(R);
    addCharge(R, E.boss ? (E.final ? 0.5 : 0.35) : E.piggy ? 0.2 : E.elite ? 0.05 : killCharge(R.t / 60));
    dropGem(R, E.x, E.y, E.xp);
    const luck = 1 + R.st.luck, pk = R.perks;
    if (pk.piggyGold > 0 && ++pk.piggyKills >= 100) { // Piggy Bank: interest every 100 kills
      pk.piggyKills = 0; pk.piggyAcc += pk.piggyGold;
      const g = Math.floor(pk.piggyAcc);
      if (g > 0) { pk.piggyAcc -= g; H.gold += g; ev(R, { type: 'perk', id: 'piggy_bank', x: H.x, y: H.y, gold: g }, 1); }
    }
    if (E.piggy) { piggyLoot(R, E); return; }
    if (E.boss) {
      if (E.mini) R.stats.minibossKills++;
      addPickup(R, 'chest', E.x, E.y);
      for (let i = 0; i < BOSS_COINS; i++) addPickup(R, 'coin', E.x + (rnd(R) - 0.5) * 80, E.y + (rnd(R) - 0.5) * 80, BOSS_COIN);
      dropGem(R, E.x + 30, E.y, E.xp); dropGem(R, E.x - 30, E.y, E.xp);
      if (R.boss === E) R.boss = null;
      if (E.final) R._finalDead = true;
      R.stats.bossKills.push({ id: E.id, t: Math.round(R.t), final: E.final });
      return;
    }
    if (E.elite) {
      const r = rnd(R);
      const cp = 0.03 * luck * pk.bountyChest;
      if (r < cp) addPickup(R, 'chest', E.x, E.y);
      else if (r < cp + ELITE_COIN_P) addPickup(R, 'coin', E.x, E.y, ELITE_COIN + pk.bountyGold);
      else if (r < cp + ELITE_COIN_P + 0.15) addPickup(R, H.hp < H.max * 0.6 ? 'heal' : 'magnet', E.x, E.y);
      return;
    }
    const r = rnd(R);
    const healP = (0.002 + 0.012 * (1 - H.hp / H.max)) * pk.snackDrop;
    if (r < healP * luck) addPickup(R, 'heal', E.x, E.y);
    else if (r < healP * luck + 0.0022 * luck) addPickup(R, 'magnet', E.x, E.y);
    else if (r < healP * luck + 0.0036 * luck) addPickup(R, 'bomb', E.x, E.y);
    else if (r < healP * luck + 0.0036 * luck + COIN_P * luck) addPickup(R, 'coin', E.x, E.y, 1);
  }
  function dropGem(R, x, y, v) {
    if (!(v > 0)) v = 1;
    const G = R._gpool.pop() || new Gem();
    G.x = x; G.y = y; G.v = v; G.size = v >= 16 ? 3 : v >= 3 ? 2 : 1; G.fly = 0; G.merged = 0; G.t = 0;
    R.gems.push(G);
    return G;
  }
  function addPickup(R, kind, x, y, v, force) {
    if (kind !== 'chest' && !force && R.pickups.length >= 60) return;
    const P = new Pickup(); P.kind = kind; P.x = x; P.y = y; P.v = v || 0; P.t = 0;
    R.pickups.push(P);
  }

  function hurtHero(R, dmg, src) {
    const H = R.hero;
    if (H.inv.t > 0 || H.shieldT > 0 || R.over) return 0;
    const pk = R.perks;
    if (pk.block > 0 && rnd(R) < pk.block) { // Thick Skull: the whole hit bounces off (with the usual i-frames)
      H.inv.t = INV_T;
      ev(R, { type: 'perk', id: 'thick_skull', x: H.x, y: H.y }, 1);
      return 0;
    }
    const d = Math.max(1, Math.round((R.rageT > 0 ? dmg * RAGE_TAKEN : dmg) - R.st.armor));
    H.hp -= d; H.inv.t = INV_T; H.hurtT = 0.25;
    R.stats.dmgTaken += d; R.stats.lastHit = src || 'contact';
    if (R.t - R._hitAt > R.stats.noHitBest) R.stats.noHitBest = R.t - R._hitAt;
    R._hitAt = R.t;
    addCharge(R, d / H.max * CHARGE_HURT);
    ev(R, { type: 'herohit', dmg: d, x: H.x, y: H.y, src: src || 'contact' }, 1);
    if (H.hp <= 0) {
      if (H.revives > 0) {
        H.revives--; H.hp = Math.round(H.max * (pk.phoenixR > 0 ? pk.phoenixHp : 0.5)); H.inv.t = 2.5;
        ev(R, { type: 'revive', x: H.x, y: H.y }, 1);
        if (pk.phoenixR > 0) phoenixBlast(R);
        // shove everything back
        const en = R.enemies;
        for (let i = 0; i < en.length; i++) {
          const E = en[i]; if (E.dead) continue;
          const dx = E.x - H.x, dy = E.y - H.y, d2 = dx * dx + dy * dy;
          if (d2 < 260 * 260 && !E.boss) { const l = Math.sqrt(d2) || 1; E.kx += dx / l * 600; E.ky += dy / l * 600; E.stunT = 1; }
        }
      } else {
        H.hp = 0;
        endRun(R, false);
      }
    } else if (pk.swShield > 0 && pk.swLeft <= 0 && H.hp < H.max * 0.3) { // Second Wind
      H.shieldT = Math.max(H.shieldT, pk.swShield); pk.swLeft = pk.swCd;
      ev(R, { type: 'perk', id: 'second_wind', x: H.x, y: H.y, t: pk.swShield }, 1);
    }
    return d;
  }
  function healHero(R, amt) {
    const H = R.hero, before = H.hp;
    H.hp = Math.min(H.max, H.hp + amt);
    R.stats.healed += H.hp - before;
  }

  // ---------------------------------------------------------------- spawning
  function viewEdgePoint(R, out) {
    // a point just outside the view rectangle; half the time on the side the hero is heading
    const H = R.hero, hw = R.view.w / 2 + 50, hh = R.view.h / 2 + 50;
    let ang;
    if (H.moving && rnd(R) < 0.45) ang = Math.atan2(H.dirY, H.dirX) + (rnd(R) - 0.5) * 1.6;
    else ang = rnd(R) * TAU;
    const c = Math.cos(ang), s = Math.sin(ang);
    const k = Math.min(hw / Math.abs(c || 1e-6), hh / Math.abs(s || 1e-6));
    out.x = H.x + c * k; out.y = H.y + s * k;
    return out;
  }
  const _pt = { x: 0, y: 0 };
  function makeEnemy(R, id, x, y, m) {
    const E = newEnemy(R), S = R.S, rp = stageRamp(m), hs = hpScale(m) * (1 + (S.hp - 1) * rp), ds = dmgScale(m) * (1 + (S.dmg - 1) * rp), sp = (1 + SPEED_GROW * m) * S.speed;
    E.id = id; E.x = x; E.y = y;
    const f = FODDER[id];
    if (f) { E.hp = f.hp * hs; E.speed = f.speed * sp; E.dmg = f.dmg * ds; E.xp = f.xp; E.size = f.size; E.shoots = f.shoots ? 1 : 0; }
    else { // a common parody character; ranged/siege ones throw things
      const c = (HK.cards && HK.cards.byId(id)) || { hp: 400, speed: 45 };
      E.hp = (34 + c.hp * 0.02) * hs; E.speed = (34 + (c.speed || 45) * 0.3) * sp; E.dmg = 5 * ds; E.xp = 2; E.size = 44;
      E.shoots = c.role === 'ranged' || c.role === 'siege' ? 1 : 0;
      if (E.shoots) E.speed *= 0.9;
    }
    E.shootT = 1 + rnd(R) * SHOOT_CD;
    E.max = E.hp; E.r = E.size / 3;
    R.enemies.push(E);
    return E;
  }
  function spawnOne(R, m) {
    const W = WAVES[m];
    let tot = 0;
    for (let i = 0; i < W.mix.length; i++) tot += W.mix[i][1];
    let r = rnd(R) * tot, key = W.mix[0][0];
    for (let i = 0; i < W.mix.length; i++) { r -= W.mix[i][1]; if (r <= 0) { key = W.mix[i][0]; break; } }
    viewEdgePoint(R, _pt);
    const P = R.pool;
    if (key === 'common') {
      const c = P.common.length ? P.common[(rnd(R) * P.common.length) | 0].id : 'skelly';
      return makeEnemy(R, c, _pt.x, _pt.y, R.t / 60);
    }
    if (key === 'rare') {
      if (!P.rare.length) key = 'bot';
      else {
        return makeElite(R, P.rare[(rnd(R) * P.rare.length) | 0], _pt.x, _pt.y);
      }
    }
    return makeEnemy(R, key, _pt.x, _pt.y, R.t / 60);
  }
  function makeElite(R, c, x, y) {
    const E = makeEnemy(R, c.id, x, y, R.t / 60);
    E.elite = true; E.hp = E.max = (190 + c.hp * 0.06) * hpScale(R.t / 60) * (1 + (R.S.hp - 1) * stageRamp(R.t / 60)); E.speed *= 0.85; E.dmg *= 2;
    E.size = 62; E.r = E.size / 3; E.xp = 20; E.tint = '#ffd23f';
    return E;
  }
  // ---------------------------------------------------------------- landmarks
  function claimPoi(R, P) {
    const H = R.hero;
    P.uses++;
    if (!P.done) { P.done = true; P.doneT = Math.round(R.t * 10) / 10; R.stats.pois.push(P.id); }
    switch (P.kind) {
      case 'cache':
        addPickup(R, 'chest', P.x, P.y - 10);
        for (let i = 0; i < 6; i++) addPickup(R, 'coin', P.x + Math.cos(i) * 40, P.y + Math.sin(i) * 40, 2, true);
        break;
      case 'fountain':
        healHero(R, H.max * 0.5); H.shieldT = Math.max(H.shieldT, 2); P.cdT = POI_FOUNTAIN_CD;
        break;
      case 'vault':
        for (let i = 0; i < POI_VAULT_COINS; i++) { const a = i / POI_VAULT_COINS * TAU; addPickup(R, 'coin', P.x + Math.cos(a) * 46, P.y + Math.sin(a) * 46, POI_VAULT_COIN, true); }
        for (let i = 0; i < R.gems.length; i++) R.gems[i].fly = 1;
        break;
      case 'relic':
        R.base.might += 0.12; R.base.maxhp += 15; recompute(R);
        break;
    }
    ev(R, { type: 'poiclaim', id: P.id, kind: P.kind, name: P.name, x: P.x, y: P.y, again: P.uses > 1 }, 1);
  }
  function updatePois(R, dt) {
    const H = R.hero, L = R.pois;
    for (let i = 0; i < L.length; i++) {
      const P = L[i];
      if (P.cdT > 0) { P.cdT -= dt; if (P.cdT <= 0) { P.cdT = 0; ev(R, { type: 'poiready', id: P.id, name: P.name, x: P.x, y: P.y }, 1); } }
      const dx = H.x - P.x, dy = H.y - P.y, d2 = dx * dx + dy * dy;
      if (!P.guarded && d2 < POI_GUARD_R * POI_GUARD_R) {
        P.guarded = true;
        const pool = R.pool.rare;
        if (pool.length) for (let k = 0; k < POI_GUARDS; k++) { const a = k / POI_GUARDS * TAU + 0.4; makeElite(R, pool[(rnd(R) * pool.length) | 0], P.x + Math.cos(a) * 110, P.y + Math.sin(a) * 110); }
        ev(R, { type: 'poiguard', id: P.id, name: P.name, x: P.x, y: P.y }, 1);
      }
      const open = P.kind === 'fountain' ? P.cdT <= 0 : !P.done;
      if (open && d2 < P.r * P.r) { P.claim += dt * R.perks.mapClaim / POI_CLAIM; if (P.claim >= 1) { P.claim = 0; claimPoi(R, P); } }
      else if (P.claim > 0) P.claim = Math.max(0, P.claim - dt / POI_CLAIM);
    }
  }
  function eventEnemy(R, id, x, y, m) {
    const E = newEnemy(R), S = R.S, rp = stageRamp(m), hs = hpScale(m) * (1 + (S.hp - 1) * rp), ds = dmgScale(m) * (1 + (S.dmg - 1) * rp);
    E.id = id; E.x = x; E.y = y; E.ev = true;
    E.hp = E.max = 8 * hs; E.speed = 62 * S.speed; E.dmg = 4 * ds; E.xp = 1;
    if (FODDER[id]) { E.hp = E.max = FODDER[id].hp * hs; E.dmg = FODDER[id].dmg * ds; E.xp = FODDER[id].xp; }
    E.size = FODDER[id] ? FODDER[id].size : 32; E.r = E.size / 3;
    R.enemies.push(E);
    return E;
  }
  function runEvent(R, X) {
    const H = R.hero, m = R.t / 60, room = MAXE - R.enemies.length, n = Math.min(X.n, room);
    if (n <= 0) return;
    R.eventText = X.text;
    ev(R, { type: 'swarm', text: X.text, kind: X.kind, id: X.id }, 1);
    if (X.kind === 'ring') {
      const rad = 330;
      for (let i = 0; i < n; i++) {
        const a = i / n * TAU;
        const E = eventEnemy(R, X.id, H.x + Math.cos(a) * rad, H.y + Math.sin(a) * rad, m);
        E.speed *= 0.85;
      }
    } else if (X.kind === 'stampede') {
      const a = rnd(R) * TAU, c = Math.cos(a), s = Math.sin(a), px = -s, py = c;
      const span = Math.max(R.view.w, R.view.h) * 0.9;
      for (let i = 0; i < n; i++) {
        const lat = (i / (n - 1 || 1) - 0.5) * span, back = 520 + rnd(R) * 160;
        const E = eventEnemy(R, X.id, H.x - c * back + px * lat, H.y - s * back + py * lat, m);
        E.straight = 9; E.sdx = c; E.sdy = s; E.speed = 175 * R.S.speed;
      }
    } else { // swarm: dense blob from one side
      const a = rnd(R) * TAU, cx = H.x + Math.cos(a) * 480, cy = H.y + Math.sin(a) * 480;
      for (let i = 0; i < n; i++) {
        const rr = Math.sqrt(rnd(R)) * 90, aa = rnd(R) * TAU;
        const E = eventEnemy(R, X.id, cx + Math.cos(aa) * rr, cy + Math.sin(aa) * rr, m);
        E.speed *= 1.25;
      }
    }
  }
  function spawnBoss(R, B) {
    const P = R.pool, c = B.kind === 'final' ? P.boss : P.mini[R._bossIdx] || P.mini[0];
    viewEdgePoint(R, _pt);
    const E = newEnemy(R);
    E.id = c ? c.id : 'bot'; E.name = c ? c.name : 'Mega Bot';
    E.x = _pt.x; E.y = _pt.y; E.boss = true; E.mini = B.kind === 'mini'; E.final = B.kind === 'final';
    const rp = stageRamp(R.t / 60); E.hp = E.max = B.hp * (1 + (R.S.hp - 1) * rp); E.dmg = B.dmg * (1 + (R.S.dmg - 1) * rp); E.speed = B.speed * R.S.speed; E.size = B.size; E.r = E.size / 3; E.xp = B.xp;
    E.ai = 0; E.aiT = 3; E.shootT = 3; E.sumT = 10; E.tint = E.final ? '#ff3b3b' : '#ff9f1c';
    initBoss(R, E);
    E.bslot = R.stats.bossFights.length;
    R.stats.bossFights.push({ id: E.id, slot: R._bossIdx, spawnT: Math.round(R.t * 10) / 10, killT: -1 });
    R.enemies.push(E);
    R.boss = E;
    if (E.final) R._finalSpawned = true;
    ev(R, { type: 'bossspawn', name: E.name, id: E.id, final: E.final }, 1);
  }
  function director(R, dt) {
    const t = R.t, m = Math.min(9, Math.floor(t / 60));
    R.wave = m;
    // bosses (+ 5 s warning)
    const B = BOSSES[R._bossIdx];
    if (B) {
      if (R._warned <= R._bossIdx && t >= B.t - 5) {
        R._warned = R._bossIdx + 1;
        const P = R.pool, c = B.kind === 'final' ? P.boss : P.mini[R._bossIdx];
        ev(R, { type: 'bosswarn', name: c ? c.name : 'Mega Bot', final: B.kind === 'final' }, 1);
      }
      if (t >= B.t) { spawnBoss(R, B); R._bossIdx++; }
    }
    const X = EVENTS[R._evIdx];
    if (X && t >= X.t) { R._evIdx++; runEvent(R, X); if (rnd(R) < PIGGY_SWARM) spawnPiggy(R); }
    if (R._pigIdx < PIGGY_T.length && t >= PIGGY_T[R._pigIdx]) { R._pigIdx++; spawnPiggy(R); }
    // past 10:00 with the boss alive: no more spawns
    if (t >= RUN_LEN) return;
    const W = WAVES[m], W2 = WAVES[Math.min(9, m + 1)], f = t / 60 - m;
    const rate = (W.rate + (W2.rate - W.rate) * f) * R.S.rate;
    const cap = W.cap + (W2.cap - W.cap) * f;
    R._spawnAcc += rate * dt;
    let live = R.enemies.length;
    while (R._spawnAcc >= 1) {
      R._spawnAcc -= 1;
      if (live < cap && live < MAXE) { spawnOne(R, m); live++; }
    }
  }

  // ---------------------------------------------------------------- enemies
  function updateEnemies(R, dt) {
    const H = R.hero, en = R.enemies, head = R._head, next = R._next, pk = R.perks;
    const hw = R.view.w / 2 + 320, hh = R.view.h / 2 + 320;
    const kd = Math.exp(-9 * dt), kdf = Math.exp(-1.2 * dt);
    const chR = pk.chillR, chF = pk.chillF, thorns = pk.thorns;
    let cMax = 0, cSum = 0, cSrc = 'contact';
    for (let i = 0; i < en.length; i++) {
      const E = en[i];
      if (E.dead) continue;
      if (E.hurtT > 0) E.hurtT -= dt;
      if (E.atkT > 0) E.atkT -= dt;
      if (E.knock > 0) E.knock -= dt;
      if (E.slowT > 0) { E.slowT -= dt; if (E.slowT <= 0) E.slowF = 0; }
      if (E.frozen > 0) E.frozen -= dt;
      if (E.lift > 0) E.lift -= dt;
      if (E.thornT > 0) E.thornT -= dt;
      if (E.decoy) { E.life -= dt; if (E.life <= 0) { killEnemy(R, E, false); continue; } }
      // v6 flags: bosses shrug off bubbles and cages, and a taunt holds a boss for at most 1 s (then 3 s immune)
      if (E.boss) {
        E.bubbled = 0; E.caged = null; E.flung = 0;
        if (E.tauntCd > 0) { E.tauntCd -= dt; E.tauntT = 0; }
        else if (E.tauntT > 0) { E.tauntAcc += dt; if (E.tauntAcc >= 1) { E.tauntT = 0; E.tauntAcc = 0; E.tauntCd = 3; } }
      }
      if (E.tauntT > 0) E.tauntT -= dt;
      const ch = E.choked > 0; // held by the choke super: frozen in the air, cannot walk, shoot or hurt
      if (ch) {
        E.choked -= dt; E.bubbled = 0; E.flung = 0; E.kx = E.ky = 0;
        if (E.chokeY < CHOKE_Y) E.chokeY = Math.min(CHOKE_Y, E.chokeY + 40 * dt);
        if (E.choked <= 0) { E.choked = 0; E.stunT = Math.max(E.stunT, CHOKE_STUN); } // dropped, dazed
      } else if (E.chokeY > 0) E.chokeY = Math.max(0, E.chokeY - 80 * dt);
      const bub = E.bubbled > 0;
      if (bub) E.bubbled -= dt;
      let dx = H.x - E.x, dy = H.y - E.y;
      const d2 = dx * dx + dy * dy, d = Math.sqrt(d2) || 1;
      let vx = 0, vy = 0;
      if (ch) { /* held */ } else if (E.boss) {
        if (E.tauntT > 0 && E.mvPh === 0) { const tx = E.tx - E.x, ty = E.ty - E.y, td = Math.sqrt(tx * tx + ty * ty) || 1; bossAI(R, E, dt, tx / td, ty / td, d); }
        else bossAI(R, E, dt, dx / d, dy / d, d);
      } else if (E.shoots && E.stunT <= 0 && !bub) {
        E.shootT -= dt;
        if (E.shootT <= 0) {
          E.shootT = SHOOT_CD * (0.8 + 0.4 * rnd(R));
          if (d < SHOOT_RANGE && R.shots.length < MAXS - 50) {
            const S = newShot(R, 'eshot', null);
            S.hostile = true; S.x = E.x; S.y = E.y; S.vx = dx / d * ESHOT_SPEED; S.vy = dy / d * ESHOT_SPEED; S.r = 6; S.life = 3.5;
            S.dmg = E.dmg * 0.6; S.color = "#ff7b54"; S.ang = Math.atan2(dy, dx); S.id = E.id;
          }
        }
      }
      const fl = E.flung > 0;
      if (fl) E.flung -= dt;
      if (ch) { /* held: no walking (stun timers wait) */ } else if (bub) { // floating in a bubble: drifts slowly upward, wobbling; cannot walk, shoot or hurt
        vx = Math.sin(R.t * 2.1 + E.uid) * 14; vy = -22;
        if (E.stunT > 0) E.stunT -= dt;
      } else if (fl) { // knocked flying: keeps its momentum (slow drag), spins, bowls over the foes it crashes into
        if (E.stunT > 0) E.stunT -= dt;
      } else if (E.stunT > 0) E.stunT -= dt;
      else if (E.straight > 0) {
        E.straight -= dt;
        vx = E.sdx * E.speed; vy = E.sdy * E.speed;
        if (E.straight <= 0) { killEnemy(R, E, false); continue; }
      } else if (E.boss) {
        vx = E.dashX; vy = E.dashY; // bossAI sets the velocity (walk, rooted or dash)
      } else if (E.piggy) { // flee from the hero with a zig-zag; slows to a trot once it feels safe
        E.life -= dt;
        if (E.life <= 0) { piggyEscape(R, E); continue; }
        E.zig += dt * 3.4;
        const z = Math.sin(E.zig) * 0.8, s = Math.max(90, H.speed * 0.8) * (1 - E.slowF) * (d > 460 ? 0.3 : d > 300 ? 0.65 : 1);
        const ux = -dx / d, uy = -dy / d;
        vx = (ux - uy * z) * s; vy = (uy + ux * z) * s;
      } else {
        let sl = E.slowF;
        if (chF > 0 && d < chR + E.r && chF > sl) sl = chF; // Air Conditioner
        const s = E.speed * (1 - sl);
        if (E.tauntT > 0) { // taunted: walks to tx,ty instead of the hero
          const tx = E.tx - E.x, ty = E.ty - E.y, td = Math.sqrt(tx * tx + ty * ty);
          if (td > 6) { vx = tx / td * s; vy = ty / td * s; }
        } else { vx = dx / d * s; vy = dy / d * s; }
      }
      E.x += (vx + E.kx) * dt; E.y += (vy + E.ky) * dt;
      if (fl) {
        E.kx *= kdf; E.ky *= kdf;
        if (E.flingDmg > 0) flingHits(R, E);
        if (E.dead) continue;
      } else { E.kx *= kd; E.ky *= kd; }
      if (E.caged) { // boxed in by a cage shot (x, y, half-size r): bounce off its walls
        const C = E.caged;
        if (C.kind !== 'cage' || !C.w || C.t >= C.life) E.caged = null;
        else {
          const m = Math.max(4, C.r - E.r * 0.6);
          if (E.x < C.x - m) { E.x = C.x - m; if (E.kx < 0) E.kx = -E.kx; } else if (E.x > C.x + m) { E.x = C.x + m; if (E.kx > 0) E.kx = -E.kx; }
          if (E.y < C.y - m) { E.y = C.y - m; if (E.ky < 0) E.ky = -E.ky; } else if (E.y > C.y + m) { E.y = C.y + m; if (E.ky > 0) E.ky = -E.ky; }
        }
      }
      // light separation via the grid (own + neighbour cells, capped)
      if (E.cell >= 0 && !E.boss) {
        const cx0 = E.cell % GN, cy0 = (E.cell / GN) | 0;
        let checked = 0;
        for (let oy = -1; oy <= 1 && checked < 14; oy++) {
          const cy = cy0 + oy; if (cy < 0 || cy >= GN) continue;
          for (let ox = -1; ox <= 1 && checked < 14; ox++) {
            const cx = cx0 + ox; if (cx < 0 || cx >= GN) continue;
            let j = head[cy * GN + cx];
            while (j >= 0 && checked < 14) {
              if (j !== i) {
                const O = en[j];
                const sx = E.x - O.x, sy = E.y - O.y, rr = (E.r + O.r) * 0.85, s2 = sx * sx + sy * sy;
                if (s2 < rr * rr) {
                  checked++;
                  if (s2 > 0.01) { const sd = Math.sqrt(s2), push = (rr - sd) * 0.35; E.x += sx / sd * push; E.y += sy / sd * push; }
                  else { E.x += (rnd(R) - 0.5) * 2; E.y += (rnd(R) - 0.5) * 2; }
                }
              }
              j = next[j];
            }
          }
        }
      }
      // touching the hero
      const cx = H.x - E.x, cy = H.y - E.y, cr = E.r + HERO_R - 2;
      if (cx * cx + cy * cy < cr * cr) {
        if (thorns > 0 && E.thornT <= 0 && !E.piggy) { // Cactus Onesie
          E.thornT = pk.thornsCd;
          hitFrom(R, E, thorns * R.perkDmgK, R._perkW, H.x, H.y, 0.6, 0);
          if (E.dead) continue;
        }
        if (E.atkT <= 0 && E.frozen <= 0 && !E.piggy && E.air <= 0 && E.vanish <= 0 && !bub && !fl && !ch) {
          const chg = E.boss && E.mv === 'charge' && E.mvPh === 2;
          const ed = E.boss ? E.dmg * (E.spdMul > 1 ? E.spdMul : 1) * (chg ? BOSS_MOVES.charge.dmg : 1) : E.dmg; // charges hit harder
          if (ed > cMax) { cMax = ed; cSrc = chg ? BOSS_MOVES.charge.src : E.boss ? 'boss' : E.summ ? BOSS_MOVES.summon.src : E.decoy ? BOSS_MOVES.clone.src : 'contact'; }
          cSum += ed;
          if (H.inv.t <= 0) E.atkT = 0.5;
        }
        if (E.boss) { // bosses shove the hero a little
          const l = Math.sqrt(cx * cx + cy * cy) || 1; H.x += cx / l * 60 * dt; H.y += cy / l * 60 * dt;
        }
      } else if (!E.boss && !E.piggy && (Math.abs(dx) > hw || Math.abs(dy) > hh)) {
        // recycle stragglers to the front edge
        if (E.ev) { killEnemy(R, E, false); continue; }
        viewEdgePoint(R, _pt); E.x = _pt.x; E.y = _pt.y; E.kx = E.ky = 0;
      }
    }
    if (cMax > 0 && H.inv.t <= 0) hurtHero(R, Math.min(cMax * 1.6, cMax + 0.12 * (cSum - cMax)), cSrc);
  }
  // a knocked-flying foe crashes into the foes it touches: each one takes flingDmg once (per flinger)
  function flingHits(R, E) {
    const n = query(R, E.x, E.y, E.r, R._qf), en = R.enemies;
    for (let k = 0; k < n; k++) {
      const O = en[R._qf[k]];
      if (O === E || O.dead || O.flingBy === E.flingSt) continue;
      O.flingBy = E.flingSt;
      hitFrom(R, O, E.flingDmg, E.flingW, E.x, E.y, 1.2, 0);
    }
  }
  // ---------------------------------------------------------------- boss moves (v4)
  // A boss walks at the hero for a gap, then plays a move: telegraph (E.mvPh 1, record phase 'tell'), then resolve (E.mvPh 2,
  // 'hit'). Damage always goes through zoneDepth(record, hero) so the drawn telegraph is exactly what hurts.
  function angNorm(a) { while (a > Math.PI) a -= TAU; while (a < -Math.PI) a += TAU; return a; }
  // distance from (px,py) to the segment a + u * (c,s), u in [0, len]
  function segDist(px, py, ax, ay, c, s, len) {
    const dx = px - ax, dy = py - ay; let u = dx * c + dy * s; u = u < 0 ? 0 : u > len ? len : u;
    const ex = dx - c * u, ey = dy - s * u; return Math.sqrt(ex * ex + ey * ey);
  }
  // depth of x,y inside a cone (apex ax,ay, axis ang, half-angle w, radius len); <= 0 outside
  function coneDepth(ax, ay, ang, w, len, x, y) {
    const dx = x - ax, dy = y - ay, rho = Math.sqrt(dx * dx + dy * dy), radial = len - rho;
    const da = Math.abs(angNorm(Math.atan2(dy, dx) - ang));
    if (da <= w) { const lat = w - da >= Math.PI / 2 ? rho : rho * Math.sin(w - da); return radial < lat ? radial : lat; }
    const off = da - w, lat = off >= Math.PI / 2 ? rho : rho * Math.sin(off);
    return -lat < radial ? -lat : radial;
  }
  // n bullet lanes from ax,ay at a0 + k * step, reach len, half-width hw
  function lanesDepth(ax, ay, a0, step, n, len, hw, x, y) {
    const dx = x - ax, dy = y - ay;
    let best = 1e9;
    for (let k = 0; k < n; k++) {
      const a = a0 + k * step, c = Math.cos(a), s = Math.sin(a), d = segDist(x, y, ax, ay, c, s, len);
      if (d < best) best = d;
    }
    if (n === 0) best = Math.sqrt(dx * dx + dy * dy);
    return hw - best;
  }
  const BULLET_HW = 9, PUDDLE_PAD = 8;
  // how deep (px) x,y is inside a boss move's danger zone (<= 0: outside). A hero (radius 14) is hit when depth + 14 > 0.
  function zoneDepth(f, x, y) {
    switch (f.move) {
      case 'charge': return f.w / 2 - segDist(x, y, f.x, f.y, Math.cos(f.ang), Math.sin(f.ang), f.len);
      case 'leap': case 'slam': case 'shield': case 'pull': case 'spiral': case 'homing': {
        const dx = x - f.x, dy = y - f.y; return f.r - Math.sqrt(dx * dx + dy * dy);
      }
      case 'ring': return lanesDepth(f.x, f.y, f.ang, TAU / f.n, f.n, f.r, BULLET_HW, x, y);
      case 'fan': return lanesDepth(f.x, f.y, f.ang - (f.n > 1 ? f.w / 2 : 0), f.n > 1 ? f.w / (f.n - 1) : 0, f.n, f.r, BULLET_HW, x, y);
      case 'blink': case 'breath': return coneDepth(f.x, f.y, f.ang, f.w, f.len, x, y);
      case 'summon': case 'clone': case 'meteor': {
        let best = -1e9;
        for (let k = 0; k < f.n; k++) { const dx = x - f.pts[2 * k], dy = y - f.pts[2 * k + 1], d = f.r - Math.sqrt(dx * dx + dy * dy); if (d > best) best = d; }
        return best;
      }
      case 'sweep': {
        const dx = x - f.x, dy = y - f.y, rho = Math.sqrt(dx * dx + dy * dy), sg = f.sweep >= 0 ? 1 : -1, hw = f.w / 2;
        const ext = Math.max(0, (f.a0 + f.sweep - f.ang) * sg), da = angNorm(Math.atan2(dy, dx) - f.ang) * sg, radial = f.len + hw - rho;
        let lat;
        if (da >= 0 && da <= ext) { const m = Math.min(da, ext - da); lat = hw + (m >= Math.PI / 2 ? rho : rho * Math.sin(m)); }
        else { const off = da < 0 ? -da : da - ext; lat = hw - (off >= Math.PI / 2 ? rho : rho * Math.sin(off)); }
        return radial < lat ? radial : lat;
      }
    }
    return -1e9; // trail: the danger is its 'puddle' shots
  }
  function bossDmg(E, id) { return E.dmg * BOSS_MOVES[id].dmg * (E.spdMul > 1 ? E.spdMul : 1); }
  // resolve a move's hit on the hero against its record; returns damage dealt
  function moveHit(R, E, f, mult) {
    const H = R.hero;
    if (zoneDepth(f, H.x, H.y) + HERO_R <= 0) return 0;
    return hurtHero(R, bossDmg(E, f.move) * (mult || 1), BOSS_MOVES[f.move].src);
  }
  function impact(R, E, f, x, y, r) { ev(R, { type: 'bossimpact', move: f.move, x, y, r, boss: E.uid }, 1); }
  function bossFx(R, E, id, tell, life) {
    const f = { kind: 'boss', move: id, name: E.kit.names[id] || id, id: E.id, e: E.uid, color: E.kit.color, elem: '', phase: 'tell', t: 0, tell, life,
      x: E.x, y: E.y, ang: 0, r: 0, w: 0, len: 0, n: 0, pts: null, sx: E.x, sy: E.y, a0: 0, sweep: 0, at: 0, follow: false };
    R.fx.push(f);
    E.fxr = f;
    return f;
  }
  function initBoss(R, E) {
    const K = kitOf(E.id);
    E.kit = K; E.mv = ''; E.mvPh = 0; E.mvT = 2; E.mvLast = -1; E.ordN = 0; E.ordI = 0; E.p2 = false;
    E.mvNext = K.moves.indexOf(K.sig);
  }
  // next move index: signature first, then shuffled cycles of the kit (p2 only once unlocked), never the same twice in a row
  function nextMove(R, E) {
    const K = E.kit;
    if (E.mvNext >= 0) { const i = E.mvNext; E.mvNext = -1; return i; }
    if (E.ordI >= E.ordN) {
      const n = K.moves.length - (K.p2 && !E.p2 ? 1 : 0), o = E.ord;
      for (let i = 0; i < n; i++) o[i] = i;
      for (let i = n - 1; i > 0; i--) { const j = (rnd(R) * (i + 1)) | 0, t = o[i]; o[i] = o[j]; o[j] = t; }
      if (n > 1 && o[0] === E.mvLast) { const t = o[0]; o[0] = o[n - 1]; o[n - 1] = t; }
      E.ordN = n; E.ordI = 0;
    }
    return E.ord[E.ordI++];
  }
  function startMove(R, E, i) {
    const K = E.kit, id = K.moves[i], M = BOSS_MOVES[id], H = R.hero;
    let dx = H.x - E.x, dy = H.y - E.y; const d = Math.sqrt(dx * dx + dy * dy) || 1; dx /= d; dy /= d;
    const a = Math.atan2(dy, dx), fin = E.final;
    E.mv = id; E.mvLast = i; E.mvPh = 1; E.mvT = 0; E.mvK = 0; E.mvN = 0; E.mvA = a;
    const f = bossFx(R, E, id, M.tell, M.tell + 0.3);
    f.ang = a; f.elem = K.elem;
    switch (id) {
      case 'charge': f.len = fin ? 300 : 260; f.w = 2 * E.r; f.life = M.tell + 0.5 + 0.25; break;
      case 'leap': f.x = H.x; f.y = H.y; f.r = fin ? 70 : 62; f.life = M.tell + 0.4; break;
      case 'slam': f.follow = true; f.r = 70 + 1.2 * E.r; f.life = M.tell + 0.35; break;
      case 'ring': f.follow = true; f.n = fin ? (E.p2 ? 20 : 18) : 14; f.r = 340; break;
      case 'spiral': f.follow = true; f.n = fin ? 3 : 2; f.sweep = (rnd(R) < 0.5 ? -1 : 1) * 1.25; f.r = 270; f.life = M.tell + 2.4 + 0.2; break;
      case 'fan': f.n = fin ? 7 : 5; f.w = fin ? 1.05 : 0.9; f.r = 330; f.life = M.tell + f.r / 220; break; // lanes stay up while the bullets fly
      case 'homing': f.follow = true; f.n = fin ? 4 : 3; f.r = 330; f.life = M.tell + 0.3; break;
      case 'summon': {
        const n = fin ? 8 : 6, rr = E.r + 40;
        f.n = n; f.r = 18; f.pts = new Float32Array(2 * n); f.life = M.tell + 0.6;
        for (let k = 0; k < n; k++) { const b = a + Math.PI + (k + 0.5) / n * TAU; f.pts[2 * k] = E.x + Math.cos(b) * rr; f.pts[2 * k + 1] = E.y + Math.sin(b) * rr; }
        break;
      }
      case 'blink': {
        // reappear beside the hero (90 deg off the boss -> hero line, either side), facing the hero
        const side = rnd(R) < 0.5 ? -1 : 1, b = a + Math.PI / 2 * side;
        f.sx = E.x; f.sy = E.y; f.x = H.x + Math.cos(b) * 85; f.y = H.y + Math.sin(b) * 85;
        f.ang = b + Math.PI; f.w = 1.0; f.len = 120; f.life = M.tell + 0.35; E.vanish = M.tell;
        break;
      }
      case 'breath': f.follow = true; f.w = 0.42; f.len = fin ? 230 : 210; f.life = M.tell + 1.3 + 0.2; break;
      case 'trail': f.follow = true; f.r = 30; f.life = M.tell + 4; break;
      case 'shield': f.follow = true; f.r = E.r + 48; f.life = M.tell + 3; break;
      case 'pull': f.r = E.r + 62; f.len = 340; f.at = M.tell + 1.5; f.life = f.at + 0.3; break;
      case 'sweep': {
        const sg = rnd(R) < 0.5 ? -1 : 1;
        f.len = 290; f.w = 20; f.a0 = a - sg * 0.35; f.sweep = sg * 2.3; f.ang = f.a0; f.life = M.tell + 1.3;
        break;
      }
      case 'meteor': {
        const n = fin ? 7 : 5;
        f.n = n; f.r = 46; f.pts = new Float32Array(2 * n); f.pts[0] = H.x; f.pts[1] = H.y;
        const a0 = rnd(R) * TAU;
        for (let k = 1; k < n; k++) { const b = a0 + k / (n - 1) * TAU + (rnd(R) - 0.5) * 0.5, rr = 95 + rnd(R) * 90; f.pts[2 * k] = H.x + Math.cos(b) * rr; f.pts[2 * k + 1] = H.y + Math.sin(b) * rr; }
        f.life = M.tell + 0.4;
        break;
      }
      case 'clone': {
        // two copies print out on the hero's flanks, a pincer from both sides
        f.n = 2; f.r = E.r; f.pts = new Float32Array(4);
        for (let k = 0; k < 2; k++) { const b = a + (k ? 1 : -1) * Math.PI * 0.6; f.pts[2 * k] = H.x + Math.cos(b) * 150; f.pts[2 * k + 1] = H.y + Math.sin(b) * 150; }
        break;
      }
    }
    ev(R, { type: 'bossmove', id, name: f.name, x: E.x, y: E.y, boss: E.uid, charId: E.id, sig: id === K.sig }, 1);
  }
  function bossShot(R, E, kind, x, y, a, speed, life, r, dmg) {
    const S = newShot(R, kind, null);
    S.hostile = true; S.boss = true; S.move = E.mv; S.id = E.id; S.x = x; S.y = y; S.ang = a; S.vx = Math.cos(a) * speed; S.vy = Math.sin(a) * speed;
    S.life = life; S.r = r; S.dmg = dmg; S.color = E.kit.color; S.glyph = E.kit.glyph; S.elem = E.kit.elem;
    return S;
  }
  function spawnDecoy(R, E, x, y) {
    if (R.enemies.length >= MAXE) return;
    const D = newEnemy(R);
    D.id = E.id; D.name = E.name; D.x = x; D.y = y; D.decoy = true; D.hp = D.max = E.max * 0.08; D.speed = E.speed * 1.1; D.dmg = E.dmg * BOSS_MOVES.clone.dmg;
    D.size = E.size; D.r = E.r; D.xp = 2; D.tint = E.tint; D.life = 12; D.atkT = 0.6;
    R.enemies.push(D);
  }
  // the move's 'hit' moment (t = tell)
  function flipMove(R, E, f) {
    const H = R.hero, K = E.kit, id = f.move;
    E.mvPh = 2; f.phase = 'hit';
    switch (id) {
      case 'charge': { const s = f.len / 0.5; E.dashX = Math.cos(f.ang) * s; E.dashY = Math.sin(f.ang) * s; break; }
      case 'leap': E.x = f.x; E.y = f.y; E.air = 0; E.atkT = 0.4; moveHit(R, E, f); impact(R, E, f, f.x, f.y, f.r); break;
      case 'slam': moveHit(R, E, f); impact(R, E, f, f.x, f.y, f.r); break;
      case 'ring': // the lanes freeze where the ring was fired and stay up while the bullets fly
        f.follow = false; f.x = E.x; f.y = E.y; f.life = f.tell + f.r / 135;
        for (let k = 0; k < f.n; k++) bossShot(R, E, 'eshot', E.x, E.y, f.ang + k * TAU / f.n, 135, f.r / 135, 8, bossDmg(E, id));
        break;
      case 'fan':
        for (let k = 0; k < f.n; k++) bossShot(R, E, 'eshot', f.x, f.y, f.ang + (f.n > 1 ? (k / (f.n - 1) - 0.5) * f.w : 0), 220, f.r / 220, 8, bossDmg(E, id));
        break;
      case 'homing': {
        f.follow = false; f.x = E.x; f.y = E.y;
        for (let k = 0; k < f.n; k++) {
          const b = E.mvA + (k % 2 ? 1 : -1) * (1.2 + (k >> 1) * 0.45); // launched out to the sides, then they curve in
          const S = bossShot(R, E, 'orb', E.x + Math.cos(b) * (E.r + 14), E.y + Math.sin(b) * (E.r + 14), b, 92, 5, 10, bossDmg(E, id));
          S.vang = 2.1; S.len = 92;
        }
        break;
      }
      case 'summon': {
        const room = Math.min(f.n, MAXE - R.enemies.length);
        for (let k = 0; k < room; k++) {
          const M = eventEnemy(R, K.minion, f.pts[2 * k], f.pts[2 * k + 1], R.t / 60);
          M.summ = true; M.atkT = 0.6; M.stunT = 0.6;
        }
        break;
      }
      case 'blink': E.x = f.x; E.y = f.y; E.vanish = 0; E.atkT = 0.5; moveHit(R, E, f); impact(R, E, f, f.x, f.y, f.len); break;
      case 'shield': E.shieldT = f.life - f.tell; E.mvK = 0; break;
      case 'clone': for (let k = 0; k < f.n; k++) spawnDecoy(R, E, f.pts[2 * k], f.pts[2 * k + 1]); break;
      case 'meteor': {
        let hit = false;
        for (let k = 0; k < f.n; k++) {
          const dx = H.x - f.pts[2 * k], dy = H.y - f.pts[2 * k + 1], rr = f.r + HERO_R;
          if (!hit && dx * dx + dy * dy < rr * rr) { hit = true; hurtHero(R, bossDmg(E, id), BOSS_MOVES.meteor.src); }
          impact(R, E, f, f.pts[2 * k], f.pts[2 * k + 1], f.r);
        }
        break;
      }
    }
  }
  // per-step work while a move runs (phase 'hit' unless noted); returns the walk multiplier
  function stepMove(R, E, f, dt) {
    const H = R.hero, id = f.move, M = BOSS_MOVES[id], t = E.mvT, ht = t - f.tell;
    if (f.follow) { f.x = E.x; f.y = E.y; }
    if (E.mvPh === 1) {
      if (id === 'leap') { // arc over to the landing circle
        const p = Math.min(1, t / f.tell);
        E.x = f.sx + (f.x - f.sx) * p; E.y = f.sy + (f.y - f.sy) * p; E.air = Math.sin(Math.PI * p);
        E.dashX = E.dashY = 0;
        return -1;
      }
      return 1;
    }
    switch (id) {
      case 'charge': if (ht < 0.5) return -1; E.dashX = E.dashY = 0; return -1;
      case 'spiral': {
        if (ht >= 2.4) return 0;
        f.ang += f.sweep * dt;
        E.mvK -= dt;
        if (E.mvK <= 0) {
          E.mvK += 0.16;
          for (let k = 0; k < f.n; k++) bossShot(R, E, 'eshot', E.x, E.y, f.ang + k * TAU / f.n, 125, f.r / 125, 7, bossDmg(E, id));
        }
        return 0;
      }
      case 'breath': {
        if (ht < 1.3 && moveHit(R, E, f) > 0 && f.elem === 'ice') { H.slowT = 1.2; H.slowF = 0.35; }
        return 0;
      }
      case 'trail': {
        E.mvK -= dt;
        if (E.mvK <= 0) { // a puddle where its leading foot lands
          E.mvK += 0.28;
          let dx = H.x - E.x, dy = H.y - E.y; const d = Math.sqrt(dx * dx + dy * dy) || 1;
          const S = bossShot(R, E, 'puddle', E.x + dx / d * E.r * 0.7, E.y + dy / d * E.r * 0.7, 0, 0, 4.5, f.r, bossDmg(E, id)); S.armed = 0.45;
        }
        return 2;
      }
      case 'shield': {
        E.mvK -= dt;
        if (E.hp < E.max) E.hp = Math.min(E.max, E.hp + E.max * 0.04 * dt / 3);
        if (E.mvK <= 0) { E.mvK += 0.6; moveHit(R, E, f); impact(R, E, f, E.x, E.y, f.r); }
        return 2;
      }
      case 'pull': {
        if (t < f.at) {
          if (!H.dashing && H.shieldT <= 0) {
            const dx = f.x - H.x, dy = f.y - H.y, d = Math.sqrt(dx * dx + dy * dy);
            if (d < f.len && d > E.r + 16) { const s = Math.min(d - E.r - 16, 55 * dt); H.x += dx / d * s; H.y += dy / d * s; }
          }
        } else if (E.mvN === 0) { E.mvN = 1; moveHit(R, E, f); impact(R, E, f, f.x, f.y, f.r); }
        return 0;
      }
      case 'sweep': {
        const end = f.a0 + f.sweep, sp = f.sweep / 1.3;
        f.ang += sp * dt;
        if ((f.sweep > 0 && f.ang > end) || (f.sweep < 0 && f.ang < end)) f.ang = end;
        const c = Math.cos(f.ang), s = Math.sin(f.ang);
        if (segDist(H.x, H.y, f.x, f.y, c, s, f.len) < f.w / 2 + HERO_R) hurtHero(R, bossDmg(E, id), M.src);
        return 0;
      }
    }
    return 2;
  }
  function bossAI(R, E, dt, nx, ny, d) {
    // overtime: past 10:00 the boss gets steadily faster and angrier
    const ot = R.t > RUN_LEN ? 1 + (R.t - RUN_LEN) / 40 : 1;
    E.spdMul = ot;
    if (E.shieldT > 0) E.shieldT -= dt;
    if (E.vanish > 0) E.vanish -= dt;
    if (!E.kit) initBoss(R, E); // a boss made some other way (tests, mods) gets its kit (or the default one) here
    const K = E.kit;
    if (E.final && !E.p2 && K.p2 && E.hp < E.max * 0.5) { // phase 2: unlock the 4th move and play it next
      E.p2 = true; E.mvNext = K.moves.indexOf(K.p2); E.ordI = E.ordN;
      ev(R, { type: 'bossphase', name: E.name, boss: E.uid, charId: E.id, move: K.p2, moveName: K.names[K.p2] }, 1);
    }
    let walk = 1;
    if (E.mvPh === 0) {
      if (d > 760) { viewEdgePoint(R, _pt); E.x = _pt.x; E.y = _pt.y; }
      E.mvT -= dt * ot;
      if (E.mvT <= 0) startMove(R, E, nextMove(R, E));
    }
    if (E.mvPh > 0) {
      const f = E.fxr;
      E.mvT += dt;
      if (E.mvPh === 1 && E.mvT >= f.tell) flipMove(R, E, f);
      const code = R.over ? 0 : stepMove(R, E, f, dt); // an int code (no boxed double per step): -1 move sets velocity, 0 stand, 1 tell walk, 2 hit walk
      walk = code === 1 ? BOSS_MOVES[E.mv].walkTell : code === 2 ? BOSS_MOVES[E.mv].walkHit : code;
      if (E.mvT >= f.life) { // done: walk again for a gap that shrinks as HP drops
        E.mv = ''; E.mvPh = 0; E.fxr = null; E.air = 0;
        E.mvT = ((E.final ? 2.3 : 2.8) * (0.55 + 0.45 * E.hp / E.max) + rnd(R) * 0.6);
        walk = 1;
      }
    }
    if (walk >= 0) { const s = E.speed * ot * (1 - E.slowF) * walk; E.dashX = nx * s; E.dashY = ny * s; }
  }
  // tests: start a given move of the boss's kit right now
  function forceMove(R, E, id) {
    if (E.fxr) { E.fxr.life = E.fxr.t; E.fxr = null; }
    E.vanish = 0; E.air = 0; E.shieldT = 0;
    const i = E.kit.moves.indexOf(id);
    if (i < 0) return false;
    startMove(R, E, i);
    return true;
  }

  // ---------------------------------------------------------------- weapons: firing
  function aimDir(R, out) {
    const H = R.hero;
    out.x = H.dirX; out.y = H.dirY;
    return out;
  }
  const _d = { x: 0, y: 0 };
  // ---------------------------------------------------------------- v6 kind registry (js/arsenal.js plugs new weapon kinds in here)
  const EXT = {};
  const FIRE_HOOKS = []; // handlers with onFire(R, w, K): told after ANY weapon slot fires (echo_chamber)
  function registerKind(kind, h) { if (kind && h && typeof h.fire === 'function') { EXT[kind] = h; if (typeof h.onFire === 'function') FIRE_HOOKS.push(h.onFire); } }
  function fireWeapon(R, w) {
    const e = w.e, H = R.hero;
    const xh = EXT[w.kind];
    if (xh) return xh.fire(R, w, K);
    switch (w.kind) {
      case 'projectile': {
        const n = countFor(R, e, false), nt = nearestK(R, H.x, H.y, 480, n);
        if (!nt) return false;
        for (let i = 0; i < n; i++) {
          const T = R.enemies[R._q2[i % nt]];
          let a = Math.atan2(T.y - H.y, T.x - H.x);
          if (i >= nt) a += (rnd(R) - 0.5) * 0.5;
          if (e.homing) a += (i - (n - 1) / 2) * 0.35;
          const S = newShot(R, 'projectile', w);
          S.vx = Math.cos(a) * e.speed; S.vy = Math.sin(a) * e.speed; S.ang = a;
          S.r = (e.homing ? 6 : 8) * e.area; S.life = e.dur; S.dmg = e.dmg; S.pierce = e.pierce; S.knock = e.knock;
          S.n = e.bounce || 0; S.target = T; S.tu = T.uid;
        }
        return true;
      }
      case 'spread': {
        const n = countFor(R, e, false);
        aimDir(R, _d);
        let base = Math.atan2(_d.y, _d.x);
        const T = nearest(R, H.x, H.y, e.speed * e.dur * 0.9, -1);
        if (T) base = Math.atan2(T.y - H.y, T.x - H.x);
        for (let i = 0; i < n; i++) {
          const a = e.omni ? base + i / n * TAU : base + (n > 1 ? (i / (n - 1) - 0.5) * e.spread : 0) + (rnd(R) - 0.5) * 0.08;
          const sp = e.speed * (0.9 + rnd(R) * 0.2), S = newShot(R, 'spread', w);
          S.vx = Math.cos(a) * sp; S.vy = Math.sin(a) * sp; S.ang = a;
          S.r = 6 * e.area; S.life = e.dur; S.dmg = e.dmg; S.pierce = e.pierce; S.knock = e.knock;
        }
        return true;
      }
      case 'orbit': {
        const n = countFor(R, e, true);
        w.gen++;
        for (let i = 0; i < n; i++) {
          const S = newShot(R, 'orbit', w);
          S.i = i; S.n = n; S.r = 13 * e.area; S.life = e.permanent ? 1e9 : e.dur; S.dmg = e.dmg; S.knock = e.knock; S.len = e.radius * e.area;
          S.gen = w.gen;
        }
        w.cdT = e.permanent ? 1e9 : e.cd + e.dur;
        return 'set';
      }
      case 'aura': {
        w.gen++;
        const S = newShot(R, 'aura', w);
        S.life = 1e9; S.r = e.radius * e.area; S.gen = w.gen;
        w.cdT = 1e9;
        return 'set';
      }
      case 'zone': {
        const n = countFor(R, e, false);
        let any = false;
        for (let i = 0; i < n; i++) {
          const T = randomNear(R, H.x, H.y, 300);
          if (!T) break;
          any = true;
          const S = newShot(R, 'zone', w);
          S.x = T.x + (rnd(R) - 0.5) * 20; S.y = T.y + (rnd(R) - 0.5) * 20; S.r = e.radius * e.area; S.life = e.dur; S.dmg = e.dmg;
          S.tickT = 0; S.vang = e.follow ? e.speed : 0;
        }
        return any;
      }
      case 'chain': {
        const n = countFor(R, e, false);
        let any = false;
        for (let c = 0; c < n; c++) {
          let T = c === 0 ? nearest(R, H.x, H.y, 280, -1) : randomNear(R, H.x, H.y, 300);
          if (!T) break;
          any = true;
          const S = newShot(R, 'chain', w);
          S.life = e.dur; S.x = H.x; S.y = H.y;
          const pts = S.pts; let np = 0;
          pts[np++] = H.x; pts[np++] = H.y;
          const hit = R._hit; let nh = 0;
          for (let k = 0; k < e.pierce && T; k++) {
            pts[np++] = T.x; pts[np++] = T.y;
            hit[nh++] = T.uid;
            const fx = k === 0 ? H.x : pts[np - 4], fy = k === 0 ? H.y : pts[np - 3];
            hitFrom(R, T, e.dmg, w, fx, fy, e.knock, 0);
            if (e.stun) stunEnemy(T, e.stun);
            if (np >= pts.length - 2 || nh >= hit.length) break;
            // next: nearest not yet hit
            const q = query(R, T.x, T.y, e.range * e.area, R._q);
            let best = null, bd = Infinity;
            for (let j = 0; j < q; j++) {
              const O = R.enemies[R._q[j]];
              let seen = false;
              for (let h = 0; h < nh; h++) if (hit[h] === O.uid) { seen = true; break; }
              if (seen) continue;
              const dx = O.x - T.x, dy = O.y - T.y, dd = dx * dx + dy * dy;
              if (dd < bd) { bd = dd; best = O; }
            }
            T = best;
          }
          S.n = np >> 1;
        }
        return any;
      }
      case 'boomerang': {
        const n = countFor(R, e, false);
        const T = nearest(R, H.x, H.y, 400, -1);
        let a;
        if (T) a = Math.atan2(T.y - H.y, T.x - H.x); else { aimDir(R, _d); a = Math.atan2(_d.y, _d.x); }
        for (let i = 0; i < n; i++) {
          const aa = a + (i - (n - 1) / 2) * 0.45, S = newShot(R, 'boomerang', w);
          S.sx = Math.cos(aa); S.sy = Math.sin(aa); S.vx = S.sx * e.speed; S.vy = S.sy * e.speed;
          S.r = 15 * e.area; S.life = e.dur * 2.5; S.len = e.dur; S.dmg = e.dmg; S.knock = e.knock;
        }
        return true;
      }
      case 'lob': {
        const n = countFor(R, e, false);
        let any = false;
        for (let i = 0; i < n; i++) {
          const T = randomNear(R, H.x, H.y, e.range);
          if (!T) break;
          any = true;
          const S = newShot(R, 'lob', w);
          S.sx = H.x; S.sy = H.y; S.tx = T.x + T.kx * 0.2 + (rnd(R) - 0.5) * 30; S.ty = T.y + T.ky * 0.2 + (rnd(R) - 0.5) * 30;
          S.life = e.dur + i * 0.08; S.r = e.radius * e.area; S.dmg = e.dmg; S.knock = e.knock;
        }
        return any;
      }
      case 'beam': {
        const n = countFor(R, e, false);
        aimDir(R, _d);
        let base = Math.atan2(_d.y, _d.x);
        const T = nearest(R, H.x, H.y, e.length * 0.9, -1);
        if (T) base = Math.atan2(T.y - H.y, T.x - H.x);
        const OFF = [0, Math.PI, Math.PI / 2, -Math.PI / 2, Math.PI / 4, -3 * Math.PI / 4, 3 * Math.PI / 4, -Math.PI / 4];
        for (let i = 0; i < n; i++) {
          const S = newShot(R, 'beam', w);
          S.ang = base + (e.sweep ? i / n * TAU : OFF[i % OFF.length]); S.len = e.length * (0.85 + 0.15 * e.area); S.wid = e.width * e.area;
          S.life = e.dur; S.dmg = e.dmg; S.knock = e.knock; S.vang = e.sweep ? e.speed : 0;
          if (!e.sweep) beamHit(R, S, w, true);
        }
        return true;
      }
      case 'nova': {
        const n = countFor(R, e, false);
        for (let i = 0; i < n; i++) {
          const S = newShot(R, 'nova', w);
          S.delay = i * 0.22; S.r = 0; S.maxR = e.radius * e.area; S.vang = e.speed * (0.9 + 0.1 * e.area); S.life = S.maxR / S.vang + 0.1;
          S.dmg = e.dmg; S.knock = e.knock;
        }
        if (e.heal) healHero(R, e.heal);
        return true;
      }
      case 'summon': {
        const n = countFor(R, e, true);
        w.gen++;
        for (let i = 0; i < n; i++) {
          const S = newShot(R, 'summon', w);
          const a = i / n * TAU;
          S.x = H.x + Math.cos(a) * 30; S.y = H.y + Math.sin(a) * 30; S.i = i; S.n = n; S.life = 1e9; S.r = 10 * e.area;
          S.dmg = e.dmg; S.knock = e.knock; S.gen = w.gen; S.id = 'pip';
        }
        w.cdT = 1e9;
        return 'set';
      }
      case 'whip': {
        const n = countFor(R, e, false);
        const DIRS = [H.face, -H.face, 2, -2];
        for (let i = 0; i < n; i++) {
          const dd = DIRS[i % 4], S = newShot(R, 'whip', w);
          S.ang = dd === 1 ? 0 : dd === -1 ? Math.PI : dd === 2 ? -Math.PI / 2 : Math.PI / 2;
          S.len = e.length * e.area; S.wid = e.width * e.area; S.life = e.dur; S.delay = i < 2 ? i * 0.12 : 0.24 + (i - 2) * 0.1;
          S.dmg = e.dmg; S.knock = e.knock;
        }
        return true;
      }
      case 'rain': {
        const n = countFor(R, e, false);
        let any = false;
        for (let i = 0; i < n; i++) {
          const T = randomNear(R, H.x, H.y, 380);
          if (!T) break;
          any = true;
          const S = newShot(R, 'rain', w);
          S.tx = S.x = T.x + (rnd(R) - 0.5) * 24; S.ty = S.y = T.y + (rnd(R) - 0.5) * 24;
          S.life = e.dur + i * 0.07; S.r = e.radius * e.area; S.dmg = e.dmg; S.knock = e.knock; S.z = 240;
        }
        return any;
      }
      case 'mine': {
        const n = countFor(R, e, false);
        aimDir(R, _d);
        let live = 0, oldest = null;
        for (let i = 0; i < R.shots.length; i++) { const S = R.shots[i]; if (S.w === w && S.kind === 'mine' && S.life > S.t) { live++; if (!oldest || S.t > oldest.t) oldest = S; } }
        for (let i = 0; i < n; i++) {
          if (live >= e.max && oldest) { oldest.life = 0; oldest = null; } else live++;
          const S = newShot(R, 'mine', w);
          S.x = H.x - _d.x * 18 + (rnd(R) - 0.5) * 24; S.y = H.y - _d.y * 18 + (rnd(R) - 0.5) * 24;
          S.r = 14 * Math.sqrt(e.area); S.maxR = e.radius * e.area; S.life = e.dur; S.dmg = e.dmg; S.knock = e.knock; S.armed = 0.35;
          S.vang = e.seek ? e.speed : 0;
        }
        return true;
      }
      // ---------------- map weapons (v4) ----------------
      case 'turret': {
        const n = countFor(R, e, true);
        let live = 0, oldest = null;
        for (let i = 0; i < R.shots.length; i++) { const S = R.shots[i]; if (S.w === w && S.kind === 'turret' && S.life > S.t) { live++; if (!oldest || S.t > oldest.t) oldest = S; } }
        if (live >= n && oldest) oldest.life = oldest.t; // retire the oldest sentry
        aimDir(R, _d);
        const S = newShot(R, 'turret', w);
        S.x = H.x - _d.x * 22 + (rnd(R) - 0.5) * 36; S.y = H.y - _d.y * 22 + (rnd(R) - 0.5) * 36;
        S.life = e.dur; S.armed = 0.3; S.r = 14; S.dmg = e.dmg; S.knock = e.knock; S.pierce = e.pierce; S.i = w.seq++; S.ang = Math.atan2(_d.y, _d.x);
        return true;
      }
      case 'sweep': {
        const n = countFor(R, e, true), perm = !!e.permanent;
        if (perm) w.gen++;
        aimDir(R, _d);
        let base = Math.atan2(_d.y, _d.x);
        const T = nearest(R, H.x, H.y, e.length * e.area, -1);
        if (T) base = Math.atan2(T.y - H.y, T.x - H.x);
        const dir = (w.seq++ & 1) ? -1 : 1;
        for (let i = 0; i < n; i++) {
          const S = newShot(R, 'sweep', w);
          S.i = i; S.n = n; S.ang = base + i / n * TAU; S.len = e.length * e.area; S.wid = e.width * e.area; S.vang = e.speed * (perm ? 1 : dir);
          S.life = perm ? 1e9 : e.dur; S.dmg = e.dmg; S.knock = e.knock; S.gen = w.gen;
        }
        if (perm) { w.cdT = 1e9; return 'set'; }
        return true;
      }
      case 'ricochet': {
        const n = countFor(R, e, false), T = nearest(R, H.x, H.y, 420, -1);
        let base;
        if (T) base = Math.atan2(T.y - H.y, T.x - H.x); else { aimDir(R, _d); base = Math.atan2(_d.y, _d.x); }
        for (let i = 0; i < n; i++) {
          const a = base + (i - (n - 1) / 2) * 0.5 + (rnd(R) - 0.5) * 0.1, S = newShot(R, 'ricochet', w);
          S.vx = Math.cos(a) * e.speed; S.vy = Math.sin(a) * e.speed; S.r = 11 * e.area; S.life = e.dur; S.n = e.bounce;
          S.dmg = e.dmg; S.knock = e.knock; S.ang = a;
        }
        return true;
      }
      case 'geyser': {
        const n = countFor(R, e, false);
        let any = false;
        for (let i = 0; i < n; i++) {
          const T = randomNear(R, H.x, H.y, e.range);
          if (!T) break;
          any = true;
          const S = newShot(R, 'geyser', w);
          S.x = T.x + (rnd(R) - 0.5) * 16; S.y = T.y + (rnd(R) - 0.5) * 16; S.r = e.radius * e.area; S.armed = e.arm + i * 0.06;
          S.life = S.armed + e.dur; S.dmg = e.dmg; S.knock = e.knock; S.z = 0;
        }
        return any;
      }
      case 'trail': {
        const dx = H.x - w.lx, dy = H.y - w.ly, gap = e.radius * e.area * 0.7;
        if (dx * dx + dy * dy < gap * gap) { w.cdT = 0.04; return 'set'; }
        w.lx = H.x; w.ly = H.y;
        const S = newShot(R, 'trail', w);
        S.x = H.x - H.dirX * 8; S.y = H.y - H.dirY * 8; S.r = e.radius * e.area; S.life = e.dur; S.dmg = e.dmg; S.knock = e.knock;
        S.fire = !!e.fire; S.ang = Math.atan2(H.dirY, H.dirX); S.n = w.seq++;
        return true;
      }
      case 'tether': {
        const n = countFor(R, e, false), m = nearestK(R, H.x, H.y, e.range * Math.sqrt(e.area), n);
        if (!m) return false;
        for (let i = 0; i < m; i++) {
          const T = R.enemies[R._q2[i]], S = newShot(R, 'tether', w);
          S.target = T; S.tu = T.uid; S.tx = T.x; S.ty = T.y; S.life = e.dur; S.i = i; S.n = m; S.dmg = e.dmg; S.tickT = 0;
          S.vang = e.pull || 0;
        }
        return true;
      }
      // ---------------- v6: the six reworked map weapons (docs/V6_SPEC.md 1a) ----------------
      case 'decoy': { // a mannequin that taunts the foes around it, then bursts
        const n = countFor(R, e, true);
        let live = 0, oldest = null;
        for (let i = 0; i < R.shots.length; i++) { const S = R.shots[i]; if (S.w === w && S.kind === 'decoy' && S.phase === 0 && S.life > S.t) { live++; if (!oldest || S.t > oldest.t) oldest = S; } }
        if (live >= n && oldest) oldest.t = Math.max(oldest.t, oldest.life - DECOY_POP); // the oldest bursts early
        const T = nearest(R, H.x, H.y, e.range * 1.6, -1);
        let a = T ? Math.atan2(T.y - H.y, T.x - H.x) : Math.atan2(H.dirY, H.dirX);
        a += ((w.seq++ % 3) - 1) * 0.7;
        const S = newShot(R, 'decoy', w);
        S.x = H.x + Math.cos(a) * 85; S.y = H.y + Math.sin(a) * 85; S.r = 16; S.life = e.dur + DECOY_POP; S.len = e.range * Math.sqrt(e.area);
        S.maxR = e.radius * e.area; S.dmg = e.dmg; S.knock = e.knock; S.tickT = 0; S.n = e.tags || 0;
        return true;
      }
      case 'cone': { // a steam cone aimed at the nearest foe in reach (else where you face) that follows you for its life
        const n = countFor(R, e, true), len = e.length * e.area;
        let base = Math.atan2(H.dirY, H.dirX);
        const T = nearest(R, H.x, H.y, len * 1.1, -1);
        if (T) base = Math.atan2(T.y - H.y, T.x - H.x);
        for (let i = 0; i < n; i++) {
          const S = newShot(R, 'cone', w);
          S.ang = base + i / n * TAU; S.len = len; S.r = len; S.wid = e.angle; S.life = e.dur; S.dmg = e.dmg; S.knock = e.knock; S.tickT = 0;
        }
        return true;
      }
      case 'serpent': { // one snake per slot, alive until the slot changes (like orbit)
        w.gen++;
        const S = newShot(R, 'serpent', w), am = Math.round(R.st.amount);
        S.gen = w.gen; S.life = 1e9; S.ang = Math.atan2(H.dirY, H.dirX); S.x = H.x + H.dirX * 24; S.y = H.y + H.dirY * 24;
        S.r = e.radius * e.area; S.dmg = e.dmg; S.knock = e.knock;
        S.i = Math.min(SNAKE_MAX - 1, e.count + am); S.maxR = Math.min(SNAKE_MAX, e.max + am); S.n = S.i;
        const gap = S.r * 1.5;
        for (let k = 0; k < S.n; k++) { S.pts[2 * k] = S.x - Math.cos(S.ang) * gap * (k + 1); S.pts[2 * k + 1] = S.y - Math.sin(S.ang) * gap * (k + 1); }
        w.cdT = 1e9;
        return 'set';
      }
      case 'grab': { // claws drop on the toughest foes in range
        const n = countFor(R, e, false), m = query(R, H.x, H.y, e.range, R._q);
        if (!m) return false;
        const q = R._q, qd = R._qd;
        for (let k = 0; k < m; k++) qd[k] = R.enemies[q[k]].hp;
        let any = false;
        for (let i = 0; i < n; i++) {
          let bi = -1;
          for (let k = 0; k < m; k++) if (qd[k] >= 0 && (bi < 0 || qd[k] > qd[bi])) bi = k;
          if (bi < 0) break;
          qd[bi] = -1; any = true;
          const T = R.enemies[q[bi]], S = newShot(R, 'grab', w);
          S.target = T; S.tu = T.uid; S.x = S.sx = T.x; S.y = S.sy = T.y; S.z = GRAB_Z; S.life = GRAB_T; S.delay = i * 0.12;
          S.dmg = e.dmg; S.knock = e.knock; S.maxR = e.radius * e.area; S.tx = T.x; S.ty = T.y; S.r = 18;
        }
        return any;
      }
      case 'skip': { // stones that skip in hops toward foes
        const n = countFor(R, e, false), m = nearestK(R, H.x, H.y, 420, n), base = Math.atan2(H.dirY, H.dirX);
        for (let i = 0; i < n; i++) {
          const T = m ? R.enemies[R._q2[i % m]] : null;
          let a = T ? Math.atan2(T.y - H.y, T.x - H.x) : base + (i - (n - 1) / 2) * 0.5;
          if (m && i >= m) a += (rnd(R) - 0.5) * 0.7;
          const S = newShot(R, 'skip', w);
          startSkip(S, H.x, H.y, a, e.speed * e.hopT, e.hopT, e.hops | 0);
          S.r = 9 * Math.sqrt(e.area); S.maxR = e.radius * e.area; S.dmg = e.dmg; S.knock = e.knock; S.delay = i * 0.07;
        }
        return true;
      }
      case 'vortex': { // a UFO beam spot on a crowd: pulls foes in, then zaps
        const n = countFor(R, e, false);
        let any = false;
        for (let i = 0; i < n; i++) {
          const T = randomNear(R, H.x, H.y, e.range);
          if (!T) break;
          any = true;
          spawnVortex(R, w, T.x, T.y, e.hops || 0, i * 0.12);
        }
        return any;
      }
    }
    return false;
  }
  const DECOY_POP = 0.35, GRAB_T = 1.15, GRAB_DOWN = 0.3, GRAB_UP = 0.85, GRAB_Z = 160, SNAKE_MAX = 19;
  function startSkip(S, x, y, a, len, hopT, hops) {
    S.sx = x; S.sy = y; S.x = x; S.y = y; S.ang = a; S.len = len; S.vang = hopT; S.n = hops; S.i = 0; S.rt = 0; S.z = 0;
    S.tx = x + Math.cos(a) * len; S.ty = y + Math.sin(a) * len; S.life = hops * hopT + 0.1;
  }
  function spawnVortex(R, w, x, y, hops, delay) {
    const e = w.e, S = newShot(R, 'vortex', w);
    S.x = x; S.y = y; S.r = e.radius * e.area; S.life = e.dur + VORTEX_ZAP; S.dmg = e.dmg; S.knock = e.knock; S.n = hops; S.delay = delay; S.ang = 0;
    return S;
  }
  const VORTEX_ZAP = 0.3;

  function beamHit(R, S, w, once) {
    const H = R.hero, c = Math.cos(S.ang), s = Math.sin(S.ang), half = S.len / 2;
    const mx = H.x + c * half, my = H.y + s * half;
    const n = query(R, mx, my, half + S.wid, R._q2);
    const e = w.e;
    for (let k = 0; k < n; k++) {
      const E = R.enemies[R._q2[k]];
      const dx = E.x - H.x, dy = E.y - H.y, u = dx * c + dy * s;
      if (u < -E.r || u > S.len + E.r) continue;
      const perp = Math.abs(-dx * s + dy * c);
      if (perp > S.wid / 2 + E.r) continue;
      if (!once) { if (E.wcd[w.slot] > R.t) continue; E.wcd[w.slot] = R.t + S.life; }
      hitEnemy(R, E, S.dmg, w, c, s, S.knock, e.crit);
    }
  }
  function whipHit(R, S, w) {
    const H = R.hero, c = Math.round(Math.cos(S.ang)), s = Math.round(Math.sin(S.ang));
    // rectangle starting just behind the hero, extending S.len in direction (c,s), width S.wid
    const half = S.len / 2, mx = H.x + c * (half - 10), my = H.y + s * (half - 10);
    const n = query(R, mx, my, half + S.wid / 2, R._q2);
    for (let k = 0; k < n; k++) {
      const E = R.enemies[R._q2[k]];
      const dx = E.x - H.x, dy = E.y - H.y, u = dx * c + dy * s, perp = Math.abs(-dx * s + dy * c);
      if (u < -10 - E.r || u > S.len + E.r || perp > S.wid / 2 + E.r) continue;
      hitEnemy(R, E, S.dmg, w, c, s, S.knock, 0);
    }
  }

  // ---------------------------------------------------------------- weapons: shots update
  function updateShots(R, dt) {
    const H = R.hero, sh = R.shots, en = R.enemies, q = R._q;
    for (let i = 0; i < sh.length; i++) {
      const S = sh[i];
      let dead = false;
      if (S.delay > 0) { S.delay -= dt; if (S.delay > 0) continue; S.delay = 0; }
      S.t += dt;
      const w = S.w, xs = EXT[S.kind];
      if (w && S.gen !== w.gen && (S.kind === 'orbit' || S.kind === 'aura' || S.kind === 'summon' || S.kind === 'serpent' || (S.kind === 'sweep' && S.life > 1e8) || (xs && xs.persistent))) dead = true;
      else if (xs) {
        if (S.t >= S.life) { dead = true; if (xs.expire) xs.expire(R, S, K); }
        else dead = !!xs.update(R, S, dt, K);
      } else if (S.t >= S.life) {
        dead = true;
        if (S.kind === 'lob' || S.kind === 'rain') landSplash(R, S);
      } else switch (S.kind) {
        case 'projectile': case 'spread': {
          if (w && w.e.homing && S.target) {
            S.rt -= dt;
            if (S.target.dead || S.target.uid !== S.tu || S.rt <= 0) {
              S.rt = 0.2; const T = nearest(R, S.x, S.y, 300, -1); S.target = T; S.tu = T ? T.uid : 0;
            }
            const T = S.target;
            if (T && !T.dead) {
              const want = Math.atan2(T.y - S.y, T.x - S.x);
              let da = want - S.ang; while (da > Math.PI) da -= TAU; while (da < -Math.PI) da += TAU;
              const mx = w.e.homing * dt; S.ang += da > mx ? mx : da < -mx ? -mx : da;
              const sp = Math.sqrt(S.vx * S.vx + S.vy * S.vy);
              S.vx = Math.cos(S.ang) * sp; S.vy = Math.sin(S.ang) * sp;
            }
          }
          S.x += S.vx * dt; S.y += S.vy * dt;
          const n = query(R, S.x, S.y, S.r, q);
          for (let k = 0; k < n && !dead; k++) {
            const E = en[q[k]];
            if (S.hits.indexOf(E.uid) >= 0) continue;
            S.hits.push(E.uid);
            const sp = Math.sqrt(S.vx * S.vx + S.vy * S.vy) || 1;
            hitEnemy(R, E, S.dmg, w, S.vx / sp, S.vy / sp, S.knock, 0);
            if (w && w.e.slow) slowEnemy(E, w.e.slow, 1.2);
            if (w && w.e.burn > 0) burnSplash(R, E, S, w);
            if (S.n > 0) { // ricochet
              S.n--;
              const T = nearest(R, E.x, E.y, 260, E.uid);
              if (T) { const a = Math.atan2(T.y - S.y, T.x - S.x); S.vx = Math.cos(a) * sp; S.vy = Math.sin(a) * sp; S.ang = a; S.t = Math.min(S.t, S.life * 0.3); break; }
            }
            if (--S.pierce <= 0) dead = true;
          }
          break;
        }
        case 'orbit': {
          const e = w.e;
          if (S.i === 0) w.ang += e.speed * dt;
          const a = w.ang + S.i / S.n * TAU;
          S.x = H.x + Math.cos(a) * S.len; S.y = H.y + Math.sin(a) * S.len; S.ang = a;
          const n = query(R, S.x, S.y, S.r, q);
          for (let k = 0; k < n; k++) {
            const E = en[q[k]];
            if (E.wcd[w.slot] > R.t) continue;
            E.wcd[w.slot] = R.t + e.hitCd;
            hitFrom(R, E, S.dmg, w, H.x, H.y, S.knock, 0);
          }
          break;
        }
        case 'aura': {
          const e = w.e;
          S.x = H.x; S.y = H.y; S.r = e.radius * e.area;
          S.tickT -= R.rageT > 0 ? dt * RAGE_RATE : dt;
          if (S.tickT <= 0) {
            S.tickT += e.cd;
            const n = query(R, H.x, H.y, S.r, R._q2);
            let healed = 0;
            for (let k = 0; k < n; k++) {
              const E = en[R._q2[k]];
              hitFrom(R, E, e.dmg, w, H.x, H.y, e.knock, 0);
              if (e.slow) slowEnemy(E, e.slow, 0.6);
              healed++;
            }
            if (e.heal && healed) healHero(R, Math.min(1.5, e.heal * healed));
          }
          break;
        }
        case 'zone': {
          if (S.vang > 0) { // follow foes
            S.rt -= dt;
            if (!S.target || S.target.dead || S.rt <= 0) { S.rt = 0.5; S.target = nearest(R, S.x, S.y, 260, -1); }
            const T = S.target;
            if (T && !T.dead) { const dx = T.x - S.x, dy = T.y - S.y, d = Math.sqrt(dx * dx + dy * dy) || 1; S.x += dx / d * S.vang * dt; S.y += dy / d * S.vang * dt; }
          }
          S.tickT -= dt;
          if (S.tickT <= 0) {
            const e = w.e;
            S.tickT += S.fire ? 0.4 : e.tick;
            const n = query(R, S.x, S.y, S.r, R._q2);
            for (let k = 0; k < n; k++) {
              const E = en[R._q2[k]];
              hitEnemy(R, E, S.dmg, w, 0, 0, 0, 0);
              if (!S.fire && e.slow) slowEnemy(E, e.slow, (S.fire ? 0.4 : e.tick) + 0.2);
            }
          }
          break;
        }
        case 'boomerang': {
          const half = S.len * 0.5;
          if (S.t < half) {
            const sp = w.e.speed * (1 - S.t / half);
            S.vx = S.sx * sp; S.vy = S.sy * sp;
          } else {
            const dx = H.x - S.x, dy = H.y - S.y, d = Math.sqrt(dx * dx + dy * dy) || 1;
            const sp = Math.min(w.e.speed * 1.15, w.e.speed * (S.t - half) / half * 1.15 + 60);
            S.vx = dx / d * sp; S.vy = dy / d * sp;
            if (d < 22) dead = true;
          }
          S.x += S.vx * dt; S.y += S.vy * dt; S.ang += 14 * dt;
          const n = query(R, S.x, S.y, S.r, q);
          for (let k = 0; k < n; k++) {
            const E = en[q[k]];
            if (E.wcd[w.slot] > R.t) continue;
            E.wcd[w.slot] = R.t + w.e.hitCd;
            hitFrom(R, E, S.dmg, w, S.x - S.vx, S.y - S.vy, S.knock, 0);
          }
          break;
        }
        case 'lob': {
          const p = Math.min(1, S.t / S.life);
          S.x = S.sx + (S.tx - S.sx) * p; S.y = S.sy + (S.ty - S.sy) * p; S.z = Math.sin(Math.PI * p) * 80;
          S.ang += 8 * dt;
          break;
        }
        case 'rain': {
          S.z = 240 * (1 - S.t / S.life);
          break;
        }
        case 'beam': {
          S.x = H.x; S.y = H.y;
          if (S.vang) { S.ang += S.vang * dt; beamHit(R, S, w, false); }
          break;
        }
        case 'chain': break;
        case 'nova': {
          S.x = H.x; S.y = H.y;
          S.rPrev = S.r; S.r = Math.min(S.maxR, S.r + S.vang * dt);
          const n = query(R, S.x, S.y, S.r, q);
          for (let k = 0; k < n; k++) {
            const E = en[q[k]];
            const dx = E.x - S.x, dy = E.y - S.y, d = Math.sqrt(dx * dx + dy * dy);
            if (d + E.r < S.rPrev - 4) continue; // already inside the ring
            if (E.wcd[w.slot] > R.t) continue;
            E.wcd[w.slot] = R.t + 0.2;
            hitEnemy(R, E, S.dmg, w, dx / (d || 1), dy / (d || 1), S.knock, 0);
            if (w.e.stun) stunEnemy(E, w.e.stun);
          }
          if (S.r >= S.maxR) dead = true;
          break;
        }
        case 'summon': if (S.sup) updateClone(R, S, dt); else updateSummon(R, S, w, dt); break;
        case 'superbolt': dead = updateBolt(R, S, dt); break;
        case 'whip': {
          if (!S.done) { S.done = true; whipHit(R, S, w); }
          S.x = H.x; S.y = H.y;
          break;
        }
        case 'mine': {
          if (S.armed > 0) { S.armed -= dt; break; }
          if (S.vang > 0) {
            S.rt -= dt;
            if (!S.target || S.target.dead || S.rt <= 0) { S.rt = 0.3; S.target = nearest(R, S.x, S.y, 220, -1); }
            const T = S.target;
            if (T && !T.dead) { const dx = T.x - S.x, dy = T.y - S.y, d = Math.sqrt(dx * dx + dy * dy) || 1; S.x += dx / d * S.vang * dt; S.y += dy / d * S.vang * dt; }
          }
          if (query(R, S.x, S.y, S.r, q) > 0) {
            const e = w.e;
            splash(R, S.x, S.y, S.maxR, S.dmg, w, S.knock, { stun: e.stun });
            ev(R, { type: 'boom', x: S.x, y: S.y, r: S.maxR, weapon: w.id });
            dead = true;
          }
          break;
        }
        case 'eshot': {
          S.x += S.vx * dt; S.y += S.vy * dt;
          const dx = S.x - H.x, dy = S.y - H.y, rr = S.r + HERO_R;
          if (dx * dx + dy * dy < rr * rr) { hurtHero(R, S.dmg, S.move ? BOSS_MOVES[S.move].src : S.boss ? 'bossshot' : 'shot'); dead = true; }
          break;
        }
        // ---------------- map weapons (v4) ----------------
        case 'turret': {
          S.armed -= R.rageT > 0 ? dt * RAGE_RATE : dt;
          if (S.armed > 0) break;
          const e = w.e, T = nearest(R, S.x, S.y, e.range, -1);
          if (!T) { S.armed = 0.2; break; }
          S.armed = e.tick;
          const a0 = Math.atan2(T.y - S.y, T.x - S.x), nb = e.burst || 1, spr = e.spread || 0.3;
          S.ang = a0;
          for (let k = 0; k < nb; k++) {
            const a = a0 + (nb > 1 ? (k / (nb - 1) - 0.5) * spr : 0), P = newShot(R, 'projectile', w);
            P.x = S.x; P.y = S.y; P.vx = Math.cos(a) * e.speed; P.vy = Math.sin(a) * e.speed; P.ang = a; P.r = 7 * e.area;
            P.life = e.range / e.speed * 1.25; P.dmg = e.dmg; P.pierce = e.pierce; P.knock = e.knock; P.glyph = w.glyph2; P.glyph2 = '';
          }
          break;
        }
        case 'sweep': {
          const e = w.e;
          S.x = H.x; S.y = H.y; S.ang += S.vang * dt;
          const c = Math.cos(S.ang), s = Math.sin(S.ang), half = S.len / 2;
          const n = query(R, H.x + c * half, H.y + s * half, half + S.wid, R._q2);
          for (let k = 0; k < n; k++) {
            const E = en[R._q2[k]];
            if (E.wcd[w.slot] > R.t) continue;
            const dx = E.x - H.x, dy = E.y - H.y, u = dx * c + dy * s;
            if (u < -E.r || u > S.len + E.r || Math.abs(-dx * s + dy * c) > S.wid / 2 + E.r) continue;
            E.wcd[w.slot] = R.t + e.hitCd;
            const l = Math.sqrt(dx * dx + dy * dy) || 1;
            hitEnemy(R, E, S.dmg, w, dx / l, dy / l, S.knock, 0);
            if (e.slow) slowEnemy(E, e.slow, 1.2);
            if (e.stun) stunEnemy(E, e.stun);
          }
          break;
        }
        case 'ricochet': {
          const e = w.e;
          S.x += S.vx * dt; S.y += S.vy * dt; S.ang += 10 * dt;
          const hw = R.view.w / 2 - S.r, hh = R.view.h / 2 - S.r, ox = S.x - H.x, oy = S.y - H.y;
          let bounced = false;
          if (S.n > 0 && ((ox > hw && S.vx > 0) || (ox < -hw && S.vx < 0))) { S.vx = -S.vx; bounced = true; }
          if (S.n > 0 && ((oy > hh && S.vy > 0) || (oy < -hh && S.vy < 0))) { S.vy = -S.vy; bounced = true; }
          if (bounced) S.n--;
          else if (S.n <= 0 && (Math.abs(ox) > hw + 120 || Math.abs(oy) > hh + 120)) { dead = true; break; }
          const n = query(R, S.x, S.y, S.r, q);
          for (let k = 0; k < n; k++) {
            const E = en[q[k]];
            if (E.wcd[w.slot] > R.t) continue;
            E.wcd[w.slot] = R.t + e.hitCd;
            const sp = Math.sqrt(S.vx * S.vx + S.vy * S.vy) || 1;
            hitEnemy(R, E, S.dmg, w, S.vx / sp, S.vy / sp, S.knock, 0);
          }
          break;
        }
        case 'geyser': {
          const e = w.e;
          if (S.armed > 0) {
            S.armed -= dt;
            if (S.armed > 0) break;
            const n = splash(R, S.x, S.y, S.r, S.dmg, w, S.knock, null), lift = e.lift || 0.5;
            for (let k = 0; k < n; k++) { const E = en[R._q2[k]]; if (!E.dead && !E.boss) { if (E.lift < lift) E.lift = lift; stunEnemy(E, lift); } }
            ev(R, { type: 'boom', x: S.x, y: S.y, r: S.r, weapon: w.id });
            S.z = 140; S.tickT = e.tick || 0.4;
            break;
          }
          if (S.z > 0) S.z = Math.max(0, S.z - 260 * dt);
          break;
        }
        case 'trail': {
          const e = w.e, n = query(R, S.x, S.y, S.r, q);
          for (let k = 0; k < n; k++) {
            const E = en[q[k]];
            if (E.wcd[w.slot] > R.t) continue;
            E.wcd[w.slot] = R.t + e.tick;
            hitFrom(R, E, S.dmg, w, S.x, S.y, S.knock, 0);
            if (e.slow) slowEnemy(E, e.slow, e.tick + 0.3);
          }
          break;
        }
        case 'tether': {
          const e = w.e;
          let T = S.target;
          S.x = H.x; S.y = H.y;
          if (!T || T.dead || T.uid !== S.tu) { // the foe died: the link hops to the nearest foe in range
            T = S.target = nearest(R, H.x, H.y, e.range * Math.sqrt(e.area), -1);
            if (!T) { dead = true; break; }
            S.tu = T.uid;
          }
          const dx = H.x - T.x, dy = H.y - T.y, d = Math.sqrt(dx * dx + dy * dy) || 1;
          if (d > e.range * 1.6) { dead = true; break; }
          if (S.vang > 0 && !T.boss && d > T.r + 30) { const m = Math.min(d - T.r - 30, S.vang * dt); T.x += dx / d * m; T.y += dy / d * m; }
          S.tx = T.x; S.ty = T.y;
          S.tickT -= dt;
          if (S.tickT <= 0) {
            S.tickT += e.tick;
            hitFrom(R, T, S.dmg, w, H.x, H.y, 0, 0);
            if (e.slow && !T.dead) slowEnemy(T, e.slow, e.tick + 0.3);
            if (e.heal) healHero(R, e.heal);
          }
          break;
        }
        // ---------------- v6 reworked map weapons ----------------
        case 'decoy': {
          if (S.phase !== 0) break;
          const e = w.e;
          S.tickT -= dt;
          if (S.tickT <= 0) {
            S.tickT += e.tick;
            const n = query(R, S.x, S.y, S.len, R._q2), nip = S.r + 6;
            for (let k = 0; k < n; k++) {
              const E = en[R._q2[k]];
              taunt(E, S.x, S.y, e.tick + 0.2);
              const dx = E.x - S.x, dy = E.y - S.y, rr = nip + E.r;
              if (dx * dx + dy * dy < rr * rr) hitFrom(R, E, S.dmg * e.nip, w, S.x, S.y, 0.3, 0); // foes crowding it get price-tagged
            }
          }
          if (S.t >= S.life - DECOY_POP) { // burst
            S.phase = 1;
            splash(R, S.x, S.y, S.maxR, S.dmg, w, S.knock, null);
            ev(R, { type: 'boom', x: S.x, y: S.y, r: S.maxR, weapon: w.id });
            for (let k = 0; k < S.n; k++) { // evolution: a ring of razor price tags
              const a = k / S.n * TAU + 0.2, P = newShot(R, 'spread', w);
              P.x = S.x; P.y = S.y; P.vx = Math.cos(a) * 340; P.vy = Math.sin(a) * 340; P.ang = a; P.r = 7 * e.area; P.life = 0.6;
              P.dmg = S.dmg * 0.45; P.pierce = 3; P.knock = 0.8; P.glyph = w.glyph2; P.glyph2 = '';
            }
          }
          break;
        }
        case 'cone': {
          const e = w.e;
          S.x = H.x; S.y = H.y;
          S.tickT -= dt;
          if (S.tickT <= 0) {
            S.tickT += e.tick;
            const c = Math.cos(S.ang), s = Math.sin(S.ang), n = query(R, H.x + c * S.len * 0.5, H.y + s * S.len * 0.5, S.len * 0.68, R._q2);
            for (let k = 0; k < n; k++) {
              const E = en[R._q2[k]];
              if (coneDepth(H.x, H.y, S.ang, S.wid, S.len, E.x, E.y) <= -E.r) continue;
              hitFrom(R, E, S.dmg, w, H.x, H.y, S.knock, 0);
              if (e.slow && !E.dead) slowEnemy(E, e.slow, e.tick + 0.35);
            }
          }
          break;
        }
        case 'serpent': updateSerpent(R, S, w, dt); break;
        case 'grab': {
          const e = w.e;
          let T = S.target;
          if (T && (T.dead || T.uid !== S.tu)) T = S.target = null;
          if (S.t < GRAB_DOWN) { // the claw drops onto its foe
            if (T) { S.x = S.sx = T.x; S.y = S.sy = T.y; }
            S.z = GRAB_Z * (1 - S.t / GRAB_DOWN);
            if (S.t + dt >= GRAB_DOWN) { // grabbed: pick where to spike it (another foe nearby, else away from the hero)
              const O = nearestOther(R, S.x, S.y, 200, T ? T.uid : -1);
              if (O) { S.tx = O.x; S.ty = O.y; }
              else { const dx = S.x - H.x, dy = S.y - H.y, d = Math.sqrt(dx * dx + dy * dy) || 1; S.tx = S.x + dx / d * 70; S.ty = S.y + dy / d * 70; }
              if (T && T.boss) { S.tx = T.x; S.ty = T.y; } // bosses are too heavy to lift: it slams them where they stand
            }
          } else if (S.phase === 0) { // haul it over and up
            const p = Math.min(1, (S.t - GRAB_DOWN) / (GRAB_UP - GRAB_DOWN));
            if (T && T.boss) { S.x = T.x; S.y = T.y; } else { S.x = S.sx + (S.tx - S.sx) * p; S.y = S.sy + (S.ty - S.sy) * p; }
            S.z = Math.sin(Math.PI * p) * 70;
            if (T && !T.boss) { T.x = S.x; T.y = S.y; T.kx = 0; T.ky = 0; if (T.stunT < 0.15) T.stunT = 0.15; }
            if (p >= 1) { // slam
              S.phase = 1; S.z = 0;
              if (T) hitFrom(R, T, S.dmg * e.drop, w, S.x, S.y - 1, 0, 0);
              _xOpt.stun = e.stun || 0; _xOpt.slow = 0;
              splash(R, S.x, S.y, S.maxR, S.dmg, w, S.knock, _xOpt);
              ev(R, { type: 'boom', x: S.x, y: S.y, r: S.maxR, weapon: w.id });
              if (e.zap) zapChain(R, w, S.x, S.y, e.zap | 0, S.dmg * 0.6);
            }
          }
          break;
        }
        case 'skip': {
          const e = w.e, hopT = S.vang;
          S.rt += dt;
          const p = Math.min(1, S.rt / hopT);
          S.x = S.sx + (S.tx - S.sx) * p; S.y = S.sy + (S.ty - S.sy) * p; S.z = Math.sin(Math.PI * p) * Math.max(8, (S.done ? 16 : 26) - 5 * S.i);
          if (p < 1) break;
          splash(R, S.x, S.y, S.maxR, S.dmg, w, S.knock, null); // sizzle
          ev(R, { type: 'boom', x: S.x, y: S.y, r: S.maxR, weapon: w.id });
          S.i++; S.rt = 0;
          if (S.i >= S.n) { // last hop
            if (e.split && !S.done) for (let c = 0; c < e.split; c++) { // evolution: it shatters into smaller skipping stones
              const C = newShot(R, 'skip', w);
              startSkip(C, S.x, S.y, S.ang + (c - (e.split - 1) / 2) * 0.9, S.len * 0.8, hopT * 0.85, 2);
              C.done = true; C.r = S.r * 0.7; C.maxR = S.maxR * 0.75; C.dmg = S.dmg * 0.6; C.knock = S.knock * 0.7;
            }
            dead = true; break;
          }
          const T = nearest(R, S.x, S.y, S.len * 2.2, -1);
          if (T) { const a = Math.atan2(T.y - S.y, T.x - S.x); if (Math.abs(angNorm(a - S.ang)) < 1.6) S.ang = a; }
          S.sx = S.x; S.sy = S.y; S.tx = S.x + Math.cos(S.ang) * S.len; S.ty = S.y + Math.sin(S.ang) * S.len;
          break;
        }
        case 'vortex': {
          S.ang += 4 * dt;
          if (S.phase !== 0) break;
          const e = w.e;
          const n = query(R, S.x, S.y, S.r, R._q2), pull = e.pull * dt;
          for (let k = 0; k < n; k++) {
            const E = en[R._q2[k]];
            if (E.boss) continue;
            const dx = S.x - E.x, dy = S.y - E.y, d = Math.sqrt(dx * dx + dy * dy);
            if (d > 6) { const m = Math.min(d - 4, pull) / d; E.x += (dx - dy * 0.45) * m; E.y += (dy + dx * 0.45) * m; }
            slowEnemy(E, e.slow, 0.4);
          }
          if (S.t >= S.life - VORTEX_ZAP) { // zap everything caught
            S.phase = 1;
            _xOpt.stun = e.stun || 0; _xOpt.slow = 0;
            splash(R, S.x, S.y, S.r, S.dmg, w, S.knock, _xOpt);
            ev(R, { type: 'boom', x: S.x, y: S.y, r: S.r, weapon: w.id });
            if (S.n > 0) { // evolution: the UFO hops on to the next crowd
              const T = farFoe(R, S.x, S.y, 300, S.r);
              if (T) spawnVortex(R, w, T.x, T.y, S.n - 1, 0.2);
            }
          }
          break;
        }
        case 'orb': { // slow homing boss orb (vang = turn rate, len = speed)
          const want = Math.atan2(H.y - S.y, H.x - S.x);
          let da = want - S.ang; while (da > Math.PI) da -= TAU; while (da < -Math.PI) da += TAU;
          const mx = S.vang * dt; S.ang += da > mx ? mx : da < -mx ? -mx : da;
          S.vx = Math.cos(S.ang) * S.len; S.vy = Math.sin(S.ang) * S.len;
          S.x += S.vx * dt; S.y += S.vy * dt;
          const dx = S.x - H.x, dy = S.y - H.y, rr = S.r + HERO_R;
          if (dx * dx + dy * dy < rr * rr) { hurtHero(R, S.dmg, BOSS_MOVES.homing.src); dead = true; }
          break;
        }
        case 'puddle': { // boss trail puddle: harmless while forming (armed > 0), then hurts a hero standing in it
          if (S.armed > 0) { S.armed -= dt; break; }
          const dx = S.x - H.x, dy = S.y - H.y, rr = S.r + PUDDLE_PAD;
          if (dx * dx + dy * dy < rr * rr) hurtHero(R, S.dmg, BOSS_MOVES.trail.src);
          break;
        }
      }
      if (dead || R.over) {
        if (dead) {
          if (S.kind === 'spread' && w && S.gen === w.gen && w.e.puddle > 0) pukePuddle(R, S, w); // Drunk White Girl's splats
          sh[i] = sh[sh.length - 1]; sh.pop(); S.target = null; S.w = null; R._spool.push(S); i--;
        }
        if (R.over) return;
      }
    }
  }
  function landSplash(R, S) {
    const w = S.w; if (!w) return;
    const e = w.e;
    splash(R, S.x, S.y, S.r, S.dmg, w, S.knock, null);
    ev(R, { type: 'boom', x: S.x, y: S.y, r: S.r, weapon: w.id });
    if (S.kind === 'lob' && e.fire) {
      const Z = newShot(R, 'zone', w);
      Z.fire = true; Z.x = S.x; Z.y = S.y; Z.r = S.r * 0.8; Z.life = 2 * (1 + R.st.duration); Z.dmg = e.fire * (1 + R.st.might) * R.lvlDmg; Z.tickT = 0.2;
      Z.color = '#ff6a00';
    }
  }
  // claw machine: a link that runs its full length slams its foe down in a stunning burst
  // hot stone / its evolution (fire) and Drunk White Girl (puddles): the oldest lingering zones of a slot burn out early so
  // at most `keep` stay on screen (fill rate on phones)
  const PUKE_CAP = 10;
  function capZones(R, w, keep, fire) {
    const sh = R.shots;
    for (;;) {
      let n = 0, old = null;
      for (let i = 0; i < sh.length; i++) {
        const Z = sh[i];
        if (Z.kind !== 'zone' || Z.fire !== fire || Z.w !== w || Z.t >= Z.life) continue;
        n++; if (!old || Z.t > old.t) old = Z;
      }
      if (n <= keep || !old) return;
      old.life = old.t; // expires on its next update
    }
  }
  // a spread blob with a puddle stat leaves a small slowing zone where it ends (hits like the slot's zone: dmg * puddle per tick)
  function pukePuddle(R, S, w) {
    const e = w.e;
    capZones(R, w, PUKE_CAP - 1, false);
    const Z = newShot(R, 'zone', w);
    if (!Z.w) return;
    Z.x = S.x; Z.y = S.y; Z.r = (e.radius || 24) * e.area; Z.life = (e.pdur || 1.5) * (1 + R.st.duration); Z.dmg = S.dmg * e.puddle; Z.tickT = 0.15;
  }
  // a projectile of a weapon with a burn stat (Donald Rump's fireballs) splashes 35% of its damage around the foe it hits
  function burnSplash(R, E, S, w) {
    const r = w.e.burn * w.e.area;
    splash(R, E.x, E.y, r, S.dmg * 0.35, w, 0.4, null);
    if (R.recordEvents && w.evo) ev(R, { type: 'boom', x: E.x, y: E.y, r, weapon: w.id });
  }
  const _xOpt = { stun: 0, slow: 0 };
  // the nearest live foe to (x,y) within r other than uid
  function nearestOther(R, x, y, r, uid) { return nearest(R, x, y, r, uid); }
  // a random foe within r of (x,y) but outside the inner radius `minR` (falls back to any foe in r)
  function farFoe(R, x, y, r, minR) {
    const n = query(R, x, y, r, R._q), en = R.enemies, off = (rnd(R) * (n || 1)) | 0;
    for (let k = 0; k < n; k++) { const E = en[R._q[(k + off) % n]], dx = E.x - x, dy = E.y - y; if (dx * dx + dy * dy > minR * minR) return E; }
    return null;
  }
  // a lightning chain of weapon w from (x,y) through up to `jumps` foes (an ordinary 'chain' shot of the slot)
  function zapChain(R, w, x, y, jumps, dmg) {
    let T = nearest(R, x, y, 160, -1);
    if (!T) return;
    const S = newShot(R, 'chain', w), pts = S.pts, hit = R._hit;
    S.life = 0.3; S.x = x; S.y = y;
    let np = 0, nh = 0;
    pts[np++] = x; pts[np++] = y;
    for (let k = 0; k < jumps && T; k++) {
      pts[np++] = T.x; pts[np++] = T.y; hit[nh++] = T.uid;
      hitFrom(R, T, dmg, w, pts[np - 4], pts[np - 3], 0.3, 0);
      if (np >= pts.length - 2 || nh >= hit.length) break;
      const q = query(R, T.x, T.y, 150, R._q);
      let best = null, bd = Infinity;
      for (let j = 0; j < q; j++) {
        const O = R.enemies[R._q[j]];
        let seen = false;
        for (let h = 0; h < nh; h++) if (hit[h] === O.uid) { seen = true; break; }
        if (seen) continue;
        const dx = O.x - T.x, dy = O.y - T.y, dd = dx * dx + dy * dy;
        if (dd < bd) { bd = dd; best = O; }
      }
      T = best;
    }
    S.n = np >> 1;
  }
  // Pixel Snake: the head hunts the nearest foe near the hero (leashed to the hero), the body follows; every part bonks.
  // A kill by the snake adds a segment (up to maxR). Evolution (clear): at full length every segment explodes, back to S.i.
  function updateSerpent(R, S, w, dt) {
    const H = R.hero, e = w.e, en = R.enemies, q = R._q, pts = S.pts;
    S.rt -= dt;
    let T = S.target;
    if (T && (T.dead || T.uid !== S.tu)) T = S.target = null;
    if (S.rt <= 0 || !T) {
      S.rt = 0.35; T = S.target = null;
      const N = nearest(R, S.x, S.y, 240, -1);
      if (N) { const dx = N.x - H.x, dy = N.y - H.y; if (dx * dx + dy * dy < e.range * e.range) { T = S.target = N; S.tu = N.uid; } }
    }
    const hx = S.x - H.x, hy = S.y - H.y, h2 = hx * hx + hy * hy;
    if (h2 > (e.range + 420) * (e.range + 420)) { // left far behind (dash, revive shove): pop back next to the hero
      S.x = H.x; S.y = H.y; for (let k = 0; k < S.n; k++) { pts[2 * k] = H.x; pts[2 * k + 1] = H.y; }
    }
    let tx, ty;
    if (T && h2 < (e.range + 120) * (e.range + 120)) { tx = T.x; ty = T.y; }
    else { const a = R.t * 1.3 + w.slot; tx = H.x + Math.cos(a) * 80; ty = H.y + Math.sin(a) * 80; }
    const da = angNorm(Math.atan2(ty - S.y, tx - S.x) - S.ang), mx = e.turn * dt;
    S.ang += da > mx ? mx : da < -mx ? -mx : da;
    const sp = e.speed * dt;
    S.x += Math.cos(S.ang) * sp; S.y += Math.sin(S.ang) * sp;
    const gap = S.r * 1.5;
    let px = S.x, py = S.y;
    for (let k = 0; k < S.n; k++) {
      let sx = pts[2 * k], sy = pts[2 * k + 1];
      const dx = px - sx, dy = py - sy, d = Math.sqrt(dx * dx + dy * dy);
      if (d > gap) { sx = px - dx / d * gap; sy = py - dy / d * gap; pts[2 * k] = sx; pts[2 * k + 1] = sy; }
      px = sx; py = sy;
    }
    // bonks: the head, then every segment (one hit per foe per tick across the whole snake)
    for (let k = -1; k < S.n; k++) {
      const bx = k < 0 ? S.x : pts[2 * k], by = k < 0 ? S.y : pts[2 * k + 1];
      const n = query(R, bx, by, k < 0 ? S.r : S.r * 0.85, q);
      for (let j = 0; j < n; j++) {
        const E = en[q[j]];
        if (E.dead || E.wcd[w.slot] > R.t) continue;
        E.wcd[w.slot] = R.t + e.tick;
        hitFrom(R, E, S.dmg, w, bx, by, S.knock, 0);
        if (E.dead && S.n < S.maxR) { // it grows
          const lx = S.n ? pts[2 * S.n - 2] : S.x, ly = S.n ? pts[2 * S.n - 1] : S.y;
          pts[2 * S.n] = lx; pts[2 * S.n + 1] = ly; S.n++;
        }
      }
    }
    if (e.clear && S.n >= S.maxR) { // line clear!
      for (let k = 0; k < S.n; k++) splash(R, pts[2 * k], pts[2 * k + 1], 44 * e.area, S.dmg * e.clear, w, 1, null);
      ev(R, { type: 'boom', x: S.x, y: S.y, r: 44 * e.area, weapon: w.id }, 1);
      S.n = S.i;
    }
  }
  function updateSummon(R, S, w, dt) {
    const H = R.hero, e = w.e;
    S.rt -= dt;
    if (S.armed > 0) S.armed -= R.rageT > 0 ? dt * RAGE_RATE : dt;
    let T = S.target;
    if (T && (T.dead || T.uid !== S.tu)) T = S.target = null;
    if (S.rt <= 0) {
      S.rt = 0.3;
      const N = nearest(R, S.x, S.y, 220, -1);
      if (N) { const dx = N.x - H.x, dy = N.y - H.y; if (dx * dx + dy * dy < e.range * e.range) { T = S.target = N; S.tu = N.uid; } }
    }
    let tx, ty;
    if (T) { tx = T.x; ty = T.y; }
    else { const a = R.t * 1.4 + S.i / S.n * TAU; tx = H.x + Math.cos(a) * 42; ty = H.y + Math.sin(a) * 42; }
    const dx = tx - S.x, dy = ty - S.y, d = Math.sqrt(dx * dx + dy * dy) || 1;
    const hx = S.x - H.x, hy = S.y - H.y;
    if (hx * hx + hy * hy > (e.range + 160) * (e.range + 160)) { S.x = H.x; S.y = H.y; S.target = null; return; }
    const reach = T ? T.r + S.r : 4;
    if (d > reach) { const sp = Math.min(d - reach + 1, e.speed * dt * (T ? 1 : 1.2)); S.x += dx / d * sp; S.y += dy / d * sp; S.vx = dx / d; }
    S.ang = S.vx < 0 ? Math.PI : 0;
    if (T && d <= reach + 4 && S.armed <= 0) {
      S.armed = e.cd;
      hitFrom(R, T, S.dmg, w, S.x, S.y, S.knock, 0);
      if (e.splash) {
        const n = query(R, T.x, T.y, e.splash * e.area, R._q2);
        for (let k = 0; k < n; k++) { const O = R.enemies[R._q2[k]]; if (O !== T) hitFrom(R, O, S.dmg * 0.5, w, T.x, T.y, S.knock, 0); }
      }
    }
  }

  // ---------------------------------------------------------------- gems + pickups
  function updateGems(R, dt) {
    const H = R.hero, g = R.gems, mr = R.magnetR, mr2 = mr * mr, growth = 1 + R.st.growth;
    for (let i = 0; i < g.length; i++) {
      const G = g[i];
      const dx = H.x - G.x, dy = H.y - G.y, d2 = dx * dx + dy * dy;
      G.t += dt;
      if (!G.fly && d2 < mr2) G.fly = 1;
      else if (!G.fly && G.t > GEM_DRIFT_T && d2 < 700 * 700) { // old gems slowly drift in
        const d = Math.sqrt(d2) || 1, sp = Math.min(d, (30 + 15 * (G.t - GEM_DRIFT_T)) * dt);
        G.x += dx / d * sp; G.y += dy / d * sp;
      }
      if (G.fly) {
        G.fly += dt * 3;
        const d = Math.sqrt(d2) || 1, sp = Math.min(d, (220 + 380 * G.fly) * dt);
        G.x += dx / d * sp; G.y += dy / d * sp;
        if (d < 18) {
          H.xp += G.v * growth;
          if (R.perks.sugarT > 0) R.perks.sugarLeft = R.perks.sugarT; // Sugar Rush
          g[i] = g[g.length - 1]; g.pop(); i--; R._gpool.push(G);
        }
      }
    }
    // merge distant gems when there are too many
    R._mergeT -= dt;
    if (R._mergeT <= 0 && g.length > 220) {
      R._mergeT = 1;
      let sum = 0, mx = 0, my = 0, cnt = 0;
      for (let i = 0; i < g.length; i++) {
        const G = g[i];
        if (G.fly) continue;
        const dx = G.x - H.x, dy = G.y - H.y;
        if (dx * dx + dy * dy > 520 * 520) {
          if (!cnt) { mx = G.x; my = G.y; }
          sum += G.v; cnt++;
          g[i] = g[g.length - 1]; g.pop(); i--; R._gpool.push(G);
        }
      }
      if (cnt) { const M = dropGem(R, mx, my, sum); M.size = 3; M.merged = cnt; }
      if (g.length > 300) { // still too many: fold the oldest into one
        let s2 = 0; const k = g.length - 250;
        for (let i = 0; i < k; i++) s2 += g[i].v;
        const G0 = g[0], gx = G0.x, gy = G0.y;
        for (let i = 0; i < k; i++) R._gpool.push(g[i]);
        g.splice(0, k);
        const M = dropGem(R, gx, gy, s2); M.size = 3; M.merged = k;
      }
    }
    while (H.xp >= H.xpNext) {
      H.xp -= H.xpNext; H.level++; H.xpNext = xpFor(H.level); R.levelQueue++;
      ev(R, { type: 'levelup', level: H.level }, 1);
    }
    // pickups
    const P = R.pickups;
    for (let i = 0; i < P.length; i++) {
      const p = P[i];
      p.t += dt;
      const dx = H.x - p.x, dy = H.y - p.y, d2 = dx * dx + dy * dy;
      const grab = p.kind === 'chest' ? 30 : 26 + (p.kind === 'coin' ? mr * 0.5 : 0);
      if (p.kind === 'coin' && d2 < grab * grab * 4) { const d = Math.sqrt(d2) || 1, sp = Math.min(d, 400 * dt); p.x += dx / d * sp; p.y += dy / d * sp; }
      if (d2 < grab * grab) {
        P[i] = P[P.length - 1]; P.pop(); i--;
        collectPickup(R, p);
      }
    }
  }
  function collectPickup(R, p) {
    const H = R.hero;
    ev(R, { type: 'pickup', kind: p.kind, x: p.x, y: p.y, v: p.v });
    switch (p.kind) {
      case 'heal': healHero(R, H.max * 0.25 * (1 + R.perks.snackHeal)); break;
      case 'magnet': for (let i = 0; i < R.gems.length; i++) R.gems[i].fly = 1; break;
      case 'coin': H.gold += p.v || 1; break;
      case 'chest': R.chestQueue++; ev(R, { type: 'chest' }, 1); break;
      case 'bomb': {
        const hw = R.view.w / 2 + 20, hh = R.view.h / 2 + 20, en = R.enemies;
        for (let i = 0; i < en.length; i++) {
          const E = en[i]; if (E.dead) continue;
          if (Math.abs(E.x - H.x) > hw || Math.abs(E.y - H.y) > hh) continue;
          if (E.boss) hitEnemy(R, E, E.max * 0.05, null, 0, 0, 0, -1);
          else { E.hp = 0; killEnemy(R, E, true); }
        }
        break;
      }
    }
  }

  // ---------------------------------------------------------------- combo
  // milestones fire on every streak (UI juice); each milestone's gold is paid once per run
  function comboKill(R) {
    if (R.t - R.comboAt > COMBO_GAP) { R.combo = 0; R._comboIdx = 0; }
    R.combo++; R.comboAt = R.t;
    if (R.combo > R.comboBest) R.comboBest = R.combo;
    const i = R._comboIdx;
    if (i < COMBO_N.length && R.combo >= COMBO_N[i]) {
      const gold = i >= R._comboPaid ? COMBO_GOLD[i] : 0;
      R._comboIdx++;
      if (gold) { R._comboPaid = i + 1; R.hero.gold += gold; }
      ev(R, { type: 'combo', n: COMBO_N[i], gold }, 1);
    }
  }

  // ---------------------------------------------------------------- piggy bandit
  function spawnPiggy(R) {
    if (R.over || (R.piggy && !R.piggy.dead) || R.enemies.length >= MAXE) return null;
    const H = R.hero, m = R.t / 60, a = rnd(R) * TAU, c = Math.cos(a), s = Math.sin(a);
    // inside the view, near its edge, so the player sees it bolt
    const k = Math.min((R.view.w / 2) / Math.abs(c || 1e-6), (R.view.h / 2) / Math.abs(s || 1e-6)) * 0.78;
    const E = newEnemy(R);
    E.id = 'piggy'; E.name = 'Piggy Bandit'; E.piggy = true; E.x = H.x + c * k; E.y = H.y + s * k;
    E.hp = E.max = PIGGY_HP * hpScale(m) * (1 + (R.S.hp - 1) * stageRamp(m));
    E.speed = 110; E.dmg = 0; E.xp = 10; E.size = 40; E.r = E.size / 3; E.life = PIGGY_LIFE; E.zig = rnd(R) * TAU; E.tint = null;
    R.enemies.push(E);
    R.piggy = E; R.stats.piggySpawns++;
    ev(R, { type: 'piggy', x: E.x, y: E.y }, 1);
    return E;
  }
  function piggyEscape(R, E) {
    killEnemy(R, E, false);
    if (R.piggy === E) R.piggy = null;
    R.stats.piggyEscapes++;
    ev(R, { type: 'piggyEscape', x: E.x, y: E.y }, 1);
  }
  function piggyLoot(R, E) {
    if (R.piggy === E) R.piggy = null;
    R.stats.piggies++;
    const n = PIGGY_COINS + ((rnd(R) * PIGGY_COINS_RND) | 0);
    for (let i = 0; i < n; i++) {
      const a = rnd(R) * TAU, d = 20 + rnd(R) * 100;
      addPickup(R, 'coin', E.x + Math.cos(a) * d, E.y + Math.sin(a) * d, 1, true);
    }
    addPickup(R, 'chest', E.x, E.y);
    ev(R, { type: 'piggyLoot', x: E.x, y: E.y, coins: n, gold: n }, 1);
  }

  // ---------------------------------------------------------------- supers
  // charge per ordinary kill, scaled down as the kill rate climbs so a super is ready every ~35-50 s all run long
  function killCharge(m) { return 0.0039 / (1 + 0.62 * m + 0.045 * m * m + 0.004 * m * m * m); }
  function addCharge(R, v) {
    const H = R.hero;
    if (H.superReady || R._sup || R.over || !(v > 0)) return;
    H.superCharge += v * (1 + R.perks.overtime);
    if (H.superCharge >= 1) {
      H.superCharge = 1; H.superReady = true;
      if (R.stats.superFirst < 0) R.stats.superFirst = R.t;
      ev(R, { type: 'superReady' }, 1);
    }
  }
  function superDmg(R) {
    const m = R.t / 60;
    return SUPER_K * hpScale(m) * R.superInfo.power * R.lvlDmg * (1 + R.st.might);
  }
  function superHit(R, E, mult, fx, fy, knock) {
    const d = R._supD * mult;
    if (E.boss) { // bosses take less, and one super can only take SUPER_BOSS_CAP of a boss's max HP (no crits, /1.1 for the roll)
      const b = Math.min(d * SUPER_BOSS, (E.max * SUPER_BOSS_CAP - R._supBoss) / 1.1);
      if (b < 1) return 0;
      const got = hitFrom(R, E, b, R._supW, fx, fy, knock, -1);
      R._supBoss += got;
      return got;
    }
    return hitFrom(R, E, d, R._supW, fx, fy, knock, 0);
  }
  const onScreen = (R, E, pad) => Math.abs(E.x - R.hero.x) < R.view.w / 2 + pad && Math.abs(E.y - R.hero.y) < R.view.h / 2 + pad;
  // hit everything within r of (x,y) once per stamp
  function ringHit(R, x, y, r, stamp, mult, knock) {
    const n = query(R, x, y, r, R._q2), en = R.enemies;
    let hit = 0;
    for (let k = 0; k < n; k++) {
      const E = en[R._q2[k]];
      if (E.dead || E.wcd[SUP_SLOT] === stamp) continue;
      E.wcd[SUP_SLOT] = stamp; hit++;
      superHit(R, E, mult, x, y, knock);
    }
    return hit;
  }
  function clearEshots(R, x, y, r) {
    const sh = R.shots;
    for (let i = 0; i < sh.length; i++) {
      const S = sh[i]; if (!S.hostile) continue;
      const dx = S.x - x, dy = S.y - y;
      if (dx * dx + dy * dy < r * r) S.life = 0;
    }
  }
  function useSuper(R) {
    if (!R || R.over || R.pending || R._sup || !R.hero.superReady) return false;
    const H = R.hero, info = R.superInfo, type = info.type, hw = R.view.w / 2, hh = R.view.h / 2;
    const SR = Math.sqrt(hw * hw + hh * hh) + 30; // reaches every corner of the view
    H.superCharge = 0; H.superReady = false;
    R.supersUsed++;
    R._supD = superDmg(R); R._supBoss = 0;
    gridBuild(R);
    const f = { kind: 'super', type, x: H.x, y: H.y, t: 0, life: 1, r: 0, color: info.color, name: info.name, heroId: R.heroId,
      follow: false, maxR: 0, ring: 0, n: 0, pts: null, pull: 0, blastR: 0, r0: 0, w: R.view.w, h: R.view.h };
    const P = { type, t: 0, dur: 0, f, stamp: ++R._stamp, stamp2: 0, ringR: 0, ringMult: 0, k: 0, on: false, left: 0, dx: 0, dy: 0,
      ph: 0, acc: 0, n: 0, cx: 0, cy: 0, blasted: false, tick: 0, ringX: H.x, ringY: H.y, ringT0: 0, ringStamp: 0 };
    P.ringStamp = P.stamp;
    R._sup = P;
    const en = R.enemies;
    switch (type) {
      case 'nova':
        f.life = 0.9; f.maxR = SR; P.dur = RING_T * 1.6; P.ringR = SR; P.ringMult = 2.2;
        clearEshots(R, H.x, H.y, SR);
        break;
      case 'dash':
        f.life = 1.3; f.pts = new Float32Array(2 * (DASH_N + 1)); f.pts[0] = H.x; f.pts[1] = H.y; f.n = 1; f.r = DASH_W; f.maxR = SR;
        P.dur = 9; // ends after the last dash
        startDash(R, P);
        break;
      case 'freeze':
        f.life = FREEZE_T + 0.3; f.r = SR; P.dur = FREEZE_T;
        freezeSweep(R, P, 1.4);
        clearEshots(R, H.x, H.y, SR);
        break;
      case 'barrage':
        f.life = BARRAGE_T + 0.3; f.follow = true; f.n = BARRAGE_N; P.dur = BARRAGE_T; P.n = BARRAGE_N; P.acc = 6;
        break;
      case 'heal': {
        f.life = 1.4; f.follow = true; f.r = SR * 0.85; f.pts = new Float32Array(48); P.dur = f.life;
        healHero(R, H.max * 0.5);
        H.shieldT = Math.max(H.shieldT, HEAL_SHIELD);
        const n = query(R, H.x, H.y, f.r, R._q2);
        let drained = 0;
        for (let k = 0; k < n; k++) {
          const E = en[R._q2[k]];
          if (E.dead) continue;
          if (f.n < 24) { f.pts[2 * f.n] = E.x; f.pts[2 * f.n + 1] = E.y; f.n++; }
          superHit(R, E, 1.5, H.x, H.y, 5); drained++;
        }
        healHero(R, H.max * Math.min(0.15, 0.01 * drained));
        clearEshots(R, H.x, H.y, f.r);
        break;
      }
      case 'rage':
        f.life = RAGE_T; f.follow = true; f.maxR = SR * 0.8; P.dur = RAGE_T; P.ringR = f.maxR; P.ringMult = 1.5;
        R.rageT = RAGE_T;
        break;
      case 'army': {
        f.life = ARMY_T; f.follow = true; f.n = ARMY_N; P.dur = ARMY_T;
        for (let i = 0; i < ARMY_N; i++) {
          const a = i / ARMY_N * TAU + 0.3, S = newShot(R, 'summon', R._supW);
          if (!S.w) break; // shot cap reached
          S.sup = true; S.id = R.heroId; S.color = info.color; S.i = i; S.n = ARMY_N;
          S.x = H.x + Math.cos(a) * 110; S.y = H.y + Math.sin(a) * 110; S.delay = i * 0.06; S.life = ARMY_T - i * 0.06; S.r = 12;
          S.ang = Math.cos(a) < 0 ? Math.PI : 0; S.armed = 0.2;
        }
        break;
      }
      case 'vortex': {
        P.cx = H.x + H.dirX * 140; P.cy = H.y + H.dirY * 140;
        f.x = P.cx; f.y = P.cy; f.life = PULL_T + 0.6; f.pull = PULL_T; f.blastR = BLAST_R; f.r0 = f.r = SR; P.dur = f.life;
        for (let i = 0; i < en.length; i++) {
          const E = en[i];
          if (E.dead || !onScreen(R, E, 100)) continue;
          E.wcd[SUP_SLOT] = P.stamp;
          if (!E.boss) { E.frozen = PULL_T + 0.15; E.stunT = Math.max(E.stunT, PULL_T + 0.15); E.kx = E.ky = 0; }
        }
        clearEshots(R, H.x, H.y, SR);
        break;
      }
      case 'choke': {
        f.life = CHOKE_T + 0.4; f.follow = true; f.r = SR; P.dur = CHOKE_T + 0.01; P.tick = 0;
        for (let i = 0; i < en.length; i++) {
          const E = en[i];
          if (E.dead || E.piggy || !onScreen(R, E, 60)) continue;
          E.wcd[SUP_SLOT] = P.stamp; f.n++;
          E.choked = E.boss ? CHOKE_BOSS_T : CHOKE_T; E.kx = E.ky = 0; E.bubbled = 0; E.flung = 0; E.atkT = Math.max(E.atkT, 0.3);
        }
        clearEshots(R, H.x, H.y, SR);
        break;
      }
      case 'bubble':
        f.life = BUBBLE_T; f.follow = true; f.r = BUBBLE_R; f.maxR = SR * 0.9; P.dur = BUBBLE_T; P.ringR = f.maxR; P.ringMult = 1.6;
        H.shieldT = Math.max(H.shieldT, BUBBLE_T);
        clearEshots(R, H.x, H.y, f.maxR);
        break;
    }
    R.fx.push(f);
    ev(R, { type: 'super', super: type, x: H.x, y: H.y, name: info.name, color: info.color }, 1);
    if (P.ringR) updateRing(R, P);
    return true;
  }
  // expanding shockwave (nova, rage roar, bubble pop): reaches P.ringR after RING_T (nova: a little slower)
  function updateRing(R, P) {
    const T = P.type === 'nova' ? RING_T * 1.6 : RING_T;
    const p = Math.min(1, (P.t - P.ringT0) / T), r = Math.max(24, P.ringR * (1 - (1 - p) * (1 - p)));
    const f = P.f;
    if (P.type === 'nova') f.r = r; else f.ring = r;
    if (P.type !== 'dash') { P.ringX = f.x; P.ringY = f.y; }
    ringHit(R, P.ringX, P.ringY, r, P.ringStamp, P.ringMult, 12);
    if (p >= 1) P.ringR = 0;
  }
  // freeze every not-yet-frozen foe on (or just entering) the screen until the freeze ends, with a hit of mult x D
  function freezeSweep(R, P, mult) {
    const en = R.enemies, left = P.dur - P.t, H = R.hero;
    for (let i = 0; i < en.length; i++) {
      const E = en[i];
      if (E.dead || E.wcd[SUP_SLOT] === P.stamp || !onScreen(R, E, 80)) continue;
      E.wcd[SUP_SLOT] = P.stamp;
      if (E.boss) slowEnemy(E, 0.7, left);
      else { E.frozen = left; E.stunT = Math.max(E.stunT, left); E.kx = E.ky = 0; }
      superHit(R, E, mult, H.x, H.y, 0);
    }
  }
  function startDash(R, P) {
    const H = R.hero, ml = Math.sqrt(H.mx * H.mx + H.my * H.my);
    if (ml > 0.05) { P.dx = H.mx / ml; P.dy = H.my / ml; } else { P.dx = H.dirX; P.dy = H.dirY; }
    H.dirX = P.dx; H.dirY = P.dy; if (Math.abs(P.dx) > 0.05) H.face = P.dx > 0 ? 1 : -1;
    P.on = true; P.left = DASH_LEN; P.stamp2 = ++R._stamp;
    H.dashing = true; H.shieldT = Math.max(H.shieldT, DASH_LEN / DASH_SPEED + DASH_GAP + 0.25);
    const f = P.f; f.n = P.k + 2; f.pts[2 * P.k + 2] = H.x; f.pts[2 * P.k + 3] = H.y;
  }
  function dashSweep(R, P, ax, ay, bx, by) {
    const sx = bx - ax, sy = by - ay, L2 = sx * sx + sy * sy || 1, mx = (ax + bx) / 2, my = (ay + by) / 2;
    const n = query(R, mx, my, Math.sqrt(L2) / 2 + DASH_W, R._q2), en = R.enemies;
    for (let k = 0; k < n; k++) {
      const E = en[R._q2[k]];
      if (E.dead || E.wcd[SUP_SLOT] === P.stamp2) continue;
      let u = ((E.x - ax) * sx + (E.y - ay) * sy) / L2; u = u < 0 ? 0 : u > 1 ? 1 : u;
      const px = ax + sx * u, py = ay + sy * u, dx = E.x - px, dy = E.y - py, rr = DASH_W + E.r;
      if (dx * dx + dy * dy > rr * rr) continue;
      E.wcd[SUP_SLOT] = P.stamp2;
      superHit(R, E, 2.4, px - P.dy * 0.01, py + P.dx * 0.01, 9);
    }
  }
  function updateSuper(R, dt) {
    const P = R._sup, f = P.f, H = R.hero, en = R.enemies;
    P.t += dt;
    if (f.follow) { f.x = H.x; f.y = H.y; }
    if (P.ringR) updateRing(R, P);
    switch (P.type) {
      case 'dash': {
        if (P.on) {
          const stp = Math.min(P.left, DASH_SPEED * dt), ox = H.x, oy = H.y;
          H.x += P.dx * stp; H.y += P.dy * stp; P.left -= stp;
          dashSweep(R, P, ox, oy, H.x, H.y);
          f.pts[2 * P.k + 2] = H.x; f.pts[2 * P.k + 3] = H.y;
          if (P.left <= 0.5) {
            P.on = false; H.dashing = false; P.ph = DASH_GAP;
            ringHit(R, H.x, H.y, DASH_BURST, ++R._stamp, 1.4, 8);
            ev(R, { type: 'boom', x: H.x, y: H.y, r: DASH_BURST, weapon: 'super' }, 1);
            P.k++;
            if (P.k >= DASH_N) { // finale: a big shockwave from where the hero lands
              P.ringR = f.maxR; P.ringMult = 1.6; P.ringT0 = P.t; P.ringX = H.x; P.ringY = H.y; P.ringStamp = ++R._stamp;
              P.dur = P.t + RING_T + 0.01;
            }
          }
        } else {
          P.ph -= dt;
          if (P.ph <= 0 && P.k < DASH_N) startDash(R, P);
        }
        break;
      }
      case 'freeze':
        if (P.t < P.dur) freezeSweep(R, P, 0.3); // the cold snap holds: foes arriving on screen freeze too
        else { // shatter whatever is still frozen
          for (let i = 0; i < en.length; i++) {
            const E = en[i];
            if (E.dead || E.wcd[SUP_SLOT] !== P.stamp) continue;
            E.frozen = 0; E.stunT = 0;
            superHit(R, E, 2.2, f.x, f.y, 3);
            if (!E.dead) slowEnemy(E, 0.5, 2.5); // still chilled
          }
          ev(R, { type: 'boom', x: H.x, y: H.y, r: f.r, weapon: 'super' }, 1);
        }
        break;
      case 'barrage': {
        P.acc += dt * (BARRAGE_N - 6) / BARRAGE_T;
        while (P.acc >= 1 && P.n > 0) { P.acc -= 1; P.n--; spawnBolt(R); }
        break;
      }
      case 'vortex': {
        if (!P.blasted && P.t < PULL_T) {
          const p = P.t / PULL_T, k = 1 - Math.exp(-(2.5 + 7 * p) * dt);
          f.r = 36 + (f.r0 - 36) * (1 - p);
          for (let i = 0; i < en.length; i++) {
            const E = en[i];
            if (E.dead) continue;
            if (E.wcd[SUP_SLOT] !== P.stamp) { // newcomers on screen get sucked in too
              if (!onScreen(R, E, 100)) continue;
              E.wcd[SUP_SLOT] = P.stamp;
              if (!E.boss) { E.frozen = PULL_T + 0.15 - P.t; E.stunT = Math.max(E.stunT, E.frozen); E.kx = E.ky = 0; }
            }
            const dx = P.cx - E.x, dy = P.cy - E.y, kk = E.boss ? k * 0.15 : k;
            if (dx * dx + dy * dy < 400) continue;
            E.x += (dx + dy * 0.7) * kk; E.y += (dy - dx * 0.7) * kk;
          }
        } else if (!P.blasted) {
          P.blasted = true; f.r = BLAST_R;
          const s2 = ++R._stamp;
          for (let i = 0; i < en.length; i++) {
            const E = en[i];
            if (E.dead || E.wcd[SUP_SLOT] !== P.stamp) continue;
            E.frozen = 0; E.stunT = 0; E.wcd[SUP_SLOT] = s2;
            superHit(R, E, 3.2, P.cx, P.cy, 14);
          }
          gridBuild(R); // everything just moved
          ringHit(R, P.cx, P.cy, BLAST_R, s2, 3.2, 14);
          ev(R, { type: 'boom', x: P.cx, y: P.cy, r: BLAST_R, weapon: 'super' }, 1);
        }
        break;
      }
      case 'choke': { // squeeze everything still held, CHOKE_MULT x D spread over the hold
        P.tick -= dt;
        if (P.tick > 0) break;
        P.tick += CHOKE_TICK;
        const m = CHOKE_MULT * CHOKE_TICK / CHOKE_T;
        for (let i = 0; i < en.length; i++) {
          const E = en[i];
          if (E.dead || E.choked <= 0 || E.wcd[SUP_SLOT] !== P.stamp) continue;
          superHit(R, E, m, E.x, E.y + 1, 0);
        }
        break;
      }
      case 'bubble': {
        P.tick -= dt;
        const n = query(R, H.x, H.y, BUBBLE_R, R._q2), tick = P.tick <= 0;
        if (tick) P.tick = 0.25;
        for (let k = 0; k < n; k++) {
          const E = en[R._q2[k]];
          if (E.dead) continue;
          if (tick) superHit(R, E, 0.7, H.x, H.y, 10);
          if (!E.boss && !E.dead) {
            const dx = E.x - H.x, dy = E.y - H.y, d = Math.sqrt(dx * dx + dy * dy) || 1, want = BUBBLE_R + E.r * 0.5;
            if (d < want) { E.x = H.x + dx / d * want; E.y = H.y + dy / d * want; }
          }
        }
        break;
      }
    }
    if (P.t >= P.dur) endSuper(R);
  }
  function endSuper(R) {
    const P = R._sup;
    if (!P) return;
    R._sup = null; R.hero.dashing = false;
    ev(R, { type: 'superEnd', super: P.type }, 1);
  }
  function spawnBolt(R) {
    const H = R.hero, T = randomNear(R, H.x, H.y, Math.max(R.view.w, R.view.h) * 0.6);
    const S = newShot(R, 'superbolt', R._supW);
    if (!S.w) return; // shot cap reached
    let a = T ? Math.atan2(T.y - H.y, T.x - H.x) : rnd(R) * TAU;
    a += (rnd(R) - 0.5) * 2.4;
    S.sup = true; S.id = R.heroId; S.color = R.superInfo.color; S.ang = a; S.vx = Math.cos(a) * 470; S.vy = Math.sin(a) * 470;
    S.r = 10; S.life = 1.9; S.target = T; S.tu = T ? T.uid : 0; S.vang = 10;
  }
  // returns true when the bolt is spent
  function updateBolt(R, S, dt) {
    let T = S.target;
    if (!T || T.dead || T.uid !== S.tu) { T = S.target = nearest(R, S.x, S.y, 380, -1); S.tu = T ? T.uid : 0; }
    if (T) {
      const want = Math.atan2(T.y - S.y, T.x - S.x);
      let da = want - S.ang; while (da > Math.PI) da -= TAU; while (da < -Math.PI) da += TAU;
      const mx = S.vang * dt; S.ang += da > mx ? mx : da < -mx ? -mx : da;
      S.vx = Math.cos(S.ang) * 470; S.vy = Math.sin(S.ang) * 470;
    }
    S.x += S.vx * dt; S.y += S.vy * dt;
    const n = query(R, S.x, S.y, S.r, R._q);
    if (!n) return false;
    const E = R.enemies[R._q[0]];
    superHit(R, E, 1.1, S.x - S.vx, S.y - S.vy, 2);
    const m = query(R, S.x, S.y, 64, R._q2);
    for (let k = 0; k < m; k++) { const O = R.enemies[R._q2[k]]; if (O !== E) superHit(R, O, 0.7, S.x, S.y, 3); }
    return true;
  }
  // a hero clone from the army super: slams down on arrival, then rushes foes and bonks with a splash
  function updateClone(R, S, dt) {
    const H = R.hero;
    if (!S.done) { S.done = true; ringHit(R, S.x, S.y, 90, ++R._stamp, 1.4, 6); }
    S.rt -= dt;
    if (S.armed > 0) S.armed -= dt;
    let T = S.target;
    if (T && (T.dead || T.uid !== S.tu)) T = S.target = null;
    if (S.rt <= 0 || !T) {
      S.rt = 0.25;
      const N = nearest(R, S.x, S.y, 260, -1);
      if (N) { const dx = N.x - H.x, dy = N.y - H.y; if (dx * dx + dy * dy < 420 * 420) { T = S.target = N; S.tu = N.uid; } }
    }
    let tx, ty;
    if (T) { tx = T.x; ty = T.y; } else { const a = R.t * 1.6 + S.i / S.n * TAU; tx = H.x + Math.cos(a) * 64; ty = H.y + Math.sin(a) * 64; }
    const dx = tx - S.x, dy = ty - S.y, d = Math.sqrt(dx * dx + dy * dy) || 1, reach = T ? T.r + S.r : 4;
    if (d > reach) { const sp = Math.min(d - reach + 1, 330 * dt); S.x += dx / d * sp; S.y += dy / d * sp; S.vx = dx / d; }
    S.ang = S.vx < 0 ? Math.PI : 0;
    if (T && d <= reach + 6 && S.armed <= 0) {
      S.armed = 0.3;
      superHit(R, T, 1, S.x, S.y, 3);
      const n = query(R, T.x, T.y, 56, R._q2);
      for (let k = 0; k < n; k++) { const O = R.enemies[R._q2[k]]; if (O !== T) superHit(R, O, 0.5, T.x, T.y, 3); }
    }
  }

  // ---------------------------------------------------------------- choices
  function slotOf(R, id) { for (let i = 0; i < R.weapons.length; i++) if (R.weapons[i].id === id || R.weapons[i].base === id) return R.weapons[i]; return null; }
  function passiveOf(R, id) { for (let i = 0; i < R.passives.length; i++) if (R.passives[i].id === id) return R.passives[i]; return null; }
  function mkChoice(R, type, id, level) {
    const d = WD().get(id);
    return { type, id, level, name: d ? d.name : id, desc: type === 'evolve' ? d.desc : WD().levelText(id, level), icon: d ? d.icon : id, isNew: level === 1 && type !== 'evolve', kind: d && d.kind };
  }
  // per-entry weight of a brand-new pick, scaled so the bigger library does not drown out upgrades of what you own.
  // v6: the library doubled (54 weapons, 36 passives), so the per-entry new-pick weight scales with 1 / library size: the total
  // chance of being offered something new stays where it was with 27 weapons / 18 passives (NEW_W_LIB / NEW_P_LIB at those
  // sizes), and the evolution partner of a weapon you own keeps its full bonus (PAIR_P_LIB), so evolutions stay reachable.
  const NEW_W_LIB = 0.75, NEW_P_LIB = 0.8, PAIR_P_LIB = 0.8, LIB_W0 = 27, LIB_P0 = 18;
  let libCache = null;
  // the shared upgrade library (v5/v6): generic + former map + arsenal weapons, every passive (the hero's sig is added per run)
  function library() {
    const WP = WD(), A = HK.arsenal, aw = (A && A.WEAPONS) || [];
    if (libCache && libCache.aw === aw && libCache.awN === aw.length) return libCache;
    const weapons = WP.WEAPONS.concat(WP.MAP_WEAPONS, aw.filter(d => d && d.id && WP.get(d.id)));
    const passives = WP.PASSIVES.concat(WP.MAP_PASSIVES, WP.EFFECT_PASSIVES || []);
    libCache = { aw, awN: aw.length, weapons, passives, wK: NEW_W_LIB * LIB_W0 / Math.max(LIB_W0, weapons.length), pK: NEW_P_LIB * LIB_P0 / Math.max(LIB_P0, passives.length) };
    return libCache;
  }
  function evolvable(R) {
    const out = [];
    R.weapons.forEach(w => {
      if (w.evo || w.level < 5) return;
      const d = WD().get(w.id);
      if (passiveOf(R, d.evolvesWith) && !R.locked[d.evolution]) out.push(w);
    });
    return out;
  }
  // weighted candidate list. sim = {weapons:{id:level}, passives:{id:level}} when generating several picks at once
  function candidates(R, sim) {
    const out = [], WP = WD(), luck = R.st.luck;
    const wl = id => (sim.w[id] != null ? sim.w[id] : 0), pl = id => (sim.p[id] != null ? sim.p[id] : 0);
    const nW = Object.keys(sim.w).length, nP = Object.keys(sim.p).length;
    const wantPassive = {};
    Object.keys(sim.w).forEach(id => { const d = WP.get(id); if (d && !d.evo) wantPassive[d.evolvesWith] = 1; });
    const lk = R.locked, LIB = library();
    const addW = d => {
      const l = wl(d.id), evoed = sim.evo[d.id];
      if (evoed || lk[d.id]) return;
      if (l > 0 && l < 5) out.push({ cat: 'up', type: 'weapon', id: d.id, level: l + 1, wt: 3 + l * 0.4 });
      else if (l === 0 && nW < WP.MAX_WEAPONS) out.push({ cat: 'new', type: 'weapon', id: d.id, level: 1, wt: (nW < 3 ? 2.2 : 1.2) * LIB.wK });
    };
    // one shared upgrade library on every map: generic, former map and (v6) arsenal weapons, and every passive
    LIB.weapons.forEach(addW);
    // the hero's own signature weapon: offered to this hero only (other heroes' sigs never appear)
    const sig = WP.sigOf(R.heroId);
    if (sig) addW(sig);
    const addP = d => {
      if (lk[d.id]) return;
      const l = pl(d.id);
      const pair = wantPassive[d.id] ? 1.5 + luck * 3 : 0;
      if (l > 0 && l < 5) out.push({ cat: 'up', type: 'passive', id: d.id, level: l + 1, wt: 1.6 + pair });
      else if (l === 0 && nP < WP.MAX_PASSIVES) out.push({ cat: 'new', type: 'passive', id: d.id, level: 1, wt: 0.9 * LIB.pK + pair * PAIR_P_LIB });
    };
    LIB.passives.forEach(addP);
    return out;
  }
  function pickW(R, list, filter) {
    let tot = 0;
    for (let i = 0; i < list.length; i++) if (!filter || filter(list[i])) tot += list[i].wt;
    if (tot <= 0) return -1;
    let r = rnd(R) * tot;
    for (let i = 0; i < list.length; i++) if (!filter || filter(list[i])) { r -= list[i].wt; if (r <= 0) return i; }
    for (let i = list.length - 1; i >= 0; i--) if (!filter || filter(list[i])) return i;
    return -1;
  }
  function simState(R) {
    const sim = { w: {}, p: {}, evo: {} };
    R.weapons.forEach(w => { if (w.evo) sim.evo[w.base] = 1; sim.w[w.base] = w.evo ? 5 : w.level; });
    R.passives.forEach(p => { sim.p[p.id] = p.level; });
    return sim;
  }
  function levelChoices(R) {
    const sim = simState(R), list = candidates(R, sim), picks = [];
    const take = i => { if (i >= 0) { picks.push(list[i]); list.splice(i, 1); } };
    // 1: an upgrade for an owned weapon if possible; 2: something new if possible; 3: anything
    take(pickW(R, list, c => c.cat === 'up' && c.type === 'weapon'));
    take(pickW(R, list, c => c.cat === 'new'));
    while (picks.length < 3 && list.length) take(pickW(R, list, null));
    // shuffle
    for (let i = picks.length - 1; i > 0; i--) { const j = (rnd(R) * (i + 1)) | 0; const t = picks[i]; picks[i] = picks[j]; picks[j] = t; }
    const out = picks.map(c => mkChoice(R, c.type, c.id, c.level));
    if (out.length < 3) out.push({ type: 'heal', id: 'heal', level: 0, name: 'Emergency Snack', desc: 'Heal 30% HP.', icon: 'heal' });
    if (out.length < 3) out.push({ type: 'gold', id: 'gold', level: 0, name: 'Loose Change', desc: '+25 gold.', icon: 'coin' });
    return out;
  }
  function chestChoices(R) {
    const evs = evolvable(R), out = [];
    if (evs.length) {
      const w = evs[(rnd(R) * evs.length) | 0], d = WD().get(w.id);
      out.push(mkChoice(R, 'evolve', d.evolution, 1));
      out[0].from = w.id;
    }
    const luck = R.st.luck, r = rnd(R);
    let n = r < 0.12 + luck * 0.3 ? 3 : r < 0.4 + luck * 0.3 ? 2 : 1;
    if (out.length) n = Math.max(0, n - 1);
    n += R.perks.mapPick; // Treasure Map: one more pick
    const sim = simState(R);
    for (let k = 0; k < n; k++) {
      const list = candidates(R, sim);
      let i = pickW(R, list, c => c.cat === 'up');
      if (i < 0) i = pickW(R, list, null);
      if (i < 0) break;
      const c = list[i];
      out.push(mkChoice(R, c.type, c.id, c.level));
      if (c.type === 'weapon') sim.w[c.id] = c.level; else sim.p[c.id] = c.level;
    }
    if (!out.length) out.push({ type: 'gold', id: 'gold', level: 0, name: 'Bag of Gold', desc: '+50 gold.', icon: 'coin', amount: 50 });
    return out;
  }
  function applyChoice(R, c) {
    const H = R.hero;
    R.stats.picks[c.id] = (R.stats.picks[c.id] || 0) + 1;
    const cd = WD().get(c.id);
    if (cd && cd.map && !cd.evo && R.stats.mapPicks.indexOf(c.id) < 0) R.stats.mapPicks.push(c.id);
    if (c.type === 'weapon') {
      const w = slotOf(R, c.id);
      if (w) { w.level = Math.min(5, w.level + 1); slotEff(R, w); }
      else if (R.weapons.length < WD().MAX_WEAPONS) addWeapon(R, c.id);
    } else if (c.type === 'passive') {
      const p = passiveOf(R, c.id);
      if (p) p.level = Math.min(5, p.level + 1);
      else if (R.passives.length < WD().MAX_PASSIVES) {
        R.passives.push({ id: c.id, level: 1 });
        if (cd && cd.effect === 'phoenix_feather') H.revives++; // comes with one spare life
      }
      recompute(R);
    } else if (c.type === 'evolve') {
      const d = WD().get(c.id), w = slotOf(R, d.from);
      if (w && !w.evo) { w.id = d.id; w.evo = true; w.kind = d.kind; slotLook(w, d); slotEff(R, w); R.stats.evolutions++; if (d.map) R.stats.mapEvolved.push(d.id); ev(R, { type: 'evolve', id: d.id, from: d.from }, 1); }
    } else if (c.type === 'heal') healHero(R, H.max * 0.3);
    else if (c.type === 'gold') H.gold += c.amount || 25;
  }
  function openNext(R) {
    if (R.over) { R.pending = null; R.choices = []; return; }
    if (R.chestQueue > 0) { R.chestQueue--; R.stats.chests++; R.pending = 'chest'; R.choices = chestChoices(R); return; }
    if (R.levelQueue > 0) { R.levelQueue--; R.pending = 'levelup'; R.choices = levelChoices(R); return; }
    R.pending = null; R.choices = [];
  }
  function choose(R, index) {
    if (!R.pending) return false;
    const cs = R.choices;
    if (R.pending === 'chest') cs.forEach(c => applyChoice(R, c)); // chests grant everything shown
    else { const c = cs[Math.max(0, Math.min(cs.length - 1, index | 0))]; if (c) applyChoice(R, c); }
    R.pending = null; R.choices = [];
    openNext(R);
    return true;
  }

  // ---------------------------------------------------------------- step
  function setMove(R, dx, dy) {
    dx = +dx || 0; dy = +dy || 0;
    const l = Math.sqrt(dx * dx + dy * dy);
    if (l > 1) { dx /= l; dy /= l; }
    R.hero.mx = dx; R.hero.my = dy;
  }
  function setView(R, w, h) { if (w > 0 && h > 0) { R.view.w = w; R.view.h = h; } }

  function step(R, dt) {
    if (R.over || R.pending) return R;
    syncDmg(R); // hits from outside step (useSuper) count too
    dt = Math.max(0, Math.min(1 / 30, +dt || 0));
    if (!dt) return R;
    const H = R.hero;
    R.t += dt; R.stats.timeAlive = R.t;
    // hero
    const ml = Math.sqrt(H.mx * H.mx + H.my * H.my);
    H.moving = ml > 0.05;
    if (H.moving && !H.dashing) {
      const sp = (R.rageT > 0 ? H.speed * RAGE_SPEED : H.speed) * (H.slowT > 0 ? 1 - H.slowF : 1) * (R.perks.sugarLeft > 0 ? 1 + R.perks.sugarF : 1);
      H.x += H.mx * sp * dt; H.y += H.my * sp * dt;
      H.dirX = H.mx / ml; H.dirY = H.my / ml;
      if (Math.abs(H.mx) > 0.05) H.face = H.mx > 0 ? 1 : -1;
    }
    if (H.inv.t > 0) H.inv.t -= dt;
    if (H.hurtT > 0) H.hurtT -= dt;
    if (H.shieldT > 0) H.shieldT -= dt;
    if (H.slowT > 0) { H.slowT -= dt; if (H.slowT <= 0) H.slowF = 0; }
    if (R.rageT > 0) R.rageT -= dt;
    if (R.st.regen > 0 && H.hp < H.max) healHero(R, R.st.regen * dt);
    addCharge(R, dt / CHARGE_T);
    if (R.combo > 0 && R.t - R.comboAt > COMBO_GAP) { ev(R, { type: 'comboEnd', n: R.combo }, 1); R.combo = 0; R._comboIdx = 0; }
    updatePerks(R, dt);
    director(R, dt);
    updatePois(R, dt);
    gridBuild(R);
    if (R._sup) updateSuper(R, dt);
    updateEnemies(R, dt);
    if (R.over) return R;
    // weapons
    const wdt = R.rageT > 0 ? dt * RAGE_RATE : dt, ocN = R.perks.ocN;
    for (let i = 0; i < R.weapons.length; i++) {
      const w = R.weapons[i];
      w.cdT -= wdt;
      if (w.cdT <= 0) {
        const oc = ocN > 0 && w.ocN + 1 >= ocN; // Overclocked: every Nth attack of a slot deals double damage
        if (oc) w.e.dmg *= 2;
        const r = fireWeapon(R, w);
        if (oc) w.e.dmg *= 0.5;
        if (r === true) { w.cdT = w.e.cd; w.ocN = oc ? 0 : w.ocN + 1; for (let k = 0; k < FIRE_HOOKS.length; k++) FIRE_HOOKS[k](R, w, K); }
        else if (!r) w.cdT = 0.15;
      }
    }
    updateShots(R, dt);
    if (R.over) return R;
    // fx
    for (let i = 0; i < R.fx.length; i++) { const f = R.fx[i]; f.t += dt; if (f.t >= f.life) { R.fx[i] = R.fx[R.fx.length - 1]; R.fx.pop(); i--; } }
    // compact dead enemies
    const en = R.enemies;
    for (let i = 0; i < en.length; i++) if (en[i].dead) { const E = en[i]; en[i] = en[en.length - 1]; en.pop(); R._epool.push(E); i--; }
    if (R.boss && R.boss.dead) R.boss = null;
    if (R.piggy && R.piggy.dead) R.piggy = null;
    updateGems(R, dt);
    syncDmg(R);
    // end conditions
    if (R.t >= RUN_LEN && R._finalSpawned && R._finalDead) { endRun(R, true); return R; }
    if (!R.pending && (R.chestQueue > 0 || R.levelQueue > 0)) openNext(R);
    return R;
  }

  function endRun(R, won, quit) {
    if (R.over) return;
    syncDmg(R);
    R.over = true; R.won = !!won; R.quit = !!quit; R.pending = null; R.choices = [];
    const H = R.hero;
    R.result = {
      won: R.won, quit: R.quit, time: Math.round(R.t * 10) / 10, kills: H.kills, level: H.level, gold: H.gold, heroId: R.heroId, stage: R.stage,
      weapons: R.weapons.map(w => { const d = WD().get(w.id); return { id: w.id, base: w.base, name: d ? d.name : w.id, level: w.level, evo: w.evo, dmg: Math.round(w.dmgDealt) }; }),
      passives: R.passives.map(p => { const d = WD().get(p.id); return { id: p.id, name: d ? d.name : p.id, level: p.level }; }),
      supersUsed: R.supersUsed, piggies: R.stats.piggies, piggyEscapes: R.stats.piggyEscapes, comboBest: R.comboBest,
      evolutions: R.stats.evolutions, minibossKills: R.stats.minibossKills, superDmg: Math.round(R._supW.dmgDealt), superKills: R.stats.superKills, heroLevel: R.heroLevel,
      dmgTaken: Math.round(R.stats.dmgTaken), healed: Math.round(R.stats.healed), bossFights: R.stats.bossFights.map(b => Object.assign({}, b)),
      mapPicks: R.stats.mapPicks.slice(), mapEvolved: R.stats.mapEvolved.slice(),
      noHitBest: Math.round(Math.max(R.stats.noHitBest, R.t - R._hitAt) * 10) / 10, chests: R.stats.chests,
      pois: R.stats.pois.length, poiIds: R.stats.pois.slice(), relic: R.pois.some(P => P.kind === 'relic' && P.done)
    };
    R._sup = null; R.hero.dashing = false;
    ev(R, { type: 'over', won: R.won }, 1);
  }
  function giveUp(R) { endRun(R, false, true); return R.result; }

  // engine toolkit handed to registered kinds (see docs/V6_SPEC.md section 2)
  // aim angle from the hero: at the nearest foe within range, else where the hero faces
  function aimAng(R, range) {
    const H = R.hero, T = nearest(R, H.x, H.y, range, -1);
    return T ? Math.atan2(T.y - H.y, T.x - H.x) : Math.atan2(H.dirY, H.dirX);
  }
  // live shots of slot w and this kind: retire the oldest (life = t) until at most `keep` remain; returns how many are left
  function capKind(R, w, kind, keep) {
    const sh = R.shots;
    for (;;) {
      let n = 0, old = null;
      for (let i = 0; i < sh.length; i++) { const S = sh[i]; if (S.w !== w || S.kind !== kind || S.t >= S.life) continue; n++; if (!old || S.t > old.t) old = S; }
      if (n <= keep || !old) return n;
      old.life = old.t;
    }
  }
  const K = { rnd, newShot, query, nearest, nearestK, randomNear, ev, hitEnemy, hitFrom, slowEnemy, stunEnemy, splash, killEnemy,
    hurtHero, healHero, countFor, angNorm, segDist, addPickup, dropGem, TAU,
    // v6 (Engine B): enemy flags, aiming, caps, geometry
    fling, taunt, bubble, cage, aimAng, capKind, coneDepth, gridBuild, zapChain, HERO_R, PERK_SLOT, SUP_SLOT };
  const api = {
    create, step, setMove, setView, choose, giveUp, useSuper, registerKind, K,
    xpFor, STAGES, STAGE_IDS, WAVES, EVENTS, BOSSES, FODDER, RUN_LEN,
    BOSS_KITS, BOSS_MOVES, zoneDepth, stagePois, POI_R, POI_CLAIM,
    stagePool, nearest: (R, x, y, r) => { gridBuild(R); return nearest(R, x, y, r, -1); },
    _rnd: rnd,
    _test: { claimPoi, updatePois, makeElite, addWeapon, spawnOne, makeEnemy, applyChoice, mkChoice, newShot, recompute, evolvable, spawnPiggy, superDmg, killCharge, addCharge, killEnemy,
      candidates, simState, chestChoices, levelChoices, spawnBoss, forceMove, BOSSES, hitEnemy }
  };
  HK.run = api;
  if (WD() && WD().get) WD().get('sig_'); // index js/arsenal.js's weapons/sigs into HK.weapons now (heroKit reads them directly)
  if (Array.isArray(HK._kindQueue)) { HK._kindQueue.forEach(q => registerKind(q[0], q[1])); HK._kindQueue.length = 0; }
  if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
