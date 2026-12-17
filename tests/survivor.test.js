/* Plain node test for js/weapons.js + js/survivor.js.   Run: node tests/survivor.test.js
   Env: RUNS1 (stage-1 runs, default 200), RUNSN (runs per later stage, default 50), WORKERS (default: cpu count), QUICK=1 (fewer runs). */
'use strict';
const path = require('path');
const os = require('os');
const { Worker, isMainThread, parentPort, workerData } = require('worker_threads');
const now = require('perf_hooks').performance.now.bind(require('perf_hooks').performance);
const ROOT = path.join(__dirname, '..');
const HK = (globalThis.HK = globalThis.HK || {});
['chars_a', 'chars_b', 'cards', 'weapons', 'survivor'].forEach(f => require(path.join(ROOT, 'js', f + '.js')));
const C = HK.cards, W = HK.weapons, RUN = HK.run;

const MARKS = [60, 120, 180, 300, 360, 540, 600];
// ------------------------------------------------------------------ bots
// Smart bot: flees the densest nearby enemies (inverse-square repulsion), kites in a slow circle, grabs gems/pickups
// when it is safe, and picks upgrades with a simple priority list.
function smartMove(R, mem) {
  const H = R.hero;
  let fx = 0, fy = 0, close = 0;
  const en = R.enemies;
  for (let i = 0; i < en.length; i++) {
    const E = en[i];
    const dx = H.x - E.x, dy = H.y - E.y, d2 = dx * dx + dy * dy;
    if (d2 > 230 * 230) continue;
    const d = Math.sqrt(d2) || 1, gap = Math.max(4, d - E.r - 14);
    const wgt = (E.boss ? 6 : E.elite ? 2.5 : 1) * (E.straight > 0 ? 2 : 1) / (gap * gap);
    fx += dx / d * wgt; fy += dy / d * wgt;
    if (gap < 40) close++;
  }
  for (let i = 0; i < R.shots.length; i++) {
    const S = R.shots[i]; if (!S.hostile) continue;
    const dx = H.x - S.x, dy = H.y - S.y, d2 = dx * dx + dy * dy;
    if (d2 > 120 * 120) continue;
    const d = Math.sqrt(d2) || 1; fx += dx / d * 3 / (d * d); fy += dy / d * 3 / (d * d);
  }
  for (let i = 0; i < R.fx.length; i++) { // dodge a telegraphed boss dash sideways
    const F = R.fx[i]; if (F.kind !== 'dash') continue;
    const c = Math.cos(F.ang), s = Math.sin(F.ang), dx = H.x - F.x, dy = H.y - F.y;
    const u = dx * c + dy * s, perp = -dx * s + dy * c;
    if (u > -20 && u < F.len + 40 && Math.abs(perp) < F.w + 30) { const sg = perp >= 0 ? 1 : -1; fx += -s * sg * 0.02; fy += c * sg * 0.02; }
  }
  const danger = Math.sqrt(fx * fx + fy * fy);
  // gentle circling so we do not run into a wall of spawns forever in one direction
  mem.a = (mem.a || 0) + 0.004;
  let mx = Math.cos(mem.a) * 0.0006, my = Math.sin(mem.a) * 0.0006;
  // attraction: pickups (heal when hurt, chests, magnets), else the nearest gem cluster when safe
  let best = null, bd = 1e12;
  for (let i = 0; i < R.pickups.length; i++) {
    const p = R.pickups[i];
    if (p.kind === 'heal' && H.hp > H.max * 0.8) continue;
    const dx = p.x - H.x, dy = p.y - H.y, d2 = dx * dx + dy * dy;
    const pr = p.kind === 'chest' ? 0.3 : 1;
    if (d2 * pr < bd && d2 < 600 * 600) { bd = d2 * pr; best = p; }
  }
  if (!best && danger < 0.0012) {
    for (let i = 0; i < R.gems.length; i += 2) {
      const g = R.gems[i], dx = g.x - H.x, dy = g.y - H.y, d2 = dx * dx + dy * dy;
      if (d2 < bd && d2 < 300 * 300) { bd = d2; best = g; }
    }
  }
  if (best) { const dx = best.x - H.x, dy = best.y - H.y, d = Math.sqrt(dx * dx + dy * dy) || 1; const k = danger < 0.002 ? 0.0012 : 0.0004; mx += dx / d * k; my += dy / d * k; }
  let vx = fx + mx, vy = fy + my;
  const l = Math.sqrt(vx * vx + vy * vy);
  if (l < 1e-9) RUN.setMove(R, 0, 0);
  else RUN.setMove(R, vx / l, vy / l);
  return close;
}
const PASSIVE_PRI = { might: 8, haste: 7, amount: 7, area: 6, maxhp: 6, armor: 5.5, regen: 4.5, duration: 4, speed: 4, magnet: 3.5, luck: 3, growth: 3 };
function smartPick(R) {
  const own = {}; R.weapons.forEach(w => { own[w.base] = w; });
  const pair = {}; R.weapons.forEach(w => { const d = W.get(w.base); if (!w.evo) pair[d.evolvesWith] = 1; });
  let bi = 0, bs = -1e9;
  R.choices.forEach((c, i) => {
    let s = 0;
    if (c.type === 'evolve') s = 100;
    else if (c.type === 'weapon') s = own[c.id] ? 10 + c.level * 1.5 : (R.weapons.length < 4 ? 13 : 5);
    else if (c.type === 'passive') { const d = W.get(c.id); s = (PASSIVE_PRI[d.stat] || 3) + (pair[c.id] ? 5 : 0); }
    else if (c.type === 'heal') s = R.hero.hp < R.hero.max * 0.5 ? 9 : 1;
    else s = 0.5;
    s += RUN._rnd(R) * 0.5;
    if (s > bs) { bs = s; bi = i; }
  });
  return bi;
}

function playRun(opts, mode) {
  const R = RUN.create(opts);
  RUN.setView(R, 390, 780);
  const mem = {};
  const lvAt = [], onScr = [];
  const dt = 1 / 30;
  let steps = 0, pendSteps = 0, nanSeen = false, levels2min = 0, firstLvl = -1, lateMs = 0, lateN = 0, lateMax = 0, lateEn = 0, lateSh = 0;
  while (!R.over && steps < 30 * 1500) {
    if (R.pending) {
      pendSteps++;
      if (pendSteps > 50) break;
      RUN.choose(R, mode !== 'smart' ? Math.floor(RUN._rnd(R) * R.choices.length) : smartPick(R));
      continue;
    }
    pendSteps = 0;
    if (mode === 'smart' && steps % 2 === 0) smartMove(R, mem);
    if (R.t >= 480) { const t0 = now(); RUN.step(R, dt); const d = now() - t0; lateMs += d; lateN++; if (d > lateMax) lateMax = d; lateEn += R.enemies.length; lateSh += R.shots.length; }
    else RUN.step(R, dt);
    steps++;
    if (firstLvl < 0 && R.hero.level > 1) firstLvl = R.t;
    if (!levels2min && R.t >= 120) levels2min = R.hero.level;
    for (let k = 0; k < MARKS.length; k++) if (lvAt[k] == null && R.t >= MARKS[k]) {
      lvAt[k] = R.hero.level;
      let n = 0; for (const E of R.enemies) if (Math.abs(E.x - R.hero.x) < 195 && Math.abs(E.y - R.hero.y) < 390) n++;
      onScr[k] = n;
    }
    if (steps % 300 === 0) {
      const H = R.hero;
      if (!isFinite(H.x) || !isFinite(H.y) || !isFinite(H.hp) || !isFinite(H.xp)) nanSeen = true;
      for (const E of R.enemies) if (!isFinite(E.x) || !isFinite(E.y) || !isFinite(E.hp)) { nanSeen = true; break; }
      for (const S of R.shots) if (!isFinite(S.x) || !isFinite(S.y)) { nanSeen = true; break; }
    }
  }
  const res = R.result || {};
  return {
    over: R.over, won: R.won, time: R.t, level: R.hero.level, kills: R.hero.kills, gold: R.hero.gold, nan: nanSeen, stuck: !!R.pending && !R.over,
    firstLvl, levels2min, picks: R.stats.picks, dmg: R.stats.dmgByWeapon, evolved: R.weapons.filter(w => w.evo).map(w => w.id),
    lvAt, onScr, lateMs, lateN, lateMax, lateEn, lateSh, bossKills: R.stats.bossKills.map(b => b.t), dmgTaken: R.stats.dmgTaken, cause: R.stats.lastHit, healed: R.stats.healed, maxEnemies: 0, hero: opts.heroId, stage: opts.stage
  };
}

if (!isMainThread) {
  const out = workerData.jobs.map(j => playRun(j.opts, j.mode));
  parentPort.postMessage(out);
  return;
}

// ------------------------------------------------------------------ main
let fails = 0;
const ok = (cond, msg) => { if (!cond) { fails++; console.log('  FAIL: ' + msg); } };
const pct = v => (v * 100).toFixed(1) + '%';
const mmss = s => Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0');

// ---------- 1. data ----------
(function data() {
  console.log('[data] weapons ' + W.WEAPONS.length + ', passives ' + W.PASSIVES.length + ', evolutions ' + W.EVOLUTIONS.length + ', characters ' + C.CHARACTERS.length);
  const ids = {};
  [].concat(W.WEAPONS, W.PASSIVES, W.EVOLUTIONS).forEach(d => { ok(!ids[d.id], 'duplicate id ' + d.id); ids[d.id] = 1; ok(d.name && d.desc && d.icon, 'missing name/desc/icon ' + d.id); });
  ok(W.WEAPONS.length >= 14, '>= 14 weapons');
  ok(W.PASSIVES.length >= 10, '>= 10 passives');
  const KINDS = ['projectile', 'spread', 'orbit', 'aura', 'zone', 'chain', 'boomerang', 'lob', 'beam', 'nova', 'summon', 'whip', 'rain', 'mine'];
  KINDS.forEach(k => ok(W.WEAPONS.some(w => w.kind === k), 'a weapon of kind ' + k));
  const STATS = ['might', 'haste', 'area', 'speed', 'maxhp', 'regen', 'magnet', 'armor', 'luck', 'growth', 'amount'];
  STATS.forEach(s => ok(W.PASSIVES.some(p => p.stat === s), 'a passive for ' + s));
  const num = v => typeof v === 'number' && isFinite(v);
  W.WEAPONS.forEach(w => {
    ok(w.maxLevel === 5 && w.levels.length === 5, w.id + ' has 5 levels');
    ok(KINDS.includes(w.kind), w.id + ' kind');
    w.levels.forEach((l, i) => {
      ['dmg', 'cd', 'count', 'area', 'speed', 'pierce', 'dur', 'knock'].forEach(k => ok(num(l[k]), w.id + ' L' + (i + 1) + ' ' + k));
      ok(l.dmg > 0 && l.cd > 0 && l.count >= 1, w.id + ' L' + (i + 1) + ' positive');
      if (i) ok(l.dmg >= w.levels[i - 1].dmg && l.cd <= w.levels[i - 1].cd, w.id + ' L' + (i + 1) + ' not weaker');
      if (i) ok(JSON.stringify(l) !== JSON.stringify(w.levels[i - 1]), w.id + ' L' + (i + 1) + ' changes something');
    });
    const e = W.get(w.evolution);
    ok(e && e.evo && e.from === w.id && e.kind === w.kind, w.id + ' evolution ' + w.evolution);
    ok(W.PASSIVES.some(p => p.id === w.evolvesWith), w.id + ' evolvesWith passive ' + w.evolvesWith);
    if (e) ok(e.needs === w.evolvesWith, w.id + ' evo needs matches');
    if (e) ok(e.stats.dmg * 1 >= w.levels[4].dmg, w.id + ' evolution hits harder');
  });
  ok(W.EVOLUTIONS.length === W.WEAPONS.length, 'one evolution per weapon');
  W.PASSIVES.forEach(p => ok(p.maxLevel === 5 && num(p.perLevel) && p.perLevel > 0 && STATS.concat(['duration']).includes(p.stat), p.id + ' passive shape'));
  const starts = {};
  C.CHARACTERS.forEach(c => {
    const k = W.heroKit(c.id), k2 = W.heroKit(c.id);
    ok(k === k2 || JSON.stringify(k) === JSON.stringify(k2), c.id + ' kit deterministic');
    ok(W.WEAPONS.some(w => w.id === k.startWeapon), c.id + ' start weapon ' + k.startWeapon);
    ok(num(k.hp) && k.hp >= 60 && k.hp <= 250, c.id + ' kit hp ' + k.hp);
    ok(num(k.speed) && k.speed >= 80 && k.speed <= 170, c.id + ' kit speed ' + k.speed);
    Object.keys(k.bonus).forEach(s => ok(STATS.concat(['duration', 'revive']).includes(s) && num(k.bonus[s]), c.id + ' bonus ' + s));
    starts[k.startWeapon] = (starts[k.startWeapon] || 0) + 1;
  });
  ok(C.CHARACTERS.length === 104, '104 heroes');
  console.log('  start weapons: ' + Object.keys(starts).map(k => k + ' ' + starts[k]).join(', '));
  ok(Object.keys(starts).length === W.WEAPONS.length, 'every weapon is someone\'s start weapon');
  // determinism
  const a = playRun({ seed: 7, heroId: 'a_plumbo', stage: 'cul_de_sac' }, 'smart'), b = playRun({ seed: 7, heroId: 'a_plumbo', stage: 'cul_de_sac' }, 'smart');
  ok(a.time === b.time && a.kills === b.kills && a.level === b.level, 'same seed -> same run');
})();

// ---------- 2. every weapon + evolution exercises its code path ----------
(function kinds() {
  const T = RUN._test;
  const all = W.WEAPONS.map(w => w.id).concat(W.EVOLUTIONS.map(e => e.id));
  const rows = [];
  all.forEach(id => {
    const R = RUN.create({ seed: 3, heroId: 'a_plumbo', stage: 'cul_de_sac' });
    R.weapons.length = 0;
    const w = T.addWeapon(R, id); w.level = 5; T.recompute(R);
    R.hero.hp = R.hero.max = 1e9;
    for (let i = 0; i < 30 * 40; i++) {
      RUN.setMove(R, Math.cos(i / 90), Math.sin(i / 90));
      RUN.step(R, 1 / 30);
      if (R.pending) RUN.choose(R, 0);
      R.levelQueue = 0; R.chestQueue = 0; R.hero.hp = R.hero.max;
      if (R.t > 20 && R.t < 21 && R.enemies.length < 60) for (let k = 0; k < 40; k++) T.spawnOne(R, 2);
    }
    const dmg = R.weapons[0].dmgDealt;
    rows.push(id + ' ' + Math.round(dmg / 40) + '/s');
    ok(dmg > 0, id + ' deals damage');
  });
  console.log('[kinds] solo DPS at 0:40 (lv5 / evolved, early fodder): ' + rows.join(', '));
})();

// ---------- 3. performance: 400 enemies + 600 shots ----------
(function perf() {
  const T = RUN._test;
  const R = RUN.create({ seed: 11, heroId: 'a_plumbo', stage: 'retro_arcade' });
  R.weapons.length = 0;
  ['world_champ', 'bottomless_noodles', 'reply_all_storm', 'pipe_dream', 'toxic_positivity', 'banana_republic'].forEach(id => { T.addWeapon(R, id); });
  T.recompute(R);
  R.t = 500; R._bossIdx = 3; R._evIdx = 99; R._warned = 3;
  R.hero.hp = R.hero.max = 1e12;
  const rnd = () => RUN._rnd(R);
  const fill = () => {
    while (R.enemies.length < 400) { const E = T.spawnOne(R, 8); const a = rnd() * Math.PI * 2, d = 40 + rnd() * 460; E.x = R.hero.x + Math.cos(a) * d; E.y = R.hero.y + Math.sin(a) * d; E.hp = E.max = 1e6; }
    let n = 0;
    for (const S of R.shots) if (S.kind === 'projectile') n++;
    while (R.shots.length < 600) {
      const S = T.newShot(R, 'projectile', R.weapons[0]);
      const a = rnd() * Math.PI * 2;
      S.vx = Math.cos(a) * 300; S.vy = Math.sin(a) * 300; S.life = 0.3 + rnd() * 1.2; S.r = 8; S.dmg = 1; S.pierce = 1e9; S.knock = 0.2;
    }
  };
  const t = s => s;
  fill();
  for (let i = 0; i < 120; i++) { RUN.setMove(R, Math.cos(i / 50), Math.sin(i / 50)); fill(); RUN.step(R, 1 / 60); R.pending = null; }
  const N = 600;
  let tot = 0, worst = 0;
  const { performance } = require('perf_hooks');
  for (let i = 0; i < N; i++) {
    RUN.setMove(R, Math.cos(i / 50), Math.sin(i / 50));
    fill(); R.pending = null; R.levelQueue = 0; R.chestQueue = 0;
    const t0 = performance.now();
    RUN.step(R, 1 / 60);
    const d = performance.now() - t0;
    tot += d; if (d > worst) worst = d;
  }
  const avg = tot / N;
  console.log('[perf] step with ' + R.enemies.length + ' enemies + ' + R.shots.length + ' shots @ dt 1/60: avg ' + avg.toFixed(3) + ' ms, worst ' + worst.toFixed(2) + ' ms');
  ok(avg < 3, 'avg step under 3 ms (got ' + avg.toFixed(2) + ')');
  t(0);
})();

// ---------- 4. bot runs (parallel) ----------
const QUICK = !!process.env.QUICK;
const RUNS1 = +(process.env.RUNS1 || (QUICK ? 40 : 200)), RUNSN = +(process.env.RUNSN || (QUICK ? 12 : 50));
// one hero per starting weapon (first by id), so every start weapon is covered
const HEROES = W.WEAPONS.map(w => (C.CHARACTERS.filter(c => W.heroKit(c.id).startWeapon === w.id).sort((a, b) => (a.id < b.id ? -1 : 1))[0] || {}).id).filter(Boolean);
const jobs = [];
RUN.STAGE_IDS.forEach((st, si) => {
  const n = si === 0 ? RUNS1 : RUNSN;
  for (let i = 0; i < n; i++) jobs.push({ opts: { seed: 1000 + si * 7919 + i * 31, heroId: HEROES[i % HEROES.length], stage: st }, mode: 'smart' });
});
const IDLE = QUICK ? 10 : 30;
for (let i = 0; i < IDLE; i++) jobs.push({ opts: { seed: 500 + i, heroId: HEROES[i % HEROES.length], stage: 'cul_de_sac' }, mode: 'idle' });
RUN.STAGE_IDS.slice(1).forEach((st, k) => { for (let i = 0; i < 6; i++) jobs.push({ opts: { seed: 900 + i, heroId: HEROES[i % HEROES.length], stage: st }, mode: 'idleX' }); });

const NW = Math.max(1, +(process.env.WORKERS || os.cpus().length));
const t0 = Date.now();
const chunks = Array.from({ length: NW }, () => []);
jobs.forEach((j, i) => chunks[i % NW].push(Object.assign({ i }, j)));
Promise.all(chunks.map(ch => new Promise((res, rej) => {
  if (!ch.length) return res([]);
  const wk = new Worker(__filename, { workerData: { jobs: ch } });
  wk.on('message', out => res(out.map((o, k) => Object.assign(o, { i: ch[k].i, mode: ch[k].mode }))));
  wk.on('error', rej);
}))).then(parts => {
  const all = [].concat(...parts).sort((a, b) => a.i - b.i);
  console.log('\n[bots] ' + all.length + ' runs in ' + ((Date.now() - t0) / 1000).toFixed(1) + ' s on ' + NW + ' workers');
  all.forEach(r => {
    ok(!r.nan, 'NaN in run ' + r.i);
    ok(!r.stuck, 'stuck pending in run ' + r.i);
    ok(r.over, 'run ' + r.i + ' ended (t=' + r.time.toFixed(0) + ')');
  });
  const winRates = [];
  RUN.STAGE_IDS.forEach((st, si) => {
    const rs = all.filter(r => r.mode === 'smart' && r.stage === st);
    if (!rs.length) return;
    const wr = rs.filter(r => r.won).length / rs.length;
    winRates.push(wr);
    const mean = k => rs.reduce((s, r) => s + r[k], 0) / rs.length;
    console.log('  stage ' + (si + 1) + ' ' + st.padEnd(13) + ' runs ' + String(rs.length).padStart(3) + '  win ' + pct(wr).padStart(6) + '  survive ' + mmss(mean('time')) +
      '  level ' + mean('level').toFixed(1) + '  kills ' + Math.round(mean('kills')) + '  gold ' + Math.round(mean('gold')) +
      '  evolved/run ' + (rs.reduce((s, r) => s + r.evolved.length, 0) / rs.length).toFixed(2));
    const dm = new Array(11).fill(0);
    rs.forEach(r => { if (!r.won) dm[Math.min(10, Math.floor(r.time / 60))]++; });
    const cz = {}; rs.forEach(r => { if (!r.won) cz[r.cause] = (cz[r.cause] || 0) + 1; });
    console.log('    deaths by minute: ' + dm.map((v, k) => k + ':' + v).join(' ') + '   killed by: ' + Object.keys(cz).map(k => k + ' ' + cz[k]).join(', '));
    const bk = [0, 1, 2].map(k => { const v = rs.filter(r => r.bossKills.length > k).map(r => r.bossKills[k]); return v.length ? mmss(v.reduce((x, y) => x + y, 0) / v.length) + ' (' + v.length + ')' : '-'; });
    console.log('    boss kill times (mini1, mini2, final): ' + bk.join(', ') + '   dmg taken ' + Math.round(mean('dmgTaken')) + ', healed ' + Math.round(mean('healed')));
    if (si === 0) {
      console.log('    first level-up at ' + mean('firstLvl').toFixed(1) + ' s, level at 2:00 ' + (rs.filter(r => r.levels2min).reduce((s, r) => s + r.levels2min, 0) / Math.max(1, rs.filter(r => r.levels2min).length)).toFixed(1));
      const byHero = {};
      rs.forEach(r => { const b = (byHero[r.hero] = byHero[r.hero] || { n: 0, w: 0 }); b.n++; if (r.won) b.w++; });
      const avgAt = (key, k) => { const v = rs.filter(r => r[key][k] != null); return v.length ? (v.reduce((a, r) => a + r[key][k], 0) / v.length).toFixed(0) + (v.length < rs.length ? '(' + v.length + ')' : '') : '-'; };
      console.log('    level at ' + MARKS.map((m, k) => mmss(m) + ' ' + avgAt('lvAt', k)).join(', '));
      console.log('    enemies on screen (390x780) at ' + MARKS.map((m, k) => mmss(m) + ' ' + avgAt('onScr', k)).join(', '));
      console.log('    by hero: ' + Object.keys(byHero).map(h => h + ' ' + pct(byHero[h].w / byHero[h].n)).join(', '));
    }
  });
  // weapon pick + damage share across smart runs
  const smart = all.filter(r => r.mode === 'smart');
  const picks = {}, dmg = {};
  let pt = 0, dtot = 0;
  smart.forEach(r => {
    Object.keys(r.picks).forEach(k => { if (W.get(k) && W.get(k).levels) { picks[k] = (picks[k] || 0) + r.picks[k]; pt += r.picks[k]; } });
    Object.keys(r.dmg).forEach(k => { dmg[k] = (dmg[k] || 0) + r.dmg[k]; dtot += r.dmg[k]; });
  });
  console.log('  weapon pick share / damage share:');
  W.WEAPONS.slice().sort((a, b) => (dmg[b.id] || 0) - (dmg[a.id] || 0)).forEach(w =>
    console.log('    ' + w.id.padEnd(16) + ' picks ' + pct((picks[w.id] || 0) / Math.max(1, pt)).padStart(6) + '   dmg ' + pct((dmg[w.id] || 0) / Math.max(1, dtot)).padStart(6)));
  const evo = {};
  smart.forEach(r => r.evolved.forEach(e => { evo[e] = (evo[e] || 0) + 1; }));
  console.log('  evolutions seen: ' + Object.keys(evo).map(k => k + ' ' + evo[k]).join(', '));
  const lt = smart.reduce((a, r) => { a.ms += r.lateMs; a.n += r.lateN; a.max = Math.max(a.max, r.lateMax); a.en += r.lateEn; a.sh += r.lateSh; return a; }, { ms: 0, n: 0, max: 0, en: 0, sh: 0 });
  if (lt.n) console.log('  step timing in real runs after 8:00 (dt 1/30, ' + lt.n + ' steps): avg ' + (lt.ms / lt.n).toFixed(3) + ' ms, worst ' + lt.max.toFixed(2) +
    ' ms, avg ' + Math.round(lt.en / lt.n) + ' enemies + ' + Math.round(lt.sh / lt.n) + ' shots alive');
  const idleX = all.filter(r => r.mode === 'idleX');
  if (idleX.length) console.log('  do-nothing bot on stages 2-6: mean survive ' + RUN.STAGE_IDS.slice(1).map(st => { const v = idleX.filter(r => r.stage === st); return mmss(v.reduce((a, r) => a + r.time, 0) / v.length); }).join(', ') +
    ' (shortest ' + mmss(Math.min(...idleX.map(r => r.time))) + ')');
  idleX.forEach(r => ok(r.time > 25, 'standing still on ' + r.stage + ' survives > 25 s (got ' + r.time.toFixed(1) + ')'));
  const idle = all.filter(r => r.mode === 'idle');
  const idleMax = Math.max(...idle.map(r => r.time)), idleMean = idle.reduce((s, r) => s + r.time, 0) / idle.length;
  console.log('  do-nothing bot: mean survive ' + mmss(idleMean) + ', longest ' + mmss(idleMax) + ', wins ' + idle.filter(r => r.won).length);
  ok(idleMax < 240, 'do-nothing bot dies before 4:00 (longest ' + mmss(idleMax) + ')');
  if (!QUICK && winRates.length === 6) {
    ok(winRates[0] >= 0.35 && winRates[0] <= 0.65, 'stage 1 win rate ~40-60% (got ' + pct(winRates[0]) + ')');
    ok(winRates[5] >= 0.03 && winRates[5] <= 0.2, 'stage 6 win rate ~5-15% (got ' + pct(winRates[5]) + ')');
    for (let i = 1; i < 6; i++) ok(winRates[i] <= winRates[i - 1] + 0.1, 'stage ' + (i + 1) + ' not easier than stage ' + i);
  }
  console.log(fails ? '\n' + fails + ' FAILURES' : '\nALL OK');
  process.exit(fails ? 1 : 0);
}).catch(e => { console.error(e); process.exit(1); });
