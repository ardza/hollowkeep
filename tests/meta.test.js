/* Plain node test for js/meta.js: map challenges, Prize Tokens and the arcade.   Run: node tests/meta.test.js */
'use strict';
const path = require('path');
const ROOT = path.join(__dirname, '..');
const store = {};
globalThis.localStorage = { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } };
const HK = (globalThis.HK = globalThis.HK || {});
['chars_a', 'chars_b', 'cards', 'weapons', 'arsenal', 'survivor', 'meta'].forEach(f => require(path.join(ROOT, 'js', f + '.js')));
const M = HK.meta, RUN = HK.run, W = HK.weapons;

let fails = 0;
function ok(c, msg) { if (!c) { fails++; console.log('FAIL ' + msg); } else console.log('ok   ' + msg); }

// ------------------------------------------------------------------ challenges
M.reset();
ok(M.CHALLENGES.length === 36, '36 challenges (6 per stage)');
ok(M.CHALLENGES.every(c => Object.keys(c.reward).every(k => k === 'gold' || k === 'tickets')), 'challenge rewards are only gold and tickets (no boss recruits, no gear unlocks)');
ok(M.STAGES.every((sg, i) => M.CHALLENGES.filter(c => c.stageIndex === i && /landmark|Claim /.test(c.text)).length >= 3), 'every stage has landmark challenges');
ok(new Set(M.CHALLENGES.map(c => c.id)).size === 36, 'challenge ids unique');
ok(M.CHALLENGES.every(c => c.text && !/\{b\d\}|\{relic\}/.test(c.text)), 'challenge texts filled in');
ok(M.challengeList(0)[1].text === 'Claim ' + RUN.stagePois('cul_de_sac').find(p => p.kind === 'relic').name + '.', 'relic challenge names the stage relic');

M.selectStage(0);
const ro = M.runOpts();
ok(!ro.locked || !ro.locked.length, 'runOpts locks nothing');

// a fake run that meets four stage-1 challenges, and remembers the landmarks found
const g0 = M.state.gold, t0 = M.state.tickets, b0 = 'b_minnowtaur', had = M.isUnlocked(b0);
const L0 = RUN.stagePois('cul_de_sac');
const out = M.recordRun({ won: false, time: 250, kills: 5200, level: 20, gold: 10, dmgTaken: 500, noHitBest: 5, chests: 0,
  bossFights: [{ id: b0, slot: 0, spawnT: 180, killT: 215 }], pois: 3, poiIds: [L0[0].id, L0[2].id, L0[3].id], relic: true }, ro);
const names = out.challenges.map(c => c.name).sort();
ok(JSON.stringify(names) === JSON.stringify(['Gnome Is Where the Heart Is', 'Mow Them Down', 'Nosy Neighbour', 'Take the Bull by the Horns']), 'challenges met: ' + names.join(', '));
ok(M.isUnlocked(b0) === had, 'beating a boss fast does NOT recruit it');
ok(M.state.gold >= g0 + 700 && M.state.tickets === t0 + 1, 'gold and ticket rewards paid');
ok(JSON.stringify(M.poisFound('cul_de_sac')) === JSON.stringify([L0[0].id, L0[2].id, L0[3].id]) && out.newPois.length === 3, 'landmarks found are remembered');
ok(M.landmarkList('cul_de_sac').filter(m => m.found).length === 3, 'landmarkList marks found ones');
const again = M.recordRun({ won: false, time: 250, kills: 5200, level: 20, gold: 0, dmgTaken: 500, bossFights: [{ id: b0, slot: 0, spawnT: 180, killT: 215 }], pois: 3, poiIds: [L0[0].id], relic: true }, M.runOpts());
ok(again.challenges.length === 0 && again.newPois.length === 0, 'challenges pay out once; known landmarks are not new again');
const all5 = M.recordRun({ won: false, time: 300, kills: 10, level: 5, gold: 0, pois: 5, poiIds: L0.map(p => p.id) }, M.runOpts());
ok(all5.challenges.some(c => c.name === 'Block Party') && M.poisFound('cul_de_sac').length === 5, 'claiming all 5 landmarks completes the map challenge');
const slow = M.recordRun({ won: false, time: 400, kills: 10, level: 5, gold: 0, bossFights: [{ id: 'b_minnowtaur', slot: 0, spawnT: 180, killT: 300 }] }, M.runOpts());
ok(slow.challenges.length === 0, 'boss killed too slowly does not count');
const quit = M.recordRun({ won: false, quit: true, time: 100, kills: 0, level: 1, gold: 0 }, M.runOpts());
ok(quit.challenges.length === 0 && quit.tokens === 0, 'quitting early earns nothing');
// a real engine result has every field the challenges read
{
  const R = RUN.create(Object.assign({}, M.runOpts(), { seed: 5 }));
  for (let i = 0; i < 30 * 20; i++) { if (R.pending) RUN.choose(R, 0); RUN.step(R, 1 / 30); }
  const r = RUN.giveUp(R);
  ok(['dmgTaken', 'healed', 'noHitBest', 'chests', 'pois'].every(k => typeof r[k] === 'number') && ['bossFights', 'poiIds'].every(k => Array.isArray(r[k])) && typeof r.relic === 'boolean',
    'engine result carries the challenge fields');
}
// save round-trip keeps found landmarks
M.save(); M.load(); ok(M.poisFound('cul_de_sac').length === 5, 'found landmarks survive save/load');

// ------------------------------------------------------------------ tokens
ok(M.tokensForRun(100, 0, false) === 0 && M.tokensForRun(200, 1, false) === 2 && M.tokensForRun(600, 2, true) === 5 && M.tokensForRun(600, 5, true) === 5, 'tokensForRun');
M.reset();
ok(M.tokens() === 3, 'new account starts with 3 tokens');
const t1 = M.recordRun({ won: true, time: 600, kills: 100, level: 20, gold: 0, minibossKills: 2 }, M.runOpts());
ok(t1.tokens === 5 && M.tokens() === 8, 'a winning run with 2 mini-bosses earns 5 tokens');

// ------------------------------------------------------------------ arcade
const sum = a => a.reduce((x, o) => x + o.pct, 0);
ok(Math.abs(sum(M.slotOdds()) - 100) < 1e-9 && Math.abs(sum(M.scratchOdds()) - 100) < 1e-9, 'odds tables add to 100%');
ok(M.freeSpinReady(), 'free spin ready on a new day');
const tk = M.tokens(), fs = M.spin({ free: true, seed: 1 });
ok(fs && fs.free && M.tokens() === tk && !M.freeSpinReady() && M.spin({ free: true }) === null, 'free spin once per day, costs nothing');
M.state.tokens = 0;
ok(M.spin() === null && M.scratch() === null, 'no tokens: no spin, no card');
// many seeded pulls: reels / cards always agree with the prize, and the payout rate matches the table
M.state.tokens = 999; M.state.gold = 0;
let spins = 0, gold = 0, crowns = 0, bad = 0;
for (let i = 1; i <= 20000; i++) {
  if (M.state.tokens < 1) M.state.tokens = 999;
  const g = M.state.gold, r = M.spin({ seed: i }); spins++;
  const u = new Set(r.reels).size, id = r.prize.id;
  if ((id === 'none' && u !== 3) || (id === 'pair' && u !== 2) || (id !== 'none' && id !== 'pair' && (u !== 1 || r.reels[0] !== id))) bad++;
  if (id === 'crown') crowns++;
  if (!r.prize.hero) gold += M.state.gold - g;
}
ok(bad === 0, 'slot reels always match the prize');
const ev = M.slotOdds().reduce((a, o) => a + o.pct / 100 * o.gold, 0);
ok(Math.abs(gold / spins - ev) < 2.5, 'slot gold per spin ' + (gold / spins).toFixed(1) + ' ~ expected ' + ev.toFixed(1));
ok(crowns > 40 && crowns < 130, 'jackpots about 0.4% (' + crowns + ' in 20000)');
let badCard = 0;
for (let i = 1; i <= 5000; i++) {
  if (M.state.tokens < 3) M.state.tokens = 999;
  const r = M.scratch({ seed: i }), k = {};
  r.cells.forEach(x => { k[x] = (k[x] || 0) + 1; });
  const triples = Object.keys(k).filter(x => k[x] >= 3);
  if (r.cells.length !== 9 || (r.win ? triples.length !== 1 || triples[0] !== r.win || k[r.win] !== 3 : triples.length)) badCard++;
}
ok(badCard === 0, 'scratch cards: exactly one triple on a win, none on a loss');
// jackpot always gives a hero you do not own while any are left
M.reset(); M.state.tokens = 999;
let jp = null; for (let i = 1; !jp && i < 1e5; i++) { const r = M.spin({ seed: i }); if (r.prize.hero) jp = r.prize.hero; }
ok(jp && jp.isNew, 'jackpot hero is a new one (' + (jp && jp.name) + ')');

// save round-trip keeps tokens and challenges
M.state.tokens = 42; M.state.challenges['cul_de_sac.1'] = 1; M.save(); M.load();
ok(M.tokens() === 42 && M.challengeDone('cul_de_sac.1'), 'tokens + challenges survive save/load');

// ------------------------------------------------------------------ mythic rarity (Mykl)
{
  const C = HK.cards;
  ok(C.byId('b_mykl').rarity === 'mythic' && C.CHARACTERS.filter(c => c.rarity === 'mythic').length === 1, 'Mykl is the only Mythic');
  ok(M.RARITIES[M.RARITIES.length - 1] === 'mythic' && M.ODDS.mythic < M.ODDS.legendary && Math.abs(Object.values(M.ODDS).reduce((a, b) => a + b, 0) - 100) < 1e-9, 'Mythic summon odds below Legendary, odds add to 100');
  ok(M.JACKPOT_ODDS.mythic < M.JACKPOT_ODDS.legendary && Object.values(M.JACKPOT_ODDS).reduce((a, b) => a + b, 0) === 100, 'Mythic jackpot share below Legendary');
  // summons: about 0.25% of pulls roll mythic
  M.reset(); M.state.gold = 1e9; let pulls = 0, myth = 0;
  for (let i = 1; i <= 2000; i++) { const r = M.summon(10, i); r.results.forEach(x => { pulls++; if (C.byId(x.id).rarity === 'mythic') myth++; }); }
  ok(myth > 20 && myth < 90, 'summons: ' + myth + ' mythic pulls in ' + pulls + ' (~0.25%)');
  // stage rewards never give a mythic, even with every legendary owned
  M.reset(); C.CHARACTERS.forEach(c => { if (c.rarity === 'legendary' && !M.state.unlocked.includes(c.id)) M.state.unlocked.push(c.id); });
  let gaveMyth = false; for (let i = 0; i < M.MILESTONES.length; i++) { const h = M.milestoneHero(M.MILESTONES[i]); if (h && h.rarity === 'mythic') gaveMyth = true; }
  ok(!gaveMyth, 'stage rewards never hand out the Mythic');
  // jackpots: mythic about 1% of new-hero jackpots
  M.reset(); M.state.tokens = 1e6; let jps = 0, jm = 0;
  for (let i = 1; i <= 300000 && jps < 600; i++) { const r = M.spin({ seed: i }); if (r.prize.hero) { jps++; if (r.prize.hero.rarity === 'mythic') jm++; M.state.unlocked = M.state.unlocked.filter(id => id !== r.prize.hero.id); } }
  ok(jm <= 20, 'jackpot mythics: ' + jm + ' of ' + jps);
}

// ------------------------------------------------------------------ locker codes
{
  M.reset(); const g = M.state.gold;
  ok(!M.redeemCode('NOPE123').ok && M.redeemCode('NOPE123').reason === 'invalid', 'unknown code rejected');
  const r = M.redeemCode('  merry mayhem ');
  ok(r.ok && r.gold === 9000 && M.state.gold === g + 9000, 'MERRYMAYHEM gives 9,000 gold (case and spaces ignored)');
  ok(M.redeemCode('MERRYMAYHEM').reason === 'used' && M.state.gold === g + 9000, 'second use refused');
  M.reset();
  ok(M.redeemCode('MERRYMAYHEM').reason === 'used', 'still used after Reset account');
}

console.log(fails ? '\n' + fails + ' FAILED' : '\nALL OK');
process.exit(fails ? 1 : 0);
