/* Plain node test for js/cards.js + js/battle.js.  Run: node tests/battle.test.js  [MATCHES=2000] */
'use strict';
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const HK = (globalThis.HK = globalThis.HK || {});
const have = f => !process.env.FIXTURES && fs.existsSync(path.join(ROOT, f));
let usingFixtures = false;
if (have('js/chars_a.js')) require(path.join(ROOT, 'js/chars_a.js'));
if (have('js/chars_b.js')) require(path.join(ROOT, 'js/chars_b.js'));
if (!(HK.charsA && HK.charsA.length) && !(HK.charsB && HK.charsB.length)) {
  require('./fixtures_chars.js'); HK.charsA = HK.charsFixture; usingFixtures = true;
}
require(path.join(ROOT, 'js/cards.js'));
require(path.join(ROOT, 'js/battle.js'));
const C = HK.cards, BT = HK.battle;

let fails = 0;
const ok = (cond, msg) => { if (!cond) { fails++; console.log('  FAIL: ' + msg); } };
const rng = BT._rng;
const MATCHES = +(process.env.MATCHES || 2000);
const pct = v => (v * 100).toFixed(1) + '%';

console.log('Characters: ' + C.CHARACTERS.length + (usingFixtures ? ' (FIXTURES)' : '') + ', spells: ' + C.SPELLS.length + ', tokens: ' + C.TOKENS.length);

// ---------- 0. data validation ----------
(function validate() {
  const LOOK = {
    body: 'round tall stocky tiny wide robot blob ghost beast slim', head: 'none spiky long bald bun mohawk curly helmet knight cap tophat wizard crown hood bandana ears catears horns antennae halo mask bucket afro ponytail',
    face: 'smile grin angry derp cool grumpy scared sleepy evil robot visor beak snout fangs',
    prop: 'none sword bigsword lightblade staff wand shield blaster bow hammer pan book bomb axe spear guitar mic claws fists trident scythe whip phone umbrella broom pizza banana',
    extra: 'none cape glasses mustache beard scarf wings tail backpack belt armor tie eyepatch jetpack shell mask bowtie chain'
  };
  const raw = [].concat(HK.charsA || [], HK.charsB || []);
  const issues = [];
  const ids = {};
  const hex = v => /^#[0-9a-fA-F]{3}([0-9a-fA-F]{3})?$/.test(v || '');
  raw.forEach(c => {
    const p = m => issues.push((c && c.id) + ': ' + m);
    if (!c || typeof c.id !== 'string') return issues.push('entry without id');
    if (ids[c.id]) p('duplicate id'); ids[c.id] = 1;
    ['hp', 'dmg', 'rate', 'range', 'speed', 'cost'].forEach(k => { if (!(typeof c[k] === 'number' && isFinite(c[k]) && c[k] > 0)) p('bad ' + k + '=' + c[k]); });
    if (!['common', 'rare', 'epic', 'legendary'].includes(c.rarity)) p('bad rarity ' + c.rarity);
    if (!['tank', 'melee', 'ranged', 'swarm', 'support', 'siege', 'assassin'].includes(c.role)) p('bad role ' + c.role);
    if (c.ability) {
      if (!C.KINDS.includes(c.ability.kind)) p('unknown ability kind ' + c.ability.kind);
      else if (!C.PASSIVES[c.ability.kind] && !(c.ability.cd > 0)) p('active ability without cd');
      if (c.ability.kind === 'summon' && !C.TOKENS.some(t => t.id === c.ability.token)) p('unknown token ' + c.ability.token);
    }
    if (!c.look) p('no look'); else {
      Object.keys(LOOK).forEach(k => { if (!LOOK[k].split(' ').includes(c.look[k])) p('look.' + k + '=' + c.look[k]); });
      ['skin', 'outfit', 'outfit2', 'hairColor', 'propColor'].forEach(k => { if (!hex(c.look[k])) p('look.' + k + '=' + c.look[k]); });
      if (!(c.look.size >= 0.8 && c.look.size <= 1.6)) p('look.size=' + c.look.size);
    }
    if (!c.name || !c.quip || !c.franchise) p('missing name/quip/franchise');
  });
  C.TOKENS.forEach(t => Object.keys(LOOK).forEach(k => ok(LOOK[k].split(' ').includes(t.look[k]), 'token ' + t.id + ' look.' + k)));
  console.log('\n[data] ' + raw.length + ' raw entries, ' + issues.length + ' issues');
  issues.slice(0, 60).forEach(s => console.log('  ! ' + s));
  if (!usingFixtures && raw.length < 100) console.log('  ! fewer than 100 characters');
})();

// ---------- helpers ----------
const allChars = C.CHARACTERS.map(c => c.id);
const pool = allChars.concat(C.SPELLS.map(s => s.id));
function randomDeck(r) {
  const out = [];
  // at most 2 spells, rest characters
  const nsp = Math.floor(r() * 3);
  const sp = C.SPELLS.map(s => s.id);
  while (out.length < nsp) { const id = sp[Math.floor(r() * sp.length)]; if (!out.includes(id)) out.push(id); }
  while (out.length < 8) { const id = allChars[Math.floor(r() * allChars.length)]; if (!out.includes(id)) out.push(id); }
  return out;
}
const deckOf = (ids, level) => ids.map(id => ({ id, level: level || 1 }));
function checkSane(B) {
  for (const u of B.units) if (!isFinite(u.x) || !isFinite(u.y) || !isFinite(u.hp) || !isFinite(u.max) || !isFinite(u.shield)) return 'unit ' + u.id + ' NaN';
  for (const p of B.projectiles) if (!isFinite(p.x) || !isFinite(p.y)) return 'projectile NaN';
  for (const S of [B.me, B.foe]) if (!isFinite(S.energy) || !isFinite(S.base.hp) || S.energy < 0 || S.energy > 10.0001) return 'side ' + S.side + ' energy/hp bad';
  return null;
}
const kindTotals = {};
function runMatch(opts, bot) {
  const B = BT.create(opts);
  let k = 0, bad = null;
  while (!B.over && B.t < 260) {
    if (bot) bot(B);
    BT.step(B, 0.05);
    if ((++k & 15) === 0 && !bad) bad = checkSane(B);
  }
  if (!bad) bad = checkSane(B);
  for (const kk in B._abCount) kindTotals[kk] = (kindTotals[kk] || 0) + B._abCount[kk];
  return { B, bad };
}

// ---------- 1. per-kind ability coverage (synthetic chars) ----------
(function kinds() {
  const P = {
    taunt: { r: 90, dur: 3 }, charge: { dist: 80, dmgMult: 2, stun: 0.5 }, heal: { r: 90, amt: 0.2 }, shield: { r: 0, amt: 0.3, dur: 4, self: true },
    stomp: { r: 60, dmgMult: 1.5, stun: 0.5 }, summon: { token: 'imp', n: 2 }, rage: { dur: 4, atk: 1.5, spd: 1.3 }, aura: { r: 90, atk: 0.2, spd: 0.1, regen: 0.02 },
    slow: { r: 80, pct: 0.4, dur: 3 }, volley: { n: 3, dmgMult: 1 }, snipe: { dmgMult: 2.5, rangeMult: 1.5 }, blink: { dist: 100 }, stun: { dur: 1 },
    freeze: { r: 70, dur: 1.5 }, energy: { amt: 1 }, drain: { amt: 1 }, explode: { r: 50, dmgMult: 3 }, lifesteal: { pct: 0.4 }, revive: { hpFrac: 0.5 },
    clone: { hpFrac: 0.5 }, fear: { r: 80, dur: 2 }, pull: { r: 120 }
  };
  const look = { body: 'round', skin: '#ffccaa', outfit: '#3355ff', outfit2: '#ffffff', head: 'none', hairColor: '#000000', face: 'smile', prop: 'none', propColor: '#999999', extra: 'none', size: 1 };
  HK.charsX = C.KINDS.map(k => ({ id: 'kx_' + k, name: k, franchise: 'T', rarity: 'common', cost: 3, role: k === 'volley' || k === 'snipe' ? 'ranged' : 'melee',
    hp: 600, dmg: 40, rate: 1, range: k === 'volley' || k === 'snipe' ? 110 : 20, speed: 45, ability: Object.assign({ kind: k, cd: C.PASSIVES[k] ? 0 : 2 }, P[k]), quip: '-', look }));
  HK.charsX.push({ id: 'kx_dummy', name: 'dummy', franchise: 'T', rarity: 'common', cost: 3, role: 'melee', hp: 700, dmg: 70, rate: 1, range: 20, speed: 45, ability: null, quip: '-', look });
  C.rebuild();
  const res = {};
  for (const k of C.KINDS) {
    const B = BT.create({ seed: 7, me: { deck: deckOf(k === 'aura' ? ['kx_aura', 'kx_dummy'] : ['kx_' + k]) }, foe: { deck: deckOf(['kx_dummy']), ai: 0 } });
    B.foe.ai = 0; B.me.energy = 10; B.foe.energy = 10;
    BT.playSide(B, 'p', 0, 180, 500);
    if (k === 'aura') { B.me.energy = 10; BT.playSide(B, 'p', 1, 200, 500); }
    BT.playSide(B, 'e', 0, 180, 250);
    BT.playSide(B, 'e', 0, 160, 240);
    while (!B.over && B.t < 40 && !(B._abCount[k] > 0)) BT.step(B, 0.05);
    res[k] = B._abCount[k] || 0;
    ok(res[k] > 0, 'ability kind ' + k + ' never triggered in isolation');
    ok(!checkSane(B), 'kind ' + k + ' produced bad state: ' + checkSane(B));
  }
  console.log('\n[kinds isolated] ' + C.KINDS.map(k => k + ':' + (res[k] ? 'ok' : 'NO')).join(' '));
  HK.charsX = []; C.rebuild();
})();

// ---------- 2. spells all work ----------
(function spells() {
  for (const sp of C.SPELLS) {
    const B = BT.create({ seed: 3, me: { deck: deckOf([sp.id]) }, foe: { deck: deckOf(allChars.slice(0, 1)), ai: 0 } });
    B.foe.ai = 0; B.foe.energy = 10; B.me.energy = 10;
    BT.playSide(B, 'e', 0, 180, 260);
    BT.step(B, 1.0);
    const u = B.units[0];
    const before = u ? u.hp : 0;
    const r = BT.play(B, 0, u ? u.x : 180, u ? u.y : 260);
    ok(r.ok, 'spell ' + sp.id + ' play failed: ' + r.reason);
    BT.step(B, 2.0);
    ok(!checkSane(B), 'spell ' + sp.id + ' bad state');
    if (sp.kind === 'aoe' || sp.kind === 'poison') ok(!u || u.hp < before || u.dead, 'damage spell ' + sp.id + ' did no damage');
  }
  console.log('[spells] ' + C.SPELLS.length + ' spells cast OK');
})();

// ---------- 2b. rules: placement, energy, cycle, determinism ----------
(function rules() {
  const ids = allChars.slice(0, 8);
  const B = BT.create({ seed: 1, me: { deck: deckOf(ids) }, foe: { deck: deckOf(ids), ai: 5 } });
  ok(B.me.hand.length === 4 && B.me.next && B.me.energy === 5, 'initial hand/next/energy');
  ok(!BT.play(B, 0, 180, 200).ok, 'unit in enemy half must be rejected');
  const cheap = B.me.hand.findIndex(h => h.cost <= 5);
  if (cheap >= 0) {
    const nx = B.me.next.id, played = B.me.hand[cheap].id;
    ok(BT.play(B, cheap, 180, 450).ok, 'valid play');
    ok(B.me.hand[cheap].id === nx, 'next card enters the played slot');
    ok(B.me.hand.every(h => h.id !== played) || ids.length < 5, 'played card leaves the hand');
  }
  const sig = seed => { const b = BT.create({ seed, me: { deck: deckOf(ids), ai: 6 }, foe: { deck: deckOf(ids.slice().reverse()), ai: 6 } }); BT.run(b); return JSON.stringify(b.result) + b.units.length; };
  ok(sig(42) === sig(42), 'same seed must give identical matches');
  // time-up and sudden death paths
  const T = BT.create({ seed: 2, duration: 5, me: { deck: deckOf(ids) }, foe: { deck: deckOf(ids), ai: 0 } }); T.foe.ai = 0;
  BT.run(T);
  ok(T.over && T.result.how === 'loss' && T.result.time >= 34.9, 'draw -> sudden death -> loss (' + JSON.stringify(T.result) + ')');
  const T2 = BT.create({ seed: 2, duration: 5, me: { deck: deckOf(ids) }, foe: { deck: deckOf(ids), ai: 0 } }); T2.foe.ai = 0;
  BT.step(T2, 1); T2.foe.base.hp -= 10; BT.run(T2);
  ok(T2.result.won && T2.result.how === 'time', 'higher hp fraction wins at time-up');
  console.log('[rules] ok');
})();

// ---------- 3. performance: 180 s with ~40 units ----------
(function perf() {
  const ids = C.CHARACTERS.filter(c => !c.ability || c.ability.kind !== 'summon').slice(0, 8).map(c => c.id);
  const B = BT.create({ seed: 11, me: { deck: deckOf(ids) }, foe: { deck: deckOf(ids), ai: 0 }, duration: 180 });
  B.foe.ai = 0;
  const tok = C.token('pip');
  const t0 = process.hrtime.bigint();
  let n = 0;
  while (B.t < 180 && !B.over) {
    // keep ~40 units alive: 20 a side
    let p = 0, e = 0; for (const u of B.units) u.side === 'p' ? p++ : e++;
    if (p < 20) BT.playSide(B, 'p', 0, 40 + (n * 37) % 280, 340), B.me.energy = 10;
    if (e < 20) BT.playSide(B, 'e', 0, 40 + (n * 53) % 280, 260), B.foe.energy = 10;
    B.me.base.hp = B.me.base.max; B.foe.base.hp = B.foe.base.max;
    BT.step(B, 0.05); n++;
  }
  const ms = Number(process.hrtime.bigint() - t0) / 1e6;
  console.log('[perf] 180 s sim, ~' + B.units.length + ' units alive at end, ' + n + ' steps: ' + ms.toFixed(1) + ' ms');
  ok(ms < 400, 'perf too slow: ' + ms + ' ms');
  void tok;
})();

// ---------- 4. AI vs AI random decks ----------
const cardStat = {};
(function aiVsAi() {
  const r = rng(424242);
  let bad = 0, stuck = 0, late = 0, hows = {}, sumT = 0;
  const t0 = Date.now();
  for (let m = 0; m < MATCHES; m++) {
    const dp = randomDeck(r), de = randomDeck(r);
    const skill = 1 + Math.floor(r() * 10);
    const { B, bad: b } = runMatch({ seed: m * 7919 + 1, me: { deck: deckOf(dp), ai: skill }, foe: { deck: deckOf(de), ai: skill } });
    if (b) { bad++; if (bad < 5) console.log('  bad state: ' + b); }
    if (!B.over) stuck++;
    else if (B.result.time > 210.01) late++;
    if (B.over) { hows[B.result.how] = (hows[B.result.how] || 0) + 1; sumT += B.result.time; }
    const w = B.result && B.result.winner;
    for (const [ids, s] of [[dp, 'p'], [de, 'e']]) for (const id of ids) {
      const st = cardStat[id] = cardStat[id] || { n: 0, w: 0 };
      st.n++; if (w === s) st.w++;
    }
  }
  ok(bad === 0, bad + ' matches with NaN/bad state');
  ok(stuck === 0, stuck + ' stuck matches');
  ok(late === 0, late + ' matches ended after 210 s');
  console.log('\n[ai vs ai] ' + MATCHES + ' matches in ' + ((Date.now() - t0) / 1000).toFixed(1) + ' s; endings ' + JSON.stringify(hows) + ', avg length ' + (sumT / MATCHES).toFixed(1) + ' s');
  console.log('[ability triggers across all matches] ' + C.KINDS.map(k => k + ':' + (kindTotals[k] || 0)).join(' '));
  const used = new Set(C.CHARACTERS.filter(c => c.ability).map(c => c.ability.kind));
  C.KINDS.forEach(k => { if (used.has(k)) ok(kindTotals[k] > 0, 'ability kind ' + k + ' is used by a card but never triggered in matches'); });
  const missing = C.KINDS.filter(k => !used.has(k));
  if (missing.length) console.log('  (no character uses: ' + missing.join(', ') + ')');
  const rows = Object.keys(cardStat).filter(id => cardStat[id].n >= 20).map(id => ({ id, n: cardStat[id].n, wr: cardStat[id].w / cardStat[id].n }))
    .sort((a, b) => b.wr - a.wr);
  const fmt = x => '  ' + x.id.padEnd(24) + pct(x.wr).padStart(7) + '  (' + x.n + ' decks, cost ' + C.byId(x.id).cost + ', ' + (C.byId(x.id).role || 'spell') + ')';
  console.log('[win rate by card] top 10:'); rows.slice(0, 10).forEach(x => console.log(fmt(x)));
  console.log('[win rate by card] bottom 10:'); rows.slice(-10).forEach(x => console.log(fmt(x)));
  module.exports.cardRows = rows;
})();

// ---------- 5. skill 8 vs skill 2 (same deck, alternate sides) ----------
function skillDuel(a, b, n) {
  const r = rng(99 + a * 31 + b);
  let wa = 0;
  for (let m = 0; m < n; m++) {
    const d = randomDeck(r);
    const aOnP = m % 2 === 0;
    const { B } = runMatch({ seed: 5000 + m, me: { deck: deckOf(d), ai: aOnP ? a : b }, foe: { deck: deckOf(d), ai: aOnP ? b : a } });
    const w = B.result.winner;
    if ((w === 'p' && aOnP) || (w === 'e' && !aOnP)) wa++;
  }
  return wa / n;
}
(function skill() {
  const n = Math.max(100, Math.round(MATCHES / 10));
  const w82 = skillDuel(8, 2, n);
  console.log('\n[skill] 8 vs 2: ' + pct(w82) + ' (n=' + n + ')');
  ok(w82 >= 0.75, 'skill 8 should beat skill 2 >= 75%');
  console.log('[skill] 10 vs 5: ' + pct(skillDuel(10, 5, n)) + ', 5 vs 1: ' + pct(skillDuel(5, 1, n)));
})();

// ---------- 6. player-ish bot vs AI ----------
function makeBot(seed) {
  const r = rng(seed);
  let think = 0;
  return function (B) {
    think -= 0.05;
    if (think > 0) return;
    think = 0.5;
    const S = B.me;
    const aff = S.hand.map((h, i) => ({ i, c: C.byId(h.id) })).filter(x => x.c && x.c.cost <= S.energy);
    if (!aff.length) return;
    const x = aff[Math.floor(r() * aff.length)];
    const foes = B.units.filter(u => u.side === 'e');
    if (x.c.type === 'spell') {
      if (x.c.kind === 'heal' || x.c.kind === 'rage') {
        const mine = B.units.filter(u => u.side === 'p' && u.state === 'attack');
        if (mine.length) BT.play(B, x.i, mine[0].x, mine[0].y);
        return;
      }
      if (!foes.length) return;
      let best = foes[0], bn = 0;
      for (const u of foes) { let n = 0; for (const v of foes) if ((u.x - v.x) ** 2 + (u.y - v.y) ** 2 < 60 * 60) n++; if (n > bn) { bn = n; best = u; } }
      BT.play(B, x.i, best.x, best.y);
      return;
    }
    const threat = foes.filter(u => u.y > 280).sort((a, b) => b.y - a.y)[0];
    if (threat) BT.play(B, x.i, Math.max(20, Math.min(340, threat.x)), Math.max(330, Math.min(520, threat.y + 50)));
    else BT.play(B, x.i, r() < 0.5 ? 90 : 270, 460 + r() * 50);
  };
}
(function botVsAi() {
  const n = Math.max(100, Math.round(MATCHES / 10));
  const out = [];
  for (const s of [1, 4, 7, 10]) {
    const r = rng(777 + s);
    let w = 0;
    for (let m = 0; m < n; m++) {
      const d = randomDeck(r);
      const { B } = runMatch({ seed: 9000 + m, me: { deck: deckOf(d) }, foe: { deck: deckOf(d), ai: s } }, makeBot(m + 1));
      if (B.result.won) w++;
    }
    out.push(s + ': ' + pct(w / n));
    module.exports['bot' + s] = w / n;
  }
  console.log('\n[player-ish bot vs AI] win rate by AI skill (target ~90/65/40/20): ' + out.join(', '));
  ok(module.exports.bot1 > module.exports.bot10, 'bot should do better vs skill 1 than skill 10');
})();

console.log('\n' + (fails ? fails + ' FAILURE(S)' : 'ALL OK'));
process.exitCode = fails ? 1 : 0;
