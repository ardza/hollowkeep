// Simulated runs: node tests/sim.test.js [runs]   Checks no soft-lock and prints win rates.
['config', 'petitions', 'decrees', 'engine', 'night', 'epitaph'].forEach(f => require('../js/' + f + '.js'));
const HK = globalThis.HK, E = HK.engine, N = HK.night, C = HK.config;
const runs = +process.argv[2] || 1000;

function build(s, bot, r) {
  if (bot === 'random') {
    for (let i = 0; i < 6; i++) {
      const l = C.lanes[Math.floor(r() * 4)], sl = Math.floor(r() * 3), t = C.buildingOrder[Math.floor(r() * 5)];
      if (r() < 0.6) E.place(s, l, sl, t);
    }
  } else { // sensible: wall outer + tower inner on raided lanes, then trap, barracks, granary
    const lanes = s.plan.groups.map(g => g.lane);
    for (const l of lanes) { if (!s.slots[l][0]) E.place(s, l, 0, 'wall'); if (!s.slots[l][2]) E.place(s, l, 2, 'tower'); }
    for (const l of lanes) { if (!s.slots[l][1]) E.place(s, l, 1, s.day % 3 ? 'tower' : 'trap'); }
    const calm = C.lanes.slice().sort((x, y) => lanes.includes(x) - lanes.includes(y));
    for (const t of ['barracks', 'granary']) {
      if (calm.some(l => s.slots[l].some(b => b && b.type === t))) continue;
      outer: for (const l of calm) for (const i of [2, 1, 0]) if (E.place(s, l, i, t)) break outer;
    }
  }
}
function choice(s, bot, r) {
  const p = E.petById(E.currentItem(s).id);
  if (bot === 'random') return Math.floor(r() * p.choices.length);
  // sensible: score by weighted effect; avoid promise flags that hurt
  let best = 0, bs = -1e9;
  p.choices.forEach((c, i) => { const f = c.fx || {}; let v = (f.gold || 0) * 0.6 + (f.food || 0) * 0.8 + (f.troops || 0) * 4 + (f.loyalty || 0) * 1.5; if (c.set) v += (c.set === 'brackenTurns' ? 0 : -3); if (c.set === 'lentSpears' || c.set === 'deserterPardon') v -= 8; if (v > bs) { bs = v; best = i; } });
  return best;
}
function play(seed, bot) {
  let q = seed * 7919 + 1; const r = () => { q = (q * 1103515245 + 12345) & 0x7fffffff; return q / 0x7fffffff; };
  const s = E.newRun(seed); let guard = 0;
  while (s.phase !== 'end') {
    if (++guard > 5000) throw new Error('SOFT-LOCK phase=' + s.phase + ' day=' + s.day);
    if (s.phase === 'court') {
      const it = E.currentItem(s);
      if (!it) throw new Error('empty court');
      if (it.t === 'pet') { E.choose(s, choice(s, bot, r)); } else if (it.t === 'decree') { E.takeDecree(s, bot === 'random' ? it.opts[Math.floor(r() * 3)] : (it.opts.find(o => !HK.decrees.DECREES[o].fx) || it.opts[0])); }
      E.nextCourt(s);
    } else if (s.phase === 'build') {
      build(s, bot, r); s.phase = 'night';
    } else if (s.phase === 'night') {
      const n = N.create(s); let t = 0;
      while (!n.done) {
        if (bot === 'sensible' || r() < 0.05) { if (n.cd.oil <= 0) N.useAbility(n, 'oil'); if (n.cd.rally <= 0 && n.enemies.length > 4) N.useAbility(n, 'rally'); }
        N.step(n, 0.25); if (++t > 5000) throw new Error('night never ends');
      }
      E.applyNightResult(s, N.result(n));
    }
  }
  return s;
}
for (const bot of ['random', 'sensible']) {
  const n = bot === 'random' ? runs : Math.min(runs, 300), causes = {}; let wins = 0, days = 0; const t0 = Date.now();
  for (let i = 1; i <= n; i++) { const s = play(i, bot); causes[s.end.cause] = (causes[s.end.cause] || 0) + 1; if (s.end.win) wins++; days += s.end.day; if (!s.end.epitaph) throw new Error('no epitaph'); }
  console.log(bot.padEnd(9), 'runs', n, 'win rate', (100 * wins / n).toFixed(1) + '%', 'avg day', (days / n).toFixed(1), JSON.stringify(causes), ((Date.now() - t0) / 1000).toFixed(1) + 's');
}
