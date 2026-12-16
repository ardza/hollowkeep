/* Hollowkeep: screens and input. Reads/writes the engine state `S`; saves after every action. */
(function (root) {
  'use strict';
  const HK = (root.HK = root.HK || {});
  const C = HK.config, E = HK.engine, A = HK.art, N = HK.night;
  const $ = s => document.querySelector(s);
  const main = $('#main'), hud = $('#hud');
  let S = null, meta = { best: 0, runs: 0, wins: 0, epitaphs: [], unlocked: [], milestones: [], heirloom: null, bestDay: 0 }, night = null, raf = 0, speed = 1, sheet = null;
  const KEY = 'hollowkeep.v1';

  // ---------- saving ----------
  function load() {
    try { const j = JSON.parse(localStorage.getItem(KEY) || 'null'); if (j) { meta = Object.assign(meta, j.meta || {}); S = j.run && j.run.v === 1 ? j.run : null; } } catch (e) { S = null; }
  }
  function save() { try { localStorage.setItem(KEY, JSON.stringify({ meta, run: S })); } catch (e) { /* private mode: play on */ } }

  // ---------- helpers ----------
  const esc = t => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  function deltas(d) {
    const ks = Object.keys(d || {});
    if (!ks.length) return '';
    return '<div class="deltas">' + ks.map(k => '<span class="d ' + (d[k] > 0 ? 'up' : 'dn') + '">' + C.resourceNames[k] + ' ' + (d[k] > 0 ? '+' : '') + d[k] + '</span>').join('') + '</div>';
  }
  function renderHud() {
    if (!S || S.phase === 'title') { hud.hidden = true; return; }
    hud.hidden = false;
    hud.innerHTML = '<span class="day">Day ' + Math.min(S.day, C.days) + '/' + C.days + '</span>' +
      C.resources.map(r => '<span class="chip ' + r + (warn(r) ? ' warn' : '') + '" title="' + C.resourceNames[r] + '"><i></i>' + S[r] + '</span>').join('');
  }
  const laneName = l => C.laneNames[l];
  function eatNow() { const B = C.balance; return Math.ceil((B.eatBase + Math.ceil(S.troops * B.eatPerTroop)) * E.perk(S, 'eatMult', 1)); }
  function warn(r) { return (r === 'food' && S.food < eatNow() * 1.5) || (r === 'loyalty' && S.loyalty < 25) || (r === 'troops' && S.troops < 6); }
  const ICON = { gold: 'Gold', food: 'Food', troops: 'Troops', loyalty: 'Loyalty' };
  function hints(c) {
    const f = c.fx || {}, out = Object.keys(f).filter(k => f[k]).map(k => '<span class="hint ' + k + '" title="' + ICON[k] + '"><i></i>' + (f[k] > 0 ? '▲' : '▼') + '</span>');
    if (c.set) out.push('<span class="hint promise" title="A promise">&#9993; promise</span>');
    return '<span class="hints">' + out.join('') + '</span>';
  }

  // ---------- render dispatcher ----------
  function render() {
    cancelAnimationFrame(raf);
    renderHud();
    if (!S) return title();
    if (S.phase === 'court') return court();
    if (S.phase === 'build') return build();
    if (S.phase === 'night') return nightScreen();
    if (S.phase === 'end') return endScreen();
  }
  function go() { save(); render(); main.scrollTop = 0; }

  // ---------- title ----------
  function title() {
    hud.hidden = true;
    main.innerHTML = '<div class="spacer"></div>' + '<div class="titleart"><svg viewBox="0 0 200 150" role="img" aria-label="A keep under a dark sky"><rect width="200" height="150" rx="14" fill="#10131a"/><circle cx="150" cy="34" r="14" fill="#d9d2b4"/><circle cx="156" cy="30" r="12" fill="#10131a"/><polygon points="0,150 0,110 40,90 80,105 120,85 160,100 200,88 200,150" fill="#1b2230"/><polygon points="0,150 0,125 50,112 100,126 150,114 200,124 200,150" fill="#141a14"/><polygon points="60,128 60,78 74,78 74,86 86,86 86,78 100,78 100,62 114,62 114,78 128,78 128,86 140,86 140,78 142,78 142,128" fill="#3a3f48"/><polygon points="60,128 60,78 74,78 74,86 86,86 86,128" fill="#4a505b"/><polygon points="94,128 94,106 101,98 108,106 108,128" fill="#0d1014"/><polygon points="100,62 100,40 126,48 100,54" fill="#c8493d"/><rect x="99" y="36" width="2" height="30" fill="#8b8f98"/><rect x="72" y="92" width="4" height="8" fill="#e0a040"/><rect x="124" y="92" width="4" height="8" fill="#e0a040"/></svg></div>' + '<h1>Hollowkeep</h1><p class="sub">Twenty days. A hungry keep. Several opinions about soup.</p>' +
      '<div class="card">Best score <b>' + meta.best + '</b> &middot; Reigns <b>' + meta.runs + '</b> &middot; Wins <b>' + meta.wins + '</b></div>' +
      heirloomPicker() + '<button class="btn primary" data-act="new">Begin a reign</button><div class="spacer"></div>' +
      '<p class="sub" style="font-size:13px">Judge by day, build, then hold the night. Sound is off. No timers in court.</p>';
  }

  function heirloomPicker() {
    if (!meta.unlocked.length) return '<div class="card past">Reach day 5, 10 or 15 (or win) to unlock heirlooms: decrees you can begin a reign with.</div>';
    const D = HK.decrees.DECREES;
    return '<div class="card"><b>Heirloom</b> <span class="title">(begin with a decree)</span><div class="sheet" style="margin-top:8px">' +
      ['<button class="btn' + (!meta.heirloom ? ' sel' : '') + '" data-act="heir" data-id="">None<small>Begin with nothing but doubt.</small></button>']
        .concat(meta.unlocked.map(id => '<button class="btn' + (meta.heirloom === id ? ' sel' : '') + '" data-act="heir" data-id="' + id + '"><b>' + D[id].name + '</b><small>' + D[id].text + '</small></button>')).join('') + '</div></div>';
  }

  function intro() {
    hud.hidden = true;
    main.innerHTML = '<h2>How to rule</h2>' +
      [['By day, hold court.', 'Petitioners want things. Yes, No or a Counter-offer. The arrows show which of your four numbers (gold, food, troops, loyalty) will move. Envelopes are promises: they come due later, for better or worse.'],
       ['Then build.', 'The scout names the lanes raiders will hit. Walls stall them, towers shoot them, traps hurt them. Barracks and granaries feed the keep. "Suggest a defence" does the sums for you.'],
       ['By night, command.', 'Tap a lane to send your soldier squad there. Pour the Oil on the busiest lane. Rally when it gets ugly. Do not let the keep fall.'],
       ['Do not starve, do not annoy everyone.', 'Famine, revolt, or a broken promise can end you as surely as raiders. Every fourth morning you issue a decree. Survive twenty nights.']]
        .map(x => '<div class="card"><b>' + x[0] + '</b><p style="margin:4px 0 0">' + x[1] + '</p></div>').join('') +
      '<button class="btn primary" data-act="begin">Take the throne</button>';
  }

  // ---------- court ----------
  function court() {
    const it = E.currentItem(S);
    if (!it) { S.phase = 'build'; return build(); }
    if (S.last && it.t === 'decree') return decreeResult();
    if (S.last && it.t === 'pet') return petitionResult(it);
    if (it.t === 'news') {
      main.innerHTML = '<div class="spacer"></div><div class="card"><h2>' + esc(it.title) + '</h2><p class="speech">' + esc(it.text) + '</p>' + deltas(it.d) + '</div><div class="spacer"></div><button class="btn primary" data-act="next">Continue</button>';
    } else if (it.t === 'decree') {
      const D = HK.decrees.DECREES;
      main.innerHTML = '<div class="card"><h2>Issue a Decree</h2><p class="speech">The keep waits for you to say something decisive. Choose one. It lasts the whole reign.</p></div><div class="choices" style="margin-top:0">' +
        it.opts.map(id => '<button class="btn decree" data-act="decree" data-id="' + id + '"><b>' + D[id].name + '</b><small>' + D[id].text + '</small></button>').join('') + '</div>';
    } else if (it.t === 'scout') {
      const rep = E.scoutReport(S), strays = S.plan.groups.some(g => g.hidden);
      main.innerHTML = '<div class="card"><h2>The Scout Returns</h2><p class="speech">"Raiders tonight. I counted them as best I could, while hiding."</p>' +
        rep.map(r => '<div class="lane"><b>' + laneName(r.lane) + '</b><span>' + esc(r.size) + (r.bits.length ? ', ' + r.bits.join(', ') : '') + (r.tag ? ' (familiar banners)' : '') + '</span></div>').join('') +
        '<p class="title">The scout is usually right. Usually.</p></div><div class="spacer"></div><button class="btn primary" data-act="next">To the ramparts</button>';
    } else {
      const p = E.petById(it.id);
      main.innerHTML = '<div class="portrait">' + A.portrait(p.look, p.tint, p.id) + '</div>' +
        '<div class="card"><div class="who">' + esc(p.who) + '</div><div class="title">' + esc(p.title) + '</div><p class="speech">' + esc(E.petText(S, p)) + '</p></div>' +
        '<div class="choices">' + p.choices.map((c, i) => '<button class="btn ' + c.kind + '" data-act="choose" data-i="' + i + '">' + esc(c.label) + hints(c) + '</button>').join('') + '</div>' +
        '<div class="sub" style="font-size:12px">Petitioner ' + (S.court.slice(0, S.ci + 1).filter(x => x.t === 'pet').length) + ' of ' + S.court.filter(x => x.t === 'pet').length + '</div>';
    }
  }
  function decreeResult() {
    main.innerHTML = '<div class="spacer"></div><div class="card"><h2>Decreed</h2><p class="speech">' + esc(S.last.text) + '</p>' + deltas(S.last.d) + '</div><div class="spacer"></div><button class="btn primary" data-act="next">Continue</button>';
  }
  function petitionResult(it) {
    const p = E.petById(it.id);
    main.innerHTML = '<div class="portrait">' + A.portrait(p.look, p.tint, p.id) + '</div>' +
      '<div class="card"><p class="speech">' + esc(S.last.text) + '</p>' + deltas(S.last.d) + '</div><div class="spacer"></div><button class="btn primary" data-act="next">Next</button>';
  }

  // ---------- build ----------
  const CX = 172, CY = 210, rOf = pos => pos * 1.9167 - 1.33;
  const DIR = { N: [0, -1], E: [1, 0], S: [0, 1], W: [-1, 0] };
  const slotXY = (l, i) => { const r = rOf(C.balance.slotPos[i]); return [CX + DIR[l][0] * r, CY + DIR[l][1] * r]; };
  // static scenery (seeded so it never shifts): trees, rocks, tufts
  function scenery(seed) {
    let q = seed >>> 0 || 7; const r = () => ((q = (q * 1664525 + 1013904223) >>> 0) / 4294967296);
    let out = '';
    for (let i = 0; i < 46; i++) {
      const x = 8 + r() * 328, y = 8 + r() * 404;
      if (Math.abs(x - CX) < 34 || Math.abs(y - CY) < 34) continue;           // keep lanes clear
      if (Math.hypot(x - CX, y - CY) < 50) continue;
      const k = r();
      if (k < 0.55) { const h = 12 + r() * 12; out += '<polygon points="' + x + ',' + (y - h) + ' ' + (x + h * 0.45) + ',' + y + ' ' + (x - h * 0.45) + ',' + y + '" fill="' + (r() < 0.5 ? '#1f3a2a' : '#25452f') + '"/><polygon points="' + x + ',' + (y - h) + ' ' + (x + h * 0.45) + ',' + y + ' ' + x + ',' + y + '" fill="#00000030"/><rect x="' + (x - 1.5) + '" y="' + y + '" width="3" height="4" fill="#3b2a20"/>'; }
      else if (k < 0.8) { const w = 5 + r() * 6; out += '<polygon points="' + (x - w) + ',' + y + ' ' + (x - w * 0.4) + ',' + (y - w * 0.8) + ' ' + (x + w * 0.5) + ',' + (y - w * 0.7) + ' ' + (x + w) + ',' + y + '" fill="#3a3f3c"/><polygon points="' + (x - w * 0.4) + ',' + (y - w * 0.8) + ' ' + (x + w * 0.5) + ',' + (y - w * 0.7) + ' ' + (x + w) + ',' + y + ' ' + x + ',' + y + '" fill="#2c312e"/>'; }
      else out += '<path d="M' + (x - 4) + ' ' + y + ' l2 -6 l2 6 m1 0 l2 -8 l2 8" stroke="#2f4a35" stroke-width="1.5" fill="none"/>';
    }
    return out;
  }
  function build() {
    const raided = {}; S.plan.groups.filter(g => !g.hidden).forEach(g => (raided[g.lane] = true));
    let svg = '<svg class="map" viewBox="0 0 344 420" role="img" aria-label="Map of the keep with four lanes"><rect width="344" height="420" rx="14" fill="#18211b"/>' + scenery(S.day * 977 + 13);
    C.lanes.forEach(l => {
      const [dx, dy] = DIR[l], horiz = dx !== 0;
      svg += horiz ? '<rect x="' + (dx > 0 ? CX : 0) + '" y="' + (CY - 24) + '" width="172" height="48" fill="' + (raided[l] ? '#4a2f2b' : '#3a3a30') + '"/>'
                   : '<rect x="' + (CX - 24) + '" y="' + (dy > 0 ? CY : 0) + '" width="48" height="210" fill="' + (raided[l] ? '#4a2f2b' : '#3a3a30') + '"/>';
      const ex = CX + dx * 160, ey = CY + dy * 190 * (horiz ? 0.9 : 1);
      const lx = horiz ? CX + dx * 164 : CX + 0, ly = horiz ? CY : (dy > 0 ? 412 : 12);
      svg += '<text x="' + (horiz ? CX + dx * 160 : CX + 30) + '" y="' + (horiz ? CY + 36 : ly + (dy > 0 ? -2 : 8)) + '" fill="' + (raided[l] ? '#e8786a' : '#6a706a') + '" font-size="13" font-weight="700" text-anchor="middle">' + (raided[l] ? '▲ ' : '') + l + '</text>';
    });
    svg += A.svgShapes(A.shapes.keep, CX - 30, CY - 30, 60);
    C.lanes.forEach(l => [0, 1, 2].forEach(i => {
      const [x, y] = slotXY(l, i), b = S.slots[l][i];
      svg += '<circle cx="' + x + '" cy="' + y + '" r="20" fill="#0d110f" stroke="' + (b ? '#8b8f98' : '#4a5048') + '" stroke-width="1.5" stroke-dasharray="' + (b ? '0' : '4 3') + '"/>';
      if (b) svg += A.svgShapes(A.shapes.buildings[b.type], x - 15, y - 15, 30);
      else svg += '<text x="' + x + '" y="' + (y + 6) + '" fill="#5d655c" font-size="20" text-anchor="middle">+</text>';
      svg += '<circle class="slot" data-act="slot" data-l="' + l + '" data-i="' + i + '" cx="' + x + '" cy="' + y + '" r="24" fill="transparent" style="cursor:pointer"/>';
    }));
    svg += '</svg>';
    let panel = '';
    if (sheet) {
      const b = S.slots[sheet.l][sheet.i];
      panel = '<div class="card sheet"><b>' + laneName(sheet.l) + ' lane, ' + ['outer', 'middle', 'inner'][sheet.i] + ' slot</b>' +
        (b ? '<button class="btn" data-act="sell"><b>Clear ' + C.buildings[b.type].name + '</b><small>Refund ' + Math.floor(C.buildings[b.type].cost * C.balance.refund) + ' gold</small></button>'
           : C.buildingOrder.map(t => { const d = C.buildings[t]; return '<button class="btn" data-act="place" data-t="' + t + '"' + (S.gold < d.cost ? ' disabled' : '') + '><b>' + d.name + ' &middot; ' + d.cost + ' gold</b><small>' + d.desc + '</small></button>'; }).join('')) +
        '<button class="btn center" data-act="closesheet">Close</button></div>';
    } else {
      const rep = E.scoutReport(S);
      panel = '<div class="card" style="font-size:14px"><b>Scout:</b> ' + rep.map(r => laneName(r.lane) + ' (' + r.size + (r.bits.length ? ', ' + r.bits.join(', ') : '') + ')').join('; ') + '.<br>Food ' + S.food + ' (eats ' + eatNow() + ' a day). Tap a slot to build; walls in front, towers behind.</div>';
    }
    main.innerHTML = svg + panel + '<div class="row"><button class="btn center" data-act="suggest">Suggest a defence</button><button class="btn primary" data-act="night">Begin the night</button></div>';
  }

  // ---------- night ----------
  function nightScreen() {
    if (S.nightDone) return nightReport();
    main.innerHTML = '<canvas id="cv" role="img" aria-label="The night defense"></canvas>' +
      '<div class="card" style="padding:8px 12px"><div class="row" style="align-items:center"><span id="kp" style="flex:1">Keep</span><span id="tr">Troops</span></div><div class="bar"><b id="kb"></b></div><div id="msg" class="title" style="margin-top:4px">Raiders approach.</div></div>' +
      '<div class="row"><button class="btn ab center" data-act="ab" data-n="rally"><span class="cdf" id="cd-rally"></span><span><b>Rally</b><small>Troops fight harder</small></span></button>' +
      '<button class="btn ab center" data-act="ab" data-n="oil"><span class="cdf" id="cd-oil"></span><span><b>Pour the Oil</b><small>Scalds the busiest lane</small></span></button></div>' +
      '<button class="btn center" data-act="speed" id="spd">Speed ×' + speed + '</button>';
    const cv = $('#cv'), dpr = Math.min(2, window.devicePixelRatio || 1), w = cv.clientWidth || 340;
    cv.width = w * dpr; cv.height = w * dpr * 420 / 344; cv.style.height = (w * 420 / 344) + 'px';
    const ctx = cv.getContext('2d'), k = cv.width / 344;
    night = N.create(S);
    let last = performance.now();
    const loop = now => {
      let dt = Math.min(0.1, (now - last) / 1000); last = now;
      let rem = dt * speed;
      while (rem > 0 && !night.done) { const d = Math.min(0.1, rem); N.step(night, d); rem -= d; }
      drawNight(ctx, k);
      hudNight();
      if (night.done) { finishNight(); return; }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
  }
  function hudNight() {
    const n = night; if (!n) return;
    const p = id => document.getElementById(id);
    p('kp').textContent = 'Keep ' + Math.max(0, Math.ceil(n.keepHp)) + '/' + n.keepMax;
    p('tr').textContent = 'Troops ' + (n.troops + n.ally);
    p('kb').style.width = Math.max(0, 100 * n.keepHp / n.keepMax) + '%';
    p('kb').style.background = n.keepHp < n.keepMax * 0.35 ? 'var(--danger)' : 'var(--food)';
    ['rally', 'oil'].forEach(a => { p('cd-' + a).style.width = (100 * n.cd[a] / C.abilities[a].cd) + '%'; });
    p('msg').textContent = n.total - n.spawns.length - n.kills > 0 ? 'Raiders on the field: ' + n.enemies.length + (n.spawns.length ? ' (more coming)' : '') : 'Raiders approach.';
  }
  function drawNight(ctx, k) {
    const n = night;
    ctx.setTransform(k, 0, 0, k, 0, 0);
    ctx.fillStyle = '#161d18'; ctx.fillRect(0, 0, 344, 420);
    C.lanes.forEach(l => {
      const [dx, dy] = DIR[l];
      ctx.fillStyle = n.oilFx && n.oilFx.lane === l ? '#6a4a1c' : '#262c26';
      if (dx) ctx.fillRect(dx > 0 ? CX : 0, CY - 24, 172, 48); else ctx.fillRect(CX - 24, dy > 0 ? CY : 0, 48, 210);
    });
    A.drawShapes(ctx, A.shapes.keep, CX, CY, 60);
    if (n.rallyT > 0) { ctx.strokeStyle = '#6f93c9'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(CX, CY, 38, 0, 7); ctx.stroke(); }
    const pt = (l, pos, off) => [CX + DIR[l][0] * rOf(pos) - DIR[l][1] * (off || 0), CY + DIR[l][1] * rOf(pos) + DIR[l][0] * (off || 0)];
    n.blds.forEach(b => {
      if (!b.alive) return;
      const [x, y] = pt(b.lane, b.pos);
      A.drawShapes(ctx, A.shapes.buildings[b.type], x, y, 30);
      if (b.hp < b.max && b.type !== 'trap') { ctx.fillStyle = '#000a'; ctx.fillRect(x - 12, y + 14, 24, 3); ctx.fillStyle = '#c8493d'; ctx.fillRect(x - 12, y + 14, 24 * Math.max(0, b.hp / b.max), 3); }
      if (b.shot && n.t - b.shotT < 0.15 && b.shot.hp > 0) { const [ex, ey] = pt(b.lane, b.shot.pos); ctx.strokeStyle = '#d9c88a'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(ex, ey); ctx.stroke(); }
    });
    n.enemies.forEach(e => {
      const [x, y] = pt(e.lane, e.pos, ((e.id * 7) % 5 - 2) * 4);
      const sz = e.type === 'boss' ? 64 : e.type === 'brute' ? 38 : 28;
      A.drawShapes(ctx, A.shapes.enemies[e.type], x, y, sz);
      if (e.hp < e.max) { ctx.fillStyle = '#000a'; ctx.fillRect(x - 9, y - sz / 2 - 4, 18, 3); ctx.fillStyle = '#c8493d'; ctx.fillRect(x - 9, y - sz / 2 - 4, 18 * Math.max(0, e.hp / e.max), 3); }
    });
  }
  function finishNight() {
    const r = N.result(night);
    S.nightResult = r; S.nightDone = true; night = null;
    go();
  }
  function nightReport() {
    const r = S.nightResult;
    main.innerHTML = '<div class="spacer"></div><div class="card"><h2>' + (r.won ? 'The keep holds' : 'The keep falls') + '</h2><p class="speech">' +
      (r.won ? 'Dawn finds the walls standing and the soup cold. ' : 'The gate gives way. ') + 'Raiders felled: ' + r.kills + '. Soldiers lost: ' + r.troopsLost + '. Buildings lost: ' + r.destroyed.length + '. Spoils: ' + r.bounty + ' gold.</p></div><div class="spacer"></div>' +
      '<button class="btn primary" data-act="dawn">' + (r.won ? (S.day >= C.days ? 'See the dawn' : 'Welcome the morning') : 'Face the end') + '</button>';
  }

  // ---------- end ----------
  function endScreen() {
    const e = S.end, why = { keep: 'The keep fell', famine: 'Famine', revolt: 'Revolt', promise: 'A broken promise', victory: 'Victory: you held for twenty nights' }[e.cause];
    const newBest = e.score > meta.best && !S.recorded;
    if (!S.recorded) {
      S.recorded = true; meta.runs++; if (e.win) meta.wins++; if (e.score > meta.best) meta.best = e.score;
      meta.epitaphs.unshift({ name: e.name, day: e.day, cause: e.cause, score: e.score, text: e.epitaph });
      meta.epitaphs = meta.epitaphs.slice(0, 12);
      meta.bestDay = Math.max(meta.bestDay || 0, e.win ? 20 : e.day);
      S.unlockedNow = [];
      [[5, 1], [10, 1], [15, 1], [20, 2]].forEach(([d, n]) => {
        if ((e.win ? 20 : e.day) < d || meta.milestones.includes(d)) return;
        meta.milestones.push(d);
        for (let i = 0; i < n; i++) { const left = HK.decrees.HEIRLOOMS.filter(x => !meta.unlocked.includes(x)); if (!left.length) break; const id = left[Math.floor(Math.random() * left.length)]; meta.unlocked.push(id); S.unlockedNow.push(id); }
      });
      save();
    }
    main.innerHTML = '<h2 style="text-align:center">' + why + '</h2><div class="score">' + e.score + '</div>' +
      '<p class="sub">' + (newBest ? 'A new best reign. ' : '') + 'Best ' + meta.best + ' &middot; reached day ' + Math.min(e.day, C.days) + '</p>' +
      '<div class="card"><b>' + esc(e.name) + ', Warden of Hollowkeep</b><p class="ep">' + esc(e.epitaph) + '</p></div>' +
      (S.unlockedNow && S.unlockedNow.length ? '<div class="card"><b>Heirloom unlocked</b>' + S.unlockedNow.map(id => '<p><b>' + HK.decrees.DECREES[id].name + '</b>: ' + HK.decrees.DECREES[id].text + '</p>').join('') + '<span class="title">Choose it on the title screen to begin a reign with it.</span></div>' : '') +
      heirloomPicker() +
      '<button class="btn primary" data-act="new">Begin a new reign</button>' +
      '<div class="card past"><b>Past epitaphs</b>' + meta.epitaphs.slice(1, 8).map(x => '<p><b>' + esc(x.name) + '</b> (day ' + Math.min(x.day, C.days) + ', ' + x.score + '): ' + esc(x.text) + '</p>').join('') + '</div>';
  }

  // ---------- input ----------
  document.addEventListener('click', ev => {
    const t = ev.target.closest('[data-act]'); if (!t) return;
    const a = t.dataset.act;
    if (a === 'new') { if (!meta.seenIntro) return intro(); S = E.newRun(null, meta.heirloom); sheet = null; return go(); }
    if (a === 'begin') { meta.seenIntro = true; S = E.newRun(null, meta.heirloom); sheet = null; return go(); }
    if (!S) return;
    if (a === 'choose') { E.choose(S, +t.dataset.i); if (S.phase === 'court') { checkInstant(); } return go(); }
    if (a === 'next') { E.nextCourt(S); sheet = null; return go(); }
    if (a === 'slot') { sheet = { l: t.dataset.l, i: +t.dataset.i }; return render(); }
    if (a === 'closesheet') { sheet = null; return render(); }
    if (a === 'place') { E.place(S, sheet.l, sheet.i, t.dataset.t); sheet = null; return go(); }
    if (a === 'decree') { E.takeDecree(S, t.dataset.id); return go(); }
    if (a === 'suggest') { E.suggestBuild(S); return go(); }
    if (a === 'heir') { meta.heirloom = t.dataset.id || null; save(); return render(); }
    if (a === 'sell') { E.sell(S, sheet.l, sheet.i); sheet = null; return go(); }
    if (a === 'night') { S.phase = 'night'; S.nightDone = false; sheet = null; return go(); }
    if (a === 'ab' && night) { N.useAbility(night, t.dataset.n); return; }
    if (a === 'speed') { speed = speed === 1 ? 2 : speed === 2 ? 4 : 1; t.textContent = 'Speed ×' + speed; return; }
    if (a === 'dawn') { const r = S.nightResult; S.nightDone = false; S.nightResult = null; E.applyNightResult(S, r); return go(); }
  });
  function checkInstant() { /* resource losses that end the run are handled when the player continues */ }

  HK.ui = { start() { load(); if (S && S.phase === 'night' && !S.nightDone) { /* resume: night restarts */ } render(); } };
})(window);
