# v3: a signature starting weapon for every hero

Zach's request: keep all 15 current weapons, and give EVERY one of the 104 heroes its own themed starting weapon.
Several may share a mechanic, as long as the theme differs: one hero throws a Molotov, another a grenade (both lob plus a boom).

## Ownership
- **Engine agent:** js/weapons.js, js/survivor.js, tests/survivor.test.js
- **Art agent:** js/worldart.js, js/runui.js
- **Lead:** js/meta.js, js/screens.js, js/ui.js, style.css, docs, index.html, sw.js

## Data contract (`js/weapons.js`)
- Add 104 signature weapons, one per hero, built from a compact per-hero table:
  ```
  { id: 'sig_<heroId>', sig: true, hero: '<heroId>', base: '<one of the 15 weapon ids>',
    name, desc, color, glyph: '<glyph id from the list below>', glyph2?: '<optional secondary glyph, e.g. the puddle/explosion flavour>',
    tweak?: { ...small stat multipliers so same-base sigs feel a bit different (e.g. count +1 and dmg x0.8) },
    evolution: 'sigevo_<heroId>' }
  ```
  - Each signature weapon behaves exactly like its `base` weapon: same `kind`, same `levels` (with tweaks applied), same `evolvesWith` passive.
  - `HK.weapons.get('sig_x')` returns a full weapon object:
    `{ id, name, desc, kind, levels, maxLevel: 5, evolvesWith, evolution, color, icon: id, glyph, glyph2, sig: true, base, hero }`.
  - `stats()` and `levelText()` work on it as on any weapon.
- Add 104 signature evolutions `{ id: 'sigevo_<heroId>', evo: true, from: 'sig_<heroId>', needs: <base's passive>, kind, stats (base evo's stats, tweaked), name, desc, color, glyph, glyph2, icon: id }`.
  - Each has a themed name, e.g. Molotov → "Molotov Cocktail Party".
- `heroKit(charId).startWeapon` = `'sig_<charId>'`. Keep the hero bonus, hp and speed as they are.
- **Level-up pool:** a hero's own signature weapon is offered only to that hero, and only through its normal level-ups. It is never offered to other heroes. The 15 generic weapons stay in the pool for everyone.
- **Names and themes:** written by hand for all 104 heroes, matched to each parody (`name`, `parodyOf`, `franchise`, `role`, `look.prop`, `ability.kind`). PG-13. No real quotes or trademark names, puns only. Spread the bases: every base should be used by at least 3 heroes and no base by more than about 12.
- `isWeapon()` returns true for sig ids. EVOLUTIONS lookups and `get()` handle sigevo ids.

## Engine (`js/survivor.js`)
- A weapon instance with a sig id fires using its base's behaviour (switch on `kind`).
  - Every shot it creates carries `weapon` (the sig or sigevo id), plus `glyph`, `glyph2` and `color` copied from the weapon definition. Copy them onto the shot object; declare those fields in the Shot constructor, as strings defaulting to `''`.
  - Damage stats are keyed by the sig id.
- Evolution: when a sig weapon is at level 5 and the hero holds its `evolvesWith` passive, a chest evolves it into `sigevo_<heroId>`.

## Glyph list (the art agent draws ALL of these; the engine agent uses only these ids)

| Group | Glyph ids |
|---|---|
| Thrown | molotov, grenade, shuriken, kunai, dagger, axe, spear, arrow, boomerang, frisbee, wrench, hammer, pan, anvil |
| Elemental | fireball, iceball, lightning, plasma, laser, wind, water, poison, rock, lava, leaf, star, moon, sun |
| Food | pie, donut, pizza, burger, taco, cake, cereal, carrot, banana, fish, egg, candy, coffee |
| Sports and toys | baseball, football, basketball, bowling, dice, yoyo, rubberduck, balloon |
| Spooky | bone, skull, ghost, bat, web, slime, eye, tooth |
| Misc | note, mic, book, card, coin, gem, heart, rose, sock, paw, potion, rocket, bomb, saw, chain, feather, bubble, magnet |

This is about 75 glyphs.

How each glyph is used depends on the shot `kind`:
- **projectile / spread / boomerang / lob / rain / mine / orbit:** the glyph IS the flying object. It is drawn spinning or bobbing as fits, with a short trail in `color`.
- **aura / nova / zone / chain / beam / whip / summon:** the glyph is the particle and flavour (e.g. ghosts swirling in an aura, notes riding a nova ring, a web-textured zone, skull-tipped chain sparks). `color` tints the effect.
- **glyph2:** an optional landing or explosion flavour (e.g. molotov lands as a fire puddle, grenade as a boom, pie as a splat).

## Art (`js/worldart.js`)
- Every glyph is drawn as a chunky sticker (dark outline `#1c1526`, bright fills, a highlight). It is cached as a canvas sprite at the device scale and available as SVG for icons.
- `drawShot(ctx, s, x, y, t)`: when `s.glyph` is set, use the glyph art for that kind as described above. Otherwise keep the current art.
- `iconSVG('sig_x')` and `iconSVG('sigevo_x')`:
  - sig: the glyph on the badge tinted with the weapon colour;
  - sigevo: the existing evolution treatment (starburst, crown).
  - Unknown sig ids fall back gracefully.
- `drawGlyph(ctx, glyph, x, y, size, rot)` and `glyphSVG(glyph, size)` are exported so menus can show them.
- Performance: zero per-frame allocation; sprites are cached by glyph and scale.
