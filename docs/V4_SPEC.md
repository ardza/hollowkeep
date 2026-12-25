# v4: unique bosses and map-based power-ups (from Zach's playtest)

**Playtest feedback:**
1. "The bosses, at least for the first 2 or 3 levels, seem to have the same exact moves as each other."
   - Today every boss and mini-boss does the same thing: a telegraphed dash, plus a bullet ring for later minis and the final boss.
2. "The random power-ups you can get (not the starting ones): add a few more and maybe make them map based."

## Ownership
- **Engine agent:** js/survivor.js, js/weapons.js, tests/survivor.test.js
- **Art agent:** js/runui.js, js/worldart.js
- **Lead:** js/meta.js, js/screens.js, js/ui.js, style.css, js/cards.js, docs, index.html, sw.js

## 1. Unique bosses
Each stage has 2 mini-bosses (3:00 and 6:00) and 1 final boss (9:00), so there are 18 bosses in all. `stagePool(idx)` is deterministic:

| Stage | Mini-boss 1 | Mini-boss 2 | Final boss |
|---|---|---|---|
| 0 | b_minnowtaur | a_speedhog | b_fairy_godmum |
| 1 | a_subpar_zero | b_robocopier | a_gokoo |
| 2 | b_jawsome | a_vegetable_prince | b_xeno_queen |
| 3 | a_king_browser | b_captain_smirk | a_seffy_roast |
| 4 | b_prey_dator | a_incredible_bulk | b_yodel |
| 5 | b_medusa | b_spook_sweepers | b_doc_flux |

### Engine: a boss move library
Build about 16 telegraphed moves. Each one telegraphs first (fx record) and then resolves. Every one must be dodgeable by moving, with a fair telegraph of 0.6–1.2 s.
- `charge`: the existing dash.
- `leap`: jumps to where the hero is; a target circle telegraphs, then a landing shockwave.
- `slam`: a ground-pound ring around the boss.
- `ring`: a bullet ring.
- `spiral`: a rotating bullet stream for about 2.5 s.
- `fan`: an aimed 3–7 shot fan.
- `homing`: slow homing orbs that expire.
- `summon`: calls a ring of minions.
- `blink`: vanishes and reappears beside the hero after a short warning, then swipes.
- `breath`: a cone in front of the boss (fire, ice or gas; ice slows the hero).
- `trail`: leaves hostile puddles where it walks for a few seconds.
- `shield`: takes 80% less damage for about 3 s, with a visible shield, and heals a little; the hero should back off.
- `pull`: drags the hero toward the boss for about 1.5 s.
- `sweep`: a laser sweeping about 140° around the boss.
- `meteor`: 5–8 telegraphed circles around the hero, then impacts.
- `clone`: 2 weak decoy copies at 8% HP that look the same.

### Engine: a hand-written kit per boss
- `BOSS_KITS[charId] = { moves: [...3–4 move ids], names: { moveId: 'Themed Move Name' }, sig: moveId }`, themed to each parody. Examples:
  - Minnow-taur: "Labyrinth Bull Rush" (charge), "Maze Quake" (slam), "Horn Toss" (fan).
  - Fairy Godmumble: "Bibbidi-Barrier" (shield), "Pumpkin Bombs" (meteor), "Glass Slipper Spiral" (spiral).
  - Sub-Par Zero: "Brain Freeze Breath" (breath, ice), "Ice Ball Fan" (fan), "Cold Shoulder Blink" (blink).
- **Rules:**
  - Within a stage, the 3 bosses must not share their signature move, and at most 1 move overall.
  - Mini-bosses use 2–3 moves.
  - The final boss uses 3 moves, plus a 4th that it unlocks below 50% HP ("phase 2", with an event).
  - Moves rotate, never the same move twice in a row. The gap between moves shortens as HP drops.
- **Events:** `bossmove { id: moveId, name, x, y, boss: E.uid }` when a move starts, so the UI can pop the move name. Also `bossphase { name }`.
- **fx records:** `{ kind: 'boss', move, x, y, ang, r, w, len, t, life, phase: 'tell'|'hit', e: uid, ...move-specific }`. Document the exact fields for each move in the survivor.js header.
- Hostile puddles, beams and orbs reuse `eshot`, or new hostile shot kinds, with `hostile: true` and `boss: true`. Document them.
- **Balance:** boss fights should be harder to *read* but not much deadlier. Keep the stage win rates in the test bounds, and tune the damage of each move.

### Art: run screen
- Telegraphs that read instantly on a phone:
  - red or orange ground decals: circles, cones, lines, rings, landing targets, meteor markers;
  - a pulsing warning as a move is about to land;
  - impact effects (debris, shockwaves).
- Distinct looks for each move: ice breath vs fire breath vs gas, shield bubble, laser sweep beam, homing orbs, puddle trail, clone shimmer, blink smoke puff, pull wind lines.
- On `bossmove`, a small banner pops over the boss with the move name, e.g. "MAZE QUAKE!". On `bossphase`, a bigger "PHASE 2!" banner.
- No flashing, and reduced motion respected.

## 2. Map power-ups
- **12 new weapons** (2 per stage) and **6 new passives** (1 per stage), offered in level-ups only on their own stage. The 15 generic weapons and 12 generic passives stay everywhere.
- Each map weapon has a themed evolution. It evolves with its stage's passive, or with a generic passive if that fits better.
- **New shot kinds,** so these feel genuinely new, not reskins:
  - `turret`: drops a sentry that shoots the nearest foe for N seconds, up to `count` at a time.
  - `trail`: the hero leaves a damaging trail behind them while moving.
  - `sweep`: a beam that rotates around the hero.
  - `ricochet`: a projectile that bounces off the view edges.
  - `geyser`: random eruptions near foes, telegraphed, that launch them.
  - `tether`: links the hero to up to N nearby foes with a damaging beam, plus a slight pull.
- New passives may combine two existing stats at smaller values (e.g. +4% might and +4% area).
- **Data:**
  - Add `stage: '<stage id>'` to each map weapon and map passive.
  - `HK.weapons.MAP_WEAPONS`, `MAP_PASSIVES` and `MAP_EVOLUTIONS` (arrays).
  - `HK.weapons.stageGear(stageId)` returns `{ weapons:[ids], passives:[ids] }`.
- **Suggested themes** (the engine agent may improve them, as long as they stay PG-13 parody):

| Stage | Weapon 1 | Weapon 2 | Passive |
|---|---|---|---|
| cul_de_sac | Lawn Sprinkler (sweep, water) | Garden Gnome Sentry (turret) | Neighbourhood Watch |
| food_court | Soda Geyser (geyser) | Hot Sauce Trail (trail, fire) | Free Refills |
| haunted_mall | Possessed Mannequin (turret) | Ghost Tether (tether) | Mall-Walker Sneakers |
| space_dump | Space Junk Ricochet (ricochet) | Tractor Beam (tether or sweep) | Zero-G Boots |
| volcano_spa | Hot Stone Massage (ricochet) | Steam Vent (geyser) | Cucumber Eye Mask |
| retro_arcade | Pixel Snake (trail) | Claw Machine (turret or rain grab) | Extra Life Coin |

- Each new entry uses an existing glyph where one fits, or a new glyph that the art agent adds. **New glyphs to add:** gnome, sprinkler, soda, mannequin, lantern, satellite, steam, claw, pixel, joystick, hotsauce, cucumber.
- **Icons:** `iconSVG(id)` covers every new weapon, passive and evolution.
- **Level-up cards:** map items carry a small "MAP" tag.
- **Tests:** every map weapon fires and deals damage on its own stage, is never offered on other stages, and its evolution is reachable. Determinism holds, and the stage win rates stay in bounds.

## 4. v5 changes (supersede parts of the above)
- **Upgrade library:** the map weapons and passives are no longer tied to a stage; every level-up and chest draws from one library (15 + 12 weapons, 12 + 6 passives) on every stage. `opts.locked` still works in the engine but the meta layer no longer locks anything.
- **Landmarks (points of interest):** 5 per stage at fixed spots (`HK.run.stagePois`): 2 supply caches, a healing fountain, a vault and a guarded relic. Claim by standing in the ring for 1.2 s. The save remembers found landmarks (`S.pois`).
- **Challenges:** rewards are only gold and summon tickets. Beating a boss no longer recruits it, and nothing unlocks gear. New landmark challenges (claim 3, claim the relic, claim all 5).

## 3. Added during v4 (lead)
- **Map challenges** (`HK.meta.CHALLENGES`, 6 per stage): checked when a run on the stage ends; each pays once.
  - Rewards: gold, summon tickets, recruiting a stage boss as a hero, or unlocking the stage's 2nd map weapon. Until then it is passed to the engine as `opts.locked`.
  - The engine reports `dmgTaken, healed, noHitBest, chests, bossFights[{id,slot,spawnT,killT}], mapPicks, mapEvolved` in its result.
- **Prize Arcade** tab, with **Prize Tokens**:
  - Earning: 3 to start; +1 for surviving 3:00, +1 per mini-boss (max 2), +2 for a clear; one free spin a day.
  - Slots cost 1 token, scratch cards 3. Prizes are rolled from published tables first (`slotOdds()`, `scratchOdds()`), then the reels or card are dressed to match.
  - Jackpot = a hero you don't own (55% rare, 33% epic, 12% legendary), or 1,000 gold if you own them all.
- **New heroes:** Mykl (b_mykl, legendary, bespoke art with a back view for the Booty Quake turn-and-shake), Drunk White Girl (b_becky, epic), Donald Rump (b_rump, legendary).
  - All three are excluded from stage boss pools, so the boss table above is unchanged.
