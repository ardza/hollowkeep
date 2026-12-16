# Hollowkeep

A bleak, dryly funny phone game. You rule a besieged northern keep for 20 days.

**Play:** https://ardza.github.io/hollowkeep/ (needs GitHub Pages switched on: Settings > Pages > Deploy from branch > `main` / root). Open on a phone and "Add to Home Screen"; it works offline after the first load.

## How to play
Each day has three parts:
1. **Court.** Three to five petitioners ask for things. Answer Yes, No or a Counter-offer. Each answer changes Gold, Food, Troops and Loyalty. Some answers are *promises* that come due days later (a lord you lend soldiers to may return them wounded, or turn on you).
2. **Build.** The scout says which lanes (North, East, South, West) get hit tonight. Tap a slot to build a Wall, Archer Tower, Spike Trap, Barracks (+soldiers each dawn) or Granary (+food each dawn). Walls and towers can be chewed up by raiders.
3. **Night.** Raiders (foot, riders, siege brutes, and a boss on night 20) march in. It plays out on its own; tap **Rally** and **Pour the Oil** when they are ready. Speed button for impatient rulers.

Food is eaten each dawn. Starvation costs loyalty and soldiers. You lose if the keep falls, loyalty hits zero (revolt), you starve three dawns running, or a broken promise catches up with you. Survive 20 nights to win. Each reign ends with a score and an epitaph. Progress autosaves.

## Files
- `js/config.js` balance numbers, buildings, enemies, abilities
- `js/petitions.js` petitions and promise flags (add more here)
- `js/engine.js` rules, `js/night.js` night simulation, `js/epitaph.js`, `js/art.js` drawing, `js/ui.js` screens
- `sw.js`, `manifest.webmanifest` offline and install support

## Tests (plain Node, no installs)
```
node tests/data.test.js     # petition/flag data checks
node tests/sim.test.js 1000 # 1000 random runs + sensible-bot runs, win rates, soft-lock check
```
Current balance: random play wins about 5-6%, a sensible bot about 50%.

No frameworks, no external requests, no tracking. All art is drawn with SVG and canvas.
