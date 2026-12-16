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
      cd: { rally: 0, oil: 0 }, rallyT: 0, oilFx: null, nextId: 1,
      focus: null, squadLane: null, squadMove: 0, squadPos: null, squadN: 0, burns: [],
      recordEvents: false, events: [], keepAcc: 0
    };
    C.lanes.forEach(l => s.slots[l].forEach((b, i) => {
      if (!b) return;
      const def = C.buildings[b.type];
      N.blds.push({ lane: l, slot: i, type: b.type, pos: B.slotPos[i], hp: b.hp, max: def.hp, cd: Math.random() * 0 + 0.3 * i, charges: def.charges || 0, alive: true });
    }));
    // spawn schedule
    s.plan.groups.forEach((g, gi) => {
      const list = [];
      for (let i = 0; i < g.brute; i++) list.push('brute');
      for (let i = 0; i < g.foot; i++) list.push('foot');
      for (let i = 0; i < g.rider; i++) list.push('rider');
      if (g.boss) list.unshift('boss');
      const n = list.length;
      list.forEach((type, i) => {
        const base = type === 'boss' ? 1 : (i / Math.max(1, n)) * B.nightSpawnSpan;
        N.spawns.push({ t: base + rnd() * 2.5, lane: g.lane, type, g: gi });
      });
    });
    N.spawns.sort((a, b) => a.t - b.t);
    N.total = N.spawns.length;
    N.waveInfo = { total: N.total, byType: { foot: 0, rider: 0, brute: 0, boss: 0 }, lanes: [], groups: [] };
    N.spawns.forEach(sp => { N.waveInfo.byType[sp.type]++; });
    s.plan.groups.forEach(g => {
      if (N.waveInfo.lanes.indexOf(g.lane) < 0) N.waveInfo.lanes.push(g.lane);
      N.waveInfo.groups.push({ lane: g.lane, foot: g.foot || 0, rider: g.rider || 0, brute: g.brute || 0, boss: !!g.boss });
    });
    N.hornGroups = {};
    return N;
  }

  const MAX_EVENTS = 600, SQUAD_SHARE = 0.55, SQUAD_MOVE = 2.5, SQUAD_REACH = 65;
  const BURN_TIME = 3, BURN_DPS = 3, BURN_REACH = 45;
  function ev(N, o) { if (N.recordEvents && N.events.length < MAX_EVENTS) N.events.push(o); }
  // throttled hit event: accumulates damage per enemy and source, emits about 3 times a second
  function hitAcc(N, e, src, dmg) {
    if (!N.recordEvents || dmg <= 0) return;
    const a = e.acc || (e.acc = {});
    a[src] = (a[src] || 0) + dmg;
    if (a[src] >= 4 || (a[src] > 0 && N.t - (e['t' + src] || 0) > 0.35)) {
      ev(N, { type: 'hit', lane: e.lane, pos: e.pos, dmg: a[src], src, id: e.id });
      a[src] = 0; e['t' + src] = N.t;
    }
  }

  function setFocus(N, lane) {
    if (N.done) return false;
    if (lane && HK.config.lanes.indexOf(lane) < 0) return false;
    if (!lane) { N.focus = null; N.squadLane = null; N.squadMove = 0; return true; }
    if (N.focus === lane) return true;
    N.focus = lane; N.squadLane = lane; N.squadMove = SQUAD_MOVE;
    ev(N, { type: 'focus', lane });
    return true;
  }

  function useAbility(N, name, lane) {
    const A = HK.config.abilities;
    if (N.done || N.cd[name] > 0) return false;
    if (name === 'rally') { N.rallyT = A.rally.dur; N.cd.rally = A.rally.cd; N.log.push('rally'); ev(N, { type: 'rally' }); return true; }
    if (name === 'oil') {
      let best = null, bc = 0;
      if (lane && HK.config.lanes.indexOf(lane) >= 0) best = lane;
      else HK.config.lanes.forEach(l => {
        const c = N.enemies.filter(e => e.lane === l && e.pos <= A.oil.reach).length;
        if (c > bc) { bc = c; best = l; }
      });
      if (!best) return false;
      N.enemies.forEach(e => { if (e.lane === best && e.pos <= A.oil.reach) e.hp -= A.oil.dmg; });
      N.cd.oil = A.oil.cd; N.oilFx = { lane: best, t: 1.2 }; N.log.push('oil');
      N.burns.push({ lane: best, t: BURN_TIME });
      ev(N, { type: 'oil', lane: best });
      N.enemies.forEach(e => { if (e.lane === best && e.pos <= A.oil.reach) ev(N, { type: 'hit', lane: e.lane, pos: e.pos, dmg: A.oil.dmg, src: 'oil', id: e.id }); });
      reap(N);
      return true;
    }
    return false;
  }

  function reap(N) {
    const E = HK.config.enemies;
    N.enemies = N.enemies.filter(e => {
      if (e.hp > 0) return true;
      N.kills++; N.bounty += E[e.type].bounty;
      ev(N, { type: 'kill', lane: e.lane, pos: e.pos, kind: e.type, bounty: E[e.type].bounty });
      return false;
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
    if (N.squadMove > 0) N.squadMove = Math.max(0, N.squadMove - dt);
    if (N.burns.length) {
      for (const b of N.burns) {
        b.t -= dt;
        for (const e of N.enemies) if (e.lane === b.lane && e.pos <= BURN_REACH) { const x = BURN_DPS * dt; e.hp -= x; hitAcc(N, e, 'oil', x); }
      }
      N.burns = N.burns.filter(b => b.t > 0);
    }

    // spawns
    while (N.spawns.length && N.spawns[0].t <= N.t) {
      const sp = N.spawns.shift(), d = E[sp.type];
      N.enemies.push({ id: N.nextId++, type: sp.type, lane: sp.lane, pos: 100, hp: d.hp, max: d.hp, atk: null });
      if (N.recordEvents) {
        ev(N, { type: 'spawn', lane: sp.lane, kind: sp.type });
        if (sp.type === 'boss') ev(N, { type: 'boss', lane: sp.lane });
        else if (!N.hornGroups[sp.g]) { N.hornGroups[sp.g] = true; ev(N, { type: 'horn', lane: sp.lane, kind: sp.type }); }
      }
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
        if (N.recordEvents && (e.type === 'brute' || e.type === 'boss') && N.t - (e.smT || 0) > 1.1) { e.smT = N.t; ev(N, { type: 'smash', lane: e.lane, pos: blocker.pos, kind: e.type }); }
        if (blocker.hp <= 0) { blocker.alive = false; N.destroyed.push({ lane: blocker.lane, slot: blocker.slot }); ev(N, { type: 'bdestroyed', lane: blocker.lane, pos: blocker.pos, kind: blocker.type }); }
        continue;
      }
      e.atk = null;
      const old = e.pos;
      let np = old - d.speed * dt;
      if (blocker) np = Math.max(np, blocker.pos + 1.2);
      np = Math.max(np, B.gatePos);
      for (const b of N.blds) {
        if (b.type !== 'trap' || !b.alive || b.lane !== e.lane || b.charges <= 0) continue;
        if (old > b.pos && np <= b.pos) { b.charges--; const td = C.buildings.trap.dmg * d.trapMult; e.hp -= td; ev(N, { type: 'trap', lane: b.lane, pos: b.pos }); ev(N, { type: 'hit', lane: e.lane, pos: b.pos, dmg: td, src: 'trap', id: e.id }); }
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
      if (tgt) { const td = def.dmg * tm * E[tgt.type].towerMult; tgt.hp -= td; b.cd = def.rate; b.shot = tgt; b.shotT = N.t; ev(N, { type: 'hit', lane: tgt.lane, pos: tgt.pos, dmg: td, src: 'tower', id: tgt.id, from: b.pos }); }
    }

    // the squad (only when a lane is commanded): fights one lane anywhere within reach
    const total = N.troops + N.ally;
    const squadOn = !!N.focus;
    const squad = squadOn ? Math.floor(total * SQUAD_SHARE) : 0;
    N.squadN = squad; N.squadPos = null;
    if (squadOn && N.squadMove <= 0 && squad > 0) {
      const cand = N.enemies.filter(e => e.lane === N.squadLane && e.hp > 0 && e.pos <= SQUAD_REACH);
      if (cand.length) {
        let near = 1e9; for (const e of cand) if (e.pos < near) near = e.pos;
        N.squadPos = near;
        const cl = cand.filter(e => e.pos <= near + 4);
        let power = squad * B.troopDps * (rally ? A.rally.troopMult : 1) * dt;
        cl.sort((a, b) => a.hp - b.hp);
        for (const e of cl) { if (power <= 0) break; const h = Math.min(power, Math.max(0, e.hp)); e.hp -= h; power -= h; hitAcc(N, e, 'squad', h); }
        let sd = 0;
        for (const e of cl) if (e.hp > 0) sd += E[e.type].dmg * dt;
        N.lossAcc += sd * B.troopLossPerDamage * (rally ? A.rally.lossMult : 1);
      }
    }

    // the gate: soldiers vs enemies at the keep
    if (gate.length) {
      const gateTroops = squadOn ? total - squad : total;
      let power = gateTroops * B.troopDps * (rally ? A.rally.troopMult : 1) * dt;
      gate.sort((a, b) => a.hp - b.hp);
      for (const e of gate) { if (power <= 0) break; const h = Math.min(power, Math.max(0, e.hp)); e.hp -= h; power -= h; hitAcc(N, e, 'gate', h); }
      let dmg = 0;
      for (const e of gate) if (e.hp > 0) dmg += E[e.type].dmg * dt;
      N.keepHp -= dmg * (rally ? 0.8 : 1);
      N.lossAcc += dmg * B.troopLossPerDamage * (rally ? A.rally.lossMult : 1);
      if (N.recordEvents && dmg > 0) {
        N.keepAcc += dmg * (rally ? 0.8 : 1);
        if (N.keepAcc >= 2) { ev(N, { type: 'keephit', dmg: N.keepAcc }); N.keepAcc = 0; }
      }
    }
    while (N.lossAcc >= 1 && N.troops > 0) { N.lossAcc -= 1; N.troopsLost++; N.troops--; if (N.recordEvents) ev(N, { type: 'troopLost' }); }
    if (N.lossAcc >= 1) N.lossAcc = 0;

    reap(N);
    if (N.keepHp <= 0) { N.done = true; N.won = false; N.keepHp = 0; }
    else if (!N.spawns.length && !N.enemies.length) { N.done = true; N.won = true; }
    else if (N.t > B.nightMaxTime) { N.done = true; N.won = N.keepHp > 0 && !N.enemies.length; if (!N.won) N.keepHp = 0; }
  }

  function result(N) {
    return { won: N.won, kills: N.kills, bounty: N.bounty, troopsLost: N.troopsLost, destroyed: N.destroyed, keepHp: N.keepHp };
  }

  HK.night = { create, step, useAbility, setFocus, result, SQUAD_MOVE, SQUAD_REACH, BURN_TIME, BURN_REACH };
  if (typeof module !== 'undefined') module.exports = HK.night;
})(typeof window !== 'undefined' ? window : globalThis);
