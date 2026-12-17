#!/usr/bin/env node
/* drawChar correctness: every character + token, sizes 32/58/128, both facings, moving/still/hurt/hero/stunned, new code vs
   git HEAD: zero exceptions, and pixel-diff summary. Writes side-by-side PNGs (top row = before, bottom = after) to tests/perf/shots/.
   Usage: node tests/perf/verify.js [--sizes=32,58,128] [--dpr=2] */
'use strict';
const fs = require('fs'), path = require('path');
const L = require('./lib');
const arg = (k, d) => { const a = process.argv.find(x => x.startsWith('--' + k + '=')); return a ? a.split('=')[1] : d; };
const sizes = arg('sizes', '32,58,128').split(',').map(Number), dpr = +arg('dpr', 2);
(async () => {
  const server = await L.serve(), browser = await L.launch();
  try {
    const { page } = await L.phonePage(browser, { cpu: 1 });
    await page.goto(server.url + '/tests/perf/verify.html');
    await page.waitForFunction(() => window.ready);
    const r = await page.evaluate(([s, d]) => window.verify(s, d), [sizes, dpr]);
    console.log(`tiles compared: ${r.count}, exceptions: ${r.errors.length}`);
    r.errors.slice(0, 20).forEach(e => console.log('  ERROR', e));
    for (const k in r.byState) { const b = r.byState[k]; console.log(`  ${k.padEnd(7)} avg differing px ${(b.bad * 100).toFixed(2)}%  worst ${(b.worst * 100).toFixed(2)}%  mean channel delta ${b.mean.toFixed(2)}`); }
    console.log('  worst tiles:'); r.worst.forEach(w => console.log(`    ${w.id} size ${w.size} face ${w.face} ${w.state}: ${(w.bad * 100).toFixed(2)}% px, mean ${w.mean.toFixed(2)}`));
    const dir = path.join(__dirname, 'shots'); fs.mkdirSync(dir, { recursive: true });
    const sets = [['move', { side: 'e', t: 0, moving: true, face: 1 }], ['hurt', { side: 'e', t: 0, moving: true, hurt: 0.8, face: -1 }],
      ['hero', { side: 'p', t: 0.4, moving: true, face: 1 }], ['stun', { side: 'e', t: 0, stunned: true, shield: true, face: 1 }]];
    const ids = r.worst.map(w => w.id).filter((v, i, a) => a.indexOf(v) === i).slice(0, 4).concat(['pip', 'goo', 'imp', 'bot']);
    for (const [n, o] of sets) {
      await page.evaluate(([ids, o, d]) => window.sideBySide(ids, 58, o, d), [ids, o, dpr]);
      await page.locator('#sbs').screenshot({ path: path.join(dir, `verify_${n}.png`) });
    }
    console.log('side-by-side shots in', dir);
    process.exitCode = r.errors.length ? 1 : 0;
  } finally { await browser.close(); server.close(); }
})().catch(e => { console.error(e); process.exit(1); });
