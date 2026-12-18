# Mashup Mayhem: Survivors

A one-thumb horde-survival game for your phone, in the spirit of Vampire Survivors and Survivor.io, starring 104 collectible
parody heroes (plumber brothers, speedy hedgehogs, space knights, cereal mascots, fairy-tale disasters...).

**Play:** https://ardza.github.io/hollowkeep/  (add it to your Home Screen; it works offline after the first load)

## How to play
- Hit **PLAY**. Put your thumb anywhere on the lower screen and drag to move. Your hero attacks on their own.
- Defeated foes drop gems. Collect gems to level up, then pick 1 of 3 upgrades: a new weapon, a weapon level, or a passive item.
- Survive 10 minutes. Mini-bosses arrive at 3:00 and 6:00 and drop chests; the stage boss arrives at 9:00.
- Get a weapon to level 5 while holding its paired passive, then open a chest: the weapon **evolves**.
- Every hero has a **SUPER** (9 kinds: shockwave, dash, freeze, barrage, heal, rage, clone army, vortex, bubble). It charges as you fight; tap the button bottom-right (or Space) when it's full.
- Catch the **Piggy Bandit** when it shows up for a pile of gold and a chest. Long kill **combos** pay bonus gold.
- Every one of the 104 heroes starts with their **own signature weapon** (Molotovs, grenades, anvils, shurikens...) that evolves into a themed super-version.
- Gold from runs buys **Summons** (1,000 gold; new heroes are meant to be earned) and permanent **Upgrades**.
- Duplicate summons give **shards** that level heroes up (to level 10). **Daily missions** pay gold, plus a free summon for finishing all 3.
- The gear button on the home screen opens **Settings**: your stats and a two-tap **Reset account**.
- Clear a stage to unlock the next one. There are 6 stages, each harder than the last. Some goals award free heroes.

## Code
Plain HTML/CSS/JS, no build step, no external requests, no sound. Everything is drawn in code (canvas and SVG).
- `js/chars_a.js`, `js/chars_b.js`: the 104 characters (data). `js/cards.js`: shared helpers and the small enemy types.
- `js/weapons.js`: 15 weapons, 12 passives, 15 evolutions, 104 signature weapons and evolutions, 104 supers, hero kits (data).
- `js/survivor.js`: the run simulation (headless, deterministic with a seed). `js/runui.js`: the run screen, joystick and pop-ups.
- `js/charart.js`: character drawing. `js/worldart.js`: stage ground, weapon icons, shots and pickups.
- `js/meta.js`: progression and save (localStorage). `js/screens.js`: menus. `js/ui.js`: router.
- `docs/SURVIVOR_SPEC.md`, `docs/V2_SPEC.md`, `docs/V3_SPEC.md`: the design specs.

## Tests
- `node tests/survivor.test.js`: hundreds of bot runs on every stage. It checks every weapon and evolution works, runs always end,
  runs repeat exactly with the same seed, and win rates stay in range.
- `NODE_PATH=/opt/node-tools/node_modules node tests/perf/bench.js all`: frame-time and load benchmarks (needs Playwright).
