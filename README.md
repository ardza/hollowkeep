# Mashup Mayhem: Survivors

A one-thumb horde-survival game for your phone, in the spirit of Vampire Survivors and Survivor.io, starring 107 collectible
heroes: parodies (plumber brothers, speedy hedgehogs, space knights, cereal mascots, fairy-tale disasters...) plus a few originals.

**Play:** https://ardza.github.io/hollowkeep/  (add it to your Home Screen; it works offline after the first load)

## How to play
- Hit **PLAY**. Put your thumb anywhere on the lower screen and drag to move. Your hero attacks on their own.
- Defeated foes drop gems. Collect gems to level up, then pick 1 of 3 upgrades: a new weapon, a weapon level, or a passive item.
- Survive 10 minutes. Mini-bosses arrive at 3:00 and 6:00 and drop chests; the stage boss arrives at 9:00.
- Get a weapon to level 5 while holding its paired passive, then open a chest: the weapon **evolves**.
- Every hero has a **SUPER** (9 kinds: shockwave, dash, freeze, barrage, heal, rage, clone army, vortex, bubble). It charges as you fight; tap the button bottom-right (or Space) when it's full.
- Catch the **Piggy Bandit** when it shows up for a pile of gold and a chest. Long kill **combos** pay bonus gold.
- Every one of the 107 heroes starts with their **own signature weapon** (Molotovs, grenades, anvils, shurikens...) that evolves into a themed super-version.
- Gold from runs buys **Summons** (1,000 gold; new heroes are meant to be earned) and permanent **Upgrades**.
- Heroes come in 5 classes: Common, Rare, Epic, Legendary and **Mythic**. Mythic is the rarest: 0.25% per summon or 1% of Arcade jackpots, and stage rewards never give one. Mykl is the only Mythic.
- Duplicate summons give **shards** that level heroes up (to level 10). **Daily missions** pay gold, plus a free summon for finishing all 3.
- **Bosses** each have their own themed moves (charges, leaps, bullet spirals, breath, lasers, meteors, clones...). Every move
  is painted on the ground first, so you can see it coming and step out of it. Final bosses learn a new move at half health.
- **One upgrade library** for every map: 27 weapons and 18 passives (plus your hero's own starting weapon), each weapon with an evolution.
  Every level-up is a random pick from the whole library, whatever map you're on.
- Every map has 5 **landmarks** in fixed spots (the same every run, so you learn the map). Arrows at the screen edge point to the ones
  you haven't claimed, with the distance. Stand in a landmark's ring to claim it: a **supply cache** (a chest), a **healing fountain**
  (refills every minute), a **vault** (coins and every gem on the map) or a guarded **relic** (+12% damage, +15 max HP for the run).
- Every stage has 6 **challenges** (tap the strip under a stage card) for gold and summon tickets: claim landmarks, find the relic,
  beat a boss fast, rack up kills and more. The stage sheet lists the landmarks you have found.
- The **Arcade** tab: spend **Prize Tokens** (earned in runs, plus one free spin a day) on the slot machine or scratch cards for gold,
  shards, tickets, or a small jackpot chance at a new hero. The exact odds are in the Arcade.
- The gear button on the home screen opens **Settings**: your stats, **Locker codes** (each code works once per device, even after a reset) and a two-tap **Reset account**.
- Clear a stage to unlock the next one. There are 6 stages, each harder than the last. Some goals award free heroes.

## Code
Plain HTML/CSS/JS, no build step, no external requests, no sound. Everything is drawn in code (canvas and SVG).
- `js/chars_a.js`, `js/chars_b.js`: the 107 characters (data). `js/cards.js`: shared helpers and the small enemy types.
- `js/weapons.js`: 15 weapons, 12 passives, 15 evolutions, 12 map weapons and 6 map passives (with evolutions), 107 signature weapons and evolutions, 107 supers, hero kits (data).
- `js/survivor.js`: the run simulation, including the 18 boss move sets (headless, deterministic with a seed). `js/runui.js`: the run screen, joystick and pop-ups.
- `js/charart.js`: character drawing. `js/worldart.js`: stage ground, weapon icons, shots and pickups.
- `js/meta.js`: progression, challenges, Prize Tokens and the arcade, and the save (localStorage). `js/screens.js`: menus. `js/ui.js`: router.
- `docs/SURVIVOR_SPEC.md`, `docs/V2_SPEC.md`, `docs/V3_SPEC.md`, `docs/V4_SPEC.md`: the design specs.

## Tests
- `node tests/survivor.test.js`: hundreds of bot runs on every stage. It checks every weapon and evolution works, runs always end,
  runs repeat exactly with the same seed, and win rates stay in range. It also checks every boss move can be dodged.
- `node tests/meta.test.js`: challenges, Prize Tokens, the arcade odds and payouts, and locker codes.
- `NODE_PATH=/opt/node-tools/node_modules node tests/perf/bench.js all`: frame-time and load benchmarks (needs Playwright).
