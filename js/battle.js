/* Mashup Mayhem: headless, deterministic real-time battle simulation + the AI opponent (HK.ai).
   No DOM, no sound. See docs/SPEC.md "HK.battle". */
(function (root) {
  'use strict';
  const HK = (root.HK = root.HK || {});
  const CARDS = () => HK.cards;

  // ---------- constants ----------
  const W = 360, H = 600, BASE_R = 40, BASE_HP = 4500;
  const BASES = { p: { x: 180, y: 548 }, e: { x: 180, y: 52 } };
  const ZONE = { p: { x0: 20, x1: 340, y0: 330, y1: 520 }, e: { x0: 20, x1: 340, y0: 80, y1: 270 } };
  const TURRET = { range: 150, dmg: 60, rate: 1.0 };
  const REGEN = 1 / 1.4, MAX_E = 10, START_E = 5, DOUBLE_AT = 60, SUDDEN = 30;
  const DEPLOY_T = 0.5, RETARGET = 0.3, AB_RETRY = 0.25, PROJ_SPEED = 330, MAX_UNITS_SIDE = 70, EVENT_CAP = 600;
  const SPELL_BASE_MULT = 0.35;
  const other = s => (s === 'p' ? 'e' : 'p');

  // ---------- rng (mulberry32) ----------
  function rngF(seed) {
    let s = (seed >>> 0) || 0x9e3779b9;
    return function () {
      s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const mult = v => { v = Number(v) || 0; return v >= 1 ? v : 1 + Math.max(0, v); };
  const nz = (v, d) => { v = Number(v); return isFinite(v) ? v : d; };

  // ---------- setup ----------
  function makeSide(B, side, o) {
    o = o || {};
    const C = CARDS();
    const deck = (o.deck || []).map(d => (typeof d === 'string' ? { id: d, level: 1 } : d))
      .filter(d => d && C.byId(d.id) && C.byId(d.id).type !== 'token')
      .map(d => ({ id: d.id, level: Math.max(1, Math.round(nz(d.level, 1))), cost: C.byId(d.id).cost }));
    // shuffle (deterministic)
    for (let i = deck.length - 1; i > 0; i--) { const j = Math.floor(B.rng() * (i + 1)); const t = deck[i]; deck[i] = deck[j]; deck[j] = t; }
    const hand = deck.slice(0, 4), queue = deck.slice(4);
    const lm = C.levelMult(Math.max(1, nz(o.baseLevel, 1)));
    const hpMult = nz(side === 'p' ? B.opts.myBaseHpMult : B.opts.foeBaseHpMult, 1) || 1;
    const max = Math.round(BASE_HP * lm * hpMult);
    const S = {
      side, name: o.name || (side === 'p' ? 'You' : 'Foe'), energy: START_E, hand, next: queue.length ? queue.shift() : null, queue,
      base: { isBase: true, side, x: BASES[side].x, y: BASES[side].y, r: BASE_R, hp: max, max, hitT: 99 },
      turretT: 0, turretDmg: TURRET.dmg * lm, ai: o.ai ? clamp(Math.round(nz(o.ai, 1)), 1, 10) : 0,
      aiS: null, plays: 0, spent: 0, wasted: 0
    };
    return S;
  }

  function create(opts) {
    opts = opts || {};
    const seed = nz(opts.seed, 1) | 0;
    const B = {
      t: 0, duration: nz(opts.duration, 180) || 180, phase: 'normal', units: [], zones: [], projectiles: [], over: false, result: null,
      events: [], recordEvents: !!opts.recordEvents, arena: opts.arena || 'cul_de_sac', opts, rng: rngF(seed ^ 0x5bd1e995), seed,
      nextUid: 1, kills: 0, lost: 0, stats: { abilities: {}, spells: {} }, _abCount: {}
    };
    B.me = makeSide(B, 'p', opts.me);
    B.foe = makeSide(B, 'e', opts.foe);
    if (!B.foe.ai && !(opts.foe && opts.foe.ai === 0)) B.foe.ai = 3;
    return B;
  }
  const sideObj = (B, s) => (s === 'p' ? B.me : B.foe);

  function ev(B, type, o) {
    if (!B.recordEvents || B.events.length >= EVENT_CAP) return;
    o.type = type; o.t = B.t; B.events.push(o);
  }

  // ---------- units ----------
  function radiusFor(c, token) { return clamp(Math.round(9 * (c.look ? c.look.size : 1) * (token ? 0.85 : 1)), 6, 16); }
  function spawnUnit(B, side, c, level, x, y, o) {
    o = o || {};
    const S = sideObj(B, side);
    let n = 0; for (let i = 0; i < B.units.length; i++) if (B.units[i].side === side) n++;
    if (n >= MAX_UNITS_SIDE) return null;
    const lm = CARDS().levelMult(level) * (o.statMult || 1);
    const ab = o.noAbility ? null : c.ability;
    const r = radiusFor(c, o.token);
    const u = {
      uid: B.nextUid++, id: c.id, side, x: clamp(x, r, W - r), y: clamp(y, r, H - r), r, hp: c.hp * lm, max: c.hp * lm, shield: 0,
      state: 'walk', face: side === 'p' ? -1 : 1, abCd: ab && ab.cd ? ab.cd : 0, abMax: ab && ab.cd ? ab.cd : 0, buffs: {}, hitT: 99,
      level, token: !!o.token, clone: !!o.clone,
      // internal
      c, ab, dmg: c.dmg * lm, rate: c.rate, range: c.range, speed: c.speed, splash: c.splash || 0, siege: c.targets === 'base',
      ranged: c.range > 40, atkT: c.rate * 0.3, tgt: null, retT: B.rng() * RETARGET, abRetry: 0, deployT: o.instant ? 0 : DEPLOY_T,
      stunT: 0, slowT: 0, slowPct: 0, rageT: 0, rageAtk: 1, rageSpd: 1, fearT: 0, fearX: 0, fearY: 0, tauntT: 0, tauntBy: null,
      shieldT: 0, auraAtk: 0, auraSpd: 0, revived: false, clones: 0, dead: false, mass: r * r * (c.role === 'tank' ? 2 : 1), S
    };
    B.units.push(u);
    ev(B, 'spawn', { uid: u.uid, id: u.id, side, x: u.x, y: u.y, token: u.token });
    return u;
  }
  function spawnGroup(B, side, c, level, x, y, n, o) {
    const out = [];
    if (n <= 1) { const u = spawnUnit(B, side, c, level, x, y, o); if (u) out.push(u); return out; }
    const rad = 10 + 3 * n;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + 0.4;
      const u = spawnUnit(B, side, c, level, x + Math.cos(a) * rad, y + Math.sin(a) * rad * 0.8, o);
      if (u) out.push(u);
    }
    return out;
  }

  const d2 = (a, b) => { const dx = a.x - b.x, dy = a.y - b.y; return dx * dx + dy * dy; };
  const dist = (a, b) => Math.sqrt(d2(a, b));
  const alive = u => u && (u.isBase ? u.hp > 0 : !u.dead && u.hp > 0);
  const inRange = (u, t) => dist(u, t) - t.r - u.r <= u.range + 2;

  // ---------- damage ----------
  function damageBase(B, S, amt, src) {
    if (B.over || amt <= 0 || !isFinite(amt)) return;
    const b = S.base;
    b.hp = Math.max(0, b.hp - amt); b.hitT = 0;
    ev(B, 'basehit', { side: S.side, dmg: Math.round(amt), x: b.x, y: b.y });
    if (B.phase === 'sudden') { finish(B, S.side === 'e' ? 'p' : 'e', 'sudden'); return; }
    if (b.hp <= 0) finish(B, other(S.side), 'base');
  }
  function damage(B, t, amt, src) {
    if (!(amt > 0) || !alive(t)) return 0;
    if (t.isBase) { damageBase(B, sideObj(B, t.side), amt, src); return amt; }
    let a = amt;
    if (t.shield > 0) { const s = Math.min(t.shield, a); t.shield -= s; a -= s; }
    t.hp -= a; t.hitT = 0;
    ev(B, 'hit', { x: t.x, y: t.y, dmg: Math.round(amt), uid: t.uid });
    if (src && src.ab && src.ab.kind === 'lifesteal' && !src.dead) {
      src.hp = Math.min(src.max, src.hp + amt * nz(src.ab.pct, 0.2));
      count(B, 'lifesteal');
    }
    return amt;
  }
  // area damage on enemies of `side` around (x,y); base included (scaled by baseMult)
  function areaDamage(B, side, x, y, r, amt, src, baseMult, stun) {
    const foe = other(side);
    let hits = 0;
    for (let i = 0; i < B.units.length; i++) {
      const e = B.units[i];
      if (e.side !== foe || e.dead) continue;
      const dx = e.x - x, dy = e.y - y, rr = r + e.r;
      if (dx * dx + dy * dy <= rr * rr) { damage(B, e, amt, src); if (stun) stunUnit(e, stun); hits++; }
    }
    if (baseMult) {
      const b = sideObj(B, foe).base, dx = b.x - x, dy = b.y - y, rr = r + b.r;
      if (dx * dx + dy * dy <= rr * rr) damage(B, b, amt * baseMult, src);
    }
    return hits;
  }
  function stunUnit(u, dur) { if (u.isBase || u.dead) return; u.stunT = Math.max(u.stunT, nz(dur, 0)); u.atkT = Math.max(u.atkT, u.rate * 0.3); }

  function attackDmg(u) { return u.dmg * (1 + u.auraAtk) * u.rageAtk; }

  function hit(B, u, t, dmg) {
    if (u.splash > 0) {
      if (u.siege) { damage(B, t, dmg, u); return; }
      areaDamage(B, u.side, t.x, t.y, u.splash, dmg, u, t.isBase ? 1 : 0);
      if (t.isBase) return;
      // splash radius may miss the base even when the target is the base: handled above by baseMult
    } else damage(B, t, dmg, u);
  }

  function shoot(B, u, t, dmg, kind, opt) {
    B.projectiles.push({ x: u.x, y: u.y - u.r * 0.6, tx: t.x, ty: t.y, kind: kind || u.c.proj || 'bolt', t: 0, tgt: t, dmg, src: u, side: u.side,
      splash: opt && opt.nosplash ? 0 : u.splash, siege: u.siege, spd: (opt && opt.spd) || PROJ_SPEED });
  }

  // ---------- targeting ----------
  function aggroOf(u) { return u.ranged ? u.range + 40 : 120; }
  function findTarget(B, u) {
    const foe = sideObj(B, other(u.side));
    if (u.tauntT > 0 && alive(u.tauntBy)) return u.tauntBy;
    if (u.siege) return foe.base;
    const ag = aggroOf(u);
    let best = null, bd = Infinity;
    for (let i = 0; i < B.units.length; i++) {
      const e = B.units[i];
      if (e.side === u.side || e.dead) continue;
      const d = dist(u, e) - e.r;
      if (d <= ag && d < bd) { bd = d; best = e; }
    }
    return best || foe.base;
  }

  // ---------- abilities ----------
  function count(B, kind) { B._abCount[kind] = (B._abCount[kind] || 0) + 1; }
  function enemiesWithin(B, u, r, out) {
    out.length = 0;
    for (let i = 0; i < B.units.length; i++) {
      const e = B.units[i];
      if (e.side === u.side || e.dead) continue;
      const rr = r + e.r;
      if (d2(u, e) <= rr * rr) out.push(e);
    }
    return out;
  }
  function alliesWithin(B, u, r, out, self) {
    out.length = 0;
    for (let i = 0; i < B.units.length; i++) {
      const e = B.units[i];
      if (e.side !== u.side || e.dead || (!self && e === u)) continue;
      const rr = r + e.r;
      if (d2(u, e) <= rr * rr) out.push(e);
    }
    return out;
  }
  const tmpA = [], tmpB = [];
  function nearestEnemy(B, u, maxD) {
    let best = null, bd = maxD;
    for (let i = 0; i < B.units.length; i++) {
      const e = B.units[i];
      if (e.side === u.side || e.dead) continue;
      const d = dist(u, e) - e.r;
      if (d < bd) { bd = d; best = e; }
    }
    return best;
  }

  function tryAbility(B, u) {
    const a = u.ab, k = a.kind, lm = 1;
    const foeS = sideObj(B, other(u.side)), fb = foeS.base;
    let r = nz(a.r, 70), done = false, er = r;
    switch (k) {
      case 'taunt': {
        enemiesWithin(B, u, r, tmpA);
        if (!tmpA.length) break;
        for (const e of tmpA) { e.tauntBy = u; e.tauntT = nz(a.dur, 3); e.tgt = u; }
        done = true; break;
      }
      case 'charge': {
        const dd = nz(a.dist, 60);
        let t = u.siege ? fb : (alive(u.tgt) && !u.tgt.isBase && dist(u, u.tgt) - u.tgt.r <= dd + u.range + 30 ? u.tgt : nearestEnemy(B, u, dd + u.range + 30));
        if (!t && dist(u, fb) - fb.r <= dd + u.range + 20) t = fb;
        if (!t) break;
        if (u.siege && dist(u, fb) - fb.r > dd + u.range + 20) break;
        const d = dist(u, t), gap = d - t.r - u.r - u.range * 0.5;
        if (gap > 0 && d > 0) { const m = Math.min(dd, gap); u.x += (t.x - u.x) / d * m; u.y += (t.y - u.y) / d * m; }
        if (inRange(u, t)) {
          damage(B, t, attackDmg(u) * nz(a.dmgMult, 1.5), u);
          if (a.stun) stunUnit(t, a.stun);
          u.atkT = u.rate * 0.5;
        }
        u.tgt = t; er = dd; done = true; break;
      }
      case 'heal': {
        alliesWithin(B, u, r, tmpA, true);
        if (!tmpA.some(e => e.hp < e.max * 0.85)) break;
        for (const e of tmpA) e.hp = Math.min(e.max, e.hp + e.max * nz(a.amt, 0.2));
        done = true; break;
      }
      case 'shield': {
        const threat = nearestEnemy(B, u, 170) || u.hp < u.max * 0.9 || dist(u, fb) < 200;
        if (!threat) break;
        if (a.self || !a.r) tmpA.length = 0, tmpA.push(u); else alliesWithin(B, u, r, tmpA, true);
        for (const e of tmpA) { e.shield = Math.max(e.shield, e.max * nz(a.amt, 0.25)); e.shieldT = Math.max(e.shieldT, nz(a.dur, 4)); }
        done = true; break;
      }
      case 'stomp': {
        enemiesWithin(B, u, r, tmpA);
        const baseNear = dist(u, fb) - fb.r <= r;
        if (!tmpA.length && !baseNear) break;
        areaDamage(B, u.side, u.x, u.y, r, attackDmg(u) * nz(a.dmgMult, 1.5), u, 1, a.stun ? nz(a.stun, 0.5) : 0);
        done = true; break;
      }
      case 'summon': {
        const tok = CARDS().token(a.token);
        const n = clamp(Math.round(nz(a.n, 1)), 1, 8);
        spawnGroup(B, u.side, tok, u.level, u.x, u.y + (u.side === 'p' ? -6 : 6), n, { token: true, instant: true });
        er = 30; done = true; break;
      }
      case 'rage': {
        const engaged = u.state === 'attack' || (alive(u.tgt) && dist(u, u.tgt) - u.tgt.r < aggroOf(u));
        if (!engaged) break;
        u.rageT = nz(a.dur, 4); u.rageAtk = mult(a.atk || 1.5); u.rageSpd = a.spd ? mult(a.spd) : 1;
        er = u.r + 6; done = true; break;
      }
      case 'slow': {
        enemiesWithin(B, u, r, tmpA);
        if (!tmpA.length) break;
        for (const e of tmpA) { e.slowT = Math.max(e.slowT, nz(a.dur, 3)); e.slowPct = Math.max(e.slowPct, clamp(nz(a.pct, 0.3), 0, 0.9)); }
        done = true; break;
      }
      case 'volley': {
        const rg = u.range + 10;
        enemiesWithin(B, u, rg, tmpA);
        const n = clamp(Math.round(nz(a.n, 3)), 1, 12);
        const dm = attackDmg(u) * nz(a.dmgMult, 1);
        if (tmpA.length) {
          tmpA.sort((p, q) => d2(u, p) - d2(u, q));
          for (let i = 0; i < n; i++) shoot(B, u, tmpA[i % tmpA.length], dm, null, { nosplash: true });
        } else if (dist(u, fb) - fb.r <= rg) { for (let i = 0; i < n; i++) shoot(B, u, fb, dm, null, { nosplash: true }); }
        else break;
        er = rg; done = true; break;
      }
      case 'snipe': {
        const rg = u.range * nz(a.rangeMult, 1.5);
        enemiesWithin(B, u, rg, tmpA);
        let t = null;
        for (const e of tmpA) if (!t || e.hp > t.hp) t = e;
        if (!t && dist(u, fb) - fb.r <= rg) t = fb;
        if (!t) break;
        shoot(B, u, t, attackDmg(u) * nz(a.dmgMult, 2), 'bolt', { nosplash: true, spd: 600 });
        er = rg; done = true; break;
      }
      case 'blink': {
        if (u.state !== 'walk') break;
        const dd = nz(a.dist, 80), dir = u.side === 'p' ? -1 : 1;
        const e = nearestEnemy(B, u, dd);
        let nx, ny;
        if (e) { nx = e.x; ny = e.y + dir * (e.r + u.r + 4); }
        else {
          const dx = fb.x - u.x, dy = fb.y - u.y, d = Math.sqrt(dx * dx + dy * dy) || 1;
          const m = Math.min(dd, d - fb.r - u.r - u.range * 0.5);
          if (m < 20) break;
          nx = u.x + dx / d * m; ny = u.y + dy / d * m;
        }
        ev(B, 'ability', { uid: u.uid, id: u.id, kind: 'blinkout', x: u.x, y: u.y, r: u.r + 6 });
        u.x = clamp(nx, u.r, W - u.r); u.y = clamp(ny, u.r, H - u.r); u.tgt = e || fb; u.retT = RETARGET;
        er = u.r + 6; done = true; break;
      }
      case 'stun': {
        const t = u.tgt;
        if (u.state !== 'attack' || !alive(t) || t.isBase) break;
        stunUnit(t, nz(a.dur, 1));
        er = u.r + 6; done = true; break;
      }
      case 'freeze': {
        enemiesWithin(B, u, r, tmpA);
        if (!tmpA.length) break;
        for (const e of tmpA) stunUnit(e, nz(a.dur, 1.5));
        done = true; break;
      }
      case 'energy': {
        u.S.energy = Math.min(MAX_E, u.S.energy + Math.round(nz(a.amt, 1)));
        er = u.r + 6; done = true; break;
      }
      case 'drain': {
        foeS.energy = Math.max(0, foeS.energy - Math.round(nz(a.amt, 1)));
        er = u.r + 6; done = true; break;
      }
      case 'clone': {
        if (u.clones >= 3) break;
        u.clones++;
        const f = clamp(nz(a.hpFrac, 0.5), 0.1, 1);
        const cu = spawnUnit(B, u.side, u.c, u.level, u.x + (B.rng() - 0.5) * 20, u.y - (u.side === 'p' ? 1 : -1) * (u.r + 4), { statMult: f, noAbility: true, clone: true, instant: true });
        if (cu) cu.r = Math.max(6, Math.round(u.r * 0.85));
        er = u.r + 10; done = true; break;
      }
      case 'fear': {
        enemiesWithin(B, u, r, tmpA);
        if (!tmpA.length) break;
        for (const e of tmpA) { e.fearT = Math.max(e.fearT, nz(a.dur, 2)); e.fearX = u.x; e.fearY = u.y; e.tgt = null; }
        done = true; break;
      }
      case 'pull': {
        enemiesWithin(B, u, r, tmpA);
        let any = false;
        for (const e of tmpA) {
          const d = dist(u, e), want = u.r + e.r + 6;
          if (d <= want + 4 || e.isBase) continue;
          const m = d - want;
          e.x += (u.x - e.x) / d * m; e.y += (u.y - e.y) / d * m; any = true;
        }
        if (!any) break;
        done = true; break;
      }
      default: return true; // passives never "trigger" here
    }
    if (done) {
      count(B, k);
      ev(B, 'ability', { uid: u.uid, id: u.id, kind: k, x: u.x, y: u.y, r: er });
    }
    return done;
  }

  // ---------- death ----------
  function cleanup(B) {
    let guard = 0, any = true;
    while (any && guard++ < 8) {
      any = false;
      for (let i = 0; i < B.units.length; i++) {
        const u = B.units[i];
        if (u.dead || u.hp > 0) continue;
        if (u.ab && u.ab.kind === 'revive' && !u.revived) {
          u.revived = true; u.hp = u.max * clamp(nz(u.ab.hpFrac, 0.5), 0.05, 1); u.shield = 0;
          u.stunT = 0; u.fearT = 0; u.deployT = 0.4; count(B, 'revive');
          ev(B, 'ability', { uid: u.uid, id: u.id, kind: 'revive', x: u.x, y: u.y, r: u.r + 10 });
          continue;
        }
        u.dead = true; any = true;
        if (u.side === 'e') B.kills++; else B.lost++;
        ev(B, 'die', { x: u.x, y: u.y, id: u.id, side: u.side, uid: u.uid });
        if (u.ab && u.ab.kind === 'explode') {
          const r = nz(u.ab.r, 50);
          count(B, 'explode');
          ev(B, 'ability', { uid: u.uid, id: u.id, kind: 'explode', x: u.x, y: u.y, r });
          areaDamage(B, u.side, u.x, u.y, r, u.dmg * nz(u.ab.dmgMult, 2), null, 1);
        }
      }
    }
    // compact
    let j = 0;
    for (let i = 0; i < B.units.length; i++) { const u = B.units[i]; if (!u.dead) B.units[j++] = u; }
    B.units.length = j;
  }

  // ---------- per-unit update ----------
  function updateUnit(B, u, dt) {
    u.hitT += dt;
    if (u.shieldT > 0) { u.shieldT -= dt; if (u.shieldT <= 0) u.shield = 0; }
    if (u.slowT > 0) { u.slowT -= dt; if (u.slowT <= 0) u.slowPct = 0; }
    if (u.rageT > 0) { u.rageT -= dt; if (u.rageT <= 0) { u.rageAtk = 1; u.rageSpd = 1; } }
    if (u.tauntT > 0) u.tauntT -= dt;
    if (u.fearT > 0) u.fearT -= dt;
    if (u.ab && u.abMax > 0 && u.abCd > 0) u.abCd = Math.max(0, u.abCd - dt);
    const bf = u.buffs;
    bf.stun = u.stunT > 0 ? u.stunT : 0; bf.slow = u.slowT > 0 ? u.slowT : 0; bf.rage = u.rageT > 0 ? u.rageT : 0;
    bf.fear = u.fearT > 0 ? u.fearT : 0; bf.taunted = u.tauntT > 0 ? u.tauntT : 0; bf.aura = u.auraAtk > 0 || u.auraSpd > 0;
    if (u.stunT > 0) { u.stunT -= dt; u.state = 'stun'; return; }
    if (u.deployT > 0) { u.deployT -= dt; u.state = 'walk'; return; }
    const slowF = 1 - u.slowPct;
    const spd = u.speed * slowF * (1 + u.auraSpd) * u.rageSpd;
    // fear: walk away, no attacks
    if (u.fearT > 0) {
      let dx = u.x - u.fearX, dy = u.y - u.fearY; const d = Math.sqrt(dx * dx + dy * dy) || 1;
      u.x += dx / d * spd * dt; u.y += dy / d * spd * dt; u.state = 'walk'; u.face = dy < 0 ? -1 : 1;
      return;
    }
    // active ability
    if (u.ab && u.abMax > 0 && u.abCd <= 0) {
      u.abRetry -= dt;
      if (u.abRetry <= 0) { if (tryAbility(B, u)) { u.abCd = u.abMax; u.abRetry = 0; } else u.abRetry = AB_RETRY; }
      if (B.over) return;
    }
    // target
    u.retT -= dt;
    let t = u.tgt;
    if (!alive(t)) { t = null; u.retT = 0; }
    if (u.tauntT > 0 && alive(u.tauntBy) && t !== u.tauntBy) { t = u.tauntBy; }
    else if (u.retT <= 0) {
      u.retT = RETARGET;
      if (!(t && !t.isBase && inRange(u, t))) t = findTarget(B, u);
    }
    if (!t) t = findTarget(B, u);
    u.tgt = t;
    if (inRange(u, t)) {
      u.state = 'attack';
      u.face = t.y < u.y ? -1 : 1;
      u.atkT -= dt * slowF * (1 + u.auraSpd * 0.5);
      if (u.atkT <= 0) {
        u.atkT += u.rate;
        if (u.atkT < 0) u.atkT = 0;
        const dm = attackDmg(u);
        if (u.ranged) shoot(B, u, t, dm);
        else hit(B, u, t, dm);
      }
    } else {
      u.state = 'walk';
      u.atkT = Math.max(u.atkT - dt, u.rate * 0.3);
      let dx = t.x - u.x, dy = t.y - u.y;
      if (t.isBase && Math.abs(dy) > 170) dx *= 0.3; // keep lanes: walk mostly straight until near the base
      const d = Math.sqrt(dx * dx + dy * dy) || 1;
      const gap = dist(u, t) - t.r - u.r - u.range;
      const m = Math.min(spd * dt, Math.max(0, gap));
      u.x += dx / d * m; u.y += dy / d * m;
      if (Math.abs(dy) > 0.5) u.face = dy < 0 ? -1 : 1;
    }
  }

  const sweep = [];
  function separate(B) {
    const us = B.units, n = us.length;
    // sort-and-sweep on y (insertion sort: the order barely changes between steps)
    sweep.length = n;
    for (let i = 0; i < n; i++) sweep[i] = us[i];
    for (let i = 1; i < n; i++) { const v = sweep[i]; let j = i - 1; while (j >= 0 && sweep[j].y > v.y) { sweep[j + 1] = sweep[j]; j--; } sweep[j + 1] = v; }
    for (let i = 0; i < n; i++) {
      const a = sweep[i];
      for (let j = i + 1; j < n; j++) {
        const b = sweep[j];
        let dy = b.y - a.y;
        if (dy > 30) break; // max r is 16: no overlap possible beyond this
        let dx = b.x - a.x;
        const rr = (a.r + b.r) * 0.92;
        if (dx > rr || dx < -rr || dy > rr) continue;
        let dd = dx * dx + dy * dy;
        if (dd >= rr * rr) continue;
        let d = Math.sqrt(dd);
        if (d < 0.01) { dx = ((a.uid * 7 + b.uid * 13) % 11) / 11 - 0.5 || 0.3; dy = 0.2; d = Math.sqrt(dx * dx + dy * dy); }
        const ov = (rr - d) * 0.5;
        const ma = a.mass * (a.state === 'attack' ? 3 : 1) * (a.deployT > 0 ? 2 : 1), mb = b.mass * (b.state === 'attack' ? 3 : 1) * (b.deployT > 0 ? 2 : 1);
        const fa = mb / (ma + mb), fb = ma / (ma + mb);
        const nx = dx / d, ny = dy / d;
        a.x -= nx * ov * 2 * fa; a.y -= ny * ov * 2 * fa;
        b.x += nx * ov * 2 * fb; b.y += ny * ov * 2 * fb;
        // sidestep: allies walking the same way slide sideways rather than queueing into a single blob
        if (a.side === b.side && a.state === 'walk' && b.state === 'walk') {
          const s = (a.x < b.x ? -1 : 1) * ov * 0.3;
          a.x += s; b.x -= s;
        }
      }
    }
    const b1 = B.me.base, b2 = B.foe.base;
    for (let i = 0; i < n; i++) {
      const u = us[i];
      pushOut(u, b1, -1); pushOut(u, b2, 1);
      u.x = clamp(u.x, u.r, W - u.r); u.y = clamp(u.y, u.r, H - u.r);
    }
  }
  function pushOut(u, b, dir) {
    const dx = u.x - b.x, dy = u.y - b.y, rr = b.r + u.r * 0.6, dd = dx * dx + dy * dy;
    if (dd < rr * rr) { const d = Math.sqrt(dd) || 1; u.x = b.x + dx / d * rr; u.y = b.y + (dd ? dy / d : dir) * rr; }
  }

  function updateAuras(B, dt) {
    const us = B.units;
    for (let i = 0; i < us.length; i++) { us[i].auraAtk = 0; us[i].auraSpd = 0; }
    for (let i = 0; i < us.length; i++) {
      const a = us[i];
      if (!a.ab || a.ab.kind !== 'aura' || a.dead || a.stunT > 0) continue;
      const r = nz(a.ab.r, 80), atk = nz(a.ab.atk, 0), sp = nz(a.ab.spd, 0), rg = nz(a.ab.regen, 0);
      let n = 0;
      for (let j = 0; j < us.length; j++) {
        const b = us[j];
        if (b === a || b.side !== a.side || b.dead) continue;
        const rr = r + b.r;
        if (d2(a, b) > rr * rr) continue;
        if (atk > b.auraAtk) b.auraAtk = atk;
        if (sp > b.auraSpd) b.auraSpd = sp;
        if (rg > 0 && b.hp < b.max) b.hp = Math.min(b.max, b.hp + rg * b.max * dt);
        n++;
      }
      if (n) { a._auraT = (a._auraT || 0) + dt; if (a._auraT >= 1) { a._auraT = 0; count(B, 'aura'); } }
    }
  }

  function updateProjectiles(B, dt) {
    const ps = B.projectiles;
    let j = 0;
    for (let i = 0; i < ps.length; i++) {
      const p = ps[i];
      p.t += dt;
      if (alive(p.tgt)) { p.tx = p.tgt.x; p.ty = p.tgt.y; }
      const dx = p.tx - p.x, dy = p.ty - p.y, d = Math.sqrt(dx * dx + dy * dy), m = p.spd * dt;
      if (d <= m + 2 || p.t > 3) {
        p.x = p.tx; p.y = p.ty;
        if (p.splash > 0 && !p.siege) areaDamage(B, p.side, p.tx, p.ty, p.splash, p.dmg, p.src && !p.src.dead ? p.src : null, p.tgt && p.tgt.isBase ? 1 : 0);
        else if (alive(p.tgt)) damage(B, p.tgt, p.dmg, p.src && !p.src.dead ? p.src : null);
        if (B.over) { ps.length = 0; return; }
        continue;
      }
      p.x += dx / d * m; p.y += dy / d * m;
      ps[j++] = p;
    }
    ps.length = j;
  }

  function updateTurrets(B, dt) {
    for (const S of [B.me, B.foe]) {
      if (S.base.hp <= 0) continue;
      S.turretT -= dt;
      if (S.turretT > 0) continue;
      let best = null, bd = Infinity;
      for (let i = 0; i < B.units.length; i++) {
        const u = B.units[i];
        if (u.side === S.side || u.dead) continue;
        const d = dist(u, S.base) - u.r;
        if (d <= TURRET.range && d < bd) { bd = d; best = u; }
      }
      if (best) {
        S.turretT = TURRET.rate;
        B.projectiles.push({ x: S.base.x, y: S.base.y + (S.side === 'p' ? -20 : 20), tx: best.x, ty: best.y, kind: 'bullet', t: 0, tgt: best, dmg: S.turretDmg,
          src: null, side: S.side, splash: 0, siege: false, spd: 420, turret: true });
      } else S.turretT = 0.1;
    }
  }

  function updateZones(B, dt) {
    const zs = B.zones;
    let j = 0;
    for (let i = 0; i < zs.length; i++) {
      const z = zs[i];
      z.t += dt;
      const sp = z.spell;
      if (z.pending && z.t >= z.dur) { // delayed impact (meteor)
        z.pending = false; applySpellNow(B, z.side, sp, z.level, z.x, z.y);
        continue;
      }
      if (sp && !z.pending && z.t <= z.dur) {
        if (sp.kind === 'slow') {
          for (const e of B.units) if (e.side !== z.side && !e.dead && d2(e, z) <= (z.r + e.r) * (z.r + e.r)) { e.slowT = Math.max(e.slowT, 0.15); e.slowPct = Math.max(e.slowPct, nz(sp.pct, 0.4)); }
        } else if (sp.kind === 'rage') {
          for (const e of B.units) if (e.side === z.side && !e.dead && d2(e, z) <= (z.r + e.r) * (z.r + e.r)) { e.rageT = Math.max(e.rageT, 0.15); e.rageAtk = Math.max(e.rageAtk, mult(sp.atk)); e.rageSpd = Math.max(e.rageSpd, mult(sp.spd)); }
        } else if (sp.kind === 'poison') {
          z.tick = (z.tick || 0) + dt;
          if (z.tick >= 0.5) { z.tick -= 0.5; areaDamage(B, z.side, z.x, z.y, z.r, nz(sp.dps, 50) * 0.5 * CARDS().levelMult(z.level), null, SPELL_BASE_MULT); }
        }
      }
      if (z.t < z.dur) zs[j++] = z;
    }
    zs.length = j;
  }

  // ---------- spells ----------
  function castSpell(B, side, sp, level, x, y) {
    const r = nz(sp.r, 60);
    ev(B, 'spell', { id: sp.id, x, y, r, side, kind: sp.kind });
    B.stats.spells[sp.kind] = (B.stats.spells[sp.kind] || 0) + 1;
    if (sp.delay) { B.zones.push({ kind: sp.kind, icon: sp.icon, id: sp.id, x, y, r, t: 0, dur: sp.delay, side, spell: sp, level, pending: true }); return; }
    applySpellNow(B, side, sp, level, x, y);
  }
  function applySpellNow(B, side, sp, level, x, y) {
    const lm = CARDS().levelMult(level), r = nz(sp.r, 60), foe = other(side);
    let dur = 0.5;
    switch (sp.kind) {
      case 'aoe': areaDamage(B, side, x, y, r, nz(sp.dmg, 200) * lm, null, SPELL_BASE_MULT); break;
      case 'slow': if (sp.dmg) areaDamage(B, side, x, y, r, sp.dmg * lm, null, SPELL_BASE_MULT); dur = nz(sp.dur, 4); break;
      case 'heal':
        for (const e of B.units) if (e.side === side && !e.dead && d2(e, { x, y }) <= (r + e.r) * (r + e.r)) e.hp = Math.min(e.max, e.hp + e.max * nz(sp.amt, 0.3));
        dur = 0.8; break;
      case 'rage': dur = nz(sp.dur, 6); break;
      case 'freeze':
        for (const e of B.units) if (e.side === foe && !e.dead && d2(e, { x, y }) <= (r + e.r) * (r + e.r)) stunUnit(e, nz(sp.dur, 3));
        if (sp.dmg) areaDamage(B, side, x, y, r, sp.dmg * lm, null, SPELL_BASE_MULT);
        dur = nz(sp.dur, 3); break;
      case 'poison': dur = nz(sp.dur, 6); break;
      case 'summon': {
        const tok = CARDS().token(sp.token);
        spawnGroup(B, side, tok, level, x, y, clamp(nz(sp.n, 3), 1, 10), { token: true });
        break;
      }
      case 'knockback': {
        const dd = nz(sp.dist, 60);
        for (const e of B.units) {
          if (e.side !== foe || e.dead) continue;
          const dx = e.x - x, dy = e.y - y, d = Math.sqrt(dx * dx + dy * dy) || 0.01;
          if (d > r + e.r) continue;
          const nd = Math.max(0, d + dd);
          e.x = clamp(x + dx / d * nd, e.r, W - e.r); e.y = clamp(y + dy / d * nd, e.r, H - e.r);
          if (sp.stun) stunUnit(e, sp.stun);
          e.tgt = null; e.retT = 0;
        }
        if (sp.dmg) areaDamage(B, side, x, y, r, sp.dmg * lm, null, SPELL_BASE_MULT);
        break;
      }
    }
    B.zones.push({ kind: sp.kind, icon: sp.icon, id: sp.id, x, y, r, t: 0, dur, side, spell: sp, level, pending: false });
  }

  // ---------- playing cards ----------
  function canPlace(side, c, x, y) {
    if (c.type === 'spell') return x >= 0 && x <= W && y >= 0 && y <= H;
    const z = ZONE[side];
    return x >= z.x0 && x <= z.x1 && y >= z.y0 && y <= z.y1;
  }
  function playSide(B, side, i, x, y) {
    if (B.over) return { ok: false, reason: 'over' };
    const S = sideObj(B, side);
    const h = S.hand[i];
    if (!h) return { ok: false, reason: 'card' };
    const c = CARDS().byId(h.id);
    if (!c) return { ok: false, reason: 'card' };
    x = nz(x, NaN); y = nz(y, NaN);
    if (!isFinite(x) || !isFinite(y)) return { ok: false, reason: 'zone' };
    if (S.energy < c.cost) return { ok: false, reason: 'energy' };
    if (!canPlace(side, c, x, y)) return { ok: false, reason: 'zone' };
    S.energy -= c.cost; S.plays++; S.spent += c.cost;
    // cycle: played card to the back, next into the hand slot
    S.queue.push(h);
    S.hand[i] = S.next || S.queue.shift();
    S.next = S.queue.length ? S.queue.shift() : null;
    if (S.hand[i] === h && S.queue.length === 0 && S.hand.length > 1) { /* tiny decks: fine */ }
    ev(B, 'played', { side, id: c.id, x, y });
    if (c.type === 'spell') castSpell(B, side, c, h.level, x, y);
    else spawnGroup(B, side, c, h.level, x, y, c.count || 1, {});
    return { ok: true };
  }
  function play(B, i, x, y) { return playSide(B, 'p', i, x, y); }

  // ---------- match flow ----------
  function finish(B, winner, how) {
    if (B.over) return;
    B.over = true; B.phase = 'over';
    const won = winner === 'p';
    B.result = { won, how: winner ? how : 'loss', time: Math.round(B.t * 10) / 10, myHp: Math.round(B.me.base.hp), foeHp: Math.round(B.foe.base.hp),
      myMax: B.me.base.max, foeMax: B.foe.base.max, kills: B.kills, lost: B.lost, winner: winner || null };
    ev(B, 'over', { won, how: B.result.how });
  }

  function stepOnce(B, dt) {
    if (B.over) return;
    B.t += dt;
    const D = B.duration;
    if (B.phase === 'normal' && B.t >= D - DOUBLE_AT) { B.phase = 'double'; ev(B, 'double', {}); }
    if (B.t >= D && (B.phase === 'normal' || B.phase === 'double')) {
      const fm = B.me.base.hp / B.me.base.max, ff = B.foe.base.hp / B.foe.base.max;
      if (Math.abs(fm - ff) > 1e-9) { finish(B, fm > ff ? 'p' : 'e', 'time'); return; }
      B.phase = 'sudden'; ev(B, 'sudden', {});
    }
    if (B.phase === 'sudden' && B.t >= D + SUDDEN) { finish(B, null, 'loss'); return; }
    const regen = REGEN * (B.phase === 'normal' ? 1 : 2) * dt;
    B.me.energy = Math.min(MAX_E, B.me.energy + regen);
    B.foe.energy = Math.min(MAX_E, B.foe.energy + regen);
    B.me.base.hitT += dt; B.foe.base.hitT += dt;
    if (B.foe.ai) HK.ai.think(B, 'e', dt);
    if (B.me.ai) HK.ai.think(B, 'p', dt);
    updateAuras(B, dt);
    for (let i = 0; i < B.units.length; i++) { const u = B.units[i]; if (!u.dead) updateUnit(B, u, dt); if (B.over) return; }
    separate(B);
    updateProjectiles(B, dt); if (B.over) return;
    updateTurrets(B, dt);
    updateZones(B, dt); if (B.over) return;
    cleanup(B);
  }
  function step(B, dt) {
    dt = nz(dt, 0.05);
    if (dt <= 0 || B.over) return B;
    let n = Math.ceil(dt / 0.05 - 1e-9);
    const h = dt / n;
    while (n-- > 0 && !B.over) { stepOnce(B, h); if (B.over) cleanup(B); }
    return B;
  }
  function run(B, maxT, dt) { dt = dt || 0.05; const lim = (maxT || B.duration + SUDDEN + 5); while (!B.over && B.t < lim) step(B, dt); return B.result; }

  // ===================== AI =====================
  // Written in "local" coordinates: own base at the top (ly small). For side 'p' y is mirrored.
  const LY = (side, y) => (side === 'e' ? y : H - y);
  function cardInfo(c) {
    if (c.type === 'spell') {
      const dmgSpell = c.kind === 'aoe' || c.kind === 'poison' || c.kind === 'freeze' || c.kind === 'slow' || c.kind === 'knockback';
      return { spell: true, dmgSpell, buffSpell: c.kind === 'heal' || c.kind === 'rage', summon: c.kind === 'summon', value: c.cost * 300 };
    }
    const n = c.count || 1;
    const dps = c.dmg / c.rate * n, hp = c.hp * n;
    return { spell: false, unit: true, n, hp, dps, value: Math.sqrt(hp * dps), siege: c.targets === 'base', ranged: c.range > 40,
      tank: c.role === 'tank' || c.hp >= 900, splash: c.splash > 0, support: c.role === 'support' || c.role === 'ranged' };
  }
  const T = { thinkMin: 2, thinkMax: 9, thinkExp: 1.1, waste0: 0.6, wasteK: 0.06, notice0: 0.2, noticeK: 0.09 };
  function think(B, side, dt) {
    const S = sideObj(B, side), O = sideObj(B, other(side));
    const s = S.ai;
    if (!S.aiS) S.aiS = { t: 0.5 + B.rng() * 1.5, push: null, lane: B.rng() < 0.5 ? 100 : 260, holdT: 0 };
    const A = S.aiS;
    A.t -= dt;
    if (A.t > 0) return;
    // reaction delay: low skill thinks slowly
    A.t = (T.thinkMin + (T.thinkMax - T.thinkMin) * Math.pow(1 - (s - 1) / 9, T.thinkExp)) * (0.75 + B.rng() * 0.5);
    if (!S.hand.length) return;
    const C = CARDS();
    const ly = y => LY(side, y), wy = l => LY(side, l);
    const R = B.rng;
    const noise = (10 - s) * 7;
    // --- read the board ---
    const threats = [], mine = [];
    let threatHp = 0, closest = null;
    for (const u of B.units) {
      if (u.dead) continue;
      if (u.side === side) { mine.push(u); continue; }
      const l = ly(u.y);
      if (l < 330) { threats.push(u); threatHp += u.hp; if (!closest || l < ly(closest.y)) closest = u; }
    }
    const hand = S.hand.map((h, i) => ({ h, i, c: C.byId(h.id) })).filter(x => x.c);
    const afford = hand.filter(x => x.c.cost <= S.energy);
    const dbl = B.phase !== 'normal';
    const doPlay = (x, lx, lyv) => {
      const c = x.c;
      let px = lx + (R() - 0.5) * noise, py = lyv + (R() - 0.5) * noise;
      if (c.type !== 'spell') { px = clamp(px, 20, 340); py = clamp(py, 80, 270); }
      else { px = clamp(px, 0, W); py = clamp(py, 0, H); }
      const r = playSide(B, side, x.i, px, wy(py));
      if (r.ok) A.t = Math.max(A.t, 0.3 + (10 - s) * 0.08);
      return r.ok;
    };
    // --- low-skill waste: random play anywhere ---
    const waste = Math.max(0, T.waste0 - s * T.wasteK);
    if (afford.length && R() < waste) {
      const x = afford[Math.floor(R() * afford.length)];
      if (x.c.type === 'spell') {
        const t = B.units.filter(u => u.side !== side);
        const tt = t.length ? t[Math.floor(R() * t.length)] : O.base;
        S.wasted++;
        return void doPlay(x, tt.x, ly(tt.y));
      }
      return void doPlay(x, 40 + R() * 280, 100 + R() * 160);
    }
    // --- spells on clusters (>= 3) ---
    if (s >= 3) {
      const dmgSp = afford.filter(x => x.c.type === 'spell' && cardInfo(x.c).dmgSpell);
      if (dmgSp.length) {
        let best = null, bn = 0, bhp = 0;
        for (const u of B.units) {
          if (u.side === side || u.dead) continue;
          const r = nz(dmgSp[0].c.r, 60);
          let n = 0, hp = 0;
          for (const v of B.units) if (v.side !== side && !v.dead && d2(u, v) <= (r + v.r) * (r + v.r)) { n++; hp += v.hp; }
          if (n > bn || (n === bn && hp > bhp)) { bn = n; bhp = hp; best = u; }
        }
        const need = s >= 7 ? 3 : 3;
        if (best && bn >= need && bhp >= 250 * dmgSp[0].c.cost) {
          const lead = s >= 6 ? (best.side === 'p' ? -1 : 1) * best.speed * 0.4 * (best.state === 'walk' ? 1 : 0) : 0;
          if (doPlay(dmgSp[0], best.x, ly(best.y + lead))) return;
        }
      }
      const buffSp = afford.filter(x => x.c.type === 'spell' && cardInfo(x.c).buffSpell);
      if (buffSp.length) {
        let best = null, bn = 0;
        for (const u of mine) {
          if (u.state !== 'attack' && !(buffSp[0].c.kind === 'heal' && u.hp < u.max * 0.6)) continue;
          let n = 0;
          for (const v of mine) if (d2(u, v) <= 80 * 80 && (v.state === 'attack' || v.hp < v.max * 0.7)) n++;
          if (n > bn) { bn = n; best = u; }
        }
        if (best && bn >= 3) { if (doPlay(buffSp[0], best.x, ly(best.y))) return; }
      }
    }
    const units = afford.filter(x => x.c.type !== 'spell' || cardInfo(x.c).summon);
    // --- defend ---
    if (threats.length && closest && R() < T.notice0 + s * T.noticeK) {
      const cl = ly(closest.y);
      // high skill lets far threats walk into turret range first
      const urgent = cl < 230 || threatHp > 900 || s < 5;
      if (urgent && units.length) {
        const many = threats.filter(u => d2(u, closest) < 90 * 90).length;
        const bigOne = threats.reduce((m, u) => Math.max(m, u.max), 0) > 900;
        let pick = null, bs = -1e9;
        for (const x of units) {
          const ci = cardInfo(x.c);
          if (x.c.type === 'spell') { if (s >= 4 && many < 2) continue; }
          let sc;
          if (s <= 3) sc = R();
          else {
            sc = (ci.value || 300) / 100;
            if (ci.siege) sc -= 100;
            if (many >= 3 && (ci.splash || ci.n >= 3)) sc += 6;
            if (bigOne && (ci.dps > 90 || ci.n >= 3)) sc += 5;
            if (closest.ranged && !ci.ranged) sc += 2;
            // efficiency: cheapest card that does the job
            const enough = (ci.value || 300) >= Math.sqrt(threatHp * 40) * 0.6;
            sc += enough ? 8 - x.c.cost * (s >= 7 ? 1.2 : 0.6) : 0;
            sc += R() * (11 - s) * 0.5;
          }
          if (sc > bs) { bs = sc; pick = x; }
        }
        if (pick && !(s >= 4 && bs < -50)) {
          const ci = cardInfo(pick.c);
          let lx = closest.x, l;
          if (ci.ranged && !ci.tank) l = clamp(cl - 120, 85, 200);
          else l = clamp(cl - 45, 90, 255);
          if (s >= 7 && !ci.ranged) lx = clamp(closest.x + (closest.x < 180 ? 18 : -18), 30, 330); // pull slightly toward centre/turret
          if (doPlay(pick, lx, l)) return;
        }
      }
      if (s >= 6) return; // keep energy for defence while a threat is incoming
    }
    // --- attack / counter-push ---
    const pushers = mine.filter(u => ly(u.y) > 250 && !u.token);
    let laneX = A.lane;
    if (pushers.length && s >= 4) {
      let lhp = 0, rhp = 0;
      for (const u of pushers) { if (u.x < 180) lhp += u.hp; else rhp += u.hp; }
      laneX = lhp >= rhp ? 90 : 270;
      // support behind the push in its lane
      const sup = afford.filter(x => x.c.type !== 'spell' && !cardInfo(x.c).siege && (cardInfo(x.c).support || cardInfo(x.c).ranged || cardInfo(x.c).n > 1))
        .sort((a, b) => b.c.cost - a.c.cost);
      const lead = pushers.reduce((m, u) => (ly(u.y) > ly(m.y) ? u : m), pushers[0]);
      if (sup.length && S.energy >= sup[0].c.cost + (s >= 8 ? 1 : 0)) {
        if (doPlay(sup[0], laneX, clamp(ly(lead.y) - 70, 180, 270))) return;
      }
    }
    if (!afford.length) return;
    // saving for a big push at skill >= 5; never spend into nothing at high skill
    const saveTo = s >= 5 ? (dbl ? 7 : 7 + (s - 5) * 0.45) : 3 + R() * 5;
    if (S.energy < Math.min(MAX_E - 0.05, saveTo)) return;
    const pool = units.filter(x => x.c.type !== 'spell');
    if (!pool.length) {
      if (s <= 4 && afford.length) { const x = afford[0]; S.wasted++; return void doPlay(x, O.base.x, ly(O.base.y)); }
      return;
    }
    let pick;
    if (s >= 5) {
      // big push: tank or siege first, at the back of the chosen lane
      pick = pool.slice().sort((a, b) => {
        const ia = cardInfo(a.c), ib = cardInfo(b.c);
        const ka = (ia.tank ? 3 : 0) + (ia.siege ? 2 : 0) + a.c.cost * 0.3, kb = (ib.tank ? 3 : 0) + (ib.siege ? 2 : 0) + b.c.cost * 0.3;
        return kb - ka;
      })[0];
      if (s >= 7) A.lane = O.base.hp < O.base.max ? A.lane : (R() < 0.5 ? 90 : 270);
      const ci = cardInfo(pick.c);
      doPlay(pick, laneX, ci.tank || ci.siege ? 240 : 200);
    } else {
      pick = pool[Math.floor(R() * pool.length)];
      doPlay(pick, 40 + R() * 280, 140 + R() * 120);
    }
  }

  HK.ai = { think, cardInfo, tune: T };
  const api = { create, step, play, playSide, run, canPlace, ZONE, BASES, W, H, BASE_R, TURRET, SUDDEN,
    abilityCounts: B => B._abCount, _rng: rngF };
  HK.battle = api;
  if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
