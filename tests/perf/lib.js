/* Shared helpers for the perf harness: a tiny static server for the repo (plus /__base/<path> = the file as of git HEAD,
   used for before/after comparisons) and a Playwright launcher that emulates a mid-range phone (CPU throttled). */
'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..', '..');
const MIME = { '.html': 'text/html', '.js': 'application/javascript', '.css': 'text/css', '.json': 'application/json',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };

function requirePlaywright() {
  try { return require('playwright'); } catch (e) { /* fall through */ }
  const guesses = [process.env.NODE_PATH, '/opt/node-tools/node_modules', '/usr/lib/node_modules', '/usr/local/lib/node_modules'].filter(Boolean);
  for (const g of guesses) { try { return require(path.join(g, 'playwright')); } catch (e) { /* next */ } }
  throw new Error('playwright not found: npm i -D playwright (or set NODE_PATH)');
}

function serve(opts) {
  opts = opts || {};
  const delay = opts.latencyMs || 0;
  const srv = http.createServer((req, res) => {
    let u = decodeURIComponent(req.url.split('?')[0]);
    let body = null;
    try {
      if (u.startsWith('/__base/')) {
        const rel = u.slice('/__base/'.length);
        body = execFileSync('git', ['show', (opts.baseRev || 'HEAD') + ':' + rel], { cwd: ROOT, maxBuffer: 64 << 20 });
        u = rel;
      } else {
        if (u.endsWith('/')) u += 'index.html';
        const f = path.join(ROOT, path.normalize(u));
        if (!f.startsWith(ROOT)) throw new Error('outside root');
        body = fs.readFileSync(f);
      }
    } catch (e) { res.writeHead(404); res.end('not found'); return; }
    const send = () => { res.writeHead(200, { 'content-type': MIME[path.extname(u)] || 'application/octet-stream', 'cache-control': 'no-store' }); res.end(body); };
    if (delay) setTimeout(send, delay); else send();
  });
  return new Promise(r => srv.listen(0, '127.0.0.1', () => r({ srv, url: 'http://127.0.0.1:' + srv.address().port, close: () => srv.close() })));
}

// Launch Chromium and open a page that looks like a mid-range phone: 390x780 CSS px, DPR 2, CPU throttled 4x.
async function phonePage(browser, opts) {
  opts = opts || {};
  const context = await browser.newContext({ viewport: { width: 390, height: 780 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true,
    serviceWorkers: 'block' });
  const page = await context.newPage();
  const cdp = await context.newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: opts.cpu == null ? 4 : opts.cpu });
  await cdp.send('Performance.enable');
  page.on('pageerror', e => console.log('  [pageerror]', e.message));
  if (opts.console) page.on('console', m => console.log('  [console]', m.text()));
  return { context, page, cdp };
}

async function launch() {
  const { chromium } = requirePlaywright();
  return chromium.launch({ args: ['--enable-precise-memory-info', '--js-flags=--expose-gc', '--disable-renderer-backgrounding',
    '--disable-background-timer-throttling', '--ignore-gpu-blocklist'] });
}

function stats(arr) {
  const a = arr.slice().sort((x, y) => x - y), n = a.length;
  if (!n) return { n: 0, avg: 0, p50: 0, p95: 0, p99: 0, max: 0 };
  const q = p => a[Math.min(n - 1, Math.floor(p * n))];
  return { n, avg: a.reduce((s, v) => s + v, 0) / n, p50: q(0.5), p95: q(0.95), p99: q(0.99), max: a[n - 1] };
}
const f1 = v => (Math.round(v * 10) / 10).toFixed(1);

module.exports = { ROOT, serve, phonePage, launch, stats, f1, requirePlaywright };

// ---- tracing (GC pauses, long tasks) via CDP
async function startTrace(cdp) {
  const events = [];
  cdp.on('Tracing.dataCollected', d => { for (const e of d.value) events.push(e); });
  await cdp.send('Tracing.start', { transferMode: 'ReportEvents',
    traceConfig: { includedCategories: ['devtools.timeline', 'v8', 'disabled-by-default-v8.gc', 'blink.user_timing', 'toplevel'] } });
  return {
    stop: () => new Promise(res => { cdp.once('Tracing.tracingComplete', () => res(events)); cdp.send('Tracing.end'); })
  };
}
// Summarise a trace: GC pauses on the renderer main thread, and long tasks (>50 ms).
function analyseTrace(events) {
  const main = events.find(e => e.name === 'thread_name' && e.args && e.args.name === 'CrRendererMain');
  const pid = main && main.pid, tid = main && main.tid;
  const onMain = e => !main || (e.pid === pid && e.tid === tid);
  const gc = [], tasks = [];
  for (const e of events) {
    if (!onMain(e) || e.ph !== 'X' || e.dur == null) continue;
    if (e.name === 'MinorGC' || e.name === 'MajorGC' || e.name === 'V8.GCFinalizeMC' || e.name === 'V8.GCScavenger' || e.name === 'V8.GC_MC_INCREMENTAL' ||
        e.name === 'BlinkGC.AtomicPhase' || e.name === 'V8.GCIncrementalMarking') gc.push({ name: e.name, ms: e.dur / 1000 });
    if (e.name === 'RunTask' || e.name === 'ThreadControllerImpl::RunTask') tasks.push(e.dur / 1000);
  }
  const by = {};
  for (const g of gc) { const b = by[g.name] || (by[g.name] = { n: 0, ms: 0, max: 0 }); b.n++; b.ms += g.ms; b.max = Math.max(b.max, g.ms); }
  const long = tasks.filter(d => d > 50);
  return { gc: by, gcTotalMs: gc.filter(g => g.name === 'MinorGC' || g.name === 'MajorGC').reduce((s, g) => s + g.ms, 0),
    gcMaxMs: gc.filter(g => g.name === 'MinorGC' || g.name === 'MajorGC').reduce((s, g) => Math.max(s, g.ms), 0),
    longTasks: long.length, longTaskMaxMs: long.reduce((s, v) => Math.max(s, v), 0), tasks: tasks.length };
}
module.exports.startTrace = startTrace;
module.exports.analyseTrace = analyseTrace;
