# Hollowkeep v3: real-time card battler (Phone Destroyer style) — shared spec

Night battle: you hold a DECK of 8 cards, a HAND of 4, and ENERGY (0..10, regenerates). Tap a card, tap the arena (your half) to deploy a unit / drop a spell / place a building. Your units march UP the screen toward the raider WARCAMP (top); raider units march DOWN toward your KEEP (bottom). Win by destroying the Warcamp OR by keeping the Keep alive until DAWN (timer). Lose when the Keep hits 0 HP.

All files are plain browser JS (IIFE wrapper `(function(root){... HK=root.HK=root.HK||{} ...})(typeof window!=='undefined'?window:globalThis)`), also loadable in Node (`if(typeof module!=='undefined') module.exports=...`). No frameworks, no external requests. Flat low-poly art, small dark palette (bg #14171c, panel #1e232b, ink #e8e2d0, muted #8b8f98, gold #d4a63a, food #7fae5a, troops #6f93c9, loyalty #c0587a, danger #c8493d). No flashing. Respect prefers-reduced-motion (no shake/particles). Touch targets >= 44px. Portrait phone.

## Arena coordinates (logical units, canvas 360 x 600, y grows DOWN)
- Warcamp (enemy base): x=180, y=56, radius 38. Keep (player base): x=180, y=548, radius 38.
- Three visual lanes at x = 72, 180, 288 (just roads: units may stand anywhere and walk toward the nearest enemy / base).
- Player deploy zone: y in [370, 520], x in [24, 336]. Spells may target anywhere.
- Player units face UP (walk y decreasing); enemy units face DOWN.

## Card ids (fixed; data in js/cards.js)
Units (player): levy (Levy Spearmen, spawns 3, cost 2), archer (Longbow Archer, ranged, cost 3), shield (Shield Warden, tank/taunt, cost 3), knight (Mounted Knight, fast charge, cost 4), catapult (Stone Thrower, long range, big damage to buildings/camp, slow, cost 5), friar (Field Friar, heals nearby allies, cost 3), hound (War Hounds, spawns 2 fast weak, cost 2), bannerman (Bannerman, aura +damage to nearby allies, cost 3), crossbow (Crossbowman, slow high damage, cost 4).
Spells: firepot (Fire Pot, AoE burst + brief burn, cost 3), volley (Arrow Volley, wide area damage over 3 s, cost 4), mud (Mud Pit, area slow 4 s, cost 2), rally (Rally Cry, area buff speed+damage 5 s, cost 2), holywater (Holy Water, area heal over 4 s, cost 2).
Buildings (player, placed in deploy zone, stationary): barricade (Barricade, blocks and soaks, cost 2), spikes (Spike Strip, damages units that walk over it, N charges, cost 1), watchpost (Watch Post, stationary archer, cost 4).
Enemy unit ids: foot (Raider), rider (Rider, fast), slinger (Slinger, ranged), brute (Siege Brute, huge HP, big damage vs buildings/keep), ramlord (The Ashen Ram-Lord, boss, night 20).
Rarity: common | rare | epic. Card level 1..5; stat multiplier = 1 + 0.12*(level-1) on hp and damage.

## js/cards.js (HK.cards)
```
HK.cards = {
  CARDS:   { id: { id, name, type:'unit'|'spell'|'building', cost, rarity, desc, art:id,
                   unit?: { hp, dmg, rate /*sec between attacks*/, range /*px*/, speed /*px/s*/, count /*units spawned per play*/,
                            targets:'ground'|'building'|'any', splash?, heal?, aura?, taunt?, r /*radius px*/ },
                   spell?: { kind:'aoe'|'volley'|'slow'|'buff'|'heal', radius, dmg, dur, ... },
                   building?: { hp, dmg?, rate?, range?, charges? } } },
  ENEMIES: { id: { id, name, hp, dmg, rate, range, speed, bounty /*gold*/, r, targets } },
  STARTER_DECK: [ 8 card ids ],            // start of every reign, level 1
  UNLOCK_POOL: [ card ids in the order they can appear as rewards ],
  levelMult(level), upgradeCost(level)     // gold to go level -> level+1
  waves(day, mods) -> { duration /*seconds to dawn, ~100-110*/, campHp, spawns:[{t, type, x?}], boss:bool }
        // scripted raider schedule that escalates over 20 days, night 20 = ramlord + escort. mods.extra=[{type,n}] adds more.
}
```
## js/battle.js (HK.battle) — headless, deterministic given seed
```
HK.battle.create(opts) -> B
opts = { day, deck:[{id,level}] /*8*/, seed, garrison /*free levy units at start, 0..8*/, regenMult /*1 default*/, startEnergy /*default 4*/,
         keepHpMult, keepHpBonus, turretDmg /*keep's own arrow turret, default 6*/, turretMult, campHpMult, enemyHpMult, enemyDmgMult,
         extraEnemies:[{type,n}], starving:bool /*player units -20% hp*/, allyEvery:null|{card,level,every} /* free unit periodically */ }
HK.battle.step(B, dt)                       // advance, dt <= 0.1 (callers sub-step)
HK.battle.play(B, handIndex, x, y) -> { ok:boolean, reason?:string }   // spends energy, deploys, cycles hand
B fields: t, duration, energy (float), energyMax(10), hand:[{id,level,cost,ready}], next:{id,level}, units:[U], zones:[Z], keep:{x,y,hp,max}, camp:{x,y,hp,max},
          over:boolean, result:null|{ won, how:'camp'|'dawn'|'keep', kills, unitsLost, keepHp, bounty, time }, events:[], recordEvents:boolean, deckLeft
U = { uid, id /*card or enemy id*/, side:'p'|'e', kind:'unit'|'building', x, y, hp, max, r, state:'walk'|'attack'|'idle', hit /*seconds since last hit*/, level, buff, slow }
Z = { kind:'firepot'|'volley'|'mud'|'rally'|'holywater', x, y, r, t, dur, side }
events (only pushed when B.recordEvents; cap 600; drain with B.events.splice(0)): {type:'spawn',uid,id,side,x,y}, 'hit'{x,y,dmg,from:uid,to:uid|'keep'|'camp'}, 'die'{uid,id,side,x,y,bounty}, 'shot'{x1,y1,x2,y2,kind} (arrow/stone), 'spell'{kind,x,y,r}, 'keephit'{dmg}, 'camphit'{dmg}, 'energyfull', 'wave'{text} (e.g. 'Riders from the camp!'), 'boss', 'played'{id,x,y}, 'over'
```
Enemy raiders only spawn from the camp area (top). Energy regen about 1 per 1.3 s (x regenMult). Hand cycle like Clash/Phone Destroyer: 8-card deck shuffled, hand of 4, played card replaced by next in queue, played card goes to the back.

## js/cardart.js (HK.cardart) — all drawing
```
drawArena(ctx, w, h, o)            // static-feel low-poly battlefield 360x600 logical (caller scales ctx): top Warcamp ground, three dirt lanes, trees/rocks, bottom keep courtyard; o={t, reduced}
drawKeep(ctx, x, y, hpFrac) , drawCamp(ctx, x, y, hpFrac)       // big base sprites (damaged look as hp drops)
drawUnit(ctx, id, x, y, size, o)   // ANY card unit id or enemy id; o={side:'p'|'e', t /*anim seconds*/, moving:boolean, attacking:boolean, hurt:0..1}
drawBuilding(ctx, id, x, y, size, o)   // barricade, spikes, watchpost
drawZone(ctx, z)                  // spell zone effect (firepot, volley, mud, rally, holywater) using z.t/z.dur/z.r
cardFace(id, level, opts) -> SVG string (a card: rarity frame, art, cost gem top-left, name, level pips, short type tag; opts={w,h,ready,selected,small})
icon(id, size) -> SVG string (square icon for lists)
```
Player units must read as friendly (blue/grey/steel with a gold trim); enemy raiders as dark red/brown. Sizes: ~22-30px units, brute 40, ramlord 70, camp/keep ~80.

## js/battleui.js (HK.battleui)
```
const stop = HK.battleui.start(mainEl, opts, onFinish)   // opts = HK.battle.create opts; builds the whole screen; onFinish(result, B) after the result card is dismissed
```
Screen: top bar (keep HP bar, dawn timer bar, camp HP bar), the canvas arena (fills most of the screen), bottom tray: energy bar (10 pips with number), NEXT card preview, 4 hand cards (each >= 70px wide, cost gem, greyed when not affordable). Controls: tap card to select (arena shows deploy zone glow + ghost), tap arena to deploy; or drag card up onto the arena and release to deploy; tap selected card again to cancel. Speed button x1/x2. Banners for waves/boss. Particles/damage numbers/camera shake only when not prefers-reduced-motion. End: result overlay card (Victory at camp / Held until dawn / The keep fell) with stats and a Continue button.
