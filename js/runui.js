/* Mashup Mayhem: Survivors - the in-run screen (canvas world, HUD, joystick, level-up / chest / pause / end modals).
   HK.runui.start(mainEl, opts, onFinish) -> stop().  Draws with HK.art (characters) and HK.worldart (ground, shots, gems,
   pickups, icons) when present, with built-in fallbacks.  No sound. */
(function (root) {
  'use strict';
  const HK = (root.HK = root.HK || {});
  const OL = '#1c1526';
  const TAU = Math.PI * 2;

  // ------------------------------------------------------------------ CSS
  const CSS = `
.ru{position:absolute;inset:0;overflow:hidden;touch-action:none;background:#141022;color:#fff;font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;
  -webkit-user-select:none;user-select:none;-webkit-touch-callout:none;z-index:5}
.ru *{box-sizing:border-box}
.ru-cv{position:absolute;left:0;top:0;width:100%;height:100%;display:block}
.ru-hud{position:absolute;left:0;right:0;top:0;padding:calc(env(safe-area-inset-top,0px) + 6px) 8px 0;pointer-events:none;z-index:2}
.ru-top{display:flex;align-items:center;gap:6px}
.ru-lv{flex:none;width:40px;height:40px;border-radius:50%;background:radial-gradient(circle at 40% 35%,#7ee8ff,#1f7fe0 70%);border:3px solid ${OL};
  display:flex;align-items:center;justify-content:center;font-weight:900;font-size:17px;color:#fff;text-shadow:0 2px 0 ${OL};box-shadow:0 3px 0 #0007;z-index:1;font-variant-numeric:tabular-nums}
.ru-xp{flex:1;height:18px;margin-left:-14px;border-radius:0 10px 10px 0;background:#1c1526e6;border:3px solid ${OL};position:relative;overflow:hidden;box-shadow:0 3px 0 #0006}
.ru-xp.glow{box-shadow:0 3px 0 #0006,0 0 10px #7ee8ffa0}
.ru-xp{transition:box-shadow .4s}
.ru-xp i{position:absolute;left:0;top:0;bottom:0;width:0;background:linear-gradient(#9ff2ff,#36b6ff 55%,#1f86e8);transition:width .18s ease-out}
.ru-xp i:after{content:"";position:absolute;left:6px;right:4px;top:2px;height:3px;border-radius:2px;background:#ffffff70}
.ru-pause{pointer-events:auto;flex:none;width:44px;height:44px;border-radius:14px;border:3px solid ${OL};background:linear-gradient(#5a6488,#3a4262);
  box-shadow:0 4px 0 #1a1e30;display:flex;align-items:center;justify-content:center;padding:0;cursor:pointer;touch-action:manipulation}
.ru-pause:active{transform:translateY(3px);box-shadow:0 1px 0 #1a1e30}
.ru-pause b{display:block;width:6px;height:18px;background:#fff;border-radius:2px;margin:0 2.5px;box-shadow:0 0 0 1.5px ${OL}}
.ru-row{display:flex;align-items:flex-start;gap:6px;margin-top:6px}
.ru-pill{display:flex;align-items:center;gap:4px;height:28px;padding:0 9px 0 5px;border-radius:14px;background:#1c1526cc;border:2.5px solid ${OL};
  font-weight:900;font-size:15px;font-variant-numeric:tabular-nums;text-shadow:0 1px 0 #000}
.ru-pill svg{width:20px;height:20px;flex:none}
.ru-pill.gold{color:#ffd86b}
.ru-time{flex:1;text-align:center;font-weight:900;font-size:26px;line-height:28px;letter-spacing:.02em;font-variant-numeric:tabular-nums;
  text-shadow:0 2px 0 ${OL},2px 0 0 ${OL},-2px 0 0 ${OL},0 -2px 0 ${OL},0 4px 0 #0006}
.ru-time.late{color:#ffd86b}
.ru-build{display:flex;flex-wrap:wrap;gap:3px;margin-top:5px;max-width:200px}
.ru-build span{width:26px;height:26px;border-radius:8px;background:#1c1526b0;border:2px solid ${OL};display:flex;align-items:center;justify-content:center;position:relative}
.ru-build span svg{width:22px;height:22px}
.ru-build span em{position:absolute;right:-3px;bottom:-4px;font:900 10px/1 system-ui;font-style:normal;color:#fff;background:${OL};border-radius:5px;padding:1px 3px}
.ru-build span.evo{background:#7a5a10d0;border-color:#ffd34d}
.ru-build span.pas{background:#1f4a30c0}
.ru-build .ru-br{flex-basis:100%;height:0}
.ru-build span.sm{width:22px;height:22px;border-radius:7px}.ru-build span.sm svg{width:18px;height:18px}
.ru-mbuild{max-width:420px;justify-content:center;margin-top:8px;opacity:.9}
.ru-boss{margin:8px auto 0;width:min(86%,360px);text-align:center;transition:opacity .3s}
.ru-boss[hidden]{display:block;opacity:0}
.ru-boss b{display:block;font-size:14px;font-weight:900;color:#ffdede;text-shadow:0 2px 0 ${OL},1px 0 0 ${OL},-1px 0 0 ${OL};margin-bottom:3px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ru-bbar{height:14px;border-radius:8px;background:#1c1526e6;border:3px solid ${OL};overflow:hidden;position:relative;box-shadow:0 3px 0 #0006}
.ru-bbar i{position:absolute;left:0;top:0;bottom:0;width:100%;background:linear-gradient(#ff8a7a,#e8384a 55%,#b01e34);transition:width .2s}
.ru-banner{position:absolute;left:0;right:0;top:26%;text-align:center;pointer-events:none;z-index:3;padding:0 16px}
.ru-banner div{display:inline-block;padding:10px 20px;border-radius:18px;border:3px solid ${OL};font-weight:900;font-size:22px;line-height:1.15;
  background:linear-gradient(#fff3c4,#ffd34d);color:#4a2a00;box-shadow:0 6px 0 #0007;animation:ru-ban 2.6s ease-out both}
.ru-banner div.warn{background:linear-gradient(#ff8a7a,#d83a2c);color:#fff;text-shadow:0 2px 0 ${OL}}
.ru-banner div.evo{background:linear-gradient(#f0d4ff,#a45cf0);color:#fff;text-shadow:0 2px 0 ${OL}}
.ru-banner div small{display:block;font-size:14px;font-weight:800;opacity:.9;margin-top:2px}
@keyframes ru-ban{0%{transform:translateY(-30px) scale(.7);opacity:0}10%{transform:none;opacity:1}85%{transform:none;opacity:1}100%{transform:translateY(-12px);opacity:0}}
.ru-stick{position:absolute;left:0;top:0;width:124px;height:124px;margin:-62px 0 0 -62px;border-radius:50%;pointer-events:none;z-index:2;opacity:0;transition:opacity .12s;
  background:radial-gradient(circle,#ffffff10 40%,#ffffff26 70%,#ffffff10 71%);border:3px solid #ffffff60;box-shadow:0 0 0 3px #1c152640}
.ru-stick.on{opacity:1}
.ru-stick b{position:absolute;left:50%;top:50%;width:0;height:0;margin:-10px 0 0 0;border-left:16px solid #ffffffb0;border-top:10px solid transparent;border-bottom:10px solid transparent;
  transform-origin:0 50%;opacity:0;transition:opacity .1s;filter:drop-shadow(0 0 1px ${OL})}
.ru-stick.dir b{opacity:1}
.ru-stick i{position:absolute;left:50%;top:50%;width:56px;height:56px;margin:-28px 0 0 -28px;border-radius:50%;
  background:radial-gradient(circle at 38% 32%,#ffffff,#d8e6ff 45%,#8fb0e8);border:3px solid ${OL};box-shadow:0 4px 0 #0005}
.ru-hint{position:absolute;left:0;right:0;bottom:16%;text-align:center;pointer-events:none;z-index:2;transition:opacity .4s}
.ru-hint div{display:inline-block;padding:10px 16px;border-radius:16px;background:#1c1526c8;border:2.5px solid ${OL};font-weight:800;font-size:16px}
.ru-hint svg{display:block;margin:0 auto 4px;width:44px;height:44px;animation:ru-swipe 1.6s ease-in-out infinite}
@keyframes ru-swipe{0%,100%{transform:translateX(-18px)}50%{transform:translateX(18px)}}
.ru-modal{position:absolute;inset:0;z-index:10;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;
  padding:calc(env(safe-area-inset-top,0px) + 14px) 14px calc(env(safe-area-inset-bottom,0px) + 14px);background:radial-gradient(ellipse at 50% 40%,#2a2350e0,#0c0918f0);overflow-y:auto}
.ru-modal[hidden]{display:none}
.ru-h{font-weight:900;font-size:36px;line-height:1;letter-spacing:.02em;color:#ffd34d;text-align:center;
  text-shadow:0 3px 0 ${OL},3px 0 0 ${OL},-3px 0 0 ${OL},0 -3px 0 ${OL},2px 2px 0 ${OL},-2px 2px 0 ${OL},2px -2px 0 ${OL},-2px -2px 0 ${OL},0 7px 0 #0006}
.ru-h.red{color:#ff7a6a}.ru-h.blue{color:#8fd8ff}
.ru-sub{font-size:15px;font-weight:700;color:#cfd3ea;text-align:center;margin-top:-2px}
.ru-cards{display:flex;flex-direction:column;gap:12px;width:100%;max-width:420px;margin-top:6px}
.ru-card{appearance:none;font:inherit;color:#fff;text-align:left;display:flex;align-items:center;gap:12px;width:100%;min-height:104px;padding:12px 14px 12px 12px;
  border-radius:20px;border:3px solid ${OL};background:linear-gradient(#4a5890,#2c3462);box-shadow:0 6px 0 #161a30,0 10px 16px #0007,inset 0 3px 0 #ffffff22;
  cursor:pointer;position:relative;touch-action:manipulation;transition:transform .08s,box-shadow .08s;animation:ru-pop .35s cubic-bezier(.2,1.6,.4,1) both}
.ru-card:nth-child(2){animation-delay:.07s}.ru-card:nth-child(3){animation-delay:.14s}
.ru-card:active{transform:translateY(4px);box-shadow:0 2px 0 #161a30,inset 0 3px 0 #ffffff22}
.ru-card.passive{background:linear-gradient(#3f8a5a,#255a3a);box-shadow:0 6px 0 #133020,0 10px 16px #0007,inset 0 3px 0 #ffffff22}
.ru-card.evolve{background:linear-gradient(#ffe48a,#f0a020);color:#3a2200;box-shadow:0 6px 0 #8a5a06,0 10px 16px #0007,inset 0 3px 0 #ffffff66}
.ru-card.heal,.ru-card.gold{background:linear-gradient(#8a5ab8,#5a3488);box-shadow:0 6px 0 #2e1a48,0 10px 16px #0007,inset 0 3px 0 #ffffff22}
.ru-card.locked{pointer-events:none}
.ru-ic{flex:none;width:72px;height:72px;border-radius:16px;background:#1c1526a0;border:2.5px solid ${OL};display:flex;align-items:center;justify-content:center;box-shadow:inset 0 -4px 0 #0004}
.ru-ic svg{width:60px;height:60px}
.ru-card.evolve .ru-ic{background:#fff6d0;border-color:#8a5a06}
.ru-ct{flex:1;min-width:0}
.ru-cn{font-weight:900;font-size:18px;line-height:1.15;text-shadow:0 2px 0 #0006}
.ru-card.evolve .ru-cn{text-shadow:0 1px 0 #fff8}
.ru-tag{display:inline-block;margin:4px 0 3px;padding:2px 8px;border-radius:8px;font-weight:900;font-size:13px;background:#1c1526;color:#ffd34d}
.ru-tag.new{background:#ff4d6a;color:#fff}
.ru-card.evolve .ru-tag{background:#3a2200;color:#ffe48a}
.ru-cd{font-size:14px;line-height:1.3;color:#e2e6f6;font-weight:600}
.ru-card.evolve .ru-cd{color:#4a3000}
.ru-pips{display:flex;gap:3px;margin-top:5px}
.ru-pips i{width:14px;height:6px;border-radius:3px;background:#0005;border:1px solid #0006}
.ru-pips i.on{background:#ffd34d}
.ru-panel{width:100%;max-width:420px;border-radius:22px;border:3px solid ${OL};background:linear-gradient(#323a62,#222746);box-shadow:0 8px 0 #12152a,0 12px 20px #0008;padding:14px}
.ru-btn{appearance:none;border:0;font:inherit;font-weight:900;color:#fff;cursor:pointer;min-height:52px;padding:10px 18px;border-radius:16px;width:100%;
  background:#3d8bff;box-shadow:0 5px 0 #1b4a9a,0 7px 10px #0006;text-shadow:0 2px 0 #0006;letter-spacing:.03em;font-size:19px;touch-action:manipulation;transition:transform .08s,box-shadow .08s}
.ru-btn:active{transform:translateY(4px);box-shadow:0 1px 0 #1b4a9a}
.ru-btn.yellow{background:linear-gradient(#ffd84a,#ffb21e);color:#4a2a00;text-shadow:0 1px 0 #fff8;box-shadow:0 6px 0 #b86f00,0 8px 12px #0007}
.ru-btn.yellow:active{box-shadow:0 1px 0 #b86f00}
.ru-btn.red{background:linear-gradient(#ff6a5a,#d83a2c);box-shadow:0 5px 0 #7a1a12,0 7px 10px #0006}
.ru-btn.red:active{box-shadow:0 1px 0 #7a1a12}
.ru-btn.grey{background:#3a414e;box-shadow:0 5px 0 #20252e,0 7px 10px #0006;color:#d8dce6}
.ru-list{display:flex;flex-direction:column;gap:6px;margin:4px 0 2px}
.ru-li{display:flex;align-items:center;gap:10px;padding:6px 8px;border-radius:12px;background:#1c152660;min-height:44px}
.ru-li .ru-ic{width:40px;height:40px;border-radius:10px;border-width:2px}
.ru-li .ru-ic svg{width:32px;height:32px}
.ru-li b{flex:1;font-size:15px;line-height:1.2;min-width:0}
.ru-li small{display:block;font-size:13px;color:#aab0cc;font-weight:600}
.ru-li .ru-pips{margin:0}
.ru-li .ru-pips i{width:9px;height:9px;border-radius:50%}
.ru-sec{font-size:13px;font-weight:900;letter-spacing:.08em;color:#9aa3c8;text-transform:uppercase;margin:8px 2px 2px}
.ru-stats{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin:2px 0 6px}
.ru-stat{background:#1c152670;border-radius:14px;padding:8px 10px;border:2px solid #1c1526}
.ru-stat small{display:block;font-size:13px;color:#aab0cc;font-weight:800}
.ru-stat b{font-size:22px;font-weight:900;font-variant-numeric:tabular-nums}
.ru-stat.gold b{color:#ffd86b}
.ru-dmg{display:flex;align-items:center;gap:8px;min-height:40px}
.ru-dmg .ru-ic{width:36px;height:36px;border-radius:9px;border-width:2px}
.ru-dmg .ru-ic svg{width:28px;height:28px}
.ru-dmg div{flex:1;min-width:0}
.ru-dmg b{display:flex;justify-content:space-between;gap:6px;font-size:14px;line-height:1.2}
.ru-dmg b span{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ru-dmg b em{font-style:normal;color:#ffd86b;font-variant-numeric:tabular-nums}
.ru-dmg i{display:block;height:8px;border-radius:4px;margin-top:3px;background:linear-gradient(90deg,#ffb21e,#ff6a4a);border:1.5px solid ${OL}}
.ru-hero{display:flex;justify-content:center;margin:-6px 0 -10px}
.ru-hero svg{width:130px;height:130px}
.ru-hero.ko svg{transform:rotate(-80deg) translate(-20px,10px);filter:grayscale(.4)}
.ru-chest{width:150px;height:130px;margin:6px auto 0;position:relative}
.ru-chest svg{position:absolute;inset:0;width:100%;height:100%;overflow:visible}
.ru-chest .lid{transform-origin:50% 46%;transition:transform .45s cubic-bezier(.3,1.6,.5,1)}
.ru-chest.open .lid{transform:translateY(-26px) rotate(-14deg)}
.ru-chest .glow{opacity:0;transition:opacity .5s}
.ru-chest.open .glow{opacity:1}
.ru-chest .rays{transform-origin:75px 64px;animation:ru-spin 9s linear infinite}
@keyframes ru-spin{to{transform:rotate(360deg)}}
.ru-reveal{opacity:0;transform:translateY(10px);transition:opacity .35s,transform .35s;width:100%;max-width:420px}
.ru-reveal.on{opacity:1;transform:none}
.ru-row2{display:flex;gap:10px;width:100%;max-width:420px}
.ru-confirm{font-size:14px;color:#ffb0a8;text-align:center;font-weight:700;min-height:18px}
@keyframes ru-pop{0%{transform:scale(.6) translateY(20px);opacity:0}100%{transform:none;opacity:1}}
@media (prefers-reduced-motion:reduce){.ru-card,.ru-banner div,.ru-chest .rays{animation:none!important}.ru-hint svg{animation:none!important}.ru-chest .lid,.ru-reveal{transition:none!important}}
`;
  function injectCSS() {
    if (typeof document === 'undefined' || document.getElementById('runui-css')) return;
    const st = document.createElement('style'); st.id = 'runui-css'; st.textContent = CSS; document.head.appendChild(st);
  }

  // ------------------------------------------------------------------ helpers
  const esc = (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  function hashStr(s) { let h = 2166136261; s = String(s); for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  function mkCanvas(w, h) { const c = document.createElement('canvas'); c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h)); return c; }
  function fmtTime(s) { s = Math.max(0, Math.floor(s)); const m = Math.floor(s / 60), r = s % 60; return (m < 10 ? '0' : '') + m + ':' + (r < 10 ? '0' : '') + r; }
  function fmtNum(n) { n = Math.round(n || 0); return n >= 100000 ? Math.round(n / 1000) + 'k' : n >= 10000 ? (n / 1000).toFixed(1) + 'k' : String(n); }
  function W() { return HK.weapons || {}; }
  function findDef(id) {
    const w = W();
    const lists = [w.WEAPONS, w.EVOLUTIONS, w.PASSIVES];
    for (const L of lists) if (L) for (const d of L) if (d.id === id) return d;
    return null;
  }
  function defKind(id) { const d = findDef(id); return d ? (d.kind || (d.stat ? 'p_' + d.stat : '')) : ''; }
  function isEvo(id) { const w = W(); return !!(w.EVOLUTIONS && w.EVOLUTIONS.some(e => e.id === id)); }
  function maxLv(id) { const d = findDef(id); return (d && d.maxLevel) || 5; }

  // ------------------------------------------------------------------ fallback icons (sticker SVG)
  const KIND_COL = { projectile: '#ffd34d', spread: '#ff8a3d', orbit: '#ff5c5c', aura: '#ff6a2b', zone: '#c27bff', chain: '#7fd3ff', boomerang: '#9aa7c2',
    lob: '#c98a4a', beam: '#ff3d6a', nova: '#ffe14d', summon: '#5dff8a', whip: '#ffb0d0', rain: '#8d99a8', mine: '#ffd84a' };
  const STAT_COL = { might: '#e8483c', haste: '#3bd3ff', area: '#b78cff', speed: '#5dff8a', maxhp: '#ff5c8a', regen: '#46c35a', magnet: '#e23b3b',
    armor: '#9aa7c2', luck: '#5fd86f', growth: '#ffd34d', amount: '#ff8a3d' };
  function glyph(k) {
    const S = `stroke="${OL}" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"`;
    switch (k) {
      case 'projectile': return `<circle cx="38" cy="30" r="12" fill="#fff6c0" ${S}/><path d="M10 44l16-8M14 52l14-10" ${S} fill="none"/>`;
      case 'spread': return `<path d="M14 46L50 20M14 46L54 40M14 46L40 12" ${S} fill="none"/><circle cx="50" cy="20" r="5" fill="#fff" ${S}/><circle cx="54" cy="40" r="5" fill="#fff" ${S}/><circle cx="40" cy="12" r="5" fill="#fff" ${S}/>`;
      case 'orbit': return `<ellipse cx="32" cy="34" rx="22" ry="10" fill="none" ${S}/><circle cx="32" cy="34" r="7" fill="#fff" ${S}/><circle cx="52" cy="30" r="7" fill="#ffd34d" ${S}/>`;
      case 'aura': return `<circle cx="32" cy="34" r="20" fill="#fff6" ${S}/><circle cx="32" cy="34" r="9" fill="#fff" ${S}/>`;
      case 'zone': return `<ellipse cx="32" cy="42" rx="22" ry="10" fill="#fff8" ${S}/><path d="M24 36q8-22 16 0" fill="#fff" ${S}/>`;
      case 'chain': return `<path d="M36 6L18 34h12L24 58l22-30H34l6-22z" fill="#fff36b" ${S}/>`;
      case 'boomerang': return `<path d="M14 18q22 2 34 26l-8 6Q34 30 14 28z" fill="#e6ecf3" ${S}/><circle cx="16" cy="22" r="7" fill="#e6ecf3" ${S}/>`;
      case 'lob': return `<rect x="18" y="22" width="28" height="32" rx="7" fill="#c98a4a" ${S}/><path d="M18 32h28M18 44h28" ${S}/><path d="M32 22q2-10 10-12" fill="none" ${S}/>`;
      case 'beam': return `<rect x="8" y="26" width="20" height="12" rx="4" fill="#4a4a5a" ${S}/><path d="M28 32H58" stroke="#ff3d6a" stroke-width="7" stroke-linecap="round"/><path d="M28 32H58" stroke="#fff" stroke-width="2.5" stroke-linecap="round"/>`;
      case 'nova': return `<circle cx="32" cy="32" r="22" fill="none" ${S}/><circle cx="32" cy="32" r="13" fill="none" stroke="#fff" stroke-width="5"/><circle cx="32" cy="32" r="6" fill="#fff" ${S}/>`;
      case 'summon': return `<circle cx="32" cy="26" r="11" fill="#fff" ${S}/><rect x="20" y="36" width="24" height="18" rx="7" fill="#3d8bff" ${S}/><circle cx="28" cy="25" r="2" fill="${OL}"/><circle cx="36" cy="25" r="2" fill="${OL}"/>`;
      case 'whip': return `<path d="M10 44Q30 8 56 22" fill="none" stroke="#fff" stroke-width="7" stroke-linecap="round"/><path d="M10 44Q30 8 56 22" fill="none" ${S} stroke-width="2"/>`;
      case 'rain': return `<path d="M14 18h36l-6 12H20z" fill="#5a5a6a" ${S}/><rect x="24" y="30" width="16" height="16" rx="3" fill="#5a5a6a" ${S}/><path d="M14 50h36" ${S}/>`;
      case 'mine': return `<path d="M12 46C30 50 50 38 52 20C46 32 30 38 14 36Z" fill="#ffd84a" ${S}/>`;
      case 'p_might': return `<rect x="10" y="26" width="8" height="14" rx="3" fill="#fff" ${S}/><rect x="46" y="26" width="8" height="14" rx="3" fill="#fff" ${S}/><path d="M18 33h28" ${S} stroke-width="5"/>`;
      case 'p_haste': return `<path d="M20 12h24l-4 40H24z" fill="#fff" ${S}/><path d="M22 26h20" ${S}/><path d="M36 6v8" ${S}/>`;
      case 'p_area': return `<path d="M32 10v44M10 32h44M16 16l32 32M48 16L16 48" ${S}/><circle cx="32" cy="32" r="8" fill="#fff" ${S}/>`;
      case 'p_speed': return `<path d="M14 40h30q10 0 10 8H12zM16 40V22l14 6 10 12" fill="#fff" ${S}/>`;
      case 'p_maxhp': return `<path d="M32 54C14 42 8 32 10 22c2-8 14-12 22 0c8-12 20-8 22 0c2 10-4 20-22 32z" fill="#fff" ${S}/>`;
      case 'p_regen': return `<path d="M32 54V28" ${S}/><path d="M32 34Q16 34 14 18Q30 18 32 34zM32 30Q46 28 50 14Q34 14 32 30z" fill="#fff" ${S}/>`;
      case 'p_magnet': return `<path d="M14 12h12v22q0 8 6 8t6-8V12h12v22q0 22-18 22T14 34z" fill="#fff" ${S}/>`;
      case 'p_armor': return `<path d="M32 8l20 8v14q0 16-20 26Q12 46 12 30V16z" fill="#fff" ${S}/>`;
      case 'p_luck': return `<circle cx="24" cy="24" r="9" fill="#fff" ${S}/><circle cx="40" cy="24" r="9" fill="#fff" ${S}/><circle cx="24" cy="40" r="9" fill="#fff" ${S}/><circle cx="40" cy="40" r="9" fill="#fff" ${S}/>`;
      case 'p_growth': return `<rect x="14" y="12" width="36" height="42" rx="4" fill="#fff" ${S}/><path d="M22 24h20M22 32h20M22 40h12" ${S}/>`;
      case 'p_amount': return `<circle cx="24" cy="32" r="12" fill="#fff" ${S}/><circle cx="40" cy="32" r="12" fill="#fff8" ${S}/>`;
      case 'heal': return `<path d="M22 14h20v16h16v20H42v16H22V50H6V30h16z" transform="translate(0 -4) scale(1 .92)" fill="#fff" ${S}/>`;
      case 'gold': return `<circle cx="32" cy="32" r="20" fill="#ffd34d" ${S}/><circle cx="32" cy="32" r="12" fill="none" stroke="#f0a020" stroke-width="3"/>`;
      default: return `<path d="M32 8l7 16 17 2-13 11 4 17-15-9-15 9 4-17L8 26l17-2z" fill="#fff" ${S}/>`;
    }
  }
  const SPELL_ICONS = { fireball: 1, banana: 1, hug: 1, coffee: 1, ice: 1, cloud: 1, meteor: 1, magnet: 1, confetti: 1, storm: 1 };
  const ICON_CACHE = new Map();
  function iconSVG(id, size, hint) {
    size = size || 64;
    const key = id + '|' + size + '|' + (hint || '');
    let s = ICON_CACHE.get(key);
    if (s) return s;
    if (HK.worldart && HK.worldart.iconSVG && id && id !== 'heal' && id !== 'gold') {
      try { s = HK.worldart.iconSVG(id, size); } catch (e) { s = ''; }
    }
    if (!s) {
      const d = findDef(id);
      const icon = (d && d.icon) || hint;
      if (icon && SPELL_ICONS[icon] && HK.art && HK.art.spellIcon) s = HK.art.spellIcon(icon, size);
      else {
        const k = id === 'heal' || id === 'gold' ? id : (defKind(id) || hint || '');
        const col = KIND_COL[k] || STAT_COL[k.slice(2)] || (id === 'heal' ? '#ff5c8a' : id === 'gold' ? '#8a5ab8' : '#8fb0e8');
        s = `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 64 64"><rect x="4" y="5" width="56" height="56" rx="16" fill="#0004"/>` +
          `<rect x="3" y="3" width="56" height="56" rx="16" fill="${col}" stroke="${OL}" stroke-width="3"/><path d="M10 14q4-8 14-8h16" stroke="#fff" stroke-opacity=".45" stroke-width="4" fill="none" stroke-linecap="round"/>` +
          glyph(k) + (isEvo(id) ? `<path d="M48 4l3 7 7 1-5 5 1 7-6-3-6 3 1-7-5-5 7-1z" fill="#ffd34d" stroke="${OL}" stroke-width="2" stroke-linejoin="round"/>` : '') + '</svg>';
      }
    }
    if (ICON_CACHE.size > 400) ICON_CACHE.clear();
    ICON_CACHE.set(key, s);
    return s;
  }
  const UI_ICON = {
    skull: `<svg viewBox="0 0 24 24"><path d="M12 2C6.5 2 3 5.6 3 10.2c0 2.8 1.3 4.6 3 5.6V20h3v-2h2v2h2v-2h2v2h3v-4.2c1.7-1 3-2.8 3-5.6C21 5.6 17.5 2 12 2z" fill="#f2ead8" stroke="${OL}" stroke-width="2" stroke-linejoin="round"/><circle cx="8.6" cy="11" r="2.4" fill="${OL}"/><circle cx="15.4" cy="11" r="2.4" fill="${OL}"/></svg>`,
    coin: `<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9.5" fill="#ffd34d" stroke="${OL}" stroke-width="2"/><circle cx="12" cy="12" r="5.8" fill="none" stroke="#e0a020" stroke-width="1.8"/><path d="M8.5 8.5q2-2 4-1.6" stroke="#fff" stroke-width="1.6" fill="none" stroke-linecap="round"/></svg>`,
    hand: `<svg viewBox="0 0 48 48"><path d="M18 40V18q0-4 3-4t3 4v9l1-12q0-4 3-4t3 4v13l1-9q0-3 3-3t3 3v13q0 10-9 14h-6q-6-1-9-7l-6-9q-2-3 1-5t5 2z" fill="#fff" stroke="${OL}" stroke-width="3" stroke-linejoin="round"/></svg>`
  };
  function chestSVG() {
    return `<svg viewBox="0 0 150 130"><g class="glow"><circle cx="75" cy="64" r="64" fill="#ffd34d" opacity=".28"/><circle cx="75" cy="64" r="40" fill="#fff2b0" opacity=".35"/><g class="rays"><path d="M75 -10l7 50 34-34-22 44 48-6-46 20 36 30-44-16 6 48-19-44-19 44 6-48-44 16 36-30-46-20 48 6-22-44 34 34z" fill="#fff6c8" opacity=".6"/></g></g>
      <ellipse cx="75" cy="120" rx="56" ry="8" fill="#0006"/>
      <rect x="22" y="58" width="106" height="60" rx="10" fill="#c8742a" stroke="${OL}" stroke-width="4"/><rect x="22" y="58" width="106" height="14" fill="#a85a1e" stroke="${OL}" stroke-width="4"/>
      <rect x="64" y="56" width="22" height="62" fill="#ffd34d" stroke="${OL}" stroke-width="4"/><rect x="66" y="78" width="18" height="16" rx="3" fill="#fff3a0" stroke="${OL}" stroke-width="3"/>
      <g class="lid"><path d="M18 60V42Q18 18 75 18T132 42V60z" fill="#e08a38" stroke="${OL}" stroke-width="4" stroke-linejoin="round"/><path d="M64 19h22v41H64z" fill="#ffd34d" stroke="${OL}" stroke-width="4"/><path d="M30 34q10-10 26-12" stroke="#fff" stroke-opacity=".5" stroke-width="5" fill="none" stroke-linecap="round"/></g></svg>`;
  }

  // ------------------------------------------------------------------ fallback world art (used only when HK.worldart is missing)
  const PAT = new Map();
  function groundPattern(ctx, stage) {
    let p = PAT.get(stage);
    if (p) return p;
    const A = (HK.art && HK.art.ARENAS && HK.art.ARENAS[stage]) || { palette: { ground: '#7cc95a', ground2: '#70bd4f', dark: '#2f5a24', accent: '#ffd84a' } };
    const pal = A.palette, S = 128, c = mkCanvas(S, S), x = c.getContext('2d');
    x.fillStyle = pal.ground; x.fillRect(0, 0, S, S);
    x.fillStyle = pal.ground2; x.fillRect(0, 0, 64, 64); x.fillRect(64, 64, 64, 64);
    x.globalAlpha = 0.18; x.fillStyle = pal.dark;
    let h = hashStr(stage);
    for (let i = 0; i < 14; i++) { h = Math.imul(h ^ (h >>> 13), 0x5bd1e995) >>> 0; const px = h % S, py = (h >>> 8) % S; x.beginPath(); x.arc(px, py, 1.5 + (h % 3), 0, TAU); x.fill(); }
    x.globalAlpha = 1;
    p = ctx.createPattern(c, 'repeat'); PAT.set(stage, p);
    return p;
  }
  const GEM_SPR = {};
  function gemSprite(size, dpr) {
    const k = size + '|' + dpr;
    if (GEM_SPR[k]) return GEM_SPR[k];
    const cols = [null, ['#7fd3ff', '#2f8aff'], ['#8dff9a', '#2fae46'], ['#ff8a9a', '#e8384a']][size] || ['#7fd3ff', '#2f8aff'];
    const r = 4 + size * 1.6, S = (r * 2 + 6), c = mkCanvas(S * dpr, S * dpr), x = c.getContext('2d');
    x.scale(dpr, dpr); x.translate(S / 2, S / 2);
    x.beginPath(); x.moveTo(0, -r * 1.2); x.lineTo(r * 0.8, 0); x.lineTo(0, r * 1.2); x.lineTo(-r * 0.8, 0); x.closePath();
    x.fillStyle = cols[1]; x.fill(); x.lineWidth = 1.8; x.strokeStyle = OL; x.lineJoin = 'round'; x.stroke();
    x.beginPath(); x.moveTo(0, -r * 1.2); x.lineTo(r * 0.8, 0); x.lineTo(0, 0); x.lineTo(-r * 0.8, 0); x.closePath(); x.fillStyle = cols[0]; x.fill();
    x.fillStyle = '#fff'; x.globalAlpha = 0.8; x.beginPath(); x.ellipse(-r * 0.25, -r * 0.45, r * 0.18, r * 0.3, 0.5, 0, TAU); x.fill();
    return (GEM_SPR[k] = { c, S });
  }
  const PICK_SPR = {};
  function pickupSprite(kind, dpr) {
    const k = kind + '|' + dpr;
    if (PICK_SPR[k]) return PICK_SPR[k];
    const S = kind === 'chest' ? 44 : 30, c = mkCanvas(S * dpr, S * dpr), x = c.getContext('2d');
    x.scale(dpr, dpr); x.translate(S / 2, S / 2); x.lineJoin = 'round'; x.lineCap = 'round'; x.strokeStyle = OL; x.lineWidth = 2.2;
    const blob = (fill) => { x.fillStyle = fill; x.fill(); x.stroke(); };
    switch (kind) {
      case 'chest':
        x.beginPath(); x.roundRect(-17, -6, 34, 20, 4); blob('#c8742a');
        x.beginPath(); x.moveTo(-18, -4); x.lineTo(-18, -10); x.quadraticCurveTo(0, -24, 18, -10); x.lineTo(18, -4); x.closePath(); blob('#e08a38');
        x.beginPath(); x.rect(-4, -16, 8, 30); blob('#ffd34d'); x.beginPath(); x.roundRect(-4, -2, 8, 7, 1.5); blob('#fff3a0'); break;
      case 'magnet':
        x.beginPath(); x.moveTo(-11, -11); x.lineTo(-4, -11); x.lineTo(-4, 2); x.quadraticCurveTo(0, 7, 4, 2); x.lineTo(4, -11); x.lineTo(11, -11); x.lineTo(11, 2); x.quadraticCurveTo(0, 18, -11, 2); x.closePath(); blob('#e23b3b');
        x.beginPath(); x.rect(-11, -12, 7, 6); blob('#e6ecf3'); x.beginPath(); x.rect(4, -12, 7, 6); blob('#e6ecf3'); break;
      case 'heal':
        x.beginPath(); x.ellipse(-2, -3, 10, 8, -0.6, 0, TAU); blob('#c8742a');
        x.beginPath(); x.moveTo(4, 3); x.lineTo(10, 9); x.stroke(); x.beginPath(); x.arc(11, 10, 3, 0, TAU); blob('#fff6e0'); x.beginPath(); x.arc(8, 12, 3, 0, TAU); blob('#fff6e0');
        x.fillStyle = '#fff'; x.globalAlpha = 0.5; x.beginPath(); x.ellipse(-5, -6, 3, 2, -0.6, 0, TAU); x.fill(); break;
      case 'bomb':
        x.beginPath(); x.arc(0, 3, 10, 0, TAU); blob('#3a3d4a'); x.beginPath(); x.rect(-3, -10, 6, 5); blob('#8d99a8');
        x.beginPath(); x.moveTo(0, -10); x.quadraticCurveTo(4, -15, 8, -12); x.stroke(); x.beginPath(); x.arc(9, -12, 3, 0, TAU); x.fillStyle = '#ffb02e'; x.fill();
        x.fillStyle = '#fff'; x.globalAlpha = 0.5; x.beginPath(); x.arc(-4, -1, 2.6, 0, TAU); x.fill(); break;
      case 'coin': default:
        x.beginPath(); x.arc(0, 0, 9, 0, TAU); blob('#ffd34d'); x.beginPath(); x.arc(0, 0, 5.5, 0, TAU); x.strokeStyle = '#e0a020'; x.lineWidth = 1.8; x.stroke();
        x.fillStyle = '#fff'; x.globalAlpha = 0.7; x.beginPath(); x.ellipse(-3, -4, 2, 1.2, -0.6, 0, TAU); x.fill();
    }
    return (PICK_SPR[k] = { c, S });
  }

  // ------------------------------------------------------------------ enemy frame atlas
  // Every enemy (id, size bucket) gets 14 pre-rendered frames (2 facings x 6 walk frames + 1 hurt frame), trimmed and
  // shelf-packed into a few big atlas canvases, so the horde is ~1 drawImage per enemy from one or two GPU textures.
  const FR = new Map();           // id -> Map(sizeQ -> Array(14))
  const OVA = new Map();          // overlay sprites in the atlas: color -> Map(size key -> rect)
  const WALK_P = Math.PI / 5;     // drawChar walk-cycle period (s)
  const PAGE_W = 2048, PAGE_H = 1024, MAX_PAGES = 6;
  let pages = [], scratch = null, atlasDpr = 0, atlasBuilds = 0, crownR = null;
  function resetAtlas() { FR.clear(); OVA.clear(); crownR = null; pages = []; }
  function atlasAlloc(w, h) {
    let p = pages[pages.length - 1];
    if (p && p.x + w > PAGE_W) { p.x = 0; p.y += p.rowH + 2; p.rowH = 0; }
    if (!p || p.y + h > PAGE_H) {
      if (pages.length >= MAX_PAGES) { resetAtlas(); }
      const c = mkCanvas(PAGE_W, PAGE_H);
      p = { c, x: 0, y: 0, rowH: 0, ctx: c.getContext('2d') };
      pages.push(p);
    }
    const r = { pg: p.c, sx: p.x, sy: p.y };
    p.x += w + 2; if (h > p.rowH) p.rowH = h;
    return { r, p };
  }
  function buildSet(id, sq, dpr) {
    const u = sq / 64, W0 = Math.ceil(104 * u * dpr), H0 = Math.ceil(96 * u * dpr);
    if (!scratch || scratch.width < W0 || scratch.height < H0) { scratch = mkCanvas(Math.max(W0, 64), Math.max(H0, 64)); scratch.x = scratch.getContext('2d', { willReadFrequently: true }); }
    const x = scratch.x, arr = new Array(14);
    for (let slot = 0; slot < 14; slot++) {
      const face = slot >= 7 ? 1 : -1, fi = slot % 7;
      x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, scratch.width, scratch.height); x.setTransform(dpr, 0, 0, dpr, 0, 0);
      try { HK.art.drawChar(x, id, 52 * u, 82 * u - 0.1 * sq, sq, { side: 'e', face, t: fi < 6 ? fi * WALK_P / 6 : 0, moving: fi < 6, hurt: fi === 6 ? 1 : 0 }); } catch (e) { /* unknown id */ }
      let bx0 = 0, by0 = 0, bx1 = W0, by1 = H0;
      try {
        const d = x.getImageData(0, 0, W0, H0).data;
        bx0 = W0; by0 = H0; bx1 = 0; by1 = 0;
        for (let yy = 0; yy < H0; yy++) { const row = yy * W0 * 4; for (let xx = 0; xx < W0; xx++) if (d[row + xx * 4 + 3] > 8) { if (xx < bx0) bx0 = xx; if (xx > bx1) bx1 = xx; if (yy < by0) by0 = yy; by1 = yy; } }
        if (bx1 < bx0) { bx0 = 0; by0 = 0; bx1 = 1; by1 = 1; }
        bx0 = Math.max(0, bx0 - 1); by0 = Math.max(0, by0 - 1); bx1 = Math.min(W0, bx1 + 2); by1 = Math.min(H0, by1 + 2);
      } catch (e) { /* keep full box */ }
      const cw = bx1 - bx0, ch = by1 - by0, a = atlasAlloc(cw, ch);
      a.p.ctx.drawImage(scratch, bx0, by0, cw, ch, a.r.sx, a.r.sy, cw, ch);
      arr[slot] = { c: a.r.pg, sx: a.r.sx, sy: a.r.sy, sw: cw, sh: ch, ox: bx0 / dpr - 52 * u, oy: by0 / dpr - 82 * u, w: cw / dpr, h: ch / dpr };
    }
    return arr;
  }
  function enemyFrame(id, sq, face, fi, dpr) {
    if (dpr !== atlasDpr) { resetAtlas(); atlasDpr = dpr; }
    let byId = FR.get(id);
    if (!byId) { byId = new Map(); FR.set(id, byId); }
    let arr = byId.get(sq);
    if (!arr) {
      const n = pages.length;
      arr = buildSet(id, sq, dpr); atlasBuilds++;
      if (pages.length < n) { byId = new Map(); FR.set(id, byId); arr = buildSet(id, sq, dpr); }   // atlas was reset mid-build
      byId.set(sq, arr);
    }
    return arr[(face > 0 ? 7 : 0) + fi];
  }
  // Flat overlay ellipses (elite glow, slowed tint) at native device resolution in the same atlas pages as the horde, so
  // drawing one is a 1:1 drawImage from the texture already in use. Alpha is baked in. Keys are numbers (no strings).
  function atlasEll(col, rx, ry, alpha, dpr) {
    if (dpr !== atlasDpr) { resetAtlas(); atlasDpr = dpr; }
    let byCol = OVA.get(col);
    if (!byCol) { byCol = new Map(); OVA.set(col, byCol); }
    const qx = Math.round(rx * 2), qy = Math.round(ry * 2), key = qx * 4096 + qy * 16 + Math.round(alpha * 10);
    let r = byCol.get(key);
    if (!r) {
      const W = qx / 2, H = qy / 2, cw = Math.ceil(W * 2 * dpr) + 2, ch = Math.ceil(H * 2 * dpr) + 2;
      const n = pages.length, a = atlasAlloc(cw, ch);
      if (pages.length < n) return atlasEll(col, rx, ry, alpha, dpr);   // atlas was reset: start over
      const x = a.p.ctx;
      x.save(); x.globalAlpha = alpha; x.fillStyle = col;
      x.beginPath(); x.ellipse(a.r.sx + cw / 2, a.r.sy + ch / 2, W * dpr, H * dpr, 0, 0, TAU); x.fill(); x.restore();
      r = { c: a.r.pg, sx: a.r.sx, sy: a.r.sy, sw: cw, sh: ch, w: cw / dpr, h: ch / dpr };
      byCol.set(key, r);
    }
    return r;
  }
  // the elite crown, same idea (world box x -10..10, y -8..6 around its anchor)
  function atlasCrown(dpr) {
    if (dpr !== atlasDpr) { resetAtlas(); atlasDpr = dpr; }
    if (crownR) return crownR;
    const cw = Math.ceil(20 * dpr), ch = Math.ceil(14 * dpr), n = pages.length, a = atlasAlloc(cw, ch);
    if (pages.length < n) return atlasCrown(dpr);
    const x = a.p.ctx;
    x.save(); x.setTransform(dpr, 0, 0, dpr, a.r.sx + 10 * dpr, a.r.sy + 8 * dpr);
    x.fillStyle = '#ffd34d'; x.strokeStyle = OL; x.lineWidth = 1.8; x.lineJoin = 'round';
    x.beginPath(); x.moveTo(-7, 4); x.lineTo(-8, -4); x.lineTo(-3, 0); x.lineTo(0, -6); x.lineTo(3, 0); x.lineTo(8, -4); x.lineTo(7, 4); x.closePath(); x.fill(); x.stroke();
    x.restore();
    return (crownR = { c: a.r.pg, sx: a.r.sx, sy: a.r.sy, sw: cw, sh: ch, w: cw / dpr, h: ch / dpr });
  }

  // ------------------------------------------------------------------ digit atlas for damage numbers
  const DIG = {};
  let digLast = null;
  function digitAtlas(dpr) {
    if (digLast && digLast.k === dpr) return digLast;
    if (DIG[dpr]) return (digLast = DIG[dpr]);
    const fs = 17, cw = 18, ch = 26, c = mkCanvas(Math.ceil(cw * 11 * dpr), Math.ceil(ch * 3 * dpr)), x = c.getContext('2d');
    x.scale(dpr, dpr); x.font = `900 ${fs}px system-ui,-apple-system,"Segoe UI",Roboto,sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineJoin = 'round';
    const rows = [['#ffffff', OL], ['#ffd34d', '#5a1a00'], ['#ff6a6a', OL]];
    rows.forEach((r, j) => { for (let i = 0; i < 11; i++) { const s = i < 10 ? String(i) : '+'; x.lineWidth = 4; x.strokeStyle = r[1]; x.strokeText(s, i * cw + cw / 2, j * ch + ch / 2 + 1); x.fillStyle = r[0]; x.fillText(s, i * cw + cw / 2, j * ch + ch / 2 + 1); } });
    return (digLast = DIG[dpr] = { c, cw, ch, k: dpr, adv: 9.5 });
  }

  // ------------------------------------------------------------------ main
  function start(mainEl, opts, onFinish) {
    injectCSS();
    opts = opts || {};
    const reduced = !!(root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches);
    const R = HK.run.create(opts);
    R.recordEvents = true;
    const stage = opts.stage || R.stage || 'cul_de_sac';
    const pal = ((HK.art && HK.art.ARENAS && HK.art.ARENAS[stage]) || { palette: { ground: '#7cc95a' } }).palette;
    const heroId = opts.heroId || (R.hero && R.hero.id);

    const el = document.createElement('div');
    el.className = 'ru';
    el.innerHTML = `<canvas class="ru-cv"></canvas>
      <div class="ru-hud">
        <div class="ru-top"><div class="ru-lv">1</div><div class="ru-xp"><i></i></div><button class="ru-pause" aria-label="Pause"><b></b><b></b></button></div>
        <div class="ru-row"><div class="ru-pill">${UI_ICON.skull}<span class="ru-k">0</span></div><div class="ru-time">00:00</div><div class="ru-pill gold">${UI_ICON.coin}<span class="ru-g">0</span></div></div>
        <div class="ru-build"></div>
        <div class="ru-boss" hidden><b></b><div class="ru-bbar"><i></i></div></div>
      </div>
      <div class="ru-banner"></div>
      <div class="ru-hint"><div>${UI_ICON.hand}Drag anywhere to move</div></div>
      <div class="ru-stick"><b></b><i></i></div>
      <div class="ru-modal" hidden></div>`;
    mainEl.appendChild(el);
    const $ = (s) => el.querySelector(s);
    const cv = $('.ru-cv'), ctx = cv.getContext('2d', { alpha: false });
    const hud = { xpBox: $('.ru-xp'), lv: $('.ru-lv'), xp: $('.ru-xp i'), k: $('.ru-k'), g: $('.ru-g'), time: $('.ru-time'), build: $('.ru-build'), boss: $('.ru-boss'), bname: $('.ru-boss b'), bbar: $('.ru-bbar i') };
    const banner = $('.ru-banner'), hint = $('.ru-hint'), stick = $('.ru-stick'), knob = $('.ru-stick i'), arrow = $('.ru-stick b'), modal = $('.ru-modal');

    let vw = 390, vh = 700, dpr = 1, Z = 1, ww = 390, wh = 700; // Z = world zoom; ww/wh = view size in world units
    function resize() {
      const r = el.getBoundingClientRect();
      vw = Math.max(200, Math.round(r.width)); vh = Math.max(200, Math.round(r.height));
      dpr = Math.min(2, root.devicePixelRatio || 1);
      // zoom the world in on phones so the chibis read clearly (about 1.2x on a 390px-wide phone)
      Z = Math.max(1, Math.min(1.3, Math.min(vw / 325, vh / 650)));
      ww = vw / Z; wh = vh / Z;
      cv.width = Math.round(vw * dpr); cv.height = Math.round(vh * dpr);
      if (HK.run.setView) { try { HK.run.setView(R, ww, wh); } catch (e) { /* */ } }
      if (HK.art && HK.art.setPixelScale) { try { HK.art.setPixelScale(ctx, dpr * Z); } catch (e) { /* */ } }
    }
    resize();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(resize) : null;
    if (ro) ro.observe(el); else root.addEventListener('resize', resize);
    // build the ground chunks around the start position (and worldart's prop stamps) now, so frame 1 has no paint spike
    if (HK.worldart && HK.worldart.prewarm) {
      try { const h0 = R.hero; HK.worldart.prewarm(stage, h0.x - ww / 2, h0.y - wh / 2, ww, wh, dpr * Z); } catch (e) { /* optional */ }
    }

    if (HK.art && HK.art.setPixelScale) { try { HK.art.setPixelScale(ctx, dpr * Z); } catch (e) { /* optional */ } }
    // Horde = our own trimmed frame atlas (built from drawChar, then HK.art.clearCache() frees charart's copy).
    // Measured against HK.art.drawCharFast + charart's sprite cache at minute 8.5 (400 enemies, CPU x4, horde-only
    // frame incl. raster): atlas 29.6 ms/frame with ~30 MB of sprites, drawCharFast 35.3 ms/frame with ~38 MB.
    // Hero, bosses, summons and the boss marker use drawCharFast when it exists (positional, no options objects).
    const HASFAST = !!(HK.art && HK.art.drawCharFast && HK.art.ANIM);
    const ST_MOVE = HASFAST ? HK.art.ANIM.MOVE : 1, ST_IDLE = HASFAST ? HK.art.ANIM.IDLE : 0, ST_STUN = HASFAST ? HK.art.ANIM.STUN : 4;
    // Pre-build the horde's frames in small idle slices so new enemy types don't hitch mid-fight.
    const warmQ = [['pip', 30], ['imp', 30], ['drone', 30], ['skelly', 34], ['goo', 38], ['bot', 38]];
    try {
      const P = HK.run.stagePool && HK.run.stagePool(R.stageIndex || 0);
      if (P) { (P.common || []).forEach(c => warmQ.push([c.id, 44])); (P.rare || []).forEach(c => warmQ.push([c.id, 62])); }
    } catch (e) { /* optional */ }
    let warmTimer = 0, artBuilds = -1;
    // drop charart's sprite cache once the atlas has copied what it needs (hero/boss sheets rebuild on demand)
    function trimArt(minBytes) {
      if (!HK.art.clearCache) return;
      try { if (!minBytes || (HK.art.cacheStats && HK.art.cacheStats().bytes > minBytes)) { HK.art.clearCache(); artBuilds = atlasBuilds; } } catch (e) { /* optional */ }
    }
    const warmStep = () => {
      warmTimer = 0;
      if (!alive || !warmQ.length) return;
      const t0 = performance.now();
      while (warmQ.length && performance.now() - t0 < 6) {
        const [id, size] = warmQ.shift();
        try { enemyFrame(id, size < 20 ? 20 : Math.round(size / 4) * 4, 1, 0, dpr * Z); } catch (e) { /* skip */ }
      }
      if (warmQ.length) warmTimer = setTimeout(warmStep, 30);
      else trimArt(0);
    };
    warmTimer = setTimeout(warmStep, 60);

    // ---------------- state
    let raf = 0, last = 0, vt = 0, alive = true, paused = false, timeScale = 1, endShown = false, overT = -1;
    let pendT = -1, syncFlush = false, shakeT = 0, shakeMag = 0, hurtGlow = 0, levelGlow = 0;
    let lastHud = { lv: -1, xp: -1, k: -1, g: -1, s: -1, bossHp: -2, build: '' };
    const keys = {};
    const joy = { id: null, bx: 0, by: 0, x: 0, y: 0, dx: 0, dy: 0, on: false, kx: 0, ky: 0 };

    // ---------------- particles (struct of arrays, no per-frame allocation)
    const PMAX = reduced ? 160 : 520;
    const px = new Float32Array(PMAX), py = new Float32Array(PMAX), pvx = new Float32Array(PMAX), pvy = new Float32Array(PMAX),
      pl = new Float32Array(PMAX), pm = new Float32Array(PMAX), ps = new Float32Array(PMAX), pk = new Uint8Array(PMAX), pc = new Array(PMAX).fill('#fff');
    let pn = 0;
    function addP(kind, x, y, vx, vy, life, size, col) {
      let i = pn < PMAX ? pn++ : -1;
      if (i < 0) { let best = 0, bl = 1e9; for (let j = 0; j < PMAX; j++) { const r = pl[j]; if (r < bl) { bl = r; best = j; } } i = best; }
      px[i] = x; py[i] = y; pvx[i] = vx; pvy[i] = vy; pl[i] = life; pm[i] = life; ps[i] = size; pk[i] = kind; pc[i] = col;
    }
    // kinds: 0 puff (grey smoke), 1 spark (colored dot), 2 ring (expanding), 3 text-less star, 4 coin sparkle
    const COLCACHE = new Map();
    function charColor(id) {
      let c = COLCACHE.get(id);
      if (!c) { let l = null; try { l = HK.art.getLook(id); } catch (e) { /* */ } c = (l && (l.outfit || l.skin)) || '#c8c2d8'; COLCACHE.set(id, c); }
      return c;
    }
    function deathPuff(x, y, id, size) {
      const s = size || 34, col = charColor(id), n = reduced ? 2 : 4;
      for (let i = 0; i < n; i++) { const a = i / n * TAU + Math.random() * 0.6; addP(0, x + Math.cos(a) * s * 0.15, y - s * 0.35 + Math.sin(a) * s * 0.12, Math.cos(a) * 26, Math.sin(a) * 18 - 12, 0.38, s * (0.11 + Math.random() * 0.06), '#f2eefa'); }
      const m = reduced ? 2 : 5;
      for (let i = 0; i < m; i++) { const a = Math.random() * TAU, v = 60 + Math.random() * 90; addP(1, x, y - s * 0.35, Math.cos(a) * v, Math.sin(a) * v - 50, 0.5, 2.5 + Math.random() * 2, col); }
    }
    // ---------------- damage numbers (pool)
    const NMAX = 44;
    let numBudget = 0;   // new numbers allowed this frame (keeps aura-heavy builds readable)
    const nx = new Float32Array(NMAX), ny = new Float32Array(NMAX), nt = new Float32Array(NMAX), nv = new Int32Array(NMAX), nk = new Uint8Array(NMAX);
    let nHead = 0;
    function addNum(x, y, v, kind) {
      if (kind === 0) { if (numBudget <= 0) return; numBudget--; }
      const i = nHead; nHead = (nHead + 1) % NMAX; nx[i] = x + (Math.random() - 0.5) * 10; ny[i] = y; nt[i] = 0.001; nv[i] = Math.max(0, Math.round(v)); nk[i] = kind; }
    // floating word labels (few)
    const words = [];
    function addWord(x, y, text, col) { if (words.length > 8) words.shift(); words.push({ x, y, text, col, t: 0 }); }

    // ---------------- HUD
    let buildDirty = true, xpGlowT = 0, xpGlowOn = false;
    function updateHUD(force) {
      const h = R.hero;
      if (h.level !== lastHud.lv || force) { lastHud.lv = h.level; hud.lv.textContent = h.level; }
      const xpf = Math.max(0, Math.min(1, (h.xp || 0) / (h.xpNext || 1)));
      const xq = Math.round(xpf * 200);
      if (xq !== lastHud.xp || force) { lastHud.xp = xq; hud.xp.style.width = (xpf * 100).toFixed(1) + '%'; xpGlowT = 0.35; if (!xpGlowOn) { xpGlowOn = true; hud.xpBox.classList.add('glow'); } }
      else if (xpGlowOn && (xpGlowT -= 1 / 60) <= 0) { xpGlowOn = false; hud.xpBox.classList.remove('glow'); }
      const k = (R.stats && R.stats.kills) || h.kills || 0;
      if (k !== lastHud.k || force) { lastHud.k = k; hud.k.textContent = fmtNum(k); }
      const g = h.gold || 0;
      if (g !== lastHud.g || force) { lastHud.g = g; hud.g.textContent = fmtNum(g); }
      const s = Math.floor(R.t);
      if (s !== lastHud.s || force) { lastHud.s = s; hud.time.textContent = fmtTime(R.t); hud.time.classList.toggle('late', R.t >= 540); }
      const b = R.boss && R.boss.hp > 0 ? R.boss : null;
      const bh = b ? Math.round(100 * b.hp / (b.max || 1)) : -1;
      if (bh !== lastHud.bossHp || force) {
        if (b && lastHud.bossHp < 0) { let nm = b.name; if (!nm) { try { const c = HK.cards && HK.cards.byId(b.id); nm = c && c.name; } catch (e) { /* */ } } hud.bname.textContent = nm || 'BOSS'; }
        lastHud.bossHp = bh; hud.boss.hidden = !b; if (b) hud.bbar.style.width = Math.max(0, bh) + '%';
      }
      if (buildDirty || force) {
        buildDirty = false;
        let html = '';
        for (const w of R.weapons) html += `<span class="${isEvo(w.id) || w.evo ? 'evo' : ''}">${iconSVG(w.id, 22)}<em>${isEvo(w.id) || w.evo ? '★' : w.level}</em></span>`;
        if (R.passives && R.passives.length) { html += '<i class="ru-br"></i>'; for (const p of R.passives) html += `<span class="pas sm">${iconSVG(p.id, 18)}<em>${p.level}</em></span>`; }
        hud.build.innerHTML = html;
      }
    }

    // ---------------- banners
    let banTimer = 0;
    function showBanner(text, cls, small) {
      banner.innerHTML = `<div class="${cls || ''}">${esc(text)}${small ? `<small>${esc(small)}</small>` : ''}</div>`;
      clearTimeout(banTimer); banTimer = setTimeout(() => { banner.innerHTML = ''; }, 2700);
    }

    // ---------------- events
    function drainEvents() {
      numBudget = reduced ? 3 : 6;
      const evs = R.events;
      if (!evs || !evs.length) return;
      for (let i = 0; i < evs.length; i++) {
        const e = evs[i];
        switch (e.type) {
          case 'hit': if (e.dmg > 0) addNum(e.x, e.y, e.dmg, e.crit ? 1 : 0); break;
          case 'kill': deathPuff(e.x, e.y, e.id, e.size || (e.boss ? 100 : e.elite ? 62 : 36)); if (e.boss) { for (let k = 0; k < (reduced ? 1 : 3); k++) addP(2, e.x, e.y - 20, 0, 0, 0.6 + k * 0.2, 120 + k * 40, '#ffe48a'); kick(6, 0.3); } break;
          case 'levelup': levelGlow = 1; break;
          case 'pickup': onPickup(e); break;
          case 'bosswarn': showBanner('WARNING!', 'warn', (e.name || 'A boss') + ' is coming'); break;
          case 'bossspawn': showBanner(e.final ? 'FINAL BOSS!' : 'BOSS!', 'warn', e.name || ''); kick(5, 0.35); break;
          case 'boom': boom(e.x, e.y, e.r || 50); break;
          case 'herohit': hurtGlow = Math.min(1, hurtGlow + 0.55); kick(3.5, 0.16); if (e.dmg) addNum(R.hero.x, R.hero.y - 46, e.dmg, 2); break;
          case 'evolve': { const d = findDef(e.id); showBanner('EVOLVED!', 'evo', d ? d.name : ''); break; }
          case 'swarm': case 'wave': case 'event': case 'special': if (e.text || e.name) showBanner(e.text || e.name, '', e.sub || ''); break;
          case 'revive': showBanner('Back from the dead!', 'evo', 'Revive used'); addP(2, R.hero.x, R.hero.y - 10, 0, 0, 0.7, 160, '#bff0ff'); break;
          case 'chest': break;
          default: break;
        }
      }
      evs.length = 0;
    }
    function onPickup(e) {
      const h = R.hero, x = e.x != null ? e.x : h.x, y = e.y != null ? e.y : h.y;
      switch (e.kind) {
        case 'magnet': addWord(h.x, h.y - 60, 'MAGNET!', '#ff8a8a'); break;
        case 'heal': addWord(h.x, h.y - 60, '+HP', '#8dff9a'); for (let k = 0; k < (reduced ? 2 : 8); k++) addP(1, h.x + (Math.random() - 0.5) * 30, h.y - 10, 0, -40 - Math.random() * 40, 0.7, 3, '#8dff9a'); break;
        case 'bomb': addP(2, h.x, h.y - 10, 0, 0, 0.55, Math.max(ww, wh) * 0.75, '#ffffff'); kick(7, 0.35); addWord(h.x, h.y - 60, 'KABOOM!', '#ffd34d'); break;
        case 'coin': if (e.v > 1) addWord(x, y - 24, '+' + e.v, '#ffd34d'); for (let k = 0; k < (reduced ? 1 : 4); k++) addP(4, x, y - 6, (Math.random() - 0.5) * 60, -60 - Math.random() * 40, 0.5, 3, '#ffd34d'); break;
        default: break;
      }
    }
    function boom(x, y, r) {
      addP(2, x, y, 0, 0, 0.35, r * 1.1, '#ffe48a');
      const n = reduced ? 2 : 6;
      for (let i = 0; i < n; i++) { const a = i / n * TAU + Math.random() * 0.5; addP(0, x + Math.cos(a) * r * 0.3, y + Math.sin(a) * r * 0.2, Math.cos(a) * r * 0.9, Math.sin(a) * r * 0.6, 0.45, r * 0.22, i % 2 ? '#fff1c8' : '#ffd08a'); }
      if (r > 60) kick(2.5, 0.12);
    }
    function burst(x, y, col) {
      addP(2, x, y + 20, 0, 0, 0.45, 90, col);
      const n = reduced ? 4 : 14;
      for (let k = 0; k < n; k++) { const a = k / n * TAU; addP(1, x, y, Math.cos(a) * 150, Math.sin(a) * 150 - 40, 0.45, 4, k % 2 ? '#ffffff' : col); }
    }
    function kick(mag, t) { if (reduced) return; shakeMag = Math.max(shakeMag, mag); shakeT = Math.max(shakeT, t); }

    // ---------------- input: floating joystick
    const RAD = 50;
    function stickPos() {
      stick.style.transform = `translate(${joy.bx}px,${joy.by}px)`; knob.style.transform = `translate(${joy.kx}px,${joy.ky}px)`;
      const on = joy.dx !== 0 || joy.dy !== 0;
      stick.classList.toggle('dir', on);
      if (on) arrow.style.transform = `rotate(${Math.atan2(joy.ky, joy.kx)}rad) translateX(82px)`;
    }
    function onDown(ev) {
      if (!alive || paused || !modal.hidden || endShown) return;
      if (ev.target.closest && ev.target.closest('button')) return;
      if (joy.id !== null) return;
      const r = el.getBoundingClientRect(), x = ev.clientX - r.left, y = ev.clientY - r.top;
      if (y < Math.min(110, vh * 0.15)) return;
      joy.id = ev.pointerId; joy.bx = x; joy.by = y; joy.kx = 0; joy.ky = 0; joy.dx = 0; joy.dy = 0; joy.on = true;
      try { el.setPointerCapture(ev.pointerId); } catch (e) { /* */ }
      stick.classList.add('on'); stickPos();
      if (hint) hint.style.opacity = '0';
      ev.preventDefault();
    }
    function onMove(ev) {
      if (ev.pointerId !== joy.id) return;
      const r = el.getBoundingClientRect(), x = ev.clientX - r.left, y = ev.clientY - r.top;
      let dx = x - joy.bx, dy = y - joy.by; const d = Math.hypot(dx, dy);
      if (d > RAD) { const k = (d - RAD) / d; joy.bx += dx * k; joy.by += dy * k; dx = x - joy.bx; dy = y - joy.by; }
      joy.kx = dx; joy.ky = dy;
      const m = Math.hypot(dx, dy) / RAD;
      if (m < 0.12) { joy.dx = 0; joy.dy = 0; } else { const n = Math.min(1, (m - 0.12) / 0.7) / (m || 1); joy.dx = dx / RAD * n; joy.dy = dy / RAD * n; }
      stickPos();
      ev.preventDefault();
    }
    function onUp(ev) {
      if (ev.pointerId !== joy.id) return;
      releaseJoy();
    }
    function releaseJoy() { joy.id = null; joy.on = false; joy.dx = 0; joy.dy = 0; stick.classList.remove('on'); }
    function onKey(ev, down) {
      const k = ev.key;
      if (down && (k === 'Escape' || k === 'p' || k === 'P')) { if (!endShown && modal.hidden) openPause(); else if (paused && modalKind === 'pause') closePause(); return; }
      keys[k.toLowerCase()] = down;
    }
    const kd = (e) => onKey(e, true), ku = (e) => onKey(e, false);
    el.addEventListener('pointerdown', onDown);
    el.addEventListener('pointermove', onMove);
    el.addEventListener('pointerup', onUp);
    el.addEventListener('pointercancel', onUp);
    el.addEventListener('contextmenu', (e) => e.preventDefault());
    root.addEventListener('keydown', kd); root.addEventListener('keyup', ku);
    const onVis = () => { if (document.hidden && alive && !endShown && modal.hidden) openPause(); };
    document.addEventListener('visibilitychange', onVis);
    const blur = () => { for (const k in keys) keys[k] = false; releaseJoy(); };
    root.addEventListener('blur', blur);
    $('.ru-pause').addEventListener('click', () => { if (!endShown && modal.hidden) openPause(); });

    const mv = { x: 0, y: 0 };
    function moveVec() {
      let x = joy.dx, y = joy.dy;
      const kx = (keys.arrowright || keys.d ? 1 : 0) - (keys.arrowleft || keys.a ? 1 : 0), ky = (keys.arrowdown || keys.s ? 1 : 0) - (keys.arrowup || keys.w ? 1 : 0);
      if (kx || ky) { const m = Math.hypot(kx, ky); x = kx / m; y = ky / m; }
      mv.x = x; mv.y = y;
      return mv;
    }

    // ---------------- modals
    let modalKind = null, pickLock = 0;
    function cardHTML(c, i) {
      const type = c.type || 'weapon';
      const id = c.id;
      const lv = c.level || 1;
      let tag;
      if (type === 'evolve') tag = '<span class="ru-tag">EVOLUTION!</span>';
      else if (type === 'heal' || type === 'gold') tag = '<span class="ru-tag">BONUS</span>';
      else if (lv <= 1) tag = '<span class="ru-tag new">NEW!</span>';
      else tag = `<span class="ru-tag">Lv ${lv - 1} → ${lv}</span>`;
      const mx = (type === 'weapon' || type === 'passive') ? maxLv(id) : 0;
      let pips = '';
      if (mx) { pips = '<div class="ru-pips">'; for (let k = 1; k <= mx; k++) pips += `<i class="${k <= lv ? 'on' : ''}"></i>`; pips += '</div>'; }
      const d = findDef(id);
      const desc = c.desc || (d && d.desc) || '';
      const name = c.name || (d && d.name) || id;
      return `<button class="ru-card ${type} locked" data-i="${i}"><div class="ru-ic">${iconSVG(type === 'heal' || type === 'gold' ? type : id, 60, c.icon)}</div>` +
        `<div class="ru-ct"><div class="ru-cn">${esc(name)}</div>${tag}<div class="ru-cd">${esc(desc)}</div>${pips}</div></button>`;
    }
    function lockCards(ms) {
      clearTimeout(pickLock);
      pickLock = setTimeout(() => { modal.querySelectorAll('.ru-card').forEach(b => b.classList.remove('locked')); }, ms);
    }
    function openLevelUp() {
      modalKind = 'levelup'; releaseJoy(); if (hint) hint.style.opacity = '0';
      const ch = R.choices || [];
      let strip = '';
      for (const w of R.weapons) strip += `<span class="${isEvo(w.id) || w.evo ? 'evo' : ''}">${iconSVG(w.id, 22)}<em>${isEvo(w.id) || w.evo ? '★' : w.level}</em></span>`;
      for (const p of R.passives || []) strip += `<span class="pas">${iconSVG(p.id, 22)}<em>${p.level}</em></span>`;
      modal.innerHTML = `<div class="ru-h blue">LEVEL UP!</div><div class="ru-sub">Level ${R.hero.level} · pick one</div><div class="ru-cards">${ch.map(cardHTML).join('')}</div>` +
        (strip ? `<div class="ru-build ru-mbuild">${strip}</div>` : '');
      modal.hidden = false;
      lockCards(reduced ? 250 : 420);
      modal.querySelectorAll('.ru-card').forEach(b => b.addEventListener('click', () => pick(+b.dataset.i)));
    }
    function pick(i) {
      if (!modalKind) return;
      modalKind = null; modal.hidden = true; modal.innerHTML = '';
      try { HK.run.choose(R, i); } catch (e) { R.pending = null; }
      buildDirty = true;
      last = performance.now();
      updateHUD(true);
    }
    function openChest() {
      modalKind = 'chest'; releaseJoy(); if (hint) hint.style.opacity = '0';
      const ch = R.choices || [];
      const multiPick = R.chestPick === true;     // engine may ask to pick one; default: all granted on collect
      const evo = ch.some(c => c.type === 'evolve');
      modal.innerHTML = `<div class="ru-h">${evo ? 'EVOLUTION!' : 'TREASURE!'}</div><div class="ru-sub">${multiPick ? 'Pick one' : 'Tap to open'}</div>
        <div class="ru-chest">${chestSVG()}</div>
        <div class="ru-reveal"><div class="ru-cards">${ch.map(cardHTML).join('')}</div></div>
        <div class="ru-reveal" style="max-width:420px">${multiPick ? '' : '<button class="ru-btn yellow" data-collect>Collect!</button>'}</div>`;
      modal.hidden = false;
      const chest = modal.querySelector('.ru-chest'), rev = modal.querySelectorAll('.ru-reveal');
      let opened = false;
      const open = () => {
        if (opened) return; opened = true;
        chest.classList.add('open');
        modal.querySelector('.ru-sub').textContent = multiPick ? 'Pick one' : (ch.length > 1 ? 'All yours!' : 'All yours!');
        setTimeout(() => { rev.forEach(r => r.classList.add('on')); lockCards(reduced ? 150 : 300); }, reduced ? 60 : 450);
      };
      chest.addEventListener('click', open);
      setTimeout(open, reduced ? 100 : 700);
      modal.querySelectorAll('.ru-card').forEach(b => b.addEventListener('click', () => { if (!opened) return; if (multiPick) pick(+b.dataset.i); }));
      const col = modal.querySelector('[data-collect]');
      if (col) col.addEventListener('click', () => { if (!opened) return; pick(0); });
    }
    function buildListHTML(withDmg) {
      let html = '';
      if (R.weapons.length) {
        html += '<div class="ru-sec">Weapons</div><div class="ru-list">';
        for (const w of R.weapons) {
          const d = findDef(w.id), mx = maxLv(w.id), evo = isEvo(w.id) || w.evo;
          let pips = '<span class="ru-pips">'; if (!evo) for (let k = 1; k <= mx; k++) pips += `<i class="${k <= w.level ? 'on' : ''}"></i>`; pips += '</span>';
          const dmg = w.dmgDealt != null ? w.dmgDealt : ((R.stats && R.stats.dmgByWeapon && R.stats.dmgByWeapon[w.id]) || 0);
          html += `<div class="ru-li"><span class="ru-ic">${iconSVG(w.id, 32)}</span><b>${esc(d ? d.name : w.id)}<small>${evo ? 'Evolved ★' : 'Lv ' + w.level}${withDmg ? ' · ' + fmtNum(dmg) + ' dmg' : ''}</small></b>${pips}</div>`;
        }
        html += '</div>';
      }
      if (R.passives && R.passives.length) {
        html += '<div class="ru-sec">Passives</div><div class="ru-list">';
        for (const p of R.passives) {
          const d = findDef(p.id), mx = maxLv(p.id);
          let pips = '<span class="ru-pips">'; for (let k = 1; k <= mx; k++) pips += `<i class="${k <= p.level ? 'on' : ''}"></i>`; pips += '</span>';
          html += `<div class="ru-li"><span class="ru-ic">${iconSVG(p.id, 32)}</span><b>${esc(d ? d.name : p.id)}<small>${esc(d ? d.desc : '')}</small></b>${pips}</div>`;
        }
        html += '</div>';
      }
      return html;
    }
    function openPause() {
      if (endShown || R.over) return;
      paused = true; modalKind = 'pause'; releaseJoy();
      modal.innerHTML = `<div class="ru-h">PAUSED</div><div class="ru-sub">${fmtTime(R.t)} survived · ${fmtNum((R.stats && R.stats.kills) || 0)} defeated</div>
        <div class="ru-panel" style="max-height:52vh;overflow-y:auto;padding-top:6px">${buildListHTML(true) || '<div class="ru-sub">No gear yet.</div>'}</div>
        <div style="width:100%;max-width:420px;display:flex;flex-direction:column;gap:12px;margin-top:6px">
          <button class="ru-btn yellow" data-resume style="min-height:58px;font-size:22px">Resume</button>
          <button class="ru-btn red" data-quit>Give up</button><div class="ru-confirm"></div></div>`;
      modal.hidden = false;
      modal.querySelector('[data-resume]').addEventListener('click', closePause);
      let armed = false;
      const q = modal.querySelector('[data-quit]'), conf = modal.querySelector('.ru-confirm');
      q.addEventListener('click', () => {
        if (!armed) { armed = true; q.textContent = 'Really give up?'; conf.textContent = 'You keep the gold you picked up.'; return; }
        giveUp();
      });
    }
    function closePause() { paused = false; modalKind = null; modal.hidden = true; modal.innerHTML = ''; last = performance.now(); }
    function giveUp() {
      paused = false; modalKind = null; modal.hidden = true; modal.innerHTML = '';
      if (HK.run.giveUp) { try { HK.run.giveUp(R); } catch (e) { /* */ } }
      if (!R.over) { R.over = true; R.won = false; R.quit = true; }
      if (!R.result) R.result = makeResult();
      R.result.quit = true;
      overT = 0.9;
    }
    function makeResult() {
      const h = R.hero;
      return { won: !!R.won, time: R.t, kills: (R.stats && R.stats.kills) || h.kills || 0, level: h.level, gold: h.gold || 0, stage, heroId,
        weapons: R.weapons.map(w => ({ id: w.id, level: w.level, evo: !!w.evo, dmg: Math.round(w.dmgDealt || ((R.stats && R.stats.dmgByWeapon && R.stats.dmgByWeapon[w.id]) || 0)) })) };
    }
    function showEnd() {
      endShown = true; releaseJoy();
      clearTimeout(banTimer); banner.innerHTML = ''; if (hint) hint.style.opacity = '0';
      const res = R.result || (R.result = makeResult());
      const won = !!res.won;
      const ws = (res.weapons && res.weapons.length ? res.weapons : R.weapons.map(w => ({ id: w.id, level: w.level, dmg: w.dmgDealt || 0 })))
        .map(w => ({ id: w.id, level: w.level, dmg: w.dmg != null ? w.dmg : (w.dmgDealt || 0) })).sort((a, b) => b.dmg - a.dmg);
      const top = Math.max(1, ...ws.map(w => w.dmg));
      let rows = '';
      for (const w of ws) { const d = findDef(w.id); rows += `<div class="ru-dmg"><span class="ru-ic">${iconSVG(w.id, 28)}</span><div><b><span>${esc(d ? d.name : w.id)} <small style="color:#aab0cc">Lv ${w.level}</small></span><em>${fmtNum(w.dmg)}</em></b><i style="width:${Math.max(3, 100 * w.dmg / top).toFixed(1)}%"></i></div></div>`; }
      let heroSvg = '';
      try { heroSvg = HK.art.charSVG(heroId, 130); } catch (e) { heroSvg = ''; }
      modalKind = 'end';
      modal.innerHTML = `<div class="ru-h ${won ? '' : 'red'}">${won ? 'Stage clear!' : (res.quit ? 'You bailed!' : 'You fell!')}</div>
        <div class="ru-sub">${won ? 'The horde is history. Snacks for everyone.' : (res.quit ? 'Strategic retreat. Very brave. Very fast.' : 'Knocked out, but the gold is yours.')}</div>
        <div class="ru-hero ${won ? '' : 'ko'}">${heroSvg}</div>
        <div class="ru-panel" style="max-height:46vh;overflow-y:auto">
          <div class="ru-stats"><div class="ru-stat"><small>Survived</small><b>${fmtTime(res.time)}</b></div><div class="ru-stat"><small>Defeated</small><b data-count="${Math.round(res.kills || 0)}">${fmtNum(res.kills)}</b></div>
          <div class="ru-stat"><small>Level</small><b>${res.level || 1}</b></div><div class="ru-stat gold"><small>Gold earned</small><b data-count="${Math.round(res.gold || 0)}">${fmtNum(res.gold)}</b></div></div>
          ${rows ? '<div class="ru-sec">Damage by weapon</div>' + rows : ''}</div>
        <div style="width:100%;max-width:420px;margin-top:4px"><button class="ru-btn yellow" data-cont style="min-height:58px;font-size:22px">Continue</button></div>`;
      modal.hidden = false;
      modal.querySelector('[data-cont]').addEventListener('click', () => { const r = res; stop(); if (onFinish) onFinish(r); });
      if (!reduced) {
        const els = modal.querySelectorAll('[data-count]'), t0 = performance.now();
        els.forEach(b => { b.textContent = '0'; });
        const tick = () => {
          if (!alive) return;
          const q = Math.min(1, (performance.now() - t0) / 900), e = 1 - Math.pow(1 - q, 3);
          els.forEach(b => { b.textContent = fmtNum(Math.round(+b.dataset.count * e)); });
          if (q < 1) requestAnimationFrame(tick);
        };
        setTimeout(() => requestAnimationFrame(tick), 250);
      }
    }

    // ---------------- render
    const vis = [];
    const byY = (a, b) => (a.y < b.y ? -1 : a.y > b.y ? 1 : 0);
    const GROUND_KINDS = { zone: 1, aura: 1, mine: 1, nova: 1, puddle: 1 };

    function drawGround(camX, camY) {
      const wa = HK.worldart;
      if (wa && wa.drawGround) {
        const k = dpr * Z;
        ctx.setTransform(k, 0, 0, k, 0, 0);
        let ok = true;
        try { wa.drawGround(ctx, stage, camX, camY, ww, wh); } catch (e) { ok = false; }
        ctx.setTransform(k, 0, 0, k, -camX * k, -camY * k);
        if (ok) return;
      }
      const p = groundPattern(ctx, stage);
      ctx.save();
      ctx.fillStyle = pal.ground || '#7cc95a'; ctx.fillRect(camX, camY, ww, wh);
      ctx.fillStyle = p; ctx.fillRect(camX, camY, ww, wh);
      ctx.restore();
    }

    function drawShotFallback(s, t) {
      const k = s.kind, x = s.x, y = s.y, r = s.r || 8, st = s.t || 0, life = s.life || 1;
      const col = s.color || KIND_COL[k] || '#fff';
      ctx.lineJoin = 'round'; ctx.lineCap = 'round';
      switch (k) {
        case 'aura': {
          ctx.globalAlpha = 0.16; ctx.fillStyle = col; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
          ctx.globalAlpha = 0.55; ctx.lineWidth = 3; ctx.strokeStyle = col; ctx.setLineDash([10, 8]); ctx.lineDashOffset = -t * 30; ctx.stroke(); ctx.setLineDash([]);
          ctx.globalAlpha = 1; break;
        }
        case 'zone': case 'puddle': {
          const f = Math.min(1, st / 0.2) * Math.min(1, (life - st) / 0.4 + 0.15);
          ctx.globalAlpha = 0.5 * f; ctx.fillStyle = s.fire ? '#ff6a2b' : col; ctx.beginPath(); ctx.ellipse(x, y, r, r * 0.66, 0, 0, TAU); ctx.fill();
          ctx.globalAlpha = 0.85 * f; ctx.lineWidth = 2.5; ctx.strokeStyle = OL; ctx.stroke();
          ctx.fillStyle = '#ffffff'; ctx.globalAlpha = 0.35 * f; ctx.beginPath(); ctx.ellipse(x - r * 0.3, y - r * 0.2, r * 0.25, r * 0.12, 0, 0, TAU); ctx.fill();
          ctx.globalAlpha = 1; break;
        }
        case 'nova': {
          const f = 1 - Math.min(1, r / (s.maxR || r || 1));
          ctx.globalAlpha = 0.3 + 0.6 * f; ctx.lineWidth = 9; ctx.strokeStyle = col; ctx.beginPath(); ctx.ellipse(x, y, r, r * 0.78, 0, 0, TAU); ctx.stroke();
          ctx.lineWidth = 3; ctx.strokeStyle = '#ffffff'; ctx.stroke(); ctx.globalAlpha = 1; break;
        }
        case 'mine': {
          ctx.fillStyle = 'rgba(0,0,0,.25)'; ctx.beginPath(); ctx.ellipse(x, y + 4, 11, 4, 0, 0, TAU); ctx.fill();
          ctx.save(); ctx.translate(x, y); ctx.fillStyle = col; ctx.strokeStyle = OL; ctx.lineWidth = 2;
          ctx.beginPath(); ctx.moveTo(-10, 2); ctx.bezierCurveTo(-4, 6, 6, 4, 11, -4); ctx.bezierCurveTo(6, 0, -2, 0, -9, -2); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.restore(); break;
        }
        case 'chain': {
          const pts = s.pts, n = s.n || 0; if (!pts || n < 2) break;
          const f = 1 - Math.min(1, st / life);
          for (let pass = 0; pass < 2; pass++) {
            ctx.globalAlpha = pass ? f : 0.5 * f; ctx.lineWidth = pass ? 2.5 : 7; ctx.strokeStyle = pass ? '#ffffff' : col;
            ctx.beginPath(); ctx.moveTo(pts[0], pts[1] - 18);
            for (let i = 1; i < n; i++) {
              const ax = pts[i * 2 - 2], ay = pts[i * 2 - 1] - (i === 1 ? 18 : 12), bx = pts[i * 2], by = pts[i * 2 + 1] - 12, dx = bx - ax, dy = by - ay, L = Math.hypot(dx, dy) || 1, nxv = -dy / L, nyv = dx / L;
              for (let j = 1; j < 4; j++) { const q = j / 4, o = ((((i * 7 + j * 13) ^ Math.floor(t * 24)) % 7) - 3) * 3; ctx.lineTo(ax + dx * q + nxv * o, ay + dy * q + nyv * o); }
              ctx.lineTo(bx, by);
            }
            ctx.stroke();
          }
          ctx.globalAlpha = 1; break;
        }
        case 'beam': case 'whip': {
          const a = s.ang || 0, len = s.len || 120, w = Math.max(4, (s.wid || 14) / 2);
          const f = k === 'whip' ? 1 - Math.min(1, st / life) : Math.min(1, (life - st) / 0.15 + 0.1);
          ctx.save(); ctx.translate(x, y - 16); ctx.rotate(a);
          if (k === 'whip') {
            ctx.globalAlpha = 0.9 * f; ctx.fillStyle = '#ffffff'; ctx.strokeStyle = OL; ctx.lineWidth = 2.5;
            ctx.beginPath(); ctx.moveTo(10, -3); ctx.quadraticCurveTo(len * 0.55, -w * 2, len, -w * 0.2); ctx.quadraticCurveTo(len * 0.55, -w * 0.6, 10, 5); ctx.closePath(); ctx.fill(); ctx.stroke();
            ctx.globalAlpha = 0.7 * f; ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(16, -1); ctx.quadraticCurveTo(len * 0.55, -w * 1.5, len * 0.9, -w * 0.3); ctx.quadraticCurveTo(len * 0.55, -w * 0.7, 16, 3); ctx.closePath(); ctx.fill();
          } else {
            ctx.globalAlpha = 0.3 * f; ctx.fillStyle = col; ctx.beginPath(); ctx.roundRect(0, -w, len, w * 2, w); ctx.fill();
            ctx.globalAlpha = f; ctx.beginPath(); ctx.roundRect(0, -w * 0.45, len, w * 0.9, w * 0.45); ctx.fill();
            ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.roundRect(0, -w * 0.18, len, w * 0.36, w * 0.18); ctx.fill();
          }
          ctx.restore(); ctx.globalAlpha = 1; break;
        }
        case 'lob': {
          const hgt = s.z || 0;
          ctx.fillStyle = 'rgba(0,0,0,.25)'; ctx.beginPath(); ctx.ellipse(x, y + 4, 10 - Math.min(5, hgt / 20), 4, 0, 0, TAU); ctx.fill();
          ctx.save(); ctx.translate(x, y - hgt - 8); ctx.rotate(t * 8);
          ctx.fillStyle = col; ctx.strokeStyle = OL; ctx.lineWidth = 2; ctx.beginPath(); ctx.roundRect(-8, -10, 16, 20, 4); ctx.fill(); ctx.stroke();
          ctx.beginPath(); ctx.moveTo(-8, -3); ctx.lineTo(8, -3); ctx.moveTo(-8, 4); ctx.lineTo(8, 4); ctx.stroke(); ctx.restore(); break;
        }
        case 'rain': {
          const z = s.z || 0, q = 1 - Math.min(1, z / 240);
          ctx.globalAlpha = 0.18 + q * 0.3; ctx.fillStyle = '#000'; ctx.beginPath(); ctx.ellipse(x, y, r * (0.3 + q * 0.5), r * 0.25 * (0.3 + q * 0.5), 0, 0, TAU); ctx.fill(); ctx.globalAlpha = 1;
          const hy = y - z - 10;
          ctx.save(); ctx.translate(x, hy); ctx.rotate(t * 3);
          ctx.fillStyle = col; ctx.strokeStyle = OL; ctx.lineWidth = 2.2;
          ctx.beginPath(); ctx.moveTo(0, -12); ctx.lineTo(11, 9); ctx.lineTo(-11, 9); ctx.closePath(); ctx.fill(); ctx.stroke();
          ctx.restore(); break;
        }
        case 'summon': {
          try {
            if (HASFAST) HK.art.drawCharFast(ctx, 'pip', x, y, 30, 'p', t + (s.i || 0) * 0.3, 0, s.ang > 1 ? -1 : 1, ST_MOVE, dpr * Z);
            else HK.art.drawChar(ctx, 'pip', x, y, 30, { side: 'p', t: t + (s.i || 0) * 0.3, moving: true, face: s.ang > 1 ? -1 : 1 });
          } catch (err) { /* art error */ }
          break;
        }
        case 'orbit': {
          ctx.save(); ctx.translate(x, y);
          ctx.fillStyle = 'rgba(0,0,0,.22)'; ctx.beginPath(); ctx.ellipse(2, 14, 11, 4, 0, 0, TAU); ctx.fill();
          ctx.fillStyle = '#ffffff'; ctx.strokeStyle = OL; ctx.lineWidth = 2.2; ctx.beginPath(); ctx.moveTo(-12, -2); ctx.quadraticCurveTo(0, 18, 12, -2); ctx.closePath(); ctx.fill(); ctx.stroke();
          ctx.fillStyle = col; ctx.beginPath(); ctx.ellipse(0, -2, 12, 4, 0, 0, TAU); ctx.fill(); ctx.stroke();
          ctx.restore(); break;
        }
        case 'boomerang': {
          ctx.save(); ctx.translate(x, y - 10); ctx.rotate(t * 14);
          ctx.fillStyle = '#e6ecf3'; ctx.strokeStyle = OL; ctx.lineWidth = 2.2;
          ctx.beginPath(); ctx.roundRect(-11, -3, 22, 6, 3); ctx.fill(); ctx.stroke();
          ctx.beginPath(); ctx.arc(-12, 0, 5.5, 0.6, TAU - 0.6); ctx.fill(); ctx.stroke(); ctx.beginPath(); ctx.arc(12, 0, 5.5, Math.PI + 0.6, Math.PI - 0.6 + TAU); ctx.fill(); ctx.stroke();
          ctx.restore(); break;
        }
        case 'eshot': {
          ctx.globalAlpha = 0.35; ctx.fillStyle = '#ff3d6a'; ctx.beginPath(); ctx.arc(x, y - 10, r + 5, 0, TAU); ctx.fill(); ctx.globalAlpha = 1;
          ctx.fillStyle = '#b02a5a'; ctx.strokeStyle = OL; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x, y - 10, r, 0, TAU); ctx.fill(); ctx.stroke();
          ctx.fillStyle = '#ffb0c8'; ctx.beginPath(); ctx.arc(x - r * 0.3, y - 10 - r * 0.3, r * 0.3, 0, TAU); ctx.fill();
          break;
        }
        default: { // projectile / spread / unknown
          const a = Math.atan2(s.vy || 0, s.vx || 1);
          ctx.save(); ctx.translate(x, y - 12); ctx.rotate(a);
          ctx.globalAlpha = 0.4; ctx.strokeStyle = col; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(-16, 0); ctx.lineTo(0, 0); ctx.stroke(); ctx.globalAlpha = 1;
          ctx.fillStyle = col; ctx.strokeStyle = OL; ctx.lineWidth = 1.8; ctx.beginPath(); ctx.ellipse(0, 0, Math.max(5, r * 0.8), Math.max(4, r * 0.6), 0, 0, TAU); ctx.fill(); ctx.stroke();
          ctx.fillStyle = '#fff'; ctx.globalAlpha = 0.7; ctx.beginPath(); ctx.ellipse(-1, -1.5, 2.2, 1.2, 0, 0, TAU); ctx.fill(); ctx.globalAlpha = 1;
          ctx.restore();
        }
      }
    }
    function drawFx(f) {
      if (HK.worldart && HK.worldart.drawFx) { try { HK.worldart.drawFx(ctx, f, vt); ctx.globalAlpha = 1; return; } catch (e) { /* fall back */ } }
      if (f.kind === 'dash') {
        const q = Math.min(1, (f.t || 0) / (f.life || 1)), w = Math.max(16, f.w || 40), len = f.len || 200;
        ctx.save(); ctx.translate(f.x, f.y); ctx.rotate(f.ang || 0);
        ctx.globalAlpha = 0.22; ctx.fillStyle = '#ff3d4a'; ctx.beginPath(); ctx.roundRect(0, -w / 2, len, w, w / 2); ctx.fill();
        ctx.globalAlpha = 0.4; ctx.beginPath(); ctx.roundRect(0, -w / 2, len * q, w, w / 2); ctx.fill();
        ctx.globalAlpha = 0.85; ctx.strokeStyle = '#ff3d4a'; ctx.lineWidth = 2.5; ctx.setLineDash([10, 8]); ctx.beginPath(); ctx.roundRect(0, -w / 2, len, w, w / 2); ctx.stroke(); ctx.setLineDash([]);
        ctx.fillStyle = '#fff'; ctx.globalAlpha = 0.8;
        for (let i = 1; i < 4; i++) { const cx = len * i / 4; ctx.beginPath(); ctx.moveTo(cx - 6, -8); ctx.lineTo(cx + 4, 0); ctx.lineTo(cx - 6, 8); ctx.lineTo(cx - 2, 0); ctx.closePath(); ctx.fill(); }
        ctx.restore(); ctx.globalAlpha = 1;
      }
    }
    function drawShot(s, t) {
      if (s.delay > 0 || s.t > s.life) return;
      const wa = HK.worldart;
      if (wa && wa.drawShot) {
        try { wa.drawShot(ctx, s, s.x, s.y, t); } catch (e) { drawShotFallback(s, t); }
        ctx.globalAlpha = 1;
      } else drawShotFallback(s, t);
    }

    let waOk = true;   // a throwing worldart gem/pickup painter falls back to the built-in sprites for the rest of the run
    function drawGem(g, t) {
      const wa = HK.worldart;
      if (wa && wa.drawGem && waOk) { try { wa.drawGem(ctx, g.x, g.y, g.size || 1, t); return; } catch (e) { waOk = false; } }
      const sp = gemSprite(g.size || 1, dpr), b = Math.sin(t * 4 + g.x * 0.05) * 1.5;
      ctx.drawImage(sp.c, g.x - sp.S / 2, g.y - sp.S / 2 - 3 + b, sp.S, sp.S);
    }
    function drawPickup(p, t) {
      const wa = HK.worldart;
      if (wa && wa.drawPickup && waOk) { try { wa.drawPickup(ctx, p.kind, p.x, p.y, t); return; } catch (e) { waOk = false; } }
      const sp = pickupSprite(p.kind, dpr), b = Math.sin(t * 3 + p.x) * 2.5;
      ctx.fillStyle = 'rgba(0,0,0,.22)'; ctx.beginPath(); ctx.ellipse(p.x, p.y + sp.S * 0.35, sp.S * 0.32, sp.S * 0.11, 0, 0, TAU); ctx.fill();
      if (p.kind === 'chest') { ctx.globalAlpha = 0.35 + 0.15 * Math.sin(t * 3); ctx.fillStyle = '#ffe48a'; ctx.beginPath(); ctx.arc(p.x, p.y - 4, 30, 0, TAU); ctx.fill(); ctx.globalAlpha = 1; }
      ctx.drawImage(sp.c, p.x - sp.S / 2, p.y - sp.S / 2 - 4 + b, sp.S, sp.S);
    }

    // overlays (elite glow, crown, boss aura) are sprites in the same atlas pages as the horde, alpha baked in: one 1:1
    // drawImage from the texture already bound, no paths, no strings, no state changes
    function ellA(col, x, y, rx, ry, alpha, k) {
      const r = atlasEll(col, rx, ry, alpha, k);
      ctx.drawImage(r.c, r.sx, r.sy, r.sw, r.sh, x - r.w / 2, y - r.h / 2, r.w, r.h);
    }
    // Ground marks under the whole horde, drawn before it: every slowed enemy's sticky puddle goes into ONE path and one
    // fill (the per-draw cost, not the pixels, dominated: 400 separate overlays cost ~11 ms/frame at CPU x4), and
    // overlapping puddles merge into one goo pool. Elite glows (few) are atlas sprites.
    function drawGroundMarks(k) {
      let ns = 0;
      ctx.beginPath();
      for (let i = 0; i < vis.length; i++) {
        const e = vis[i], size = e.size || (e.r || 12) * 3;
        if (e.boss || size > 88) continue;
        const cy = e.y + size * 0.1;
        if (e.elite) ellA(e.tint || '#ffd34d', e.x, cy, size * 0.4, size * 0.13, 0.5, k);
        if (e.slowT > 0) { const rx = size * 0.48; ctx.moveTo(e.x + rx, cy); ctx.ellipse(e.x, cy, rx, size * 0.17, 0, 0, TAU); ns++; }
      }
      if (ns) { ctx.globalAlpha = 0.75; ctx.fillStyle = '#58c4ff'; ctx.fill(); ctx.globalAlpha = 1; }
    }
    function drawEnemy(e, t, k) {
      const size = e.size || (e.r || 12) * 3, ex = e.x, ey = e.y;
      if (e.boss || size > 88) {
        // boss: pulsing aura + full animation (stun stars, hurt fade); few on screen, drawn directly
        ctx.globalAlpha = 0.35 + 0.1 * Math.sin(t * 3);
        ellA(e.tint || '#ff3d6a', ex, ey + size * 0.1, size * 0.42, size * 0.14, 1, k);
        ctx.globalAlpha = 1;
        const stun = e.stunT > 0, face = R.hero.x > ex ? 1 : -1, hurt = e.hurtT > 0 ? (e.hurtT * 6 > 1 ? 1 : e.hurtT * 6) : 0;
        try {
          if (HASFAST) HK.art.drawCharFast(ctx, e.id, ex, ey, size, 'e', t + (e.max % 7), hurt, face, stun ? ST_STUN : ST_MOVE, k);
          else HK.art.drawChar(ctx, e.id, ex, ey, size, { side: 'e', t: t + (e.max % 7), moving: !stun, face, hurt, stunned: stun });
        } catch (err) { /* art error */ }
        return;
      }
      const sq = size < 20 ? 20 : (Math.round(size / 4) * 4);
      const face = e.face != null ? (e.face > 0 ? 1 : -1) : (R.hero.x > ex ? 1 : -1);
      let fi;
      if (e.hurtT > 0) fi = 6;
      else { const ph = ((e.max || 1) * 0.618 + (e.speed || 1) * 0.37) % 1; fi = Math.floor(((t / WALK_P) + ph) * 6) % 6; }
      const f = enemyFrame(e.id, sq, face, fi, k);
      ctx.drawImage(f.c, f.sx, f.sy, f.sw, f.sh, ex + f.ox, ey + 0.1 * sq + f.oy, f.w, f.h);
      // little crown so elites read at a glance
      if (e.elite) { const c = atlasCrown(k); ctx.drawImage(c.c, c.sx, c.sy, c.sw, c.sh, ex - 10, ey - sq * 0.95 - 8, c.w, c.h); }
    }

    function drawHero(t, moving) {
      const h = R.hero, x = h.x, y = h.y, size = 58;
      // ring
      ctx.save();
      ctx.globalAlpha = 0.25 + 0.15 * levelGlow; ctx.fillStyle = '#3d8bff'; ctx.beginPath(); ctx.ellipse(x, y + 6, 26, 9, 0, 0, TAU); ctx.fill();
      ctx.globalAlpha = 0.9; ctx.lineWidth = 3; ctx.strokeStyle = '#7ec0ff'; ctx.stroke();
      if (levelGlow > 0) { ctx.globalAlpha = levelGlow * 0.7; ctx.lineWidth = 4; ctx.strokeStyle = '#bff0ff'; ctx.beginPath(); ctx.ellipse(x, y + 6, 26 + (1 - levelGlow) * 40, 9 + (1 - levelGlow) * 14, 0, 0, TAU); ctx.stroke(); }
      ctx.restore();
      const inv = h.inv && h.inv.t > 0 ? Math.min(1, h.inv.t * 2) : 0;
      const dead = R.over && !R.won;
      try {
        const hu = dead ? 0.6 : inv * 0.8, fc = h.face || 1;
        if (HASFAST) HK.art.drawCharFast(ctx, heroId, x, y, size, 'p', t, hu, fc, dead ? ST_STUN : moving ? ST_MOVE : ST_IDLE, dpr * Z);
        else HK.art.drawChar(ctx, heroId, x, y, size, { side: 'p', t, moving: moving && !dead, face: fc, hurt: hu, stunned: dead });
      } catch (err) { /* art error */ }
      // hp bar
      const f = Math.max(0, Math.min(1, h.hp / (h.max || 1))), bw = 44, bx = x - bw / 2, by = y + 14;
      ctx.fillStyle = OL; ctx.beginPath(); ctx.roundRect(bx - 2, by - 2, bw + 4, 9, 4.5); ctx.fill();
      ctx.fillStyle = '#3a2030'; ctx.beginPath(); ctx.roundRect(bx, by, bw, 5, 2.5); ctx.fill();
      if (f > 0) { ctx.fillStyle = f > 0.5 ? '#5fe06f' : f > 0.25 ? '#ffc83d' : '#ff5a4a'; ctx.beginPath(); ctx.roundRect(bx, by, Math.max(5, bw * f), 5, 2.5); ctx.fill(); }
    }

    function drawParticles(dt) {
      for (let i = 0; i < pn; i++) {
        let life = pl[i] - dt;
        if (life <= 0) { pn--; if (i !== pn) { px[i] = px[pn]; py[i] = py[pn]; pvx[i] = pvx[pn]; pvy[i] = pvy[pn]; pl[i] = pl[pn]; pm[i] = pm[pn]; ps[i] = ps[pn]; pk[i] = pk[pn]; pc[i] = pc[pn]; } i--; continue; }
        pl[i] = life;
        const k = pk[i], q = life / pm[i];
        px[i] += pvx[i] * dt; py[i] += pvy[i] * dt;
        if (k === 1 || k === 4) pvy[i] += 260 * dt;
        else if (k === 0) { pvx[i] *= 0.9; pvy[i] *= 0.9; }
        if (k === 0) {
          ctx.globalAlpha = q * 0.9; ctx.fillStyle = pc[i];
          ctx.beginPath(); ctx.arc(px[i], py[i], ps[i] * (1.6 - q * 0.6), 0, TAU); ctx.fill();
        } else if (k === 2) {
          ctx.globalAlpha = q * 0.7; ctx.strokeStyle = pc[i]; ctx.lineWidth = 6 * q + 1;
          ctx.beginPath(); ctx.ellipse(px[i], py[i], ps[i] * (1 - q), ps[i] * (1 - q) * 0.7, 0, 0, TAU); ctx.stroke();
        } else {
          ctx.globalAlpha = Math.min(1, q * 1.5); ctx.fillStyle = pc[i];
          ctx.fillRect(px[i] - ps[i] / 2, py[i] - ps[i] / 2, ps[i], ps[i]);
        }
      }
      ctx.globalAlpha = 1;
    }
    function drawNumbers(dt) {
      const A = digitAtlas(dpr * Z);
      for (let i = 0; i < NMAX; i++) {
        let tt = nt[i];
        if (tt <= 0) continue;
        tt += dt; if (tt > 0.65) { nt[i] = 0; continue; }
        nt[i] = tt;
        const v = nv[i], kind = nk[i];
        const pop = tt < 0.1 ? 0.7 + tt * 6 : (tt < 0.18 ? 1.3 - (tt - 0.1) * 3.75 : 1);
        const s = (kind === 1 ? 1.2 : kind === 2 ? 1.1 : 0.8) * pop;
        const yy = ny[i] - tt * 34;
        ctx.globalAlpha = tt > 0.45 ? (0.65 - tt) * 5 : 1;
        let digits = 0, n = v; do { digits++; n = Math.floor(n / 10); } while (n > 0);
        const w = A.adv * s, total = digits * w;
        let xx = nx[i] + total / 2 - w;
        n = v;
        do {
          const d = n % 10;
          ctx.drawImage(A.c, d * A.cw * A.k, kind * A.ch * A.k, A.cw * A.k, A.ch * A.k, xx - (A.cw * s - w) / 2, yy - A.ch * s / 2, A.cw * s, A.ch * s);
          xx -= w; n = Math.floor(n / 10);
        } while (n > 0);
      }
      ctx.globalAlpha = 1;
    }
    function drawWords(dt) {
      if (!words.length) return;
      ctx.font = '900 18px system-ui,-apple-system,"Segoe UI",Roboto,sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
      for (let i = words.length - 1; i >= 0; i--) {
        const w = words[i]; w.t += dt;
        if (w.t > 1.1) { words.splice(i, 1); continue; }
        ctx.globalAlpha = w.t > 0.8 ? (1.1 - w.t) / 0.3 : 1;
        const y = w.y - w.t * 30;
        ctx.lineWidth = 5; ctx.strokeStyle = OL; ctx.strokeText(w.text, w.x, y); ctx.fillStyle = w.col; ctx.fillText(w.text, w.x, y);
      }
      ctx.globalAlpha = 1;
    }
    // edge markers for off-screen things that matter: the boss (red, with its face) and chests (gold)
    function edgePoint(sx, sy, top) {
      const cx = vw / 2, cy = vh / 2, dx = sx - cx, dy = sy - cy, m = 40;
      const kx = dx > 0 ? (vw - m - cx) / dx : (m - cx) / (dx || -1e-6), ky = dy > 0 ? (vh - m - cy) / dy : (top - cy) / (dy || -1e-6);
      const k = Math.min(Math.abs(kx), Math.abs(ky));
      EP.x = cx + dx * k; EP.y = cy + dy * k; EP.a = Math.atan2(dy, dx);
      return EP;
    }
    const EP = { x: 0, y: 0, a: 0 };
    function offscreen(sx, sy) { return !(sx > -10 && sx < vw + 10 && sy > 40 && sy < vh + 10); }
    // markers are set up with setTransform (screen space, scale dpr) instead of nested save/restore
    function marker(p, ring, r) {
      const c = Math.cos(p.a) * dpr, sn = Math.sin(p.a) * dpr, tx = p.x * dpr, ty = p.y * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, tx, ty);
      ctx.fillStyle = '#1c1526d8'; ctx.strokeStyle = ring; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.fill(); ctx.stroke();
      ctx.setTransform(c, sn, -sn, c, tx, ty);
      ctx.fillStyle = ring; ctx.strokeStyle = OL; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.moveTo(r + 12, 0); ctx.lineTo(r, -9); ctx.lineTo(r, 9); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.setTransform(dpr, 0, 0, dpr, tx, ty);
    }
    function drawEdgeMarkers(camX, camY) {
      const top = Math.min(150, vh * 0.2);
      const P = R.pickups;
      for (let i = 0; i < P.length; i++) {
        const c = P[i]; if (c.kind !== 'chest') continue;
        const sx = (c.x - camX) * Z, sy = (c.y - camY) * Z; if (!offscreen(sx, sy)) continue;
        const p = edgePoint(sx, sy, top);
        marker(p, '#ffd34d', 17);
        const sp = pickupSprite('chest', dpr); ctx.drawImage(sp.c, -13, -14, 26, 26);
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const b = R.boss;
      if (!b || b.hp <= 0) return;
      const sx = (b.x - camX) * Z, sy = (b.y - camY) * Z;
      if (!offscreen(sx, sy)) return;
      const p = edgePoint(sx, sy, top);
      ctx.save();
      marker(p, '#ff5a6a', 22);
      ctx.beginPath(); ctx.arc(0, 0, 19, 0, TAU); ctx.clip();
      try {
        if (HASFAST) HK.art.drawCharFast(ctx, b.id, 0, 12, 44, 'e', vt, 0, sx > vw / 2 ? 1 : -1, ST_MOVE, dpr);
        else HK.art.drawChar(ctx, b.id, 0, 12, 44, { side: 'e', t: vt, moving: true, face: sx > vw / 2 ? 1 : -1 });
      } catch (err) { /* art error */ }
      ctx.restore();
    }
    let vig = null;
    function drawVignette() {
      const h = R.hero, low = h.hp / (h.max || 1);
      const a = Math.max(hurtGlow * 0.5, low < 0.3 ? (0.3 - low) * 1.2 : 0);
      if (a <= 0.01) return;
      if (!vig || vig.w !== vw || vig.h !== vh) {
        const c = mkCanvas(Math.ceil(vw / 2), Math.ceil(vh / 2)), x = c.getContext('2d');
        const g = x.createRadialGradient(c.width / 2, c.height / 2, Math.min(c.width, c.height) * 0.35, c.width / 2, c.height / 2, Math.max(c.width, c.height) * 0.7);
        g.addColorStop(0, 'rgba(255,40,60,0)'); g.addColorStop(1, 'rgba(255,40,60,1)');
        x.fillStyle = g; x.fillRect(0, 0, c.width, c.height);
        vig = { c, w: vw, h: vh };
      }
      ctx.globalAlpha = Math.min(0.5, a); ctx.drawImage(vig.c, 0, 0, vw, vh); ctx.globalAlpha = 1;
    }

    let frameMs = 0, frameN = 0;
    function render(dt, moving) {
      const t = vt, h = R.hero;
      let sx = 0, sy = 0;
      if (shakeT > 0 && !reduced) { sx = (Math.random() - 0.5) * 2 * shakeMag; sy = (Math.random() - 0.5) * 2 * shakeMag; }
      const k = dpr * Z;
      const camX = Math.round((h.x - ww / 2 + sx) * k) / k, camY = Math.round((h.y - wh / 2 + sy) * k) / k;
      ctx.setTransform(k, 0, 0, k, -camX * k, -camY * k);
      drawGround(camX, camY);
      const x0 = camX - 70, x1 = camX + ww + 70, y0 = camY - 40, y1 = camY + wh + 120;
      // ground-level shots
      const shots = R.shots;
      for (let i = 0; i < shots.length; i++) { const s = shots[i]; if (!GROUND_KINDS[s.kind]) continue; const r = (s.r || 10) + 20; if (s.x + r < x0 || s.x - r > x1 || s.y + r < y0 || s.y - r > y1) continue; drawShot(s, t); }
      // engine fx (boss dash telegraphs)
      if (R.fx && R.fx.length) for (let i = 0; i < R.fx.length; i++) drawFx(R.fx[i]);
      // gems + pickups
      const gems = R.gems;
      for (let i = 0; i < gems.length; i++) { const g = gems[i]; if (g.x < x0 || g.x > x1 || g.y < y0 || g.y > y1) continue; drawGem(g, t); }
      const pk2 = R.pickups;
      for (let i = 0; i < pk2.length; i++) { const p = pk2[i]; if (p.x < x0 || p.x > x1 || p.y < y0 || p.y > y1) continue; drawPickup(p, t); }
      // summons (helpers) under the crowd
      for (let i = 0; i < shots.length; i++) { const s = shots[i]; if (s.kind !== 'summon') continue; if (s.x < x0 || s.x > x1 || s.y < y0 || s.y > y1) continue; drawShot(s, t); }
      // enemies + hero, y-sorted
      vis.length = 0;
      const en = R.enemies;
      for (let i = 0; i < en.length; i++) { const e = en[i]; const m = (e.size || 40); if (e.x + m < x0 || e.x - m > x1 || e.y + m * 0.3 < y0 || e.y - m > y1) continue; vis.push(e); }
      vis.sort(byY);
      // the hero is always drawn above the crowd so the player never loses track of themselves
      drawGroundMarks(k);
      for (let i = 0; i < vis.length; i++) drawEnemy(vis[i], t, k);
      drawHero(t, moving);
      // air shots
      for (let i = 0; i < shots.length; i++) {
        const s = shots[i]; if (GROUND_KINDS[s.kind] || s.kind === 'summon') continue;
        if (s.kind !== 'beam' && s.kind !== 'chain' && s.kind !== 'whip') { const r = (s.r || 10) + 30; if (s.x + r < x0 || s.x - r > x1 || s.y + r < y0 - 200 || s.y - r > y1) continue; }
        drawShot(s, t);
      }
      drawParticles(dt);
      drawNumbers(dt);
      drawWords(dt);
      // screen space
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      drawEdgeMarkers(camX, camY);
      drawVignette();
    }

    // ---------------- loop
    function frame(now) {
      if (!alive) return;
      raf = requestAnimationFrame(frame);
      const t0 = performance.now();
      let dt = last ? (now - last) / 1000 : 1 / 60; last = now;
      if (dt > 0.1) dt = 0.1; if (dt < 0) dt = 0;
      const m2 = moveVec(), mx = m2.x, my = m2.y;
      const running = !paused && !R.pending && !endShown && modal.hidden;
      let rdt = 0;
      if (running) {
        if (!R.over) {
          HK.run.setMove(R, mx, my);
          let sim = dt * timeScale, guard = 0;
          while (sim > 1e-6 && guard++ < 40) { const d = Math.min(sim, 1 / 30); HK.run.step(R, d); sim -= d; if (R.pending || R.over) break; }
          rdt = dt;
        } else {
          // death / clear slow-mo before the end screen
          rdt = dt * 0.35;
          if (overT < 0) { overT = 1.3; if (R.won) showBanner('Stage clear!', '', 'You survived the horde!'); }
          overT -= dt;
          if (overT <= 0 && !endShown) showEnd();
        }
        vt += rdt;
      }
      drainEvents();
      if (R.pending && modal.hidden && !endShown && !R.over) {
        // a short beat of celebration (world frozen, particles still moving) before the choice pops up
        if (pendT < 0) { pendT = reduced ? 0.05 : 0.38; if (R.pending === 'levelup') { levelGlow = 1; burst(R.hero.x, R.hero.y - 24, '#7ee8ff'); } else burst(R.hero.x, R.hero.y - 24, '#ffd34d'); }
        pendT -= dt;
        if (pendT <= 0) { pendT = -1; if (R.pending === 'chest') openChest(); else openLevelUp(); }
      }
      if (shakeT > 0) { shakeT -= dt; if (shakeT <= 0) shakeMag = 0; }
      hurtGlow = Math.max(0, hurtGlow - dt * 1.6);
      levelGlow = Math.max(0, levelGlow - dt * 1.5);
      updateHUD(false);
      // new enemy types built into the atlas mid-run also filled charart's cache: trim it now and then
      if (artBuilds >= 0 && artBuilds !== atlasBuilds && (frameN & 127) === 0) trimArt(16 << 20);
      render(pendT > 0 ? dt : rdt, running && (mx !== 0 || my !== 0));
      if (syncFlush) ctx.getImageData(0, 0, 1, 1);
      frameMs += performance.now() - t0; frameN++;
    }
    updateHUD(true);
    const hintTimer = setTimeout(() => { if (hint) hint.style.opacity = '0'; }, 6000);
    raf = requestAnimationFrame(frame);

    function stop() {
      if (!alive) return;
      alive = false;
      cancelAnimationFrame(raf); clearTimeout(warmTimer); clearTimeout(banTimer); clearTimeout(pickLock); clearTimeout(hintTimer);
      if (ro) ro.disconnect(); else root.removeEventListener('resize', resize);
      root.removeEventListener('keydown', kd); root.removeEventListener('keyup', ku); root.removeEventListener('blur', blur);
      document.removeEventListener('visibilitychange', onVis);
      if (el.parentNode) el.parentNode.removeChild(el);
    }
    // test / debug hooks (not used by the game)
    stop.run = R;
    stop.setTimeScale = (k) => { timeScale = Math.max(0.1, Math.min(30, +k || 1)); };
    stop.perf = () => { const r = { avgMs: frameN ? frameMs / frameN : 0, frames: frameN }; frameMs = 0; frameN = 0; return r; };
    stop.pause = openPause;
    stop.syncFlush = (on) => { syncFlush = !!on; };
    stop.mem = () => ({ atlasPages: pages.length, atlasMB: pages.length * PAGE_W * PAGE_H * 4 / 1048576, art: HK.art.cacheStats ? HK.art.cacheStats() : null });
    HK.runui.current = stop;
    return stop;
  }

  const api = { start, iconSVG, CSS };
  HK.runui = Object.assign(HK.runui || {}, api);
  if (typeof module !== 'undefined') module.exports = HK.runui;
})(typeof window !== 'undefined' ? window : globalThis);
