# Perf report: Mashup Mayhem Survivors on a mid-range phone

Harness: `tests/perf/` (Node + Playwright Chromium, CDP `Emulation.setCPUThrottlingRate` 4, viewport 390x780, DPR 2).

```
NODE_PATH=/opt/node-tools/node_modules node tests/perf/bench.js char --shots   # drawChar crowd, git HEAD vs working tree
NODE_PATH=/opt/node-tools/node_modules node tests/perf/bench.js run            # real run at minute 8.5 + hotspots + ablations
NODE_PATH=/opt/node-tools/node_modules node tests/perf/bench.js load           # JS size, parse/eval, first interactive
NODE_PATH=/opt/node-tools/node_modules node tests/perf/verify.js               # drawChar correctness: 110 looks x sizes x states, pixel diff vs HEAD
```

**About the absolute numbers.** The bench machine has no GPU. Chromium uses SwiftShader, and canvas raster runs on the
*throttled* renderer thread, so a frame interval here is roughly "JS + a software rasteriser at 1/4 speed". That is a
worst case. A real phone rasterises canvas on its GPU, so its frames will be much shorter. Use these numbers for ratios
and to find hotspots. "JS/frame" (main-thread script time) is the more portable number. The VM was also shared with other
agents running tests (load average about 3 on 4 cores), so run-to-run noise is about ±25%. Ranges below are from two or
more runs.

---

## 1. `js/charart.js` drawChar: before / after

### What changed (API and look unchanged)
- Every (look, size bucket, facing, team, animation state, frame) is composited **once** into a trimmed cell of a
  per-state sprite sheet. Each cell holds the ground shadow, team ring, flag and posed layers. The hot path is **one
  `drawImage`** per character, or two while hurt-flashing.
- Hurt: a matching red-tinted sheet, built the way the original builds it (each layer tinted at 50%, stacked), blended
  on top with `alpha = hurt`. It matches the old output within 0.07% of pixels.
- Size buckets: device scale quantised to 2^(1/4) steps (at most 9% resampling, like before).
- Animation: walk 8 frames per stride, attack 8, idle breathing 6. The player team uses 16-frame loops so the flag can
  wave. Oscillators are snapped to whole cycles per loop. The ghost float bob, shield bubble and stun stars stay
  continuous and come from small cached sprites.
- Layer bitmaps are trimmed to their measured content bounds, which halved memory. Layer bitmaps and sheets share one
  **LRU, capped at 40 MB** (evicts down to 30 MB) and freed with `canvas.width = 0`.
- No per-call allocations in our code: lookups go by numeric index, with no string keys or closures. The only garbage
  left is V8 boxing the four fractional `drawImage` destination arguments (~45 B per call). Callers that pass a fresh
  `o` object per call add their own.
- Fix (05:0x): the bounds pass passed `null` to `paintBody`, so every call threw. It was fixed within minutes, and
  `verify.js` now guards against it.

### Numbers (CPU x4, 780x1560 device-px canvas, survivor-like crowd: 60% tokens, 33% commons, 7% elites + hero)
| chars/frame | frame interval before | after `drawChar` | after `drawCharFast` | JS/frame before | after (drawChar / fast) | GC per 150 frames before → after |
|---|---|---|---|---|---|---|
| 100 | 203-249 ms (4-5 fps) | **18-26 ms** | 20-36 ms | 7-9 ms | 2.3-2.6 / 2.5-3.5 ms | 82-112 → 22-29 ms |
| 250 | 554-658 ms | **33-65 ms** | 54-67 ms | 16-20 ms | 3.4-5.2 / 4.5-4.8 ms | 224-274 → 18-112 ms |
| 400 | 846-1115 ms (~1 fps) | **76-111 ms** | 75-95 ms | 27-32 ms | 8-10 / 5-8 ms | 436-444 → 98-138 ms |

That is about **10x faster frames and 3-6x less JS** at every crowd size. `drawCharFast` saves a little JS over
`drawChar` (no options object, no `getTransform`). Raster dominates what is left.
An experiment that blitted sprites at exactly 1:1 on whole device pixels gained only about 5%, so it was not adopted.

Correctness (`verify.js`): 104 characters + 6 tokens, sizes 32/58/128, both facings, moving/still/hurt/hero/stun+shield.
That is 4620 tiles with **0 exceptions**. On the same animation frame, on average 0.03-0.09% of pixels differ by more
than 48/255 (worst tile 0.78%). Hurt differs on 0.00% on average. Between frames (quantisation) the average is 0.6%. The
only systematic difference is blob bodies: their 12 rad/s squash is snapped to the 10 rad/s walk loop. Side-by-side shots
are in `tests/perf/shots/verify_*.png` (top row = before, bottom = after) and `chars_{before,after}_t*.png`.

`prewarm` cost (CPU x4): the 6 tokens at size 32, both facings with hurt sheets, take 233 ms and 3.6 MB. Ten commons at
size 44 take 474 ms and 13.8 MB.

### API additions (all in `HK.art`)
- `drawCharFast(ctx, id, x, y, size, side, t, hurt, face, state, dev)`: positional, no options object.
  `side` is `'p'|'e'`, `t` is the animation clock in seconds, `hurt` is 0..1, `face` is ±1 (default by side), `state` is
  `HK.art.ANIM.{IDLE, MOVE (default), ATTACK, MOVE_ATTACK, STUN}`, and `dev` is the optional device-pixel scale.
- `prewarm(ids, sizes, opts)` is synchronous, and `prewarmAsync(ids, sizes, opts)` is a Promise sliced into ~8 ms chunks.
  They build sheets ahead of a run. `opts = { dpr, sides:['e'], states:[ANIM.MOVE], faces:[-1,1], hurt:true, sliceMs }`.
  Both return `{ sheets, ms, bytes }`.
- `setPixelScale(ctx, s)` tells drawChar/drawCharFast the ctx device scale, so they skip `ctx.getTransform()`, which
  allocates a DOMMatrix per call. runui.js already calls this.
- `cacheStats()` returns `{ bytes, resources, layerSprites, cap }`. `clearCache()` frees everything.
- `ANIM` holds the state constants.

---

## 2. Real run at minute 8.5 (index.html, `HK.runui.start`, engine advanced headlessly with an immortal kiting bot)

~400-414 enemies on the field, 35-46 shots, 65-233 gems.

| metric | value (CPU x4) |
|---|---|
| frame interval | avg **90-117 ms**, p95 **183-267 ms**, max 250-400 ms |
| runui JS per frame (`stop.perf()`) | **34-49 ms** |
| GC | 200-260 ms per 150 frames (1.3-1.7 ms/frame), max pause 22-28 ms |
| long tasks > 50 ms | nearly every frame at x4 (max 255-400 ms, from ground chunk painting) |
| art caches | charart 33-35 MB (LRU-capped at 40), plus runui's own atlas pages (up to 6 x 2048x1024 = 48 MB) |

Ablations (each removes one part of the frame; single runs, noisy):

| variant | interval avg / p95 | JS/frame |
|---|---|---|
| full | 110 / 267 ms | 49 ms |
| **no ground** (flat fill) | 76 / 133 ms | **13 ms** |
| no enemies drawn | 86 / 233 ms | 33 ms |
| no shots/fx | 101 / 200 ms | 47 ms |
| no gems | 108 / 167 ms | 28 ms |
| frozen sim (no stepping, no scrolling) | 71 / 133 ms | 10 ms |

### Hotspots and fixes, in priority order (owners: please apply. I did not edit these files)

1. **Ground chunks are painted mid-run: `js/worldart.js` `drawGround` (:1151), `getChunk` (:1135), `stepJob` (:1129),
   `takeCanvas` (:1112), `gp`/`gs` (:570/:577).** This is 25-35% of main-thread time and causes the 200-400 ms spikes.
   Profile: `drawImage <- drawGround` 12-15% self (the chunk's recorded path ops rasterise on first use),
   `setTransform/clearRect <- takeCanvas` 4-5% (copy-on-write when a chunk canvas that is still referenced is reused),
   and `getChunk` 7-8% inclusive (a visible chunk painted synchronously because prefetch fell behind). A new 512 px chunk
   costs about 70-110 ms at x4, at k=1 or k=2 alike, so the cost is JS and path work, not pixels.
   Fixes:
   - Pre-render each prop/scatter variant once to a small sprite (per stage, per scale) and **stamp props with
     `drawImage`** instead of building `new Path2D(D\`...\`)` per prop per chunk. `gp`/`gs` create a Path2D from a fresh
     template string on every call. Cache the Path2D by string at least, or better, cache the bitmap.
   - Prefetch must keep up. In `stepJob`, `performance.now() - t0 < budgetMs * 0.5` gives only 0.75 ms of budget, yet
     one step (a whole prop row) takes far longer at x4. Split steps per tile, not per row. Prefetch **ahead in the
     movement direction** (use the hero velocity) with a margin of about one chunk rather than 160 px. Use
     `requestIdleCallback` where available.
   - Don't recycle an evicted chunk canvas in `takeCanvas` while the main canvas may still hold a snapshot of it.
     Allocate a fresh canvas, or reuse only canvases evicted at least one frame earlier.
   - Optional: consider `CS = 256` so one chunk fits in a frame budget, and/or cap the ground scale at 1.5.
2. **Enemy objects use slow, boxed fields: `js/survivor.js` `newEnemy` (:182), hot in `updateEnemies` (:533).**
   Enemies start as `{ wcd }` and get about 40 properties added later. V8 keeps them out-of-object with *Tagged*
   representation, so every `E.x += ...`, `E.kx *= kd` and `E.hurtT -= dt` allocates a new HeapNumber. That is 46 KB
   per frame, most of the GC load. Fix: build enemies with a constructor that declares every field in-object, seeding
   numeric fields with a non-integer such as `0.5` so V8 picks the unboxed Double representation:
   ```js
   function Enemy() { this.wcd = new Float64Array(8); this.uid = 0; this.dead = false; this.id = ''; this.name = null; this.tint = null;
     this.x = 0.5; this.y = 0.5; this.hp = 0.5; this.max = 0.5; this.r = 0.5; this.size = 0.5; this.speed = 0.5; this.dmg = 0.5; this.xp = 0.5;
     this.hurtT = 0.5; this.slowT = 0.5; this.slowF = 0.5; this.stunT = 0.5; this.knock = 0.5; this.kx = 0.5; this.ky = 0.5; this.atkT = 0.5;
     this.elite = false; this.boss = false; this.mini = false; this.final = false; this.straight = 0.5; this.sdx = 0.5; this.sdy = 0.5; this.ev = false;
     this.ai = 0; this.aiT = 0.5; this.shootT = 0.5; this.shoots = 0; this.sumT = 0.5; this.dashX = 0.5; this.dashY = 0.5; this.cell = -1; this.spdMul = 0.5; }
   // newEnemy: const E = R._epool.pop() || new Enemy();   (newEnemy already resets every field)
   ```
   I measured this on a copy at minute 8.5 with 400 enemies in Node: **`step()` went from 1.09-1.17 ms to 0.21-0.25 ms
   (4.8x faster)** and allocation from 68 KB to 1.4 KB per step, with identical behaviour (same enemy count). Do the same
   for `newShot` (:189) with a `Shot` constructor. Also add any field that is assigned later (`E.face`, `G.t`, etc.) to
   the constructor.
3. **Per-enemy vector fills: `js/runui.js` `drawEnemy` (:952).** `fill <- drawEnemy` is 5.5-6% of main-thread self time.
   It comes from the slow-overlay ellipse (`e.slowT > 0`, which is most of the horde once Sticky Fan Mail is out), the
   elite ground glow ellipse and the elite crown path. Pre-render these three as small sprites (per dpr and size bucket)
   and `drawImage` them. Same for the boss aura ellipse.
4. **Gems and pickups: `js/worldart.js` `drawGem` (:1568), `drawPickup` (:1581), `drawSprite`/`spriteOf` (:540/:526).**
   Each gem does a shadow `ellipse` path fill, a `gemShape(tier)` closure, a `'gem' + tier` string and a
   `key + '@' + px + '@' + lwMul` string per call, plus a Map lookup on a fresh string. With 65-233 gems that is
   8-10 KB of garbage per frame and a path fill each. Fix: bake the shadow into the gem sprite, and cache the sprite
   object per (tier, dpr) in a small array so drawing is one `drawImage`. Draw the occasional sparkle as a sprite too.
   Apply the same to pickups and the glow (`drawGlow` :1236).
5. **Enemy atlas duplicates charart's cache: `js/runui.js` :297-357 (`buildSet`/`enemyFrame`).** runui builds its own
   14-frame atlas from `drawChar` with up to 6 pages of 2048x1024 (48 MB), and every build also fills charart's cache
   (about 35 MB observed). Two options:
   - (a) Drop the atlas and call `HK.art.drawCharFast(ctx, e.id, e.x, e.y, size, 'e', t + phase, hurtFrac, face)`,
     with `HK.art.prewarmAsync(ids, sizes)` in the warm queue. This is one `drawImage` per enemy (two while hurt), gives
     an 8-frame walk and a smooth hurt fade, needs no `getImageData` readbacks, and stays inside one 40 MB LRU.
   - (b) Keep the atlas and call `HK.art.clearCache()` once the warm queue is done, to free the duplicate.
6. **`js/runui.js` `byY` (:792):** `(a, b) => a.y - b.y` returns a double, which allocates a HeapNumber per compare
   (~10 KB per frame for 400 enemies). Use `a.y < b.y ? -1 : a.y > b.y ? 1 : 0`, or an insertion sort on the persistent
   `vis` array (it is nearly sorted frame to frame).
7. Smaller items: `drawNumbers` (runui :1021) and `drawShot` (worldart :1316) allocate a few KB per frame. In
   `drawShot`, `resolve(w)`, `findDef` and `shotColor` run per shot per frame; cache them on the shot when it spawns.
   `drawEdgeMarkers` (runui :1074) does save/restore per marker.

Expected effect: fixes 1-2 remove most of the measured JS per frame (ground 49 → 13 ms in the ablation, engine step
4.8x faster) and nearly all the long-task spikes and GC pauses. Fixes 3-6 cut the remaining fill and GC cost.

---

## 3. Load speed (cold, CPU x4, median of 3)

| | |
|---|---|
| JS | 11 scripts, **586 KB raw / 168 KB gzip** |
| DOMContentLoaded / load | 354 / 355 ms |
| home menu painted = first interactive | **~357 ms** |
| long tasks | 1 per load (216-260 ms) = `ui.js` boot → `screens.showHome` |

Per-script compile+evaluate is tiny (charart 0.2 ms, worldart 0.1 ms, survivor 0.2 ms, runui 0.8 ms, weapons 3.0 ms,
cards 2.5 ms) because V8 compiles function bodies lazily. All the load time is the **boot** in `ui.js`, 213 ms at x4:
- `screens.js paintStage` (:491) → `HK.art.drawArena` paints the full arena at k = dev x zoom (up to 4x, a 936x1560
  bitmap) with vector paths: about 12% of load. Cap the scale at 2, or paint the home scene after the first frame
  (`requestAnimationFrame` → paint), so the buttons appear first.
- `meta.js starters()` (:17) sorts all heroes with `localeCompare` and does `byId` lookups on every fresh save: ~4%.
  It is cheap, but it only matters on a first run, so cache the result.

What to defer: `weapons.js`, `survivor.js`, `runui.js` and `worldart.js` (294 KB raw / 83 KB gzip, half the payload) are
not needed until PLAY. Inject them after the menu paints (idle callback), or on the PLAY tap with a short loading beat,
and use that beat for `HK.art.prewarmAsync` and `HK.worldart.prewarm`. Given the service worker this mainly helps the first
visit on a slow network (~0.5 s at 1.6 Mbit/s). Parse cost is negligible either way. `charart.js` still carries about
23 KB of card-battler code that the new game does not call (`cardFace`, `drawBase`, `drawZone`, `drawProjectile`). It
can be dropped once nobody needs `cardFace`; I left it in because the spec still lists it.

---

## Files
- `tests/perf/bench.js`: CLI (char / run / load / all, `--cpu=4 --frames=180 --shots --no-ablate --minute=8.5`).
- `tests/perf/lib.js`: static server (+ `/__base/<path>` = file at git HEAD for before/after), phone page, trace GC/long-task analysis.
- `tests/perf/charbench.html`: crowd micro-benchmark and screenshot scene.
- `tests/perf/runbench.js`: real-run bench with CPU profile (self, native-by-caller, inclusive) and ablations.
- `tests/perf/loadbench.js`: load bench.
- `tests/perf/verify.html`, `tests/perf/verify.js`: drawChar correctness and pixel diff vs HEAD.
- `tests/perf/shots/`: screenshots. `tests/perf/last-results.json`: the last raw results.
