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
  ok(C.byId('b_mykl').rarity === 'mythic' && C.CHARACTERS.filter(c => c.rarity === 'mythic' && !c.shopOnly).length === 1, 'Mykl is the only earnable Mythic');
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

// ------------------------------------------------------------------ FRESHSTART + shop codes
{
  M.reset(); const g = M.state.gold;
  ok(M.state.unlocked.length < 7 && M.redeemCode('fresh start').ok && M.state.gold === g + 20000, 'FRESHSTART gives 20,000 gold with fewer than 7 heroes');
  ok(M.redeemCode('FRESHSTART').reason === 'used', 'FRESHSTART works once');
  // a second device-state with 7 heroes: refused, and NOT marked used
  store['mashup.surv.codes'] = '[]'; M.reset();
  HK.cards.CHARACTERS.slice(0, 12).forEach(c => { if (!M.state.unlocked.includes(c.id)) M.state.unlocked.push(c.id); });
  const r = M.redeemCode('FRESHSTART');
  ok(r.reason === 'toomany' && M.redeemCode('FRESHSTART').reason === 'toomany', 'FRESHSTART refused with 7+ heroes (and stays unused)');
  ok(M.redeemCode('MERRYMAYHEM').ok, 'old MERRYMAYHEM still works (legacy hash)');
  ok(M.SHOP.length >= 4 && M.SHOP.every(p => p.price && p.amount > 0 && (p.kind === 'gold' || p.kind === 'tokens' || p.kind === 'hero')), 'shop packs');
  ok(M.SHOP_READY ? /^https:\/\/venmo\.com\//.test(M.shopLink(M.SHOP[0].id)) : M.shopLink(M.SHOP[0].id) === '', 'shop link is Venmo when set up, empty otherwise');
}

// ------------------------------------------------------------------ bets
{
  M.reset();
  ok(!M.betInfo().canBet && /2 heroes/.test(M.betInfo().reason) || M.state.unlocked.length >= 2, 'bet needs 2 heroes');
  const leg = HK.cards.CHARACTERS.find(c => c.rarity === 'legendary').id;
  if (!M.state.unlocked.includes(leg)) M.state.unlocked.push(leg);
  M.state.gold = 3000;
  const info = M.betInfo();
  ok(info.canBet && info.atRisk.id === leg && info.amounts.every(a => a <= 3000) && info.targets.length === 2, 'bet info: the legendary is at risk');
  ok(!M.placeBet(777, 240) && !M.placeBet(1000, 123), 'odd amounts / targets refused');
  ok(M.placeBet(1000, 240) && M.state.gold === 2000 && M.currentBet().amount === 1000 && !M.betInfo().canBet, 'bet placed, coins taken');
  ok(M.clearBet() && M.state.gold === 3000 && !M.currentBet(), 'cancelling refunds');
  // win: died at 4:01 with a 4:00 bet
  M.placeBet(1000, 240); M.selectStage(0);
  let o = M.recordRun({ won: false, time: 241, kills: 0, level: 3, gold: 0 }, M.runOpts());
  ok(o.bet && o.bet.won && o.bet.payout === 2000 && M.isUnlocked(leg), 'dying at 4:01 still wins a 4:00 bet: 2x back');
  // 8:00 pays 3x
  const g1 = M.state.gold; M.placeBet(500, 480);
  o = M.recordRun({ won: false, time: 500, kills: 0, level: 3, gold: 0 }, M.runOpts());
  ok(o.bet.won && o.bet.payout === 1500, '8:00 bet pays 3x');
  // lose: coins gone and the legendary relocked, even if it was selected
  M.selectHero && M.selectHero(leg);
  const g2 = M.state.gold; M.placeBet(500, 240);
  o = M.recordRun({ won: false, time: 200, kills: 0, level: 3, gold: 0 }, M.runOpts());
  ok(!o.bet.won && o.bet.lostHero && o.bet.lostHero.id === leg && !M.isUnlocked(leg) && M.state.hero !== leg, 'losing relocks the at-risk hero and reselects');
  ok(M.state.gold <= g2 - 500 + o.gold.total + 1, 'losing keeps the coins taken');
  // quitting before the mark loses too; never relocks your last hero
  M.state.unlocked = M.state.unlocked.slice(0, 2); M.state.gold = 5000; M.placeBet(100, 240);
  o = M.recordRun({ won: false, quit: true, time: 30, kills: 0, level: 1, gold: 0 }, M.runOpts());
  ok(!o.bet.won && M.state.unlocked.length === 1, 'quitting loses the bet');
  ok(!M.betInfo().canBet, 'with one hero left you cannot bet');
  M.save(); M.load(); ok(M.state.bet === null, 'bet cleared after settling, save ok');
}

// ------------------------------------------------------------------ shop-exclusive heroes
{
  const paid = HK.cards.CHARACTERS.filter(c => c.shopOnly).map(c => c.id);
  ok(paid.includes('b_kanye_best') && paid.includes('b_dart_vapor'), 'two shop-exclusive heroes');
  ok(M.SHOP.filter(p => p.kind === 'hero').every(p => paid.includes(p.heroId)), 'hero packs point at shop heroes');
  M.reset(); M.state.gold = 1e9; let got = new Set();
  for (let i = 0; i < 300; i++) M.summon(10, 1000 + i).results.forEach(r => got.add(r.id));
  ok(paid.every(id => !got.has(id)), 'summons never give a shop hero (' + got.size + ' distinct heroes seen)');
  ok(M.earnable().every(c => !c.shopOnly), 'earnable pool excludes shop heroes');
  // hero code: unlocks, a second copy refunds as gold
  store['mashup.surv.codes'] = '[]'; M.reset();
  M._test.addCode('TEST-YE-1', { hero: 'b_kanye_best', label: 'Kanye Best (hero)' }); M._test.addCode('TEST-YE-2', { hero: 'b_kanye_best', label: 'Kanye Best (hero)' });
  let r = M.redeemCode('test-ye-1');
  ok(r.ok && r.hero && r.hero.id === 'b_kanye_best' && M.isUnlocked('b_kanye_best'), 'hero code unlocks the hero');
  const g = M.state.gold; r = M.redeemCode('TEST-YE-2');
  ok(r.ok && M.state.gold === g + 20000, 'a second hero code for an owned hero refunds gold');
  // bets never put a paid hero at risk, even as the highest rarity
  M.state.gold = 5000;
  ok(M.betInfo().atRisk && !M.betInfo().atRisk.shopOnly, 'bet: the paid mythic is not at risk');
  M.placeBet(100, 240); const o = M.recordRun({ won: false, time: 10, kills: 0, level: 1, gold: 0 }, M.runOpts());
  ok(!o.bet.won && M.isUnlocked('b_kanye_best'), 'losing a bet keeps the paid hero');
  M.state.unlocked = [M.state.unlocked.find(id => !paid.includes(id)), 'b_kanye_best'];
  ok(M.betInfo().canBet && !M.betInfo().atRisk.shopOnly, 'one earnable hero + a paid one: the earnable one is at risk');
  M.state.unlocked = ['b_kanye_best', 'b_dart_vapor'];
  ok(!M.betInfo().canBet, 'only paid heroes: nothing can be bet');
}

// ------------------------------------------------------------------ owner test code (reusable)
{
  M.reset(); const n = HK.cards.CHARACTERS.length;
  const r1 = M.redeemCode('ardza admin');
  ok(r1.ok && r1.admin && M.state.unlocked.length === n && M.isUnlocked('b_kanye_best') && M.isUnlocked('b_dart_vapor'), 'admin code unlocks every hero, shop ones included');
  M.reset(); const r2 = M.redeemCode('ARDZAADMIN');
  ok(r2.ok && M.state.unlocked.length === n, 'admin code works again (after a reset too)');
  ok(M.redeemCode('ARDZAADMIN').ok, 'admin code works a third time');
}

console.log(fails ? '\n' + fails + ' FAILED' : '\nALL OK');
process.exit(fails ? 1 : 0);
