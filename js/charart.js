/* Mashup Mayhem — HK.art: all procedural drawing (characters, cards, arenas, bases, zones, projectiles, spell icons).
   Characters are built from the `look` schema as a list of sticker-style shape primitives (SVG path data + fill) in a
   64x64 box (feet at y=60). The SAME shapes render to canvas (via Path2D, cached per look/scale as layer bitmaps) and SVG.
   drawChar(ctx, idOrLook, x, y, size, o): (x, y) is the unit position (feet sit just below it), `size` is the final
   on-screen height of the 64 box in arena units (callers already fold look.size into it). No sound, no external requests. */
(function (root) {
  'use strict';
  const HK = (root.HK = root.HK || {});

  // ------------------------------------------------------------------ enums
  const ENUMS = {
    body: ['round', 'tall', 'stocky', 'tiny', 'wide', 'robot', 'blob', 'ghost', 'beast', 'slim'],
    head: ['none', 'spiky', 'long', 'bald', 'bun', 'mohawk', 'curly', 'helmet', 'knight', 'cap', 'tophat', 'wizard', 'crown', 'hood',
      'bandana', 'ears', 'catears', 'horns', 'antennae', 'halo', 'mask', 'bucket', 'afro', 'ponytail', 'combover'],
    face: ['smile', 'grin', 'angry', 'derp', 'cool', 'grumpy', 'scared', 'sleepy', 'evil', 'robot', 'visor', 'beak', 'snout', 'fangs'],
    prop: ['none', 'sword', 'bigsword', 'lightblade', 'staff', 'wand', 'shield', 'blaster', 'bow', 'hammer', 'pan', 'book', 'bomb', 'axe',
      'spear', 'guitar', 'mic', 'claws', 'fists', 'trident', 'scythe', 'whip', 'phone', 'umbrella', 'broom', 'pizza', 'banana'],
    extra: ['none', 'cape', 'glasses', 'mustache', 'beard', 'scarf', 'wings', 'tail', 'backpack', 'belt', 'armor', 'tie', 'eyepatch',
      'jetpack', 'shell', 'mask', 'bowtie', 'chain']
  };
  const OL = '#1c1526';      // sticker outline
  const LW = 2.4;            // outline width in 64-box units
  const SO = 2.6;            // shade offset (dark side tone shows bottom-right)

  // ------------------------------------------------------------------ colour
  function rgb(h) {
    if (typeof h !== 'string') return null;
    h = h.trim(); if (h[0] === '#') h = h.slice(1);
    if (h.length === 3 || h.length === 4) h = h.slice(0, 3).split('').map(c => c + c).join('');
    if (h.length === 8) h = h.slice(0, 6);
    if (!/^[0-9a-fA-F]{6}$/.test(h)) return null;
    const n = parseInt(h, 16); return [n >> 16 & 255, n >> 8 & 255, n & 255];
  }
  function hex(c) { return '#' + c.map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join(''); }
  function mix(a, b, t) { const A = rgb(a) || [136, 136, 136], B = rgb(b) || [0, 0, 0]; return hex(A.map((v, i) => v + (B[i] - v) * t)); }
  function dk(h, t) { return mix(h, '#1a1030', t == null ? 0.3 : t); }
  function lt(h, t) { return mix(h, '#ffffff', t == null ? 0.3 : t); }
  function lum(h) { const c = rgb(h) || [128, 128, 128]; return (0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2]) / 255; }
  function col(h, d) { return rgb(h) ? h : d; }

  // ------------------------------------------------------------------ path helpers (SVG path data; canvas uses Path2D)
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
    const pts = []; rot = rot || -Math.PI / 2;
    for (let i = 0; i < n * 2; i++) { const a = rot + i * Math.PI / n, q = i % 2 ? r : R; pts.push([cx + Math.cos(a) * q, cy + Math.sin(a) * q]); }
    return poly(pts);
  }
  function rot(a, x, y) { const c = Math.cos(a), s = Math.sin(a); return [c, s, -s, c, x, y]; }

  // ------------------------------------------------------------------ shape builder
  // shape: { d, f:fill|'none', sd?:shade colour, lw?:outline width (0 = none), sc?:stroke colour, op?, eo?:evenodd, tf?:[a,b,c,d,e,f], L:layer }
  function Bld() { this.s = []; this.L = 'main'; this.tf = null; }
  Bld.prototype.add = function (d, f, o) {
    const s = { d, f, L: this.L }; if (this.tf) s.tf = this.tf;
    if (o) for (const k in o) s[k] = o[k];
    this.s.push(s); return s;
  };
  Bld.prototype.sh = function (d, f, o) { return this.add(d, f, Object.assign({ sd: dk(f, 0.28) }, o)); };
  Bld.prototype.flat = function (d, f, o) { return this.add(d, f, Object.assign({ lw: 0 }, o)); };
  Bld.prototype.line = function (d, c, w, o) { return this.add(d, 'none', Object.assign({ sc: c || OL, lw: w || LW }, o)); };
  // sticker line: dark outline stroke under a coloured stroke
  Bld.prototype.sline = function (d, c, w) { this.line(d, OL, w + 2.2); this.line(d, c, w); };

  // ------------------------------------------------------------------ look normalisation / lookup
  const PROP_DEF = { sword: '#cfd8e3', bigsword: '#b8c4d0', lightblade: '#4fd8ff', staff: '#8ee8ff', wand: '#ffe14d', shield: '#d8453b', blaster: '#ff8a3d',
    bow: '#a0642c', hammer: '#8d99a8', pan: '#3a3a44', book: '#a3402e', bomb: '#2b2b38', axe: '#c7d0da', spear: '#cfd8e3', guitar: '#e0522f',
    mic: '#2b2b38', claws: '#e8eef5', fists: '#e23b3b', trident: '#ffcd3c', scythe: '#c7d0da', whip: '#7a4a24', phone: '#3a6df0',
    umbrella: '#e84a8a', broom: '#c0392b', pizza: '#ffd34d', banana: '#ffd84a' };
  function normLook(l) {
    l = l || {};
    const pick = (v, list, d) => list.indexOf(v) >= 0 ? v : d;
    const prop = pick(l.prop, ENUMS.prop, 'none');
    let pc = col(l.propColor, PROP_DEF[prop] || '#cfd8e3');
    if ((prop === 'banana' || prop === 'pizza') && !rgb(l.propColor)) pc = PROP_DEF[prop];
    return {
      body: pick(l.body, ENUMS.body, 'round'), skin: col(l.skin, '#f4c49a'), outfit: col(l.outfit, '#3a7bd5'), outfit2: col(l.outfit2, '#f2b84b'),
      head: pick(l.head, ENUMS.head, 'none'), hairColor: col(l.hairColor, '#4a3020'), face: pick(l.face, ENUMS.face, 'smile'),
      prop, propColor: pc, extra: pick(l.extra, ENUMS.extra, 'none'), extra2: pick(l.extra2, ENUMS.extra, ''),
      capColor: rgb(l.capColor) ? l.capColor : '', capBadge: rgb(l.capBadge) ? l.capBadge : '', custom: CUSTOM[l.custom] ? l.custom : '', suit: !!l.suit, emblem: rgb(l.emblem) ? l.emblem : '',
      size: Math.max(0.6, Math.min(1.8, Number(l.size) || 1))
    };
  }
  function hashStr(s) { let h = 2166136261; s = String(s); for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  function rng(seed) { let a = seed >>> 0; return function () { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  function randomLook(id) {
    const R = rng(hashStr(id)), p = a => a[Math.floor(R() * a.length)];
    const cols = ['#e23b3b', '#2f6fd6', '#3bb273', '#f2b84b', '#8a4fd8', '#ff7ab6', '#20b2c8', '#ff8a3d', '#5a5a6a'];
    return { body: p(ENUMS.body), skin: p(['#f4c49a', '#e0a878', '#a8704a', '#7be07b', '#c8d4e0']), outfit: p(cols), outfit2: p(cols), head: p(ENUMS.head),
      hairColor: p(['#3a2414', '#f2d04a', '#d84a2a', '#222', '#8a5a3c']), face: p(ENUMS.face), prop: p(ENUMS.prop), propColor: p(cols), extra: p(ENUMS.extra), size: 1 };
  }
  function findCard(id) {
    const C = HK.cards;
    if (C && typeof C.byId === 'function') { try { const c = C.byId(id); if (c) return c; } catch (e) { /* ignore */ } }
    const lists = [C && C.CHARACTERS, C && C.SPELLS, C && C.TOKENS, HK.charsA, HK.charsB];
    for (const l of lists) {
      if (Array.isArray(l)) { for (const c of l) if (c && c.id === id) return c; }
      else if (l && l[id]) return Object.assign({ id }, l[id]);
    }
    return null;
  }
  const LOOK_CACHE = new Map();
  function getLook(x) {
    if (x && typeof x === 'object') return x.look && typeof x.look === 'object' ? x.look : x;
    const k = String(x);
    if (LOOK_CACHE.has(k)) return LOOK_CACHE.get(k);
    const c = findCard(k);
    if (c && c.look) { LOOK_CACHE.set(k, c.look); return c.look; }
    return randomLook(k);
  }

  // ------------------------------------------------------------------ body geometry (64 box, feet ~y60)
  const GEOM = {
    round: { hx: 32, hy: 23, hr: 15.5, sY: 39.5, sW: 9.5, hR: [45.5, 48], hL: [18.5, 48], hipY: 52, legW: 3.6, legX: 5, legL: 5.5 },
    tall: { hx: 32, hy: 19, hr: 14, sY: 34, sW: 8.5, hR: [44.5, 47], hL: [19.5, 47], hipY: 49.5, legW: 3.2, legX: 4.4, legL: 8 },
    stocky: { hx: 32, hy: 21, hr: 14.5, sY: 36, sW: 12.5, hR: [50, 48], hL: [14, 48], hipY: 52, legW: 4.4, legX: 6.4, legL: 5 },
    tiny: { hx: 32, hy: 30, hr: 15, sY: 45.5, sW: 7.5, hR: [43, 52.5], hL: [21, 52.5], hipY: 55, legW: 3, legX: 3.8, legL: 2.8 },
    wide: { hx: 32, hy: 20, hr: 14, sY: 35.5, sW: 14, hR: [51.5, 47], hL: [12.5, 47], hipY: 54, legW: 4.2, legX: 7.5, legL: 3.6 },
    robot: { hx: 32, hy: 20, hr: 14, sY: 36, sW: 11.5, hR: [48.5, 48], hL: [15.5, 48], hipY: 51.5, legW: 3.4, legX: 5.5, legL: 5.6, box: true },
    blob: { hx: 32, hy: 35, hr: 15, sY: 46, sW: 15, hR: [53, 50], hL: [11, 50], noLegs: true, top: 17 },
    ghost: { hx: 32, hy: 29, hr: 15, sY: 42, sW: 14, hR: [51, 44], hL: [13, 44], noLegs: true, float: true, top: 16 },
    beast: { hx: 32, hy: 23, hr: 15.5, sY: 40, sW: 13, hR: [48.5, 49], hL: [15.5, 49], hipY: 51, legW: 4, legX: 6.2, legL: 5.5 },
    slim: { hx: 32, hy: 18.5, hr: 13.5, sY: 33, sW: 6.8, hR: [41.5, 45], hL: [22.5, 45], hipY: 47, legW: 2.7, legX: 3.5, legL: 10.5 }
  };

  // ------------------------------------------------------------------ character construction
  function charShapes(lookIn, opts) {
    const L = normLook(getLook(lookIn));
    if (L.custom) return CUSTOM[L.custom](L);
    const gz = opts && opts.gaze ? opts.gaze * 0.7 : 0.4;
    const g = Object.assign({}, GEOM[L.body]);
    const b = new Bld();
    const { hx, hy, hr } = g;
    const isBlobby = L.body === 'blob' || L.body === 'ghost';
    const shoe = L.suit ? '#23232b' : dk(L.outfit2, 0.25), pants = dk(L.outfit, 0.38);
    const armCol = L.body === 'beast' ? L.skin : L.body === 'robot' ? '#9aa6b6' : L.outfit;

    // ---- back layer
    b.L = 'back';
    backExtra(b, g, L);
    if (L.head === 'long') b.sh(rr(hx - hr - 1.8, hy - hr * 0.35, 2 * hr + 3.6, hr * 1.9, 7), L.hairColor);
    if (L.head === 'ponytail') {
      b.sh(D`M${hx + hr * 0.45} ${hy - hr * 0.85}Q${hx + hr * 1.75} ${hy - hr * 0.95} ${hx + hr * 1.55} ${hy + hr * 0.45}Q${hx + hr * 1.45} ${hy + hr * 1.25} ${hx + hr * 0.95} ${hy + hr * 1.05}Q${hx + hr * 1.25} ${hy + hr * 0.1} ${hx + hr * 0.3} ${hy - hr * 0.25}Z`, L.hairColor);
    }
    if (L.head === 'knight') b.sh(D`M${hx + 1} ${hy - hr - 1}Q${hx + hr * 0.9} ${hy - hr * 1.75} ${hx + hr * 1.65} ${hy - hr * 0.6}Q${hx + hr * 1.2} ${hy - hr * 0.95} ${hx + hr * 0.6} ${hy - hr * 0.7}Z`, L.outfit2);

    // ---- legs
    if (!g.noLegs) legs(b, g, L, pants, shoe);

    // ---- torso
    b.L = 'main';
    torso(b, g, L);
    frontExtra(b, g, L);
    // left arm (+ off-hand items)
    arm(b, g, L, -1, armCol);
    if (L.prop === 'shield') shieldProp(b, g, L);
    else if (L.prop === 'fists') glove(b, g.hL[0], g.hL[1], L.propColor, -1);
    else if (L.prop === 'claws') claws(b, g.hL[0], g.hL[1], L.propColor, -1, L);
    else hand(b, g.hL[0], g.hL[1], L, -1);

    // ---- head
    headPre(b, g, L);
    if (!isBlobby) {
      if (g.box) b.add(rr(hx - hr, hy - hr * 0.95, 2 * hr, hr * 1.9, 5.5), L.skin, { sd: dk(L.skin, 0.2), so: 3 });
      else {
        if (L.head === 'none' || L.head === 'bald') { b.sh(circ(hx - hr * 0.98, hy + 1.5, 3), L.skin); b.sh(circ(hx + hr * 0.98, hy + 1.5, 3), L.skin); }
        b.add(circ(hx, hy, hr), L.skin, { sd: dk(L.skin, 0.2), so: 3.2 });
      }
      b.flat(ell(hx - hr * 0.42, hy - hr * 0.55, hr * 0.26, hr * 0.15), '#ffffff', { op: 0.35 });
    }
    face(b, g, L, gz, 'eyes');
    if (L.extra === 'beard') beard(b, g, L);
    face(b, g, L, gz, 'mouth');
    if (L.extra === 'mustache' || L.extra2 === 'mustache') mustache(b, g, L);
    headPost(b, g, L);
    faceExtra(b, g, L);
    if (L.extra2 && L.extra2 !== L.extra) faceExtra(b, g, { extra: L.extra2 }); // optional second face accessory (built once per sprite)

    // ---- prop layer: right arm + prop + right hand
    b.L = 'prop';
    if (L.prop !== 'guitar') arm(b, g, L, 1, armCol);
    propR(b, g, L);

    b.s.meta = { hipL: [32 - (g.legX || 5), g.hipY || 52], hipR: [32 + (g.legX || 5), g.hipY || 52], shoulderR: [32 + g.sW, g.sY + 1.5],
      headTop: g.top || (hy - hr), hx, hy, hr, noLegs: !!g.noLegs, float: !!g.float, body: L.body };
    return b.s;
  }


  // ------------------------------------------------------------------ bespoke characters
  /* A few heroes are drawn from a reference instead of the chibi template (look.custom = key).
     They use the same layers (back, legL, legR, main, prop) and meta, so animation, sprites and cards all just work. */
  const CUSTOM = {
    // Mykl: flat-brim green fitted cap with a gold M, browline glasses, thin mustache, stud earring, oversized white tee
    mykl(L) {
      const b = new Bld();
      const skin = L.skin, skD = dk(skin, 0.16), tee = L.outfit, teeD = mix(tee, '#8f9bb3', 0.45), cap = L.capColor || '#1f4a34', gold = L.capBadge || '#f2b81e';
      const hair = L.hairColor, jeans = L.outfit2, line = '#3a2b2b';
      const SLIM = [0.78, 0, 0, 1, 32 * 0.22, 0]; // squeeze the body (not the head) toward the centre line
      // legs: jeans + white sneakers
      for (const [sx, lay] of [[-1, 'legL'], [1, 'legR']]) {
        b.L = lay; const x = 32 + sx * 3.7;
        b.sh(rr(x - 2.7, 49, 5.4, 9, 2.2), jeans);
        b.sh(D`M${x - 3.6 + sx * 0.4} ${60.4}Q${x - 3.8 + sx * 0.4} ${56.2} ${x + sx * 0.6} ${56.2}Q${x + 4.2 + sx * 1.2} ${56.4} ${x + 4.4 + sx * 1.4} ${60.4}Z`, '#f4f4f2');
        b.flat(rr(x - 3.4 + sx * 0.4, 59.2, 7.8 + sx * 0.2, 1.1, 0.5), '#c9ccd3');
      }
      b.L = 'main';
      b.tf = SLIM;
      // left forearm (viewer's left), behind the tee
      b.sh(capsule(18.6, 36, 16, 47.4, 2.5), skin, { sd: skD });
      b.sh(circ(15.8, 48.6, 2.7), skin, { sd: skD });
      // boxy oversized tee
      b.sh(D`M23.8 27.2Q26.6 26.2 28.2 26.4Q32 31 35.8 26.4Q37.4 26.2 40.2 27.2Q44.2 28.6 44.6 33L45.2 51.2Q32 53.6 18.8 51.2L19.4 33Q19.8 28.6 23.8 27.2Z`, tee, { sd: teeD, so: 3 });
      b.line(D`M24.6 36.5Q25.4 42 24.2 47.5M38.6 34.6Q40.2 40.5 39.4 46.8M30.4 37Q31.2 42 30.6 47`, teeD, 0.8);
      // left sleeve over the tee: wide, dropped shoulder
      b.sh(D`M24.6 27Q19 27.6 16.8 32.6L14.4 39.6Q18.4 41.6 22.6 40.4L22.8 33.4Z`, tee, { sd: teeD, so: 1.8 });
      b.line(D`M15 38.4Q18.6 40 22.4 39.2`, teeD, 0.7);
      b.tf = null;
      // neck + crew collar
      b.flat(D`M28.4 20.5H35.6V27.2Q32 31.6 28.4 27.2Z`, skin);
      b.flat(D`M28.4 24.4Q32 26.6 35.6 24.4V25.8Q32 28 28.4 25.8Z`, mix(skin, skD, 0.4));
      b.line(D`M28.5 22.5V26.6M35.5 22.5V26.6`, line, 0.8);
      b.add(D`M27.6 26.2Q32 32.4 36.4 26.2L37.6 26.8Q32 34.4 26.4 26.8Z`, lt(tee, 0.2), { lw: 1.2 });
      // ears + earring
      b.sh(ell(23.4, 15.4, 2.3, 3), skin, { sd: skD, lw: 1.6 });
      b.sh(ell(40.6, 15.4, 2.3, 3), skin, { sd: skD, lw: 1.6 });
      b.line(D`M22.9 14Q23.9 15.4 23.3 16.8M41.1 14Q40.1 15.4 40.7 16.8`, skD, 0.7);
      b.add(circ(40.9, 18.1, 0.95), '#eef3fa', { lw: 0.8 }); b.flat(circ(40.6, 17.8, 0.35), '#ffffff');
      // face: slightly long oval
      b.add(D`M24.4 12Q24.6 5.6 32 5.6Q39.4 5.6 39.6 12L39.4 17.6Q38.8 23.6 32 24.8Q25.2 23.6 24.6 17.6Z`, skin, { sd: mix(skin, skD, 0.6), so: 1.4, lw: 1.7 });
      b.flat(ell(36.2, 19.2, 1.8, 1.1), '#f08f86', { op: 0.25 }); b.flat(ell(27.8, 19.2, 1.8, 1.1), '#f08f86', { op: 0.25 });
      // short brown hair at the temples under the cap
      b.flat(D`M24.3 8.6L26.6 8.4L25.6 13.4Q24.6 12.6 24.4 11Z`, hair); b.flat(D`M39.7 8.6L37.4 8.4L38.4 13.4Q39.4 12.6 39.6 11Z`, hair);
      // brows
      b.line(D`M26.6 10.9Q28.4 10 30.4 10.7M33.6 10.7Q35.6 10 37.4 10.9`, hair, 1);
      // eyes glancing up and to the side
      for (const ex of [28.4, 35.6]) {
        b.flat(ell(ex, 13.9, 1.85, 1.25), '#ffffff');
        b.flat(circ(ex - 0.55, 13.55, 0.95), '#4a5a66'); b.flat(circ(ex - 0.55, 13.55, 0.5), '#16121c'); b.flat(circ(ex - 0.85, 13.2, 0.28), '#ffffff');
        b.line(D`M${ex - 1.9} ${13.5}Q${ex} ${12.3} ${ex + 1.9} ${13.5}`, line, 0.7);
      }
      // nose, thin mustache, calm mouth
      b.line(D`M32.4 14.6L31.6 18.4Q31.4 19.3 32.4 19.3M30.6 19.1Q31.2 19.7 32 19.5M33.4 19.1Q32.8 19.7 32.2 19.5`, skD, 0.75);
      b.flat(D`M29.2 20.9Q30.6 20 32 20.4Q33.4 20 34.8 20.9Q33.4 21.2 32 21Q30.6 21.2 29.2 20.9Z`, hair, { op: 0.85 });
      b.line(D`M30.5 22.5Q32 22.75 33.5 22.45`, '#b07a6c', 0.55);
      // browline glasses: dark top bars, thin wire under clear lenses
      for (const gx of [25.3, 32.9]) {
        b.flat(rr(gx, 11.8, 5.8, 4.6, 1.8), '#dff3ff', { op: 0.28 });
        b.add(rr(gx, 11.8, 5.8, 4.6, 1.8), 'none', { sc: '#5d6470', lw: 0.55 });
        b.add(D`M${gx - 0.2} ${13.4}Q${gx - 0.2} ${11.4} ${gx + 1.6} ${11.4}H${gx + 4.4}Q${gx + 6} ${11.4} ${gx + 6} ${13.2}L${gx + 5.6} ${13.4}Q${gx + 2.9} ${12.4} ${gx + 0.3} ${13.4}Z`, '#26252c', { lw: 0.5 });
        b.line(D`M${gx + 1} ${15.6}L${gx + 2.5} ${13.2}`, '#ffffff', 0.45, { op: 0.6 });
      }
      b.line(D`M31.1 12.6Q32 12 32.9 12.6`, '#26252c', 0.8);
      b.line(D`M25.1 12.2L23.6 13.4M38.9 12.2L40.4 13.4`, '#26252c', 0.8);
      // flat-brim fitted cap
      b.sh(D`M23.4 10.2Q23 2.4 27.4 -0.4Q32 -2.6 36.6 -0.4Q41 2.4 40.6 10.2Z`, cap, { so: 2.2 });
      b.line(D`M32 -1.6V9.6M27.2 0.2Q25.8 4.4 26.2 9.8M36.8 0.2Q38.2 4.4 37.8 9.8`, dk(cap, 0.35), 0.55);
      b.add(ell(32, -1.6, 1.3, 0.7), dk(cap, 0.2), { lw: 0.8 });
      b.add(D`M21.4 9.2Q32 7.6 42.6 9.2L42.2 11.6Q32 10.6 21.8 11.6Z`, dk(cap, 0.12), { lw: 1.6 });
      b.flat(D`M22.4 11Q32 10.1 41.6 11L41.6 11.5Q32 10.7 22.4 11.5Z`, dk(cap, 0.45));
      // gold M on the front (white edge, like a team cap)
      const M = D`M28.6 7.2L29.4 2.4L32 5.6L34.6 2.4L35.4 7.2`;
      b.line(M, '#ffffff', 2); b.line(M, gold, 1.1);
      b.s.meta = { hipL: [28.3, 50], hipR: [35.7, 50], shoulderR: [40.1, 29.5], headTop: -2.6, hx: 32, hy: 13, hr: 10, noLegs: false, float: false, body: 'slim' };
      // right arm (prop layer swings when attacking)
      b.L = 'prop';
      b.tf = SLIM;
      b.sh(capsule(45.4, 36, 48, 47.4, 2.5), skin, { sd: skD });
      b.sh(circ(48.2, 48.6, 2.7), skin, { sd: skD });
      b.sh(D`M39.4 27Q45 27.6 47.2 32.6L49.6 39.6Q45.6 41.6 41.4 40.4L41.2 33.4Z`, tee, { sd: teeD, so: 1.8 });
      b.line(D`M49 38.4Q45.4 40 41.6 39.2`, teeD, 0.7);
      b.tf = null;
      return b.s;
    },
    // Rod Wavy (shop exclusive): soulful singer in an oversized hoodie, short twists on top with a taper fade, full beard,
    // diamond studs, a heavy gold chain with a wave pendant, baggy jeans and chunky sneakers; mic in the right hand.
    rodwavy(L) {
      const b = new Bld();
      const skin = L.skin, skD = dk(skin, 0.22), skL = lt(skin, 0.14), hood = L.outfit, hoodD = mix(hood, '#7d7396', 0.5), hoodL = lt(hood, 0.3);
      const jeans = L.outfit2, jD = dk(jeans, 0.3), hair = L.hairColor, fade = mix(hair, skin, 0.45), gold = '#f2c14e', goldD = '#b9861b', line = '#1e1418';
      // hood bunched behind the neck
      b.L = 'back';
      b.sh(D`M22.6 27.4Q22 20.4 32 20Q42 20.4 41.4 27.4Q32 30.4 22.6 27.4Z`, hoodD, { so: 1.4 });
      // legs: baggy jeans stacked over chunky sneakers
      for (const [sx, lay] of [[-1, 'legL'], [1, 'legR']]) {
        b.L = lay; const x = 32 + sx * 4.4;
        b.sh(D`M${x - 3.6} 47.6H${x + 3.6}L${x + 3.9} 55.4Q${x} 56.8 ${x - 3.9} 55.4Z`, jeans, { sd: jD });
        b.line(D`M${x - 3.2} 53.4Q${x} 54.6 ${x + 3.2} 53.4`, jD, 0.6);
        b.sh(D`M${x - 4.3 + sx * 0.4} 61Q${x - 4.6 + sx * 0.4} 56 ${x + sx * 0.6} 55.8Q${x + 4.8 + sx * 1.3} 56 ${x + 5 + sx * 1.5} 61Z`, '#f6f6f3');
        b.flat(rr(x - 4 + sx * 0.4, 59.4, 8.8 + sx * 0.2, 1.4, 0.6), '#8b93a6');
        b.flat(D`M${x - 1.6 + sx * 0.8} 57.4Q${x + 1 + sx * 0.8} 56.8 ${x + 3 + sx * 1.2} 58.2`, '#c9a227', { op: 0.9 });
      }
      b.L = 'main';
      // left arm in a baggy sleeve, hand relaxed
      b.sh(D`M22.4 28.4Q16.8 29.6 15.6 35.4L14.2 44.4Q17.6 46 20.8 45.2L21.8 36.4Z`, hood, { sd: hoodD, so: 1.8 });
      b.flat(D`M15.2 42.4Q17.8 43.6 20.6 43`, hoodD, { op: 0.8 });
      b.sh(circ(17.4, 47, 2.6), skin, { sd: skD });
      // oversized hoodie body with a kangaroo pocket
      b.sh(D`M22.4 27.6Q26.6 25.8 32 25.8Q37.4 25.8 41.6 27.6Q45.6 29.4 45.6 34L46 49.6Q32 52.4 18 49.6L18.4 34Q18.4 29.4 22.4 27.6Z`, hood, { sd: hoodD, so: 3 });
      b.add(D`M24.2 41.4H39.8L41.2 48.4Q32 50 22.8 48.4Z`, lt(hood, 0.06), { sc: hoodD, lw: 0.8 });
      b.line(D`M24.4 41.6L22.9 48.2M39.6 41.6L41.1 48.2`, hoodD, 0.7);
      b.flat(rr(18.2, 48, 27.6, 2, 1), hoodD, { op: 0.8 }); // ribbed hem
      b.flat(D`M23.6 29Q26.4 27.4 29.6 27.2`, hoodL, { op: 0.6 });
      // neck + hood opening
      b.flat(D`M28 20.4H36V26.4Q32 28.6 28 26.4Z`, skin);
      b.flat(D`M28 23.4Q32 25.6 36 23.4V25Q32 27.2 28 25Z`, skD, { op: 0.6 });
      b.add(D`M25.6 26.6Q32 31.6 38.4 26.6L39.6 27.4Q32 34 24.4 27.4Z`, hoodD, { lw: 1.1 });
      b.line(D`M29.4 29.6V36.6M34.6 29.6V36.6`, '#f4f1fa', 0.8); b.flat(circ(29.4, 37, 0.6), '#c9ced8'); b.flat(circ(34.6, 37, 0.6), '#c9ced8');
      // heavy gold chain with a round wave pendant
      b.line(D`M26.4 27.6Q32 35.2 37.6 27.6`, goldD, 2.2); b.line(D`M26.4 27.6Q32 35.2 37.6 27.6`, gold, 1.4, { dash: '1.1 0.5' });
      b.add(circ(32, 35.6, 2.9), gold, { lw: 1.1, sd: goldD, so: 0.7 });
      b.flat(circ(32, 35.6, 2), '#2a6fd6');
      b.line(D`M30.2 36.2Q31 34.6 32 35.6Q33 36.6 33.8 35`, '#ffffff', 0.6);
      // ears with diamond studs
      b.sh(ell(23.1, 14.8, 2.2, 3), skin, { sd: skD, lw: 1.5 }); b.sh(ell(40.9, 14.8, 2.2, 3), skin, { sd: skD, lw: 1.5 });
      for (const ex of [22.9, 41.1]) { b.add(circ(ex, 17.4, 0.95), '#eaf6ff', { lw: 0.6 }); b.flat(circ(ex - 0.3, 17.1, 0.35), '#ffffff'); }
      // head: rounded face
      b.add(D`M24.2 12Q24.4 5 32 5Q39.6 5 39.8 12L39.6 17.6Q39 23.4 32 24.6Q25 23.4 24.4 17.6Z`, skin, { sd: mix(skin, skD, 0.5), so: 1.4, lw: 1.7 });
      b.flat(ell(29, 9, 3.2, 1.4), skL, { op: 0.35 });
      // taper fade at the temples, short twists on top
      b.flat(D`M24.3 13.4Q24 7.6 26.4 6.2L27.6 9.4Q25.6 10.6 25.4 13.8Z`, fade); b.flat(D`M39.7 13.4Q40 7.6 37.6 6.2L36.4 9.4Q38.4 10.6 38.6 13.8Z`, fade);
      b.sh(D`M24.8 9.2Q24.6 2.2 32 1.8Q39.4 2.2 39.2 9.2Q36 7.2 32 7.4Q28 7.2 24.8 9.2Z`, hair, { so: 1 });
      for (const [tx, ty] of [[26.6, 3.6], [29.4, 1.8], [32.4, 1.2], [35.4, 1.8], [38, 3.8], [28, 5.4], [31, 4.6], [34, 4.6], [36.6, 5.6]]) {
        b.add(ell(tx, ty, 1.55, 1.9), hair, { lw: 0.8 }); b.flat(circ(tx - 0.4, ty - 0.6, 0.45), lt(hair, 0.4), { op: 0.7 });
      }
      // full beard joining the sideburns, neat line-up
      b.flat(D`M24.6 13.6L25.6 13.6Q26 19.4 29.6 20.6Q32 21.4 34.4 20.6Q38 19.4 38.4 13.6L39.4 13.6L39.4 17.6Q38.8 23.6 32 25Q25.2 23.6 24.6 17.6Z`, hair);
      b.flat(D`M28.6 19.4Q32 18.2 35.4 19.4Q34.4 20.2 32 20.1Q29.6 20.2 28.6 19.4Z`, hair); // mustache
      // brows + soulful, slightly heavy-lidded eyes looking down and away
      b.line(D`M26.6 10.8Q28.6 10.2 30.6 11M33.4 11Q35.4 10.2 37.4 10.8`, hair, 1.25);
      for (const ex of [28.6, 35.4]) {
        b.flat(ell(ex, 13.9, 1.85, 1.2), '#ffffff');
        b.flat(circ(ex - 0.4, 14.3, 0.95), '#3b2418'); b.flat(circ(ex - 0.4, 14.3, 0.5), '#120c0e'); b.flat(circ(ex - 0.7, 13.95, 0.28), '#ffffff');
        b.add(D`M${ex - 2} ${13.6}Q${ex} ${12} ${ex + 2} ${13.6}L${ex + 2} ${13.3}Q${ex} ${12.9} ${ex - 2} ${13.3}Z`, skin, { sc: line, lw: 0.6 }); // heavy lid
      }
      // nose + calm mouth
      b.line(D`M32.5 14.6L31.7 17.8Q31.5 18.6 32.5 18.6`, skD, 0.8);
      b.line(D`M30.4 21.6Q32 22 33.6 21.5`, '#3a2520', 0.7);
      b.s.meta = { hipL: [27.6, 48], hipR: [36.4, 48], shoulderR: [42, 29.4], headTop: 0, hx: 32, hy: 13, hr: 10, noLegs: false, float: false, body: 'stocky' };
      // right arm: sleeve bent up, holding a mic near the chest (swings when attacking)
      b.L = 'prop';
      b.sh(D`M41.6 28.4Q47.2 29.6 48.4 35.4L48.8 41.6L44.4 42.2L43.8 36.2Z`, hood, { sd: hoodD, so: 1.8 });
      b.flat(D`M44.4 40.4L48.8 39.8`, hoodD, { op: 0.8 });
      b.sh(circ(46.6, 43.8, 2.6), skin, { sd: skD });
      b.sh(D`M45.2 42.8L49.6 35.4L51.4 36.4L47.4 44Z`, '#2a2a33'); // mic handle
      b.add(circ(51, 34.6, 2.6), '#c9ced8', { lw: 1.2, sd: '#8b93a6', so: 0.8 });
      b.line(D`M49.4 33.8L52.6 35.4M49.8 32.6L52.2 36.6`, '#8b93a6', 0.5);
      return b.s;
    },
    // Dart Vapor (shop exclusive): glossy flared helmet with angular lenses and a grille mouthpiece, shoulder armour, chest panel
    // with blinking-free coloured lights, belt boxes, long black cape and a red laser sword in the right hand.
    dartvapor(L) {
      const b = new Bld();
      const blk = '#17171c', blkL = '#34343f', blkG = '#5b5f6e', gray = '#8a90a0', saber = L.propColor || '#ff2a2a';
      // cape: floor-length, slightly flared
      b.L = 'back';
      b.add(D`M19 27Q32 23.6 45 27Q50.4 42 53.6 59.6Q43 62.6 32 62Q21 62.6 10.4 59.6Q13.6 42 19 27Z`, blk, { sd: '#000000', so: 3 });
      b.line(D`M44.6 31Q47.6 45 49.4 59M19.4 31Q16.4 45 14.6 59M32 30V61`, blkL, 0.9, { op: 0.8 });
      b.line(D`M46 28.4Q50.6 42 53 59`, '#8a7cff', 0.8, { op: 0.55 });
      // legs: dark armoured boots under the robe
      for (const [sx, lay] of [[-1, 'legL'], [1, 'legR']]) {
        b.L = lay; const x = 32 + sx * 4.2;
        b.sh(rr(x - 3, 48, 6, 9, 2), blk);
        b.sh(D`M${x - 3.6 + sx * 0.4} 61Q${x - 3.8 + sx * 0.4} 56.4 ${x + sx * 0.6} 56.2Q${x + 4.2 + sx * 1.3} 56.4 ${x + 4.4 + sx * 1.5} 61Z`, blkL);
        b.flat(D`M${x - 2 + sx * 0.5} 57.6Q${x + sx * 0.6} 57 ${x + 2.4 + sx * 1} 57.8`, blkG, { op: 0.8 });
      }
      b.L = 'main';
      // left arm, gloved fist
      b.sh(D`M21 28.6Q16.4 29.8 15.4 35.4L14.8 44L19.4 44.8L20.6 36.6Z`, blk, { sd: '#000000' });
      b.sh(circ(17.2, 46.4, 2.8), blkL);
      // robed torso + armour
      b.sh(D`M20.6 28.4Q26 25.6 32 25.6Q38 25.6 43.4 28.4Q45 30.6 44.6 35L45.6 50.4Q32 53 18.4 50.4L19.4 35Q19 30.6 20.6 28.4Z`, blk, { sd: '#000000', so: 2.6 });
      b.line(D`M27.4 39V50.6M36.6 39V50.6`, blkL, 0.8, { op: 0.8 });
      // shoulder armour + collar plates
      b.sh(D`M20 27.4Q24.6 24.8 28.6 26.2L27.6 31.4Q23 31 19.4 32.6Z`, blkL, { lw: 1.3 }); b.sh(D`M44 27.4Q39.4 24.8 35.4 26.2L36.4 31.4Q41 31 44.6 32.6Z`, blkL, { lw: 1.3 });
      b.flat(D`M21.6 27.8Q24.2 26.4 26.8 26.8`, blkG, { op: 0.7 }); b.flat(D`M42.4 27.8Q39.8 26.4 37.2 26.8`, blkG, { op: 0.7 });
      b.line(D`M44.2 33Q45 41 45.4 49.6`, '#8a7cff', 0.7, { op: 0.55 });
      // chest control panel (steady lights, no blinking)
      b.add(rr(27.4, 31.8, 9.2, 6.2, 1), '#2a2b33', { lw: 1.1 });
      b.flat(rr(28.4, 32.8, 2.2, 1.6, 0.4), '#e23b3b'); b.flat(rr(31.2, 32.8, 2.2, 1.6, 0.4), '#3bd16f'); b.flat(rr(34, 32.8, 1.6, 1.6, 0.4), '#3b8bff');
      b.flat(rr(28.4, 35.2, 7.2, 1, 0.3), gray); b.flat(rr(28.4, 36.6, 4.4, 0.6, 0.3), blkG);
      // belt with silver boxes
      b.add(rr(19.4, 43.4, 25.2, 3.4, 1.2), '#22232a', { lw: 1.2 });
      for (const bx of [22.4, 26.2, 35.4, 39.2]) b.flat(rr(bx, 43.9, 2.4, 2.4, 0.4), gray);
      b.add(rr(29.4, 43.1, 5.2, 4, 0.8), '#b9c0cc', { lw: 0.9 }); b.flat(rr(30.4, 44.2, 3.2, 1.8, 0.4), '#e23b3b');
      // helmet: glossy dome flaring out into a wide skirt at the neck
      b.add(D`M19.6 26.6L22.4 15.6Q22.6 3.4 32 3.2Q41.4 3.4 41.6 15.6L44.4 26.6Q38.6 28.6 32 28.4Q25.4 28.6 19.6 26.6Z`, blk, { sd: '#000000', so: 1.6, lw: 1.8 });
      b.flat(D`M25 7.6Q28.4 4.6 32 4.6Q30.4 5.6 29.2 8.6Q27.4 9.6 25 7.6Z`, blkG, { op: 0.9 }); // gloss
      b.line(D`M32 4V12.4`, blkL, 1, { op: 0.9 }); // centre ridge
      b.line(D`M41.2 13.4Q41 5.4 34.6 3.8M41.8 17.4L44 26`, '#8a7cff', 0.7, { op: 0.75 }); // cool rim light
      // face plate: angular brow, lenses, nose ridge, triangular grille
      b.add(D`M23.6 12.4Q32 10.4 40.4 12.4L39.4 22.6L35.6 26.4H28.4L24.6 22.6Z`, '#26272e', { lw: 1.3 });
      b.add(D`M24.8 13.6L31 13.4L30.4 17.6Q27.6 18.4 25.4 17Z`, '#0b0b0e', { lw: 0.8 });
      b.add(D`M39.2 13.6L33 13.4L33.6 17.6Q36.4 18.4 38.6 17Z`, '#0b0b0e', { lw: 0.8 });
      b.flat(D`M25.8 14.2L28.6 14.1L27 15.6Z`, '#8a90a0', { op: 0.7 }); b.flat(D`M34 14.1L36.8 14.2L35.4 15.6Z`, '#8a90a0', { op: 0.7 });
      b.add(D`M30.6 17.6H33.4L34 20.6H30Z`, blkL, { lw: 0.7 });
      b.add(D`M28.2 21.4H35.8L32 26.2Z`, '#3a3c46', { lw: 0.9 });
      b.line(D`M30 22.4L31.2 25M32 22.4V25.6M34 22.4L32.8 25`, '#111116', 0.55);
      b.flat(rr(24.6, 21.6, 2.6, 1.6, 0.4), gray, { op: 0.8 }); b.flat(rr(36.8, 21.6, 2.6, 1.6, 0.4), gray, { op: 0.8 });
      b.s.meta = { hipL: [27.8, 48], hipR: [36.2, 48], shoulderR: [42.8, 29.4], headTop: 3.2, hx: 32, hy: 14, hr: 10, noLegs: false, float: false, body: 'tall' };
      // right arm holding a red laser sword (swings when attacking)
      b.L = 'prop';
      b.sh(D`M43 28.6Q47.6 29.8 48.6 35.4L49.2 43L44.6 43.8L43.4 36.6Z`, blk, { sd: '#000000' });
      b.flat(D`M48.6 42.4L56.4 8.6Q59.4 6.8 62.4 9.6L55.4 43.6Z`, saber, { op: 0.22 }); // soft glow
      b.flat(D`M49.8 42.2L57.2 10.2Q59.4 8.8 61.2 10.6L54.2 43.2Z`, saber, { op: 0.3 });
      b.add(D`M50.8 41.8L57.8 11.4Q59.4 9.8 60.4 11.8L53.4 42.6Z`, saber, { lw: 1.1 });
      b.flat(D`M51.9 41.6L58.5 13Q59.1 12.2 59.4 13.2L52.7 41.9Z`, '#fff3f3', { op: 0.95 });
      b.add(D`M49.8 47.4L51.4 40.8L54.4 41.6L52.8 48.2Z`, '#b9c0cc', { lw: 1 }); // hilt
      b.flat(D`M50.6 45.2L53.6 46`, '#22232a');
      b.sh(circ(47.4, 45.8, 2.8), blkL);
      return b.s;
    },
    // Mykl from behind, for Booty Quake: the run screen swaps to this while he shakes it (cartoon jeans, PG-13)
    mykl_back(L) {
      const b = new Bld();
      const skin = L.skin, skD = dk(skin, 0.16), tee = L.outfit, teeD = mix(tee, '#8f9bb3', 0.45), cap = L.capColor || '#1f4a34';
      const hair = L.hairColor, jeans = L.outfit2, jD = dk(jeans, 0.3), stitch = '#d9a441';
      const SLIM = [0.78, 0, 0, 1, 32 * 0.22, 0];
      for (const [sx, lay] of [[-1, 'legL'], [1, 'legR']]) {
        b.L = lay; const x = 32 + sx * 3.7;
        b.sh(rr(x - 2.7, 49, 5.4, 9, 2.2), jeans);
        b.sh(D`M${x - 3.2} ${60.4}Q${x - 3.4} ${56.6} ${x} ${56.4}Q${x + 3.4} ${56.6} ${x + 3.2} ${60.4}Z`, '#f4f4f2');
        b.flat(rr(x - 3.2, 59.2, 6.4, 1.1, 0.5), '#c9ccd3');
      }
      b.L = 'main';
      b.tf = SLIM;
      b.sh(capsule(18.6, 36, 16, 47.4, 2.5), skin, { sd: skD }); b.sh(circ(15.8, 48.6, 2.7), skin, { sd: skD });
      b.sh(capsule(45.4, 36, 48, 47.4, 2.5), skin, { sd: skD }); b.sh(circ(48.2, 48.6, 2.7), skin, { sd: skD });
      // the seat of his jeans: two round cheeks, back pockets, centre seam
      b.sh(D`M20.6 40.5Q19 54.6 26.6 54.8Q30.6 55 32 51.4Q33.4 55 37.4 54.8Q45 54.6 43.4 40.5Z`, jeans, { sd: jD, so: 1.6 });
      b.flat(ell(26.4, 49.6, 3.2, 2.6), lt(jeans, 0.18), { op: 0.7 }); b.flat(ell(37.6, 49.6, 3.2, 2.6), lt(jeans, 0.18), { op: 0.7 });
      for (const px of [23.4, 34.6]) {
        b.add(rr(px, 43.8, 6, 4.6, 1), dk(jeans, 0.1), { lw: 0.8 });
        b.line(D`M${px + 0.8} ${44.8}H${px + 5.2}`, stitch, 0.55);
      }
      b.line(D`M32 41.6V51.6`, jD, 0.9);
      // tee from behind, riding up a little
      b.sh(D`M23.8 27.2Q27.2 25.8 32 25.8Q36.8 25.8 40.2 27.2Q44.2 28.6 44.6 33L44.8 41.6Q32 43.6 19.2 41.6L19.4 33Q19.8 28.6 23.8 27.2Z`, tee, { sd: teeD, so: 3 });
      b.line(D`M25 33Q25.8 37 24.8 40.6M39 33Q38.2 37 39.2 40.6M32 30.6V35.4`, teeD, 0.7);
      b.sh(D`M24.6 27Q19 27.6 16.8 32.6L14.4 39.6Q18.4 41.6 22.6 40.4L22.8 33.4Z`, tee, { sd: teeD, so: 1.8 });
      b.sh(D`M39.4 27Q45 27.6 47.2 32.6L49.6 39.6Q45.6 41.6 41.4 40.4L41.2 33.4Z`, tee, { sd: teeD, so: 1.8 });
      b.tf = null;
      // neck, collar, back of the head
      b.flat(rr(28.4, 20, 7.2, 7, 2.4), skin);
      b.add(D`M26.6 26.6Q32 28.6 37.4 26.6L37.8 27.6Q32 29.8 26.2 27.6Z`, lt(tee, 0.2), { lw: 1.2 });
      b.sh(ell(23.4, 15.4, 2.3, 3), skin, { sd: skD, lw: 1.6 }); b.sh(ell(40.6, 15.4, 2.3, 3), skin, { sd: skD, lw: 1.6 });
      b.add(circ(23.1, 18.1, 0.95), '#eef3fa', { lw: 0.8 });
      b.add(D`M24.4 12Q24.6 5.6 32 5.6Q39.4 5.6 39.6 12L39.2 19.6Q36 22.6 32 22.6Q28 22.6 24.8 19.6Z`, skin, { sd: mix(skin, skD, 0.6), so: 1.4, lw: 1.7 });
      b.flat(D`M24.5 10H39.5L39.4 15.2Q36 16.6 32 16.4Q28 16.6 24.6 15.2Z`, hair);
      b.flat(D`M24.8 15Q28 16.4 32 16.2Q36 16.4 39.2 15L39.1 17Q36 18.6 32 18.4Q28 18.6 24.9 17Z`, mix(hair, skin, 0.55));
      // cap from behind: crown, seams and button, brim edges peeking out at the sides
      b.add(D`M20.6 9.8L23.6 9.4L23.6 11L20.8 11.2Z`, dk(cap, 0.12), { lw: 1.2 });
      b.add(D`M43.4 9.8L40.4 9.4L40.4 11L43.2 11.2Z`, dk(cap, 0.12), { lw: 1.2 });
      b.sh(D`M23.4 11Q23 2.4 27.4 -0.4Q32 -2.6 36.6 -0.4Q41 2.4 40.6 11Q32 12.4 23.4 11Z`, cap, { so: 2.2 });
      b.line(D`M32 -1.6V11.6M27.2 0.2Q25.8 4.4 26.2 11.2M36.8 0.2Q38.2 4.4 37.8 11.2`, dk(cap, 0.35), 0.55);
      b.add(ell(32, -1.6, 1.3, 0.7), dk(cap, 0.2), { lw: 0.8 });
      b.s.meta = { hipL: [28.3, 50], hipR: [35.7, 50], shoulderR: [40.1, 29.5], headTop: -2.6, hx: 32, hy: 13, hr: 10, noLegs: false, float: false, body: 'slim' };
      b.L = 'prop';
      return b.s;
    }
  };

  // a hero's from-behind look, if it has one (stable object, so sprite caches key on it): backLook('b_mykl')
  const BACKS = new Map();
  function backLook(id) {
    if (BACKS.has(id)) return BACKS.get(id);
    const c = findCard(id), lk = c && c.look, key = lk && lk.custom ? lk.custom + '_back' : '';
    const out = key && CUSTOM[key] ? Object.assign({}, lk, { custom: key }) : null;
    BACKS.set(id, out); return out;
  }

  function legs(b, g, L, pants, shoe) {
    const sides = [[-1, 'legL'], [1, 'legR']];
    if (L.body === 'beast') {
      b.L = 'legL'; b.sh(ell(32 - 15, 56.5, 4.6, 3.6), dk(L.skin, 0.12));
      b.L = 'legR'; b.sh(ell(32 + 15, 56.5, 4.6, 3.6), dk(L.skin, 0.12));
    }
    for (const [s, lay] of sides) {
      b.L = lay;
      const x = 32 + s * g.legX, y1 = g.hipY - 2, y2 = g.hipY + g.legL;
      if (L.body === 'robot') {
        b.sh(rr(x - g.legW * 0.7, y1, g.legW * 1.4, y2 - y1 + 1, 1.2), '#8d99aa');
        b.sh(rr(x - 4.2 + s * 0.6, y2 - 0.5, 8.4, 4.4, 1.6), '#5a6577');
      } else if (L.body === 'beast') {
        b.sh(capsule(x, y1, x, y2 - 1, g.legW), L.skin);
        b.sh(ell(x + s * 0.6, y2 + 0.6, g.legW + 1.4, 3), lt(L.skin, 0.25));
        b.line(D`M${x + s * 0.6 - 1.5} ${y2 + 0.4}v2M${x + s * 0.6 + 1.5} ${y2 + 0.4}v2`, OL, 1.1);
      } else {
        b.sh(capsule(x, y1, x, y2 - 1, g.legW), pants);
        b.sh(D`M${x - g.legW - 0.8 + s * 0.6} ${y2 + 3.2}Q${x - g.legW - 1 + s * 0.6} ${y2 - 2.2} ${x + s * 0.6} ${y2 - 2.2}Q${x + g.legW + 1.4 + s * 1.4} ${y2 - 2} ${x + g.legW + 1.5 + s * 1.6} ${y2 + 3.2}Z`, shoe);
      }
    }
  }

  function torso(b, g, L) {
    const o = L.outfit, o2 = L.outfit2, sY = g.sY, sW = g.sW;
    if (L.suit) { // business suit: open jacket (outfit), white shirt, long tie (outfit2) hanging past the belt
      b.sh(D`M17 41Q17 33.5 25 33.5H39Q47 33.5 47 41L44.5 53Q32 56.5 19.5 53Z`, o);
      b.add(D`M26.4 33.6L32 47.5L37.6 33.6Z`, '#f4f6fa', { lw: 1.3 });
      b.add(D`M26.4 33.6L29.6 36.8L32 34.6L34.4 36.8L37.6 33.6Z`, '#ffffff', { lw: 1.1 });
      b.line(D`M25.4 34L28.6 41.6L31.2 47.6M38.6 34L35.4 41.6L32.8 47.6`, dk(o, 0.45), 1.3);
      b.add(D`M30.7 34.6H33.3L32.8 36.9H31.2Z`, dk(o2, 0.15), { lw: 1.1 });
      b.sh(D`M31.2 36.7H32.8L34.3 51.2L32 53.6L29.7 51.2Z`, o2, { lw: 1.3, so: 1.2 });
      b.flat(circ(36.4, 39, 0.9), '#ffd34d');
      b.flat(circ(37.3, 47.5, 0.75), dk(o, 0.5)); b.flat(circ(37.6, 50.6, 0.75), dk(o, 0.5));
      g.sY = sY; g.sW = sW; return;
    }
    switch (L.body) {
      case 'round':
        b.sh(ell(32, 46, 12.5, 9.5), o);
        b.sh(D`M25 38L32 44.5L39 38Z`, o2);
        b.flat(circ(32, 48.5, 1.2), dk(o, 0.45)); b.flat(circ(32, 52, 1.2), dk(o, 0.45));
        break;
      case 'tall':
        b.sh(rr(22.5, 32, 19, 19.5, 6.5), o);
        b.sh(D`M27 32L32 42L37 32Z`, o2);
        b.line(D`M32 42V50.5`, dk(o, 0.5), 1.2);
        break;
      case 'stocky':
        b.sh(D`M17 41Q17 33.5 25 33.5H39Q47 33.5 47 41L44.5 53Q32 56.5 19.5 53Z`, o);
        b.sh(rr(18.5, 43, 27, 4.6, 2.3), o2);
        break;
      case 'tiny':
        b.sh(ell(32, 51, 9.5, 6.8), o);
        b.sh(D`M27.5 45L32 49.5L36.5 45Z`, o2);
        break;
      case 'wide':
        b.sh(ell(32, 45.5, 17.5, 11.5), o);
        b.flat(ell(31, 48, 10.5, 7), lt(o, 0.22));
        b.line(D`M21 37Q23 46 24 55M43 37Q41 46 40 55`, o2, 2.4);
        break;
      case 'robot':
        b.sh(rr(19.5, 34.5, 25, 18.5, 4), o);
        b.add(rr(24.5, 38.5, 15, 9, 2.2), '#22283a', { lw: 1.6 });
        b.flat(circ(28.5, 43, 1.8), '#ff5a5a'); b.flat(circ(32.5, 43, 1.8), '#ffd34d'); b.flat(circ(36.5, 43, 1.8), '#5dff8a');
        b.flat(circ(21.8, 36.8, 0.9), dk(o, 0.4)); b.flat(circ(42.2, 36.8, 0.9), dk(o, 0.4));
        b.sh(rr(24, 51.5, 16, 3, 1.4), o2);
        break;
      case 'blob': {
        b.add(D`M9 57C5.5 38 15 18 32 18C49 18 58.5 38 55 57C48 61.5 16 61.5 9 57Z`, L.skin, { sd: dk(L.skin, 0.22), so: 3.4 });
        b.flat(ell(21, 28, 4.5, 3), '#ffffff', { op: 0.4 }); b.flat(circ(17.5, 33, 1.4), '#ffffff', { op: 0.4 });
        b.sh(D`M9.6 52.5C16 55 48 55 54.4 52.5L55 57C48 61.5 16 61.5 9 57Z`, o);
        b.flat(rr(28, 54.5, 8, 2.2, 1.1), o2);
        break;
      }
      case 'ghost': {
        b.add(D`M12.5 35C12.5 11 51.5 11 51.5 35L53 55.5Q49.5 60 46 55.5Q42.5 60 39 55.5Q35.5 60 32 55.5Q28.5 60 25 55.5Q21.5 60 18 55.5Q14.5 60 11 55.5Z`,
          L.skin, { sd: dk(L.skin, 0.18), so: 3.4 });
        b.flat(ell(21, 21, 4.5, 3), '#ffffff', { op: 0.5 });
        b.sh(D`M14 42Q32 48 50 42L50.5 46.5Q32 53 13.5 46.5Z`, o);
        b.sh(D`M44 44.5L50 52L45 51.5L42 46Z`, o2);
        break;
      }
      case 'beast':
        b.sh(ell(32, 47, 17.5, 10.5), L.skin);
        b.flat(ell(32, 49.5, 9.5, 6.5), lt(L.skin, 0.35));
        b.line(D`M15.5 43l-2 -1.5M15 47l-2.5 0M48.5 43l2 -1.5M49 47l2.5 0`, OL, 1.4);
        b.sh(D`M21 38.5Q32 44 43 38.5L43.5 42Q32 47.5 20.5 42Z`, o);
        b.sh(circ(32, 45.2, 2.2), o2);
        break;
      case 'slim':
      default:
        b.sh(D`M25 32.5H39Q40.5 32.5 40.5 34.5L39 48.5H25L23.5 34.5Q23.5 32.5 25 32.5Z`, o);
        b.sh(D`M24.2 37L38 47.5L39 44L25 34.2Z`, o2);
        break;
    }
    g.sY = sY; g.sW = sW;
  }

  function arm(b, g, L, s, c) {
    const sx = 32 + s * (g.sW - 1.5), sy = g.sY + 2.2;
    const h = s > 0 ? g.hR : g.hL;
    if (L.body === 'blob' || L.body === 'ghost') {
      b.add(capsule(32 + s * (g.sW - 5), h[1] - 1.5, h[0], h[1], 3.3), L.skin, { sd: dk(L.skin, 0.2) });
      return;
    }
    b.sh(capsule(sx, sy, h[0] - s * 0.5, h[1] - 0.8, L.body === 'stocky' || L.body === 'wide' ? 3.6 : 3), c);
    if (L.body === 'robot') b.sh(circ(sx, sy, 2.6), dk('#9aa6b6', 0.15));
  }
  function hand(b, x, y, L, s) {
    if (L.body === 'blob' || L.body === 'ghost') return;
    if (L.body === 'robot') { b.sh(D`M${x - 3.2} ${y - 2.4}A3.4 3.4 0 1 0 ${x + 3.2} ${y - 2.4}L${x + 1.4} ${y - 0.4}A1.6 1.6 0 1 1 ${x - 1.4} ${y - 0.4}Z`, '#7c879a'); return; }
    b.sh(circ(x, y, 3.3), L.body === 'beast' ? lt(L.skin, 0.2) : L.skin);
  }
  function glove(b, x, y, c, s) {
    b.sh(rr(x - 3.4, y + 1.8, 6.8, 3.6, 1.2), '#f4f1ea');
    b.sh(D`M${x - 5.4} ${y + 2.2}Q${x - 6.4} ${y - 6} ${x} ${y - 6.2}Q${x + 6.4} ${y - 6} ${x + 5.4} ${y + 2.2}Z`, c);
    b.flat(ell(x - 2, y - 3.6, 1.6, 1), '#ffffff', { op: 0.55 });
    b.line(D`M${x + s * 1.8} ${y - 1}q${-s * 1.6} 0.4 ${-s * 1.2} 3`, OL, 1.2);
  }
  function claws(b, x, y, c, s, L) {
    for (let i = -1; i <= 1; i++) b.add(poly([[x + i * 2 - 0.9, y - 1], [x + i * 3.2 + s * 0.6, y - 11.5 + Math.abs(i) * 1.5], [x + i * 2 + 0.9, y - 1]]), c, { lw: 1.4 });
    hand(b, x, y, L, s);
  }
  function shieldProp(b, g, L) {
    const x = g.hL[0] + 1.5, y = g.hL[1] - 3, pc = L.propColor;
    b.add(circ(x, y, 10.5), pc, { sd: dk(pc, 0.3), so: 2.4 });
    b.flat(circ(x, y, 7.2), lt(pc, 0.75));
    b.add(circ(x, y, 4.6), dk(pc, 0.05), { lw: 0 });
    b.flat(star(x, y, 3.6, 1.5, 5), '#ffffff');
    b.line(circ(x, y, 10.5), OL, 2.2);
  }

  // ---- props held in the right hand (local frame: grip at 0,0, pointing up)
  function propR(b, g, L) {
    const [x, y] = g.hR, pc = L.propColor, wood = '#8a5a2b', gold = '#f2c14e', steel = '#cfd8e3';
    const PS = 1.2;
    const P0 = (a) => { const c = Math.cos(a) * PS, s2 = Math.sin(a) * PS; b.tf = [c, s2, -s2, c, x, y]; };
    const end = () => { b.tf = null; };
    switch (L.prop) {
      case 'sword':
        P0(0.42);
        b.sh(D`M-2.3 -3V-20.5L0 -25.5L2.3 -20.5V-3Z`, pc); b.line(D`M0 -5V-21`, lt(pc, 0.7), 1);
        b.sh(rr(-6.2, -4.8, 12.4, 3.2, 1.5), gold); b.sh(rr(-1.4, -2, 2.8, 6.5, 1.2), '#6b4226'); b.sh(circ(0, 5.4, 1.8), gold);
        end(); break;
      case 'bigsword':
        P0(0.3);
        b.sh(D`M-3.8 -4V-30L0 -36L3.8 -30V-4Z`, pc); b.flat(D`M-1.6 -6V-29L0 -32V-6Z`, lt(pc, 0.55));
        b.flat(circ(0, -11, 1.3), dk(pc, 0.5));
        b.sh(rr(-8.5, -6.2, 17, 3.8, 1.8), dk(gold, 0.1)); b.sh(rr(-1.6, -2.5, 3.2, 8.5, 1.2), '#5a3a22'); b.sh(circ(0, 7, 2.1), gold);
        end(); break;
      case 'lightblade':
        P0(0.36);
        b.flat(capsule(0, -5, 0, -30, 4.6), pc, { op: 0.35 });
        b.add(capsule(0, -5, 0, -30, 2.4), pc, { lw: 1.6 });
        b.flat(capsule(0, -6, 0, -29, 1), '#ffffff');
        b.sh(rr(-1.9, -5.5, 3.8, 10, 1), '#b9c2cc'); b.flat(rr(-1.9, -2, 3.8, 1.3, 0), '#2b2b38'); b.flat(rr(-1.9, 1, 3.8, 1.3, 0), '#2b2b38');
        end(); break;
      case 'staff':
        P0(0.1);
        b.sh(capsule(0, 12, 0, -27, 1.7), wood);
        b.line(D`M-1.6 -27Q-4.6 -31 -2.8 -35M1.6 -27Q4.6 -31 2.8 -35`, OL, 2.6); b.line(D`M-1.6 -27Q-4.6 -31 -2.8 -35M1.6 -27Q4.6 -31 2.8 -35`, wood, 1.1);
        b.flat(circ(0, -32, 7), pc, { op: 0.3 });
        b.add(circ(0, -32, 4.4), pc, { sd: dk(pc, 0.25), so: 1.6, lw: 2 });
        b.flat(circ(-1.4, -33.6, 1.3), '#ffffff', { op: 0.9 });
        end(); break;
      case 'wand':
        P0(0.5);
        b.sh(capsule(0, 3, 0, -12, 1.2), '#3b2a1f'); b.flat(rr(-1.2, -12.5, 2.4, 2.4, 0.4), '#ffffff');
        b.flat(circ(0, -16, 5.4), pc, { op: 0.3 });
        b.add(star(0, -16, 4.6, 2, 5), pc, { sd: dk(pc, 0.2), so: 1, lw: 1.6 });
        b.flat(circ(4.5, -21, 0.9), '#ffffff'); b.flat(circ(-4.2, -20, 0.7), '#ffffff');
        end(); break;
      case 'blaster':
        P0(-0.25);
        b.sh(rr(-2, -1, 4, 7.5, 1.4), '#2f3340');
        b.sh(rr(-4, -6.8, 15, 7, 2.6), pc);
        b.sh(rr(10, -5.6, 5.5, 4.4, 1.2), '#8d99a8');
        b.flat(rr(-1, -5, 8, 1.6, 0.8), lt(pc, 0.5));
        b.add(circ(16.6, -3.4, 1.8), '#bff6ff', { lw: 1.2 });
        end(); break;
      case 'bow':
        P0(0.05);
        b.line(D`M3 -15V15`, '#efe9dc', 0.9);
        b.add(D`M2 -16Q13.5 0 2 16Q9 0 2 -16Z`, pc, { sd: dk(pc, 0.3), so: 1.2, lw: 2 });
        b.sline(D`M-4 0H12`, '#b07a3c', 1.2);
        b.add(poly([[12, -2.2], [16, 0], [12, 2.2]]), '#cfd8e3', { lw: 1.4 });
        b.add(poly([[-4, 0], [-7, -2.4], [-5.5, 0], [-7, 2.4]]), '#e85a5a', { lw: 1.2 });
        end(); break;
      case 'hammer':
        P0(0.32);
        b.sh(capsule(0, 6, 0, -15, 1.6), wood);
        b.sh(rr(-8.5, -24, 17, 10, 2.6), pc);
        b.flat(rr(-8.5, -21.8, 17, 1.6, 0), dk(pc, 0.35)); b.flat(rr(-8.5, -17.6, 17, 1.6, 0), dk(pc, 0.35));
        b.line(rr(-8.5, -24, 17, 10, 2.6), OL, 2.2);
        end(); break;
      case 'pan':
        P0(0.4);
        b.sh(capsule(0, 4, 0, -7, 1.4), '#2b2b38');
        b.add(circ(0, -15.5, 8), pc, { sd: dk(pc, 0.35), so: 1.8 });
        b.flat(circ(-0.6, -16.2, 5.8), lt(pc, 0.15));
        b.flat(ell(-2.6, -18.6, 2, 1.2), '#ffffff', { op: 0.5 });
        end(); break;
      case 'book':
        P0(-0.15);
        b.sh(rr(-10, -9, 20, 13.5, 2), pc);
        b.add(D`M-8.8 -8Q-4.5 -10 0 -7.2V3Q-4.5 0.8 -8.8 2.6Z`, '#fbf6e8', { lw: 1.4 });
        b.add(D`M8.8 -8Q4.5 -10 0 -7.2V3Q4.5 0.8 8.8 2.6Z`, '#f0e8d2', { lw: 1.4 });
        b.line(D`M-7 -4.5Q-4 -5.6 -2 -4.4M-7 -1.6Q-4 -2.6 -2 -1.5M2 -4.4Q4 -5.6 7 -4.5M2 -1.5Q4 -2.6 7 -1.6`, '#9aa0b8', 0.9);
        b.flat(star(0, -14, 2.6, 1.1, 4), '#ffe14d'); b.flat(star(5.5, -12.5, 1.6, 0.7, 4), '#bff6ff');
        end(); break;
      case 'bomb':
        P0(0);
        b.add(circ(1, -6, 6.6), pc, { sd: dk(pc, 0.35), so: 1.8 });
        b.flat(ell(-1.4, -8.6, 2, 1.4), '#ffffff', { op: 0.55 });
        b.sh(rr(-1, -14.4, 4, 3, 0.8), '#8d99a8');
        b.line(D`M1 -14.5Q2 -19 6 -18.5`, '#d8c39a', 1.6);
        b.add(star(6.8, -19.2, 3.2, 1.3, 6), '#ffb02e', { lw: 1.2 }); b.flat(circ(6.8, -19.2, 1), '#fff6a0');
        end(); break;
      case 'axe':
        P0(0.3);
        b.sh(capsule(0, 7, 0, -20, 1.6), wood);
        b.add(D`M0.8 -21Q12 -24.5 12.5 -14Q12.5 -7.5 0.8 -10Z`, pc, { sd: dk(pc, 0.25), so: 1.6 });
        b.line(D`M10.8 -21Q12.4 -15.5 10.8 -9.6`, lt(pc, 0.7), 1.1);
        b.sh(rr(-2, -21, 4, 11.5, 1), dk(pc, 0.3));
        end(); break;
      case 'spear':
        P0(0.12);
        b.sh(capsule(0, 13, 0, -26, 1.3), wood);
        b.add(D`M0 -37Q4.6 -31 2.6 -26H-2.6Q-4.6 -31 0 -37Z`, pc, { sd: dk(pc, 0.25), so: 1.2 });
        b.sh(rr(-2, -26.5, 4, 2.8, 0.8), '#c0392b');
        end(); break;
      case 'guitar': {
        b.tf = rot(0.95, 33.5, 47.5);
        b.sh(rr(-1.5, -27, 3, 16, 0.6), '#6b4226');
        b.sh(rr(-2.6, -32, 5.2, 6, 1.4), '#2b2b38');
        b.add(D`M0 -12.5C7.5 -12.5 7.5 -5 4.6 -3C10.5 0 9.5 10.5 0 10.5C-9.5 10.5 -10.5 0 -4.6 -3C-7.5 -5 -7.5 -12.5 0 -12.5Z`, pc, { sd: dk(pc, 0.3), so: 2 });
        b.flat(circ(0, -1.5, 2.6), '#2b1d16');
        b.sh(rr(-3.2, 4, 6.4, 1.8, 0.6), '#2b2b38');
        b.line(D`M-0.8 -27V5M0.8 -27V5`, '#f2ecd8', 0.5);
        b.tf = null;
        arm(b, g, L, 1, L.body === 'beast' ? L.skin : L.body === 'robot' ? '#9aa6b6' : L.outfit);
        break;
      }
      case 'mic':
        P0(-0.45);
        b.line(D`M0 4Q-2 10 3 13`, OL, 1.2);
        b.sh(capsule(0, 4, 0, -5, 1.9), pc);
        b.add(circ(0, -8.6, 3.8), '#c7ccd6', { sd: '#8d94a3', so: 1.2 });
        b.line(D`M-3.4 -8.6H3.4M0 -12.2V-5M-2.6 -11.2L2.6 -6M2.6 -11.2L-2.6 -6`, '#6b7280', 0.6);
        b.line(circ(0, -8.6, 3.8), OL, 1.8);
        end(); break;
      case 'claws': claws(b, x, y, pc, 1, L); return;
      case 'fists': glove(b, x, y, pc, 1); return;
      case 'trident':
        P0(0.12);
        b.sh(capsule(0, 13, 0, -24, 1.4), dk(pc, 0.35));
        b.add(D`M-8 -24.5Q-8 -21.5 0 -21.5Q8 -21.5 8 -24.5V-33L9.6 -30.5L6.2 -31V-26Q0 -24.6 -6.2 -26V-31L-9.6 -30.5L-8 -33Z`, pc, { sd: dk(pc, 0.25), so: 1.2 });
        b.add(D`M-1.5 -23V-32H-3L0 -38.5L3 -32H1.5V-23Z`, pc, { sd: dk(pc, 0.25), so: 1 });
        end(); break;
      case 'scythe':
        P0(0.16);
        b.sh(capsule(0, 13, 0, -26, 1.5), '#5a3a22');
        b.add(D`M-1 -27Q14 -36 24 -21Q13 -29 -0.6 -22Z`, pc, { sd: dk(pc, 0.3), so: 1.3 });
        b.line(D`M2 -27Q13 -32 21 -23`, lt(pc, 0.7), 0.9);
        b.sh(rr(-2.2, -28.5, 4.4, 3.6, 1), '#2b2b38');
        end(); break;
      case 'whip':
        P0(0.2);
        b.sline(D`M0 -4C6 -18 18 -12 15 -2S19 12 26 6`, pc, 1.8);
        b.sh(capsule(0, 4, 0, -5, 1.8), '#5a3a22'); b.flat(rr(-1.8, -2, 3.6, 1.4, 0), '#f2c14e');
        end(); break;
      case 'phone':
        P0(-0.2);
        b.sh(rr(-4.6, -9.5, 9.2, 15, 2), pc);
        b.add(rr(-3.3, -7.8, 6.6, 10.4, 1), '#9fe3ff', { lw: 0 });
        b.flat(D`M-3.3 -3L1.5 -7.8H3.3V-6L-3.3 0.6Z`, '#ffffff', { op: 0.6 });
        b.flat(circ(0, 4.2, 0.8), dk(pc, 0.5));
        end(); break;
      case 'umbrella':
        P0(0.3);
        b.sline(D`M0 5V-22`, '#3b3b48', 1.2);
        b.sline(D`M0 5Q0 9 -3 8.5`, '#3b3b48', 1.2);
        b.add(D`M-17 -20Q-16 -37 0 -38Q16 -37 17 -20Q12.8 -23.5 8.5 -20Q4.3 -23.5 0 -20Q-4.3 -23.5 -8.5 -20Q-12.8 -23.5 -17 -20Z`, pc, { sd: dk(pc, 0.25), so: 2 });
        b.line(D`M0 -38Q-5 -30 -8.5 -20M0 -38Q5 -30 8.5 -20`, dk(pc, 0.4), 1.1);
        b.add(circ(0, -38.6, 1.4), '#3b3b48', { lw: 1 });
        end(); break;
      case 'broom':
        P0(-0.55);
        b.sh(capsule(0, -14, 0, 8, 1.3), wood);
        b.add(D`M-4.6 9.5H4.6L8 21Q0 23.5 -8 21Z`, '#e8c15a', { sd: '#c99a32', so: 1.4 });
        b.line(D`M-2.5 12L-4.2 21.5M0 12V22.4M2.5 12L4.2 21.5`, '#a07a22', 0.9);
        b.sh(rr(-5.2, 7.5, 10.4, 3.4, 1), pc);
        end(); break;
      case 'pizza':
        P0(0.75);
        b.add(D`M-8.6 -15L8.6 -15L0 3Z`, '#ffd34d', { sd: '#f0a92a', so: 1.6 });
        b.flat(D`M-3 -6Q-2.5 -2 -1 -3Q0 -6 -0.5 -8Z`, '#ffd34d');
        b.sh(capsule(-8.6, -16, 8.6, -16, 2.1), '#d98b3a');
        b.add(circ(-3.2, -10.5, 1.9), '#d6453b', { lw: 1 }); b.add(circ(2.8, -11.2, 1.7), '#d6453b', { lw: 1 }); b.add(circ(0, -5.2, 1.5), '#d6453b', { lw: 1 });
        end(); break;
      case 'banana':
        P0(0.15);
        b.add(D`M-1.5 -15C12 -11 13 4 2 10C5.5 1 3.5 -8 -3.4 -11Z`, pc, { sd: dk(pc, 0.22), so: 1.4 });
        b.flat(D`M-1 -15L-2.6 -12L-3.4 -14.6Z`, '#6b4a22');
        b.flat(D`M2 9L3.2 7.2L4 8.6Z`, '#3b2a1f');
        end(); break;
      case 'shield':
      case 'none':
      default:
        break;
    }
    hand(b, x, y, L, 1);
  }

  // ---- extras
  function backExtra(b, g, L) {
    const sY = g.sY, sW = g.sW, o2 = L.outfit2;
    switch (L.extra) {
      case 'cape':
        b.add(D`M${32 - sW - 2.5} ${sY - 1.5}Q32 ${sY - 5} ${32 + sW + 2.5} ${sY - 1.5}L${32 + sW + 12} 59Q${32 + sW + 6} 62 32 61Q${32 - sW - 6} 62 ${32 - sW - 12} 59Z`, o2, { sd: dk(o2, 0.3), so: 3 });
        b.flat(D`M${32 + sW + 4} ${sY + 6}L${32 + sW + 10} 57`, dk(o2, 0.3));
        break;
      case 'wings': {
        const c = lt(o2, 0.15);
        for (const s of [-1, 1]) {
          const X = v => 32 + s * v;
          b.sh(D`M${X(sW - 3)} ${sY + 1}C${X(sW + 8)} ${sY - 14} ${X(sW + 22)} ${sY - 12} ${X(sW + 21)} ${sY - 3}C${X(sW + 20)} ${sY + 1} ${X(sW + 17)} ${sY + 2} ${X(sW + 16)} ${sY + 3}C${X(sW + 17)} ${sY + 6} ${X(sW + 13)} ${sY + 8} ${X(sW + 10)} ${sY + 7}C${X(sW + 9)} ${sY + 11} ${X(sW + 4)} ${sY + 11} ${X(sW - 1)} ${sY + 8}Z`, c);
          b.line(D`M${X(sW + 3)} ${sY - 1}Q${X(sW + 10)} ${sY - 4} ${X(sW + 16)} ${sY - 2}M${X(sW + 3)} ${sY + 3}Q${X(sW + 8)} ${sY + 2} ${X(sW + 12)} ${sY + 3}`, dk(c, 0.35), 1);
        }
        break;
      }
      case 'tail': {
        const c = L.body === 'robot' ? '#8d99aa' : L.skin;
        b.sline(D`M38 52Q52 56 53 46Q54 38 58 36`, c, 3.6);
        b.add(D`M57 33Q63 32 61 38Q58 39 56 37Z`, dk(c, 0.15), { lw: 1.6 });
        break;
      }
      case 'backpack':
        b.sh(rr(32 - sW - 3.5, sY - 2.5, 2 * sW + 7, 17, 5), o2);
        b.sh(rr(32 - sW - 4.5, sY + 6, 5, 8, 2), dk(o2, 0.1)); b.sh(rr(32 + sW - 0.5, sY + 6, 5, 8, 2), dk(o2, 0.1));
        break;
      case 'jetpack':
        for (const s of [-1, 1]) {
          const x = 32 + s * (sW + 3);
          b.add(D`M${x - 2.6} ${sY + 13}L${x} ${sY + 22}L${x + 2.6} ${sY + 13}Z`, '#ffb02e', { lw: 1.4 });
          b.flat(D`M${x - 1.2} ${sY + 13}L${x} ${sY + 18}L${x + 1.2} ${sY + 13}Z`, '#fff6a0');
          b.sh(rr(x - 4.2, sY - 9, 8.4, 22.5, 4), '#c3ccd8');
          b.sh(rr(x - 4.2, sY - 9, 8.4, 5, 2.4), '#e23b3b');
        }
        break;
      case 'shell':
        b.sh(ell(32, sY + 8, sW + 10.5, 14.5), o2);
        b.line(D`M${32 - sW - 6} ${sY + 4}L${32 - sW - 1} ${sY + 6}M${32 + sW + 6} ${sY + 4}L${32 + sW + 1} ${sY + 6}M${32 - sW - 6} ${sY + 15}L${32 - sW - 1} ${sY + 13}M${32 + sW + 6} ${sY + 15}L${32 + sW + 1} ${sY + 13}`, dk(o2, 0.45), 1.3);
        break;
      default: break;
    }
  }

  function frontExtra(b, g, L) {
    const sY = g.sY, sW = g.sW, o2 = L.outfit2;
    const blobby = L.body === 'blob' || L.body === 'ghost';
    const nY = blobby ? g.hy + g.hr * 0.95 : Math.max(sY + 1.5, g.hy + g.hr + 0.6); // neck line (just under the chin)
    switch (L.extra) {
      case 'cape':
        b.sh(circ(32 - sW + 2.5, sY + 2, 2), '#f2c14e'); b.sh(circ(32 + sW - 2.5, sY + 2, 2), '#f2c14e');
        break;
      case 'backpack':
        b.sline(D`M${32 - sW + 2.5} ${sY + 1}Q${32 - sW + 1} ${sY + 8} ${32 - sW + 3} ${sY + 14}M${32 + sW - 2.5} ${sY + 1}Q${32 + sW - 1} ${sY + 8} ${32 + sW - 3} ${sY + 14}`, o2, 1.6);
        break;
      case 'belt': {
        const y = blobby ? 51 : (g.hipY || 52) - 4.5;
        const w = L.body === 'wide' ? 15.5 : L.body === 'beast' ? 16 : L.body === 'slim' || L.body === 'tiny' ? 8.6 : sW + 0.5;
        b.sh(rr(32 - w, y, 2 * w, 3.8, 1.5), '#3a2a22');
        b.add(rr(29, y - 0.8, 6, 5.4, 1.2), '#f2c14e', { lw: 1.5 }); b.flat(rr(30.8, y + 1, 2.4, 1.8, 0.4), '#3a2a22');
        break;
      }
      case 'armor': {
        const c = '#c3ccd8';
        b.sh(D`M${32 - sW + 1} ${sY + 1}H${32 + sW - 1}L${32 + sW - 3} ${sY + 12}Q32 ${sY + 15} ${32 - sW + 3} ${sY + 12}Z`, c);
        b.line(D`M32 ${sY + 2}V${sY + 13}`, dk(c, 0.3), 1.2);
        b.sh(ell(32 - sW, sY + 1.5, 5, 3.8), c); b.sh(ell(32 + sW, sY + 1.5, 5, 3.8), c);
        break;
      }
      case 'tie':
        b.add(D`M30.4 ${nY}H33.6L33 ${nY + 2.6}H31Z`, dk(o2, 0.15), { lw: 1.3 });
        b.sh(D`M31 ${nY + 2.4}H33L34.6 ${nY + 11}L32 ${nY + 13.5}L29.4 ${nY + 11}Z`, o2, { lw: 1.6 });
        break;
      case 'scarf':
        b.sh(D`M${32 - sW - 1} ${nY - 1.5}Q32 ${nY + 4.5} ${32 + sW + 1} ${nY - 1.5}L${32 + sW + 0.5} ${nY + 2.5}Q32 ${nY + 8.5} ${32 - sW - 0.5} ${nY + 2.5}Z`, o2);
        b.sh(D`M${32 - sW + 2} ${nY + 3}L${32 - sW - 1.5} ${nY + 13}L${32 - sW + 3.5} ${nY + 13.5}L${32 - sW + 5.5} ${nY + 4}Z`, o2);
        b.line(D`M${32 - sW - 0.3} ${nY + 9.5}L${32 - sW + 4.2} ${nY + 10}`, lt(o2, 0.5), 1.2);
        break;
      case 'shell':
        if (!blobby) {
          b.sh(ell(32, sY + 9, Math.min(sW * 0.75, 9), 7.5), '#f1dc8f');
          b.line(D`M${32 - 5} ${sY + 6.5}H${32 + 5}M${32 - 5.6} ${sY + 10}H${32 + 5.6}`, '#b89a4a', 1);
        }
        break;
      case 'bowtie':
        b.sh(D`M32 ${nY + 2}L26.5 ${nY - 1}V${nY + 5}Z`, o2, { lw: 1.6 }); b.sh(D`M32 ${nY + 2}L37.5 ${nY - 1}V${nY + 5}Z`, o2, { lw: 1.6 });
        b.add(rr(30.4, nY + 0.4, 3.2, 3.2, 1), dk(o2, 0.2), { lw: 1.4 });
        break;
      case 'chain':
        b.line(D`M${32 - sW + 2} ${nY}Q32 ${nY + 11} ${32 + sW - 2} ${nY}`, OL, 3.2);
        b.line(D`M${32 - sW + 2} ${nY}Q32 ${nY + 11} ${32 + sW - 2} ${nY}`, '#ffcd3c', 1.6, { dash: '1.6 1' });
        b.add(circ(32, nY + 6.8, 3.4), '#ffcd3c', { sd: '#d99a12', so: 1, lw: 1.6 });
        b.flat(star(32, nY + 6.8, 2.1, 0.9, 5), '#fff3b0');
        break;
      default: break;
    }
    if (L.emblem && !blobby) { // chest emblem: a diamond badge (emblem colour) with a bold "D" in outfit2
      const ey = sY + 6.6, ew = Math.min(6.2, sW * 0.55), eh = 4.6;
      b.add(D`M${32 - ew} ${ey - eh * 0.45}L${32 - ew * 0.62} ${ey - eh}H${32 + ew * 0.62}L${32 + ew} ${ey - eh * 0.45}L32 ${ey + eh}Z`, L.emblem, { lw: 1.4, sd: dk(L.emblem, 0.25), so: 0.9 });
      b.add(D`M30.2 ${ey - 2.9}H32.4Q35.2 ${ey - 2.9} 35.2 ${ey - 0.4}Q35.2 ${ey + 2.1} 32.4 ${ey + 2.1}H30.2ZM31.7 ${ey - 1.6}V${ey + 0.8}H32.3Q33.6 ${ey + 0.8} 33.6 ${ey - 0.4}Q33.6 ${ey - 1.6} 32.3 ${ey - 1.6}Z`, L.outfit2, { lw: 0.7 });
    }
  }

  function faceExtra(b, g, L) {
    const { hx, hy, hr } = g, ex = hr * 0.37, ey = hy + hr * 0.1, er = hr * 0.155;
    switch (L.extra) {
      case 'glasses':
        for (const s of [-1, 1]) { b.flat(circ(hx + s * ex, ey, er * 1.85), '#dff4ff', { op: 0.35 }); b.line(circ(hx + s * ex, ey, er * 1.85), OL, 1.7); }
        b.line(D`M${hx - ex + er * 1.85} ${ey - 0.5}Q${hx} ${ey - 2} ${hx + ex - er * 1.85} ${ey - 0.5}`, OL, 1.5);
        break;
      case 'eyepatch':
        b.line(D`M${hx - hr * 0.96} ${ey - er * 0.2}L${hx + hr * 0.9} ${hy - hr * 0.55}`, OL, 1.4);
        b.add(ell(hx - ex, ey + 0.3, er * 1.6, er * 1.5), '#1d1a24', { lw: 1.4 });
        break;
      case 'mask':
        b.add(rr(hx - hr * 0.86, ey - er * 1.7, hr * 1.72, er * 3.4, er * 1.7) + ell(hx - ex, ey, er * 1.25, er * 1.35) + ell(hx + ex, ey, er * 1.25, er * 1.35),
          '#1d1a24', { eo: true, lw: 1.4 });
        break;
      default: break;
    }
  }
  function beard(b, g, L) {
    const { hx, hy, hr } = g, my = hy + hr * 0.52;
    b.sh(D`M${hx - hr * 0.9} ${hy + hr * 0.1}Q${hx - hr * 0.95} ${hy + hr * 1.25} ${hx} ${hy + hr * 1.5}Q${hx + hr * 0.95} ${hy + hr * 1.25} ${hx + hr * 0.9} ${hy + hr * 0.1}Q${hx + hr * 0.62} ${my + 2.5} ${hx} ${my + 2.4}Q${hx - hr * 0.62} ${my + 2.5} ${hx - hr * 0.9} ${hy + hr * 0.1}Z`, L.hairColor);
  }
  function mustache(b, g, L) {
    const { hx, hy, hr } = g, my = hy + hr * 0.52 - 1.2;
    b.sh(D`M${hx} ${my - 1.6}Q${hx - 3.5} ${my - 3.6} ${hx - 6.5} ${my - 1}Q${hx - 8.6} ${my + 0.4} ${hx - 8.8} ${my - 2.4}Q${hx - 8} ${my + 2.6} ${hx - 3.5} ${my + 1.6}Q${hx - 1.2} ${my + 1} ${hx} ${my}Q${hx + 1.2} ${my + 1} ${hx + 3.5} ${my + 1.6}Q${hx + 8} ${my + 2.6} ${hx + 8.8} ${my - 2.4}Q${hx + 8.6} ${my + 0.4} ${hx + 6.5} ${my - 1}Q${hx + 3.5} ${my - 3.6} ${hx} ${my - 1.6}Z`, L.hairColor, { lw: 1.8 });
  }

  // ---- face
  function dotEye(b, x, y, er, gz) {
    b.flat(ell(x, y + gz, er * 0.8, er), OL);
    b.flat(circ(x - er * 0.25, y - er * 0.4 + gz, er * 0.36), '#ffffff');
    b.flat(circ(x + er * 0.25, y + er * 0.42 + gz, er * 0.16), '#ffffff');
  }
  function bigEye(b, x, y, rx, ry, pr, px, py, pcol) {
    b.add(ell(x, y, rx, ry), '#ffffff', { lw: 1.5 });
    b.flat(circ(x + px, y + py, pr), pcol || OL);
    if (pcol) b.flat(circ(x + px, y + py, pr * 0.5), OL);
    b.flat(circ(x + px - pr * 0.35, y + py - pr * 0.4, pr * 0.38), '#ffffff');
  }
  function face(b, g, L, gz, part) {
    const { hx, hy, hr } = g, ex = hr * 0.37, ey = hy + hr * 0.1, er = hr * 0.16, my = hy + hr * 0.52;
    const blush = () => { b.flat(ell(hx - hr * 0.62, ey + hr * 0.3, 2.6, 1.6), '#ff6f8a', { op: 0.45 }); b.flat(ell(hx + hr * 0.62, ey + hr * 0.3, 2.6, 1.6), '#ff6f8a', { op: 0.45 }); };
    const brow = (s, inner, outer, w) => b.line(D`M${hx + s * (ex + er * 1.5)} ${ey - er - outer}L${hx + s * (ex - er * 1.4)} ${ey - er - inner}`, OL, w || 2.1);
    const F = L.face;
    if (part === 'eyes') {
      switch (F) {
        case 'smile': case 'grin': case 'fangs': case 'beak': case 'snout':
          dotEye(b, hx - ex, ey, er, gz); dotEye(b, hx + ex, ey, er, gz);
          if (F !== 'beak' && F !== 'snout') blush();
          if (F === 'snout' || F === 'beak') blush();
          break;
        case 'angry':
          dotEye(b, hx - ex, ey + 0.6, er * 0.9, gz); dotEye(b, hx + ex, ey + 0.6, er * 0.9, gz);
          brow(-1, -0.6, 2.4, 2.4); brow(1, -0.6, 2.4, 2.4);
          break;
        case 'derp':
          bigEye(b, hx - ex - 0.6, ey, er * 1.55, er * 1.7, 1.3, -1, 1.4 + gz * 0.5);
          bigEye(b, hx + ex + 0.4, ey + 0.6, er * 1.05, er * 1.1, 1, 0.8, -0.9);
          break;
        case 'cool':
          for (const s of [-1, 1]) {
            b.add(D`M${hx + s * 1} ${ey - er * 1.5}H${hx + s * (ex + er * 2)}Q${hx + s * (ex + er * 2.1)} ${ey + er * 1.8} ${hx + s * ex} ${ey + er * 1.6}Q${hx + s * 1.2} ${ey + er * 1.4} ${hx + s * 1} ${ey - er * 1.5}Z`, '#1a1a2a', { lw: 1.6 });
            b.line(D`M${hx + s * (ex - er * 0.6) - 1} ${ey + er * 0.6}L${hx + s * (ex - er * 0.6) + 1.2} ${ey - er * 0.8}`, '#ffffff', 1, { op: 0.85 });
          }
          b.line(D`M${hx - ex - er * 2} ${ey - er * 1.5}H${hx + ex + er * 2}`, OL, 1.8);
          break;
        case 'grumpy':
          for (const s of [-1, 1]) {
            const x = hx + s * ex;
            dotEye(b, x, ey + 0.4, er, gz * 0.5);
            b.flat(rr(x - er * 1.1, ey - er * 1.3, er * 2.2, er * 1.25, 0.4), L.skin);
            b.line(D`M${x - er * 1.15} ${ey - 0.1}H${x + er * 1.15}`, OL, 1.8);
          }
          brow(-1, 0.4, 1.2, 2.2); brow(1, 0.4, 1.2, 2.2);
          break;
        case 'scared':
          bigEye(b, hx - ex, ey, er * 1.25, er * 1.45, 0.95, 0, gz * 0.4);
          bigEye(b, hx + ex, ey, er * 1.25, er * 1.45, 0.95, 0, gz * 0.4);
          brow(-1, 3.4, 1.6, 1.8); brow(1, 3.4, 1.6, 1.8);
          b.add(D`M${hx + hr * 0.82} ${hy - hr * 0.5}Q${hx + hr * 0.62} ${hy - hr * 0.18} ${hx + hr * 0.82} ${hy - hr * 0.08}Q${hx + hr * 1.02} ${hy - hr * 0.18} ${hx + hr * 0.82} ${hy - hr * 0.5}Z`, '#8fdcff', { lw: 1.3 });
          break;
        case 'sleepy':
          for (const s of [-1, 1]) b.line(D`M${hx + s * ex - er * 1.1} ${ey}Q${hx + s * ex} ${ey + er * 1.2} ${hx + s * ex + er * 1.1} ${ey}`, OL, 1.9);
          blush();
          break;
        case 'evil':
          for (const s of [-1, 1]) {
            const x = hx + s * ex;
            b.add(poly([[x - s * er * 1.3, ey - er * 0.2], [x + s * er * 1.4, ey - er * 0.9], [x + s * er * 0.8, ey + er * 1.0], [x - s * er * 0.9, ey + er * 0.8]]), '#ffe14d', { lw: 1.4 });
            b.flat(ell(x + s * 0.2, ey + 0.1 + gz * 0.3, er * 0.35, er * 0.8), '#c0161f');
          }
          brow(-1, -1.2, 2.6, 2.5); brow(1, -1.2, 2.6, 2.5);
          break;
        case 'robot':
          for (const s of [-1, 1]) {
            b.flat(rr(hx + s * ex - er * 1.7, ey - er * 1.7, er * 3.4, er * 3.4, 1.4), '#5ff2ff', { op: 0.35 });
            b.add(rr(hx + s * ex - er * 1.15, ey - er * 1.15 + gz * 0.3, er * 2.3, er * 2.3, 0.8), '#5ff2ff', { lw: 1.5 });
            b.flat(rr(hx + s * ex - er * 0.8, ey - er * 0.8 + gz * 0.3, er * 0.8, er * 0.8, 0.2), '#ffffff');
          }
          break;
        case 'visor':
          b.add(rr(hx - hr * 0.86, ey - er * 1.7, hr * 1.72, er * 3.4, er * 1.6), '#25295a', { lw: 1.8 });
          b.flat(rr(hx - hr * 0.74, ey - er * 1.05, hr * 1.48, er * 2.1, er), '#3fc5ff');
          b.flat(rr(hx - hr * 0.74, ey + er * 0.1, hr * 1.48, er * 0.95, er * 0.5), '#2a8fe0');
          b.flat(D`M${hx - hr * 0.4} ${ey - er * 1.05}h3.2l-3.4 ${er * 2.1}h-3.2Z`, '#ffffff', { op: 0.7 });
          break;
        default:
          dotEye(b, hx - ex, ey, er, gz); dotEye(b, hx + ex, ey, er, gz);
      }
      return;
    }
    // mouth
    switch (F) {
      case 'smile':
        b.line(D`M${hx - 3.4} ${my - 0.8}Q${hx} ${my + 3} ${hx + 3.4} ${my - 0.8}`, OL, 1.9);
        break;
      case 'grin':
        b.add(D`M${hx - 5.2} ${my - 1.6}Q${hx} ${my - 0.4} ${hx + 5.2} ${my - 1.6}Q${hx + 4.6} ${my + 5} ${hx} ${my + 5}Q${hx - 4.6} ${my + 5} ${hx - 5.2} ${my - 1.6}Z`, '#7a1f2e', { lw: 1.6 });
        b.flat(D`M${hx - 4.4} ${my - 1}Q${hx} ${my - 0.1} ${hx + 4.4} ${my - 1}L${hx + 4} ${my + 0.9}Q${hx} ${my + 1.6} ${hx - 4} ${my + 0.9}Z`, '#ffffff');
        b.flat(ell(hx + 0.4, my + 3.4, 2.4, 1.2), '#ff7a8a');
        break;
      case 'angry':
        b.add(rr(hx - 3.6, my - 0.2, 7.2, 3.2, 1.2), '#ffffff', { lw: 1.4 });
        b.line(D`M${hx - 3.6} ${my + 1.4}H${hx + 3.6}M${hx - 1.2} ${my - 0.2}V${my + 3}M${hx + 1.2} ${my - 0.2}V${my + 3}`, OL, 0.8);
        break;
      case 'derp':
        b.line(D`M${hx - 3.6} ${my}Q${hx} ${my + 2.2} ${hx + 4} ${my - 0.6}`, OL, 1.8);
        b.add(D`M${hx + 0.2} ${my + 0.9}Q${hx + 0.6} ${my + 5.4} ${hx + 2.6} ${my + 5}Q${hx + 4} ${my + 4.4} ${hx + 3.2} ${my + 0.4}Z`, '#ff7a8a', { lw: 1.3 });
        break;
      case 'cool':
        b.line(D`M${hx - 2.6} ${my + 0.8}Q${hx + 1} ${my + 1.8} ${hx + 3.8} ${my - 1}`, OL, 1.9);
        break;
      case 'grumpy':
        b.line(D`M${hx - 3.4} ${my + 1.8}Q${hx} ${my - 1} ${hx + 3.4} ${my + 1.8}`, OL, 1.9);
        break;
      case 'scared':
        b.add(D`M${hx - 3.6} ${my + 1.6}Q${hx - 2.4} ${my - 1} ${hx - 1.2} ${my + 0.4}Q${hx} ${my - 1.2} ${hx + 1.2} ${my + 0.4}Q${hx + 2.4} ${my - 1} ${hx + 3.6} ${my + 1.6}Q${hx} ${my + 3.4} ${hx - 3.6} ${my + 1.6}Z`, '#7a1f2e', { lw: 1.5 });
        break;
      case 'sleepy':
        b.add(ell(hx, my + 0.6, 1.6, 1.9), '#7a1f2e', { lw: 1.4 });
        b.sline(D`M${hx + hr * 0.7} ${hy - hr * 1.15}h3.2l-3.2 3.4h3.2`, '#d6ecff', 1.1);
        break;
      case 'evil':
        b.add(D`M${hx - 6} ${my - 2.2}Q${hx} ${my + 1} ${hx + 6} ${my - 2.2}Q${hx + 3.4} ${my + 4.6} ${hx} ${my + 4.4}Q${hx - 3.4} ${my + 4.6} ${hx - 6} ${my - 2.2}Z`, '#3b0d18', { lw: 1.6 });
        b.flat(D`M${hx - 4.8} ${my - 1}L${hx - 3.6} ${my + 1.2}L${hx - 2.4} ${my - 0.2}L${hx - 1.2} ${my + 1.6}L${hx} ${my + 0.2}L${hx + 1.2} ${my + 1.6}L${hx + 2.4} ${my - 0.2}L${hx + 3.6} ${my + 1.2}L${hx + 4.8} ${my - 1}Q${hx} ${my + 1} ${hx - 4.8} ${my - 1}Z`, '#ffffff');
        break;
      case 'robot':
        b.add(rr(hx - 4.8, my - 1.2, 9.6, 3.6, 1.2), '#2a3142', { lw: 1.4 });
        b.line(D`M${hx - 2.4} ${my - 0.9}V${my + 2.1}M${hx} ${my - 0.9}V${my + 2.1}M${hx + 2.4} ${my - 0.9}V${my + 2.1}`, '#5ff2ff', 0.8);
        break;
      case 'visor':
        b.line(D`M${hx - 2.6} ${my + 0.4}Q${hx} ${my + 2.4} ${hx + 2.6} ${my + 0.4}`, OL, 1.8);
        break;
      case 'beak':
        b.add(D`M${hx - 4.6} ${my - 2.8}Q${hx} ${my - 5} ${hx + 4.6} ${my - 2.8}L${hx} ${my + 2.4}Z`, '#ffad2e', { sd: '#e07b12', so: 1, lw: 1.7 });
        b.add(D`M${hx - 2.8} ${my + 0.2}L${hx + 2.8} ${my + 0.2}L${hx} ${my + 3.4}Z`, '#e07b12', { lw: 1.4 });
        break;
      case 'snout':
        b.add(ell(hx, my - 0.8, 5.4, 3.6), mix(L.skin, '#ff9aa8', 0.35), { sd: dk(mix(L.skin, '#ff9aa8', 0.35), 0.15), so: 1, lw: 1.7 });
        b.flat(ell(hx - 1.7, my - 0.7, 0.9, 1.3), OL); b.flat(ell(hx + 1.7, my - 0.7, 0.9, 1.3), OL);
        b.line(D`M${hx - 2} ${my + 4.4}Q${hx} ${my + 5.4} ${hx + 2} ${my + 4.4}`, OL, 1.4);
        break;
      case 'fangs':
        b.line(D`M${hx - 4} ${my - 0.6}Q${hx} ${my + 2.2} ${hx + 4} ${my - 0.6}`, OL, 1.9);
        b.add(poly([[hx - 3, my + 0.4], [hx - 1.2, my + 0.9], [hx - 2.1, my + 3.6]]), '#ffffff', { lw: 1.1 });
        b.add(poly([[hx + 3, my + 0.4], [hx + 1.2, my + 0.9], [hx + 2.1, my + 3.6]]), '#ffffff', { lw: 1.1 });
        break;
      default: break;
    }
  }

  // ---- hair cap: top of head down to fy, with a fringe style back across the forehead
  function cap(g, fy, style, pad) {
    const R = g.hr + (pad == null ? 0.6 : pad), hx = g.hx, dy = fy - g.hy, dx = Math.sqrt(Math.max(1, R * R - dy * dy));
    let d = D`M${hx - dx} ${fy}A${R} ${R} 0 ${dy > 0 ? 1 : 0} 1 ${hx + dx} ${fy}`;
    if (style === 'zig') {
      const n = 6;
      for (let i = 1; i <= n; i++) { const x = hx + dx - (2 * dx) * (i - 0.5) / n; d += D`L${x} ${fy + 3.6}L${hx + dx - (2 * dx) * i / n} ${fy - 0.4}`; }
    } else if (style === 'wave') {
      const n = 5;
      for (let i = 1; i <= n; i++) { const x0 = hx + dx - (2 * dx) * (i - 1) / n, x1 = hx + dx - (2 * dx) * i / n; d += D`Q${(x0 + x1) / 2} ${fy + 4.4} ${x1} ${fy}`; }
    } else if (style === 'swoop') {
      d += D`Q${hx + dx * 0.55} ${fy + 3.5} ${hx + dx * 0.12} ${fy - 0.5}Q${hx - dx * 0.35} ${fy + 5} ${hx - dx} ${fy + 1}`;
    } else {
      d += D`Q${hx} ${fy - 2.4} ${hx - dx} ${fy}`;
    }
    return d + 'Z';
  }

  function headPre(b, g, L) {
    const { hx, hy, hr } = g, hc = L.hairColor, top = g.top || hy - hr;
    switch (L.head) {
      case 'spiky': {
        const pts = [[hx - hr * 0.95, hy + 1]];
        const n = 5;
        for (let i = 0; i <= n * 2; i++) {
          const a = Math.PI * (1.05 + (i / (n * 2)) * 0.9);
          const q = i % 2 ? hr * 0.98 : hr * (i === 0 || i === n * 2 ? 1.3 : 1.58);
          pts.push([hx + Math.cos(a) * q * 1.08, hy - 2 + Math.sin(a) * q]);
        }
        pts.push([hx + hr * 0.95, hy + 1]);
        b.sh(poly(pts), hc);
        break;
      }
      case 'curly':
        for (let a = -175; a <= -5; a += 24) { const r = a * Math.PI / 180; b.sh(circ(hx + Math.cos(r) * hr * 0.98, hy - 1 + Math.sin(r) * hr * 0.98, hr * 0.36), hc); }
        break;
      case 'afro':
        b.sh(circ(hx, hy - hr * 0.35, hr * 1.38), hc);
        for (let a = -200; a <= 20; a += 22) { const r = a * Math.PI / 180; b.sh(circ(hx + Math.cos(r) * hr * 1.32, hy - hr * 0.35 + Math.sin(r) * hr * 1.22, hr * 0.42), hc); }
        break;
      case 'bun':
        b.sh(circ(hx, top - hr * 0.12, hr * 0.42), hc);
        break;
      case 'ears':
        for (const s of [-1, 1]) { b.sh(circ(hx + s * hr * 0.74, top + hr * 0.18, hr * 0.38), hc); b.flat(circ(hx + s * hr * 0.74, top + hr * 0.2, hr * 0.2), mix(L.skin, '#ff9aa8', 0.5)); }
        break;
      case 'catears':
        for (const s of [-1, 1]) {
          b.sh(poly([[hx + s * hr * 0.98, top + hr * 0.75], [hx + s * hr * 0.88, top - hr * 0.42], [hx + s * hr * 0.12, top + hr * 0.12]]), hc);
          b.flat(poly([[hx + s * hr * 0.8, top + hr * 0.5], [hx + s * hr * 0.78, top - hr * 0.1], [hx + s * hr * 0.35, top + hr * 0.22]]), mix(L.skin, '#ff9aa8', 0.55));
        }
        break;
      case 'antennae':
        for (const s of [-1, 1]) {
          b.sline(D`M${hx + s * hr * 0.3} ${top + 3}Q${hx + s * hr * 0.35} ${top - 5} ${hx + s * hr * 0.75} ${top - 8}`, dk(hc, 0.1), 1.3);
          b.add(circ(hx + s * hr * 0.78, top - 8.5, 2.6), hc, { sd: dk(hc, 0.3), so: 1, lw: 1.8 });
          b.flat(circ(hx + s * hr * 0.78 - 0.8, top - 9.3, 0.8), '#ffffff', { op: 0.8 });
        }
        break;
      default: break;
    }
  }

  function headPost(b, g, L) {
    const { hx, hy, hr } = g, hc = L.hairColor, o2 = L.outfit2, top = g.top || hy - hr;
    const blobby = L.body === 'blob' || L.body === 'ghost';
    const fy = hy - hr * 0.28;
    switch (L.head) {
      case 'spiky': b.sh(cap(g, fy, 'zig'), hc); break;
      case 'long':
        for (const s of [-1, 1]) b.sh(D`M${hx + s * (hr + 1)} ${hy - hr * 0.4}Q${hx + s * (hr + 2)} ${hy + hr * 0.6} ${hx + s * hr * 1.0} ${hy + hr * 1.12}Q${hx + s * hr * 0.66} ${hy + hr * 0.75} ${hx + s * hr * 0.74} ${hy - hr * 0.1}Z`, hc);
        b.sh(cap(g, fy, 'swoop'), hc);
        break;
      case 'bald':
        if (!blobby) {
          b.flat(ell(hx - hr * 0.3, hy - hr * 0.62, hr * 0.34, hr * 0.18), '#ffffff', { op: 0.6 });
          for (const s of [-1, 1]) b.sh(D`M${hx + s * hr * 1.02} ${hy - hr * 0.35}Q${hx + s * hr * 1.25} ${hy - hr * 0.05} ${hx + s * hr * 1.02} ${hy + hr * 0.25}Q${hx + s * hr * 0.82} ${hy - hr * 0.05} ${hx + s * hr * 1.02} ${hy - hr * 0.35}Z`, hc, { lw: 1.6 });
        }
        break;
      case 'bun': b.sh(cap(g, fy, 'flat'), hc); b.add(rr(hx - 3, top - 1.6, 6, 2.6, 1.2), o2, { lw: 1.4 }); break;
      case 'mohawk': {
        const t = top;
        b.sh(poly([[hx - 3.4, t + 6], [hx - 5.4, t - 2], [hx - 2, t - 0.5], [hx - 2.2, t - 7.5], [hx + 1, t - 2.5], [hx + 2.6, t - 7], [hx + 3.6, t - 0.5], [hx + 4.4, t + 6]]), hc);
        break;
      }
      case 'curly': b.sh(cap(g, fy, 'wave'), hc); break;
      case 'combover': { // big golden swept-over hairdo with a front flip
        b.sh(D`M${hx - hr * 1.04} ${hy + hr * 0.05}Q${hx - hr * 1.2} ${top - hr * 0.1} ${hx - hr * 0.35} ${top - hr * 0.32}Q${hx + hr * 0.6} ${top - hr * 0.5} ${hx + hr * 1.22} ${top + hr * 0.12}Q${hx + hr * 1.32} ${top + hr * 0.55} ${hx + hr * 0.98} ${hy - hr * 0.36}Q${hx + hr * 0.7} ${top + hr * 0.42} ${hx + hr * 0.18} ${hy - hr * 0.42}Q${hx - hr * 0.5} ${hy - hr * 0.5} ${hx - hr * 0.82} ${hy - hr * 0.05}Z`, hc);
        b.line(D`M${hx - hr * 0.72} ${top + hr * 0.18}Q${hx + hr * 0.1} ${top - hr * 0.2} ${hx + hr * 0.95} ${top + hr * 0.2}M${hx - hr * 0.55} ${top + hr * 0.5}Q${hx + hr * 0.2} ${top + hr * 0.1} ${hx + hr * 0.85} ${top + hr * 0.5}`, dk(hc, 0.22), 1);
        b.flat(ell(hx - hr * 0.1, top - hr * 0.12, hr * 0.38, hr * 0.12), '#ffffff', { op: 0.35 });
        break;
      }
      case 'afro': b.sh(cap(g, fy + 0.5, 'wave', 0.4), hc); break;
      case 'ponytail': b.sh(cap(g, fy, 'swoop'), hc); b.add(circ(hx + hr * 0.62, top + hr * 0.3, 2.2), o2, { lw: 1.5 }); break;
      case 'helmet': {
        const hy2 = hy - hr * 0.12;
        b.sh(cap(g, hy2, 'none', 1.4) + '', o2);
        b.flat(rr(hx - 1.8, top + 0.8, 3.6, hy2 - top - 1.5, 1), '#ffffff', { op: 0.85 });
        b.sh(rr(hx - hr - 2, hy2 - 1.6, 2 * hr + 4, 3.8, 1.9), dk(o2, 0.15));
        b.flat(ell(hx - hr * 0.5, top + hr * 0.45, 2.4, 1.4), '#ffffff', { op: 0.5 });
        break;
      }
      case 'knight': {
        const steel = '#bcc6d3';
        b.add(ell(hx, hy - 0.6, hr + 1.8, hr + 1.4) + rr(hx - hr * 0.72, hy + hr * 0.1 - hr * 0.16 * 1.9, hr * 1.44, hr * 0.16 * 3.6, 2.4), steel, { eo: true, sd: '#8794a6', so: 2.6 });
        b.line(D`M${hx} ${top - 0.4}V${hy - hr * 0.42}`, '#8794a6', 1.4);
        b.flat(circ(hx - hr * 0.8, hy + hr * 0.1, 0.9), '#6b7688'); b.flat(circ(hx + hr * 0.8, hy + hr * 0.1, 0.9), '#6b7688');
        for (let i = -1; i <= 1; i++) b.flat(rr(hx + i * 3 - 0.6, hy + hr * 0.62, 1.2, 3, 0.5), '#3b4250');
        break;
      }
      case 'cap': {
        const f = hy - hr * 0.3;
        for (const s of [-1, 1]) b.sh(D`M${hx + s * hr * 1.01} ${f}Q${hx + s * hr * 1.12} ${f + 5} ${hx + s * hr * 0.85} ${f + 7}Q${hx + s * hr * 0.75} ${f + 3} ${hx + s * hr * 0.6} ${f}Z`, hc, { lw: 1.6 });
        const cc = L.capColor || o2; // optional look.capColor / look.capBadge (cap colour and front badge)
        b.sh(cap(g, f, 'flat', 1.2), cc);
        b.sh(D`M${hx - hr * 0.95} ${f + 0.6}Q${hx + hr * 0.2} ${f - 2.8} ${hx + hr * 1.55} ${f + 1.4}Q${hx + hr * 1.75} ${f + 4.4} ${hx + hr * 1.2} ${f + 4.4}Q${hx} ${f + 1.8} ${hx - hr * 0.95} ${f + 0.6}Z`, dk(cc, 0.15));
        b.add(circ(hx - hr * 0.05, f - hr * 0.42, hr * 0.22), L.capBadge || '#ffffff', { lw: 1.3 });
        b.add(circ(hx, top - 0.8, 1.4), dk(cc, 0.2), { lw: 1.2 });
        break;
      }
      case 'tophat': {
        const T = rot(-0.12, hx, top + 2.2);
        const prev = b.tf; b.tf = T;
        b.sh(rr(-hr * 0.6, -hr * 1.2, hr * 1.2, hr * 1.2, 2), '#2b2738');
        b.flat(rr(-hr * 0.6, -hr * 0.42, hr * 1.2, hr * 0.32, 0), o2);
        b.line(rr(-hr * 0.6, -hr * 1.2, hr * 1.2, hr * 1.2, 2), OL, 2.2);
        b.sh(ell(0, 0, hr * 1.02, hr * 0.2), '#2b2738');
        b.flat(rr(-hr * 0.45, -hr * 1.1, 2, hr * 0.6, 1), '#ffffff', { op: 0.25 });
        b.tf = prev;
        break;
      }
      case 'wizard': {
        const c = L.outfit2;
        b.sh(D`M${hx - hr * 1.0} ${top + hr * 0.42}Q${hx - hr * 0.25} ${top - hr * 0.3} ${hx + hr * 0.05} ${top - hr * 1.5}Q${hx + hr * 0.6} ${top - hr * 1.6} ${hx + hr * 1.35} ${top - hr * 1.05}Q${hx + hr * 0.7} ${top - hr * 0.8} ${hx + hr * 1.0} ${top + hr * 0.42}Z`, c);
        b.sh(ell(hx, top + hr * 0.42, hr * 1.38, hr * 0.3), dk(c, 0.1));
        b.flat(star(hx - hr * 0.15, top - hr * 0.25, 2.6, 1.1, 5), '#ffe14d');
        b.flat(star(hx + hr * 0.4, top - hr * 0.85, 1.8, 0.8, 5), '#ffe14d');
        b.flat(circ(hx + hr * 0.42, top + hr * 0.05, 0.9), '#ffe14d');
        break;
      }
      case 'crown': {
        if (!blobby) b.sh(cap(g, fy, 'flat'), hc);
        const base = top + hr * 0.3, h = hr * 0.75;
        b.add(poly([[hx - hr * 0.72, base + 1.5], [hx - hr * 0.78, base - h * 0.75], [hx - hr * 0.38, base - h * 0.3], [hx, base - h], [hx + hr * 0.38, base - h * 0.3], [hx + hr * 0.78, base - h * 0.75], [hx + hr * 0.72, base + 1.5]]),
          '#ffcd3c', { sd: '#d99a12', so: 1.6 });
        b.add(circ(hx, base - 1.5, 1.7), '#e23b3b', { lw: 1.2 });
        b.add(circ(hx - hr * 0.45, base - 1, 1.2), '#3b8bff', { lw: 1 }); b.add(circ(hx + hr * 0.45, base - 1, 1.2), '#3bd36a', { lw: 1 });
        b.add(circ(hx, base - h - 1, 1.3), '#fff3b0', { lw: 1 });
        break;
      }
      case 'hood': {
        const c = L.outfit;
        b.add(D`M${hx - hr * 1.22} ${hy + hr * 0.55}Q${hx - hr * 1.38} ${hy - hr * 1.05} ${hx} ${hy - hr * 1.42}Q${hx + hr * 1.38} ${hy - hr * 1.05} ${hx + hr * 1.22} ${hy + hr * 0.55}Q${hx} ${hy + hr * 1.25} ${hx - hr * 1.22} ${hy + hr * 0.55}Z` + ell(hx, hy + hr * 0.16, hr * 0.86, hr * 0.8),
          dk(c, 0.08), { eo: true, sd: dk(c, 0.35), so: 2.4 });
        b.line(ell(hx, hy + hr * 0.16, hr * 0.86, hr * 0.8), dk(c, 0.45), 1.6);
        break;
      }
      case 'bandana': {
        if (!blobby) b.sh(cap(g, fy - 1, 'flat'), hc);
        const y = hy - hr * 0.42;
        b.sh(D`M${hx + hr * 0.85} ${y + 1.5}L${hx + hr * 1.5} ${y - 1.5}L${hx + hr * 1.35} ${y + 3}ZM${hx + hr * 0.85} ${y + 2.5}L${hx + hr * 1.45} ${y + 6.5}L${hx + hr * 1.0} ${y + 6.5}Z`, o2);
        b.sh(D`M${hx - hr - 0.8} ${y + 1.2}Q${hx} ${y - 3.4} ${hx + hr + 0.8} ${y + 1.2}L${hx + hr + 0.4} ${y + 5.4}Q${hx} ${y + 1} ${hx - hr - 0.4} ${y + 5.4}Z`, o2);
        b.flat(circ(hx - hr * 0.4, y + 0.6, 0.8), '#ffffff'); b.flat(circ(hx + hr * 0.1, y - 0.2, 0.8), '#ffffff'); b.flat(circ(hx + hr * 0.6, y + 0.8, 0.8), '#ffffff');
        break;
      }
      case 'horns':
        for (const s of [-1, 1]) {
          b.add(D`M${hx + s * hr * 0.72} ${top + hr * 0.5}Q${hx + s * hr * 1.25} ${top + hr * 0.2} ${hx + s * hr * 1.08} ${top - hr * 0.55}Q${hx + s * hr * 0.72} ${top - hr * 0.1} ${hx + s * hr * 0.2} ${top + hr * 0.16}Q${hx + s * hr * 0.4} ${top + hr * 0.42} ${hx + s * hr * 0.72} ${top + hr * 0.5}Z`, '#f3e9cf', { sd: '#c9b98f', so: 1.6 });
        }
        break;
      case 'halo':
        b.flat(ell(hx, top - 4.5, hr * 0.78, hr * 0.28), '#fff3a0', { op: 0.35 });
        b.add(ell(hx, top - 4.5, hr * 0.68, hr * 0.22) + ell(hx, top - 4.5, hr * 0.68 - 2.6, hr * 0.22 - 1.5), '#ffd84a', { eo: true, lw: 1.6 });
        break;
      case 'mask': {
        const ex = hr * 0.37, ey = hy + hr * 0.1, er = hr * 0.16, my = hy + hr * 0.52;
        const c = L.outfit2;
        const outer = g.box ? rr(hx - hr - 0.4, hy - hr * 0.95 - 0.4, 2 * hr + 0.8, hr * 1.9 + 0.8, 5.5) : circ(hx, hy, hr + 0.4);
        b.add(outer + ell(hx - ex, ey, er * 1.8, er * 1.7) + ell(hx + ex, ey, er * 1.8, er * 1.7) + ell(hx, my + 1, 4.6, 3.2), c, { eo: true, sd: dk(c, 0.3), so: 3 });
        b.line(ell(hx - ex, ey, er * 1.8, er * 1.7) + ell(hx + ex, ey, er * 1.8, er * 1.7), '#ffffff', 1.1);
        b.flat(D`M${hx - 1.6} ${hy - hr * 0.95}H${hx + 1.6}L${hx + 1} ${ey - er * 1.8}H${hx - 1}Z`, lt(c, 0.6));
        break;
      }
      case 'bucket': {
        const c = '#a9b3bf', y0 = hy - hr * 0.08;
        b.sh(D`M${hx - hr * 0.98} ${y0}L${hx - hr * 0.74} ${top - hr * 0.35}H${hx + hr * 0.74}L${hx + hr * 0.98} ${y0}Z`, c);
        b.line(D`M${hx - hr * 0.86} ${y0 - hr * 0.55}H${hx + hr * 0.86}M${hx - hr * 0.8} ${top + hr * 0.2}H${hx + hr * 0.8}`, '#7d8794', 1.1);
        b.sh(rr(hx - hr * 1.05, y0 - 1.6, hr * 2.1, 3.2, 1.4), '#8d97a3');
        b.line(D`M${hx - hr * 0.92} ${y0 - hr * 0.5}Q${hx - hr * 1.45} ${y0 + hr * 0.35} ${hx - hr * 0.75} ${y0 + hr * 0.75}`, '#6b7480', 1.2);
        b.flat(rr(hx - hr * 0.5, top - hr * 0.2, 2.2, hr * 0.9, 1), '#ffffff', { op: 0.4 });
        break;
      }
      default: break;
    }
  }

  // ------------------------------------------------------------------ renderers
  const SVG_VB = '-5 -10 74 74';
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
      if (lw > 0) part += `<path d="${s.d}" fill="none" stroke="${s.sc || OL}" stroke-width="${lw}"${s.dash ? ` stroke-dasharray="${s.dash}"` : ''}/>`;
      if (s.tf || op) part = `<g${s.tf ? ` transform="matrix(${s.tf.map(P).join(' ')})"` : ''}${op}>${part}</g>`;
      o += part;
    }
    return o;
  }
  function charInner(look, pre) {
    const L = normLook(getLook(look));
    const sc = 0.92 + (L.size - 1) * 0.18;
    const sh = charShapes(L, { gaze: 1 });
    return `<g transform="translate(32 61) scale(${P(Math.max(0.8, Math.min(1.08, sc)))}) translate(-32 -61)"><ellipse cx="32" cy="60.5" rx="17" ry="3.6" fill="#000" opacity="0.28"/>` +
      `<g stroke-linejoin="round" stroke-linecap="round">${shapesSVG(sh, pre)}</g></g>`;
  }
  function charSVG(idOrLook, size) {
    size = size || 64;
    if (typeof idOrLook === 'string') { const c = findCard(idOrLook); if (c && !c.look && (c.kind || c.icon)) return spellIcon(idOrLook, size); }
    const pre = 'hkc' + (++UID) + '_';
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="${SVG_VB}" overflow="visible">${charInner(idOrLook, pre)}</svg>`;
  }

  // canvas painter (Path2D)
  const P2D = new Map();
  function path2d(d) {
    let p = P2D.get(d);
    if (!p) { p = new Path2D(d); if (P2D.size > 6000) P2D.clear(); P2D.set(d, p); }
    return p;
  }
  function paint(ctx, shapes, layer) {
    for (const s of shapes) {
      if (layer && s.L !== layer) continue;
      const p = path2d(s.d);
      ctx.save();
      if (s.tf) ctx.transform(s.tf[0], s.tf[1], s.tf[2], s.tf[3], s.tf[4], s.tf[5]);
      ctx.globalAlpha = s.op != null ? s.op : 1;
      const rule = s.eo ? 'evenodd' : 'nonzero';
      if (s.f && s.f !== 'none') {
        if (s.sd) {
          const so = s.so || SO;
          ctx.fillStyle = s.sd; ctx.fill(p, rule);
          ctx.save(); ctx.clip(p, rule); ctx.translate(-so, -so * 0.85); ctx.fillStyle = s.f; ctx.fill(p, rule); ctx.restore();
        } else { ctx.fillStyle = s.f; ctx.fill(p, rule); }
      }
      const lw = s.lw == null ? LW : s.lw;
      if (lw > 0) {
        ctx.lineWidth = lw; ctx.strokeStyle = s.sc || OL; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
        if (s.dash) ctx.setLineDash(s.dash.split(' ').map(Number));
        ctx.stroke(p);
      }
      ctx.restore();
    }
  }
  function mkCanvas(w, h) {
    if (typeof OffscreenCanvas !== 'undefined') { try { return new OffscreenCanvas(w, h); } catch (e) { /* fall through */ } }
    const c = document.createElement('canvas'); c.width = w; c.height = h; return c;
  }

  // ------------------------------------------------------------------ drawChar (pre-rendered frame sprites)
  // Hot path = one drawImage per character (two while hurt-flashing). Every (look, size bucket, facing, team, anim state,
  // frame) is composited once (ground shadow + team ring + flag + posed layers) into a trimmed cell of a per-state sprite
  // sheet; hurt uses a matching red-tinted sheet blended on top. Sizes are quantised to 2^(1/4) steps of device scale,
  // animation to a few frames per loop. Layer bitmaps + sheets live in one LRU (cap ~40 MB of pixels).
  const BX = -20, BY = -22, BW = 104, BH = 96;
  const LAYERS = ['back', 'legL', 'legR', 'main', 'prop'];
  const MEM_CAP = 40 * 1024 * 1024, MEM_LOW = 30 * 1024 * 1024;
  const RES = [];             // LRU resources { bytes, used, free() }
  let MEM = 0, STAMP = 0;
  function track(r) { RES.push(r); MEM += r.bytes; if (MEM > MEM_CAP) evict(); }
  function evict() {
    RES.sort((a, b) => a.used - b.used);
    let i = 0;
    while (MEM > MEM_LOW && i < RES.length - 1) { const r = RES[i++]; MEM -= r.bytes; r.dead = true; r.free(); }
    RES.splice(0, i);
  }
  function freeCanvas(c) { try { c.width = 0; c.height = 0; } catch (e) { /* ignore */ } }

  const SPR = new Map();
  // layer bitmaps of one look at device scale k; each is trimmed to that layer's measured bounds `lb` (box units) and
  // remembers where it sits (canvas._hb = [x, y, w, h] in box units) so drawLayer maps it back exactly
  function sprite(L, key, k, gaze, lb) {
    const ck = key + '|' + k + '|' + gaze;
    let s = SPR.get(ck);
    if (s) { s.used = STAMP; return s; }
    const shapes = charShapes(L, { gaze });
    s = { meta: shapes.meta, c: {}, tint: null, k, used: STAMP, bytes: 0, dead: false };
    for (const lay of LAYERS) {
      if (!shapes.some(x => x.L === lay)) continue;
      const b = lb && lb[lay] ? lb[lay] : [BX, BY, BX + BW, BY + BH];
      const W = Math.max(1, Math.ceil((b[2] - b[0]) * k)), H = Math.max(1, Math.ceil((b[3] - b[1]) * k));
      const c = mkCanvas(W, H), cx = c.getContext('2d');
      cx.scale(k, k); cx.translate(-b[0], -b[1]);
      paint(cx, shapes, lay);
      c._hb = [b[0], b[1], W / k, H / k];
      s.c[lay] = c; s.bytes += W * H * 4;
    }
    s.free = () => { SPR.delete(ck); for (const l in s.c) freeCanvas(s.c[l]); if (s.tint) for (const l in s.tint) freeCanvas(s.tint[l]); };
    SPR.set(ck, s);
    track(s);
    return s;
  }
  function tintOf(s) {
    if (s.tint) return s.tint;
    s.tint = {};
    for (const lay in s.c) {
      const src = s.c[lay], c = mkCanvas(src.width, src.height), cx = c.getContext('2d');
      cx.drawImage(src, 0, 0); cx.globalCompositeOperation = 'source-atop'; cx.fillStyle = '#ff2a3a'; cx.fillRect(0, 0, c.width, c.height);
      c._hb = src._hb;
      s.tint[lay] = c;
      MEM += c.width * c.height * 4; s.bytes += c.width * c.height * 4;
    }
    return s.tint;
  }
  const LOOK_KEYS = new WeakMap();
  function lookKey(look, L) {
    if (look && typeof look === 'object') { let k = LOOK_KEYS.get(look); if (!k) { k = JSON.stringify(L); LOOK_KEYS.set(look, k); } return k; }
    return JSON.stringify(L);
  }
  const NL_CACHE = new WeakMap();
  function normCached(look) {
    if (look && typeof look === 'object') { let n = NL_CACHE.get(look); if (!n) { n = normLook(look); NL_CACHE.set(look, n); } return n; }
    return normLook(look);
  }
  function starPath(ctx, x, y, R, r) {
    ctx.beginPath();
    for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, q = i % 2 ? r : R; ctx.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); }
    ctx.closePath();
  }
  const TEAM = { p: '#3d8bff', e: '#ff4d4d' };
  const TEAMS = ['p', 'e'];

  // ---- per-look entries (no string building in the hot path)
  const ENT_ID = new Map(), ENT_OBJ = new WeakMap(), ENT_KEY = new Map();
  function entryFor(idOrLook) {
    let e = typeof idOrLook === 'string' ? ENT_ID.get(idOrLook) : idOrLook && typeof idOrLook === 'object' ? ENT_OBJ.get(idOrLook) : null;
    if (e) return e;
    const look = getLook(idOrLook), L = normCached(look), key = lookKey(look, L);
    e = ENT_KEY.get(key);
    if (!e) { e = { L, key, meta: null, lb: null, sizes: [] }; ENT_KEY.set(key, e); }
    if (typeof idOrLook === 'string') ENT_ID.set(idOrLook, e);
    else if (idOrLook && typeof idOrLook === 'object') ENT_OBJ.set(idOrLook, e);
    return e;
  }
  // content bounds of each layer (box units), measured once per look on a small CPU canvas
  let MEAS = null;
  function layerBounds(e) {
    if (e.lb) return e.lb;
    const shapes = charShapes(e.L, { gaze: 1 });
    e.meta = shapes.meta;
    const lb = {};
    const W = BW, H = BH;   // 1 px per box unit is enough for bounds (padded below)
    if (!MEAS) { MEAS = mkCanvas(W, H); MEAS.x = MEAS.getContext('2d', { willReadFrequently: true }); }
    const x = MEAS.x;
    for (const lay of LAYERS) {
      if (!shapes.some(s => s.L === lay)) continue;
      x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, W, H);
      x.setTransform(1, 0, 0, 1, -BX, -BY);
      paint(x, shapes, lay);
      let x0 = W, y0 = H, x1 = -1, y1 = -1;
      try {
        const d = x.getImageData(0, 0, W, H).data;
        for (let yy = 0; yy < H; yy++) {
          const row = yy * W * 4;
          for (let xx = 0; xx < W; xx++) if (d[row + xx * 4 + 3]) { if (xx < x0) x0 = xx; if (xx > x1) x1 = xx; if (yy < y0) y0 = yy; y1 = yy; }
        }
      } catch (err) { x0 = 0; y0 = 0; x1 = W - 1; y1 = H - 1; }
      if (x1 < 0) { x0 = 0; y0 = 0; x1 = 1; y1 = 1; }
      lb[lay] = [BX + x0 - 2, BY + y0 - 2, BX + x1 + 3, BY + y1 + 3];
    }
    e.lb = lb;
    return lb;
  }

  // ---- animation states and loops (frames per loop: enemies / player team; the player loop is 2x longer for the flag)
  const ANIM = { IDLE: 0, MOVE: 1, ATTACK: 2, MOVE_ATTACK: 3, STUN: 4 };
  const TAU = Math.PI * 2;
  const LOOP = [
    { L: TAU / 2.6, Ne: 6, Np: 16, S: 1 },   // idle (breathing)
    { L: TAU / 10, Ne: 8, Np: 16, S: 2 },    // walk
    { L: 1 / 1.6, Ne: 8, Np: 16, S: 2 },     // attack
    { L: 1 / 1.6, Ne: 8, Np: 16, S: 2 },     // walk + attack
    { L: TAU / 2.6, Ne: 1, Np: 16, S: 1 }    // stunned (only the flag moves)
  ];
  // oscillator rate snapped to a whole number of cycles per loop (so loops are seamless)
  function rate(r, L, min1) { const c = Math.round(r * L / TAU); return TAU * (min1 ? Math.max(1, c) : c) / L; }
  // pose at loop time t (box units); mirrors the original continuous animation
  function pose(st, t, L, m, P) {
    const moving = st === 1 || st === 3, attacking = st === 2 || st === 3, stunned = st === 4;
    let bob = 0, swing = 0, lift = 0, sy = 1, propA = 0, lunge = 0;
    if (moving) { const ph = t * rate(10, L, true); bob = -Math.abs(Math.sin(ph)) * 1.8; swing = Math.sin(ph) * 0.38; lift = Math.cos(ph); }
    else if (!stunned) sy = 1 + Math.sin(t * rate(2.6, L, false)) * 0.018;
    if (m.body === 'blob' && moving) { sy = 1 + Math.sin(t * rate(12, L, true)) * 0.06; bob *= 0.4; }
    if (attacking) {
      const ph = (t * rate(1.6 * TAU, L, true) / TAU) % 1;
      if (ph < 0.4) propA = -0.6 * (ph / 0.4);
      else if (ph < 0.58) propA = -0.6 + 1.5 * ((ph - 0.4) / 0.18);
      else propA = 0.9 * (1 - (ph - 0.58) / 0.42);
      lunge = ph > 0.38 && ph < 0.8 ? Math.sin((ph - 0.38) / 0.42 * Math.PI) * 3.2 : 0;
    } else if (moving) propA = Math.sin(t * rate(10, L, true)) * 0.08;
    P.moving = moving; P.bob = bob; P.swing = swing; P.lift = lift; P.sy = sy; P.propA = propA; P.lunge = lunge;
    P.wv = Math.sin(t * rate(6, L, true)) * 1.2;
    return P;
  }

  // bounds recorder: a fake 2D context that tracks the box covered by what would be drawn
  function Rec(lb) { this.lb = lb; this.m = [1, 0, 0, 1, 0, 0]; this.st = []; this.b = [1e9, 1e9, -1e9, -1e9]; }
  Rec.prototype = {
    save() { this.st.push(this.m.slice()); }, restore() { this.m = this.st.pop(); },
    translate(x, y) { const m = this.m; m[4] += m[0] * x + m[2] * y; m[5] += m[1] * x + m[3] * y; },
    scale(a, d) { const m = this.m; m[0] *= a; m[1] *= a; m[2] *= d; m[3] *= d; },
    rotate(r) { const m = this.m, c = Math.cos(r), s = Math.sin(r), a = m[0], b = m[1], cc = m[2], d = m[3]; m[0] = a * c + cc * s; m[1] = b * c + d * s; m[2] = cc * c - a * s; m[3] = d * c - b * s; },
    pt(x, y) { const m = this.m, X = m[0] * x + m[2] * y + m[4], Y = m[1] * x + m[3] * y + m[5], b = this.b; if (X < b[0]) b[0] = X; if (Y < b[1]) b[1] = Y; if (X > b[2]) b[2] = X; if (Y > b[3]) b[3] = Y; },
    box(r) { this.pt(r[0], r[1]); this.pt(r[2], r[1]); this.pt(r[0], r[3]); this.pt(r[2], r[3]); },
    layer(set, lay) { this.box(this.lb[lay]); },
    beginPath() {}, closePath() {}, fill() {}, stroke() {},
    moveTo(x, y) { this.box([x - 2, y - 2, x + 2, y + 2]); }, lineTo(x, y) { this.moveTo(x, y); },
    quadraticCurveTo(a, b, x, y) { this.moveTo(a, b); this.moveTo(x, y); },
    ellipse(x, y, rx, ry) { this.box([x - rx - 2, y - ry - 2, x + rx + 2, y + ry + 2]); }
  };
  function drawLayer(c, set, lay) { if (c.layer) c.layer(set, lay); else { const img = set[lay], b = img._hb; c.drawImage(img, b[0], b[1], b[2], b[3]); } }

  // ground shadow + team ring (exactly as before, at full alpha into the sprite)
  function paintGround(c, m, side) {
    const tc = TEAM[side];
    c.save();
    c.globalAlpha = 0.3; c.fillStyle = '#000';
    c.beginPath(); c.ellipse(32, 60, m.float ? 12 : 16, m.float ? 3.6 : 4.8, 0, 0, TAU); c.fill();
    c.globalAlpha = 0.95; c.strokeStyle = tc; c.lineWidth = 2.4;
    c.beginPath(); c.ellipse(32, 60, 17, 5.2, 0, 0, TAU); c.stroke();
    c.globalAlpha = 0.25; c.fillStyle = tc; c.fill();
    c.restore();
  }
  // posed body (box units). `set` = layer canvases (or tinted ones); flag only on the normal pass of the player team.
  function paintBody(c, set, m, P, faceDir, flag) {
    const bob = P.bob, sy = P.sy;
    c.save();
    c.translate(0, faceDir * P.lunge);
    if (set.back) { c.save(); c.translate(0, bob); drawLayer(c, set, 'back'); c.restore(); }
    if (flag) {
      c.save(); c.translate(0, bob);
      c.lineWidth = 1.6; c.strokeStyle = OL; c.beginPath(); c.moveTo(10.5, 50); c.lineTo(10.5, 22); c.stroke();
      const wv = P.wv;
      c.beginPath(); c.moveTo(11, 22); c.quadraticCurveTo(16, 22 + wv, 21, 25.5); c.quadraticCurveTo(16, 28 - wv, 11, 30); c.closePath();
      c.fillStyle = '#3d8bff'; c.fill(); c.lineWidth = 1.3; c.stroke();
      c.restore();
    }
    for (let i = 0; i < 2; i++) {
      const lay = i ? 'legR' : 'legL', hip = i ? m.hipR : m.hipL, sgn = i ? -1 : 1;
      if (!set[lay]) continue;
      c.save();
      c.translate(hip[0], hip[1] + bob * 0.3 - (P.moving ? Math.max(0, sgn * P.lift) * 1.2 : 0));
      c.rotate(P.swing * sgn); c.translate(-hip[0], -hip[1]);
      drawLayer(c, set, lay); c.restore();
    }
    if (set.main) { c.save(); c.translate(32, 60 + bob); c.scale(1 / Math.sqrt(sy), sy); c.translate(-32, -60); drawLayer(c, set, 'main'); c.restore(); }
    if (set.prop) {
      const sh = m.shoulderR;
      c.save(); c.translate(0, bob + (1 - sy) * -30);
      c.translate(sh[0], sh[1]); c.rotate(P.propA); c.translate(-sh[0], -sh[1]); drawLayer(c, set, 'prop'); c.restore();
    }
    c.restore();
  }

  // one sheet = all frames of (look, size bucket, facing, team, state); cells are trimmed to the union of frame bounds
  const POSE = {};
  function makeSheet(e, kIdx, kb, faceDir, team, st) {
    const lb = layerBounds(e), m = e.meta, side = TEAMS[team], lp = LOOP[st];
    const N = team === 0 ? lp.Np : lp.Ne, L = team === 0 ? lp.L * lp.S : lp.L, ground = !m.float, flag = team === 0;
    const fb = new Float32Array(N * 4), bob = new Float32Array(N);   // bob[f] = shield offset (bob/2 + lunge)
    let u0 = 1e9, v0 = 1e9, u1 = -1e9, v1 = -1e9;
    for (let f = 0; f < N; f++) {
      const P = pose(st, f / N * L, L, m, POSE), r = new Rec(lb);
      if (ground) r.ellipse(32, 60, 17, 5.2);
      paintBody(r, lb, m, P, faceDir, flag);   // lb has a key per existing layer; Rec.layer reads its bounds
      const b = r.b;
      fb[f * 4] = b[0]; fb[f * 4 + 1] = b[1]; fb[f * 4 + 2] = b[2]; fb[f * 4 + 3] = b[3]; bob[f] = P.bob * 0.5 + faceDir * P.lunge;
      if (b[0] < u0) u0 = b[0]; if (b[1] < v0) v0 = b[1]; if (b[2] > u1) u1 = b[2]; if (b[3] > v1) v1 = b[3];
    }
    const cw = Math.ceil((u1 - u0) * kb) + 2, ch = Math.ceil((v1 - v0) * kb) + 2;
    const cols = Math.max(1, Math.min(N, Math.floor(4096 / cw))), rows = Math.ceil(N / cols);
    // per frame: sx, sy, sw, sh (sheet px) and dx, dy, dw, dh (box units, relative to the 64 box origin)
    const R = new Float64Array(N * 8), RI = new Int32Array(N * 4);   // RI = integer copy of the source rect (Smi args, no boxing)
    for (let f = 0; f < N; f++) {
      const ox = (f % cols) * cw, oy = Math.floor(f / cols) * ch;
      const px0 = Math.max(0, Math.floor((fb[f * 4] - u0) * kb)), py0 = Math.max(0, Math.floor((fb[f * 4 + 1] - v0) * kb));
      const px1 = Math.min(cw, Math.ceil((fb[f * 4 + 2] - u0) * kb) + 1), py1 = Math.min(ch, Math.ceil((fb[f * 4 + 3] - v0) * kb) + 1);
      R[f * 8] = ox + px0; R[f * 8 + 1] = oy + py0; R[f * 8 + 2] = px1 - px0; R[f * 8 + 3] = py1 - py0;
      RI[f * 4] = ox + px0; RI[f * 4 + 1] = oy + py0; RI[f * 4 + 2] = px1 - px0; RI[f * 4 + 3] = py1 - py0;
      R[f * 8 + 4] = u0 + px0 / kb; R[f * 8 + 5] = v0 + py0 / kb; R[f * 8 + 6] = (px1 - px0) / kb; R[f * 8 + 7] = (py1 - py0) / kb;
    }
    const sh = { e, kIdx, kb, faceDir, team, st, side, N, L, ground, flag, cw, ch, cols, u0, v0, R, RI, bob, canvas: null, built: new Uint8Array(N),
      hurt: null, hbuilt: null, used: STAMP, bytes: cols * cw * rows * ch * 4, dead: false, slot: null };
    sh.canvas = mkCanvas(cols * cw, rows * ch);
    sh.cx = sh.canvas.getContext('2d');
    sh.free = () => { if (sh.slot) sh.slot[sh.slotI] = null; freeCanvas(sh.canvas); if (sh.hurt) freeCanvas(sh.hurt); };
    track(sh);
    return sh;
  }
  function buildFrame(sh, f, hurt) {
    const e = sh.e, m = e.meta;
    const spr = sprite(e.L, e.key, sh.kb, sh.faceDir, layerBounds(e));
    let cx;
    if (hurt) {
      if (!sh.hurt) { sh.hurt = mkCanvas(sh.canvas.width, sh.canvas.height); sh.hcx = sh.hurt.getContext('2d'); sh.hbuilt = new Uint8Array(sh.N); MEM += sh.bytes; sh.bytes *= 2; }
      cx = sh.hcx; sh.hbuilt[f] = 1;
    } else { cx = sh.cx; sh.built[f] = 1; }
    const ox = (f % sh.cols) * sh.cw, oy = Math.floor(f / sh.cols) * sh.ch, kb = sh.kb;
    cx.save();
    cx.setTransform(1, 0, 0, 1, 0, 0);
    cx.beginPath(); cx.rect(ox, oy, sh.cw, sh.ch); cx.clip();
    cx.setTransform(kb, 0, 0, kb, ox - sh.u0 * kb, oy - sh.v0 * kb);
    const P = pose(sh.st, f / sh.N * sh.L, sh.L, m, POSE);
    // hurt sheet: each red layer at 50% stacked like the original at hurt=1; drawn with alpha=hurt on top of the normal frame
    if (hurt) { cx.globalAlpha = 0.5; paintBody(cx, tintOf(spr), m, P, sh.faceDir, false); }
    else {
      if (sh.ground) paintGround(cx, m, sh.side);
      paintBody(cx, spr.c, m, P, sh.faceDir, sh.flag);
    }
    cx.restore();
  }
  function sizeSlot(e, kIdx) {
    const i = kIdx + 8;
    return e.sizes[i] || (e.sizes[i] = new Array(20).fill(null));
  }
  function getSheet(e, kIdx, faceDir, team, st) {
    const slot = sizeSlot(e, kIdx), si = (faceDir > 0 ? 10 : 0) + team * 5 + st;
    let sh = slot[si];
    if (!sh || sh.dead) { sh = makeSheet(e, kIdx, Math.pow(2, kIdx / 4), faceDir, team, st); sh.slot = slot; sh.slotI = si; slot[si] = sh; }
    return sh;
  }
  // device-pixel scale bucket: 2^(i/4), never below 0.25
  function kIndex(k) { const i = Math.round(Math.log2(k > 0.25 ? k : 0.25) * 4); return i > 23 ? 23 : i; }

  // small cached overlays: float-ground (for floating looks), shield bubble, stun star
  const OVL = new Map();
  function overlay(kind, kIdx, side) {
    const key = kind * 100 + (kIdx + 8) * 2 + (side === 'e' ? 1 : 0);
    let o = OVL.get(key);
    if (o) return o;
    const kb = Math.pow(2, kIdx / 4);
    // box-unit rect of the overlay
    const r = kind === 0 ? [13, 53, 51, 67] : kind === 1 ? [-0.5, 2.5, 64.5, 69.5] : [-5, -5, 5, 5];
    const w = Math.ceil((r[2] - r[0]) * kb) + 2, h = Math.ceil((r[3] - r[1]) * kb) + 2;
    const c = mkCanvas(w, h), x = c.getContext('2d');
    x.setTransform(kb, 0, 0, kb, -r[0] * kb, -r[1] * kb);
    if (kind === 0) paintGround(x, { float: true }, side);
    else if (kind === 1) {
      const g = x.createRadialGradient(28, 30, 4, 32, 36, 32);
      g.addColorStop(0, 'rgba(160,230,255,0.05)'); g.addColorStop(1, 'rgba(110,200,255,0.38)');
      x.fillStyle = g; x.beginPath(); x.arc(32, 36, 30, 0, TAU); x.fill();
      x.lineWidth = 2; x.strokeStyle = 'rgba(170,235,255,0.95)'; x.stroke();
      x.lineWidth = 2.6; x.strokeStyle = 'rgba(255,255,255,0.8)';
      x.beginPath(); x.arc(32, 36, 25, Math.PI * 1.1, Math.PI * 1.45); x.stroke();
    } else {
      starPath(x, 0, 0, 3.6, 1.6);
      x.fillStyle = '#ffe14d'; x.fill(); x.lineWidth = 1.2; x.strokeStyle = OL; x.stroke();
    }
    o = { c, x0: r[0], y0: r[1], w: w / kb, h: h / kb };
    OVL.set(key, o);
    return o;
  }

  // ---- the hot path: everything positional, no allocations once warm
  function drawCore(ctx, e, x, y, size, dev, team, faceDir, st, t, hurt, shield) {
    const u = size / 64, kIdx = kIndex(u * dev);
    if (!e.meta) layerBounds(e);
    const m = e.meta;
    const sh = getSheet(e, kIdx, faceDir, team, st);
    STAMP++; sh.used = STAMP;
    const N = sh.N;
    let f = Math.round(t / sh.L * N) % N;
    if (f < 0) f += N;
    if (f !== f) f = 0;
    if (!sh.built[f]) buildFrame(sh, f, false);
    const ox = x - 32 * u, oy = y + size * 0.1 - 60 * u;
    let fy = oy;
    if (m.float) {
      const g = overlay(0, kIdx, sh.side);
      ctx.drawImage(g.c, ox + g.x0 * u, oy + g.y0 * u, g.w * u, g.h * u);
      fy += (Math.sin(t * 3.2) * 1.6 - 2) * u;
    }
    const R = sh.R, RI = sh.RI, i = f * 8, j = f * 4, sx = RI[j], sy = RI[j + 1], sw = RI[j + 2], shh = RI[j + 3];
    const dx = ox + R[i + 4] * u, dy = fy + R[i + 5] * u, dw = R[i + 6] * u, dh = R[i + 7] * u;
    ctx.drawImage(sh.canvas, sx, sy, sw, shh, dx, dy, dw, dh);
    if (hurt > 0) {
      if (!sh.hurt || !sh.hbuilt[f]) buildFrame(sh, f, true);
      const ga = ctx.globalAlpha;
      ctx.globalAlpha = ga * (hurt > 1 ? 1 : hurt);
      ctx.drawImage(sh.hurt, sx, sy, sw, shh, dx, dy, dw, dh);
      ctx.globalAlpha = ga;
    }
    if (shield) {
      const s = overlay(1, kIdx, 'p'), b = sh.bob[f] + (fy - oy) / u * 0.5;  // shield follows bob/2 + lunge
      ctx.drawImage(s.c, ox + s.x0 * u, oy + (s.y0 + b) * u, s.w * u, s.h * u);
    }
    if (st === 4) {
      const s = overlay(2, kIdx, 'p'), top = m.headTop - 5;
      for (let j = 0; j < 3; j++) {
        const a = t * 5 + j * TAU / 3;
        ctx.drawImage(s.c, ox + (32 + Math.cos(a) * 11 + s.x0) * u, oy + (top + Math.sin(a) * 3 + s.y0) * u, s.w * u, s.h * u);
      }
    }
  }
  function devScale(ctx) {
    const ps = PIXEL_SCALE.get(ctx);
    if (ps) return ps;
    if (ctx.getTransform) { const m = ctx.getTransform(); return Math.hypot(m.a, m.b) || 1; }
    return 1;
  }
  const PIXEL_SCALE = new WeakMap();
  // Optional: tell drawChar/drawCharFast the ctx's device-pixel scale (e.g. devicePixelRatio * camera zoom) so they skip
  // ctx.getTransform() (which allocates a DOMMatrix per call). Pass 0/null to go back to reading the transform.
  function setPixelScale(ctx, s) { if (s > 0) PIXEL_SCALE.set(ctx, s); else PIXEL_SCALE.delete(ctx); }

  function drawChar(ctx, idOrLook, x, y, size, o) {
    o = o || {};
    size = size || 40;
    const e = entryFor(idOrLook);
    const team = o.side === 'e' ? 1 : 0;
    const faceDir = o.face === 1 || o.face === -1 ? o.face : (team ? 1 : -1);
    const stunned = !!o.stunned, moving = !!o.moving && !stunned, attacking = !!o.attacking && !stunned;
    const st = stunned ? 4 : moving ? (attacking ? 3 : 1) : (attacking ? 2 : 0);
    const hurt = +o.hurt || 0;
    drawCore(ctx, e, x, y, size, devScale(ctx), team, faceDir, st, o.t || 0, hurt > 0 ? hurt : 0, !!o.shield);
  }
  // Positional fast path (no options object): side 'p'|'e', t = animation clock (s), hurt 0..1, face -1|1 (default by side),
  // state = HK.art.ANIM.* (default MOVE), dev = device-pixel scale of ctx (default setPixelScale value or ctx transform).
  function drawCharFast(ctx, id, x, y, size, side, t, hurt, face, state, dev) {
    const team = side === 'e' ? 1 : 0;
    drawCore(ctx, entryFor(id), x, y, size || 40, dev > 0 ? dev : devScale(ctx), team, face === 1 || face === -1 ? face : (team ? 1 : -1),
      state >= 0 && state <= 4 ? state : 1, t || 0, hurt > 0 ? hurt : 0, false);
  }
  // Build sprites ahead of time (call during a loading moment). ids: character/token ids or looks; sizes: on-screen sizes
  // (CSS px). opts: { dpr (default min(2, devicePixelRatio)), sides ['e'], states [ANIM.MOVE], faces [-1, 1], hurt true }.
  function prewarmJobs(ids, sizes, opts) {
    opts = opts || {};
    const dpr = opts.dpr || Math.min(2, (typeof devicePixelRatio !== 'undefined' && devicePixelRatio) || 1);
    const sides = opts.sides || ['e'], states = opts.states || [ANIM.MOVE], faces = opts.faces || [-1, 1], hurt = opts.hurt !== false;
    const jobs = [];
    for (const id of ids || []) for (const size of sizes || [40]) for (const side of sides) for (const st of states) for (const fd of faces) {
      jobs.push(() => {
        const e = entryFor(id), kIdx = kIndex(size / 64 * dpr);
        layerBounds(e);
        const sh = getSheet(e, kIdx, fd, side === 'e' ? 1 : 0, st);
        sh.used = ++STAMP;
        for (let f = 0; f < sh.N; f++) { if (!sh.built[f]) buildFrame(sh, f, false); if (hurt && (!sh.hurt || !sh.hbuilt[f])) buildFrame(sh, f, true); }
      });
    }
    return jobs;
  }
  function prewarm(ids, sizes, opts) {
    const t0 = Date.now(), jobs = prewarmJobs(ids, sizes, opts);
    for (const j of jobs) { try { j(); } catch (err) { /* unknown id: skip */ } }
    return { sheets: jobs.length, ms: Date.now() - t0, bytes: MEM };
  }
  // Same, sliced into ~sliceMs chunks so a loading screen can keep animating. Resolves with the same summary.
  function prewarmAsync(ids, sizes, opts) {
    const t0 = Date.now(), jobs = prewarmJobs(ids, sizes, opts), slice = (opts && opts.sliceMs) || 8;
    let i = 0;
    return new Promise(res => {
      (function step() {
        const s = Date.now();
        while (i < jobs.length && Date.now() - s < slice) { try { jobs[i](); } catch (err) { /* skip */ } i++; }
        if (i < jobs.length) setTimeout(step, 0); else res({ sheets: jobs.length, ms: Date.now() - t0, bytes: MEM });
      })();
    });
  }
  function cacheStats() { return { bytes: MEM, resources: RES.length, layerSprites: SPR.size, cap: MEM_CAP }; }
  function clearCache() { for (const r of RES) { r.dead = true; r.free(); } RES.length = 0; MEM = 0; OVL.clear(); }

  // ------------------------------------------------------------------ spell icons (sticker style, 64 box)
  function iconShapes(icon) {
    const b = new Bld();
    switch (icon) {
      case 'fireball':
        b.add(D`M10 54Q4 40 16 30Q14 40 22 40Q16 26 30 12Q30 24 40 26Q36 16 44 10Q58 26 54 42Q50 58 32 58Q16 58 10 54Z`, '#ff6a2b', { sd: '#d8401a', so: 3 });
        b.flat(D`M20 50Q16 40 26 34Q26 42 32 42Q30 32 38 24Q48 36 44 46Q40 54 30 54Q22 54 20 50Z`, '#ffb02e');
        b.flat(ell(32, 47, 7, 6), '#fff3a0');
        break;
      case 'banana':
        b.add(D`M13 12C44 6 62 32 48 56C43 61 34 58 37 51C44 34 32 25 14 25Z`, '#ffd84a', { sd: '#e0a92a', so: 3 });
        b.add(D`M14 14L9 12L11 20L16 22Z`, '#6b4a22', { lw: 1.8 });
        b.line(D`M20 18C36 18 48 32 42 50`, '#f0c23a', 1.4);
        b.add(D`M38 52L40 58L44 56Z`, '#3b2a1f', { lw: 1.4 });
        break;
      case 'hug':
        b.add(D`M32 56C14 44 6 34 8 22C10 12 24 8 32 20C40 8 54 12 56 22C58 34 50 44 32 56Z`, '#ff5c8a', { sd: '#d63a68', so: 3 });
        b.flat(ell(20, 22, 4, 3), '#ffffff', { op: 0.6 });
        b.sline(D`M3 26Q4 44 20 46M61 26Q60 44 44 46`, '#f4c49a', 3.4);
        b.add(circ(20, 45.5, 4), '#f4c49a'); b.add(circ(44, 45.5, 4), '#f4c49a');
        b.flat(ell(26, 30, 2, 2.6), OL); b.flat(ell(38, 30, 2, 2.6), OL);
        b.line(D`M28 36Q32 40 36 36`, OL, 2);
        b.flat(ell(21, 35, 3, 1.8), '#ffffff', { op: 0.35 }); b.flat(ell(43, 35, 3, 1.8), '#ffffff', { op: 0.35 });
        break;
      case 'coffee':
        b.sline(D`M24 14q-3 -3 0 -6t0 -6M32 14q-3 -3 0 -6t0 -6M40 14q-3 -3 0 -6t0 -6`, '#ffffff', 2);
        b.sline(D`M46 28Q58 28 56 38Q54 46 44 44`, '#ffffff', 3);
        b.add(D`M14 18H48L44 54Q43 58 38 58H24Q19 58 18 54Z`, '#ffffff', { sd: '#cfd6e6', so: 3 });
        b.flat(ell(31, 21, 15.6, 3.4), '#6b3a1f');
        b.add(rr(20, 32, 22, 12, 4), '#e23b3b', { lw: 1.6 });
        b.flat(D`M27 38l3 -4l3 4l-3 4z`, '#ffffff');
        break;
      case 'ice':
        b.add(D`M32 6L52 18V44L32 58L12 44V18Z`, '#a8ecff', { sd: '#6cc8ec', so: 3 });
        b.flat(D`M32 6L52 18L32 30L12 18Z`, '#e6fbff');
        b.line(D`M32 30V58M32 30L52 18M32 30L12 18`, '#5bb5d8', 1.6);
        b.flat(D`M18 22l6 -3v14l-6 3z`, '#ffffff', { op: 0.6 });
        break;
      case 'cloud':
        b.add(D`M14 46Q4 46 6 36Q8 28 16 30Q16 16 30 16Q40 14 44 24Q56 22 58 34Q60 46 48 46Z`, '#9cff3d', { sd: '#5fc22a', so: 3 });
        b.flat(circ(22, 28, 3), '#ffffff', { op: 0.5 });
        b.add(circ(20, 54, 3.4), '#7ae02a', { lw: 1.6 }); b.add(circ(34, 56, 2.6), '#7ae02a', { lw: 1.6 }); b.add(circ(46, 53, 2), '#7ae02a', { lw: 1.4 });
        b.line(D`M24 36l4 3M28 36l-4 3M38 36l4 3M42 36l-4 3`, OL, 1.8);
        b.line(D`M27 43Q32 40 37 43`, OL, 1.8);
        break;
      case 'meteor':
        b.add(D`M6 8Q26 14 38 26L30 34Q16 24 6 8Z`, '#ff6a2b', { lw: 1.8 });
        b.flat(D`M12 12Q26 18 34 28L31 31Q20 22 12 12Z`, '#ffd34d');
        b.add(D`M28 30Q34 20 46 24Q58 28 56 42Q54 56 40 56Q26 56 26 44Q24 36 28 30Z`, '#8a6a5a', { sd: '#5e4438', so: 3 });
        b.flat(circ(38, 34, 3.4), '#5e4438'); b.flat(circ(47, 44, 2.6), '#5e4438'); b.flat(circ(34, 47, 2), '#5e4438');
        break;
      case 'magnet':
        b.add(D`M12 12H26V34Q26 42 32 42Q38 42 38 34V12H52V34Q52 56 32 56Q12 56 12 34Z`, '#e23b3b', { sd: '#b0202a', so: 3 });
        b.add(rr(12, 8, 14, 10, 2), '#e6ecf3', { lw: LW }); b.add(rr(38, 8, 14, 10, 2), '#e6ecf3', { lw: LW });
        b.flat(rr(15, 22, 3, 12, 1.5), '#ffffff', { op: 0.45 });
        b.sline(D`M4 4l4 4M60 4l-4 4M32 2v5`, '#ffe14d', 1.6);
        break;
      case 'confetti':
        b.add(D`M8 58L20 24L42 46Z`, '#8a4fd8', { sd: '#5e2fa8', so: 2.4 });
        b.line(D`M15 38L28 48M12 47L21 54`, '#ffe14d', 2.2);
        for (const [x, y, c, r] of [[40, 12, '#ff5c8a', 0.4], [52, 22, '#3bd3ff', -0.6], [30, 10, '#ffe14d', 1], [56, 36, '#5dff8a', 0.2], [46, 30, '#ffe14d', 0.8]])
          b.add(rr(x - 3, y - 1.6, 6, 3.2, 1), c, { lw: 1.4, tf: rot(r, 0, 0).slice(0, 4).concat([x - x * Math.cos(r) + y * Math.sin(r), y - x * Math.sin(r) - y * Math.cos(r)]) });
        b.add(circ(36, 22, 2.2), '#ff8a3d', { lw: 1.3 }); b.add(circ(50, 46, 2), '#3bd3ff', { lw: 1.3 });
        break;
      case 'storm':
        b.add(D`M12 34Q2 34 4 24Q6 16 14 18Q16 6 30 8Q40 6 44 14Q58 12 60 24Q60 34 50 34Z`, '#6b7390', { sd: '#4a5070', so: 3 });
        b.add(D`M30 30L22 46H30L26 60L42 40H33L38 30Z`, '#ffe14d', { sd: '#f0b020', so: 1.6 });
        b.sline(D`M10 42l-3 6M52 40l-3 6`, '#7fd3ff', 1.6);
        break;
      default:
        b.add(star(32, 32, 24, 11, 5), '#ffd34d', { sd: '#e0a020', so: 3 });
    }
    return b.s;
  }
  function spellIconName(id) {
    const icons = ['fireball', 'banana', 'hug', 'coffee', 'ice', 'cloud', 'meteor', 'magnet', 'confetti', 'storm'];
    if (icons.indexOf(id) >= 0) return id;
    const c = findCard(id);
    if (c && c.icon) return c.icon;
    return id;
  }
  function spellInner(id, pre) {
    return `<g stroke-linejoin="round" stroke-linecap="round">${shapesSVG(iconShapes(spellIconName(id)), pre)}</g>`;
  }
  function spellIcon(id, size) {
    size = size || 64;
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="-2 -2 68 68">${spellInner(id, 'hks' + (++UID) + '_')}</svg>`;
  }

  // ------------------------------------------------------------------ card faces (SVG)
  const RAR = {
    common: { fr: ['#d6deee', '#9aa7c2', '#66738f'], rib: '#6c7a98', bg: ['#4a5a82', '#1f263f'], edge: '#46506a' },
    rare: { fr: ['#ffe0a6', '#f7a234', '#c25e0a'], rib: '#e07b12', bg: ['#4f6aa6', '#1f2440'], edge: '#8a4208' },
    epic: { fr: ['#efd2ff', '#b06cf5', '#6a25b8'], rib: '#8a3fe0', bg: ['#6a4ab0', '#211a44'], edge: '#4a1a86' },
    legendary: { fr: ['#fff7c8', '#ffd34d', '#f0a020'], rib: '#d48a0a', bg: ['#8a6a2a', '#2a1c10'], edge: '#8a5a06' },
    mythic: { fr: ['#ffd1ec', '#ff4fa0', '#7a2bd6'], rib: '#c2287a', bg: ['#7a2a8a', '#180f33'], edge: '#5a1290' }
  };
  function esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  const FONT = 'system-ui,-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif';
  function txt(x, y, s, size, fill, o) {
    o = o || {};
    const est = String(s).length * size * 0.58;
    const fit = o.max && est > o.max ? ` textLength="${P(o.max)}" lengthAdjust="spacingAndGlyphs"` : '';
    return `<text x="${P(x)}" y="${P(y)}" text-anchor="${o.anchor || 'middle'}" font-family="${FONT}" font-weight="900" font-size="${P(size)}" fill="${fill}" stroke="${o.stroke || OL}" stroke-width="${P(o.sw == null ? size * 0.22 : o.sw)}" stroke-linejoin="round" paint-order="stroke"${fit}>${esc(s)}</text>`;
  }
  const TITLES = /^(the|captain|lord|lady|sir|dame|king|queen|prince|princess|doctor|dr\.?|mr\.?|mrs\.?|ms\.?|master|agent|professor|prof\.?|general|sergeant|sgt\.?|saint|st\.?|count|baron|uncle|aunt|big|little|lil'?|old|young|mega|super|el|la|le)$/i;
  function shortName(name) {
    let w = String(name).split(/\s+/).filter(Boolean);
    while (w.length > 1 && /^the$/i.test(w[0])) w.shift();
    if (w.join(' ').length <= 13) return w.join(' ');
    while (w.length > 1 && TITLES.test(w[0].replace(/[,.]$/, ''))) w.shift();
    if (w.join(' ').length <= 13) return w.join(' ');
    const pick = w[0].replace(/[,.:]$/, '');
    return pick.length >= 4 || w.length < 2 ? pick : (w[0] + ' ' + w[1]).replace(/[,.:]$/, '');
  }
  function cardFace(id, level, opts) {
    opts = opts || {};
    const c = findCard(id) || { id, name: String(id), rarity: 'common', cost: '?' };
    const rarity = RAR[c.rarity] ? c.rarity : 'common', R = RAR[rarity];
    const isSpell = !c.look && (c.kind || c.icon || c.type === 'spell');
    const small = !!opts.small || (opts.w && opts.w < 100);
    const w = opts.w || (small ? 72 : 150), h = opts.h || (small ? 100 : 210);
    const ready = opts.ready !== false, sel = !!opts.selected;
    const p = 'hkf' + (++UID) + '_';
    let s = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 150 210" preserveAspectRatio="xMidYMid meet" style="display:block">`;
    // defs
    s += '<defs>';
    if (rarity === 'legendary') {
      s += `<linearGradient id="${p}fr" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff7c8"/><stop offset="0.22" stop-color="#ffcf3a"/><stop offset="0.42" stop-color="#ff9e1a"/><stop offset="0.55" stop-color="#fff3a6"/><stop offset="0.7" stop-color="#ffc93a"/><stop offset="0.86" stop-color="#f08a10"/><stop offset="1" stop-color="#ffe680"/></linearGradient>`;
    } else if (rarity === 'mythic') {
      s += `<linearGradient id="${p}fr" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffd1ec"/><stop offset="0.2" stop-color="#ff4fa0"/><stop offset="0.4" stop-color="#a64dff"/><stop offset="0.55" stop-color="#e9f8ff"/><stop offset="0.7" stop-color="#2fd6ff"/><stop offset="0.86" stop-color="#8a3cff"/><stop offset="1" stop-color="#ff8ac8"/></linearGradient>`;
    } else s += `<linearGradient id="${p}fr" x1="0" y1="0" x2="0.6" y2="1"><stop offset="0" stop-color="${R.fr[0]}"/><stop offset="0.45" stop-color="${R.fr[1]}"/><stop offset="1" stop-color="${R.fr[2]}"/></linearGradient>`;
    s += `<radialGradient id="${p}bg" cx="0.5" cy="0.42" r="0.7"><stop offset="0" stop-color="${R.bg[0]}"/><stop offset="1" stop-color="${R.bg[1]}"/></radialGradient>`;
    s += `<linearGradient id="${p}gem" x1="0" y1="0" x2="0.4" y2="1"><stop offset="0" stop-color="#e9a6ff"/><stop offset="0.5" stop-color="#b04cff"/><stop offset="1" stop-color="#6a1fc0"/></linearGradient>`;
    s += `<clipPath id="${p}pc"><rect x="11" y="11" width="128" height="${small ? 186 : 154}" rx="10"/></clipPath>`;
    s += '</defs>';
    if (sel) s += `<rect x="1" y="1" width="148" height="208" rx="18" fill="none" stroke="#fff36b" stroke-width="6" opacity="0.55"/>`;
    // frame
    s += `<rect x="3.5" y="3.5" width="143" height="203" rx="16" fill="url(#${p}fr)" stroke="${OL}" stroke-width="4"/>`;
    s += `<rect x="7" y="7" width="136" height="196" rx="13" fill="none" stroke="#ffffff" stroke-opacity="0.45" stroke-width="1.5"/>`;
    // portrait panel
    const ph = small ? 186 : 154;
    s += `<rect x="11" y="11" width="128" height="${ph}" rx="10" fill="url(#${p}bg)" stroke="${R.edge}" stroke-width="2.5"/>`;
    s += `<g clip-path="url(#${p}pc)">`;
    if (rarity === 'legendary' || rarity === 'epic' || rarity === 'mythic') {
      const n = rarity === 'mythic' ? 18 : rarity === 'legendary' ? 14 : 10, cx = 75, cy = 82;
      let rays = '';
      for (let i = 0; i < n; i++) {
        const a0 = i / n * Math.PI * 2, a1 = a0 + Math.PI / n * 0.9;
        rays += D`M${cx} ${cy}L${cx + Math.cos(a0) * 160} ${cy + Math.sin(a0) * 160}L${cx + Math.cos(a1) * 160} ${cy + Math.sin(a1) * 160}Z`;
      }
      s += `<path d="${rays}" fill="${rarity === 'mythic' ? '#9ff0ff' : rarity === 'legendary' ? '#ffe680' : '#d6a6ff'}" opacity="${rarity === 'mythic' ? 0.26 : rarity === 'legendary' ? 0.22 : 0.12}"/>`;
    }
    s += `<ellipse cx="75" cy="${small ? 150 : 140}" rx="56" ry="13" fill="#000" opacity="0.18"/>`;
    s += '</g>';
    // portrait
    if (isSpell) {
      const ps = small ? 118 : 108, py = small ? 34 : 26;
      s += `<svg x="${75 - ps / 2}" y="${py}" width="${ps}" height="${ps}" viewBox="-2 -2 68 68" overflow="visible">${spellInner(c.icon || id, p + 's')}</svg>`;
    } else {
      const ps = small ? 150 : 134, py = small ? 16 : 9;
      s += `<svg x="${75 - ps / 2}" y="${py}" width="${ps}" height="${ps}" viewBox="${SVG_VB}" overflow="visible">${charInner(c.look || id, p + 'c')}</svg>`;
    }
    // sparkles for legendary
    if (rarity === 'mythic') {
      s += `<path d="${star(128, 30, 7, 2.2, 4)}${star(22, 34, 5, 1.7, 4)}${star(18, 122, 4.5, 1.6, 4)}${star(132, 116, 4.2, 1.4, 4)}" fill="#ffffff" stroke="#c2287a" stroke-width="1"/>`;
    }
    if (rarity === 'legendary') {
      s += `<path d="${star(128, 30, 6, 2, 4)}${star(20, 120, 4.5, 1.6, 4)}${star(130, 118, 3.6, 1.3, 4)}" fill="#fffbe0" stroke="#d48a0a" stroke-width="1"/>`;
    }
    // name ribbon
    const name = c.name || id;
    if (small) {
      const short = shortName(name);
      s += `<path d="M6 166H144V196Q144 203 137 203H13Q6 203 6 196Z" fill="${R.rib}" stroke="${OL}" stroke-width="3.5"/>`;
      s += txt(75, 192, short, 25, '#ffffff', { max: 128, sw: 5 });
      // level badge (top-right)
      if (level != null) {
        s += `<circle cx="127" cy="24" r="16" fill="#1f2440" stroke="${OL}" stroke-width="3.5"/><circle cx="127" cy="24" r="12.5" fill="none" stroke="${R.fr[1]}" stroke-width="2.5"/>`;
        s += txt(127, 32, level, 22, '#ffffff', { sw: 4 });
      }
    } else {
      s += `<path d="M2 146H14V170H2L7 158Z" fill="${dk(R.rib, 0.35)}" stroke="${OL}" stroke-width="3"/><path d="M148 146H136V170H148L143 158Z" fill="${dk(R.rib, 0.35)}" stroke="${OL}" stroke-width="3"/>`;
      s += `<path d="M9 142H141V166H9Z" fill="${R.rib}" stroke="${OL}" stroke-width="3.5" stroke-linejoin="round"/>`;
      s += `<path d="M11 144.5H139V151H11Z" fill="#ffffff" opacity="0.22"/>`;
      s += txt(75, 160, name, name.length > 16 ? 13 : 15.5, '#ffffff', { max: 124, sw: 3.6 });
      // bottom strip: level / upgrade progress
      if (opts.count != null && opts.needed != null) {
        const cnt = Math.max(0, +opts.count || 0), need = Math.max(1, +opts.needed || 1), f = Math.min(1, cnt / need), full = cnt >= need;
        s += `<rect x="30" y="176" width="110" height="20" rx="10" fill="#1b1f33" stroke="${OL}" stroke-width="3"/>`;
        if (f > 0) s += `<rect x="31.5" y="177.5" width="${P(Math.max(14, 107 * f))}" height="17" rx="8.5" fill="${full ? '#3fd16b' : '#3f9cff'}"/><rect x="34" y="179" width="${P(Math.max(8, 102 * f))}" height="5" rx="2.5" fill="#ffffff" opacity="0.35"/>`;
        s += txt(86, 191, cnt + '/' + need, 13, '#ffffff', { sw: 3.2 });
        if (full) s += `<path d="M131 192V184H127L134 176L141 184H137V192Z" fill="#7dff9a" stroke="${OL}" stroke-width="2"/>`;
        s += `<path d="M22 170L36 176V190Q36 198 22 203Q8 198 8 190V176Z" fill="#1f2440" stroke="${OL}" stroke-width="3"/>`;
        s += txt(22, 194, level != null ? level : 1, 15, '#ffe14d', { sw: 3.4 });
      } else if (level != null) {
        s += `<rect x="38" y="174" width="74" height="24" rx="12" fill="#1b1f33" stroke="${OL}" stroke-width="3"/>`;
        s += txt(75, 191, 'LEVEL ' + level, 13, '#ffe14d', { sw: 3 });
      }
    }
    if (!ready) s += `<rect x="3.5" y="3.5" width="143" height="203" rx="16" fill="#0b0d18" opacity="0.58"/>`;
    // cost gem (drop)
    const gs = small ? 1.3 : 1;
    s += `<g transform="translate(${small ? -4 : 0} ${small ? -4 : 0}) scale(${gs})">`;
    s += `<path d="M24 3C30 12 41 20 41 31A17 17 0 0 1 7 31C7 20 18 12 24 3Z" fill="url(#${p}gem)" stroke="${OL}" stroke-width="3.5" stroke-linejoin="round"/>`;
    s += `<path d="M14 27Q16 18 22 13" fill="none" stroke="#ffffff" stroke-width="3" stroke-linecap="round" opacity="0.7"/>`;
    s += txt(24, 40, c.cost != null ? c.cost : '?', 21, ready ? '#ffffff' : '#d8c8f0', { sw: 4.5 });
    s += '</g>';
    if (sel) s += `<rect x="3.5" y="3.5" width="143" height="203" rx="16" fill="none" stroke="#fff36b" stroke-width="4"/>`;
    s += '</svg>';
    return s;
  }

  // ------------------------------------------------------------------ arenas
  const ARENAS = {
    cul_de_sac: { id: 'cul_de_sac', name: 'Cul-de-Sac Showdown', desc: 'Freshly mowed lawns, a road down the middle, nosy neighbours.',
      palette: { ground: '#7cc95a', ground2: '#70bd4f', edge: '#d9d3c6', divider: '#4c505b', accent: '#ffd84a', foe: '#9a6a48', dark: '#2f5a24' } },
    food_court: { id: 'food_court', name: 'Food Court Fracas', desc: 'Sticky tiles and a river of spilled soda.',
      palette: { ground: '#f3e4c4', ground2: '#ead5ac', edge: '#d0b88a', divider: '#7a3a14', accent: '#e8483c', foe: '#c0392b', dark: '#7a5a3a' } },
    haunted_mall: { id: 'haunted_mall', name: 'Haunted Mall', desc: 'Closed since 1997. The mannequins disagree.',
      palette: { ground: '#433b5e', ground2: '#3b3454', edge: '#2a2440', divider: '#5dff6a', accent: '#b78cff', foe: '#6a4a9a', dark: '#1d1830' } },
    space_dump: { id: 'space_dump', name: 'Space Dump', desc: 'Where satellites go to retire. Mind the force field.',
      palette: { ground: '#5d6884', ground2: '#535d78', edge: '#2e3448', divider: '#3ff0ff', accent: '#ffb02e', foe: '#5a7088', dark: '#1a1f2e' } },
    volcano_spa: { id: 'volcano_spa', name: 'Volcano Spa', desc: 'Hot springs, cucumber slices, mild eruptions.',
      palette: { ground: '#e8cfa6', ground2: '#ddbf90', edge: '#a8795a', divider: '#3fd2cc', accent: '#ff6a2b', foe: '#8a3a2a', dark: '#5a3a2a' } },
    retro_arcade: { id: 'retro_arcade', name: 'Retro Arcade', desc: 'Neon, sticky joysticks and an 8-bit laser river.',
      palette: { ground: '#2d2766', ground2: '#332c70', edge: '#120e2a', divider: '#ff3df2', accent: '#3df2ff', foe: '#5a2a9a', dark: '#0d0a20' } }
  };
  const ARENA_IDS = Object.keys(ARENAS);
  const AW = 360, AH = 600, MIDY = 300;

  // canvas sticker helpers
  function pp(c, d, fill, lw, sc, op) {
    const p = path2d(d);
    c.save(); if (op != null) c.globalAlpha = op;
    if (fill && fill !== 'none') { c.fillStyle = fill; c.fill(p, 'evenodd'); }
    if (lw) { c.lineWidth = lw; c.strokeStyle = sc || OL; c.lineJoin = 'round'; c.lineCap = 'round'; c.stroke(p); }
    c.restore();
  }
  function shp(c, d, fill, lw, so) { // shaded sticker blob
    const p = path2d(d);
    c.save(); c.fillStyle = dk(fill, 0.25); c.fill(p); c.clip(p); c.translate(-(so || 2.5), -(so || 2.5) * 0.85); c.fillStyle = fill; c.fill(p); c.restore();
    if (lw !== 0) { c.save(); c.lineWidth = lw || 2.5; c.strokeStyle = OL; c.lineJoin = 'round'; c.stroke(p); c.restore(); }
  }
  function tree(c, x, y, r, col) {
    pp(c, ell(x + 3, y + r * 0.9, r * 0.9, r * 0.32), '#000', 0, null, 0.22);
    shp(c, rr(x - 3, y, 6, r * 0.9, 2), '#8a5a2b', 2.2);
    shp(c, circ(x - r * 0.45, y - r * 0.2, r * 0.6) + '', col, 2.5);
    shp(c, circ(x + r * 0.45, y - r * 0.25, r * 0.62), col, 2.5);
    shp(c, circ(x, y - r * 0.7, r * 0.7), col, 2.5);
    pp(c, ell(x - r * 0.25, y - r * 0.95, r * 0.25, r * 0.15), '#ffffff', 0, null, 0.3);
  }
  function bush(c, x, y, r, col) {
    shp(c, circ(x - r * 0.5, y, r * 0.6), col, 2.2); shp(c, circ(x + r * 0.5, y, r * 0.6), col, 2.2); shp(c, circ(x, y - r * 0.35, r * 0.7), col, 2.2);
  }
  function house(c, x, y, w, h, wall, roof, door) {
    pp(c, ell(x + w / 2 + 3, y + h + 2, w * 0.6, 6), '#000', 0, null, 0.22);
    shp(c, rr(x, y, w, h, 2), wall, 2.5);
    shp(c, poly([[x - 6, y + 2], [x + w / 2, y - h * 0.65], [x + w + 6, y + 2]]), roof, 2.5);
    shp(c, rr(x + w / 2 - 6, y + h - 16, 12, 16, 2), door || '#6b3a2a', 2);
    for (const s of [0.2, 0.8]) { pp(c, rr(x + w * s - 6, y + 8, 12, 10, 1.5), '#bfe9ff', 2); pp(c, D`M${x + w * s} ${y + 8}V${y + 18}M${x + w * s - 6} ${y + 13}H${x + w * s + 6}`, 'none', 1.2); }
  }
  function sparkleRNG(id) { return rng(hashStr(id) ^ 0x9e3779b9); }

  function paintArena(c, id) {
    const A = ARENAS[id] || ARENAS.cul_de_sac, pal = A.palette, R = sparkleRNG(id);
    c.fillStyle = pal.ground; c.fillRect(0, 0, AW, AH);
    const half = (fn) => { fn(0, MIDY - 24); fn(MIDY + 24, AH); };
    switch (A.id) {
      case 'cul_de_sac': {
        // mowed stripes
        for (let y = 0; y < AH; y += 40) { c.fillStyle = (y / 40) % 2 ? pal.ground2 : pal.ground; c.fillRect(0, y, AW, 40); }
        // grass tufts
        for (let i = 0; i < 90; i++) { const x = R() * AW, y = R() * AH; if (Math.abs(y - MIDY) < 34) continue; pp(c, D`M${x} ${y}l-2 -4M${x} ${y}l0 -5M${x} ${y}l2 -4`, 'none', 1.4, '#4f9a37', 0.8); }
        // sidewalks
        for (const x0 of [0, AW - 18]) {
          c.fillStyle = pal.edge; c.fillRect(x0, 0, 18, AH);
          c.strokeStyle = '#b5ae9f'; c.lineWidth = 1.5;
          for (let y = 0; y < AH; y += 28) { c.beginPath(); c.moveTo(x0, y); c.lineTo(x0 + 18, y); c.stroke(); }
          c.fillStyle = '#a9a294'; c.fillRect(x0 === 0 ? 17 : x0, 0, 2, AH);
        }
        // road
        c.fillStyle = '#c8c2b2'; c.fillRect(0, MIDY - 30, AW, 60);
        c.fillStyle = pal.divider; c.fillRect(0, MIDY - 25, AW, 50);
        for (let i = 0; i < 60; i++) { c.fillStyle = i % 2 ? '#575b66' : '#444852'; c.fillRect(R() * AW, MIDY - 24 + R() * 48, 2, 2); }
        c.fillStyle = pal.accent; for (let x = 6; x < AW; x += 34) c.fillRect(x, MIDY - 2, 18, 4);
        c.fillStyle = '#ffffff'; c.globalAlpha = 0.9; c.fillRect(0, MIDY - 21, AW, 2); c.fillRect(0, MIDY + 19, AW, 2); c.globalAlpha = 1;
        for (let x = 150; x < 214; x += 12) { c.fillStyle = '#ffffff'; c.globalAlpha = 0.85; c.fillRect(x, MIDY - 16, 7, 12); c.fillRect(x, MIDY + 4, 7, 12); } c.globalAlpha = 1;
        pp(c, circ(300, MIDY + 10, 7), '#3a3d46', 2); pp(c, D`M295 ${MIDY + 10}h10M300 ${MIDY + 5}v10`, 'none', 1, '#2a2c33');
        // houses, trees, decor
        house(c, 20, 22, 54, 40, '#f4e2c2', '#d8483c'); house(c, 286, 22, 54, 40, '#cfe6ff', '#3b6fb0', '#c0392b');
        house(c, 20, 532, 54, 40, '#ffe0ea', '#7a4fd8'); house(c, 286, 532, 54, 40, '#e8f5d8', '#2f8a5a', '#f2b84b');
        tree(c, 26, 160, 18, '#4fae43'); tree(c, 336, 210, 20, '#3f9e3a'); tree(c, 24, 400, 18, '#3f9e3a'); tree(c, 336, 450, 18, '#4fae43');
        bush(c, 30, 245, 10, '#5cbf4a'); bush(c, 332, 360, 10, '#5cbf4a'); bush(c, 330, 112, 9, '#5cbf4a'); bush(c, 28, 486, 9, '#5cbf4a');
        // mailbox + hydrant
        shp(c, rr(333, 268, 4, 10, 1), '#6b4226', 1.8); shp(c, rr(326, 258, 16, 11, 5), '#3b6fb0', 2); pp(c, rr(340, 253, 2.5, 7, 0.5), '#e23b3b', 1.2);
        shp(c, rr(22, 330, 10, 14, 3), '#e23b3b', 2); shp(c, rr(20, 326, 14, 5, 2.5), '#c0392b', 2);
        // flowers
        for (let i = 0; i < 26; i++) {
          const x = 24 + R() * 312, y = R() < 0.5 ? 80 + R() * 180 : 340 + R() * 180;
          if (x > 60 && x < 300) continue;
          const fc = ['#ff6fa8', '#ffd84a', '#ffffff', '#b78cff'][i % 4];
          for (let k = 0; k < 5; k++) { const a = k * 1.256; pp(c, circ(x + Math.cos(a) * 2.4, y + Math.sin(a) * 2.4, 1.8), fc, 0.8); }
          pp(c, circ(x, y, 1.4), '#ffb02e', 0);
        }
        break;
      }
      case 'food_court': {
        const T = 30;
        for (let y = 0; y < AH; y += T) for (let x = 0; x < AW; x += T) { c.fillStyle = ((x + y) / T) % 2 ? pal.ground2 : pal.ground; c.fillRect(x, y, T, T); }
        c.strokeStyle = '#d8c39a'; c.lineWidth = 1; c.globalAlpha = 0.6;
        for (let x = 0; x <= AW; x += T) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, AH); c.stroke(); }
        for (let y = 0; y <= AH; y += T) { c.beginPath(); c.moveTo(0, y); c.lineTo(AW, y); c.stroke(); }
        c.globalAlpha = 1;
        // soda spills
        for (let i = 0; i < 5; i++) { const x = 40 + R() * 280, y = R() < 0.5 ? 100 + R() * 150 : 350 + R() * 150; pp(c, ell(x, y, 10 + R() * 8, 5 + R() * 4), '#c98a4a', 0, null, 0.22); }
        // soda river
        const rv = D`M0 ${MIDY - 22}Q45 ${MIDY - 30} 90 ${MIDY - 22}T180 ${MIDY - 22}T270 ${MIDY - 22}T360 ${MIDY - 22}V${MIDY + 22}Q315 ${MIDY + 30} 270 ${MIDY + 22}T180 ${MIDY + 22}T90 ${MIDY + 22}T0 ${MIDY + 22}Z`;
        pp(c, rv, '#8a4416', 3);
        pp(c, D`M0 ${MIDY - 12}Q45 ${MIDY - 18} 90 ${MIDY - 12}T180 ${MIDY - 12}T270 ${MIDY - 12}T360 ${MIDY - 12}V${MIDY + 10}Q315 ${MIDY + 16} 270 ${MIDY + 10}T180 ${MIDY + 10}T90 ${MIDY + 10}T0 ${MIDY + 10}Z`, '#a85a1e', 0);
        for (let x = 0; x < AW; x += 16) { pp(c, circ(x + 4, MIDY - 23 + Math.sin(x) * 2, 5), '#fff6e6', 0, null, 0.9); pp(c, circ(x + 10, MIDY + 23 + Math.cos(x) * 2, 4.5), '#fff6e6', 0, null, 0.9); }
        for (let i = 0; i < 26; i++) pp(c, circ(R() * AW, MIDY - 14 + R() * 28, 1 + R() * 2), '#ffd9a8', 0.8, '#7a3a14', 0.8);
        for (const [x, y, a] of [[70, MIDY - 4, 0.3], [250, MIDY + 4, -0.4]]) { c.save(); c.translate(x, y); c.rotate(a); shp(c, rr(-7, -7, 14, 14, 3), '#d8f4ff', 2); pp(c, rr(-4, -5, 4, 4, 1), '#ffffff', 0, null, 0.8); c.restore(); }
        c.save(); c.translate(170, MIDY + 6); c.rotate(-0.25); shp(c, rr(-30, -3, 60, 6, 3), '#ff5c8a', 2); pp(c, D`M-14 -3V3M2 -3V3M18 -3V3`, 'none', 1.2, '#ffffff'); c.restore();
        // tables
        const table = (x, y) => {
          pp(c, ell(x + 3, y + 16, 22, 6), '#000', 0, null, 0.18);
          shp(c, rr(x - 3, y, 6, 16, 2), '#8d99a8', 2);
          shp(c, ell(x, y, 22, 10), '#ffffff', 2.5);
          shp(c, rr(x - 14, y - 6, 18, 11, 2), '#e8483c', 2);
          shp(c, circ(x - 6, y - 1, 3.6), '#d98b3a', 1.6); pp(c, rr(x - 9, y - 1.5, 6, 1.4, 0.5), '#5cbf4a', 0);
          shp(c, rr(x + 6, y - 11, 7, 12, 2), '#3b8bff', 1.8); pp(c, D`M${x + 10} ${y - 11}l2 -5`, 'none', 1.5, '#ffffff');
        };
        table(30, 130); table(330, 200); table(30, 420); table(330, 470);
        // plants
        const plant = (x, y) => { shp(c, rr(x - 8, y, 16, 13, 3), '#c86a3a', 2); for (let k = -2; k <= 2; k++) shp(c, ell(x + k * 4, y - 6 - (2 - Math.abs(k)) * 3, 3.4, 7), '#3f9e3a', 1.6); };
        plant(22, 240); plant(338, 360); plant(338, 100); plant(22, 520);
        // wet floor sign
        c.save(); c.translate(334, 300 - 60); shp(c, poly([[-8, 10], [0, -12], [8, 10]]), '#ffd84a', 2); pp(c, D`M0 -4v6`, 'none', 2.4); pp(c, circ(0, 6, 1.2), OL, 0); c.restore();
        // neon menu boards
        for (const x of [22, 274]) { shp(c, rr(x, 14, 64, 30, 4), '#2b2738', 2.5); pp(c, rr(x + 5, 19, 54, 20, 3), 'none', 2, '#ff5c8a'); for (let k = 0; k < 3; k++) pp(c, rr(x + 10 + k * 16, 25, 10, 8, 2), ['#ffd84a', '#5dff8a', '#3bd3ff'][k], 0); }
        for (const x of [22, 274]) { shp(c, rr(x, 556, 64, 30, 4), '#2b2738', 2.5); pp(c, rr(x + 5, 561, 54, 20, 3), 'none', 2, '#3bd3ff'); for (let k = 0; k < 3; k++) pp(c, rr(x + 10 + k * 16, 567, 10, 8, 2), ['#ff5c8a', '#ffd84a', '#5dff8a'][k], 0); }
        break;
      }
      case 'haunted_mall': {
        const T = 40;
        for (let y = 0; y < AH; y += T) for (let x = 0; x < AW; x += T) { c.fillStyle = ((x + y) / T) % 2 ? pal.ground2 : pal.ground; c.fillRect(x, y, T, T); }
        c.strokeStyle = '#2a2440'; c.lineWidth = 1.5;
        for (let x = 0; x <= AW; x += T) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, AH); c.stroke(); }
        for (let y = 0; y <= AH; y += T) { c.beginPath(); c.moveTo(0, y); c.lineTo(AW, y); c.stroke(); }
        for (let i = 0; i < 14; i++) { const x = R() * AW, y = R() * AH; pp(c, D`M${x} ${y}l${6 + R() * 6} ${4 + R() * 4}l${-2 + R() * 6} ${6 + R() * 6}`, 'none', 1.3, '#221d36'); }
        for (let i = 0; i < 10; i++) pp(c, ell(R() * AW, R() * AH, 26 + R() * 20, 12 + R() * 8), '#c8b8ff', 0, null, 0.05);
        // side walls (shop fronts)
        for (const x0 of [0, AW - 16]) { c.fillStyle = pal.edge; c.fillRect(x0, 0, 16, AH); c.fillStyle = '#5a4a7a'; for (let y = 10; y < AH; y += 60) c.fillRect(x0 + 3, y, 10, 40); }
        // slime river
        pp(c, D`M0 ${MIDY - 20}Q60 ${MIDY - 28} 120 ${MIDY - 20}T240 ${MIDY - 20}T360 ${MIDY - 20}V${MIDY + 20}Q300 ${MIDY + 28} 240 ${MIDY + 20}T120 ${MIDY + 20}T0 ${MIDY + 20}Z`, '#3fbf4a', 3);
        pp(c, D`M0 ${MIDY - 10}Q60 ${MIDY - 16} 120 ${MIDY - 10}T240 ${MIDY - 10}T360 ${MIDY - 10}V${MIDY + 8}Q300 ${MIDY + 14} 240 ${MIDY + 8}T120 ${MIDY + 8}T0 ${MIDY + 8}Z`, '#5dff6a', 0, null, 0.7);
        for (let x = 10; x < AW; x += 37) { pp(c, D`M${x} ${MIDY + 20}q3 ${8 + (x % 5)} 6 0`, '#3fbf4a', 2); }
        for (let i = 0; i < 18; i++) pp(c, circ(R() * AW, MIDY - 12 + R() * 24, 1.5 + R() * 2.5), '#b8ffbe', 1, '#2a8a34', 0.9);
        c.save(); c.translate(110, MIDY + 2); c.rotate(0.4); shp(c, rr(-10, -2.5, 20, 5, 2.5), '#f3ecd8', 1.8); pp(c, circ(-10, -2.5, 3) + circ(-10, 2.5, 3) + circ(10, -2.5, 3) + circ(10, 2.5, 3), '#f3ecd8', 1.8); c.restore();
        // tombstones
        const tomb = (x, y) => { pp(c, ell(x + 2, y + 18, 14, 4), '#000', 0, null, 0.25); shp(c, D`M${x - 11} ${y + 18}V${y}Q${x - 11} ${y - 13} ${x} ${y - 13}Q${x + 11} ${y - 13} ${x + 11} ${y}V${y + 18}Z`, '#9a94b4', 2.5); pp(c, D`M${x - 5} ${y - 2}H${x + 5}M${x} ${y - 7}V${y + 6}`, 'none', 2, '#6a6488'); };
        tomb(36, 130); tomb(326, 220); tomb(34, 440); tomb(326, 500);
        // pumpkins
        const pumpkin = (x, y) => { shp(c, ell(x, y, 11, 8.5), '#ff8a2b', 2.2); pp(c, D`M${x - 4} ${y - 7}Q${x - 6} ${y} ${x - 4} ${y + 7}M${x + 4} ${y - 7}Q${x + 6} ${y} ${x + 4} ${y + 7}`, 'none', 1.3, '#c0561a'); shp(c, rr(x - 1.5, y - 12, 3, 5, 1), '#3f7a2a', 1.6); pp(c, poly([[x - 6, y - 2], [x - 3, y - 4], [x - 2, y]]) + poly([[x + 6, y - 2], [x + 3, y - 4], [x + 2, y]]), '#fff36b', 0); };
        pumpkin(30, 250); pumpkin(332, 360); pumpkin(330, 110); pumpkin(30, 520);
        // mannequin ghosts
        const manq = (x, y) => { pp(c, ell(x, y + 22, 10, 3), '#000', 0, null, 0.25); shp(c, rr(x - 1.5, y + 8, 3, 14, 1), '#6a6488', 1.6); shp(c, D`M${x - 9} ${y + 10}Q${x - 10} ${y - 6} ${x} ${y - 6}Q${x + 10} ${y - 6} ${x + 9} ${y + 10}Z`, '#d8d2ee', 2); shp(c, circ(x, y - 11, 6), '#d8d2ee', 2); pp(c, circ(x - 2, y - 12, 1.2) + circ(x + 2, y - 12, 1.2), OL, 0); };
        manq(60, 60); manq(300, 548);
        // cobwebs
        for (const [x, y, sx, sy] of [[0, 0, 1, 1], [AW, 0, -1, 1], [0, AH, 1, -1], [AW, AH, -1, -1]]) {
          let d = '';
          for (let k = 0; k < 5; k++) { const a = k / 4 * Math.PI / 2; d += D`M${x} ${y}L${x + sx * Math.cos(a) * 60} ${y + sy * Math.sin(a) * 60}`; }
          for (const r of [18, 34, 50]) { d += D`M${x + sx * r} ${y}`; for (let k = 1; k <= 4; k++) { const a = k / 4 * Math.PI / 2, a0 = (k - 0.5) / 4 * Math.PI / 2; d += D`Q${x + sx * Math.cos(a0) * r * 0.82} ${y + sy * Math.sin(a0) * r * 0.82} ${x + sx * Math.cos(a) * r} ${y + sy * Math.sin(a) * r}`; } }
          pp(c, d, 'none', 1.2, '#e8e4ff', 0.55);
        }
        // candles
        for (const [x, y] of [[22, 200], [338, 290 - 50], [22, 360], [338, 430]]) { pp(c, circ(x, y - 8, 9), '#ffd36b', 0, null, 0.18); shp(c, rr(x - 3, y - 4, 6, 12, 1.5), '#f3ecd8', 1.6); pp(c, ell(x, y - 7, 2, 3.4), '#ffb02e', 1); }
        break;
      }
      case 'space_dump': {
        const T = 45;
        for (let y = 0; y < AH; y += T) for (let x = 0; x < AW; x += T) {
          c.fillStyle = ((x + y) / T) % 2 ? pal.ground2 : pal.ground; c.fillRect(x, y, T, T);
          c.fillStyle = '#3e4660'; for (const [dx, dy] of [[4, 4], [T - 4, 4], [4, T - 4], [T - 4, T - 4]]) { c.beginPath(); c.arc(x + dx, y + dy, 1.6, 0, 7); c.fill(); }
        }
        c.strokeStyle = '#3a4158'; c.lineWidth = 2;
        for (let x = 0; x <= AW; x += T) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, AH); c.stroke(); }
        for (let y = 0; y <= AH; y += T) { c.beginPath(); c.moveTo(0, y); c.lineTo(AW, y); c.stroke(); }
        for (let i = 0; i < 8; i++) pp(c, ell(R() * AW, R() * AH, 10 + R() * 12, 5 + R() * 5), '#20242f', 0, null, 0.25);
        // side space windows w/ stars
        for (const x0 of [0, AW - 14]) {
          c.fillStyle = '#0d1020'; c.fillRect(x0, 0, 14, AH);
          for (let i = 0; i < 30; i++) { c.fillStyle = '#ffffff'; c.globalAlpha = 0.4 + R() * 0.6; c.fillRect(x0 + 2 + R() * 10, R() * AH, 1.5, 1.5); }
          c.globalAlpha = 1;
          for (let y = 0; y < AH; y += 20) { c.fillStyle = (y / 20) % 2 ? '#ffd84a' : '#2b2b38'; c.fillRect(x0 === 0 ? 14 : x0 - 4, y, 4, 20); }
        }
        // force field divider
        c.fillStyle = '#0d1020'; c.fillRect(0, MIDY - 22, AW, 44);
        for (let i = 0; i < 40; i++) { c.fillStyle = '#ffffff'; c.globalAlpha = 0.3 + R() * 0.7; c.fillRect(R() * AW, MIDY - 20 + R() * 40, 1.6, 1.6); } c.globalAlpha = 1;
        pp(c, ell(80, MIDY + 4, 9, 9), '#ff8a5a', 1.6); pp(c, ell(80, MIDY + 4, 15, 3.5), 'none', 1.6, '#ffd0a0');
        for (const yy of [MIDY - 22, MIDY + 18]) for (let x = 0; x < AW; x += 20) { c.fillStyle = (x / 20) % 2 ? '#ffd84a' : '#2b2b38'; c.beginPath(); c.moveTo(x, yy); c.lineTo(x + 10, yy); c.lineTo(x + 6, yy + 4); c.lineTo(x - 4, yy + 4); c.fill(); }
        c.save(); c.globalAlpha = 0.25; c.fillStyle = pal.divider; c.fillRect(0, MIDY - 14, AW, 28); c.restore();
        // junk
        const tire = (x, y) => { pp(c, ell(x, y, 13, 9), '#2b2b38', 2.5); pp(c, ell(x, y - 1, 6, 4), '#5d6884', 2); };
        const crate = (x, y, a) => { c.save(); c.translate(x, y); c.rotate(a); shp(c, rr(-12, -12, 24, 24, 2), '#c98a4a', 2.5); pp(c, D`M-12 -12L12 12M12 -12L-12 12`, 'none', 2, '#8a5a2b'); c.restore(); };
        const barrel = (x, y) => { shp(c, rr(x - 9, y - 12, 18, 24, 4), '#4fae43', 2.5); pp(c, D`M${x - 9} ${y - 4}H${x + 9}M${x - 9} ${y + 4}H${x + 9}`, 'none', 1.6); pp(c, circ(x, y - 13, 5), '#9cff3d', 1.6, null, 0.9); };
        const dish = (x, y) => { shp(c, rr(x - 2, y, 4, 14, 1), '#8d99a8', 2); shp(c, D`M${x - 16} ${y - 4}Q${x} ${y + 14} ${x + 16} ${y - 4}Z`, '#d8dee8', 2.5); pp(c, D`M${x} ${y + 3}L${x + 6} ${y - 10}`, 'none', 1.6); pp(c, circ(x + 6, y - 11, 2), '#ff5a5a', 1.4); };
        tire(34, 140); crate(330, 200, 0.2); barrel(30, 420); dish(330, 470); crate(36, 240, -0.15); tire(326, 360); barrel(326, 110);
        shp(c, rr(18, 20, 70, 26, 5), '#8d99a8', 2.5); pp(c, D`M28 28H78M28 38H78`, 'none', 2, '#6b7688');
        shp(c, rr(272, 554, 70, 26, 5), '#8d99a8', 2.5); pp(c, D`M282 562H332M282 572H332`, 'none', 2, '#6b7688');
        break;
      }
      case 'volcano_spa': {
        // flagstones
        c.fillStyle = pal.ground2; c.fillRect(0, 0, AW, AH);
        for (let y = 0; y < AH; y += 36) for (let x = -((y / 36) % 2) * 22; x < AW; x += 44) {
          pp(c, rr(x + 2, y + 2, 40, 32, 9), (R() < 0.5 ? pal.ground : mix(pal.ground, '#ffffff', 0.12)), 0);
        }
        // lava cracks on edges
        for (const x0 of [0, AW - 16]) {
          c.fillStyle = '#5a3a2a'; c.fillRect(x0, 0, 16, AH);
          for (let y = 0; y < AH; y += 50) pp(c, D`M${x0 + 8} ${y}l${-4 + R() * 8} 14l${-4 + R() * 8} 14l${-4 + R() * 8} 22`, 'none', 2.2, '#ff8a2b', 0.9);
        }
        // hot spring stream
        pp(c, D`M0 ${MIDY - 24}Q90 ${MIDY - 34} 180 ${MIDY - 24}T360 ${MIDY - 24}V${MIDY + 24}Q270 ${MIDY + 34} 180 ${MIDY + 24}T0 ${MIDY + 24}Z`, '#a8795a', 0);
        pp(c, D`M0 ${MIDY - 20}Q90 ${MIDY - 30} 180 ${MIDY - 20}T360 ${MIDY - 20}V${MIDY + 20}Q270 ${MIDY + 30} 180 ${MIDY + 20}T0 ${MIDY + 20}Z`, '#3fd2cc', 3);
        pp(c, D`M0 ${MIDY - 8}Q90 ${MIDY - 16} 180 ${MIDY - 8}T360 ${MIDY - 8}V${MIDY + 6}Q270 ${MIDY + 14} 180 ${MIDY + 6}T0 ${MIDY + 6}Z`, '#8ff2ea', 0, null, 0.6);
        for (const [x, y, r] of [[40, MIDY - 20, 9], [140, MIDY + 22, 8], [230, MIDY - 22, 10], [320, MIDY + 20, 9]]) shp(c, ell(x, y, r * 1.3, r * 0.8), '#a89a8a', 2.2);
        // duck
        shp(c, ell(196, MIDY + 4, 9, 6), '#ffd84a', 2); shp(c, circ(202, MIDY - 3, 5), '#ffd84a', 2); pp(c, D`M206 ${MIDY - 3}l5 1l-5 2Z`, '#ff8a2b', 1.4); pp(c, circ(203, MIDY - 4.5, 1), OL, 0);
        // volcanoes in corners
        const volcano = (x, y, s) => {
          pp(c, ell(x + 3, y + 20 * s, 36 * s, 7 * s), '#000', 0, null, 0.22);
          shp(c, D`M${x - 34 * s} ${y + 20 * s}L${x - 10 * s} ${y - 18 * s}H${x + 10 * s}L${x + 34 * s} ${y + 20 * s}Z`, '#7a4a3a', 2.5);
          pp(c, D`M${x - 10 * s} ${y - 18 * s}Q${x - 4 * s} ${y - 10 * s} ${x - 8 * s} ${y + 2 * s}Q${x - 2 * s} ${y - 6 * s} ${x} ${y + 8 * s}Q${x + 3 * s} ${y - 6 * s} ${x + 7 * s} ${y - 2 * s}Q${x + 5 * s} ${y - 12 * s} ${x + 10 * s} ${y - 18 * s}Z`, '#ff6a2b', 2);
          pp(c, ell(x, y - 18 * s, 10 * s, 3 * s), '#ffd34d', 2);
          pp(c, circ(x - 4 * s, y - 28 * s, 5 * s) + circ(x + 5 * s, y - 34 * s, 6 * s), '#d8d2cc', 1.8, null, 0.85);
        };
        volcano(48, 40, 1); volcano(312, 560, 1);
        // palms & towels
        const palm = (x, y) => { pp(c, ell(x + 2, y + 16, 12, 4), '#000', 0, null, 0.2); shp(c, rr(x - 3, y - 6, 6, 22, 2), '#a8795a', 2); for (const a of [-2.6, -1.9, -1.2, -0.5, 0.2]) { c.save(); c.translate(x, y - 6); c.rotate(a); shp(c, ell(12, 0, 13, 4.5), '#3fae5a', 1.8); c.restore(); } };
        palm(28, 160); palm(334, 230); palm(26, 430); palm(334, 500);
        const towels = (x, y, col1) => { for (let k = 0; k < 3; k++) { shp(c, rr(x - 14, y - k * 6, 28, 7, 3), [col1, '#ffffff', '#ff9ab8'][k], 2); } };
        towels(316, 60, '#5ab8ff'); towels(44, 560, '#ffd84a');
        const cuc = (x, y) => { shp(c, circ(x, y, 7), '#5fb84a', 1.8); pp(c, circ(x, y, 5), '#d8f5b0', 0); for (let k = 0; k < 6; k++) pp(c, circ(x + Math.cos(k) * 2.6, y + Math.sin(k) * 2.6, 0.7), '#8ac070', 0); };
        cuc(30, 270); cuc(330, 340); cuc(42, 252);
        break;
      }
      case 'retro_arcade': {
        c.fillStyle = pal.ground; c.fillRect(0, 0, AW, AH);
        c.save(); c.strokeStyle = '#ff3df2'; c.globalAlpha = 0.2; c.lineWidth = 1.5;
        for (let x = 0; x <= AW; x += 30) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, AH); c.stroke(); }
        for (let y = 0; y <= AH; y += 30) { c.beginPath(); c.moveTo(0, y); c.lineTo(AW, y); c.stroke(); }
        c.restore();
        // carpet confetti pattern
        for (let i = 0; i < 70; i++) { const x = R() * AW, y = R() * AH; if (Math.abs(y - MIDY) < 30) continue; const cc = ['#3df2ff', '#ff3df2', '#ffe14d', '#5dff8a'][i % 4]; c.save(); c.globalAlpha = 0.35; c.translate(x, y); c.rotate(R() * 3); pp(c, i % 3 ? D`M-3 0H3M0 -3V3` : D`M-3 2L0 -3L3 2Z`, 'none', 1.4, cc); c.restore(); }
        // neon laser river
        c.fillStyle = '#0d0a20'; c.fillRect(0, MIDY - 22, AW, 44);
        for (let x = 0; x < AW; x += 12) for (let k = 0; k < 3; k++) { if (R() < 0.45) { c.fillStyle = ['#3df2ff', '#ff3df2', '#ffe14d'][(x / 12 + k) % 3]; c.globalAlpha = 0.25; c.fillRect(x + 1, MIDY - 16 + k * 11, 10, 9); } }
        c.globalAlpha = 1;
        for (const [yy, cc] of [[MIDY - 20, '#ff3df2'], [MIDY + 20, '#3df2ff']]) {
          c.save(); c.strokeStyle = cc; c.globalAlpha = 0.35; c.lineWidth = 8; c.beginPath(); c.moveTo(0, yy); c.lineTo(AW, yy); c.stroke();
          c.globalAlpha = 1; c.lineWidth = 2.5; c.stroke(); c.strokeStyle = '#ffffff'; c.lineWidth = 1; c.stroke(); c.restore();
        }
        // pixel heart & coin in river
        const px = (x, y, rows, cc) => { rows.forEach((r, j) => { for (let i = 0; i < r.length; i++) if (r[i] === '1') { c.fillStyle = cc; c.fillRect(x + i * 3, y + j * 3, 3, 3); } }); };
        px(60, MIDY - 9, ['0110110', '1111111', '1111111', '0111110', '0011100', '0001000'], '#ff3d6a');
        px(280, MIDY - 9, ['00111100', '01111110', '11011011', '11111111', '11111111', '10100101'], '#5dff8a');
        // arcade cabinets on sides
        const cab = (x, y, cc, flip) => {
          pp(c, ell(x + 2, y + 34, 18, 4), '#000', 0, null, 0.35);
          shp(c, D`M${x - 15} ${y + 34}V${y - 14}Q${x - 15} ${y - 22} ${x - 8} ${y - 22}H${x + 8}Q${x + 15} ${y - 22} ${x + 15} ${y - 14}V${y + 34}Z`, cc, 2.5);
          pp(c, rr(x - 11, y - 12, 22, 17, 2), '#0d0a20', 2); pp(c, rr(x - 8, y - 9, 16, 11, 1), flip ? '#3df2ff' : '#5dff8a', 0, null, 0.6);
          pp(c, rr(x - 13, y + 8, 26, 7, 2), dk(cc, 0.25), 2); pp(c, circ(x - 5, y + 9, 2.4), '#ff3d6a', 1.4); pp(c, circ(x + 5, y + 11, 2), '#ffe14d', 1.4);
          pp(c, rr(x - 12, y - 21, 24, 6, 2), '#ffe14d', 1.6);
        };
        cab(20, 150, '#3b6fff', 0); cab(340, 210, '#ff3df2', 1); cab(20, 420, '#ff8a2b', 1); cab(340, 470, '#5dff8a', 0);
        // claw machine corners
        for (const [x, y] of [[50, 36], [310, 560]]) { shp(c, rr(x - 22, y - 20, 44, 44, 4), '#ff3df2', 2.5); pp(c, rr(x - 17, y - 15, 34, 24, 2), '#bff6ff', 2, null, 0.5); pp(c, D`M${x} ${y - 15}V${y - 4}M${x - 4} ${y}l4 -4l4 4`, 'none', 1.6); pp(c, circ(x - 8, y + 5, 3.4) + circ(x + 7, y + 5, 3), '#ffe14d', 1.2); }
        // coins
        for (let i = 0; i < 8; i++) { const x = 20 + R() * 320, y = R() < 0.5 ? 90 + R() * 170 : 340 + R() * 170; if (x > 50 && x < 310) continue; shp(c, circ(x, y, 5), '#ffd34d', 1.6); }
        break;
      }
    }
    // subtle team-half tints + vignette
    c.save(); c.globalAlpha = 0.05; c.fillStyle = '#ff3b3b'; c.fillRect(0, 0, AW, MIDY - 26); c.fillStyle = '#3b7bff'; c.fillRect(0, MIDY + 26, AW, AH - MIDY - 26); c.restore();
    const vg = c.createRadialGradient(AW / 2, AH / 2, AH * 0.3, AW / 2, AH / 2, AH * 0.62);
    vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,0.22)');
    c.fillStyle = vg; c.fillRect(0, 0, AW, AH);
    // base pads
    for (const y of [52, 548]) { pp(c, ell(180, y + 18, 58, 20), '#000000', 0, null, 0.12); }
  }
  const ARENA_CACHE = new Map();
  function drawArena(ctx, arenaId, o) {
    o = o || {};
    const id = ARENAS[arenaId] ? arenaId : 'cul_de_sac';
    let dev = 1;
    if (ctx.getTransform) { const m = ctx.getTransform(); dev = Math.hypot(m.a, m.b) || 1; }
    const sw = (o.w || AW) / AW, sh = (o.h || AH) / AH;
    const k = Math.max(0.5, Math.min(4, Math.round(dev * Math.max(sw, sh) * 4) / 4));
    const key = id + '|' + k;
    let cv = ARENA_CACHE.get(key);
    if (!cv) {
      cv = mkCanvas(Math.ceil(AW * k), Math.ceil(AH * k));
      const c = cv.getContext('2d'); c.scale(k, k); paintArena(c, id);
      if (ARENA_CACHE.size > 8) ARENA_CACHE.clear();
      ARENA_CACHE.set(key, cv);
    }
    ctx.drawImage(cv, 0, 0, o.w || AW, o.h || AH);
    // light animated shimmer on the divider
    const t = o.t || 0;
    if (t) {
      ctx.save(); ctx.globalAlpha = 0.5; ctx.fillStyle = '#ffffff';
      for (let i = 0; i < 6; i++) { const x = ((i * 67 + t * 18) % (AW + 20)) - 10, y = MIDY - 12 + ((i * 37) % 24); ctx.fillRect(x * sw, y * sh, 6 * sw, 1.6 * sh); }
      ctx.restore();
    }
  }

  // ------------------------------------------------------------------ bases
  const BASE_CACHE = new Map();
  function paintBase(c, side, stage, arenaId) {
    // drawn around (0,0) = base centre, radius ~40
    const A = ARENAS[arenaId] || ARENAS.cul_de_sac;
    pp(c, ell(3, 34, 50, 11), '#000', 0, null, 0.28);
    if (stage === 3) { // destroyed rubble
      const col = side === 'p' ? '#c8955a' : A.palette.foe;
      shp(c, D`M-40 34L-30 14L-14 22L-4 8L12 20L26 10L40 34Z`, col, 2.5);
      shp(c, rr(-24, 18, 18, 12, 2), dk(col, 0.1), 2); shp(c, rr(6, 14, 16, 14, 2), lt(col, 0.1), 2);
      return;
    }
    if (side === 'p') {
      const cb = '#c8955a';
      // side box
      shp(c, rr(-44, -2, 22, 36, 3), '#b78350', 2.5);
      shp(c, rr(22, -2, 22, 36, 3), '#b78350', 2.5);
      // main box + crenels
      shp(c, rr(-32, -26, 64, 60, 3), cb, 3);
      for (let i = 0; i < 4; i++) { if (stage >= 2 && i === 2) continue; shp(c, rr(-32 + i * 18, -36, 10, 12, 2), cb, 2.5); }
      for (const x of [-44, 32]) { shp(c, rr(x, -10, 5, 9, 1.5), '#b78350', 2); shp(c, rr(x + 7, -10, 5, 9, 1.5), '#b78350', 2); }
      // flaps lines
      pp(c, D`M-32 -18H32`, 'none', 1.5, '#8a5a2b');
      // door
      shp(c, D`M-10 34V14Q-10 4 0 4Q10 4 10 14V34Z`, '#5a3a22', 2.5); pp(c, circ(5, 20, 1.4), '#ffd34d', 0);
      // window with curtain
      shp(c, rr(-25, -10, 14, 12, 2), '#bfe9ff', 2); pp(c, D`M-25 -10Q-20 -4 -18 2H-25ZM-11 -10Q-16 -4 -18 2H-11Z`, '#3d8bff', 1.4);
      // doodle smiley + tape
      pp(c, circ(19, -4, 6), 'none', 1.6, '#2f5fd0'); pp(c, D`M16.5 -5v0.5M21.5 -5v0.5M16 -1.6Q19 1.4 22 -1.6`, 'none', 1.4, '#2f5fd0');
      pp(c, D`M-34 26L-18 10`, 'none', 5, '#efe2b0', 0.9); pp(c, D`M30 22L18 30`, 'none', 5, '#efe2b0', 0.9);
      // toy cannon turret
      shp(c, rr(-6, -46, 12, 10, 3), '#3d8bff', 2.2); shp(c, rr(-3, -56, 6, 12, 2), '#2b2b38', 2);
    } else {
      const fc = A.palette.foe;
      shp(c, rr(-44, -4, 22, 38, 3), dk(fc, 0.12), 2.5); shp(c, rr(22, -4, 22, 38, 3), dk(fc, 0.12), 2.5);
      for (const x of [-44, 22]) { shp(c, poly([[x - 2, -4], [x + 11, -20], [x + 24, -4]]), '#4a2a3a', 2.5); }
      shp(c, rr(-32, -28, 64, 62, 4), fc, 3);
      // spiky roof
      const sp = [];
      for (let i = 0; i <= 8; i++) sp.push([-34 + i * 8.5, i % 2 ? -46 : -28]);
      if (stage >= 2) sp[3][1] = -32;
      sp.push([34, -26], [-34, -26]);
      shp(c, poly(sp), '#4a2a3a', 2.5);
      // stone texture
      pp(c, D`M-32 -6H-12M0 -6H32M-20 10H10M18 10H32M-32 24H-20`, 'none', 1.5, dk(fc, 0.35));
      // angry window eyes + jagged door mouth
      shp(c, poly([[-24, -18], [-6, -12], [-8, -2], [-24, -4]]), '#ffe14d', 2.2);
      shp(c, poly([[24, -18], [6, -12], [8, -2], [24, -4]]), '#ffe14d', 2.2);
      pp(c, circ(-13, -8, 2.4) + circ(13, -8, 2.4), OL, 0);
      shp(c, D`M-14 34V16L-9 22L-4 14L0 22L4 14L9 22L14 16V34Z`, '#2a1520', 2.5);
      // turret
      shp(c, rr(26, -16, 14, 10, 3), '#ff4d4d', 2.2); shp(c, rr(30, -6, 6, 9, 2), '#2b2b38', 2);
    }
    if (stage >= 1) { // cracks + patch
      pp(c, D`M-28 -20l6 8l-4 6l7 8M24 6l-6 6l4 6`, 'none', 1.8, '#2a1a10');
      c.save(); c.translate(-20, 22); c.rotate(0.3); pp(c, rr(-8, -3, 16, 6, 1), '#bfc6d0', 1.6); c.restore();
    }
    if (stage >= 2) {
      pp(c, D`M14 -24L22 -14L16 -6L26 2L30 -18Z`, '#1a1018', 2);
      pp(c, D`M-30 4l-8 4l2 6`, 'none', 1.8, '#2a1a10');
      for (const [x, y] of [[-38, 34], [40, 32], [30, 36]]) shp(c, rr(x - 4, y - 4, 8, 6, 1.5), side === 'p' ? '#b78350' : A.palette.foe, 1.6);
    }
  }
  function drawBase(ctx, side, x, y, hpFrac, arenaId) {
    side = side === 'e' ? 'e' : 'p';
    const f = Math.max(0, Math.min(1, hpFrac == null ? 1 : hpFrac));
    const stage = f <= 0 ? 3 : f < 0.34 ? 2 : f < 0.67 ? 1 : 0;
    let dev = 1;
    if (ctx.getTransform) { const m = ctx.getTransform(); dev = Math.hypot(m.a, m.b) || 1; }
    const k = Math.max(0.5, Math.round(dev * 4) / 4);
    const key = side + '|' + stage + '|' + arenaId + '|' + k;
    let cv = BASE_CACHE.get(key);
    const PADX = 64, PADY = 74, W = 128, H = 128;
    if (!cv) {
      cv = mkCanvas(Math.ceil(W * k), Math.ceil(H * k));
      const c = cv.getContext('2d'); c.scale(k, k); c.translate(PADX, PADY); paintBase(c, side, stage, arenaId);
      if (BASE_CACHE.size > 60) BASE_CACHE.clear();
      BASE_CACHE.set(key, cv);
    }
    ctx.drawImage(cv, x - PADX, y - PADY, W, H);
    const now = (typeof performance !== 'undefined' ? performance.now() : Date.now()) / 1000;
    if (stage < 3) {
      // flag on a pole (left tower)
      const fx = x - 33, fy = y - 2, top = fy - 40 + (stage >= 2 ? 6 : 0), col = side === 'p' ? '#3d8bff' : '#ff3b3b';
      ctx.save();
      ctx.lineCap = 'round'; ctx.strokeStyle = OL; ctx.lineWidth = 3.2;
      ctx.beginPath(); ctx.moveTo(fx, fy); ctx.lineTo(fx + (stage >= 2 ? 5 : 0), top); ctx.stroke();
      ctx.strokeStyle = '#d8dee8'; ctx.lineWidth = 1.4; ctx.stroke();
      const tx = fx + (stage >= 2 ? 5 : 0), w = Math.sin(now * 5) * 2.4;
      ctx.beginPath(); ctx.moveTo(tx, top); ctx.quadraticCurveTo(tx + 10, top - 3 + w, tx + 20, top + 2 + w * 0.5); ctx.quadraticCurveTo(tx + 12, top + 7 - w * 0.4, tx + 20, top + 13 + w * 0.6); ctx.quadraticCurveTo(tx + 10, top + 10 + w, tx, top + 14); ctx.closePath();
      ctx.fillStyle = col; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = OL; ctx.lineJoin = 'round'; ctx.stroke();
      ctx.fillStyle = '#ffffff'; ctx.globalAlpha = 0.85;
      ctx.beginPath(); ctx.arc(tx + 8, top + 7 + w * 0.5, 2.6, 0, 7); ctx.fill();
      ctx.restore();
    }
    if (stage >= 2) { // smoke puffs
      ctx.save();
      for (let i = 0; i < 4; i++) {
        const ph = (now * 0.6 + i / 4) % 1;
        ctx.globalAlpha = 0.45 * (1 - ph); ctx.fillStyle = stage === 3 ? '#6b6b78' : '#8a8a96';
        ctx.beginPath(); ctx.arc(x + 18 + Math.sin(i * 2 + now) * 4, y - 26 - ph * 30, 5 + ph * 8, 0, 7); ctx.fill();
      }
      ctx.restore();
    }
  }

  // ------------------------------------------------------------------ zones (spell / ability areas)
  const ZCOL = { aoe: '#ff7a2b', slow: '#ffd84a', heal: '#5dff8a', rage: '#ff3b5c', freeze: '#a8ecff', poison: '#9cff3d', summon: '#c27bff', knockback: '#ffffff',
    taunt: '#ffb02e', stomp: '#d8a060', shield: '#7fd3ff', aura: '#ffe14d', fear: '#b78cff', pull: '#c27bff', explode: '#ff7a2b' };
  function drawZone(ctx, z) {
    if (!z) return;
    const kind = z.kind, x = z.x, y = z.y, r = Math.max(4, z.r || 40), col = ZCOL[kind] || (z.side === 'e' ? '#ff6b6b' : '#6bb0ff');
    const t = z.t || 0, dur = z.dur || 1, life = Math.max(0, Math.min(1, t / dur));
    let a = Math.min(1, t / 0.15 + 0.15) * (life > 0.8 ? Math.max(0, (1 - life) / 0.2) : 1);
    if (z.pending) a = 0.5 + 0.3 * Math.sin(t * 20);
    const now = t;
    ctx.save();
    ctx.globalAlpha = a;
    // body
    const g = ctx.createRadialGradient(x, y, r * 0.1, x, y, r);
    const c0 = rgb(col) || [255, 255, 255];
    g.addColorStop(0, `rgba(${c0[0]},${c0[1]},${c0[2]},0.12)`); g.addColorStop(0.75, `rgba(${c0[0]},${c0[1]},${c0[2]},0.26)`); g.addColorStop(1, `rgba(${c0[0]},${c0[1]},${c0[2]},0.45)`);
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.ellipse(x, y, r, r * 0.92, 0, 0, Math.PI * 2); ctx.fill();
    ctx.lineWidth = 2.5; ctx.strokeStyle = col; ctx.setLineDash([8, 6]); ctx.lineDashOffset = -now * 30; ctx.stroke(); ctx.setLineDash([]);
    ctx.lineWidth = 1; ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.beginPath(); ctx.ellipse(x, y, r + 1.8, r * 0.92 + 1.8, 0, 0, Math.PI * 2); ctx.stroke();
    const R = rng(hashStr(kind + (z.id || '')));
    const deco = (n, fn) => { for (let i = 0; i < n; i++) { const an = R() * Math.PI * 2, d = Math.sqrt(R()) * r * 0.8; fn(x + Math.cos(an) * d, y + Math.sin(an) * d * 0.9, i, R()); } };
    switch (kind) {
      case 'aoe': case 'explode': {
        const k = Math.min(1, t / 0.35);
        ctx.globalAlpha = a * (1 - k) * 0.9; ctx.fillStyle = '#fff3a0'; ctx.beginPath(); ctx.arc(x, y, r * (0.3 + 0.7 * k), 0, 7); ctx.fill();
        ctx.globalAlpha = a; ctx.lineWidth = 4 * (1 - k) + 1; ctx.strokeStyle = '#ffd34d'; ctx.beginPath(); ctx.arc(x, y, r * k, 0, 7); ctx.stroke();
        deco(7, (px, py, i, q) => { const h = 6 + 4 * Math.sin(now * 12 + i); ctx.fillStyle = i % 2 ? '#ff6a2b' : '#ffb02e'; ctx.beginPath(); ctx.moveTo(px - 4, py); ctx.quadraticCurveTo(px - 3, py - h, px, py - h * 1.5); ctx.quadraticCurveTo(px + 3, py - h, px + 4, py); ctx.closePath(); ctx.fill(); });
        break;
      }
      case 'freeze':
        deco(6, (px, py, i) => { ctx.save(); ctx.translate(px, py); ctx.rotate(now + i); ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2; ctx.lineCap = 'round'; for (let k = 0; k < 3; k++) { ctx.rotate(Math.PI / 3); ctx.beginPath(); ctx.moveTo(-5, 0); ctx.lineTo(5, 0); ctx.stroke(); } ctx.restore(); });
        ctx.globalAlpha = a * 0.4; ctx.fillStyle = '#e6fbff'; ctx.beginPath(); ctx.ellipse(x, y, r * 0.6, r * 0.5, 0, 0, 7); ctx.fill();
        break;
      case 'heal':
        deco(6, (px, py, i) => { const ph = (now * 0.8 + i / 6) % 1; ctx.globalAlpha = a * (1 - ph); ctx.fillStyle = '#5dff8a'; ctx.strokeStyle = OL; ctx.lineWidth = 1.2; const yy = py - ph * 16; ctx.beginPath(); ctx.rect(px - 1.8, yy - 5, 3.6, 10); ctx.rect(px - 5, yy - 1.8, 10, 3.6); ctx.fill(); });
        break;
      case 'rage':
        deco(6, (px, py, i) => { const ph = (now * 1.2 + i / 6) % 1; ctx.globalAlpha = a * (1 - ph); const yy = py - ph * 14; ctx.fillStyle = '#ff3b5c'; ctx.beginPath(); ctx.moveTo(px, yy - 7); ctx.lineTo(px + 5, yy); ctx.lineTo(px + 2, yy); ctx.lineTo(px + 2, yy + 5); ctx.lineTo(px - 2, yy + 5); ctx.lineTo(px - 2, yy); ctx.lineTo(px - 5, yy); ctx.closePath(); ctx.fill(); });
        break;
      case 'poison':
        deco(8, (px, py, i) => { const ph = (now * 0.7 + i / 8) % 1; ctx.globalAlpha = a * 0.8 * (1 - ph); ctx.fillStyle = i % 2 ? '#9cff3d' : '#6ad02a'; ctx.beginPath(); ctx.arc(px, py - ph * 10, 3 + ph * 5, 0, 7); ctx.fill(); });
        break;
      case 'slow':
        ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2; ctx.globalAlpha = a * 0.7;
        for (let k = 0; k < 3; k++) { ctx.beginPath(); for (let q = 0; q < 30; q++) { const an = q / 30 * Math.PI * 2.4 + now * 2 + k * 2.1, rad = q / 30 * r * 0.75; ctx.lineTo(x + Math.cos(an) * rad, y + Math.sin(an) * rad * 0.9); } ctx.stroke(); }
        break;
      case 'summon': case 'pull':
        ctx.save(); ctx.translate(x, y); ctx.rotate(now * 1.5); ctx.strokeStyle = col; ctx.lineWidth = 2;
        ctx.beginPath(); for (let i = 0; i <= 5; i++) { const an = -Math.PI / 2 + i * Math.PI * 4 / 5; ctx.lineTo(Math.cos(an) * r * 0.7, Math.sin(an) * r * 0.7); } ctx.stroke();
        ctx.beginPath(); ctx.arc(0, 0, r * 0.72, 0, 7); ctx.stroke(); ctx.restore();
        break;
      case 'knockback': case 'stomp': case 'fear': case 'taunt':
        for (let k = 0; k < 3; k++) { const ph = (now * 1.5 + k / 3) % 1; ctx.globalAlpha = a * (1 - ph); ctx.strokeStyle = col; ctx.lineWidth = 3; ctx.beginPath(); ctx.ellipse(x, y, r * ph, r * ph * 0.92, 0, 0, 7); ctx.stroke(); }
        break;
      default:
        deco(5, (px, py, i) => { ctx.globalAlpha = a * (0.5 + 0.5 * Math.sin(now * 6 + i)); starPath(ctx, px, py, 4, 1.8); ctx.fillStyle = col; ctx.fill(); });
    }
    ctx.restore();
  }

  // ------------------------------------------------------------------ projectiles
  function drawProjectile(ctx, p) {
    if (!p) return;
    const ang = Math.atan2((p.ty == null ? p.y : p.ty) - p.y, (p.tx == null ? p.x : p.tx) - p.x), t = p.t || 0;
    ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(ang);
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    switch (p.kind) {
      case 'arrow':
        ctx.strokeStyle = OL; ctx.lineWidth = 3.4; ctx.beginPath(); ctx.moveTo(-10, 0); ctx.lineTo(6, 0); ctx.stroke();
        ctx.strokeStyle = '#c08a4a'; ctx.lineWidth = 1.6; ctx.stroke();
        ctx.fillStyle = '#e6ecf3'; ctx.strokeStyle = OL; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.moveTo(10, 0); ctx.lineTo(4, -3.4); ctx.lineTo(4, 3.4); ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#ff5c5c'; ctx.beginPath(); ctx.moveTo(-6, 0); ctx.lineTo(-11, -3.4); ctx.lineTo(-9, 0); ctx.lineTo(-11, 3.4); ctx.closePath(); ctx.fill(); ctx.stroke();
        break;
      case 'bolt':
        ctx.globalAlpha = 0.4; ctx.strokeStyle = '#7fe8ff'; ctx.lineWidth = 7; ctx.beginPath(); ctx.moveTo(-12, 0); ctx.lineTo(-5, -3); ctx.lineTo(0, 2); ctx.lineTo(8, -1); ctx.stroke();
        ctx.globalAlpha = 1; ctx.strokeStyle = '#ffe14d'; ctx.lineWidth = 3; ctx.stroke(); ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.2; ctx.stroke();
        break;
      case 'rock':
        ctx.rotate(t * 10 - ang);
        ctx.fillStyle = '#8a7a6a'; ctx.strokeStyle = OL; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(-5, -3); ctx.lineTo(-1, -6); ctx.lineTo(5, -4); ctx.lineTo(6, 2); ctx.lineTo(1, 6); ctx.lineTo(-5, 4); ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#b0a090'; ctx.beginPath(); ctx.arc(-1, -2, 1.8, 0, 7); ctx.fill();
        break;
      case 'bullet':
        ctx.globalAlpha = 0.45; ctx.strokeStyle = '#ffe14d'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(-14, 0); ctx.lineTo(0, 0); ctx.stroke();
        ctx.globalAlpha = 1; ctx.fillStyle = '#ffd34d'; ctx.strokeStyle = OL; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.ellipse(0, 0, 4.4, 2.6, 0, 0, 7); ctx.fill(); ctx.stroke();
        break;
      case 'magic':
      default: {
        for (let i = 1; i <= 4; i++) { ctx.globalAlpha = 0.5 - i * 0.1; ctx.fillStyle = '#c27bff'; ctx.beginPath(); ctx.arc(-i * 4, Math.sin(t * 20 + i) * 1.5, 4 - i * 0.6, 0, 7); ctx.fill(); }
        ctx.globalAlpha = 1;
        const g = ctx.createRadialGradient(-1, -1, 0.5, 0, 0, 5.5); g.addColorStop(0, '#ffffff'); g.addColorStop(0.4, '#e2b6ff'); g.addColorStop(1, '#8a3fe0');
        ctx.fillStyle = g; ctx.strokeStyle = OL; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(0, 0, 5, 0, 7); ctx.fill(); ctx.stroke();
      }
    }
    ctx.restore();
  }

  const art = {
    ENUMS, ARENAS, ARENA_IDS, getLook, normLook,
    charShapes, drawChar, drawCharFast, backLook, prewarm, prewarmAsync, setPixelScale, cacheStats, clearCache, ANIM, charSVG, cardFace, spellIcon,
    drawArena, drawBase, drawZone, drawProjectile
  };
  HK.art = art;
  if (typeof module !== 'undefined') module.exports = art;
})(typeof window !== 'undefined' ? window : globalThis);
