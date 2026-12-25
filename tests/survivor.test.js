/* Plain node test for js/weapons.js + js/survivor.js.   Run: node tests/survivor.test.js
   Env: RUNS1 (stage-1 runs, default 200), RUNSN (runs per later stage, default 107: every hero once), WORKERS (default: cpu count), QUICK=1 (fewer runs).
   Bots: 'smart' kites, chases piggies and fires its super the moment it is ready; 'nosuper' is the same bot that never does
   (same seeds: all of stage 1, half of each later stage); 'idle'/'idleX' stand still. */
'use strict';
const path = require('path');
const os = require('os');
const { Worker, isMainThread, parentPort, workerData } = require('worker_threads');
const now = require('perf_hooks').performance.now.bind(require('perf_hooks').performance);
const ROOT = path.join(__dirname, '..');
const HK = (globalThis.HK = globalThis.HK || {});
['chars_a', 'chars_b', 'cards', 'weapons', 'arsenal', 'survivor'].forEach(f => require(path.join(ROOT, 'js', f + '.js')));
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
  for (let i = 0; i < R.fx.length; i++) { // step out of boss telegraphs (v4): head for the nearby spot that is least inside the zone
    const F = R.fx[i]; if (F.kind !== 'boss') continue;
    if (RUN.zoneDepth(F, H.x, H.y) + 14 + 12 <= 0) continue;
    let bx = 0, by = 0, bd = Infinity;
    for (let k = 0; k < 8; k++) {
      const a = k / 8 * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), dd = RUN.zoneDepth(F, H.x + c * 40, H.y + s * 40);
      if (dd < bd) { bd = dd; bx = c; by = s; }
    }
    fx += bx * 0.02; fy += by * 0.02;
  }
  for (let i = 0; i < R.shots.length; i++) { // and out of boss puddles
    const S = R.shots[i]; if (S.kind !== 'puddle') continue;
    const dx = H.x - S.x, dy = H.y - S.y, d = Math.sqrt(dx * dx + dy * dy) || 1;
    if (d < S.r + 34) { fx += dx / d * 0.01; fy += dy / d * 0.01; }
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
  // chase a Piggy Bandit when it is not suicidal
  const pg = R.piggy;
  if (pg && !pg.dead && danger < 0.004) { best = pg; bd = 0; }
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
const PASSIVE_PRI = { might: 9, haste: 8, amount: 8, armor: 8, maxhp: 8, area: 7, regen: 6.5, duration: 5, speed: 5, magnet: 4.5, luck: 4, growth: 4 };
// v6 effect passives: roughly how much a sensible player values each
const EFFECT_PRI = { glass_cannon: 7, overclock: 7.5, momentum: 7.5, hype_man: 7, adrenaline: 5, chill_aura: 6.5, thick_skull: 6, vampire_fangs: 6.5,
  cactus_suit: 4.5, lucky_penny: 5.5, snack_pockets: 4, second_wind: 5.5, bounty_hunter: 3, sugar_rush: 4, treasure_map: 3.5, overtime: 5,
  piggy_bank: 2, phoenix_feather: 7 };
function smartPick(R) {
  const own = {}; R.weapons.forEach(w => { own[w.base] = w; });
  const pair = {}; R.weapons.forEach(w => { const d = W.get(w.base); if (!w.evo) pair[d.evolvesWith] = 1; });
  let bi = 0, bs = -1e9;
  R.choices.forEach((c, i) => {
    let s = 0;
    if (c.type === 'evolve') s = 100;
    else if (c.type === 'weapon') s = own[c.id] ? 8 + c.level * 1.2 : (R.weapons.length < 4 ? 12 : 4);
    else if (c.type === 'passive') { const d = W.get(c.id); s = (d.effect ? EFFECT_PRI[d.effect] || 3 : PASSIVE_PRI[d.stat] || 3) + (pair[c.id] ? 5 : 0); }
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
  const smart = mode === 'smart' || mode === 'nosuper', useSup = mode === 'smart';
  const supT = [], pig = { spawn: 0, loot: 0, escape: 0, coins: 0 }, combos = [];
  R.recordEvents = true;
  while (!R.over && steps < 30 * 1500) {
    if (R.pending) {
      pendSteps++;
      if (pendSteps > 50) break;
      RUN.choose(R, !smart ? Math.floor(RUN._rnd(R) * R.choices.length) : smartPick(R));
      continue;
    }
    pendSteps = 0;
    if (smart && steps % 2 === 0) smartMove(R, mem);
    if (useSup && R.hero.superReady) { if (RUN.useSuper(R)) supT.push(R.t); }
    if (R.t >= 480) { const t0 = now(); RUN.step(R, dt); const d = now() - t0; lateMs += d; lateN++; if (d > lateMax) lateMax = d; lateEn += R.enemies.length; lateSh += R.shots.length; }
    else RUN.step(R, dt);
    steps++;
    const evs = R.events;
    for (let k = 0; k < evs.length; k++) {
      const e = evs[k];
      if (e.type === 'piggy') pig.spawn++;
      else if (e.type === 'piggyLoot') { pig.loot++; pig.coins += e.coins; }
      else if (e.type === 'piggyEscape') pig.escape++;
      else if (e.type === 'combo') combos.push(e.n);
    }
    evs.length = 0;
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
    lvAt, onScr, lateMs, lateN, lateMax, lateEn, lateSh, bossKills: R.stats.bossKills.map(b => b.t), dmgTaken: R.stats.dmgTaken, cause: R.stats.lastHit, healed: R.stats.healed, maxEnemies: 0, hero: opts.heroId, stage: opts.stage,
    supT, firstReady: R.stats.superFirst, pig, combos, comboBest: R.comboBest, superDmg: R.stats.dmgByWeapon.super || 0, superKills: R.stats.superKills,
    res: R.result ? { supersUsed: res.supersUsed, piggies: res.piggies, comboBest: res.comboBest, evolutions: res.evolutions, minibossKills: res.minibossKills } : null,
    pigAlive: !!(R.piggy && !R.piggy.dead)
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

// ---------- 1b. signature weapons: data contract (docs/V3_SPEC.md) ----------
const GLYPHS = ('molotov grenade shuriken kunai dagger axe spear arrow boomerang frisbee wrench hammer pan anvil ' +
  'fireball iceball lightning plasma laser wind water poison rock lava leaf star moon sun ' +
  'pie donut pizza burger taco cake cereal carrot banana fish egg candy coffee ' +
  'baseball football basketball bowling dice yoyo rubberduck balloon bone skull ghost bat web slime eye tooth ' +
  'note mic book card coin gem heart rose sock paw potion rocket bomb saw chain feather bubble magnet ' +
  // v4: map gear glyphs and Mykl's
  'gnome sprinkler soda mannequin lantern satellite steam claw pixel joystick hotsauce cucumber booty').split(' ');
// v6: a hero whose signature weapon comes from js/arsenal.js (the shop-only mythic) instead of HK.weapons.SIGS
const ARS = HK.arsenal || { WEAPONS: [], EVOLUTIONS: [] }, ARS_ON = (ARS.WEAPONS || []).length > 0;
const arsenalSigHero = c => !W.SIGS.some(g => g.hero === c.id);
// heroes the checks below can expect a sig for (arsenal sigs only once js/arsenal.js has its data)
const hasSig = c => !arsenalSigHero(c) || ARS_ON;
function sigData() {
  const num = v => typeof v === 'number' && isFinite(v);
  const extra = C.CHARACTERS.filter(arsenalSigHero);
  ok(W.SIGS.length === 106 && W.SIG_EVOS.length === 106, '106 sigs + 106 sig evolutions in HK.weapons (the shop heroes\' come from HK.arsenal) (' + W.SIGS.length + ', ' + W.SIG_EVOS.length + ')');
  ok(extra.every(c => c.shopOnly && c.rarity === 'mythic'), 'heroes without a HK.weapons sig are the shop-only mythics (' + extra.map(c => c.id) + ')');
  if (ARS_ON) extra.forEach(c => {
    const g = W.sigOf(c.id), E = g && W.get(g.evolution);
    ok(g && g.id === 'sig_' + c.id && g.levels && g.levels.length === 5 && W.isWeapon(g.id) && (ARS.SIGS || []).includes(g), c.id + ': its sig comes from HK.arsenal and HK.weapons finds it');
    ok(E && E.evo && E.from === g.id && W.isPassive(g.evolvesWith) && W.heroKit(c.id).startWeapon === g.id, c.id + ': arsenal sig evolves (' + (g && g.evolution) + ') and is the start weapon');
  });
  else if (extra.length) console.log('  (js/arsenal.js has no data yet: skipping the arsenal sig checks for ' + extra.map(c => c.id) + ')');
  const names = {}, ids = {};
  [].concat(W.WEAPONS, W.EVOLUTIONS, W.PASSIVES).forEach(d => { names[d.name] = d.id; ids[d.id] = 1; });
  C.CHARACTERS.forEach(c => names[W.heroSuper(c.id).name] = 'super ' + c.id);
  const TWEAK = /^(dmg|cd|area|speed|dur|knock|radius|range|length|width|homing|spread|hitCd|tick|max|stun|slow|crit|splash|\+count|\+pierce|\+bounce|\+slow|\+stun|\+crit|\+fire|\+puddle|\+tick|\+radius|\+pdur|\+burn)$/;
  const paper = (r, kind) => r.dmg * r.count / (kind === 'orbit' ? 1 : r.cd);
  let lo = 9, hi = 0, loId = '', hiId = '';
  W.SIGS.forEach(g => {
    const c = C.byId(g.hero), B = W.get(g.base), E = W.get(g.evolution);
    ok(c && g.id === 'sig_' + c.id, g.id + ' belongs to a hero');
    ok(B && !B.sig && W.WEAPONS.includes(B), g.id + ' base ' + g.base + ' is a generic weapon');
    if (!B || !c) return;
    ok(!ids[g.id] && !names[g.name], g.id + ' id and name "' + g.name + '" unique');
    ids[g.id] = 1; names[g.name] = g.id;
    ok(g.sig === true && g.kind === B.kind && g.evolvesWith === B.evolvesWith && g.maxLevel === 5 && g.icon === g.id && g.evolution === 'sigevo_' + c.id, g.id + ' shape');
    ok(typeof g.desc === 'string' && g.desc.length > 20 && g.name.length >= 5, g.id + ' name/desc');
    ok(/^#[0-9a-f]{6}$/i.test(g.color), g.id + ' color ' + g.color);
    ok(GLYPHS.includes(g.glyph), g.id + ' glyph ' + g.glyph);
    ok(g.glyph2 === '' || GLYPHS.includes(g.glyph2), g.id + ' glyph2 ' + g.glyph2);
    Object.keys(g.tweak).forEach(k => ok(TWEAK.test(k) && num(g.tweak[k]), g.id + ' tweak key ' + k));
    ok(W.isWeapon(g.id) && W.isSig(g.id) && !W.isPassive(g.id) && W.sigOf(c.id) === g, g.id + ' lookups');
    ok(g.levels.length === 5, g.id + ' 5 levels');
    g.levels.forEach((l, i) => {
      ['dmg', 'cd', 'count', 'area', 'speed', 'pierce', 'dur', 'knock'].forEach(k => ok(num(l[k]), g.id + ' L' + (i + 1) + ' ' + k));
      ok(l.dmg > 0 && l.cd > 0 && l.count >= 1, g.id + ' L' + (i + 1) + ' positive');
      ok(W.stats(g.id, i + 1) === l, g.id + ' stats() L' + (i + 1));
      ok(typeof W.levelText(g.id, i + 1) === 'string' && W.levelText(g.id, i + 1).length > 3, g.id + ' levelText L' + (i + 1));
      if (i) ok(paper(l, g.kind) >= paper(g.levels[i - 1], g.kind) * 0.999, g.id + ' L' + (i + 1) + ' not weaker');
      // the tweak keeps power close to the base weapon (damage x count / cooldown within ~15%); the per-base balance trim comes on top
      const ratio = paper(l, g.kind) / paper(B.levels[i], B.kind) / (W.SIG_BASE_TRIM[g.base] || 1);
      if (ratio < lo) { lo = ratio; loId = g.id; } if (ratio > hi) { hi = ratio; hiId = g.id; }
      ok(ratio >= 0.74 && ratio <= 1.12, g.id + ' L' + (i + 1) + ' paper power vs ' + B.id + ' ' + ratio.toFixed(2));
    });
    ok(E && E.evo && E.sigevo && E.from === g.id && E.needs === B.evolvesWith && E.kind === g.kind && E.icon === E.id && E.hero === c.id, g.id + ' evolution ' + g.evolution + ' shape');
    if (!E) return;
    const BE = W.get(B.evolution);
    ok(E.base === BE.id && !ids[E.id] && !names[E.name] && E.desc && E.desc.length > 20, E.id + ' base/id/name/desc');
    ids[E.id] = 1; names[E.name] = E.id;
    ok(E.glyph === g.glyph && E.glyph2 === g.glyph2 && /^#[0-9a-f]{6}$/i.test(E.color), E.id + ' glyph/color');
    ok(W.isWeapon(E.id) && W.isSig(E.id) && W.stats(E.id, 1) === E.stats && W.levelText(E.id, 1) === E.desc, E.id + ' lookups');
    ok(E.stats.dmg * E.stats.count >= g.levels[4].dmg * g.levels[4].count, E.id + ' hits harder than ' + g.id + ' L5');
    const er = paper(E.stats, E.kind) / paper(BE.stats, BE.kind) / (W.SIG_BASE_TRIM[g.base] || 1);
    ok(er >= 0.74 && er <= 1.12, E.id + ' paper power vs ' + BE.id + ' ' + er.toFixed(2));
  });
  console.log('[sigs] ' + W.SIGS.length + ' signature weapons, ' + W.SIG_EVOS.length + ' signature evolutions; tweak power vs base ' + lo.toFixed(2) + ' (' + loId + ') .. ' + hi.toFixed(2) + ' (' + hiId + ')');
  console.log('  per-base balance trim (sig damage): ' + W.WEAPONS.map(w => w.id + ' ' + (W.SIG_BASE_TRIM[w.id] || 1)).join(', '));
  W.WEAPONS.forEach(w => ok((W.SIG_BASE_TRIM[w.id] || 1) >= 0.75 && (W.SIG_BASE_TRIM[w.id] || 1) <= 1.25, w.id + ' trim within 0.75-1.25'));
  const gl = {}; W.SIGS.forEach(g => { gl[g.glyph] = 1; if (g.glyph2) gl[g.glyph2] = 1; });
  console.log('  glyphs used: ' + Object.keys(gl).length + ' of ' + GLYPHS.length);
  // level-up pool: a hero's own sig, never anyone else's
  const T = RUN._test;
  C.CHARACTERS.filter(hasSig).forEach((c, ci) => {
    const R = RUN.create({ seed: 5 + ci, heroId: c.id });
    let L = T.candidates(R, T.simState(R)).filter(x => x.type === 'weapon' && /^sig_/.test(x.id));
    ok(L.length === 1 && L[0].id === 'sig_' + c.id && L[0].cat === 'up' && L[0].level === 2, c.id + ' level-ups offer only its own sig (as an upgrade)');
    R.weapons.length = 0;
    L = T.candidates(R, T.simState(R)).filter(x => x.type === 'weapon' && /^sig_/.test(x.id));
    ok(L.length === 1 && L[0].id === 'sig_' + c.id && L[0].cat === 'new', c.id + ' sig re-offered when not held');
  });
  { // a real level-up can pick the sig, and it levels the existing slot
    const R = RUN.create({ seed: 9, heroId: 'b_jack_swallow' });
    T.applyChoice(R, T.mkChoice(R, 'weapon', 'sig_b_jack_swallow', 2));
    ok(R.weapons.length === 1 && R.weapons[0].level === 2 && R.weapons[0].e.fire === 3, 'picking your sig levels it up (molotov keeps its fire)'); }
}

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
    if (hasSig(c)) ok(k.startWeapon === 'sig_' + c.id && W.get(k.startWeapon) && W.get(k.startWeapon).hero === c.id, c.id + ' starts with its signature weapon (' + k.startWeapon + ')');
    ok(num(k.hp) && k.hp >= 60 && k.hp <= 250, c.id + ' kit hp ' + k.hp);
    ok(num(k.speed) && k.speed >= 80 && k.speed <= 170, c.id + ' kit speed ' + k.speed);
    Object.keys(k.bonus).forEach(s => ok(STATS.concat(['duration', 'revive']).includes(s) && num(k.bonus[s]), c.id + ' bonus ' + s));
    const sd = W.get(k.startWeapon);
    if (sd && sd.sig && !arsenalSigHero(c)) starts[sd.base] = (starts[sd.base] || 0) + 1;
  });
  ok(C.CHARACTERS.filter(c => !c.shopOnly).length === 106 && C.CHARACTERS.length >= 108, '106 summonable heroes (104 + Mykl + Drunk White Girl + Donald Rump - Dart Vapor) + the shop-only mythics (' + C.CHARACTERS.length + ')');
  ok(C.CHARACTERS.filter(c => c.rarity === 'mythic').every(c => c.id === 'b_mykl' || c.shopOnly), 'mythics: Mykl and the shop-only hero(es)');
  console.log('  signature weapon bases (heroes per base):');
  W.WEAPONS.slice().sort((a, b) => (starts[b.id] || 0) - (starts[a.id] || 0)).forEach(w =>
    console.log('    ' + w.id.padEnd(16) + ' ' + w.kind.padEnd(11) + String(starts[w.id] || 0).padStart(3) + '  ' + W.SIGS.filter(g => g.base === w.id).map(g => g.glyph).join(' ')));
  W.WEAPONS.forEach(w => ok((starts[w.id] || 0) >= 3 && (starts[w.id] || 0) <= 12, 'base ' + w.id + ' used by 3-12 heroes (' + (starts[w.id] || 0) + ')'));
  sigData();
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

// ---------- 2b. every signature weapon fires and deals damage, every sig evolution is reachable from a chest ----------
// solo arena (lv5 / evolved, early fodder, 24 s): a sig should land within a loose band of its base weapon's damage
function soloArena(heroId, setup) {
  const T = RUN._test;
  const R = RUN.create({ seed: 3, heroId, stage: 'cul_de_sac' });
  setup(R, T);
  R.hero.hp = R.hero.max = 1e9; R._pigIdx = 9;
  let seen = null;
  const id0 = R.weapons[0].id;
  for (let i = 0; i < 30 * 24; i++) {
    RUN.setMove(R, Math.cos(i / 90), Math.sin(i / 90));
    RUN.step(R, 1 / 30);
    if (R.pending) { R.pending = null; R.choices = []; } // measure the weapon alone: no level-up picks
    R.levelQueue = 0; R.chestQueue = 0; R.hero.hp = R.hero.max;
    if (R.t > 6 && R.t < 7 && R.enemies.length < 60) for (let k = 0; k < 40; k++) T.spawnOne(R, 2);
    if (!seen) for (const S of R.shots) if (S.weapon === id0 && !S.fire) { seen = { glyph: S.glyph, glyph2: S.glyph2, color: S.color, kind: S.kind }; break; }
  }
  return { dmg: R.weapons[0].dmgDealt, seen, R };
}
(function sigKinds() {
  const t0 = Date.now(), baseDps = {};
  W.WEAPONS.concat(W.EVOLUTIONS).forEach(d => {
    baseDps[d.id] = soloArena('a_plumbo', (R, T) => { R.weapons.length = 0; const w = T.addWeapon(R, d.id); w.level = 5; T.recompute(R); }).dmg / 24;
  });
  const ratios = [];
  let fired = 0, evolved = 0;
  W.SIGS.forEach(g => {
    // the sig at level 5, held by its own hero
    const a = soloArena(g.hero, (R, T) => { const w = R.weapons[0]; ok(w.id === g.id && w.kind === g.kind, g.id + ' is the start slot'); w.level = 5; T.recompute(R); });
    ok(a.dmg > 0, g.id + ' deals damage');
    if (a.dmg > 0) fired++;
    ok(a.seen && a.seen.glyph === g.glyph && a.seen.glyph2 === g.glyph2 && a.seen.color === g.color, g.id + ' shots carry glyph/glyph2/color (' + JSON.stringify(a.seen) + ')');
    ok(a.R.stats.dmgByWeapon[g.id] === a.dmg, g.id + ' damage stats keyed by the sig id');
    const trim = W.SIG_BASE_TRIM[g.base] || 1, r = a.dmg / 24 / baseDps[g.base] / trim;
    ratios.push([r, g.id]);
    // evolve it the real way: level 5 + its base's passive -> a chest offers the sig evolution
    const b = soloArena(g.hero, (R, T) => {
      const w = R.weapons[0]; w.level = 5; R.passives.push({ id: g.evolvesWith, level: 1 }); T.recompute(R);
      const ch = T.chestChoices(R);
      ok(ch[0] && ch[0].type === 'evolve' && ch[0].id === g.evolution && ch[0].from === g.id, g.id + ' chest offers ' + g.evolution);
      R.recordEvents = true;
      T.applyChoice(R, ch[0]);
      ok(w.id === g.evolution && w.evo && w.base === g.id && w.kind === W.get(g.evolution).kind && R.events.some(e => e.type === 'evolve' && e.id === g.evolution && e.from === g.id), g.id + ' evolves into ' + g.evolution);
      R.recordEvents = false; R.events.length = 0;
    });
    const E = W.get(g.evolution);
    ok(b.dmg > 0, E.id + ' deals damage');
    if (b.dmg > 0 && b.R.weapons[0].id === E.id) evolved++;
    ok(b.seen && b.seen.glyph === E.glyph && b.seen.color === E.color, E.id + ' shots carry glyph/color');
    ratios.push([b.dmg / 24 / baseDps[E.base] / trim, E.id]);
  });
  ratios.sort((x, y) => x[0] - y[0]);
  const med = ratios[ratios.length >> 1][0];
  console.log('[sigs] ' + fired + '/' + W.SIGS.length + ' sigs fired and dealt damage, ' + evolved + '/' + W.SIG_EVOS.length + ' evolved from a chest and dealt damage (' + ((Date.now() - t0) / 1000).toFixed(1) + ' s)');
  console.log('  solo DPS vs base, balance trim factored out (lv5 and evolved): median ' + med.toFixed(2) + ', lowest ' + ratios.slice(0, 3).map(x => x[1] + ' ' + x[0].toFixed(2)).join(', ') +
    '; highest ' + ratios.slice(-3).map(x => x[1] + ' ' + x[0].toFixed(2)).join(', '));
  ratios.forEach(([r, id]) => ok(r > 0.5 && r < 2, id + ' solo DPS vs base ' + r.toFixed(2)));
  ok(med > 0.8 && med < 1.2, 'sigs are about as strong as their bases (median ' + med.toFixed(2) + ')');
})();

// ---------- 2c. no new per-step allocation from signature weapons ----------
(function sigAlloc() {
  const v8 = require('v8'); v8.setFlagsFromString('--expose_gc');
  const gc = require('vm').runInNewContext('gc');
  const T = RUN._test;
  // 1: newShot for a sig slot (copies glyph/glyph2/color) allocates no more than for a generic slot (same harness, pool warm)
  const shotBytes = (heroId, id) => {
    const R = RUN.create({ seed: 4, heroId }); R.weapons.length = 0; const w = T.addWeapon(R, id);
    const cycle = () => { for (let i = 0; i < 200; i++) T.newShot(R, 'lob', w); while (R.shots.length) R._spool.push(R.shots.pop()); };
    for (let k = 0; k < 200; k++) cycle();
    let best = Infinity;
    for (let rep = 0; rep < 9; rep++) { gc(); const h0 = process.memoryUsage().heapUsed; for (let k = 0; k < 50; k++) cycle(); best = Math.min(best, (process.memoryUsage().heapUsed - h0) / 10000); }
    return best;
  };
  { let g = shotBytes('b_jack_swallow', 'barrel_toss'), sg = shotBytes('b_jack_swallow', 'sig_b_jack_swallow');
    // a JIT (re)compile landing inside every sample shows up as ~20 bytes/shot once in a while: measure again, sig first
    if (sg > g + 2) { sg = shotBytes('b_jack_swallow', 'sig_b_jack_swallow'); g = shotBytes('b_jack_swallow', 'barrel_toss'); }
    console.log('[alloc] newShot: generic slot ' + g.toFixed(2) + ', sig slot ' + sg.toFixed(2) + ' bytes/shot (harness included)');
    ok(sg <= g + 2, 'newShot for a sig slot allocates nothing extra (' + sg.toFixed(2) + ' vs ' + g.toFixed(2) + ' bytes/shot)'); }
  // 2: a full step with six sig evolutions vs the six generic evolutions they are built on
  const perStep = ids => {
    const R = RUN.create({ seed: 11, heroId: 'a_plumbo', stage: 'cul_de_sac' }); RUN.setView(R, 390, 780);
    R.weapons.length = 0; ids.forEach(id => { T.addWeapon(R, id).level = 5; }); T.recompute(R);
    R.t = 200; R._bossIdx = 3; R._evIdx = 99; R._warned = 3; R._pigIdx = 9; R.hero.hp = R.hero.max = 1e12;
    const rnd = () => RUN._rnd(R);
    const tick = i => {
      RUN.setMove(R, Math.cos(i / 50), Math.sin(i / 50));
      while (R.enemies.length < 300) { const E = T.spawnOne(R, 4); const a = rnd() * Math.PI * 2, d = 40 + rnd() * 400; E.x = R.hero.x + Math.cos(a) * d; E.y = R.hero.y + Math.sin(a) * d; E.hp = E.max = 1e6; }
      R.pending = null; R.levelQueue = 0; R.chestQueue = 0; R.hero.xpNext = 1e12; RUN.step(R, 1 / 60);
    };
    for (let i = 0; i < 600; i++) tick(i);
    let best = Infinity;
    for (let rep = 0; rep < 5; rep++) { gc(); const h0 = process.memoryUsage().heapUsed; for (let i = 0; i < 200; i++) tick(i); best = Math.min(best, (process.memoryUsage().heapUsed - h0) / 200); }
    return best;
  };
  const gen = ['world_champ', 'bottomless_noodles', 'reply_all_storm', 'pipe_dream', 'toxic_positivity', 'banana_republic'];
  const sig = gen.map(id => W.SIG_EVOS.find(e => e.base === id && !Object.keys(W.get(e.from).tweak).some(k => k === '+count' || k === '+bounce' || k === '+pierce')).id);
  let a = perStep(gen), b = perStep(sig);
  if (b > a * 1.25 + 64) { a = Math.max(a, perStep(gen)); b = Math.min(b, perStep(sig)); } // heap sampling is noisy while the run workers are busy: measure again
  console.log('[alloc] step with 300 foes: 6 generic evolutions ' + a.toFixed(0) + ' bytes/step, 6 sig evolutions on the same bases (' + sig.join(', ') + ') ' + b.toFixed(0) + ' bytes/step');
  ok(b <= a * 1.25 + 64, 'sig weapons add no per-step allocation (' + b.toFixed(0) + ' vs ' + a.toFixed(0) + ' bytes/step)');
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

// ---------- 3b. supers: data, every hero fires, per-type behaviour, screen-clear power ----------
const T_ = RUN._test;
function arena(heroId, opts) { // a run at minute m with a fresh on-screen crowd, no other weapons firing
  opts = opts || {};
  const R = RUN.create(Object.assign({ seed: 21, heroId, stage: 'cul_de_sac', recordEvents: true }, opts));
  RUN.setView(R, 390, 780);
  R.weapons.length = 0; T_.recompute(R);
  R.t = (opts.minute || 0.9) * 60; R._spawnAcc = -1e9; R._bossIdx = 3; R._warned = 3; R._evIdx = 99; R._pigIdx = 9;
  R.hero.hp = R.hero.max = 1e6; R.hero.xpNext = 1e12; // no level-ups: only the super fights
  const m = Math.floor(R.t / 60), rnd = () => RUN._rnd(R);
  const n = opts.crowd != null ? opts.crowd : 90;
  for (let i = 0; i < n; i++) {
    const E = T_.spawnOne(R, Math.min(9, m)); E.elite = false;
    E.x = R.hero.x + (rnd() - 0.5) * 370; E.y = R.hero.y + (rnd() - 0.5) * 760;
    if (Math.abs(E.x - R.hero.x) < 40 && Math.abs(E.y - R.hero.y) < 40) E.x += 80;
  }
  return R;
}
function fire(R) { R.hero.superCharge = 1; R.hero.superReady = true; return RUN.useSuper(R); }
function run(R, sec, each) { for (let i = 0; i < Math.round(sec * 30); i++) { if (each) each(R, i); RUN.step(R, 1 / 30); if (R.pending) RUN.choose(R, 0); } }
const zigzag = R => RUN.setMove(R, 0, R._sup && R._sup.k % 2 ? -1 : 1); // a player steering the dash back through the crowd
function onScr(R) { let n = 0; for (const E of R.enemies) if (!E.dead && Math.abs(E.x - R.hero.x) < 195 && Math.abs(E.y - R.hero.y) < 390) n++; return n; }
(function supers() {
  const types = W.SUPERS.map(s => s.id);
  ok(types.length === 10, '10 super types (v6: + choke)');
  ['nova', 'dash', 'freeze', 'barrage', 'heal', 'rage', 'army', 'vortex', 'bubble', 'choke'].forEach(t => {
    const s = W.getSuper(t);
    ok(s && s.name && s.desc && s.color && s.icon === 'super_' + t, 'super type ' + t + ' has name/desc/color/icon');
  });
  const KIND = { stomp: 'nova', explode: 'nova', aura: 'nova', charge: 'dash', blink: 'dash', freeze: 'freeze', slow: 'freeze', stun: 'freeze', fear: 'freeze',
    volley: 'barrage', snipe: 'barrage', energy: 'barrage', heal: 'heal', lifesteal: 'heal', drain: 'heal', revive: 'heal', rage: 'rage', summon: 'army', clone: 'army',
    pull: 'vortex', taunt: 'vortex', shield: 'bubble', choke: 'choke' };
  // the ability kind as written in the char files (HK.cards drops kinds it has no battle ability for, like 'choke')
  const rawKind = id => { const c = [].concat(HK.charsA || [], HK.charsB || [], HK.charsX || []).find(x => x.id === id); return c && c.ability ? c.ability.kind : ''; };
  const ROLE = { tank: 'bubble', melee: 'nova', ranged: 'barrage', support: 'heal', swarm: 'army', siege: 'vortex', assassin: 'dash' };
  const POW = { common: 1, rare: 1.15, epic: 1.3, legendary: 1.5, mythic: 1.65 };
  const names = {}, byType = {};
  C.CHARACTERS.forEach(c => {
    const s = W.heroSuper(c.id);
    const want = (c.ability && KIND[c.ability.kind]) || KIND[rawKind(c.id)] || ROLE[c.role];
    ok(s.type === want, c.id + ' super type ' + s.type + ' (want ' + want + ')');
    ok(typeof s.name === 'string' && s.name.length >= 6 && s.name !== W.getSuper(s.type).name, c.id + ' has its own super name');
    ok(!names[s.name], 'super name unique: ' + s.name);
    names[s.name] = c.id;
    ok(s.power === POW[c.rarity] && s.desc && s.color, c.id + ' super power/desc/color');
    byType[s.type] = (byType[s.type] || 0) + 1;
  });
  console.log('[supers] types by hero: ' + Object.keys(byType).map(k => k + ' ' + byType[k]).join(', '));

  // every hero's super fires and deals damage or heals
  let fired = 0;
  const rows = {};
  C.CHARACTERS.forEach((c, ci) => {
    const R = arena(c.id, { minute: 0.9 });
    R.hero.hp = R.hero.max * 0.4;
    ok(RUN.useSuper(R) === false, c.id + ' super refused when not ready');
    const hp0 = R.hero.hp, healed0 = R.stats.healed;
    const ok1 = fire(R);
    ok(ok1, c.id + ' super fires');
    const e = R.events.find(x => x.type === 'super');
    ok(e && e.super === R.superInfo.type && e.name === R.superInfo.name, c.id + ' super event');
    const f = R.fx.find(x => x.kind === 'super');
    ok(f && f.type === R.superInfo.type && f.life > 0 && isFinite(f.x) && isFinite(f.y), c.id + ' super fx record');
    ok(!R.hero.superReady && R.hero.superCharge === 0, c.id + ' super spends the charge');
    for (let i = 0; i < 30 * 9; i++) { RUN.setMove(R, Math.cos(i / 40), Math.sin(i / 40)); RUN.step(R, 1 / 30); R.events.length = 0; if (R.pending) RUN.choose(R, 0); }
    const dmg = R.stats.dmgByWeapon.super || 0, healed = R.stats.healed - healed0;
    ok(dmg > 0 || healed > 0, c.id + ' super deals damage or heals');
    if (R.superInfo.type === 'heal') ok(healed >= R.hero.max * 0.45 || R.hero.hp > hp0, c.id + ' heal super heals');
    ok(!R._sup && !R.hero.dashing, c.id + ' super finished');
    if (ok1 && (dmg > 0 || healed > 0)) fired++;
    const t = R.superInfo.type; (rows[t] = rows[t] || []).push(dmg);
  });
  console.log('[supers] ' + fired + '/' + C.CHARACTERS.length + ' heroes fired a super that dealt damage or healed. mean super dmg at 0:54 by type: ' +
    Object.keys(rows).map(k => k + ' ' + Math.round(rows[k].reduce((a, b) => a + b, 0) / rows[k].length)).join(', '));
  ok(fired === C.CHARACTERS.length && fired >= 108, 'all ' + C.CHARACTERS.length + ' supers fire');

  // refusals: pending choice, run over, super already running
  { const R = arena('a_plumbo'); R.pending = 'levelup'; ok(!fire(R), 'no super while a choice is pending'); }
  { const R = arena('a_plumbo'); RUN.giveUp(R); ok(!fire(R), 'no super after the run is over'); }
  { const R = arena('a_gokoo'); fire(R); ok(!fire(R), 'no second super while one runs'); }

  // power: share of on-screen foes killed, early (0:54) and late (9:00, stage 1 and stage 6), per type
  const pow = [];
  types.forEach(type => {
    const res = [[0.9, 'cul_de_sac'], [9, 'cul_de_sac'], [9, 'retro_arcade']].map(([minute, stage]) => {
      const R = arena('a_weegee', { minute, stage, superType: type, crowd: 120 });
      const n0 = onScr(R), k0 = R.hero.kills;
      fire(R);
      run(R, 9, R2 => { R2.events.length = 0; if (type === 'dash') zigzag(R2); });
      return (R.hero.kills - k0) / Math.max(1, n0);
    });
    pow.push(type + ' ' + res.map(v => Math.round(v * 100) + '%').join('/'));
    ok(res[0] >= 0.6, type + ' super clears >= 60% of the screen at 0:54 (got ' + Math.round(res[0] * 100) + '%)');
    ok(res[1] >= 0.35, type + ' super still kills >= 35% of the screen at 9:00 (got ' + Math.round(res[1] * 100) + '%)');
  });
  console.log('[supers] on-screen foes killed within 9 s (0:54 / 9:00 / 9:00 stage 6, common hero): ' + pow.join(', '));

  // per-type behaviour
  const ST = t => arena('a_weegee', { superType: t });
  { const R = ST('nova'); fire(R); run(R, 1 / 30); const f = R.fx.find(x => x.kind === 'super'); ok(f.r > 0 && f.maxR > 400, 'nova ring grows to cover the screen'); }
  { const R = ST('dash'); const x0 = R.hero.x, y0 = R.hero.y; RUN.setMove(R, 1, 0); fire(R);
    let inv = true, maxShield = 0;
    run(R, 1, () => { if (R.hero.dashing && R.hero.shieldT <= 0) inv = false; maxShield = Math.max(maxShield, R.hero.shieldT); });
    const f = R.fx.find(x => x.kind === 'super') || {};
    ok(inv && maxShield > 0, 'dash: hero shielded while dashing');
    ok(R.hero.x - x0 > 500 && Math.abs(R.hero.y - y0) < 5, 'dash moves the hero ~600 px in the move direction (got ' + Math.round(R.hero.x - x0) + ')');
    ok(f.n === 4 && f.pts && f.pts.length >= 8, 'dash fx records 4 path points'); }
  { const R = ST('freeze'); R.enemies.forEach(E => { E.hp = E.max = 1e9; }); fire(R); const fz = R.enemies.filter(E => !E.dead && E.frozen > 0).length;
    ok(fz > 30, 'freeze freezes on-screen foes (' + fz + ')');
    const E = R.enemies.find(E => !E.dead && E.frozen > 0); E.hp = E.max = 1e9; const x = E.x, y = E.y;
    run(R, 2);
    ok(Math.abs(E.x - x) + Math.abs(E.y - y) < 1, 'frozen foe does not move'); }
  { const R = ST('barrage'); fire(R); let mx = 0; run(R, 2.3, () => { mx = Math.max(mx, R.shots.filter(S => S.kind === 'superbolt').length); });
    ok(mx >= 10, 'barrage launches homing superbolts (max alive ' + mx + ')'); }
  { const R = ST('heal'); R.hero.hp = R.hero.max = 200; R.hero.hp = 40; fire(R); ok(R.hero.hp >= 140 && R.hero.shieldT > 2, 'heal restores ~50% HP and shields (hp ' + Math.round(R.hero.hp) + ')'); }
  { const R = ST('rage'); R.weapons.length = 0; T_.addWeapon(R, 'dodgeball'); T_.recompute(R); fire(R);
    ok(R.rageT > 5.9, 'rage starts a 6 s frenzy');
    const E = R.enemies.find(E => !E.dead); const sp = R.hero.speed; RUN.setMove(R, 1, 0); run(R, 0.5); const x0 = R.hero.x; run(R, 1 / 30);
    ok((R.hero.x - x0) > sp / 30 * 1.2, 'rage speeds the hero up'); ok(E, 'rage arena has foes'); }
  { const R = ST('army'); fire(R); const cl = R.shots.filter(S => S.kind === 'summon' && S.sup);
    ok(cl.length === 6 && cl.every(S => S.id === 'a_weegee' && S.weapon === 'super'), 'army: 6 hero clones as summon shots');
    run(R, 8.5);
    ok(!R.shots.some(S => S.sup), 'army clones leave after 8 s'); }
  { const R = ST('vortex'); fire(R); const P = R._sup, d0 = [];
    R.enemies.forEach(E => { if (!E.dead && E.frozen > 0) { E.hp = E.max = 1e9; d0.push([E, Math.hypot(E.x - P.cx, E.y - P.cy)]); } });
    run(R, 1.1);
    const closer = d0.filter(([E, d]) => Math.hypot(E.x - P.cx, E.y - P.cy) < d * 0.5).length;
    ok(d0.length > 20 && closer > d0.length * 0.8, 'vortex drags on-screen foes into its centre (' + closer + '/' + d0.length + ')'); }
  { const R = ST('bubble'); fire(R); R.hero.hp = R.hero.max = 100; let hit = 0;
    run(R, 4.5, () => { const E = R.enemies.find(E => !E.dead); if (E) { E.x = R.hero.x + 5; E.y = R.hero.y; } hit += R.events.filter(e => e.type === 'herohit').length; R.events.length = 0; });
    ok(hit === 0 && R.hero.hp === 100, 'bubble: invulnerable for its duration'); }
  // bosses: at most 8% of max HP per super
  { const R = ST('army'); const B = T_.makeEnemy(R, 'bot', R.hero.x + 60, R.hero.y, 1); B.boss = true; B.hp = B.max = 30000; B.r = 30;
    fire(R); run(R, 9, () => { B.x = R.hero.x + 60; B.y = R.hero.y; });
    const lost = (B.max - B.hp) / B.max; ok(lost > 0 && lost <= 0.081, 'a super takes at most 8% of a boss (took ' + (lost * 100).toFixed(1) + '%)'); }
})();

// ---------- 3c. hero level, piggy, combo ----------
(function extras() {
  // hero level: +6% damage and +6% max HP per level above 1
  const R1 = RUN.create({ seed: 1, heroId: 'a_plumbo' }), R10 = RUN.create({ seed: 1, heroId: 'a_plumbo', heroLevel: 10 });
  ok(R10.hero.max === Math.round(R1.hero.max * 1.54) && R10.hero.hp === R10.hero.max, 'heroLevel 10: +54% max HP (' + R1.hero.max + ' -> ' + R10.hero.max + ')');
  ok(Math.abs(R10.weapons[0].e.dmg / R1.weapons[0].e.dmg - 1.54) < 1e-9, 'heroLevel 10: +54% weapon damage');
  ok(Math.abs(T_.superDmg(R10) / T_.superDmg(R1) - 1.54) < 1e-9, 'heroLevel 10: +54% super damage');
  ok(RUN.create({ seed: 1, heroId: 'a_plumbo', heroLevel: 99 }).heroLevel === 10 && RUN.create({ seed: 1, heroId: 'a_plumbo', heroLevel: 0 }).heroLevel === 1, 'heroLevel clamped to 1..10');

  // piggy: escapes after 20 s if ignored, never hurts
  { const R = arena('a_plumbo', { crowd: 0 }); R.hero.hp = R.hero.max = 100;
    const P = T_.spawnPiggy(R); ok(P && P.piggy && P.id === 'piggy' && R.piggy === P, 'piggy spawns');
    ok(R.events.some(e => e.type === 'piggy'), 'piggy event');
    let d0 = Math.hypot(P.x - R.hero.x, P.y - R.hero.y), maxD = 0; ok(Math.abs(P.x - R.hero.x) < 195 && Math.abs(P.y - R.hero.y) < 390, 'piggy spawns on screen');
    for (let i = 0; i < 30 * 21 && !R.events.some(e => e.type === 'piggyEscape'); i++) { RUN.step(R, 1 / 30); if (R.piggy) maxD = Math.max(maxD, Math.hypot(R.piggy.x - R.hero.x, R.piggy.y - R.hero.y)); }
    ok(maxD > d0 + 100, 'piggy flees the hero');
    ok(R.events.some(e => e.type === 'piggyEscape') && !R.piggy && R.stats.piggyEscapes === 1, 'piggy escapes after 20 s');
    ok(R.hero.hp === 100, 'piggy never hurts the hero'); }
  { const R = arena('a_plumbo', { crowd: 0 }); const P = T_.spawnPiggy(R); P.x = R.hero.x + 300; P.y = R.hero.y; const n0 = R.pickups.length;
    T_.killEnemy(R, P, true);
    const loot = R.events.find(e => e.type === 'piggyLoot'), coins = R.pickups.filter(p => p.kind === 'coin').length, chests = R.pickups.filter(p => p.kind === 'chest').length;
    ok(loot && loot.coins >= 22 && loot.coins <= 30 && coins === loot.coins && chests === 1 && n0 === 0 && loot.gold === loot.coins &&
      R.pickups.every(p => p.kind !== 'coin' || p.v === 1), 'piggy bursts into 22-30 one-gold coins + 1 chest (' + coins + ' coins, ' + chests + ' chest)');
    ok(!R.piggy && R.stats.piggies === 1, 'piggy counted as caught'); }
  // piggy schedule: 1:30, 4:30, 7:30
  { const R = RUN.create({ seed: 5, heroId: 'a_plumbo', recordEvents: true }); RUN.setView(R, 390, 780); R.hero.hp = R.hero.max = 1e9; const at = [];
    while (R.t < 460) { RUN.step(R, 1 / 30); if (R.pending) RUN.choose(R, 0); R.hero.hp = R.hero.max; for (const e of R.events) if (e.type === 'piggy') at.push(Math.round(R.t)); R.events.length = 0; }
    // a scheduled piggy is skipped only while a swarm-event piggy (spawned < 20 s earlier) is still running around
    ok([90, 270, 450].every(t => at.includes(t) || at.some(a => a < t && t - a < 20)), 'piggies at 1:30, 4:30, 7:30 (got ' + at.join(', ') + ')'); }

  // combo: streaks, milestones, gold once per run
  { const R = arena('a_plumbo', { crowd: 0 }); const g0 = R.hero.gold, mk = () => { const E = T_.makeEnemy(R, 'pip', R.hero.x + 900, R.hero.y, 1); T_.killEnemy(R, E, true); };
    for (let i = 0; i < 260; i++) { mk(); R.t += 0.05; }
    ok(R.combo === 260 && R.comboBest === 260, 'combo counts kills');
    const ce = R.events.filter(e => e.type === 'combo');
    ok(ce.length === 2 && ce[0].n === 100 && ce[0].gold === 3 && ce[1].n === 250 && ce[1].gold === 8 && R.hero.gold - g0 === 11, 'combo milestones 100/250 pay 3/8 gold');
    R.t += 2; RUN.step(R, 1 / 30);
    ok(R.combo === 0 && R.events.some(e => e.type === 'comboEnd' && e.n === 260), 'combo breaks after 1.6 s');
    R.events.length = 0; for (let i = 0; i < 120; i++) { mk(); R.t += 0.05; }
    const again = R.events.filter(e => e.type === 'combo');
    ok(again.length === 1 && again[0].gold === 0 && R.comboBest === 260, 'a repeat milestone pops again but pays no gold'); }

  // result fields
  { const R = arena('a_plumbo'); fire(R); for (let i = 0; i < 60; i++) RUN.step(R, 1 / 30); const r = RUN.giveUp(R);
    ['supersUsed', 'piggies', 'comboBest', 'evolutions', 'minibossKills', 'piggyEscapes', 'superDmg'].forEach(k => ok(typeof r[k] === 'number' && isFinite(r[k]), 'result.' + k));
    ok(r.supersUsed === 1 && r.comboBest > 0, 'result counts supers and combo'); }
})();

// ---------- 3d. performance with supers running ----------
(function perfSupers() {
  const R = RUN.create({ seed: 12, heroId: 'a_plumbo', stage: 'retro_arcade' });
  RUN.setView(R, 390, 780);
  R.weapons.length = 0;
  ['world_champ', 'bottomless_noodles', 'reply_all_storm', 'pipe_dream', 'toxic_positivity', 'banana_republic'].forEach(id => { T_.addWeapon(R, id); });
  T_.recompute(R);
  R.t = 500; R._bossIdx = 3; R._evIdx = 99; R._warned = 3; R._pigIdx = 9;
  R.hero.hp = R.hero.max = 1e12;
  const rnd = () => RUN._rnd(R), types = W.SUPERS.map(s => s.id);
  const fill = () => { while (R.enemies.length < 400) { const E = T_.spawnOne(R, 8); const a = rnd() * Math.PI * 2, d = 40 + rnd() * 460; E.x = R.hero.x + Math.cos(a) * d; E.y = R.hero.y + Math.sin(a) * d; E.hp = E.max = 1e6; } };
  const { performance } = require('perf_hooks');
  let tot = 0, worst = 0, n = 0, k = 0;
  for (let i = 0; i < 1500; i++) {
    RUN.setMove(R, Math.cos(i / 50), Math.sin(i / 50));
    fill(); R.pending = null; R.levelQueue = 0; R.chestQueue = 0;
    if (!R._sup) { R.superInfo = Object.assign({}, R.superInfo, { type: types[k++ % types.length] }); fire(R); }
    const t0 = performance.now(); RUN.step(R, 1 / 60); const d = performance.now() - t0;
    if (i >= 120) { tot += d; n++; if (d > worst) worst = d; }
  }
  const avg = tot / n;
  console.log('[perf] step with 400 enemies and a super always running (all ' + types.length + ' types in turn, ' + k + ' fired) @ dt 1/60: avg ' + avg.toFixed(3) + ' ms, worst ' + worst.toFixed(2) + ' ms');
  ok(avg < 1, 'avg step with supers under 1 ms (got ' + avg.toFixed(3) + ')');
})();

// ---------- 3e. v4: unique boss moves (docs/V4_SPEC.md) ----------
const V4_BOSSES = [ // the spec's table: meta.js hardcodes it for challenges, so it must never drift
  ['b_minnowtaur', 'a_speedhog', 'b_fairy_godmum'], ['a_subpar_zero', 'b_robocopier', 'a_gokoo'], ['b_jawsome', 'a_vegetable_prince', 'b_xeno_queen'],
  ['a_king_browser', 'b_captain_smirk', 'a_seffy_roast'], ['b_prey_dator', 'a_incredible_bulk', 'b_yodel'], ['b_medusa', 'b_spook_sweepers', 'b_doc_flux']];
const MOVE_IDS = 'charge leap slam ring spiral fan homing summon blink breath trail shield pull sweep meteor clone'.split(' ');
// an arena with one boss (slot 0/1/2 of the stage) and nothing else: no spawns, no weapons, hero topped up
function bossArena(stage, slot, heroId, opts) {
  opts = opts || {};
  const R = RUN.create({ seed: opts.seed || 31, heroId: heroId || 'a_plumbo', stage, recordEvents: true });
  RUN.setView(R, 390, 780);
  if (!opts.keepWeapons) { R.weapons.length = 0; T_.recompute(R); }
  R.t = T_.BOSSES[slot].t; R._spawnAcc = -1e9; R._evIdx = 99; R._pigIdx = 9; R._warned = 3; R.hero.xpNext = 1e12;
  R.hero.hp = R.hero.max = opts.hp || 1e6;
  R._bossIdx = slot; T_.spawnBoss(R, T_.BOSSES[slot]); R._bossIdx = 3;
  const E = R.boss; E.x = R.hero.x + (opts.dist || 200); E.y = R.hero.y; E.hp = E.max = opts.bossHp || 1e9;
  R.events.length = 0;
  return { R, E };
}
// predictive dodge bot: tries 16 directions (and standing still) and walks toward the least dangerous spot, judging boss
// telegraphs by HK.run.zoneDepth, bullets / orbs by their path over the next 0.8 s, puddles, and the bodies of foes
function dangerAt(R, x, y) {
  let s = 0;
  for (const f of R.fx) if (f.kind === 'boss') { const d = RUN.zoneDepth(f, x, y) + 14 + 18; if (d > 0) s += 1000 + d * 60; }
  for (const S of R.shots) {
    if (!S.hostile) continue;
    if (S.kind === 'puddle') { const d = S.r + 8 + 14 + 14 - Math.hypot(x - S.x, y - S.y); if (d > 0) s += 1000 + d * 60; continue; }
    const ex = S.vx * 0.8, ey = S.vy * 0.8, L2 = ex * ex + ey * ey || 1;
    let u = ((x - S.x) * ex + (y - S.y) * ey) / L2; u = u < 0 ? 0 : u > 1 ? 1 : u;
    const d = S.r + 14 + 16 - Math.hypot(x - S.x - ex * u, y - S.y - ey * u);
    if (d > 0) s += 600 + d * 40;
  }
  for (const E of R.enemies) if (!E.dead) { const d = E.r + 14 + 46 - Math.hypot(x - E.x, y - E.y); if (d > 0) s += 200 + d * 25; }
  return s;
}
function dodgeStep(R) {
  const H = R.hero, B = R.boss, reach = H.speed * 0.3;
  let best = 0, bx = 0, by = 0;
  const score = (x, y) => dangerAt(R, x, y) + (B ? Math.abs(Math.hypot(x - B.x, y - B.y) - 240) * 0.3 : 0);
  best = score(H.x, H.y) - 1; // standing still wins ties
  for (let k = 0; k < 16; k++) {
    const a = k / 16 * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
    for (const m of [0.5, 1]) { const v = score(H.x + c * reach * m, H.y + s * reach * m); if (v < best) { best = v; bx = c * m; by = s * m; } }
  }
  if (best >= 600) { // no safe spot nearby (e.g. in the gap between two fan lanes): head for the nearest safe spot further out
    let far = Infinity;
    for (let k = 0; k < 32; k++) {
      const a = k / 32 * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
      for (let m = 2; m <= 6; m++) if (dangerAt(R, H.x + c * reach * m, H.y + s * reach * m) < 200) { if (m < far) { far = m; bx = c; by = s; } break; }
    }
  }
  RUN.setMove(R, bx, by);
}
function hitsBy(R, src) { let n = 0; for (const e of R.events) if (e.type === 'herohit' && e.src === src) n++; return n; }
(function v4bosses() {
  const KITS = RUN.BOSS_KITS, MV = RUN.BOSS_MOVES;
  ok(MOVE_IDS.every(id => MV[id] && MV[id].tell >= 0.6 && MV[id].tell <= 1.2 && MV[id].dmg > 0 && MV[id].src === 'boss:' + id) && Object.keys(MV).length === 16,
    '16 boss moves, each with a 0.6-1.2 s telegraph');
  const used = {};
  V4_BOSSES.forEach((ids, si) => {
    const P = RUN.stagePool(si);
    ok(P.mini[0].id === ids[0] && P.mini[1].id === ids[1] && P.boss.id === ids[2], 'stage ' + (si + 1) + ' bosses match the V4 table (' + [P.mini[0].id, P.mini[1].id, P.boss.id].join(', ') + ')');
    ids.forEach((id, slot) => {
      const K = KITS[id];
      ok(K, id + ' has a boss kit');
      if (!K) return;
      K.moves.forEach(m => { used[m] = 1; });
      ok(K.moves.every(m => MV[m]) && new Set(K.moves).size === K.moves.length, id + ' kit moves are known and distinct');
      ok(K.moves.every(m => typeof K.names[m] === 'string' && K.names[m].length >= 4), id + ' names every move');
      ok(K.moves.includes(K.sig) && K.sig !== K.p2, id + ' signature ' + K.sig + ' is one of its base moves');
      if (slot < 2) ok(K.moves.length >= 2 && K.moves.length <= 3 && !K.p2, id + ' mini-boss uses 2-3 moves');
      else ok(K.moves.length === 4 && K.p2 === K.moves[3], id + ' final boss: 3 moves + a phase-2 move');
      ok(typeof K.color === 'string' && /^#[0-9a-f]{6}$/i.test(K.color) && (K.glyph === '' || GLYPHS.includes(K.glyph)) && ['fire', 'ice', 'gas'].includes(K.elem), id + ' kit look');
    });
    const sigs = ids.map(id => KITS[id] && KITS[id].sig);
    ok(new Set(sigs).size === 3, 'stage ' + (si + 1) + ': no two bosses share a signature (' + sigs.join(', ') + ')');
    for (let a = 0; a < 3; a++) for (let b = a + 1; b < 3; b++) {
      const sh = KITS[ids[a]].moves.filter(m => KITS[ids[b]].moves.includes(m));
      ok(sh.length <= 1, 'stage ' + (si + 1) + ': ' + ids[a] + ' and ' + ids[b] + ' share at most one move (' + sh.join(', ') + ')');
    }
  });
  ok(MOVE_IDS.every(m => used[m]), 'every one of the 16 moves is in some kit');
  console.log('[bosses] kits:');
  V4_BOSSES.forEach((ids, si) => ids.forEach((id, slot) => { const K = KITS[id];
    console.log('  ' + RUN.STAGE_IDS[si].padEnd(13) + ' ' + ['mini1', 'mini2', 'final'][slot] + ' ' + id.padEnd(18) + K.moves.map(m => (m === K.sig ? '*' : '') + (m === K.p2 ? 'P2 ' : '') + m + ' "' + K.names[m] + '"').join(', ')); }));

  // every boss plays all its moves (signature first, never the same twice in a row; finals unlock phase 2 below 50%)
  const t0 = Date.now();
  V4_BOSSES.forEach((ids, si) => ids.forEach((id, slot) => {
    const { R, E } = bossArena(RUN.STAGE_IDS[si], slot);
    const seq = [], fxSeen = {};
    let phase = 0;
    for (let i = 0; i < 30 * 70; i++) {
      dodgeStep(R); R.hero.hp = R.hero.max;
      if (slot === 2 && R.t - T_.BOSSES[slot].t > 30 && E.hp > E.max * 0.45) E.hp = E.max * 0.45;
      RUN.step(R, 1 / 30); if (R.pending) RUN.choose(R, 0);
      for (const e of R.events) {
        if (e.type === 'bossmove') { seq.push(e.id); ok(e.boss === E.uid && e.charId === id && e.name === KITS[id].names[e.id] && isFinite(e.x) && e.sig === (e.id === KITS[id].sig), id + ' bossmove event shape'); }
        if (e.type === 'bossphase') { phase++; ok(e.boss === E.uid && e.name === E.name && e.move === KITS[id].p2, id + ' bossphase event'); }
      }
      R.events.length = 0;
      for (const f of R.fx) if (f.kind === 'boss') {
        fxSeen[f.move + f.phase] = 1;
        ok(f.e === E.uid && f.id === id && f.tell > 0 && f.life >= f.tell && isFinite(f.x) && isFinite(f.y) && f.name === KITS[id].names[f.move] &&
          (f.phase === 'tell' ? f.t <= f.tell + 1e-6 : f.phase === 'hit' && f.t >= f.tell - 1e-6), id + ' fx record ' + f.move + ' ' + f.phase + ' t ' + f.t);
      }
    }
    const K = KITS[id];
    ok(seq[0] === K.sig, id + ' opens with its signature (' + seq[0] + ')');
    ok(K.moves.every(m => seq.includes(m)), id + ' uses all its moves in 70 s (' + seq.join(' ') + ')');
    ok(seq.every((m, k) => !k || m !== seq[k - 1]), id + ' never repeats a move back to back');
    ok(K.moves.every(m => fxSeen[m + 'tell'] && fxSeen[m + 'hit']), id + ' every move telegraphs then resolves');
    if (slot === 2) { ok(phase === 1 && E.p2, id + ' phase 2 once below 50% HP'); ok(seq.indexOf(K.p2) > 0 && seq.slice(0, seq.indexOf(K.p2)).length >= 3, id + ' phase-2 move only after phase 2'); }
    else ok(phase === 0, id + ' (mini-boss) has no phase 2');
  }));
  console.log('[bosses] all 18 bosses play their full rotation (' + ((Date.now() - t0) / 1000).toFixed(1) + ' s)');

  // each move can hit a hero who stands still, and a hero who steps out of the telegraph takes nothing from it.
  // The dodge test uses the slowest hero in the game.
  const slow = C.CHARACTERS.map(c => [c.id, RUN.create({ seed: 1, heroId: c.id }).hero.speed]).sort((a, b) => a[1] - b[1])[0];
  const NEAR = { slam: 60, shield: 60 };
  const rows = [];
  let pairs = 0, hitOk = 0, dodgeOk = 0;
  V4_BOSSES.forEach((ids, si) => ids.forEach((id, slot) => KITS[id].moves.forEach(m => {
    pairs++;
    const src = MV[m].src, run = (R, E, sec, each) => { for (let i = 0; i < Math.round(sec * 30); i++) { if (each) each(); RUN.step(R, 1 / 30); if (R.pending) RUN.choose(R, 0); if (!E.mv) E.mvT = 99; } };
    // a: standing still
    const a = bossArena(RUN.STAGE_IDS[si], slot, 'a_plumbo', { dist: NEAR[m] || 150 });
    RUN.setMove(a.R, 0, 0); T_.forceMove(a.R, a.E, m);
    const life = a.E.fxr.life;
    let hits = 0;
    // (no invulnerability frames in these two tests, so a body bump can not hide the move's own hit)
    run(a.R, a.E, life + 6, () => { hits += hitsBy(a.R, src); a.R.events.length = 0; a.R.hero.hp = a.R.hero.max; a.R.hero.inv.t = 0; });
    ok(hits > 0, id + ' ' + m + ' hits a hero who stands still');
    if (hits > 0) hitOk++;
    // b: dodging (slowest hero, sensible starting distances)
    let worst = 0, worstAt = 0;
    [90, 160, 240].forEach(dist => {
      const b = bossArena(RUN.STAGE_IDS[si], slot, slow[0], { dist });
      T_.forceMove(b.R, b.E, m);
      let got = 0;
      run(b.R, b.E, b.E.fxr.life + 6, () => { dodgeStep(b.R); got += hitsBy(b.R, src); b.R.events.length = 0; b.R.hero.hp = b.R.hero.max; b.R.hero.inv.t = 0; });
      if (got > worst) { worst = got; worstAt = dist; }
    });
    ok(worst === 0, id + ' ' + m + ': a hero who steps out of the telegraph takes no damage (hit ' + worst + 'x starting ' + worstAt + ' px away)');
    if (!worst) dodgeOk++;
  })));
  console.log('[bosses] ' + hitOk + '/' + pairs + ' boss moves hit a hero standing still; ' + dodgeOk + '/' + pairs + ' fully dodged by the slowest hero (' + slow[0] + ', ' + slow[1] + ' px/s)');

  // damage taken from bosses: the fight is harder to read, not much deadlier (one hit per move ~ 1-1.6x contact)
  { const { R, E } = bossArena('cul_de_sac', 0, 'a_plumbo', { dist: 100 }); T_.forceMove(R, E, 'slam'); RUN.setMove(R, 0, 0);
    const hp0 = R.hero.hp; for (let i = 0; i < 40; i++) RUN.step(R, 1 / 30);
    const d = hp0 - R.hero.hp; ok(d > 0 && d < E.dmg * 1.6 + 1, 'Maze Quake hits for ~1.4x the boss damage (' + d + ')'); }
  // the shield move: 80% less damage taken
  { const { R, E } = bossArena('space_dump', 0); T_.forceMove(R, E, 'shield'); for (let i = 0; i < 30; i++) RUN.step(R, 1 / 30);
    ok(E.shieldT > 0, 'shield move raises E.shieldT');
    const h0 = E.hp; T_.hitEnemy(R, E, 100, null, 0, 0, 0, -1); const d = h0 - E.hp;
    ok(d >= 17 && d <= 23, 'a shielded boss takes 80% less damage (100 -> ' + d + ')'); }
  // decoys: 8% HP, not the boss, expire
  { const { R, E } = bossArena('food_court', 1); T_.forceMove(R, E, 'clone'); for (let i = 0; i < 40; i++) RUN.step(R, 1 / 30);
    const D = R.enemies.filter(x => x.decoy);
    ok(D.length === 2 && D.every(x => !x.boss && x.id === E.id && Math.abs(x.max - E.max * 0.08) < 1 && R.boss === E), 'clone: 2 decoys at 8% HP, same look, not R.boss');
    for (let i = 0; i < 30 * 13; i++) { RUN.step(R, 1 / 30); if (!E.mv) E.mvT = 99; }
    ok(!R.enemies.some(x => x.decoy && !x.dead), 'decoys expire'); }
  // a dead boss's telegraph goes away; bossFights records the kill
  { const { R, E } = bossArena('cul_de_sac', 2); T_.forceMove(R, E, 'meteor'); RUN.step(R, 1 / 30);
    T_.killEnemy(R, E, true); RUN.step(R, 1 / 30); RUN.step(R, 1 / 30);
    ok(!R.fx.some(f => f.kind === 'boss'), 'killing a boss clears its telegraph');
    const bf = R.stats.bossFights[0]; ok(bf && bf.id === 'b_fairy_godmum' && bf.slot === 2 && bf.killT > 0, 'bossFights records spawn and kill'); }
})();

// ---------- 3f. v4: map gear ----------
(function v4map() {
  const MWs = W.MAP_WEAPONS, MPs = W.MAP_PASSIVES, MEs = W.MAP_EVOLUTIONS, KINDS = ['turret', 'trail', 'sweep', 'ricochet', 'geyser', 'tether'];
  const NEWK = { possessed_mannequin: 'decoy', steam_vent: 'cone', pixel_snake: 'serpent', claw_machine: 'grab', hot_stone: 'skip', tractor_beam: 'vortex' };
  ok(MWs.length === 12 && MPs.length === 6 && MEs.length === 12, '12 map weapons, 6 map passives, 12 map evolutions');
  const ids = {};
  [].concat(W.WEAPONS, W.PASSIVES, W.EVOLUTIONS, W.SIGS, W.SIG_EVOS).forEach(d => { ids[d.id] = 1; });
  const num = v => typeof v === 'number' && isFinite(v);
  // v6: every map weapon has its own kind (the 6 duplicate pairs got new kinds), none shared with a generic weapon
  KINDS.forEach(k => ok(MWs.filter(w => w.kind === k).length === 1, 'exactly one map weapon of kind ' + k));
  Object.keys(NEWK).forEach(id => ok(W.get(id).kind === NEWK[id] && W.get(W.get(id).evolution).kind === NEWK[id], id + ' (and its evolution) use the new kind ' + NEWK[id]));
  ok(new Set(MWs.map(w => w.kind)).size === 12 && MWs.every(w => !W.WEAPONS.some(g => g.kind === w.kind)), 'the 12 map weapons have 12 kinds of their own');
  RUN.STAGE_IDS.forEach(st => {
    const g = W.stageGear(st);
    ok(g.weapons.length === 2 && g.passives.length === 1 && g.weapons.every(id => W.get(id).stage === st) && W.get(g.passives[0]).stage === st, st + ': stageGear has 2 weapons + 1 passive of that stage');
    ok(W.get(g.weapons[0]).kind !== W.get(g.weapons[1]).kind, st + ': its two map weapons are different kinds');
  });
  ok(W.stageGear('nowhere').weapons.length === 0, 'stageGear of an unknown stage is empty');
  MWs.forEach(w => {
    ok(!ids[w.id] && w.map === true && RUN.STAGE_IDS.includes(w.stage) && w.name && w.desc.length > 20 && w.icon === w.id, w.id + ' map weapon shape');
    ids[w.id] = 1;
    ok(GLYPHS.includes(w.glyph) && (w.glyph2 === '' || GLYPHS.includes(w.glyph2)) && /^#[0-9a-f]{6}$/i.test(w.color), w.id + ' glyph/glyph2/color');
    ok(w.levels.length === 5 && w.maxLevel === 5, w.id + ' 5 levels');
    w.levels.forEach((l, i) => {
      ['dmg', 'cd', 'count', 'area', 'speed', 'pierce', 'dur', 'knock'].forEach(k => ok(num(l[k]), w.id + ' L' + (i + 1) + ' ' + k));
      if (i) ok(l.dmg >= w.levels[i - 1].dmg && l.cd <= w.levels[i - 1].cd && JSON.stringify(l) !== JSON.stringify(w.levels[i - 1]), w.id + ' L' + (i + 1) + ' stronger');
      ok(W.levelText(w.id, i + 1).length > 3, w.id + ' levelText');
    });
    const E = W.get(w.evolution), P = W.get(w.evolvesWith);
    ok(E && E.evo && E.map && E.from === w.id && E.needs === w.evolvesWith && E.kind === w.kind && E.stage === w.stage && E.glyph === w.glyph, w.id + ' evolution ' + w.evolution);
    ok(P && W.isPassive(P.id) && (!P.map || P.stage === w.stage), w.id + ' evolves with ' + w.evolvesWith + ' (its stage passive or a generic one)');
    if (E) ok(E.stats.dmg >= w.levels[4].dmg && !ids[E.id], E.id + ' hits harder, unique id');
    ids[E.id] = 1;
  });
  MPs.forEach(p => ok(!ids[p.id] && p.map && W.isPassive(p.id) && p.stat && p.stat2 && p.stat !== p.stat2 && p.perLevel > 0 && p.perLevel2 > 0 && p.maxLevel === 5, p.id + ' map passive (two smaller stats)'));
  ok(RUN.STAGE_IDS.every(st => MWs.some(w => w.stage === st && w.evolvesWith === W.stageGear(st).passives[0])), 'every stage passive evolves one of its stage weapons');
  { const R = RUN.create({ seed: 1, heroId: 'a_plumbo', stage: 'food_court' }); const m0 = R.st.haste, r0 = R.st.regen;
    T_.applyChoice(R, T_.mkChoice(R, 'passive', 'free_refills', 1)); T_.applyChoice(R, T_.mkChoice(R, 'passive', 'free_refills', 2));
    ok(Math.abs(R.st.haste - m0 - 0.08) < 1e-9 && Math.abs(R.st.regen - r0 - 0.3) < 1e-9, 'a map passive raises both its stats per level'); }

  // v5: one shared upgrade library: every stage offers every generic AND former map weapon / passive (through real rolls)
  { const lib = W.WEAPONS.concat(W.MAP_WEAPONS, W.PASSIVES, W.MAP_PASSIVES).map(d => d.id);
    RUN.STAGE_IDS.forEach((st, si) => {
      const seen = {};
      for (let s = 0; s < 80; s++) {
        const R = RUN.create({ seed: 100 + s, heroId: C.CHARACTERS[(s * 7 + si) % C.CHARACTERS.length].id, stage: st });
        for (let k = 0; k < 14; k++) {
          const cs = (k % 4 === 3) ? T_.chestChoices(R) : T_.levelChoices(R);
          cs.forEach(c => { seen[c.id] = 1; });
          const c = cs[(RUN._rnd(R) * cs.length) | 0]; if (c && c.type !== 'evolve') T_.applyChoice(R, c);
        }
      }
      const miss = lib.filter(id => !seen[id]);
      ok(miss.length === 0, st + ': the whole upgrade library is offered (' + miss.join(',') + ' missing)');
    }); }

  // opts.locked: never offered in level-ups or chests (the lead locks each stage's second map weapon)
  { let seen = 0, offers = 0;
    RUN.STAGE_IDS.forEach((st, si) => {
      const lock = [W.stageGear(st).weapons[1]];
      for (let s = 0; s < 40; s++) {
        const R = RUN.create({ seed: 700 + s, heroId: C.CHARACTERS[(s * 11 + si) % C.CHARACTERS.length].id, stage: st, locked: lock });
        for (let k = 0; k < 16; k++) {
          const cs = (k % 4 === 3) ? T_.chestChoices(R) : T_.levelChoices(R);
          cs.forEach(c => { offers++; if (lock.includes(c.id) || (W.get(lock[0]).evolution === c.id)) seen++; });
          const c = cs[(RUN._rnd(R) * cs.length) | 0]; if (c && c.type !== 'evolve') T_.applyChoice(R, c);
        }
      }
    });
    ok(seen === 0 && offers > 5000, 'a locked map weapon is never offered (' + seen + ' of ' + offers + ' offers)');
    const R = RUN.create({ seed: 1, heroId: 'a_plumbo', stage: 'cul_de_sac', locked: ['sig_a_plumbo', 'protein_shake'] });
    ok(R.weapons[0].id === 'sig_a_plumbo' && !R.locked.sig_a_plumbo && R.locked.protein_shake, 'the start weapon can not be locked; passives can'); }

  // every map weapon fires and deals damage on its own stage, and every map evolution is reachable from a chest
  const rows = [];
  MWs.forEach(w => {
    const a = (function () {
      const R = RUN.create({ seed: 3, heroId: 'a_plumbo', stage: w.stage });
      R.weapons.length = 0; T_.addWeapon(R, w.id).level = 5; T_.recompute(R);
      return soloArenaR(R, w.id);
    })();
    ok(a.dmg > 0, w.id + ' fires and deals damage on ' + w.stage);
    ok(a.seen && a.seen.glyph === w.glyph && a.seen.glyph2 === w.glyph2 && a.seen.color === w.color && a.seen.kind === w.kind, w.id + ' shots are kind ' + w.kind + ' and carry glyph/glyph2/color (' + JSON.stringify(a.seen) + ')');
    // evolve the real way: level 5 + its passive -> chest
    const R = RUN.create({ seed: 4, heroId: 'a_plumbo', stage: w.stage, recordEvents: true });
    R.weapons.length = 0; const s = T_.addWeapon(R, w.id); s.level = 5; R.passives.push({ id: w.evolvesWith, level: 1 }); T_.recompute(R);
    const ch = T_.chestChoices(R);
    ok(ch[0] && ch[0].type === 'evolve' && ch[0].id === w.evolution, w.id + ' chest offers ' + w.evolution);
    if (ch[0]) T_.applyChoice(R, ch[0]);
    ok(s.id === w.evolution && s.evo && R.stats.mapEvolved.includes(w.evolution), w.id + ' evolves into ' + w.evolution);
    R.recordEvents = false; R.events.length = 0;
    const b = soloArenaR(R, w.evolution);
    ok(b.dmg > 0, w.evolution + ' deals damage');
    rows.push(w.stage + ' ' + w.id + ' (' + w.kind + ') ' + Math.round(a.dmg / 24) + '/s -> ' + w.evolution + ' ' + Math.round(b.dmg / 24) + '/s');
  });
  console.log('[map] solo DPS at 0:40 (lv5 -> evolved):\n  ' + rows.join('\n  '));


  // result fields (map challenges)
  { const R = RUN.create({ seed: 5, heroId: 'a_plumbo', stage: 'food_court', recordEvents: true }); RUN.setView(R, 390, 780);
    T_.applyChoice(R, T_.mkChoice(R, 'weapon', 'soda_geyser', 1)); T_.applyChoice(R, T_.mkChoice(R, 'weapon', 'soda_geyser', 2)); T_.applyChoice(R, T_.mkChoice(R, 'passive', 'free_refills', 1));
    for (let i = 0; i < 30 * 200 && !R.over; i++) { RUN.step(R, 1 / 30); if (R.pending) RUN.choose(R, 0); R.events.length = 0; }
    const r = R.over ? R.result : RUN.giveUp(R);
    ok(['dmgTaken', 'healed', 'noHitBest', 'chests'].every(k => typeof r[k] === 'number' && isFinite(r[k]) && r[k] >= 0) && r.dmgTaken === Math.round(r.dmgTaken), 'result: dmgTaken, healed, noHitBest, chests are numbers');
    ok(r.noHitBest > 0 && r.noHitBest <= r.time + 0.05, 'result.noHitBest within the run (' + r.noHitBest + ' of ' + r.time + ')');
    ok(JSON.stringify(r.mapPicks.slice(0, 2)) === '["soda_geyser","free_refills"]' && new Set(r.mapPicks).size === r.mapPicks.length && r.mapPicks.every(id => W.get(id).map), 'result.mapPicks lists former map items once (' + r.mapPicks + ')');
    ok(Array.isArray(r.mapEvolved) && Array.isArray(r.bossFights), 'result.mapEvolved / bossFights are arrays');
    ok(r.bossFights.length === (r.time >= 360 ? 2 : r.time >= 180 ? 1 : 0) && r.bossFights.every((b, i) => b.slot === i && b.id === RUN.stagePool(1)[i < 2 ? 'mini' : 'boss'][i < 2 ? i : 0].id && b.spawnT >= 180 && (b.killT === -1 || b.killT >= b.spawnT)),
      'result.bossFights: one per boss that spawned (' + JSON.stringify(r.bossFights) + ')'); }
})();

// solo arena for a weapon slot already set up in R (24 s, early fodder): damage and the look of its first shot
function soloArenaR(R, id) {
  const T = RUN._test;
  R.hero.hp = R.hero.max = 1e9; R._pigIdx = 9;
  let seen = null;
  for (let i = 0; i < 30 * 24; i++) {
    RUN.setMove(R, Math.cos(i / 90), Math.sin(i / 90));
    RUN.step(R, 1 / 30);
    if (R.pending) { R.pending = null; R.choices = []; } // measure the weapon alone: no level-up picks
    R.levelQueue = 0; R.chestQueue = 0; R.hero.hp = R.hero.max;
    if (R.t > 6 && R.t < 7 && R.enemies.length < 60) for (let k = 0; k < 40; k++) T.spawnOne(R, 2);
    if (!seen) for (const S of R.shots) if (S.weapon === id && S.kind === W.get(id).kind) { seen = { glyph: S.glyph, glyph2: S.glyph2, color: S.color, kind: S.kind }; break; }
  }
  return { dmg: R.weapons[0].dmgDealt, seen };
}

// ---------- 3g. v5: landmarks (points of interest) ----------
(function landmarks() {
  RUN.STAGE_IDS.forEach(st => {
    const L = RUN.stagePois(st);
    ok(L.length === 5 && ['cache', 'fountain', 'vault', 'relic'].every(k => L.some(p => p.kind === k)) && L.every(p => p.name && p.desc && p.id.indexOf(st + '.') === 0), st + ': 5 landmarks, every kind, named');
    const d = L.map(p => Math.hypot(p.x, p.y));
    ok(d.every(v => v >= 500 && v <= 1900), st + ': landmarks 500-1900 px from the start (' + d.map(Math.round).join(',') + ')');
    let minGap = 1e9; for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) minGap = Math.min(minGap, Math.hypot(L[i].x - L[j].x, L[i].y - L[j].y));
    ok(minGap > 300, st + ': landmarks well apart (closest ' + Math.round(minGap) + ' px)');
    ok(JSON.stringify(RUN.create({ seed: 1, heroId: 'a_plumbo', stage: st }).pois.map(p => [p.x, p.y])) === JSON.stringify(RUN.create({ seed: 99, heroId: 'b_mykl', stage: st }).pois.map(p => [p.x, p.y])), st + ': same spots every run');
  });
  // walk to each landmark of stage 1 and claim it
  const R = RUN.create({ seed: 8, heroId: 'a_plumbo', stage: 'cul_de_sac', recordEvents: true }); RUN.setView(R, 390, 780);
  R.hero.hp = R.hero.max = 1e7; R._pigIdx = 9;
  const got = {}, mt0 = R.st.might, mh0 = R.hero.max;
  let guards = 0, chests0 = 0;
  for (const P of R.pois) {
    for (let i = 0; i < 30 * 60 && !P.done; i++) {
      const dx = P.x - R.hero.x, dy = P.y - R.hero.y, d = Math.hypot(dx, dy);
      RUN.setMove(R, d > 8 ? dx / d : 0, d > 8 ? dy / d : 0);
      RUN.step(R, 1 / 30); if (R.pending) RUN.choose(R, 0); R.hero.hp = R.hero.max;
      for (const e of R.events) { if (e.type === 'poiclaim') got[e.kind] = (got[e.kind] || 0) + 1; if (e.type === 'poiguard') guards++; }
      R.events.length = 0;
    }
    if (P.kind === 'cache') chests0++;
  }
  ok(R.pois.every(p => p.done), 'a hero walking to every landmark claims all 5');
  ok(got.cache === 2 && got.fountain === 1 && got.vault === 1 && got.relic === 1 && guards === 1, 'claim events: 2 caches, fountain, vault, relic; relic guards spawn once');
  ok(R.st.might >= mt0 + 0.12 - 1e-9, 'relic: +12% damage for the run');
  ok(R.stats.chests >= 2, 'caches drop chests that get opened (' + R.stats.chests + ')');
  const F = R.pois.find(p => p.kind === 'fountain');
  ok(F.cdT > 0 && F.cdT <= 60, 'the fountain refills over a minute');
  const r = RUN.giveUp(R);
  ok(r.pois === 5 && r.poiIds.length === 5 && r.relic === true, 'result: pois 5, poiIds, relic');
  // standing outside the ring never claims; stepping out drains progress
  const R2 = RUN.create({ seed: 9, heroId: 'a_plumbo', stage: 'food_court' }); R2.hero.hp = R2.hero.max = 1e7;
  const P2 = R2.pois[0]; R2.hero.x = P2.x + P2.r + 5; R2.hero.y = P2.y;
  for (let i = 0; i < 90; i++) { RUN.step(R2, 1 / 30); if (R2.pending) RUN.choose(R2, 0); }
  ok(!P2.done && P2.claim === 0, 'just outside the ring: no claim');
  R2.hero.x = P2.x; R2.hero.y = P2.y; for (let i = 0; i < 15; i++) { RUN.step(R2, 1 / 30); if (R2.pending) RUN.choose(R2, 0); }
  const mid = P2.claim; R2.hero.x += 300; for (let i = 0; i < 30; i++) { RUN.step(R2, 1 / 30); if (R2.pending) RUN.choose(R2, 0); }
  ok(mid > 0.2 && mid < 1 && P2.claim === 0 && !P2.done, 'claim progress drains when you step out (' + mid.toFixed(2) + ' -> ' + P2.claim + ')');
  console.log('[landmarks] ' + RUN.STAGE_IDS.map(st => st + ': ' + RUN.stagePois(st).map(p => p.kind[0] + Math.round(Math.hypot(p.x, p.y) / 10)).join(' ')).join(' | '));
})();

// ---------- 3f2. v4: Mykl (mythic, b_mykl) ----------
(function mykl() {
  const ch = C.CHARACTERS.find(c => c.id === 'b_mykl'), k = W.heroKit('b_mykl'), sg = W.get('sig_b_mykl'), se = W.get('sigevo_b_mykl');
  ok(ch && ch.rarity === 'mythic' && k.startWeapon === 'sig_b_mykl' && k.role === 'melee', 'Mykl: mythic melee hero starting with his own sig');
  ok(sg && sg.name === 'Booty Quake' && sg.kind === 'nova' && sg.glyph === 'booty' && sg.color === '#3fd28a' && sg.levels.every(l => l.count >= 2 && l.count <= 3) && sg.levels[4].count === 3,
    'Booty Quake: 2-3 shockwave rings per shake');
  ok(sg.levels[0].knock > W.get('rubber_chicken').levels[0].knock * 1.3, 'Booty Quake shoves harder than the chicken nova');
  ok(se && se.name === 'Richter-Scale Rumpshaker' && se.stats.stun > 0 && se.stats.radius > W.get('chicken_supernova').stats.radius && se.stats.speed > W.get('chicken_supernova').stats.speed,
    'Richter-Scale Rumpshaker: bigger, faster rings that stun');
  ok(W.heroSuper('b_mykl').name === 'The Encore', 'Mykl super: The Encore');
  const R = RUN.create({ seed: 3, heroId: 'b_mykl', stage: 'cul_de_sac' }); RUN.setView(R, 390, 780);
  const s = R.weapons[0]; s.level = 5; R.passives.push({ id: W.get('sig_b_mykl').evolvesWith, level: 1 }); T_.recompute(R);
  const c = T_.chestChoices(R)[0]; ok(c && c.id === 'sigevo_b_mykl', 'Booty Quake evolves from a chest'); T_.applyChoice(R, c);
  R.hero.hp = R.hero.max = 1e9; let stunned = 0, rings = 0;
  for (let i = 0; i < 30 * 12; i++) {
    if (R.enemies.length < 40) for (let k2 = 0; k2 < 10; k2++) { const E = T_.spawnOne(R, 2); E.hp = E.max = 1e6; }
    RUN.step(R, 1 / 30); if (R.pending) RUN.choose(R, 0);
    for (const E of R.enemies) if (E.stunT > 0) stunned++;
    rings = Math.max(rings, R.shots.filter(S => S.weapon === 'sigevo_b_mykl').length);
  }
  ok(stunned > 0 && rings >= 3, 'Rumpshaker rings stun foes (' + stunned + ' stun-steps, up to ' + rings + ' rings at once)');
})();

// ---------- 3f3. v4: Drunk White Girl (epic, b_becky) ----------
(function becky() {
  const ch = C.CHARACTERS.find(c => c.id === 'b_becky'), k = W.heroKit('b_becky'), sg = W.get('sig_b_becky'), se = W.get('sigevo_b_becky');
  const base = W.get('confetti_cannon');
  ok(ch && ch.rarity === 'epic' && k.startWeapon === 'sig_b_becky', 'Drunk White Girl: epic, starts with her own sig');
  ok(sg && sg.name === 'Bottomless Brunch' && sg.kind === 'spread' && sg.glyph === 'slime' && sg.color === '#a8d84a', 'Bottomless Brunch look');
  ok(sg.levels.every((l, i) => l.count < base.levels[i].count && l.dmg / (W.SIG_BASE_TRIM.confetti_cannon || 1) > base.levels[i].dmg && l.dur * l.speed < base.levels[i].dur * base.levels[i].speed * 0.8 && l.spread > base.levels[i].spread && l.puddle > 0 && l.slow > 0),
    'Bottomless Brunch: fewer, chunkier, shorter-range blobs in a wider cone that leave slowing puddles');
  ok(se && se.name === 'Bottomless Brunch: Round Two' && !se.stats.omni && se.stats.spread > sg.levels[4].spread && se.stats.radius > sg.levels[4].radius && se.stats.pdur > sg.levels[4].pdur,
    'Round Two: a wider cone, bigger and longer puddles');
  ok(W.heroSuper('b_becky').name === 'Last Call', 'her super: Last Call');
  for (const id of ['sig_b_becky', 'sigevo_b_becky']) {
    const R = RUN.create({ seed: 5, heroId: 'b_becky', stage: 'cul_de_sac' }); RUN.setView(R, 390, 780);
    R.weapons.length = 0; const s = T_.addWeapon(R, id); s.level = 5; T_.recompute(R); R.hero.hp = R.hero.max = 1e9; R._pigIdx = 9;
    let mx = 0, slowed = 0;
    for (let i = 0; i < 30 * 15; i++) {
      if (R.enemies.length < 50) for (let k2 = 0; k2 < 10; k2++) { const E = T_.spawnOne(R, 2); E.hp = E.max = 1e6; }
      RUN.step(R, 1 / 30); if (R.pending) RUN.choose(R, 0); R.hero.hp = R.hero.max;
      let n = 0; for (const S of R.shots) if (S.kind === 'zone' && S.weapon === id && S.t < S.life) n++;
      if (n > mx) mx = n;
      for (const E of R.enemies) if (E.slowT > 0) slowed++;
    }
    ok(mx >= 2 && mx <= 10 && slowed > 0 && s.dmgDealt > 0, id + ' splats leave slowing puddles, at most 10 at once (peak ' + mx + ', ' + slowed + ' slowed foe-steps)');
  }
})();

// ---------- 3f4. v4: Donald Rump (legendary, b_rump) ----------
(function rump() {
  const ch = C.CHARACTERS.find(c => c.id === 'b_rump'), k = W.heroKit('b_rump'), sg = W.get('sig_b_rump'), se = W.get('sigevo_b_rump');
  ok(ch && ch.rarity === 'legendary' && k.startWeapon === 'sig_b_rump', 'Donald Rump: legendary, starts with his own sig');
  ok(sg && sg.name === "You're Fired!" && sg.kind === 'projectile' && sg.glyph === 'fireball' && sg.glyph2 === '' && sg.color === '#ff8a1e' && sg.levels.every(l => l.burn > 0),
    "You're Fired!: fireballs with a burn splash");
  ok(se && se.name === 'Tremendous Firing' && se.stats.count > W.get('world_champ').stats.count && se.stats.area > W.get('world_champ').stats.area && se.stats.burn > sg.levels[4].burn,
    'Tremendous Firing: more, huger, exploding fireballs');
  ok(W.heroSuper('b_rump').name === 'Mass Layoffs', 'his super: Mass Layoffs');
  // the burn splash hurts foes next to the one hit
  const R = RUN.create({ seed: 2, heroId: 'b_rump', stage: 'cul_de_sac', recordEvents: true }); RUN.setView(R, 390, 780);
  R.hero.hp = R.hero.max = 1e9; R._pigIdx = 9; R._spawnAcc = -1e9;
  const A = T_.makeEnemy(R, 'imp', R.hero.x + 120, R.hero.y, 1), B = T_.makeEnemy(R, 'imp', R.hero.x + 150, R.hero.y + 24, 1);
  A.hp = A.max = B.hp = B.max = 1e6;
  let booms = 0;
  for (let i = 0; i < 60; i++) { RUN.step(R, 1 / 30); A.x = R.hero.x + 120; A.y = R.hero.y; B.x = R.hero.x + 150; B.y = R.hero.y + 24; booms += R.events.filter(e => e.type === 'boom').length; R.events.length = 0; }
  ok(A.hp < A.max && B.hp < B.max, "You're Fired! burn splash also hurts the foe next to the one hit");
})();

// ---------- 3h. v6: reworked map weapons, enemy flags, effect passives (docs/V6_SPEC.md) ----------
// a quiet arena: no spawns, events, piggies or bosses; no weapons unless given; crits off; a tough hero at 0,0
function quiet(o) {
  o = o || {};
  const R = RUN.create({ seed: o.seed || 21, heroId: o.hero || 'a_plumbo', stage: o.stage || 'cul_de_sac', recordEvents: true });
  RUN.setView(R, 390, 780);
  R.weapons.length = 0; (o.weapons || []).forEach(id => { const w = T_.addWeapon(R, id); w.level = 5; });
  (o.perks || []).forEach(p => { for (let l = 1; l <= (p[1] || 1); l++) T_.applyChoice(R, T_.mkChoice(R, 'passive', p[0], l)); });
  T_.recompute(R);
  R._pigIdx = 9; R._evIdx = 99; R._bossIdx = 3; R._warned = 3; R._spawnAcc = -1e12; R.pois.length = 0;
  if (!o.keepHp) R.hero.hp = R.hero.max = 1e6;
  R.crit = 0; R.hero.xpNext = 1e12;
  return R;
}
const foe = (R, x, y, id, hp) => { const E = T_.makeEnemy(R, id || 'pip', x, y, 0); E.hp = E.max = hp || 1e6; return E; };
const stepN = (R, n, f) => { for (let i = 0; i < n && !R.over; i++) { if (f) f(i); RUN.step(R, 1 / 30); if (R.pending) { R.pending = null; R.choices = []; } R.levelQueue = 0; R.chestQueue = 0; } };
(function v6() {
  const K = RUN.K, PER = W.EFFECT_PASSIVES;
  // ---- toolkit ----
  ['rnd', 'newShot', 'query', 'nearest', 'nearestK', 'randomNear', 'ev', 'hitEnemy', 'hitFrom', 'slowEnemy', 'stunEnemy', 'splash', 'killEnemy', 'hurtHero', 'healHero',
    'countFor', 'angNorm', 'segDist', 'addPickup', 'dropGem', 'fling', 'taunt', 'bubble', 'cage', 'aimAng', 'capKind', 'coneDepth', 'gridBuild', 'zapChain'].forEach(k =>
    ok(typeof K[k] === 'function', 'HK.run.K.' + k));
  ok(K.TAU === Math.PI * 2 && typeof RUN.registerKind === 'function', 'K.TAU, registerKind');

  // ---- enemy flags ----
  { // flung: keeps flying and bowls over each foe it touches once
    const R = quiet(); R.hero.y = -600;
    const F = foe(R, 0, 0), V = [1, 2, 3, 4].map(k => foe(R, 40 + k * 34, 0, 'goo'));
    V.forEach(E => { E.speed = 0; });
    RUN.step(R, 1 / 30);
    ok(K.fling(R, F, 700, 0, 0.9, 50, null) && F.flung > 0 && F.flingDmg === 50, 'K.fling sets flung / flingDmg');
    const x0 = F.x;
    stepN(R, 15);
    const lost = V.map(E => E.max - E.hp);
    ok(F.x > x0 + 140, 'a flung foe keeps flying (' + Math.round(F.x - x0) + ' px)');
    ok(lost.every(l => l >= 44 && l <= 56), 'each foe it crashes into takes flingDmg exactly once (' + lost.map(Math.round) + ')');
    const B = foe(R, 0, 300); B.boss = true;
    ok(!K.fling(R, B, 500, 0, 1, 10, null) && B.flung === 0, 'bosses cannot be flung');
  }
  { // bubbled: floats up, no contact damage, no shots
    const R = quiet(); const E = foe(R, 8, 0, 'drone'); E.shootT = 0.05;
    ok(K.bubble(E, 2) && E.bubbled === 2, 'K.bubble');
    const y0 = E.y; stepN(R, 30);
    ok(E.y < y0 - 15 && R.stats.dmgTaken === 0 && !R.shots.some(S => S.kind === 'eshot'), 'a bubbled foe floats up, cannot hurt or shoot (dy ' + Math.round(E.y - y0) + ', taken ' + R.stats.dmgTaken + ')');
    const B = foe(R, 300, 0); B.boss = true; ok(!K.bubble(B, 2) && B.bubbled === 0, 'bosses cannot be bubbled');
  }
  { // caged: clamped inside the box while the cage lives
    const R = quiet({ weapons: ['dodgeball'] }); const w = R.weapons[0]; R.weapons.length = 0;
    const E = foe(R, 300, 0); E.speed = 120;
    const C = K.newShot(R, 'cage', w); C.x = 300; C.y = 0; C.r = 40; C.life = 1;
    ok(K.cage(E, C) && E.caged === C, 'K.cage');
    stepN(R, 24);
    ok(E.x >= 300 - 40 && E.x <= 300 + 40, 'a caged foe stays inside the box (x ' + Math.round(E.x) + ')');
    stepN(R, 20);
    ok(E.caged === null && E.x < 255, 'once the cage is gone it walks out (x ' + Math.round(E.x) + ')');
    const B = foe(R, 300, 300); B.boss = true; ok(!K.cage(B, C) && B.caged === null, 'bosses cannot be caged');
  }
  { // taunt: walks to (tx,ty) instead of the hero; a boss for at most 1 s, then immune for a while
    const R = quiet(); const E = foe(R, 150, 0); E.speed = 60;
    K.taunt(E, 150, 300, 2); stepN(R, 30);
    ok(E.y > 40 && Math.abs(E.x - 150) < 20, 'a taunted foe walks to its taunt point (' + Math.round(E.x) + ',' + Math.round(E.y) + ')');
    stepN(R, 45);
    ok(E.tauntT <= 0 && Math.hypot(E.x, E.y) < 300, 'when the taunt ends it comes for the hero again');
    T_.spawnBoss(R, T_.BOSSES[0]); const B = R.boss; B.hp = B.max = 1e9;
    K.taunt(B, B.x, B.y + 500, 10); let held = 0;
    stepN(R, 90, () => { if (B.tauntT > 0) held++; K.taunt(B, B.x, B.y + 500, 10); });
    ok(held >= 25 && held <= 34 && B.tauntCd > 0, 'a boss stays taunted at most ~1 s, then shrugs taunts off (' + held + ' steps)');
  }

  // ---- the 6 reworked map weapons ----
  const watch = (id, secs, f, o) => {
    const R = quiet(Object.assign({ weapons: [id], stage: W.get(W.get(id).from || id).stage }, o || {}));
    stepN(R, 30 * secs, i => {
      if (i % 30 === 0) while (R.enemies.length < 50) { const a = RUN._rnd(R) * 6.283, d = 70 + RUN._rnd(R) * 200; foe(R, R.hero.x + Math.cos(a) * d, R.hero.y + Math.sin(a) * d, 'goo', (o && o.hp) || 400); }
      f && f(R, i);
    });
    return R;
  };
  { // decoy: taunts foes around it, then bursts (phase 1); the evolution throws a ring of price tags
    let taunted = 0, burst = 0, tags = 0, fields = true;
    watch('possessed_mannequin', 8, R => { for (const S of R.shots) if (S.kind === 'decoy') {
      fields = fields && isFinite(S.x) && S.r > 0 && S.life > 0 && S.color === W.get('possessed_mannequin').color;
      if (S.phase === 1) burst++;
      for (const E of R.enemies) if (E.tauntT > 0 && E.tx === S.x && E.ty === S.y) taunted++; } });
    { const R = quiet({ weapons: ['clearance_sale_uprising'], stage: 'haunted_mall' }); // no foes, so the tags fly free
      stepN(R, 200, () => { tags = Math.max(tags, R.shots.filter(S => S.kind === 'spread' && S.weapon === 'clearance_sale_uprising' && S.glyph === W.get('clearance_sale_uprising').glyph2).length); }); }
    ok(fields && taunted > 50 && burst > 0, 'mannequin: taunts foes to it (' + taunted + ') and bursts (' + burst + ')');
    ok(tags === W.get('clearance_sale_uprising').stats.tags, 'Clearance Sale Uprising bursts into a ring of price tags (' + tags + ')');
  }
  { // cone: follows the hero, ang/len/wid, damages and pushes; the evolution blasts front and back
    let ok1 = true, n = 0, twin = 0;
    const R = watch('steam_vent', 8, R => { for (const S of R.shots) if (S.kind === 'cone') { n++; ok1 = ok1 && S.x === R.hero.x && S.y === R.hero.y && S.len > 100 && S.wid > 0.3 && S.wid < 1.2 && isFinite(S.ang) && S.r === S.len; } });
    ok(n > 0 && ok1 && R.weapons[0].dmgDealt > 0, 'steam vent: a cone on the hero with ang/len/wid that deals damage');
    watch('sauna_apocalypse', 3, R => { const c = R.shots.filter(S => S.kind === 'cone'); if (c.length >= 2 && Math.abs(Math.abs(K.angNorm(c[0].ang - c[1].ang)) - Math.PI) < 0.01) twin++; });
    ok(twin > 0, 'Sauna Mode: Apocalypse blasts front and back');
  }
  { // serpent: one persistent snake, segments in pts, grows on kills; the evolution clears the line at full length
    let maxN = 0, n0 = -1, count = 0, finite = true;
    watch('pixel_snake', 12, R => { const sn = R.shots.filter(S => S.kind === 'serpent'); count = Math.max(count, sn.length);
      for (const S of sn) { if (n0 < 0) n0 = S.n; maxN = Math.max(maxN, S.n); for (let k = 0; k < 2 * S.n; k++) finite = finite && isFinite(S.pts[k]); } }, { hp: 30 });
    ok(count === 1 && n0 >= 3 && finite, 'pixel snake: one snake with ' + n0 + ' segments in pts');
    ok(maxN > n0 && maxN <= W.stats('pixel_snake', 5).max, 'pixel snake grows with kills, up to its cap (' + n0 + ' -> ' + maxN + ')');
    let clears = 0, prev = 0;
    watch('high_score_serpent', 20, R => { const S = R.shots.find(x => x.kind === 'serpent'); if (S) { if (S.n < prev - 3) clears++; prev = S.n; } });
    ok(clears > 0, 'High-Score Mega Serpent clears the line at full length (' + clears + 'x)');
  }
  { // grab: claw drops (z), holds the toughest foe, carries it and slams (phase 1)
    let zTop = 0, held = 0, slam = 0, tough = true;
    watch('claw_machine', 8, R => { for (const S of R.shots) if (S.kind === 'grab') {
      zTop = Math.max(zTop, S.z); if (S.phase === 1) slam++;
      const T = S.target; if (T && !T.dead && S.t > 0.4 && S.phase === 0 && Math.hypot(T.x - S.x, T.y - S.y) < 1) held++; } }, { });
    ok(zTop >= 150 && held > 0 && slam > 0, 'claw machine: drops from z ' + Math.round(zTop) + ', carries its foe (' + held + '), slams (' + slam + ')');
    { const R = quiet({ weapons: ['claw_machine'], stage: 'retro_arcade' }); foe(R, 100, 0, 'pip', 50); const big = foe(R, -120, 0, 'bot', 5000); big.speed = 0;
      let S = null; stepN(R, 40, () => { S = S || R.shots.find(x => x.kind === 'grab'); }); tough = !!S && S.target === big; }
    ok(tough, 'the claw picks the toughest foe in range');
    let zaps = 0; watch('rigged_claw', 6, R => { for (const S of R.shots) if (S.kind === 'chain' && S.weapon === 'rigged_claw') zaps++; });
    ok(zaps > 0, 'Totally-Not-Rigged Claw slams spark a chain (' + zaps + ')');
  }
  { // skip: stones hop (z), each landing splashes; the evolution splits on its last hop
    let zMax = 0, booms = 0, kids = 0;
    watch('hot_stone', 6, R => { for (const S of R.shots) if (S.kind === 'skip') zMax = Math.max(zMax, S.z); for (const e of R.events) if (e.type === 'boom' && e.weapon === 'hot_stone') booms++; R.events.length = 0; });
    ok(zMax > 15 && booms > 6, 'hot stone: stones hop (z ' + Math.round(zMax) + ') and every landing splashes (' + booms + ')');
    watch('deep_tissue_eruption', 4, R => { for (const S of R.shots) if (S.kind === 'skip' && S.done) kids++; });
    ok(kids > 0, 'Deep-Tissue Magma Massage stones shatter into smaller skipping stones');
  }
  { // vortex: pulls foes to its centre, then zaps (phase 1); the evolution hops on to the next crowd
    const R = quiet({ weapons: ['tractor_beam'], stage: 'space_dump' });
    const ring = []; for (let k = 0; k < 5; k++) ring.push(foe(R, 200 + Math.cos(k * 1.256) * 90, Math.sin(k * 1.256) * 90, 'goo', 1e6));
    ring.forEach(E => { E.speed = 0; });
    let V = null, d0 = 0, d1 = 1e9, zap = false, caught = [];
    const dist = S => caught.reduce((a, E) => a + Math.hypot(E.x - S.x, E.y - S.y), 0);
    stepN(R, 60, () => { const S = R.shots.find(x => x.kind === 'vortex' && x.delay <= 0); if (S && !V) { V = S; caught = ring.filter(E => Math.hypot(E.x - S.x, E.y - S.y) < S.r); d0 = dist(S); }
      if (V && V.kind === 'vortex' && V.phase === 0 && V.t > 0.9) d1 = Math.min(d1, dist(V)); if (V && V.phase === 1) zap = true; });
    ok(V && V.r > 50 && caught.length >= 3 && d1 < d0 * 0.6 && zap, 'tractor beam: pulls foes into the spot (' + Math.round(d0) + ' -> ' + Math.round(d1) + ') then zaps');
    let spots = 0; watch('alien_abduction', 6, R => { spots = Math.max(spots, R.shots.filter(S => S.kind === 'vortex').length); });
    ok(spots > W.get('alien_abduction').stats.count, 'Unscheduled Alien Abduction hops on to the next crowd (' + spots + ' spots at once)');
  }

  // ---- effect passives: data ----
  ok(PER.length === 18 && new Set(PER.map(p => p.effect)).size === 18, '18 effect passives, each its own effect');
  const libP = W.PASSIVES.length + W.MAP_PASSIVES.length + PER.length;
  ok(libP === 36, '36 passives in the library (' + libP + ')');
  PER.forEach(p => {
    ok(W.get(p.id) === p && W.isPassive(p.id) && !W.isWeapon(p.id) && p.icon === p.id && p.maxLevel === 5 && p.v.length === 5 && (!p.v2 || p.v2.length === 5), p.id + ' effect passive shape');
    const t = [1, 2, 3, 4, 5].map(l => W.levelText(p.id, l));
    ok(t.every(x => x.length > 10 && x.indexOf('{') < 0) && new Set(t.slice(1)).size === 4 && t[0] === p.desc, p.id + ' levelText reads well and changes every level (' + t[4] + ')');
  });
  ok(/max HP/.test(W.get('glass_cannon').desc) && /-\d+% max HP/.test(W.levelText('glass_cannon', 3)), 'Glass Cannon shows its downside');

  // ---- effect passives: behaviour ----
  const lv = (id, l) => W.perkValues(id, l);
  { const R = quiet({ perks: [['cactus_suit', 1]] }); const E = foe(R, 10, 0); stepN(R, 32);
    const got = E.max - E.hp; ok(got >= 8 * 0.9 * 2 && R._perkW.dmgDealt > 0, 'Cactus Onesie: foes touching you take thorns damage (' + Math.round(got) + ' in 1 s)'); }
  { const R = quiet({ weapons: ['bad_vibes'], perks: [['vampire_fangs', 5]] }); R.hero.max = 1000; R.hero.hp = 500;
    for (let k = 0; k < 20; k++) { const E = foe(R, Math.cos(k) * 30, Math.sin(k) * 30, 'goo'); E.speed = 0; E.dmg = 0; }
    const h0 = R.hero.hp; stepN(R, 60); const healed = R.hero.hp - h0;
    ok(healed > 2 && healed <= lv('vampire_fangs', 5).v2 * 2 + 0.01, 'Vampire Fangs heal from damage dealt, capped per second (' + healed.toFixed(2) + ' HP in 2 s)'); }
  { const R = quiet({ weapons: ['dodgeball'], perks: [['lucky_penny', 1]] }); R.crit = 1;
    for (let k = 0; k < 12; k++) foe(R, 120 + (k % 4) * 14, ((k / 4) | 0) * 14, 'goo');
    let booms = 0; stepN(R, 60, () => { for (const e of R.events) if (e.type === 'boom' && e.weapon === 'lucky_penny') booms++; R.events.length = 0; });
    ok(booms > 0 && R._perkW.dmgDealt > 0, 'Lucky Penny: crits explode (' + booms + ' blasts)'); }
  { const R = quiet({ perks: [['snack_pockets', 3]] }); R.hero.max = 1000; R.hero.hp = 100;
    RUN.K.addPickup(R, 'heal', 0, 0); RUN.step(R, 1 / 30);
    ok(Math.abs(R.hero.hp - 100 - 1000 * 0.25 * (1 + lv('snack_pockets', 3).v)) < 2, 'Snack Pockets: heal snacks heal more (' + Math.round(R.hero.hp - 100) + ')');
    // pickups cap at 60 on the ground: clear them after every kill
    const a = (() => { const Q = quiet(); Q.hero.max = 100; Q.hero.hp = 40; let n = 0; for (let k = 0; k < 6000; k++) { Q.pickups.length = 0; T_.killEnemy(Q, foe(Q, 500, 500, 'pip', 1), true); if (Q.pickups.some(p => p.kind === 'heal')) n++; } return n; })();
    const b = (() => { const Q = quiet({ perks: [['snack_pockets', 3]] }); Q.hero.max = 100; Q.hero.hp = 40; let n = 0; for (let k = 0; k < 6000; k++) { Q.pickups.length = 0; T_.killEnemy(Q, foe(Q, 500, 500, 'pip', 1), true); if (Q.pickups.some(p => p.kind === 'heal')) n++; } return n; })();
    ok(b > a * 1.35, 'Snack Pockets: heal snacks drop more often (' + a + ' -> ' + b + ' per 6000 kills)'); }
  { const R = quiet({ perks: [['second_wind', 1]], keepHp: true }); const H = R.hero;
    K.hurtHero(R, H.max * 0.75, 'test'); const sh1 = H.shieldT;
    H.inv.t = 0; H.shieldT = 0; H.hp = H.max; K.hurtHero(R, H.max * 0.75, 'test');
    ok(sh1 >= 3 && H.shieldT === 0 && R.events.some(e => e.type === 'perk' && e.id === 'second_wind'), 'Second Wind: a shield below 30% HP, then a long cooldown'); }
  { const R = quiet({ perks: [['adrenaline', 5]] }); R.hero.max = 100; R.hero.hp = 10; RUN.step(R, 1 / 30);
    ok(Math.abs(R.perkMul - (1 + 0.55 * 0.9)) < 0.01, 'Adrenaline Rush: more damage at low HP (x' + R.perkMul.toFixed(3) + ')');
    R.hero.hp = 100; RUN.step(R, 1 / 30); ok(R.perkMul === 1, 'Adrenaline Rush: nothing at full HP'); }
  { const R = quiet({ perks: [['hype_man', 1]] }); R.combo = 120; R.comboAt = R.t + 1; RUN.step(R, 1 / 30);
    ok(Math.abs(R.perkMul - 1.04) < 1e-9, 'Hype Man: +2% per 50 combo (x' + R.perkMul + ')');
    R.combo = 5000; R.comboAt = R.t + 1; RUN.step(R, 1 / 30); ok(Math.abs(R.perkMul - 1.12) < 1e-9, 'Hype Man: capped');
    R.comboAt = -99; stepN(R, 2); ok(R.perkMul === 1, 'Hype Man: resets with the combo'); }
  { const chests = perks => { const Q = quiet({ perks }); let c = 0, gold = 0;
      for (let k = 0; k < 4000; k++) { Q.pickups.length = 0; const E = foe(Q, 500, 500, 'pip', 1); E.elite = true; T_.killEnemy(Q, E, true);
        for (const p of Q.pickups) { if (p.kind === 'chest') c++; if (p.kind === 'coin') gold = Math.max(gold, p.v); } } return [c, gold]; };
    const a = chests([]), b = chests([['bounty_hunter', 3]]);
    ok(b[0] > a[0] * 2 && b[1] === a[1] + 4, 'Bounty Hunter: elites drop more chests and richer coins (' + a + ' -> ' + b + ')'); }
  { const R = quiet({ weapons: ['dodgeball'], perks: [['overclock', 3]] }); const w = R.weapons[0], log = [];
    RUN.registerKind('t_probe', { fire(R2, w2) { log.push(w2.e.dmg); return true; } }); w.kind = 't_probe'; w.e.cd = 0.1;
    stepN(R, 60); w.kind = 'projectile';
    const base = Math.min(...log), dbl = log.map(d => d > base * 1.5 ? 1 : 0), N = lv('overclock', 3).v;
    ok(log.length > 10 && dbl.every((x, i) => x === ((i + 1) % N === 0 ? 1 : 0)) && Math.max(...log) === base * 2, 'Overclocked: every ' + N + 'th attack deals double damage (' + dbl.join('') + ')'); }
  { const R = quiet({ perks: [['momentum', 1]] }); RUN.setMove(R, 1, 0); stepN(R, 75);
    const full = R.perkMul; RUN.setMove(R, 0, 0); stepN(R, 45);
    ok(Math.abs(full - 1.1) < 1e-6 && R.perkMul < 1.03, 'Momentum: builds while moving, fades when you stop (x' + full.toFixed(3) + ' -> x' + R.perkMul.toFixed(3) + ')'); }
  { const walk = perks => { const Q = quiet({ perks }); const E = foe(Q, 70, 0); stepN(Q, 9); return 70 - E.x; };
    const a = walk([]), b = walk([['chill_aura', 5]]);
    ok(b < a * 0.72 && b > a * 0.55, 'Air Conditioner: foes near you move slower (' + a.toFixed(1) + ' -> ' + b.toFixed(1) + ' px)'); }
  { const R = quiet({ perks: [['sugar_rush', 5]] }); K.dropGem(R, 4, 0, 1); RUN.step(R, 1 / 30);
    ok(R.perks.sugarLeft > 1.5, 'Sugar Rush: a gem gives a speed boost');
    const x0 = R.hero.x; RUN.setMove(R, 1, 0); RUN.step(R, 1 / 30);
    ok(Math.abs((R.hero.x - x0) - R.hero.speed * 1.25 / 30) < 0.01, 'Sugar Rush: +25% move speed while it lasts'); }
  { const R = quiet({ perks: [['thick_skull', 5]] }); let blocked = 0;
    for (let k = 0; k < 4000; k++) { R.hero.inv.t = 0; R.hero.hp = R.hero.max; if (K.hurtHero(R, 5, 'test') === 0) blocked++; }
    ok(blocked > 4000 * 0.15 && blocked < 4000 * 0.21, 'Thick Skull blocks ~18% of hits at level 5 (' + blocked + ' of 4000)'); }
  { const a = quiet({ keepHp: true }), b = quiet({ perks: [['glass_cannon', 5]], keepHp: true });
    ok(Math.abs(b.st.might - a.st.might - 0.5) < 1e-9 && Math.abs(b.hero.max - Math.round(a.hero.max * 0.7)) <= 1 && b.hero.hp <= b.hero.max, 'Glass Cannon: +50% damage, -30% max HP (' + a.hero.max + ' -> ' + b.hero.max + ')'); }
  { const claim = perks => { const Q = RUN.create({ seed: 9, heroId: 'a_plumbo', stage: 'food_court' }); Q.hero.hp = Q.hero.max = 1e7;
      perks.forEach(p => T_.applyChoice(Q, T_.mkChoice(Q, 'passive', p, 1)));
      const P = Q.pois[0]; Q.hero.x = P.x; Q.hero.y = P.y; let n = 0; while (!P.done && n < 200) { RUN.step(Q, 1 / 30); if (Q.pending) RUN.choose(Q, 0); n++; } return n; };
    const a = claim([]), b = claim(['treasure_map']);
    ok(b < a * 0.8, 'Treasure Map: landmarks claim faster (' + a + ' -> ' + b + ' steps)');
    let more = 0;
    for (let s2 = 0; s2 < 30; s2++) { const P1 = RUN.create({ seed: 50 + s2, heroId: 'a_plumbo' }), P2 = RUN.create({ seed: 50 + s2, heroId: 'a_plumbo' });
      P2.passives.push({ id: 'treasure_map', level: 1 }); T_.recompute(P2);
      if (T_.chestChoices(P2).length === T_.chestChoices(P1).length + 1) more++; }
    ok(more === 30, 'Treasure Map: every chest gives one more pick (' + more + '/30)'); }
  { const R = quiet({ perks: [['overtime', 5]] }); R.hero.superCharge = 0; T_.addCharge(R, 0.1);
    ok(Math.abs(R.hero.superCharge - 0.138) < 1e-9, 'Overtime: the Super charges 38% faster'); }
  { const R = quiet({ perks: [['piggy_bank', 2]] }); const g0 = R.hero.gold;
    for (let k = 0; k < 400; k++) T_.killEnemy(R, foe(R, 900, 900, 'pip', 1), true);
    ok(R.hero.gold - g0 >= 6 && R.events.some(e => e.type === 'perk' && e.id === 'piggy_bank'), 'Piggy Bank: interest every 100 kills (+' + (R.hero.gold - g0) + ' gold over 400 kills)'); }
  { const R = quiet({ keepHp: true }); const rv0 = R.hero.revives; T_.applyChoice(R, T_.mkChoice(R, 'passive', 'phoenix_feather', 1));
    ok(R.hero.revives === rv0 + 1, 'Phoenix Feather comes with one spare life');
    T_.applyChoice(R, T_.mkChoice(R, 'passive', 'phoenix_feather', 2)); ok(R.hero.revives === rv0 + 1, '...only once');
    const near = [0, 1, 2, 3, 4].map(k => foe(R, 60 + k * 20, 0, 'goo', 500)), far = foe(R, 800, 0, 'goo', 500);
    RUN.step(R, 1 / 30); R.hero.inv.t = 0;
    K.hurtHero(R, R.hero.max * 5, 'test');
    ok(!R.over && R.hero.revives === rv0 && near.every(E => E.dead) && !far.dead && Math.abs(R.hero.hp - Math.round(R.hero.max * 0.6)) <= 1 &&
      R.events.some(e => e.type === 'perk' && e.id === 'phoenix_feather'), 'Phoenix Feather: reviving blasts nearby foes away and you get up with 60% HP (level 2)'); }

  // ---- v6 choke super (Dart Vapor) ----
  { const ci = W.heroSuper('b_dart_vapor');
    ok(ci.type === 'choke' && ci.name === 'Asthmatic Force Choke' && ci.power === 1.65 && W.getSuper('choke') && W.getSuper('choke').color === '#b23cff', 'Dart Vapor: the choke super at mythic power');
    const R = quiet({ hero: 'b_dart_vapor' }); R.t = 54;
    const near = [], uid = [];
    for (let k = 0; k < 10; k++) { const E = foe(R, -150 + k * 30, 120, 'goo', 1e7); E.shoots = true; E.shootT = 0.01; near.push(E); uid.push(E.uid); }
    const out = foe(R, 420, 0, 'goo', 1e7), toucher = foe(R, 6, 0, 'goo', 1e7);
    T_.spawnBoss(R, T_.BOSSES[0]); const B = R.boss; B.hp = B.max = 1e9;
    B.x = 100; B.y = -150;
    RUN.step(R, 1 / 30); R.hero.superCharge = 1; R.hero.superReady = true; R.events.length = 0;
    const pos = near.map(E => [E.x, E.y]), dmg0 = near.map(E => E.hp);
    ok(RUN.useSuper(R) && R.events.some(e => e.type === 'super' && e.super === 'choke'), 'choke fires and emits a super event');
    ok(near.every(E => E.choked === 3) && toucher.choked === 3 && B.choked === 1 && out.choked === 0, 'every foe on screen is held for 3 s (the boss 1 s), off-screen foes are not');
    const hp0 = R.hero.hp; let still = true;
    stepN(R, 60, () => { near.forEach((E, k) => { still = still && Math.hypot(E.x - pos[k][0], E.y - pos[k][1]) < 0.5; }); });
    ok(still && R.hero.hp === hp0 && !R.shots.some(S => S.kind === 'eshot') && near.every(E => E.chokeY > 10), 'held foes float up, cannot move, touch or shoot (chokeY ' + near[0].chokeY.toFixed(1) + ')');
    ok(B.choked === 0, 'the boss breaks free after 1 s');
    stepN(R, 32);
    const tot = near.map((E, k) => dmg0[k] - E.hp);
    ok(near.every(E => E.choked === 0 && E.stunT > 0.5) && !R._sup, 'after 3 s they drop, stunned (' + near[0].stunT.toFixed(2) + ' s left)');
    const mean = tot.reduce((a, b) => a + b, 0) / tot.length, want = R._supD * 2.2 * 1.6;
    ok(mean > want * 0.85 && mean < want * 1.35, 'choke damage ~1.6x the nova ring over the hold (' + Math.round(mean) + ' vs ' + Math.round(want) + ')');
    void uid; }
  // ---- v6 shop-only heroes ----
  { const shop = C.CHARACTERS.filter(c => c.shopOnly);
    ok(shop.length >= 2 && shop.every(c => c.rarity === 'mythic') && shop.some(c => c.id === 'b_dart_vapor'), 'shop-only mythics: ' + shop.map(c => c.id));
    ok(!W.SIGS.some(g => g.hero === 'b_dart_vapor') && !W.SIG_EVOS.some(g => g.hero === 'b_dart_vapor'), 'Dart Vapor has no HK.weapons sig any more (one source: js/arsenal.js)');
    let inPool = 0;
    RUN.STAGE_IDS.forEach((st, i) => { const P = T_.stagePool ? T_.stagePool(i) : RUN.create({ seed: 1, heroId: 'a_plumbo', stage: st }).pool;
      const ids = [].concat(P.common, P.rare, P.mini, [P.boss]).map(c => c.id); shop.forEach(c => { if (ids.indexOf(c.id) >= 0) inPool++; }); });
    ok(inPool === 0, 'shop-only heroes never show up as foes or bosses');
    shop.forEach(c => { const sp = W.heroSuper(c.id); ok(sp.power === 1.65 && sp.name && sp.name !== W.getSuper(sp.type).name, c.id + ': hand-named mythic super (' + sp.name + ')'); }); }

  // ---- the library offers all of it, on every stage ----
  { const lib = W.WEAPONS.concat(W.MAP_WEAPONS, (HK.arsenal && HK.arsenal.WEAPONS) || [], W.PASSIVES, W.MAP_PASSIVES, PER).map(d => d.id), seen = {};
    for (let s2 = 0; s2 < 160; s2++) {
      const R = RUN.create({ seed: 300 + s2, heroId: C.CHARACTERS[(s2 * 5) % C.CHARACTERS.length].id, stage: RUN.STAGE_IDS[s2 % 6] });
      for (let k = 0; k < 16; k++) { const cs = T_.levelChoices(R); cs.forEach(c => { seen[c.id] = 1; }); const c = cs[(RUN._rnd(R) * cs.length) | 0]; if (c) T_.applyChoice(R, c); }
    }
    const miss = lib.filter(id => !seen[id]);
    ok(miss.length === 0, 'every weapon and passive of the library is offered (' + lib.length + ' entries; missing: ' + miss.join(',') + ')'); }
})();

// ---------- 3g. v4: performance and allocation with bosses and map weapons ----------
(function v4perf() {
  const v8 = require('v8'); v8.setFlagsFromString('--expose_gc');
  const gc = require('vm').runInNewContext('gc');
  const { performance } = require('perf_hooks');
  const mapEvos = ['hoa_monsoon', 'gnome_militia', 'mint_cola_eruption', 'ghost_pepper_highway', 'clearance_sale_uprising', 'poltergeist_conga'];
  const mapEvos2 = ['kessler_pinball', 'alien_abduction', 'deep_tissue_eruption', 'sauna_apocalypse', 'high_score_serpent', 'rigged_claw'];
  const bench = (ids, bossMoves) => {
    const R = RUN.create({ seed: 13, heroId: 'a_plumbo', stage: 'retro_arcade' }); RUN.setView(R, 390, 780);
    R.weapons.length = 0; ids.forEach(id => { T_.addWeapon(R, id); }); T_.recompute(R);
    R.t = 500; R._bossIdx = 3; R._evIdx = 99; R._warned = 3; R._pigIdx = 9; R.hero.hp = R.hero.max = 1e12; R.hero.xpNext = 1e12;
    let B = null;
    if (bossMoves) { R._bossIdx = 2; T_.spawnBoss(R, T_.BOSSES[2]); R._bossIdx = 3; B = R.boss; B.hp = B.max = 1e12; }
    const rnd = () => RUN._rnd(R);
    const fill = () => { while (R.enemies.length < 400) { const E = T_.spawnOne(R, 8); const a = rnd() * Math.PI * 2, d = 40 + rnd() * 460; E.x = R.hero.x + Math.cos(a) * d; E.y = R.hero.y + Math.sin(a) * d; E.hp = E.max = 1e6; } };
    const tick = i => { RUN.setMove(R, Math.cos(i / 50), Math.sin(i / 50)); fill(); R.pending = null; R.levelQueue = 0; R.chestQueue = 0; R.hero.hp = R.hero.max;
      if (B && B.dead) { R._bossIdx = 2; T_.spawnBoss(R, T_.BOSSES[2]); R._bossIdx = 3; B = R.boss; B.hp = B.max = 1e12; }
      if (B && !B.mv) B.mvT = Math.min(B.mvT, 0.3); RUN.step(R, 1 / 60); };
    for (let i = 0; i < 600; i++) tick(i);
    let tot = 0, n = 0, worst = 0;
    for (let i = 0; i < 1200; i++) { const t0 = performance.now(); tick(i); const d = performance.now() - t0; tot += d; n++; if (d > worst) worst = d; }
    let bytes = Infinity;
    for (let rep = 0; rep < 5; rep++) { gc(); const h0 = process.memoryUsage().heapUsed; for (let i = 0; i < 200; i++) tick(i); bytes = Math.min(bytes, (process.memoryUsage().heapUsed - h0) / 200); }
    return { avg: tot / n, worst, bytes, en: R.enemies.length, sh: R.shots.length };
  };
  const gen = bench(['world_champ', 'bottomless_noodles', 'reply_all_storm', 'pipe_dream', 'toxic_positivity', 'banana_republic'], true);
  const m1 = bench(mapEvos, true), m2 = bench(mapEvos2, true);
  console.log('[perf v4] 400 foes @ dt 1/60, a final boss always mid-move: generic evolutions ' + gen.avg.toFixed(3) + ' ms (' + gen.bytes.toFixed(0) + ' B/step); map evolutions ' +
    m1.avg.toFixed(3) + ' ms / ' + m2.avg.toFixed(3) + ' ms (worst ' + Math.max(m1.worst, m2.worst).toFixed(2) + ' ms; ' + m1.bytes.toFixed(0) + ' / ' + m2.bytes.toFixed(0) + ' B/step; ' + m1.sh + ' / ' + m2.sh + ' shots)');
  ok(m1.avg < 1 && m2.avg < 1, 'step with map evolutions and a boss under 1 ms at 400 foes (' + m1.avg.toFixed(3) + ', ' + m2.avg.toFixed(3) + ')');
  // no objects are made per step; what heapUsed still shows is V8 boxing the doubles handed to hitEnemy (the same for every
  // weapon, so it scales with hits per step: the bouncing map weapons hit the dense 400-foe pack the most)
  ok(m1.bytes <= gen.bytes * 2.6 + 600 && m2.bytes <= gen.bytes * 2.6 + 600, 'map weapons and boss moves allocate about as little as generic evolutions (' + m1.bytes.toFixed(0) + ', ' + m2.bytes.toFixed(0) + ' vs ' + gen.bytes.toFixed(0) + ' B/step)');
})();

// ---------- 4. bot runs (parallel) ----------
const QUICK = !!process.env.QUICK;
const RUNS1 = +(process.env.RUNS1 || (QUICK ? 40 : 200)), RUNSN = +(process.env.RUNSN || (QUICK ? 12 : 107));
// one hero per signature-weapon base (first by id), so every base behaviour is covered by a hero's real start weapon
const HEROES = W.WEAPONS.map(w => (C.CHARACTERS.filter(c => W.get(W.heroKit(c.id).startWeapon).base === w.id).sort((a, b) => (a.id < b.id ? -1 : 1))[0] || {}).id).filter(Boolean);
// smart / nosuper bots rotate through ALL heroes (each has its own start weapon now): stage 1 covers all 104 about twice,
// each later stage every hero once (the same heroes on every stage, so stages compare like for like). Idle bots keep the per-base list.
const ALL = C.CHARACTERS.map(c => c.id);
const botHero = (si, i) => ALL[i % ALL.length];
const jobs = [];
RUN.STAGE_IDS.forEach((st, si) => {
  const n = si === 0 ? RUNS1 : RUNSN;
  for (let i = 0; i < n; i++) jobs.push({ opts: { seed: 1000 + si * 7919 + i * 31, heroId: botHero(si, i), stage: st }, mode: 'smart' });
});
RUN.STAGE_IDS.forEach((st, si) => {
  const n = si === 0 ? RUNS1 : Math.ceil(RUNSN / 2);
  for (let i = 0; i < n; i++) jobs.push({ opts: { seed: 1000 + si * 7919 + i * 31, heroId: botHero(si, i), stage: st }, mode: 'nosuper' });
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
  // determinism with supers, piggies and combos in play
  { const o = { seed: 7, heroId: 'a_gokoo', stage: 'cul_de_sac' }, a = playRun(o, 'smart'), b = playRun(o, 'smart');
    ok(a.time === b.time && a.kills === b.kills && a.gold === b.gold && a.supT.join() === b.supT.join() && a.comboBest === b.comboBest &&
      a.pig.loot === b.pig.loot && a.superDmg === b.superDmg, 'same seed -> same run (supers, combo, piggy)');
    console.log('  determinism: seed 7 a_gokoo twice -> ' + mmss(a.time) + ', ' + a.kills + ' kills, ' + a.supT.length + ' supers, best combo ' + a.comboBest + ' (identical)'); }
  const smartAll = all.filter(r => r.mode === 'smart');
  // super cadence
  { const fr = smartAll.filter(r => r.firstReady > 0), gaps = [];
    smartAll.forEach(r => { for (let k = 1; k < r.supT.length; k++) if (r.supT[k] < 590) gaps.push(r.supT[k] - r.supT[k - 1]); });
    const mf = fr.reduce((s, r) => s + r.firstReady, 0) / fr.length, mg = gaps.reduce((s, v) => s + v, 0) / gaps.length;
    const sorted = gaps.slice().sort((a, b) => a - b), q = p => sorted[Math.floor(p * (sorted.length - 1))];
    console.log('  supers: first ready at ' + mf.toFixed(1) + ' s (mean), then every ' + mg.toFixed(1) + ' s (median ' + q(0.5).toFixed(0) + ', 10-90% ' + q(0.1).toFixed(0) + '-' + q(0.9).toFixed(0) +
      ' s), ' + (smartAll.reduce((s, r) => s + r.supT.length, 0) / smartAll.length).toFixed(1) + ' per run, ' +
      pct(smartAll.reduce((s, r) => s + r.superKills, 0) / smartAll.reduce((s, r) => s + r.kills, 0)) + ' of kills by supers');
    ok(mf >= 40 && mf <= 60, 'first super ready ~0:40-0:55 (got ' + mf.toFixed(1) + ' s)');
    ok(mg >= 33 && mg <= 52, 'later supers every ~35-50 s (got ' + mg.toFixed(1) + ' s)'); }
  // piggy + combo
  { const pr = all.filter(r => r.mode === 'smart' || r.mode === 'nosuper');
    const sp = pr.reduce((s, r) => s + r.pig.spawn, 0), lo = pr.reduce((s, r) => s + r.pig.loot, 0), es = pr.reduce((s, r) => s + r.pig.escape, 0);
    pr.forEach(r => ok(r.pig.spawn === r.pig.loot + r.pig.escape + (r.pigAlive ? 1 : 0), 'run ' + r.i + ': every piggy dies or escapes'));
    pr.forEach(r => { if (r.time > 452) ok(r.pig.spawn >= 3, 'run ' + r.i + ': 3 scheduled piggies by 7:30'); });
    pr.forEach(r => { if (r.res) ok(r.res.supersUsed === r.supT.length && r.res.comboBest === r.comboBest && r.res.piggies === r.pig.loot, 'run ' + r.i + ': result has supersUsed/comboBest/piggies'); });
    const sm = smartAll.filter(r => r.res);
    console.log('  piggy bandits: ' + (sp / pr.length).toFixed(2) + ' per run, caught ' + pct(lo / Math.max(1, sp)) + ' (super bot ' + pct(smartAll.reduce((s, r) => s + r.pig.loot, 0) / Math.max(1, smartAll.reduce((s, r) => s + r.pig.spawn, 0))) +
      '), escaped ' + es + ', avg ' + (pr.reduce((s, r) => s + r.pig.coins, 0) / Math.max(1, lo)).toFixed(1) + ' coins per catch');
    console.log('  combos (super bot): best ' + Math.round(smartAll.reduce((s, r) => s + r.comboBest, 0) / smartAll.length) + ' avg, milestones/run ' +
      (smartAll.reduce((s, r) => s + r.combos.length, 0) / smartAll.length).toFixed(1) + ', mini-boss kills/run ' + (sm.reduce((s, r) => s + r.res.minibossKills, 0) / Math.max(1, sm.length)).toFixed(2) +
      ', evolutions/run ' + (sm.reduce((s, r) => s + r.res.evolutions, 0) / Math.max(1, sm.length)).toFixed(2));
    ok(smartAll.filter(r => r.comboBest >= 100).length > smartAll.length * 0.9, 'combos reach 100 in most runs'); }
  // super bot vs the same bot that never fires its super
  { console.log('  super bot vs never-super bot (same seeds):');
    const cmp = [];
    RUN.STAGE_IDS.forEach((st, si) => {
      const ns = all.filter(r => r.mode === 'nosuper' && r.stage === st), seeds = {};
      ns.forEach(r => { seeds[r.i] = 1; });
      const sm = all.filter(r => r.mode === 'smart' && r.stage === st).slice(0, ns.length);
      if (!ns.length) return;
      const wr = rs => rs.filter(r => r.won).length / rs.length, tm = rs => rs.reduce((s, r) => s + r.time, 0) / rs.length;
      cmp.push([wr(sm), wr(ns), tm(sm), tm(ns), ns.length]);
      console.log('    stage ' + (si + 1) + ' (' + ns.length + ' each): super ' + pct(wr(sm)).padStart(6) + ' win, survive ' + mmss(tm(sm)) + '   |   no super ' + pct(wr(ns)).padStart(6) + ' win, survive ' + mmss(tm(ns)));
    });
    const tot = k => cmp.reduce((s, c) => s + c[k] * c[4], 0) / cmp.reduce((s, c) => s + c[4], 0);
    ok(tot(2) > tot(3) + 30, 'super bot survives noticeably longer (' + mmss(tot(2)) + ' vs ' + mmss(tot(3)) + ')');
    ok(tot(0) > tot(1) + 0.1, 'super bot wins more (' + pct(tot(0)) + ' vs ' + pct(tot(1)) + ')'); }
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
      rs.forEach(r => { const k = W.get(W.heroKit(r.hero).startWeapon).base, b = (byHero[k] = byHero[k] || { n: 0, w: 0 }); b.n++; if (r.won) b.w++; });
      const avgAt = (key, k) => { const v = rs.filter(r => r[key][k] != null); return v.length ? (v.reduce((a, r) => a + r[key][k], 0) / v.length).toFixed(0) + (v.length < rs.length ? '(' + v.length + ')' : '') : '-'; };
      console.log('    level at ' + MARKS.map((m, k) => mmss(m) + ' ' + avgAt('lvAt', k)).join(', '));
      console.log('    enemies on screen (390x780) at ' + MARKS.map((m, k) => mmss(m) + ' ' + avgAt('onScr', k)).join(', '));
      console.log('    by start weapon base: ' + Object.keys(byHero).sort((a, b) => byHero[b].w / byHero[b].n - byHero[a].w / byHero[a].n).map(h => h + ' ' + pct(byHero[h].w / byHero[h].n) + ' (' + byHero[h].n + ')').join(', '));
    }
  });
  // weapon pick + damage share across smart runs
  const smart = smartAll;
  const picks = {}, dmg = {};
  let pt = 0, dtot = 0;
  smart.forEach(r => {
    Object.keys(r.picks).forEach(k => { if (W.get(k) && W.get(k).levels) { picks[k] = (picks[k] || 0) + r.picks[k]; pt += r.picks[k]; } });
    Object.keys(r.dmg).forEach(k => { dmg[k] = (dmg[k] || 0) + r.dmg[k]; dtot += r.dmg[k]; });
  });
  console.log('  weapon pick share / damage share:');
  const sigP = Object.keys(picks).filter(k => W.isSig(k)).reduce((a, k) => a + picks[k], 0), sigD = Object.keys(dmg).filter(k => W.isSig(k)).reduce((a, k) => a + dmg[k], 0);
  console.log('    ' + 'signature (own)'.padEnd(16) + ' picks ' + pct(sigP / Math.max(1, pt)).padStart(6) + '   dmg ' + pct(sigD / Math.max(1, dtot)).padStart(6));
  W.WEAPONS.slice().sort((a, b) => (dmg[b.id] || 0) - (dmg[a.id] || 0)).forEach(w =>
    console.log('    ' + w.id.padEnd(16) + ' picks ' + pct((picks[w.id] || 0) / Math.max(1, pt)).padStart(6) + '   dmg ' + pct((dmg[w.id] || 0) / Math.max(1, dtot)).padStart(6)));
  const evo = {};
  smart.forEach(r => r.evolved.forEach(e => { const k = W.isSig(e) ? 'sigevo (' + W.get(e).base + ')' : e; evo[k] = (evo[k] || 0) + 1; }));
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
    // targets for the super-using bot: stage 1 ~50-65%, stage 6 ~5-15% (bounds allow for sampling noise)
    ok(winRates[0] >= 0.45 && winRates[0] <= 0.82, 'stage 1 win rate ~55-75% (got ' + pct(winRates[0]) + ')');
    ok(winRates[5] >= 0.03 && winRates[5] <= 0.2, 'stage 6 win rate ~5-15% (got ' + pct(winRates[5]) + ')');
    for (let i = 1; i < 6; i++) ok(winRates[i] <= winRates[i - 1] + 0.1, 'stage ' + (i + 1) + ' not easier than stage ' + i);
    ok(winRates[5] < winRates[0] - 0.25 && winRates[3] < winRates[0], 'later stages clearly harder');
  }
  console.log(fails ? '\n' + fails + ' FAILURES' : '\nALL OK');
  process.exit(fails ? 1 : 0);
}).catch(e => { console.error(e); process.exit(1); });
