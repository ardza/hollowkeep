/* Mashup Mayhem: battle screen. HK.battleui.start(mainEl, opts, onFinish) -> stop()
   Renders HK.battle state on a canvas (logical 360x600), hand tray in DOM, all drawing via HK.art. No sound. */
(function (root) {
  'use strict';
  const HK = (root.HK = root.HK || {});

  const AW = 360, AH = 600;
  let ZONE = { x0: 20, x1: 340, y0: 330, y1: 520 };
  const STEP = 1 / 40;
  const TOUCH_LIFT = 30; // css px: drop point sits above the finger while dragging on touch
  const WORD = {
    taunt: 'TAUNT!', charge: 'CHARGE!', heal: 'HEAL', shield: 'SHIELD', stomp: 'STOMP!', summon: 'SUMMON', rage: 'RAGE!',
    aura: 'AURA', slow: 'SLOW', volley: 'VOLLEY!', snipe: 'SNIPE!', blink: 'BLINK', blinkout: 'BLINK', stun: 'STUN!', freeze: 'FREEZE!',
    energy: '+ENERGY', drain: 'DRAIN', explode: 'BOOM!', lifesteal: 'LIFESTEAL', revive: 'REVIVE!', clone: 'CLONE',
    fear: 'FEAR!', pull: 'PULL!'
  };
  const KCOL = {
    heal: '#6be38a', shield: '#9fd8ff', aura: '#6be38a', energy: '#d77bff', drain: '#d77bff', freeze: '#8fe0ff',
    slow: '#8fb8ff', revive: '#ffe680', lifesteal: '#ff6b8a', rage: '#ff7a3a', explode: '#ff9a3a', fear: '#c99bff'
  };
  const SPELLCOL = { aoe: '#ff8a3a', slow: '#8fb8ff', heal: '#6be38a', rage: '#ff7a3a', freeze: '#8fe0ff', poison: '#9be35b', summon: '#ffe680', knockback: '#ffffff' };

  const CSS = `
.bui{position:fixed;top:0;bottom:0;left:0;right:0;margin:0 auto;max-width:480px;display:flex;flex-direction:column;background:#151826;color:#f2ead8;
 font:15px/1.2 system-ui,-apple-system,Segoe UI,Roboto,sans-serif;z-index:40;overflow:hidden;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none;
 padding:env(safe-area-inset-top) 0 env(safe-area-inset-bottom);touch-action:none}
.bui *{box-sizing:border-box}
.bui-top{display:flex;align-items:center;gap:6px;padding:6px 8px 5px;background:linear-gradient(#0c0e18,#1b1f33);border-bottom:2px solid #0008;flex:none}
.bui-side{flex:1;min-width:0}
.bui-side .nm{font:900 12px/1.1 system-ui;letter-spacing:.3px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;text-shadow:0 1px 0 #000}
.bui-side.me{text-align:right}
.bui-hp{position:relative;height:13px;margin-top:3px;border-radius:7px;background:#0009;border:2px solid #000;overflow:hidden}
.bui-hp b{position:absolute;left:0;top:0;bottom:0;border-radius:4px;transition:width .25s}
.bui-side.foe .bui-hp b{background:linear-gradient(#ff7b6b,#d43a2e)}
.bui-side.me .bui-hp b{background:linear-gradient(#7ec0ff,#2f6fd6);left:auto;right:0}
.bui-hp span{position:absolute;inset:0;font:900 9.5px/9px system-ui;text-align:center;color:#fff;text-shadow:0 1px 0 #000,0 0 2px #000}
.bui-hp.flash{box-shadow:0 0 0 2px #fff8,0 0 8px #ff4a3a}
.bui-timer{flex:none;min-width:74px;text-align:center;background:#0b0d16;border:2px solid #000;border-radius:10px;padding:2px 6px 3px;box-shadow:0 2px 0 #0008}
.bui-timer .tm{font:900 19px/1 system-ui;font-variant-numeric:tabular-nums;letter-spacing:.5px}
.bui-timer .ph{font:900 8.5px/1 system-ui;letter-spacing:.6px;color:#8b90a8;margin-top:2px;white-space:nowrap}
.bui-timer.double{border-color:#b04cff;background:#26113d}.bui-timer.double .ph{color:#e0a8ff}
.bui-timer.sudden{border-color:#ff4a3a;background:#3d1111}.bui-timer.sudden .ph{color:#ffb0a0}
.bui-timer.low .tm{color:#ff8a7a}
.bui-arena{position:relative;flex:1;min-height:0;display:flex;align-items:center;justify-content:center;overflow:hidden;background:#0c0e18}
.bui-arena canvas{display:block;touch-action:none;border-radius:0;background:#222}
.bui-btns{position:absolute;right:6px;top:6px;display:flex;flex-direction:column;gap:8px;z-index:3}
.bui-btn{width:46px;height:46px;border-radius:14px;border:2px solid #000;background:#232842e6;color:#f2ead8;font:900 15px system-ui;display:flex;align-items:center;justify-content:center;
 box-shadow:0 3px 0 #000a;cursor:pointer;padding:0;touch-action:manipulation}
.bui-btn:active{transform:translateY(2px);box-shadow:0 1px 0 #000a}
.bui-btn.on{background:#ffd34d;color:#2a1c00}
.bui-btn svg{width:20px;height:20px}
.bui-banner{position:absolute;left:0;right:0;top:40%;text-align:center;pointer-events:none;z-index:4}
.bui-banner div{display:inline-block;font:900 30px/1 system-ui;letter-spacing:1.5px;padding:10px 22px;border-radius:14px;border:3px solid #000;color:#fff;
 text-shadow:0 3px 0 #000;box-shadow:0 5px 0 #000a;transform:rotate(-3deg)}
.bui-banner.double div{background:linear-gradient(#c56bff,#7a2ad0)}
.bui-banner.sudden div{background:linear-gradient(#ff6a4a,#b81e1e)}
.bui-banner.go div{background:linear-gradient(#ffe06a,#f39a2b);color:#2a1c00;text-shadow:0 2px 0 #fff8}
.bui-banner small{display:block;font:800 12px system-ui;letter-spacing:.5px;margin-top:5px;text-shadow:0 1px 0 #000}
.bui-tray{flex:none;padding:6px 8px 8px;background:linear-gradient(#1f2440,#141729);border-top:3px solid #000;box-shadow:0 -3px 0 #2c3360 inset}
.bui-hand{display:grid;grid-template-columns:.66fr 1fr 1fr 1fr 1fr;gap:6px;align-items:end}
.bui-next{align-self:end;text-align:center}
.bui-next .lb{font:900 10px system-ui;letter-spacing:1px;color:#8b90a8;margin-bottom:3px}
.bui-next .cf{aspect-ratio:72/100;opacity:.92;filter:saturate(.8)}
.bui-slot{position:relative;aspect-ratio:72/100;touch-action:none;cursor:grab;transition:transform .12s ease-out,filter .15s}
.bui-slot .cf,.bui-next .cf{width:100%}
.bui-slot svg,.bui-next svg{display:block;width:100%;height:100%;pointer-events:none}
.bui-slot .wait{position:absolute;left:3px;right:3px;top:3px;border-radius:8px 8px 0 0;background:linear-gradient(#0b0d1a80,#0b0d1a40);border-bottom:2px solid #d77bffaa;pointer-events:none}
.bui-slot.poor .cf{filter:saturate(.6)}
.bui-slot.sel{transform:translateY(-12px) scale(1.04)}
.bui-slot.sel::after{content:'';position:absolute;inset:-3px;border-radius:12px;border:3px solid #fff;box-shadow:0 0 14px #7ec0ff,0 0 4px #fff;pointer-events:none}
.bui-slot.lift{opacity:.35;transform:translateY(-6px)}
.bui-slot.nope{animation:bui-nope .32s}
.bui-slot.deal{animation:bui-deal .28s ease-out}
@keyframes bui-nope{20%{transform:translateX(-5px)}45%{transform:translateX(5px)}70%{transform:translateX(-3px)}}
@keyframes bui-deal{from{transform:translate(-40%,10px) scale(.6);opacity:.2}}
.bui-en{position:relative;display:flex;align-items:center;gap:6px;margin-top:7px;height:26px}
.bui-en .gem{flex:none;width:32px;height:32px;margin:-4px 0;border-radius:50% 50% 50% 9px;background:radial-gradient(circle at 35% 30%,#e9a3ff,#b04cff 55%,#6a1fb0);
 border:2px solid #1a1030;box-shadow:0 3px 0 #0009;display:flex;align-items:center;justify-content:center;font:900 18px system-ui;color:#fff;text-shadow:0 2px 0 #3a0a6a;transform:rotate(-45deg)}
.bui-en .gem span{transform:rotate(45deg)}
.bui-en .bar{position:relative;flex:1;height:20px;border-radius:10px;background:#0a0b14;border:2px solid #000;overflow:hidden}
.bui-en .fill{position:absolute;left:0;top:0;bottom:0;background:linear-gradient(#f0b6ff,#c35cff 45%,#8a2be2);box-shadow:0 0 10px #c35cff}
.bui-en .pips{position:absolute;inset:0;display:grid;grid-template-columns:repeat(10,1fr)}
.bui-en .pips i{border-right:2px solid #000c}.bui-en .pips i:last-child{border:0}
.bui-en .x2{position:absolute;right:6px;top:1px;font:900 11px/16px system-ui;color:#fff;text-shadow:0 1px 0 #000;display:none}
.bui-en.double .x2{display:block}
.bui-en.full .bar{box-shadow:0 0 8px #d77bff}
.bui-ghost{position:fixed;left:0;top:0;width:76px;height:76px;pointer-events:none;z-index:60;transition:opacity .1s;filter:drop-shadow(0 6px 4px #0009)}
.bui-ghost svg{width:100%;height:100%;display:block}
.bui-ghost.hide{opacity:0}
.bui-ov{position:absolute;inset:0;z-index:20;background:#05060cd0;display:flex;align-items:center;justify-content:center;padding:18px}
.bui-panel{width:100%;max-width:330px;background:#232842;border:3px solid #000;border-radius:20px;box-shadow:0 6px 0 #000a;padding:18px 16px 16px;text-align:center}
.bui-panel h2{margin:0;font:900 34px/1.05 system-ui;letter-spacing:1px;text-shadow:0 3px 0 #000}
.bui-panel.win h2{color:#ffd34d}.bui-panel.lose h2{color:#9fb0d8}
.bui-panel .how{color:#b8bdd6;font-size:14px;margin:6px 0 4px}
.bui-stars{display:flex;justify-content:center;gap:4px;margin:6px 0 8px}
.bui-stars svg{width:62px;height:62px}.bui-stars svg:nth-child(2){width:76px;height:76px;margin-top:-10px}
.bui-stats{display:grid;grid-template-columns:1fr 1fr;gap:6px;margin:8px 0 14px}
.bui-stats div{background:#0006;border-radius:10px;padding:6px 4px;font-size:11px;color:#9aa0b8;text-transform:uppercase;letter-spacing:.5px}
.bui-stats b{display:block;font:900 18px system-ui;color:#f2ead8;letter-spacing:0;text-transform:none;margin-top:2px}
.bui-big{display:block;width:100%;min-height:54px;border:3px solid #000;border-radius:14px;font:900 20px system-ui;letter-spacing:.5px;color:#2a1c00;
 background:linear-gradient(#ffe06a,#f39a2b);box-shadow:0 4px 0 #000a;cursor:pointer;touch-action:manipulation}
.bui-big:active{transform:translateY(3px);box-shadow:0 1px 0 #000a}
.bui-big.alt{background:linear-gradient(#5a6290,#353b62);color:#f2ead8;margin-top:10px;font-size:16px;min-height:48px}
.bui-big.warn{background:linear-gradient(#ff6a4a,#b81e1e);color:#fff}
@media (prefers-reduced-motion:no-preference){
 .bui-banner div{animation:bui-ban 2.1s ease-out both}
 @keyframes bui-ban{0%{transform:translateX(-120%) rotate(-3deg)}14%{transform:translateX(4%) rotate(-3deg)}20%,82%{transform:translateX(0) rotate(-3deg)}100%{transform:translateX(130%) rotate(-3deg)}}
 .bui-panel{animation:bui-pop .35s cubic-bezier(.2,1.6,.4,1) both}
 @keyframes bui-pop{from{transform:scale(.6);opacity:0}}
 .bui-stars svg{animation:bui-pop .4s cubic-bezier(.2,1.6,.4,1) both}
 .bui-stars svg:nth-child(2){animation-delay:.25s}.bui-stars svg:nth-child(3){animation-delay:.5s}
 .bui-timer.low .tm{animation:bui-pulse 1s infinite}
 @keyframes bui-pulse{50%{transform:scale(1.12)}}
}
@media (prefers-reduced-motion:reduce){.bui *{animation:none!important;transition:none!important}}
`;

  function injectCSS() {
    if (typeof document === 'undefined' || document.getElementById('battleui-css')) return;
    const s = document.createElement('style');
    s.id = 'battleui-css';
    s.textContent = CSS;
    document.head.appendChild(s);
  }

  function h(tag, cls, html) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (html != null) e.innerHTML = html;
    return e;
  }
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const fmtTime = (s) => { s = Math.max(0, Math.ceil(s)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  const ICON_PAUSE = '<svg viewBox="0 0 20 20"><rect x="4" y="3" width="4.5" height="14" rx="1.5" fill="currentColor"/><rect x="11.5" y="3" width="4.5" height="14" rx="1.5" fill="currentColor"/></svg>';
  function starSVG(on) {
    return '<svg viewBox="0 0 64 64"><path d="M32 4l8.6 17.5 19.3 2.8-14 13.6 3.3 19.2L32 48l-17.2 9.1 3.3-19.2-14-13.6 19.3-2.8z" fill="' +
      (on ? '#ffd34d' : '#3a4060') + '" stroke="#000" stroke-width="3.5" stroke-linejoin="round"/>' +
      (on ? '<path d="M24 22l8-14 3 9z" fill="#fff8"/>' : '') + '</svg>';
  }

  // stars: 3 = foe base destroyed, 2 = won on time (or sudden death) with > 50% own hp, 1 = any other win, 0 = loss
  function starsFor(res, B) {
    if (!res || !res.won) return 0;
    if (res.how === 'base') return 3;
    const max = (B && B.me && B.me.base && B.me.base.max) || 1;
    const hp = res.myHp != null ? res.myHp : (B && B.me ? B.me.base.hp : 0);
    return hp / max > 0.5 ? 2 : 1;
  }

  function start(mainEl, opts, onFinish) {
    injectCSS();
    if (HK.battle && HK.battle.ZONE && HK.battle.ZONE.p) ZONE = HK.battle.ZONE.p;
    const art = HK.art, cards = HK.cards;
    const B = HK.battle.create(opts);
    B.recordEvents = true;
    if (B.events && B.events.length) B.events.length = 0;
    const mq = root.matchMedia ? root.matchMedia('(prefers-reduced-motion: reduce)') : null;
    const calm = () => !!(mq && mq.matches);
    const arenaId = opts.arena || 'cul_de_sac';
    const foeName = (B.foe && B.foe.name) || (opts.foe && opts.foe.name) || 'Rival';

    // ---------- DOM ----------
    const rootEl = h('div', 'bui');
    rootEl.innerHTML =
      '<div class="bui-top">' +
      '<div class="bui-side foe"><div class="nm"></div><div class="bui-hp"><b></b><span></span></div></div>' +
      '<div class="bui-timer"><div class="tm">3:00</div><div class="ph">TIME LEFT</div></div>' +
      '<div class="bui-side me"><div class="nm">You</div><div class="bui-hp"><b></b><span></span></div></div>' +
      '</div>' +
      '<div class="bui-arena"><canvas></canvas>' +
      '<div class="bui-btns"><button class="bui-btn pause" aria-label="Pause">' + ICON_PAUSE + '</button>' +
      '<button class="bui-btn spd" aria-label="Double speed">x2</button></div></div>' +
      '<div class="bui-tray"><div class="bui-hand"><div class="bui-next"><div class="lb">NEXT</div><div class="cf"></div></div></div>' +
      '<div class="bui-en"><div class="gem"><span>5</span></div><div class="bar"><div class="fill"></div><div class="pips">' +
      '<i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i></div><div class="x2">x2</div></div></div></div>';
    mainEl.appendChild(rootEl);
    const $ = (s) => rootEl.querySelector(s);
    $('.bui-side.foe .nm').textContent = foeName;
    const foeHpB = $('.bui-side.foe .bui-hp b'), foeHpT = $('.bui-side.foe .bui-hp span'), foeHpBox = $('.bui-side.foe .bui-hp');
    const myHpB = $('.bui-side.me .bui-hp b'), myHpT = $('.bui-side.me .bui-hp span'), myHpBox = $('.bui-side.me .bui-hp');
    const timerEl = $('.bui-timer'), timerTm = $('.bui-timer .tm'), timerPh = $('.bui-timer .ph');
    const arenaEl = $('.bui-arena'), canvas = $('canvas'), ctx = canvas.getContext('2d');
    const btnPause = $('.bui-btn.pause'), btnSpd = $('.bui-btn.spd');
    const handEl = $('.bui-hand'), nextCf = $('.bui-next .cf');
    const enEl = $('.bui-en'), enNum = $('.bui-en .gem span'), enFill = $('.bui-en .fill');
    const ghost = h('div', 'bui-ghost hide');
    document.body.appendChild(ghost);

    const slots = [];
    for (let i = 0; i < 4; i++) {
      const el = h('div', 'bui-slot', '<div class="cf"></div><div class="wait"></div>');
      el.dataset.i = i;
      handEl.appendChild(el);
      slots.push({ el, cf: el.firstChild, wait: el.lastChild, key: '', id: null, waitH: -1 });
    }

    // ---------- SVG cache ----------
    const svgCache = new Map();
    function cached(key, make) {
      let v = svgCache.get(key);
      if (v == null) { try { v = make(); } catch (e) { v = ''; } svgCache.set(key, v); }
      return v;
    }
    const defOf = (id) => (cards && cards.byId && cards.byId(id)) || {};
    const isSpell = (d) => !!(d && (d.type === 'spell' || (d.kind && !d.look)));
    function ghostSVG(id) {
      const d = defOf(id);
      return cached('g|' + id, () => (isSpell(d) && art.spellIcon) ? art.spellIcon(d.icon || id, 76) : art.charSVG(id, 76));
    }

    // ---------- layout ----------
    let scale = 1, dpr = 1, cssW = AW, cssH = AH;
    function layout() {
      const r = arenaEl.getBoundingClientRect();
      if (!r.width || !r.height) return;
      scale = Math.min(r.width / AW, r.height / AH);
      cssW = Math.floor(AW * scale); cssH = Math.floor(AH * scale);
      dpr = Math.min(2, root.devicePixelRatio || 1);
      canvas.style.width = cssW + 'px'; canvas.style.height = cssH + 'px';
      canvas.width = Math.round(cssW * dpr); canvas.height = Math.round(cssH * dpr);
    }
    let ro = null;
    if (root.ResizeObserver) { ro = new ResizeObserver(layout); ro.observe(arenaEl); }
    root.addEventListener('resize', layout);
    layout();

    // ---------- state ----------
    let speed = 1, paused = false, raf = 0, last = 0, acc = 0, dead = false, finished = false;
    let overAt = 0, overShown = false, surrendered = false;
    let sel = -1;           // selected hand index (tap mode)
    let drag = null;        // { i, id, pid, sx, sy, moved, touch, pt:{x,y,ok,inside} }
    let hover = null;       // { x, y } logical, for tap-mode preview (mouse hover / finger down on arena)
    let fx = [];            // effects in logical coords
    let shake = 0;
    let vt = 0;             // visual time (for pulses)
    const flashT = { p: 0, e: 0 };

    // ---------- input ----------
    function arenaPoint(cx, cy, lift) {
      const r = canvas.getBoundingClientRect();
      const inside = cx >= r.left - 4 && cx <= r.right + 4 && cy >= r.top - 4 && cy <= r.bottom + 4;
      const x = (cx - r.left) / scale, y = (cy - r.top - (lift || 0)) / scale;
      return { x, y, inside };
    }
    function placeFor(id, p) {
      const d = defOf(id);
      if (isSpell(d)) return { x: clamp(p.x, 0, AW), y: clamp(p.y, 0, AH), ok: true };
      return { x: clamp(p.x, ZONE.x0, ZONE.x1), y: clamp(p.y, ZONE.y0, ZONE.y1), ok: true };
    }
    function canAct() { return !paused && !B.over && !dead; }

    function onSlotDown(e) {
      const el = e.currentTarget; const i = +el.dataset.i;
      if (!canAct() || !B.me.hand[i]) return;
      e.preventDefault();
      try { el.setPointerCapture(e.pointerId); } catch (_) { /* ignore */ }
      drag = { i, id: B.me.hand[i].id, pid: e.pointerId, sx: e.clientX, sy: e.clientY, moved: false, touch: e.pointerType !== 'mouse', pt: null, el };
    }
    function onSlotMove(e) {
      if (!drag || e.pointerId !== drag.pid) return;
      const dx = e.clientX - drag.sx, dy = e.clientY - drag.sy;
      if (!drag.moved && dx * dx + dy * dy > 100) {
        drag.moved = true; sel = drag.i; hover = null;
        ghost.innerHTML = ghostSVG(drag.id);
        drag.el.classList.add('lift');
      }
      if (!drag.moved) return;
      const p = arenaPoint(e.clientX, e.clientY, drag.touch ? TOUCH_LIFT : 0);
      drag.pt = p.inside ? Object.assign(placeFor(drag.id, p), { inside: true }) : null;
      ghost.style.transform = 'translate(' + (e.clientX - 38) + 'px,' + (e.clientY - 92) + 'px)';
      ghost.classList.toggle('hide', !!drag.pt);
    }
    function endDrag(e, cancel) {
      if (!drag || (e && e.pointerId !== drag.pid)) return;
      const d = drag; drag = null;
      d.el.classList.remove('lift');
      ghost.classList.add('hide');
      if (cancel || !canAct()) { if (d.moved) sel = -1; return; }
      if (!d.moved) { sel = sel === d.i ? -1 : d.i; return; }
      if (d.pt && B.me.hand[d.i] && B.me.hand[d.i].id === d.id) tryPlay(d.i, d.pt.x, d.pt.y);
      sel = -1;
    }
    slots.forEach((s) => {
      s.el.addEventListener('pointerdown', onSlotDown);
      s.el.addEventListener('pointermove', onSlotMove);
      s.el.addEventListener('pointerup', (e) => endDrag(e, false));
      s.el.addEventListener('pointercancel', (e) => endDrag(e, true));
      s.el.addEventListener('contextmenu', (e) => e.preventDefault());
    });

    let cvDown = null;
    canvas.addEventListener('pointerdown', (e) => {
      if (!canAct() || sel < 0) return;
      e.preventDefault();
      try { canvas.setPointerCapture(e.pointerId); } catch (_) { /* ignore */ }
      cvDown = e.pointerId;
      const p = arenaPoint(e.clientX, e.clientY, 0);
      hover = p;
    });
    canvas.addEventListener('pointermove', (e) => {
      if (sel < 0 || drag) { hover = null; return; }
      if (e.pointerType !== 'mouse' && cvDown !== e.pointerId) return;
      hover = arenaPoint(e.clientX, e.clientY, 0);
    });
    canvas.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') hover = null; });
    canvas.addEventListener('pointerup', (e) => {
      if (cvDown !== e.pointerId) return;
      cvDown = null;
      const p = arenaPoint(e.clientX, e.clientY, 0);
      if (e.pointerType !== 'mouse') hover = null;
      if (!canAct() || sel < 0 || !B.me.hand[sel] || !p.inside) return;
      const q = placeFor(B.me.hand[sel].id, p);
      if (tryPlay(sel, q.x, q.y)) sel = -1;
    });
    canvas.addEventListener('pointercancel', () => { cvDown = null; hover = null; });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());

    function nope(i, x, y, txt) {
      const el = slots[i] && slots[i].el;
      if (el && !calm()) { el.classList.remove('nope'); void el.offsetWidth; el.classList.add('nope'); }
      fx.push({ k: 'msg', x, y, txt, t: 0, dur: 1.1 });
    }
    function tryPlay(i, x, y) {
      const hc = B.me.hand[i]; if (!hc) return false;
      const cost = hc.cost != null ? hc.cost : defOf(hc.id).cost;
      if (B.me.energy < cost) { nope(i, x, y, 'Need ' + cost + ' energy'); return false; }
      let res;
      try { res = HK.battle.play(B, i, x, y); } catch (err) { res = { ok: false, reason: 'error' }; }
      if (!res || !res.ok) {
        const why = res && res.reason;
        nope(i, x, y, why === 'energy' ? 'Need ' + cost + ' energy' : why === 'zone' ? 'Deploy on your side' : 'Can\'t play that');
        return false;
      }
      const s = slots[i];
      if (s && !calm()) { s.el.classList.remove('deal'); void s.el.offsetWidth; s.el.classList.add('deal'); }
      return true;
    }

    btnPause.addEventListener('click', () => { if (!B.over) setPaused(true); });
    btnSpd.addEventListener('click', () => {
      speed = speed === 1 ? 2 : 1;
      btnSpd.classList.toggle('on', speed === 2);
      btnSpd.setAttribute('aria-pressed', speed === 2 ? 'true' : 'false');
    });
    function onVis() { if (document.hidden && !B.over && !dead) setPaused(true); }
    document.addEventListener('visibilitychange', onVis);
    function onKey(e) {
      if (e.key === 'Escape' || e.key === 'p') { if (!B.over) setPaused(!paused); }
    }
    root.addEventListener('keydown', onKey);

    // ---------- overlays ----------
    let pauseOv = null;
    function setPaused(v) {
      if (v === paused) return;
      paused = v;
      if (drag) endDrag(null, true);
      if (paused) {
        pauseOv = h('div', 'bui-ov');
        pauseOv.innerHTML = '<div class="bui-panel"><h2>Paused</h2><div class="how">Take a breather. Nobody moves.</div><div style="height:12px"></div>' +
          '<button class="bui-big res">Resume</button><button class="bui-big alt sur">Surrender</button></div>';
        arenaEl.appendChild(pauseOv);
        pauseOv.querySelector('.res').addEventListener('click', () => setPaused(false));
        const sur = pauseOv.querySelector('.sur');
        sur.addEventListener('click', () => {
          if (!sur.classList.contains('warn')) { sur.classList.add('warn'); sur.textContent = 'Tap again to give up'; return; }
          surrender();
        });
      } else if (pauseOv) { pauseOv.remove(); pauseOv = null; last = 0; }
    }
    function surrender() {
      surrendered = true;
      B.over = true; B.phase = 'over';
      B.result = { won: false, how: 'loss', time: B.t, myHp: B.me.base.hp, foeHp: B.foe.base.hp, kills: B.kills || 0, lost: B.lost || 0, surrender: true };
      if (pauseOv) { pauseOv.remove(); pauseOv = null; }
      paused = false;
      showResult();
    }
    function showResult() {
      if (overShown) return;
      overShown = true;
      sel = -1; hover = null;
      const res = B.result || { won: false, how: 'loss' };
      const stars = starsFor(res, B);
      res.stars = stars;
      const myF = Math.max(0, B.me.base.hp) / B.me.base.max, foeF = Math.max(0, B.foe.base.hp) / B.foe.base.max;
      const how = res.won
        ? (res.how === 'base' ? 'Their base is rubble!' : res.how === 'sudden' ? 'Sudden death, sweet victory.' : 'Won on time.')
        : (res.surrender ? 'You waved the white flag.' : B.me.base.hp <= 0 ? 'Your base got flattened.' : 'Lost on time.');
      const ov = h('div', 'bui-ov');
      ov.innerHTML = '<div class="bui-panel ' + (res.won ? 'win' : 'lose') + '"><h2>' + (res.won ? 'VICTORY!' : 'DEFEAT') + '</h2>' +
        '<div class="bui-stars">' + starSVG(stars >= 1) + starSVG(stars >= 2) + starSVG(stars >= 3) + '</div>' +
        '<div class="how">' + esc(how) + '</div>' +
        '<div class="bui-stats">' +
        '<div>Your base<b>' + Math.round(myF * 100) + '%</b></div><div>' + esc(foeName) + '<b>' + Math.round(foeF * 100) + '%</b></div>' +
        '<div>Knocked out<b>' + (res.kills != null ? res.kills : 0) + '</b></div><div>Battle time<b>' + fmtTime(res.time != null ? res.time : B.t) + '</b></div>' +
        '</div><button class="bui-big cont">Continue</button></div>';
      arenaEl.appendChild(ov);
      const btn = ov.querySelector('.cont');
      btn.addEventListener('click', () => {
        if (finished) return;
        finished = true;
        if (typeof onFinish === 'function') onFinish(res, B);
      });
    }

    function banner(kind, txt, sub) {
      const el = h('div', 'bui-banner ' + kind, '<div>' + esc(txt) + (sub ? '<small>' + esc(sub) + '</small>' : '') + '</div>');
      arenaEl.appendChild(el);
      setTimeout(() => el.remove(), 2200);
    }

    // ---------- events -> effects ----------
    const uidMap = new Map();
    function pushFx(o) { if (fx.length < 160) fx.push(o); }
    function handleEvents() {
      if (!B.events || !B.events.length) return;
      const evs = B.events.splice(0);
      const still = calm();
      for (const ev of evs) {
        switch (ev.type) {
          case 'hit': {
            const u = uidMap.get(ev.uid);
            const mine = u ? u.side === 'p' : ev.y > AH / 2;
            if (!still) {
              // rapid hits on one unit stack into a single growing number instead of a pile of digits
              const prev = fx.find((f) => f.k === 'num' && f.uid === ev.uid && ev.uid != null && f.t < 0.3);
              if (prev) { prev.sum += ev.dmg; prev.txt = String(Math.round(prev.sum)); prev.t = Math.min(prev.t, 0.08); }
              else pushFx({ k: 'num', uid: ev.uid, sum: ev.dmg, x: ev.x + (Math.random() * 10 - 5), y: ev.y - 18, txt: String(Math.round(ev.dmg)), col: mine ? '#ff8a7a' : '#fff3b0', t: 0, dur: 0.75 });
              pushFx({ k: 'spark', x: ev.x, y: ev.y - 8, t: 0, dur: 0.22, a: Math.random() * 6.28 });
            }
            break;
          }
          case 'die':
            if (!still) pushFx({ k: 'puff', x: ev.x, y: ev.y - 6, t: 0, dur: 0.5, col: ev.side === 'p' ? '#9fc8ff' : '#ffb0a0' });
            break;
          case 'ability': {
            const kind = ev.kind || 'stun';
            const col = KCOL[kind] || '#ffd34d';
            const txt = WORD[kind] || kind.toUpperCase();
            // swarms often trigger together: one pop per little crowd is enough
            if (fx.some((f) => f.k === 'label' && f.txt === txt && f.t < 0.5 && Math.abs(f.x - ev.x) < 26 && Math.abs(f.y - ev.y) < 26)) break;
            pushFx({ k: 'label', uid: ev.uid, x: ev.x, y: ev.y, txt, col, t: 0, dur: 1.1 });
            pushFx({ k: 'ring', x: ev.x, y: ev.y, r: Math.max(18, Math.min(ev.r || 30, 120)), col, t: 0, dur: 0.55 });
            break;
          }
          case 'basehit': {
            const side = ev.side; // side whose base was hit
            flashT[side] = 0.35;
            const base = side === 'p' ? B.me.base : B.foe.base;
            if (!still) {
              shake = Math.min(1, shake + (side === 'p' ? 0.55 : 0.3));
              pushFx({ k: 'num', x: base.x + (Math.random() * 56 - 28), y: base.y - (side === 'p' ? 46 : -46), txt: String(Math.round(ev.dmg)), col: side === 'p' ? '#ff6b5a' : '#ffe680', t: 0, dur: 0.8, big: true });
            }
            break;
          }
          case 'spell': {
            const d = defOf(ev.id);
            const col = SPELLCOL[d.kind] || '#ffd34d';
            pushFx({ k: 'ring', x: ev.x, y: ev.y, r: ev.r || d.r || 50, col, t: 0, dur: 0.6, fill: true });
            break;
          }
          case 'played':
            if (ev.side === 'e') pushFx({ k: 'drop', x: ev.x, y: ev.y, col: '#ff5a4a', t: 0, dur: 0.6 });
            else pushFx({ k: 'drop', x: ev.x, y: ev.y, col: '#7ec0ff', t: 0, dur: 0.5 });
            break;
          case 'double': banner('double', 'DOUBLE ENERGY', 'Energy flows twice as fast!'); break;
          case 'sudden': banner('sudden', 'SUDDEN DEATH', 'Next base hit wins!'); break;
          default: break;
        }
      }
    }

    // ---------- drawing ----------
    function unitSize(u) {
      const d = defOf(u.id);
      const ls = (d.look && d.look.size) || 1;
      const base = u.token ? 27 : 36;
      const fromR = u.r ? u.r * 2.6 : 0;
      return clamp(Math.max(base * ls, fromR), 18, 64);
    }
    function drawHpBar(x, y, w, f, sh, side) {
      ctx.fillStyle = '#000c';
      ctx.fillRect(x - w / 2 - 1, y - 1, w + 2, 6);
      ctx.fillStyle = side === 'p' ? '#4aa0ff' : '#ff4a3a';
      ctx.fillRect(x - w / 2, y, w * clamp(f, 0, 1), 4);
      if (sh > 0) { ctx.fillStyle = '#e8f6ff'; ctx.fillRect(x - w / 2, y - 3, w * clamp(sh, 0, 1), 2); }
    }
    function pill(txt, x, y, col, sc) {
      ctx.save();
      ctx.translate(x, y); ctx.scale(sc, sc);
      ctx.font = '900 11px system-ui,sans-serif';
      const w = ctx.measureText(txt).width + 12;
      ctx.fillStyle = '#000d';
      roundRect(-w / 2, -9, w, 17, 8); ctx.fill();
      ctx.strokeStyle = col; ctx.lineWidth = 1.5; ctx.stroke();
      ctx.fillStyle = col; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(txt, 0, 0.5);
      ctx.restore();
    }
    function roundRect(x, y, w, hh, r) {
      ctx.beginPath();
      ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + hh, r); ctx.arcTo(x + w, y + hh, x, y + hh, r);
      ctx.arcTo(x, y + hh, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
    }
    function drawZoneGlow() {
      const pulse = calm() ? 0.5 : 0.5 + 0.5 * Math.sin(vt * 5);
      ctx.save();
      ctx.fillStyle = 'rgba(170,20,30,0.20)';
      ctx.fillRect(0, 0, AW, ZONE.y0 - 2);
      ctx.fillStyle = 'rgba(70,150,255,' + (0.14 + 0.1 * pulse).toFixed(3) + ')';
      roundRect(ZONE.x0, ZONE.y0, ZONE.x1 - ZONE.x0, ZONE.y1 - ZONE.y0, 12); ctx.fill();
      ctx.setLineDash([8, 6]); ctx.lineDashOffset = calm() ? 0 : -vt * 20;
      ctx.lineWidth = 2.5; ctx.strokeStyle = 'rgba(160,210,255,' + (0.6 + 0.35 * pulse).toFixed(3) + ')';
      ctx.stroke();
      ctx.restore();
    }
    function drawPreview(id, x, y) {
      const d = defOf(id);
      ctx.save();
      if (isSpell(d)) {
        const r = d.r || 50;
        const col = SPELLCOL[d.kind] || '#ffd34d';
        ctx.globalAlpha = 0.28; ctx.fillStyle = col;
        ctx.beginPath(); ctx.arc(x, y, r, 0, 6.2832); ctx.fill();
        ctx.globalAlpha = 0.95; ctx.setLineDash([6, 5]); ctx.lineWidth = 2.5; ctx.strokeStyle = '#fff'; ctx.stroke();
        ctx.setLineDash([]); ctx.beginPath(); ctx.arc(x, y, 3, 0, 6.2832); ctx.fillStyle = '#fff'; ctx.fill();
      } else {
        if (d.range && d.range > 60) {
          ctx.globalAlpha = 0.5; ctx.setLineDash([3, 5]); ctx.lineWidth = 1.5; ctx.strokeStyle = '#cfe6ff';
          ctx.beginPath(); ctx.arc(x, y, d.range, 0, 6.2832); ctx.stroke(); ctx.setLineDash([]);
        }
        const n = d.count || 1;
        const sz = clamp(36 * ((d.look && d.look.size) || 1), 18, 64);
        ctx.globalAlpha = 0.35; ctx.fillStyle = '#fff';
        ctx.beginPath(); ctx.ellipse(x, y, 18 + (n - 1) * 7, 8, 0, 0, 6.2832); ctx.fill();
        ctx.globalAlpha = 0.72;
        for (let k = 0; k < n; k++) {
          const ox = n === 1 ? 0 : (k - (n - 1) / 2) * 14, oy = n > 2 ? (k % 2 ? 6 : -4) : 0;
          try { art.drawChar(ctx, id, x + ox, y + oy, sz, { side: 'p', t: vt, face: -1 }); } catch (_) { /* ignore */ }
        }
      }
      ctx.restore();
    }

    function render(dtv) {
      ctx.setTransform(dpr * scale, 0, 0, dpr * scale, 0, 0);
      ctx.clearRect(0, 0, AW, AH);
      ctx.save();
      if (shake > 0 && !calm()) {
        const m = shake * 5;
        ctx.translate((Math.random() * 2 - 1) * m, (Math.random() * 2 - 1) * m);
      }
      try { art.drawArena(ctx, arenaId, { t: B.t, w: AW, h: AH }); } catch (_) { ctx.fillStyle = '#2b4a2b'; ctx.fillRect(0, 0, AW, AH); }

      const selId = drag && drag.moved ? drag.id : (sel >= 0 && B.me.hand[sel] ? B.me.hand[sel].id : null);
      if (selId && !isSpell(defOf(selId)) && !B.over) drawZoneGlow();

      for (const z of B.zones || []) { try { art.drawZone(ctx, z); } catch (_) { /* ignore */ } }
      try { art.drawBase(ctx, 'e', B.foe.base.x, B.foe.base.y, Math.max(0, B.foe.base.hp) / B.foe.base.max, arenaId); } catch (_) { /* ignore */ }
      try { art.drawBase(ctx, 'p', B.me.base.x, B.me.base.y, Math.max(0, B.me.base.hp) / B.me.base.max, arenaId); } catch (_) { /* ignore */ }

      uidMap.clear();
      const us = (B.units || []).filter((u) => !u.dead && u.hp > 0).sort((a, b) => a.y - b.y);
      for (const u of us) uidMap.set(u.uid, u);
      for (const u of us) {
        const sz = unitSize(u);
        const hurt = u.hitT != null && u.hitT < 0.15 ? 1 - u.hitT / 0.15 : 0;
        const dep = u.deployT > 0;
        if (dep) ctx.globalAlpha = 0.6;
        try {
          art.drawChar(ctx, u.id, u.x, u.y, sz, {
            side: u.side, t: B.t + (u.uid % 7) * 0.13, moving: u.state === 'walk', attacking: u.state === 'attack', hurt,
            face: u.face || (u.side === 'p' ? -1 : 1), stunned: u.state === 'stun', shield: u.shield > 0
          });
        } catch (_) { /* ignore */ }
        if (dep) ctx.globalAlpha = 1;
      }
      // hp bars + ability charge on top of all units
      for (const u of us) {
        const sz = unitSize(u);
        const top = u.y - sz * 1.02 - 4;
        if (u.hp < u.max || u.shield > 0) {
          const w = clamp(sz * 0.8, 18, 34);
          drawHpBar(u.x, top, w, u.hp / u.max, u.shield > 0 ? u.shield / u.max : 0, u.side);
        }
        if (u.state === 'stun') {
          ctx.save(); ctx.fillStyle = '#fff6a0'; ctx.font = '900 10px system-ui,sans-serif'; ctx.textAlign = 'center';
          const a = calm() ? 0 : B.t * 6;
          for (let k = 0; k < 3; k++) { const an = a + k * 2.09; ctx.fillText('*', u.x + Math.cos(an) * 8, top - 2 + Math.sin(an) * 2.5); }
          ctx.restore();
        }
      }
      for (const p of B.projectiles || []) { try { art.drawProjectile(ctx, p); } catch (_) { /* ignore */ } }

      // effects
      const still = calm();
      for (const f of fx) {
        const k = f.t / f.dur;
        if (f.k === 'num') {
          const y = f.y - 22 * k;
          ctx.save(); ctx.globalAlpha = k < 0.7 ? 1 : 1 - (k - 0.7) / 0.3;
          const sc = k < 0.15 ? 0.6 + k / 0.15 * 0.6 : 1.2 - Math.min(0.2, (k - 0.15));
          ctx.translate(f.x, y); ctx.scale(sc, sc);
          ctx.font = '900 ' + (f.big ? 15 : 12) + 'px system-ui,sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          ctx.lineWidth = 3; ctx.strokeStyle = '#000'; ctx.strokeText(f.txt, 0, 0);
          ctx.fillStyle = f.col; ctx.fillText(f.txt, 0, 0);
          ctx.restore();
        } else if (f.k === 'spark') {
          ctx.save(); ctx.globalAlpha = 1 - k; ctx.strokeStyle = '#fff6c0'; ctx.lineWidth = 2; ctx.lineCap = 'round';
          for (let j = 0; j < 5; j++) {
            const an = f.a + j * 1.2566, r0 = 3 + 6 * k, r1 = r0 + 5 * (1 - k);
            ctx.beginPath(); ctx.moveTo(f.x + Math.cos(an) * r0, f.y + Math.sin(an) * r0); ctx.lineTo(f.x + Math.cos(an) * r1, f.y + Math.sin(an) * r1); ctx.stroke();
          }
          ctx.restore();
        } else if (f.k === 'puff') {
          ctx.save(); ctx.globalAlpha = 0.75 * (1 - k); ctx.fillStyle = '#e8ecf5';
          for (let j = 0; j < 6; j++) {
            const an = j * 1.047 + 0.3, d = 4 + 14 * k;
            ctx.beginPath(); ctx.arc(f.x + Math.cos(an) * d, f.y + Math.sin(an) * d * 0.7 - 6 * k, 6 * (1 - k * 0.5), 0, 6.2832); ctx.fill();
          }
          ctx.fillStyle = f.col; ctx.globalAlpha = 0.5 * (1 - k);
          ctx.beginPath(); ctx.arc(f.x, f.y - 4 * k, 7 * (1 - k), 0, 6.2832); ctx.fill();
          ctx.restore();
        } else if (f.k === 'ring') {
          const r = still ? f.r : f.r * (0.35 + 0.65 * Math.min(1, k * 1.6));
          ctx.save(); ctx.globalAlpha = 0.9 * (1 - k);
          if (f.fill) { ctx.fillStyle = f.col; ctx.globalAlpha = 0.25 * (1 - k); ctx.beginPath(); ctx.arc(f.x, f.y, r, 0, 6.2832); ctx.fill(); ctx.globalAlpha = 0.9 * (1 - k); }
          ctx.strokeStyle = f.col; ctx.lineWidth = 3 * (1 - k) + 1;
          ctx.beginPath(); ctx.arc(f.x, f.y, r, 0, 6.2832); ctx.stroke();
          ctx.restore();
        } else if (f.k === 'drop') {
          ctx.save(); ctx.globalAlpha = 0.8 * (1 - k); ctx.strokeStyle = f.col; ctx.lineWidth = 2.5;
          ctx.beginPath(); ctx.ellipse(f.x, f.y, 10 + (still ? 10 : 18 * k), 4 + (still ? 4 : 7 * k), 0, 0, 6.2832); ctx.stroke();
          ctx.restore();
        } else if (f.k === 'label') {
          const u = uidMap.get(f.uid);
          if (u) { f.x = u.x; f.y = u.y; f.sz = unitSize(u); }
          const top = f.y - (f.sz || 32) * 1.02 - 16;
          const sc = still ? 1 : (k < 0.12 ? 0.5 + k / 0.12 * 0.7 : k < 0.25 ? 1.2 - (k - 0.12) / 0.13 * 0.2 : 1);
          ctx.save(); ctx.globalAlpha = k < 0.8 ? 1 : 1 - (k - 0.8) / 0.2;
          pill(f.txt, f.x, top - (still ? 0 : 6 * k), f.col, sc);
          ctx.restore();
        } else if (f.k === 'msg') {
          ctx.save(); ctx.globalAlpha = k < 0.75 ? 1 : 1 - (k - 0.75) / 0.25;
          pill(f.txt, clamp(f.x, 60, AW - 60), clamp(f.y - 30, 20, AH - 20), '#ffb0a0', 1.1);
          ctx.restore();
        }
      }

      // placement preview
      if (drag && drag.moved && drag.pt) drawPreview(drag.id, drag.pt.x, drag.pt.y);
      else if (!drag && sel >= 0 && hover && hover.inside && B.me.hand[sel]) {
        const q = placeFor(B.me.hand[sel].id, hover);
        drawPreview(B.me.hand[sel].id, q.x, q.y);
      }
      ctx.restore();

      if (B.over && !overShown) {
        ctx.save(); ctx.fillStyle = 'rgba(5,6,12,' + clamp((performance.now() - overAt) / 900, 0, 0.45).toFixed(3) + ')';
        ctx.fillRect(0, 0, AW, AH); ctx.restore();
      }
      // advance fx in visual time
      for (const f of fx) f.t += dtv;
      fx = fx.filter((f) => f.t < f.dur);
      shake = Math.max(0, shake - dtv * 3);
    }

    // ---------- HUD ----------
    let hudCache = {};
    function setIf(key, val, fn) { if (hudCache[key] !== val) { hudCache[key] = val; fn(val); } }
    function updateHUD(dtv) {
      const me = B.me, foe = B.foe;
      const ff = Math.max(0, foe.base.hp) / foe.base.max, mf = Math.max(0, me.base.hp) / me.base.max;
      setIf('fhp', ff.toFixed(3), () => { foeHpB.style.width = (ff * 100).toFixed(1) + '%'; foeHpT.textContent = Math.ceil(Math.max(0, foe.base.hp)); });
      setIf('mhp', mf.toFixed(3), () => { myHpB.style.width = (mf * 100).toFixed(1) + '%'; myHpT.textContent = Math.ceil(Math.max(0, me.base.hp)); });
      flashT.p = Math.max(0, flashT.p - dtv); flashT.e = Math.max(0, flashT.e - dtv);
      setIf('ffl', flashT.e > 0, (v) => foeHpBox.classList.toggle('flash', v));
      setIf('mfl', flashT.p > 0, (v) => myHpBox.classList.toggle('flash', v));

      const ph = B.phase;
      const left = Math.max(0, (B.duration || 180) + (ph === 'sudden' ? ((HK.battle && HK.battle.SUDDEN) || 30) : 0) - B.t);
      setIf('tm', Math.ceil(left), () => { timerTm.textContent = fmtTime(left); });
      setIf('ph', ph, (v) => {
        timerEl.classList.toggle('double', v === 'double');
        timerEl.classList.toggle('sudden', v === 'sudden');
        timerPh.textContent = v === 'double' ? 'x2 ENERGY' : v === 'sudden' ? 'SUDDEN DEATH' : v === 'over' ? 'FINISHED' : 'TIME LEFT';
        enEl.classList.toggle('double', v === 'double' || v === 'sudden');
      });
      setIf('low', left <= 10 && ph !== 'over', (v) => timerEl.classList.toggle('low', v));

      const en = clamp(me.energy, 0, 10);
      setIf('en', en.toFixed(3), () => { enFill.style.width = (en * 10).toFixed(2) + '%'; });
      setIf('enN', Math.floor(en), (v) => { enNum.textContent = v; });
      setIf('full', en >= 10, (v) => enEl.classList.toggle('full', v));

      for (let i = 0; i < 4; i++) {
        const s = slots[i], hc = me.hand[i];
        if (!hc) { if (s.key !== '') { s.key = ''; s.cf.innerHTML = ''; } continue; }
        const cost = hc.cost != null ? hc.cost : defOf(hc.id).cost;
        const ready = en >= cost;
        const isSel = sel === i && !B.over;
        const key = hc.id + '|' + hc.level + '|' + (ready ? 1 : 0) + '|' + (isSel ? 1 : 0);
        if (s.key !== key) {
          s.key = key;
          s.cf.innerHTML = cached('c|' + key, () => art.cardFace(hc.id, hc.level, { w: 72, h: 100, ready, selected: isSel }));
          s.el.classList.toggle('poor', !ready);
          s.el.classList.toggle('sel', isSel);
          s.el.setAttribute('aria-label', (defOf(hc.id).name || hc.id) + ', cost ' + cost);
        }
        const wh = ready ? 0 : Math.round((1 - en / cost) * 100);
        if (s.waitH !== wh) { s.waitH = wh; s.wait.style.height = 'calc(' + wh + '% - ' + (wh ? 3 : 0) + 'px)'; s.wait.style.display = wh ? '' : 'none'; }
      }
      const nx = me.next;
      const nk = nx ? nx.id + '|' + nx.level : '';
      setIf('next', nk, () => { nextCf.innerHTML = nx ? cached('n|' + nk, () => art.cardFace(nx.id, nx.level, { w: 72, h: 100, small: true, ready: true })) : ''; });
    }

    // ---------- loop ----------
    function frame(now) {
      if (dead) return;
      raf = root.requestAnimationFrame(frame);
      if (!canvas.width) layout();
      const real = last ? Math.min(0.1, (now - last) / 1000) : 0;
      last = now;
      let dtv = 0;
      if (!paused && !B.over) {
        acc += real * speed;
        let n = 0;
        while (acc >= STEP && n < 12) {
          HK.battle.step(B, STEP);
          acc -= STEP; n++;
          if (B.over) break;
        }
        if (n >= 12) acc = 0;
        dtv = real * speed;
        handleEvents();
        if (B.over) { overAt = now; sel = -1; if (drag) endDrag(null, true); }
      } else if (B.over && !paused) {
        dtv = real;
        handleEvents();
        if (!overShown && !surrendered && now - overAt >= 900) showResult();
      }
      vt += real;
      render(dtv);
      updateHUD(dtv);
    }
    raf = root.requestAnimationFrame(frame);
    if (!calm()) setTimeout(() => { if (!dead && !B.over) banner('go', 'FIGHT!', 'Drag a card onto your side'); }, 150);

    function stop() {
      if (dead) return;
      dead = true;
      root.cancelAnimationFrame(raf);
      if (ro) ro.disconnect();
      root.removeEventListener('resize', layout);
      root.removeEventListener('keydown', onKey);
      document.removeEventListener('visibilitychange', onVis);
      ghost.remove();
      rootEl.remove();
    }
    return stop;
  }

  HK.battleui = { start, starsFor };
  if (typeof module !== 'undefined') module.exports = HK.battleui;
})(typeof window !== 'undefined' ? window : globalThis);
