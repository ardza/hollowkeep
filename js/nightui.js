/* Hollowkeep: the night screen (canvas + HUD + buttons). HK.nightui.start(mainEl, S, onFinish) -> stop()
   Active play: tap a lane to command the squad, arm Pour the Oil then tap a lane to aim it, Rally for a surge.
   Flat low-poly look, no flashing: damage is shown with steady fades only. Honours prefers-reduced-motion. */
(function (root) {
  'use strict';
  const HK = (root.HK = root.HK || {});
  const W = 344, H = 420, CX = 172, CY = 210;
  const DIR = { N: [0, -1], E: [1, 0], S: [0, 1], W: [-1, 0] };
  const rOf = pos => pos * 1.9167 - 1.33;
  const SIZE = { foot: 28, rider: 32, brute: 40, boss: 68 };
  const TYPE_WORD = { foot: 'raiders', rider: 'riders', brute: 'siege brutes' };
  const ICON = { foot: 'foot', rider: 'rider', brute: 'brute', boss: 'boss' };
  let speed = 1; // persists between nights

  function rng(seed) { let a = seed | 0; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const pt = (l, pos, off) => [CX + DIR[l][0] * rOf(pos) - DIR[l][1] * (off || 0), CY + DIR[l][1] * rOf(pos) + DIR[l][0] * (off || 0)];

  function injectCss() {
    if (document.getElementById('nightui-css')) return;
    const st = document.createElement('style'); st.id = 'nightui-css';
    st.textContent =
      '.nu-card{background:var(--panel,#1e232b);border-radius:14px;padding:8px 10px;display:flex;flex-direction:column;gap:6px}' +
      '.nu-top{display:flex;align-items:center;gap:8px}' +
      '.nu-keep{flex:1;min-width:0}.nu-keep .t{font-size:13px;font-weight:700;display:flex;justify-content:space-between}' +
      '.nu-troops{font-weight:800;font-size:15px;display:flex;align-items:center;gap:4px;color:#9db8e6;justify-content:center}' +
      '.nu-troops i{width:10px;height:10px;transform:rotate(45deg);background:#6f93c9;display:inline-block}' +
      '.nu-snd{width:44px;height:44px;border:0;border-radius:12px;background:var(--panel2,#272d37);color:#e8e2d0;display:flex;align-items:center;justify-content:center;padding:0;cursor:pointer}' +
      '.nu-snd svg{width:24px;height:24px}' +
      '.nu-sq{font-size:13px;color:#9db8e6;min-height:18px}' +
      '.nu-strip{display:flex;gap:10px;align-items:center;min-height:26px}' +
      '.nu-strip span{display:flex;align-items:center;gap:3px;font-weight:700;font-size:14px;font-variant-numeric:tabular-nums}' +
      '.nu-strip canvas{width:24px;height:24px;border-radius:0;background:transparent}' +
      '.nu-armed{outline:3px solid #ffb04a;outline-offset:-3px;background:#4a3418!important}' +
      '#nu-cv{touch-action:none;user-select:none;-webkit-user-select:none}';
    document.head.appendChild(st);
  }

  // ---------------- static background (rendered once) ----------------
  function makeBackground(k) {
    const cv = document.createElement('canvas'); cv.width = Math.round(W * k); cv.height = Math.round(H * k);
    const g = cv.getContext('2d'); g.setTransform(k, 0, 0, k, 0, 0);
    const R = rng(1337);
    const tri = (a, b, c, col) => { g.fillStyle = col; g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.lineTo(c[0], c[1]); g.closePath(); g.fill(); };
    const hsl = (h, s, l) => 'hsl(' + h.toFixed(0) + ',' + s.toFixed(0) + '%,' + l.toFixed(1) + '%)';
    // ground: jittered triangle mesh
    const S = 24, cols = Math.ceil(W / S) + 2, rows = Math.ceil(H / S) + 2, V = [];
    for (let j = 0; j < rows; j++) { V[j] = []; for (let i = 0; i < cols; i++) V[j][i] = [i * S - S + (R() - 0.5) * 12, j * S - S + (R() - 0.5) * 12]; }
    g.fillStyle = '#18201a'; g.fillRect(0, 0, W, H);
    for (let j = 0; j < rows - 1; j++) for (let i = 0; i < cols - 1; i++) {
      const a = V[j][i], b = V[j][i + 1], c = V[j + 1][i], d = V[j + 1][i + 1];
      const tone = () => { const r = R(); return r < 0.15 ? hsl(95 + R() * 15, 14, 10 + R() * 3) : r < 0.25 ? hsl(35, 14, 11 + R() * 2.5) : hsl(125 + R() * 15, 18 + R() * 6, 11 + R() * 5); };
      tri(a, b, c, tone()); tri(b, d, c, tone());
    }
    // lanes: dirt strips in segments
    const dirt = () => hsl(30 + R() * 8, 24 + R() * 6, 17 + R() * 5);
    Object.keys(DIR).forEach(l => {
      const [dx, dy] = DIR[l], len = 200, seg = 20, hw = 25;
      for (let s = 0; s < len; s += seg) {
        const p0 = s, p1 = s + seg;
        const A = (p, o) => [CX + dx * p - dy * o, CY + dy * p + dx * o];
        const jit = () => (R() - 0.5) * 3;
        const a = A(p0, -hw + jit()), b = A(p0, hw + jit()), c = A(p1, -hw + jit()), d = A(p1, hw + jit());
        tri(a, b, c, dirt()); tri(b, d, c, dirt());
        // wheel ruts
        g.strokeStyle = 'rgba(0,0,0,.18)'; g.lineWidth = 2; [-9, 9].forEach(o => { const q = A(p0, o), q2 = A(p1, o); g.beginPath(); g.moveTo(q[0], q[1]); g.lineTo(q2[0], q2[1]); g.stroke(); });
      }
      // lane edge stones
      for (let s = 40; s < len; s += 14 + R() * 10) [-1, 1].forEach(sd => {
        if (R() < 0.35) return;
        const x = CX + dx * s - dy * sd * (hw + 2), y = CY + dy * s + dx * sd * (hw + 2), r = 2 + R() * 2;
        tri([x - r, y + r * 0.6], [x + r, y + r * 0.6], [x, y - r], '#3a3e38');
        tri([x, y - r], [x + r, y + r * 0.6], [x, y + r * 0.6], '#2b2f2a');
      });
    });
    // keep courtyard (cobbles)
    const n = 10;
    for (let i = 0; i < n; i++) {
      const a0 = i / n * Math.PI * 2, a1 = (i + 1) / n * Math.PI * 2, r = 46;
      tri([CX, CY], [CX + Math.cos(a0) * r, CY + Math.sin(a0) * r], [CX + Math.cos(a1) * r, CY + Math.sin(a1) * r], hsl(30, 6, 17 + R() * 5));
    }
    g.strokeStyle = 'rgba(0,0,0,.35)'; g.lineWidth = 2; g.beginPath(); g.arc(CX, CY, 46, 0, 7); g.stroke();
    // slot pads
    ['N', 'E', 'S', 'W'].forEach(l => HK.config.balance.slotPos.forEach(p => {
      const [x, y] = pt(l, p); g.fillStyle = 'rgba(0,0,0,.28)'; g.beginPath(); g.ellipse(x, y + 6, 17, 10, 0, 0, 7); g.fill();
      g.strokeStyle = 'rgba(160,150,120,.22)'; g.lineWidth = 1; g.setLineDash([3, 3]); g.beginPath(); g.ellipse(x, y + 6, 17, 10, 0, 0, 7); g.stroke(); g.setLineDash([]);
    }));
    // scenery in the four corners (kept off the lanes)
    const placed = [];
    const okSpot = (x, y, r) => Math.abs(x - CX) > 36 + r && Math.abs(y - CY) > 36 + r && x > 8 && x < W - 8 && y > 12 && y < H - 4 && placed.every(q => Math.hypot(q[0] - x, q[1] - y) > q[2] + r);
    const things = [];
    for (let t = 0; t < 400 && things.length < 30; t++) {
      const x = R() * W, y = R() * H, kind = R() < 0.55 ? 'tree' : R() < 0.7 ? 'rock' : 'bush', r = kind === 'tree' ? 15 : kind === 'rock' ? 9 : 8;
      if (okSpot(x, y, r)) { placed.push([x, y, r]); things.push({ x, y, kind }); }
    }
    things.sort((a, b) => a.y - b.y).forEach(o => {
      const { x, y, kind } = o;
      g.fillStyle = 'rgba(0,0,0,.3)'; g.beginPath(); g.ellipse(x, y + 2, kind === 'tree' ? 11 : 8, 4, 0, 0, 7); g.fill();
      if (kind === 'tree') {
        g.fillStyle = '#2b1f15'; g.fillRect(x - 2, y - 6, 4, 8);
        for (let i = 0; i < 3; i++) {
          const w = 13 - i * 3, yy = y - 4 - i * 8;
          tri([x - w, yy], [x + w, yy], [x, yy - 14], hsl(138, 30, 16 - i));
          tri([x, yy - 14], [x + w, yy], [x, yy], hsl(138, 30, 11 - i));
        }
      } else if (kind === 'rock') {
        g.fillStyle = '#4b4f4c'; g.beginPath(); g.moveTo(x - 9, y + 2); g.lineTo(x - 6, y - 7); g.lineTo(x + 3, y - 9); g.lineTo(x + 9, y + 2); g.closePath(); g.fill();
        g.fillStyle = '#383c39'; g.beginPath(); g.moveTo(x + 3, y - 9); g.lineTo(x + 9, y + 2); g.lineTo(x, y + 2); g.closePath(); g.fill();
      } else {
        tri([x - 8, y + 2], [x - 2, y - 8], [x + 2, y + 2], '#2a4a2e'); tri([x - 2, y + 2], [x + 5, y - 6], [x + 9, y + 2], '#21401f');
      }
    });
    return cv;
  }
  function makeFog(k) {
    const cv = document.createElement('canvas'); cv.width = Math.round(W * k); cv.height = Math.round(H * k);
    const g = cv.getContext('2d'); g.setTransform(k, 0, 0, k, 0, 0); const R = rng(77);
    for (let i = 0; i < 9; i++) {
      const x = R() * W, y = R() * H, r = 50 + R() * 50;
      [-W, 0, W].forEach(ox => { const gr = g.createRadialGradient(x + ox, y, 0, x + ox, y, r); gr.addColorStop(0, 'rgba(150,170,170,.10)'); gr.addColorStop(1, 'rgba(150,170,170,0)'); g.fillStyle = gr; g.fillRect(x + ox - r, y - r, r * 2, r * 2); });
    }
    return cv;
  }
  function makeVignette(k) {
    const cv = document.createElement('canvas'); cv.width = Math.round(W * k); cv.height = Math.round(H * k);
    const g = cv.getContext('2d'); g.setTransform(k, 0, 0, k, 0, 0);
    const gr = g.createRadialGradient(CX, CY, 110, CX, CY, 290); gr.addColorStop(0, 'rgba(4,6,10,0)'); gr.addColorStop(1, 'rgba(4,6,10,.62)');
    g.fillStyle = gr; g.fillRect(0, 0, W, H);
    return cv;
  }
  function makeHurt(k) {
    const cv = document.createElement('canvas'); cv.width = Math.round(W * k); cv.height = Math.round(H * k);
    const g = cv.getContext('2d'); g.setTransform(k, 0, 0, k, 0, 0);
    const gr = g.createRadialGradient(CX, CY, 120, CX, CY, 270); gr.addColorStop(0, 'rgba(110,8,8,0)'); gr.addColorStop(1, 'rgba(110,8,8,.75)');
    g.fillStyle = gr; g.fillRect(0, 0, W, H);
    return cv;
  }

  // ---------------- start ----------------
  function start(mainEl, S, onFinish) {
    injectCss();
    const C = HK.config, A = HK.art, N = HK.night, snd = HK.sound;
    const reduced = !!(root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches);
    const night = N.create(S);
    night.recordEvents = true;
    const wi = night.waveInfo;
    const play = n => { try { snd && snd.play(n); } catch (e) { /* sound is optional */ } };

    // ----- DOM -----
    const types = ['foot', 'rider', 'brute', 'boss'].filter(t => wi.byType[t] > 0);
    mainEl.innerHTML =
      '<div class="nu-card"><div class="nu-top">' +
        '<div class="nu-keep"><div class="t"><span id="nu-kp">Keep</span><span style="color:var(--muted)">Night ' + S.day + '</span></div><div class="bar"><b id="nu-kb"></b></div></div>' +
        '<div class="nu-troops" title="Soldiers"><i></i><span id="nu-tr">0</span><small style="font-weight:500;font-size:11px;opacity:.8">troops</small></div>' +
        '<button class="nu-snd" id="nu-snd" aria-label="Sound"></button></div>' +
        '<div class="nu-strip" id="nu-strip">' + types.map(t => '<span><canvas width="48" height="48" data-t="' + t + '"></canvas><b id="nu-c-' + t + '"></b></span>').join('') + '<span style="margin-left:auto;font-weight:400;color:var(--muted)" id="nu-sq"></span></div></div>' +
      '<canvas id="nu-cv" role="img" aria-label="The night defense. Tap a lane to send your squad there."></canvas>' +
      '<div class="row"><button class="btn ab center" id="nu-rally" style="min-height:56px"><span class="cdf" id="nu-cd-rally"></span><span><b>Rally</b><small>Troops fight harder</small></span></button>' +
      '<button class="btn ab center" id="nu-oil" style="min-height:56px"><span class="cdf" id="nu-cd-oil"></span><span><b id="nu-oil-t">Pour the Oil</b><small id="nu-oil-s">Tap, then tap a lane</small></span></button></div>' +
      '<button class="btn center" id="nu-spd" style="min-height:52px">Speed &times;' + speed + '</button>';
    mainEl.scrollTop = 0;
    const $ = id => document.getElementById(id);
    const cv = $('nu-cv'), ctx = cv.getContext('2d');
    types.forEach(t => {
      const c = mainEl.querySelector('canvas[data-t="' + t + '"]'), g = c.getContext('2d');
      A.drawShapes(g, A.shapes.enemies[ICON[t]], 24, 25, t === 'boss' ? 46 : t === 'brute' ? 42 : 38);
    });
    const SPK_ON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor"/><path d="M16 9a4 4 0 0 1 0 6M18.5 6.5a8 8 0 0 1 0 11"/></svg>';
    const SPK_OFF = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor"/><path d="M17 9l5 6M22 9l-5 6"/></svg>';
    const sndBtn = $('nu-snd');
    const paintSnd = () => { const on = !!(snd && snd.enabled); sndBtn.innerHTML = on ? SPK_ON : SPK_OFF; sndBtn.style.opacity = on ? 1 : 0.6; sndBtn.setAttribute('aria-pressed', on); sndBtn.setAttribute('aria-label', on ? 'Sound on' : 'Sound off'); };
    paintSnd();

    // ----- sizes & layers -----
    let k = 1, bg, fog, vig, hurt;
    function resize() {
      const dpr = Math.min(2, root.devicePixelRatio || 1), w = cv.clientWidth || 340;
      const nk = (w * dpr) / W;
      cv.width = Math.round(w * dpr); cv.height = Math.round(w * dpr * H / W); cv.style.height = (w * H / W) + 'px';
      if (Math.abs(nk - k) > 0.001 || !bg) { k = nk; bg = makeBackground(k); fog = makeFog(k); vig = makeVignette(k); hurt = makeHurt(k); }
    }
    resize();

    // ----- view state -----
    let lastKeepTxt = -9, keepAcc = 0, vt = 0, shake = 0, hurtA = 0, armed = false, finished = false, endAt = 0, stopped = false, raf = 0;
    const parts = [], texts = [], shots = [], banners = [];
    let banner = null;
    const sq = { x: CX, y: CY, init: false };
    const MAXP = 260;
    const fx = !reduced;
    function addP(o) { if (fx && parts.length < MAXP) parts.push(o); }
    function addText(x, y, s, col, life, size) { if (texts.length < 40) texts.push({ x: Math.max(34, Math.min(310, x)), y, s, col, life: life || 0.9, max: life || 0.9, size: size || 11 }); }
    function say(text, dur, kind) { if (banners.length < 4) banners.push({ text, dur: dur || 2.6, kind: kind || '' }); }
    function sparks(x, y, n, cols, spd) { for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, v = (0.4 + Math.random()) * (spd || 40); addP({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 14, g: 60, life: 0.35 + Math.random() * 0.3, max: 0.65, col: cols[i % cols.length], s: 1.4 + Math.random() * 1.4 }); } }
    function dust(x, y, n) { for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, v = 8 + Math.random() * 22; addP({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v * 0.6 - 6, g: -4, life: 0.6 + Math.random() * 0.4, max: 1, col: '#8a7d68', s: 3 + Math.random() * 3, soft: true }); } }

    // wave announcement
    (function () {
      const names = wi.lanes.map(l => C.laneNames[l]);
      const from = names.length > 1 ? names.slice(0, -1).join(', ') + ' and ' + names[names.length - 1] : names[0] || 'the dark';
      const words = ['foot', 'rider', 'brute'].filter(t => wi.byType[t] > 0).sort((a, b) => wi.byType[b] - wi.byType[a]).slice(0, 2).map(t => TYPE_WORD[t]);
      let txt = 'Night ' + S.day + ': ' + (words.join(' and ') || 'raiders') + ' from the ' + from;
      if (wi.byType.boss) txt = 'Night ' + S.day + ': the Ram-Lord marches on the ' + from;
      say(txt, 3.2, 'start');
      say('Tap a lane to send your squad', 2.6, 'hint');
    })();

    // ----- input -----
    function laneAt(ev) {
      const r = cv.getBoundingClientRect();
      const x = (ev.clientX - r.left) / r.width * W, y = (ev.clientY - r.top) / r.height * H;
      const dx = x - CX, dy = y - CY;
      if (Math.hypot(dx, dy) < 30) return null;
      return Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'E' : 'W') : (dy > 0 ? 'S' : 'N');
    }
    function onCanvas(ev) {
      if (night.done || finished) return;
      ev.preventDefault();
      const lane = laneAt(ev); if (!lane) return;
      if (armed) {
        if (N.useAbility(night, 'oil', lane)) { armed = false; paintButtons(); }
        return;
      }
      if (night.focus !== lane) {
        N.setFocus(night, lane); play('ui');
        const p = pt(lane, 50); addText(p[0], p[1], 'Squad to the ' + C.laneNames[lane], '#9db8e6', 1.4, 11);
        for (let i = 0; i < 10; i++) { const a = i / 10 * 6.283; addP({ x: p[0], y: p[1], vx: Math.cos(a) * 30, vy: Math.sin(a) * 18, g: 0, life: 0.45, max: 0.45, col: '#6f93c9', s: 2 }); }
      }
    }
    function onRally() { if (night.done) return; if (N.useAbility(night, 'rally')) { play('horn'); } }
    function onOil() {
      if (night.done) return;
      if (armed) { armed = false; paintButtons(); return; }
      if (night.cd.oil > 0) return;
      armed = true; paintButtons(); play('ui');
    }
    function onSpeed() { speed = speed === 1 ? 2 : speed === 2 ? 4 : 1; $('nu-spd').innerHTML = 'Speed &times;' + speed; play('ui'); }
    function onSnd() { if (snd) snd.setEnabled(!snd.enabled); paintSnd(); }
    function paintButtons() {
      const b = $('nu-oil'); b.classList.toggle('nu-armed', armed);
      $('nu-oil-t').textContent = armed ? 'Choose a lane' : 'Pour the Oil';
      $('nu-oil-s').textContent = armed ? 'Tap again to cancel' : 'Tap, then tap a lane';
    }
    cv.addEventListener('pointerdown', onCanvas);
    const btns = [[$('nu-rally'), onRally], [$('nu-oil'), onOil], [$('nu-spd'), onSpeed], [sndBtn, onSnd]];
    btns.forEach(b => b[0].addEventListener('click', b[1]));
    root.addEventListener('resize', resize);

    // ----- events -> juice -----
    function onEvent(e) {
      switch (e.type) {
        case 'hit': {
          const p = pt(e.lane, e.pos, 0); const col = { tower: '#f0e6c0', trap: '#e0a060', squad: '#9db8e6', gate: '#e8e2d0', oil: '#ffa042' }[e.src] || '#fff';
          if (e.dmg >= 0.5) addText(p[0] + (Math.random() - 0.5) * 10, p[1] - 16, String(Math.round(e.dmg)), col, 0.8, 11);
          sparks(p[0], p[1] - 4, e.src === 'oil' ? 3 : 4, e.src === 'oil' ? ['#ffa042', '#ffd27a'] : ['#e8e2d0', '#d4a63a'], 36);
          if (e.src === 'tower' && e.from != null) shots.push({ lane: e.lane, a: e.from, b: e.pos, t: 0 });
          play('hit'); break;
        }
        case 'kill': {
          const p = pt(e.lane, e.pos, 0); dust(p[0], p[1], e.kind === 'boss' ? 16 : e.kind === 'brute' ? 10 : 6);
          if (e.bounty > 0) { addText(p[0], p[1] - 22, '+' + e.bounty, '#ffd25a', 1.1, 13); play('coin'); }
          play('kill'); if (e.kind === 'boss') shake = Math.max(shake, 5); break;
        }
        case 'bdestroyed': { const p = pt(e.lane, e.pos, 0); dust(p[0], p[1], 14); sparks(p[0], p[1], 8, ['#7d818b', '#4e525b', '#6b5440'], 50); shake = Math.max(shake, 3.5); play('brute'); addText(p[0], p[1] - 18, 'Destroyed', '#e8786a', 1.2, 11); break; }
        case 'smash': { shake = Math.max(shake, e.kind === 'boss' ? 3 : 2); const p = pt(e.lane, e.pos, 0); dust(p[0], p[1], 4); play('brute'); break; }
        case 'keephit': { hurtA = 1; shake = Math.max(shake, clamp(1 + e.dmg * 0.4, 1.5, 4)); if (vt - lastKeepTxt > 0.6) { lastKeepTxt = vt; addText(CX + (Math.random() - 0.5) * 30, CY - 40, '-' + Math.max(1, Math.round(keepAcc + e.dmg)), '#ff7a6a', 1, 13); keepAcc = 0; } else keepAcc += e.dmg; play('hit'); break; }
        case 'horn': if (wi.groups.length > 1) say('Horns sound in the ' + C.laneNames[e.lane], 2, 'horn'); play('horn'); break;
        case 'boss': say('The Ashen Ram-Lord approaches', 3.2, 'boss'); play('brute'); break;
        case 'rally': { for (let i = 0; i < 16; i++) { const a = i / 16 * 6.283; addP({ x: CX, y: CY, vx: Math.cos(a) * 55, vy: Math.sin(a) * 40, g: 0, life: 0.6, max: 0.6, col: '#6f93c9', s: 2.2 }); } addText(CX, CY - 46, 'Rally!', '#9db8e6', 1.3, 14); break; }
        case 'oil': { const p = pt(e.lane, 30); addText(p[0], p[1] - 20, 'Oil!', '#ffa042', 1.2, 14); play('hit'); break; }
        case 'trap': { const p = pt(e.lane, e.pos); sparks(p[0], p[1], 6, ['#c9ccd4', '#c8493d'], 40); break; }
      }
    }

    // ----- drawing -----
    function drawTorch(x, y, phase) {
      ctx.fillStyle = '#4a3622'; ctx.fillRect(x - 1, y - 3, 2, 9);
      const f = reduced ? 1 : 1 + 0.12 * Math.sin(vt * 2.4 + phase);
      const gr = ctx.createRadialGradient(x, y - 6, 0, x, y - 6, 17 * f);
      gr.addColorStop(0, 'rgba(255,170,70,' + (reduced ? 0.2 : 0.17 + 0.05 * Math.sin(vt * 2.4 + phase)).toFixed(3) + ')'); gr.addColorStop(1, 'rgba(255,170,70,0)');
      ctx.fillStyle = gr; ctx.fillRect(x - 18, y - 24, 36, 36);
      ctx.fillStyle = '#e8892d'; ctx.beginPath(); ctx.moveTo(x - 2.4, y - 3); ctx.lineTo(x, y - 9 * f); ctx.lineTo(x + 2.4, y - 3); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#ffd27a'; ctx.beginPath(); ctx.moveTo(x - 1.2, y - 3); ctx.lineTo(x, y - 6.5 * f); ctx.lineTo(x + 1.2, y - 3); ctx.closePath(); ctx.fill();
    }
    function laneRect(l, from, to) { // lane section between radii
      const [dx, dy] = DIR[l], r0 = from, r1 = to;
      const x0 = CX + dx * r0, y0 = CY + dy * r0, x1 = CX + dx * r1, y1 = CY + dy * r1;
      return dx ? [Math.min(x0, x1), CY - 25, Math.abs(x1 - x0), 50] : [CX - 25, Math.min(y0, y1), 50, Math.abs(y1 - y0)];
    }
    function drawBar(x, y, w, f, col) { ctx.fillStyle = 'rgba(0,0,0,.65)'; ctx.fillRect(x - w / 2 - 1, y - 1, w + 2, 5); ctx.fillStyle = col || '#c8493d'; ctx.fillRect(x - w / 2, y, w * clamp(f, 0, 1), 3); }
    function crack(b, amt) {
      const [x, y] = pt(b.lane, b.pos), R = rng(b.lane.charCodeAt(0) * 31 + b.slot * 7 + 3);
      ctx.strokeStyle = 'rgba(8,8,10,.8)'; ctx.lineWidth = 1;
      for (let i = 0; i < amt; i++) { let cx = x - 8 + R() * 16, cy = y - 10 + R() * 6; ctx.beginPath(); ctx.moveTo(cx, cy); for (let j = 0; j < 3; j++) { cx += (R() - 0.5) * 7; cy += 3 + R() * 3; ctx.lineTo(cx, cy); } ctx.stroke(); }
    }
    function banDraw(dt) {
      if (!banner && banners.length) { banner = banners.shift(); banner.t = 0; }
      if (!banner) return;
      banner.t += dt;
      const fade = clamp(Math.min(banner.t / 0.3, (banner.dur - banner.t) / 0.5), 0, 1);
      if (banner.t >= banner.dur) { banner = null; return; }
      const boss = banner.kind === 'boss', hint = banner.kind === 'hint';
      ctx.save(); ctx.globalAlpha = fade; let fs = hint ? 12 : 15; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = (hint ? '600 ' : 'bold ') + fs + 'px Georgia,serif';
      while (fs > 9 && ctx.measureText(banner.text).width > W - 40) { fs--; ctx.font = (hint ? '600 ' : 'bold ') + fs + 'px Georgia,serif'; }
      const tw = ctx.measureText(banner.text).width + 24, y = hint ? 40 : 22, h = hint ? 22 : 30;
      ctx.fillStyle = boss ? 'rgba(70,12,12,.85)' : 'rgba(10,12,16,.78)'; ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(CX - tw / 2, y - h / 2, tw, h, 8); else ctx.rect(CX - tw / 2, y - h / 2, tw, h);
      ctx.fill(); ctx.fillStyle = boss ? '#ffb4a8' : hint ? '#9db8e6' : '#e8e2d0'; ctx.fillText(banner.text, CX, y + 1); ctx.restore();
    }

    function draw(dt) {
      const n = night;
      ctx.setTransform(k, 0, 0, k, 0, 0);
      ctx.clearRect(0, 0, W, H);
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(bg, 0, 0); ctx.setTransform(k, 0, 0, k, 0, 0);
      if (fx && shake > 0.05) ctx.translate(Math.sin(vt * 71) * shake * 0.8, Math.cos(vt * 53) * shake * 0.8);

      // lane highlight (squad lane) and oil-aim hint
      C.lanes.forEach(l => {
        if (n.focus === l) { const r = laneRect(l, 30, 195); ctx.fillStyle = 'rgba(111,147,201,.14)'; ctx.fillRect(r[0], r[1], r[2], r[3]); ctx.strokeStyle = 'rgba(111,147,201,.55)'; ctx.lineWidth = 1.5; ctx.setLineDash([6, 4]); ctx.strokeRect(r[0] + 1, r[1] + 1, r[2] - 2, r[3] - 2); ctx.setLineDash([]); }
        if (armed) { const r = laneRect(l, 30, 195); ctx.fillStyle = 'rgba(255,160,60,.10)'; ctx.fillRect(r[0], r[1], r[2], r[3]); ctx.strokeStyle = 'rgba(255,160,60,.55)'; ctx.lineWidth = 1.5; ctx.strokeRect(r[0] + 1, r[1] + 1, r[2] - 2, r[3] - 2); }
      });
      // burning lane sections
      n.burns.forEach(b => {
        const r = laneRect(b.lane, 20, rOf(HK.night.BURN_REACH)), a = Math.min(1, b.t / 0.6);
        ctx.globalAlpha = a; ctx.fillStyle = reduced ? 'rgba(230,110,30,.28)' : 'rgba(230,110,30,' + (0.24 + 0.05 * Math.sin(vt * 2)).toFixed(3) + ')'; ctx.fillRect(r[0], r[1], r[2], r[3]);
        for (let i = 0; i < 7; i++) {
          const pp = 12 + i * 6, off = ((i * 37) % 5 - 2) * 8, [fx0, fy0] = pt(b.lane, pp, off), sw = reduced ? 0 : Math.sin(vt * 3 + i * 1.7) * 1.5, hh = 10 + (i % 3) * 3;
          ctx.fillStyle = '#e8702a'; ctx.beginPath(); ctx.moveTo(fx0 - 5, fy0 + 4); ctx.lineTo(fx0 + sw, fy0 - hh); ctx.lineTo(fx0 + 5, fy0 + 4); ctx.closePath(); ctx.fill();
          ctx.fillStyle = '#ffc060'; ctx.beginPath(); ctx.moveTo(fx0 - 2.5, fy0 + 4); ctx.lineTo(fx0 + sw, fy0 - hh * 0.6); ctx.lineTo(fx0 + 2.5, fy0 + 4); ctx.closePath(); ctx.fill();
        }
        ctx.globalAlpha = 1;
      });

      // lane labels and raid markers
      ctx.font = 'bold 12px system-ui'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      C.lanes.forEach(l => {
        const raided = wi.lanes.indexOf(l) >= 0, [dx, dy] = DIR[l];
        const lx = dx ? CX + dx * 150 : CX + 34, ly = dx ? CY + 34 : clamp(CY + dy * 190, 14, H - 14) - dy * 6;
        ctx.fillStyle = 'rgba(8,10,14,.7)'; ctx.beginPath(); ctx.arc(lx, ly, 10, 0, 7); ctx.fill();
        ctx.fillStyle = n.focus === l ? '#9db8e6' : raided ? '#e8786a' : '#7c837b'; ctx.fillText(l, lx, ly + 0.5);
      });

      // gather drawables sorted by y
      const items = [];
      n.blds.forEach(b => { if (b.alive) items.push({ y: pt(b.lane, b.pos)[1], f: () => drawB(b) }); });
      n.enemies.forEach(e => items.push({ y: pt(e.lane, e.pos, ((e.id * 7) % 5 - 2) * 5)[1] + 1, f: () => drawE(e) }));
      items.push({ y: CY + 18, f: drawKeep });
      items.sort((a, b) => a.y - b.y).forEach(i => i.f());

      function drawB(b) {
        const [x, y] = pt(b.lane, b.pos), dmg = b.type === 'trap' ? 0 : 1 - b.hp / b.max;
        ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.beginPath(); ctx.ellipse(x, y + 12, 14, 4.5, 0, 0, 7); ctx.fill();
        if (b.type !== 'trap') { const [dx, dy] = DIR[b.lane], px = -dy, py = dx; drawTorch(x + px * 22, y + py * 22 + 4, b.slot * 1.3 + 0.5); drawTorch(x - px * 22, y - py * 22 + 4, b.slot * 1.3 + 2.4); }
        ctx.globalAlpha = b.type === 'trap' ? (b.charges > 0 ? 1 : 0.5) : clamp(1 - dmg * 0.45, 0.55, 1);
        A.drawShapes(ctx, A.shapes.buildings[b.type], x, y, 32);
        ctx.globalAlpha = 1;
        if (dmg > 0.3) crack(b, dmg > 0.65 ? 3 : 2); else if (dmg > 0.12) crack(b, 1);
        if (dmg > 0.01 && b.type !== 'trap') drawBar(x, y + 15, 24, b.hp / b.max, dmg > 0.6 ? '#c8493d' : '#d4a63a');
      }
      function drawE(e) {
        const d = n.t, moving = !e.atk && e.pos > C.balance.gatePos + 0.5, sz = SIZE[e.type];
        let [x, y] = pt(e.lane, e.pos, ((e.id * 7) % 5 - 2) * 5);
        const bob = !reduced && moving ? Math.abs(Math.sin(vt * (e.type === 'rider' ? 11 : 6) + e.id)) * (e.type === 'boss' ? 2.5 : 2.2) : 0;
        const lunge = !reduced && e.atk ? Math.sin(vt * 9 + e.id) * 1.6 : 0;
        ctx.fillStyle = 'rgba(0,0,0,.38)'; ctx.beginPath(); ctx.ellipse(x, y + sz * 0.38, sz * 0.36, sz * 0.12, 0, 0, 7); ctx.fill();
        // burning raiders glow softly
        if (n.burns.some(b => b.lane === e.lane) && e.pos <= HK.night.BURN_REACH) { ctx.fillStyle = 'rgba(255,120,30,.18)'; ctx.beginPath(); ctx.ellipse(x, y + sz * 0.2, sz * 0.45, sz * 0.45, 0, 0, 7); ctx.fill(); }
        A.drawShapes(ctx, A.shapes.enemies[e.type], x + lunge * DIR[e.lane][0] * -1, y - bob, sz);
        if (e.hp < e.max) drawBar(x, y - sz / 2 - 7 - bob, e.type === 'boss' ? 40 : 20, e.hp / e.max);
        void d;
      }
      function drawKeep() {
        ctx.fillStyle = 'rgba(0,0,0,.4)'; ctx.beginPath(); ctx.ellipse(CX, CY + 28, 34, 9, 0, 0, 7); ctx.fill();
        A.drawShapes(ctx, A.shapes.keep, CX, CY, 64);
        if (n.rallyT > 0) { ctx.strokeStyle = 'rgba(111,147,201,.8)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(CX, CY, 42, 0, 7); ctx.stroke(); ctx.strokeStyle = 'rgba(111,147,201,.3)'; ctx.lineWidth = 8; ctx.beginPath(); ctx.arc(CX, CY, 42, -1.57, -1.57 + 6.283 * n.rallyT / C.abilities.rally.dur); ctx.stroke(); }
        [[-40, -28], [40, -28], [-40, 34], [40, 34]].forEach((o, i) => drawTorch(CX + o[0], CY + o[1], i * 1.7));
      }

      // tower arrows
      for (let i = shots.length - 1; i >= 0; i--) {
        const s = shots[i]; s.t += dt; const f = s.t / 0.16;
        if (f >= 1) { shots.splice(i, 1); continue; }
        const p = pt(s.lane, s.a + (s.b - s.a) * f, 0), q = pt(s.lane, s.a + (s.b - s.a) * Math.max(0, f - 0.25), 0);
        ctx.strokeStyle = '#f0e6c0'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(q[0], q[1] - 12); ctx.lineTo(p[0], p[1] - 12); ctx.stroke();
      }

      // squad banner
      if (n.focus) {
        const [dx, dy] = DIR[n.focus], px = -dy, py = dx;
        const tp = n.squadMove > 0 || n.squadPos == null ? 38 : n.squadPos + 2;
        const tx = CX + dx * rOf(tp) + px * 0, ty = CY + dy * rOf(tp) + py * 0;
        const off = 17, tgx = tx + px * off, tgy = ty + py * off;
        if (!sq.init) { sq.x = CX; sq.y = CY; sq.init = true; }
        const ease = 1 - Math.exp(-dt * (n.squadMove > 0 ? 3.2 : 5));
        sq.x += (tgx - sq.x) * ease; sq.y += (tgy - sq.y) * ease;
        const moving = n.squadMove > 0, a = moving ? 0.7 : 1;
        ctx.globalAlpha = a;
        ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.beginPath(); ctx.ellipse(sq.x, sq.y + 5, 15, 5, 0, 0, 7); ctx.fill();
        const dots = Math.max(1, Math.min(8, Math.ceil(n.squadN / 2)));
        for (let i = 0; i < dots; i++) { const ax = (i % 4 - 1.5) * 6.5, ay = Math.floor(i / 4) * 6 + 1 + (reduced || !moving ? 0 : Math.sin(vt * 8 + i) * 1.2); ctx.fillStyle = '#6f93c9'; ctx.beginPath(); ctx.arc(sq.x + ax, sq.y + ay, 2.7, 0, 7); ctx.fill(); ctx.fillStyle = '#a9c2ee'; ctx.fillRect(sq.x + ax - 0.8, sq.y + ay - 5, 1.6, 4); }
        ctx.fillStyle = '#8b8f98'; ctx.fillRect(sq.x - 1, sq.y - 26, 2, 24);
        ctx.fillStyle = '#6f93c9'; ctx.beginPath(); ctx.moveTo(sq.x + 1, sq.y - 26); ctx.lineTo(sq.x + 14 + (reduced ? 0 : Math.sin(vt * 3) * 1.5), sq.y - 21); ctx.lineTo(sq.x + 1, sq.y - 15); ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#d4a63a'; ctx.fillRect(sq.x + 2, sq.y - 22.5, 4, 3);
        if (moving) { ctx.strokeStyle = 'rgba(169,194,238,.9)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(sq.x, sq.y - 8, 12, -1.57, -1.57 + 6.283 * (1 - n.squadMove / HK.night.SQUAD_MOVE)); ctx.stroke(); }
        ctx.globalAlpha = 1;
      }

      // particles
      for (let i = parts.length - 1; i >= 0; i--) {
        const p = parts[i]; p.life -= dt; if (p.life <= 0) { parts.splice(i, 1); continue; }
        p.vy += p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt;
        const a = clamp(p.life / p.max, 0, 1);
        ctx.globalAlpha = p.soft ? a * 0.5 : a; ctx.fillStyle = p.col;
        if (p.soft) { ctx.beginPath(); ctx.arc(p.x, p.y, p.s * (1.4 - a * 0.4), 0, 7); ctx.fill(); } else ctx.fillRect(p.x - p.s / 2, p.y - p.s / 2, p.s, p.s);
      }
      ctx.globalAlpha = 1;
      // floating numbers
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
      for (let i = texts.length - 1; i >= 0; i--) {
        const t = texts[i]; t.life -= dt; if (t.life <= 0) { texts.splice(i, 1); continue; }
        if (!reduced) t.y -= 14 * dt;
        const a = clamp(t.life / 0.35, 0, 1);
        ctx.globalAlpha = a; ctx.font = 'bold ' + t.size + 'px system-ui'; ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(8,8,12,.85)'; ctx.strokeText(t.s, t.x, t.y); ctx.fillStyle = t.col; ctx.fillText(t.s, t.x, t.y);
      }
      ctx.globalAlpha = 1;
      ctx.restore();

      // screen layers (no shake): fog, vignette, keep-hit edge, banner
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      const fw = fog.width, fo = reduced ? 0 : (vt * 3 * k) % fw;
      ctx.globalAlpha = 0.9; ctx.drawImage(fog, -fo, 0); ctx.drawImage(fog, fw - fo, 0); ctx.globalAlpha = 1;
      ctx.drawImage(vig, 0, 0);
      if (hurtA > 0) { ctx.globalAlpha = clamp(hurtA, 0, 1) * 0.6; ctx.drawImage(hurt, 0, 0); ctx.globalAlpha = 1; }
      ctx.setTransform(k, 0, 0, k, 0, 0);
      banDraw(dt);
    }

    // ----- HUD -----
    const cache = {};
    function setText(id, v) { if (cache[id] !== v) { cache[id] = v; $(id).textContent = v; } }
    function hud() {
      const n = night, C2 = HK.config;
      setText('nu-kp', 'Keep ' + Math.max(0, Math.ceil(n.keepHp)) + '/' + n.keepMax);
      setText('nu-tr', String(n.troops + n.ally));
      const kb = $('nu-kb'); kb.style.width = Math.max(0, 100 * n.keepHp / n.keepMax) + '%'; kb.style.background = n.keepHp < n.keepMax * 0.35 ? 'var(--danger)' : 'var(--food)';
      ['rally', 'oil'].forEach(a => { $('nu-cd-' + a).style.width = (100 * n.cd[a] / C2.abilities[a].cd) + '%'; });
      if (armed && n.cd.oil > 0) { armed = false; paintButtons(); }
      const rem = { foot: 0, rider: 0, brute: 0, boss: 0 };
      n.spawns.forEach(s => rem[s.type]++); n.enemies.forEach(e => rem[e.type]++);
      types.forEach(t => setText('nu-c-' + t, String(rem[t])));
      let sqt = 'Tap a lane to command';
      if (n.focus) sqt = n.squadMove > 0 ? 'Squad moving ' + C2.laneNames[n.focus] + '...' : 'Squad: ' + C2.laneNames[n.focus] + ' (' + n.squadN + ')';
      setText('nu-sq', sqt);
    }

    // ----- loop -----
    let last = performance.now();
    function loop(now) {
      if (stopped) return;
      const dt = Math.min(0.1, (now - last) / 1000); last = now; vt += dt;
      if (!night.done) {
        let rem = dt * speed;
        while (rem > 0 && !night.done) { const d = Math.min(0.1, rem); N.step(night, d); rem -= d; }
      }
      const evs = night.events.splice(0, night.events.length);
      evs.forEach(onEvent);
      shake = Math.max(0, shake - dt * 14); hurtA = Math.max(0, hurtA - dt / 0.6);
      draw(dt); hud();
      if (night.done && !finished) {
        finished = true; endAt = now + 800;
        banners.length = 0; banner = null;
        say(night.won ? 'Dawn breaks. The keep holds.' : 'The keep has fallen.', 3, night.won ? 'win' : 'boss');
        play(night.won ? 'win' : 'lose');
      }
      if (finished && now >= endAt) { stopped = true; cleanup(); onFinish && onFinish(N.result(night)); return; }
      raf = requestAnimationFrame(loop);
    }
    function cleanup() {
      cancelAnimationFrame(raf);
      cv.removeEventListener('pointerdown', onCanvas);
      btns.forEach(b => b[0].removeEventListener('click', b[1]));
      root.removeEventListener('resize', resize);
    }
    raf = requestAnimationFrame(loop);
    return function stop() { if (stopped) return; stopped = true; cleanup(); };
  }

  HK.nightui = { start };
})(window);
