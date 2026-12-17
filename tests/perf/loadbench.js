/* Load-speed benchmark: JS bytes per script (raw + gzip), per-script compile/evaluate time from a trace at CPU x4,
   DOMContentLoaded / load, and "first interactive" = first frame after the home menu has been put into #main with no
   long task pending. Runs a cold load (no HTTP cache, no service worker) and reports the median of a few runs. */
'use strict';
const fs = require('fs'), path = require('path'), zlib = require('zlib');
const L = require('./lib');

async function run(browser, server, opts) {
  const cpu = opts.cpu || 4, runs = opts.loadRuns || 3;
  console.log(`\n== page load (CPU x${cpu}, cold, ${runs} runs) ==`);
  const html = fs.readFileSync(path.join(L.ROOT, 'index.html'), 'utf8');
  const scripts = [...html.matchAll(/<script src="([^"]+)"/g)].map(m => m[1]);
  const sizes = scripts.map(s => {
    const f = path.join(L.ROOT, s); if (!fs.existsSync(f)) return { s, raw: 0, gz: 0 };
    const b = fs.readFileSync(f); return { s, raw: b.length, gz: zlib.gzipSync(b, { level: 9 }).length };
  });
  const tot = sizes.reduce((a, b) => ({ raw: a.raw + b.raw, gz: a.gz + b.gz }), { raw: 0, gz: 0 });
  const all = [];
  for (let i = 0; i < runs; i++) {
    const { context, page, cdp } = await L.phonePage(browser, { cpu });
    await page.addInitScript(() => {
      window.__lt = [];
      try { new PerformanceObserver(l => l.getEntries().forEach(e => window.__lt.push([e.startTime, e.duration]))).observe({ type: 'longtask', buffered: true }); } catch (e) { /* */ }
      document.addEventListener('DOMContentLoaded', () => {
        const m = document.getElementById('main');
        const done = () => requestAnimationFrame(() => { window.__menu = performance.now(); });
        if (m && m.children.length) done();
        else if (m) new MutationObserver((r, o) => { if (m.children.length) { o.disconnect(); done(); } }).observe(m, { childList: true });
      });
    });
    await cdp.send('Network.enable');
    await cdp.send('Network.setCacheDisabled', { cacheDisabled: true });
    const tr = await L.startTrace(cdp);
    await page.goto(server.url + '/index.html', { waitUntil: 'load' });
    await page.waitForFunction(() => window.__menu, null, { timeout: 60000 });
    await page.waitForTimeout(1500);
    const events = await tr.stop();
    const nav = await page.evaluate(() => { const n = performance.getEntriesByType('navigation')[0]; return { dcl: n.domContentLoadedEventEnd, load: n.loadEventEnd, menu: window.__menu, lt: window.__lt }; });
    // first interactive: menu painted, and the end of the last long task (if any ended later)
    const ltEnd = nav.lt.reduce((m, [s, d]) => Math.max(m, s + d), 0);
    nav.tti = Math.max(nav.menu, ltEnd);
    // per-script compile + evaluate (EvaluateScript wraps compile + top-level run)
    const per = {};
    for (const e of events) {
      if (e.ph !== 'X' || !e.dur) continue;
      const url = e.args && e.args.data && e.args.data.url || '';
      if (!url) continue;
      const k = url.replace(server.url + '/', '');
      if (e.name === 'EvaluateScript') (per[k] = per[k] || { eval: 0, compile: 0 }).eval += e.dur / 1000;
      else if (e.name === 'v8.compile' || e.name === 'V8.CompileCode' || e.name === 'CompileScript') (per[k] = per[k] || { eval: 0, compile: 0 }).compile += e.dur / 1000;
    }
    const tz = L.analyseTrace(events);
    all.push({ nav, per, longTasks: nav.lt.length, ltMax: nav.lt.reduce((m, x) => Math.max(m, x[1]), 0), gc: tz.gcTotalMs });
    await context.close();
  }
  const med = k => all.map(a => a.nav[k]).sort((a, b) => a - b)[Math.floor(all.length / 2)];
  console.log(`JS: ${scripts.length} scripts, ${(tot.raw / 1024).toFixed(0)} KB raw, ${(tot.gz / 1024).toFixed(0)} KB gzip`);
  console.log(`DOMContentLoaded ${Math.round(med('dcl'))} ms | load ${Math.round(med('load'))} ms | menu painted ${Math.round(med('menu'))} ms | first interactive ${Math.round(med('tti'))} ms (median)`);
  console.log(`long tasks during load: ${all.map(a => a.longTasks + ' (max ' + Math.round(a.ltMax) + ' ms)').join(', ')}`);
  console.log('per script (raw KB / gzip KB / compile+evaluate ms, median run):');
  const mid = all.slice().sort((a, b) => a.nav.tti - b.nav.tti)[Math.floor(all.length / 2)];
  const rows = sizes.map(z => { const p = mid.per[z.s] || { eval: 0, compile: 0 }; return { s: z.s, raw: z.raw, gz: z.gz, ms: p.eval || p.compile }; });
  rows.forEach(r => console.log(`  ${r.s.padEnd(18)} ${(r.raw / 1024).toFixed(1).padStart(6)} / ${(r.gz / 1024).toFixed(1).padStart(5)}   ${L.f1(r.ms).padStart(6)} ms`));
  console.log(`  total evaluate: ${L.f1(rows.reduce((s, r) => s + r.ms, 0))} ms`);
  return { sizes: rows, total: tot, runs: all.map(a => a.nav) };
}
module.exports = { run };
