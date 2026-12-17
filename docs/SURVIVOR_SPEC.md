# MASHUP MAYHEM: SURVIVORS — shared build spec (read fully before writing code)

The game pivots from a card battler to a **Vampire Survivors / Survivor.io style** auto-shooter, keeping the same world:
the 104 parody characters (js/chars_a.js, js/chars_b.js), the chunky outlined chibi art (js/charart.js, HK.art), the six themed arenas,
the cheeky PG-13 humour. Portrait phone, one thumb, plain HTML/CSS/JS, no frameworks, no build step, no external requests, **no sound at all**.
Every JS file uses the wrapper `(function (root) { 'use strict'; const HK = (root.HK = root.HK || {}); ...; if (typeof module !== 'undefined') module.exports = ...; })(typeof window !== 'undefined' ? window : globalThis);`

## Existing files you may READ and call (do not edit unless you own them)
- `js/chars_a.js`, `js/chars_b.js`: `HK.charsA`, `HK.charsB` arrays of characters `{ id, name, franchise, rarity, cost, role, hp, dmg, rate, range, speed, count, ability:{kind,...}|null, quip, look }` (see docs/SPEC.md for the schema).
- `js/cards.js`: `HK.cards` with `CHARACTERS` (normalised, balance-patched), `byId(id)`, `TOKENS` (pip, drone, goo, bot, imp, skelly, each with a `look`), `abilityText(ability)`.
- `js/charart.js`: `HK.art` with `drawChar(ctx, idOrLook, x, y, size, o)` (o = { side:'p'|'e', t, moving, attacking, hurt:0..1, face:-1|1, stunned, shield }; sprites are cached so drawing hundreds per frame is OK; `size` = on-screen height; feet at y + 0.1*size), `charSVG(idOrLook, size)`, `cardFace(id, level, opts)`, `spellIcon(id, size)`, `ARENAS` (keyed by id: { id, name, desc, palette }), `ARENA_IDS`, `getLook(id)`.
- Old card-battler files `js/battle.js`, `js/battleui.js`, `js/screens.js`, `js/meta.js`, `js/ui.js` will be REPLACED (see owners below). Do not depend on them.

## The run (one game)
- A **hero** (any of the 104 characters you have unlocked) walks around an endless, scrolling **world** of the chosen **stage** (one of the six arenas, themed ground).
- The player only **moves** (virtual joystick: touch anywhere on the lower 70% of the screen and drag; the stick appears where the finger lands). Weapons **fire automatically**.
- Enemies spawn off-screen in growing hordes and walk toward the hero. Touching the hero damages it.
- Enemies drop **XP gems** (small, medium, big by value). Collecting XP fills the bar; on **level up** the game pauses and offers **3 choices** (new weapon, weapon level-up, passive, or a heal/gold fallback when everything is maxed). Max 6 weapons + 6 passives.
- A weapon at **max level (5)** combined with its paired passive (any level) **evolves** into a super version when the next chest/boss drop is opened.
- **Run length: 10 minutes.** Mini-bosses at 3:00 and 6:00 (big parody characters with lots of HP), final **boss** at 9:00 (a legendary character, huge), and at 10:00 the run is won (screen shows "Stage clear!") when the boss is dead; if the boss lives past 10:00, enemies stop spawning until it dies.
- Pickups: **chest** (from mini-bosses/boss: evolution or 1-3 upgrades), **magnet** (pulls all gems), **health snack** (heals 25%), **bomb** (kills all non-boss enemies on screen), **gold coins**.
- Death = run over: gold collected is kept (meta), a summary screen (time survived, kills, level, weapons with damage dealt) and Retry / Home.

## World and coordinates
- World units are pixels at 1x. The view is the canvas size (portrait phone ~390x700 CSS px). Camera centres on the hero.
- Hero hitbox radius 14; enemy radius from `size/3`; max ~400 live enemies, ~600 projectiles; use a uniform spatial grid (cell 64) for collisions. 60 fps target on a mid phone: no per-frame allocations in hot loops where avoidable.
- Enemies push each other apart lightly (cheap separation using the grid) so hordes look like crowds, not single dots.

## Data: js/weapons.js (engine agent)
`HK.weapons = { WEAPONS, PASSIVES, EVOLUTIONS, heroKit(charId) }`
- WEAPONS (>= 14), each `{ id, name, icon, desc, kind, maxLevel:5, levels:[{dmg, cd, count, area, speed, pierce, dur, ...}x5], evolvesWith:passiveId, evolution:evoId }`
  Kinds the engine implements: `projectile` (aimed at nearest enemy), `spread` (fan of shots in facing direction), `orbit` (things circling the hero), `aura` (damage field around hero), `zone` (drops a damaging puddle at random enemy), `chain` (lightning jumping between enemies), `boomerang` (goes out and returns), `lob` (arcing bomb with splash), `beam` (short laser line in facing direction), `nova` (ring pulse from hero), `summon` (little helper tokens that fight), `whip` (horizontal slash left/right), `rain` (things fall from the sky on random enemies), `mine` (drops traps behind the hero).
  Theme them as parody gags, e.g. "Spare Plumbing" (boomerang wrenches), "Sticky Fan Mail" (zone), "Spicy Ramen Orbit", "Group Chat Lightning" (chain), "Rubber Chicken Nova", "Laser Pointer of Destiny" (beam), "Barrel Toss" (lob), "Banana Peel Mines", "Tiny Intern Army" (summon). Original names only.
- PASSIVES (>= 10): `{ id, name, icon, desc, maxLevel:5, stat, perLevel }` with stats: might (damage %), haste (cooldown %), area (%), speed (move %), maxhp (flat), regen (hp/s), magnet (pickup radius %), armor (flat dmg reduction), luck (%), growth (xp %), amount (+projectiles).
- EVOLUTIONS: `{ id, name, from:weaponId, needs:passiveId, kind, stats, desc }` (one per weapon).
- `heroKit(charId)` → `{ startWeapon, bonus:{stat: value}, hp, speed }`: every one of the 104 characters is a playable hero. Derive from the character's data: role → base stats (tank: high hp, slow; assassin: fast, fragile; ranged: projectile/spread/beam start; support: aura/orbit/summon start; siege: lob/rain; swarm: summon/nova), ability.kind → **starting weapon** and a small innate bonus (heal→regen, freeze→slow-zone weapon, charge→speed, summon→summon weapon, volley→spread, stomp→nova, etc.). Legendary/epic heroes get slightly better bonuses. Deterministic.

## Engine: js/survivor.js (engine agent) — headless, deterministic with seed, no DOM
```
HK.run.create({ seed, heroId, stage /*arena id*/, meta:{ might, maxhp, speed, magnet, luck, growth, revive /* permanent upgrades, see meta */ } }) -> R
HK.run.step(R, dt)                  // dt <= 1/30; caller sub-steps. Pauses itself (R.pending = 'levelup' | 'chest') until a choice is made.
HK.run.setMove(R, dx, dy)           // joystick vector, length 0..1
HK.run.choose(R, index)             // pick one of R.choices (level-up or chest)
HK.run.choices: R.choices = [{ type:'weapon'|'passive'|'evolve'|'heal'|'gold', id, level /*new level*/, name, desc, icon }]
R: { t, over, won, hero:{ x, y, hp, max, speed, face, level, xp, xpNext, inv:{t} , kills, gold },
     weapons:[{id, level, dmgDealt}], passives:[{id, level}], enemies:[E], shots:[S], gems:[G], pickups:[P], fx:[], events, recordEvents,
     pending:null|'levelup'|'chest', choices, boss:null|E, wave /*index*/, stats:{ kills, dmgByWeapon:{}, timeAlive } , result:null|{ won, time, kills, level, gold, weapons } }
E: { id /*char or token id*/, x, y, hp, max, r, size, speed, dmg, elite:bool, boss:bool, hurtT, slowT, knock }
S: { kind, x, y, vx, vy, r, t, life, weapon, ... }   (UI draws by kind)
G: { x, y, v, size:1|2|3 }    P: { kind:'chest'|'magnet'|'heal'|'bomb'|'coin', x, y }
events (when R.recordEvents; drain with R.events.splice(0)): hit{x,y,dmg,crit}, kill{x,y,id}, levelup, pickup{kind}, bosswarn{name}, bossspawn, chest, herohit{dmg}, evolve{id}, over
```
Waves: a data table in survivor.js, minute by minute, defining spawn rate and enemy mix. Fodder enemies are the 6 TOKENS (pip, imp, goo, skelly, bot, drone) at first, then **common parody characters** as tougher enemies from minute 2, rares as elites from minute 4 (elites are bigger, tinted, drop more), special events ("A stampede of Mini-Yuns!" ring/swarm formations) every ~90 s. Enemy stats scale with time. Difficulty target: a decent player with a sensible build survives 10:00 about half the time on stage 1; later stages are harder (stage multiplier). Include a headless bot in tests that moves away from the densest enemies and picks upgrades sensibly.

## Run screen: js/runui.js (UI agent)
`HK.runui.start(mainEl, opts /*HK.run.create opts*/, onFinish(result)) -> stop()`
- Fullscreen canvas (devicePixelRatio cap 2). Draw a themed **tiling ground** for the stage (use HK.art.ARENAS[stage].palette; low-poly tiles, props like trees/benches/arcade cabinets/lava rocks scattered deterministically by tile coordinate), enemies via HK.art.drawChar (size by r), hero bigger with a blue ring, shots by kind (draw each weapon kind distinctly: wrenches spin, ramen bowls orbit, lightning zigzags, beams, puddles, bombs arc with shadow), gems (blue/green/red diamonds), pickups, damage numbers (crit yellow), death puffs, boss HP bar at top, off-screen boss arrow.
- HUD: XP bar across the top with level number, timer (mm:ss), kill count, gold, hero HP bar under the hero, pause button (44px). Joystick: appears where the thumb lands, follows within radius 50.
- Level-up modal: 3 big cards (icon, name, "NEW!" or "Lv 3 → 4", description), tap to pick (game is paused). Chest modal: chest opens, shows the upgrade(s)/evolution.
- Pause modal: Resume, list of current weapons/passives, Give up.
- End: "Stage clear!" or "You fell!", stats, weapon damage table, gold earned, Continue → onFinish(result).
- Reduced motion: no screen shake, fewer particles. No flashing. Text >= 13px.

## Meta + menus: js/meta.js, js/screens.js, js/ui.js (menus agent)
- Save key `mashup.surv.v1`: `{ gold, gems, unlocked:[heroIds], hero, stage /*best unlocked index 0..5*/, best:{ [stage]: seconds }, upgrades:{ might, maxhp, speed, magnet, luck, growth, revive } /*levels 0..5*/, stats }`.
- Start with 6 unlocked common heroes (one per role mix). New heroes come from a **Summon** (gacha-like but only gold, no real money): 300 gold, weighted by rarity, duplicates convert to gold; plus milestone unlocks (clear a stage = a guaranteed epic/legendary hero).
- Permanent upgrades shop (gold, rising cost) for the meta stats.
- Screens: **home** (big PLAY with the selected stage art and best time, the current hero standing on a pedestal, buttons to change hero and stage), **heroes** (grid of all 104: unlocked in colour with name/franchise, locked as silhouettes; detail sheet with quip, starting weapon, bonus, Select button), **summon** (machine/portal animation, reveal), **upgrades** (shop rows), **stages** (six arenas, locked until the previous is cleared, best time), **result** (after a run). Bottom tab bar: Play, Heroes, Summon, Upgrades. Big chunky cartoony buttons, same look as before.
- `js/ui.js` router: `nav.go(name, arg)`, `nav.play()` → `HK.runui.start(main, HK.meta.runOpts(), result => { const out = HK.meta.recordRun(result); nav.go('result', out); })`.
- index.html script order: chars_a, chars_b, cards, charart, weapons, survivor, meta, runui, screens, ui. (The lead updates index.html and sw.js.)
