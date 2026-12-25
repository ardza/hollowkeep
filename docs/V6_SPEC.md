# Mashup Mayhem: Survivors - v6 spec (the contract between the lead and the helpers)

Plain HTML/CSS/JS, no build step, no external requests (no CDN, fonts, images, analytics), no sound, PG-13, portrait phone,
touch targets >= 44 px, no flashing, respect `prefers-reduced-motion`. Data separate from logic. Engine stays deterministic and
headless (no DOM in js/weapons*.js, js/survivor.js, js/arsenal.js). Never commit or push: the lead does.

## 0. File ownership (only edit your own files)
| Who | Files |
|---|---|
| Lead | js/meta.js, js/cards.js, js/chars_*.js, `heroKit`/`heroRatings` in js/weapons.js (done before helpers start), tests/meta.test.js, README.md, sw.js, index.html, docs/ |
| Engine A (weapons) | js/arsenal.js (NEW: data + handlers for the 27 new weapons and their evolutions), tests/arsenal.test.js (NEW) |
| Engine B (core) | js/survivor.js, js/weapons.js (except heroKit/heroRatings), tests/survivor.test.js |
| Art | js/worldart.js, js/runui.js |
| Menus | js/screens.js, js/ui.js |

Engine A plugs into the engine through the registry in section 2 (Engine B keeps it working). The load order is
`weapons.js, arsenal.js, survivor.js` (arsenal.js appends to HK.weapons lists at load; handlers register when survivor.js loads,
via `HK.run.registerKind` or the queue `HK._kindQueue`).

## 1. Upgrade library: double it, every entry unique
Today: 27 weapons, 18 passives, 27 weapon evolutions. Target: **54 weapons, 36 passives, 54 weapon evolutions**, and no two weapons
share a mechanic ("not the same move in a different colour"). Each weapon's `kind` is unique among the 54, except that the 15
generic weapons keep their kinds. An evolution keeps its weapon's kind but must add a visible twist (not just bigger numbers).

### 1a. Fix the 6 duplicate map-weapon pairs (Engine B; new kinds, same names and themes)
| Weapon | Old kind (duplicate of) | New kind | Mechanic |
|---|---|---|---|
| possessed_mannequin | turret (gnome_sentry) | `decoy` | Props up a mannequin that taunts foes within range (they walk to it, not you) for its life, then bursts in a price-tag blast. |
| steam_vent | geyser (soda_geyser) | `cone` | Blasts a scalding steam cone where you face: continuous damage plus a push away from you. |
| pixel_snake | trail (hot_sauce_trail) | `serpent` | A pixel snake slithers on its own toward foes; each kill adds a segment (cap), every segment bonks. |
| claw_machine | tether (ghost_tether) | `grab` | A claw drops from above on the toughest foe nearby, lifts it, and slams it down onto the crowd (splash where it lands). |
| hot_stone | ricochet (space_junk) | `skip` | Stones skip along the ground in 3-4 hops toward foes; each hop lands with a small sizzling splash. |
| tractor_beam | sweep (lawn_sprinkler) | `vortex` | A UFO beam marks a spot; foes there are pulled into its centre, then it zaps everything caught. |

### 1b. 27 new weapons (Engine A, js/arsenal.js), one unique kind each
Ids, names and kinds are fixed (Art draws them); numbers are Engine A's call. Each has 5 levels, an evolution (`<id>` -> evolution id
below) that needs a passive (any existing or new one, a different passive for most), a glyph-free look (Art draws by kind),
`color`, `icon` = id, a funny one-line `desc`.

| id | Name | kind | Mechanic (must play differently from everything else) | Evolution id / name |
|---|---|---|---|---|
| pogo_stick | Pogo Stick Stomp | `leap` | Every few s the hero hops (short airtime, untouchable while airborne) and lands with a shockwave where they land. | pogo_quake / Pogo-Quake 9000 |
| yo_yo | Yo-Yo Trick Shot | `yoyo` | A yo-yo on a string shoots out where you face and reels back; the string also hurts. | around_the_world / Around the World |
| bowling_ball | Bowling Ball | `roll` | A heavy ball rolls straight; foes it hits are knocked flying and damage foes they crash into. | perfect_strike / Perfect Strike |
| glitter_bomb | Glitter Bomb | `sticky` | Sticks to a foe, pops after ~2 s; a foe killed by the pop throws a new (smaller) bomb. | glitter_apocalypse / Glitterpocalypse |
| shopping_cart | Runaway Shopping Cart | `charge` | A cart rolls in from the screen edge and barrels across in a straight line through the crowd. | cart_stampede / Black Friday Stampede |
| popcorn_kernels | Popcorn Kernels | `popcorn` | Kernels land around you, heat up (wobble), then pop into several tiny bouncing hits. | movie_night / Extra-Butter Movie Night |
| kite_string | Kite String | `kite` | A kite flies a figure-eight around you on a long string; kite and string both hurt. | storm_kite / Lightning Kite |
| mirror_ball | Mirror Ball | `reflect` | A disco ball over your head turns hostile bullets that come near into your own shots, and pulses when one is reflected. | disco_inferno / Disco Inferno |
| sidewalk_chalk | Sidewalk Chalk | `chalk` | You leave a chalk line; every few s the shape your recent path encloses fills in and zaps every foe inside. | chalk_masterpiece / Chalk Masterpiece |
| alarm_clock | Snooze Alarm Clock | `stasis` | Rings a time-stop bubble on a crowd: foes inside freeze for ~2 s and take extra damage while frozen. | five_more_minutes / Five More Minutes |
| party_cannon | Party Cannon | `cannon` | Charges up (visible), then fires one huge slow cannonball that pierces everything in a line; recoil nudges you back. | confetti_artillery / Confetti Artillery |
| spinning_tops | Spinning Tops | `wander` | Tops spin around the ground on their own, bumping foes and bouncing off them at random angles. | beyblade_brawl / Let It Rip |
| bee_hive | Bee Hive | `swarm` | A cloud of small bees picks targets, stings repeatedly, then returns to you. | killer_bees / Killer Queen Bees |
| disco_floor | Disco Floor | `grid` | Floor tiles around you light up in alternating patterns; lit tiles hurt. | saturday_night / Saturday Night Fever |
| magnifying_glass | Magnifying Glass | `focus` | A sunbeam dot locks onto one foe and burns it, hotter the longer it stays on the same foe. | death_ray / Solar Death Ray |
| snowball | Rolling Snowball | `snowball` | A snowball rolls toward foes and grows bigger (and hits harder) with every foe it plows through. | avalanche / Avalanche |
| megaphone | Megaphone | `wave` | A shout travels out where you face as a widening arc that passes through everything. | stadium_announcer / Stadium Announcer |
| bubble_gun | Bubble Gun | `bubble` | Traps foes in floating bubbles (they can't move or hurt you); bubbles pop for splash damage. | bubble_bath / Bubble Bath of Doom |
| dash_sneakers | Dash Sneakers | `dash` | While you move, every few s you auto-dash forward a short way, hurting everything on the path (i-frames during the dash). | sonic_boom / Sound Barrier |
| static_socks | Static Socks | `static` | Moving builds static charge; standing still (or full charge) discharges lightning bolts at nearby foes. | tesla_socks / Tesla Socks |
| sticky_notes | Sticky-Note Wall | `wall` | Slaps up a short wall segment that blocks foes; foes pushing on it take damage. | great_wall / The Great Wall of Post-Its |
| fireworks | Fireworks | `firework` | Rockets shoot up off screen, then burst over foes into a ring of sparks that fly outward. | grand_finale / Grand Finale |
| tennis_racket | Tennis Racket | `racket` | A big swing in front that bats foes far away (a batted foe hurts what it hits) and swats back hostile bullets. | grand_slam / Grand Slam |
| lasso | Lasso | `flail` | Ropes a few foes and swings them around you as a living flail, then flings them. | rodeo_tornado / Rodeo Tornado |
| mime_box | Mime Box | `cage` | Traps a group of foes in an invisible box; they bounce around inside and take damage when the box closes. | mime_prison / Maximum Mime Prison |
| tripwire | Laser Tripwire | `tripwire` | Plants two posts; the laser between them hurts every foe that crosses it. | laser_grid / Laser Grid |
| echo_chamber | Echo Chamber | `echo` | After any of your other weapons fires, a ghostly echo of that shot repeats 1 s later at reduced damage. | infinite_echo / Infinite Echo |

### 1c. 18 new passives (Engine B), each a unique effect (not a plain stat)
Data shape like today's passives plus `effect` (id) and per-level numbers. Engine B adds the hooks.
| id | Name | Effect |
|---|---|---|
| cactus_suit | Cactus Onesie | Foes that touch you take damage (thorns). |
| vampire_fangs | Plastic Vampire Fangs | Heal a small % of damage dealt (capped per second). |
| lucky_penny | Lucky Penny | Critical hits cause a small explosion. |
| snack_pockets | Snack Pockets | Heal pickups heal more and drop more often. |
| second_wind | Second Wind | Dropping below 30% HP gives a 3 s shield (long cooldown). |
| adrenaline | Adrenaline Rush | More damage the lower your HP. |
| hype_man | Hype Man | +damage per 50 combo (resets with the combo). |
| bounty_hunter | Bounty Hunter | Elites drop more gold and chests more often. |
| overclock | Overclocked | Every Nth shot of each weapon is a double-damage shot. |
| momentum | Momentum | +damage while moving, building over a couple of seconds. |
| chill_aura | Air Conditioner | Foes near you move slower. |
| sugar_rush | Sugar Rush | Picking up gems gives a short speed boost. |
| thick_skull | Thick Skull | A chance to completely block a hit. |
| glass_cannon | Glass Cannon | Lots more damage, less max HP (trade-off, shown clearly). |
| treasure_map | Treasure Map | Landmarks claim faster and chests give one more pick. |
| overtime | Overtime | Your Super charges faster. |
| piggy_bank | Piggy Bank | Earn interest: extra gold for every 100 kills. |
| phoenix_feather | Phoenix Feather | When you revive (or would die with a revive left), a blast clears nearby foes. |

The level-up UI shows passives by `name`, `desc`, `levelText(id, level)` and icon (Art); keep those working for the new ones.

## 2. Kind registry (Engine B adds it to js/survivor.js first thing, then Engine A uses it)
```
HK.run.registerKind(kind, { fire(R, w, K) -> true|false,          // like fireWeapon: true = fired (cooldown starts)
                            update(R, S, dt, K) -> dead(bool),     // per shot per step, after delay/t bookkeeping
                            expire(R, S, K) (optional),            // when S.t >= S.life
                            persistent: bool (optional),            // shot dies when its slot's gen changes (like orbit)
                            onFire(R, w, K) (optional) })           // called after ANY weapon slot fires (echo_chamber)
```
The lead already added the registry, `HK.run.K` and the onFire hook (commit 55c40e5); Engine B keeps them working.
Until survivor.js loads, arsenal.js pushes `[kind, handlers]` onto `HK._kindQueue`; survivor.js drains the queue at load.
`K` is the engine toolkit object (Engine B exports it as `HK.run.K`): `rnd, newShot, query, nearest, nearestK, randomNear, ev,
hitEnemy, hitFrom, slowEnemy, stunEnemy, splash, killEnemy, hurtHero, healHero, countFor, angNorm, segDist, addPickup, dropGem,
TAU`, plus anything else Engine A asks for (message the lead). Shots use the existing Shot object (fields in survivor.js header);
spare fields: `n, i, tx, ty, sx, sy, z, ang, vang, len, wid, maxR, armed, phase, target, tu, rPrev, elem`. Enemy flags a new kind
may set: `stunT`, `slowT`, `frozen`, `knock`; new flags (Engine B adds them to Enemy, declared up front): `taunt` (x,y it walks to
while > 0: `tauntT, tx, ty`), `caged` (cage shot ref), `bubbled` (seconds), `flung` (seconds: a knocked-flying foe that damages
foes it touches; `flingDmg`). No per-step allocations in hot loops.

## 3. Shot drawing contract (Art draws these; Engine A/B must set exactly these fields)
Every shot carries `kind, x, y, r, t, life, color, evo`. Per kind:
- `leap`: hero hop arc `z` (height, px), landing ring at `x,y` with `r` when `phase === 1`.
- `yoyo`: yo-yo at `x,y`; string from the hero to it.
- `roll`: ball at `x,y`, radius `r`, `ang` = roll angle. `flung` foes get a spin/dizzy look (Art, from E.flung > 0).
- `sticky`: bomb stuck on `target` (draw at target x,y) or at `x,y`; `armed` = seconds to pop (blink faster near 0, no flashing: scale pulse).
- `charge`: cart at `x,y` heading `ang`, size `r`.
- `popcorn`: kernel at `x,y`; `armed` > 0 = heating (wobble); after the pop, tiny hits are ordinary `projectile` shots with glyph ''.
- `kite`: kite at `x,y`, string from the hero.
- `reflect`: ball over the hero at `x,y`; `phase` pulses (0..1) when it reflects.
- `chalk`: polyline of recent points in `S.pts` (Float32Array x0,y0,...; `n` = points); fill flash when `phase === 1`.
- `stasis`: bubble at `x,y`, radius `r`; frozen foes inside (E.frozen > 0) look like they do for the freeze super.
- `cannon`: charging (`armed` > 0, at the hero, aimed `ang`), then the ball at `x,y` radius `r`.
- `wander`: top at `x,y`, spin `ang`.
- `swarm`: bee at `x,y` heading `ang` (many small shots).
- `grid`: tile at `x,y`, size `wid`, lit when `phase === 1` (fade, no strobing).
- `focus`: sun dot at `x,y`, radius `r`, heat `phase` 0..1 (colour warms).
- `snowball`: ball at `x,y`, radius `r` (grows).
- `wave`: arc centred at `sx,sy`, radius `r`, angle `ang`, half-width `wid` (radians).
- `bubble`: bubble at `x,y` radius `r`, with `target` inside when it caught a foe.
- `dash`: speed streak from `sx,sy` to `x,y`.
- `static`: charge level `phase` 0..1 around the hero; bolts are ordinary `chain` shots.
- `wall`: wall segment centre `x,y`, `ang`, `len`, `wid`.
- `firework`: rocket rising at `x,y` while `armed` > 0, then burst at `x,y` with sparks (ordinary `spread` shots).
- `racket`: swing arc at the hero, `ang`, `len`, progress `t/life`.
- `flail`: rope from the hero to `x,y` (the swung foe drawn as the foe itself).
- `cage`: box centre `x,y`, half-size `r`, closing when `phase === 1`.
- `tripwire`: posts at `sx,sy` and `tx,ty`, laser between.
- `echo`: a ghost copy: draw like the source kind in `elem` (string kind name), translucent.
- `decoy`: mannequin at `x,y`; burst when `phase === 1`.
- `cone`: cone from the hero, `ang`, `len`, half-angle `wid` (radians).
- `serpent`: head at `x,y` heading `ang`; segments in `S.pts` (`n` points).
- `grab`: claw at `x,y`, height `z`, holding `target`; slam when `phase === 1`.
- `skip`: stone at `x,y`, hop height `z`.
- `vortex`: spot at `x,y`, radius `r`, swirl `ang`; zap when `phase === 1`.
Unknown kinds must still draw something (Art: a fallback coloured circle) so nothing crashes.

## 4. Rarity means something (Lead: done in js/weapons.js heroKit + heroRatings)
`HK.weapons.heroRatings(id)` -> `{ fame, power, speed, skill, total, reason }` (each 1..10). Ratings bands never overlap between
rarities: every stat of a higher rarity is >= the same stat of any lower-rarity hero. Max HP comes from power, move speed from
speed, bonus damage from skill; fame is popularity (flavour, and it sets the rarity with the rest). `HK.weapons.RARITY_REASON[rarity]`
is a one-line reason ("Icons. Everybody knows them, and they hit like it.").

## 5. Meta features (Lead, js/meta.js) the Menus helper builds UI for
- **Bets:** `M.betInfo()` -> `{ canBet, reason, atRisk: heroCard|null, amounts:[...], targets:[{sec:240,label:'4:00',mult:2},{sec:480,label:'8:00',mult:3}] }`;
  `M.placeBet(amount, sec)` -> bool (stored until the next run ends); `M.clearBet()`; `M.currentBet()` -> `{amount, sec, mult, atRisk}` | null.
  The result of `recordRun` adds `bet: { amount, sec, mult, won, payout, lostHero: heroCard|null }` (null if no bet). You win if your
  run lasts at least `sec` (dying after the mark still wins). Losing (including quitting) loses the coins AND relocks your
  highest unlocked hero (highest rarity, then highest level; never your last hero). Placing a bet takes the coins right away.
- **Shop:** `M.SHOP` = list of packs `{ id, kind:'gold'|'tokens', amount, price:'$0.99', bonus }`; `M.shopLink(id)` -> Venmo URL or
  '' when payments are not set up (`M.SHOP_READY` false): show "Purchases open soon" then. After paying, the buyer gets a code
  from Zach to redeem in Settings > Locker codes (say so in the shop).
- **Locker codes:** `M.redeemCode(text)` may now also return `reason: 'toomany'` (FRESHSTART only works with fewer than 7 heroes).
- **Heroes:** filters are just **Unlocked** and **All**.

## 6. Menus: make it feel like a real app (Menus helper)
Gameplay and character art stay. Menus get a consistent design system: one type scale, spacing scale, card style, colour tokens,
safe-area padding, a 5-item bottom tab bar (Play, Heroes, Summon, Arcade, Shop; Upgrades moves into Play/home as a button or
section), clear headers, skeleton-free instant screens, pressed states, no layout jumps. Hero detail page: clean hierarchy
(portrait + name + rarity chip, the rarity reason and the 4 ratings as bars, starting attack, super, stats, one primary button).
