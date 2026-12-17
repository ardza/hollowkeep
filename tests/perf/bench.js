#!/usr/bin/env node
/* Mashup Mayhem perf bench (mid-range phone emulation: Chromium, 390x780 CSS px, DPR 2, CPU throttled 4x via CDP).
   Usage:  node tests/perf/bench.js [char|run|load|all] [--cpu=4] [--frames=180] [--shots]
     char  drawChar crowd benchmark, 100/250/400 characters per frame, charart.js at git HEAD ("before") vs working tree ("after")
     run   a real run (js/survivor.js + js/runui.js) advanced headlessly to minute 8-9 density, then frame times, GC, long tasks,
           CPU-profile hotspots (file:line) and ablations (ground / enemies / shots / gems / hero still / no sim); --no-ablate, --minute=8.5
     load  page load: JS bytes, parse/compile/eval time per script, time to first interactive
   --shots also writes before/after screenshots of a character grid to tests/perf/shots/. */
'use strict';
const fs = require('fs');
const path = require('path');
const L = require('./lib');

const argv = process.argv.slice(2);
const flag = (k, d) => { const a = argv.find(x => x.startsWith('--' + k)); if (!a) return d; const v = a.split('=')[1]; return v == null ? true : isNaN(+v) ? v : +v; };
const what = argv.find(a => !a.startsWith('--')) || 'all';
const CPU = flag('cpu', 4), FRAMES = flag('frames', 180);
const SHOTS = path.join(__dirname, 'shots');

async function charBench(browser, server) {
  console.log(`\n== drawChar crowd bench (CPU x${CPU}, 780x1560 device px, ${FRAMES} frames) ==`);
  const rows = [];
  for (const variant of ['before', 'after']) {
    const modes = variant === 'before' ? ['drawChar'] : ['drawChar', 'fast'];
    for (const mode of modes) {
      for (const n of [100, 250, 400]) {
        const { context, page, cdp } = await L.phonePage(browser, { cpu: CPU });
        await page.goto(server.url + '/tests/perf/charbench.html' + (variant === 'before' ? '?base=1' : ''));
        await page.waitForFunction(() => window.ready);
        const hasFast = await page.evaluate(() => !!HK.art.drawCharFast);
        if (mode === 'fast' && !hasFast) { await context.close(); continue; }
        const heap0 = await page.evaluate(() => performance.memory && performance.memory.usedJSHeapSize);
        const tr = await L.startTrace(cdp);
        const r = await page.evaluate(([n, f, m]) => window.bench(n, f, m), [n, FRAMES, mode]);
        const tz = L.analyseTrace(await tr.stop());
        const heap1 = await page.evaluate(() => performance.memory && performance.memory.usedJSHeapSize);
        const js = L.stats(r.js), iv = L.stats(r.intervals);
        rows.push({ variant, mode, n, js, iv, gc: tz });
        console.log(`${variant.padEnd(6)} ${mode.padEnd(8)} n=${String(n).padEnd(3)}  JS/frame avg ${L.f1(js.avg)} p95 ${L.f1(js.p95)} ms | ` +
          `frame interval avg ${L.f1(iv.avg)} p95 ${L.f1(iv.p95)} ms (~${Math.round(1000 / iv.avg)} fps) | GC ${L.f1(tz.gcTotalMs)} ms (max ${L.f1(tz.gcMaxMs)}) | ` +
          `heap ${(((heap1 || 0) - (heap0 || 0)) / 1048576).toFixed(1)} MB`);
        await context.close();
      }
    }
  }
  return rows;
}

async function shots(browser, server) {
  fs.mkdirSync(SHOTS, { recursive: true });
  const out = [];
  for (const variant of ['before', 'after']) {
    for (const t of [0, 0.21]) {
      const { context, page } = await L.phonePage(browser, { cpu: 1 });
      await page.goto(server.url + '/tests/perf/charbench.html' + (variant === 'before' ? '?base=1' : ''));
      await page.waitForFunction(() => window.ready);
      await page.evaluate(t => window.scene(t), t);
      const f = path.join(SHOTS, `chars_${variant}_t${t}.png`);
      await page.locator('#c').screenshot({ path: f });
      out.push(f);
      await context.close();
    }
  }
  console.log('screenshots:', out.join(' '));
}

async function runBench(browser, server) {
  const need = ['survivor.js', 'runui.js', 'worldart.js'].filter(f => !fs.existsSync(path.join(L.ROOT, 'js', f)));
  if (need.length) { console.log('\n== run bench skipped: missing js/' + need.join(', js/')); return null; }
  return require('./runbench').run(browser, server, { cpu: CPU, frames: FRAMES, ablate: !flag('no-ablate', false), minute: flag('minute', 8.5) });
}

async function loadBench(browser, server) {
  return require('./loadbench').run(browser, server, { cpu: CPU });
}

(async () => {
  const server = await L.serve();
  const browser = await L.launch();
  const res = {};
  try {
    if (what === 'char' || what === 'all') res.char = await charBench(browser, server);
    if (flag('shots', false)) await shots(browser, server);
    if (what === 'run' || what === 'all') res.run = await runBench(browser, server);
    if (what === 'load' || what === 'all') res.load = await loadBench(browser, server);
    fs.writeFileSync(path.join(__dirname, 'last-results.json'), JSON.stringify(res, (k, v) => (k === 'js' || k === 'intervals') && Array.isArray(v) ? undefined : v, 1));
  } finally { await browser.close(); server.close(); }
})().catch(e => { console.error(e); process.exit(1); });
