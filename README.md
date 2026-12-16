# Mashup Mayhem

A real-time card battler for your phone, in the spirit of Phone Destroyer and Clash Royale, starring 104 collectible parody characters
(plumber brothers, speedy hedgehogs, space knights, cereal mascots, fairy-tale disasters...). Every character has stats and most have an
ability that fires automatically on a cooldown: taunt, charge, heal, freeze, summon, clone, revive and more.

**Play:** https://ardza.github.io/hollowkeep/  (add it to your Home Screen; it works offline after the first load)

## How to play
- Hit **PLAY** to fight the next stage. Drag a card from your hand onto your half of the field (or tap a card, then tap the field).
- Cards cost energy (the purple bar). Energy refills over time and doubles in the last minute.
- Destroy the enemy base, or have more base left when the 3 minutes run out. Ties go to sudden death.
- Wins give trophies, gold and chests. Chests give cards; copies plus gold upgrade cards. 60 stages, a boss every 10.
- **Deck** tab: build your 8-card deck. **Cards** tab: your collection, stats, abilities and upgrades. **Road** tab: all stages.

## Code
Plain HTML/CSS/JS, no build step, no external requests, no sound.
- `js/chars_a.js`, `js/chars_b.js` the 104 characters (data). `js/cards.js` spells, tokens, helpers and balance patches.
- `js/battle.js` the match simulation and the computer opponent. `js/charart.js` all drawing (characters, cards, arenas).
- `js/battleui.js` the battle screen. `js/screens.js` menus. `js/meta.js` progression and save. `js/ui.js` router.
- `docs/SPEC.md` the design spec.

## Tests
`node tests/battle.test.js` checks the data, runs 2000 AI-vs-AI matches (no stuck games, every ability fires), and reports card win rates and AI skill levels.
