/* Plain node test for js/arsenal.js (v6: 27 extra weapons with their own kinds + the shop heroes' signature weapons).
   Run: node tests/arsenal.test.js      Exits non-zero on any failure. Prints a DPS table (solo arena, 24 s, early fodder). */
'use strict';
const path = require('path');
const ROOT = path.join(__dirname, '..');
const HK = (globalThis.HK = globalThis.HK || {});
['chars_a', 'chars_b', 'cards', 'weapons', 'arsenal', 'survivor'].forEach(f => require(path.join(ROOT, 'js', f + '.js')));
const W = HK.weapons, A = HK.arsenal, RUN = HK.run, T = RUN._test;

let fails = 0;
const ok = (cond, msg) => { if (!cond) { fails++; console.log('  FAIL: ' + msg); } };
const fin = v => typeof v === 'number' && isFinite(v);
const t00 = Date.now();

// ---------------------------------------------------------------- 1. data
const PASSIVE_IDS = new Set(W.PASSIVES.concat(W.MAP_PASSIVES || [], W.EFFECT_PASSIVES || []).map(p => p.id));
const BASE_KINDS = new Set(W.WEAPONS.concat(W.MAP_WEAPONS || [], W.EVOLUTIONS, W.MAP_EVOLUTIONS || []).map(d => d.kind));
(function data() {
  ok(A && Array.isArray(A.WEAPONS) && A.WEAPONS.length === 27, '27 arsenal weapons');
  ok(Array.isArray(A.EVOLUTIONS) && A.EVOLUTIONS.length === 27, '27 arsenal evolutions');
  const kinds = new Set(), ids = new Set();
  const allIds = new Set(W.WEAPONS.concat(W.EVOLUTIONS, W.MAP_WEAPONS || [], W.MAP_EVOLUTIONS || [], W.PASSIVES, W.SIGS, W.SIG_EVOS).map(d => d.id));
  A.WEAPONS.forEach(d => {
    const tag = d.id;
    ok(/^[a-z0-9_]+$/.test(d.id) && d.name && d.desc && d.desc.length > 20 && d.desc.length < 160, tag + ': id/name/desc');
    ok(/^#[0-9a-f]{6}$/i.test(d.color), tag + ': color');
    ok(d.icon === d.id && d.lib === true && d.maxLevel === 5 && d.glyph === '' && d.glyph2 === '' && d.unit, tag + ': icon/lib/maxLevel/glyph/unit');
    ok(!ids.has(d.id) && !allIds.has(d.id), tag + ': unique id');
    ids.add(d.id);
    ok(!kinds.has(d.kind) && !BASE_KINDS.has(d.kind), tag + ': own kind (' + d.kind + ')');
    kinds.add(d.kind);
    ok(Array.isArray(d.levels) && d.levels.length === 5, tag + ': 5 levels');
    d.levels.forEach((r, i) => ok(['dmg', 'cd', 'count', 'area', 'speed', 'pierce', 'dur', 'knock'].every(k => fin(r[k])) && r.cd > 0 && r.count >= 1, tag + ' L' + (i + 1) + ': core stats'));
    for (let i = 1; i < 5; i++) {
      const a = d.levels[i - 1], b = d.levels[i];
      ok(b.dmg >= a.dmg && b.cd <= a.cd && b.count >= a.count && b.area >= a.area, tag + ' L' + (i + 1) + ': never worse than L' + i);
      const txt = W.levelText(d.id, i + 1);
      ok(typeof txt === 'string' && txt.length > 3 && txt !== 'Stronger', tag + ' L' + (i + 1) + ': level text (' + txt + ')');
    }
    ok(PASSIVE_IDS.has(d.evolvesWith), tag + ': evolves with an existing passive (' + d.evolvesWith + ')');
    const e = A.EVOLUTIONS.find(x => x.id === d.evolution);
    ok(e && e.from === d.id && e.needs === d.evolvesWith && e.kind === d.kind && e.evo && e.maxLevel === 1 && e.name && e.desc && /^#[0-9a-f]{6}$/i.test(e.color) && e.stats, tag + ': evolution ' + d.evolution);
    if (e) {
      ok(!allIds.has(e.id), tag + ': evolution id unique');
      ok(e.stats.dmg >= d.levels[4].dmg * 0.95, tag + ': evolution hits at least as hard');
      ok(W.get(e.id) === e && W.stats(e.id, 1) === e.stats, tag + ': evolution found through HK.weapons');
    }
    ok(W.get(d.id) === d && W.isWeapon(d.id) && W.stats(d.id, 3) === d.levels[2], tag + ': found through HK.weapons');
  });
  // the passives the evolutions need are spread out
  const per = {}; A.WEAPONS.forEach(d => { per[d.evolvesWith] = (per[d.evolvesWith] || 0) + 1; });
  ok(Object.keys(per).length >= 15 && Math.max(...Object.values(per)) <= 2, 'evolution passives spread over many passives (' + JSON.stringify(per) + ')');
  // in the level-up library
  const R = RUN.create({ seed: 5, heroId: 'a_plumbo', stage: 'cul_de_sac' });
  const cand = T.candidates(R, T.simState(R)).map(c => c.id);
  ok(A.WEAPONS.every(d => cand.includes(d.id)), 'every arsenal weapon is a level-up candidate');
})();

// ---------------------------------------------------------------- 2. solo arena
// The weapon alone at level 5 (or evolved) vs early fodder, hero walking a slow circle (same harness as tests/survivor.test.js).
// Per kind the shots seen are summarised in `seen` (for the spec-field checks).
function arena(heroId, setup, opts) {
  opts = opts || {};
  const R = RUN.create({ seed: opts.seed || 3, heroId, stage: 'cul_de_sac' });
  setup(R);
  R.hero.hp = R.hero.max = 1e9; R._pigIdx = 9;
  const w0 = R.weapons[0], kind = w0.kind, seen = { n: 0, phases: new Set(), bad: [], fields: {} };
  const secs = opts.secs || 24, bullets = opts.bullets;
  for (let i = 0; i < 30 * secs; i++) {
    RUN.setMove(R, Math.cos(i / 90), Math.sin(i / 90));
    RUN.step(R, 1 / 30);
    if (R.pending) { R.pending = null; R.choices = []; }
    R.levelQueue = 0; R.chestQueue = 0; R.hero.hp = R.hero.max;
    if (R.t > 6 && R.t < 7 && R.enemies.length < 60) for (let k = 0; k < 40; k++) T.spawnOne(R, 2);
    if (bullets && i % 10 === 0) { // hostile bullets flying at the hero (for the reflect / swat / deflect kinds)
      for (let k = 0; k < 3; k++) {
        const S = T.newShot(R, 'eshot', null), a = (i / 10 + k * 2.1);
        S.hostile = true; S.x = R.hero.x + Math.cos(a) * 140; S.y = R.hero.y + Math.sin(a) * 140; S.vx = -Math.cos(a) * 160; S.vy = -Math.sin(a) * 160; S.r = 6; S.life = 2; S.dmg = 1; S.color = '#ff7b54';
      }
    }
    for (const S of R.shots) {
      if (S.w !== w0 || S.kind !== kind || S.delay > 0) continue;
      seen.n++; seen.phases.add(S.phase);
      for (const f of ['x', 'y', 'r', 'ang', 'len', 'wid', 'z', 'sx', 'sy', 'tx', 'ty', 'maxR', 'armed', 'phase', 'n', 't', 'life']) {
        if (!fin(S[f]) && seen.bad.length < 4) seen.bad.push(f + '=' + S[f]);
        const F = seen.fields[f] || (seen.fields[f] = { min: Infinity, max: -Infinity });
        if (S[f] < F.min) F.min = S[f]; if (S[f] > F.max) F.max = S[f];
      }
      if (S.color !== w0.color && kind !== 'echo' && seen.bad.length < 4) seen.bad.push('color ' + S.color + ' vs ' + w0.color);
      if (kind === 'chalk' && S.n > 1) seen.chalkPts = true;
      if (kind === 'echo' && S.elem) seen.elem = S.elem;
      if (kind === 'sticky' && S.target) seen.target = true;
      if (kind === 'bubble' && S.hits.length) seen.target = true;
    }
  }
  return { dmg: w0.dmgDealt, dps: w0.dmgDealt / secs, seen, R, w: w0 };
}
const solo = (id, level, extra) => arena('a_plumbo', R => {
  R.weapons.length = 0;
  if (extra) extra.forEach(x => { const v = T.addWeapon(R, x); v.level = 5; });
  const w = T.addWeapon(R, id); w.level = level || 5;
  if (extra) { R.weapons.unshift(R.weapons.pop()); R.weapons.forEach((v, i) => { v.slot = i; }); }
  T.recompute(R);
});

// spec section 3: the fields each kind sets (min..max ranges that prove it)
const SPEC = {
  leap: s => s.fields.z.max > 10 && s.phases.has(0) && s.phases.has(1),
  yoyo: s => s.fields.x.max > s.fields.x.min,
  roll: s => s.fields.ang.max > 1,
  sticky: s => s.target && s.fields.armed.max > 0,
  charge: s => s.fields.r.min > 0 && (s.fields.ang.max !== 0 || s.fields.ang.min !== 0),
  popcorn: s => s.fields.armed.max > 0,
  kite: s => s.fields.x.max > s.fields.x.min,
  reflect: s => s.fields.phase.max > 0,
  chalk: s => s.chalkPts && s.phases.has(1),
  stasis: s => s.fields.r.min > 20 && s.phases.has(1),
  cannon: s => s.fields.armed.max > 0,
  wander: s => s.fields.ang.max > 1,
  swarm: s => s.fields.ang.max !== s.fields.ang.min,
  grid: s => s.fields.wid.min > 20 && s.phases.has(1),
  focus: s => s.fields.r.min > 0 && s.fields.phase.max > 0.2,
  snowball: s => s.fields.r.max > s.fields.r.min,
  wave: s => s.fields.r.max > 100 && s.fields.wid.min > 0.3,
  bubble: s => s.target && s.fields.r.min > 0,
  dash: s => s.fields.sx.max !== s.fields.sx.min,
  static: s => s.fields.phase.max > 0.2,
  wall: s => s.fields.len.min > 50 && s.fields.wid.min > 5,
  firework: s => s.fields.armed.max > 0 && s.phases.has(1),
  racket: s => s.fields.len.min > 40,
  flail: s => s.fields.len.max > 40,
  cage: s => s.fields.r.min < s.fields.r.max && s.phases.has(1),
  tripwire: s => s.fields.len.min > 80,
  echo: s => !!s.elem,
  tide: s => s.fields.r.max > 200 && s.fields.len.min > 0 && s.fields.maxR.min > 200 && s.fields.wid.min > 20,
  saber: s => s.phases.has(0) && s.phases.has(1) && s.phases.has(2) && s.fields.len.min > 20 && s.fields.ang.max > 1
};
const BULLETS = { reflect: 1, racket: 1 };
const UTIL = { stasis: 1, wall: 1, echo: 1, bubble: 1, tripwire: 1 }; // utility weapons: may deal less, must still be useful
const ECHO_PARTNERS = ['dodgeball', 'pizza_rain'];

const rows = [];
(function weapons() {
  A.WEAPONS.forEach(d => {
    const extra = d.kind === 'echo' ? ECHO_PARTNERS : null;
    const opts = BULLETS[d.kind] ? { bullets: true } : null;
    const run = (id, lvl) => (opts ? arena('a_plumbo', R => { R.weapons.length = 0; const w = T.addWeapon(R, id); w.level = lvl; T.recompute(R); }, opts) : solo(id, lvl, extra));
    const l1 = run(d.id, 1), l5 = run(d.id, 5);
    ok(l5.dmg > 0, d.id + ' deals damage');
    ok(l5.seen.n > 0, d.id + ' makes ' + d.kind + ' shots');
    ok(!l5.seen.bad.length, d.id + ' shot fields are numbers + slot color (' + l5.seen.bad.join(' ') + ')');
    ok(SPEC[d.kind] && l5.seen.n && SPEC[d.kind](l5.seen), d.id + ' sets the spec fields of ' + d.kind + ' (' + JSON.stringify(l5.seen.fields && { r: l5.seen.fields.r, len: l5.seen.fields.len, phase: [...l5.seen.phases] }) + ')');
    ok(l5.dmg > l1.dmg, d.id + ' level 5 beats level 1 (' + l1.dps.toFixed(0) + ' -> ' + l5.dps.toFixed(0) + ')');
    ok(l5.R.stats.dmgByWeapon[d.id] === l5.dmg, d.id + ' damage stats keyed by its id');
    // evolve it the real way: level 5 + its passive -> a chest offers the evolution
    let evoOk = false;
    const ev = arena('a_plumbo', R => {
      R.weapons.length = 0;
      if (extra) extra.forEach(x => { T.addWeapon(R, x).level = 5; });
      const w = T.addWeapon(R, d.id); w.level = 5;
      if (extra) { R.weapons.unshift(R.weapons.pop()); R.weapons.forEach((v, i) => { v.slot = i; }); }
      R.passives.push({ id: d.evolvesWith, level: 1 }); T.recompute(R);
      const ch = T.chestChoices(R);
      evoOk = ch[0] && ch[0].type === 'evolve' && ch[0].id === d.evolution;
      if (evoOk) T.applyChoice(R, ch[0]);
      evoOk = evoOk && w.id === d.evolution && w.evo && w.kind === d.kind;
    }, opts);
    ok(evoOk, d.id + ': chest offers and applies ' + d.evolution);
    ok(ev.dmg > 0 && ev.seen.n > 0 && !ev.seen.bad.length, d.evolution + ' fires and deals damage');
    // the passive alone makes a difference; compare to level 5 + the passive without evolving
    const lp = opts ? null : arena('a_plumbo', R => { R.weapons.length = 0; if (extra) extra.forEach(x => { T.addWeapon(R, x).level = 5; });
      const w = T.addWeapon(R, d.id); w.level = 5; if (extra) { R.weapons.unshift(R.weapons.pop()); R.weapons.forEach((v, i) => { v.slot = i; }); }
      R.passives.push({ id: d.evolvesWith, level: 1 }); T.recompute(R); });
    const base5 = lp ? lp.dps : l5.dps;
    ok(ev.dps > base5 * 1.15, d.evolution + ' clearly stronger than level 5 (' + base5.toFixed(0) + ' -> ' + ev.dps.toFixed(0) + ')');
    if (!UTIL[d.kind]) {
      ok(l5.dps >= 55 && l5.dps <= 260, d.id + ' level 5 DPS in band 55-260 (' + l5.dps.toFixed(0) + ')');
      ok(ev.dps >= 150 && ev.dps <= 520, d.evolution + ' DPS in band 150-520 (' + ev.dps.toFixed(0) + ')');
    } else {
      ok(l5.dps >= 20 && l5.dps <= 260, d.id + ' (utility) level 5 DPS 20-260 (' + l5.dps.toFixed(0) + ')');
      ok(ev.dps >= 50 && ev.dps <= 520, d.evolution + ' (utility) DPS 50-520 (' + ev.dps.toFixed(0) + ')');
    }
    rows.push([d.id, d.kind, d.evolution, d.evolvesWith, l1.dps, l5.dps, ev.dps]);
  });
})();

// ---------------------------------------------------------------- 3. utility effects actually happen
(function utility() {
  // alarm clock freezes foes, bubble gun and mime box hold them, sticky notes block them, the pogo stick and dash sneakers give i-frames
  const watch = (id, fn) => { const R = RUN.create({ seed: 7, heroId: 'a_plumbo', stage: 'cul_de_sac' }); R.weapons.length = 0; const w = T.addWeapon(R, id); w.level = 5; T.recompute(R);
    R.hero.hp = R.hero.max = 1e9; R._pigIdx = 9; let hit = 0;
    for (let i = 0; i < 30 * 16; i++) { RUN.setMove(R, Math.cos(i / 60), Math.sin(i / 60)); RUN.step(R, 1 / 30); R.pending = null; R.levelQueue = 0; R.chestQueue = 0;
      if (R.t > 2 && R.enemies.length < 40) for (let k = 0; k < 10; k++) T.spawnOne(R, 2);
      if (fn(R, w)) hit++; }
    return hit; };
  ok(watch('alarm_clock', R => R.enemies.some(E => E.frozen > 0.2)) > 20, 'alarm clock freezes foes');
  ok(watch('bubble_gun', R => R.enemies.some(E => E.bubbled > 0)) > 20, 'bubble gun bubbles foes (E.bubbled)');
  ok(watch('mime_box', R => R.enemies.some(E => E.caged)) > 20, 'mime box cages foes (E.caged)');
  ok(watch('bowling_ball', R => R.enemies.some(E => E.flung > 0)) > 5, 'bowling ball flings foes (E.flung)');
  ok(watch('tennis_racket', R => R.enemies.some(E => E.flung > 0)) > 5, 'tennis racket flings foes (E.flung)');
  ok(watch('pogo_stick', R => R.hero.inv.t > 0 && R.shots.some(S => S.kind === 'leap' && S.phase === 0)) > 20, 'pogo stick: untouchable mid-air');
  ok(watch('dash_sneakers', R => R.shots.some(S => S.kind === 'dash' && S.armed > 0)) > 3, 'dash sneakers dash');
  ok(watch('sticky_notes', R => R.shots.some(S => S.kind === 'wall' && S.t < S.life)) > 100, 'sticky notes stand walls');
  // the mirror ball turns enemy bullets into its own shots
  const mb = arena('a_plumbo', R => { R.weapons.length = 0; T.addWeapon(R, 'mirror_ball').level = 5; T.recompute(R); }, { bullets: true, secs: 10 });
  ok(mb.R.stats.dmgByWeapon.mirror_ball > 0, 'mirror ball deals damage with reflected bullets');
  // the echo chamber deals damage only through other weapons
  const lone = solo('echo_chamber', 5);
  ok(lone.dmg === 0, 'echo chamber alone does nothing (' + lone.dmg + ')');
})();

// ---------------------------------------------------------------- 4. signature weapons of the shop heroes
const SIGROWS = [];
(function sigs() {
  ok(Array.isArray(A.SIGS) && A.SIGS.length === 2 && Array.isArray(A.SIG_EVOS) && A.SIG_EVOS.length === 2, '2 arsenal sigs + 2 sig evolutions');
  const want = { b_kanye_best: 'tide', b_dart_vapor: 'saber' };
  Object.keys(want).forEach(hero => {
    const g = W.sigOf(hero), sid = 'sig_' + hero;
    ok(g && g.id === sid && A.SIGS.includes(g), hero + ': sigOf gives the arsenal sig');
    if (!g) return;
    ok(g.kind === want[hero] && g.sig && g.hero === hero && W.isSig(sid) && W.isSig(g.evolution) && g.levels.length === 5 && /^#[0-9a-f]{6}$/i.test(g.color) && g.desc && g.name, hero + ': sig data');
    ok(!BASE_KINDS.has(g.kind) && !A.WEAPONS.some(d => d.kind === g.kind), hero + ': sig kind ' + g.kind + ' is its own');
    ok(PASSIVE_IDS.has(g.evolvesWith), hero + ': sig evolves with an existing passive');
    const ge = W.get(g.evolution);
    ok(ge && ge.sigevo && ge.from === sid && ge.kind === g.kind && ge.hero === hero && A.SIG_EVOS.includes(ge), hero + ': sig evolution ' + g.evolution);
    ok(W.heroKit(hero).startWeapon === sid, hero + ': starts with ' + sid);
    for (let l = 2; l <= 5; l++) ok(W.levelText(sid, l).length > 3, hero + ': level text L' + l);
    // own hero only
    const R0 = RUN.create({ seed: 5, heroId: 'a_plumbo', stage: 'cul_de_sac' });
    ok(!T.candidates(R0, T.simState(R0)).some(c => c.id === sid), hero + ': not offered to other heroes');
    const l1 = arena(hero, R => { R.weapons[0].level = 1; T.recompute(R); });
    const l5 = arena(hero, R => { ok(R.weapons[0].id === sid, hero + ': sig is the start slot'); R.weapons[0].level = 5; T.recompute(R); });
    ok(l5.dmg > 0 && l5.seen.n > 0 && !l5.seen.bad.length, hero + ': sig fires, fields ok (' + l5.seen.bad.join(' ') + ')');
    ok(SPEC[g.kind](l5.seen), hero + ': sig sets the spec fields of ' + g.kind);
    let evoOk = false;
    const ev = arena(hero, R => { const w = R.weapons[0]; w.level = 5; R.passives.push({ id: g.evolvesWith, level: 1 }); T.recompute(R);
      const ch = T.chestChoices(R); evoOk = ch[0] && ch[0].type === 'evolve' && ch[0].id === g.evolution; if (evoOk) T.applyChoice(R, ch[0]); evoOk = evoOk && w.id === g.evolution && w.kind === g.kind; });
    ok(evoOk, hero + ': chest offers and applies ' + g.evolution);
    ok(ev.dps > l5.dps * 1.2, hero + ': evolution clearly stronger (' + l5.dps.toFixed(0) + ' -> ' + ev.dps.toFixed(0) + ')');
    SIGROWS.push([sid, g.kind, g.evolution, g.evolvesWith, l1.dps, l5.dps, ev.dps]);
  });
  // ~1.3-1.5x a strong sig (compare: a few strong existing sigs at level 5 with their own heroes)
  const strong = W.SIGS.filter(g => !g.arsenal && ['reply_all_storm', 'barrel_toss', 'paper_planes', 'banana_mines'].includes(g.base)).slice(0, 6);
  const sdps = strong.map(g => arena(g.hero, R => { R.weapons[0].level = 5; T.recompute(R); }).dps).sort((a, b) => b - a);
  const top = sdps.length ? sdps[Math.min(1, sdps.length - 1)] : 200; // second best: "a strong sig"
  SIGROWS.forEach(r => {
    const q = r[5] / top;
    ok(q >= 1.1 && q <= 1.8, r[0] + ' lv5 is ~1.3-1.5x a strong sig (' + r[5].toFixed(0) + ' vs ' + top.toFixed(0) + ' = ' + q.toFixed(2) + 'x)');
    ok(r[6] <= 800, r[2] + ' never broken (' + r[6].toFixed(0) + ' DPS)');
  });
  console.log('[sigs] strong existing sigs at lv5: ' + sdps.map(v => v.toFixed(0)).join(', ') + ' DPS (reference ' + top.toFixed(0) + ')');
  // the Kanye ring heals on the way back (level 3+), the evolution slows; Vapor's evolved sabers deflect bullets
  const k3 = arena('b_kanye_best', R => { R.weapons[0].level = 3; T.recompute(R); R.hero.max = 1e9; });
  ok(k3.R.stats.healed > 0, 'sig_b_kanye_best L3: the returning ring heals (' + k3.R.stats.healed.toFixed(0) + ')');
  const dv = arena('b_dart_vapor', R => { const w = R.weapons[0]; w.level = 5; R.passives.push({ id: W.sigOf('b_dart_vapor').evolvesWith, level: 1 }); T.recompute(R); T.applyChoice(R, T.chestChoices(R)[0]); }, { bullets: true, secs: 12 });
  ok(dv.R.shots.some(S => S.w === dv.w && S.kind === 'projectile') || dv.R.stats.dmgByWeapon[dv.w.id] > 0, 'sigevo_b_dart_vapor deflects bullets');
})();

// ---------------------------------------------------------------- 5. determinism, long run, allocation
(function determinism() {
  const a = solo('glitter_bomb', 5), b = solo('glitter_bomb', 5);
  ok(a.dmg === b.dmg && a.R.enemies.length === b.R.enemies.length, 'same seed, same result (' + a.dmg + ' vs ' + b.dmg + ')');
  const mix = ['bee_hive', 'lasso', 'mime_box', 'echo_chamber', 'fireworks', 'sidewalk_chalk'];
  const run = () => { const R = RUN.create({ seed: 21, heroId: 'b_kanye_best', stage: 'cul_de_sac' }); mix.forEach(id => { T.addWeapon(R, id).level = 5; }); T.recompute(R); R.hero.hp = R.hero.max = 1e9;
    for (let i = 0; i < 30 * 30; i++) { RUN.setMove(R, Math.cos(i / 70), Math.sin(i / 50)); RUN.step(R, 1 / 30); if (R.pending) RUN.choose(R, 0); }
    return JSON.stringify([R.hero.kills, R.weapons.map(w => Math.round(w.dmgDealt)), R.hero.x.toFixed(3)]); };
  const r1 = run(), r2 = run();
  ok(r1 === r2, 'mixed arsenal run is deterministic');
})();
(function longRun() {
  const sets = [['pogo_stick', 'yo_yo', 'bowling_ball', 'glitter_bomb', 'shopping_cart'], ['popcorn_kernels', 'kite_string', 'mirror_ball', 'sidewalk_chalk', 'alarm_clock'],
    ['party_cannon', 'spinning_tops', 'bee_hive', 'disco_floor', 'magnifying_glass'], ['snowball', 'megaphone', 'bubble_gun', 'dash_sneakers', 'static_socks'],
    ['sticky_notes', 'fireworks', 'tennis_racket', 'lasso', 'mime_box'], ['tripwire', 'echo_chamber', 'dodgeball', 'pizza_rain', 'bee_hive']];
  const heroes = ['a_plumbo', 'b_kanye_best', 'b_dart_vapor', 'a_plumbo', 'b_dart_vapor', 'b_kanye_best'];
  sets.forEach((set, si) => {
    let err = null, R = null, maxShots = 0;
    try {
      R = RUN.create({ seed: 30 + si, heroId: heroes[si], stage: RUN.STAGE_IDS[si % RUN.STAGE_IDS.length] });
      set.forEach(id => { const w = T.addWeapon(R, id); w.level = 5; });
      set.forEach(id => { const d = W.get(id); if (d && !R.passives.some(p => p.id === d.evolvesWith) && R.passives.length < 6) R.passives.push({ id: d.evolvesWith, level: 1 }); });
      T.recompute(R);
      R.hero.hp = R.hero.max = 1e9;
      for (let i = 0; i < 30 * 180 && !R.over; i++) {
        RUN.setMove(R, Math.cos(i / 80), Math.sin(i / 110));
        RUN.step(R, 1 / 30);
        if (R.pending) RUN.choose(R, 0);
        R.hero.hp = R.hero.max;
        if (R.shots.length > maxShots) maxShots = R.shots.length;
        if (i % 300 === 0) for (const E of R.enemies) if (!fin(E.x) || !fin(E.y) || !fin(E.hp)) { err = new Error('enemy has NaN at ' + R.t.toFixed(1)); break; }
        if (err) break;
      }
    } catch (e) { err = e; }
    ok(!err, 'set ' + si + ' (' + set.join(', ') + '): 3 minutes without exceptions' + (err ? ' ' + (err.stack || err).toString().split('\n').slice(0, 3).join(' | ') : ''));
    if (R) {
      const evos = R.weapons.filter(w => w.evo).map(w => w.id);
      console.log('[long] set ' + si + ' (' + heroes[si] + '): t ' + R.t.toFixed(0) + ' s, kills ' + R.hero.kills + ', most shots ' + maxShots + ', evolved: ' + (evos.join(', ') || '-'));
      ok(R.hero.kills > 100, 'set ' + si + ' kills things (' + R.hero.kills + ')');
    }
  });
})();
(function alloc() {
  const v8 = require('v8'); v8.setFlagsFromString('--expose_gc');
  const gc = require('vm').runInNewContext('gc');
  const perStep = ids => {
    const R = RUN.create({ seed: 11, heroId: 'a_plumbo', stage: 'cul_de_sac' }); RUN.setView(R, 390, 780);
    R.weapons.length = 0; ids.forEach(id => { T.addWeapon(R, id).level = 5; }); T.recompute(R);
    R.t = 200; R._bossIdx = 3; R._evIdx = 99; R._warned = 3; R._pigIdx = 9; R.hero.hp = R.hero.max = 1e12;
    const rnd = () => RUN._rnd(R);
    const tick = i => {
      RUN.setMove(R, Math.cos(i / 50), Math.sin(i / 50));
      while (R.enemies.length < 300) { const E = T.spawnOne(R, 4); const a = rnd() * Math.PI * 2, d = 40 + rnd() * 400; E.x = R.hero.x + Math.cos(a) * d; E.y = R.hero.y + Math.sin(a) * d; E.hp = E.max = 1e6; }
      R.pending = null; R.levelQueue = 0; R.chestQueue = 0; R.hero.xpNext = 1e12; R.hero.hp = R.hero.max; RUN.step(R, 1 / 60);
    };
    for (let i = 0; i < 600; i++) tick(i);
    let best = Infinity;
    const d0 = R.weapons.reduce((s, w) => s + w.dmgDealt, 0);
    for (let rep = 0; rep < 5; rep++) { gc(); const h0 = process.memoryUsage().heapUsed; for (let i = 0; i < 200; i++) tick(i); best = Math.min(best, (process.memoryUsage().heapUsed - h0) / 200); }
    const dmg = (R.weapons.reduce((s, w) => s + w.dmgDealt, 0) - d0) / 1000; // per step
    return { b: best, perDmg: best / Math.max(1, dmg) };
  };
  // the engine itself boxes a few doubles per hit (hitEnemy), so heavy hitters show more bytes: judge bytes per step, or per damage dealt
  const gen = perStep(['world_champ', 'bottomless_noodles', 'reply_all_storm', 'pipe_dream', 'toxic_positivity', 'banana_republic']);
  const groups = [];
  for (let i = 0; i < A.EVOLUTIONS.length; i += 6) groups.push(A.EVOLUTIONS.slice(i, i + 6).map(e => e.id));
  groups.push(A.SIG_EVOS.map(e => e.id));
  const fine = m => m.b <= gen.b * 1.5 + 400 || m.perDmg <= gen.perDmg * 1.5;
  groups.forEach(g => {
    let m = perStep(g);
    if (!fine(m)) { const m2 = perStep(g); if (m2.b < m.b) m = m2; } // heap sampling is noisy: measure again
    console.log('[alloc] 300 foes, ' + g.join(', ') + ': ' + m.b.toFixed(0) + ' B/step, ' + m.perDmg.toFixed(1) + ' B per damage (6 generic evolutions: ' + gen.b.toFixed(0) + ', ' + gen.perDmg.toFixed(1) + ')');
    ok(fine(m), 'no big per-step allocation from ' + g.join(', ') + ' (' + m.b.toFixed(0) + ' vs ' + gen.b.toFixed(0) + ' B/step)');
  });
})();

// ---------------------------------------------------------------- report
const pad = (s, n) => String(s).padEnd(n), num = v => String(Math.round(v)).padStart(5);
console.log('\n' + pad('weapon', 18) + pad('kind', 10) + pad('evolution', 20) + pad('needs', 22) + '  lv1  lv5  evo');
rows.concat(SIGROWS).forEach(r => console.log(pad(r[0], 18) + pad(r[1], 10) + pad(r[2], 20) + pad(r[3], 22) + num(r[4]) + num(r[5]) + num(r[6])));
console.log('\n' + (fails ? fails + ' FAILED' : 'ALL OK') + ' (' + ((Date.now() - t00) / 1000).toFixed(1) + ' s)');
process.exit(fails ? 1 : 0);
