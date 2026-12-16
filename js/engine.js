/* Hollowkeep: game rules (no DOM). Works in the browser and in Node tests.
   Phases: court -> build -> night -> (next day court) ... or end. */
(function (root) {
  'use strict';
  const HK = (root.HK = root.HK || {});
  const C = () => HK.config;
  const P = () => HK.petitionData;
  const RES = ['gold', 'food', 'troops', 'loyalty'];

  // ---------- random (mulberry32, state kept in the save so runs resume exactly) ----------
  function rnd(s) {
    s.rs = (s.rs + 0x6D2B79F5) | 0;
    let t = Math.imul(s.rs ^ (s.rs >>> 15), 1 | s.rs);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  const rint = (s, a, b) => a + Math.floor(rnd(s) * (b - a + 1));
  const pick = (s, arr) => arr[Math.floor(rnd(s) * arr.length)];

  // ---------- perks (decrees) ----------
  function perk(s, key, dflt) {
    let v = null;
    (s.perks || []).forEach(id => { const p = HK.decrees.DECREES[id].perks; if (p && p[key] != null) v = (v == null ? (key.endsWith('Mult') ? 1 : 0) : v) * (key.endsWith('Mult') ? p[key] : 1) + (key.endsWith('Mult') ? 0 : p[key]); });
    return v == null ? (dflt == null ? 0 : dflt) : v;
  }

  // ---------- state ----------
  function newRun(seed, heirloom) {
    const B = C().balance;
    const s = {
      v: 1, rs: (seed == null ? (Math.random() * 4294967296) : seed) | 0,
      day: 1, phase: 'court',
      gold: B.start.gold, food: B.start.food, troops: B.start.troops, loyalty: B.start.loyalty,
      slots: {}, flags: {}, seen: {}, mods: null, plan: null, court: [], ci: 0, last: null,
      starved: 0, perks: heirloom ? [heirloom] : [], stats: { yes: 0, no: 0, counter: 0, kills: 0, built: 0, lost: 0, promises: 0, betrayals: 0, deltas: { gold: 0, food: 0 } },
      lastBetrayal: -9, end: null, name: ''
    };
    C().lanes.forEach(l => { s.slots[l] = [null, null, null]; });
    s.name = pick(s, C().names.first) + ' ' + pick(s, C().names.by);
    startDay(s, true);
    return s;
  }

  function clampRes(s) {
    s.gold = Math.max(0, Math.round(s.gold));
    s.food = Math.max(0, Math.round(s.food));
    s.troops = Math.max(0, Math.round(s.troops));
    s.loyalty = Math.max(0, Math.min(C().balance.loyaltyMax, Math.round(s.loyalty)));
  }
  function applyFx(s, fx) {
    const before = {}; RES.forEach(r => (before[r] = s[r]));
    RES.forEach(r => { if (fx && typeof fx[r] === 'number') s[r] += fx[r]; });
    clampRes(s);
    const d = {}; RES.forEach(r => { const v = s[r] - before[r]; if (v) d[r] = v; });
    if (d.gold) s.stats.deltas.gold += d.gold;
    if (d.food) s.stats.deltas.food += d.food;
    return d;
  }

  // ---------- flags (promises) ----------
  function setFlag(s, id) {
    const def = P().FLAGS[id];
    if (!def || s.flags[id]) return;
    s.flags[id] = { due: s.day + rint(s, def.due[0], def.due[1]) };
  }
  function resolveOutcome(def, s) {
    let r = rnd(s), acc = 0;
    for (const o of def.outcomes) { acc += o.p; if (r < acc) return o; }
    return def.outcomes[def.outcomes.length - 1];
  }

  // ---------- dawn + court queue ----------
  function startDay(s, first) {
    const B = C().balance, news = [];
    s.mods = { ally: 0, towerMult: 1, keepHp: 0, raids: [], betrayal: false };
    if (!first) {
      const before = {}; RES.forEach(r => (before[r] = s[r]));
      // income
      s.gold += B.incomeGoldBase + Math.floor(s.loyalty / B.incomeGoldPerLoyalty) + perk(s, 'goldDay');
      s.food += B.incomeFood + perk(s, 'foodDay');
      s.troops += perk(s, 'troopsDay'); s.loyalty += perk(s, 'loyDay');
      C().lanes.forEach(l => s.slots[l].forEach(b => {
        if (!b) return;
        if (b.type === 'barracks') s.troops += C().buildings.barracks.troopsPerDay;
        if (b.type === 'granary') s.food += C().buildings.granary.foodPerDay;
      }));
      // eating
      const eat = Math.ceil((B.eatBase + Math.ceil(s.troops * B.eatPerTroop)) * perk(s, 'eatMult', 1));
      let text = 'Dawn. The keep eats ' + eat + ' food.';
      s.food -= eat;
      if (s.food < 0) {
        s.food = 0; s.starved++;
        s.loyalty -= B.starveLoyalty; s.troops -= B.starveTroops;
        text += ' There is not enough. People go hungry, and notice.';
      } else s.starved = 0;
      clampRes(s);
      const d = {}; RES.forEach(r => { const v = s[r] - before[r]; if (v) d[r] = v; });
      news.push({ t: 'news', title: 'Dawn of day ' + s.day, text, d });
    }
    // promises coming due
    Object.keys(s.flags).forEach(id => {
      if (s.flags[id].due > s.day) return;
      const def = P().FLAGS[id], o = resolveOutcome(def, s);
      delete s.flags[id];
      const d = applyFx(s, o.fx);
      if (o.set) setFlag(s, o.set);
      if (o.betrayal) { s.lastBetrayal = s.day; s.stats.betrayals++; s.mods.betrayal = true; }
      if (o.night) {
        if (o.night.ally) s.mods.ally += o.night.ally;
        if (o.night.towerMult) s.mods.towerMult *= o.night.towerMult;
        if (o.night.keepHp) s.mods.keepHp += o.night.keepHp;
        (o.night.raid || []).forEach(r => s.mods.raids.push({ type: r.type, n: r.n, lane: r.lane || pick(s, C().lanes), tag: id }));
      }
      news.push({ t: 'news', title: 'A promise comes due', text: o.text, d, flag: id });
    });
    if (checkEnd(s)) return;
    // standing decrees shape the night
    s.mods.towerMult *= perk(s, 'towerMult', 1); s.mods.keepHp += perk(s, 'keepHp'); s.mods.ally += perk(s, 'ally');
    makePlan(s);
    // petitions
    let n = rint(s, B.courtMin, B.courtMax);
    if (s.day === 7 || s.day === 14) n = 5;
    const ids = pickPetitions(s, n);
    const dec = [];
    if (HK.decrees.DECREE_DAYS.includes(s.day)) {
      const pool = HK.decrees.ORDER.filter(k => !s.perks.includes(k) && !(HK.decrees.DECREES[k].perks && HK.decrees.DECREES[k].perks.x));
      const opts = [];
      while (opts.length < 3 && pool.length) opts.push(pool.splice(Math.floor(rnd(s) * pool.length), 1)[0]);
      dec.push({ t: 'decree', opts });
    }
    s.court = news.concat(dec, ids.map(id => ({ t: 'pet', id })), [{ t: 'scout' }]);
    s.ci = 0; s.last = null; s.phase = 'court';
  }

  function eligible(s, relax) {
    const B = C().balance;
    return P().PETITIONS.filter(p => {
      if (s.day < p.minDay || s.day > p.maxDay) return false;
      if (p.requires && !s.flags[p.requires]) return false;
      if (p.unless && s.flags[p.unless]) return false;
      const seen = s.seen[p.id];
      if (seen && seen.today === s.day) return false;
      if (seen && s.day - seen.last < (relax ? 2 : B.repeatCooldown)) return false;
      return true;
    });
  }
  function pickPetitions(s, n) {
    const out = [];
    for (let i = 0; i < n; i++) {
      let pool = eligible(s, false).filter(p => !out.includes(p.id));
      if (!pool.length) pool = eligible(s, true).filter(p => !out.includes(p.id));
      if (!pool.length) pool = P().PETITIONS.filter(p => !p.requires && !out.includes(p.id));
      if (!pool.length) break;
      // fresh faces first, follow-ups favoured
      const w = pool.map(p => (s.seen[p.id] ? 1 : 3) * (p.requires ? 3 : 1) * (p.weight || 1));
      let r = rnd(s) * w.reduce((a, b) => a + b, 0), k = 0;
      while (k < pool.length - 1 && (r -= w[k]) > 0) k++;
      const p = pool[k];
      out.push(p.id);
      const sn = s.seen[p.id] || { count: 0, last: 0 };
      s.seen[p.id] = { count: sn.count + 1, last: s.day, today: s.day };
    }
    return out;
  }
  const petById = id => P().PETITIONS.find(p => p.id === id);

  // ---------- court ----------
  function currentItem(s) { return s.court[s.ci]; }
  function petText(s, p) {
    const sn = s.seen[p.id];
    if (sn && sn.count > 1) return p.again || ('Back again. Nothing has changed except the weather. ' + p.text);
    return p.text;
  }
  function choose(s, idx) {
    const it = currentItem(s), p = petById(it.id), ch = p.choices[idx];
    s.stats[ch.kind]++;
    const d = applyFx(s, ch.fx);
    if (ch.set) { setFlag(s, ch.set); s.stats.promises++; }
    if (ch.clear) delete s.flags[ch.clear];
    const bonus = {};
    if (ch.kind === 'yes' && perk(s, 'yesLoy')) bonus.loyalty = perk(s, 'yesLoy');
    if (ch.kind === 'no' && perk(s, 'noGold')) bonus.gold = perk(s, 'noGold');
    if (ch.kind === 'counter' && perk(s, 'counterGold')) bonus.gold = perk(s, 'counterGold');
    const bd = applyFx(s, bonus);
    Object.keys(bd).forEach(k => { d[k] = (d[k] || 0) + bd[k]; });
    s.last = { text: ch.res, d, idx };
    return s.last;
  }
  function takeDecree(s, id) {
    const dc = HK.decrees.DECREES[id];
    if (dc.perks) s.perks.push(id);
    const d = dc.fx ? applyFx(s, dc.fx) : {};
    s.last = { text: dc.name + ' is decreed.', d, idx: 0 };
    return s.last;
  }
  function nextCourt(s) {
    s.last = null;
    if (checkEnd(s)) return;
    s.ci++;
    if (s.ci >= s.court.length) s.phase = 'build';
  }
  function skipToBuild(s) { s.ci = s.court.length - 1; }

  // ---------- raid plan ----------
  function makePlan(s) {
    const W = C().waves, day = s.day, lanes = C().lanes;
    const count = t => { const w = W[t]; return day < w.from ? 0 : Math.floor(w.base + w.perDay * (day - w.from + 1)); };
    const total = { foot: count('foot'), rider: count('rider'), brute: count('brute') };
    const k = C().lanesByDay[day - 1];
    const shuffled = lanes.slice().sort(() => rnd(s) - 0.5);
    const chosen = shuffled.slice(0, k);
    const groups = chosen.map(l => ({ lane: l, foot: 0, rider: 0, brute: 0, boss: 0, hidden: false }));
    ['foot', 'rider', 'brute'].forEach(t => { for (let i = 0; i < total[t]; i++) groups[i % k][t]++; });
    if (day === W.bossDay) {
      const bl = pick(s, lanes);
      let g = groups.find(x => x.lane === bl) || groups[0];
      g.boss = 1;
      groups.forEach(x => { x.foot += Math.ceil(W.bossEscort.foot / 4); x.rider += Math.ceil(W.bossEscort.rider / 4); x.brute += Math.ceil(W.bossEscort.brute / 4); });
    }
    if (day >= 3 && k < 4 && rnd(s) < C().balance.scoutStrayChance) {
      const rest = lanes.filter(l => !chosen.includes(l));
      groups.push({ lane: pick(s, rest), foot: 2 + Math.floor(day / 4), rider: 0, brute: 0, boss: 0, hidden: true });
    }
    (s.mods.raids || []).forEach(r => {
      let g = groups.find(x => x.lane === r.lane && !x.hidden && !x.tag);
      if (!g) { g = { lane: r.lane, foot: 0, rider: 0, brute: 0, boss: 0, hidden: false, tag: r.tag }; groups.push(g); }
      g[r.type] += r.n;
    });
    s.plan = { groups };
  }
  function groupPower(g) { const E = C().enemies; return g.foot * E.foot.hp + g.rider * E.rider.hp + g.brute * E.brute.hp + g.boss * E.boss.hp; }
  function scoutReport(s) {
    const out = [];
    s.plan.groups.filter(g => !g.hidden).forEach(g => {
      const pw = groupPower(g);
      const size = g.boss ? 'a warhost behind a great banner' : pw < 120 ? 'a handful' : pw < 300 ? 'a band' : pw < 600 ? 'a warband' : 'a horde';
      const bits = [];
      if (g.rider) bits.push('hoofbeats');
      if (g.brute) bits.push('siege brutes');
      out.push({ lane: g.lane, size, bits, tag: g.tag, boss: !!g.boss });
    });
    return out;
  }

  // ---------- build ----------
  function canPlace(s, lane, slot, type) {
    const b = C().buildings[type];
    return !!b && !s.slots[lane][slot] && s.gold >= b.cost;
  }
  function place(s, lane, slot, type) {
    if (!canPlace(s, lane, slot, type)) return false;
    s.gold -= C().buildings[type].cost; s.stats.built++;
    s.slots[lane][slot] = { type, hp: C().buildings[type].hp };
    return true;
  }
  // a sensible default defence the player can accept or tweak
  function suggestBuild(s) {
    const lanes = s.plan.groups.filter(g => !g.hidden).map(g => g.lane), has = (l, t) => s.slots[l].some(b => b && b.type === t);
    let n = 0;
    const tryP = (l, i, t) => { if (place(s, l, i, t)) n++; };
    lanes.forEach(l => { if (!s.slots[l][0]) tryP(l, 0, 'wall'); });
    lanes.forEach(l => { if (!s.slots[l][2]) tryP(l, 2, 'tower'); });
    if (s.food < 40 || s.day % 2) C().lanes.filter(l => !lanes.includes(l)).some(l => { if (C().lanes.some(x => has(x, 'granary'))) return true; return [2, 1, 0].some(i => !s.slots[l][i] && place(s, l, i, 'granary') && ++n); });
    lanes.forEach(l => { if (!s.slots[l][1]) tryP(l, 1, 'tower'); });
    C().lanes.filter(l => !lanes.includes(l)).some(l => { if (C().lanes.some(x => has(x, 'barracks'))) return true; return [2, 1, 0].some(i => !s.slots[l][i] && place(s, l, i, 'barracks') && ++n); });
    lanes.forEach(l => { if (!s.slots[l][1]) tryP(l, 1, 'trap'); });
    return n;
  }
  function sell(s, lane, slot) {
    const b = s.slots[lane][slot]; if (!b) return false;
    s.gold += Math.floor(C().buildings[b.type].cost * C().balance.refund);
    s.slots[lane][slot] = null; return true;
  }

  // ---------- night resolution ----------
  function applyNightResult(s, r) {
    s.stats.kills += r.kills;
    s.troops = Math.max(0, s.troops - r.troopsLost);
    s.gold += Math.round(r.bounty * perk(s, 'bountyMult', 1));
    r.destroyed.forEach(d => { s.slots[d.lane][d.slot] = null; s.stats.lost++; });
    C().lanes.forEach(l => s.slots[l].forEach(b => { if (b) b.hp = C().buildings[b.type].hp; }));
    clampRes(s);
    s.nightReport = { won: r.won, kills: r.kills, troopsLost: r.troopsLost, bounty: r.bounty, lost: r.destroyed.length, day: s.day };
    if (!r.won) { endRun(s, s.mods.betrayal ? 'promise' : 'keep'); return; }
    if (s.day >= C().days) { endRun(s, 'victory'); return; }
    s.day++;
    startDay(s, false);
  }

  // ---------- end of run ----------
  function checkEnd(s) {
    const B = C().balance;
    if (s.phase === 'end') return true;
    const recent = s.day - s.lastBetrayal <= 2;
    if (s.loyalty <= 0) { endRun(s, recent ? 'promise' : 'revolt'); return true; }
    if (s.starved >= B.famineDays) { endRun(s, 'famine'); return true; }
    return false;
  }
  function score(s, win) {
    const k = C().balance.score;
    return Math.round((s.day - (win ? 0 : 1)) * k.day + s.stats.kills * k.kill + s.gold * k.gold + s.food * k.food + s.troops * k.troops + s.loyalty * k.loyalty + (win ? k.win : 0));
  }
  function endRun(s, cause) {
    const win = cause === 'victory';
    s.phase = 'end';
    s.end = { cause, win, day: s.day, score: score(s, win), name: s.name };
    s.end.epitaph = HK.epitaph ? HK.epitaph.make(s, s.end) : (win ? 'It held.' : 'It fell.');
  }

  HK.engine = { perk, takeDecree, suggestBuild, newRun, startDay, rnd, rint, pick, applyFx, choose, nextCourt, skipToBuild, currentItem, petById, petText, scoutReport, canPlace, place, sell, applyNightResult, checkEnd, endRun, groupPower, setFlag };
  if (typeof module !== 'undefined') module.exports = HK.engine;
})(typeof window !== 'undefined' ? window : globalThis);
