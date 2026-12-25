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
.ru-row{display:flex;align-items:flex-start;gap:6px;margin-top:6px;position:relative}
.ru-bet{position:absolute;right:0;top:34px;display:flex;align-items:center;gap:5px;height:24px;padding:0 9px 0 4px;border-radius:12px;background:#1c1526d9;
  border:2.5px solid ${OL};font-weight:900;font-size:12px;letter-spacing:.02em;font-variant-numeric:tabular-nums;color:#ffd86b;text-shadow:0 1px 0 #000;white-space:nowrap;
  box-shadow:0 2px 0 #0006;transition:background-color .35s,color .35s}
.ru-bet[hidden]{display:none}
.ru-bet i{width:16px;height:16px;border-radius:50%;flex:none;display:flex;align-items:center;justify-content:center;background:#ffd34d;border:2px solid ${OL};font:900 10px/1 system-ui;font-style:normal;color:#5a3a00;text-shadow:none}
.ru-bet em{font-style:normal;color:#fff;opacity:.9}
.ru-bet.safe{background:#1f6a3ae6;color:#bfffcf}
.ru-bet.safe i{background:#5fe06f;color:#0f3a1c}
.ru-pill{display:flex;align-items:center;gap:4px;height:28px;padding:0 9px 0 5px;border-radius:14px;background:#1c1526cc;border:2.5px solid ${OL};
  font-weight:900;font-size:15px;font-variant-numeric:tabular-nums;text-shadow:0 1px 0 #000}
.ru-pill svg{width:20px;height:20px;flex:none}
.ru-pill.gold{color:#ffd86b}
.ru-time{flex:1;text-align:center;font-weight:900;font-size:26px;line-height:28px;letter-spacing:.02em;font-variant-numeric:tabular-nums;
  text-shadow:0 2px 0 ${OL},2px 0 0 ${OL},-2px 0 0 ${OL},0 -2px 0 ${OL},0 4px 0 #0006}
.ru-time.late{color:#ffd86b}
.ru-build{display:flex;flex-wrap:wrap;gap:4px;margin-top:7px;max-width:222px}
.ru-build span{width:33px;height:33px;border-radius:10px;background:linear-gradient(#3a4470e0,#232a4ae0);border:2.5px solid ${OL};display:flex;align-items:center;justify-content:center;position:relative;
  box-shadow:0 2px 0 #0006,inset 0 2px 0 #ffffff1c}
.ru-build span svg{width:29px;height:29px;margin-top:-3px}
.ru-build span u{position:absolute;left:3px;right:3px;bottom:2px;height:5px;display:flex;gap:1px;text-decoration:none}
.ru-build span u i{flex:1;border-radius:2px;background:#0008}
.ru-build span u i.on{background:#ffd34d;box-shadow:inset 0 -1px 0 #c07a00}
.ru-build span em{position:absolute;right:-5px;top:-6px;font:900 11px/1 system-ui;font-style:normal;color:#4a2a00;background:#ffd34d;border:2px solid ${OL};border-radius:7px;padding:1px 2px 2px}
.ru-build span.evo{background:linear-gradient(#ffe48a,#e0a020);border-color:${OL}}
.ru-build span.evo svg{margin-top:0}
.ru-build span.pas{background:linear-gradient(#2f7048e0,#1d4630e0)}
.ru-build span.pas u i.on{background:#8dff9a;box-shadow:inset 0 -1px 0 #2f9a4a}
.ru-build .ru-br{flex-basis:100%;height:0}
.ru-build span.sm{width:29px;height:29px;border-radius:9px}.ru-build span.sm svg{width:25px;height:25px}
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
.ru-banner div.phase{font-size:40px;line-height:1;padding:12px 28px 13px;border-width:4px;letter-spacing:.03em;background:linear-gradient(#ffb0dc,#ff3d8a 55%,#b0145a);color:#fff;
  text-shadow:0 3px 0 ${OL},2px 0 0 ${OL},-2px 0 0 ${OL},0 -2px 0 ${OL},0 5px 0 #0005;box-shadow:0 7px 0 #0008,0 0 0 4px #ffd34d;animation:ru-phb 2.8s cubic-bezier(.2,1.4,.4,1) both}
.ru-banner div.phase small{font-size:15px;letter-spacing:0;margin-top:5px;text-shadow:0 2px 0 ${OL}}
@keyframes ru-phb{0%{transform:scale(.4) rotate(-6deg);opacity:0}12%{transform:scale(1.08) rotate(2deg);opacity:1}20%{transform:none}85%{transform:none;opacity:1}100%{transform:translateY(-14px);opacity:0}}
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
.ru-ic{position:relative}
.ru-map{position:absolute;left:50%;bottom:-10px;transform:translateX(-50%);display:flex;align-items:center;gap:2px;padding:2px 6px 2px 4px;border-radius:8px;border:2.5px solid ${OL};
  background:linear-gradient(#5ff0c8,#1fae8a);color:#fff;font:900 10.5px/1 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;letter-spacing:.08em;text-shadow:0 1px 0 ${OL};white-space:nowrap;box-shadow:0 2px 0 #0006}
.ru-map svg{width:10px!important;height:12px!important;flex:none}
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
.ru-chest.many{width:104px;height:90px;margin-top:0}
.ru-cards.many{gap:8px}.ru-cards.many .ru-card{min-height:0;padding:8px 12px 8px 8px}
.ru-cards.many .ru-ic{width:56px;height:56px;border-radius:13px}.ru-cards.many .ru-ic svg{width:46px;height:46px}
.ru-cards.many .ru-cn{font-size:16px}.ru-cards.many .ru-cd{font-size:13px;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.ru-reveal{opacity:0;transform:translateY(10px);transition:opacity .35s,transform .35s;width:100%;max-width:420px}
.ru-reveal.on{opacity:1;transform:none}
.ru-row2{display:flex;gap:10px;width:100%;max-width:420px}
.ru-confirm{font-size:14px;color:#ffb0a8;text-align:center;font-weight:700;min-height:18px}
.ru-sup{position:absolute;right:calc(env(safe-area-inset-right,0px) + 14px);bottom:calc(env(safe-area-inset-bottom,0px) + 22px);width:76px;height:76px;padding:0;margin:0;border:0;
  border-radius:50%;background:none;z-index:3;touch-action:none;cursor:pointer;-webkit-tap-highlight-color:transparent;--sc:#ffd34d;transition:transform .12s,opacity .3s}
.ru-sup[hidden]{display:none}
.ru-sup>svg.ring{position:absolute;inset:0;width:76px;height:76px;transform:rotate(-90deg);overflow:visible}
.ru-sup .pt{position:absolute;left:9px;top:9px;width:58px;height:58px;border-radius:50%;overflow:hidden;border:3px solid ${OL};
  background:radial-gradient(circle at 50% 38%,#fff6 0,#fff0 60%),var(--sc);box-shadow:inset 0 -6px 0 #0003;transition:filter .3s}
.ru-sup .pt svg{position:absolute;left:-7px;top:-3px;width:66px;height:66px}
.ru-sup .pt:after{content:"";position:absolute;left:9px;top:5px;width:22px;height:9px;border-radius:50%;background:#fff;opacity:.35;transform:rotate(-24deg)}
.ru-sup .bd{position:absolute;left:-9px;top:-7px;width:34px;height:34px;filter:drop-shadow(0 2px 0 #0007)}
.ru-sup .bd svg{width:34px;height:34px}
.ru-sup .lb{position:absolute;left:50%;bottom:-11px;transform:translateX(-50%);padding:2px 8px 3px;border-radius:9px;border:2.5px solid ${OL};background:#2a2440;color:#cfd3ea;
  font:900 12px/1 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;letter-spacing:.04em;white-space:nowrap;font-variant-numeric:tabular-nums;box-shadow:0 2px 0 #0006}
.ru-sup:not(.ready) .pt{filter:grayscale(.55) brightness(.86)}
.ru-sup.ready .lb{background:linear-gradient(#fff3a0,#ffc21e);color:#4a2400;font-size:15px;padding:3px 10px 4px;bottom:-14px}
.ru-sup{filter:drop-shadow(0 3px 0 #0008)}
.ru-sup:before{content:"";position:absolute;inset:-14px;border-radius:50%;background:radial-gradient(circle,var(--sc) 0,var(--sc) 42%,#0000 70%);opacity:0;transition:opacity .3s;pointer-events:none}
.ru-sup.ready:before{opacity:.6;animation:ru-supglow 2.2s ease-in-out infinite}
.ru-sup.ready .pt{box-shadow:inset 0 -6px 0 #0003,0 0 0 3px #fff8}
.ru-sup:active,.ru-sup.press{transform:scale(.9)}
.ru-sup.cool{opacity:.55}
@keyframes ru-supglow{0%,100%{opacity:.3;transform:scale(.9)}50%{opacity:.85;transform:scale(1.1)}}
.ru-sban{position:absolute;left:-10%;right:-10%;top:calc(env(safe-area-inset-top,0px) + 122px);height:104px;z-index:4;pointer-events:none;transform:skewY(-7deg);display:none}
.ru-sban.on{display:block;animation:ru-sb 1.35s cubic-bezier(.2,.9,.3,1) both}
.ru-sban .bg{position:absolute;inset:0;background:linear-gradient(90deg,var(--sd) 0,var(--sc) 30%,var(--sc) 70%,var(--sd) 100%);border-top:5px solid ${OL};border-bottom:5px solid ${OL};
  box-shadow:0 8px 0 #0006}
.ru-sban .bg:before{content:"";position:absolute;left:0;right:0;top:10px;height:5px;background:#fff;opacity:.35}
.ru-sban .bg:after{content:"";position:absolute;inset:0;background:repeating-linear-gradient(100deg,#fff0 0 28px,#ffffff22 28px 34px)}
.ru-sban .hp{position:absolute;left:calc(8.33% - 4px);bottom:-6px;width:136px;height:136px;transform:skewY(7deg);animation:ru-sbh 1.35s cubic-bezier(.2,.9,.3,1) both}
.ru-sban .hp svg{width:136px;height:136px;filter:drop-shadow(0 4px 0 #0007)}
.ru-sban .tx{position:absolute;left:calc(8.33% + 128px);right:calc(8.33% + 10px);top:0;bottom:0;display:flex;flex-direction:column;justify-content:center;transform:skewY(7deg);animation:ru-sbt 1.35s cubic-bezier(.2,.9,.3,1) both}
.ru-sban small{font:900 13px/1 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;letter-spacing:.22em;color:#fff;opacity:.9;text-shadow:0 2px 0 ${OL};display:flex;align-items:center;gap:5px}
.ru-sban small svg{width:22px;height:22px}
.ru-sban b{display:block;margin-top:4px;font:900 27px/1.02 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;color:#fff;letter-spacing:.01em;text-transform:uppercase;
  text-shadow:0 3px 0 ${OL},3px 0 0 ${OL},-3px 0 0 ${OL},0 -3px 0 ${OL},2px 2px 0 ${OL},-2px 2px 0 ${OL},2px -2px 0 ${OL},-2px -2px 0 ${OL},0 6px 0 #0006}
.ru-sban b.long{font-size:22px}
@keyframes ru-sb{0%{transform:skewY(-7deg) scaleY(0);opacity:1}10%{transform:skewY(-7deg) scaleY(1.08)}16%{transform:skewY(-7deg) scaleY(1)}84%{transform:skewY(-7deg) scaleY(1);opacity:1}100%{transform:skewY(-7deg) scaleY(0);opacity:0}}
@keyframes ru-sbh{0%{transform:skewY(7deg) translateX(-160px)}18%{transform:skewY(7deg) translateX(8px)}26%,80%{transform:skewY(7deg) translateX(0)}100%{transform:skewY(7deg) translateX(30px)}}
@keyframes ru-sbt{0%,6%{transform:skewY(7deg) translateX(220px);opacity:0}24%{transform:skewY(7deg) translateX(-6px);opacity:1}32%,80%{transform:skewY(7deg) translateX(0);opacity:1}100%{transform:skewY(7deg) translateX(-40px);opacity:0}}
.ru-combo{position:absolute;right:calc(env(safe-area-inset-right,0px) + 8px);top:calc(env(safe-area-inset-top,0px) + 94px);z-index:2;pointer-events:none;text-align:right;
  transition:opacity .5s;opacity:0;--cc:#fff3a0}
.ru-combo.on{opacity:1}
.ru-combo div{display:inline-block;transform-origin:100% 50%}
.ru-combo b{display:block;font:900 34px/1 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;color:var(--cc);font-variant-numeric:tabular-nums;font-style:italic;
  text-shadow:0 3px 0 ${OL},3px 0 0 ${OL},-3px 0 0 ${OL},0 -3px 0 ${OL},2px 2px 0 ${OL},-2px 2px 0 ${OL},2px -2px 0 ${OL},-2px -2px 0 ${OL},0 6px 0 #0005}
.ru-combo b i{font-size:22px;font-style:italic;margin-right:1px}
.ru-combo small{display:block;margin-top:2px;font:900 12px/1 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;letter-spacing:.2em;color:#fff;text-shadow:0 2px 0 ${OL},1px 0 0 ${OL},-1px 0 0 ${OL}}
.ru-combo em{display:block;width:max-content;margin:6px 0 0 auto;padding:3px 8px 4px;border-radius:9px;border:2.5px solid ${OL};background:linear-gradient(#fff3a0,#ffc21e);box-shadow:0 3px 0 #0006;
  font:900 13px/1 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;font-style:normal;color:#4a2400;opacity:0;transform:scale(.6);transition:opacity .3s,transform .3s cubic-bezier(.2,1.8,.4,1)}
.ru-combo em.on{transform:none}
.ru-combo em.on{opacity:1}
.ru-combo.pop div{animation:ru-cpop .5s cubic-bezier(.2,1.8,.4,1)}
@keyframes ru-cpop{0%{transform:scale(1.9) rotate(-6deg)}100%{transform:none}}
.ru-tut{position:absolute;right:calc(env(safe-area-inset-right,0px) + 8px);bottom:calc(env(safe-area-inset-bottom,0px) + 122px);z-index:4;pointer-events:none;transition:opacity .4s;
  animation:ru-tutb 1.6s ease-in-out infinite}
.ru-tut div{position:relative;padding:10px 14px;border-radius:16px;background:linear-gradient(#fff8d8,#ffe07a);color:#4a2a00;border:3px solid ${OL};font-weight:900;font-size:17px;
  box-shadow:0 5px 0 #0007;white-space:nowrap}
.ru-tut div:after{content:"";position:absolute;right:30px;bottom:-15px;border-left:12px solid transparent;border-right:12px solid transparent;border-top:15px solid ${OL}}
.ru-tut div:before{content:"";position:absolute;right:33px;bottom:-9px;border-left:9px solid transparent;border-right:9px solid transparent;border-top:11px solid #ffe07a;z-index:1}
@keyframes ru-tutb{0%,100%{transform:translateY(0)}50%{transform:translateY(-8px)}}
.ru-banner div.pig{background:linear-gradient(#ffe2ee,#ff8fbf);color:#5a0a30;text-shadow:0 1px 0 #fff8}
.ru-banner div.pig{display:inline-flex;align-items:center;gap:10px;text-align:left;font-size:20px;padding:8px 18px 8px 10px}
.ru-banner div.pig svg{width:52px;height:52px;flex:none;margin:-10px 0 -8px;filter:drop-shadow(0 2px 0 #0004)}
.ru-banner div.meh{background:linear-gradient(#d8dce8,#9aa3c0);color:#2a2440}
.ru-banner div.gold{background:linear-gradient(#fff6c8,#ffc21e);color:#4a2400}
.ru-card .ru-rib{position:absolute;right:10px;top:-9px;padding:3px 8px;border-radius:8px;border:2.5px solid ${OL};font:900 11px/1 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;letter-spacing:.1em;
  background:#3d8bff;color:#fff;box-shadow:0 2px 0 #0006}
.ru-card.passive .ru-rib{background:#3fbf5f}
.ru-card.evolve .ru-rib{background:#ff9a1e;color:#fff;text-shadow:0 1px 0 #0006}
.ru-card.heal .ru-rib,.ru-card.gold .ru-rib{background:#a45cf0}
.ru-card.weapon .ru-ic{background:radial-gradient(circle at 50% 40%,#5a8aff80,#1c1526b0 75%)}
.ru-card.passive .ru-ic{background:radial-gradient(circle at 50% 40%,#5dff8a60,#1c1526b0 75%)}
.ru-card.evolve{border-color:#5a3600}
.ru-card.evolve .ru-ic{background:radial-gradient(circle at 50% 40%,#fff,#ffe48a 75%)}
@keyframes ru-pop{0%{transform:scale(.6) translateY(20px);opacity:0}100%{transform:none;opacity:1}}
@media (prefers-reduced-motion:reduce){.ru-card,.ru-banner div,.ru-chest .rays,.ru-sup.ready:before,.ru-tut,.ru-combo div{animation:none!important}.ru-sban.on{animation:ru-sbf 1s linear both!important}.ru-sban .hp,.ru-sban .tx{animation:none!important}.ru-hint svg{animation:none!important}.ru-chest .lid,.ru-reveal{transition:none!important}}
@keyframes ru-sbf{0%{opacity:0}12%,82%{opacity:1}100%{opacity:0}}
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
  function fmtGold(n) { return String(Math.round(n || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }
  function fmtNum(n) { n = Math.round(n || 0); return n >= 100000 ? Math.round(n / 1000) + 'k' : n >= 10000 ? (n / 1000).toFixed(1) + 'k' : String(n); }
  function W() { return HK.weapons || {}; }
  // deterministic 0..1 noise for effect layouts (no per-frame state)
  function hash01(a, b) { let h = Math.imul((a | 0) ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul((b | 0) + 0x632be5ab, 0xc2b2ae35); h ^= h >>> 15; h = Math.imul(h, 0x2c1b3c6d); h ^= h >>> 12; return (h >>> 0) / 4294967296; }
  function mixHex(a, b, t) {
    const pa = parseInt(String(a).slice(1, 7), 16), pb = parseInt(String(b).slice(1, 7), 16);
    if (isNaN(pa) || isNaN(pb)) return a;
    const c = (sh) => Math.round(((pa >> sh) & 255) + ((((pb >> sh) & 255) - ((pa >> sh) & 255)) * t));
    return '#' + ((1 << 24) + (c(16) << 16) + (c(8) << 8) + c(0)).toString(16).slice(1);
  }
  // one-time tutorial flags: localStorage 'mashup.surv.tut' = {"move":1,"super":1}
  const TUT_KEY = 'mashup.surv.tut';
  function tutGet() { try { const o = JSON.parse((root.localStorage && root.localStorage.getItem(TUT_KEY)) || '{}'); return o && typeof o === 'object' ? o : {}; } catch (e) { return {}; } }
  function tutSet(k) { try { const o = tutGet(); o[k] = 1; root.localStorage.setItem(TUT_KEY, JSON.stringify(o)); } catch (e) { /* private mode */ } }
  const PIG_SIZE = 40;
  const SUP_COL = { nova: '#ff8a3d', dash: '#3bd3ff', freeze: '#7fe6ff', barrage: '#ff5c8a', heal: '#5dd84a', rage: '#ffb21e', army: '#b07cff', vortex: '#8a5cff', bubble: '#5ac8ff', choke: '#9b4dff' };
  const SUP_LIFE = { nova: 1.25, dash: 1.15, freeze: 3.8, barrage: 2.3, heal: 1.9, rage: 6, army: 8, vortex: 1.8, bubble: 5, choke: 3 };
  const SUP_SHORT = { nova: 1, heal: 1 };   // purely visual lengths, shortened for reduced motion
  const ROCKS = ['rock1', 'rock2', 'rock3'];
  // signature weapons ('sig_<hero>', 'sigevo_<hero>') may live outside the lists: fall back to HK.weapons.get
  const isSig = id => typeof id === 'string' && id.lastIndexOf('sig', 0) === 0 && (id[3] === '_' || id.lastIndexOf('sigevo_', 0) === 0);
  function findDef(id) {
    const w = W();
    if (id && typeof w.get === 'function') { try { const g = w.get(id); if (g) return g; } catch (e) { /* fall through to the lists */ } }
    const A = HK.arsenal || {};
    const lists = [w.WEAPONS, w.EVOLUTIONS, w.PASSIVES, w.MAP_WEAPONS, w.MAP_EVOLUTIONS, w.MAP_PASSIVES, A.WEAPONS, A.EVOLUTIONS, A.SIGS, A.SIG_EVOS];
    for (const L of lists) if (L) for (const d of L) if (d.id === id) return d;
    if (id && typeof w.get === 'function') { try { return w.get(id) || null; } catch (e) { return null; } }
    return null;
  }
  function defKind(id) { const d = findDef(id); return d ? (d.kind || (d.stat ? 'p_' + d.stat : '')) : ''; }
  function isEvo(id) {
    const w = W(), A = HK.arsenal || {};
    if (typeof id === 'string' && id.lastIndexOf('sigevo_', 0) === 0) return true;
    const has = L => !!(L && L.some(e => e.id === id));
    if (has(w.EVOLUTIONS) || has(w.MAP_EVOLUTIONS) || has(A.EVOLUTIONS) || has(A.SIG_EVOS)) return true;
    const d = findDef(id); return !!(d && (d.evo || (d.from && d.from !== id)));
  }
  // v4 map gear: offered only on its own stage (def.stage, or an evolution of a map weapon)
  function isMapGear(id) { const d = findDef(id); if (!d) return false; if (d.stage) return true; const f = d.from || d.base; return !!(f && f !== id && findDef(f) && findDef(f).stage); }
  const PIN_SVG = `<svg viewBox="0 0 10 12"><path d="M5 11.5C2 8 1 6.2 1 4.6a4 4 0 0 1 8 0c0 1.6-1 3.4-4 6.9z" fill="#fff" stroke="${OL}" stroke-width="1.4" stroke-linejoin="round"/><circle cx="5" cy="4.6" r="1.5" fill="#ff4d6a"/></svg>`;
  // weapon id -> { glyph, glyph2, color, evo } for signature weapons (cached; null for plain weapons)
  const GLYPH_OF = new Map();
  function glyphOf(id) {
    if (!id || typeof id !== 'string' || id === 'super') return null;
    let g = GLYPH_OF.get(id);
    if (g !== undefined) return g;
    const d = findDef(id);
    g = d && d.glyph ? { glyph: d.glyph, glyph2: d.glyph2 || '', color: d.color || '', evo: id.lastIndexOf('sigevo_', 0) === 0 || !!(d.from || d.evo) } : null;
    if (d) GLYPH_OF.set(id, g);
    return g;
  }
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
    if (HK.worldart && HK.worldart.setReduced) HK.worldart.setReduced(reduced);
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
        <div class="ru-row"><div class="ru-pill">${UI_ICON.skull}<span class="ru-k">0</span></div><div class="ru-time">00:00</div><div class="ru-pill gold">${UI_ICON.coin}<span class="ru-g">0</span></div><div class="ru-bet" hidden role="status"><i>$</i><span></span></div></div>
        <div class="ru-build"></div>
        <div class="ru-boss" hidden><b></b><div class="ru-bbar"><i></i></div></div>
      </div>
      <div class="ru-banner"></div>
      <div class="ru-hint"><div>${UI_ICON.hand}Drag anywhere to move</div></div>
      <div class="ru-combo"><div><b><i>x</i><span>0</span></b><small>COMBO</small></div><em></em></div>
      <div class="ru-sban"><div class="bg"></div><div class="hp"></div><div class="tx"><small></small><b></b></div></div>
      <div class="ru-stick"><b></b><i></i></div>
      <button class="ru-sup" hidden aria-label="Super move (Space)"><svg class="ring" viewBox="0 0 76 76"><circle cx="38" cy="38" r="38" fill="${OL}"/><circle cx="38" cy="38" r="33" fill="none" stroke="#ffffff1f" stroke-width="6"/><circle class="fl" cx="38" cy="38" r="33" fill="none" stroke-width="6.5" stroke-linecap="round" style="stroke:var(--sc)" stroke-dasharray="207.35" stroke-dashoffset="207.35"/></svg><div class="pt"></div><div class="bd"></div><div class="lb">0%</div></button>
      <div class="ru-tut" hidden><div>Tap SUPER when it's full!</div></div>
      <div class="ru-modal" hidden></div>`;
    mainEl.appendChild(el);
    const $ = (s) => el.querySelector(s);
    const cv = $('.ru-cv'), ctx = cv.getContext('2d', { alpha: false });
    const hud = { xpBox: $('.ru-xp'), lv: $('.ru-lv'), xp: $('.ru-xp i'), k: $('.ru-k'), g: $('.ru-g'), time: $('.ru-time'), build: $('.ru-build'), boss: $('.ru-boss'), bname: $('.ru-boss b'), bbar: $('.ru-bbar i') };
    // v6 coin bet: read once when the run opens; the chip turns green with a check once the run passes the target time
    let bet = null;
    try { const b0 = HK.meta && typeof HK.meta.currentBet === 'function' ? HK.meta.currentBet() : null; if (b0 && b0.amount > 0 && b0.sec > 0) bet = { amount: b0.amount, sec: b0.sec, safe: -1 }; } catch (e) { bet = null; }
    const betEl = $('.ru-bet'), betTx = $('.ru-bet span'), betIc = $('.ru-bet i');
    function betHUD() {
      if (!bet) return;
      const safe = R.t >= bet.sec ? 1 : 0;
      if (safe === bet.safe) return;
      bet.safe = safe; betEl.hidden = false; betEl.classList.toggle('safe', !!safe);
      betIc.textContent = safe ? '\u2713' : '$';
      betTx.innerHTML = safe ? 'BET SAFE <em>\u00b7 ' + fmtGold(bet.amount) + '</em>' : 'BET ' + fmtGold(bet.amount) + ' <em>\u00b7 ' + fmtTime(bet.sec).replace(/^0/, '') + '</em>';
      betEl.setAttribute('aria-label', safe ? 'Bet safe' : 'Bet of ' + bet.amount + ' coins: survive ' + fmtTime(bet.sec).replace(/^0/, ''));
    }
    const supBtn = $('.ru-sup'), supFill = $('.ru-sup .fl'), supLb = $('.ru-sup .lb'), sban = $('.ru-sban'), tutEl = $('.ru-tut');
    const comboEl = $('.ru-combo'), comboN = $('.ru-combo span'), comboG = $('.ru-combo em');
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
    const warmQ = [['pip', 30], ['imp', 30], ['drone', 30], ['skelly', 34], ['goo', 38], ['bot', 38], ['piggy', PIG_SIZE]];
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
    let pendT = -1, syncFlush = false, shakeT = 0, shakeMag = 0, hurtGlow = 0, levelGlow = 0, hitStop = 0, punchT = 0, punchX = 0, punchY = 0;
    let lastHud = { lv: -1, xp: -1, k: -1, g: -1, s: -1, bossHp: -2, build: '' };
    const keys = {};
    const joy = { id: null, bx: 0, by: 0, x: 0, y: 0, dx: 0, dy: 0, on: false, kx: 0, ky: 0 };

    // ---------------- particles (struct of arrays, no per-frame allocation)
    const PMAX = reduced ? 160 : 520;
    const px = new Float32Array(PMAX), py = new Float32Array(PMAX), pvx = new Float32Array(PMAX), pvy = new Float32Array(PMAX),
      pl = new Float32Array(PMAX), pm = new Float32Array(PMAX), ps = new Float32Array(PMAX), pk = new Uint8Array(PMAX), pc = new Array(PMAX).fill('#fff');
    let pn = 0;
    // ---------------- signature-weapon landings (glyph2 splats, fire puddles, booms): fixed pool, drawn by HK.worldart.drawLanding
    const LMAX = reduced ? 8 : 24, LLIFE = 0.45;
    const lx = new Float32Array(LMAX), ly = new Float32Array(LMAX), lr = new Float32Array(LMAX), lt = new Float32Array(LMAX), lg = new Array(LMAX).fill(null);
    let ln = 0;
    function addLanding(x, y, r, g) {
      let i = ln < LMAX ? ln++ : -1;
      if (i < 0) { let best = 0; for (let j = 1; j < LMAX; j++) if (lt[j] > lt[best]) best = j; i = best; }
      lx[i] = x; ly[i] = y; lr[i] = r; lt[i] = 0; lg[i] = g;
    }
    function drawLandings(dt) {
      const W = HK.worldart; if (!ln) return;
      for (let i = 0; i < ln; i++) {
        const tt = lt[i] + dt;
        if (tt >= LLIFE || !W || !W.drawLanding) { ln--; if (i !== ln) { lx[i] = lx[ln]; ly[i] = ly[ln]; lr[i] = lr[ln]; lt[i] = lt[ln]; lg[i] = lg[ln]; } lg[ln] = null; i--; continue; }
        lt[i] = tt;
        const g = lg[i];
        try { W.drawLanding(ctx, g.glyph2 || g.glyph, lx[i], ly[i], lr[i], tt / LLIFE, g.color, g.evo, vt); } catch (e) { lt[i] = LLIFE; }
      }
      ctx.globalAlpha = 1;
    }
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
    function addWord(x, y, text, col) {
      if (words.length > 8) words.shift();
      for (let i = 0; i < words.length; i++) { const w = words[i]; if (w.t < 0.5 && Math.abs(w.x - x) < 80 && Math.abs(w.y - w.t * 30 - y) < 22) y = w.y - w.t * 30 - 24; }
      words.push({ x, y, text, col, t: 0 });
    }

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
      if (s !== lastHud.s || force) { lastHud.s = s; hud.time.textContent = fmtTime(R.t); hud.time.classList.toggle('late', R.t >= 540); betHUD(); }
      const b = R.boss && R.boss.hp > 0 ? R.boss : null;
      const bh = b ? Math.round(100 * b.hp / (b.max || 1)) : -1;
      if (bh !== lastHud.bossHp || force) {
        if (b && lastHud.bossHp < 0) { let nm = b.name; if (!nm) { try { const c = HK.cards && HK.cards.byId(b.id); nm = c && c.name; } catch (e) { /* */ } } hud.bname.textContent = nm || 'BOSS'; }
        lastHud.bossHp = bh; hud.boss.hidden = !b; if (b) hud.bbar.style.width = Math.max(0, bh) + '%';
      }
      if (buildDirty || force) {
        buildDirty = false;
        let html = '';
        for (const w of R.weapons) html += slotHTML(w.id, w.level, false, isEvo(w.id) || w.evo, false);
        if (R.passives && R.passives.length) { html += '<i class="ru-br"></i>'; for (const p of R.passives) html += slotHTML(p.id, p.level, true, false, true); }
        hud.build.innerHTML = html;
      }
    }

    // build-strip slot: icon + level pips (evolved weapons get the gold frame instead)
    function slotHTML(id, lv, pas, evo, small) {
      let pips = '';
      if (!evo) { const mx = maxLv(id); pips = '<u>'; for (let k = 1; k <= mx; k++) pips += k <= lv ? '<i class="on"></i>' : '<i></i>'; pips += '</u>'; }
      return `<span class="${evo ? 'evo' : pas ? 'pas' : ''}${small ? ' sm' : ''}">${iconSVG(id, small ? 25 : 29)}${pips}</span>`;
    }

    // ---------------- banners
    let banTimer = 0;
    const POI_BAN = { cache: ['Supply cache!', 'gold', 'A chest for you'], fountain: ['Healing fountain!', 'evo', '+50% HP'], vault: ['Vault cracked!', 'gold', 'Coins everywhere!'],
      relic: ['Relic claimed!', 'evo', '+12% damage, +15 max HP'] };
    function onPoi(e) {
      const b = POI_BAN[e.kind] || POI_BAN.cache, wa = HK.worldart;
      const svg = wa && wa.poiSVG ? wa.poiSVG(e.kind, 44) : '';
      if (e.again) addWord(e.x, e.y - 90, b[2], '#7fdcff');
      else showBanner(e.name || b[0], b[1], b[0] + ' ' + b[2], svg);
      for (let k = 0; k < (reduced ? 2 : 8); k++) { const a = k / 8 * TAU; addP(2, e.x + Math.cos(a) * 30, e.y - 30 + Math.sin(a) * 18, Math.cos(a) * 60, Math.sin(a) * 40 - 30, 0.6, 9, (wa && wa.POI_COL && wa.POI_COL[e.kind]) || '#ffe48a'); }
    }
    function showBanner(text, cls, small, svg) {
      const body = `${esc(text)}${small ? `<small>${esc(small)}</small>` : ''}`;
      banner.innerHTML = `<div class="${cls || ''}">${svg ? svg + '<span>' + body + '</span>' : body}</div>`;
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
          case 'kill':
            deathPuff(e.x, e.y, e.id, e.size || (e.boss ? 100 : e.elite ? 62 : 36));
            if (e.boss || e.mini) { for (let k = 0; k < (reduced ? 1 : 3); k++) addP(2, e.x, e.y - 20, 0, 0, 0.6 + k * 0.2, 120 + k * 40, '#ffe48a'); kick(6, 0.3); hitStop = Math.max(hitStop, 0.065); }
            if (e.id === 'piggy') { pigBurst(e.x, e.y); pigOn = false; pigRef = null; showBanner('Piggy busted!', 'gold', 'Grab the loot!'); }
            break;
          case 'super': onSuper(e); break;
          case 'superReady': if (!R.over) addWord(R.hero.x, R.hero.y - 74, 'SUPER READY!', '#ffe14d'); break;
          case 'piggy': pigOn = true; pigRef = null; pigLost = 0; showBanner('A Piggy Bandit appeared!', 'pig', 'Catch it!', PIG_SVG); break;
          case 'piggyEscape': {
            const x = e.x != null ? e.x : pigX, y = e.y != null ? e.y : pigY;
            if (pigOn || e.x != null) for (let k = 0; k < (reduced ? 2 : 6); k++) { const a = k / 6 * TAU; addP(0, x + Math.cos(a) * 12, y - 16 + Math.sin(a) * 8, Math.cos(a) * 50, Math.sin(a) * 30 - 20, 0.5, 9, '#f2eefa'); }
            pigOn = false; pigRef = null; showBanner('It got away!', 'meh', 'Next time, piggy...');
            break;
          }
          case 'combo': onCombo(e); break;
          case 'poiclaim': onPoi(e); break;
          case 'poiguard': showBanner('Relic guards!', 'warn', 'Elites protect ' + (e.name || 'the relic')); break;
          case 'poiready': if (!R.over) addWord(e.x, e.y - 90, 'REFILLED!', '#7fdcff'); break;
          case 'levelup': levelGlow = 1; break;
          case 'pickup': onPickup(e); break;
          case 'bosswarn': showBanner('WARNING!', 'warn', (e.name || 'A boss') + ' is coming'); break;
          case 'bossspawn': showBanner(e.final ? 'FINAL BOSS!' : 'BOSS!', 'warn', e.name || ''); kick(5, 0.35); break;
          case 'bossmove': onBossMove(e); break;
          case 'bossphase': onBossPhase(e); break;
          case 'bossimpact': onBossImpact(e); break;
          case 'boom': {
            if (e.weapon === 'super') { superBoom(e.x, e.y, e.r || 120); break; }
            if (e.weapon === 'lucky_penny') { luckyPop(e.x, e.y, e.r || 60); break; }
            if (e.weapon === 'phoenix_feather') { phoenixBlast(e.x, e.y, e.r || 200); break; }
            const g = glyphOf(e.weapon);
            if (g && HK.worldart && HK.worldart.drawLanding) { addLanding(e.x, e.y, e.r || 50, g); addP(2, e.x, e.y, 0, 0, 0.3, (e.r || 50) * 1.05, '#fff6d8'); if ((e.r || 50) > 60) kick(2.5, 0.12); }
            else boom(e.x, e.y, e.r || 50);
            break;
          }
          case 'herohit': hurtGlow = Math.min(1, hurtGlow + 0.55); kick(3.5, 0.16); if (e.dmg) addNum(R.hero.x, R.hero.y - 46, e.dmg, 2); if (e.dmg >= (R.hero.max || 100) * 0.08) punch(Math.min(9, 4 + 40 * e.dmg / (R.hero.max || 100))); break;
          case 'evolve': { const d = findDef(e.id); showBanner('EVOLVED!', 'evo', d ? d.name : ''); break; }
          case 'swarm': case 'wave': case 'event': case 'special': if (e.text || e.name) showBanner(e.text || e.name, '', e.sub || ''); break;
          case 'revive': showBanner('Back from the dead!', 'evo', 'Revive used'); addP(2, R.hero.x, R.hero.y - 10, 0, 0, 0.7, 160, '#bff0ff'); break;
          case 'chest': break;
          case 'perk': onPerk(e); break;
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
        case 'coin': if (e.v >= 5) addWord(x, y - 24, '+' + e.v, '#ffd34d'); for (let k = 0; k < (reduced ? 1 : 4); k++) addP(4, x, y - 6, (Math.random() - 0.5) * 60, -60 - Math.random() * 40, 0.5, 3, '#ffd34d'); break;
        default: break;
      }
    }
    // passive perks (v6): small readable pops, no flashes
    function onPerk(e) {
      const h = R.hero, x = e.x != null ? e.x : h.x, y = e.y != null ? e.y : h.y;
      switch (e.id) {
        case 'piggy_bank': addWord(x, y - 64, '+' + (e.gold || 1) + ' interest', '#ffd34d'); for (let k = 0; k < (reduced ? 1 : 4); k++) addP(4, x, y - 20, (Math.random() - 0.5) * 70, -70 - Math.random() * 40, 0.6, 3, '#ffd34d'); break;
        case 'thick_skull': addWord(x, y - 64, 'BONK! Blocked', '#d8dce8'); addP(2, x, y - 24, 0, 0, 0.35, 70, '#e8ecf8'); break;
        case 'second_wind': addWord(x, y - 64, 'SECOND WIND!', '#8de8ff'); addP(2, x, y - 20, 0, 0, 0.6, 110, '#bff0ff'); break;
        case 'phoenix_feather': addWord(x, y - 74, 'REBORN!', '#ffb347'); break;
        default: if (e.gold) addWord(x, y - 60, '+' + e.gold, '#ffd34d'); break;
      }
    }
    function luckyPop(x, y, r) {
      addP(2, x, y - 10, 0, 0, 0.4, r, '#9cff7a');
      const n = reduced ? 2 : 5;
      for (let i = 0; i < n; i++) { const a = i / n * TAU; addP(4, x, y - 10, Math.cos(a) * r * 1.6, Math.sin(a) * r * 1.2 - 40, 0.55, 4, i & 1 ? '#ffd34d' : '#6fe05a'); }
    }
    function phoenixBlast(x, y, r) {
      kick(8, 0.4);
      addP(2, x, y - 10, 0, 0, 0.6, r, '#ff8a3d'); addP(2, x, y - 10, 0, 0, 0.8, r * 1.25, '#ffd34d');
      const n = reduced ? 6 : 18;
      for (let i = 0; i < n; i++) { const a = i / n * TAU; addP(0, x + Math.cos(a) * 20, y - 10 + Math.sin(a) * 14, Math.cos(a) * r * 1.4, Math.sin(a) * r - 30, 0.6, 16 + (i % 3) * 5, i % 3 === 0 ? '#ffd34d' : i % 3 === 1 ? '#ff8a3d' : '#ff4a2a'); }
    }
    function boom(x, y, r) {
      addP(2, x, y, 0, 0, 0.35, r * 1.1, '#ffe48a');
      const n = reduced ? 2 : 6;
      for (let i = 0; i < n; i++) { const a = i / n * TAU + Math.random() * 0.5; addP(0, x + Math.cos(a) * r * 0.3, y + Math.sin(a) * r * 0.2, Math.cos(a) * r * 0.9, Math.sin(a) * r * 0.6, 0.45, r * 0.22, i % 2 ? '#fff1c8' : '#ffd08a'); }
      if (r > 60) kick(2.5, 0.12);
    }
    // super-sized booms (dash landings, freeze shatter, vortex blast): rings and debris instead of smoke blobs
    function superBoom(x, y, r) {
      let fz = null;
      for (let i = 0; i < SV.length; i++) if (SV[i].on && SV[i].type === 'freeze') fz = SV[i];
      if (fz) {
        // shatter: ice shards fly off every frozen foe on screen
        let n = 0;
        for (let i = 0; i < vis.length && n < (reduced ? 12 : 40); i++) {
          const e = vis[i]; if (!isFrozen(e) && !(e.stunT > 0)) continue; n++;
          for (let k = 0; k < 2; k++) { const a = -Math.PI / 2 + (Math.random() - 0.5) * 2.4; addP(5, e.x, e.y - (e.size || 36) * 0.4, Math.cos(a) * (90 + Math.random() * 90), Math.sin(a) * 120 - 60, 0.6, 12 + Math.random() * 6, 'shard'); }
        }
        kick(6, 0.25);
        return;
      }
      const rr = Math.min(r, 320), col = SV[0].on ? SV[0].col : '#ffe48a';
      addP(2, x, y - 8, 0, 0, 0.45, rr * 1.15, col);
      addP(2, x, y - 8, 0, 0, 0.6, rr * 1.5, '#ffffff');
      const n = reduced ? 3 : 9;
      for (let k = 0; k < n; k++) { const a = k / n * TAU + Math.random() * 0.4; addP(5, x, y - 12, Math.cos(a) * (150 + Math.random() * 120), Math.sin(a) * 110 - 180, 0.75, 12 + (k % 3) * 4, ROCKS[k % 3]); }
      kick(rr > 150 ? 8 : 4, 0.22);
    }
    function burst(x, y, col) {
      addP(2, x, y + 20, 0, 0, 0.45, 90, col);
      const n = reduced ? 4 : 14;
      for (let k = 0; k < n; k++) { const a = k / n * TAU; addP(1, x, y, Math.cos(a) * 150, Math.sin(a) * 150 - 40, 0.45, 4, k % 2 ? '#ffffff' : col); }
    }
    // ---------------- v4 boss moves: name tag over the boss, PHASE 2 banner, impact juice when a telegraph resolves
    const TAG_LIFE = 1.9;
    let tagCv = null, tagX = null, tagW = 0, tagH = 0, tagT = -1, tagE = null, tagUid = -1, tagPX = 0, tagPY = 0, camYNow = 0, camXNow = 0;
    const angry = [];   // uids of bosses in phase 2 (a handful per run)
    function bossByUid(uid) {
      const en = R.enemies;
      if (uid != null) for (let i = 0; i < en.length; i++) if (en[i].uid === uid) return en[i];
      return R.boss && R.boss.hp > 0 ? R.boss : null;
    }
    function isAngry(e) { return e.p2 === true || e.phase2 === true || (e.uid != null && angry.indexOf(e.uid) >= 0); }
    function makeTag(text) {
      const k = Math.min(3, Math.max(1, dpr * Z)), fs = 16, h = 30, tail = 7, ic = 22, pad = 10;
      if (!tagCv) { tagCv = mkCanvas(8, 8); tagX = tagCv.getContext('2d'); }
      const x = tagX;
      x.setTransform(1, 0, 0, 1, 0, 0);
      x.font = `900 ${fs}px system-ui,-apple-system,"Segoe UI",Roboto,sans-serif`;
      const tw = Math.ceil(x.measureText(text).width), w = pad + ic + 6 + tw + pad + 4;
      tagW = w + 8; tagH = h + tail + 8;
      tagCv.width = Math.ceil(tagW * k); tagCv.height = Math.ceil(tagH * k);
      x.setTransform(k, 0, 0, k, 0, 0); x.clearRect(0, 0, tagW, tagH);
      x.lineJoin = 'round'; x.lineCap = 'round';
      const bx = 4, by = 3;
      const pill = (dy) => { x.beginPath(); x.roundRect(bx, by + dy, w, h, h / 2); x.moveTo(bx + w / 2 - 8, by + h + dy - 1); x.lineTo(bx + w / 2, by + h + tail + dy); x.lineTo(bx + w / 2 + 8, by + h + dy - 1); };
      pill(3); x.fillStyle = 'rgba(0,0,0,.4)'; x.fill();
      pill(0); const g = x.createLinearGradient(0, by, 0, by + h); g.addColorStop(0, '#ff9a5a'); g.addColorStop(0.55, '#f0402e'); g.addColorStop(1, '#b8182c');
      x.fillStyle = g; x.fill(); x.lineWidth = 3; x.strokeStyle = OL; x.stroke();
      x.beginPath(); x.roundRect(bx + 8, by + 4, w - 16, 5, 2.5); x.fillStyle = 'rgba(255,255,255,.35)'; x.fill();
      // warning triangle
      const cx = bx + pad + ic / 2, cy = by + h / 2 + 1;
      x.beginPath(); x.moveTo(cx, cy - 9); x.lineTo(cx + 10, cy + 8); x.lineTo(cx - 10, cy + 8); x.closePath(); x.fillStyle = '#ffd34d'; x.fill(); x.lineWidth = 2.4; x.strokeStyle = OL; x.stroke();
      x.fillStyle = OL; x.fillRect(cx - 1.3, cy - 4, 2.6, 7); x.fillRect(cx - 1.3, cy + 4.4, 2.6, 2.4);
      x.font = `900 ${fs}px system-ui,-apple-system,"Segoe UI",Roboto,sans-serif`; x.textBaseline = 'middle'; x.textAlign = 'left';
      const tx = bx + pad + ic + 6, ty = by + h / 2 + 1;
      x.lineWidth = 4.4; x.strokeStyle = OL; x.strokeText(text, tx, ty); x.fillStyle = '#ffffff'; x.fillText(text, tx, ty);
    }
    function onBossMove(e) {
      const nm = String(e.name || e.id || '').trim();
      if (!nm) return;
      const text = (nm.toUpperCase() + (/[!?]$/.test(nm) ? '' : '!')).slice(0, 32);
      makeTag(text); tagT = 0; tagUid = e.boss != null ? e.boss : -1;
      tagE = bossByUid(e.boss); tagPX = e.x != null ? e.x : tagE ? tagE.x : R.hero.x; tagPY = e.y != null ? e.y : tagE ? tagE.y : R.hero.y;
    }
    function drawBossTag(dt) {
      if (tagT < 0 || !tagCv) return;
      tagT += dt;
      if (tagT > TAG_LIFE) { tagT = -1; tagE = null; return; }
      const E = tagE && tagE.hp > 0 && (tagUid < 0 || tagE.uid === tagUid) ? tagE : null;
      if (E) { tagPX = E.x; tagPY = E.y - (E.size || 100) * 0.98 - 6; }
      const minY = camYNow + (Math.min(150, vh * 0.2) + 24) / Z;   // keep it below the HUD strip
      const y = Math.max(minY + tagH, tagPY), tt = tagT;   // y is the tag's bottom edge
      const s = reduced ? 1 : tt < 0.1 ? 0.55 + tt * 6.5 : tt < 0.2 ? 1.2 - (tt - 0.1) * 2 : 1;
      ctx.globalAlpha = reduced ? Math.min(1, tt / 0.15, (TAG_LIFE - tt) / 0.35) : Math.min(1, (TAG_LIFE - tt) / 0.35);
      const w = tagW * s, h = tagH * s, rise = reduced ? 0 : Math.min(1, tt * 5) * 6;
      const px = Math.max(camXNow + w / 2 + 6, Math.min(camXNow + ww - w / 2 - 6, tagPX));   // never off the screen edge
      ctx.drawImage(tagCv, px - w / 2, y - h - rise, w, h);
      ctx.globalAlpha = 1;
    }
    function onBossPhase(e) {
      const b = bossByUid(e.boss);
      if (b && b.uid != null && angry.indexOf(b.uid) < 0) { angry.push(b.uid); if (angry.length > 8) angry.shift(); }
      showBanner('PHASE 2!', 'phase', e.moveName ? 'New move: ' + e.moveName : (e.name || (b && b.name) || 'The boss') + ' gets serious');
      kick(7, 0.4);
      if (b) {
        addP(2, b.x, b.y - 30, 0, 0, 0.55, 150, '#ff5c9a'); addP(2, b.x, b.y - 30, 0, 0, 0.8, 220, '#ffd34d');
        for (let k = 0; k < (reduced ? 3 : 10); k++) { const a = k / 10 * TAU; addP(1, b.x, b.y - 40, Math.cos(a) * 170, Math.sin(a) * 120 - 60, 0.6, 5, k & 1 ? '#ffd34d' : '#ff5c9a'); }
        addWord(b.x, b.y - (b.size || 100) - 20, 'ENRAGED!', '#ff5c9a');
      }
    }
    function rockBurst(x, y, r, n) {
      for (let k = 0; k < n; k++) { const a = k / n * TAU + Math.random() * 0.5, v = (0.8 + Math.random() * 0.6) * Math.min(260, 90 + r); addP(5, x + Math.cos(a) * r * 0.3, y - 8 + Math.sin(a) * r * 0.2, Math.cos(a) * v, Math.sin(a) * v * 0.6 - 160, 0.7, 10 + (k % 3) * 4, ROCKS[k % 3]); }
    }
    function dustRing(x, y, r, n, col) {
      for (let k = 0; k < n; k++) { const a = k / n * TAU; addP(0, x + Math.cos(a) * r * 0.8, y + Math.sin(a) * r * 0.45, Math.cos(a) * r * 0.9, Math.sin(a) * r * 0.5, 0.5, Math.max(8, r * 0.14), col || '#efe3cf'); }
    }
    const FXP = { x: 0, y: 0 };
    function fxPt(f, i) { const p = f.pts, n = f.n | 0; if (p && n > 0) { if (i >= n || p.length < i * 2 + 2) return false; FXP.x = p[i * 2]; FXP.y = p[i * 2 + 1]; return true; } if (i) return false; FXP.x = f.x; FXP.y = f.y; return true; }
    // a boss move record flipped to 'hit': small juice for the moves that have no 'bossimpact' event
    function onBossFx(f) {
      f._ph = f.phase;
      if (f.phase !== 'hit') return;
      const x = f.x, y = f.y, few = reduced;
      switch (f.move) {
        case 'charge': dustRing(x, y, 40, few ? 2 : 6); kick(3, 0.15); break;
        case 'summon': for (let i = 0; fxPt(f, i); i++) addP(2, FXP.x, FXP.y - 10, 0, 0, 0.4, 70, '#e0b0ff'); break;
        case 'sweep': case 'breath': kick(2.5, 0.2); break;
        case 'clone': for (let i = 0; fxPt(f, i); i++) { addP(2, FXP.x, FXP.y - 30, 0, 0, 0.45, 90, '#9ff6ff'); dustRing(FXP.x, FXP.y, 30, few ? 2 : 5, '#d8f8ff'); } break;
        case 'ring': case 'fan': case 'spiral': case 'homing': addP(2, x, y - 20, 0, 0, 0.35, 80, '#ff8aa0'); break;
        case 'trail': dustRing(x, y, 30, few ? 2 : 4, '#b8e890'); break;
        default: break;
      }
    }
    // bossimpact{move, x, y, r, boss}: leap, slam, blink swipe, meteor (one per circle), pull chomp, shield pulse
    function onBossImpact(e) {
      const x = e.x, y = e.y, r = e.r || 80, few = reduced;
      switch (e.move) {
        case 'leap': case 'slam':
          rockBurst(x, y, r, few ? 3 : 10); dustRing(x, y, r, few ? 3 : 8);
          addP(2, x, y, 0, 0, 0.45, r * 1.4, '#ffd08a'); kick(e.move === 'slam' ? 7 : 6, 0.3); hitStop = Math.max(hitStop, 0.04); break;
        case 'meteor':
          rockBurst(x, y, r, few ? 1 : 4); for (let k = 0; k < (few ? 2 : 6); k++) { const a = Math.random() * TAU; addP(1, x, y - 10, Math.cos(a) * 140, Math.sin(a) * 90 - 120, 0.55, 4, k & 1 ? '#ffd34d' : '#ff6a2b'); }
          kick(4, 0.2); break;
        case 'blink': dustRing(x, y, 30, few ? 2 : 5, '#8a7aa8'); for (let k = 0; k < (few ? 2 : 5); k++) addP(1, x, y - 20, (Math.random() - 0.5) * 200, -80 - Math.random() * 80, 0.4, 4, '#ff9ab0'); kick(3, 0.14); break;
        case 'pull': rockBurst(x, y, r, few ? 2 : 6); addP(2, x, y, 0, 0, 0.4, r * 1.3, '#ff8aa0'); kick(6, 0.25); break;
        case 'shield': addP(2, x, y - 10, 0, 0, 0.45, r * 1.15, '#ffe98a'); kick(2, 0.12); break;
        default: addP(2, x, y, 0, 0, 0.4, r * 1.2, '#ffd08a'); kick(3, 0.15);
      }
    }
    function kick(mag, t) { if (reduced) return; shakeMag = Math.max(shakeMag, mag); shakeT = Math.max(shakeT, t); }
    function punch(mag) {
      if (reduced) return;
      const a = (R.hero.face || 1) > 0 ? Math.PI : 0;
      punchX = Math.cos(a) * mag; punchY = -mag * 0.5; punchT = 0.26;
    }

    // ---------------- SUPER: button, cut-in banner, tutorial pointer
    const HAS_SUPER = !!(HK.run && typeof HK.run.useSuper === 'function');
    const SUP_C = 207.35;
    let supInfo = null, supQ = -1, supReady = false, supPress = 0, supFiredAt = 0, tutT = -1, sbanTimer = 0, heroBig = '';
    const tut = tutGet();
    function getSupInfo() {
      if (supInfo) return supInfo;
      let s = R.superInfo || (R.hero && R.hero.super) || null;
      if ((!s || typeof s !== 'object') && W().heroSuper) { try { s = W().heroSuper(heroId); } catch (e) { s = null; } }
      if (s && typeof s === 'object') {
        const type = s.type || s.id || 'nova';
        supInfo = { type, name: s.name || 'Super!', color: s.color || SUP_COL[type] || '#ffd34d', desc: s.desc || '' };
      }
      return supInfo;
    }
    function heroArt(size) { try { return HK.art.charSVG(heroId, size); } catch (e) { return ''; } }
    function setupSuperBtn() {
      if (!HAS_SUPER) return;
      const info = getSupInfo(), type = info ? info.type : 'nova', col = info ? info.color : SUP_COL.nova;
      supBtn.style.setProperty('--sc', col);
      // head-and-shoulders crop of the hero sticker
      supBtn.querySelector('.pt').innerHTML = heroArt(66).replace(/viewBox="[^"]*"/, 'viewBox="9 3 46 46"');
      let ic = '';
      try { ic = HK.worldart && HK.worldart.iconSVG ? HK.worldart.iconSVG('super_' + type, 34) : ''; } catch (e) { ic = ''; }
      supBtn.querySelector('.bd').innerHTML = ic;
      supBtn.setAttribute('aria-label', 'Super move: ' + (info ? info.name : 'Super') + ' (Space)');
    }
    setupSuperBtn();
    function updateSuper(dt) {
      if (!HAS_SUPER) return;
      const h = R.hero, c = h.superCharge;
      if (c == null || endShown) { if (!supBtn.hidden) supBtn.hidden = true; return; }
      if (supBtn.hidden) { supBtn.hidden = false; if (!supInfo) setupSuperBtn(); }
      const rd = !!h.superReady, q = rd ? 100 : Math.floor(Math.max(0, Math.min(1, c)) * 100);
      if (q !== supQ) { supQ = q; supFill.setAttribute('stroke-dashoffset', (SUP_C * (1 - q / 100)).toFixed(1)); supFill.style.opacity = q > 0 ? '1' : '0'; if (!rd) supLb.textContent = q + '%'; }
      if (rd !== supReady) {
        supReady = rd; supBtn.classList.toggle('ready', rd); supLb.textContent = rd ? 'SUPER!' : q + '%';
        if (rd && !tut.super && tutT < 0 && !R.over) { tutT = 0; tutEl.hidden = false; tutEl.style.opacity = '1'; }
      }
      if (supPress > 0 && (supPress -= dt) <= 0) supBtn.classList.remove('press');
      // a few gold twinkles around the hero while the super waits
      if (supReady && !reduced && (frameN % 14) === 0 && modal.hidden && !paused) { const an = Math.random() * TAU; addP(6, h.x + Math.cos(an) * 26, h.y - 20 + Math.sin(an) * 22, 0, -30, 0.7, 9, 'twinkle'); }
      if (tutT >= 0 && !paused && modal.hidden) { tutT += dt; if (tutT > 14) hideTut(true); }
    }
    function hideTut(done) {
      if (tutT < 0) return;
      tutT = -1; tutEl.style.opacity = '0'; setTimeout(() => { tutEl.hidden = true; }, 400);
      if (done) { tut.super = 1; tutSet('super'); }
    }
    function trySuper() {
      if (!HAS_SUPER || !alive || paused || endShown || R.over || R.pending || !modal.hidden || pendT > 0) return false;
      if (!R.hero.superReady) return false;
      let ok = false;
      try { ok = !!HK.run.useSuper(R); } catch (e) { ok = false; }
      if (!ok) return false;
      supFiredAt = performance.now();
      supBtn.classList.add('press'); supPress = 0.14;
      hideTut(true);
      let has = false;
      const evs = R.events; if (evs) for (let i = 0; i < evs.length; i++) if (evs[i].type === 'super') { has = true; break; }
      if (!has) onSuper({ type: 'super', super: supInfo ? supInfo.type : 'nova', x: R.hero.x, y: R.hero.y, name: supInfo ? supInfo.name : '' });
      updateSuper(0);
      return true;
    }
    // fire on pointerdown (not click) so a second finger works while the first one steers
    supBtn.addEventListener('pointerdown', (ev) => { ev.preventDefault(); ev.stopPropagation(); trySuper(); });
    supBtn.addEventListener('click', (ev) => { ev.preventDefault(); if (performance.now() - supFiredAt > 500 && ev.detail === 0) trySuper(); });
    function showSuperBanner(name, type, col) {
      clearTimeout(banTimer); banner.innerHTML = '';
      sban.style.setProperty('--sc', col); sban.style.setProperty('--sd', mixHex(col, '#1c1526', 0.45));
      if (!heroBig) heroBig = heroArt(136);
      sban.querySelector('.hp').innerHTML = heroBig;
      let ic = ''; try { ic = HK.worldart && HK.worldart.iconSVG ? HK.worldart.iconSVG('super_' + type, 22) : ''; } catch (e) { ic = ''; }
      sban.querySelector('small').innerHTML = ic + 'SUPER MOVE';
      const b = sban.querySelector('b'), nm = String(name || 'Super').toUpperCase().replace(/!+$/, '') + '!';
      b.textContent = nm; b.className = nm.length > 17 ? 'long' : '';
      sban.classList.remove('on'); void sban.offsetWidth; sban.classList.add('on');
      clearTimeout(sbanTimer); sbanTimer = setTimeout(() => sban.classList.remove('on'), reduced ? 1050 : 1400);
    }

    // ---------------- SUPER: world + screen effects (driven by the 'super' event, synced to R.fx {kind:'super'} records)
    const SV = [];
    for (let i = 0; i < 3; i++) SV.push({ on: false, type: '', t: 0, life: 1, x: 0, y: 0, r: 0, col: '#fff', rec: null, seed: 0, ex: false });
    const DRN = 12, drX = new Float32Array(DRN), drY = new Float32Array(DRN);
    let drN = 0;
    const TRN = 16, trX = new Float32Array(TRN), trY = new Float32Array(TRN), trT = new Float32Array(TRN).fill(-9), trF = new Int8Array(TRN);
    let trHead = 0, trLast = -9, washA = 0, washCol = '#ffffff', focusA = 0, focusCol = '#ffffff';
    let supOn = { nova: 0, dash: 0, freeze: 0, barrage: 0, heal: 0, rage: 0, army: 0, vortex: 0, bubble: 0 };
    const DASH_ICE = [7, 9], NODASH = [];
    function spr(name, x, y, size, rot) { const w = HK.worldart; if (w && w.drawFxSprite) w.drawFxSprite(ctx, name, x, y, size, rot); }
    function onSuper(e) {
      const info = getSupInfo();
      const type = e.super || e.superType || (info && info.type) || 'nova';
      const col = (info && info.type === type && info.color) || SUP_COL[type] || '#ffd34d';
      hitStop = Math.max(hitStop, 0.12);
      showSuperBanner(e.name || (info && info.name) || 'Super', type, col);
      if (type === 'choke') chokeA = 1;   // one soft dark-purple vignette swell (fades out, never blinks)
      let sv = null;
      for (let i = 0; i < SV.length; i++) if (!SV[i].on) { sv = SV[i]; break; }
      if (!sv) { sv = SV[0]; for (let i = 1; i < SV.length; i++) if (SV[i].t / SV[i].life > sv.t / sv.life) sv = SV[i]; }
      const h = R.hero;
      sv.on = true; sv.type = type; sv.t = 0; sv.life = (SUP_LIFE[type] || 1.5) * (reduced && SUP_SHORT[type] ? 0.6 : 1);
      sv.x = e.x != null ? e.x : h.x; sv.y = e.y != null ? e.y : h.y; sv.r = e.r || 0; sv.col = col; sv.rec = null; sv.seed = (Math.random() * 100000) | 0; sv.ex = false;
      washCol = col; washA = reduced ? 0.1 : 0.2;
      if (!reduced) { focusCol = col; focusA = 1; }
      const n = reduced ? 4 : 12;
      switch (type) {
        case 'nova':
          kick(11, 0.5);
          for (let i = 0; i < n; i++) { const a = i / n * TAU; addP(1, sv.x, sv.y - 20, Math.cos(a) * 340, Math.sin(a) * 260 - 80, 0.6, 5, i & 1 ? '#ffffff' : col); }
          break;
        case 'dash': trT.fill(-9); trLast = -9; kick(4, 0.2); break;
        case 'freeze':
          kick(5, 0.25);
          for (let i = 0; i < n; i++) { const a = i / n * TAU; addP(6, sv.x, sv.y - 24, Math.cos(a) * 160, Math.sin(a) * 120, 1.1, 18, 'flake'); }
          break;
        case 'barrage': kick(4, 0.25); break;
        case 'heal': {
          drN = 0;
          const en = R.enemies;
          for (let i = 0; i < en.length && drN < DRN; i++) { const q = en[i]; if (q.dead) continue; const dx = q.x - h.x, dy = q.y - h.y; if (dx * dx + dy * dy < 240 * 240) { drX[drN] = q.x; drY[drN] = q.y - (q.size || 36) * 0.4; drN++; } }
          addWord(h.x, h.y - 70, '+HP', '#8dff9a');
          break;
        }
        case 'rage': kick(6, 0.3); addWord(h.x, h.y - 74, 'RAGE!', '#ffb21e'); break;
        case 'army':
          for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; addP(6, h.x + Math.cos(a) * 60, h.y - 14 + Math.sin(a) * 44, Math.cos(a) * 40, Math.sin(a) * 30 - 20, 0.7, 46, 'cloud'); }
          for (let i = 0; i < n; i++) { const a = Math.random() * TAU; addP(1, h.x, h.y - 30, Math.cos(a) * 200, Math.sin(a) * 160 - 120, 0.8, 5, i % 3 === 0 ? '#ffd34d' : i % 3 === 1 ? '#5ac8ff' : '#ff70a6'); }
          break;
        case 'vortex': kick(3, 0.2); break;
        case 'bubble': addP(2, h.x, h.y - 24, 0, 0, 0.5, 120, '#bdf2ff'); break;
        case 'choke': kick(3, 0.2); addP(2, h.x, h.y - 24, 0, 0, 0.6, 150, '#c89bff'); break;
        default: break;
      }
    }
    function vxPull(sv) { return sv.rec && sv.rec.pull > 0 ? sv.rec.pull : sv.life * 0.67; }
    function endSuper(sv) {
      sv.on = false; sv.rec = null;
      if (sv.type === 'bubble') {
        const h = R.hero, n = reduced ? 4 : 10;
        addP(2, h.x, h.y - 24, 0, 0, 0.4, 90, '#e8fbff');
        for (let i = 0; i < n; i++) { const a = i / n * TAU; addP(5, h.x + Math.cos(a) * 46, h.y - 24 + Math.sin(a) * 46, Math.cos(a) * 140, Math.sin(a) * 110 - 120, 0.6, 12, 'drop'); }
      }
    }
    function updateSupers(dt) {
      supOn.nova = supOn.dash = supOn.freeze = supOn.barrage = supOn.heal = supOn.rage = supOn.army = supOn.vortex = supOn.bubble = 0;
      const fx = R.fx;
      for (let i = 0; i < SV.length; i++) {
        const sv = SV[i];
        if (!sv.on) continue;
        // find / keep the engine record for this super (position, radius and, for timed buffs, its clock)
        if (fx) {
          if (sv.rec && fx.indexOf(sv.rec) < 0) sv.rec = null;
          if (!sv.rec && sv.t < 0.5) for (let j = 0; j < fx.length; j++) { const f = fx[j]; if (f.kind === 'super' && f.type === sv.type && (SV[0].rec !== f) && (SV[1].rec !== f) && (SV[2].rec !== f)) { sv.rec = f; break; } }
        }
        const rec = sv.rec;
        sv.t += dt;
        if (rec) {
          if (rec.x != null) { sv.x = rec.x; sv.y = rec.y; }
          if (rec.r) sv.r = rec.r;
          if (!SUP_SHORT[sv.type] && rec.life > 0) { sv.life = rec.life; if (rec.t != null) sv.t = rec.t; }
        }
        if (sv.t >= sv.life) { endSuper(sv); continue; }
        supOn[sv.type] = 1;
        if (sv.type === 'vortex' && !sv.ex && sv.t >= vxPull(sv)) {
          sv.ex = true; kick(10, 0.45);
          addP(2, sv.x, sv.y, 0, 0, 0.55, 260, sv.col); addP(2, sv.x, sv.y, 0, 0, 0.8, 380, '#ffffff');
          const n = reduced ? 5 : 16;
          for (let k = 0; k < n; k++) { const a = k / n * TAU; addP(5, sv.x, sv.y - 10, Math.cos(a) * 320, Math.sin(a) * 240 - 200, 0.9, 14 + (k % 3) * 4, ROCKS[k % 3]); }
        }
        // ambient particles
        if (dt > 0) {
          const h = R.hero;
          if (sv.type === 'rage' && (frameN & 1) === 0) addP(6, h.x + (Math.random() - 0.5) * 50, h.y - 6 - Math.random() * 30, (Math.random() - 0.5) * 20, -70 - Math.random() * 60, 0.7, 7 + Math.random() * 6, 'spark');
          if (sv.type === 'freeze' && !reduced && (frameN & 1) === 0) addP(6, R.hero.x - ww / 2 + Math.random() * ww, R.hero.y - wh / 2 + Math.random() * wh * 0.6, 10 + Math.random() * 20, 50 + Math.random() * 40, 1.6, 9 + Math.random() * 7, 'flake');
          if (sv.type === 'heal' && (frameN & 3) === 0) addP(6, h.x + (Math.random() - 0.5) * 60, h.y - Math.random() * 20, 0, -60 - Math.random() * 40, 0.8, 12, Math.random() < 0.5 ? 'plus' : 'heart');
          if (sv.type === 'dash' && (h.dashing === undefined || h.dashing) && vt - trLast >= 0.022) { trX[trHead] = h.x; trY[trHead] = h.y; trT[trHead] = vt; trF[trHead] = h.face || 1; trHead = (trHead + 1) % TRN; trLast = vt; if ((frameN & 3) === 0) addP(0, h.x, h.y - 4, (Math.random() - 0.5) * 30, -10, 0.4, 7, '#f2eefa'); }
          if (sv.type === 'bubble' && !reduced && (frameN & 7) === 0) { const a = Math.random() * TAU; addP(6, h.x + Math.cos(a) * 40, h.y - 24 + Math.sin(a) * 40, 0, -40, 0.9, 7, 'drop'); }
        }
      }
      if (washA > 0) washA = Math.max(0, washA - dt * 0.45);
      if (focusA > 0) focusA = Math.max(0, focusA - dt * 2.2);
    }
    // ground layer (under the crowd)
    function drawSupersGround() {
      for (let i = 0; i < SV.length; i++) {
        const s = SV[i]; if (!s.on) continue;
        const t = s.t, q = t / s.life, fade = Math.min(1, t / 0.15, (s.life - t) / 0.35);
        if (s.type === 'nova') {
          const a = q < 0.6 ? 1 : (1 - q) / 0.4;
          // scorched crater with a raised rim and jagged ground cracks
          const grow = Math.min(1, t / 0.12);
          ctx.globalAlpha = 0.35 * a; ctx.fillStyle = OL; ctx.beginPath(); ctx.ellipse(s.x, s.y, 62 * grow, 40 * grow, 0, 0, TAU); ctx.fill();
          ctx.globalAlpha = 0.55 * a; ctx.lineWidth = 5; ctx.strokeStyle = '#fff3c4'; ctx.beginPath(); ctx.ellipse(s.x, s.y - 2, 62 * grow, 40 * grow, 0, Math.PI * 1.05, Math.PI * 1.95); ctx.stroke();
          ctx.lineJoin = 'miter'; ctx.lineCap = 'butt';
          ctx.beginPath();
          for (let k = 0; k < 7; k++) {
            const an = k / 7 * TAU + hash01(s.seed, k) * 0.6, L = (26 + hash01(s.seed, k + 20) * 34) * grow, r0 = 52 * grow;
            let x = s.x + Math.cos(an) * r0, y = s.y + Math.sin(an) * r0 * 0.66;
            ctx.moveTo(x, y);
            for (let j = 1; j <= 4; j++) { const d = r0 + L * j / 4, jit = (j & 1 ? 1 : -1) * (3 + hash01(s.seed + j, k) * 5); x = s.x + Math.cos(an) * d - Math.sin(an) * jit; y = s.y + (Math.sin(an) * d + Math.cos(an) * jit) * 0.66; ctx.lineTo(x, y); }
          }
          ctx.globalAlpha = 0.85 * a; ctx.strokeStyle = OL; ctx.lineWidth = 4; ctx.stroke();
          ctx.lineJoin = 'round';
        } else if (s.type === 'heal') {
          const h = R.hero, gr = 1 - Math.pow(1 - Math.min(1, t / 0.35), 3), r = 30 + 46 * gr;
          ctx.globalAlpha = 0.3 * fade; ctx.fillStyle = '#5dff8a'; ctx.beginPath(); ctx.ellipse(h.x, h.y + 4, r, r * 0.42, 0, 0, TAU); ctx.fill();
          ctx.globalAlpha = 0.9 * fade; ctx.lineWidth = 6; ctx.strokeStyle = OL; ctx.stroke(); ctx.lineWidth = 3; ctx.strokeStyle = '#b8ffc8';
          ctx.setLineDash(DASH_ICE); ctx.lineDashOffset = -vt * 40; ctx.stroke(); ctx.setLineDash(NODASH);
        } else if (s.type === 'rage') {
          const h = R.hero, rot = vt * 0.9, n = 14;
          ctx.beginPath();
          for (let k = 0; k < n * 2; k++) { const an = rot + k / (n * 2) * TAU, d = k & 1 ? 32 : 50 + (reduced ? 0 : 4 * Math.sin(vt * 6 + k)); const x = h.x + Math.cos(an) * d, y = h.y + 4 + Math.sin(an) * d * 0.42; if (k) ctx.lineTo(x, y); else ctx.moveTo(x, y); }
          ctx.closePath(); ctx.lineJoin = 'round';
          ctx.globalAlpha = 0.9 * fade; ctx.lineWidth = 5; ctx.strokeStyle = OL; ctx.stroke();
          ctx.globalAlpha = 0.75 * fade; ctx.fillStyle = '#ffc21e'; ctx.fill();
          ctx.globalAlpha = 0.9 * fade; ctx.fillStyle = '#fff3a0'; ctx.beginPath(); ctx.ellipse(h.x, h.y + 4, 26, 10, 0, 0, TAU); ctx.fill();
        } else if (s.type === 'vortex' && t < vxPull(s) + 0.08) {
          const pl = vxPull(s), pp = Math.min(1, t / pl), a = Math.min(1, t / 0.2) * (t > pl ? (pl + 0.08 - t) / 0.08 : 1), rr = 170 - 50 * pp;
          const W = HK.worldart; if (W && W.drawGlow) { ctx.globalAlpha = a; W.drawGlow(ctx, s.col, s.x, s.y, rr * 1.2, 1); }
          ctx.globalAlpha = 0.55 * a; ctx.fillStyle = '#2a1a5a'; ctx.beginPath(); ctx.ellipse(s.x, s.y, rr * 0.55, rr * 0.38, 0, 0, TAU); ctx.fill();
          ctx.globalAlpha = 0.8 * a; ctx.fillStyle = OL; ctx.beginPath(); ctx.ellipse(s.x, s.y, 26, 18, 0, 0, TAU); ctx.fill();
        }
      }
      ctx.globalAlpha = 1;
    }
    // just before the hero (over the crowd): ice on frozen foes, dash after-images, rage flames behind the hero
    function isFrozen(e) { return e.frozen > 0 || e.frozenT > 0; }   // only checked while a freeze super is on (the vortex also pins foes)
    function drawSupersMid(t, k) {
      if (supOn.freeze || stasisOn) {
        let fa = 1; for (let i = 0; i < SV.length; i++) if (SV[i].on && SV[i].type === 'freeze') fa = Math.min(1, (SV[i].life - SV[i].t) / 0.4, SV[i].t / 0.12);
        ctx.globalAlpha = fa;
        for (let i = 0; i < vis.length; i++) {
          const e = vis[i]; if (!isFrozen(e)) continue;
          const size = e.size || 36;
          spr('iceblock', e.x, e.y - size * 0.42, size * 1.12, 0);
          if (size > 40) spr('ice', e.x + size * 0.34, e.y - size * 0.06, size * 0.42, 0);
        }
        ctx.globalAlpha = 1;
      }
      for (let i = 0; i < SV.length; i++) {
        const s = SV[i]; if (!s.on) continue;
        const fade = Math.min(1, s.t / 0.15, (s.life - s.t) / 0.35);
        if (s.type === 'dash') drawDashTrail(s, t, k);
        else if (s.type === 'rage') drawRageFlames(s, fade, false);
        else if (s.type === 'heal') {
          const h = R.hero, W = HK.worldart;
          if (W && W.drawGlow) { ctx.globalAlpha = fade; W.drawGlow(ctx, '#7dff9a', h.x, h.y - 24, 80, 0.9); }
          // pillar of healing light
          const cw = 76 * (0.6 + 0.4 * Math.min(1, s.t / 0.2));
          ctx.globalAlpha = 0.85 * fade; ctx.drawImage(columnSprite(), h.x - cw / 2, h.y - 230, cw, 240);
          ctx.globalAlpha = 1;
        } else if (s.type === 'rage') { /* */ }
      }
      if (supOn.rage) { const W = HK.worldart, h = R.hero; if (W && W.drawGlow) { ctx.globalAlpha = 0.9; W.drawGlow(ctx, '#ffc21e', h.x, h.y - 26, 70 + 6 * Math.sin(vt * 4), 1); ctx.globalAlpha = 1; } }
    }
    function drawDashTrail(s, t, k) {
      const age = 0.32, h = R.hero, fade = Math.min(1, (s.life - s.t) / 0.25);
      ctx.lineJoin = 'round'; ctx.lineCap = 'round';
      ctx.beginPath(); let n = 0;
      const P = s.rec && s.rec.pts, pn = s.rec ? s.rec.n | 0 : 0;
      if (P && pn > 1) { for (let j = 0; j < pn; j++) { if (j) ctx.lineTo(P[2 * j], P[2 * j + 1] - 22); else ctx.moveTo(P[0], P[1] - 22); } n = pn; }
      else {
        for (let j = 0; j < TRN; j++) { const i = (trHead + j) % TRN; if (vt - trT[i] > age) continue; if (n++) ctx.lineTo(trX[i], trY[i] - 22); else ctx.moveTo(trX[i], trY[i] - 22); }
        if (n) ctx.lineTo(h.x, h.y - 22);
      }
      if (n) {
        const w = Math.min(60, (s.r || 40) * 0.75);
        ctx.globalAlpha = 0.8 * fade; ctx.strokeStyle = OL; ctx.lineWidth = w + 7; ctx.stroke();
        ctx.globalAlpha = 0.6 * fade; ctx.strokeStyle = s.col; ctx.lineWidth = w; ctx.stroke();
        ctx.globalAlpha = 0.95 * fade; ctx.strokeStyle = '#ffffff'; ctx.lineWidth = w * 0.3; ctx.stroke();
      }
      // after-images
      for (let j = 0; j < TRN; j += 2) {
        const i = (trHead + j) % TRN, a = vt - trT[i]; if (a > age) continue;
        ctx.globalAlpha = 0.55 * (1 - a / age) * fade;
        try {
          if (HASFAST) HK.art.drawCharFast(ctx, heroId, trX[i], trY[i], 58, 'p', t, 0.6, trF[i], ST_MOVE, k);
          else HK.art.drawChar(ctx, heroId, trX[i], trY[i], 58, { side: 'p', t, moving: true, face: trF[i], hurt: 0.6 });
        } catch (err) { /* art error */ }
      }
      ctx.globalAlpha = 1;
    }
    function drawRageFlames(s, fade, front) {
      const h = R.hero, sw = reduced ? 0 : Math.sin(vt * 6), sw2 = reduced ? 0 : Math.sin(vt * 7.3 + 1.1);
      ctx.globalAlpha = fade;
      if (!front) {
        // a tall flame aura behind the hero
        spr('flame', h.x - 21, h.y - 26, 54 + 4 * sw2, -0.42 + 0.06 * sw);
        spr('flame', h.x + 21, h.y - 26, 54 - 4 * sw2, 0.42 - 0.06 * sw);
        spr('flame', h.x, h.y - 40, 80 + 5 * sw, 0.05 * sw2);
      } else {
        for (let i = 0; i < 4; i++) {
          const an = 0.35 + i / 3 * (Math.PI - 0.7), sz = 18 + (reduced ? 0 : 3 * Math.sin(vt * 9 + i * 2.1));
          spr('flame', h.x + Math.cos(an) * 26, h.y + 2 + Math.sin(an) * 8 - sz * 0.3, sz, 0);
        }
      }
      ctx.globalAlpha = 1;
    }
    // top layer (over everything in the world)
    function drawSupersTop() {
      for (let i = 0; i < SV.length; i++) {
        const s = SV[i]; if (!s.on) continue;
        const t = s.t, life = s.life, q = t / life, fade = Math.min(1, t / 0.15, (life - t) / 0.35);
        switch (s.type) {
          case 'nova': {
            const Rm = (s.rec && s.rec.maxR) || Math.max(ww, wh) * 0.8, spd = reduced ? 0.5 : 0.7;
            for (let r = 0; r < 3; r++) {
              const p = (t - r * 0.12) / spd; if (p <= 0 || p >= 1) continue;
              const e = 1 - (1 - p) * (1 - p) * (1 - p), rad = 24 + Rm * e * (1 - r * 0.2), f = 1 - p;
              if (r === 0) { ctx.globalAlpha = 0.18 * f; ctx.fillStyle = s.col; ctx.beginPath(); ctx.ellipse(s.x, s.y - 12, rad, rad * 0.74, 0, 0, TAU); ctx.fill(); }
              ctx.beginPath(); ctx.ellipse(s.x, s.y - 12, rad, rad * 0.74, 0, 0, TAU);
              ctx.globalAlpha = Math.min(1, f * 1.8); ctx.lineWidth = 7 + 17 * f; ctx.strokeStyle = OL; ctx.stroke();
              ctx.lineWidth = 3 + 12 * f; ctx.strokeStyle = r === 1 ? '#ffffff' : s.col; ctx.stroke();
              ctx.lineWidth = 1.5 + 3 * f; ctx.strokeStyle = r === 1 ? s.col : '#fff3c4'; ctx.stroke();
            }
            const n = reduced ? 8 : 22, g = 1100, fd = t > life - 0.3 ? Math.max(0, (life - t) / 0.3) : 1;
            for (let k = 0; k < n; k++) {
              const h1 = hash01(s.seed, k), h2 = hash01(s.seed + 9, k), an = k / n * TAU + h1 * 0.4, v = 190 + h2 * 300, vz = 260 + h1 * 320, tl = 2 * vz / g;
              const tt = t < tl ? t : tl, x = s.x + Math.cos(an) * v * tt, y = s.y + Math.sin(an) * v * tt * 0.72, z = t < tl ? vz * t - 0.5 * g * t * t : 0, sz = 16 + h2 * 20;
              ctx.globalAlpha = 0.25 * fd; ctx.fillStyle = '#000'; ctx.beginPath(); ctx.ellipse(x, y, sz * 0.42, sz * 0.15, 0, 0, TAU); ctx.fill();
              ctx.globalAlpha = fd; spr(ROCKS[k % 3], x, y - z - sz * 0.3, sz, tt * (5 + h1 * 9) * (k & 1 ? 1 : -1));
            }
            break;
          }
          case 'freeze': {
            const p = t / 0.55;
            if (p < 1) {
              const e = 1 - (1 - p) * (1 - p), n = reduced ? 8 : 16, rad = 30 + e * Math.max(ww, wh) * 0.55;
              ctx.globalAlpha = 1 - p; ctx.beginPath(); ctx.ellipse(s.x, s.y - 20, rad, rad * 0.74, 0, 0, TAU);
              ctx.lineWidth = 12; ctx.strokeStyle = OL; ctx.stroke(); ctx.lineWidth = 7; ctx.strokeStyle = '#bdf2ff'; ctx.stroke(); ctx.lineWidth = 2.5; ctx.strokeStyle = '#ffffff'; ctx.stroke();
              for (let k = 0; k < n; k++) { const an = k / n * TAU + 0.2; spr('shard', s.x + Math.cos(an) * rad, s.y - 20 + Math.sin(an) * rad * 0.74, 22, an + Math.PI / 2); }
            }
            break;
          }
          case 'heal': {
            const h = R.hero, n = reduced ? 6 : 12, rp = t / 0.5;
            if (rp < 1) {
              const rad = 30 + (1 - (1 - rp) * (1 - rp)) * ((s.rec && s.rec.r) || 260), f = 1 - rp;
              ctx.beginPath(); ctx.ellipse(h.x, h.y - 12, rad, rad * 0.74, 0, 0, TAU);
              ctx.globalAlpha = Math.min(1, f * 1.8); ctx.lineWidth = 6 + 12 * f; ctx.strokeStyle = OL; ctx.stroke();
              ctx.lineWidth = 3 + 8 * f; ctx.strokeStyle = '#5dff8a'; ctx.stroke(); ctx.lineWidth = 1.5 + 2 * f; ctx.strokeStyle = '#ffffff'; ctx.stroke();
            }
            for (let k = 0; k < n; k++) {
              const p = (t - k * 0.07) / 1.0; if (p <= 0 || p >= 1) continue;
              const an = k / n * TAU + hash01(s.seed, k), rr = 22 + hash01(s.seed + 3, k) * 30;
              ctx.globalAlpha = 1 - p * p; spr(k & 1 ? 'plus' : 'heart', h.x + Math.cos(an) * rr, h.y - 14 + Math.sin(an) * rr * 0.5 - p * 90, 14 + (k % 3) * 4, 0);
            }
            if (s.rec && s.rec.pts && s.rec.n > 0 && !s.ex) { s.ex = true; const P = s.rec.pts; drN = Math.min(DRN, s.rec.n); for (let k = 0; k < drN; k++) { drX[k] = P[2 * k]; drY[k] = P[2 * k + 1] - 16; } }
            for (let k = 0; k < drN; k++) {
              const p = (t - 0.08 - k * 0.05) / 0.6; if (p <= 0 || p >= 1) continue;
              const e = p * p * (3 - 2 * p), mx = (drX[k] + h.x) / 2, my = Math.min(drY[k], h.y) - 70;
              const x = (1 - e) * (1 - e) * drX[k] + 2 * (1 - e) * e * mx + e * e * h.x, y = (1 - e) * (1 - e) * drY[k] + 2 * (1 - e) * e * my + e * e * (h.y - 24);
              ctx.globalAlpha = 0.5 * (1 - p); ctx.strokeStyle = '#5dff8a'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(drX[k], drY[k]); ctx.quadraticCurveTo(mx, my, x, y); ctx.stroke();
              ctx.globalAlpha = 1; spr('heart', x, y, 15, 0);
            }
            break;
          }
          case 'rage': {
            drawRageFlames(s, fade, true);
            const h = R.hero, b = reduced ? 0 : Math.sin(vt * 5) * 1.5;
            ctx.globalAlpha = fade; spr('vein', h.x + 20, h.y - 66, 20 + b, 0); ctx.globalAlpha = 1;
            break;
          }
          case 'vortex': {
            const pl = vxPull(s);
            if (t >= pl) {
              const pq = (t - pl) / Math.max(0.2, life - pl), W = HK.worldart, br = (s.rec && s.rec.blastR) || 190;
              if (W && W.drawBoom) { ctx.globalAlpha = 1; W.drawBoom(ctx, s.x, s.y - 10, br, Math.min(1, pq * 1.3), '#b58cff'); }
              break;
            }
            const pp = t / pl, a = Math.min(1, t / 0.2), grow = Math.min(1, t / 0.25), rr = 175 * (1 - 0.35 * pp) * (0.4 + 0.6 * grow);
            // the spiral disc is one cached sticker canvas, spun and squashed onto the ground plane
            ctx.save(); ctx.translate(s.x, s.y); ctx.scale(1, 0.68); ctx.rotate(-vt * (reduced ? 2 : 5));
            ctx.globalAlpha = a; ctx.drawImage(vortexSprite(), -rr, -rr, rr * 2, rr * 2);
            ctx.restore();
            const n = reduced ? 10 : 26;
            for (let k = 0; k < n; k++) {
              const h1 = hash01(s.seed, k), f = (t * 1.25 + h1) % 1, rr = 250 * (1 - f) + 12, an = h1 * TAU + f * 5;
              ctx.globalAlpha = a * Math.min(1, f * 4);
              spr(k % 4 === 0 ? ROCKS[k % 3] : k % 4 === 1 ? 'twinkle' : 'orb', s.x + Math.cos(an) * rr, s.y + Math.sin(an) * rr * 0.68 - 10, (k % 4 === 1 ? 12 : 9) + 7 * (1 - f), an * 2);
            }
            ctx.globalAlpha = a; spr('swirl', s.x, s.y - 4, 48 + 6 * Math.sin(vt * 6), -vt * 7);
            break;
          }
          case 'bubble': {
            const h = R.hero, wob = reduced ? 0 : 0.045 * Math.sin(vt * 5.5), r = (s.r > 20 && s.r < 120 ? s.r : 54), rx = r * (1 + wob), ry = r * (1 - wob), cx = h.x, cy = h.y - 24;
            const a = Math.min(1, t / 0.12, (life - t) / 0.3);
            ctx.globalAlpha = a; ctx.drawImage(bubbleSprite(), cx - rx, cy - ry, rx * 2, ry * 2);
            ctx.beginPath(); ctx.ellipse(cx, cy, rx, ry, 0, 0, TAU); ctx.lineWidth = 4; ctx.strokeStyle = OL; ctx.stroke();
            ctx.beginPath(); ctx.ellipse(cx, cy, rx - 3, ry - 3, 0, 0, TAU); ctx.lineWidth = 2; ctx.strokeStyle = '#e8fbff'; ctx.stroke();
            ctx.globalAlpha = 0.9 * a; ctx.lineCap = 'round'; ctx.lineWidth = 6; ctx.strokeStyle = '#ffffff';
            ctx.beginPath(); ctx.ellipse(cx, cy, rx * 0.72, ry * 0.72, 0, Math.PI * 1.08, Math.PI * 1.42); ctx.stroke();
            ctx.beginPath(); ctx.arc(cx + rx * 0.5, cy - ry * 0.5, 4, 0, TAU); ctx.fillStyle = '#ffffff'; ctx.fill();
            ctx.globalAlpha = 1;
            break;
          }
          default: break;
        }
      }
      // super shield (after a heal): a shimmering ring around the hero while it lasts
      const H = R.hero;
      if (H.shieldT > 0 && !supOn.bubble && !H.dashing && !R.over) {
        const a = Math.min(1, H.shieldT * 2);
        ctx.beginPath(); ctx.ellipse(H.x, H.y - 22, 34, 40, 0, 0, TAU);
        ctx.globalAlpha = 0.18 * a; ctx.fillStyle = '#9ee8ff'; ctx.fill();
        ctx.globalAlpha = 0.9 * a; ctx.lineWidth = 4.5; ctx.strokeStyle = OL; ctx.stroke();
        ctx.lineWidth = 2.5; ctx.strokeStyle = '#bff6ff'; ctx.setLineDash(DASH_ICE); ctx.lineDashOffset = -vt * 30; ctx.stroke(); ctx.setLineDash(NODASH);
      }
      ctx.globalAlpha = 1;
    }
    let bubCv = null, frostCv = null, rageCv = null, vortCv = null, colCv = null;
    function columnSprite() {
      if (colCv) return colCv;
      const c = mkCanvas(64, 256), x = c.getContext('2d');
      const g = x.createLinearGradient(0, 0, 64, 0);
      g.addColorStop(0, 'rgba(120,255,160,0)'); g.addColorStop(0.3, 'rgba(140,255,170,0.55)'); g.addColorStop(0.5, 'rgba(255,255,255,0.95)'); g.addColorStop(0.7, 'rgba(140,255,170,0.55)'); g.addColorStop(1, 'rgba(120,255,160,0)');
      x.fillStyle = g; x.fillRect(0, 0, 64, 256);
      x.globalCompositeOperation = 'destination-in';
      const v = x.createLinearGradient(0, 0, 0, 256); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(0.5, 'rgba(0,0,0,0.9)'); v.addColorStop(1, 'rgba(0,0,0,1)');
      x.fillStyle = v; x.fillRect(0, 0, 64, 256);
      return (colCv = c);
    }
    function vortexSprite() {
      if (vortCv) return vortCv;
      const S = 256, c = mkCanvas(S, S), x = c.getContext('2d'), C = S / 2;
      x.translate(C, C); x.lineJoin = 'round';
      const g = x.createRadialGradient(0, 0, 4, 0, 0, C);
      g.addColorStop(0, 'rgba(20,8,40,0.95)'); g.addColorStop(0.35, 'rgba(70,30,140,0.75)'); g.addColorStop(0.8, 'rgba(130,80,230,0.35)'); g.addColorStop(1, 'rgba(150,100,255,0)');
      x.fillStyle = g; x.beginPath(); x.arc(0, 0, C, 0, TAU); x.fill();
      // 4 tapered spiral arms with a dark sticker outline
      for (let j = 0; j < 4; j++) {
        const base = j / 4 * TAU;
        x.beginPath();
        for (let m = 0; m <= 24; m++) { const q = m / 24, r = 14 + q * (C - 22), an = base + q * 3.4, w = 0.03 + 0.32 * (1 - q); x.lineTo(Math.cos(an + w) * r, Math.sin(an + w) * r); }
        for (let m = 24; m >= 0; m--) { const q = m / 24, r = 14 + q * (C - 22), an = base + q * 3.4, w = 0.03 + 0.32 * (1 - q); x.lineTo(Math.cos(an - w) * r * 0.97, Math.sin(an - w) * r * 0.97); }
        x.closePath();
        x.fillStyle = j & 1 ? '#c8a8ff' : '#e6d8ff'; x.fill(); x.lineWidth = 5; x.strokeStyle = OL; x.stroke();
      }
      x.fillStyle = OL; x.beginPath(); x.arc(0, 0, 22, 0, TAU); x.fill();
      x.fillStyle = '#ffffff';
      for (let i = 0; i < 18; i++) { const an = hash01(91, i) * TAU, r = 30 + hash01(92, i) * (C - 40); x.globalAlpha = 0.5 + 0.5 * hash01(93, i); x.beginPath(); x.arc(Math.cos(an) * r, Math.sin(an) * r, 1.5 + hash01(94, i) * 2.5, 0, TAU); x.fill(); }
      return (vortCv = c);
    }
    function bubbleSprite() {
      if (bubCv) return bubCv;
      const S = 128, c = mkCanvas(S, S), x = c.getContext('2d'), g = x.createRadialGradient(54, 50, 8, 64, 64, 64);
      g.addColorStop(0, 'rgba(220,250,255,0.06)'); g.addColorStop(0.72, 'rgba(160,230,255,0.2)'); g.addColorStop(0.9, 'rgba(190,200,255,0.42)'); g.addColorStop(1, 'rgba(255,255,255,0.7)');
      x.fillStyle = g; x.beginPath(); x.arc(64, 64, 64, 0, TAU); x.fill();
      x.globalAlpha = 0.35; x.lineWidth = 5;
      const cols = ['#ff9ad8', '#ffe68a', '#9affc8'];
      for (let i = 0; i < 3; i++) { x.strokeStyle = cols[i]; x.beginPath(); x.arc(64, 64, 56 - i * 4, 0.1 + i * 0.25, 1.3 + i * 0.25); x.stroke(); }
      return (bubCv = c);
    }
    // a frosted screen edge with ice crystals, one canvas per view size
    function frostSprite() {
      if (frostCv && frostCv.w === vw && frostCv.h === vh) return frostCv.c;
      const c = mkCanvas(vw, vh), x = c.getContext('2d');
      const g = x.createRadialGradient(vw / 2, vh / 2, Math.min(vw, vh) * 0.3, vw / 2, vh / 2, Math.hypot(vw, vh) * 0.55);
      g.addColorStop(0, 'rgba(190,240,255,0)'); g.addColorStop(0.7, 'rgba(190,240,255,0.25)'); g.addColorStop(1, 'rgba(225,250,255,0.75)');
      x.fillStyle = g; x.fillRect(0, 0, vw, vh);
      const W = HK.worldart;
      if (W && W.drawFxSprite) {
        const per = 2 * (vw + vh) / 46;
        for (let i = 0; i < per; i++) {
          const u = i / per * 2 * (vw + vh), j = hash01(41, i);
          let px, py;
          if (u < vw) { px = u; py = 6; } else if (u < vw + vh) { px = vw - 6; py = u - vw; } else if (u < 2 * vw + vh) { px = 2 * vw + vh - u; py = vh - 6; } else { px = 6; py = 2 * (vw + vh) - u; }
          const ang = Math.atan2(py - vh / 2, px - vw / 2) + Math.PI / 2;
          W.drawFxSprite(x, j < 0.3 ? 'flake' : 'ice', px, py, 26 + j * 26, j < 0.3 ? j * 6 : ang + Math.PI);
        }
      }
      frostCv = { c, w: vw, h: vh };
      return c;
    }
    function rageSprite() {
      if (rageCv && rageCv.w === vw && rageCv.h === vh) return rageCv.c;
      const c = mkCanvas(Math.ceil(vw / 2), Math.ceil(vh / 2)), x = c.getContext('2d');
      const g = x.createRadialGradient(c.width / 2, c.height / 2, Math.min(c.width, c.height) * 0.38, c.width / 2, c.height / 2, Math.max(c.width, c.height) * 0.72);
      g.addColorStop(0, 'rgba(255,170,30,0)'); g.addColorStop(1, 'rgba(255,140,20,1)');
      x.fillStyle = g; x.fillRect(0, 0, c.width, c.height);
      rageCv = { c, w: vw, h: vh };
      return c;
    }
    // screen space (ctx at dpr scale)
    function drawSupersScreen() {
      if (washA > 0.004) { ctx.globalAlpha = washA; ctx.fillStyle = washCol; ctx.fillRect(0, 0, vw, vh); }
      if (focusA > 0.01) drawFocusLines(Math.min(1, focusA * 1.4) * 0.85, focusCol);
      for (let i = 0; i < SV.length; i++) {
        const s = SV[i]; if (!s.on) continue;
        const fade = Math.min(1, s.t / 0.2, (s.life - s.t) / 0.5);
        if (s.type === 'freeze') {
          // only the frosted border strips are blended (the middle of the sprite is clear)
          const c = frostSprite(), eh = Math.min(140, vh * 0.2), ew = Math.min(90, vw * 0.24);
          ctx.globalAlpha = 0.9 * fade;
          ctx.drawImage(c, 0, 0, vw, eh, 0, 0, vw, eh); ctx.drawImage(c, 0, vh - eh, vw, eh, 0, vh - eh, vw, eh);
          ctx.drawImage(c, 0, eh, ew, vh - 2 * eh, 0, eh, ew, vh - 2 * eh); ctx.drawImage(c, vw - ew, eh, ew, vh - 2 * eh, vw - ew, eh, ew, vh - 2 * eh);
        }
        else if (s.type === 'rage') { ctx.globalAlpha = (0.34 + (reduced ? 0 : 0.06 * Math.sin(vt * 4))) * fade; ctx.drawImage(rageSprite(), 0, 0, vw, vh); }
        else if (s.type === 'dash' && !reduced) { const h = R.hero, dl = Math.hypot(h.dirX || 0, h.dirY || 0) || 1; drawSpeedLines(Math.min(1, (s.life - s.t) / 0.3, s.t / 0.1), (h.dirX || 1) / dl, (h.dirY || 0) / dl); }
      }
      ctx.globalAlpha = 1;
    }
    // manga focus / speed lines from the screen edge toward the hero
    // focus lines: thin wedges from the screen edge pointing at the hero (manga "impact" frame)
    function drawFocusLines(a, col) {
      const cx = vw / 2, cy = vh / 2 - 20, Rr = Math.hypot(vw, vh) * 0.62, n = 34;
      ctx.beginPath();
      for (let i = 0; i < n; i++) {
        const an = i / n * TAU + hash01(5, i) * 0.12, w = 0.022 + hash01(6, i) * 0.03, l = Rr * (0.34 + 0.22 * hash01(7, i)) * (0.8 + 0.2 * a);
        ctx.moveTo(cx + Math.cos(an - w) * Rr, cy + Math.sin(an - w) * Rr);
        ctx.lineTo(cx + Math.cos(an) * (Rr - l), cy + Math.sin(an) * (Rr - l));
        ctx.lineTo(cx + Math.cos(an + w) * Rr, cy + Math.sin(an + w) * Rr);
        ctx.closePath();
      }
      ctx.globalAlpha = a; ctx.fillStyle = col; ctx.fill(); ctx.lineWidth = 2.5; ctx.strokeStyle = OL; ctx.lineJoin = 'round'; ctx.stroke();
      ctx.globalAlpha = 1;
    }
    // dash: speed streaks parallel to the dash, scrolling backwards past the screen
    function drawSpeedLines(a, dx, dy) {
      const cx = vw / 2, cy = vh / 2, L = Math.hypot(vw, vh), nx = -dy, ny = dx, n = 16;
      ctx.lineCap = 'round';
      ctx.beginPath();
      for (let i = 0; i < n; i++) {
        const off = (hash01(11, i) - 0.5) * L, len = 70 + hash01(12, i) * 110, ph = ((hash01(13, i) * L + vt * 1900) % (L + len)) - L / 2;
        const x0 = cx + nx * off - dx * ph, y0 = cy + ny * off - dy * ph;
        if (Math.abs(off) < 60) continue;
        ctx.moveTo(x0, y0); ctx.lineTo(x0 - dx * len, y0 - dy * len);
      }
      ctx.globalAlpha = a * 0.8; ctx.lineWidth = 7; ctx.strokeStyle = OL; ctx.stroke();
      ctx.globalAlpha = a; ctx.lineWidth = 3.5; ctx.strokeStyle = '#ffffff'; ctx.stroke();
      ctx.globalAlpha = 1;
    }
    function isSuperShot(s) { return s.super === true || s.sup === true || (typeof s.weapon === 'string' && s.weapon.charCodeAt(0) === 115 && s.weapon.lastIndexOf('super', 0) === 0); }

    // ---------------- combo counter
    let comboShown = -1, comboVis = false, comboTier = -1, comboGT = 0, comboBumpT = 0;
    const COMBO_COL = ['#ffffff', '#ffe14d', '#ff9a3d', '#ff6aa8', '#c58cff'];
    function updateCombo(dt) {
      const c = R.combo | 0;
      if (c >= 10) {
        if (!comboVis) { comboVis = true; comboEl.classList.add('on'); }
        // the text is refreshed at most ~12 times a second (a DOM write per kill burst is wasted work)
        if (c !== comboShown && comboBumpT <= 0) {
          comboShown = c; comboN.textContent = c; comboBumpT = 0.08;
          const tier = c >= 1000 ? 4 : c >= 500 ? 3 : c >= 250 ? 2 : c >= 100 ? 1 : 0;
          if (tier !== comboTier) { comboTier = tier; comboEl.style.setProperty('--cc', COMBO_COL[tier]); }
        }
      } else if (comboVis) { comboVis = false; comboShown = -1; comboEl.classList.remove('on'); }
      if (comboBumpT > 0) comboBumpT -= dt;
      if (comboGT > 0 && (comboGT -= dt) <= 0) { comboG.classList.remove('on'); comboEl.classList.remove('pop'); }
    }
    function onCombo(e) {
      const n = e.n || R.combo || 0;
      comboG.textContent = e.gold ? '+' + e.gold + ' GOLD!' : 'x' + n + '!';
      comboG.classList.add('on'); comboGT = 1.8;
      comboEl.classList.remove('pop'); void comboEl.offsetWidth; comboEl.classList.add('pop');
      const h = R.hero;
      addWord(h.x, h.y - 78, n + ' COMBO!', '#ffd34d');
      const m = reduced ? 3 : 10;
      for (let k = 0; k < m; k++) { const a = k / m * TAU; addP(5, h.x, h.y - 40, Math.cos(a) * 120, Math.sin(a) * 90 - 160, 0.8, 12, 'coin'); }
    }

    // ---------------- Piggy Bandit
    let pigOn = false, pigRef = null, pigLost = 0, pigSparkT = 0, pigX = 0, pigY = 0;
    const PIG_SVG = (() => { try { return HK.art.charSVG('piggy', 52); } catch (e) { return ''; } })();
    function findPig() {
      if (pigRef && !pigRef.dead && pigRef.id === 'piggy' && pigRef.hp > 0) return pigRef;
      pigRef = null;
      if (R.piggy !== undefined) { const p = R.piggy; if (p && !p.dead && p.hp > 0) pigRef = p; return pigRef; }
      const en = R.enemies;
      for (let i = 0; i < en.length; i++) { const e = en[i]; if (e.id === 'piggy' && !e.dead && e.hp > 0) { pigRef = e; break; } }
      return pigRef;
    }
    function updatePig(dt) {
      if (!pigOn) return;
      const p = findPig();
      if (!p) { if ((pigLost += dt) > 1.5) pigOn = false; return; }
      pigLost = 0; pigX = p.x; pigY = p.y;
      if (dt > 0 && (pigSparkT -= dt) <= 0) {
        pigSparkT = reduced ? 0.16 : 0.05;
        const s = p.size || PIG_SIZE;
        addP(6, p.x + (Math.random() - 0.5) * s * 0.8, p.y - Math.random() * s * 0.8, (Math.random() - 0.5) * 16, -20 - Math.random() * 20, 0.6, 7 + Math.random() * 6, Math.random() < 0.65 ? 'twinkle' : 'spark');
      }
    }
    function pigBurst(x, y) {
      const n = reduced ? 8 : 30;
      addP(2, x, y - 16, 0, 0, 0.5, 120, '#ffd34d');
      for (let k = 0; k < n; k++) { const a = Math.random() * TAU, v = 90 + Math.random() * 220; addP(5, x, y - 20, Math.cos(a) * v, Math.sin(a) * v * 0.7 - 200 - Math.random() * 120, 0.9 + Math.random() * 0.4, 11 + Math.random() * 5, 'coin'); }
      for (let k = 0; k < (reduced ? 2 : 8); k++) { const a = Math.random() * TAU; addP(6, x + Math.cos(a) * 20, y - 20 + Math.sin(a) * 20, Math.cos(a) * 60, Math.sin(a) * 60 - 30, 0.8, 14, 'twinkle'); }
      addWord(x, y - 60, 'JACKPOT!', '#ffd34d');
      kick(5, 0.25);
    }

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
      if (!supBtn.hidden) { const b = supBtn.getBoundingClientRect(), bx = b.left + b.width / 2 - r.left, by = b.top + b.height / 2 - r.top, dx = x - bx, dy = y - by; if (dx * dx + dy * dy < 50 * 50) { ev.preventDefault(); trySuper(); return; } }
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
      if (k === ' ' || ev.code === 'Space') { if (!modal.hidden) return; ev.preventDefault(); if (down && !ev.repeat) trySuper(); return; }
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
      const rib = type === 'evolve' ? 'EVOLVE' : type === 'passive' ? 'PASSIVE' : type === 'weapon' ? 'WEAPON' : 'BONUS';
      const map = '';
      return `<button class="ru-card ${type} locked" data-i="${i}"><span class="ru-rib">${rib}</span><div class="ru-ic">${iconSVG(type === 'heal' || type === 'gold' ? type : id, 60, c.icon)}${map}</div>` +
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
      for (const w of R.weapons) strip += slotHTML(w.id, w.level, false, isEvo(w.id) || w.evo, false);
      for (const p of R.passives || []) strip += slotHTML(p.id, p.level, true, false, false);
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
      const many = ch.length >= 4 ? ' many' : '';
      modal.innerHTML = `<div class="ru-h">${evo ? 'EVOLUTION!' : 'TREASURE!'}</div><div class="ru-sub">${multiPick ? 'Pick one' : 'Tap to open'}</div>
        <div class="ru-chest${many}">${chestSVG()}</div>
        <div class="ru-reveal"><div class="ru-cards${many}">${ch.map(cardHTML).join('')}</div></div>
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
    function extraStats(res) {
      const cb = res.comboBest != null ? res.comboBest : R.comboBest, su = res.supersUsed != null ? res.supersUsed : R.supersUsed;
      let h = '';
      if (cb != null) h += `<div class="ru-stat"><small>Best combo</small><b>x${fmtNum(cb)}</b></div>`;
      if (su != null && HAS_SUPER) h += `<div class="ru-stat"><small>Supers used</small><b>${su}</b></div>`;
      return h;
    }
    function showEnd() {
      endShown = true; releaseJoy(); supBtn.hidden = true; hideTut(false); comboEl.classList.remove('on');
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
          <div class="ru-stat"><small>Level</small><b>${res.level || 1}</b></div><div class="ru-stat gold"><small>Gold earned</small><b data-count="${Math.round(res.gold || 0)}">${fmtNum(res.gold)}</b></div>${extraStats(res)}</div>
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
    const GROUND_KINDS = { zone: 1, aura: 1, mine: 1, nova: 1, puddle: 1, trail: 1, geyser: 1, dash: 1, grid: 1, chalk: 1, popcorn: 1, leap: 1, vortex: 1, stasis: 1, cage: 1, tripwire: 1 };
    // ground kinds that also have an air part (drawn again over the crowd with layer 1)
    const TWO_LAYER = { geyser: 1, puddle: 1, leap: 1, vortex: 1, stasis: 1, cage: 1, tripwire: 1 };
    // drawn in the helper pass (under the crowd, not y-sorted) / never culled by their x,y (they reach far from it)
    const HELPER_KINDS = { summon: 1, turret: 1, decoy: 1 }, LONG_KINDS = { beam: 1, chain: 1, whip: 1, sweep: 1, tether: 1,
      yoyo: 1, kite: 1, flail: 1, racket: 1, cone: 1, dash: 1, tripwire: 1, chalk: 1, serpent: 1, wave: 1, static: 1, reflect: 1, cannon: 1, firework: 1, grab: 1, leap: 1, echo: 1, focus: 1, vortex: 1 };
    // v6: per-frame state the shots hand to the hero / crowd drawing (leap height, foes held by a claw, stasis bubbles)
    let heroZ = 0, stasisOn = false;

    // landmarks (v5): on the ground, under shots, pickups and the crowd
    function drawPois(t) {
      const L = R.pois, wa = HK.worldart; if (!L || !wa || !wa.drawPoi) return;
      const H = R.hero, cx = H.x, cy = H.y, hw = ww / 2 + 160, hh = wh / 2 + 200;
      for (let i = 0; i < L.length; i++) {
        const P = L[i]; if (Math.abs(P.x - cx) > hw || Math.abs(P.y - cy) > hh) continue;
        const dx = P.x - cx, dy = P.y - cy;
        try { wa.drawPoi(ctx, P, stage, t, dx * dx + dy * dy < 300 * 300, reduced); } catch (e) { /* art error */ }
      }
    }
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
    function drawSuperShot(s, t) {
      const k = dpr * Z;
      if (s.kind === 'summon' || s.kind === 'clone') {
        // army clone: a smaller copy of the hero with a purple ring
        const face = s.face != null ? (s.face > 0 ? 1 : -1) : (s.vx != null && s.vx !== 0 ? (s.vx > 0 ? 1 : -1) : (Math.cos(s.ang || 0) >= 0 ? 1 : -1));
        ctx.globalAlpha = 0.4; ctx.fillStyle = '#b07cff'; ctx.beginPath(); ctx.ellipse(s.x, s.y + 4, 18, 6.5, 0, 0, TAU); ctx.fill();
        ctx.globalAlpha = 0.95; ctx.lineWidth = 2.5; ctx.strokeStyle = '#e0ccff'; ctx.stroke(); ctx.globalAlpha = 1;
        // drawn from the hero's own sprite sheet (same size bucket), scaled down: no extra sheet to build mid-fight
        ctx.save(); ctx.translate(s.x, s.y); ctx.scale(0.76, 0.76);
        try {
          if (HASFAST) HK.art.drawCharFast(ctx, heroId, 0, 0, 58, 'p', t + (s.i || 0) * 0.37, 0, face, ST_MOVE, k);
          else HK.art.drawChar(ctx, heroId, 0, 0, 58, { side: 'p', t: t + (s.i || 0) * 0.37, moving: true, face });
        } catch (err) { /* art error */ }
        ctx.restore();
        return;
      }
      const a = s.ang != null ? s.ang : Math.atan2(s.vy || 0, s.vx || 1), W = HK.worldart;
      if (W && W.drawGlow) W.drawGlow(ctx, '#ff8a3d', s.x - Math.cos(a) * 12, s.y - 14 - Math.sin(a) * 12, 18, 1);
      spr('missile', s.x, s.y - 14, 28, a);
      if (((frameN + (s.x | 0)) & 3) === 0 && !reduced) addP(0, s.x - Math.cos(a) * 14, s.y - 14 - Math.sin(a) * 14, -Math.cos(a) * 30, -Math.sin(a) * 30, 0.35, 5, '#f2eefa');
    }
    function drawShot(s, t, layer) {
      if (s.delay > 0 || s.t > s.life) return;
      if (isSuperShot(s)) { drawSuperShot(s, t); ctx.globalAlpha = 1; return; }
      const wa = HK.worldart;
      if (wa && wa.drawShot) {
        try { wa.drawShot(ctx, s, s.x, s.y, t, layer); } catch (e) { if (layer !== 2) drawShotFallback(s, t); }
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
        else if (e.id === 'piggy') ellA('#ffd34d', e.x, cy, size * 0.55, size * 0.18, 0.75, k);
        if (e.slowT > 0) { const rx = size * 0.48; ctx.moveTo(e.x + rx, cy); ctx.ellipse(e.x, cy, rx, size * 0.17, 0, 0, TAU); ns++; }
      }
      if (ns) { ctx.globalAlpha = 0.75; ctx.fillStyle = '#58c4ff'; ctx.fill(); ctx.globalAlpha = 1; }
    }
    function drawEnemy(e, t, k) {
      const size = e.size || (e.r || 12) * 3;
      let ex = e.x;
      // launched by a geyser (any foe): drawn raised, with its shadow left on the ground
      let lift = e.lift > 0 && e.lift < 0.6 ? Math.sin(Math.PI * e.lift / 0.6) * 30 : 0;
      if (e.chokeY > 0) lift += e.chokeY * 1.5;                                     // grip super: hoisted into the air (chokeY 0..16 px)
      if (e._gzN === frameN) lift += e._gz;                                          // held up by the claw machine
      else if (e.bubbled > 0) lift += 8 + (reduced ? 0 : Math.sin(t * 2.4 + ex * 0.05) * 2);   // floating in a bubble
      let ey = e.y - lift;
      const choked = e.choked > 0;
      if (choked && !reduced && e.chokeY > 2) ex = e.x + Math.sin(t * 15 + e.y * 0.1) * 1.6;      // a gentle wiggle while held
      if (lift > 0) { ctx.globalAlpha = 0.3; ellA('#000', ex, e.y + size * 0.08, size * 0.26, size * 0.08, 1, k); ctx.globalAlpha = 1; }
      if (e.boss || size > 88) {
        // boss: pulsing aura + full animation (stun stars, hurt fade); few on screen, drawn directly
        if (e.vanish > 0) return;   // blinked out: the blink fx draws the smoke where it went
        const air = e.air > 0 ? e.air : 0, mad = isAngry(e);
        if (air > 0) {   // mid-leap: a shrinking shadow on the ground, the body high above it
          ctx.globalAlpha = 0.28 + 0.2 * (1 - air); ellA('#000', ex, e.y + size * 0.1, size * 0.4 * (1 - 0.45 * air), size * 0.13 * (1 - 0.45 * air), 1, k);
          ey -= air * 150;
        } else {
          ctx.globalAlpha = 0.35 + 0.1 * Math.sin(t * 3);
          ellA(e.decoy ? '#6ff0ff' : (e.tint || '#ff3d6a'), ex, ey + size * 0.1, size * 0.42, size * 0.14, 1, k);
          if (mad) { ctx.globalAlpha = 0.45 + (reduced ? 0 : 0.12 * Math.sin(t * 5)); ellA('#ff2a6a', ex, ey + size * 0.1, size * 0.56, size * 0.19, 1, k); }
        }
        ctx.globalAlpha = e.decoy ? 0.78 + (reduced ? 0 : 0.1 * Math.sin(t * 9 + e.x * 0.01)) : 1;
        const stun = e.stunT > 0, face = R.hero.x > ex ? 1 : -1, hurt = e.hurtT > 0 ? (e.hurtT * 6 > 1 ? 1 : e.hurtT * 6) : 0;
        try {
          if (HASFAST) HK.art.drawCharFast(ctx, e.id, ex, ey, size, 'e', t + (e.max % 7), hurt, face, stun ? ST_STUN : ST_MOVE, k);
          else HK.art.drawChar(ctx, e.id, ex, ey, size, { side: 'e', t: t + (e.max % 7), moving: !stun, face, hurt, stunned: stun });
        } catch (err) { /* art error */ }
        ctx.globalAlpha = 1;
        if (mad) spr('vein', ex + face * size * 0.26, ey - size * 0.9 + (reduced ? 0 : Math.sin(t * 6) * 2), 20 + (reduced ? 0 : 2 * Math.sin(t * 6)), 0);
        if (e.decoy) { const p = reduced ? 0.5 : (t * 1.3 + (e.x & 7) * 0.1) % 1; ctx.globalAlpha = 0.8 * (1 - p); spr('twinkle', ex + size * 0.22, ey - size * (0.4 + 0.4 * p), 14, 0); ctx.globalAlpha = 1; }
        return;
      }
      const sq = size < 20 ? 20 : (Math.round(size / 4) * 4);
      const face = e.face != null ? (e.face > 0 ? 1 : -1) : (R.hero.x > ex ? 1 : -1);
      let fi;
      if (e.hurtT > 0) fi = 6;
      else { const ph = ((e.max || 1) * 0.618 + (e.speed || 1) * 0.37) % 1; fi = Math.floor(((t / WALK_P) + ph) * 6) % 6; }
      const f = enemyFrame(e.id, sq, face, fi, k);
      if (e.flung > 0) {
        // knocked flying: tumbling, with dizzy stars circling the head
        const cy = ey - sq * 0.4, rot = reduced ? 0.5 * face : (t * 13 + (e.max || 0)) * face;
        ctx.save(); ctx.translate(ex, cy); ctx.rotate(rot); ctx.drawImage(f.c, f.sx, f.sy, f.sw, f.sh, f.ox, ey + 0.1 * sq + f.oy - cy, f.w, f.h); ctx.restore();
        for (let j = 0; j < 3; j++) { const a = (reduced ? 0 : t * 5) + j * TAU / 3; spr('twinkle', ex + Math.cos(a) * sq * 0.34, ey - sq * 0.95 + Math.sin(a) * sq * 0.1, 10, 0); }
      } else ctx.drawImage(f.c, f.sx, f.sy, f.sw, f.sh, ex + f.ox, ey + 0.1 * sq + f.oy, f.w, f.h);
      if (choked) chokeGrip(ex, ey - sq * 0.46, sq, t);
      if (e.tauntT > 0) spr('heart', ex + sq * 0.28, ey - sq * 0.98 + (reduced ? 0 : Math.sin(t * 5 + ex * 0.03) * 2), 13, 0);
      // little crown so elites read at a glance
      if (e.elite) { const c = atlasCrown(k); ctx.drawImage(c.c, c.sx, c.sy, c.sw, c.sh, ex - 10, ey - sq * 0.95 - 8, c.w, c.h); }
    }

    // grip super: a purple aura ring squeezing the top of a held foe
    function chokeGrip(x, y, sq, t) {
      const W = HK.worldart, p = reduced ? 0 : Math.sin(t * 6 + x * 0.05) * 0.06;
      if (W && W.drawGlow) W.drawGlow(ctx, '#9b4dff', x, y, sq * 0.55, 0.8);
      ctx.beginPath(); ctx.ellipse(x, y, sq * (0.3 + p), sq * 0.11, 0, 0, TAU);
      ctx.globalAlpha = 0.9; ctx.lineWidth = 5; ctx.strokeStyle = OL; ctx.stroke(); ctx.lineWidth = 2.6; ctx.strokeStyle = '#c89bff'; ctx.stroke();
      ctx.globalAlpha = 1;
    }
    // Turn-and-shake (Mykl's Booty Quake; any hero with a from-behind look): when its signature fires the hero turns
    // round (back sprite), does 3 punchy hip shakes in time with little shockwave rings, then turns back. 0.55 s.
    const SHAKE_T = 0.55, BEAT0 = 0.08, BEAT = 0.13;
    const heroBack = (HK.art && HK.art.backLook && heroId) ? (function () { try { return HK.art.backLook(heroId); } catch (e) { return null; } })() : null;
    const sigId = 'sig_' + heroId, sigEvoId = 'sigevo_' + heroId;
    let bootyT = 0, shakeShot = null, shakeBeat = -1;
    const beatAge = new Float32Array([-1, -1, -1]);
    // one squashed quake ring per beat, on the ground (drawn before the hero so the shake itself stays clear)
    function drawBeatRings(dt) {
      const h = R.hero;
      for (let k = 0; k < 3; k++) {
        if (beatAge[k] < 0) continue;
        beatAge[k] += dt; const a = beatAge[k] / 0.42;
        if (a >= 1) { beatAge[k] = -1; continue; }
        const e = 1 - (1 - a) * (1 - a), rx = 22 + (70 + k * 16) * e;
        ctx.globalAlpha = 1 - a; ctx.beginPath(); ctx.ellipse(h.x, h.y + 6, rx, rx * 0.36, 0, 0, TAU);
        ctx.lineWidth = 7 * (1 - a) + 3.4; ctx.strokeStyle = OL; ctx.stroke();
        ctx.lineWidth = 7 * (1 - a) + 1; ctx.strokeStyle = '#3fd28a'; ctx.stroke();
        ctx.lineWidth = 1.4; ctx.strokeStyle = '#ffffff'; ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }
    function watchSig(shots) {
      if (bootyT > 0) return;
      for (let i = 0; i < shots.length; i++) {
        const s = shots[i], w = s.weapon;
        if ((w === sigId || w === sigEvoId) && s.t < 0.1 && s !== shakeShot) { shakeShot = s; bootyT = SHAKE_T; shakeBeat = -1; return; }
      }
    }
    // a beat landed: a small quake ring at his feet, dust, and comic motion lines beside the hips
    function shakeBeatFx(k, dir) {
      const h = R.hero;
      beatAge[k] = 0;
      if (reduced) return;
      addP(0, h.x + dir * 24, h.y + 8, dir * 60, -18, 0.32, 5, '#e8dcc8');
      addP(0, h.x - dir * 22, h.y + 9, -dir * 40, -12, 0.28, 4, '#e8dcc8');
    }
    function drawLook(look, size, hu, fc) { if (HASFAST) HK.art.drawCharFast(ctx, look, 0, 0, size, 'p', 0, hu, fc, ST_IDLE, dpr * Z); else HK.art.drawChar(ctx, look, 0, 0, size, { side: 'p', t: 0, face: fc, hurt: hu }); }
    // where the waist is on a 58 px hero (drawCore puts box y=38 here): the lower half is shaken on its own
    function drawShake(h, x, y, size, hu, fc) {
      const p = SHAKE_T - bootyT, look = heroBack;
      let off = 0, tilt = 0, sq = 0, dir = 1;
      if (!reduced && p >= BEAT0 && p < BEAT0 + 3 * BEAT) {
        const k = Math.floor((p - BEAT0) / BEAT), f = (p - BEAT0) / BEAT - k;
        dir = (k & 1) ? 1 : -1;
        const e = Math.sin(Math.min(1, f * 1.6) * Math.PI);   // snaps out fast, settles back
        off = dir * 2.5 * e; tilt = dir * 0.105 * e; sq = e;
        if (k !== shakeBeat) { shakeBeat = k; shakeBeatFx(k, dir); }
      }
      const turnK = reduced ? 1 : Math.min(1, p / BEAT0, bootyT / BEAT0), sxk = 0.75 + 0.25 * turnK;   // quick squash-turn in and out
      const u = size / 64, cutY = y + size * 0.1 - 60 * u + 38 * u;
      ctx.save(); ctx.translate(x, y); ctx.scale(sxk * (1 + 0.04 * sq), 1 - 0.05 * sq); ctx.translate(-x, -y);
      try {
        if (off === 0 && tilt === 0) { ctx.translate(x, y); drawLook(look, size, hu, fc); }
        else {
          // upper body: barely moves
          ctx.save(); ctx.beginPath(); ctx.rect(x - size, y - size * 1.4, size * 2, cutY - (y - size * 1.4) + 0.5); ctx.clip();
          ctx.translate(x + off * 0.25, y); ctx.rotate(tilt * 0.2); drawLook(look, size, hu, fc); ctx.restore();
          // hips and legs: the shake, pivoting on the waist
          ctx.save(); ctx.beginPath(); ctx.rect(x - size, cutY - 0.5, size * 2, size); ctx.clip();
          ctx.translate(x + off, cutY); ctx.rotate(tilt); ctx.translate(0, y - cutY); drawLook(look, size, hu, fc); ctx.restore();
        }
      } finally { ctx.restore(); }
      if (!reduced && sq > 0.3) {
        // comic motion lines on the side the hips swing toward
        const W = 2.4, mx = x + dir * (size * 0.3 + off), my = cutY + 6;
        ctx.globalAlpha = Math.min(1, (sq - 0.3) * 2.5); ctx.lineCap = 'round';
        for (let j = 0; j < 2; j++) {
          ctx.beginPath(); ctx.moveTo(mx + dir * j * 6, my - 8 + j * 9); ctx.quadraticCurveTo(mx + dir * (6 + j * 6), my - 4 + j * 9, mx + dir * j * 6, my + j * 9);
          ctx.lineWidth = W + 2.4; ctx.strokeStyle = OL; ctx.stroke(); ctx.lineWidth = W; ctx.strokeStyle = '#ffffff'; ctx.stroke();
        }
        ctx.globalAlpha = 1;
      }
    }
    function drawHero(t, moving) {
      const h = R.hero, x = h.x, y = h.y - heroZ, size = 58;
      // ring
      ctx.save();
      ctx.globalAlpha = 0.25 + 0.15 * levelGlow; ctx.fillStyle = '#3d8bff'; ctx.beginPath(); ctx.ellipse(x, h.y + 6, 26, 9, 0, 0, TAU); ctx.fill();
      ctx.globalAlpha = 0.9; ctx.lineWidth = 3; ctx.strokeStyle = '#7ec0ff'; ctx.stroke();
      if (levelGlow > 0) { ctx.globalAlpha = levelGlow * 0.7; ctx.lineWidth = 4; ctx.strokeStyle = '#bff0ff'; ctx.beginPath(); ctx.ellipse(x, h.y + 6, 26 + (1 - levelGlow) * 40, 9 + (1 - levelGlow) * 14, 0, 0, TAU); ctx.stroke(); }
      ctx.restore();
      const inv = h.inv && h.inv.t > 0 ? Math.min(1, h.inv.t * 2) : 0;
      const dead = R.over && !R.won;
      try {
        const hu = dead ? 0.6 : inv * 0.8;
        let fc = h.face || 1;
        if (bootyT > 0 && heroBack && !dead) drawShake(h, x, y, size, hu, fc);
        else if (HASFAST) HK.art.drawCharFast(ctx, heroId, x, y, size, 'p', t, hu, fc, dead ? ST_STUN : moving ? ST_MOVE : ST_IDLE, dpr * Z);
        else HK.art.drawChar(ctx, heroId, x, y, size, { side: 'p', t, moving: moving && !dead, face: fc, hurt: hu, stunned: dead });
      } catch (err) { /* art error */ }
      if (h.slowT > 0) {
        // chilled by an ice breath: frosty ring at the feet, an icy sheen and drifting snow
        const a = Math.min(1, h.slowT * 3);
        ctx.globalAlpha = 0.5 * a; ctx.fillStyle = '#bff4ff'; ctx.beginPath(); ctx.ellipse(x, y + 6, 24, 8.5, 0, 0, TAU); ctx.fill();
        ctx.globalAlpha = 0.95 * a; ctx.lineWidth = 3; ctx.strokeStyle = '#7fe6ff'; ctx.stroke();
        const W = HK.worldart; if (W && W.drawGlow) W.drawGlow(ctx, '#9feeff', x, y - 26, 30, 0.45 * a);
        for (let i = 0; i < 3; i++) { const p = reduced ? 0.3 + i * 0.2 : (t * 0.8 + i / 3) % 1; ctx.globalAlpha = a * Math.min(1, (1 - p) * 3); spr('shard', x + (i - 1) * 16, y - 50 + p * 40, 10, i * 1.3); }
        ctx.globalAlpha = 1;
      }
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
        else if (k === 5) pvy[i] += 560 * dt;
        else if (k === 6) { pvx[i] *= 0.97; pvy[i] *= 0.985; }
        else if (k === 0) { pvx[i] *= 0.9; pvy[i] *= 0.9; }
        if (k === 0) {
          ctx.globalAlpha = q * 0.9; ctx.fillStyle = pc[i];
          ctx.beginPath(); ctx.arc(px[i], py[i], ps[i] * (1.6 - q * 0.6), 0, TAU); ctx.fill();
        } else if (k === 2) {
          ctx.globalAlpha = q * 0.7; ctx.strokeStyle = pc[i]; ctx.lineWidth = 6 * q + 1;
          ctx.beginPath(); ctx.ellipse(px[i], py[i], ps[i] * (1 - q), ps[i] * (1 - q) * 0.7, 0, 0, TAU); ctx.stroke();
        } else if (k >= 5) {
          // sticker sprite particle (pc = sprite name): coins, flakes, rocks, sparkles, clouds...
          const W = HK.worldart;
          if (W && W.drawFxSprite) { ctx.globalAlpha = q < 0.35 ? q / 0.35 : 1; W.drawFxSprite(ctx, pc[i], px[i], py[i], k === 6 && pc[i] === 'cloud' ? ps[i] * (1.25 - q * 0.25) : ps[i], (pm[i] - life) * ((i & 1) ? 4 : -4)); }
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
      // unclaimed landmarks (and a ready fountain when hurt): small arrows with the distance in metres (10 px = 1 m)
      const L = R.pois, wa = HK.worldart;
      if (L && wa && wa.poiDef) for (let i = 0; i < L.length; i++) {
        const P = L[i], H = R.hero;
        if (P.done && !(P.kind === 'fountain' && P.cdT <= 0 && H.hp < H.max * 0.5)) continue;
        const sx = (P.x - camX) * Z, sy = (P.y - camY) * Z; if (!offscreen(sx, sy)) continue;
        const p = edgePoint(sx, sy, top);
        marker(p, wa.POI_COL[P.kind] || '#ffd34d', 15);
        wa.drawDef(ctx, wa.poiDef(P.kind, false), 0, -1, 24, 0);
        const m = Math.round(Math.hypot(P.x - H.x, P.y - H.y) / 10);
        ctx.font = '900 11px system-ui,-apple-system,sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
        ctx.lineWidth = 3.5; ctx.strokeStyle = OL; ctx.strokeText(m + 'm', 0, 24); ctx.fillStyle = '#ffffff'; ctx.fillText(m + 'm', 0, 24);
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      }
      if (pigOn && pigRef) {
        const qx = (pigRef.x - camX) * Z, qy = (pigRef.y - camY) * Z;
        if (offscreen(qx, qy) || qy < top - 30) {   // the HUD hides the top strip of the world, so point at it from there too
          const p = edgePoint(qx, qy, top);
          ctx.save();
          marker(p, '#ffd34d', 22);
          ctx.beginPath(); ctx.arc(0, 0, 19, 0, TAU); ctx.fillStyle = '#ffe9a8'; ctx.fill(); ctx.clip();
          try {
            if (HASFAST) HK.art.drawCharFast(ctx, 'piggy', 0, 14, 40, 'e', vt, 0, qx > vw / 2 ? 1 : -1, ST_MOVE, dpr);
            else HK.art.drawChar(ctx, 'piggy', 0, 14, 40, { side: 'e', t: vt, moving: true, face: qx > vw / 2 ? 1 : -1 });
          } catch (err) { /* art error */ }
          ctx.restore();
          ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        }
      }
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
    let vig = null, vigP = null, chokeA = 0;
    function drawChokeVignette(dt) {
      if (chokeA <= 0) return;
      chokeA = Math.max(0, chokeA - dt * 1.1);
      if (!vigP || vigP.w !== vw || vigP.h !== vh) {
        const c = mkCanvas(Math.ceil(vw / 2), Math.ceil(vh / 2)), x = c.getContext('2d');
        const g = x.createRadialGradient(c.width / 2, c.height / 2, Math.min(c.width, c.height) * 0.3, c.width / 2, c.height / 2, Math.max(c.width, c.height) * 0.72);
        g.addColorStop(0, 'rgba(40,10,70,0)'); g.addColorStop(1, 'rgba(40,10,70,1)');
        x.fillStyle = g; x.fillRect(0, 0, c.width, c.height);
        vigP = { c, w: vw, h: vh };
      }
      const q = 1 - chokeA, a = Math.sin(Math.min(1, q * 1.6) * Math.PI) * 0.45;
      ctx.globalAlpha = Math.max(0, a); ctx.drawImage(vigP.c, 0, 0, vw, vh); ctx.globalAlpha = 1;
    }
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
      if (punchT > 0) { const q = punchT / 0.26, w = Math.sin(q * Math.PI) * q; sx += punchX * w; sy += punchY * w; }
      const k = dpr * Z;
      const camX = Math.round((h.x - ww / 2 + sx) * k) / k, camY = Math.round((h.y - wh / 2 + sy) * k) / k;
      ctx.setTransform(k, 0, 0, k, -camX * k, -camY * k);
      drawGround(camX, camY);
      const x0 = camX - 70, x1 = camX + ww + 70, y0 = camY - 40, y1 = camY + wh + 120;
      drawPois(t);
      // ground-level shots
      const shots = R.shots;
      heroZ = 0; stasisOn = false;
      for (let i = 0; i < shots.length; i++) {
        const s = shots[i], kd = s.kind;
        if (kd === 'leap') { if (s.phase !== 1 && s.z > heroZ && !(s.delay > 0)) heroZ = s.z; }
        else if (kd === 'grab') {   // the held foe rides up with the claw once it has been grabbed (not while the claw drops)
          if (s.t < 0.05 || s.phase === 1) s._held = 0; else if (s.z < 2) s._held = 1;
          const T = s.target; if (T && s._held === 1 && s.z > 0) { T._gz = s.z; T._gzN = frameN; }
        }
        else if (kd === 'stasis') stasisOn = true;
      }
      if (HK.worldart && HK.worldart.setHero) HK.worldart.setHero(h.x, h.y - heroZ);
      // trails get a shared outline underlay first so consecutive blobs merge into one ribbon
      for (let i = 0; i < shots.length; i++) { const s = shots[i]; if (s.kind !== 'trail') continue; const r = (s.r || 10) + 20; if (s.x + r < x0 || s.x - r > x1 || s.y + r < y0 || s.y - r > y1) continue; drawShot(s, t, 2); }
      if (heroBack) { if (bootyT > 0) bootyT = Math.max(0, bootyT - dt); watchSig(shots); }
      for (let i = 0; i < shots.length; i++) { const s = shots[i]; if (!GROUND_KINDS[s.kind]) continue; const r = (s.r || 10) + (s.maxR || 0) + 20; if (LONG_KINDS[s.kind] !== 1 && (s.x + r < x0 || s.x - r > x1 || s.y + r < y0 || s.y - r > y1)) continue; drawShot(s, t, 0); }
      // engine fx (boss dash telegraphs)
      camYNow = camY; camXNow = camX;
      if (R.fx && R.fx.length) for (let i = 0; i < R.fx.length; i++) { const f = R.fx[i]; if (f.kind === 'boss' && f._ph !== f.phase) onBossFx(f); drawFx(f); }
      // gems + pickups
      const gems = R.gems;
      for (let i = 0; i < gems.length; i++) { const g = gems[i]; if (g.x < x0 || g.x > x1 || g.y < y0 || g.y > y1) continue; drawGem(g, t); }
      const pk2 = R.pickups;
      for (let i = 0; i < pk2.length; i++) { const p = pk2[i]; if (p.x < x0 || p.x > x1 || p.y < y0 || p.y > y1) continue; drawPickup(p, t); }
      // summons (helpers) under the crowd
      for (let i = 0; i < shots.length; i++) { const s = shots[i]; if (HELPER_KINDS[s.kind] !== 1) continue; if (s.x < x0 || s.x > x1 || s.y < y0 || s.y > y1) continue; drawShot(s, t); }
      // enemies + hero, y-sorted
      vis.length = 0;
      const en = R.enemies;
      for (let i = 0; i < en.length; i++) { const e = en[i]; const m = (e.size || 40); if (e.x + m < x0 || e.x - m > x1 || e.y + m * 0.3 < y0 || e.y - m > y1) continue; vis.push(e); }
      vis.sort(byY);
      // the hero is always drawn above the crowd so the player never loses track of themselves
      drawGroundMarks(k);
      if (heroBack) drawBeatRings(dt);
      drawSupersGround();
      for (let i = 0; i < vis.length; i++) drawEnemy(vis[i], t, k);
      drawSupersMid(t, k);
      drawHero(t, moving);
      // air shots
      for (let i = 0; i < shots.length; i++) {
        const s = shots[i], kd = s.kind; if (HELPER_KINDS[kd] === 1 || (GROUND_KINDS[kd] === 1 && TWO_LAYER[kd] !== 1)) continue;
        if (LONG_KINDS[kd] !== 1) { const r = (s.r || 10) + (s.maxR || 0) + 30; if (s.x + r < x0 || s.x - r > x1 || s.y + r < y0 - 200 || s.y - r > y1) continue; }
        drawShot(s, t, GROUND_KINDS[kd] === 1 ? 1 : undefined);
      }
      if (R.fx && R.fx.length && HK.worldart && HK.worldart.drawFxTop) for (let i = 0; i < R.fx.length; i++) { const f = R.fx[i]; if (f.kind === 'boss') { try { HK.worldart.drawFxTop(ctx, f, vt); } catch (e) { /* art error */ } } }
      ctx.globalAlpha = 1;
      drawSupersTop();
      drawLandings(dt);
      drawBossTag(dt);
      drawParticles(dt);
      drawNumbers(dt);
      drawWords(dt);
      // screen space
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      drawSupersScreen();
      drawEdgeMarkers(camX, camY);
      drawChokeVignette(dt);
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
          if (hitStop > 0) hitStop -= dt;   // freeze-frame: the world holds still for a beat
          else {
            let sim = dt * timeScale, guard = 0;
            while (sim > 1e-6 && guard++ < 40) { const d = Math.min(sim, 1 / 30); HK.run.step(R, d); sim -= d; if (R.pending || R.over) break; }
            rdt = dt;
          }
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
      updateSupers(rdt);
      updatePig(rdt);
      updateCombo(dt);
      updateSuper(dt);
      if (shakeT > 0) { shakeT -= dt; if (shakeT <= 0) shakeMag = 0; }
      if (punchT > 0) punchT = Math.max(0, punchT - dt);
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
    // the "drag anywhere" hint is for the first run only
    if (tut.move) hint.style.display = 'none';
    const hintTimer = setTimeout(() => { if (hint) hint.style.opacity = '0'; if (!tut.move) { tut.move = 1; tutSet('move'); } }, 6000);
    raf = requestAnimationFrame(frame);

    function stop() {
      if (!alive) return;
      alive = false;
      cancelAnimationFrame(raf); clearTimeout(warmTimer); clearTimeout(banTimer); clearTimeout(pickLock); clearTimeout(hintTimer); clearTimeout(sbanTimer);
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
