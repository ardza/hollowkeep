/* Real-run benchmark: starts HK.runui on the real index.html, advances the engine headlessly (unthrottled) to minute 8-9
   with an immortal bot that kites in a circle and picks upgrades sensibly, then measures ~N frames of real rendering at
   CPU x4: rAF interval avg/p95, runui JS time per frame, GC pauses, long tasks, heap, and a CPU profile of the hottest
   functions (self time, file:line). Called from tests/perf/bench.js (node tests/perf/bench.js run). */
'use strict';
const L = require('./lib');

// Ablations: each removes one part of the frame, so (full - ablated) = what that part costs, raster included.
const ABLATIONS = {
  'no ground': `HK.worldart.drawGround = function (ctx, s, cx, cy, w, h) { ctx.fillStyle = '#6a9a4a'; ctx.fillRect(0, 0, w, h); };`,
  'no enemies': `{ const di = CanvasRenderingContext2D.prototype.drawImage; CanvasRenderingContext2D.prototype.drawImage = function (img) {
      if (img && img.width === 2048 && img.height === 1024) return; return di.apply(this, arguments); }; }`,
  'no shots/fx': `HK.worldart.drawShot = function () {}; HK.worldart.drawFx = function () {}; HK.worldart.drawBoom = function () {};`,
  'no gems': `HK.worldart.drawGem = function () {};`,
  'hero still': `window.__still = true;`,
  'no sim': `window.__nosim = true;`
};

async function run(browser, server, opts) {
  const full = await measure(browser, server, opts, null);
  if (opts.ablate === false) return { full };
  console.log('\n-- ablations (frame interval avg / p95, runui JS/frame) --');
  const abl = {};
  for (const k of Object.keys(ABLATIONS)) {
    const r = await measure(browser, server, Object.assign({}, opts, { quiet: true, frames: Math.min(opts.frames || 180, 120) }), k);
    abl[k] = r;
    console.log(`  ${k.padEnd(12)} ${L.f1(r.iv.avg).padStart(6)} / ${L.f1(r.iv.p95).padStart(6)} ms   JS ${L.f1(r.perf.avgMs)} ms   (full ${L.f1(full.iv.avg)} / ${L.f1(full.iv.p95)}, JS ${L.f1(full.perf.avgMs)})`);
  }
  return { full, abl };
}

async function measure(browser, server, opts, variant) {
  const cpu = opts.cpu || 4, frames = opts.frames || 180, minute = opts.minute || 8.5;
  const log = opts.quiet ? () => {} : console.log;
  log(`\n== real run at minute ${minute} (CPU x${cpu}, ${frames} frames) ==`);
  const { context, page, cdp } = await L.phonePage(browser, { cpu: 1 });
  await page.goto(server.url + '/index.html');
  await page.waitForFunction(() => window.HK && HK.runui && HK.run && HK.art);
  if (variant) await page.evaluate(ABLATIONS[variant]);
  const info = await page.evaluate((minute) => {
    const main = document.getElementById('main');
    main.innerHTML = '';
    const RUN = HK.run, W = HK.weapons;
    const heroId = 'a_weegee';
    // immortal bot: auto-pick upgrades (weapons first, then paired passives), circle-kite so the camera scrolls
    const step0 = RUN.step;
    const pick = (R) => {
      let bi = 0, bs = -1e9;
      const own = {}; R.weapons.forEach(w => { own[w.base || w.id] = 1; });
      R.choices.forEach((c, i) => {
        let s = c.type === 'evolve' ? 100 : c.type === 'weapon' ? (own[c.id] ? 10 + c.level : (R.weapons.length < 5 ? 13 : 5)) : c.type === 'passive' ? 6 : 1;
        s += ((i * 7919 + R.hero.level * 31) % 10) / 20;
        if (s > bs) { bs = s; bi = i; }
      });
      return bi;
    };
    RUN.step = function (R, dt) {
      if (window.__nosim && window.__frozen) return R;
      const r = step0(R, dt);
      R.hero.hp = R.hero.max;
      if (R.pending) RUN.choose(R, pick(R));
      return r;
    };
    const setMove0 = RUN.setMove;
    RUN.setMove = function (R) { if (window.__still && window.__frozen) return setMove0(R, 0, 0); const a = R.t * 0.35; return setMove0(R, Math.cos(a), Math.sin(a)); };
    const opts = { seed: 12345, heroId, stage: RUN.STAGE_IDS[0], meta: {} };
    const stop = HK.runui.start(main, opts, () => {});
    window.__stop = stop;
    const R = stop.run;
    const t0 = performance.now();
    let peak = 0;
    while (R.t < minute * 60 && !R.over) {
      RUN.setMove(R, 0, 0);
      RUN.step(R, 1 / 30);
      if (R.enemies.length > peak) peak = R.enemies.length;
    }
    return { t: R.t, ms: performance.now() - t0, enemies: R.enemies.length, shots: R.shots.length, gems: R.gems.length, peak,
      weapons: R.weapons.map(w => w.id + ':' + w.level), passives: R.passives.map(p => p.id + ':' + p.level), level: R.hero.level };
  }, minute);
  await page.evaluate(() => { window.__frozen = true; });
  log(`advanced to ${(info.t / 60).toFixed(2)} min in ${(info.ms / 1000).toFixed(1)} s (unthrottled): ${info.enemies} enemies (peak ${info.peak}), ` +
    `${info.shots} shots, ${info.gems} gems, hero lv ${info.level}\n  weapons ${info.weapons.join(' ')} | passives ${info.passives.join(' ')}`);

  // let the renderer settle and build sprites for what's on screen, then throttle and measure
  await page.evaluate(() => new Promise(r => setTimeout(r, 1500)));
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: cpu });
  await page.evaluate(() => new Promise(r => { let n = 0; (function f() { if (++n < 20) requestAnimationFrame(f); else r(); })(); }));
  await page.evaluate(() => window.__stop.perf());
  const heap0 = await page.evaluate(() => performance.memory.usedJSHeapSize);
  await cdp.send('Profiler.enable');
  await cdp.send('Profiler.setSamplingInterval', { interval: 200 });
  await cdp.send('Profiler.start');
  const tr = await L.startTrace(cdp);
  const res = await page.evaluate((frames) => new Promise(res => {
    const iv = [], counts = [];
    let last = 0, n = 0;
    const R = window.__stop.run;
    (function f(ts) {
      if (last) iv.push(ts - last);
      last = ts; counts.push(R.enemies.length);
      if (++n <= frames) requestAnimationFrame(f); else res({ iv, enemies: counts.reduce((s, v) => s + v, 0) / counts.length, shots: R.shots.length, t: R.t });
    })(0);
  }), frames);
  const tz = L.analyseTrace(await tr.stop());
  const { profile } = await cdp.send('Profiler.stop');
  const perf = await page.evaluate(() => window.__stop.perf());
  const heap1 = await page.evaluate(() => performance.memory.usedJSHeapSize);
  const art = await page.evaluate(() => HK.art.cacheStats ? HK.art.cacheStats() : null);
  if (!variant) await page.screenshot({ path: require('path').join(__dirname, 'shots', 'run_minute8.png') });
  await context.close();

  const iv = L.stats(res.iv);
  if (variant) return { iv, perf, gc: tz };
  const hot = hotspots(profile, 18);
  console.log(`frame interval avg ${L.f1(iv.avg)} ms, p95 ${L.f1(iv.p95)} ms, max ${L.f1(iv.max)} ms (~${Math.round(1000 / iv.avg)} fps) | runui JS/frame avg ${L.f1(perf.avgMs)} ms` +
    ` | enemies on field avg ${Math.round(res.enemies)}, shots ${res.shots}`);
  console.log(`GC: ${L.f1(tz.gcTotalMs)} ms total over ${res.iv.length} frames (max pause ${L.f1(tz.gcMaxMs)} ms) | long tasks (>50ms): ${tz.longTasks} (max ${L.f1(tz.longTaskMaxMs)} ms)` +
    ` | heap delta ${((heap1 - heap0) / 1048576).toFixed(1)} MB${art ? ' | art cache ' + (art.bytes / 1048576).toFixed(1) + ' MB' : ''}`);
  console.log('hottest functions (self time, % of profiled main-thread samples):');
  hot.forEach(h => console.log(`  ${h.pct.toFixed(1).padStart(5)}%  ${h.name}  ${h.where}`));
  const nat = nativeCallers(profile, 22), inc = inclusive(profile, 25);
  console.log('native canvas calls by JS caller (self time %):');
  nat.forEach(h => console.log(`  ${h.pct.toFixed(1).padStart(5)}%  ${h.name}`));
  console.log('inclusive time per JS function (%):');
  inc.forEach(h => console.log(`  ${h.pct.toFixed(1).padStart(5)}%  ${h.name}`));
  return { info, iv, perf, gc: tz, heapDelta: heap1 - heap0, hot, nat, inc, art };
}

// Aggregate a CDP CPU profile by function self time.
function hotspots(profile, n) {
  const nodes = new Map(); profile.nodes.forEach(nd => nodes.set(nd.id, nd));
  const self = new Map(); let total = 0;
  const dts = profile.timeDeltas || [];
  (profile.samples || []).forEach((id, i) => { const d = dts[i] || 0; self.set(id, (self.get(id) || 0) + d); total += d; });
  const agg = new Map();
  for (const [id, us] of self) {
    const cf = nodes.get(id).callFrame;
    const file = (cf.url || '').split('/').slice(-2).join('/');
    const key = (cf.functionName || '(anonymous)') + '|' + file + ':' + (cf.lineNumber + 1);
    agg.set(key, (agg.get(key) || 0) + us);
  }
  return [...agg].sort((a, b) => b[1] - a[1]).slice(0, n).map(([k, us]) => { const [name, where] = k.split('|'); return { name, where: where.startsWith(':') ? '' : where, pct: us / total * 100 }; });
}
// Native canvas/DOM calls (no url) charged to the JS line that called them: "drawImage <- drawEnemy js/runui.js:952".
function nativeCallers(profile, n) {
  const nodes = new Map(), parent = new Map();
  profile.nodes.forEach(nd => { nodes.set(nd.id, nd); (nd.children || []).forEach(c => parent.set(c, nd.id)); });
  const self = new Map(); let total = 0;
  const dts = profile.timeDeltas || [];
  (profile.samples || []).forEach((id, i) => { const d = dts[i] || 0; self.set(id, (self.get(id) || 0) + d); total += d; });
  const agg = new Map();
  for (const [id, us] of self) {
    const cf = nodes.get(id).callFrame;
    if (cf.url || !cf.functionName || cf.functionName[0] === '(') continue;
    let p = parent.get(id), pf = null;
    while (p != null) { const c = nodes.get(p).callFrame; if (c.url) { pf = c; break; } p = parent.get(p); }
    if (!pf) continue;
    const key = cf.functionName + ' <- ' + (pf.functionName || '(anonymous)') + ' ' + pf.url.split('/').slice(-2).join('/') + ':' + (pf.lineNumber + 1);
    agg.set(key, (agg.get(key) || 0) + us);
  }
  return [...agg].sort((a, b) => b[1] - a[1]).slice(0, n).map(([k, us]) => ({ name: k, pct: us / total * 100 }));
}
// Inclusive time per JS function (self + callees), to find the expensive draw routines.
function inclusive(profile, n) {
  const nodes = new Map(), parent = new Map();
  profile.nodes.forEach(nd => { nodes.set(nd.id, nd); (nd.children || []).forEach(c => parent.set(c, nd.id)); });
  const dts = profile.timeDeltas || [];
  const agg = new Map(); let total = 0;
  (profile.samples || []).forEach((id, i) => {
    const d = dts[i] || 0; total += d;
    const seen = new Set();
    for (let p = id; p != null; p = parent.get(p)) {
      const cf = nodes.get(p).callFrame; if (!cf.url) continue;
      const key = (cf.functionName || '(anonymous)') + ' ' + cf.url.split('/').slice(-2).join('/') + ':' + (cf.lineNumber + 1);
      if (seen.has(key)) continue; seen.add(key);
      agg.set(key, (agg.get(key) || 0) + d);
    }
  });
  return [...agg].sort((a, b) => b[1] - a[1]).slice(0, n).map(([k, us]) => ({ name: k, pct: us / total * 100 }));
}

module.exports = { run, hotspots, nativeCallers, inclusive };
