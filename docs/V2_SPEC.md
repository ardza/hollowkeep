# Mashup Mayhem: Survivors, v2 "twice as good" spec

v1 is live: engine, run screen, menus, art. This pass adds player agency, collection depth and juice.
The rules from docs/SURVIVOR_SPEC.md still hold: plain JS IIFE modules, no external requests, no sound, no flashing,
reduced motion respected, touch targets of 44px or more, PG-13, parody names only, deterministic engine.

## Ownership (do not edit files you do not own)
- **Engine agent:** js/survivor.js, js/weapons.js, tests/survivor.test.js
- **Run screen agent:** js/runui.js, js/worldart.js
- **Menus agent:** js/meta.js, js/screens.js, js/ui.js, style.css
- **Lead:** js/cards.js (adds the `piggy` token look), index.html, sw.js, README, docs

## 1. Hero SUPER moves (the headline feature)
Every hero has a signature super. It charges during the run, and when it is full the player taps a big button to unleash it.

### Data (`js/weapons.js`)
- `HK.weapons.SUPERS`: 9 types `{ id, name, desc, color, icon: 'super_<id>' }`:
  - `nova`: a huge shockwave from the hero, with damage and big knockback.
  - `dash`: 3 rapid dashes in the move direction. The hero is invulnerable while dashing and damages everything along the path.
  - `freeze`: freezes every foe on screen for about 3.5 s and damages them.
  - `barrage`: about 40 homing projectiles over 2 s.
  - `heal`: heals about 50% of max HP, gives a short shield, and drains HP from foes nearby.
  - `rage`: 6 s frenzy: about double weapon damage, half cooldowns, faster movement.
  - `army`: 6 chibi clones of the hero fight for 8 s.
  - `vortex`: pulls every on-screen foe into one point, then it explodes.
  - `bubble`: 5 s of invulnerability inside a bubble that hurts and repels foes it touches.
- Map character `ability.kind` to a type:
  - stomp, explode, aura → nova
  - charge, blink → dash
  - freeze, slow, stun, fear → freeze
  - volley, snipe, energy → barrage
  - heal, lifesteal, drain, revive → heal
  - rage → rage
  - summon, clone → army
  - pull, taunt → vortex
  - shield → bubble
  - none → pick by role: tank → bubble, melee → nova, ranged → barrage, support → heal, swarm → army, siege → vortex.
- `HK.weapons.heroSuper(charId)` returns `{ type, name, desc, power, color }`:
  - `name` is a **hero-specific funny name for all 104 heroes**, e.g. Gokoo → "Over-Nine-Thousand Yell", Plumbo → "Wrench Tornado". Write them all, PG-13, no real quotes from the source works.
  - `power` scales with rarity: common 1.0, rare 1.15, epic 1.3, legendary 1.5.

### Engine (`js/survivor.js`)
- `R.hero.superCharge` is 0..1, and `R.hero.superReady` is a boolean.
- **Charge rate:** each kill adds a little, and time adds a little. Tune it so the first super is ready around 0:40–0:55 and later ones every 35–50 s. Elites and bosses give more charge.
- `HK.run.useSuper(R)` returns true if it fired. It fires only when the super is ready, no choice is pending, and the run is not over. It emits `{type:'super', super: type, x, y, name}` and puts a visual record in `R.fx`: `{ kind: 'super', type, x, y, t, life, r }`. That record lets runui draw rings, dash trails, vortexes and so on.
- **Power:** a super must clear or crush a whole screen in the early game, and still matter at minute 9 (scale with hero level and time). It is a "get out of trouble" button.
- `opts.heroLevel` (1..10) gives +6% damage and +6% max HP per level above 1.

### Run screen (`js/runui.js`)
- **SUPER button:**
  - Bottom-right, 76px circle, safe-area aware.
  - Shows the hero portrait, with the super icon as a badge.
  - A ring fills as it charges.
  - When ready, a slow glow pulses (no flashing) and the label reads "SUPER!".
  - The joystick must never start on the button.
  - The **Space** key also fires it.
- **On activation:**
  - a brief freeze-frame of about 120 ms (hit-stop);
  - a banner with the super's name, e.g. "OVER-NINE-THOUSAND YELL!";
  - full-screen effects per type, drawn from `R.fx` super records.
  - Reduced motion: no shake, shorter effects.

## 2. Hero levels from duplicates (collection depth)
- **Meta:** each hero has `level` (1..10) and `shards`.
  - A duplicate summon gives shards: common 5, rare 8, epic 12, legendary 20. It also still gives a little gold (about 30% of the old duplicate gold).
  - Level-up cost: shards `[0,5,10,15,20,30,40,50,65,80]` per level, plus gold `level * 120`.
  - `HK.meta.heroLevel(id)`, `heroShards(id)`, `levelUpHero(id)`; `runOpts()` includes `heroLevel`.
- **Hero sheet:** level badge, a shards bar (x/y), a "Level up" button with its gold cost, the next-level preview (+6% damage / +6% HP), and the **super** (name, type icon, description).
- **Hero grid:** a level badge on owned heroes, and an arrow badge when a hero can level up.
- **Home:** show the selected hero's super name under the hero.

## 3. Treasure piggy (excitement spike)
- **Engine:** a "Piggy Bandit" (token id `piggy`, look in cards.js) appears at about 1:30, 4:30 and 7:30, plus a 15% chance during swarm events.
  - It is fast and flees the hero, with a little zig-zag. It despawns after 20 s if not killed.
  - It has moderate HP.
  - On death it bursts: 25–40 coins plus 1 chest.
  - Events: `{type:'piggy'}` on spawn and `{type:'piggyEscape'}` if it gets away.
- **runui:**
  - On spawn, a banner "A Piggy Bandit appeared! Catch it!".
  - An edge marker in gold with a pig face.
  - It is drawn with the normal enemy art via the `piggy` look, with a sparkle trail.
  - Coins pour out on death.

## 4. Combos and juice
- **Engine:**
  - `R.combo` counts kills with no gap longer than 1.6 s; `R.comboBest` keeps the best.
  - At 100, 250, 500 and 1000 it emits `{type:'combo', n, gold}` with a gold bonus of 5, 15, 40 and 100.
  - The result includes `comboBest`.
- **runui:**
  - A combo counter shows at the right edge under the HUD once the combo reaches 10. It pops on milestones and fades when the combo breaks.
  - Hit-stop of about 60 ms when a boss or mini-boss dies.
  - A gentle camera punch when the hero takes big damage. Reduced motion: none.
  - Level-up choice cards are tinted by type: weapon in blue, passive in green, evolution in gold.

## 5. Daily missions (reasons to come back)
- **Meta:**
  - 3 daily missions, picked deterministically from the local date (YYYY-MM-DD), from a pool of about 15 templates:
    - defeat N foes
    - survive M minutes
    - reach level L
    - evolve a weapon
    - use your super K times
    - catch a Piggy Bandit
    - beat a mini-boss
    - collect G gold in runs
    - play with a Rare+ hero
    - reach a 250 combo
    - …
  - Progress comes from `recordRun(result)`. That needs `result.supersUsed`, `piggies`, `evolutions`, `comboBest`, `minibossKills`, which the engine provides in the result.
  - Rewards are 60–200 gold each, plus a bonus of +1 free summon ticket for completing all 3.
  - Tickets: `state.tickets`. Summon x1 can be paid with a ticket instead of gold.
- **Home:** a missions card with 3 rows, each with progress and a Claim button. A badge appears when a reward is claimable.
- **First-run tutorial:** the first run shows the existing "Drag anywhere to move" hint, plus a one-time "Tap SUPER when it's full!" pointer when the first super becomes ready (runui; the flag lives in localStorage key `mashup.surv.tut`).

## 6. Result additions
- **Engine:** `result` gains `supersUsed`, `piggies`, `comboBest`, `evolutions` (count) and `minibossKills`.
- **Result screen:**
  - the best combo;
  - mission progress ticks gained this run;
  - a "Hero shards" note, if any.

## Testing (each agent)
- **Engine:** survivor.test.js must still pass. Add:
  - every hero's super fires and deals damage or heals;
  - a bot that uses its super when ready survives noticeably longer than one that never uses it;
  - determinism holds;
  - piggy spawns and either dies or escapes.
- **UI agents:**
  - Playwright at 390x780 with `deviceScaleFactor: 2` and touch: look at the screenshots and fix anything that looks cheap.
  - Zero console errors.
  - Reduced motion on.
- Keep scratch files in your own scratchpad subfolder. Never kill processes you did not start.
