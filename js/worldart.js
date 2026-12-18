/* Mashup Mayhem: Survivors — HK.worldart: shared world art for the survivors run (no sound, no DOM required except canvases).
   - drawGround(ctx, stageId, camX, camY, viewW, viewH, o): endless themed ground. World point (camX, camY) is drawn at the
     top-left of the view (ctx NOT translated by the caller). 512x512 world chunks are pre-rendered to offscreen canvases
     (LRU cache) so a frame is a handful of drawImage calls. Props are deterministic per 128px tile (hash of tile x,y).
   - iconSVG(id, size, o) / drawIcon(ctx, id, x, y, size): chunky sticker icons for every weapon, passive and evolution id,
     plus the hero super types 'super_nova' | 'super_dash' | 'super_freeze' | 'super_barrage' | 'super_heal' | 'super_rage' |
     'super_army' | 'super_vortex' | 'super_bubble'.
   - drawFxSprite(ctx, name, x, y, size, rot): cached sticker sprites for run-screen juice (FX_SPRITES lists the names:
     rocks, ice, iceblock, flake, shard, plus, heart, missile, flame, spark, twinkle, coin, cloud, drop, bolt, orb, swirl, vein).
   - drawGlow(ctx, col, x, y, r, a): soft cached radial glow.
   - drawShot(ctx, s, x, y, t): projectiles / effects by s.kind with per-weapon flavour (s.weapon).
   - drawGem(ctx, x, y, size, t), drawPickup(ctx, kind, x, y, t).
   Same sticker look as js/charart.js: dark outline #1c1526, flat fills with a darker bottom-right shade. */
(function (root) {
  'use strict';
  const HK = (root.HK = root.HK || {});

  const OL = '#1c1526';
  const LW = 2.4;
  const SO = 2.6;
  const TAU = Math.PI * 2;

  // ------------------------------------------------------------------ colour
  function rgb(h) {
    if (typeof h !== 'string') return null;
    h = h.trim(); if (h[0] === '#') h = h.slice(1);
    if (h.length === 3) h = h.split('').map(c => c + c).join('');
    if (h.length === 8) h = h.slice(0, 6);
    if (!/^[0-9a-fA-F]{6}$/.test(h)) return null;
    const n = parseInt(h, 16); return [n >> 16 & 255, n >> 8 & 255, n & 255];
  }
  function hex(c) { return '#' + c.map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join(''); }
  function mix(a, b, t) { const A = rgb(a) || [136, 136, 136], B = rgb(b) || [0, 0, 0]; return hex(A.map((v, i) => v + (B[i] - v) * t)); }
  function dk(h, t) { return mix(h, '#1a1030', t == null ? 0.3 : t); }
  function lt(h, t) { return mix(h, '#ffffff', t == null ? 0.3 : t); }
  function rgba(h, a) { const c = rgb(h) || [255, 255, 255]; return 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + a + ')'; }

  // ------------------------------------------------------------------ path helpers (SVG path data, canvas via cached Path2D)
  const P = n => Math.round(n * 100) / 100;
  function D(s, ...v) { let o = s[0]; for (let i = 0; i < v.length; i++) o += (typeof v[i] === 'number' ? P(v[i]) : v[i]) + s[i + 1]; return o; }
  function circ(cx, cy, r) { return D`M${cx - r} ${cy}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0Z`; }
  function ell(cx, cy, rx, ry) { return D`M${cx - rx} ${cy}a${rx} ${ry} 0 1 0 ${2 * rx} 0a${rx} ${ry} 0 1 0 ${-2 * rx} 0Z`; }
  function rr(x, y, w, h, r) {
    r = Math.max(0, Math.min(r, w / 2, h / 2));
    if (r < 0.01) return D`M${x} ${y}H${x + w}V${y + h}H${x}Z`;
    return D`M${x + r} ${y}H${x + w - r}A${r} ${r} 0 0 1 ${x + w} ${y + r}V${y + h - r}A${r} ${r} 0 0 1 ${x + w - r} ${y + h}H${x + r}A${r} ${r} 0 0 1 ${x} ${y + h - r}V${y + r}A${r} ${r} 0 0 1 ${x + r} ${y}Z`;
  }
  function poly(pts) { return 'M' + pts.map(p => P(p[0]) + ' ' + P(p[1])).join('L') + 'Z'; }
  function capsule(x1, y1, x2, y2, r) {
    const a = Math.atan2(y2 - y1, x2 - x1), nx = -Math.sin(a) * r, ny = Math.cos(a) * r;
    return D`M${x1 + nx} ${y1 + ny}L${x2 + nx} ${y2 + ny}A${r} ${r} 0 0 0 ${x2 - nx} ${y2 - ny}L${x1 - nx} ${y1 - ny}A${r} ${r} 0 0 0 ${x1 + nx} ${y1 + ny}Z`;
  }
  function star(cx, cy, R, r, n, rot) {
    const pts = []; rot = rot == null ? -Math.PI / 2 : rot;
    for (let i = 0; i < n * 2; i++) { const a = rot + i * Math.PI / n, q = i % 2 ? r : R; pts.push([cx + Math.cos(a) * q, cy + Math.sin(a) * q]); }
    return poly(pts);
  }
  function heart(cx, cy, s) {
    return D`M${cx} ${cy + s * 0.95}C${cx - s * 1.5} ${cy - s * 0.05} ${cx - s * 0.75} ${cy - s * 1.25} ${cx} ${cy - s * 0.4}C${cx + s * 0.75} ${cy - s * 1.25} ${cx + s * 1.5} ${cy - s * 0.05} ${cx} ${cy + s * 0.95}Z`;
  }
  function rotAbout(a, cx, cy) { const c = Math.cos(a), s = Math.sin(a); return [c, s, -s, c, cx - c * cx + s * cy, cy - s * cx - c * cy]; }

  const P2D = new Map();
  function path2d(d) {
    let p = P2D.get(d);
    if (!p) { p = new Path2D(d); if (P2D.size > 4000) P2D.clear(); P2D.set(d, p); }
    return p;
  }

  // ------------------------------------------------------------------ hashing / rng
  function hashStr(s) { let h = 2166136261; s = String(s); for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  function h2(x, y, s) {
    let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(s | 0, 2246822519)) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16; return h >>> 0;
  }
  function rng(seed) { let a = seed >>> 0; return function () { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

  function mkCanvas(w, h) {
    w = Math.max(1, Math.ceil(w)); h = Math.max(1, Math.ceil(h));
    if (typeof OffscreenCanvas !== 'undefined') { try { return new OffscreenCanvas(w, h); } catch (e) { /* fall through */ } }
    const c = document.createElement('canvas'); c.width = w; c.height = h; return c;
  }

  // device scale of a context, cached per context (getTransform allocates; refresh every 64 calls)
  let DEV_CTX = null, DEV_N = 0, DEV_V = 1;
  function devScale(ctx) {
    if (ctx !== DEV_CTX || ++DEV_N > 64) {
      DEV_CTX = ctx; DEV_N = 0;
      if (ctx.getTransform) { const m = ctx.getTransform(); DEV_V = Math.hypot(m.a, m.b) || 1; } else DEV_V = 1;
    }
    return DEV_V;
  }

  // ------------------------------------------------------------------ sticker shape builder (64 box), shared by icons, sprites
  // shape: { d, f:fill|'none', sd?:shade, so?, lw?:outline (0 = none), sc?:stroke colour, op?, eo?, tf? }
  function Bld() { this.s = []; this.tf = null; }
  Bld.prototype.add = function (d, f, o) { const s = { d, f }; if (this.tf) s.tf = this.tf; if (o) for (const k in o) s[k] = o[k]; this.s.push(s); return s; };
  Bld.prototype.sh = function (d, f, o) { return this.add(d, f, Object.assign({ sd: dk(f, 0.28) }, o)); };
  Bld.prototype.flat = function (d, f, o) { return this.add(d, f, Object.assign({ lw: 0 }, o)); };
  Bld.prototype.line = function (d, c, w, o) { return this.add(d, 'none', Object.assign({ sc: c || OL, lw: w || LW }, o)); };
  Bld.prototype.sline = function (d, c, w, o) { this.line(d, OL, w + 2.4, o); this.line(d, c, w, o); };

  let UID = 0;
  function shapesSVG(shapes, pre) {
    let o = '';
    for (let i = 0; i < shapes.length; i++) {
      const s = shapes[i];
      const op = s.op != null && s.op < 1 ? ` opacity="${s.op}"` : '';
      const rule = s.eo ? ' fill-rule="evenodd"' : '';
      let part = '';
      if (s.f && s.f !== 'none') {
        if (s.sd) {
          const id = pre + i, so = s.so || SO;
          part += `<clipPath id="${id}"><path d="${s.d}"${s.eo ? ' clip-rule="evenodd"' : ''}/></clipPath><path d="${s.d}" fill="${s.sd}"${rule}/><g clip-path="url(#${id})"><path d="${s.d}" fill="${s.f}"${rule} transform="translate(${P(-so)} ${P(-so * 0.85)})"/></g>`;
        } else part += `<path d="${s.d}" fill="${s.f}"${rule}/>`;
      }
      const lw = s.lw == null ? LW : s.lw;
      if (lw > 0) part += `<path d="${s.d}" fill="none" stroke="${s.sc || OL}" stroke-width="${lw}"/>`;
      if (s.tf || op) part = `<g${s.tf ? ` transform="matrix(${s.tf.map(P).join(' ')})"` : ''}${op}>${part}</g>`;
      o += part;
    }
    return o;
  }
  function paintShapes(ctx, shapes, lwMul) {
    lwMul = lwMul || 1;
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    for (const s of shapes) {
      const p = path2d(s.d);
      ctx.save();
      if (s.tf) ctx.transform(s.tf[0], s.tf[1], s.tf[2], s.tf[3], s.tf[4], s.tf[5]);
      ctx.globalAlpha = s.op != null ? s.op : 1;
      const rule = s.eo ? 'evenodd' : 'nonzero';
      const lw = (s.lw == null ? LW : s.lw) * (s.sc && s.sc !== OL ? 1 : lwMul);
      // thick outline first (under the fill) so a bigger lwMul does not eat into small fills
      if (lw > 0 && s.f && s.f !== 'none' && lwMul > 1) { ctx.lineWidth = lw; ctx.strokeStyle = s.sc || OL; ctx.stroke(p); }
      if (s.f && s.f !== 'none') {
        if (s.sd) {
          const so = s.so || SO;
          ctx.fillStyle = s.sd; ctx.fill(p, rule);
          ctx.save(); ctx.clip(p, rule); ctx.translate(-so, -so * 0.85); ctx.fillStyle = s.f; ctx.fill(p, rule); ctx.restore();
        } else { ctx.fillStyle = s.f; ctx.fill(p, rule); }
      }
      if (lw > 0) { ctx.lineWidth = (s.f && s.f !== 'none' && lwMul > 1) ? lw / lwMul : lw; ctx.strokeStyle = s.sc || OL; ctx.stroke(p); }
      ctx.restore();
    }
  }

  // ------------------------------------------------------------------ icon designs (64 box)
  const C = { red: '#e23b3b', redD: '#a81e2a', yel: '#ffd84a', gold: '#ffd34d', white: '#ffffff', wsh: '#cfd6e6', steel: '#c0c8d2', blue: '#3bd3ff', pink: '#ff70a6', green: '#5dd84a' };
  function steam(b, xs, y) { let d = ''; for (const x of xs) d += D`M${x} ${y}q-3 -3 0 -6t0 -6`; b.sline(d, '#ffffff', 1.8); }
  function shine(b, x, y, rx, ry, op) { b.flat(ell(x, y, rx, ry), '#ffffff', { op: op == null ? 0.45 : op }); }
  function speedLines(b, pts, c) { let d = ''; for (const [x, y, l] of pts) d += D`M${x} ${y}h${l}`; b.sline(d, c || '#ffffff', 2); }

  const ICON = {};
  // ---- weapons
  ICON.dodgeball = b => {
    speedLines(b, [[2, 26, 10], [0, 38, 12], [4, 50, 9]]);
    b.add(circ(36, 34, 22), '#ff5a4e', { sd: '#c0302a', so: 3.5 });
    b.line(D`M21 18Q33 34 21 50M51 18Q39 34 51 50`, '#c0302a', 2.4);
    b.line(D`M14 34H58`, '#c0302a', 2.4);
    shine(b, 28, 22, 6.5, 4);
  };
  ICON.paper_planes = b => {
    b.line(D`M6 52q10 -2 14 -10t12 -8`, '#ffffff', 2, { dash: '3 4', op: 0.9 });
    b.add(D`M6 30L60 8L36 56L28 38Z`, '#f4f1e6', { sd: '#cfc8b0', so: 2.6 });
    b.add(D`M28 38L60 8L22 32Z`, '#ffffff', { lw: 2 });
    b.add(D`M28 38L36 56L32 40Z`, '#d8d0b8', { lw: 1.8 });
    b.line(D`M40 24l6 -3M38 30l8 -4`, '#e23b3b', 1.4);
  };
  ICON.confetti_cannon = b => {
    b.add(D`M6 56L16 30L36 50Z`, '#8a4fd8', { sd: '#5e2fa8', so: 2.4 });
    b.line(D`M12 46L24 54M10 52L16 56`, '#ffd23f', 2.2);
    b.add(D`M16 30L36 50L40 46L20 26Z`, '#ffd23f', { lw: 2 });
    const bits = [[40, 12, '#ff5c8a', 0.4], [54, 22, '#3bd3ff', -0.6], [30, 10, '#ffd23f', 1], [58, 38, '#5dff8a', 0.2], [46, 30, '#ff8a3d', 0.8], [24, 18, '#3bd3ff', -0.3]];
    for (const [x, y, c, r] of bits) { b.tf = rotAbout(r, x, y); b.add(rr(x - 3.4, y - 1.8, 6.8, 3.6, 1), c, { lw: 1.4 }); }
    b.tf = null;
    b.add(circ(36, 22, 2.4), '#ff8a3d', { lw: 1.3 }); b.add(circ(50, 48, 2.2), '#3bd3ff', { lw: 1.3 });
    b.add(star(48, 4, 4, 1.6, 4), '#ffffff', { lw: 1.2 });
  };
  ICON.ramen_orbit = b => {
    steam(b, [22, 32], 16);
    b.sline(D`M38 28L56 4M43 29L61 8`, '#d9a05b', 2.6);
    b.add(D`M5 30H59Q59 56 32 58Q5 56 5 30Z`, '#e8483c', { sd: '#b02a22', so: 3 });
    b.line(D`M11 42q3.5 -3 7 0t7 0t7 0t7 0t7 0t7 0`, '#ffffff', 1.8);
    b.add(ell(32, 30, 27, 7.5), '#f2b84b', { lw: 2.4 });
    b.line(D`M12 30q3 -3 6 0t6 0t6 0t6 0t6 0t6 0t6 0M14 33q3 -3 6 0t6 0t6 0t6 0t6 0t6 0`, '#fff2b0', 1.8);
    b.add(ell(20, 27.5, 6, 4), '#ffffff', { lw: 1.6 }); b.flat(circ(20, 27.5, 2.4), '#ffb02e');
    b.add(circ(43, 28, 4.4), '#ffffff', { lw: 1.6 }); b.line(D`M43 28m-1.5 0a1.5 1.5 0 1 1 1.5 1.5a2.8 2.8 0 1 1 -2.8 -2.8`, '#ff6fa8', 1.2);
    b.add(D`M48 50q6 -2 9 -9q2 4 -2 9q-3 3 -7 0Z`, '#ff3b2b', { lw: 1.6 });
  };
  ICON.bad_vibes = b => {
    b.add(D`M10 40Q2 40 4 30Q6 22 14 24Q16 10 30 10Q42 8 46 18Q58 16 60 28Q62 40 50 40Z`, '#9b5de5', { sd: '#6a34b0', so: 3 });
    b.line(D`M20 27l7 3M44 27l-7 3`, OL, 2.2);
    b.flat(circ(24, 32, 2.3), OL); b.flat(circ(40, 32, 2.3), OL);
    b.line(D`M26 38Q32 34 38 38`, OL, 2.2);
    b.add(D`M22 44L17 52H22L19 60L28 48H23L26 44Z`, '#ffe14d', { lw: 1.6 });
    b.add(D`M40 44q-3 6 0 8q3 -2 0 -8Z`, '#7fd3ff', { lw: 1.4 }); b.add(D`M50 46q-3 6 0 8q3 -2 0 -8Z`, '#7fd3ff', { lw: 1.4 });
    shine(b, 22, 18, 5, 3, 0.35);
  };
  ICON.sticky_fan_mail = b => {
    b.add(D`M14 44V54Q14 60 17.5 60Q21 60 21 54V44Z`, '#ff9ac0', { lw: 1.8 });
    b.add(D`M40 44V50Q40 55 43 55Q46 55 46 50V44Z`, '#ff9ac0', { lw: 1.8 });
    b.add(rr(6, 12, 52, 36, 5), '#ff70a6', { sd: '#d84a84', so: 3 });
    b.line(D`M8 46L26 30M56 46L38 30`, '#d84a84', 1.6);
    b.line(D`M8 15L32 34L56 15`, OL, 2.2);
    b.add(heart(32, 34, 8), '#e23b3b', { sd: '#a81e2a', so: 1.6, lw: 2 });
    b.flat(heart(29.5, 31.5, 2), '#ffffff', { op: 0.6 });
    b.add(heart(54, 8, 4.4), '#ffffff', { lw: 1.4 });
  };
  ICON.group_chat = b => {
    b.add(D`M26 4H54Q60 4 60 10V24Q60 30 54 30H52L56 38L44 30H26Q20 30 20 24V10Q20 4 26 4Z`, '#5dff8a', { sd: '#2fbf5a', so: 2.4 });
    b.add(D`M10 16H42Q48 16 48 22V44Q48 50 42 50H22L10 60L13 50H10Q4 50 4 44V22Q4 16 10 16Z`, '#6fe3ff', { sd: '#2fa8d0', so: 3 });
    b.add(D`M30 20L16 36H25L20 48L36 30H27L32 20Z`, '#ffe14d', { sd: '#f0b020', so: 1.4, lw: 1.8 });
    b.add(circ(54, 46, 7), '#e23b3b', { lw: 2 });
    b.flat(rr(52.9, 41.4, 2.2, 5.6, 1), '#ffffff'); b.flat(circ(54, 49.6, 1.3), '#ffffff');
  };
  ICON.spare_plumbing = b => {
    b.tf = rotAbout(-Math.PI / 4, 32, 32);
    b.add(capsule(14, 32, 46, 32, 5.2), '#c0c8d2', { sd: '#7d8a9c', so: 2.2 });
    b.add(capsule(14, 32, 29, 32, 6.4), '#e23b3b', { sd: '#a81e2a', so: 2.2 });
    b.line(D`M18 27.8v8.4M22 27.6v8.8M26 27.8v8.4`, '#a81e2a', 1.4);
    b.add(D`M58.04 27.4A11.2 11.2 0 1 0 58.04 36.6L49.5 36.6L49.5 27.4Z`, '#c0c8d2', { sd: '#7d8a9c', so: 2.4 });
    b.add(circ(7.5, 32, 7.5) + circ(7.5, 32, 3.2), '#c0c8d2', { eo: true, sd: '#7d8a9c', so: 2 });
    b.flat(rr(31, 28.6, 13, 2, 1), '#ffffff', { op: 0.6 });
    b.tf = null;
  };
  ICON.barrel_toss = b => {
    b.add(D`M16 12Q32 8 48 12Q55 33 48 54Q32 58 16 54Q9 33 16 12Z`, '#b0602d', { sd: '#7a3e1a', so: 3 });
    b.line(D`M24 11Q20 33 24 56M32 10V57M40 11Q44 33 40 56`, '#7a3e1a', 1.4);
    b.add(D`M12.6 19Q32 15 51.4 19L52 25Q32 21 12 25Z`, '#6b7688', { lw: 1.8 });
    b.add(D`M12 41Q32 45 52 41L51.4 47Q32 51 12.6 47Z`, '#6b7688', { lw: 1.8 });
    b.add(ell(32, 12, 16, 4), '#d9884a', { lw: 2 });
    b.add(rr(24, 27, 16, 11, 2), '#ffd84a', { lw: 1.6 });
    b.add(D`M32 28.5L37.5 36.5H26.5Z`, OL, { lw: 0 }); b.flat(rr(31.3, 30.8, 1.4, 3, 0.6), '#ffd84a'); b.flat(circ(32, 35, 0.8), '#ffd84a');
    b.sline(D`M46 10Q52 2 58 6`, '#e8d0a0', 1.6); b.add(star(58.5, 5.5, 5, 2, 6), '#ffe14d', { lw: 1.2 });
  };
  ICON.laser_pointer = b => {
    b.line(D`M36 28L57 7`, '#ff2d55', 8, { op: 0.3 });
    b.sline(D`M36 28L57 7`, '#ff6b81', 2.6);
    b.add(star(57, 7, 8, 2.6, 4, 0), '#ffffff', { lw: 1.4 });
    b.add(circ(57, 7, 2.6), '#ff2d55', { lw: 0 });
    b.add(capsule(8, 56, 33, 31, 6.4), '#3a3f55', { sd: '#22253a', so: 2 });
    b.add(capsule(30, 34, 38, 26, 4.2), '#cfd8e3', { sd: '#8d99a8', so: 1.4 });
    b.add(circ(20, 44, 3.2), '#ff2d55', { lw: 1.6 });
    b.flat(capsule(12, 47, 24, 35, 1.2), '#ffffff', { op: 0.3 });
  };
  ICON.rubber_chicken = (b, clean) => {
    b.sline(D`M40 48L43 59M49 46L54 57`, '#ff8a2b', 2.6);
    b.add(capsule(30, 37, 18, 20, 6.6), '#ffe14d', { sd: '#e0b020', so: 2 });
    b.add(D`M20 39Q22 24 42 24Q60 25 61 39Q60 53 42 53Q22 53 20 39Z`, '#ffe14d', { sd: '#e0b020', so: 3 });
    b.add(D`M58 30l6 -4l-1 6l5 1l-7 4Z`, '#ffe14d', { lw: 1.8 });
    b.add(ell(43, 38, 10, 6), '#ffd02a', { sd: '#e0b020', so: 1.6, lw: 2, tf: rotAbout(-0.35, 43, 38) });
    b.add(D`M9 8Q8 0 13 3Q15 -2 19 2.5Q24 1 23 8Z`, '#e23b3b', { lw: 2 });
    b.add(circ(16, 16, 10.5), '#ffe14d', { sd: '#e0b020', so: 2.4 });
    b.add(D`M7 14L-3 18L7 22Z`, '#ff8a2b', { lw: 2 });
    b.line(D`M12 10.5l5 5M17 10.5l-5 5`, OL, 2);
    b.add(D`M19 25Q17 31 20.5 32Q23.5 29 19 25Z`, '#e23b3b', { lw: 1.6 });
    shine(b, 34, 30, 5, 2.4, 0.5);
    if (!clean) b.sline(D`M60 50l4 3M58 56l3 4M2 32l-3 1`, '#ffffff', 1.6);
  };
  ICON.intern_army = b => {
    b.add(D`M17 60V46Q17 37 32 37Q47 37 47 46V60Z`, '#ffffff', { sd: '#cfd6e6', so: 2.5 });
    b.add(D`M30 38H34L35.5 51L32 55L28.5 51Z`, '#e23b3b', { lw: 1.6 });
    b.sline(D`M23 40Q24 48 25 50`, '#3bd3ff', 1);
    b.add(rr(21, 49, 8, 9, 1.5), '#4ecdc4', { lw: 1.5 });
    b.add(circ(32, 23, 14), '#f4c49a', { sd: '#d8a070', so: 2.6 });
    b.add(D`M17.5 22Q17 7 32 7Q47 7 46.5 22Q41 13 32 15Q24 13 17.5 22Z`, '#4a3020', { lw: 2 });
    b.add(circ(26, 24, 4.6) + circ(38, 24, 4.6), '#e6f7ff', { lw: 1.8 });
    b.line(D`M30.6 24H33.4`, OL, 1.6);
    b.flat(circ(26.3, 24.6, 1.6), OL); b.flat(circ(38.3, 24.6, 1.6), OL);
    b.line(D`M28 31Q32 34 36 31`, OL, 1.6);
    b.add(D`M46 40H57L55 58H48Z`, '#ffffff', { sd: '#cfd6e6', so: 1.6, lw: 2 });
    b.flat(rr(47, 45, 9.4, 5, 1), '#c98a4a');
    b.add(rr(45, 36.5, 13, 4.6, 1.8), '#4ecdc4', { lw: 1.6 });
    steam(b, [52], 33);
  };
  ICON.selfie_stick = b => {
    b.sline(D`M10 58L34 26`, '#8d99a8', 3.4);
    b.add(capsule(6, 61, 13, 52, 3.8), '#2b2b38', { lw: 2 });
    b.tf = rotAbout(0.38, 42, 18);
    b.add(rr(30, 2, 24, 34, 5), '#3a3f55', { sd: '#22253a', so: 2.2 });
    b.add(rr(33, 6, 18, 25, 2.5), '#6fe3ff', { lw: 1.4 });
    b.flat(D`M35 26L49 8V14L39 26Z`, '#ffffff', { op: 0.5 });
    b.add(heart(42, 17, 4.4), '#ff3b5c', { lw: 1.4 });
    b.tf = null;
    b.sline(D`M56 40l5 3M58 32l6 0M14 22l-5 -4`, '#ffe14d', 1.8);
  };
  ICON.pizza_rain = b => {
    b.sline(D`M10 4v8M20 2v6M54 34v8`, '#ffffff', 1.8);
    b.add(D`M8 18Q32 6 58 20L34 60Z`, '#ffcf5a', { sd: '#e0a030', so: 3 });
    b.add(D`M8 18Q32 6 58 20L56 26Q32 14 11 24Z`, '#d98b3a', { sd: '#a8642a', so: 1.6 });
    b.add(circ(26, 30, 4.6), '#e23b3b', { lw: 1.6 }); b.add(circ(40, 30, 4.2), '#e23b3b', { lw: 1.6 }); b.add(circ(33, 44, 4), '#e23b3b', { lw: 1.6 });
    b.flat(circ(24.8, 29, 1.2), '#ffffff', { op: 0.5 });
    b.add(D`M30 50Q31 56 33 54Q34 52 33 48Z`, '#ffe98a', { lw: 1.4 });
    b.flat(ell(43, 40, 1.8, 1.2), '#5dbf4a'); b.flat(ell(22, 38, 1.8, 1.2), '#5dbf4a');
  };
  ICON.banana_mines = b => {
    b.flat(ell(32, 56, 24, 4.5), '#000000', { op: 0.18 });
    b.add(D`M29 31Q12 33 5 52Q14 55 20 45Q25 37 32 35Z`, '#ffe135', { sd: '#e0a92a', so: 2.4 });
    b.add(D`M35 31Q52 33 59 52Q50 55 44 45Q39 37 32 35Z`, '#ffe135', { sd: '#e0a92a', so: 2.4 });
    b.add(D`M27.5 33Q25 49 32 59Q39 49 36.5 33Z`, '#fff3a0', { sd: '#e8c84a', so: 2 });
    b.add(D`M25 32Q23 16 32 13Q41 16 39 32Q32 36 25 32Z`, '#ffe135', { sd: '#e0a92a', so: 2.4 });
    b.add(rr(29.5, 5, 5, 10, 2), '#6b4a22', { lw: 1.8 });
    b.flat(circ(13, 46, 1.4), '#8a5a2b'); b.flat(circ(52, 47, 1.6), '#8a5a2b'); b.flat(circ(35, 22, 1.2), '#8a5a2b');
    shine(b, 29, 20, 2, 4, 0.5);
  };
  // ---- passives
  ICON.protein_shake = b => {
    b.add(rr(21, 4, 22, 8, 3), '#2b2b38', { lw: 2 }); b.add(rr(29, 0, 6, 6, 2), '#2b2b38', { lw: 1.8 });
    b.add(D`M16 14H48L45 58Q45 60 42 60H22Q19 60 19 58Z`, '#8a4fd8', { sd: '#5e2fa8', so: 3 });
    b.add(rr(15, 11, 34, 6, 2), '#2b2b38', { lw: 2 });
    b.add(rr(22, 26, 20, 20, 4), '#ffffff', { lw: 1.8 });
    b.add(D`M26 40Q26 32 31 31Q34 28 37 31Q40 34 37 37Q34 41 26 40Z`, '#f4c49a', { lw: 1.6 });
    b.line(D`M31 31Q32 34 35 35`, OL, 1.2);
    shine(b, 22, 22, 2, 5, 0.35);
  };
  ICON.espresso = b => {
    steam(b, [24, 32, 40], 18);
    b.sline(D`M46 30Q56 30 54 38Q52 44 44 43`, '#ffffff', 3);
    b.add(D`M14 22H50L46 48Q45 52 40 52H24Q19 52 18 48Z`, '#ffffff', { sd: '#cfd6e6', so: 3 });
    b.flat(ell(32, 25, 17.5, 3.4), '#5a3a1f'); b.flat(ell(29, 24.4, 6, 1.2), '#c98a4a', { op: 0.8 });
    b.add(ell(32, 55, 24, 5), '#ffffff', { sd: '#cfd6e6', so: 1.6 });
    b.add(D`M33 30L26 39H31L28 47L37 37H32L35 30Z`, '#ffd84a', { lw: 1.5 });
  };
  ICON.big_energy = b => {
    b.line(D`M32 2V10M32 54V62M2 32H10M54 32H62M11 11l5 5M53 11l-5 5M11 53l5 -5M53 53l-5 -5`, '#ffe14d', 2.4);
    b.add(star(32, 33, 25, 12, 5), '#ffd23f', { sd: '#e09a10', so: 3 });
    b.add(D`M18 28H46V31Q46 37 40 37Q35 37 34 32H30Q29 37 24 37Q18 37 18 31Z`, '#2b2b38', { lw: 1.6 });
    b.flat(D`M21 30l4 0l-2 4Z`, '#ffffff', { op: 0.5 });
    b.line(D`M26 42Q32 46 38 41`, OL, 2);
  };
  ICON.heelys = b => {
    speedLines(b, [[0, 30, 10], [2, 40, 8]]);
    b.add(D`M10 46Q8 28 18 24L30 20Q34 30 44 32L54 36Q60 38 60 46Z`, '#3bd3ff', { sd: '#1f8ab0', so: 3 });
    b.add(D`M8 44H60Q62 44 62 48Q62 52 58 52H12Q8 52 8 48Z`, '#ffffff', { sd: '#cfd6e6', so: 1.6 });
    b.add(D`M26 34L40 38L34 40L46 44`, 'none', { lw: 0 });
    b.sline(D`M24 34L36 38L32 41L46 44`, '#ffd84a', 2);
    b.line(D`M22 26l4 4M27 24l4 4`, '#ffffff', 1.6);
    b.add(circ(17, 55, 5.4), '#ff3df2', { lw: 2 }); b.flat(circ(17, 55, 2), '#ffffff');
    b.add(circ(52, 55, 5.4), '#5dff8a', { lw: 2 }); b.flat(circ(52, 55, 2), '#ffffff');
  };
  ICON.xl_hoodie = b => {
    b.add(D`M20 14Q32 4 44 14L58 24L54 38L48 34V58H16V34L10 38L6 24Z`, '#ff8a3d', { sd: '#c05a1a', so: 3 });
    b.add(D`M22 14Q32 26 42 14Q38 8 32 8Q26 8 22 14Z`, '#c05a1a', { lw: 2 });
    b.add(rr(22, 42, 20, 10, 4), '#ff9e5a', { lw: 1.8 });
    b.sline(D`M28 20V30M36 20V30`, '#ffffff', 1.4);
    b.add(rr(36, 34, 10, 7, 2), '#ffffff', { lw: 1.4 });
    b.flat(D`M38.5 36h5M38.5 38.6h5`, 'none'); b.line(D`M38.5 36.3h5M38.5 38.8h3`, OL, 1);
  };
  ICON.chicken_soup = b => {
    steam(b, [20, 30], 20);
    b.sline(D`M44 30L54 12`, '#f0d0a0', 4);
    b.add(circ(55, 10, 4.4), '#fff3e0', { lw: 1.8 }); b.add(circ(51, 8, 3.6), '#fff3e0', { lw: 1.8 });
    b.add(D`M38 30Q36 22 42 20Q48 20 47 28Z`, '#d98b3a', { sd: '#a8642a', so: 1.6 });
    b.add(D`M5 30H59Q59 56 32 58Q5 56 5 30Z`, '#5ab8ff', { sd: '#2f7ad0', so: 3 });
    b.line(D`M12 44h40`, '#ffffff', 1.8, { dash: '4 4' });
    b.add(ell(32, 30, 27, 7.5), '#ffd36b', { lw: 2.4 });
    b.flat(circ(20, 29, 2.4), '#ff8a3d'); b.flat(circ(28, 32, 2), '#ff8a3d'); b.flat(rr(30, 26.5, 6, 2.4, 1), '#5dd84a'); b.flat(circ(14, 31, 1.6), '#5dd84a');
    b.add(heart(32, 8, 4.4), '#ff3b5c', { lw: 1.4 });
  };
  ICON.fridge_magnet = b => {
    b.add(D`M12 12H26V34Q26 42 32 42Q38 42 38 34V12H52V34Q52 56 32 56Q12 56 12 34Z`, '#e23b3b', { sd: '#b0202a', so: 3 });
    b.add(rr(12, 6, 14, 11, 2), '#e6ecf3', { lw: LW }); b.add(rr(38, 6, 14, 11, 2), '#e6ecf3', { lw: LW });
    b.flat(rr(15, 22, 3, 12, 1.5), '#ffffff', { op: 0.45 });
    b.sline(D`M4 4l4 4M60 4l-4 4M32 1v6`, '#ffe14d', 1.6);
    b.add(star(32, 49, 4, 1.8, 5), '#ffe14d', { lw: 1.2 });
  };
  ICON.bubble_wrap = b => {
    b.add(D`M8 12L52 6L58 50L14 58Z`, '#dff4ff', { sd: '#a8d4ec', so: 3, op: 1 });
    for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) {
      const x = 17 + i * 10 + j * 1.2, y = 17 + j * 10 - i * 1.4;
      if (i === 2 && j === 1) { b.add(star(x, y, 5, 2, 6), '#ffe14d', { lw: 1.4 }); continue; }
      b.add(circ(x, y, 3.8), '#ffffff', { lw: 1.4, sc: '#6aa8cc' }); b.flat(circ(x - 1.2, y - 1.2, 1.1), '#ffffff');
    }
    b.add(D`M8 12L52 6L58 50L14 58Z`, 'none', { lw: 2.4 });
    b.add(D`M46 52l6 -2M50 58l4 -4`, 'none', { lw: 1.6, sc: '#ffffff' });
  };
  ICON.lucky_sock = b => {
    b.sline(D`M8 26q-4 -6 0 -12t0 -12M58 30q-4 -6 0 -12t0 -12`, '#9cff3d', 1.8);
    b.add(D`M20 6H42V32Q42 38 48 40L52 42Q61 46 57 55Q52 61 44 58L26 51Q18 47 19 38Z`, '#ffffff', { sd: '#cfd6e6', so: 3 });
    b.flat(rr(21.2, 10, 19.6, 4, 0), '#e23b3b'); b.flat(rr(21.2, 17, 19.6, 4, 0), '#3b6fb0');
    b.flat(ell(52, 51, 4.6, 4), '#d8c8a8'); b.flat(ell(23, 44, 3, 3.6), '#d8c8a8');
    b.add(heart(30, 31, 3.6), '#3fae5a', { lw: 1.2 }); b.add(heart(30, 31, 3.6), '#3fae5a', { lw: 1.2, tf: rotAbout(Math.PI / 2, 30, 30) });
    b.add(heart(30, 31, 3.6), '#3fae5a', { lw: 1.2, tf: rotAbout(Math.PI, 30, 30) }); b.add(heart(30, 31, 3.6), '#3fae5a', { lw: 1.2, tf: rotAbout(-Math.PI / 2, 30, 30) });
  };
  ICON.participation_trophy = b => {
    b.add(D`M18 12Q4 12 8 24Q12 32 22 32`, 'none', { lw: 0 });
    b.sline(D`M20 14Q6 12 9 24Q12 31 22 32M44 14Q58 12 55 24Q52 31 42 32`, '#ffd34d', 3);
    b.add(D`M16 8H48V20Q48 38 32 40Q16 38 16 20Z`, '#ffd34d', { sd: '#e0a020', so: 3 });
    b.add(rr(28, 38, 8, 8, 1), '#e0a020', { lw: 2 });
    b.add(rr(18, 46, 28, 10, 2), '#8a5a2b', { sd: '#5a3a1a', so: 2 });
    b.add(rr(24, 49, 16, 4, 1), '#e6ecf3', { lw: 1.2 });
    b.add(star(32, 22, 7, 3, 5), '#ffffff', { lw: 1.4 });
    shine(b, 21, 16, 2, 5, 0.5);
  };
  ICON.copy_paste = b => {
    b.add(rr(6, 6, 32, 40, 4), '#e6ecf3', { sd: '#b8c4d0', so: 2.4 });
    b.line(D`M12 16h20M12 23h20M12 30h14`, '#8d99a8', 2);
    b.add(rr(22, 18, 32, 40, 4), '#ffffff', { sd: '#cfd6e6', so: 2.4 });
    b.line(D`M28 28h20M28 35h20M28 42h14`, '#8d99a8', 2);
    b.add(circ(50, 50, 10), '#5dff8a', { sd: '#2fbf5a', so: 1.6 });
    b.flat(rr(48, 43.5, 4, 13, 1.5), '#ffffff'); b.flat(rr(43.5, 48, 13, 4, 1.5), '#ffffff');
  };
  ICON.long_weekend = b => {
    b.add(circ(48, 14, 9), '#ffd34d', { lw: 2 });
    b.line(D`M48 0v-2M60 14h2M57 5l2 -2M39 5l-2 -2M57 23l2 2`, '#ffd34d', 2);
    b.add(rr(6, 14, 40, 42, 5), '#ffffff', { sd: '#cfd6e6', so: 3 });
    b.add(D`M6 19Q6 14 11 14H41Q46 14 46 19V25H6Z`, '#e23b3b', { lw: 2.2 });
    b.sline(D`M14 10v8M38 10v8`, '#8d99a8', 1.8);
    b.flat(rr(12, 30, 6, 5, 1), '#cfd6e6'); b.flat(rr(23, 30, 6, 5, 1), '#cfd6e6'); b.flat(rr(12, 40, 6, 5, 1), '#cfd6e6');
    b.add(rr(23, 40, 17, 11, 2), '#5dff8a', { lw: 1.6 }); b.add(rr(34, 30, 6, 5, 1), '#5dff8a', { lw: 1.2 });
    b.sline(D`M31 50V43`, '#8a5a2b', 1.4); b.add(D`M27 44Q31 39 35 44Q31 42 27 44Z`, '#3fae5a', { lw: 1.2 });
  };
  // ---- pickups / misc
  ICON.chest = b => {
    b.flat(ell(32, 58, 26, 4), '#000000', { op: 0.2 });
    b.add(rr(7, 28, 50, 28, 3), '#c97a3a', { sd: '#8a4a1e', so: 3 });
    b.add(D`M7 31V22Q7 8 32 8Q57 8 57 22V31Z`, '#d98b4a', { sd: '#9a5a2a', so: 3 });
    b.line(D`M14 40H50M14 48H50`, '#8a4a1e', 1.4);
    b.add(rr(13, 8.5, 7, 47, 1.5), '#ffd34d', { lw: 1.8 }); b.add(rr(44, 8.5, 7, 47, 1.5), '#ffd34d', { lw: 1.8 });
    b.add(rr(6, 27, 52, 6, 2), '#ffd34d', { sd: '#e0a020', so: 1.2, lw: 2 });
    b.add(rr(26, 24, 12, 14, 3), '#ffe98a', { sd: '#e0a020', so: 1.4, lw: 2 });
    b.flat(D`M32 28.6a2 2 0 1 1 0.01 0ZM31 30h2l0.8 4.6h-3.6Z`, OL);
    shine(b, 22, 14, 5, 2.4, 0.35);
  };
  ICON.magnet = ICON.fridge_magnet;
  ICON.heal = b => {
    b.add(D`M10 44H54Q54 55 45 55H19Q10 55 10 44Z`, '#e8a050', { sd: '#b0702a', so: 2 });
    b.add(rr(8, 35, 48, 10, 5), '#6b3a1f', { sd: '#4a2412', so: 1.6 });
    b.add(D`M9 34H55L51 41L45 36.5L39 42L33 36.5L27 42L21 36.5L15 41Z`, '#ffd34d', { lw: 1.6 });
    b.add(D`M7 33Q12 28 17 33T27 33T37 33T47 33T57 33Q57 36 54 36H10Q7 36 7 33Z`, '#5dd84a', { lw: 1.6 });
    b.add(D`M10 32Q10 11 32 11Q54 11 54 32Z`, '#f0a850', { sd: '#c0782a', so: 2.6 });
    for (const [x, y, a] of [[22, 19, -0.4], [32, 16, 0], [42, 19, 0.4], [27, 25, 0.2], [38, 25, -0.2]]) b.flat(ell(x, y, 1.9, 1.1), '#fff7e0', { tf: rotAbout(a, x, y) });
    b.add(circ(52, 12, 9), '#5dff8a', { sd: '#2fbf5a', so: 1.6 });
    b.flat(rr(50, 6, 4, 12, 1.5), '#ffffff'); b.flat(rr(46, 10, 12, 4, 1.5), '#ffffff');
  };
  ICON.bomb = b => {
    b.flat(ell(30, 58, 18, 3.5), '#000000', { op: 0.2 });
    b.sline(D`M42 16Q47 7 55 9`, '#d9a05b', 2.2);
    b.add(rr(34, 13, 13, 11, 2), '#6b7688', { lw: 2.2, tf: rotAbout(0.75, 40.5, 18.5) });
    b.add(circ(29, 38, 19), '#2b2b38', { sd: '#15151c', so: 3 });
    shine(b, 22, 30, 5.5, 3.8, 0.4);
    b.add(star(56, 8, 8, 3, 8), '#ffe14d', { lw: 1.4 }); b.flat(circ(56, 8, 2.2), '#ffffff');
  };
  ICON.coin = b => {
    b.add(circ(32, 32, 24), '#ffd34d', { sd: '#e0a020', so: 3.5 });
    b.add(circ(32, 32, 17), 'none', { lw: 2, sc: '#e0a020' });
    b.add(star(32, 32, 11, 5, 5), '#ffe98a', { sd: '#f0b020', so: 1.4, lw: 1.8 });
    shine(b, 23, 20, 4, 2.6, 0.6);
  };
  ICON.star = b => { b.add(star(32, 33, 26, 12, 5), '#ffd34d', { sd: '#e0a020', so: 3 }); shine(b, 26, 22, 3, 2, 0.5); };
  ICON.orb = b => { b.add(circ(32, 32, 20), '#6fe3ff', { sd: '#2fa8d0', so: 3 }); shine(b, 25, 24, 6, 4, 0.55); };
  // ---- hero super types (64 box): big, readable silhouettes on a coloured burst so they read at badge size
  function supBurst(b, c) { b.add(star(32, 32, 31, 24, 10, 0.16), lt(c, 0.2), { sd: dk(c, 0.2), so: 2.2, lw: 2.2 }); }
  ICON.super_nova = b => {
    supBurst(b, '#ff8a3d');
    b.add(circ(32, 32, 19) + circ(32, 32, 13), '#ffe14d', { eo: true, sd: '#f0a020', so: 1.6, lw: 2 });
    b.add(star(32, 32, 11, 4.4, 8, 0), '#ffffff', { sd: '#ffd84a', so: 1.2, lw: 2 });
    b.line(D`M8 10l5 5M56 10l-5 5M8 54l5 -5M56 54l-5 -5`, OL, 3.4); b.line(D`M8 10l5 5M56 10l-5 5M8 54l5 -5M56 54l-5 -5`, '#ffffff', 1.6);
  };
  ICON.super_dash = b => {
    supBurst(b, '#3bd3ff');
    speedLines(b, [[4, 22, 14], [2, 32, 16], [6, 42, 12]]);
    b.add(D`M18 50L30 30H22L36 12L34 26H44L28 52L32 38Z`, '#ffe14d', { sd: '#f0b020', so: 2, lw: 2.2 });
    b.add(D`M36 52L48 32H40L54 14L52 28H60L46 52L50 40Z`, '#ffffff', { sd: '#cfe8ff', so: 1.6, lw: 2 });
  };
  ICON.super_freeze = b => {
    supBurst(b, '#6fe3ff');
    const d = D`M32 8V56M11.2 20L52.8 44M11.2 44L52.8 20`;
    b.line(d, OL, 7.4); b.line(d, '#ffffff', 3.6);
    const tips = D`M26 14l6 6l6 -6M26 50l6 -6l6 6M12 28l8 2l-2 -8M52 36l-8 -2l2 8M12 36l8 -2l-2 8M52 28l-8 2l2 -8`;
    b.line(tips, OL, 6); b.line(tips, '#bdf2ff', 2.4);
    b.add(star(32, 32, 8, 3.6, 6, 0), '#9ee8ff', { lw: 2 });
  };
  ICON.super_barrage = b => {
    supBurst(b, '#ff5c8a');
    b.add(circ(48, 16, 10), 'none', { lw: 4.4 }); b.add(circ(48, 16, 10), 'none', { lw: 2, sc: '#ffffff' });
    b.line(D`M48 2V9M48 23V30M34 16H41M55 16H62`, OL, 4.4); b.line(D`M48 2V9M48 23V30M34 16H41M55 16H62`, '#ffffff', 2);
    const m = (cx, cy) => {
      b.tf = rotAbout(-Math.PI / 4, cx, cy);
      b.add(D`M${cx - 15} ${cy}l-7 -4l2 4l-2 4Z`, '#ffb02e', { lw: 1.6 });
      b.add(D`M${cx - 10} ${cy - 4}l-4 -4h4l4 4ZM${cx - 10} ${cy + 4}l-4 4h4l4 -4Z`, '#e23b3b', { lw: 1.6 });
      b.add(D`M${cx - 12} ${cy - 4.4}H${cx + 6}Q${cx + 13} ${cy - 4.4} ${cx + 15} ${cy}Q${cx + 13} ${cy + 4.4} ${cx + 6} ${cy + 4.4}H${cx - 12}Z`, '#ffffff', { sd: '#c8cfe0', so: 1.2, lw: 2 });
      b.add(D`M${cx + 6} ${cy - 4.4}Q${cx + 13} ${cy - 4.4} ${cx + 15} ${cy}Q${cx + 13} ${cy + 4.4} ${cx + 6} ${cy + 4.4}Z`, '#ff5a4e', { lw: 1.8 });
      b.tf = null;
    };
    m(20, 44); m(36, 50); m(16, 28);
  };
  ICON.super_heal = b => {
    supBurst(b, '#5dd84a');
    b.add(heart(32, 34, 17), '#ff5c8a', { sd: '#c8305e', so: 2.6, lw: 2.4 });
    b.add(D`M28 22h8v8h8v8h-8v8h-8v-8h-8v-8h8Z`, '#ffffff', { sd: '#cfe8d0', so: 1.2, lw: 2 });
    b.add(star(52, 12, 6, 2, 4, 0), '#ffffff', { lw: 1.3 });
  };
  ICON.super_rage = b => {
    supBurst(b, '#e23b3b');
    b.add(D`M32 6Q44 18 44 30Q50 26 50 20Q58 32 54 44Q50 58 32 58Q14 58 10 44Q6 32 14 20Q14 28 20 30Q18 16 32 6Z`, '#ff8a3d', { sd: '#d8501e', so: 2.6 });
    b.add(D`M32 24Q40 32 40 42Q40 52 32 52Q24 52 24 42Q24 34 28 30Q30 36 32 36Q30 30 32 24Z`, '#ffe14d', { lw: 2 });
    b.line(D`M22 40l7 3M42 40l-7 3`, OL, 2.6);
  };
  ICON.super_army = b => {
    supBurst(b, '#9b5de5');
    const g = (x, y, s, c) => { b.add(D`M${x - 9 * s} ${y + 12 * s}Q${x - 9 * s} ${y} ${x} ${y}Q${x + 9 * s} ${y} ${x + 9 * s} ${y + 12 * s}Z`, c, { sd: dk(c, 0.25), so: 1.6, lw: 2 }); b.add(circ(x, y - 5 * s, 7 * s), '#ffd9b0', { sd: '#e8b080', so: 1.4, lw: 2 }); b.flat(circ(x - 2.4 * s, y - 5.4 * s, 1.2 * s), OL); b.flat(circ(x + 2.4 * s, y - 5.4 * s, 1.2 * s), OL); };
    g(16, 36, 0.8, '#3bd3ff'); g(48, 36, 0.8, '#5dd84a'); g(32, 38, 1.05, '#ffd34d');
  };
  ICON.super_vortex = b => {
    supBurst(b, '#7a5cff');
    b.add(circ(32, 32, 21), '#3a2a7a', { lw: 2.2 });
    const sw = D`M32 32m0 -4a4 4 0 1 1 -4 4a8 8 0 0 1 8 -8a12 12 0 0 1 12 12a16 16 0 0 1 -16 16a19 19 0 0 1 -19 -19`;
    b.line(sw, OL, 6); b.line(sw, '#c8b0ff', 2.8);
    b.add(circ(32, 32, 3.4), '#ffffff', { lw: 1.6 });
    b.add(star(50, 14, 5, 1.8, 4, 0), '#ffffff', { lw: 1.2 }); b.add(star(14, 50, 4, 1.5, 4, 0), '#ffffff', { lw: 1.1 });
  };
  ICON.super_bubble = b => {
    supBurst(b, '#3bd3ff');
    b.add(circ(32, 32, 22), '#bdf2ff', { sd: '#6fc8f0', so: 3, lw: 2.4, op: 0.95 });
    b.add(D`M32 20L42 24V33Q42 41 32 46Q22 41 22 33V24Z`, '#5ab8ff', { sd: '#2f80d0', so: 1.6, lw: 2 });
    b.line(D`M27 32l4 4l6 -8`, '#ffffff', 2.4);
    b.flat(ell(22, 20, 6, 3.6), '#ffffff', { op: 0.85, tf: rotAbout(-0.7, 22, 20) });
    b.flat(circ(44, 44, 2), '#ffffff', { op: 0.7 });
  };

  // fallbacks for unknown ids (by kind or passive stat)
  const KIND_ICON = { projectile: 'dodgeball', spread: 'confetti_cannon', orbit: 'ramen_orbit', aura: 'bad_vibes', zone: 'sticky_fan_mail', chain: 'group_chat',
    boomerang: 'spare_plumbing', lob: 'barrel_toss', beam: 'laser_pointer', nova: 'rubber_chicken', summon: 'intern_army', whip: 'selfie_stick', rain: 'pizza_rain', mine: 'banana_mines' };
  const STAT_ICON = { might: 'protein_shake', haste: 'espresso', area: 'big_energy', speed: 'heelys', maxhp: 'xl_hoodie', regen: 'chicken_soup', magnet: 'fridge_magnet',
    armor: 'bubble_wrap', luck: 'lucky_sock', growth: 'participation_trophy', amount: 'copy_paste', duration: 'long_weekend' };
  const PICKUP_ICON = { chest: 'chest', magnet: 'magnet', heal: 'heal', snack: 'heal', bomb: 'bomb', coin: 'coin', gold: 'coin' };

  function wdata() { return HK.weapons || null; }
  const DEFS = new Map();
  function findIn(list, id) { if (Array.isArray(list)) for (let i = 0; i < list.length; i++) { const d = list[i]; if (d && d.id === id) return d; } return null; }
  function findDef(id) {
    let d = DEFS.get(id);
    if (d !== undefined) return d;
    const W = wdata(); if (!W) return null;
    d = findIn(W.WEAPONS, id) || findIn(W.PASSIVES, id) || findIn(W.EVOLUTIONS, id);
    if (!d && typeof W.get === 'function' && isSigId(id)) { try { d = W.get(id) || null; } catch (e) { d = null; } }
    if (d) DEFS.set(id, d); // misses are not cached (data may load later)
    return d;
  }
  // signature weapons: 'sig_<hero>' and evolutions 'sigevo_<hero>'
  function isSigId(id) { return typeof id === 'string' && id.charCodeAt(0) === 115 && id.charCodeAt(1) === 105 && id.charCodeAt(2) === 103 && (id[3] === '_' || id.lastIndexOf('sigevo_', 0) === 0); }
  // -> { base: icon name, evo: bool, color, glyph? }
  const RES = new Map();
  function resolve(id) {
    id = String(id == null ? '' : id);
    let r = RES.get(id);
    if (r) return r;
    if (isSigId(id)) {
      const d = findDef(id), evo = id.lastIndexOf('sigevo_', 0) === 0 || !!(d && d.from);
      const gl = d && d.glyph && GL[d.glyph] ? d.glyph : '';
      if (gl) r = { base: 'glyph:' + gl, glyph: gl, evo, color: d.color && rgb(d.color) ? d.color : GL[gl].c, sig: true };
      else if (d) { const kb = d.base && ICON[d.base] ? d.base : d.base && findDef(d.base) ? resolve(d.base).base : KIND_ICON[d.kind] || 'star'; r = { base: kb, evo, color: d.color || null }; }
      else r = { base: 'star', evo, color: null };
      if (d) RES.set(id, r);
      return r;
    }
    if (ICON[id]) r = { base: id, evo: false, color: null };
    else {
      const d = findDef(id);
      if (d && d.from) { const b = resolve(d.from); r = { base: b.base, evo: true, color: d.color || null }; }
      else if (d && d.icon && ICON[d.icon]) r = { base: d.icon, evo: false, color: d.color || null };
      else if (d && d.kind && KIND_ICON[d.kind]) r = { base: KIND_ICON[d.kind], evo: false, color: d.color || null };
      else if (d && d.stat && STAT_ICON[d.stat]) r = { base: STAT_ICON[d.stat], evo: false, color: null };
      else if (KIND_ICON[id]) r = { base: KIND_ICON[id], evo: false, color: null };
      else if (STAT_ICON[id]) r = { base: STAT_ICON[id], evo: false, color: null };
      else if (PICKUP_ICON[id]) r = { base: PICKUP_ICON[id], evo: false, color: null };
      else r = { base: 'star', evo: false, color: null };
      if (d && d.color && r.color == null) r.color = d.color;
    }
    if (findDef(id) || ICON[id]) RES.set(id, r); // only cache once data is known
    return r;
  }
  const SHAPES = new Map();
  function evoFrame(b, color) {
    const c = color && rgb(color) ? color : '#ffd34d';
    b.add(star(32, 32, 32, 22, 12, 0.13), lt(c, 0.25), { sd: dk(c, 0.15), so: 2, lw: 2 });
    b.flat(circ(32, 32, 21), '#ffffff', { op: 0.35 });
  }
  function evoSparkles(b) {
    b.add(star(54, 9, 7, 2.4, 4, 0), '#ffffff', { lw: 1.4 });
    b.add(star(9, 52, 5.4, 2, 4, 0), '#ffffff', { lw: 1.2 });
    b.add(D`M4 14L10 6L16 12L22 4L24 18H6Z`, '#ffd34d', { sd: '#e0a020', so: 1.2, lw: 1.8 });
  }
  // copy 64-box shapes into b, scaled by k and rotated by rot about the box centre, centred on (cx, cy)
  function pushScaled(b, shapes, k, cx, cy, rot) {
    const co = Math.cos(rot || 0) * k, si = Math.sin(rot || 0) * k;
    const M = [co, si, -si, co, cx - co * 32 + si * 32, cy - si * 32 - co * 32];
    for (const sh of shapes) {
      const A = sh.tf, t = A ? [M[0] * A[0] + M[2] * A[1], M[1] * A[0] + M[3] * A[1], M[0] * A[2] + M[2] * A[3], M[1] * A[2] + M[3] * A[3],
        M[0] * A[4] + M[2] * A[5] + M[4], M[1] * A[4] + M[3] * A[5] + M[5]] : M;
      b.s.push(Object.assign({}, sh, { tf: t }));
    }
  }
  // sig badge: a coin-like disc in the weapon colour with a light inner face, the glyph on top
  function sigBadge(b, c) {
    b.add(circ(32, 32, 30.5), c, { sd: dk(c, 0.3), so: 2.6, lw: 2.6 });
    b.add(circ(32, 32, 24), lt(c, 0.62), { lw: 2 });
    b.add(circ(32, 32, 21.6), 'none', { lw: 1.4, sc: lt(c, 0.4), op: 0.8 });
    b.line(D`M12 22A21 21 0 0 1 24 10`, '#ffffff', 2.4, { op: 0.6 });
  }
  function iconShapes(id) {
    const r = resolve(id), key = r.glyph ? 'sig|' + r.glyph + '|' + (r.evo ? 1 : 0) + '|' + r.color : r.base + (r.evo ? '|evo|' + r.color : '');
    let s = SHAPES.get(key);
    if (s) return s;
    const b = new Bld();
    if (r.glyph) {
      // things that fly point-first sit diagonally, so they fill the round badge
      const pt = GL[r.glyph].m === 'point', rot = pt ? -Math.PI / 4 : 0;
      if (r.evo) { evoFrame(b, r.color); pushScaled(b, glyphShapes(r.glyph), pt ? 0.86 : 0.8, 32, 33, rot); evoSparkles(b); }
      else { sigBadge(b, r.color); pushScaled(b, glyphShapes(r.glyph), pt ? 0.8 : 0.7, 32, 32.5, rot); }
      s = b.s; SHAPES.set(key, s);
      return s;
    }
    if (r.evo) {
      evoFrame(b, r.color);
      const inner = new Bld(); ICON[r.base](inner);
      const k = 0.78, tf = [k, 0, 0, k, 32 - 32 * k, 33 - 32 * k];
      for (const sh of inner.s) {
        const t = sh.tf ? [tf[0] * sh.tf[0], tf[0] * sh.tf[1], tf[0] * sh.tf[2], tf[0] * sh.tf[3], tf[0] * sh.tf[4] + tf[4], tf[0] * sh.tf[5] + tf[5]] : tf;
        b.s.push(Object.assign({}, sh, { tf: t }));
      }
      evoSparkles(b);
    } else ICON[r.base](b);
    s = b.s; SHAPES.set(key, s);
    return s;
  }
  function iconSVG(id, size, o) {
    size = size || 64; o = o || {};
    let bg = '';
    if (o.badge) {
      const c = o.badge === true ? (resolve(id).color || '#3a3f6a') : o.badge;
      bg = `<circle cx="32" cy="32" r="33" fill="${dk(c, 0.45)}" stroke="${OL}" stroke-width="2.4"/><circle cx="32" cy="32" r="29" fill="${dk(c, 0.2)}"/>`;
    }
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="-3 -3 70 70" overflow="visible">${bg}<g stroke-linejoin="round" stroke-linecap="round">${shapesSVG(iconShapes(id), 'hkw' + (++UID) + '_')}</g></svg>`;
  }

  // ------------------------------------------------------------------ sprite defs (zero-allocation drawing)
  // An SDef holds a shape builder (run once) and its rendered canvases, one per 4-device-px bucket. Canvases have a
  // 6-unit margin around the 64 box. Draw calls take a def object, so the hot path builds no key strings or closures.
  const ALL_DEFS = [];
  let SPR_N = 0;
  function SDef(build, lw) { this.build = build; this.lw = lw || 1; this.sh = null; this.c = []; this.at = []; ALL_DEFS.push(this); }
  function flushSprites() { for (let i = 0; i < ALL_DEFS.length; i++) { ALL_DEFS[i].c.length = 0; ALL_DEFS[i].at.length = 0; } SPR_N = 0; }
  function defCanvas(d, px) {
    const b = px <= 8 ? 2 : px >= 512 ? 128 : Math.ceil(px / 4);
    let c = d.c[b];
    if (c) return c;
    if (!d.sh) d.sh = d.build();
    if (++SPR_N > 900) { flushSprites(); SPR_N = 1; }
    const k = b * 4 / 64, m = 6;
    c = mkCanvas((64 + 2 * m) * k, (64 + 2 * m) * k);
    const x = c.getContext('2d'); x.scale(k, k); x.translate(m, m);
    paintShapes(x, d.sh, d.lw);
    d.c[b] = c;
    return c;
  }
  // draw def centred at (x,y); `size` = on-screen size of the 64 box
  function drawDef(ctx, d, x, y, size, rot) {
    const c = defCanvas(d, size * devScale(ctx)), full = size * 1.1875;
    if (rot) { ctx.save(); ctx.translate(x, y); ctx.rotate(rot); ctx.drawImage(c, -full / 2, -full / 2, full, full); ctx.restore(); }
    else ctx.drawImage(c, x - full / 2, y - full / 2, full, full);
  }
  // like drawDef, but the sprite comes from the `base` size bucket and is scaled by k: for pop/grow animations
  // (no new canvas per in-between size)
  function drawDefK(ctx, d, x, y, base, k, rot) {
    const c = defCanvas(d, base * devScale(ctx)), full = base * k * 1.1875;
    if (full < 0.5) return;
    if (rot) { ctx.save(); ctx.translate(x, y); ctx.rotate(rot); ctx.drawImage(c, -full / 2, -full / 2, full, full); ctx.restore(); }
    else ctx.drawImage(c, x - full / 2, y - full / 2, full, full);
  }
  const ICON_DEF_S = new Map(), ICON_DEF_L = new Map();
  function iconDef(id, small) {
    const M = small ? ICON_DEF_S : ICON_DEF_L;
    let d = M.get(id);
    if (!d) { d = new SDef(() => iconShapes(id), small ? 1.5 : 1); M.set(id, d); }
    return d;
  }
  function drawIcon(ctx, id, x, y, size, rot) { size = size || 32; drawDef(ctx, iconDef(id, size < 40), x, y, size, rot || 0); }

  // ================================================================== GLYPHS (v3 signature weapons)
  // 75 chunky sticker glyphs in the 64 box. Things that fly point-first (kunai, arrow, rocket...) face +x (right).
  // m: motion in flight: 'point' (rot = heading), 'spin' (fast spin), 'tumble' (slow spin), 'wob' (upright, wobbles)
  // land: landing / explosion flavour when used as glyph2 (or as the default landing): fire|boom|splat|ice|zap|goo|poof|sparkle
  const GL = {};
  function g(id, m, land, c, f) { GL[id] = { id, m, land, c, f, d: null, ds: null }; }
  const STEEL = '#dfe5ee', STEELD = '#8d99a8', WOOD = '#c8823a', WOODD = '#8a4a1e';
  // ---- thrown
  g('molotov', 'spin', 'fire', '#ff8a2b', b => {
    b.add(D`M33 1Q45 9 42 18Q40 24 33 24Q24 24 24 17Q24 11 29 7Q29 13 32 13Q30 7 33 1Z`, '#ff8a2b', { sd: '#e0501a', so: 1.8, lw: 2.2 });
    b.flat(D`M33 11Q38 15 37 19Q36 22 33 22Q29 22 29 18Q30 15 33 11Z`, '#ffe14d');
    b.add(D`M26 27L23 20L29 22L32 17L35 22L41 20L38 27Z`, '#f2e2b8', { lw: 2 });
    b.add(D`M26 26H38V32Q51 35 51 45V55Q51 62 44 62H20Q13 62 13 55V45Q13 35 26 32Z`, '#5fd07a', { sd: '#2a9050', so: 2.8 });
    b.flat(D`M15 47H49V55Q49 60 44 60H20Q15 60 15 55Z`, '#ff9a3d', { op: 0.9 });
    b.add(rr(13.5, 40, 37, 7, 1), '#f2e2b8', { lw: 1.8 });
    b.flat(rr(18, 34, 4, 22, 2), '#ffffff', { op: 0.55 });
  });
  g('grenade', 'spin', 'boom', '#6aa84a', b => {
    b.add(D`M37 13L51 11Q55 11 54 15L49 41L45 39L48 18L37 19Z`, '#c8d0da', { sd: STEELD, so: 1.2, lw: 2 });
    b.add(circ(18, 13, 7) + circ(18, 13, 3.6), '#ffd34d', { eo: true, sd: '#e0a020', so: 1, lw: 2 });
    b.add(rr(23, 11, 17, 10, 2.5), '#8d99a8', { sd: '#5a6478', so: 1.4 });
    b.add(ell(32, 41, 19, 21), '#5f9a3e', { sd: '#3a6a24', so: 3.4 });
    b.line(D`M14.5 35H49.5M14.5 47H49.5M26 21V61M38 21V61`, '#3a6a24', 2.2);
    shine(b, 24, 29, 5, 3.4, 0.5);
  });
  g('shuriken', 'spin', 'sparkle', '#c0c8d2', b => {
    b.add(D`M32 1L39 25L63 32L39 39L32 63L25 39L1 32L25 25Z`, STEEL, { sd: STEELD, so: 2.8, lw: 2.6 });
    b.flat(D`M32 6L36 26L32 27ZM58 32L38 36L37 32Z`, '#ffffff', { op: 0.75 });
    b.add(circ(32, 32, 6.4), '#3a3f55', { lw: 2.2 });
    b.flat(circ(30.5, 30.5, 1.6), '#8d99a8');
  });
  g('kunai', 'point', 'sparkle', '#c0c8d2', b => {
    b.add(circ(8, 32, 6.5) + circ(8, 32, 3), '#8d99a8', { eo: true, sd: '#5a6478', so: 1, lw: 2.2 });
    b.add(rr(13, 27.5, 20, 9, 2), '#3a3f55', { sd: '#22253a', so: 1.4 });
    b.line(D`M18 27.5L16 36.5M23 27.5L21 36.5M28 27.5L26 36.5`, '#e23b3b', 2);
    b.add(D`M63 32L40 19L32 32L40 45Z`, STEEL, { sd: STEELD, so: 2.4 });
    b.line(D`M36 32H58`, STEELD, 1.6);
  });
  g('dagger', 'point', 'sparkle', '#e6ecf3', b => {
    b.add(D`M63 32L31 23H28V41H31Z`, STEEL, { sd: '#9aa6b8', so: 2.2 });
    b.line(D`M32 32H56`, '#9aa6b8', 1.6);
    b.add(rr(9, 27, 17, 10, 3), '#8a4a1e', { sd: '#5a2a10', so: 1.4 });
    b.add(rr(24, 15, 7, 34, 3), '#ffd34d', { sd: '#e0a020', so: 1.4 });
    b.add(circ(7, 32, 5.4), '#ffd34d', { sd: '#e0a020', so: 1.2 });
    b.add(circ(27.5, 32, 2.6), '#e23b3b', { lw: 1.4 });
  });
  g('axe', 'spin', 'sparkle', '#c0c8d2', b => {
    b.add(capsule(10, 58, 40, 14, 4.4), WOOD, { sd: WOODD, so: 1.8 });
    b.line(D`M14 50l5 3M18 44l5 3`, WOODD, 1.6);
    b.add(D`M28 12L42 2Q63 10 61 36Q51 27 41 30L32 24Z`, STEEL, { sd: STEELD, so: 2.6 });
    b.line(D`M45 6Q59 14 58 30`, '#ffffff', 2.4, { op: 0.85 });
    b.add(rr(31, 9, 11, 19, 2.5), '#5a6478', { lw: 2, tf: rotAbout(0.6, 36.5, 18.5) });
  });
  g('spear', 'point', 'sparkle', '#c8823a', b => {
    b.add(capsule(3, 32, 44, 32, 3.6), WOOD, { sd: WOODD, so: 1.2 });
    b.add(D`M63 32L44 20L37 32L44 44Z`, STEEL, { sd: STEELD, so: 2.2 });
    b.line(D`M41 32H58`, STEELD, 1.4);
    b.add(D`M39 29L30 24L27 42L33 39L39 35Z`, '#e23b3b', { sd: '#a81e2a', so: 1.2, lw: 2 });
  });
  g('arrow', 'point', 'sparkle', '#e23b3b', b => {
    b.add(capsule(9, 32, 50, 32, 2.6), WOOD, { lw: 2.2 });
    b.add(D`M63 32L44 21L48 32L44 43Z`, STEEL, { sd: STEELD, so: 1.8 });
    b.add(D`M2 20H13L23 30.5H11Z`, '#e23b3b', { lw: 2 });
    b.add(D`M2 44H13L23 33.5H11Z`, '#e23b3b', { sd: '#a81e2a', so: 1, lw: 2 });
  });
  g('boomerang', 'spin', 'sparkle', '#e08a38', b => {
    b.add(D`M7 47Q7 13 43 7Q55 5 56 12Q57 19 46 21Q23 24 21 48Q20 57 12 56Q6 54 7 47Z`, '#e8943a', { sd: '#a85a1e', so: 2.8 });
    b.line(D`M13.5 44Q15 20 40 13.5`, '#ffd34d', 2.6);
    b.line(D`M16 32l4 1.5M24 20l3 3`, '#a85a1e', 2);
  });
  g('frisbee', 'spin', 'sparkle', '#ff5c8a', b => {
    b.add(ell(32, 35, 29, 15), '#ff5c8a', { sd: '#c0305e', so: 3.2 });
    b.add(ell(32, 32, 20, 9), '#ff8ab0', { lw: 2 });
    b.add(ell(32, 31, 11, 4.6), '#ffc2d6', { lw: 1.6 });
    shine(b, 18, 28, 5, 2.2, 0.6);
  });
  g('wrench', 'spin', 'sparkle', '#c0c8d2', b => {
    b.tf = rotAbout(-Math.PI / 4, 32, 32);
    b.add(capsule(13, 32, 47, 32, 5.4), '#c8d0da', { sd: '#7d8a9c', so: 2.2 });
    b.add(D`M60.5 26.5A12 12 0 1 0 60.5 37.5L50 37.5L50 26.5Z`, '#c8d0da', { sd: '#7d8a9c', so: 2.4 });
    b.add(circ(8, 32, 8) + circ(8, 32, 3.4), '#c8d0da', { eo: true, sd: '#7d8a9c', so: 2 });
    b.flat(rr(17, 28.6, 26, 2.2, 1), '#ffffff', { op: 0.65 });
    b.tf = null;
  });
  g('hammer', 'spin', 'boom', '#8d99a8', b => {
    b.add(capsule(14, 58, 36, 24, 4.4), WOOD, { sd: WOODD, so: 1.8 });
    b.add(capsule(14, 58, 21, 47, 5.4), '#e23b3b', { sd: '#a81e2a', so: 1.4 });
    b.tf = rotAbout(0.58, 38, 18);
    b.add(rr(18, 7, 40, 22, 4), '#6b7688', { sd: '#3a4256', so: 2.6 });
    b.add(rr(14, 5, 8, 26, 2), '#8d99a8', { sd: '#5a6478', so: 1.4 });
    b.add(rr(54, 5, 8, 26, 2), '#8d99a8', { sd: '#5a6478', so: 1.4 });
    b.flat(rr(24, 10, 26, 4, 2), '#ffffff', { op: 0.4 });
    b.tf = null;
  });
  g('pan', 'spin', 'boom', '#3a3f55', b => {
    b.add(capsule(42, 26, 62, 12, 4.6), '#2b2b38', { sd: '#15151c', so: 1.6 });
    b.add(circ(26, 37, 23), '#3a3f55', { sd: '#22253a', so: 3 });
    b.add(circ(26, 37, 17), '#5a6078', { lw: 2 });
    b.flat(ell(19, 30, 6, 3.6), '#ffffff', { op: 0.35, tf: rotAbout(-0.6, 19, 30) });
    b.add(ell(30, 40, 7, 6), '#ffffff', { lw: 1.8 }); b.add(circ(31, 41, 3.2), '#ffc21e', { lw: 1.4 });
  });
  g('anvil', 'tumble', 'boom', '#5a6078', b => {
    b.add(D`M4 16H44Q58 16 62 9V22Q54 30 44 30L40 40H47V54H15V40H22L20 30Q8 30 4 22Z`, '#5a6478', { sd: '#2f3648', so: 3.4 });
    b.flat(D`M7 18H44Q54 18 59 13V17Q52 22 44 22H7Z`, '#ffffff', { op: 0.35 });
    b.add(rr(13, 52, 36, 7, 2), '#3a4256', { lw: 2.2 });
  });
  // ---- elemental
  g('fireball', 'point', 'fire', '#ff6a1a', b => {
    b.add(D`M60 32Q60 50 42 51Q24 52 5 42Q18 39 20 35Q6 31 2 22Q20 22 26 17Q36 11 46 13Q60 17 60 32Z`, '#ff6a1a', { sd: '#d03a10', so: 2.8 });
    b.add(D`M56 32Q56 44 43 45Q32 45 22 38Q30 35 30 32Q24 28 22 25Q32 24 36 20Q44 17 50 21Q56 25 56 32Z`, '#ffc21e', { lw: 0 });
    b.flat(circ(45, 32, 7.4), '#fff3a0');
    b.flat(ell(42, 27, 3.4, 2), '#ffffff', { op: 0.8 });
  });
  g('iceball', 'spin', 'ice', '#6fe3ff', b => {
    b.add(D`M32 3L49 10L60 26L57 45L44 59L24 60L8 48L4 28L14 11Z`, '#a8eeff', { sd: '#4fb8e8', so: 3.2 });
    const fl = D`M32 14V50M16.4 23L47.6 41M16.4 41L47.6 23`;
    b.line(fl, '#ffffff', 3.4);
    b.line(D`M28 18l4 4l4 -4M28 46l4 -4l4 4`, '#ffffff', 2.2);
    b.flat(D`M14 13L30 6L20 20Z`, '#ffffff', { op: 0.75 });
  });
  g('lightning', 'wob', 'zap', '#ffe14d', b => {
    b.add(D`M39 1L11 36H28L19 63L54 23H35L44 1Z`, '#ffe14d', { sd: '#f0a020', so: 2.8, lw: 2.8 });
    b.flat(D`M38 5L18 32H24Z`, '#ffffff', { op: 0.7 });
  });
  g('plasma', 'spin', 'zap', '#d65cff', b => {
    b.add(star(32, 32, 30, 21, 9, 0.2), '#e89aff', { sd: '#a040d8', so: 2, lw: 2.2 });
    b.add(circ(32, 32, 18), '#c65cff', { sd: '#8a2ac8', so: 2.6 });
    b.add(circ(32, 32, 9.5), '#ffffff', { sd: '#ffc8ff', so: 1.4, lw: 2 });
    b.line(D`M20 24q4 -6 10 -4M44 40q-4 6 -10 4`, '#ffffff', 2.2);
  });
  g('laser', 'point', 'zap', '#ff2d55', b => {
    b.flat(capsule(4, 32, 60, 32, 13), '#ff2d55', { op: 0.3 });
    b.add(capsule(5, 32, 59, 32, 8.4), '#ff3b62', { sd: '#c0103a', so: 1.6 });
    b.add(capsule(12, 31, 55, 31, 3.4), '#ffffff', { lw: 0 });
    b.add(star(57, 32, 8, 2.6, 4, 0), '#ffffff', { lw: 1.6 });
  });
  g('wind', 'tumble', 'poof', '#bdf2ff', b => {
    const d = D`M4 22H36Q46 22 46 14Q46 7 39 7Q33 7 33 13M4 34H50Q60 34 60 43Q60 51 52 51Q45 51 45 45M10 46H28Q35 46 35 52Q35 58 29 58`;
    b.line(d, OL, 9.6); b.line(d, '#d8f6ff', 5.2);
    b.line(D`M8 22H30M8 34H40`, '#ffffff', 2, { op: 0.9 });
  });
  g('water', 'wob', 'splat', '#3bb8ff', b => {
    b.add(D`M32 2Q49 25 51 38Q51 61 32 61Q13 61 13 38Q15 25 32 2Z`, '#3bb8ff', { sd: '#1f78d0', so: 3.2 });
    b.flat(ell(23.5, 40, 4.4, 8), '#ffffff', { op: 0.8, tf: rotAbout(0.2, 23.5, 40) });
    b.flat(circ(27, 52, 2.2), '#ffffff', { op: 0.7 });
  });
  g('poison', 'wob', 'goo', '#7ae23b', b => {
    b.add(D`M32 2Q50 24 52 38Q52 61 32 61Q12 61 12 38Q14 24 32 2Z`, '#78e03a', { sd: '#3a9a1e', so: 3.2 });
    b.add(D`M22 37Q22 27 32 27Q42 27 42 37Q42 42 38 44V49H26V44Q22 42 22 37Z`, '#ffffff', { sd: '#d0f0c0', so: 1.2, lw: 2 });
    b.flat(circ(27.6, 37, 3.2), '#2a5a1a'); b.flat(circ(36.4, 37, 3.2), '#2a5a1a');
    b.line(D`M29 46V49M32 46V49M35 46V49`, '#2a5a1a', 1.4);
    b.flat(ell(20, 22, 2.4, 4.4), '#ffffff', { op: 0.6, tf: rotAbout(0.5, 20, 22) });
  });
  g('rock', 'tumble', 'boom', '#9a9cb2', b => {
    b.add(D`M7 38L13 15L33 5L53 14L60 36L46 58L18 57Z`, '#9a9cb2', { sd: '#5a5c72', so: 4 });
    b.line(D`M26 22L33 32L45 28M33 32L30 44`, '#5a5c72', 2.2);
    b.flat(D`M15 17L32 8L26 20Z`, '#ffffff', { op: 0.4 });
  });
  g('lava', 'tumble', 'fire', '#ff6a00', b => {
    b.add(D`M7 38L13 15L33 5L53 14L60 36L46 58L18 57Z`, '#4a2a34', { sd: '#2a1420', so: 3.6 });
    const cr = D`M14 30L24 26L32 34L44 28L54 32M32 34L28 46L36 52M24 26L22 16M44 28L46 18`;
    b.line(cr, OL, 6.4); b.line(cr, '#ff8a1e', 3.4); b.line(cr, '#ffe14d', 1.2);
    b.flat(circ(40, 44, 3.6), '#ff8a1e'); b.flat(circ(18, 44, 2.6), '#ff8a1e');
  });
  g('leaf', 'tumble', 'poof', '#5dd84a', b => {
    b.line(D`M4 44L14 38`, OL, 5.4); b.line(D`M4 44L14 38`, '#4a9a2a', 2.6);
    b.add(D`M12 39Q14 10 60 6Q58 48 12 39Z`, '#5dd84a', { sd: '#2f9a2a', so: 3 });
    b.line(D`M14 38Q34 26 54 11M26 31L24 22M34 25L36 34M42 19L40 12M44 18L48 24`, '#2f9a2a', 1.8);
    b.flat(D`M20 30Q24 15 46 11Q30 16 20 30Z`, '#ffffff', { op: 0.4 });
  });
  g('star', 'spin', 'sparkle', '#ffd34d', b => {
    b.add(star(32, 34, 30, 13, 5), '#ffd34d', { sd: '#e0a020', so: 3.2, lw: 2.6 });
    b.flat(circ(26, 32, 2.4), OL); b.flat(circ(37, 32, 2.4), OL);
    b.line(D`M27 39Q31.5 43 36 39`, OL, 1.8);
    b.flat(ell(22, 21, 3, 2, 0.5), '#ffffff', { op: 0.6 });
  });
  g('moon', 'tumble', 'sparkle', '#ffe98a', b => {
    b.add(D`M38 3A29 29 0 1 0 61 42A22 22 0 1 1 38 3Z`, '#ffe98a', { sd: '#e0b040', so: 3.2 });
    b.flat(circ(18, 40, 3.4), '#e0b040', { op: 0.6 }); b.flat(circ(27, 51, 2.4), '#e0b040', { op: 0.6 }); b.flat(circ(13, 27, 2), '#e0b040', { op: 0.6 });
    b.flat(ell(16, 20, 3, 5.4), '#ffffff', { op: 0.6, tf: rotAbout(0.6, 16, 20) });
    b.add(star(55, 12, 6, 2.2, 4, 0), '#ffffff', { lw: 1.4 });
  });
  g('sun', 'spin', 'fire', '#ffb020', b => {
    b.add(star(32, 32, 31, 20, 12, 0), '#ff9a1e', { sd: '#e06010', so: 2, lw: 2.4 });
    b.add(circ(32, 32, 18), '#ffe14d', { sd: '#f0a020', so: 2.6 });
    b.flat(circ(26, 30, 2.4), OL); b.flat(circ(38, 30, 2.4), OL);
    b.line(D`M25 37Q32 43 39 37`, OL, 2);
    b.flat(circ(22, 36, 2.6), '#ff8a6a', { op: 0.7 }); b.flat(circ(42, 36, 2.6), '#ff8a6a', { op: 0.7 });
  });
  // ---- food
  g('pie', 'tumble', 'splat', '#fff2d8', b => {
    b.add(D`M5 36H59L53 54Q32 58 11 54Z`, '#c8d0da', { sd: STEELD, so: 2.4 });
    b.line(D`M14 40L17 52M24 40L25 54M34 40L34 55M44 40L42 54M53 40L49 52`, STEELD, 1.4);
    b.add(rr(4, 31, 56, 8, 4), '#e8a050', { sd: '#b0702a', so: 1.6 });
    b.add(D`M8 33Q6 22 18 22Q19 12 32 12Q45 12 46 22Q58 22 56 33Z`, '#ffffff', { sd: '#e6e0f0', so: 2.4 });
    b.line(D`M18 26Q26 20 34 26M38 22Q42 18 46 24`, '#e6e0f0', 2);
    b.add(circ(32, 10, 5.4), '#e23b3b', { sd: '#a81e2a', so: 1.2, lw: 2 });
    b.line(D`M33 5Q36 0 40 1`, '#3a8a2a', 1.8);
  });
  g('donut', 'spin', 'splat', '#ff70a6', b => {
    b.add(circ(32, 32, 27) + circ(32, 32, 9), '#e8a050', { eo: true, sd: '#b0702a', so: 3 });
    b.add(D`M32 7Q46 6 53 17Q60 22 57 32Q60 42 52 46Q50 56 40 55Q32 60 24 55Q12 56 11 46Q4 40 7 31Q5 20 14 16Q20 6 32 7ZM32 22A10 10 0 1 0 32.01 22Z`, '#ff70a6', { eo: true, lw: 2.2 });
    for (const [x, y, a, c] of [[20, 20, 0.5, '#ffffff'], [44, 18, -0.6, '#ffe14d'], [50, 34, 1.2, '#3bd3ff'], [42, 48, 0.2, '#ffffff'], [22, 46, -0.8, '#5dd84a'], [14, 32, 1.4, '#ffe14d'], [32, 14, 0, '#3bd3ff']]) b.add(rr(x - 3.2, y - 1.3, 6.4, 2.6, 1.3), c, { lw: 1.2, tf: rotAbout(a, x, y) });
    b.flat(ell(18, 14, 4, 2.2), '#ffffff', { op: 0.55, tf: rotAbout(-0.6, 18, 14) });
  });
  g('pizza', 'spin', 'splat', '#ffcf5a', b => {
    b.add(D`M5 13Q32 1 59 15L34 62Z`, '#ffcf5a', { sd: '#e0a030', so: 3 });
    b.add(D`M5 13Q32 1 59 15L56 23Q32 11 8.5 21Z`, '#d98b3a', { sd: '#a8642a', so: 1.6 });
    b.add(circ(25, 29, 5.4), '#e23b3b', { lw: 1.8 }); b.add(circ(42, 28, 5), '#e23b3b', { lw: 1.8 }); b.add(circ(33, 44, 4.6), '#e23b3b', { lw: 1.8 });
    b.flat(circ(23.6, 27.6, 1.4), '#ffffff', { op: 0.5 });
    b.flat(ell(36, 34, 2, 1.3), '#5dbf4a'); b.flat(ell(22, 38, 2, 1.3), '#5dbf4a');
  });
  g('burger', 'tumble', 'splat', '#e8a050', b => {
    b.add(D`M9 46H55Q55 58 45 58H19Q9 58 9 46Z`, '#e8a050', { sd: '#b0702a', so: 2 });
    b.add(rr(6, 36, 52, 11, 5.5), '#6b3a1f', { sd: '#4a2412', so: 1.6 });
    b.add(D`M7 35H57L52 43L46 37.5L39 44L33 37.5L26 44L20 37.5L13 42Z`, '#ffd34d', { lw: 1.8 });
    b.add(D`M5 34Q10 28 16 34T27 34T38 34T49 34T59 34Q59 38 55 38H9Q5 38 5 34Z`, '#5dd84a', { lw: 1.8 });
    b.add(D`M8 33Q8 8 32 8Q56 8 56 33Z`, '#f0a850', { sd: '#c0782a', so: 2.8 });
    for (const [x, y, a] of [[21, 17, -0.4], [32, 14, 0], [43, 17, 0.4], [26, 24, 0.2], [38, 24, -0.2]]) b.flat(ell(x, y, 2.2, 1.2), '#fff7e0', { tf: rotAbout(a, x, y) });
  });
  g('taco', 'tumble', 'splat', '#ffcf5a', b => {
    b.add(D`M10 30Q14 22 20 28Q24 18 32 24Q40 16 44 26Q52 20 54 30Z`, '#5dd84a', { lw: 2 });
    b.flat(circ(24, 28, 3.4), '#e23b3b'); b.flat(circ(40, 26, 3.4), '#e23b3b'); b.flat(circ(32, 27, 3), '#8a4a1e');
    b.add(D`M4 54A28 28 0 0 1 60 54Z`, '#ffcf5a', { sd: '#e0a030', so: 3 });
    b.flat(circ(18, 44, 1.8), '#e0a030'); b.flat(circ(30, 38, 1.8), '#e0a030'); b.flat(circ(44, 42, 1.8), '#e0a030'); b.flat(circ(36, 49, 1.8), '#e0a030');
    b.flat(D`M10 50Q14 36 28 31Q18 40 14 50Z`, '#ffffff', { op: 0.45 });
  });
  g('cake', 'tumble', 'splat', '#ff9ac0', b => {
    b.add(rr(29, 6, 6, 14, 2), '#3bd3ff', { lw: 1.8 });
    b.add(D`M32 -1Q37 4 35 7Q32 9 29 7Q27 4 32 -1Z`, '#ffb020', { lw: 1.6 });
    b.add(rr(7, 33, 50, 25, 4), '#ff9ac0', { sd: '#d8608a', so: 2.6 });
    b.add(rr(13, 19, 38, 16, 4), '#fff2f6', { sd: '#e6c8d6', so: 2 });
    b.add(D`M7 38V36Q7 33 10 33H54Q57 33 57 36V40Q53 46 49 40Q45 46 41 40Q37 46 33 40Q29 46 25 40Q21 46 17 40Q13 46 9 40Z`, '#ffffff', { lw: 1.8 });
    b.flat(circ(19, 50, 2), '#e23b3b'); b.flat(circ(32, 51, 2), '#ffd34d'); b.flat(circ(45, 50, 2), '#3bd3ff');
  });
  g('cereal', 'tumble', 'splat', '#3b8bff', b => {
    b.sline(D`M44 30L58 8`, '#c8d0da', 3.4);
    b.add(D`M5 30H59Q58 56 32 59Q6 56 5 30Z`, '#3b8bff', { sd: '#1f58c0', so: 3 });
    b.add(ell(32, 30, 27, 7), '#ffffff', { lw: 2.2 });
    for (const [x, y, c] of [[18, 28, '#ff5c5c'], [30, 26, '#ffd34d'], [42, 29, '#5dd84a'], [25, 32, '#ff8a3d'], [37, 33, '#b78cff']]) b.add(circ(x, y, 4.2) + circ(x, y, 1.6), c, { eo: true, lw: 1.4 });
    b.line(D`M12 44Q32 52 52 44`, '#7ab0ff', 2);
  });
  g('carrot', 'point', 'splat', '#ff8a2b', b => {
    b.add(D`M16 24Q6 16 2 20Q8 26 14 28ZM16 32Q4 30 2 38Q10 38 16 36ZM18 22Q12 8 6 10Q8 18 16 26Z`, '#5dd84a', { sd: '#2f9a2a', so: 1.2, lw: 2 });
    b.add(D`M63 34L22 18Q12 22 12 32Q13 42 22 46Z`, '#ff8a2b', { sd: '#d0581a', so: 2.6 });
    b.line(D`M28 24l3 4M38 30l3 -3M44 35l3 4M30 40l3 -3`, '#d0581a', 1.8);
  });
  g('banana', 'spin', 'splat', '#ffe135', b => {
    b.add(rr(12, 3, 10, 11, 2.5), '#8a6a2a', { lw: 2, tf: rotAbout(-0.25, 17, 8) });
    b.add(D`M11 12Q-1 46 30 58Q51 64 62 46Q56 42 50 45Q31 51 25 31Q22 21 24 12Z`, '#ffe135', { sd: '#e0a92a', so: 3.4 });
    b.flat(circ(60.5, 46.5, 2.8), '#5a3a10');
    b.line(D`M17 20Q15 42 34 52`, '#fff3a0', 2.4, { op: 0.9 });
    b.line(D`M22 22Q24 40 42 47`, '#e0a92a', 1.4);
  });
  g('fish', 'point', 'splat', '#4fb8e8', b => {
    b.add(D`M14 32L2 18Q4 32 2 46Z`, '#4fb8e8', { sd: '#2a7ab0', so: 1.6 });
    b.add(D`M36 18Q30 8 22 10Q26 16 26 22Z`, '#2a9ad0', { lw: 2 });
    b.add(D`M10 32Q22 14 42 15Q60 18 62 32Q60 46 42 49Q22 50 10 32Z`, '#5ac8f0', { sd: '#2a8ac0', so: 3 });
    b.flat(D`M16 34Q30 46 44 46Q56 44 58 36Q40 42 16 34Z`, '#d8f4ff', { op: 0.85 });
    b.add(circ(48, 28, 5), '#ffffff', { lw: 1.8 }); b.flat(circ(49, 28.5, 2.4), OL);
    b.line(D`M30 22Q26 32 30 42`, '#2a8ac0', 1.8);
  });
  g('egg', 'tumble', 'splat', '#fff6e0', b => {
    b.add(D`M32 3Q51 4 53 36Q53 61 32 61Q11 61 11 36Q13 4 32 3Z`, '#fff8ea', { sd: '#e6d2b0', so: 3.2 });
    b.flat(circ(40, 26, 1.8), '#e6c89a'); b.flat(circ(44, 40, 1.4), '#e6c89a'); b.flat(circ(34, 48, 1.6), '#e6c89a');
    b.flat(ell(23, 22, 4, 7.4), '#ffffff', { tf: rotAbout(0.35, 23, 22) });
  });
  g('candy', 'spin', 'sparkle', '#ff3b6a', b => {
    b.add(D`M18 32L4 20L8 32L4 44Z`, '#ff9ac0', { lw: 2 });
    b.add(D`M46 32L60 20L56 32L60 44Z`, '#ff9ac0', { lw: 2 });
    b.add(circ(32, 32, 16), '#ff3b6a', { sd: '#c0204a', so: 2.6 });
    b.line(D`M20 24Q32 32 26 46M30 17Q44 24 38 47M41 19Q46 26 46 34`, '#ffffff', 2.6);
    b.flat(ell(26, 23, 3.4, 2, 0.4), '#ffffff', { op: 0.7 });
  });
  g('coffee', 'tumble', 'splat', '#8a5a3a', b => {
    steam(b, [24, 36], 13);
    b.add(D`M44 28Q58 28 58 38Q58 48 44 48`, 'none', { lw: 8.4 }); b.add(D`M44 28Q58 28 58 38Q58 48 44 48`, 'none', { lw: 4, sc: '#ff5c5c' });
    b.add(D`M8 22H50V50Q50 60 40 60H18Q8 60 8 50Z`, '#ff5c5c', { sd: '#c0303a', so: 3 });
    b.add(ell(29, 22, 21, 5), '#6b3a1f', { lw: 2.2 });
    b.add(heart(29, 40, 7), '#ffffff', { lw: 1.6 });
    b.flat(rr(12, 27, 4, 22, 2), '#ffffff', { op: 0.45 });
  });
  // ---- sports and toys
  g('baseball', 'spin', 'poof', '#ffffff', b => {
    b.add(circ(32, 32, 27), '#ffffff', { sd: '#d6dbe6', so: 3.2 });
    const s1 = D`M14 12Q24 32 14 52`, s2 = D`M50 12Q40 32 50 52`;
    b.line(s1, '#e23b3b', 2); b.line(s2, '#e23b3b', 2);
    b.line(D`M15 18l5 -2M18 25l5 -1M19 32h5M18 39l5 1M15 46l5 2M49 18l-5 -2M46 25l-5 -1M45 32h-5M46 39l-5 1M49 46l-5 2`, '#e23b3b', 1.6);
    shine(b, 28, 16, 5, 2.6, 0.7);
  });
  g('football', 'point', 'poof', '#8a4a1e', b => {
    b.add(D`M3 32Q14 11 32 11Q50 11 61 32Q50 53 32 53Q14 53 3 32Z`, '#a8582a', { sd: '#6e3412', so: 3 });
    b.line(D`M10 23Q14 32 10 41M54 23Q50 32 54 41`, '#ffffff', 2.4);
    b.line(D`M22 32H42`, '#ffffff', 2.6); b.line(D`M26 28V36M31 28V36M36 28V36`, '#ffffff', 2);
    shine(b, 26, 19, 7, 2.6, 0.4);
  });
  g('basketball', 'spin', 'poof', '#ff8a2b', b => {
    b.add(circ(32, 32, 27), '#ff8a2b', { sd: '#d0581a', so: 3.2 });
    b.line(D`M5 32H59M32 5V59M13 13Q24 32 13 51M51 13Q40 32 51 51`, OL, 2.2);
    shine(b, 22, 18, 6, 3, 0.45);
  });
  g('bowling', 'spin', 'boom', '#ffffff', b => {
    b.add(D`M32 2Q40 2 40 12Q40 18 37 22Q48 32 46 46Q44 62 32 62Q20 62 18 46Q16 32 27 22Q24 18 24 12Q24 2 32 2Z`, '#ffffff', { sd: '#d0d6e2', so: 3 });
    b.add(D`M26.4 18.5H37.6L37 22.5H27Z`, '#e23b3b', { lw: 1.6 });
    b.add(D`M25.5 25.5H38.5L41 29.5H23Z`, '#e23b3b', { lw: 1.6 });
    b.flat(ell(27, 10, 2, 4.4), '#ffffff'); b.flat(ell(25, 42, 3, 9), '#ffffff', { op: 0.8 });
  });
  g('dice', 'tumble', 'sparkle', '#ffffff', b => {
    b.add(D`M32 4L58 17V45L32 60L6 45V17Z`, '#ffffff', { lw: 0 });
    b.add(D`M6 17L32 30V60L6 45Z`, '#e6e0f0', { lw: 2.2 });
    b.add(D`M58 17L32 30V60L58 45Z`, '#c8c2d8', { lw: 2.2 });
    b.add(D`M32 4L58 17L32 30L6 17Z`, '#ffffff', { lw: 2.2 });
    b.flat(ell(32, 17, 4.2, 2.6), '#e23b3b');
    b.flat(ell(13, 28, 2.4, 3), OL); b.flat(ell(19, 38, 2.4, 3), OL); b.flat(ell(25, 48, 2.4, 3), OL);
    b.flat(ell(39, 38, 2.4, 3), OL); b.flat(ell(51, 32, 2.4, 3), OL); b.flat(ell(39, 50, 2.4, 3), OL); b.flat(ell(51, 44, 2.4, 3), OL);
  });
  g('yoyo', 'spin', 'sparkle', '#e23b3b', b => {
    b.add(circ(32, 36, 25), '#e23b3b', { sd: '#a81e2a', so: 3 });
    b.add(rr(7, 32.5, 50, 7, 3.5), '#7a1420', { lw: 2.2 });
    b.flat(rr(10, 34.6, 44, 2.6, 1.3), '#ffd34d');
    b.flat(ell(22, 22, 7, 3.6), '#ffffff', { op: 0.5, tf: rotAbout(-0.5, 22, 22) });
    b.flat(ell(40, 48, 5, 2.4), '#ffffff', { op: 0.25 });
    b.sline(D`M32 36Q36 18 44 8`, '#ffffff', 1.8);
    b.add(circ(46, 6, 4.4) + circ(46, 6, 1.8), '#ffffff', { eo: true, lw: 1.8 });
  });
  g('rubberduck', 'wob', 'splat', '#ffe14d', b => {
    b.add(D`M6 36Q6 58 30 58H44Q60 58 60 42Q60 34 52 34Q44 40 38 38Q34 30 26 32Q14 34 6 36Z`, '#ffe14d', { sd: '#e0b020', so: 3 });
    b.add(circ(40, 22, 14), '#ffe14d', { sd: '#e0b020', so: 2.4 });
    b.add(D`M52 22Q63 20 63 26Q62 31 52 29Z`, '#ff8a2b', { sd: '#d0581a', so: 1.2, lw: 2 });
    b.flat(circ(44, 18, 3), OL); b.flat(circ(45, 17, 1), '#ffffff');
    b.add(D`M16 42Q26 38 32 46Q24 52 16 42Z`, '#ffd02a', { lw: 1.6 });
    b.flat(ell(33, 14, 3.4, 2, 0.6), '#ffffff', { op: 0.7 });
  });
  g('balloon', 'wob', 'poof', '#ff3b5c', b => {
    b.sline(D`M32 50Q26 56 32 63`, '#ffffff', 1.4);
    b.add(D`M29 50L35 50L37 54H27Z`, '#ff3b5c', { lw: 1.8 });
    b.add(D`M32 2Q54 2 54 24Q54 42 32 51Q10 42 10 24Q10 2 32 2Z`, '#ff3b5c', { sd: '#c0203a', so: 3.4 });
    b.flat(ell(22, 18, 4, 7.4), '#ffffff', { op: 0.7, tf: rotAbout(0.45, 22, 18) });
  });
  // ---- spooky
  g('bone', 'spin', 'poof', '#f2ead8', b => {
    b.tf = rotAbout(-0.6, 32, 32);
    b.add(D`M14 26H50A7 7 0 1 1 56 32A7 7 0 1 1 50 38H14A7 7 0 1 1 8 32A7 7 0 1 1 14 26Z`, '#f6efdc', { sd: '#d0c4a8', so: 2.6 });
    b.flat(rr(16, 28, 30, 2.4, 1.2), '#ffffff', { op: 0.8 });
    b.tf = null;
  });
  g('skull', 'tumble', 'poof', '#f2ead8', b => {
    b.add(D`M32 4Q56 4 56 28Q56 40 47 44V52Q47 58 41 58H23Q17 58 17 52V44Q8 40 8 28Q8 4 32 4Z`, '#f6efdc', { sd: '#d0c4a8', so: 3 });
    b.add(ell(22.5, 29, 7, 7.5), '#2b1e36', { lw: 0 }); b.add(ell(41.5, 29, 7, 7.5), '#2b1e36', { lw: 0 });
    b.flat(circ(24, 31, 2.2), '#ff5c8a'); b.flat(circ(43, 31, 2.2), '#ff5c8a');
    b.add(D`M32 37L35.5 43H28.5Z`, '#2b1e36', { lw: 0 });
    b.line(D`M25 47V56M32 47V57M39 47V56`, '#2b1e36', 2);
    b.flat(ell(20, 13, 5, 2.6, 0.4), '#ffffff', { op: 0.6 });
  });
  g('ghost', 'wob', 'poof', '#ffffff', b => {
    b.add(D`M10 60V28Q10 4 32 4Q54 4 54 28V60L47 54L40 60L32 54L24 60L17 54Z`, '#ffffff', { sd: '#cfd6ea', so: 3.2 });
    b.add(ell(24, 27, 4.4, 6), OL, { lw: 0 }); b.add(ell(40, 27, 4.4, 6), OL, { lw: 0 });
    b.flat(circ(25.4, 25, 1.6), '#ffffff'); b.flat(circ(41.4, 25, 1.6), '#ffffff');
    b.add(ell(32, 40, 4, 5), '#2b1e36', { lw: 0 });
    b.flat(circ(18, 35, 3), '#ff9ac0', { op: 0.6 }); b.flat(circ(46, 35, 3), '#ff9ac0', { op: 0.6 });
  });
  g('bat', 'wob', 'poof', '#5a3a8a', b => {
    b.add(D`M32 26Q24 16 16 16Q8 8 1 10Q6 22 3 40Q9 34 14 42Q18 34 23 46Q27 38 32 46Q37 38 41 46Q46 34 50 42Q55 34 61 40Q58 22 63 10Q56 8 48 16Q40 16 32 26Z`, '#6a44a0', { sd: '#3a2060', so: 3 });
    b.line(D`M8 16Q10 28 8 36M18 22Q20 32 18 40M56 16Q54 28 56 36M46 22Q44 32 46 40`, '#3a2060', 1.6);
    b.add(D`M22 14L25 24H39L42 14L36 19H28Z`, '#7a54b0', { lw: 2 });
    b.add(ell(32, 30, 10, 12), '#7a54b0', { sd: '#3a2060', so: 1.8 });
    b.add(circ(28, 27, 3.2), '#ffe14d', { lw: 1.4 }); b.add(circ(36, 27, 3.2), '#ffe14d', { lw: 1.4 });
    b.flat(circ(28.4, 27.4, 1.3), OL); b.flat(circ(36.4, 27.4, 1.3), OL);
    b.flat(D`M28.6 34l1.6 3.4l1.6 -3.4ZM32.2 34l1.6 3.4l1.6 -3.4Z`, '#ffffff');
  });
  g('web', 'spin', 'goo', '#ffffff', b => {
    b.flat(circ(32, 32, 29), '#ffffff', { op: 0.12 });
    let sp = '', r1 = '', r2 = '', r3 = '';
    for (let i = 0; i < 8; i++) {
      const a = i / 8 * TAU, c = Math.cos(a), s = Math.sin(a); sp += D`M32 32L${32 + c * 30} ${32 + s * 30}`;
      const a2 = (i + 1) / 8 * TAU, c2 = Math.cos(a2), s2 = Math.sin(a2), am = (i + 0.5) / 8 * TAU;
      for (const [R, k] of [[11, 0], [19, 1], [27, 2]]) {
        const seg = D`M${32 + c * R} ${32 + s * R}Q${32 + Math.cos(am) * R * 0.78} ${32 + Math.sin(am) * R * 0.78} ${32 + c2 * R} ${32 + s2 * R}`;
        if (k === 0) r1 += seg; else if (k === 1) r2 += seg; else r3 += seg;
      }
    }
    const all = sp + r1 + r2 + r3;
    b.line(all, OL, 4.8); b.line(all, '#ffffff', 2.2);
    b.add(circ(44, 44, 4.6), '#2b2b38', { lw: 1.6 }); b.flat(circ(42.6, 43, 1), '#ff3b3b'); b.flat(circ(45.4, 43, 1), '#ff3b3b');
  });
  g('slime', 'wob', 'goo', '#5dd84a', b => {
    b.add(D`M6 54Q4 40 14 30Q20 10 34 10Q50 10 54 30Q62 40 58 54Q52 60 46 56Q40 61 32 57Q24 61 18 56Q10 60 6 54Z`, '#6ae04a', { sd: '#2f9a2a', so: 3.2, op: 0.97 });
    b.add(circ(25, 34, 5.4), '#ffffff', { lw: 1.8 }); b.add(circ(41, 34, 5.4), '#ffffff', { lw: 1.8 });
    b.flat(circ(26, 35, 2.6), OL); b.flat(circ(42, 35, 2.6), OL);
    b.line(D`M28 45Q33 49 38 45`, OL, 2);
    b.flat(ell(24, 18, 5, 3, 0.4), '#ffffff', { op: 0.65 });
  });
  g('eye', 'tumble', 'goo', '#ffffff', b => {
    b.add(circ(32, 32, 27), '#ffffff', { sd: '#d8d4e6', so: 3 });
    b.line(D`M8 26l7 3l3 -4M54 46l-6 -2l-4 4M44 9l-3 7l3 3M14 48l6 -3`, '#ff5c6a', 1.6);
    b.add(circ(36, 33, 13), '#3bb8ff', { sd: '#1f78d0', so: 1.6, lw: 2 });
    b.flat(circ(36, 33, 6.4), '#1c1526');
    b.flat(circ(39, 29, 2.8), '#ffffff');
  });
  g('tooth', 'tumble', 'poof', '#ffffff', b => {
    b.add(D`M12 12Q12 4 22 4Q27 4 32 8Q37 4 42 4Q52 4 52 12Q54 28 48 36Q46 50 42 60Q38 62 36 52Q34 42 32 42Q30 42 28 52Q26 62 22 60Q18 50 16 36Q10 28 12 12Z`, '#ffffff', { sd: '#d6d8e6', so: 3 });
    b.flat(ell(20, 14, 3.4, 5.4, 0.3), '#ffffff');
    b.flat(ell(21, 15, 2.6, 4.4), '#e8f4ff', { op: 0.9 });
    b.add(star(48, 12, 6, 2.2, 4, 0), '#ffe14d', { lw: 1.2 });
  });
  // ---- misc
  g('note', 'wob', 'sparkle', '#ff70a6', b => {
    b.add(D`M22 14L56 6V18L22 26Z`, '#ff70a6', { sd: '#c8407a', so: 1.6, lw: 2.2 });
    b.add(rr(18.5, 14, 5, 34, 2), '#ff70a6', { lw: 2.2 });
    b.add(rr(51, 6, 5, 34, 2), '#ff70a6', { lw: 2.2 });
    b.add(ell(15, 50, 10, 8, -0.4), '#ff70a6', { sd: '#c8407a', so: 2, tf: rotAbout(-0.4, 15, 50) });
    b.add(ell(48, 42, 10, 8), '#ff70a6', { sd: '#c8407a', so: 2, tf: rotAbout(-0.4, 48, 42) });
    b.flat(ell(12, 47, 3, 1.8), '#ffffff', { op: 0.6, tf: rotAbout(-0.4, 12, 47) }); b.flat(ell(45, 39, 3, 1.8), '#ffffff', { op: 0.6, tf: rotAbout(-0.4, 45, 39) });
  });
  g('mic', 'wob', 'zap', '#c0c8d2', b => {
    b.add(D`M24 32H40L36 60Q32 63 28 60Z`, '#3a3f55', { sd: '#22253a', so: 2 });
    b.add(rr(22, 30, 20, 7, 2), '#ffd34d', { lw: 2 });
    b.add(circ(32, 18, 15), '#c8d0da', { sd: '#7d8a9c', so: 2.8 });
    b.line(D`M20 12H44M18 18H46M20 24H44M26 5V31M32 3V33M38 5V31`, '#7d8a9c', 1.4);
    b.flat(ell(25, 11, 4, 2.6, 0.5), '#ffffff', { op: 0.8 });
  });
  g('book', 'tumble', 'sparkle', '#9b5de5', b => {
    b.add(D`M10 8H52Q56 8 56 12V58H14Q8 58 8 52V12Q8 8 10 8Z`, '#9b5de5', { sd: '#6a34b0', so: 3 });
    b.add(D`M14 48H56V58H14Q9 58 9 53Q9 48 14 48Z`, '#fff8e8', { lw: 2.2 });
    b.line(D`M14 52H54M14 55H54`, '#d8ccb0', 1.2);
    b.add(rr(14, 6, 5, 44, 1), '#ffd34d', { lw: 1.8 });
    b.add(star(37, 27, 11, 4.6, 5), '#ffd34d', { sd: '#e0a020', so: 1.2, lw: 2 });
  });
  g('card', 'spin', 'sparkle', '#ffffff', b => {
    b.tf = rotAbout(0.22, 32, 32);
    b.add(rr(12, 4, 40, 56, 6), '#ffffff', { sd: '#d6d8e6', so: 2.6 });
    b.add(rr(16, 8, 32, 48, 3), 'none', { lw: 1.4, sc: '#e23b3b' });
    b.add(heart(32, 32, 11), '#e23b3b', { sd: '#a81e2a', so: 1.4, lw: 2 });
    b.flat(D`M20 12h4l-2 4Z`, '#e23b3b'); b.flat(D`M44 52h-4l2 -4Z`, '#e23b3b');
    b.tf = null;
  });
  g('coin', 'spin', 'sparkle', '#ffd34d', b => {
    b.add(circ(32, 32, 27), '#ffd34d', { sd: '#e0a020', so: 3.6 });
    b.add(circ(32, 32, 19), 'none', { lw: 2.2, sc: '#e0a020' });
    b.add(star(32, 32, 12.5, 5.4, 5), '#ffe98a', { sd: '#f0b020', so: 1.4, lw: 1.8 });
    shine(b, 22, 18, 4.4, 2.8, 0.7);
  });
  g('gem', 'spin', 'sparkle', '#3bd3ff', b => {
    b.add(D`M18 6H46L61 22L32 61L3 22Z`, '#3bd3ff', { sd: '#1f88c8', so: 3.4, lw: 2.8 });
    b.flat(D`M18 6H46L61 22H3Z`, '#c8f4ff', { op: 0.75 });
    b.flat(D`M21 22H43L32 58Z`, '#ffffff', { op: 0.3 });
    b.line(D`M3 22H61M18 6L22 22L32 8L42 22L46 6`, '#1f88c8', 1.4);
    b.add(D`M18 6H46L61 22L32 61L3 22Z`, 'none', { lw: 2.8 });
  });
  g('heart', 'wob', 'sparkle', '#ff3b5c', b => {
    b.add(heart(32, 34, 25), '#ff3b5c', { sd: '#c0203a', so: 3.4 });
    b.flat(ell(18, 20, 5, 3.4, 0), '#ffffff', { op: 0.7, tf: rotAbout(-0.7, 18, 20) });
  });
  g('rose', 'tumble', 'sparkle', '#ff3b5c', b => {
    b.sline(D`M30 36Q30 50 22 62`, '#3a9a2a', 3.4);
    b.add(D`M26 50Q14 44 10 52Q18 58 26 50Z`, '#5dd84a', { lw: 1.8 });
    b.add(D`M32 4Q46 2 52 14Q56 28 44 36Q34 42 22 38Q10 32 12 18Q16 6 32 4Z`, '#ff3b5c', { sd: '#b81f3a', so: 3 });
    const sw = D`M32 21a3 3 0 1 1 -3 3a7 7 0 0 1 7 -7a10 10 0 0 1 10 10a13 13 0 0 1 -13 13`;
    b.line(sw, '#b81f3a', 2.2);
    b.flat(ell(21, 13, 4, 2.4, 0.5), '#ffffff', { op: 0.55, tf: rotAbout(-0.5, 21, 13) });
  });
  g('sock', 'tumble', 'poof', '#ffffff', b => {
    b.add(D`M18 4H42V34Q44 40 50 42Q60 46 58 54Q55 62 44 60L24 56Q12 52 16 40L18 34Z`, '#ffffff', { sd: '#d6d8e6', so: 3 });
    b.add(rr(17, 4, 26, 8, 2), '#e23b3b', { lw: 2 });
    b.flat(rr(19, 16, 22, 4, 1), '#3bb8ff'); b.flat(rr(19, 24, 22, 4, 1), '#e23b3b');
    b.add(D`M46 44Q58 46 58 54Q55 62 44 60Q42 52 46 44Z`, '#e23b3b', { lw: 2 });
  });
  g('paw', 'tumble', 'poof', '#ffe8d8', b => {
    b.add(D`M32 30Q46 30 50 42Q52 54 42 56Q36 56 32 53Q28 56 22 56Q12 54 14 42Q18 30 32 30Z`, '#ff9ac0', { sd: '#d8608a', so: 2.4 });
    b.add(ell(12, 26, 6.4, 8, -0.4), '#ff9ac0', { sd: '#d8608a', so: 1.6, tf: rotAbout(-0.4, 12, 26) });
    b.add(ell(25, 13, 6.4, 8.4), '#ff9ac0', { sd: '#d8608a', so: 1.6 });
    b.add(ell(39, 13, 6.4, 8.4), '#ff9ac0', { sd: '#d8608a', so: 1.6 });
    b.add(ell(52, 26, 6.4, 8), '#ff9ac0', { sd: '#d8608a', so: 1.6, tf: rotAbout(0.4, 52, 26) });
    b.flat(ell(26, 37, 4, 2.4, 0), '#ffffff', { op: 0.55 });
  });
  g('potion', 'wob', 'goo', '#b05cff', b => {
    b.add(rr(25, 2, 14, 9, 2), '#c8823a', { sd: WOODD, so: 1.2 });
    b.add(D`M27 10H37V22Q54 28 54 42Q54 61 32 61Q10 61 10 42Q10 28 27 22Z`, '#e6f4ff', { sd: '#b8c8de', so: 2, op: 0.95 });
    b.add(D`M12 40Q22 34 32 40Q42 46 52 40Q54 58 32 59Q10 58 12 40Z`, '#b05cff', { sd: '#7a2ac8', so: 2, lw: 0 });
    b.add(D`M27 10H37V22Q54 28 54 42Q54 61 32 61Q10 61 10 42Q10 28 27 22Z`, 'none', { lw: 2.4 });
    b.add(circ(26, 48, 3), '#e0b8ff', { lw: 1.2 }); b.add(circ(38, 52, 2), '#e0b8ff', { lw: 1.2 });
    b.flat(rr(16, 32, 4, 12, 2), '#ffffff', { op: 0.7 });
  });
  g('rocket', 'point', 'boom', '#e23b3b', b => {
    b.add(D`M8 32L0 24Q4 32 0 40Z`, '#ffc21e', { lw: 1.8 });
    b.add(D`M14 22L4 10H16L26 22ZM14 42L4 54H16L26 42Z`, '#e23b3b', { sd: '#a81e2a', so: 1.2, lw: 2 });
    b.add(D`M10 24H40Q56 24 62 32Q56 40 40 40H10Z`, '#ffffff', { sd: '#c8cfe0', so: 2.4 });
    b.add(D`M46 25Q56 26 62 32Q56 38 46 39Z`, '#e23b3b', { lw: 2.2 });
    b.add(circ(32, 32, 5), '#6fe3ff', { lw: 2 }); b.flat(circ(30.6, 30.6, 1.6), '#ffffff');
    b.add(rr(5, 28, 7, 8, 1.5), '#5a6478', { lw: 1.8 });
  });
  g('bomb', 'tumble', 'boom', '#2b2b38', b => {
    b.sline(D`M43 17Q48 8 56 10`, '#d9a05b', 2.4);
    b.add(rr(35, 14, 13, 11, 2), '#6b7688', { lw: 2.2, tf: rotAbout(0.75, 41.5, 19.5) });
    b.add(circ(29, 39, 22), '#2b2b38', { sd: '#15151c', so: 3.2 });
    shine(b, 21, 30, 6, 4, 0.45);
    b.add(star(57, 9, 8, 3, 8), '#ffe14d', { lw: 1.4 }); b.flat(circ(57, 9, 2.4), '#ffffff');
  });
  g('saw', 'spin', 'sparkle', '#c0c8d2', b => {
    b.add(star(32, 32, 30, 23, 14, 0), STEEL, { sd: STEELD, so: 2.6, lw: 2.4 });
    b.add(circ(32, 32, 16), '#c8d0da', { lw: 1.6, sc: STEELD });
    b.add(circ(32, 32, 6), '#e23b3b', { lw: 2 }); b.flat(circ(32, 32, 2), '#ffffff');
    b.flat(D`M18 18A20 20 0 0 1 32 12V16A16 16 0 0 0 21 21Z`, '#ffffff', { op: 0.7 });
  });
  g('chain', 'spin', 'zap', '#8d99a8', b => {
    b.tf = rotAbout(-Math.PI / 4, 32, 32);
    b.add(rr(-1, 27, 22, 10, 5), '#8d99a8', { sd: '#5a6478', so: 1.2 });
    b.add(rr(43, 27, 22, 10, 5), '#8d99a8', { sd: '#5a6478', so: 1.2 });
    b.add(capsule(10, 32, 26, 32, 10) + capsule(10, 32, 26, 32, 4.2), '#dfe5ee', { eo: true, sd: '#7d8a9c', so: 2 });
    b.add(capsule(38, 32, 54, 32, 10) + capsule(38, 32, 54, 32, 4.2), '#dfe5ee', { eo: true, sd: '#7d8a9c', so: 2 });
    b.add(rr(21, 27, 22, 10, 5), '#aab4c2', { sd: '#5a6478', so: 1.4 });
    b.flat(rr(24, 29, 14, 2.4, 1.2), '#ffffff', { op: 0.7 });
    b.tf = null;
  });
  g('feather', 'tumble', 'poof', '#ffffff', b => {
    b.add(D`M6 58Q8 26 52 4Q60 4 60 12Q40 54 6 58Z`, '#ffffff', { sd: '#d6dae8', so: 2.6 });
    b.line(D`M6 58Q30 34 56 8`, '#b8c0d8', 2);
    b.line(D`M22 34l-4 -6M30 26l-2 -6M24 44l6 2M34 34l6 2`, '#d6dae8', 1.6);
    b.add(D`M52 4Q60 4 60 12Q57 18 50 16Q46 10 52 4Z`, '#7fd3ff', { lw: 1.8 });
  });
  g('bubble', 'wob', 'splat', '#9ee8ff', b => {
    b.add(circ(28, 36, 25), '#c8f4ff', { op: 0.78, lw: 0 });
    b.flat(D`M44 22Q52 32 48 44Q50 32 41 25Z`, '#ff9ac0', { op: 0.75 });
    b.flat(D`M12 46Q18 56 30 57Q20 52 12 46Z`, '#8ad8ff', { op: 0.8 });
    b.add(circ(28, 36, 25), 'none', { lw: 2.8 });
    b.add(circ(28, 36, 22.6), 'none', { lw: 2, sc: '#ffffff' });
    b.flat(ell(18, 24, 7.4, 4.2), '#ffffff', { op: 0.95, tf: rotAbout(-0.7, 18, 24) });
    b.add(circ(53, 12, 8), '#c8f4ff', { op: 0.95, lw: 2.2 }); b.flat(circ(50.6, 9.6, 2.4), '#ffffff');
    b.add(circ(56, 30, 4.4), '#c8f4ff', { op: 0.95, lw: 1.8 }); b.flat(circ(55, 29, 1.3), '#ffffff');
  });
  g('magnet', 'tumble', 'zap', '#e23b3b', b => {
    b.add(D`M6 10H22V34Q22 44 32 44Q42 44 42 34V10H58V34Q58 60 32 60Q6 60 6 34Z`, '#e23b3b', { sd: '#a81e2a', so: 3 });
    b.add(rr(6, 4, 16, 12, 1.5), '#dfe5ee', { sd: STEELD, so: 1.4 });
    b.add(rr(42, 4, 16, 12, 1.5), '#dfe5ee', { sd: STEELD, so: 1.4 });
    b.flat(D`M10 22V34Q10 46 20 52Q14 44 14 34V22Z`, '#ffffff', { op: 0.45 });
  });
  const GLYPH_IDS = Object.keys(GL);
  const GL_LW = 1.45;  // in-world outline weight (sprites are drawn small)
  function glyphOf(id) { return (id && GL[id]) || null; }
  function glyphShapes(id) { const G = GL[id] || GL.star; if (!G.sh) { const b = new Bld(); G.f(b); G.sh = b.s; } return G.sh; }
  function glyphDef(G) { if (!G.d) { const id = G.id; G.d = new SDef(() => glyphShapes(id), GL_LW); } return G.d; }
  // drawGlyph(ctx, glyph, x, y, size, rot): cached sprite, centred; size = the 64 box on screen
  function drawGlyph(ctx, glyph, x, y, size, rot) { const G = GL[glyph] || GL.star; drawDef(ctx, glyphDef(G), x, y, size || 24, rot || 0); }
  function glyphSVG(glyph, size) {
    size = size || 64;
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="-3 -3 70 70" overflow="visible"><g stroke-linejoin="round" stroke-linecap="round">${shapesSVG(glyphShapes(GL[glyph] ? glyph : 'star'), 'hkg' + (++UID) + '_')}</g></svg>`;
  }

  // ================================================================== GROUND
  const CS = 256, T = 128, G = 1024;
  const STAGE_IDS = ['cul_de_sac', 'food_court', 'haunted_mall', 'space_dump', 'volcano_spa', 'retro_arcade'];
  function pal(id) { const A = HK.art && HK.art.ARENAS && HK.art.ARENAS[id]; return A ? A.palette : null; }
  const DEF_PAL = {
    cul_de_sac: { ground: '#7cc95a', ground2: '#70bd4f', edge: '#d9d3c6', divider: '#4c505b', accent: '#ffd84a', foe: '#9a6a48', dark: '#2f5a24' },
    food_court: { ground: '#f3e4c4', ground2: '#ead5ac', edge: '#d0b88a', divider: '#7a3a14', accent: '#e8483c', foe: '#c0392b', dark: '#7a5a3a' },
    haunted_mall: { ground: '#433b5e', ground2: '#3b3454', edge: '#2a2440', divider: '#5dff6a', accent: '#b78cff', foe: '#6a4a9a', dark: '#1d1830' },
    space_dump: { ground: '#5d6884', ground2: '#535d78', edge: '#2e3448', divider: '#3ff0ff', accent: '#ffb02e', foe: '#5a7088', dark: '#1a1f2e' },
    volcano_spa: { ground: '#e8cfa6', ground2: '#ddbf90', edge: '#a8795a', divider: '#3fd2cc', accent: '#ff6a2b', foe: '#8a3a2a', dark: '#5a3a2a' },
    retro_arcade: { ground: '#2d2766', ground2: '#332c70', edge: '#120e2a', divider: '#ff3df2', accent: '#3df2ff', foe: '#5a2a9a', dark: '#0d0a20' }
  };
  function stagePal(id) { return pal(id) || DEF_PAL[id] || DEF_PAL.cul_de_sac; }
  function groundColor(id) { return stagePal(STAGE_IDS.indexOf(id) >= 0 ? id : 'cul_de_sac').ground; }

  // immediate-mode sticker helpers for chunk painting (paths are one-off: not cached)
  const DKC = new Map();
  function dkc(f, t) { const k = f + t; let v = DKC.get(k); if (!v) { v = dk(f, t); DKC.set(k, v); } return v; }
  function gp(c, d, fill, lw, sc, op) {
    const p = new Path2D(d);
    if (op != null) c.globalAlpha = op;
    if (fill && fill !== 'none') { c.fillStyle = fill; c.fill(p, 'evenodd'); }
    if (lw) { c.lineWidth = lw; c.strokeStyle = sc || OL; c.stroke(p); }
    if (op != null) c.globalAlpha = 1;
  }
  function gs(c, d, fill, lw, so) {
    const p = new Path2D(d); so = so == null ? 2.4 : so;
    c.fillStyle = dkc(fill, 0.26); c.fill(p);
    c.save(); c.clip(p); c.translate(-so, -so * 0.85); c.fillStyle = fill; c.fill(p); c.restore();
    if (lw !== 0) { c.lineWidth = lw || 2.4; c.strokeStyle = OL; c.stroke(p); }
  }
  function shadow(c, d, dx, dy, a) { c.save(); c.translate(dx, dy); gp(c, d, '#000', 0, null, a == null ? 0.22 : a); c.restore(); }
  function glow(c, d, col, w, a) { const p = new Path2D(d); c.save(); c.globalAlpha = a == null ? 0.3 : a; c.strokeStyle = col; c.lineWidth = w; c.stroke(p); c.restore(); }
  function at(c, x, y, a, fn) { c.save(); c.translate(x, y); if (a) c.rotate(a); fn(); c.restore(); }
  function pick(R, arr) { return arr[Math.floor(R() * arr.length) % arr.length]; }
  function wpick(R, list) { let tot = 0; for (const e of list) tot += e[0]; let v = R() * tot; for (const e of list) { v -= e[0]; if (v <= 0) return e[1]; } return list[list.length - 1][1]; }
  function rdist(v) { const m = ((v % G) + G) % G; return Math.min(m, G - m); }
  function sticker(c, shapes, x, y, s, a) { c.save(); c.translate(x, y); if (a) c.rotate(a); c.scale(s, s); c.translate(-32, -32); paintShapes(c, shapes, 1.2); c.restore(); }
  const ICON_SH = {};
  function shotSh(name) { let s = ICON_SH['s:' + name]; if (!s) { const b = new Bld(); SHOT_SH[name](b); s = ICON_SH['s:' + name] = b.s; } return s; }
  // tiny flower
  function flower(c, x, y, col, r) {
    r = r || 2; c.beginPath();
    for (let k = 0; k < 5; k++) { const a = k * 1.2566, px = x + Math.cos(a) * r * 1.2, py = y + Math.sin(a) * r * 1.2; c.moveTo(px + r, py); c.arc(px, py, r, 0, TAU); }
    c.fillStyle = col; c.fill(); c.lineWidth = 0.8; c.strokeStyle = OL; c.stroke();
    c.beginPath(); c.arc(x, y, r * 0.7, 0, TAU); c.fillStyle = '#ffb02e'; c.fill();
  }
  function tufts(c, R, x0, y0, n, col, a) {
    c.save(); c.globalAlpha = a; c.strokeStyle = col; c.lineWidth = 1.5; c.lineCap = 'round'; c.beginPath();
    for (let i = 0; i < n; i++) { const x = x0 + R() * T, y = y0 + R() * T; c.moveTo(x - 2.4, y - 3.6); c.lineTo(x, y); c.lineTo(x + 0.4, y - 5); c.moveTo(x, y); c.lineTo(x + 2.6, y - 3.4); }
    c.stroke(); c.restore();
  }

  // ---------------------------------------------------------------- stage definitions
  // base(c, x0, y0): fill chunk rect [x0, x0+CS) in world coords. lanes(c, x0, y0): roads/walkways every G px (half width RW).
  // scatter(c, R, tx, ty): small flat detail per tile. props: weighted [w, fn(c, R)] drawn at the local origin.
  // laneProp(c, R): drawn on a lane (local origin on the lane centre line, lane runs along local y).
  // hub(c): intersection piece at local origin.
  const STAGES = {};
  // ---------------------------------------------------------------- cul-de-sac
  STAGES.cul_de_sac = (p) => ({
    salt: 11, LW: 74, HUB: 118, density: 0.78,
    base(c, x0, y0) {
      c.fillStyle = p.ground; c.fillRect(x0, y0, CS, CS);
      c.fillStyle = p.ground2; for (let x = Math.floor(x0 / 64) * 64; x < x0 + CS; x += 64) if (((x / 64) & 1) === 0) c.fillRect(x, y0, 32, CS);
      c.fillStyle = p.ground2; for (let x = Math.floor(x0 / 64) * 64; x < x0 + CS; x += 64) if (((x / 64) & 1) === 1) c.fillRect(x + 32, y0, 32, CS);
    },
    scatter(c, R, tx, ty) {
      const x = tx * T, y = ty * T;
      if (R() < 0.35) gp(c, ell(x + R() * T, y + R() * T, 18 + R() * 22, 10 + R() * 12), p.dark, 0, null, 0.07);
      tufts(c, R, x, y, 9, '#4a9434', 0.75);
      if (R() < 0.4) { const fx = x + R() * T, fy = y + R() * T, col = pick(R, ['#ffffff', '#ffd84a', '#ff9ac0']); for (let i = 0; i < 4; i++) flower(c, fx + R() * 16 - 8, fy + R() * 12 - 6, col, 1.4); }
    },
    lane(c, a, b, horiz, X) {
      c.fillStyle = p.edge; c.fillRect(-74, a, 148, b - a);
      c.fillStyle = '#bfb8a8'; for (let y = Math.floor(a / 36) * 36; y < b; y += 36) { c.fillRect(-74, y, 22, 1.6); c.fillRect(52, y, 22, 1.6); }
      c.fillStyle = '#a9a294'; c.fillRect(-54, a, 4, b - a); c.fillRect(50, a, 4, b - a);
      c.fillStyle = p.divider; c.fillRect(-50, a, 100, b - a);
      const R = rng(h2(X, Math.floor(a / 512), 5));
      c.fillStyle = '#5a5e69'; for (let i = 0; i < (b - a) / 6; i++) c.fillRect(-48 + R() * 96, a + R() * (b - a), 2.2, 2.2);
      c.fillStyle = '#3f434c'; for (let i = 0; i < (b - a) / 8; i++) c.fillRect(-48 + R() * 96, a + R() * (b - a), 2, 2);
      c.fillStyle = '#ffffff'; c.globalAlpha = 0.85; c.fillRect(-44, a, 2.4, b - a); c.fillRect(41.6, a, 2.4, b - a); c.globalAlpha = 1;
      c.fillStyle = p.accent;
      for (let y = Math.floor(a / 64) * 64; y < b; y += 64) { if (rdist(y + 16) < 150) continue; c.fillRect(-2.5, y, 5, 32); }
    },
    hub(c, R) {
      gp(c, circ(0, 0, 118), p.edge, 0); gp(c, circ(0, 0, 98), '#a9a294', 0);
      gp(c, circ(0, 0, 94), p.divider, 0);
      for (const [dx, dy] of [[0, -1], [0, 1], [-1, 0], [1, 0]]) {
        for (let i = -3; i <= 3; i++) {
          const along = 110, off = i * 13;
          const x = dx ? dx * along : off, y = dy ? dy * along : off;
          c.fillStyle = '#ffffff'; c.globalAlpha = 0.85;
          if (dx) c.fillRect(x - 11, y - 3.5, 22, 7); else c.fillRect(x - 3.5, y - 11, 7, 22);
          c.globalAlpha = 1;
        }
      }
      gp(c, circ(0, 0, 44), '#a9a294', 0);
      gs(c, circ(0, 0, 40), p.ground, 2.4, 2);
      for (let i = 0; i < 9; i++) { const a = R() * TAU, d = 18 + R() * 14; flower(c, Math.cos(a) * d, Math.sin(a) * d, pick(R, ['#ff6fa8', '#ffd84a', '#ffffff', '#b78cff']), 2.2); }
      treeTop(c, R, 0, -2, 20);
    },
    laneProp(c, R) {
      const k = R();
      if (k < 0.3) { gs(c, circ(0, 0, 13), '#6b707c', 2.2, 1.6); c.strokeStyle = '#4a4e58'; c.lineWidth = 1.4; c.beginPath(); for (let i = -2; i <= 2; i++) { c.moveTo(-11, i * 4.4); c.lineTo(11, i * 4.4); } c.stroke(); }
      else if (k < 0.55) { c.save(); c.globalAlpha = 0.75; c.strokeStyle = pick(R, ['#ffffff', '#ff9ac0', '#9ee8ff', '#fff36b']); c.lineWidth = 2.2; c.lineCap = 'round';
        const sq = (x, y) => c.strokeRect(x - 9, y - 9, 18, 18);
        sq(0, 36); sq(-9, 18); sq(9, 18); sq(0, 0); sq(-9, -18); sq(9, -18); c.beginPath(); c.arc(0, -40, 10, Math.PI, 0); c.stroke(); c.restore(); }
      else if (k < 0.75) gp(c, ell(R() * 20 - 10, 0, 16, 10) + ell(R() * 10 + 6, 10, 7, 5), '#1f2228', 0, null, 0.35);
      else { c.save(); c.globalAlpha = 0.7; c.strokeStyle = pick(R, ['#ffffff', '#ffd84a', '#7fd3ff']); c.lineWidth = 2.4; c.lineCap = 'round'; c.beginPath(); c.arc(0, 0, 14, 0, TAU); c.moveTo(-5, -4); c.arc(-5, -4, 0.6, 0, TAU); c.moveTo(5, -4); c.arc(5, -4, 0.6, 0, TAU); c.moveTo(-7, 3); c.quadraticCurveTo(0, 10, 7, 3); c.stroke(); c.restore(); }
    },
    props: [
      [3, (c, R) => treeTop(c, R, 0, 0, 26 + R() * 8)],
      [2, (c, R) => { const r = 12 + R() * 4; shadow(c, circ(0, 0, r * 1.2), 4, 5); for (const [x, y] of [[-r * 0.6, 2], [r * 0.6, 2], [0, -r * 0.45]]) gs(c, circ(x, y, r * 0.7), '#4fae43', 2.2); gp(c, circ(-r * 0.3, -r * 0.7, 2), '#ff6fa8', 1) }],
      [2, (c, R) => { gs(c, ell(0, 0, 32, 18), '#8a5a3a', 2.4, 2); gp(c, ell(-1, -1, 27, 13), '#6b4428', 0); for (let i = 0; i < 9; i++) { const a = R() * TAU, d = Math.sqrt(R()); const x = Math.cos(a) * d * 22, y = Math.sin(a) * d * 9; gp(c, ell(x, y + 2, 2, 4), '#3f9e3a', 0); flower(c, x, y - 2, pick(R, ['#ff6fa8', '#ffd84a', '#ffffff', '#b78cff', '#ff5a4e']), 2.2); } }],
      [1, (c, R) => { shadow(c, circ(0, 0, 27), 3, 4); gs(c, circ(0, 0, 27), '#ff6fa8', 2.6, 2); gp(c, circ(0, 0, 20), '#6fd3ff', 2); gp(c, ell(-6, -7, 8, 3), '#ffffff', 0, null, 0.5); at(c, 6, 4, R() * 6, () => { gs(c, ell(0, 2, 6, 4.5), '#ffd84a', 1.6, 1); gs(c, circ(3, -2, 3.4), '#ffd84a', 1.6, 1); gp(c, 'M6 -2l3 1l-3 1Z', '#ff8a2b', 1); }); }],
      [1, (c, R) => at(c, 0, 0, R() * 1.4 - 0.7, () => { shadow(c, rr(-24, -20, 48, 40, 2), 3, 4); gs(c, rr(-24, -20, 48, 40, 2), '#ffffff', 2.4, 1.6); c.fillStyle = '#e8483c'; for (let i = 0; i < 6; i++) for (let j = 0; j < 5; j++) if ((i + j) % 2 === 0) c.fillRect(-24 + i * 8, -20 + j * 8, 8, 8); gp(c, rr(-24, -20, 48, 40, 2), 'none', 2.4); gs(c, rr(-8, -8, 16, 12, 3), '#c98a4a', 2, 1.4); gs(c, circ(12, 10, 4), '#e23b3b', 1.6, 1); gs(c, D`M-18 8h12l-6 8Z`, '#ffd34d', 1.6, 1); })],
      [1, (c, R) => { shadow(c, ell(2, 10, 12, 4), 0, 0, 0.25); gs(c, rr(-1.8, -4, 3.6, 14, 1), '#7a4a24', 1.8, 1); gs(c, D`M-10 -4V-12Q-10 -18 -4 -18H4Q10 -18 10 -12V-4Z`, pick(R, ['#3b6fb0', '#e23b3b', '#2f8a5a', '#2b2b38']), 2, 1.6); gp(c, rr(8, -20, 2.6, 8, 0.6), '#e23b3b', 1.2); }],
      [1, (c, R) => { shadow(c, ell(2, 12, 10, 3.4), 0, 0, 0.25); gs(c, D`M-8 12Q-9 2 0 0Q9 2 8 12Z`, '#3b6fb0', 2, 1.4); gs(c, D`M-6 4Q0 14 6 4Q4 0 0 0Q-4 0 -6 4Z`, '#ffffff', 1.6, 1); gs(c, circ(0, -2, 4.4), '#f4c49a', 1.6, 1); gs(c, D`M-6 -2L0 -20L6 -2Z`, '#e23b3b', 2, 1.4); gp(c, circ(2, -1, 1.6), '#ff8a8a', 0); }],
      [1, (c, R) => { shadow(c, ell(2, 14, 8, 3), 0, 0, 0.25); c.strokeStyle = OL; c.lineWidth = 3.6; c.beginPath(); c.moveTo(-1, 14); c.lineTo(0, 0); c.stroke(); c.strokeStyle = '#ff6fa8'; c.lineWidth = 1.6; c.stroke(); gs(c, ell(2, -2, 9, 6), '#ff6fa8', 2, 1.4); gp(c, D`M-4 -4Q-8 -14 -4 -18`, 'none', 5.2); gp(c, D`M-4 -4Q-8 -14 -4 -18`, 'none', 2.6, '#ff6fa8'); gs(c, circ(-3, -19, 3.6), '#ff6fa8', 1.8, 1); gp(c, D`M-6 -19l-5 3l3 -5Z`, '#2b2b38', 1); }],
      [2, (c, R) => { const a = R() * TAU; for (let i = 0; i < 4; i++) { const x = Math.cos(a) * (i - 1.5) * 16 + Math.sin(a + i) * 4, y = Math.sin(a) * (i - 1.5) * 16; gs(c, ell(x, y, 8 + R() * 2, 6 + R() * 2), '#b8b2a6', 1.8, 1.4); } }],
      [1, (c, R) => at(c, 0, 0, R() * 0.6 - 0.3, () => { shadow(c, rr(-26, -22, 52, 44, 4), 3, 4); gs(c, rr(-26, -22, 52, 44, 4), '#c98a4a', 2.4, 2); gp(c, rr(-20, -16, 40, 32, 2), '#f2d79a', 1.6); for (let i = 0; i < 8; i++) gp(c, circ(-16 + R() * 32, -12 + R() * 24, 1), '#d8b878', 0); gs(c, D`M2 -6h10l-1.5 10h-7Z`, '#3bd3ff', 1.6, 1); gs(c, D`M-14 4l8 -3l3 6l-8 3Z`, '#e23b3b', 1.6, 1); })],
      [1, (c, R) => { shadow(c, circ(0, 0, 30), 4, 5); gs(c, circ(0, 0, 30), '#3b6fb0', 2.6, 2); gp(c, circ(0, 0, 24), '#2b2b38', 2); c.strokeStyle = '#ffffff'; c.globalAlpha = 0.15; c.lineWidth = 1; for (let i = 0; i < 6; i++) { c.beginPath(); c.moveTo(0, 0); c.lineTo(Math.cos(i) * 24, Math.sin(i) * 24); c.stroke(); } c.globalAlpha = 1; gp(c, ell(-8, -9, 8, 3.4), '#ffffff', 0, null, 0.15); }],
      [1, (c, R) => { gs(c, circ(0, 0, 5), '#8d99a8', 1.8, 1); c.save(); c.strokeStyle = '#9ee8ff'; c.lineWidth = 1.6; c.globalAlpha = 0.8; c.setLineDash([2, 4]); const a0 = R() * TAU; c.beginPath(); c.arc(0, 0, 20, a0, a0 + 2.2); c.stroke(); c.beginPath(); c.arc(0, 0, 30, a0 + 0.3, a0 + 1.9); c.stroke(); c.restore(); for (let i = 0; i < 5; i++) gp(c, circ(Math.cos(a0 + i * 0.5) * 25, Math.sin(a0 + i * 0.5) * 25, 1.6), '#9ee8ff', 0, null, 0.7); }],
      [2, (c, R) => { const k = R(); if (k < 0.4) { shadow(c, ell(0, 0, 10, 10), 2, 3); gs(c, circ(0, 0, 10), pick(R, ['#ff5a4e', '#ffd84a', '#3bd3ff', '#5dff8a']), 2, 1.4); gp(c, circ(0, 0, 6), 'none', 1.2, '#ffffff', 0.6); } else if (k < 0.7) { gs(c, circ(0, 0, 8), '#ffffff', 1.8, 1); gp(c, star(0, 0, 3.4, 2.2, 5), OL, 0); } else at(c, 0, 0, R() * 3, () => gs(c, D`M-10 -3a3.4 3.4 0 1 1 3 -3h14a3.4 3.4 0 1 1 3 3a3.4 3.4 0 1 1 -3 3h-14a3.4 3.4 0 1 1 -3 -3Z`, '#f3ecd8', 1.8, 1)); }],
      [1, (c, R) => { c.save(); c.lineCap = 'round'; c.strokeStyle = OL; c.lineWidth = 6; c.beginPath(); for (let i = 0; i < 40; i++) { const a = i * 0.45, r = 4 + i * 0.42; c.lineTo(Math.cos(a) * r, Math.sin(a) * r); } c.lineTo(40, 6); c.stroke(); c.strokeStyle = '#3fae5a'; c.lineWidth = 3.4; c.stroke(); c.restore(); gs(c, rr(38, 2, 8, 8, 2), '#ffd84a', 1.6, 1); }]
    ]
  });
  function treeTop(c, R, x, y, r) {
    const col = pick(R, ['#3f9e3a', '#4fae43', '#3a9440']);
    shadow(c, circ(x + 8, y + 10, r * 1.05), 0, 0, 0.2);
    const n = 6, pts = [];
    for (let i = 0; i < n; i++) { const a = i / n * TAU + R() * 0.4; pts.push([x + Math.cos(a) * r * 0.55, y + Math.sin(a) * r * 0.5, r * (0.5 + R() * 0.12)]); }
    for (const [px, py, pr] of pts) gs(c, circ(px, py, pr), col, 2.4, 3);
    gs(c, circ(x - r * 0.08, y - r * 0.1, r * 0.55), lt(col, 0.12), 2.2, 3);
    gp(c, ell(x - r * 0.3, y - r * 0.4, r * 0.22, r * 0.12), '#ffffff', 0, null, 0.3);
    if (R() < 0.5) for (let i = 0; i < 4; i++) gs(c, circ(x + (R() - 0.5) * r * 1.2, y + (R() - 0.5) * r, 2.6), '#e23b3b', 1.2, 0.8);
  }
  // ---------------------------------------------------------------- food court
  STAGES.food_court = (p) => ({
    salt: 23, LW: 62, HUB: 104, density: 0.78,
    base(c, x0, y0) {
      c.fillStyle = p.ground; c.fillRect(x0, y0, CS, CS);
      c.fillStyle = p.ground2;
      for (let y = y0; y < y0 + CS; y += 32) for (let x = x0; x < x0 + CS; x += 32) if (((x + y) / 32) & 1) c.fillRect(x, y, 32, 32);
      c.fillStyle = '#d8c39a'; c.globalAlpha = 0.7;
      for (let x = x0; x < x0 + CS; x += 32) c.fillRect(x, y0, 1.2, CS);
      for (let y = y0; y < y0 + CS; y += 32) c.fillRect(x0, y, CS, 1.2);
      c.globalAlpha = 1;
    },
    scatter(c, R, tx, ty) {
      const x = tx * T, y = ty * T;
      if (R() < 0.5) gp(c, ell(x + R() * T, y + R() * T, 10 + R() * 14, 6 + R() * 8), '#b8864a', 0, null, 0.12);
      for (let i = 0; i < 5; i++) gp(c, circ(x + R() * T, y + R() * T, 1 + R() * 1.4), pick(R, ['#d9a05b', '#c98a4a', '#ffe08a']), 0, null, 0.8);
      if (R() < 0.3) at(c, x + R() * T, y + R() * T, R() * TAU, () => gs(c, rr(-7, -1.4, 14, 2.8, 1.4), pick(R, ['#ff5a4e', '#3bd3ff', '#ffffff']), 1.2, 0.6));
    },
    lane(c, a, b) {
      c.fillStyle = '#e0b04a'; c.fillRect(-62, a, 124, b - a);
      c.fillStyle = OL; c.fillRect(-62, a, 2, b - a); c.fillRect(60, a, 2, b - a);
      c.fillStyle = '#c8644a'; c.fillRect(-54, a, 108, b - a);
      c.fillStyle = '#b25440';
      for (let y = Math.floor(a / 36) * 36; y < b; y += 36) for (let i = 0; i < 3; i++) if (((y / 36) + i) & 1) c.fillRect(-54 + i * 36, y, 36, 36);
      c.fillStyle = '#8a3a2a'; c.globalAlpha = 0.6;
      for (let y = Math.floor(a / 36) * 36; y < b; y += 36) c.fillRect(-54, y, 108, 1.4);
      c.fillRect(-18.7, a, 1.4, b - a); c.fillRect(17.3, a, 1.4, b - a); c.globalAlpha = 1;
      c.fillStyle = OL; c.fillRect(-54, a, 1.6, b - a); c.fillRect(52.4, a, 1.6, b - a);
    },
    hub(c, R) {
      gs(c, circ(0, 0, 104), '#e0b04a', 2.6, 2);
      for (let i = 0; i < 16; i++) { const a0 = i / 16 * TAU, a1 = (i + 1) / 16 * TAU; c.beginPath(); c.moveTo(0, 0); c.arc(0, 0, 92, a0, a1); c.closePath(); c.fillStyle = i % 2 ? '#f0b49a' : '#fff3d6'; c.fill(); }
      gp(c, circ(0, 0, 92), 'none', 2.4);
      gs(c, circ(0, 0, 46), '#e8483c', 2.4, 2); gp(c, circ(0, 0, 39), 'none', 2, '#ffffff', 0.6);
      sticker(c, shotSh('pizza'), 0, 4, 0.95, Math.PI);
    },
    laneProp(c, R) {
      const k = R();
      if (k < 0.35) { shadow(c, D`M-10 12L0 -12L10 12Z`, 3, 3); gs(c, D`M-10 12L0 -12L10 12Z`, '#ffd84a', 2, 1.4); gp(c, 'M0 -4v7', 'none', 2.4); gp(c, circ(0, 7, 1.2), OL, 0); }
      else if (k < 0.65) at(c, R() * 30 - 15, 0, R() * TAU, () => { gs(c, rr(-9, -9, 18, 18, 2), '#ffffff', 1.6, 1); gp(c, 'M-9 -9L9 9', 'none', 1, '#cfd6e6'); })
      else { gp(c, ell(0, 0, 22, 12), '#9ee8ff', 0, null, 0.35); gp(c, ell(-4, -2, 10, 4), '#ffffff', 0, null, 0.4); }
    },
    props: [
      [4, (c, R) => {
        shadow(c, circ(0, 0, 30), 5, 6, 0.18);
        const chairs = 2 + Math.floor(R() * 3), a0 = R() * TAU, cc = pick(R, ['#e8483c', '#3b8bff', '#ffd84a', '#3fae5a']);
        for (let i = 0; i < chairs; i++) { const a = a0 + i * TAU / chairs; at(c, Math.cos(a) * 34, Math.sin(a) * 34, a, () => gs(c, rr(-8, -9, 16, 18, 5), cc, 2, 1.6)); }
        gs(c, circ(0, 0, 25), '#ffffff', 2.6, 2.4); gp(c, circ(0, 0, 20), 'none', 1, '#cfd6e6');
        at(c, 0, 0, R() * TAU, () => {
          gs(c, rr(-15, -11, 30, 22, 3), '#e8483c', 2, 1.4);
          gs(c, circ(-6, -2, 6), '#d98b3a', 1.6, 1); gp(c, ell(-7.5, -4, 2, 1.2), '#fff7e0', 0); gp(c, ell(-4.6, -1, 1.6, 1), '#fff7e0', 0);
          gs(c, rr(3, -7, 9, 7, 1), '#e23b3b', 1.4, 0.8); c.fillStyle = '#ffd84a'; for (let i = 0; i < 4; i++) c.fillRect(4 + i * 2, -9, 1.4, 4);
          gs(c, circ(7, 5, 4.4), '#3bd3ff', 1.6, 1); gp(c, 'M7 5l4 -6', 'none', 1.6, '#ffffff');
        });
      }],
      [2, (c, R) => at(c, 0, 0, R() * TAU, () => {
        gp(c, D`M-24 -4Q-26 -16 -10 -14Q-2 -22 10 -14Q24 -16 22 -2Q30 10 14 12Q4 20 -8 12Q-26 14 -24 -4Z`, '#9a5a2a', 0, null, 0.55);
        gp(c, D`M-16 -4Q-16 -10 -6 -9Q2 -14 8 -8Q16 -8 14 0Q16 6 6 6Q-2 10 -8 6Q-18 6 -16 -4Z`, '#c07a3a', 0, null, 0.5);
        gp(c, ell(-8, -8, 5, 2), '#ffffff', 0, null, 0.45);
        at(c, 26, -4, 0.4, () => { gs(c, D`M-6 -10H6L4 10H-4Z`, '#ffffff', 2, 1.4); gs(c, rr(-7.4, -12, 14.8, 4, 1.5), '#e8483c', 1.6, 1); gp(c, 'M2 -12l3 -8', 'none', 3.4); gp(c, 'M2 -12l3 -8', 'none', 1.6, '#ff6fa8'); });
        for (let i = 0; i < 3; i++) at(c, -4 + i * 8, 4 - i * 3, R() * 2, () => gs(c, rr(-3, -3, 6, 6, 1.2), '#e6fbff', 1.2, 0.8));
      })],
      [1, (c, R) => { for (let i = 0; i < 9; i++) at(c, R() * 36 - 18, R() * 24 - 12, R() * TAU, () => gs(c, rr(-6, -1.4, 12, 2.8, 1), '#ffd84a', 1.2, 0.6)); at(c, 10, -6, 0.5, () => { gs(c, D`M-7 -8H7L5 8H-5Z`, '#e23b3b', 2, 1.2); gp(c, 'M-3 -2h6', 'none', 1.2, '#ffd84a'); }); }],
      [1, (c, R) => { for (const [col, ox] of [['#e8483c', -6], ['#ffd34d', 10]]) { const r = 8 + R() * 4; gp(c, circ(ox, 0, r), col, 2); for (let i = 0; i < 5; i++) { const a = R() * TAU, d = r + 3 + R() * 6; gp(c, circ(ox + Math.cos(a) * d, Math.sin(a) * d, 1.4 + R() * 1.4), col, 1.2); } gp(c, ell(ox - r * 0.35, -r * 0.4, r * 0.3, r * 0.18), '#ffffff', 0, null, 0.5); } }],
      [1, (c, R) => at(c, 0, 0, R() < 0.5 ? 0 : Math.PI / 2, () => { gs(c, rr(-30, -14, 60, 28, 6), '#2b2738', 2.4, 2); const n1 = pick(R, ['#ff3df2', '#3bd3ff', '#5dff8a']); glow(c, rr(-25, -9, 50, 18, 5), n1, 7, 0.35); gp(c, rr(-25, -9, 50, 18, 5), 'none', 2, n1); glow(c, D`M-14 -4H-4L-6 5H-12ZM2 -4h12M2 1h9M2 5h11`, '#ffd84a', 5, 0.3); gp(c, D`M-14 -4H-4L-6 5H-12ZM2 -4h12M2 1h9M2 5h11`, 'none', 1.6, '#fff36b'); })],
      [1, (c, R) => { shadow(c, circ(0, 0, 13), 3, 4); gs(c, circ(0, 0, 13), '#8d99a8', 2.4, 1.6); gp(c, circ(0, 0, 9), '#4a5060', 1.6); gp(c, rr(-9, -2, 18, 4, 2), '#b8c4d0', 1.4); }],
      [1, (c, R) => { shadow(c, rr(-15, -15, 30, 30, 3), 3, 4); gs(c, rr(-15, -15, 30, 30, 3), '#c86a3a', 2.4, 1.6); gp(c, rr(-11, -11, 22, 22, 2), '#6b4428', 0); for (let i = 0; i < 7; i++) at(c, 0, 0, i * 0.9 + R(), () => gs(c, ell(10, 0, 11, 4.4), '#3f9e3a', 1.6, 1.2)); gs(c, circ(0, 0, 4), '#5cbf4a', 1.4, 1); }],
      [1, (c, R) => at(c, 0, 0, R() * TAU, () => { shadow(c, rr(-20, -20, 40, 40, 2), 3, 4); gs(c, rr(-20, -20, 40, 40, 2), '#d9b07a', 2.4, 1.6); gp(c, rr(-20, -32, 40, 12, 2), '#e8c48e', 2); gs(c, circ(0, 0, 16), '#ffcf5a', 2, 1.4); gp(c, circ(0, 0, 16), 'none', 3.4, '#d98b3a'); c.fillStyle = '#d9b07a'; c.beginPath(); c.moveTo(0, 0); c.arc(0, 0, 17.6, -0.4, 0.6); c.closePath(); c.fill(); c.strokeStyle = OL; c.lineWidth = 1.4; c.stroke(); for (const [x, y] of [[-7, -5], [5, -9], [-4, 8], [-10, 3]]) gp(c, circ(x, y, 2.6), '#e23b3b', 1); })]
    ]
  });
  // ---------------------------------------------------------------- haunted mall
  STAGES.haunted_mall = (p) => ({
    salt: 37, LW: 56, HUB: 96, density: 0.78,
    base(c, x0, y0) {
      c.fillStyle = p.ground; c.fillRect(x0, y0, CS, CS);
      c.fillStyle = p.ground2; for (let y = y0; y < y0 + CS; y += 48) for (let x = x0 - (x0 % 48 + 48) % 48; x < x0 + CS; x += 48) if (((Math.floor(x / 48) + Math.floor(y / 48)) & 1)) c.fillRect(x, y, 48, 48);
      c.fillStyle = p.edge; const ox = x0 - ((x0 % 48) + 48) % 48, oy = y0 - ((y0 % 48) + 48) % 48;
      for (let x = ox; x < x0 + CS; x += 48) c.fillRect(x - 0.8, y0, 1.6, CS);
      for (let y = oy; y < y0 + CS; y += 48) c.fillRect(x0, y - 0.8, CS, 1.6);
    },
    scatter(c, R, tx, ty) {
      const x = tx * T, y = ty * T;
      if (R() < 0.6) { const sx = x + R() * T, sy = y + R() * T; gp(c, D`M${sx} ${sy}l${6 + R() * 8} ${3 + R() * 5}l${-2 + R() * 6} ${6 + R() * 7}M${sx + 8} ${sy + 4}l${6 + R() * 5} ${-3}`, 'none', 1.4, '#221d36'); }
      if (R() < 0.5) gp(c, ell(x + R() * T, y + R() * T, 20 + R() * 20, 10 + R() * 8), '#c8b8ff', 0, null, 0.05);
      if (R() < 0.3) { for (let i = 0; i < 3; i++) gp(c, circ(x + R() * T, y + R() * T, 1.6), '#b78cff', 0, null, 0.5); }
    },
    lane(c, a, b) {
      c.fillStyle = '#2a2440'; c.fillRect(-56, a, 112, b - a);
      c.fillStyle = '#6a2a3a'; c.fillRect(-48, a, 96, b - a);
      c.fillStyle = '#c8a050'; c.fillRect(-44, a, 3, b - a); c.fillRect(41, a, 3, b - a);
      c.fillStyle = '#5a2232';
      for (let y = Math.floor(a / 48) * 48; y < b; y += 48) { c.beginPath(); c.moveTo(0, y + 6); c.lineTo(16, y + 24); c.lineTo(0, y + 42); c.lineTo(-16, y + 24); c.closePath(); c.fill(); }
      c.fillStyle = '#c8a050'; c.globalAlpha = 0.5; for (let y = Math.floor(a / 48) * 48; y < b; y += 48) { c.fillRect(-1.5, y + 22.5, 3, 3); } c.globalAlpha = 1;
    },
    hub(c, R) {
      gs(c, circ(0, 0, 96), '#8a84a4', 2.6, 3); gp(c, circ(0, 0, 80), '#5a5478', 2.4);
      glow(c, circ(0, 0, 60), '#5dff6a', 20, 0.18);
      gp(c, D`M-62 0Q-60 -58 0 -62Q58 -60 62 0Q60 56 0 62Q-56 60 -62 0Z`, '#3fbf4a', 2.4);
      gp(c, circ(-6, -6, 40), '#5dff6a', 0, null, 0.55);
      for (let i = 0; i < 12; i++) { const a = R() * TAU, d = R() * 50; gp(c, circ(Math.cos(a) * d, Math.sin(a) * d, 1.6 + R() * 3), '#b8ffbe', 1, '#2a8a34', 0.9); }
      for (let i = 0; i < 5; i++) { const a = R() * TAU, d = 20 + R() * 30; gs(c, circ(Math.cos(a) * d, Math.sin(a) * d, 3.4), '#ffd34d', 1.4, 1); }
      gs(c, circ(0, 0, 14), '#8a84a4', 2.2, 1.6); gs(c, circ(0, -3, 7), '#f3ecd8', 1.8, 1); gp(c, circ(-2.4, -3, 1.6) + circ(2.4, -3, 1.6), OL, 0);
    },
    laneProp(c, R) {
      const k = R();
      if (k < 0.4) { gp(c, D`M-14 -8Q-4 -16 8 -10Q18 -2 10 8Q0 16 -10 8Q-20 0 -14 -8Z`, '#1d1830', 1.4, '#c8a050'); }
      else if (k < 0.7) at(c, R() * 20 - 10, 0, R() * TAU, () => { shadow(c, rr(-18, -10, 36, 20, 2), 2, 3); gs(c, rr(-18, -10, 36, 20, 2), '#e8483c', 2, 1.4); gp(c, D`M-12 -4h24M-12 1h18M-12 6h20`, 'none', 2, '#ffffff', 0.8); })
      else at(c, 0, 0, R() * TAU, () => { gs(c, D`M-10 -6H10L12 12H-12Z`, '#d8d2ee', 2, 1.4); gp(c, 'M-6 -6Q0 -16 6 -6', 'none', 1.8); });
    },
    props: [
      [2, (c, R) => at(c, 0, 0, R() * TAU, () => {
        const col = '#d8d2ee';
        shadow(c, rr(-10, -24, 20, 48, 8), 3, 4);
        gs(c, capsule(-7, -12, -20, 6 + R() * 6, 3.6), col, 2, 1);
        gs(c, capsule(7, -12, 18 + R() * 4, -2 + R() * 10, 3.6), col, 2, 1);
        gs(c, capsule(-4, 12, -8, 30, 4), col, 2, 1); gs(c, capsule(4, 12, 12, 29, 4), col, 2, 1);
        gs(c, rr(-10, -18, 20, 32, 7), col, 2.2, 1.6);
        gs(c, circ(0, -24, 7.5), col, 2.2, 1.6);
        gp(c, D`M-3 -25l2 2M-1 -25l-2 2M3 -25l2 2M5 -25l-2 2`, 'none', 1.2);
        gs(c, capsule(22, 22, 32, 28, 3.4), col, 1.8, 1);
      })],
      [2, (c, R) => at(c, 0, 0, R() < 0.5 ? 0 : Math.PI, () => {
        shadow(c, rr(-34, -20, 68, 40, 3), 4, 5);
        gs(c, rr(-34, -20, 68, 40, 3), '#4a4068', 2.4, 2);
        c.save(); c.beginPath(); c.rect(-34, -20, 68, 18); c.clip();
        for (let i = 0; i < 8; i++) { c.fillStyle = i % 2 ? '#2a2440' : '#7a5aa8'; c.fillRect(-34 + i * 8.5, -20, 8.5, 18); }
        c.restore(); gp(c, rr(-34, -20, 68, 18, 3), 'none', 2.2);
        gp(c, D`M-34 -2${' '}q4.25 6 8.5 0t8.5 0t8.5 0t8.5 0t8.5 0t8.5 0t8.5 0t8.5 0`, '#7a5aa8', 2);
        gs(c, rr(-26, 8, 52, 9, 2), '#2a2440', 2, 1); const nc = pick(R, ['#5dff6a', '#b78cff', '#ff70a6']);
        glow(c, D`M-20 12.5h${20 + R() * 16}`, nc, 6, 0.45); gp(c, D`M-20 12.5h${20 + R() * 16}`, 'none', 2, nc);
        let d = ''; for (let k = 0; k < 4; k++) { const a = k / 3 * Math.PI / 2; d += D`M34 20L${34 - Math.cos(a) * 18} ${20 - Math.sin(a) * 18}`; } d += D`M28 20Q28 14 34 14M23 20Q23 9 34 9`;
        gp(c, d, 'none', 1, '#e8e4ff', 0.6);
      })],
      [2, (c, R) => { glow(c, circ(0, 0, 14), '#ffb02e', 12, 0.18); shadow(c, ell(0, 9, 13, 4), 0, 0, 0.3); gs(c, ell(0, 0, 13, 10), '#ff8a2b', 2.2, 1.6); gp(c, D`M-5 -9Q-7 0 -5 9M5 -9Q7 0 5 9`, 'none', 1.3, '#c0561a'); gs(c, rr(-1.6, -14, 3.2, 6, 1), '#3f7a2a', 1.6, 0.8); gp(c, poly([[-7, -2], [-3, -5], [-2, 0]]) + poly([[7, -2], [3, -5], [2, 0]]) + D`M-6 4Q0 8 6 4L3 5.4L0 4L-3 5.4Z`, '#fff36b', 0); }],
      [1, (c, R) => { for (let i = 0; i < 3; i++) { const x = (i - 1) * 10 + R() * 4, y = (i % 2) * 6, h = 8 + R() * 8; glow(c, circ(x, y - h, 6), '#ffd36b', 10, 0.2); gs(c, rr(x - 3, y - h, 6, h + 4, 1.5), '#f3ecd8', 1.6, 1); gp(c, ell(x, y - h - 3, 2, 3.4), '#ffb02e', 1); } gp(c, ell(0, 8, 18, 4), '#f3ecd8', 0, null, 0.5); }],
      [1, (c, R) => { let d = ''; for (let k = 0; k < 8; k++) { const a = k / 8 * TAU; d += D`M0 0L${Math.cos(a) * 30} ${Math.sin(a) * 30}`; } for (const r of [8, 16, 24]) { for (let k = 0; k <= 8; k++) { const a = k / 8 * TAU, a0 = (k - 0.5) / 8 * TAU; d += k === 0 ? D`M${Math.cos(a) * r} ${Math.sin(a) * r}` : D`Q${Math.cos(a0) * r * 0.82} ${Math.sin(a0) * r * 0.82} ${Math.cos(a) * r} ${Math.sin(a) * r}`; } } gp(c, d, 'none', 1.2, '#e8e4ff', 0.45); gs(c, circ(6, -4, 3.4), '#2b2b38', 1.2, 0.8); }],
      [2, (c, R) => { glow(c, circ(0, 0, 22), '#5dff6a', 14, 0.15); gp(c, D`M-26 -2Q-24 -16 -8 -14Q4 -24 16 -12Q30 -10 26 4Q28 16 12 14Q2 22 -10 14Q-28 14 -26 -2Z`, '#3fbf4a', 2.2); gp(c, ell(-2, -2, 14, 7), '#5dff6a', 0, null, 0.7); for (let i = 0; i < 5; i++) gp(c, circ(R() * 36 - 18, R() * 18 - 9, 1.4 + R() * 2.4), '#b8ffbe', 1, '#2a8a34'); }],
      [1, (c, R) => at(c, 0, 0, R() * TAU, () => { shadow(c, rr(-16, -22, 32, 40, 3), 3, 4); gs(c, rr(-16, -22, 32, 40, 3), '#8d99a8', 2.4, 1.6); c.strokeStyle = '#5a6478'; c.lineWidth = 1.4; c.beginPath(); for (let i = 1; i < 4; i++) { c.moveTo(-16 + i * 8, -22); c.lineTo(-16 + i * 8, 18); } for (let j = 1; j < 5; j++) { c.moveTo(-16, -22 + j * 8); c.lineTo(16, -22 + j * 8); } c.stroke(); gp(c, rr(-16, -22, 32, 40, 3), 'none', 2.4); gs(c, rr(-18, 20, 36, 5, 2), '#e8483c', 2, 1); for (const [x, y] of [[-14, -24], [14, -24], [-14, 18], [14, 18]]) gp(c, circ(x, y, 2.6), '#2b2b38', 1.2); })],
      [1, (c, R) => { shadow(c, ell(3, 16, 14, 4), 0, 0, 0.3); gs(c, D`M-11 16V0Q-11 -13 0 -13Q11 -13 11 0V16Z`, '#9a94b4', 2.4, 2); gp(c, D`M-5 -2H5M0 -7V8`, 'none', 2, '#6a6488'); gp(c, D`M-14 16h28`, 'none', 2.4); for (let i = 0; i < 3; i++) gp(c, D`M${-10 + i * 8} 16l-2 -5l4 2Z`, '#3f7a2a', 1); }],
      [1, (c, R) => { const a = R() * TAU; for (let i = 0; i < 6; i++) { const d = (i - 2.5) * 14, x = Math.cos(a) * d + Math.cos(a + 1.57) * (i % 2 ? 5 : -5), y = Math.sin(a) * d + Math.sin(a + 1.57) * (i % 2 ? 5 : -5); at(c, x, y, a + 1.57, () => { gp(c, ell(0, 0, 3.2, 5), '#e8e4ff', 0, null, 0.35); gp(c, circ(0, -7, 2), '#e8e4ff', 0, null, 0.35); }); } }]
    ]
  });
  // ---------------------------------------------------------------- space dump
  function hazard(c, x, a, b, w) {
    c.fillStyle = '#ffd84a'; c.fillRect(x, a, w, b - a);
    c.save(); c.beginPath(); c.rect(x, a, w, b - a); c.clip(); c.fillStyle = '#2b2b38';
    for (let y = Math.floor(a / 20) * 20 - 20; y < b + 20; y += 20) { c.beginPath(); c.moveTo(x, y); c.lineTo(x + w, y - w); c.lineTo(x + w, y - w + 10); c.lineTo(x, y + 10); c.closePath(); c.fill(); }
    c.restore();
  }
  function stars(c, R, r, n) { for (let i = 0; i < n; i++) { const a = R() * TAU, d = Math.sqrt(R()) * r; c.globalAlpha = 0.4 + R() * 0.6; c.fillStyle = R() < 0.2 ? '#9ee8ff' : '#ffffff'; const s = R() < 0.1 ? 2.4 : 1.4; c.fillRect(Math.cos(a) * d, Math.sin(a) * d, s, s); } c.globalAlpha = 1; }
  STAGES.space_dump = (p) => ({
    salt: 41, LW: 52, HUB: 100, density: 0.78,
    base(c, x0, y0) {
      c.fillStyle = p.ground; c.fillRect(x0, y0, CS, CS);
      c.fillStyle = p.ground2; for (let y = y0; y < y0 + CS; y += 64) for (let x = x0; x < x0 + CS; x += 64) if (((x + y) / 64) & 1) c.fillRect(x, y, 64, 64);
      c.fillStyle = '#3a4158'; for (let x = x0; x < x0 + CS; x += 64) c.fillRect(x - 1, y0, 2, CS); for (let y = y0; y < y0 + CS; y += 64) c.fillRect(x0, y - 1, CS, 2);
      c.fillStyle = '#7a86a4'; c.globalAlpha = 0.35; for (let x = x0; x < x0 + CS; x += 64) c.fillRect(x + 1, y0, 1, CS); for (let y = y0; y < y0 + CS; y += 64) c.fillRect(x0, y + 1, CS, 1); c.globalAlpha = 1;
      for (let y = y0; y < y0 + CS; y += 64) for (let x = x0; x < x0 + CS; x += 64) for (const [dx, dy] of [[6, 6], [58, 6], [6, 58], [58, 58]]) { c.fillStyle = '#3e4660'; c.beginPath(); c.arc(x + dx, y + dy, 2, 0, TAU); c.fill(); c.fillStyle = '#8a96b4'; c.fillRect(x + dx - 1.2, y + dy - 1.2, 1, 1); }
    },
    scatter(c, R, tx, ty) {
      const x = tx * T, y = ty * T;
      if (R() < 0.5) gp(c, ell(x + R() * T, y + R() * T, 12 + R() * 16, 6 + R() * 8), '#20242f', 0, null, 0.18);
      if (R() < 0.5) { const sx = x + R() * T, sy = y + R() * T; gp(c, D`M${sx} ${sy}l${10 + R() * 14} ${R() * 6 - 3}M${sx + 3} ${sy + 3}l${8 + R() * 10} ${R() * 6 - 3}`, 'none', 1, '#8a96b4', 0.4); }
      for (let i = 0; i < 2; i++) if (R() < 0.5) at(c, x + R() * T, y + R() * T, R() * TAU, () => { gs(c, rr(-1.6, -4, 3.2, 8, 0.8), '#b8c4d0', 1, 0.6); gp(c, rr(-2.8, -5, 5.6, 2.4, 0.6), '#8d99a8', 1); });
    },
    lane(c, a, b) {
      c.fillStyle = '#2b3040'; c.fillRect(-52, a, 104, b - a);
      hazard(c, -52, a, b, 12); hazard(c, 40, a, b, 12);
      c.fillStyle = OL; c.fillRect(-40, a, 2, b - a); c.fillRect(38, a, 2, b - a); c.fillRect(-53, a, 1.6, b - a); c.fillRect(51.4, a, 1.6, b - a);
      for (let y = Math.floor(a / 16) * 16; y < b; y += 16) { c.fillStyle = '#3a4158'; c.fillRect(-38, y, 76, 8); c.fillStyle = '#4a5270'; c.fillRect(-38, y, 76, 2); }
      c.fillStyle = '#ffb02e'; c.globalAlpha = 0.7; for (let y = Math.floor(a / 128) * 128; y < b; y += 128) { if (rdist(y + 64) < 140) continue; c.beginPath(); c.moveTo(-12, y + 70); c.lineTo(0, y + 58); c.lineTo(12, y + 70); c.lineTo(12, y + 76); c.lineTo(0, y + 64); c.lineTo(-12, y + 76); c.closePath(); c.fill(); } c.globalAlpha = 1;
    },
    hub(c, R) {
      gs(c, circ(0, 0, 100), '#8d99a8', 2.6, 3); gp(c, circ(0, 0, 86), '#0d1020', 2.4);
      c.save(); c.clip(new Path2D(circ(0, 0, 86)));
      stars(c, R, 86, 90);
      glow(c, circ(28, -18, 18), '#9ee8ff', 14, 0.12);
      gs(c, circ(28, -18, 16), '#ff8a5a', 1.8, 3); gp(c, ell(28, -18, 28, 6), 'none', 2.4, '#ffd0a0', 0.9);
      gp(c, ell(-40, 30, 20, 8), '#3ff0ff', 0, null, 0.08);
      c.restore();
      c.save(); c.clip(new Path2D(circ(0, 0, 86))); c.globalAlpha = 0.12; gp(c, D`M-70 -20L-20 -70L-10 -62L-62 -10Z`, '#ffffff', 0); c.globalAlpha = 0.08; gp(c, D`M-56 4L4 -56L8 -50L-50 8Z`, '#ffffff', 0); c.restore();
      for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; gs(c, circ(Math.cos(a) * 93, Math.sin(a) * 93, 3), '#b8c4d0', 1.4, 0.8); }
    },
    laneProp(c, R) {
      const k = R();
      if (k < 0.5) at(c, R() * 16 - 8, 0, R() * 0.6 - 0.3, () => { shadow(c, rr(-16, -16, 32, 32, 2), 3, 4); gs(c, rr(-16, -16, 32, 32, 2), '#c98a4a', 2.4, 1.6); gp(c, D`M-16 -16L16 16M16 -16L-16 16`, 'none', 2, '#8a5a2b'); gp(c, rr(-16, -16, 32, 32, 2), 'none', 2.4); })
      else scrap(c, R, 0.7);
    },
    props: [
      [3, (c, R) => scrap(c, R, 1)],
      [2, (c, R) => { const n = 1 + Math.floor(R() * 2); for (let i = 0; i < n; i++) { const x = i * 14 - 6, y = i * -10; shadow(c, circ(x, y, 18), 3, 4); gp(c, circ(x, y, 18) + circ(x, y, 8), '#2b2b38', 2.4); gp(c, circ(x, y, 13), 'none', 1, '#4a4e60'); c.save(); c.strokeStyle = '#4a4e60'; c.lineWidth = 2; for (let k = 0; k < 14; k++) { const a = k / 14 * TAU; c.beginPath(); c.moveTo(x + Math.cos(a) * 14.5, y + Math.sin(a) * 14.5); c.lineTo(x + Math.cos(a) * 17, y + Math.sin(a) * 17); c.stroke(); } c.restore(); gp(c, circ(x, y, 8), 'none', 2.2); } }],
      [2, (c, R) => at(c, 0, 0, R() * TAU, () => { shadow(c, circ(0, 0, 28), 4, 5); gs(c, circ(0, 0, 28), '#d8dee8', 2.6, 3); gp(c, circ(0, 0, 20) + circ(0, 0, 11), 'none', 1.2, '#a8b0c0'); c.strokeStyle = OL; c.lineWidth = 2.2; c.beginPath(); for (let k = 0; k < 3; k++) { const a = k / 3 * TAU; c.moveTo(Math.cos(a) * 24, Math.sin(a) * 24); c.lineTo(4, -4); } c.stroke(); c.strokeStyle = '#8d99a8'; c.lineWidth = 1; c.stroke(); gs(c, circ(4, -4, 5), '#8d99a8', 2, 1); gp(c, circ(4, -4, 2), '#ff5a5a', 1); glow(c, circ(4, -4, 4), '#ff5a5a', 6, 0.35); })],
      [2, (c, R) => at(c, 0, 0, R() * TAU, () => { const s = 14 + R() * 4; shadow(c, rr(-s, -s, 2 * s, 2 * s, 2), 3, 4); gs(c, rr(-s, -s, 2 * s, 2 * s, 2), pick(R, ['#c98a4a', '#6b7688', '#3b6fb0']), 2.4, 1.6); gp(c, rr(-s + 4, -s + 4, 2 * s - 8, 2 * s - 8, 1), 'none', 1.4, '#00000055'); gp(c, D`M${-s + 4} ${-s + 4}L${s - 4} ${s - 4}`, 'none', 2, '#00000044'); })],
      [1, (c, R) => { glow(c, circ(14, 10, 12), '#9cff3d', 12, 0.15); gp(c, D`M4 8Q8 0 18 4Q30 8 24 16Q14 22 6 16Z`, '#9cff3d', 1.6, null, 0.85); shadow(c, circ(0, 0, 14), 3, 4); gs(c, circ(0, 0, 14), '#4fae43', 2.4, 2); gp(c, circ(0, 0, 10), 'none', 1.6, '#2f7a2a'); gp(c, circ(-4, -3, 3.4), '#9cff3d', 1.4); gp(c, star(3, 3, 4, 1.6, 3), '#ffd84a', 1); }],
      [1, (c, R) => { gp(c, D`M-24 -2Q-22 -16 -6 -14Q6 -22 18 -12Q30 -6 24 6Q20 18 4 14Q-12 20 -20 10Q-28 6 -24 -2Z`, '#14161e', 0, null, 0.75); c.save(); c.globalAlpha = 0.35; for (const [col, r] of [['#ff3df2', 12], ['#3df2ff', 8], ['#ffe14d', 4]]) { c.strokeStyle = col; c.lineWidth = 2; c.beginPath(); c.ellipse(-2, -2, r * 1.3, r * 0.7, 0.3, 0, TAU); c.stroke(); } c.restore(); }],
      [1, (c, R) => at(c, 0, 0, R() * TAU, () => { shadow(c, rr(-16, -14, 32, 28, 8), 3, 4); gs(c, capsule(-8, -14, -14, -26, 1.6), '#8d99a8', 1.4, 0.6); gs(c, circ(-14, -27, 3), '#ff5a5a', 1.4, 0.8); gs(c, rr(-16, -14, 32, 28, 8), '#9aa6b6', 2.4, 2); gs(c, rr(-11, -6, 22, 9, 4), '#3ff0ff', 2, 1); gp(c, D`M-6 -2h4M2 -2h4`, 'none', 1.6, '#ffffff'); gp(c, D`M6 8l6 4l-2 3`, 'none', 1.6, '#3a4158'); gp(c, D`M14 -10l5 -3l-2 4l5 -1`, 'none', 1.6, '#ffe14d'); })],
      [1, (c, R) => at(c, 0, 0, R() * TAU, () => { shadow(c, rr(-26, -16, 52, 32, 2), 3, 4); gs(c, rr(-26, -16, 52, 32, 2), '#2f5ab0', 2.4, 1.6); c.strokeStyle = '#8ab8ff'; c.lineWidth = 1; c.beginPath(); for (let i = 1; i < 6; i++) { c.moveTo(-26 + i * 52 / 6, -16); c.lineTo(-26 + i * 52 / 6, 16); } for (let j = 1; j < 4; j++) { c.moveTo(-26, -16 + j * 8); c.lineTo(26, -16 + j * 8); } c.stroke(); gp(c, D`M-4 -16L2 -4L-6 4L0 16`, 'none', 1.6, '#ffffff'); gp(c, rr(-26, -16, 52, 32, 2), 'none', 2.4); })],
      [1, (c, R) => { const n = 9, r = 15; let d = ''; for (let i = 0; i < n * 2; i++) { const a = i / (n * 2) * TAU, q = i % 2 ? r : r + 5; d += (i ? 'L' : 'M') + P(Math.cos(a) * q) + ' ' + P(Math.sin(a) * q); } d += 'Z' + circ(0, 0, 5.5); shadow(c, d, 3, 4); const pth = new Path2D(d); c.fillStyle = '#8a6a5a'; c.fill(pth, 'evenodd'); c.lineWidth = 2.2; c.strokeStyle = OL; c.stroke(pth); gp(c, circ(0, 0, 10), 'none', 1.2, '#5e4438'); }]
    ]
  });
  function scrap(c, R, s) {
    shadow(c, ell(2, 4, 30 * s, 22 * s), 2, 3, 0.25);
    const cols = ['#8d99a8', '#6b7688', '#b06a3a', '#a8b0c0', '#5a6478', '#c98a4a'];
    for (let i = 0; i < 8; i++) {
      const x = (R() - 0.5) * 40 * s, y = (R() - 0.5) * 28 * s, a = R() * TAU, k = R();
      at(c, x, y, a, () => {
        if (k < 0.35) gs(c, rr(-9 * s, -4 * s, 18 * s, 8 * s, 1.5), pick(R, cols), 2, 1.2);
        else if (k < 0.6) gs(c, poly([[-8 * s, 6 * s], [0, -8 * s], [9 * s, 5 * s]]), pick(R, cols), 2, 1.2);
        else if (k < 0.8) { gs(c, capsule(-10 * s, 0, 10 * s, 0, 3 * s), pick(R, cols), 2, 1); }
        else { gs(c, circ(0, 0, 6 * s), pick(R, cols), 2, 1); gp(c, circ(0, 0, 2.4 * s), '#2b2b38', 1); }
      });
    }
    if (R() < 0.5) gp(c, D`M${8 * s} ${-12 * s}l4 -5l-1 4l5 -2`, 'none', 1.6, '#ffe14d');
  }
  // ---------------------------------------------------------------- volcano spa
  STAGES.volcano_spa = (p) => ({
    salt: 53, LW: 44, HUB: 92, density: 0.78,
    base(c, x0, y0) {
      c.fillStyle = p.ground2; c.fillRect(x0, y0, CS, CS);
      const tones = [p.ground, lt(p.ground, 0.12), mix(p.ground, p.ground2, 0.45)];
      for (let row = Math.floor(y0 / 40); row * 40 < y0 + CS; row++) {
        const off = (row & 1) * 24;
        for (let col = Math.floor((x0 - off) / 48) - 1; col * 48 + off < x0 + CS; col++) {
          const x = col * 48 + off, y = row * 40, h = h2(col, row, 53);
          c.fillStyle = tones[h % 3];
          c.beginPath(); if (c.roundRect) c.roundRect(x + 2, y + 2, 44, 36, 9); else c.rect(x + 2, y + 2, 44, 36); c.fill();
          if ((h >>> 4) % 5 === 0) { c.fillStyle = '#ffffff'; c.globalAlpha = 0.25; c.fillRect(x + 8, y + 7, 12, 3); c.globalAlpha = 1; }
        }
      }
    },
    scatter(c, R, tx, ty) {
      const x = tx * T, y = ty * T;
      for (let i = 0; i < 4; i++) gp(c, circ(x + R() * T, y + R() * T, 1 + R() * 1.6), '#a8795a', 0, null, 0.5);
      if (R() < 0.3) gp(c, ell(x + R() * T, y + R() * T, 14 + R() * 10, 6 + R() * 4), '#ff6a2b', 0, null, 0.06);
    },
    lane(c, a, b) {
      c.fillStyle = '#7a5038'; c.fillRect(-44, a, 88, b - a);
      c.fillStyle = '#b8845a'; c.fillRect(-40, a, 80, b - a);
      c.fillStyle = '#8a5a3a'; for (let y = Math.floor(a / 14) * 14; y < b; y += 14) c.fillRect(-40, y, 80, 2);
      c.fillStyle = '#d8a070'; c.globalAlpha = 0.5; for (let y = Math.floor(a / 14) * 14; y < b; y += 14) c.fillRect(-40, y + 2, 80, 1.4); c.globalAlpha = 1;
      c.fillStyle = '#5a3a2a'; for (let y = Math.floor(a / 14) * 14; y < b; y += 14) { c.fillRect(-35, y + 6, 2, 2); c.fillRect(33, y + 6, 2, 2); }
      c.fillStyle = OL; c.fillRect(-45, a, 2, b - a); c.fillRect(43, a, 2, b - a);
    },
    hub(c, R) {
      gs(c, circ(0, 0, 92), '#b8845a', 2.6, 3);
      c.save(); c.strokeStyle = '#8a5a3a'; c.lineWidth = 1.6; for (let r = 60; r < 92; r += 10) { c.beginPath(); c.arc(0, 0, r, 0, TAU); c.stroke(); } for (let i = 0; i < 24; i++) { const a = i / 24 * TAU; c.beginPath(); c.moveTo(Math.cos(a) * 58, Math.sin(a) * 58); c.lineTo(Math.cos(a) * 90, Math.sin(a) * 90); c.stroke(); } c.restore();
      hotTub(c, R, 50, true);
    },
    laneProp(c, R) {
      const k = R();
      if (k < 0.5) at(c, R() * 10 - 5, 0, R() * 0.4 - 0.2, () => towel(c, R));
      else if (k < 0.8) { for (const [x, y, a] of [[-6, 0, -0.2], [7, 4, 0.3]]) at(c, x, y, a, () => { gs(c, D`M-4 -10Q0 -13 4 -10Q6 0 4 10Q0 13 -4 10Q-6 0 -4 -10Z`, pick(R, ['#ff70a6', '#3bd3ff', '#5dff8a']), 1.8, 1); gp(c, 'M-3 -6L0 -2L3 -6', 'none', 1.4); }); }
      else cucumber(c, R);
    },
    props: [
      [2, (c, R) => hotTub(c, R, 30 + R() * 6, R() < 0.5)],
      [3, (c, R) => {
        shadow(c, circ(10, 12, 30), 0, 0, 0.16);
        const n = 7, a0 = R() * TAU;
        for (let i = 0; i < n; i++) at(c, 0, 0, a0 + i * TAU / n + R() * 0.3, () => { gs(c, D`M2 0Q18 -12 36 -2Q20 0 36 4Q18 10 2 0Z`, i % 2 ? '#3fae5a' : '#4fbf63', 2, 1.6); gp(c, 'M4 0Q20 -2 34 1', 'none', 1.2, '#2a7a3a'); });
        for (const [x, y] of [[-3, -3], [3, -2], [0, 3]]) gs(c, circ(x, y, 4.2), '#8a5a2b', 1.6, 1);
      }],
      [2, (c, R) => at(c, 0, 0, R() * TAU, () => { const d = D`M-30 0L-18 -6L-8 2L4 -8L14 0L28 -4`; glow(c, d, '#ff6a2b', 12, 0.25); gp(c, d, 'none', 6); gp(c, d, 'none', 3, '#ff8a2b'); gp(c, d, 'none', 1.2, '#fff36b'); for (let i = 0; i < 4; i++) gp(c, circ(R() * 50 - 25, R() * 16 - 8, 1.4), '#ffb02e', 0, null, 0.8); })],
      [1, (c, R) => at(c, 0, 0, R() * TAU, () => { shadow(c, rr(-12, -30, 24, 60, 6), 3, 4); gs(c, rr(-12, -30, 24, 60, 6), '#ffffff', 2.4, 1.6); c.save(); c.clip(new Path2D(rr(-12, -30, 24, 60, 6))); c.fillStyle = p.divider; for (let y = -30; y < 30; y += 10) c.fillRect(-12, y, 24, 5); c.restore(); gp(c, rr(-12, -30, 24, 60, 6), 'none', 2.4); gs(c, rr(-9, -27, 18, 10, 4), '#ffffff', 1.8, 1); gs(c, circ(24, 18, 7), '#ffffff', 2, 1); gs(c, circ(24, 18, 4), '#ff70a6', 1.2, 0.8); gp(c, 'M24 18l6 -8', 'none', 1.4); gs(c, D`M26 9l8 1l-4 4Z`, '#ffd84a', 1, 0.6); })],
      [1, (c, R) => at(c, 0, 0, R() * TAU, () => towel(c, R))],
      [1, (c, R) => cucumber(c, R)],
      [1, (c, R) => { glow(c, circ(0, 0, 14), '#ff6a2b', 10, 0.18); for (let i = 0; i < 4; i++) { const x = R() * 24 - 12, y = R() * 16 - 8, r = 6 + R() * 6; gs(c, poly([[x - r, y + r * 0.5], [x - r * 0.4, y - r * 0.8], [x + r * 0.6, y - r * 0.6], [x + r, y + r * 0.4], [x, y + r * 0.8]]), '#5a4440', 2, 1.4); gp(c, D`M${x - r * 0.3} ${y - r * 0.2}l${r * 0.3} ${r * 0.4}l${r * 0.3} -${r * 0.2}`, 'none', 1.4, '#ff8a2b'); } }],
      [1, (c, R) => { gp(c, ell(0, 0, 12, 8), '#5a3a2a', 2); gp(c, ell(0, 1, 8, 4.4), '#2a1a12', 0); for (let i = 0; i < 4; i++) gp(c, circ(R() * 14 - 7, -8 - i * 7, 5 + i * 1.6), '#ffffff', 0, null, 0.45 - i * 0.08); }],
      [1, (c, R) => at(c, 0, 0, R() * TAU, () => { shadow(c, ell(0, 4, 10, 6), 1, 2); gs(c, ell(0, 3, 10, 7), '#ffd84a', 2, 1.4); gs(c, circ(5, -4, 5), '#ffd84a', 2, 1.2); gp(c, 'M9 -4l5 1l-5 2Z', '#ff8a2b', 1.2); gp(c, circ(6, -5.4, 1), OL, 0); })]
    ]
  });
  function hotTub(c, R, r, duck) {
    shadow(c, circ(0, 0, r + 6), 4, 5);
    gs(c, circ(0, 0, r + 6), '#a89a8a', 2.6, 2.4);
    for (let i = 0; i < 10; i++) { const a = i / 10 * TAU; gp(c, D`M${Math.cos(a) * (r + 1)} ${Math.sin(a) * (r + 1)}L${Math.cos(a) * (r + 6)} ${Math.sin(a) * (r + 6)}`, 'none', 1.2, '#7a6e62'); }
    gp(c, circ(0, 0, r), '#3fd2cc', 2.2);
    gp(c, circ(-r * 0.15, -r * 0.15, r * 0.68), '#8ff2ea', 0, null, 0.55);
    for (let i = 0; i < 7; i++) { const a = R() * TAU, d = R() * r * 0.75; gp(c, circ(Math.cos(a) * d, Math.sin(a) * d, 1.6 + R() * 2.2), '#e6fffd', 1, '#2aa8a2', 0.85); }
    if (duck) at(c, r * 0.3, r * 0.25, R() * TAU, () => { gs(c, ell(0, 2, 6.4, 4.6), '#ffd84a', 1.6, 1); gs(c, circ(3.4, -2, 3.4), '#ffd84a', 1.6, 1); gp(c, 'M6.6 -2l3.4 0.8l-3.4 1.6Z', '#ff8a2b', 1); });
    for (let i = 0; i < 3; i++) gp(c, D`M${-r * 0.5 + i * r * 0.5} ${-r * 0.2}q-4 -6 0 -12t0 -12`, 'none', 2.2, '#ffffff', 0.35);
  }
  function towel(c, R) { const col = pick(R, ['#5ab8ff', '#ff70a6', '#ffd84a', '#5dff8a']); shadow(c, rr(-16, -26, 32, 52, 3), 3, 4); gs(c, rr(-16, -26, 32, 52, 3), col, 2.4, 1.6); c.fillStyle = '#ffffff'; c.fillRect(-14.8, -18, 29.6, 4); c.fillRect(-14.8, 14, 29.6, 4); c.fillStyle = dk(col, 0.2); c.fillRect(-14.8, -2, 29.6, 3); }
  function cucumber(c, R) { for (let i = 0; i < 3; i++) { const x = (i - 1) * 13 + R() * 4, y = R() * 8 - 4; gs(c, circ(x, y, 7), '#5fb84a', 1.8, 1); gp(c, circ(x, y, 5), '#d8f5b0', 0); for (let k = 0; k < 6; k++) gp(c, circ(x + Math.cos(k) * 2.6, y + Math.sin(k) * 2.6, 0.7), '#8ac070', 0); } }
  // ---------------------------------------------------------------- retro arcade
  const NEON = ['#3df2ff', '#ff3df2', '#ffe14d', '#5dff8a'];
  const LANE_NEON = ['#3df2ff', '#ff3df2', '#8a5dff'];
  STAGES.retro_arcade = (p) => ({
    salt: 67, LW: 52, HUB: 100, density: 0.78,
    base(c, x0, y0) {
      c.fillStyle = p.ground; c.fillRect(x0, y0, CS, CS);
      c.fillStyle = p.ground2; for (let y = y0; y < y0 + CS; y += 64) for (let x = x0; x < x0 + CS; x += 64) if (((x + y) / 64) & 1) c.fillRect(x, y, 64, 64);
      c.fillStyle = '#ff3df2'; c.globalAlpha = 0.07; for (let x = x0; x < x0 + CS; x += 32) c.fillRect(x, y0, 1.4, CS); for (let y = y0; y < y0 + CS; y += 32) c.fillRect(x0, y, CS, 1.4); c.globalAlpha = 1;
    },
    scatter(c, R, tx, ty) {
      const x = tx * T, y = ty * T;
      c.save(); c.globalAlpha = 0.4; c.lineWidth = 2; c.lineCap = 'round'; c.lineJoin = 'round';
      for (let ci = 0; ci < NEON.length; ci++) {
        const R2 = rng(h2(tx, ty, 300 + ci)), cnt = 1 + Math.floor(R2() * 2.6);
        c.beginPath();
        for (let i = 0; i < cnt; i++) {
          const px = x + R2() * T, py = y + R2() * T, k = R2(), a = R2() * TAU, ca = Math.cos(a), sa = Math.sin(a);
          const L = (u, v) => c.lineTo(px + u * ca - v * sa, py + u * sa + v * ca), M = (u, v) => c.moveTo(px + u * ca - v * sa, py + u * sa + v * ca);
          if (k < 0.3) { M(-6, 0); L(-3, -3); L(0, 0); L(3, 3); L(6, 0); }
          else if (k < 0.5) { M(0, -5); L(5, 4); L(-5, 4); L(0, -5); }
          else if (k < 0.7) { c.moveTo(px + 4, py); c.arc(px, py, 4, 0, TAU); }
          else { M(-4, 0); L(4, 0); M(0, -4); L(0, 4); }
        }
        c.strokeStyle = NEON[ci]; c.stroke();
      }
      c.restore();
    },
    lane(c, a, b, horiz, X) {
      c.fillStyle = '#0d0a20'; c.fillRect(-52, a, 104, b - a);
      for (let y = Math.floor(a / 26) * 26; y < b; y += 26) for (let i = 0; i < 4; i++) {
        const hh = h2(i + X * 7, y / 26, 67 + (horiz ? 1 : 0));
        if (hh % 3 === 0) continue;
        c.fillStyle = LANE_NEON[hh % 3]; c.globalAlpha = 0.16 + (hh >>> 8) % 4 * 0.07; c.fillRect(-48 + i * 24, y + 2, 22, 22);
      }
      c.globalAlpha = 1;
      for (const [x, col] of [[-50, '#ff3df2'], [50, '#3df2ff']]) {
        c.fillStyle = col; c.globalAlpha = 0.25; c.fillRect(x - 5, a, 10, b - a); c.globalAlpha = 1; c.fillRect(x - 1.6, a, 3.2, b - a); c.fillStyle = '#ffffff'; c.fillRect(x - 0.5, a, 1, b - a);
      }
    },
    hub(c, R) {
      gp(c, circ(0, 0, 100), '#0d0a20', 0);
      glow(c, circ(0, 0, 92), '#ff3df2', 12, 0.3); gp(c, circ(0, 0, 92), 'none', 3, '#ff3df2'); gp(c, circ(0, 0, 92), 'none', 1, '#ffffff');
      glow(c, circ(0, 0, 74), '#3df2ff', 10, 0.25); gp(c, circ(0, 0, 74), 'none', 2.4, '#3df2ff');
      const rows = ['00100000100', '00010001000', '00111111100', '01101110110', '11111111111', '10111111101', '10100000101', '00011011000'];
      const px = 7, ox = -rows[0].length * px / 2, oy = -rows.length * px / 2;
      c.fillStyle = '#5dff8a'; c.globalAlpha = 0.3; c.fillRect(ox - 4, oy - 4, rows[0].length * px + 8, rows.length * px + 8); c.globalAlpha = 1;
      rows.forEach((r, j) => { for (let i = 0; i < r.length; i++) if (r[i] === '1') { c.fillStyle = '#5dff8a'; c.fillRect(ox + i * px, oy + j * px, px - 0.6, px - 0.6); } });
    },
    laneProp(c, R) {
      if (R() < 0.6) { for (let i = 0; i < 3; i++) gs(c, circ(R() * 40 - 20, R() * 30 - 15, 5), '#ffd34d', 1.6, 1); }
      else at(c, 0, 0, R() * TAU, () => { gp(c, D`M-30 0q5 -6 10 0t10 0t10 0t10 0t10 0t10 0`, 'none', 8); gp(c, D`M-30 0q5 -6 10 0t10 0t10 0t10 0t10 0t10 0`, 'none', 5.4, '#ff8a3d'); });
    },
    props: [
      [3, (c, R) => at(c, 0, 0, Math.floor(R() * 4) * Math.PI / 2 + (R() - 0.5) * 0.2, () => {
        const col = pick(R, ['#3b6fff', '#ff3df2', '#ff8a2b', '#5dff8a', '#e23b3b']);
        shadow(c, rr(-22, -28, 44, 56, 4), 4, 6, 0.35);
        gs(c, rr(-22, -28, 44, 56, 4), col, 2.6, 2.4);
        gs(c, rr(-18, -26, 36, 8, 2), '#ffe14d', 2, 1);
        gp(c, rr(-17, -14, 34, 22, 3), '#0d0a20', 2.2); const sc = pick(R, NEON); glow(c, rr(-13, -10, 26, 14, 2), sc, 6, 0.3); gp(c, rr(-13, -10, 26, 14, 2), sc, 0, null, 0.55);
        gp(c, D`M-8 -2h4v4h-4ZM2 -6h4v4h-4ZM4 0h4v4h-4Z`, '#ffffff', 0, null, 0.8);
        gs(c, rr(-20, 10, 40, 14, 3), dk(col, 0.25), 2.2, 1.4);
        gs(c, circ(-10, 17, 4), '#e23b3b', 1.6, 1); gp(c, 'M-10 17v-3', 'none', 1.6);
        gs(c, circ(4, 15, 2.6), '#3df2ff', 1.4, 0.8); gs(c, circ(11, 15, 2.6), '#ffe14d', 1.4, 0.8); gs(c, circ(7.5, 20, 2.6), '#5dff8a', 1.4, 0.8);
      })],
      [1, (c, R) => at(c, 0, 0, (R() - 0.5) * 0.6, () => { shadow(c, rr(-20, -36, 40, 72, 6), 4, 6, 0.35); gs(c, rr(-20, -36, 40, 72, 6), '#8a4fd8', 2.6, 2); gp(c, rr(-15, -31, 30, 60, 4), '#2b4ad8', 2); for (const [x, y, cc] of [[-6, -18, '#ff3df2'], [6, -14, '#ffe14d'], [0, -4, '#3df2ff']]) { glow(c, circ(x, y, 4), cc, 6, 0.4); gs(c, circ(x, y, 4.2), cc, 1.6, 1); } gs(c, D`M-12 18l9 5l-1 2l-9 -4Z`, '#ffffff', 1.4, 0.8); gs(c, D`M12 18l-9 5l1 2l9 -4Z`, '#ffffff', 1.4, 0.8); gs(c, circ(2, 6, 2.4), '#c0c8d2', 1.2, 0.6); })],
      [1, (c, R) => at(c, 0, 0, R() < 0.5 ? 0 : Math.PI / 2, () => { shadow(c, rr(-26, -40, 52, 80, 6), 4, 6, 0.35); gs(c, rr(-26, -40, 52, 80, 6), '#e8ecf3', 2.6, 2); gp(c, rr(-21, -35, 42, 70, 4), '#3b6fff', 0, null, 0.85); gp(c, D`M-21 0H21`, 'none', 1.6, '#ff3df2'); gp(c, circ(0, 0, 10), 'none', 1.6, '#ff3df2'); gp(c, D`M-10 -35a10 10 0 0 0 20 0M-10 35a10 10 0 0 1 20 0`, 'none', 1.6, '#ff3df2'); gs(c, circ(-6, -20, 6), '#e23b3b', 2, 1.4); gs(c, circ(8, 18, 6), '#3df2ff', 2, 1.4); gs(c, circ(4, -6, 3.4), '#2b2b38', 1.6, 1); })],
      [2, (c, R) => { const s = 17; shadow(c, rr(-1.5 * s - 3, -1.5 * s - 3, 3 * s + 6, 3 * s + 6, 4), 3, 4); gs(c, rr(-1.5 * s - 3, -1.5 * s - 3, 3 * s + 6, 3 * s + 6, 4), '#8d99a8', 2.4, 1.6); for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) { gp(c, rr(-1.5 * s + i * s + 1, -1.5 * s + j * s + 1, s - 2, s - 2, 2), '#2b2b38', 1.4); } const arrows = [[0, -1, 0, '#ff3df2'], [0, 1, Math.PI, '#3df2ff'], [-1, 0, -Math.PI / 2, '#ffe14d'], [1, 0, Math.PI / 2, '#5dff8a']]; for (const [i, j, a, cc] of arrows) at(c, i * s, j * s, a, () => { glow(c, D`M0 -6L6 1H2V6H-2V1H-6Z`, cc, 5, 0.35); gp(c, D`M0 -6L6 1H2V6H-2V1H-6Z`, cc, 1.4); }); }],
      [1, (c, R) => { shadow(c, rr(-22, -22, 44, 44, 4), 4, 6, 0.35); gs(c, rr(-22, -22, 44, 44, 4), '#ff3df2', 2.6, 2); gp(c, rr(-17, -17, 34, 34, 2), '#bff6ff', 2, null, 0.55); for (let i = 0; i < 6; i++) gs(c, circ(-10 + R() * 20, -8 + R() * 18, 4 + R() * 2), pick(R, ['#ffe14d', '#5dff8a', '#ff8a3d', '#3df2ff', '#ffffff']), 1.4, 1); gp(c, D`M-4 -6l4 -4l4 4M0 -10V-17`, 'none', 1.8, '#c0c8d2'); gp(c, D`M-14 -14l6 0`, 'none', 2, '#ffffff', 0.6); }],
      [2, (c, R) => { for (let i = 0; i < 5; i++) { const x = R() * 50 - 25, y = R() * 36 - 18; gs(c, circ(x, y, 5.4), '#ffd34d', 1.6, 1); gp(c, circ(x, y, 2.8), 'none', 1, '#e0a020'); } }],
      [2, (c, R) => { const sprites = [['0110110', '1111111', '1111111', '0111110', '0011100', '0001000'], ['00111100', '01111110', '11011011', '11111111', '11111111', '10100101'], ['0011100', '0111110', '1101011', '1111111', '1011101', '1000001']]; const rows = pick(R, sprites), col = pick(R, NEON), px = 4.4; const ox = -rows[0].length * px / 2, oy = -rows.length * px / 2; c.save(); c.globalAlpha = 0.55; rows.forEach((r, j) => { for (let i = 0; i < r.length; i++) if (r[i] === '1') { c.fillStyle = col; c.fillRect(ox + i * px, oy + j * px, px - 0.5, px - 0.5); } }); c.restore(); }]
    ]
  });

  // ---------------------------------------------------------------- prop stamps
  // Every prop, lane prop and hub is rendered once per stage (a few seeded variants each) into a trimmed bitmap at the
  // chunk scale, then stamped into chunks with a plain drawImage at an integer pixel. Bounds are measured once per variant
  // (independent of scale) on a small readback canvas.
  const NV = 4, NHUB = 2;
  let MEAS = null, MEASC = null;
  function measure(fn) {
    const S = 0.5, H = 200; // covers +-200 world units around the origin
    if (!MEAS) { MEAS = mkCanvas(H, H); MEASC = MEAS.getContext('2d', { willReadFrequently: true }); }
    const c = MEASC;
    c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, H, H);
    c.setTransform(S, 0, 0, S, H / 2, H / 2); c.lineJoin = 'round'; c.lineCap = 'round'; c.globalAlpha = 1;
    fn(c);
    c.setTransform(1, 0, 0, 1, 0, 0);
    const d = c.getImageData(0, 0, H, H).data;
    let x0 = H, y0 = H, x1 = -1, y1 = -1;
    for (let y = 0; y < H; y++) {
      const row = y * H * 4;
      for (let x = 0; x < H; x++) if (d[row + x * 4 + 3]) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y0 === H) y0 = y; y1 = y; }
    }
    if (x1 < 0) return null;
    return [(x0 - H / 2) / S - 3, (y0 - H / 2) / S - 3, (x1 + 1 - H / 2) / S + 3, (y1 + 1 - H / 2) / S + 3];
  }
  function Stamp(fn) { this.fn = fn; this.b = null; this.empty = false; this.cv = null; this.k = 0; this.ax = 0; this.ay = 0; }
  function stampBounds(st) { if (!st.b && !st.empty) { st.b = measure(st.fn); if (!st.b) st.empty = true; } return st.b; }
  function stampCanvas(st, k) {
    if (st.cv && st.k === k) return st.cv;
    const b = stampBounds(st); if (!b) return null;
    const ax = Math.ceil(-b[0] * k), ay = Math.ceil(-b[1] * k);
    const w = ax + Math.ceil(b[2] * k) + 1, h = ay + Math.ceil(b[3] * k) + 1;
    const cv = mkCanvas(w, h), c = cv.getContext('2d');
    c.setTransform(k, 0, 0, k, ax, ay); c.lineJoin = 'round'; c.lineCap = 'round';
    st.fn(c);
    st.cv = cv; st.k = k; st.ax = ax; st.ay = ay;
    STAMP_PX += w * h;
    return cv;
  }
  let STAMPS = null, STAMP_PX = 0;
  function stampSet(id) {
    if (STAMPS && STAMPS.id === id) return STAMPS;
    const S = cfgOf(id), salt = S.salt;
    STAMP_PX = 0;
    const props = S.props.map((e, pi) => { const a = []; for (let v = 0; v < NV; v++) a.push(new Stamp(c => e[1](c, rng(h2(pi, v, salt + 777))))); return a; });
    const lane = [[], []];
    for (let o = 0; o < 2; o++) for (let v = 0; v < NV; v++) lane[o].push(new Stamp(c => { if (o) c.rotate(Math.PI / 2); S.laneProp(c, rng(h2(o, v, salt + 555))); }));
    const hub = [];
    for (let v = 0; v < NHUB; v++) hub.push(new Stamp(c => S.hub(c, rng(h2(v, 0, salt + 99)))));
    STAMPS = { id, props, lane, hub, all: [].concat(...props, lane[0], lane[1], hub), warm: 0 };
    return STAMPS;
  }
  // build one not-yet-built stamp at scale k (idle-time warmup); returns false when all are built
  function warmOne(ST, k) {
    while (ST.warm < ST.all.length) { const st = ST.all[ST.warm++]; if (!st.empty && st.k !== k) { stampCanvas(st, k); return true; } }
    return false;
  }
  // stamp st with its origin at world (wx, wy) into job J's canvas (transform must be identity)
  function stampAt(J, st, wx, wy) {
    const b = stampBounds(st); if (!b) return;
    const x0 = J.x0, y0 = J.y0, k = J.k, P = J.P;
    if ((wx + b[2] - x0) * k < 0 || (wy + b[3] - y0) * k < 0 || (wx + b[0] - x0) * k > P || (wy + b[1] - y0) * k > P) return;
    const cv = stampCanvas(st, k);
    J.c.drawImage(cv, Math.round((wx - x0) * k) - st.ax, Math.round((wy - y0) * k) - st.ay);
  }

  // ---------------------------------------------------------------- chunk painting + cache
  const STAGE_CFG = {};
  function cfgOf(id) {
    if (!STAGES[id]) id = 'cul_de_sac';
    let s = STAGE_CFG[id];
    if (!s) s = STAGE_CFG[id] = STAGES[id](stagePal(id));
    return s;
  }
  // zero-allocation seeded rng (same sequence as rng(seed)) for placement decisions
  let RA = 0;
  function rseed(s) { RA = s >>> 0; }
  function rnd() { RA = (RA + 0x6D2B79F5) >>> 0; let t = RA; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
  function wpickI(list) { let tot = 0; for (let i = 0; i < list.length; i++) tot += list[i][0]; let v = rnd() * tot; for (let i = 0; i < list.length; i++) { v -= list[i][0]; if (v <= 0) return i; } return list.length - 1; }

  // A chunk is painted in NSTEP small steps so prefetching can be spread over frames:
  // 0 base, 1-4 scatter rows, 5 vertical lanes, 6 horizontal lanes, 7 hubs, 8.. one prop tile each (stamps).
  const NT = CS / T + 2, NSTEP = 8 + NT * NT;
  function worldTf(J) { const c = J.c, k = J.k; c.setTransform(k, 0, 0, k, -J.x0 * k, -J.y0 * k); c.lineJoin = 'round'; c.lineCap = 'round'; c.globalAlpha = 1; }
  function runStep(J, i) {
    const c = J.c, S = J.S, x0 = J.x0, y0 = J.y0, tx0 = Math.floor(x0 / T) - 1, ty0 = Math.floor(y0 / T) - 1;
    if (i === 0) {
      c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 1; c.fillStyle = J.bg; c.fillRect(0, 0, J.P, J.P);
      worldTf(J); S.base(c, x0, y0);
    } else if (i <= NT) {
      worldTf(J); const ty = ty0 + i - 1;
      for (let a = 0; a < NT; a++) { const tx = tx0 + a; S.scatter(c, rng(h2(tx, ty, S.salt + 1)), tx, ty); }
    } else if (i === NT + 1) {
      worldTf(J); const w = S.LW + 4, ext = 8;
      for (let kx = Math.floor((x0 - w) / G); kx * G <= x0 + CS + w; kx++) { c.save(); c.translate(kx * G, 0); S.lane(c, y0 - ext, y0 + CS + ext, false, kx * G); c.restore(); }
    } else if (i === NT + 2) {
      worldTf(J); const w = S.LW + 4, ext = 8;
      for (let ky = Math.floor((y0 - w) / G); ky * G <= y0 + CS + w; ky++) { c.save(); c.translate(0, ky * G); c.rotate(-Math.PI / 2); S.lane(c, x0 - ext, x0 + CS + ext, true, ky * G); c.restore(); }
    } else if (i === NT + 3) {
      c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 1;
      const hr = S.HUB + 40;
      for (let kx = Math.floor((x0 - hr) / G); kx * G <= x0 + CS + hr; kx++)
        for (let ky = Math.floor((y0 - hr) / G); ky * G <= y0 + CS + hr; ky++) stampAt(J, J.ST.hub[h2(kx, ky, S.salt + 99) % NHUB], kx * G, ky * G);
    } else {
      c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 1;
      const q = i - NT - 4;
      propTile(J, S, tx0 + q % NT, ty0 + Math.floor(q / NT));
    }
  }
  function propTile(J, S, tx, ty) {
    rseed(h2(tx, ty, S.salt));
    const cxw = tx * T + T / 2, cyw = ty * T + T / 2, dvx = rdist(cxw), dvy = rdist(cyw);
    if (dvx < S.HUB + 30 && dvy < S.HUB + 30) return;
    if (dvx < S.LW || dvy < S.LW) {
      if (rnd() >= 0.3) return;
      const vert = dvx < S.LW, ax = Math.round(cxw / G) * G, ay = Math.round(cyw / G) * G;
      const along = (vert ? ty : tx) * T + 30 + rnd() * (T - 60);
      if (rdist(along) < S.HUB + 50) return;
      stampAt(J, J.ST.lane[vert ? 0 : 1][Math.floor(rnd() * NV)], vert ? ax : along, vert ? along : ay);
      return;
    }
    if (rnd() >= S.density) return;
    const px = tx * T + 34 + rnd() * (T - 68), py = ty * T + 34 + rnd() * (T - 68);
    if (rdist(px) < S.LW + 26 || rdist(py) < S.LW + 26) return;
    if (rdist(px) < S.HUB + 40 && rdist(py) < S.HUB + 40) return;
    const pi = wpickI(S.props);
    stampAt(J, J.ST.props[pi][Math.floor(rnd() * NV)], px, py);
  }

  // cache: Smi key per chunk; one stage + scale at a time (switching either clears it)
  const CH = new Map(), FREE = [];
  let SYNC = 0, CUR_ID = '', CUR_K = 0, CUR_P = 0, CACHE_MAX = 16, FRAME = 0, PAINTED = 0, JOB = null;
  let LCX = NaN, LCY = NaN, VX = 0, VY = 0;
  function ckey(cx, cy) { return ((cx & 0x7fff) << 15) | (cy & 0x7fff); }
  function chunkPx(k) { return Math.ceil(CS * k) + 1; }
  function setCur(id, k) {
    if (id === CUR_ID && k === CUR_K) return;
    CH.clear(); FREE.length = 0; JOB = null;
    if (id !== CUR_ID) STAMPS = null; else if (STAMPS) STAMPS.warm = 0;
    CUR_ID = id; CUR_K = k; CUR_P = chunkPx(k);
  }
  // a canvas for a new chunk: a free one (evicted in an earlier frame), else evict the least recently used chunk that
  // was not drawn this frame, else allocate
  function takeCanvas() {
    const P = CUR_P;
    while (CH.size >= CACHE_MAX) {
      let best = null;
      for (const e of CH.values()) if (e.drawn < FRAME && (!best || e.used < best.used)) best = e;
      if (!best) break;
      CH.delete(best.key);
      best.cv.lastDrawn = best.drawn;
      if (FREE.length < 3) FREE.push(best.cv);
    }
    for (let i = 0; i < FREE.length; i++) {
      const cv = FREE[i];
      if (cv.width === P && cv.lastDrawn < FRAME - 1) { FREE.splice(i, 1); return cv; }
    }
    return mkCanvas(P, P);
  }
  function dropJob() { if (JOB) { JOB.cv.lastDrawn = -1; if (FREE.length < 3) FREE.push(JOB.cv); JOB = null; } }
  function newJob(id, cx, cy) {
    const cv = takeCanvas(), S = cfgOf(id);
    return { key: ckey(cx, cy), cx, cy, cv, c: cv.getContext('2d'), k: CUR_K, P: CUR_P, x0: cx * CS, y0: cy * CS, S, ST: stampSet(id), bg: stagePal(id).ground, i: 0 };
  }
  function finishJob(J) {
    J.c.setTransform(1, 0, 0, 1, 0, 0); J.c.globalAlpha = 1;
    const e = { key: J.key, cv: J.cv, used: FRAME, drawn: -1 };
    CH.set(J.key, e); PAINTED++;
    return e;
  }
  const now = typeof performance !== 'undefined' ? () => performance.now() : () => Date.now();
  // advance the prefetch job; returns true when it finished
  function stepJob(budgetMs) {
    const J = JOB; if (!J) return false;
    const t0 = now();
    do { runStep(J, J.i++); } while (J.i < NSTEP && now() - t0 < budgetMs);
    if (J.i >= NSTEP) { JOB = null; finishJob(J); return true; }
    return false;
  }
  function paintNow(id, cx, cy) {
    let J;
    if (JOB && JOB.key === ckey(cx, cy)) { J = JOB; JOB = null; } else J = newJob(id, cx, cy);
    while (J.i < NSTEP) runStep(J, J.i++);
    return finishJob(J);
  }
  function chunkScale(dev, o) {
    const cap = o && o.maxScale ? o.maxScale : 2.5;
    const k = o && o.scale ? o.scale : dev;
    return Math.max(0.5, Math.min(cap, Math.round(k * 20) / 20));
  }
  // prefetch ring (world rect) of the latest frame, kept for idle-time work
  let RX0 = 0, RY0 = 0, RX1 = -1, RY1 = -1, RFX = 0, RFY = 0, IDLE = false;
  function pickMissing() {
    let best = -1, bx = 0, by = 0;
    const c0 = Math.floor(RX0 / CS), c1 = Math.floor(RX1 / CS), r0 = Math.floor(RY0 / CS), r1 = Math.floor(RY1 / CS);
    for (let cy = r0; cy <= r1; cy++) for (let cx = c0; cx <= c1; cx++) {
      if (CH.has(ckey(cx, cy))) continue;
      const dx = (cx + 0.5) * CS - RFX, dy = (cy + 0.5) * CS - RFY, d = dx * dx + dy * dy;
      if (best < 0 || d < best) { best = d; bx = cx; by = cy; }
    }
    if (best < 0) return false;
    JOB = newJob(CUR_ID, bx, by);
    return true;
  }
  function inRing(cx, cy) { return cx >= Math.floor(RX0 / CS) && cx <= Math.floor(RX1 / CS) && cy >= Math.floor(RY0 / CS) && cy <= Math.floor(RY1 / CS); }
  function idleRun(dl) {
    IDLE = false;
    if (!CUR_ID) return;
    while (dl.timeRemaining() > 2) {
      if (JOB && !inRing(JOB.cx, JOB.cy)) dropJob();
      if (!JOB && !pickMissing()) { if (!STAMPS || !warmOne(STAMPS, CUR_K)) return; continue; }
      runStep(JOB, JOB.i++);
      if (JOB.i >= NSTEP) { const J = JOB; JOB = null; finishJob(J); }
    }
    kickIdle();
  }
  function kickIdle() { if (!IDLE && typeof requestIdleCallback === 'function') { IDLE = true; requestIdleCallback(idleRun); } }

  // Draw the ground: world point (camX, camY) lands at view (0,0) of ctx's current transform (usually a pure scale,
  // e.g. dpr * zoom). Chunks are painted at that device scale (capped at 2.5) and drawn at whole device pixels.
  // o: { scale (chunk px per world px; default = ctx device scale), maxScale (default 2.5), prefetch (default true),
  //      budget (ms per frame for background painting, default 2) }
  const NO = {};
  function drawGround(ctx, stageId, camX, camY, viewW, viewH, o) {
    o = o || NO; FRAME++;
    const id = STAGES[stageId] ? stageId : 'cul_de_sac';
    let dev = 1, ex = 0, ey = 0;
    if (ctx.getTransform) { const m = ctx.getTransform(); dev = Math.hypot(m.a, m.b) || 1; ex = m.e; ey = m.f; DEV_CTX = ctx; DEV_N = 0; DEV_V = dev; }
    const k = chunkScale(dev, o);
    setCur(id, k);
    const P = CUR_P, dw = P / k;
    // camera velocity (world px per frame, smoothed); teleports reset it
    if (LCX === LCX) {
      const dx = camX - LCX, dy = camY - LCY;
      if (Math.abs(dx) + Math.abs(dy) < 300) { VX = VX * 0.7 + dx * 0.3; VY = VY * 0.7 + dy * 0.3; } else { VX = 0; VY = 0; }
    }
    LCX = camX; LCY = camY;
    const cx0 = Math.floor(camX / CS), cy0 = Math.floor(camY / CS), cx1 = Math.floor((camX + viewW - 0.001) / CS), cy1 = Math.floor((camY + viewH - 0.001) / CS);
    let sync = 0;
    for (let cy = cy0; cy <= cy1; cy++) for (let cx = cx0; cx <= cx1; cx++) {
      let e = CH.get(ckey(cx, cy));
      if (!e) { e = paintNow(id, cx, cy); sync++; SYNC++; }
      e.used = FRAME; e.drawn = FRAME;
      const px = Math.round((cx * CS - camX) * dev + ex) - ex, py = Math.round((cy * CS - camY) * dev + ey) - ey;
      ctx.drawImage(e.cv, px / dev, py / dev, dw, dw);
    }
    if (o.prefetch === false) return;
    // prefetch ring: view + margin, stretched up to one chunk ahead in the direction of travel
    const sp = Math.hypot(VX, VY), m = 72, la = sp > 0.2 ? CS * Math.min(1, 0.4 + sp / 12) : 0;
    const ux = sp > 0.2 ? VX / sp : 0, uy = sp > 0.2 ? VY / sp : 0;
    RX0 = camX - m + Math.min(0, ux * la); RX1 = camX + viewW + m + Math.max(0, ux * la);
    RY0 = camY - m + Math.min(0, uy * la); RY1 = camY + viewH + m + Math.max(0, uy * la);
    RFX = camX + viewW / 2 + ux * la; RFY = camY + viewH / 2 + uy * la; // nearest-to-focus first: biased ahead
    const c0 = Math.floor(RX0 / CS), c1 = Math.floor(RX1 / CS), r0 = Math.floor(RY0 / CS), r1 = Math.floor(RY1 / CS);
    const ring = (c1 - c0 + 1) * (r1 - r0 + 1);
    if (ring + 4 > CACHE_MAX) CACHE_MAX = ring + 4;
    for (let cy = r0; cy <= r1; cy++) for (let cx = c0; cx <= c1; cx++) { const e = CH.get(ckey(cx, cy)); if (e) e.used = FRAME; }
    if (sync) return; // this frame already paid for a chunk
    if (JOB && !inRing(JOB.cx, JOB.cy)) dropJob();
    const budget = o.budget != null ? o.budget : 2;
    let t0 = now();
    for (let n = 0; n < 4; n++) {
      if (!JOB && !pickMissing()) { if (STAMPS) warmOne(STAMPS, k); break; }
      if (!stepJob(budget - (now() - t0))) break;
      if (now() - t0 > budget * 0.6) break;
    }
    if (JOB || (STAMPS && STAMPS.warm < STAMPS.all.length)) kickIdle();
  }
  // paint the view's chunks (plus the prefetch margin) and build all prop stamps ahead of time, e.g. behind a countdown.
  // scale = device pixels per world px (dpr * zoom), capped at 2.5.
  function prewarm(stageId, camX, camY, viewW, viewH, scale) {
    const id = STAGES[stageId] ? stageId : 'cul_de_sac', k = chunkScale(scale || 1, null);
    setCur(id, k);
    const ST = stampSet(id); while (warmOne(ST, k));
    const m = 72;
    for (let cy = Math.floor((camY - m) / CS); cy <= Math.floor((camY + viewH + m) / CS); cy++)
      for (let cx = Math.floor((camX - m) / CS); cx <= Math.floor((camX + viewW + m) / CS); cx++) {
        const e = CH.get(ckey(cx, cy)) || paintNow(id, cx, cy); e.used = FRAME;
      }
  }
  function clearCache() { CH.clear(); FREE.length = 0; JOB = null; STAMPS = null; CUR_ID = ''; CUR_K = 0; }
  function groundStats() { return { sync: SYNC, chunks: CH.size, max: CACHE_MAX, painted: PAINTED, scale: CUR_K, chunkPx: CUR_P, stampPx: STAMP_PX, job: JOB ? JOB.i : -1, free: FREE.length }; }


  // ================================================================== SHOTS, GEMS, PICKUPS
  const KIND_COL = { projectile: '#6fe3ff', spread: '#ffd23f', orbit: '#ff8c2a', aura: '#9b5de5', zone: '#ff70a6', chain: '#6fe3ff', boomerang: '#c0c8d2',
    lob: '#a0522d', beam: '#ff2d55', nova: '#ffe14d', summon: '#4ecdc4', whip: '#e0e0e0', rain: '#ffb347', mine: '#ffe135' };
  const COLS = new Map();
  function shotColor(weapon, kind) {
    weapon = weapon || '';
    let m = COLS.get(weapon);
    if (m && m[kind]) return m[kind];
    const d = weapon ? findDef(weapon) : null;
    const c = (d && d.color && rgb(d.color)) ? d.color : (KIND_COL[kind] || '#6fe3ff');
    if (d || !weapon) { if (!m) { m = {}; COLS.set(weapon, m); } m[kind] = c; }
    return c;
  }
  function isEvo(w) { const d = w ? findDef(w) : null; return !!(d && d.from); }
  // clean (decoration-free) sprite shapes for in-world objects
  const SHOT_SH = {
    ball: b => { b.add(circ(32, 32, 24), '#ff5a4e', { sd: '#c0302a', so: 4 }); b.line(D`M17 14Q30 32 17 50M47 14Q34 32 47 50M8 32H56`, '#c0302a', 2.6); shine(b, 24, 20, 7, 4.4, 0.5); },
    ballEvo: b => { b.add(circ(32, 32, 24), '#ff2a1a', { sd: '#a01208', so: 4 }); b.line(D`M17 14Q30 32 17 50M47 14Q34 32 47 50M8 32H56`, '#ffd34d', 2.8); b.add(star(32, 32, 9, 4, 5), '#ffd34d', { lw: 1.8 }); shine(b, 24, 20, 7, 4.4, 0.5); },
    plane: b => { b.add(D`M4 34L62 32L14 56L20 38Z`, '#f4f1e6', { sd: '#cfc8b0', so: 2.2 }); b.add(D`M4 34L62 32L14 14L20 30Z`, '#ffffff', { sd: '#e6e0cc', so: 2 }); b.line(D`M20 32L62 32`, OL, 1.8); b.line(D`M30 24l6 2M28 40l8 -2`, '#e23b3b', 1.6); },
    planeEvo: b => { b.add(D`M4 34L62 32L14 56L20 38Z`, '#ff5a4e', { sd: '#c0302a', so: 2.2 }); b.add(D`M4 34L62 32L14 14L20 30Z`, '#ffffff', { sd: '#e6e0cc', so: 2 }); b.line(D`M20 32L62 32`, OL, 1.8); b.add(D`M24 22l6 2l-2 2l6 1`, 'none', { lw: 2, sc: '#e23b3b' }); },
    ramen: b => { b.sline(D`M36 26L52 4M41 27L57 8`, '#d9a05b', 2.6); b.add(D`M5 28H59Q59 54 32 56Q5 54 5 28Z`, '#e8483c', { sd: '#b02a22', so: 3 }); b.line(D`M11 40q3.5 -3 7 0t7 0t7 0t7 0t7 0t7 0`, '#ffffff', 2); b.add(ell(32, 28, 27, 8), '#f2b84b', { lw: 2.4 }); b.line(D`M12 28q3 -3 6 0t6 0t6 0t6 0t6 0t6 0t6 0`, '#fff2b0', 2.2); b.add(ell(20, 26, 6, 4), '#ffffff', { lw: 1.6 }); b.flat(circ(20, 26, 2.4), '#ffb02e'); b.add(circ(43, 26, 4.4), '#ffffff', { lw: 1.6 }); },
    pizza: b => { b.add(D`M6 14Q32 2 58 16L34 60Z`, '#ffcf5a', { sd: '#e0a030', so: 3 }); b.add(D`M6 14Q32 2 58 16L56 23Q32 11 9 21Z`, '#d98b3a', { sd: '#a8642a', so: 1.6 }); b.add(circ(26, 28, 5), '#e23b3b', { lw: 1.8 }); b.add(circ(41, 28, 4.6), '#e23b3b', { lw: 1.8 }); b.add(circ(33, 43, 4.4), '#e23b3b', { lw: 1.8 }); },
    intern: b => { const x = new Bld(); ICON.intern_army(x); for (const s of x.s.slice(0, x.s.length - 2)) b.s.push(s); },
    peel: b => ICON.banana_mines(b),
    peelEvo: b => { b.flat(circ(32, 36, 28), '#fff200', { op: 0.25 }); ICON.banana_mines(b); b.add(star(52, 12, 7, 2.6, 4, 0), '#ffffff', { lw: 1.4 }); },
    wrench: b => ICON.spare_plumbing(b),
    barrel: b => ICON.barrel_toss(b),
    phone: b => { b.tf = rotAbout(0, 32, 32); b.add(rr(18, 6, 28, 50, 6), '#3a3f55', { sd: '#22253a', so: 2.4 }); b.add(rr(22, 11, 20, 36, 3), '#6fe3ff', { lw: 1.6 }); b.add(heart(32, 28, 6), '#ff3b5c', { lw: 1.6 }); b.flat(D`M24 40L40 14V20L28 40Z`, '#ffffff', { op: 0.4 }); },
    chickenHead: b => { b.add(D`M22 14Q22 4 28 8Q31 2 35 7Q40 4 40 12Z`, '#e23b3b', { lw: 2 }); b.add(circ(32, 26, 14), '#ffe14d', { sd: '#e0b020', so: 2.4 }); b.add(D`M44 24L58 28L44 33Z`, '#ff8a2b', { lw: 2 }); b.line(D`M27 20l5 5M32 20l-5 5`, OL, 2); b.add(D`M36 38Q34 46 38 48Q41 44 36 38Z`, '#e23b3b', { lw: 1.6 }); },
    cloud: b => { b.add(D`M12 44Q2 44 4 34Q6 26 14 28Q16 14 30 14Q42 12 46 22Q58 20 60 32Q62 44 50 44Z`, '#9b5de5', { sd: '#6a34b0', so: 3 }); b.line(D`M22 30l6 2M42 30l-6 2`, OL, 2.2); b.line(D`M26 39Q32 35 38 39`, OL, 2.2); },
    smiley: b => { b.add(circ(32, 32, 22), '#ffe14d', { sd: '#e0b020', so: 3 }); b.flat(ell(25, 28, 3, 4.4), OL); b.flat(ell(39, 28, 3, 4.4), OL); b.line(D`M22 38Q32 48 42 38`, OL, 2.6); },
    envelope: b => { b.add(rr(8, 16, 48, 32, 4), '#ffffff', { sd: '#e6d0dc', so: 2.4 }); b.line(D`M9 18L32 35L55 18`, OL, 2); b.add(heart(32, 34, 6.4), '#ff3d7f', { lw: 1.6 }); },
    feather: b => { b.add(D`M10 54Q12 24 50 8Q42 40 10 54Z`, '#ffffff', { sd: '#e0e4ee', so: 2 }); b.line(D`M10 54Q28 32 46 14`, '#cfd6e6', 1.6); },
    orb: b => { b.add(circ(32, 32, 20), '#ffffff', { lw: 3 }); b.flat(circ(32, 32, 14), '#6fe3ff'); shine(b, 26, 26, 5, 3.4, 0.8); }
  };
  // one SDef per in-world shape (outline weight tuned per shape)
  const SH_LW = { plane: 1.5, planeEvo: 1.5, ramen: 1.5, envelope: 1.5, wrench: 1.5, barrel: 1.5, pizza: 1.5, feather: 1.4, chickenHead: 1.4, intern: 1.4, phone: 1.4, peel: 1.4, peelEvo: 1.4, orb: 1.4 };
  const SD = {};
  for (const n in SHOT_SH) SD[n] = new SDef(() => { const b = new Bld(); SHOT_SH[n](b); return b.s; }, SH_LW[n] || 1.6);
  function drawSh(ctx, name, x, y, size, rot) { drawDef(ctx, SD[name], x, y, size, rot); }
  function bldDef(lw, fn) { return new SDef(() => { const b = new Bld(); fn(b); return b.s; }, lw); }
  const SPARK_D = bldDef(1, b => b.add(star(32, 32, 28, 9, 4, 0), '#ffe14d', { lw: 3 }));
  const DOT_D = bldDef(1, b => { b.add(star(32, 32, 30, 8, 4, 0), '#ffffff', { lw: 2.4 }); b.add(circ(32, 32, 9), '#ff2d55', { lw: 2.4 }); });
  const HEART_D = bldDef(1.6, b => b.add(heart(32, 32, 24), '#ff3b5c', { sd: '#c0203a', so: 3 }));
  const TWINKLE_D = bldDef(1, b => b.flat(D`M32 2L37 27L62 32L37 37L32 62L27 37L2 32L27 27Z`, '#ffffff'));
  const ES_D = new Map();
  function eshotDef(ec) { let d = ES_D.get(ec); if (!d) { d = bldDef(1, b => { b.add(circ(32, 32, 22), ec, { sd: dk(ec, 0.3), so: 3, lw: 4 }); b.flat(circ(32, 32, 10), '#ffffff', { op: 0.85 }); }); ES_D.set(ec, d); } return d; }
  const DASH_AURA = [10, 12], DASH_RAIN = [5, 5], DASH_MINE = [4, 6], DASH_FX = [10, 8], NODASH = [];
  const LT3 = new Map();
  function lt3(col) { let v = LT3.get(col); if (!v) { v = lt(col, 0.3); LT3.set(col, v); } return v; }
  // soft radial glow sprite (cached per colour)
  const GLOWS = new Map();
  function glowSprite(col) {
    let c = GLOWS.get(col);
    if (c) return c;
    c = mkCanvas(64, 64); const x = c.getContext('2d');
    const g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, rgba(col, 0.55)); g.addColorStop(0.5, rgba(col, 0.22)); g.addColorStop(1, rgba(col, 0));
    x.fillStyle = g; x.fillRect(0, 0, 64, 64); GLOWS.set(col, c); return c;
  }
  function drawGlow(ctx, col, x, y, r, a) { const ga = ctx.globalAlpha; ctx.globalAlpha = ga * (a == null ? 1 : a); ctx.drawImage(glowSprite(col), x - r, y - r, 2 * r, 2 * r); ctx.globalAlpha = ga; }
  // field sprite for auras / zones (cached per weapon); 256px, drawn scaled to radius
  const FIELDS = { aura: new Map(), zone: new Map(), fire: new Map(), zonef: new Map() };
  function fieldSprite(style, key, col, tex) {
    const M = FIELDS[style];
    let c = M.get(key);
    if (c) return c;
    if (tex && tex !== 'goo' && (style === 'zone' || style === 'zonef')) { c = texField(tex, key, col); M.set(key, c); return c; }
    c = mkCanvas(256, 256); const x = c.getContext('2d'); x.translate(128, 128);
    const R = rng(hashStr(style + ':' + key));
    if (style === 'aura') {
      const g = x.createRadialGradient(0, 0, 20, 0, 0, 124);
      g.addColorStop(0, rgba(col, 0.05)); g.addColorStop(0.7, rgba(col, 0.16)); g.addColorStop(0.93, rgba(col, 0.34)); g.addColorStop(1, rgba(col, 0));
      x.fillStyle = g; x.beginPath(); x.arc(0, 0, 124, 0, TAU); x.fill();
      x.strokeStyle = rgba(lt(col, 0.4), 0.7); x.lineWidth = 3; x.beginPath(); x.arc(0, 0, 116, 0, TAU); x.stroke();
    } else if (style === 'fire') { // scorched, glowing patch
      const g = x.createRadialGradient(0, 0, 10, 0, 0, 120);
      g.addColorStop(0, 'rgba(255,214,90,0.55)'); g.addColorStop(0.45, 'rgba(255,106,0,0.45)'); g.addColorStop(0.85, 'rgba(120,30,10,0.35)'); g.addColorStop(1, 'rgba(60,20,10,0)');
      x.fillStyle = g; x.beginPath(); x.arc(0, 0, 120, 0, TAU); x.fill();
      x.strokeStyle = 'rgba(255,180,60,0.8)'; x.lineWidth = 4; x.lineCap = 'round';
      for (let i = 0; i < 7; i++) { const a = R() * TAU; x.beginPath(); x.moveTo(Math.cos(a) * 20, Math.sin(a) * 20); x.lineTo(Math.cos(a + 0.2) * 60, Math.sin(a + 0.2) * 60); x.lineTo(Math.cos(a - 0.1) * 96, Math.sin(a - 0.1) * 96); x.stroke(); }
    } else { // goo puddle
      x.beginPath();
      for (let i = 0; i <= 24; i++) { const a = i / 24 * TAU, r = 108 + Math.sin(a * 5 + 1) * 8 + Math.sin(a * 3) * 6; x.lineTo(Math.cos(a) * r, Math.sin(a) * r * 0.92); }
      x.closePath();
      x.fillStyle = rgba(col, 0.5); x.fill(); x.lineWidth = 6; x.strokeStyle = rgba(dk(col, 0.45), 0.9); x.stroke();
      x.fillStyle = rgba(lt(col, 0.35), 0.55); x.beginPath(); x.ellipse(-22, -24, 60, 34, -0.3, 0, TAU); x.fill();
      for (let i = 0; i < 9; i++) { const a = R() * TAU, d = 20 + R() * 70; x.fillStyle = rgba('#ffffff', 0.6); x.beginPath(); x.arc(Math.cos(a) * d, Math.sin(a) * d, 4 + R() * 6, 0, TAU); x.fill(); x.lineWidth = 2; x.strokeStyle = rgba(dk(col, 0.4), 0.8); x.stroke(); }
    }
    M.set(key, c); return c;
  }
  // themed zone puddles for signature weapons: web | fire | ice | zap (goo uses the default puddle)
  function texField(tex, key, col) {
    const c = mkCanvas(256, 256), x = c.getContext('2d'); x.translate(128, 128); x.lineJoin = 'round'; x.lineCap = 'round';
    const R = rng(hashStr('tex:' + key));
    if (tex === 'web') {
      const g = x.createRadialGradient(0, 0, 10, 0, 0, 120);
      g.addColorStop(0, rgba(col, 0.28)); g.addColorStop(0.8, rgba(col, 0.18)); g.addColorStop(1, rgba(col, 0));
      x.fillStyle = g; x.beginPath(); x.arc(0, 0, 120, 0, TAU); x.fill();
      x.beginPath();
      for (let i = 0; i < 10; i++) { const a = i / 10 * TAU; x.moveTo(0, 0); x.lineTo(Math.cos(a) * 116, Math.sin(a) * 116); }
      for (const rr0 of [26, 52, 78, 104]) for (let i = 0; i < 10; i++) {
        const a = i / 10 * TAU, a2 = (i + 1) / 10 * TAU, am = (i + 0.5) / 10 * TAU;
        x.moveTo(Math.cos(a) * rr0, Math.sin(a) * rr0); x.quadraticCurveTo(Math.cos(am) * rr0 * 0.8, Math.sin(am) * rr0 * 0.8, Math.cos(a2) * rr0, Math.sin(a2) * rr0);
      }
      x.strokeStyle = 'rgba(28,21,38,0.8)'; x.lineWidth = 7; x.stroke(); x.strokeStyle = 'rgba(255,255,255,0.92)'; x.lineWidth = 3.4; x.stroke();
    } else if (tex === 'fire') {
      const g = x.createRadialGradient(0, 0, 8, 0, 0, 120);
      g.addColorStop(0, 'rgba(255,230,120,0.6)'); g.addColorStop(0.5, rgba(col, 0.5)); g.addColorStop(0.88, 'rgba(110,30,10,0.4)'); g.addColorStop(1, 'rgba(60,20,10,0)');
      x.fillStyle = g; x.beginPath(); x.arc(0, 0, 120, 0, TAU); x.fill();
      x.strokeStyle = 'rgba(255,200,80,0.85)'; x.lineWidth = 4;
      for (let i = 0; i < 8; i++) { const a = R() * TAU; x.beginPath(); x.moveTo(Math.cos(a) * 16, Math.sin(a) * 16); x.lineTo(Math.cos(a + 0.25) * 58, Math.sin(a + 0.25) * 58); x.lineTo(Math.cos(a - 0.1) * 98, Math.sin(a - 0.1) * 98); x.stroke(); }
    } else if (tex === 'ice') {
      x.beginPath(); for (let i = 0; i < 12; i++) { const a = i / 12 * TAU, rr0 = 104 + (i & 1 ? -10 : 8); x.lineTo(Math.cos(a) * rr0, Math.sin(a) * rr0); } x.closePath();
      x.fillStyle = 'rgba(200,244,255,0.55)'; x.fill(); x.lineWidth = 6; x.strokeStyle = rgba(dk(col, 0.3), 0.9); x.stroke();
      x.strokeStyle = 'rgba(255,255,255,0.85)'; x.lineWidth = 3;
      for (let i = 0; i < 7; i++) { const a = R() * TAU, d = 20 + R() * 60; x.beginPath(); x.moveTo(Math.cos(a) * d, Math.sin(a) * d); x.lineTo(Math.cos(a) * d + 18, Math.sin(a) * d - 10); x.stroke(); }
    } else { // zap: charged field with bolts
      const g = x.createRadialGradient(0, 0, 10, 0, 0, 120);
      g.addColorStop(0, rgba(col, 0.15)); g.addColorStop(0.75, rgba(col, 0.3)); g.addColorStop(1, rgba(col, 0));
      x.fillStyle = g; x.beginPath(); x.arc(0, 0, 120, 0, TAU); x.fill();
      x.strokeStyle = rgba(lt(col, 0.5), 0.9); x.lineWidth = 3.4;
      for (let i = 0; i < 6; i++) { const a = i / 6 * TAU + R(); x.beginPath(); x.moveTo(Math.cos(a) * 20, Math.sin(a) * 20); for (let k = 1; k <= 4; k++) { const d = 20 + k * 22, j = (R() - 0.5) * 0.5; x.lineTo(Math.cos(a + j) * d, Math.sin(a + j) * d); } x.stroke(); }
      x.strokeStyle = rgba(col, 0.8); x.lineWidth = 4; x.setLineDash([12, 10]); x.beginPath(); x.arc(0, 0, 110, 0, TAU); x.stroke();
    }
    return c;
  }
  function progress(s) {
    if (s.p != null) return Math.max(0, Math.min(1, s.p));
    const d = s.dur || s.life || 0;
    if (d > 0 && s.t != null) return Math.max(0, Math.min(1, s.t / d));
    return 0;
  }
  function angleOf(s) {
    if (s.ang != null) return s.ang; if (s.angle != null) return s.angle; if (s.a != null) return s.a;
    if (s.vx || s.vy) return Math.atan2(s.vy || 0, s.vx || 0);
    if (s.dir != null) return s.dir < 0 ? Math.PI : 0;
    return 0;
  }
  function spin(s, t) { return ((s.t != null ? s.t : t) || 0); }
  const NOVA_OFF = [1, 0.82, 0.64], NOVA_COL = ['#fff36b', '#ff9ac0', '#7fd3ff'];
  const CONF = ['#ff5c8a', '#3bd3ff', '#ffd23f', '#5dff8a', '#ff8a3d', '#b78cff'];
  const CONF_D = CONF.map(cc => bldDef(1.8, b => b.add(rr(6, 20, 52, 24, 6), cc, { sd: dk(cc, 0.25), so: 3 })));
  const CONF_STAR_D = CONF.map(cc => bldDef(1.8, b => b.add(star(32, 32, 26, 11, 5), cc, { sd: dk(cc, 0.25), so: 3 })));
  function lightning(ctx, pts, col, w, seed, a) {
    ctx.beginPath();
    for (let i = 0; i < pts.length - 2; i += 2) {
      const x0 = pts[i], y0 = pts[i + 1], x1 = pts[i + 2], y1 = pts[i + 3];
      const dx = x1 - x0, dy = y1 - y0, L = Math.hypot(dx, dy) || 1, nx = -dy / L, ny = dx / L, n = Math.max(2, Math.round(L / 18));
      if (i === 0) ctx.moveTo(x0, y0);
      for (let k = 1; k < n; k++) { const f = k / n, j = (h2(i, k, seed) / 4294967296 - 0.5) * Math.min(22, L * 0.3); ctx.lineTo(x0 + dx * f + nx * j, y0 + dy * f + ny * j); }
      ctx.lineTo(x1, y1);
    }
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    const ga = ctx.globalAlpha;
    ctx.globalAlpha = ga * a * 0.35; ctx.strokeStyle = col; ctx.lineWidth = w * 3.2; ctx.stroke();
    ctx.globalAlpha = ga * a; ctx.strokeStyle = OL; ctx.lineWidth = w + 2.4; ctx.stroke();
    ctx.strokeStyle = col; ctx.lineWidth = w; ctx.stroke();
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = Math.max(1, w * 0.4); ctx.stroke();
    ctx.globalAlpha = ga;
  }
  const PTS = [];
  function chainPoints(s, x, y) {
    const ox = x - s.x, oy = y - s.y; PTS.length = 0;
    const src = s.pts || s.points || s.path || s.chain;
    if (src && src.length) {
      if (typeof src[0] === 'number') { const m = s.n > 0 ? Math.min(src.length, s.n * 2) : src.length; for (let i = 0; i + 1 < m; i += 2) PTS.push(src[i] + ox, src[i + 1] + oy); }
      else for (const q of src) if (q) PTS.push(q.x + ox, q.y + oy);
      if (PTS.length >= 4) return PTS;
      if (PTS.length === 2) { PTS.unshift(x, y); return PTS; }
    }
    PTS.push(x, y);
    if (s.x2 != null) PTS.push(s.x2 + ox, s.y2 + oy);
    else if (s.tx != null) PTS.push(s.tx + ox, s.ty + oy);
    else { const a = angleOf(s), L = s.len || s.length || s.range || 90; PTS.push(x + Math.cos(a) * L, y + Math.sin(a) * L); }
    return PTS;
  }

  // ---- signature-weapon shots: the glyph is the flying object (thrown kinds) or the particle and flavour (effect kinds)
  const GK = { kunai: 1.3, dagger: 1.25, spear: 1.35, arrow: 1.3, laser: 1.1, carrot: 1.1, fish: 1.05, rocket: 1.1, football: 1.05, bat: 1.1, molotov: 1.08, lightning: 1.05 };
  const DKC2 = new Map();
  function dk3(col) { let v = DKC2.get(col); if (!v) { v = dk(col, 0.3); DKC2.set(col, v); } return v; }
  function isSigEvo(s, w) { return !!s.evo || (typeof w === 'string' && w.charCodeAt(3) === 101 && w.lastIndexOf('sigevo_', 0) === 0); }
  // rotation in flight by motion type; dir = spin direction
  function gRot(G, st, ang, dir) {
    const m = G.m;
    if (m === 'point') return ang;
    if (m === 'spin') return st * 12 * dir;
    if (m === 'tumble') return st * 4.6 * dir;
    return Math.sin(st * 8) * 0.26;
  }
  function gDraw(ctx, G, x, y, sz, rot) { drawDef(ctx, glyphDef(G), x, y, sz * (GK[G.id] || 1), rot); }
  // short coloured motion trail behind (x,y) heading `ang`: a tapered streak, two puffs and a white speed line.
  // Pre-rendered once per colour (lite = streak only, for many-shot volleys) and drawn with one rotated drawImage.
  const TRAILS = [new Map(), new Map()];
  function trailSprite(col, lite) {
    const M = TRAILS[lite ? 1 : 0];
    let c = M.get(col);
    if (c) return c;
    // 128x64 box: the object sits at (110, 32); 100 px = trail length L
    c = mkCanvas(128, 64); const x = c.getContext('2d');
    x.fillStyle = col; x.globalAlpha = lite ? 0.38 : 0.32;
    x.beginPath(); x.moveTo(110, 32 - 22.6); x.lineTo(10, 32); x.lineTo(110, 32 + 22.6); x.closePath(); x.fill();
    if (!lite) {
      x.globalAlpha = 0.28; x.beginPath(); x.arc(110 - 36.5, 32, 16.5, 0, TAU); x.fill();
      x.globalAlpha = 0.14; x.beginPath(); x.arc(110 - 73, 32, 12, 0, TAU); x.fill();
      x.globalAlpha = 0.55; x.strokeStyle = '#ffffff'; x.lineWidth = 5; x.lineCap = 'round';
      x.beginPath(); x.moveTo(84, 32); x.lineTo(30, 32); x.stroke();
    }
    M.set(col, c);
    return c;
  }
  function gTrail(ctx, x, y, ang, sz, col, ga, evo, lite) {
    const L = sz * (evo ? 1.5 : 1.15), k = L / 100;
    ctx.save(); ctx.translate(x, y); ctx.rotate(ang); ctx.globalAlpha = ga;
    ctx.drawImage(trailSprite(col, lite), -110 * k, -32 * k, 128 * k, 64 * k);
    ctx.restore(); ctx.globalAlpha = ga;
  }
  // trail + glyph under one transform (the hot path for projectile / spread volleys)
  function gFly(ctx, G, x, y, sz, rot, ang, col, ga, evo, lite) {
    const L = sz * (evo ? 1.5 : 1.15), k = L / 100, gs = sz * (GK[G.id] || 1), c = defCanvas(glyphDef(G), gs * devScale(ctx)), full = gs * 1.1875;
    ctx.save(); ctx.translate(x, y); ctx.rotate(ang); ctx.globalAlpha = ga;
    ctx.drawImage(trailSprite(col, lite), -110 * k, -32 * k, 128 * k, 64 * k);
    if (rot !== ang) ctx.rotate(rot - ang);
    ctx.drawImage(c, -full / 2, -full / 2, full, full);
    ctx.restore(); ctx.globalAlpha = ga;
  }
  // evolution sparkle: two twinkles circling the object
  function gSparkle(ctx, x, y, sz, t, ga) {
    for (let i = 0; i < 2; i++) {
      const a = t * 5 + i * Math.PI, k = 0.75 + 0.25 * Math.sin(t * 7 + i * 2);
      ctx.globalAlpha = ga * 0.95; drawDefK(ctx, TWINKLE_D, x + Math.cos(a) * sz * 0.62, y + Math.sin(a) * sz * 0.5, sz * 0.36, k, 0);
    }
    ctx.globalAlpha = ga;
  }
  function gZoneTex(G) { const l = G.land; return G.id === 'web' ? 'web' : l === 'fire' ? 'fire' : l === 'ice' ? 'ice' : l === 'zap' ? 'zap' : 'goo'; }

  function drawGlyphShot(ctx, s, x, y, t, kind, w, G, G2, col, evo) {
    const ga = ctx.globalAlpha, r = s.r || 8, pr = progress(s), ang = angleOf(s), st = spin(s, t);
    const dir = ((s.i | 0) & 1) ? -1 : 1, E = evo ? 1.22 : 1;
    switch (kind) {
      case 'projectile': case 'spread': {
        const sz = Math.min(38, Math.max(kind === 'spread' ? 20 : 22, r * 2.8)) * E;
        if (evo) drawGlow(ctx, col, x, y, sz * 1.05, 0.85);
        const lite = kind === 'spread';
        gFly(ctx, G, x, y, sz, gRot(G, st, ang, s.vx < 0 ? -1 : 1), ang, col, ga, evo, lite);
        if (evo && (!lite || (((s.vx * 7 + s.vy * 3) | 0) & 1) === 0)) gSparkle(ctx, x, y, sz, t + (s.i | 0), ga);
        break;
      }
      case 'orbit': {
        const sz = Math.min(40, Math.max(22, r * 2.25)) * E, L = s.len || 60, cx = x - Math.cos(ang) * L, cy = y - Math.sin(ang) * L;
        drawGlow(ctx, col, x, y, sz * 0.95, evo ? 0.9 : 0.5);
        ctx.fillStyle = col;
        for (let i = 1; i <= 3; i++) { const a = ang - i * 0.16; ctx.globalAlpha = ga * (0.42 - i * 0.11); ctx.beginPath(); ctx.arc(cx + Math.cos(a) * L, cy + Math.sin(a) * L, sz * (0.26 - i * 0.04), 0, TAU); ctx.fill(); }
        ctx.globalAlpha = ga;
        gDraw(ctx, G, x, y, sz, G.m === 'point' ? ang + Math.PI / 2 : G.m === 'wob' ? Math.sin(st * 6 + s.i) * 0.25 : st * (G.m === 'spin' ? 9 : 3.5));
        if (evo) gSparkle(ctx, x, y, sz, t + (s.i | 0) * 1.3, ga);
        break;
      }
      case 'boomerang': {
        const sz = Math.min(42, Math.max(26, r * 2.1)) * E, rot = G.m === 'wob' ? Math.sin(st * 10 + (s.i | 0)) * 0.35 : st * 14 * dir;
        const va = (s.vx || s.vy) ? Math.atan2(s.vy, s.vx) : ang;
        gTrail(ctx, x, y, va, sz * 0.9, col, ga, evo);
        if (G.m !== 'wob') for (let i = 1, n = evo ? 2 : 1; i <= n; i++) { ctx.globalAlpha = ga * (0.24 - i * 0.07); gDraw(ctx, G, x, y, sz, rot - i * 0.5 * dir); }
        ctx.globalAlpha = ga;
        if (evo) drawGlow(ctx, col, x, y, sz * 0.9, 0.7);
        gDraw(ctx, G, x, y, sz, rot);
        break;
      }
      case 'lob': {
        const sz = Math.max(24, Math.min(36, r * 0.6 + 16)) * E, H = 80;
        const z = s.z != null ? s.z : Math.sin(Math.PI * pr) * H, ox = x - s.x, oy = y - s.y;
        const sx = s.sx + ox, sy = s.sy + oy, dx = (s.tx + ox) - sx, dy = (s.ty + oy) - sy;
        // landing marker
        if (pr < 0.92 && (s.tx || s.ty)) {
          ctx.globalAlpha = ga * (0.25 + 0.35 * pr); ctx.strokeStyle = col; ctx.lineWidth = 2; ctx.setLineDash(DASH_RAIN);
          ctx.beginPath(); ctx.ellipse(sx + dx, sy + dy, r * 0.55, r * 0.3, 0, 0, TAU); ctx.stroke(); ctx.setLineDash(NODASH);
        }
        ctx.globalAlpha = ga * 0.28; ctx.fillStyle = '#000'; ctx.beginPath(); ctx.ellipse(x, y, sz * 0.42 / (1 + z / 110), sz * 0.16 / (1 + z / 110), 0, 0, TAU); ctx.fill();
        // trail along the arc
        ctx.fillStyle = col;
        for (let i = 1; i <= 4; i++) {
          const p = pr - i * 0.075; if (p <= 0) break;
          ctx.globalAlpha = ga * (0.6 - i * 0.12);
          ctx.beginPath(); ctx.arc(sx + dx * p, sy + dy * p - Math.sin(Math.PI * p) * H - sz * 0.2, sz * (0.3 - i * 0.05), 0, TAU); ctx.fill();
        }
        ctx.globalAlpha = ga;
        const gy = y - z - sz * 0.2;
        if (evo) drawGlow(ctx, col, x, gy, sz, 0.8);
        const rot = G.m === 'point' ? Math.atan2(dy - Math.PI * H * Math.cos(Math.PI * pr), dx) : G.m === 'wob' ? Math.sin(st * 7) * 0.35 : st * (G.m === 'spin' ? 10 : 6) * (dx < 0 ? -1 : 1);
        gDraw(ctx, G, x, gy, sz, rot);
        if (evo) gSparkle(ctx, x, gy, sz, t, ga);
        break;
      }
      case 'rain': {
        const sz = Math.max(24, Math.min(38, r * 0.75 + 10)) * E, z = s.z != null ? s.z : Math.max(0, 1 - pr) * 240, k = 1 - Math.min(1, z / 240);
        ctx.globalAlpha = ga * (0.12 + 0.25 * k); ctx.fillStyle = '#000'; ctx.beginPath(); ctx.ellipse(x, y, r * (0.4 + 0.6 * k), r * (0.4 + 0.6 * k) * 0.5, 0, 0, TAU); ctx.fill();
        ctx.globalAlpha = ga * 0.65; ctx.strokeStyle = col; ctx.lineWidth = 2; ctx.setLineDash(DASH_RAIN); ctx.beginPath(); ctx.ellipse(x, y, r, r * 0.5, 0, 0, TAU); ctx.stroke(); ctx.setLineDash(NODASH);
        const gy = y - z;
        gTrail(ctx, x, gy, Math.PI / 2, sz, col, ga, evo);
        if (evo) drawGlow(ctx, col, x, gy, sz, 0.8);
        gDraw(ctx, G, x, gy, sz, G.m === 'point' ? Math.PI / 2 : G.m === 'wob' ? Math.sin(st * 6) * 0.3 : st * 5 * dir);
        if (evo) gSparkle(ctx, x, gy, sz, t, ga);
        break;
      }
      case 'mine': {
        const sz = Math.max(22, Math.min(34, r * 1.9)) * E;
        const armed = typeof s.armed === 'boolean' ? s.armed : typeof s.armed === 'number' ? s.armed <= 0 : (s.t || 0) > 0.4;
        const ph = (s.x || 0) * 0.37, bob = armed ? Math.sin(t * 3 + ph) * 1.6 : 0;
        ctx.globalAlpha = ga * 0.26; ctx.fillStyle = '#000'; ctx.beginPath(); ctx.ellipse(x, y + sz * 0.36, sz * 0.36, sz * 0.12, 0, 0, TAU); ctx.fill();
        if (armed) {
          ctx.globalAlpha = ga * (0.22 + 0.12 * Math.sin(t * 5 + ph)); ctx.fillStyle = col; ctx.beginPath(); ctx.ellipse(x, y + sz * 0.3, sz * 0.62, sz * 0.24, 0, 0, TAU); ctx.fill();
          ctx.globalAlpha = ga * 0.55; ctx.strokeStyle = col; ctx.lineWidth = 2; ctx.setLineDash(DASH_MINE); ctx.beginPath(); ctx.arc(x, y, Math.min(42, Math.max(r + 6, sz * 0.78)), 0, TAU); ctx.stroke(); ctx.setLineDash(NODASH);
        }
        ctx.globalAlpha = ga;
        if (evo) drawGlow(ctx, col, x, y, sz * 0.95, 0.75);
        gDraw(ctx, G, x, y - bob, sz, G.m === 'point' ? Math.sin(ph) * 0.8 - 0.4 : Math.sin(ph) * 0.35 + (armed && G.m === 'wob' ? Math.sin(t * 4 + ph) * 0.15 : 0));
        if (armed && Math.sin(t * 6 + ph) > 0.2) { drawGlow(ctx, '#ff3b3b', x + sz * 0.3, y - sz * 0.42 - bob, 7, 1); ctx.fillStyle = '#ff3b3b'; ctx.beginPath(); ctx.arc(x + sz * 0.3, y - sz * 0.42 - bob, 2.4, 0, TAU); ctx.fill(); }
        if (evo) gSparkle(ctx, x, y - bob, sz, t + ph, ga);
        break;
      }
      case 'aura': {
        const R0 = r, pulse = 1 + Math.sin(t * 5) * 0.025;
        ctx.drawImage(fieldSprite('aura', w, col), x - R0 * pulse, y - R0 * pulse, 2 * R0 * pulse, 2 * R0 * pulse);
        ctx.save(); ctx.globalAlpha = ga * 0.75; ctx.strokeStyle = lt3(col); ctx.lineWidth = evo ? 3 : 2.4; ctx.setLineDash(DASH_AURA); ctx.lineDashOffset = -t * 40;
        ctx.beginPath(); ctx.arc(x, y, R0 * 0.94, 0, TAU); ctx.stroke(); ctx.restore();
        const n = (R0 > 90 ? 6 : 4) + (evo ? 2 : 0), sz = evo ? 23 : 20;
        for (let i = 0; i < n; i++) {
          const a = t * 0.9 * (evo ? 1.3 : 1) + i * TAU / n, d = R0 * (0.62 + 0.12 * Math.sin(t * 2 + i)), Gi = G2 && (i & 1) ? G2 : G;
          const px = x + Math.cos(a) * d, py = y + Math.sin(a) * d;
          if (evo) drawGlow(ctx, col, px, py, sz * 0.7, 0.6);
          gDraw(ctx, Gi, px, py, sz, Gi.m === 'point' ? a + Math.PI / 2 : Gi.m === 'spin' ? t * 3 + i : Math.sin(t * 3 + i) * 0.25);
        }
        break;
      }
      case 'nova': {
        const maxR = s.maxR || s.radius || 120;
        const rad = s.maxR ? s.r : (pr ? maxR * (0.15 + 0.85 * Math.sqrt(pr)) : r);
        if (rad < 3) break;
        const a = s.maxR ? Math.max(0, 1 - rad / maxR) * 0.85 + 0.15 : (pr ? 1 - pr : 1);
        for (let ri = 0, rn = evo ? 3 : 1; ri < rn; ri++) {
          const rc = ri === 0 ? col : ri === 1 ? lt3(col) : '#ffffff', rr0 = rad * NOVA_OFF[ri];
          ctx.globalAlpha = ga * a * 0.22; ctx.fillStyle = rc; ctx.beginPath(); ctx.arc(x, y, rr0, 0, TAU); ctx.fill();
          ctx.globalAlpha = ga * a; ctx.lineWidth = 10 * a + 4; ctx.strokeStyle = OL; ctx.stroke();
          ctx.lineWidth = 10 * a + 1.6; ctx.strokeStyle = rc; ctx.stroke();
          ctx.lineWidth = 2; ctx.strokeStyle = '#ffffff'; ctx.beginPath(); ctx.arc(x, y, Math.max(1, rr0 - 2), 0, TAU); ctx.stroke();
        }
        const q = s.maxR ? rad / maxR : pr, n = evo ? 10 : 8, sz = evo ? 21 : 18;
        ctx.globalAlpha = ga * a;
        for (let i = 0; i < n; i++) {
          const an = i / n * TAU + q * 1.5, Gi = G2 && (i & 1) ? G2 : G;
          gDraw(ctx, Gi, x + Math.cos(an) * rad, y + Math.sin(an) * rad, sz, Gi.m === 'point' ? an : Gi.m === 'wob' ? Math.sin(q * 12 + i) * 0.3 : an + q * 6);
        }
        if (q < 0.4) { const k = q / 0.4; ctx.globalAlpha = ga * (1 - k); drawDefK(ctx, glyphDef(G), x, y - 26 - k * 10, (evo ? 34 : 28) * (GK[G.id] || 1), 0.7 + 0.5 * Math.sin(Math.min(1, k * 2.5) * Math.PI / 2), Math.sin(t * 9) * 0.15); }
        ctx.globalAlpha = ga;
        break;
      }
      case 'zone': {
        if (s.fire && (G2 || G).land === 'fire') { drawFire(ctx, x, y, r, pr, t, s.t || 0); if (G2) { ctx.globalAlpha = ga * 0.9; gDraw(ctx, G2, x, y - r * 0.15 + Math.sin(t * 4) * 2, Math.max(16, r * 0.4), Math.sin(t * 3) * 0.2); } break; }
        const Gz = s.fire && G2 ? G2 : G;
        if (Gz !== G) col = Gz.c;   // a non-fire glyph2 puddle (water, potion...) takes the glyph's own colour
        const fade = pr > 0.85 ? (1 - pr) / 0.15 : Math.min(1, (s.t || 0) / 0.15 + 0.2);
        const wob = 1 + Math.sin(t * 4 + x * 0.05) * 0.03;
        ctx.globalAlpha = ga * Math.max(0, fade);
        ctx.drawImage(fieldSprite(s.fire ? 'zonef' : 'zone', w, col, gZoneTex(Gz)), x - r * wob, y - r * 0.95 / wob, 2 * r * wob, 1.9 * r / wob);
        if (evo) drawGlow(ctx, col, x, y, r * 0.8, 0.5);
        const n = (r > 70 ? 4 : 3) + (evo ? 1 : 0), sz = Math.max(16, Math.min(30, r * 0.4)) * (evo ? 1.12 : 1);
        for (let i = 0; i < n; i++) {
          const a = i * 2.1 + 0.6 + (evo ? t * 0.6 : 0), d = r * 0.45;
          gDraw(ctx, Gz, x + Math.cos(a) * d, y + Math.sin(a) * d * 0.8 + Math.sin(t * 3 + i) * 1.6, sz, Gz.m === 'spin' ? t * 2 + i : Math.sin(t * 2 + i * 1.7) * 0.3);
        }
        ctx.globalAlpha = ga;
        break;
      }
      case 'chain': {
        const pts = chainPoints(s, x, y), a = 1 - pr * pr;
        lightning(ctx, pts, evo ? lt3(col) : col, evo ? 4.4 : 3.2, (Math.floor(t * 24) * 7919 + (s.id | 0)) >>> 0, a);
        for (let i = 2; i < pts.length; i += 2) {
          const last = i === pts.length - 2;
          ctx.globalAlpha = ga * a; drawGlow(ctx, col, pts[i], pts[i + 1], 14, 0.9);
          gDraw(ctx, G, pts[i], pts[i + 1] - 4, (last ? 24 : 17) * E, G.m === 'point' ? Math.atan2(pts[i + 1] - pts[i - 1], pts[i] - pts[i - 2]) : Math.sin(t * 10 + i) * 0.3);
        }
        ctx.globalAlpha = ga;
        break;
      }
      case 'beam': {
        const L = s.len || s.length || 250, W = s.wid || s.width || 12, a = pr ? Math.max(0, 1 - pr * pr) : 1;
        const c = Math.cos(ang), sn = Math.sin(ang), ex = x + c * L, ey = y + sn * L;
        ctx.save(); ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(ex, ey);
        ctx.globalAlpha = ga * a * (evo ? 0.3 : 0.22); ctx.strokeStyle = col; ctx.lineWidth = W * (evo ? 2 : 1.6); ctx.stroke();
        ctx.globalAlpha = ga * a; ctx.strokeStyle = OL; ctx.lineWidth = W * 0.8 + 2.4; ctx.stroke();
        ctx.strokeStyle = col; ctx.lineWidth = W * 0.8; ctx.stroke();
        ctx.strokeStyle = evo ? lt3(col) : '#ffffff'; ctx.lineWidth = Math.max(1.4, W * 0.3); ctx.stroke();
        ctx.restore();
        const n = evo ? 4 : 3, sz = Math.max(16, Math.min(28, W * 0.9 + 10)) * E;
        for (let i = 0; i < n; i++) {
          const f = (t * 1.3 + i / n) % 1, d = 18 + f * (L - 30);
          ctx.globalAlpha = ga * a * Math.min(1, f * 5, (1 - f) * 5);
          gDraw(ctx, G, x + c * d, y + sn * d, sz, G.m === 'point' ? ang : G.m === 'wob' ? Math.sin(t * 8 + i) * 0.3 : t * 8 + i);
        }
        ctx.globalAlpha = ga * a;
        drawGlow(ctx, col, ex, ey, W * 2.4 + 8, 1);
        gDraw(ctx, G2 || G, ex, ey, (W * 1.4 + 16) * E, (G2 || G).m === 'point' ? ang : t * 6);
        drawGlow(ctx, '#ffffff', x, y, W * 1.3, 0.8);
        ctx.globalAlpha = ga;
        break;
      }
      case 'whip': {
        const L = s.len || s.length || 115, W = s.wid || s.width || 34, a = Math.max(0, 1 - pr);
        const dirAng = (s.dir != null && s.ang == null && s.angle == null) ? (s.dir < 0 ? Math.PI : 0) : ang;
        ctx.save(); ctx.translate(x, y); ctx.rotate(dirAng);
        const sweep = 0.25 + 0.75 * Math.min(1, pr * 2.2);
        ctx.globalAlpha = ga * a * 0.9;
        ctx.beginPath(); ctx.moveTo(8, -W * 0.5 * (1 - sweep)); ctx.quadraticCurveTo(L * 0.55, -W * 1.05, L, -W * 0.15); ctx.quadraticCurveTo(L * 0.6, W * 0.1, 8, W * 0.35); ctx.closePath();
        ctx.fillStyle = lt3(col); ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = OL; ctx.stroke();
        ctx.beginPath(); ctx.moveTo(16, -W * 0.05); ctx.quadraticCurveTo(L * 0.55, -W * 0.7, L * 0.92, -W * 0.18);
        ctx.strokeStyle = evo ? dk3(col) : col; ctx.lineWidth = 5; ctx.stroke(); ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.6; ctx.stroke();
        ctx.restore();
        const sz = (evo ? 32 : 27), cd = Math.cos(dirAng), sd = Math.sin(dirAng);
        // little copies of the glyph along the swoosh, then the big one at the tip
        for (let i = 1; i <= 2; i++) {
          const f = 0.25 + i * 0.22, u = 1 - f;   // along the swoosh's centre curve
          const lx = u * u * 16 + 2 * u * f * L * 0.55 + f * f * L * 0.92, ly = u * u * -W * 0.05 + 2 * u * f * -W * 0.7 + f * f * -W * 0.18;
          ctx.globalAlpha = ga * Math.min(1, a * 1.3) * 0.8; gDraw(ctx, G, x + cd * lx - sd * ly, y + sd * lx + cd * ly, sz * (0.5 + i * 0.08), dirAng + (G.m === 'point' ? -0.4 : st * 10));
        }
        const tx = x + cd * L * 0.98 - sd * -W * 0.2, ty = y + sd * L * 0.98 + cd * -W * 0.2;
        ctx.globalAlpha = ga * Math.min(1, a * 1.6);
        if (evo) drawGlow(ctx, col, tx, ty, sz, 0.9);
        gDraw(ctx, G, tx, ty, sz, G.m === 'point' ? dirAng + 0.3 : dirAng + st * 8);
        if (evo) gSparkle(ctx, tx, ty, sz, t, ga * a);
        ctx.globalAlpha = ga;
        break;
      }
      case 'summon': {
        const sz = Math.min(44, Math.max(26, r * 3)) * (evo ? 1.15 : 1), hop = Math.abs(Math.sin(st * 9 + (s.i | 0))) * 5;
        const flip = (s.vx || Math.cos(ang)) < 0;
        ctx.globalAlpha = ga * 0.3; ctx.fillStyle = '#000'; ctx.beginPath(); ctx.ellipse(x, y + sz * 0.42, sz * 0.32 * (1 - hop * 0.03), sz * 0.1, 0, 0, TAU); ctx.fill(); ctx.globalAlpha = ga;
        if (evo) drawGlow(ctx, col, x, y - hop, sz * 0.85, 0.75);
        const rot = G.m === 'point' ? 0 : Math.sin(st * 9 + (s.i | 0)) * 0.14;
        if (flip) { ctx.save(); ctx.translate(x, 0); ctx.scale(-1, 1); gDraw(ctx, G, 0, y - hop, sz, rot); ctx.restore(); }
        else gDraw(ctx, G, x, y - hop, sz, rot);
        if (evo) gSparkle(ctx, x, y - hop, sz, t + (s.i | 0), ga);
        break;
      }
      default:
        drawGlow(ctx, col, x, y, r * 2.2, 0.8);
        gDraw(ctx, G, x, y, Math.max(20, r * 2.6), st * 4);
    }
    ctx.globalAlpha = ga;
  }

  // landing / explosion flavour (glyph2, or the glyph's own style): q = 0..1. Used by the run screen for lob/rain/mine booms.
  function drawLanding(ctx, glyph, x, y, r, q, col, evo, t) {
    const G = GL[glyph] || GL.star, ga = ctx.globalAlpha, land = G.land, a = Math.max(0, 1 - q);
    col = col || G.c; r = Math.max(22, Math.min(64, r || 50)) * (evo ? 1.12 : 1); t = t || 0;
    const e = 1 - (1 - Math.min(1, q * 1.8)) * (1 - Math.min(1, q * 1.8));   // ease-out
    if (land === 'fire') {
      ctx.globalAlpha = ga * a; ctx.drawImage(fieldSprite('fire', 'fire', '#ff6a00'), x - r * (0.6 + 0.4 * e), y - r * 0.55 * (0.6 + 0.4 * e), 2 * r * (0.6 + 0.4 * e), 1.1 * r * (0.6 + 0.4 * e));
      for (let i = 0; i < 5; i++) { const an = i * 1.26 + 0.3, d = r * (0.18 + 0.4 * e) * (0.6 + 0.4 * ((i * 7) % 3) / 2), k = (0.7 + 0.3 * Math.sin(t * 12 + i)) * (1 - q * 0.6); drawDefK(ctx, FLAME_D, x + Math.cos(an) * d, y + Math.sin(an) * d * 0.55 - 10 * k, 24, k, Math.sin(t * 9 + i) * 0.15); }
    } else if (land === 'boom') {
      ctx.globalAlpha = ga * 0.85; drawBoom(ctx, x, y, r * 0.72, q, col); ctx.globalAlpha = ga;
    } else if (land === 'splat' || land === 'goo') {
      ctx.globalAlpha = ga * a * 0.9; ctx.fillStyle = land === 'goo' ? col : lt3(col);
      ctx.beginPath();
      for (let i = 0; i <= 16; i++) { const an = i / 16 * TAU, rr0 = r * (0.35 + 0.45 * e) * (0.78 + 0.22 * ((i * 5) % 3) / 2); ctx.lineTo(x + Math.cos(an) * rr0, y + Math.sin(an) * rr0 * 0.6); }
      ctx.closePath(); ctx.fill(); ctx.lineWidth = 2.4; ctx.strokeStyle = OL; ctx.stroke();
      ctx.globalAlpha = ga * a * 0.6; ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.ellipse(x - r * 0.15 * e, y - r * 0.1 * e, r * 0.18 * e + 1, r * 0.08 * e + 1, -0.3, 0, TAU); ctx.fill();
      ctx.fillStyle = land === 'goo' ? col : lt3(col);
      for (let i = 0; i < 6; i++) { const an = i * 1.05 + 0.4, d = r * (0.3 + 0.75 * e); ctx.globalAlpha = ga * a; ctx.beginPath(); ctx.arc(x + Math.cos(an) * d, y + Math.sin(an) * d * 0.6 - Math.sin(e * Math.PI) * 14, 4 + (i % 3), 0, TAU); ctx.fill(); ctx.lineWidth = 1.6; ctx.stroke(); }
    } else if (land === 'ice') {
      ctx.globalAlpha = ga * a * 0.5; ctx.strokeStyle = '#bdf2ff'; ctx.lineWidth = 6 * a + 1; ctx.beginPath(); ctx.ellipse(x, y, r * e, r * e * 0.65, 0, 0, TAU); ctx.stroke();
      for (let i = 0; i < 6; i++) { const an = i / 6 * TAU + 0.3, d = r * 0.75 * e; ctx.globalAlpha = ga * a; drawDef(ctx, FXS.shard, x + Math.cos(an) * d, y + Math.sin(an) * d * 0.65, 16, an + Math.PI / 2); }
    } else if (land === 'zap') {
      ctx.globalAlpha = ga * a; ctx.lineCap = 'round';
      for (let i = 0; i < 6; i++) {
        const an = i / 6 * TAU + Math.floor(t * 20) * 0.37, d = r * (0.3 + 0.6 * e);
        ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(an + 0.3) * d * 0.5, y + Math.sin(an + 0.3) * d * 0.35); ctx.lineTo(x + Math.cos(an) * d, y + Math.sin(an) * d * 0.65);
        ctx.strokeStyle = OL; ctx.lineWidth = 5.4; ctx.stroke(); ctx.strokeStyle = col; ctx.lineWidth = 3; ctx.stroke(); ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.2; ctx.stroke();
      }
      drawGlow(ctx, col, x, y, r * 0.7, 1);
    } else { // poof, sparkle
      ctx.globalAlpha = ga * a * 0.6; ctx.strokeStyle = land === 'sparkle' ? col : '#ffffff'; ctx.lineWidth = 7 * a + 1; ctx.beginPath(); ctx.ellipse(x, y, r * (0.3 + 0.7 * e), r * (0.3 + 0.7 * e) * 0.65, 0, 0, TAU); ctx.stroke();
      for (let i = 0; i < 6; i++) {
        const an = i / 6 * TAU + 0.5, d = r * (0.2 + 0.6 * e);
        ctx.globalAlpha = ga * a;
        if (land === 'sparkle') drawDefK(ctx, TWINKLE_D, x + Math.cos(an) * d, y + Math.sin(an) * d * 0.65, 14, 1 - q * 0.5, 0);
        else drawDefK(ctx, FXS.cloud, x + Math.cos(an) * d, y + Math.sin(an) * d * 0.65 - 6, 20, 1 - q * 0.4, 0);
      }
    }
    // the glyph itself pops at the centre, and small copies fly out
    const pk = q < 0.25 ? q / 0.25 : 1;
    ctx.globalAlpha = ga * Math.min(1, a * 1.6);
    drawDefK(ctx, glyphDef(G), x, y - 8 - e * 16, evo ? 36 : 30, (0.5 + 0.6 * pk) * (1 - q * 0.3), Math.sin(q * 8) * 0.3);
    for (let i = 0; i < (evo ? 5 : 3); i++) {
      const an = -Math.PI / 2 + (i - (evo ? 2 : 1)) * 0.9, d = r * 0.75 * e;
      ctx.globalAlpha = ga * a;
      drawDef(ctx, glyphDef(G), x + Math.cos(an) * d, y - 10 + Math.sin(an) * d * 0.6 + q * q * 30, 15, q * 9 * (i & 1 ? 1 : -1));
    }
    ctx.globalAlpha = ga;
  }

  // draw shot `s` with its world position already mapped to screen point (x, y); t = run time (seconds)
  function drawShot(ctx, s, x, y, t) {
    if (!s) return;
    t = t || 0;
    const w = s.weapon || s.id || '', kind = s.kind || (w && findDef(w) && findDef(w).kind) || 'projectile';
    if (s.glyph && kind !== 'eshot') {
      const G = GL[s.glyph] || GL.star, G2 = (s.glyph2 && GL[s.glyph2]) || null;
      drawGlyphShot(ctx, s, x, y, t, kind, w, G, G2, (typeof s.color === 'string' && s.color) || G.c, isSigEvo(s, w));
      return;
    }
    const base = w ? resolve(w).base : '', evo = s.evo != null ? !!s.evo : isEvo(w), col = (typeof s.color === 'string' && s.color) || shotColor(w, kind);
    const r = s.r || 8, pr = progress(s), ang = angleOf(s), st = spin(s, t);
    const ga = ctx.globalAlpha;
    switch (kind) {
      case 'projectile': case 'spread': {
        if (base === 'paper_planes') {
          for (let i = 1; i <= 3; i++) { ctx.globalAlpha = ga * (0.32 - i * 0.08); ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(x - Math.cos(ang) * i * 7, y - Math.sin(ang) * i * 7, 2.6 - i * 0.5, 0, TAU); ctx.fill(); }
          ctx.globalAlpha = ga;
          drawSh(ctx, evo ? 'planeEvo' : 'plane', x, y, Math.max(18, r * 3.2) * (evo ? 1.15 : 1), ang);
        } else if (base === 'confetti_cannon') {
          const h = (Math.abs(Math.round((s.vx || 0) * 13 + (s.vy || 0) * 7)) + (s.i || 0)) % CONF.length;
          ctx.globalAlpha = ga * 0.5; ctx.strokeStyle = CONF[(h + 2) % CONF.length]; ctx.lineWidth = 2; ctx.lineCap = 'round';
          ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x - Math.cos(ang) * 8 + Math.sin(st * 20) * 3, y - Math.sin(ang) * 8, x - Math.cos(ang) * 16, y - Math.sin(ang) * 16); ctx.stroke();
          ctx.globalAlpha = ga;
          const isStar = evo && (h & 1);
          drawDef(ctx, isStar ? CONF_STAR_D[h] : CONF_D[h], x, y, Math.max(12, r * 2.2) * (isStar ? 1.3 : 1), st * 12 + h);
        } else if (base === 'dodgeball' || kind === 'projectile') {
          const big = Math.max(14, r * 2.4) * (evo ? 1.1 : 1);
          if (evo) drawGlow(ctx, '#ff8a2b', x - Math.cos(ang) * big * 0.3, y - Math.sin(ang) * big * 0.3, big * 1.1, 0.9);
          for (let i = 1; i <= 3; i++) { ctx.globalAlpha = ga * (0.3 - i * 0.07); ctx.fillStyle = evo ? '#ffb02e' : '#ffffff'; ctx.beginPath(); ctx.arc(x - Math.cos(ang) * i * big * 0.28, y - Math.sin(ang) * i * big * 0.28, big * (0.4 - i * 0.06), 0, TAU); ctx.fill(); }
          ctx.globalAlpha = ga;
          if (base === 'dodgeball' || !base) drawSh(ctx, evo ? 'ballEvo' : 'ball', x, y, big, st * 10);
          else drawDef(ctx, iconDef(base, true), x, y, big * 1.2, st * 6);
        } else {
          const h = Math.abs(Math.round((s.vx || 0) * 13 + (s.vy || 0) * 7)) % CONF.length;
          drawDef(ctx, CONF_D[h], x, y, Math.max(12, r * 2.2), st * 12 + h);
        }
        break;
      }
      case 'orbit': {
        const sz = Math.max(18, r * 2.6);
        drawGlow(ctx, evo ? '#ffd34d' : col, x, y, sz * 0.95, evo ? 0.9 : 0.55);
        drawSh(ctx, 'ramen', x, y, sz, Math.sin(st * 6) * 0.25);
        if (evo) { ctx.globalAlpha = ga * 0.9; ctx.strokeStyle = '#ffd34d'; ctx.lineWidth = 2.4; ctx.beginPath(); ctx.ellipse(x, y - sz * 0.52, sz * 0.32, sz * 0.1, 0, 0, TAU); ctx.stroke(); ctx.globalAlpha = ga; }
        break;
      }
      case 'aura': {
        const R0 = r, pulse = 1 + Math.sin(t * 5) * 0.025;
        ctx.drawImage(fieldSprite('aura', w, col), x - R0 * pulse, y - R0 * pulse, 2 * R0 * pulse, 2 * R0 * pulse);
        ctx.save(); ctx.globalAlpha = ga * 0.75; ctx.strokeStyle = lt3(col); ctx.lineWidth = 2.4; ctx.setLineDash(DASH_AURA); ctx.lineDashOffset = -t * 40;
        ctx.beginPath(); ctx.arc(x, y, R0 * 0.94, 0, TAU); ctx.stroke(); ctx.restore();
        const n = R0 > 90 ? 6 : 4;
        for (let i = 0; i < n; i++) {
          const a = t * 0.9 + i * TAU / n, d = R0 * (0.62 + 0.12 * Math.sin(t * 2 + i));
          drawSh(ctx, evo ? 'smiley' : 'cloud', x + Math.cos(a) * d, y + Math.sin(a) * d, evo ? 18 : 21, Math.sin(t * 3 + i) * 0.2);
        }
        break;
      }
      case 'zone': {
        if (s.fire) { drawFire(ctx, x, y, r, pr, t, s.t || 0); break; }
        const fade = pr > 0.85 ? (1 - pr) / 0.15 : Math.min(1, (s.t || 0) / 0.15 + 0.2);
        const wob = 1 + Math.sin(t * 4 + x * 0.05) * 0.03;
        ctx.globalAlpha = ga * Math.max(0, fade);
        ctx.drawImage(fieldSprite('zone', w, col), x - r * wob, y - r * 0.95 / wob, 2 * r * wob, 1.9 * r / wob);
        const n = r > 70 ? 4 : 3;
        for (let i = 0; i < n; i++) { const a = i * 2.1 + 0.6, d = r * 0.45; drawSh(ctx, 'envelope', x + Math.cos(a) * d, y + Math.sin(a) * d * 0.8 + Math.sin(t * 3 + i) * 1.5, Math.max(12, r * 0.38), Math.sin(i * 1.7) * 0.5); }
        ctx.globalAlpha = ga;
        break;
      }
      case 'chain': {
        const pts = chainPoints(s, x, y), a = 1 - pr * pr;
        lightning(ctx, pts, evo ? '#a0f0ff' : col, evo ? 4.2 : 3.2, (Math.floor(t * 24) * 7919 + (s.id | 0)) >>> 0, a);
        for (let i = 2; i < pts.length; i += 2) { ctx.globalAlpha = ga * a; drawGlow(ctx, '#ffffff', pts[i], pts[i + 1], 12, 0.9); }
        ctx.globalAlpha = ga * a;
        drawDef(ctx, SPARK_D, pts[pts.length - 2], pts[pts.length - 1], 16, t * 8);
        ctx.globalAlpha = ga;
        break;
      }
      case 'boomerang': {
        const sz = Math.max(24, r * 2.2) * (evo ? 1.1 : 1);
        if (evo) for (let i = 1; i <= 2; i++) { ctx.globalAlpha = ga * 0.25; drawSh(ctx, 'wrench', x, y, sz, st * 14 - i * 0.45); }
        ctx.globalAlpha = ga;
        drawSh(ctx, 'wrench', x, y, sz, st * 14);
        break;
      }
      case 'lob': {
        const H = s.arc || s.height || 70;
        const z = s.z != null ? s.z : s.h != null ? s.h : Math.sin(Math.PI * pr) * H;
        if (s.boom || s.exploded || s.phase === 'boom') { drawBoom(ctx, x, y, s.radius || r, s.bp != null ? s.bp : pr, evo ? '#ff6a00' : '#ff8a2b'); break; }
        const sz = Math.max(20, Math.min(34, r * 0.6 + 14)) * (evo ? 1.15 : 1);
        ctx.globalAlpha = ga * 0.28; ctx.fillStyle = '#000'; ctx.beginPath(); ctx.ellipse(x, y, sz * 0.45 / (1 + z / 120), sz * 0.18 / (1 + z / 120), 0, 0, TAU); ctx.fill();
        ctx.globalAlpha = ga;
        drawSh(ctx, 'barrel', x, y - z - sz * 0.2, sz, st * 7);
        if (evo) drawGlow(ctx, '#ff6a00', x, y - z - sz * 0.2, sz * 0.9, 0.6);
        break;
      }
      case 'beam': {
        const L = s.len || s.length || 250, W = s.wid || s.width || 12, a = pr ? Math.max(0, 1 - pr * pr) : 1;
        const c = Math.cos(ang), sn = Math.sin(ang), ex = x + c * L, ey = y + sn * L;
        const bc = evo ? '#ff0040' : col;
        ctx.save(); ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(ex, ey);
        ctx.globalAlpha = ga * a * 0.22; ctx.strokeStyle = bc; ctx.lineWidth = W * 1.6; ctx.stroke();
        ctx.globalAlpha = ga * a; ctx.strokeStyle = OL; ctx.lineWidth = W * 0.8 + 2.4; ctx.stroke();
        ctx.strokeStyle = bc; ctx.lineWidth = W * 0.8; ctx.stroke();
        ctx.strokeStyle = '#ffffff'; ctx.lineWidth = Math.max(1.4, W * 0.3); ctx.stroke();
        ctx.restore();
        ctx.globalAlpha = ga * a;
        drawGlow(ctx, bc, ex, ey, W * 2.4, 1);
        drawDef(ctx, DOT_D, ex, ey, W * 1.8 + 8, t * 6);
        drawGlow(ctx, '#ffffff', x, y, W * 1.3, 0.8);
        ctx.globalAlpha = ga;
        break;
      }
      case 'nova': {
        const maxR = s.maxR || s.radius || 120;
        const rad = s.maxR ? s.r : (pr ? maxR * (0.15 + 0.85 * Math.sqrt(pr)) : r);
        if (rad < 3) break;
        const a = s.maxR ? Math.max(0, 1 - rad / maxR) * 0.85 + 0.15 : (pr ? 1 - pr : 1);
        for (let ri = 0, rn = evo ? 3 : 1; ri < rn; ri++) {
          const rc = evo ? NOVA_COL[ri] : col, rr0 = rad * NOVA_OFF[ri];
          ctx.globalAlpha = ga * a * 0.25; ctx.fillStyle = rc; ctx.beginPath(); ctx.arc(x, y, rr0, 0, TAU); ctx.fill();
          ctx.globalAlpha = ga * a; ctx.lineWidth = 10 * a + 4; ctx.strokeStyle = OL; ctx.stroke();
          ctx.lineWidth = 10 * a + 1.6; ctx.strokeStyle = rc; ctx.stroke();
          ctx.lineWidth = 2; ctx.strokeStyle = '#ffffff'; ctx.beginPath(); ctx.arc(x, y, Math.max(1, rr0 - 2), 0, TAU); ctx.stroke();
        }
        const n = 8;
        const q = s.maxR ? rad / maxR : pr;
        for (let i = 0; i < n; i++) { const an = i / n * TAU + q * 1.5; ctx.globalAlpha = ga * a; drawSh(ctx, 'feather', x + Math.cos(an) * rad, y + Math.sin(an) * rad, 14, an + q * 6); }
        if (q < 0.35) { ctx.globalAlpha = ga * (1 - q / 0.35); drawSh(ctx, 'chickenHead', x, y - 26, 26, Math.sin(t * 30) * 0.2); }
        ctx.globalAlpha = ga;
        break;
      }
      case 'summon': {
        const sz = Math.max(24, r * 3) * (evo ? 1.1 : 1), hop = Math.abs(Math.sin(st * 9)) * 4;
        const flip = (s.vx || Math.cos(ang)) < 0;
        ctx.globalAlpha = ga * 0.3; ctx.fillStyle = '#000'; ctx.beginPath(); ctx.ellipse(x, y + sz * 0.42, sz * 0.32, sz * 0.1, 0, 0, TAU); ctx.fill(); ctx.globalAlpha = ga;
        if (evo) drawGlow(ctx, '#00f5d4', x, y, sz * 0.8, 0.7);
        if (flip) { ctx.save(); ctx.translate(x, 0); ctx.scale(-1, 1); drawSh(ctx, 'intern', 0, y - hop, sz, Math.sin(st * 9) * 0.08); ctx.restore(); }
        else drawSh(ctx, 'intern', x, y - hop, sz, Math.sin(st * 9) * 0.08);
        break;
      }
      case 'whip': {
        const L = s.len || s.length || 115, W = s.wid || s.width || 34, a = Math.max(0, 1 - pr);
        const dirAng = (s.dir != null && s.ang == null && s.angle == null) ? (s.dir < 0 ? Math.PI : 0) : ang;
        ctx.save(); ctx.translate(x, y); ctx.rotate(dirAng);
        const sweep = 0.25 + 0.75 * Math.min(1, pr * 2.2);
        ctx.globalAlpha = ga * a;
        ctx.beginPath();
        ctx.moveTo(8, -W * 0.5 * (1 - sweep));
        ctx.quadraticCurveTo(L * 0.55, -W * 1.05, L, -W * 0.15);
        ctx.quadraticCurveTo(L * 0.6, W * 0.1, 8, W * 0.35);
        ctx.closePath();
        ctx.fillStyle = evo ? 'rgba(255,236,120,0.9)' : 'rgba(255,255,255,0.9)'; ctx.fill();
        ctx.lineWidth = 3; ctx.strokeStyle = OL; ctx.stroke();
        ctx.beginPath(); ctx.moveTo(16, -W * 0.05); ctx.quadraticCurveTo(L * 0.55, -W * 0.7, L * 0.92, -W * 0.18);
        ctx.strokeStyle = evo ? '#ff3df2' : '#6fe3ff'; ctx.lineWidth = 5; ctx.stroke(); ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.6; ctx.stroke();
        ctx.restore();
        const tx = x + Math.cos(dirAng) * L * 0.98 - Math.sin(dirAng) * -W * 0.2, ty = y + Math.sin(dirAng) * L * 0.98 + Math.cos(dirAng) * -W * 0.2;
        ctx.strokeStyle = OL; ctx.lineWidth = 4.4; ctx.beginPath(); ctx.moveTo(x + Math.cos(dirAng) * 10, y + Math.sin(dirAng) * 10); ctx.lineTo(tx, ty); ctx.stroke();
        ctx.strokeStyle = '#8d99a8'; ctx.lineWidth = 2; ctx.stroke();
        drawSh(ctx, 'phone', tx, ty, 24, dirAng + Math.PI / 2);
        if (evo) drawDef(ctx, HEART_D, tx + Math.cos(t * 9) * 10, ty - 14, 12, 0);
        ctx.globalAlpha = ga;
        break;
      }
      case 'rain': {
        const fallEnd = 0.8;
        const z = s.z != null ? s.z : Math.max(0, 1 - pr / fallEnd) * 260;
        const sz = Math.max(22, Math.min(36, r * 0.75 + 8)) * (evo ? 1.15 : 1);
        if (z > 1) {
          const k = 1 - z / 260;
          ctx.globalAlpha = ga * (0.15 + 0.25 * k); ctx.fillStyle = '#000'; ctx.beginPath(); ctx.ellipse(x, y, r * (0.4 + 0.6 * k), r * (0.4 + 0.6 * k) * 0.5, 0, 0, TAU); ctx.fill();
          ctx.globalAlpha = ga * 0.6; ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2; ctx.setLineDash(DASH_RAIN); ctx.beginPath(); ctx.ellipse(x, y, r, r * 0.5, 0, 0, TAU); ctx.stroke(); ctx.setLineDash(NODASH);
          ctx.globalAlpha = ga;
          drawSh(ctx, 'pizza', x, y - z, sz, Math.PI + st * 5);
        } else {
          const q = pr > fallEnd ? (pr - fallEnd) / (1 - fallEnd) : 0;
          drawBoom(ctx, x, y, r, q, evo ? '#ff7b00' : '#ffcf5a', true);
        }
        break;
      }
      case 'mine': {
        const sz = Math.max(22, Math.min(32, r * 0.55)) * (evo ? 1.1 : 1);
        if (s.boom || s.exploded || s.phase === 'boom') { drawBoom(ctx, x, y, s.radius || r, s.bp != null ? s.bp : pr, evo ? '#fff200' : '#ffe135'); break; }
        const armed = typeof s.armed === 'boolean' ? s.armed : typeof s.armed === 'number' ? s.armed <= 0 : (s.t || 0) > 0.4;
        if (armed) { ctx.globalAlpha = ga * (0.18 + 0.1 * Math.sin(t * 6 + x)); ctx.strokeStyle = evo ? '#fff200' : '#ffe135'; ctx.lineWidth = 2; ctx.setLineDash(DASH_MINE); ctx.beginPath(); ctx.arc(x, y, Math.min(40, Math.max(r + 6, sz * 0.75)), 0, TAU); ctx.stroke(); ctx.setLineDash(NODASH); ctx.globalAlpha = ga; }
        drawSh(ctx, evo ? 'peelEvo' : 'peel', x, y, sz, Math.sin((s.x || 0) * 0.37) * 0.5);
        if (armed && Math.sin(t * 8 + x) > 0.3) { ctx.fillStyle = '#ff3b3b'; ctx.beginPath(); ctx.arc(x + sz * 0.05, y - sz * 0.42, 2.4, 0, TAU); ctx.fill(); }
        break;
      }
      case 'eshot': {
        const ec = typeof s.color === 'string' ? s.color : '#ff3d6a', sz = Math.max(10, r * 2.2);
        drawGlow(ctx, ec, x, y, sz * 1.1, 0.9);
        drawDef(ctx, eshotDef(ec), x, y, sz, 0);
        break;
      }
      default:
        drawGlow(ctx, col, x, y, r * 2.2, 0.8);
        drawSh(ctx, 'orb', x, y, Math.max(12, r * 2.2), 0);
    }
    ctx.globalAlpha = ga;
  }
  // burning puddle (lob evolution fire zones)
  function drawFire(ctx, x, y, r, pr, t, age) {
    const ga = ctx.globalAlpha, fade = pr > 0.8 ? (1 - pr) / 0.2 : Math.min(1, age / 0.15 + 0.2);
    ctx.globalAlpha = ga * fade;
    ctx.drawImage(fieldSprite('fire', 'fire', '#ff6a00'), x - r, y - r * 0.9, 2 * r, 1.8 * r);
    const n = r > 50 ? 5 : 4;
    for (let i = 0; i < n; i++) {
      const a = i * 2.4 + 0.4, d = r * (0.15 + 0.13 * i), fx = x + Math.cos(a) * d, fy = y + Math.sin(a) * d * 0.75, k = 0.85 + 0.2 * Math.sin(t * 13 + i * 2.3);
      drawDef(ctx, FLAME_D, fx, fy - 9 * k, 22 * k, Math.sin(t * 9 + i) * 0.12);
    }
    ctx.globalAlpha = ga;
  }
  const FLAME_D = new SDef(flameShape, 1.4);
  function flameShape() { const b = new Bld(); b.add(D`M32 4Q40 18 48 26Q58 38 52 50Q46 60 32 60Q18 60 12 50Q6 38 16 26Q20 34 26 34Q22 20 32 4Z`, '#ff6a2b', { sd: '#d8401a', so: 3 }); b.flat(D`M32 26Q38 36 42 42Q44 52 32 54Q20 52 22 44Q24 38 28 40Q28 32 32 26Z`, '#ffd34d'); b.flat(ell(32, 50, 5, 4), '#fff3a0'); return b.s; }
  // engine fx (boss dash telegraph): { kind:'dash', x, y, ang, len, w, t, life }
  function drawFx(ctx, f, t) {
    if (!f) return;
    if (f.kind === 'dash') {
      const q = Math.min(1, (f.t || 0) / (f.life || 1)), w = Math.max(16, f.w || 40), len = f.len || 200;
      const ga = ctx.globalAlpha;
      ctx.save(); ctx.translate(f.x, f.y); ctx.rotate(f.ang || 0);
      const h = w / 2;
      ctx.beginPath(); ctx.moveTo(h, -h); ctx.lineTo(len - h, -h); ctx.arc(len - h, 0, h, -Math.PI / 2, Math.PI / 2); ctx.lineTo(h, h); ctx.arc(h, 0, h, Math.PI / 2, Math.PI * 1.5); ctx.closePath();
      ctx.globalAlpha = ga * 0.2; ctx.fillStyle = '#ff3d4a'; ctx.fill();
      ctx.save(); ctx.clip(); ctx.globalAlpha = ga * 0.35; ctx.fillRect(0, -h, len * q, w); ctx.restore();
      ctx.globalAlpha = ga * 0.9; ctx.lineWidth = 4.4; ctx.strokeStyle = OL; ctx.stroke(); ctx.lineWidth = 2.4; ctx.strokeStyle = '#ff3d4a'; ctx.setLineDash(DASH_FX); ctx.lineDashOffset = -(t || 0) * 60; ctx.stroke(); ctx.setLineDash(NODASH);
      for (let i = 1; i < 4; i++) { const cx = len * i / 4; ctx.beginPath(); ctx.moveTo(cx - 7, -9); ctx.lineTo(cx + 5, 0); ctx.lineTo(cx - 7, 9); ctx.lineTo(cx - 2, 0); ctx.closePath(); ctx.fillStyle = '#ffffff'; ctx.fill(); ctx.lineWidth = 1.6; ctx.strokeStyle = OL; ctx.stroke(); }
      ctx.restore(); ctx.globalAlpha = ga;
    } else if (f.kind === 'boom') drawBoom(ctx, f.x, f.y, f.r || 40, Math.min(1, (f.t || 0) / (f.life || 0.4)), '#ffb02e');
  }
  // cartoon explosion / splat: q = 0..1 progress
  function drawBoom(ctx, x, y, r, q, col, splat) {
    const ga = ctx.globalAlpha, a = Math.max(0, 1 - q);
    ctx.globalAlpha = ga * a * 0.35; ctx.fillStyle = col; ctx.beginPath(); ctx.arc(x, y, r * (0.5 + 0.5 * q), 0, TAU); ctx.fill();
    ctx.globalAlpha = ga * a;
    const n = 10, R1 = r * (0.45 + 0.55 * Math.min(1, q * 2.5));
    ctx.beginPath();
    for (let i = 0; i < n * 2; i++) { const an = i / (n * 2) * TAU + 0.2, d = i % 2 ? R1 * 0.62 : R1; ctx.lineTo(x + Math.cos(an) * d, y + Math.sin(an) * d * (splat ? 0.7 : 1)); }
    ctx.closePath(); ctx.fillStyle = splat ? col : '#ffd34d'; ctx.fill(); ctx.lineWidth = 2.4; ctx.strokeStyle = OL; ctx.stroke();
    ctx.beginPath(); ctx.arc(x, y, R1 * 0.4, 0, TAU); ctx.fillStyle = splat ? '#e23b3b' : '#fff3a0'; ctx.fill();
    ctx.globalAlpha = ga;
  }

  // ---- bob atlases: NF frames of a def bobbing over a static baked-in shadow, one canvas per 2-device-px size bucket.
  // Drawn with a single 9-arg drawImage: no paths, no allocation per call.
  const NF = 12;
  function Atlas() { this.cv = null; this.FW = 0; this.FH = 0; this.OX = 0; this.OY = 0; this.sc = 1; }
  // size: 64-box size (world px); amp: bob amplitude; gy: sprite y offset; sh*: shadow ellipse (0 = none)
  function bobAtlas(d, size, dev, amp, gy, shRx, shRy, shY) {
    const bk = Math.max(3, Math.min(160, Math.round(size * dev / 2)));
    let A = d.at[bk];
    if (A) return A;
    const sc = bk * 2 / size, full = size * 1.1875;
    const top = Math.min(-full / 2 + gy - amp, shY - shRy) - 1, bot = Math.max(full / 2 + gy + amp, shY + shRy) + 1;
    const FW = Math.ceil(full * sc / 2) * 2 + 2, FH = Math.ceil((bot - top) * sc), OX = FW / 2, OY = Math.round(-top * sc);
    const spr = defCanvas(d, size * sc), cv = mkCanvas(FW * NF, FH), x = cv.getContext('2d');
    for (let f = 0; f < NF; f++) {
      const cx = f * FW + OX, bob = Math.sin(f / NF * TAU) * amp;
      if (shRx) { x.globalAlpha = 0.25; x.fillStyle = '#000'; x.beginPath(); x.ellipse(cx, OY + shY * sc, shRx * sc, shRy * sc, 0, 0, TAU); x.fill(); x.globalAlpha = 1; }
      x.drawImage(spr, cx - full * sc / 2, OY + (gy + bob) * sc - full * sc / 2, full * sc, full * sc);
    }
    A = new Atlas(); A.cv = cv; A.FW = FW; A.FH = FH; A.OX = OX; A.OY = OY; A.sc = sc;
    d.at[bk] = A;
    return A;
  }
  // phase in radians -> frame
  function drawBob(ctx, A, x, y, phase) {
    let f = Math.floor(phase / TAU * NF) % NF; if (f < 0) f += NF;
    ctx.drawImage(A.cv, f * A.FW, 0, A.FW, A.FH, x - A.OX / A.sc, y - A.OY / A.sc, A.FW / A.sc, A.FH / A.sc);
  }

  // ---- gems: size 1|2|3 (tier) or a pixel height
  const GEM_COL = [null, ['#3bb8ff', '#1f78d0', '#bfeaff'], ['#3ddc6a', '#1f9a44', '#c8ffd8'], ['#ff3b5c', '#b81f3a', '#ffc8d4']];
  function gemShape(tier) {
    return () => {
      const [c0, c1, c2] = GEM_COL[tier], b = new Bld();
      b.add(D`M20 6H44L58 22L32 60L6 22Z`, c0, { sd: c1, so: 3.4, lw: 3 });
      b.flat(D`M20 6H44L58 22H6Z`, c2, { op: 0.7 });
      b.flat(D`M22 22H42L32 58Z`, '#ffffff', { op: 0.25 });
      b.line(D`M6 22H58M20 6L24 22L32 8L40 22L44 6`, dk(c0, 0.25), 1.4);
      b.add(D`M20 6H44L58 22L32 60L6 22Z`, 'none', { lw: 3 });
      return b.s;
    };
  }
  const GEM_D = [null, new SDef(gemShape(1), 1.4), new SDef(gemShape(2), 1.4), new SDef(gemShape(3), 1.4)];
  const GEM_PX = [0, 13, 16, 20];
  function drawGem(ctx, x, y, size, t) {
    t = t || 0;
    let tier, px;
    if (size > 3) { tier = size < 13 ? 1 : size < 17 ? 2 : 3; px = size; } else { tier = size >= 2.5 ? 3 : size >= 1.5 ? 2 : 1; px = GEM_PX[tier]; }
    const ph = x * 0.071 + y * 0.053, dev = devScale(ctx);
    drawBob(ctx, bobAtlas(GEM_D[tier], px, dev, 1.6, -px * 0.05, px * 0.3, px * 0.1, px * 0.45), x, y, t * 4 + ph);
    const sp = (t * 0.7 + ph) % 3;
    if (sp >= 0 && sp < 0.3) {
      const k = Math.sin(sp / 0.3 * Math.PI), ga = ctx.globalAlpha;
      ctx.globalAlpha = ga * k;
      drawDef(ctx, TWINKLE_D, x + px * 0.18, y + Math.sin(t * 4 + ph) * 1.6 - px * 0.3, px * 0.56 * k + 1, 0);
      ctx.globalAlpha = ga;
    }
  }
  // ---- pickups: chest, magnet, heal, bomb, coin
  const PK_SIZE = { chest: 38, magnet: 28, heal: 30, bomb: 28, coin: 18 };
  const PK_GLOW = { heal: '#5dff8a', bomb: '#ff6a2b', magnet: '#ff5a5a' };
  const PK_D = new Map(), PK_BIG = new Map();
  function pickupDef(name, big) { const M = big ? PK_BIG : PK_D; let d = M.get(name); if (!d) { d = new SDef(() => iconShapes(name), big ? 1.2 : name === 'coin' ? 1.6 : 1.5); M.set(name, d); } return d; }
  const RAYS_D = new SDef(() => { const b = new Bld(); let d = ''; for (let i = 0; i < 8; i++) { const a = (i + 1) / 8 * TAU, c = Math.cos(a), s = Math.sin(a); d += `M32 32L${32 + 5 * c + 31 * s} ${32 + 5 * s - 31 * c}L${32 - 5 * c + 31 * s} ${32 - 5 * s - 31 * c}Z`; } b.flat(d, '#ffe98a'); return b.s; }, 1);
  const COIN_SH = new SDef(() => { const b = new Bld(); b.flat(ell(32, 32, 30, 10), '#000000'); return b.s; }, 1);
  function drawPickup(ctx, kind, x, y, t) {
    t = t || 0;
    const name = PICKUP_ICON[kind] || 'star', sz = PK_SIZE[kind] || 26, ph = x * 0.05 + y * 0.03;
    const ga = ctx.globalAlpha;
    if (kind === 'chest') {
      ctx.globalAlpha = ga * 0.4; drawDef(ctx, RAYS_D, x, y - 4, sz * 2.1 * 64 / 62, t * 0.6); ctx.globalAlpha = ga;
      drawGlow(ctx, '#ffd34d', x, y - 4, sz * 0.9, 0.8);
      drawDef(ctx, pickupDef(name, sz >= 40), x, y, sz, Math.sin(t * 7) * 0.04);
      return;
    }
    if (kind === 'coin') {
      const sx = Math.max(0.18, Math.abs(Math.cos(t * 4 + ph))), bob = Math.sin(t * 3.4 + ph) * 2.4;
      ctx.globalAlpha = ga * 0.25; drawDef(ctx, COIN_SH, x, y + sz * 0.45, sz * 0.64 * (1 - bob * 0.03), 0); ctx.globalAlpha = ga;
      const c = defCanvas(pickupDef('coin', false), sz * devScale(ctx)), full = sz * 1.1875;
      ctx.drawImage(c, x - full * sx / 2, y + bob - full / 2, full * sx, full);
      return;
    }
    drawGlow(ctx, PK_GLOW[kind] || '#ffffff', x, y, sz * (0.85 + 0.08 * Math.sin(t * 5 + ph)), 0.7);
    drawBob(ctx, bobAtlas(pickupDef(name, sz >= 40), sz, devScale(ctx), 2.4, 0, sz * 0.32, sz * 0.1, sz * 0.45), x, y, t * 3.4 + ph);
  }

  // ---- super / juice sprites for the run screen: drawFxSprite(ctx, name, x, y, size, rot), cached like every SDef
  const FXS = {
    rock1: bldDef(1.3, b => { b.add(D`M10 30L20 12L40 8L56 22L54 44L34 56L14 48Z`, '#a88a6a', { sd: '#6e5640', so: 4 }); b.flat(D`M20 14L38 10L30 24Z`, '#ffffff', { op: 0.3 }); }),
    rock2: bldDef(1.3, b => { b.add(D`M8 40L16 16L36 6L54 18L58 38L40 58L18 56Z`, '#8d8fa6', { sd: '#5a5c72', so: 4 }); b.line(D`M26 22L34 34L46 30`, '#5a5c72', 2); }),
    rock3: bldDef(1.3, b => { b.add(D`M12 22L30 6L52 14L58 40L36 58L10 44Z`, '#c49a5a', { sd: '#8a6530', so: 4 }); b.flat(ell(28, 20, 7, 3.6), '#ffffff', { op: 0.3 }); }),
    ice: bldDef(1.2, b => {
      b.add(D`M6 58L10 30L20 22L26 34L24 58Z`, '#9ee8ff', { sd: '#4fb8e8', so: 3 });
      b.add(D`M42 58L40 26L50 14L58 28L56 58Z`, '#9ee8ff', { sd: '#4fb8e8', so: 3 });
      b.add(D`M18 60L20 18L32 2L44 18L46 60Z`, '#c8f4ff', { sd: '#6fc8f0', so: 3.4 });
      b.flat(D`M24 20L32 8L32 56L26 56Z`, '#ffffff', { op: 0.55 });
      b.flat(D`M44 26L50 18L50 50L46 50Z`, '#ffffff', { op: 0.4 });
    }),
    flake: bldDef(1, b => {
      const d = D`M32 6V58M9.5 19L54.5 45M9.5 45L54.5 19M26 12l6 6l6 -6M26 52l6 -6l6 6M12 26l8 3l-2 -8M52 38l-8 -3l2 8M12 38l8 -3l-2 8M52 26l-8 3l2 -8`;
      b.line(d, OL, 8); b.line(d, '#ffffff', 4);
    }),
    plus: bldDef(1.2, b => { b.add(D`M24 6H40V24H58V40H40V58H24V40H6V24H24Z`, '#5dff8a', { sd: '#22b04a', so: 3.4, lw: 3 }); b.flat(rr(26, 9, 5, 14, 2.5), '#ffffff', { op: 0.6 }); }),
    heart: HEART_D,
    missile: bldDef(1.2, b => {
      b.add(D`M10 22L22 26L22 38L10 42L14 32Z`, '#e23b3b', { lw: 2.6 });
      b.add(D`M18 24H44Q58 24 62 32Q58 40 44 40H18Z`, '#ffffff', { sd: '#c8cfe0', so: 2.4, lw: 2.8 });
      b.add(D`M48 25Q58 26 62 32Q58 38 48 39Z`, '#ff5a4e', { lw: 2.4 });
      b.add(D`M28 24L36 14H42L38 24Z`, '#e23b3b', { lw: 2.4 }); b.add(D`M28 40L36 50H42L38 40Z`, '#e23b3b', { lw: 2.4 });
      b.flat(rr(22, 27, 20, 3, 1.5), '#ffffff', { op: 0.9 });
    }),
    flame: bldDef(1.3, b => { b.add(D`M32 2Q42 16 50 24Q60 38 54 50Q47 62 32 62Q17 62 10 50Q4 38 14 24Q18 34 25 34Q20 18 32 2Z`, '#ffc21e', { sd: '#ff7a00', so: 3.4 }); b.flat(D`M32 26Q38 36 42 42Q44 54 32 56Q20 54 22 44Q24 38 28 40Q28 32 32 26Z`, '#fff3a0'); }),
    spark: SPARK_D,
    twinkle: TWINKLE_D,
    coin: new SDef(() => iconShapes('coin'), 1.5),
    cloud: bldDef(1.3, b => { b.add(D`M14 50Q2 50 4 38Q6 28 16 30Q16 14 32 14Q46 12 48 26Q60 24 60 38Q60 50 48 50Z`, '#ffffff', { sd: '#cfd6e6', so: 3.4 }); }),
    drop: bldDef(1.2, b => { b.add(D`M32 4Q46 26 48 38Q48 58 32 58Q16 58 16 38Q18 26 32 4Z`, '#bdf2ff', { sd: '#6fc8f0', so: 3 }); b.flat(ell(25, 38, 4, 7), '#ffffff', { op: 0.75 }); }),
    bolt: bldDef(1.2, b => b.add(D`M38 2L12 36H28L20 62L52 24H34L42 2Z`, '#ffe14d', { sd: '#f0a020', so: 2.6, lw: 3 })),
    orb: bldDef(1.2, b => { b.add(circ(32, 32, 22), '#b58cff', { sd: '#7a4fe0', so: 3.4, lw: 3 }); b.flat(ell(25, 24, 6, 4), '#ffffff', { op: 0.7 }); }),
    swirl: bldDef(1, b => { const sw = D`M32 32m0 -5a5 5 0 1 1 -5 5a10 10 0 0 1 10 -10a15 15 0 0 1 15 15a20 20 0 0 1 -20 20a25 25 0 0 1 -25 -25`; b.line(sw, OL, 9); b.line(sw, '#d8c4ff', 4.6); }),
    shard: bldDef(1.2, b => b.add(D`M32 2L44 30L32 62L20 30Z`, '#c8f4ff', { sd: '#6fc8f0', so: 2.6, lw: 2.6 })),
    gem: GEM_D[3],
    // translucent ice block for frozen foes (drawn over the enemy sprite)
    iceblock: bldDef(1.2, b => {
      b.add(D`M14 4H50L60 16V54L50 62H14L4 54V16Z`, '#bdf2ff', { op: 0.5, lw: 0 });
      b.add(D`M14 4H50L60 16V54L50 62H14L4 54V16Z`, 'none', { lw: 3 });
      b.line(D`M8 17H56M14 4L18 17M50 4L46 17`, '#ffffff', 2, { op: 0.8 });
      b.line(D`M13 24V44M19 22V30`, '#ffffff', 3.4, { op: 0.85 });
      b.add(D`M2 62L6 46L12 40L16 50L14 62Z`, '#c8f4ff', { sd: '#6fc8f0', so: 2, lw: 2 });
      b.add(D`M48 62L50 44L58 36L62 48L60 62Z`, '#c8f4ff', { sd: '#6fc8f0', so: 2, lw: 2 });
    }),
    // cartoon anger mark
    vein: bldDef(1.4, b => {
      const d = D`M28 8Q28 24 12 26M36 8Q36 24 52 26M28 56Q28 40 12 38M36 56Q36 40 52 38`;
      b.line(d, OL, 11); b.line(d, '#ff3b3b', 6.4);
    })
  };
  function drawFxSprite(ctx, name, x, y, size, rot) { const d = FXS[name]; if (d) drawDef(ctx, d, x, y, size, rot || 0); }

  const api = {
    drawGround, prewarm, clearCache, groundColor, groundStats,
    iconSVG, drawIcon, iconShapes, resolveIcon: resolve,
    drawShot, drawGem, drawPickup, drawFx, drawBoom, shotColor, drawFxSprite, drawGlow, FX_SPRITES: Object.keys(FXS),
    drawGlyph, glyphSVG, drawLanding, GLYPHS: GLYPH_IDS, glyphInfo: glyphOf,
    CHUNK: CS, TILE: T
  };
  HK.worldart = api;
  if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
