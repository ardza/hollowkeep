/* Hollowkeep: the night defense simulation (no DOM). Stepped, so the UI animates it and tests run it fast.
   Lane distance 100 = far away, 0 = the keep. Enemies walk inward; blockers (walls, towers...) stop them. */
(function (root) {
  'use strict';
  const HK = (root.HK = root.HK || {});

  function create(s, rndFn) {
    const C = HK.config, B = C.balance;
    const rnd = rndFn || (() => HK.engine.rnd(s));
    const N = {
      t: 0, done: false, won: false, kills: 0, bounty: 0, troopsLost: 0, lossAcc: 0,
      troops: s.troops, ally: s.mods.ally, towerMult: s.mods.towerMult,
      keepMax: B.keepHp + s.mods.keepHp, keepHp: B.keepHp + s.mods.keepHp,
      enemies: [], spawns: [], blds: [], destroyed: [], log: [],
      cd: { rally: 0, oil: 0 }, rallyT: 0, oilFx: null, nextId: 1
    };
    C.lanes.forEach(l => s.slots[l].forEach((b, i) => {
      if (!b) return;
      const def = C.buildings[b.type];
      N.blds.push({ lane: l, slot: i, type: b.type, pos: B.slotPos[i], hp: b.hp, max: def.hp, cd: Math.random() * 0 + 0.3 * i, charges: def.charges || 0, alive: true });
    }));
    // spawn schedule
    s.plan.groups.forEach(g => {
      const list = [];
      for (let i = 0; i < g.brute; i++) list.push('brute');
      for (let i = 0; i < g.foot; i++) list.push('foot');
      for (let i = 0; i < g.rider; i++) list.push('rider');
      if (g.boss) list.unshift('boss');
      const n = list.length;
      list.forEach((type, i) => {
        const base = type === 'boss' ? 1 : (i / Math.max(1, n)) * B.nightSpawnSpan;
        N.spawns.push({ t: base + rnd() * 2.5, lane: g.lane, type });
      });
    });
    N.spawns.sort((a, b) => a.t - b.t);
    N.total = N.spawns.length;
    return N;
  }

  function useAbility(N, name) {
    const A = HK.config.abilities;
    if (N.done || N.cd[name] > 0) return false;
    if (name === 'rally') { N.rallyT = A.rally.dur; N.cd.rally = A.rally.cd; N.log.push('rally'); return true; }
    if (name === 'oil') {
      let best = null, bc = 0;
      HK.config.lanes.forEach(l => {
        const c = N.enemies.filter(e => e.lane === l && e.pos <= A.oil.reach).length;
        if (c > bc) { bc = c; best = l; }
      });
      if (!best) return false;
      N.enemies.forEach(e => { if (e.lane === best && e.pos <= A.oil.reach) e.hp -= A.oil.dmg; });
      N.cd.oil = A.oil.cd; N.oilFx = { lane: best, t: 1.2 }; N.log.push('oil');
      reap(N);
      return true;
    }
    return false;
  }

  function reap(N) {
    const E = HK.config.enemies;
    N.enemies = N.enemies.filter(e => {
      if (e.hp > 0) return true;
      N.kills++; N.bounty += E[e.type].bounty; return false;
    });
  }

  function step(N, dt) {
    if (N.done) return;
    const C = HK.config, B = C.balance, E = C.enemies, A = C.abilities;
    N.t += dt;
    N.cd.rally = Math.max(0, N.cd.rally - dt); N.cd.oil = Math.max(0, N.cd.oil - dt);
    if (N.rallyT > 0) N.rallyT -= dt;
    if (N.oilFx) { N.oilFx.t -= dt; if (N.oilFx.t <= 0) N.oilFx = null; }
    const rally = N.rallyT > 0;

    // spawns
    while (N.spawns.length && N.spawns[0].t <= N.t) {
      const sp = N.spawns.shift(), d = E[sp.type];
      N.enemies.push({ id: N.nextId++, type: sp.type, lane: sp.lane, pos: 100, hp: d.hp, max: d.hp, atk: null });
    }

    // enemies move / attack
    let gate = [];
    for (const e of N.enemies) {
      const d = E[e.type];
      let blocker = null;
      for (const b of N.blds) {
        if (!b.alive || b.lane !== e.lane || !C.buildings[b.type].blocks || b.pos >= e.pos) continue;
        if (!blocker || b.pos > blocker.pos) blocker = b;
      }
      if (e.pos <= B.gatePos + 0.01) { gate.push(e); e.atk = null; continue; }
      if (blocker && e.pos - blocker.pos <= 1.8) {
        blocker.hp -= d.dmg * d.bMult * dt; e.atk = blocker;
        if (blocker.hp <= 0) { blocker.alive = false; N.destroyed.push({ lane: blocker.lane, slot: blocker.slot }); }
        continue;
      }
      e.atk = null;
      const old = e.pos;
      let np = old - d.speed * dt;
      if (blocker) np = Math.max(np, blocker.pos + 1.2);
      np = Math.max(np, B.gatePos);
      for (const b of N.blds) {
        if (b.type !== 'trap' || !b.alive || b.lane !== e.lane || b.charges <= 0) continue;
        if (old > b.pos && np <= b.pos) { b.charges--; e.hp -= C.buildings.trap.dmg * d.trapMult; }
      }
      e.pos = np;
      if (np <= B.gatePos + 0.01) gate.push(e);
    }

    // towers
    const tb = 1 + Math.min(B.troopBonusCap, (N.troops + N.ally) * B.troopBonusTower);
    const tm = tb * N.towerMult * (rally ? A.rally.towerMult : 1);
    for (const b of N.blds) {
      if (b.type !== 'tower' || !b.alive) continue;
      b.cd -= dt;
      if (b.cd > 0) continue;
      const def = C.buildings.tower;
      let tgt = null;
      for (const e of N.enemies) {
        if (e.lane !== b.lane || e.hp <= 0 || Math.abs(e.pos - b.pos) > def.range) continue;
        if (!tgt || e.pos < tgt.pos) tgt = e;
      }
      if (tgt) { tgt.hp -= def.dmg * tm * E[tgt.type].towerMult; b.cd = def.rate; b.shot = tgt; b.shotT = N.t; }
    }

    // the gate: soldiers vs enemies at the keep
    if (gate.length) {
      let power = (N.troops + N.ally) * B.troopDps * (rally ? A.rally.troopMult : 1) * dt;
      gate.sort((a, b) => a.hp - b.hp);
      for (const e of gate) { if (power <= 0) break; const h = Math.min(power, Math.max(0, e.hp)); e.hp -= h; power -= h; }
      let dmg = 0;
      for (const e of gate) if (e.hp > 0) dmg += E[e.type].dmg * dt;
      N.keepHp -= dmg * (rally ? 0.8 : 1);
      N.lossAcc += dmg * B.troopLossPerDamage * (rally ? A.rally.lossMult : 1);
      while (N.lossAcc >= 1 && N.troops > 0) { N.lossAcc -= 1; N.troops--; N.troopsLost++; }
      if (N.lossAcc >= 1) N.lossAcc = 0;
    }

    reap(N);
    if (N.keepHp <= 0) { N.done = true; N.won = false; N.keepHp = 0; }
    else if (!N.spawns.length && !N.enemies.length) { N.done = true; N.won = true; }
    else if (N.t > B.nightMaxTime) { N.done = true; N.won = N.keepHp > 0 && !N.enemies.length; if (!N.won) N.keepHp = 0; }
  }

  function result(N) {
    return { won: N.won, kills: N.kills, bounty: N.bounty, troopsLost: N.troopsLost, destroyed: N.destroyed, keepHp: N.keepHp };
  }

  HK.night = { create, step, useAbility, result };
  if (typeof module !== 'undefined') module.exports = HK.night;
})(typeof window !== 'undefined' ? window : globalThis);
