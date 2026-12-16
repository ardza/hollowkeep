# MASHUP MAYHEM — shared build spec (read fully before writing code)

A portrait phone game: a real-time card battler, a mix of South Park: Phone Destroyer and Clash Royale, starring 100+ collectible
PARODY characters. Plain HTML/CSS/JS, no frameworks, no build step, no external requests, no sound at all. Served by GitHub Pages.
Every JS file uses this wrapper so it loads in the browser and in Node tests:
`(function (root) { 'use strict'; const HK = (root.HK = root.HK || {}); ...; if (typeof module !== 'undefined') module.exports = ...; })(typeof window !== 'undefined' ? window : globalThis);`
(The global namespace is `HK` for historical reasons.)

## Parody rules (important)
Characters are affectionate parodies of famous FICTIONAL character archetypes (games, films, cartoons, comics, anime, books, myths).
Use pun/twisted names that evoke the original without using the real trademarked name (e.g. a plumber hero "Mustachio Bros.", a
hedgehog "Sonnie the Speedhog", a wizard boy "Harold Potty"). Never real people/celebrities/politicians. No logos, no copied art,
no quotes from the works. PG-13 humour: silly, cheeky, no gore, no sexual content, no slurs.

## Match rules
- Arena logical size 360 x 600 (y grows down). My base at (180, 548), foe base at (180, 52), base radius 40, base HP 3000 each (at level 1).
  Each base has an auto turret: range 150, 60 dmg every 1.0 s at the nearest enemy unit.
- Match lasts 180 s. Last 60 s = DOUBLE ENERGY (regen x2). Energy 0..10, start 5, regen 1 per 1.4 s.
- Win: destroy the foe base, or at time-up have the higher base HP fraction. Equal fractions: SUDDEN DEATH +30 s, first base damage wins; still equal → loss.
- Deck = 8 cards, hand = 4 (+ "next" preview); a played card goes to the back of the queue (Clash cycle).
- Player deploys by dragging/tapping a card onto their half: y in [330, 520], x in [20, 340]. Spells can target anywhere.
- Enemy AI plays by the SAME rules (its own deck, energy, hand) into its half: y in [80, 270].
- Units walk toward the nearest enemy unit within aggro range 120 (melee) / their range+40 (ranged); otherwise straight toward the foe base. They attack the base when in range of its radius.

## Character card schema — HK.cards.CHARACTERS (array, >= 100 entries)
```
{ id:'snake_case', name:'Pun Name', parodyOf:'archetype note for us (never shown)', franchise:'short display tag e.g. "Plumber-verse"',
  rarity:'common'|'rare'|'epic'|'legendary', cost:1..8, role:'tank'|'melee'|'ranged'|'swarm'|'support'|'siege'|'assassin',
  hp, dmg, rate /*s between hits*/, range /*px, melee 18-26, ranged 90-160*/, speed /*px/s: slow 30, normal 45, fast 65, very fast 85*/,
  count /*units spawned per card, default 1*/, targets:'any'|'base' /*base = siege: ignores units*/, splash /*0 or radius px*/,
  ability: null | { kind, cd /*s, first trigger after cd since deploy*/, ...params },  // passives have cd:0
  quip:'one funny line shown on the card (original)', look:{...see below} }
```
Stat budget (level 1, before ability): melee single unit ≈ hp 150*cost, dps (dmg/rate) ≈ 18*cost. Ranged: hp x0.55, dps x0.9.
Swarm (count n): split hp/dps across n with a 10% bonus. Siege (targets:'base'): hp x1.2, dps x1.6 vs base only. Strong ability → shave 10-25%.
Rarity mostly sets ability strength and stat flair; costs: common 1-4, rare 2-5, epic 3-6, legendary 4-8. Aim ~40 common, 30 rare, 20 epic, 12 legendary.

### Ability kinds (engine implements exactly these; params as listed; amounts are fractions unless noted)
| kind | params | effect |
|---|---|---|
| taunt | r, dur | enemies within r must target me for dur |
| charge | dist, dmgMult, stun | dash dist toward nearest enemy/base, hit for dmg*dmgMult, stun target |
| heal | r, amt | heal allies in r by amt * their max hp |
| shield | r, amt, dur, self:bool | absorb shield amt*maxhp on self (or allies in r) |
| stomp | r, dmgMult, stun | AoE dmg*dmgMult around me, stun |
| summon | token, n | spawn n tokens next to me (token ids below) |
| rage | dur, atk, spd | self: dmg x atk, speed x spd for dur |
| aura | r, atk?, spd?, regen? | PASSIVE (cd 0): allies in r get dmg x(1+atk), speed x(1+spd), heal regen*maxhp per s |
| slow | r, pct, dur | enemies in r move/attack pct slower for dur |
| volley | n, dmgMult | fire n projectiles at up to n enemies in range, dmg*dmgMult each |
| snipe | dmgMult, rangeMult | shot at the highest-hp enemy within range*rangeMult |
| blink | dist | teleport up to dist forward (toward foe base or behind nearest enemy) |
| stun | dur | stun the current target for dur |
| freeze | r, dur | stun every enemy within r for dur |
| energy | amt | owner gains amt energy (integer) |
| drain | amt | opposing player loses amt energy |
| explode | r, dmgMult | PASSIVE: on death AoE dmg*dmgMult in r |
| lifesteal | pct | PASSIVE: heal pct of damage dealt |
| revive | hpFrac | PASSIVE: once, on death come back with hpFrac hp |
| clone | hpFrac | spawn a copy of myself at hpFrac stats (copy has no ability) |
| fear | r, dur | enemies in r walk away from me for dur |
| pull | r | yank enemies in r toward me |
Tokens (defined by the engine, summonable): pip (tiny melee), drone (tiny ranged), goo (slow blob), bot (sturdy mini), imp (fast biter), skelly (bony melee).

### look schema (procedural art; ONLY these values)
```
look: { body:'round'|'tall'|'stocky'|'tiny'|'wide'|'robot'|'blob'|'ghost'|'beast'|'slim',
        skin:'#hex', outfit:'#hex', outfit2:'#hex', 
        head:'none'|'spiky'|'long'|'bald'|'bun'|'mohawk'|'curly'|'helmet'|'knight'|'cap'|'tophat'|'wizard'|'crown'|'hood'|'bandana'|'ears'|'catears'|'horns'|'antennae'|'halo'|'mask'|'bucket'|'afro'|'ponytail',
        hairColor:'#hex',
        face:'smile'|'grin'|'angry'|'derp'|'cool'|'grumpy'|'scared'|'sleepy'|'evil'|'robot'|'visor'|'beak'|'snout'|'fangs',
        prop:'none'|'sword'|'bigsword'|'lightblade'|'staff'|'wand'|'shield'|'blaster'|'bow'|'hammer'|'pan'|'book'|'bomb'|'axe'|'spear'|'guitar'|'mic'|'claws'|'fists'|'trident'|'scythe'|'whip'|'phone'|'umbrella'|'broom'|'pizza'|'banana',
        propColor:'#hex',
        extra:'none'|'cape'|'glasses'|'mustache'|'beard'|'scarf'|'wings'|'tail'|'backpack'|'belt'|'armor'|'tie'|'eyepatch'|'jetpack'|'shell'|'mask'|'bowtie'|'chain',
        size: 0.8..1.6 }
```

## Spells — HK.cards.SPELLS (engine agent), ~10 gag spells
`{ id, name, rarity, cost, kind:'aoe'|'slow'|'heal'|'rage'|'freeze'|'poison'|'summon'|'knockback', r, dmg?, dur?, ..., quip, icon:'fireball'|'banana'|'hug'|'coffee'|'ice'|'cloud'|'meteor'|'magnet'|'confetti'|'storm' }`

## HK.cards helpers (engine agent writes js/cards.js core; characters come from js/chars_a.js + js/chars_b.js)
`js/chars_a.js` sets `HK.charsA = [...]`, `js/chars_b.js` sets `HK.charsB = [...]`. js/cards.js builds:
`HK.cards = { CHARACTERS, SPELLS, TOKENS, ALL /*chars+spells*/, byId(id), levelMult(level) /* 1 + 0.10*(level-1) */, MAX_LEVEL: 10,
  copiesNeeded(level) /* to go level -> level+1: [_,2,4,10,20,50,100,200,400,800] */, upgradeGold(level) /* [_,5,20,50,150,400,1000,2000,4000,8000] */,
  RARITY: { common:{startLevel:1}, rare:{startLevel:3}, epic:{startLevel:6}, legendary:{startLevel:9} } }`
(Card level is displayed as rarity startLevel + upgrades, Clash-style; stats use levelMult of the displayed level minus startLevel+1? NO — keep it simple: stats use levelMult(level) where every card starts at level 1.)

## HK.battle (js/battle.js) — headless, deterministic with seed
```
create(opts) -> B
opts = { seed, me:{ deck:[{id,level}], baseLevel /*1+*/ }, foe:{ deck:[{id,level}], baseLevel, ai:1..10 /*skill*/, name },
         arena:'id', duration:180, foeBaseHpMult:1, myBaseHpMult:1 }
step(B, dt)            // dt <= 0.05; the AI for side 'e' runs inside step
play(B, handIndex, x, y) -> {ok, reason}   // player side 'p'
B: { t, duration, phase:'normal'|'double'|'sudden'|'over', me:{energy, hand:[{id,level,cost}], next:{id,level}, base:{x,y,hp,max}}, foe:{...same, name},
     units:[U], zones:[Z], projectiles:[P], over, result, events, recordEvents }
U: { uid, id, side:'p'|'e', x, y, r, hp, max, shield, state:'walk'|'attack'|'stun', face /*-1 up, 1 down*/, abCd, abMax /*for charge ring*/, buffs, hitT /*s since hit*/, level, token:bool }
Z: { kind, x, y, r, t, dur, side }   P: { x, y, tx, ty, kind:'arrow'|'bolt'|'rock'|'magic'|'bullet', t }
result: { won, how:'base'|'time'|'sudden'|'loss', time, myHp, foeHp, kills, lost }
events (when B.recordEvents, cap 600, drain with B.events.splice(0)): spawn, hit{x,y,dmg,uid}, die{x,y,id,side}, ability{uid,id,kind,x,y,r},
  basehit{side,dmg}, spell{id,x,y,r}, played{side,id,x,y}, double, sudden, over
HK.ai — inside battle.js: decides what side 'e' plays: counter-placement (defend when attacked, push with tank+support, spells on clusters), skill 1..10 changes reaction time, waste and cleverness.
```

## HK.art (js/charart.js) — all drawing
```
charShapes(look) -> list of shape primitives (polygons/circles/rects with fill), in a 64x64 box, facing the viewer, chibi proportions (big head)
drawChar(ctx, idOrLook, x, y, size, o)  // o = { side:'p'|'e', t /*anim time*/, moving, attacking, hurt:0..1, face:-1|1, stunned, shield }
charSVG(idOrLook, size) -> '<svg ...>' string (same shapes) for cards/collection
cardFace(id, level, opts) -> SVG string: rarity frame (common grey, rare orange, epic purple, legendary rainbow-ish gold), portrait, cost gem,
                            name, level badge, opts {w,h,ready,selected,small,count,needed /*upgrade progress bar*/}
drawArena(ctx, arenaId, o), drawBase(ctx, side, x, y, hpFrac, arenaId), drawZone(ctx, z), drawProjectile(ctx, p), spellIcon(id, size) -> SVG
ARENAS: 6 ids: 'cul_de_sac','food_court','haunted_mall','space_dump','volcano_spa','retro_arcade' (each with names + palette)
```
Player units: blue team ring/shadow + small blue banner; enemy units: red ring. Strong silhouettes readable at 24-40px.

## HK.meta (js/meta.js, written by the lead) — progression & save
```
HK.meta.state  // { v, gold, gems, trophies, stage /*next stage index*/, coll:{ id:{ level, count } }, deck:[8 ids], chests:[{type}], stats:{wins,losses,played}, seen:{} }
load(), save(), reset()
owned(id), cardLevel(id), canUpgrade(id) -> {ok, gold, copies}, upgrade(id) -> bool, setDeck(ids) -> bool, deckCards() -> [{id,level}]
STAGES: [ { n, name, foeName, title, taunt, arena, ai, deck:[{id,level}], reward:{ chest, gold } } ] (60 stages, a boss every 10)
battleOpts(stageIndex) -> HK.battle opts
recordResult(stageIndex, result) -> { won, trophies, gold, chest /*type or null*/, unlocked /*new stage?*/ }
CHESTS: { wood, silver, gold, magic, legendary } ; openChest(type) -> { gold, cards:[{id,count,isNew}] }
```

## Screens (js/screens.js) — HK.screens.show(name, mainEl, nav, arg)
names: 'home' (big PLAY on next stage, trophies, chests to open, nav buttons), 'collection' (all cards grid, owned/locked, tap → card detail with stats, ability text, upgrade button), 'deck' (8 slots + collection, tap to swap), 'road' (stage list / trophy road with bosses), 'chest' (opening animation: cards revealed one by one, tap to continue), 'result' (after battle: win/loss, gold, chest earned).
nav = { go(name, arg), play(stageIndex) }  — the router (js/ui.js, lead) implements nav and the battle screen hand-off.

## Battle screen (js/battleui.js) — HK.battleui.start(mainEl, opts, onFinish) -> stop()
Top: foe name + base HP, timer (shows DOUBLE ENERGY / SUDDEN DEATH), my base HP. Canvas arena. Bottom tray: energy bar (10 pips + number), next card, 4 hand cards ~72x100.
Drag a card into my half (ghost + deploy zone glow + placement preview) or tap card then tap arena. Ability triggers show a small icon pop and ring.
Floating damage numbers, hit sparks, puffs, screen shake on base hits (all motion effects OFF with prefers-reduced-motion). Pause button. x2 speed button.
After `B.over` (~900 ms) an overlay: Victory / Defeat with stats → Continue → onFinish(result, B).
