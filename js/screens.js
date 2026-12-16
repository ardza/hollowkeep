/* Mashup Mayhem: menu screens (home, collection, deck, road, chest, result). DOM only; state via HK.meta. */
(function (root) {
  'use strict';
  const HK = (root.HK = root.HK || {});

  // ---------------------------------------------------------------- helpers
  const M = () => HK.meta, C = () => HK.cards, A = () => HK.art;
  const S = () => { const m = M(); if (!m.state) m.load(); return m.state; };
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  const card = id => (C() && C().byId && C().byId(id)) || (M() && M().byId && M().byId(id)) || null;
  const isSpell = c => !!c && !c.role;
  const RORD = { common: 0, rare: 1, epic: 2, legendary: 3 };
  const RNAME = { common: 'Common', rare: 'Rare', epic: 'Epic', legendary: 'Legendary' };
  const MAXL = () => (C() && C().MAX_LEVEL) || 10;
  const lvMult = l => (C() && C().levelMult ? C().levelMult(l) : 1 + 0.1 * (l - 1));
  const need = l => (C() && C().copiesNeeded ? C().copiesNeeded(l) : 0);
  const fmt = n => { n = Math.round(n); return n >= 10000 ? (n / 1000).toFixed(n >= 100000 ? 0 : 1) + 'k' : String(n); };
  const reduced = () => !!(root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const allCards = () => { const c = C(); if (!c) return []; return c.ALL || (c.CHARACTERS || []).concat(c.SPELLS || []); };
  const stages = () => (M() && M().STAGES) || [];
  const later = (fn, ms) => setTimeout(fn, reduced() ? Math.min(ms, 30) : ms);

  const ARENA_FALLBACK = {
    cul_de_sac: ['Cul-de-Sac', '#6aa84f', '#24401c'], food_court: ['Food Court', '#e08a3c', '#4a2414'],
    haunted_mall: ['Haunted Mall', '#7b5cc4', '#1f1838'], space_dump: ['Space Dump', '#3f7fd0', '#0e1730'],
    volcano_spa: ['Volcano Spa', '#e0563c', '#3a1010'], retro_arcade: ['Retro Arcade', '#e04fb0', '#2a0f3e']
  };
  function arenaInfo(id) {
    const fb = ARENA_FALLBACK[id] || [String(id || 'Arena').replace(/_/g, ' '), '#4a6aa0', '#151c30'];
    let name = fb[0];
    try {
      const AR = A() && A().ARENAS;
      const a = Array.isArray(AR) ? AR.find(x => x && x.id === id) : AR && AR[id];
      if (a && a.name) name = a.name; else if (typeof a === 'string') name = a;
    } catch (e) { /* ignore */ }
    return { name, c1: fb[1], c2: fb[2] };
  }

  function portrait(id, size) {
    const c = card(id);
    try {
      if (A()) {
        if (c && isSpell(c) && A().spellIcon) return A().spellIcon(id, size);
        if (A().charSVG) return A().charSVG(id, size);
      }
    } catch (e) { /* fall through */ }
    const n = (c && c.name) || '?';
    return `<svg viewBox="0 0 64 64" width="${size}" height="${size}"><circle cx="32" cy="32" r="26" fill="#3a4470" stroke="#111" stroke-width="3"/><text x="32" y="41" text-anchor="middle" font-size="24" font-weight="900" fill="#fff">${esc(n[0])}</text></svg>`;
  }
  function face(id, level, o) {
    try { if (A() && A().cardFace) return A().cardFace(id, level, o || {}); } catch (e) { /* fallback */ }
    const c = card(id) || { name: id, rarity: 'common', cost: '?' };
    return `<div class="ms-fbface r-${c.rarity}"><i class="ms-gem">${c.cost}</i>${portrait(id, 64)}<b>${esc(c.name)}</b><small>Lv ${level}</small></div>`;
  }

  // ---------------------------------------------------------------- icons
  const ICON = {
    trophy: '<svg viewBox="0 0 24 24" class="ms-ico"><path d="M6 3h12v3h3v2a5 5 0 0 1-5 5h-.3A5 5 0 0 1 13 15.9V18h3v3H8v-3h3v-2.1A5 5 0 0 1 8.3 13H8a5 5 0 0 1-5-5V6h3z" fill="#ffc83d" stroke="#5a3a00" stroke-width="1.4" stroke-linejoin="round"/><path d="M6 6v4M18 6v4" stroke="#5a3a00" stroke-width="1.2"/></svg>',
    coin: '<svg viewBox="0 0 24 24" class="ms-ico"><circle cx="12" cy="12" r="9.5" fill="#ffcf3d" stroke="#7a4f00" stroke-width="1.6"/><circle cx="12" cy="12" r="6" fill="none" stroke="#e0a000" stroke-width="1.6"/><path d="M10 9.5h3.2M10 12h3.6M10 14.5h3.2" stroke="#a06a00" stroke-width="1.5" stroke-linecap="round"/></svg>',
    cards: '<svg viewBox="0 0 24 24" class="ms-ico"><rect x="3" y="5" width="11" height="15" rx="2.5" transform="rotate(-10 8 12)" fill="#7fb2ff" stroke="#10203f" stroke-width="1.5"/><rect x="9" y="4" width="11" height="15" rx="2.5" transform="rotate(8 14 12)" fill="#ffd34d" stroke="#3f2a00" stroke-width="1.5"/></svg>',
    home: '<svg viewBox="0 0 24 24" class="ms-ico"><path d="M3 11 12 3l9 8v10h-6v-6H9v6H3z" fill="#ff8a4c" stroke="#3a1400" stroke-width="1.6" stroke-linejoin="round"/></svg>',
    deck: '<svg viewBox="0 0 24 24" class="ms-ico"><path d="M5 4h14v4l-2 2 2 2v8H5v-8l2-2-2-2z" fill="#a45cf0" stroke="#22073f" stroke-width="1.5" stroke-linejoin="round"/><path d="M9 9h6M9 14h6" stroke="#fff" stroke-width="1.6" stroke-linecap="round"/></svg>',
    road: '<svg viewBox="0 0 24 24" class="ms-ico"><path d="M7 21c0-5 10-4 10-9S9 9 9 3" fill="none" stroke="#3a2a10" stroke-width="5" stroke-linecap="round"/><path d="M7 21c0-5 10-4 10-9S9 9 9 3" fill="none" stroke="#7fd36a" stroke-width="3" stroke-linecap="round"/><path d="M15 2v6M15 2l5 2-5 2" fill="#ff5a5a" stroke="#400" stroke-width="1.2"/></svg>',
    lock: '<svg viewBox="0 0 24 24" class="ms-ico"><rect x="5" y="10" width="14" height="11" rx="2.5" fill="#6b7180" stroke="#16181d" stroke-width="1.6"/><path d="M8 10V7a4 4 0 0 1 8 0v3" fill="none" stroke="#16181d" stroke-width="2.2"/></svg>',
    check: '<svg viewBox="0 0 24 24" class="ms-ico"><path d="M5 12.5 10 17 19 7" fill="none" stroke="#fff" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    skull: '<svg viewBox="0 0 24 24" class="ms-ico"><path d="M12 3a8 8 0 0 0-8 8c0 3 1.5 4.5 3 5.5V20h10v-3.5c1.5-1 3-2.5 3-5.5a8 8 0 0 0-8-8z" fill="#fff" stroke="#200" stroke-width="1.5"/><circle cx="9" cy="11.5" r="2" fill="#200"/><circle cx="15" cy="11.5" r="2" fill="#200"/></svg>',
    star: '<svg viewBox="0 0 24 24" class="ms-ico"><path d="M12 2.5l2.9 6 6.6.8-4.9 4.6 1.3 6.6L12 17.3l-5.9 3.2 1.3-6.6L2.5 9.3l6.6-.8z" fill="currentColor" stroke="#3a2600" stroke-width="1.5" stroke-linejoin="round"/></svg>'
  };
  const CHEST_COL = {
    wood: ['#b0703a', '#7a4620', '#e0b070'], silver: ['#7fa3c8', '#4a6a8f', '#dfeaf7'], gold: ['#f2b733', '#b57d10', '#fff2b0'],
    magic: ['#9b5cf0', '#5a2aa8', '#f0b0ff'], legendary: ['#ff9d2e', '#c8380f', '#fff27a']
  };
  function chestSVG(type, size, open) {
    const [c1, c2, c3] = CHEST_COL[type] || CHEST_COL.wood;
    const lid = open ? 'transform="translate(0,-14) rotate(-18 20 30)"' : '';
    return `<svg viewBox="0 0 100 90" width="${size}" height="${size * 0.9}" class="ms-chestsvg">
      <ellipse cx="50" cy="84" rx="38" ry="5" fill="#0007"/>
      ${open ? `<path d="M22 44 L50 -10 L78 44Z" fill="${c3}" opacity=".55"/>` : ''}
      <rect x="12" y="40" width="76" height="42" rx="8" fill="${c1}" stroke="#141414" stroke-width="4"/>
      <rect x="12" y="52" width="76" height="8" fill="${c2}"/>
      <rect x="22" y="40" width="9" height="42" fill="${c2}" stroke="#141414" stroke-width="2"/><rect x="69" y="40" width="9" height="42" fill="${c2}" stroke="#141414" stroke-width="2"/>
      <g ${lid}><path d="M10 42 Q10 16 50 16 Q90 16 90 42Z" fill="${c1}" stroke="#141414" stroke-width="4" stroke-linejoin="round"/>
      <path d="M22 42 Q22 20 30 18 L31 42Z M69 42 L70 18 Q78 20 78 42Z" fill="${c2}"/>
      <path d="M24 26 Q34 20 44 20" stroke="${c3}" stroke-width="4" fill="none" stroke-linecap="round" opacity=".8"/></g>
      <rect x="42" y="38" width="16" height="18" rx="3" fill="${c3}" stroke="#141414" stroke-width="3"/><circle cx="50" cy="46" r="2.6" fill="#141414"/>
    </svg>`;
  }
  const chestName = t => ((M() && M().CHESTS && M().CHESTS[t]) || {}).name || (t ? t[0].toUpperCase() + t.slice(1) + ' Chest' : 'Chest');

  // ---------------------------------------------------------------- stats & ability text
  const SPEED = s => (s >= 80 ? 'Very fast' : s >= 58 ? 'Fast' : s >= 40 ? 'Normal' : 'Slow');
  const TOKEN = { pip: 'Pip', drone: 'Drone', goo: 'Goo Blob', bot: 'Mini Bot', imp: 'Imp', skelly: 'Skelly' };
  const AB_NAME = { taunt: 'Come At Me', charge: 'Charge!', heal: 'Group Hug', shield: 'Bubble Wrap', stomp: 'Ground Pound', summon: 'Plus Ones',
    rage: 'Hangry', aura: 'Hype Squad', slow: 'Molasses', volley: 'Barrage', snipe: 'Long Shot', blink: 'Blink', stun: 'Bonk', freeze: 'Brain Freeze',
    energy: 'Espresso', drain: 'Buzzkill', explode: 'Going Out Loud', lifesteal: 'Snack Break', revive: 'Not Dead Yet', clone: 'Double Trouble', fear: 'Boo!', pull: 'Get Over Here' };
  const pc = x => Math.round((+x || 0) * 100) + '%';
  const area = r => (r == null ? 'nearby' : r <= 55 ? 'very close by' : r <= 95 ? 'nearby' : r <= 140 ? 'in a wide area' : 'in a huge area');
  const sec = s => (+s || 0) + 's';
  function abilityText(ab, c) {
    if (!ab) return '';
    const who = 'this unit';
    let t;
    switch (ab.kind) {
      case 'taunt': t = `Yells an insult: enemies ${area(ab.r)} must attack ${who} for ${sec(ab.dur)}.`; break;
      case 'charge': t = `Dashes at the nearest enemy and hits for ${pc(ab.dmgMult)} damage${ab.stun ? `, stunning it for ${sec(ab.stun)}` : ''}.`; break;
      case 'heal': t = `Heals allies ${area(ab.r)} for ${pc(ab.amt)} of their max HP.`; break;
      case 'shield': t = ab.self ? `Puts up a shield that absorbs ${pc(ab.amt)} of its max HP for ${sec(ab.dur)}.` : `Shields allies ${area(ab.r)} for ${pc(ab.amt)} of their max HP, lasting ${sec(ab.dur)}.`; break;
      case 'stomp': t = `Slams the ground: ${pc(ab.dmgMult)} damage to every enemy ${area(ab.r)}${ab.stun ? ` and stuns them for ${sec(ab.stun)}` : ''}.`; break;
      case 'summon': t = `Calls in ${ab.n || 1} ${TOKEN[ab.token] || ab.token || 'helper'}${(ab.n || 1) > 1 ? 's' : ''} to help out.`; break;
      case 'rage': t = `Gets furious for ${sec(ab.dur)}: ${pc(ab.atk)} damage and ${pc(ab.spd)} speed.`; break;
      case 'aura': {
        const b = [];
        if (ab.atk) b.push(`+${pc(ab.atk)} damage`); if (ab.spd) b.push(`+${pc(ab.spd)} speed`); if (ab.regen) b.push(`heal ${pc(ab.regen)} HP per second`);
        t = `Allies ${area(ab.r)} get ${b.join(', ') || 'a boost'}.`; break;
      }
      case 'slow': t = `Enemies ${area(ab.r)} move and attack ${pc(ab.pct)} slower for ${sec(ab.dur)}.`; break;
      case 'volley': t = `Fires ${ab.n || 3} shots at different enemies, each for ${pc(ab.dmgMult)} damage.`; break;
      case 'snipe': t = `Snipes the beefiest enemy up to ${(+ab.rangeMult || 1).toFixed(1).replace('.0', '')}x its range away for ${pc(ab.dmgMult)} damage.`; break;
      case 'blink': t = `Teleports forward, popping up behind the nearest enemy.`; break;
      case 'stun': t = `Bonks its target, stunning it for ${sec(ab.dur)}.`; break;
      case 'freeze': t = `Freezes every enemy ${area(ab.r)} solid for ${sec(ab.dur)}.`; break;
      case 'energy': t = `Gives you +${ab.amt || 1} energy.`; break;
      case 'drain': t = `Your opponent loses ${ab.amt || 1} energy.`; break;
      case 'explode': t = `When it dies it explodes, dealing ${pc(ab.dmgMult)} damage ${area(ab.r)}.`; break;
      case 'lifesteal': t = `Heals itself for ${pc(ab.pct)} of the damage it deals.`; break;
      case 'revive': t = `The first time it dies, it gets back up with ${pc(ab.hpFrac)} HP.`; break;
      case 'clone': t = `Makes a copy of itself with ${pc(ab.hpFrac)} of its stats.`; break;
      case 'fear': t = `Scares enemies ${area(ab.r)} so they run away for ${sec(ab.dur)}.`; break;
      case 'pull': t = `Yanks enemies ${area(ab.r)} towards itself.`; break;
      default: t = 'Does something weird and wonderful.';
    }
    const when = ab.cd ? `Every ${ab.cd}s` : 'Passive';
    return { name: ab.name || AB_NAME[ab.kind] || 'Special', when, text: t };
  }
  function spellText(c, level) {
    const m = lvMult(level), dmg = c.dmg ? Math.round(c.dmg * m) : 0;
    switch (c.kind) {
      case 'aoe': return `Deals ${dmg} damage to everything ${area(c.r)}.`;
      case 'slow': return `Slows enemies ${area(c.r)} by ${pc(c.pct || 0.4)} for ${sec(c.dur)}.`;
      case 'heal': return `Heals your units ${area(c.r)}${c.amt ? ` by ${pc(c.amt)} of max HP` : ''}.`;
      case 'rage': return `Your units ${area(c.r)} hit harder and move faster for ${sec(c.dur)}.`;
      case 'freeze': return `Freezes every enemy ${area(c.r)} for ${sec(c.dur)}.`;
      case 'poison': return `A stinky cloud that damages enemies ${area(c.r)} over ${sec(c.dur)}${dmg ? ` (${dmg} total)` : ''}.`;
      case 'summon': return `Drops ${c.n || 3} ${TOKEN[c.token] || 'minion'}s anywhere on the map.`;
      case 'knockback': return `Shoves enemies ${area(c.r)} backwards${dmg ? ` and deals ${dmg} damage` : ''}.`;
      default: return 'A spell. It does spell things.';
    }
  }
  function statRows(c, level) {
    const m = lvMult(level), rows = [];
    if (isSpell(c)) {
      if (c.dmg) rows.push(['Damage', Math.round(c.dmg * m), true]);
      if (c.r) rows.push(['Radius', c.r]);
      if (c.dur) rows.push(['Duration', c.dur + 's']);
      if (c.n) rows.push(['Spawns', 'x' + c.n]);
      rows.push(['Type', 'Spell']);
      return rows;
    }
    const hp = Math.round(c.hp * m), dmg = Math.round(c.dmg * m);
    rows.push(['Hitpoints', hp, true], ['Damage', dmg, true], ['DPS', Math.round(dmg / (c.rate || 1)), true]);
    rows.push(['Hit speed', (c.rate || 1) + 's'], ['Range', c.range <= 30 ? 'Melee' : c.range], ['Speed', SPEED(c.speed)]);
    if ((c.count || 1) > 1) rows.push(['Count', 'x' + c.count]);
    rows.push(['Targets', c.targets === 'base' ? 'Base only' : 'Anything']);
    if (c.splash) rows.push(['Splash', c.splash]);
    return rows;
  }

  // ---------------------------------------------------------------- CSS
  const CSS = `
.ms{--r-common:#9aa7c0;--r-rare:#ff9f2e;--r-epic:#b366ff;--r-legendary:#ffd34d;--blue:#3d8bff;--green:#46c35a;--ms-gold:#ffc83d;
  position:relative;flex:1;min-height:0;height:100%;overflow-y:auto;overflow-x:hidden;-webkit-overflow-scrolling:touch;overscroll-behavior:contain;
  display:flex;flex-direction:column;gap:12px;padding:0 12px 104px;color:var(--ink,#e8e2d0);
  font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;user-select:none;-webkit-user-select:none}
.ms *{box-sizing:border-box}
.ms>*{flex-shrink:0}
.ms h1,.ms h2,.ms h3{font-family:inherit;margin:0}
.ms .ms-ico{width:1em;height:1em;display:inline-block;vertical-align:-.15em;flex:none}
.ms-t{font-weight:900;letter-spacing:.02em;text-shadow:0 2px 0 #000a}
.ms-muted{color:var(--muted,#8b8f98)}
/* top bar */
.ms-top{position:sticky;top:0;z-index:20;flex:none;display:flex;gap:8px;align-items:center;padding:8px 0 10px;margin:0 -2px;background:linear-gradient(var(--bg,#14171c) 70%,#14171c00)}
.ms-pill{display:flex;align-items:center;gap:6px;background:#0d1015;border:2px solid #2d3440;border-radius:999px;padding:4px 12px 4px 6px;font-weight:900;font-size:17px;font-variant-numeric:tabular-nums;box-shadow:inset 0 -3px 0 #0007}
.ms-pill .ms-ico{width:26px;height:26px}
.ms-pill.gold{color:#ffd86b}.ms-pill.troph{color:#ffe7a0}
.ms-top .ms-sp{flex:1}
.ms-pill.small{font-size:14px;padding:4px 10px;color:#cfd6ee}.ms-pill.small .ms-ico{width:20px;height:20px}
.ms-bump{animation:ms-bump .5s}
/* buttons */
.ms-btn{appearance:none;border:0;font:inherit;font-weight:900;color:#fff;cursor:pointer;min-height:48px;padding:10px 18px;border-radius:16px;
  background:var(--blue);box-shadow:0 5px 0 #1b4a9a,0 7px 10px #0006;text-shadow:0 2px 0 #0006;letter-spacing:.03em;font-size:18px;position:relative;
  transition:transform .08s,box-shadow .08s,filter .15s;touch-action:manipulation}
.ms-btn:active{transform:translateY(4px);box-shadow:0 1px 0 #1b4a9a,0 2px 4px #0006}
.ms-btn.yellow{background:linear-gradient(#ffd84a,#ffb21e);color:#4a2a00;text-shadow:0 1px 0 #fff8;box-shadow:0 6px 0 #b86f00,0 8px 12px #0007}
.ms-btn.yellow:active{box-shadow:0 1px 0 #b86f00}
.ms-btn.green{background:linear-gradient(#5fd86f,#2fae46);box-shadow:0 5px 0 #1b6e2a,0 7px 10px #0006}
.ms-btn.green:active{box-shadow:0 1px 0 #1b6e2a}
.ms-btn.grey{background:#3a414e;box-shadow:0 5px 0 #20252e,0 7px 10px #0006;color:#d8dce6}
.ms-btn.grey:active{box-shadow:0 1px 0 #20252e}
.ms-btn.red{background:linear-gradient(#ff6a5a,#d83a2c);box-shadow:0 5px 0 #7a1a12,0 7px 10px #0006}
.ms-btn:disabled{filter:grayscale(.85) brightness(.7);cursor:default}
.ms-btn:disabled:active{transform:none}
.ms-btn.wide{width:100%}
/* tab bar */
.ms-tabs{position:fixed;z-index:40;left:50%;bottom:0;transform:translateX(-50%);width:100%;max-width:480px;display:flex;gap:6px;
  padding:8px 8px calc(8px + env(safe-area-inset-bottom));background:linear-gradient(#1b2029,#101318);border-top:3px solid #000;box-shadow:0 -6px 16px #0008}
.ms-tab{flex:1;min-height:58px;border:0;border-radius:14px;background:#252b36;color:#b9bfcc;font:inherit;font-weight:900;font-size:12px;letter-spacing:.05em;text-transform:uppercase;
  display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;cursor:pointer;position:relative;box-shadow:0 4px 0 #0a0c10;transition:transform .12s,background .2s}
.ms-tab .ms-ico{width:28px;height:28px;transition:transform .2s}
.ms-tab.on{background:linear-gradient(#4f8fff,#2f63d8);color:#fff;box-shadow:0 4px 0 #173a86;transform:translateY(-4px)}
.ms-tab.on .ms-ico{transform:scale(1.18) rotate(-6deg)}
.ms-badge{position:absolute;top:-6px;right:-4px;min-width:22px;height:22px;padding:0 6px;border-radius:11px;background:#ff3b3b;color:#fff;font-size:12px;font-weight:900;
  display:flex;align-items:center;justify-content:center;border:2px solid #14171c;box-shadow:0 2px 0 #0008}
/* panels */
.ms-panel{background:linear-gradient(#232937,#1b202a);border:3px solid #0b0d11;border-radius:20px;box-shadow:0 5px 0 #0008;padding:12px}
.ms-h{display:flex;align-items:center;gap:8px;font-weight:900;font-size:18px;text-transform:uppercase;letter-spacing:.06em;text-shadow:0 2px 0 #000}
.ms-h small{font-size:13px;color:var(--muted,#8b8f98);letter-spacing:.02em;text-transform:none;font-weight:700;margin-left:auto}
/* home hero */
.ms-hero{position:relative;border-radius:24px;border:4px solid #0b0d11;overflow:hidden;box-shadow:0 6px 0 #0009;padding:14px 14px 16px;text-align:center;isolation:isolate}
.ms-hero::before{content:"";position:absolute;inset:0;z-index:-1;background:repeating-conic-gradient(from 0deg at 50% 62%,#ffffff10 0 10deg,#ffffff00 10deg 20deg)}
.ms-hero.boss{border-color:#ff4a3a;box-shadow:0 0 0 3px #ffd34d,0 6px 0 #000a,0 0 30px #ff4a3a88}
.ms-stage{display:inline-flex;gap:6px;align-items:center;background:#000a;border-radius:999px;padding:4px 12px;font-weight:900;font-size:14px;letter-spacing:.08em;text-transform:uppercase}
.ms-bosstag{background:#ff3b3b;color:#fff;border-radius:8px;padding:1px 7px;font-size:12px;box-shadow:0 2px 0 #700}
.ms-foe{position:relative;height:128px;display:flex;align-items:flex-end;justify-content:center;margin-top:4px}
.ms-foe svg{width:132px;height:132px;filter:drop-shadow(0 6px 0 #0006)}
.ms-hero.boss .ms-foe svg{width:150px;height:150px}
.ms-foename{font-size:22px;line-height:1.1;margin-top:2px}
.ms-arena{font-size:13px;font-weight:800;color:#fff;opacity:.85;text-transform:uppercase;letter-spacing:.08em;margin-top:2px}
.ms-taunt{position:absolute;right:10px;top:48px;max-width:136px;background:#fff;color:#1b1b1b;font-weight:800;font-size:12px;line-height:1.25;border-radius:14px;padding:7px 9px;
  border:3px solid #111;box-shadow:0 3px 0 #0007;text-align:left}
.ms-taunt::after{content:"";position:absolute;left:-12px;bottom:12px;border:8px solid transparent;border-right-color:#111;border-left:0}
.ms-play{display:block;width:100%;font-size:36px;min-height:78px;border-radius:24px;margin-top:-4px;letter-spacing:.08em}
.ms-play small{display:block;font-size:13px;letter-spacing:.05em;opacity:.8;margin-top:-2px}
/* chest slots */
.ms-chests{display:grid;grid-template-columns:repeat(4,1fr);gap:8px}
.ms-slot{position:relative;aspect-ratio:.82;border-radius:16px;border:3px solid #0b0d11;background:linear-gradient(#2c3443,#1e2430);display:flex;flex-direction:column;align-items:center;justify-content:center;
  gap:2px;font:inherit;color:#fff;padding:4px;cursor:pointer;box-shadow:0 4px 0 #0009;min-height:48px}
.ms-slot svg{width:66px;height:auto}
.ms-slot b{font-size:10.5px;line-height:1.1;text-align:center;text-shadow:0 1px 0 #000}
.ms-slot .ms-open{font-size:10px;font-weight:900;background:var(--green);border-radius:6px;padding:1px 6px;box-shadow:0 2px 0 #1b6e2a}
.ms-slot.empty{border-style:dashed;border-color:#3a4250;background:#171b22;color:#5e6574;font-size:11px;font-weight:800;cursor:default;text-align:center;box-shadow:none}
.ms-slot.full:active{transform:translateY(3px)}
.ms-deckrow{display:grid;grid-template-columns:repeat(8,1fr);gap:4px}
.ms-mini{aspect-ratio:1;border-radius:10px;border:3px solid var(--rc,#888);background:#2c3a66;display:flex;align-items:center;justify-content:center;overflow:hidden;position:relative}
.ms-mini svg{width:110%;height:110%}
.ms-mini i{position:absolute;left:1px;top:1px;font-style:normal;font-size:10px;font-weight:900;background:#b04cff;border-radius:6px;padding:0 4px;line-height:14px}
.r-common{--rc:var(--r-common)}.r-rare{--rc:var(--r-rare)}.r-epic{--rc:var(--r-epic)}.r-legendary{--rc:var(--r-legendary)}
/* collection */
.ms-collhead{display:flex;flex-direction:column;gap:8px}
.ms-prog{height:14px;border-radius:8px;background:#0b0d11;border:2px solid #000;overflow:hidden;position:relative}
.ms-prog>b{display:block;height:100%;background:linear-gradient(#7ff08c,#2fae46);border-radius:6px;transition:width .6s cubic-bezier(.2,1.4,.4,1)}
.ms-prog>span{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;font-size:10px;font-weight:900;text-shadow:0 1px 0 #000,0 0 3px #000}
.ms-prog.blue>b{background:linear-gradient(#7fb8ff,#2f6fd8)}
.ms-prog.full>b{background:linear-gradient(#ffe36b,#ffa21e)}
.ms-chips{display:flex;gap:6px;flex-wrap:wrap}
.ms-chip{border:0;font:inherit;font-weight:900;font-size:13px;min-height:40px;padding:6px 12px;border-radius:12px;background:#2a303c;color:#c9cfdb;box-shadow:0 3px 0 #0a0c10;cursor:pointer}
.ms-chip.on{background:#ffd34d;color:#3a2600;box-shadow:0 3px 0 #a87a00}
.ms-chip:active{transform:translateY(2px);box-shadow:0 1px 0 #0a0c10}
.ms-grid{display:grid;grid-template-columns:repeat(4,1fr);gap:8px 6px}
.ms-sec{grid-column:1/-1;font-weight:900;font-size:14px;text-transform:uppercase;letter-spacing:.08em;color:var(--rc);display:flex;align-items:center;gap:8px;margin-top:6px}
.ms-sec::after{content:"";flex:1;height:3px;border-radius:2px;background:var(--rc);opacity:.35}
.ms-tile{position:relative;border:0;padding:0;background:none;font:inherit;color:inherit;cursor:pointer;display:flex;flex-direction:column;gap:3px;min-height:48px;transition:transform .12s}
.ms-tile:active{transform:scale(.94)}
.ms-tile .ms-face svg{width:100%;height:auto;display:block;filter:drop-shadow(0 3px 0 #0009)}
.ms-tile .ms-prog{height:13px}
.ms-tile.max .ms-prog>b{background:linear-gradient(#ffe36b,#ffa21e)}
.ms-new{position:absolute;top:-5px;right:-4px;z-index:2;background:#ff3b3b;color:#fff;font-size:10px;font-weight:900;border-radius:7px;padding:1px 5px;border:2px solid #14171c;
  transform:rotate(8deg);box-shadow:0 2px 0 #0008}
.ms-uparrow{position:absolute;bottom:-5px;right:-5px;z-index:2;width:24px;height:24px;border-radius:50%;background:var(--green);border:2px solid #0b2a10;
  display:flex;align-items:center;justify-content:center;color:#fff;font-weight:900;font-size:15px;line-height:1;box-shadow:0 2px 0 #0008}
.ms-locked{cursor:pointer}
.ms-lockface{position:relative;aspect-ratio:3/4;border-radius:12px;background:linear-gradient(#1a1e27,#0f1217);border:3px solid #2b313c;overflow:hidden;
  display:flex;align-items:center;justify-content:center;box-shadow:0 3px 0 #0009}
.ms-lockface svg,.ms-bigcard .ms-lockface svg{width:92%;height:auto;filter:brightness(0) opacity(.75)}
.ms-lockface::before{content:"";position:absolute;inset:0;border-radius:9px;box-shadow:inset 0 0 0 2px var(--rc);opacity:.35}
.ms-q{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;font-size:34px;font-weight:900;color:#ffffff40;text-shadow:0 2px 0 #000}
.ms-lockface .ms-cost{position:absolute;left:3px;top:3px;font-size:11px;font-weight:900;color:#ffffff60}
.ms-lockname{font-size:10px;font-weight:800;text-align:center;color:#555c69;height:13px}
/* fallback card face */
.ms-fbface{position:relative;aspect-ratio:3/4;border-radius:12px;border:4px solid var(--rc,#888);background:#232842;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:4px;font-size:10px;text-align:center}
.ms-fbface svg{width:80%;height:auto}.ms-fbface b{line-height:1.05}.ms-fbface small{color:var(--rc)}
.ms-gem{position:absolute;left:-4px;top:-4px;width:22px;height:22px;border-radius:50%;background:#b04cff;font-style:normal;font-weight:900;display:flex;align-items:center;justify-content:center;font-size:12px}
.ms-fbface.r-common{--rc:#9aa7c0}.ms-fbface.r-rare{--rc:#ff9f2e}.ms-fbface.r-epic{--rc:#b366ff}.ms-fbface.r-legendary{--rc:#ffd34d}
/* sheet */
.ms-sheetwrap{position:fixed;inset:0;z-index:60;display:flex;align-items:flex-end;justify-content:center;background:#000a;animation:ms-fade .2s}
.ms-sheet{position:relative;width:100%;max-width:480px;max-height:94%;overflow-y:auto;background:linear-gradient(#262d3b,#191d25);border-top:4px solid var(--rc,#3a4250);
  border-radius:26px 26px 0 0;padding:14px 16px calc(20px + env(safe-area-inset-bottom));box-shadow:0 -10px 30px #000a;animation:ms-up .28s cubic-bezier(.2,1.2,.4,1)}
.ms-close{position:absolute;right:10px;top:10px;width:48px;height:48px;border-radius:50%;border:0;background:#3a414e;color:#fff;font-size:24px;font-weight:900;box-shadow:0 4px 0 #1a1e26;cursor:pointer;z-index:3}
.ms-dtop{display:flex;gap:14px;align-items:flex-start}
.ms-bigcard{width:138px;flex:none;position:relative}
.ms-bigcard svg{width:100%;height:auto;display:block;filter:drop-shadow(0 5px 0 #000a)}
.ms-dinfo{flex:1;min-width:0;padding-top:4px;padding-right:44px}
.ms-dname{font-size:23px;line-height:1.08}
.ms-tags{display:flex;gap:5px;flex-wrap:wrap;margin-top:7px}
.ms-tag{font-size:11px;font-weight:900;text-transform:uppercase;letter-spacing:.06em;border-radius:7px;padding:3px 7px;background:#0007;color:#c9cfdb}
.ms-tag.rar{background:var(--rc);color:#1a1206}
.ms-quip{font-style:italic;color:#d6cfbd;font-size:14px;margin-top:8px;line-height:1.3}
.ms-lvl{display:flex;align-items:center;gap:8px;margin-top:10px;font-weight:900}
.ms-lvl .ms-lvnum{font-size:15px;background:#0b0d11;border-radius:10px;padding:3px 9px;color:#7fb8ff;border:2px solid #2f6fd8}
.ms-lvl .ms-prog{flex:1;height:18px}.ms-lvl .ms-prog>span{font-size:11px}
.ms-ab{margin-top:12px;background:#0b0d1199;border-radius:14px;padding:10px 12px;border:2px solid #000;font-size:14.5px;line-height:1.35}
.ms-ab b{color:#ffd34d;font-size:15.5px}.ms-ab em{font-style:normal;color:#9ac7ff;font-weight:800;font-size:12.5px;margin-left:4px}
.ms-stats{display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-top:12px}
.ms-stat{background:#0b0d1180;border-radius:12px;padding:7px 10px;display:flex;flex-direction:column;border:2px solid #000}
.ms-stat span{font-size:11px;text-transform:uppercase;letter-spacing:.06em;color:var(--muted,#8b8f98);font-weight:800}
.ms-stat b{font-size:18px;font-variant-numeric:tabular-nums}
.ms-stat i{font-style:normal;color:#5fe070;font-size:13px;font-weight:900;margin-left:4px}
.ms-stat.pop b{animation:ms-pop .6s}
.ms-dact{display:flex;gap:10px;margin-top:14px}
.ms-dact .ms-btn{flex:1;font-size:16px}
.ms-btn .ms-cost{display:inline-flex;align-items:center;gap:4px;background:#0004;border-radius:10px;padding:1px 8px;margin-left:6px;font-size:15px}
.ms-btn .ms-cost .ms-ico{width:18px;height:18px}
.ms-hint{text-align:center;font-size:13px;color:var(--muted,#8b8f98);margin-top:8px;font-weight:700}
.ms-lvup{position:absolute;inset:0;z-index:5;background:radial-gradient(circle at 50% 50%,#000c,#0000 65%);animation:ms-fade .25s;display:flex;flex-direction:column;align-items:center;justify-content:center;pointer-events:none;overflow:hidden}
.ms-lvup b{font-size:46px;font-weight:900;color:#ffd34d;text-shadow:0 4px 0 #8a4a00,0 0 20px #ffb000;-webkit-text-stroke:2px #3a1c00;animation:ms-lvtext 1.6s forwards}
.ms-lvup span{font-size:22px;font-weight:900;color:#fff;text-shadow:0 3px 0 #000;animation:ms-lvtext 1.6s .1s forwards;opacity:0}
.ms-confetti{position:absolute;left:50%;top:40%;width:10px;height:14px;border-radius:2px;animation:ms-conf 1.2s cubic-bezier(.1,.7,.3,1) forwards}
.ms-bigcard.lvl{animation:ms-cardup .9s}
/* deck */
.ms-deckslots{display:grid;grid-template-columns:repeat(4,1fr);gap:8px 7px;padding:10px;border-radius:20px;background:linear-gradient(#2a3346,#1a1f2b);border:3px solid #0b0d11;box-shadow:0 5px 0 #0008}
.ms-dslot{position:relative;border:0;background:none;padding:0;font:inherit;color:inherit;cursor:pointer;transition:transform .15s;min-height:48px;border-radius:12px}
.ms-dslot svg{width:100%;height:auto;display:block;filter:drop-shadow(0 3px 0 #0009)}
.ms-dslot.sel{transform:translateY(-6px) scale(1.05);filter:drop-shadow(0 0 8px #ffd34d)}
.ms-dslot.sel::after,.ms-tile.sel::after{content:"";position:absolute;inset:-4px;border:3px solid #ffd34d;border-radius:14px;pointer-events:none}
.ms-wiggle .ms-dslot{animation:ms-wig .5s infinite alternate}
.ms-wiggle .ms-dslot:nth-child(2n){animation-delay:.12s}
.ms-avg{display:flex;align-items:center;gap:8px;justify-content:space-between;margin-top:-2px}
.ms-avg .ms-elix{display:flex;align-items:center;gap:6px;font-weight:900;font-size:16px}
.ms-elix .ms-drop{width:22px;height:22px;border-radius:50% 50% 50% 8px;transform:rotate(-45deg);background:radial-gradient(circle at 35% 35%,#f0b0ff,#b04cff 60%,#6a1fb0);border:2px solid #1a1030}
.ms-bar{position:sticky;bottom:86px;z-index:30;display:flex;gap:8px;align-items:center;background:#0d1015ee;border:3px solid #ffd34d;border-radius:18px;padding:8px 8px 8px 12px;
  box-shadow:0 6px 18px #000c;animation:ms-up .25s;font-weight:800;font-size:14px}
.ms-bar span{flex:1}.ms-bar .ms-btn{min-height:44px;font-size:14px;padding:6px 12px}
/* road */
.ms-road{position:relative;display:flex;flex-direction:column;padding:6px 0 10px}
.ms-road::before{content:"";position:absolute;left:50%;top:0;bottom:0;width:18px;margin-left:-9px;background:repeating-linear-gradient(#5a4a30 0 14px,#4a3c26 14px 28px);border-radius:9px;border:3px solid #0b0d11}
.ms-road .ms-done-line{position:absolute;left:50%;bottom:0;width:10px;margin-left:-5px;background:linear-gradient(#ffe36b,#ffb21e);border-radius:5px;box-shadow:0 0 10px #ffb21e88}
.ms-chap{position:relative;z-index:1;margin:14px auto 10px;padding:8px 18px;border-radius:14px;border:3px solid #0b0d11;font-weight:900;text-transform:uppercase;letter-spacing:.08em;font-size:14px;
  text-align:center;box-shadow:0 4px 0 #0009;text-shadow:0 2px 0 #0008}
.ms-chap small{display:block;font-size:11px;opacity:.85}
.ms-rrow{position:relative;z-index:1;display:grid;grid-template-columns:1fr 76px 1fr;align-items:center;min-height:80px}
.ms-node{grid-column:2;justify-self:center;width:60px;height:60px;border-radius:50%;border:4px solid #0b0d11;background:#3a414e;color:#9aa0ac;font:inherit;font-weight:900;font-size:20px;
  display:flex;align-items:center;justify-content:center;box-shadow:0 5px 0 #0009;cursor:pointer;position:relative;padding:0}
.ms-node.done{background:linear-gradient(#ffe36b,#ffb21e);color:#5a3500}
.ms-node.cur{background:linear-gradient(#5fd86f,#2fae46);color:#fff;width:68px;height:68px;text-shadow:0 2px 0 #0007;box-shadow:0 5px 0 #0009,0 0 0 5px #5fd86f55}
.ms-node.boss{width:72px;height:72px;border-radius:20px;transform:rotate(45deg);border-color:#3a0a06}
.ms-node.boss>*{transform:rotate(-45deg)}
.ms-node.boss.lock{background:#4a2a2a;color:#a06a6a}
.ms-node.boss.cur{background:linear-gradient(#ff6a5a,#d83a2c)}
.ms-node.lock{cursor:default}.ms-node.lock .ms-ico{width:26px;height:26px}
.ms-node .ms-ico{width:28px;height:28px}
.ms-node .ms-stars{position:absolute;bottom:-24px;left:50%;transform:translateX(-50%);display:flex;color:#ffd34d;font-size:14px;filter:drop-shadow(0 1px 0 #000)}
.ms-node.boss .ms-stars{transform:rotate(-45deg) translate(-50%,0);left:62%;bottom:-16px}
.ms-stars .off{color:#3a3f4a}
.ms-lab{font-size:13px;font-weight:800;line-height:1.2;padding:0 6px;min-width:0}
.ms-lab b{display:block;font-size:14px;color:#fff;text-shadow:0 2px 0 #000;overflow-wrap:anywhere}
.ms-lab.l{grid-column:1;grid-row:1;text-align:right}.ms-lab.r{grid-column:3;grid-row:1}
.ms-lab .ms-rw{display:inline-flex;align-items:center;gap:3px;color:#ffd86b;font-size:12px}
.ms-lab .ms-rw svg{width:22px;height:auto;vertical-align:middle}
.ms-lf svg{width:34px;height:34px;margin-right:2px;filter:drop-shadow(0 2px 0 #000)}
.ms-rrow.locked .ms-lf svg{filter:brightness(0) opacity(.6)}
.ms-rrow.locked .ms-lab{opacity:.45}
.ms-rrow.isboss .ms-lab b{color:#ff8a7a;font-size:15px}
.ms-rrow .ms-next{display:inline-block;background:var(--green);color:#fff;border-radius:7px;padding:1px 7px;font-size:11px;font-weight:900;margin-bottom:2px;box-shadow:0 2px 0 #1b6e2a}
/* chest open */
.ms-chestscr{position:fixed;inset:0;z-index:70;display:flex;flex-direction:column;align-items:center;justify-content:center;overflow:hidden;cursor:pointer;
  background:radial-gradient(circle at 50% 45%,#36406a,#11141c 70%)}
.ms-chestscr .ms-rays{position:absolute;left:50%;top:44%;width:900px;height:900px;margin:-450px 0 0 -450px;border-radius:50%;opacity:.0;transition:opacity .4s;
  background:repeating-conic-gradient(var(--glow,#fff) 0 8deg,transparent 8deg 22deg);-webkit-mask:radial-gradient(circle,#000 0,transparent 60%);mask:radial-gradient(circle,#000 0,transparent 60%)}
.ms-chestscr.reveal .ms-rays{opacity:.38;animation:ms-spin 14s linear infinite}
.ms-chestbig{position:relative;transition:transform .3s}
.ms-chestbig svg{width:220px;height:auto;filter:drop-shadow(0 10px 0 #0008)}
.ms-chestbig.idle{animation:ms-bob 1.4s ease-in-out infinite}
.ms-chestbig.shake{animation:ms-shake .45s}
.ms-ctitle{font-size:28px;margin-bottom:8px;text-align:center}
.ms-tapmsg{margin-top:14px;font-weight:900;font-size:18px;letter-spacing:.1em;text-transform:uppercase;color:#fff;animation:ms-blink 1.2s infinite}
.ms-left{position:absolute;bottom:calc(24px + env(safe-area-inset-bottom));left:50%;transform:translateX(-50%);display:flex;align-items:center;gap:8px}
.ms-left svg{width:74px;height:auto}
.ms-left b{font-size:26px;font-weight:900;background:#ff3b3b;border-radius:14px;padding:0 10px;border:3px solid #000;box-shadow:0 3px 0 #000}
.ms-reveal{position:relative;display:flex;flex-direction:column;align-items:center;gap:6px;z-index:2}
.ms-reveal .ms-rc{width:190px;position:relative}
.ms-reveal .ms-rc svg{width:100%;height:auto;display:block;filter:drop-shadow(0 0 18px var(--glow)) drop-shadow(0 8px 0 #0009)}
.ms-reveal .ms-rc.fly{animation:ms-fly .55s cubic-bezier(.2,1.3,.4,1) both}
.ms-reveal .ms-rname{font-size:26px;text-align:center;max-width:330px;line-height:1.1;margin-top:6px}
.ms-reveal .ms-rrar{font-weight:900;text-transform:uppercase;letter-spacing:.14em;color:var(--glow);text-shadow:0 2px 0 #000;font-size:15px}
.ms-reveal .ms-cnt{position:absolute;right:-26px;bottom:20px;font-size:34px;font-weight:900;color:#fff;-webkit-text-stroke:1.5px #000;text-shadow:0 4px 0 #000;animation:ms-pop .5s .35s both}
.ms-reveal .ms-newbig{position:absolute;left:-18px;top:-12px;z-index:3;background:#ff3b3b;color:#fff;font-weight:900;font-size:18px;border-radius:10px;padding:3px 10px;border:3px solid #000;
  transform:rotate(-12deg);box-shadow:0 3px 0 #000;animation:ms-stamp .45s .4s both}
.ms-reveal .ms-prog{width:200px;height:20px;margin-top:4px}.ms-reveal .ms-prog>span{font-size:12px}
.ms-goldfly{display:flex;align-items:center;gap:8px;font-size:44px;font-weight:900;color:#ffd86b;text-shadow:0 4px 0 #6a4200;animation:ms-fly .5s cubic-bezier(.2,1.3,.4,1) both}
.ms-goldfly .ms-ico{width:52px;height:52px}
.ms-flash{position:absolute;inset:0;background:#fff;pointer-events:none;animation:ms-flash .6s forwards;z-index:5}
.ms-summary{position:relative;z-index:2;width:100%;max-width:440px;padding:16px;display:flex;flex-direction:column;gap:12px;cursor:default;max-height:100%;overflow-y:auto}
.ms-summary .ms-grid{grid-template-columns:repeat(4,1fr)}
.ms-sumtile{position:relative;animation:ms-fly .4s both}
.ms-sumtile svg{width:100%;height:auto;display:block}
.ms-sumtile .ms-x{position:absolute;left:50%;transform:translateX(-50%);bottom:-24px;background:#141414;color:#fff;font-weight:900;font-size:13px;padding:2px 7px;border-radius:10px;border:2px solid #fff;z-index:2}
/* result */
.ms-result{justify-content:center;padding:20px 16px calc(24px + env(safe-area-inset-bottom))}
.ms-banner{text-align:center;font-size:58px;line-height:1;font-weight:900;letter-spacing:.04em;-webkit-text-stroke:3px #1a0c00;text-shadow:0 6px 0 #0009;animation:ms-slam .6s cubic-bezier(.2,1.5,.4,1) both}
.ms-banner.win{color:#ffd34d}.ms-banner.lose{color:#ff6a5a}
.ms-starrow{display:flex;justify-content:center;gap:6px;margin:4px 0}
.ms-starrow .ms-ico{width:72px;height:72px;color:#3a3f4a;filter:drop-shadow(0 4px 0 #0008)}
.ms-starrow .on .ms-ico{color:#ffd34d}
.ms-starrow span{display:inline-block}.ms-starrow span:nth-child(2){transform:translateY(-14px)}
.ms-starrow .on{animation:ms-starin .5s cubic-bezier(.2,1.6,.4,1) both}
.ms-rewards{display:flex;flex-direction:column;gap:8px}
.ms-rw-row{display:flex;align-items:center;gap:10px;background:#0b0d1199;border-radius:14px;padding:8px 12px;border:2px solid #000;font-weight:900;font-size:18px;animation:ms-fly .4s both}
.ms-rw-row .ms-ico{width:32px;height:32px}.ms-rw-row svg.ms-chestsvg{width:48px;height:auto}
.ms-rw-row span{flex:1;font-size:15px;color:#cfd6ee}
.ms-rw-row b.pos{color:#7ff08c}.ms-rw-row b.neg{color:#ff8a7a}
.ms-vsline{text-align:center;font-weight:800;color:#cfd6ee;font-size:15px}
/* animations */
@keyframes ms-fade{from{opacity:0}}
@keyframes ms-up{from{transform:translateY(40px);opacity:0}}
@keyframes ms-bump{30%{transform:scale(1.25)}}
@keyframes ms-pop{0%{transform:scale(.4);opacity:0}60%{transform:scale(1.3)}100%{transform:scale(1);opacity:1}}
@keyframes ms-lvtext{0%{transform:scale(.2);opacity:0}25%{transform:scale(1.25);opacity:1}40%{transform:scale(1)}85%{opacity:1}100%{opacity:0;transform:translateY(-30px)}}
@keyframes ms-conf{0%{transform:translate(0,0) rotate(0);opacity:1}100%{transform:translate(var(--dx),var(--dy)) rotate(var(--rot));opacity:0}}
@keyframes ms-cardup{0%{transform:scale(1)}20%{transform:scale(.85) rotate(-4deg)}45%{transform:scale(1.18) rotate(3deg);filter:brightness(1.8)}100%{transform:scale(1)}}
@keyframes ms-wig{from{transform:rotate(-2deg)}to{transform:rotate(2deg)}}
@keyframes ms-spin{to{transform:rotate(360deg)}}
@keyframes ms-bob{50%{transform:translateY(-10px) scale(1.03)}}
@keyframes ms-shake{20%{transform:rotate(-8deg) scale(1.05)}40%{transform:rotate(8deg) scale(1.1)}60%{transform:rotate(-6deg) scale(1.12)}80%{transform:rotate(4deg) scale(1.15)}}
@keyframes ms-blink{50%{opacity:.35}}
@keyframes ms-fly{0%{transform:translateY(160px) scale(.3) rotate(-20deg);opacity:0}100%{transform:none;opacity:1}}
@keyframes ms-stamp{0%{transform:scale(3) rotate(-12deg);opacity:0}100%{transform:scale(1) rotate(-12deg);opacity:1}}
@keyframes ms-flash{from{opacity:.85}to{opacity:0}}
@keyframes ms-slam{0%{transform:scale(3);opacity:0}100%{transform:scale(1);opacity:1}}
@keyframes ms-starin{0%{transform:scale(0) rotate(-180deg)}100%{transform:scale(1)}}
@keyframes ms-pulse{50%{transform:scale(1.035)}}
@keyframes ms-glow{50%{box-shadow:0 5px 0 #0009,0 0 0 10px #5fd86f22}}
@media (prefers-reduced-motion:no-preference){
  .ms-play{animation:ms-pulse 1.6s ease-in-out infinite}
  .ms-node.cur{animation:ms-glow 1.4s infinite}
  .ms-slot.full svg{animation:ms-bob 2s ease-in-out infinite}
  .ms-uparrow{animation:ms-bob 1s ease-in-out infinite}
}
@media (prefers-reduced-motion:reduce){
  .ms *,.ms *::before,.ms *::after,.ms-chestscr *,.ms-sheetwrap *{animation:none!important;transition:none!important}
  .ms-sheetwrap,.ms-chestscr{animation:none!important}
  .ms-lvup span,.ms-lvup b{opacity:1}
}
`;
  function injectCSS() {
    if (typeof document === 'undefined' || document.getElementById('screens-css')) return;
    const st = document.createElement('style'); st.id = 'screens-css'; st.textContent = CSS; document.head.appendChild(st);
  }

  // ---------------------------------------------------------------- shared chrome
  function topBar() {
    const s = S(), tot = allCards().length, own = Object.keys(s.coll).filter(id => card(id)).length;
    return `<div class="ms-top">
      <div class="ms-pill troph" data-k="troph">${ICON.trophy}<span>${fmt(s.trophies)}</span></div>
      <div class="ms-pill small">${ICON.cards}<span>${own}/${tot}</span></div>
      <div class="ms-sp"></div>
      <div class="ms-pill gold" data-k="gold">${ICON.coin}<span>${fmt(s.gold)}</span></div></div>`;
  }
  function refreshTop(el) {
    const s = S();
    const g = el.querySelector('[data-k=gold] span'); if (g && g.textContent !== fmt(s.gold)) { g.textContent = fmt(s.gold); bump(g.parentNode); }
    const t = el.querySelector('[data-k=troph] span'); if (t) t.textContent = fmt(s.trophies);
  }
  function bump(el) { if (!el || reduced()) return; el.classList.remove('ms-bump'); void el.offsetWidth; el.classList.add('ms-bump'); }
  function cardsBadge() {
    const s = S(); let n = 0;
    Object.keys(s.coll).forEach(id => { if (!card(id)) return; if (!(s.seen && s.seen[id])) n++; else if (M().canUpgrade(id).ok) n++; });
    return n;
  }
  function tabBar(active) {
    const tabs = [['home', 'Home', ICON.home], ['collection', 'Cards', ICON.cards], ['deck', 'Deck', ICON.deck], ['road', 'Road', ICON.road]];
    const b = cardsBadge();
    return `<nav class="ms-tabs">${tabs.map(([k, l, ic]) => `<button class="ms-tab${k === active ? ' on' : ''}" data-tab="${k}">${ic}<span>${l}</span>${k === 'collection' && b ? `<i class="ms-badge">${b > 99 ? '99+' : b}</i>` : ''}</button>`).join('')}</nav>`;
  }
  function wireTabs(el, nav, active) {
    el.querySelectorAll('[data-tab]').forEach(b => b.addEventListener('click', () => { if (b.dataset.tab !== active) nav.go(b.dataset.tab); }));
  }
  function mount(mainEl, cls, html) {
    injectCSS();
    mainEl.innerHTML = `<div class="ms ${cls || ''}">${html}</div>`;
    if (mainEl.scrollTo) mainEl.scrollTop = 0;
    return mainEl.firstChild;
  }
  function progBar(id, cls) {
    const s = S(), cc = s.coll[id]; if (!cc) return '';
    if (cc.level >= MAXL()) return `<div class="ms-prog full ${cls || ''}"><b style="width:100%"></b><span>MAX</span></div>`;
    const n = need(cc.level), f = n ? Math.min(1, cc.count / n) : 0;
    return `<div class="ms-prog ${f >= 1 ? 'full' : 'blue'} ${cls || ''}"><b style="width:${(f * 100).toFixed(1)}%"></b><span>${cc.count}/${n}</span></div>`;
  }
  function markSeen(id) { const s = S(); s.seen = s.seen || {}; if (!s.seen[id]) { s.seen[id] = 1; M().save(); } }

  // ---------------------------------------------------------------- HOME
  function stageFoe(st) {
    // boss stages name a legendary in their title; otherwise use the stage deck's lead character
    if (!st) return null;
    const nm = String(st.name || '').replace(/^BOSS:\s*/, '');
    const byName = (C() && C().CHARACTERS || []).find(c => c.name === nm);
    if (byName) return byName.id;
    const first = (st.deck || []).map(d => card(d.id)).find(c => c && !isSpell(c));
    return first ? first.id : null;
  }
  function showHome(mainEl, nav) {
    const s = S(), all = stages(), i = Math.min(s.stage, Math.max(0, all.length - 1)), st = all[i];
    const ar = arenaInfo(st && st.arena), foe = stageFoe(st), boss = st && (st.boss || (st.n % 10 === 0));
    const deck = M().deckCards();
    const slots = [];
    for (let k = 0; k < 4; k++) {
      const ch = s.chests[k];
      slots.push(ch ? `<button class="ms-slot full" data-chest="${k}">${chestSVG(ch.type, 66)}<b>${esc(chestName(ch.type))}</b><span class="ms-open">OPEN</span></button>`
        : `<div class="ms-slot empty">Empty<br>slot</div>`);
    }
    const el = mount(mainEl, 'ms-home', `${topBar()}
      <section class="ms-hero${boss ? ' boss' : ''}" style="background:radial-gradient(circle at 50% 62%,${ar.c1},${ar.c2} 75%)">
        <div class="ms-stage">${boss ? '<span class="ms-bosstag">BOSS</span>' : ''}Stage ${st ? st.n : 1} / ${all.length || 60}</div>
        <div class="ms-foe">${foe ? portrait(foe, 150) : ''}</div>
        ${st && st.taunt ? `<div class="ms-taunt">${esc(st.taunt)}</div>` : ''}
        <h2 class="ms-foename ms-t">${esc(st ? st.foeName || st.name : 'Training Dummies')}</h2>
        <div class="ms-arena">${esc(ar.name)}</div>
      </section>
      <button class="ms-btn yellow ms-play" data-play>PLAY<small>${st ? `Win: ${esc(chestName(st.reward && st.reward.chest))} + ${st.reward ? st.reward.gold : 0} gold` : ''}</small></button>
      <section class="ms-panel">
        <div class="ms-h">Chests <small>${s.chests.length ? 'Tap to open!' : 'Win battles to earn chests'}</small></div>
        <div class="ms-chests" style="margin-top:8px">${slots.join('')}</div>
      </section>
      <section class="ms-panel" data-deck style="cursor:pointer">
        <div class="ms-h">Battle deck <small>${avgCost(deck.map(d => d.id))} avg cost &rsaquo;</small></div>
        <div class="ms-deckrow" style="margin-top:8px">${deck.map(d => { const c = card(d.id) || {}; return `<div class="ms-mini r-${c.rarity}"><i>${c.cost}</i>${portrait(d.id, 40)}</div>`; }).join('')}</div>
      </section>
      ${tabBar('home')}`);
    wireTabs(el, nav, 'home');
    el.querySelector('[data-play]').addEventListener('click', () => nav.play(i));
    el.querySelector('[data-deck]').addEventListener('click', () => nav.go('deck'));
    el.querySelectorAll('[data-chest]').forEach(b => b.addEventListener('click', () => nav.go('chest', { index: +b.dataset.chest })));
  }
  function avgCost(ids) {
    const cs = ids.map(card).filter(Boolean); if (!cs.length) return '0.0';
    return (cs.reduce((a, c) => a + (+c.cost || 0), 0) / cs.length).toFixed(1);
  }

  // ---------------------------------------------------------------- COLLECTION
  const view = { sort: 'rarity', owned: false };
  function sortCards(list) {
    const s = S();
    const key = view.sort;
    return list.slice().sort((a, b) => {
      if (key === 'cost') return a.cost - b.cost || RORD[a.rarity] - RORD[b.rarity] || a.name.localeCompare(b.name);
      if (key === 'level') return (s.coll[b.id] ? s.coll[b.id].level : 0) - (s.coll[a.id] ? s.coll[a.id].level : 0) || RORD[b.rarity] - RORD[a.rarity] || a.cost - b.cost;
      return RORD[a.rarity] - RORD[b.rarity] || a.cost - b.cost || a.name.localeCompare(b.name);
    });
  }
  function tileHTML(c, opts) {
    const s = S(), cc = s.coll[c.id];
    if (!cc) {
      return `<button class="ms-tile ms-locked r-${c.rarity}" data-id="${c.id}"><div class="ms-lockface">${portrait(c.id, 72)}<div class="ms-q">?</div><span class="ms-cost">${c.cost}</span></div><div class="ms-lockname">${RNAME[c.rarity]}</div></button>`;
    }
    const up = M().canUpgrade(c.id), isNew = !(s.seen && s.seen[c.id]);
    return `<button class="ms-tile r-${c.rarity}${cc.level >= MAXL() ? ' max' : ''}${opts && opts.sel === c.id ? ' sel' : ''}" data-id="${c.id}">
      ${up.ok ? '<i class="ms-uparrow">&uarr;</i>' : ''}${isNew ? '<i class="ms-new">NEW</i>' : ''}
      <div class="ms-face">${face(c.id, cc.level, { w: 90, h: 120, small: true })}</div>${progBar(c.id)}</button>`;
  }
  function showCollection(mainEl, nav) {
    const s = S(), all = allCards(), own = all.filter(c => s.coll[c.id]).length;
    const render = () => {
      let list = all; if (view.owned) list = list.filter(c => s.coll[c.id]);
      list = sortCards(list);
      let html = '', lastR = null;
      list.forEach(c => {
        if (view.sort === 'rarity' && c.rarity !== lastR) {
          lastR = c.rarity; const tot = all.filter(x => x.rarity === c.rarity), ow = tot.filter(x => s.coll[x.id]).length;
          html += `<div class="ms-sec r-${c.rarity}">${RNAME[c.rarity]} <small style="color:#cfd6ee">${ow}/${tot.length}</small></div>`;
        }
        html += tileHTML(c);
      });
      return html || '<p class="ms-muted" style="grid-column:1/-1;text-align:center">No cards yet. Open chests!</p>';
    };
    const el = mount(mainEl, 'ms-coll', `${topBar()}
      <section class="ms-collhead">
        <div class="ms-h">Collection <small>${own} of ${all.length} found</small></div>
        <div class="ms-prog"><b style="width:${all.length ? (own / all.length * 100).toFixed(1) : 0}%"></b><span>${all.length ? Math.round(own / all.length * 100) : 0}% complete</span></div>
        <div class="ms-chips">
          <button class="ms-chip" data-sort="rarity">Rarity</button><button class="ms-chip" data-sort="cost">Cost</button><button class="ms-chip" data-sort="level">Level</button>
          <span style="flex:1"></span><button class="ms-chip" data-owned>Owned only</button>
        </div>
      </section>
      <div class="ms-grid" data-grid></div>
      ${tabBar('collection')}`);
    wireTabs(el, nav, 'collection');
    const grid = el.querySelector('[data-grid]');
    const paint = () => {
      grid.innerHTML = render();
      el.querySelectorAll('[data-sort]').forEach(b => b.classList.toggle('on', b.dataset.sort === view.sort));
      el.querySelector('[data-owned]').classList.toggle('on', view.owned);
    };
    el.querySelectorAll('[data-sort]').forEach(b => b.addEventListener('click', () => { view.sort = b.dataset.sort; paint(); }));
    el.querySelector('[data-owned]').addEventListener('click', () => { view.owned = !view.owned; paint(); });
    grid.addEventListener('click', e => {
      const t = e.target.closest('[data-id]'); if (!t) return;
      openDetail(el, t.dataset.id, nav, () => { paint(); refreshTop(el); const tb = el.querySelector('.ms-tabs'); if (tb) tb.outerHTML = tabBar('collection'); wireTabs(el, nav, 'collection'); });
    });
    paint();
  }

  // ---------------------------------------------------------------- CARD DETAIL SHEET
  function openDetail(host, id, nav, onChange, extra) {
    const c = card(id); if (!c) return;
    const s = S();
    const wrap = document.createElement('div');
    wrap.className = 'ms-sheetwrap';
    host.appendChild(wrap);
    const close = () => { wrap.remove(); if (onChange) onChange(); };
    wrap.addEventListener('click', e => { if (e.target === wrap) close(); });
    const draw = (justLevelled) => {
      const cc = s.coll[id];
      if (!cc) {
        wrap.innerHTML = `<div class="ms-sheet r-${c.rarity}" style="--rc:var(--r-${c.rarity})"><button class="ms-close" data-x>&times;</button>
          <div class="ms-dtop"><div class="ms-bigcard"><div class="ms-lockface">${portrait(id, 120)}<div class="ms-q" style="font-size:60px">?</div></div></div>
          <div class="ms-dinfo"><h2 class="ms-dname ms-t">???</h2><div class="ms-tags"><span class="ms-tag rar">${RNAME[c.rarity]}</span><span class="ms-tag">${esc(c.franchise || (isSpell(c) ? 'Spell' : ''))}</span><span class="ms-tag">Cost ${c.cost}</span></div>
          <p class="ms-quip">Nobody has seen this one yet. Rumour says it hides in ${c.rarity === 'legendary' ? 'Golden Fridges and Suspicious Crates' : c.rarity === 'epic' ? 'Treasure Coolers and better' : 'chests'}.</p></div></div>
          <button class="ms-btn grey wide" data-x style="margin-top:16px">Keep hunting</button></div>`;
        wrap.querySelectorAll('[data-x]').forEach(b => b.addEventListener('click', close));
        return;
      }
      const lv = cc.level, max = lv >= MAXL(), up = M().canUpgrade(id), rows = statRows(c, lv), next = max ? null : statRows(c, lv + 1);
      const ab = isSpell(c) ? { name: 'Spell', when: `Cost ${c.cost}`, text: spellText(c, lv) } : abilityText(c.ability, c);
      const inDeck = s.deck.includes(id);
      let btnLabel, hint = '';
      if (max) { btnLabel = 'MAX LEVEL'; hint = 'This card is as good as it gets. Show-off.'; }
      else if (!up.enoughCopies) { btnLabel = `Upgrade`; hint = `Need ${up.copies - cc.count} more cop${up.copies - cc.count === 1 ? 'y' : 'ies'}. Open chests!`; }
      else if (!up.ok) { btnLabel = 'Upgrade'; hint = `Need ${up.gold - s.gold} more gold. Win battles!`; }
      else btnLabel = 'Upgrade!';
      wrap.innerHTML = `<div class="ms-sheet" style="--rc:var(--r-${c.rarity})"><button class="ms-close" data-x>&times;</button>
        <div class="ms-dtop">
          <div class="ms-bigcard${justLevelled ? ' lvl' : ''}">${face(id, lv, { w: 160, h: 213 })}</div>
          <div class="ms-dinfo">
            <h2 class="ms-dname ms-t">${esc(c.name)}</h2>
            <div class="ms-tags"><span class="ms-tag rar">${RNAME[c.rarity]}</span>${c.franchise ? `<span class="ms-tag">${esc(c.franchise)}</span>` : ''}<span class="ms-tag">${isSpell(c) ? 'Spell' : esc(c.role || '')}</span></div>
            ${c.quip ? `<p class="ms-quip">&ldquo;${esc(c.quip)}&rdquo;</p>` : ''}
          </div>
        </div>
        <div class="ms-lvl"><span class="ms-lvnum">Lv ${lv}</span>${progBar(id)}</div>
        ${ab ? `<div class="ms-ab"><b>${esc(ab.name)}</b><em>${esc(ab.when)}</em><br>${esc(ab.text)}</div>` : '<div class="ms-ab"><b>No special ability</b><br>Just raw, honest violence.</div>'}
        <div class="ms-stats">${rows.map((r, k) => {
          const nx = next && r[2] && typeof r[1] === 'number' ? next[k][1] - r[1] : 0;
          return `<div class="ms-stat${justLevelled && r[2] ? ' pop' : ''}"><span>${r[0]}</span><b>${esc(r[1])}${nx > 0 ? `<i>+${nx}</i>` : ''}</b></div>`;
        }).join('')}</div>
        <div class="ms-dact">
          ${extra && extra.deck === false ? '' : `<button class="ms-btn ${inDeck ? 'grey' : ''}" data-deck ${inDeck ? 'disabled' : ''}>${inDeck ? 'In deck' : 'Use'}</button>`}
          <button class="ms-btn green" data-up ${up.ok ? '' : 'disabled'} style="flex:1.6">${btnLabel}${max ? '' : `<span class="ms-cost">${ICON.coin}${fmt(up.gold)}</span>`}</button>
        </div>
        ${hint ? `<div class="ms-hint">${esc(hint)}</div>` : ''}
      </div>`;
      wrap.querySelectorAll('[data-x]').forEach(b => b.addEventListener('click', close));
      const db = wrap.querySelector('[data-deck]');
      if (db) db.addEventListener('click', () => { wrap.remove(); if (extra && extra.onUse) extra.onUse(id); else nav.go('deck', { pick: id }); });
      wrap.querySelector('[data-up]').addEventListener('click', () => {
        if (!M().upgrade(id)) return;
        draw(true);
        celebrate(wrap.querySelector('.ms-sheet'), lv + 1, c.rarity);
        if (onChange) onChange(true);
      });
    };
    markSeen(id);
    draw(false);
  }
  function celebrate(sheet, lv, rarity) {
    if (!sheet) return;
    const o = document.createElement('div'); o.className = 'ms-lvup';
    const cols = ['#ffd34d', '#5fd86f', '#3d8bff', '#ff5a7a', '#b366ff', '#ff9f2e'];
    let conf = '';
    if (!reduced()) for (let k = 0; k < 36; k++) {
      const a = Math.random() * Math.PI * 2, d = 90 + Math.random() * 170;
      conf += `<i class="ms-confetti" style="background:${cols[k % cols.length]};--dx:${Math.cos(a) * d}px;--dy:${Math.sin(a) * d - 40}px;--rot:${Math.random() * 720 - 360}deg;animation-delay:${Math.random() * .12}s"></i>`;
    }
    o.innerHTML = `${conf}<b>LEVEL UP!</b><span>Level ${lv}</span>`;
    sheet.appendChild(o);
    setTimeout(() => o.remove(), reduced() ? 1200 : 1700);
  }

  // ---------------------------------------------------------------- DECK
  function showDeck(mainEl, nav, arg) {
    const s = S();
    let deck = s.deck.slice();
    let selSlot = -1, selCard = arg && arg.pick && s.coll[arg.pick] && !deck.includes(arg.pick) ? arg.pick : null;
    const el = mount(mainEl, 'ms-deck', `${topBar()}<div data-body style="display:flex;flex-direction:column;gap:12px"></div>${tabBar('deck')}`);
    wireTabs(el, nav, 'deck');
    const body = el.querySelector('[data-body]');
    const commit = () => { M().setDeck(deck); };
    const paint = () => {
      const pool = sortCards(allCards().filter(c => s.coll[c.id] && !deck.includes(c.id)));
      const prompt = selSlot >= 0 ? `Pick a card to swap in for <b>${esc(card(deck[selSlot]).name)}</b>` : selCard ? `Tap a deck slot to swap in <b>${esc(card(selCard).name)}</b>` : '';
      body.innerHTML = `
        <div class="ms-avg"><div class="ms-h">Battle deck</div><div class="ms-elix"><span class="ms-drop"></span>Avg ${avgCost(deck)}</div></div>
        <div class="ms-deckslots${selCard ? ' ms-wiggle' : ''}">${deck.map((id, k) => { const lv = s.coll[id] ? s.coll[id].level : 1; return `<button class="ms-dslot${k === selSlot ? ' sel' : ''}" data-slot="${k}">${face(id, lv, { w: 84, h: 112, small: true, selected: k === selSlot })}</button>`; }).join('')}</div>
        ${prompt ? `<div class="ms-bar"><span>${prompt}</span><button class="ms-btn grey" data-info>Info</button><button class="ms-btn red" data-cancel>&times;</button></div>` : ''}
        <div class="ms-h">Your cards <small>${pool.length} more owned</small></div>
        <div class="ms-grid">${pool.map(c => tileHTML(c, { sel: selCard })).join('') || '<p class="ms-muted" style="grid-column:1/-1;text-align:center">Every card you own is in your deck. Open chests for more!</p>'}</div>`;
    };
    const swap = (slot, id) => {
      deck[slot] = id; selSlot = -1; selCard = null; commit(); paint();
      const b = body.querySelector(`[data-slot="${slot}"]`); if (b && !reduced()) { b.style.animation = 'ms-pop .45s'; }
    };
    body.addEventListener('click', e => {
      if (e.target.closest('[data-cancel]')) { selSlot = -1; selCard = null; return paint(); }
      if (e.target.closest('[data-info]')) {
        const id = selSlot >= 0 ? deck[selSlot] : selCard;
        return openDetail(el, id, nav, () => { refreshTop(el); paint(); }, { deck: false });
      }
      const sl = e.target.closest('[data-slot]');
      if (sl) {
        const k = +sl.dataset.slot;
        if (selCard) return swap(k, selCard);
        selSlot = selSlot === k ? -1 : k; return paint();
      }
      const t = e.target.closest('[data-id]');
      if (t) {
        const id = t.dataset.id;
        if (selSlot >= 0) return swap(selSlot, id);
        selCard = selCard === id ? null : id; paint();
      }
    });
    paint();
  }

  // ---------------------------------------------------------------- ROAD
  function showRoad(mainEl, nav) {
    const s = S(), all = stages(), stars = s.stars || {};
    const cleared = i => i < s.stage || (stars[i] > 0);
    let html = '';
    for (let i = all.length - 1; i >= 0; i--) {
      const st = all[i], boss = st.boss || st.n % 10 === 0, done = cleared(i), cur = i === s.stage && !done, lock = i > s.stage;
      const side = i % 2 ? 'l' : 'r', ar = arenaInfo(st.arena);
      const nst = stars[i] || 0;
      const node = `<button class="ms-node${boss ? ' boss' : ''}${done ? ' done' : cur ? ' cur' : lock ? ' lock' : ''}" data-st="${i}" ${lock ? 'aria-disabled="true"' : ''}>
        <span>${lock ? ICON.lock : boss ? ICON.skull : st.n}</span>
        ${done && nst ? `<span class="ms-stars">${[1, 2, 3].map(k => `<span class="${k <= nst ? '' : 'off'}">${ICON.star}</span>`).join('')}</span>` : ''}</button>`;
      const lab = `<div class="ms-lab ${side}">${cur ? '<span class="ms-next">NEXT</span>' : ''}<b>${esc(st.name)}</b>
        <span class="ms-rw"><span class="ms-lf">${lock && !boss ? '' : portrait(stageFoe(st), 34)}</span>${chestSVG(st.reward && st.reward.chest, 22)}+${st.reward ? st.reward.gold : 0}</span></div>`;
      html += `<div class="ms-rrow${lock ? ' locked' : ''}${boss ? ' isboss' : ''}" data-row="${i}">${node}${lab}</div>`;
      if (i % 10 === 0) {
        html += `<div class="ms-chap" style="background:linear-gradient(${ar.c1},${ar.c2})">Chapter ${i / 10 + 1}<small>${esc(ar.name)}</small></div>`;
      }
    }
    const el = mount(mainEl, 'ms-roadscr', `${topBar()}<div class="ms-h">Trophy Road <small>Stage ${Math.min(s.stage + 1, all.length)} of ${all.length}</small></div>
      <div class="ms-road"><i class="ms-done-line"></i>${html}</div>${tabBar('road')}`);
    wireTabs(el, nav, 'road');
    el.querySelector('.ms-road').addEventListener('click', e => {
      const b = e.target.closest('[data-st]'); if (!b) return;
      const i = +b.dataset.st; if (i > s.stage) { bump(b); return; }
      stageSheet(el, i, nav);
    });
    // scroll the next stage into view
    const curRow = el.querySelector(`[data-row="${Math.min(s.stage, all.length - 1)}"]`);
    if (curRow) {
      const sc = el; const go = () => {
        const r = curRow.getBoundingClientRect(), m = sc.getBoundingClientRect();
        sc.scrollTop += r.top - m.top - m.height / 2 + r.height / 2;
        const road = el.querySelector('.ms-road'), line = el.querySelector('.ms-done-line'), rr = road.getBoundingClientRect(), r2 = curRow.getBoundingClientRect();
        if (line) line.style.height = Math.max(0, rr.bottom - (r2.top + r2.height / 2)) + 'px';
      };
      if (root.requestAnimationFrame) root.requestAnimationFrame(go); else go();
    }
  }
  function stageSheet(host, i, nav) {
    const st = stages()[i], s = S(), ar = arenaInfo(st.arena), boss = st.boss || st.n % 10 === 0, foe = stageFoe(st);
    const wrap = document.createElement('div'); wrap.className = 'ms-sheetwrap';
    wrap.innerHTML = `<div class="ms-sheet" style="--rc:${boss ? '#ff4a3a' : ar.c1}"><button class="ms-close" data-x>&times;</button>
      <div class="ms-dtop"><div class="ms-bigcard" style="width:116px;border-radius:18px;background:radial-gradient(circle at 50% 60%,${ar.c1},${ar.c2});border:3px solid #000;padding:6px">${foe ? portrait(foe, 100) : ''}</div>
      <div class="ms-dinfo"><div class="ms-tags">${boss ? '<span class="ms-tag" style="background:#ff3b3b;color:#fff">BOSS</span>' : ''}<span class="ms-tag">Stage ${st.n}</span><span class="ms-tag">${esc(ar.name)}</span></div>
      <h2 class="ms-dname ms-t" style="margin-top:6px">${esc(st.name)}</h2>${st.taunt ? `<p class="ms-quip">&ldquo;${esc(st.taunt)}&rdquo;</p>` : ''}</div></div>
      <div class="ms-h" style="margin-top:12px;font-size:14px">Their deck <small>Lv ${(st.deck[0] || {}).level || 1}</small></div>
      <div class="ms-deckrow" style="margin-top:6px">${st.deck.map(d => { const c = card(d.id) || {}; return `<div class="ms-mini r-${c.rarity}"><i>${c.cost}</i>${portrait(d.id, 40)}</div>`; }).join('')}</div>
      <div class="ms-rewards" style="margin-top:12px"><div class="ms-rw-row">${chestSVG(i >= s.stage ? st.reward.chest : 'wood', 48)}<span>${i >= s.stage ? 'First win' : 'Replay'} reward</span><b>${esc(chestName(i >= s.stage ? st.reward.chest : 'wood'))}</b></div>
      <div class="ms-rw-row">${ICON.coin}<span>Gold</span><b>+${i >= s.stage ? st.reward.gold : Math.round(st.reward.gold / 3)}</b></div></div>
      <button class="ms-btn yellow wide" data-go style="margin-top:14px;font-size:26px;min-height:64px">FIGHT!</button></div>`;
    host.appendChild(wrap);
    const close = () => wrap.remove();
    wrap.addEventListener('click', e => { if (e.target === wrap) close(); });
    wrap.querySelector('[data-x]').addEventListener('click', close);
    wrap.querySelector('[data-go]').addEventListener('click', () => { close(); nav.play(i); });
  }

  // ---------------------------------------------------------------- CHEST
  // arg: { index } (slot in state.chests: opened via takeChest), or { type } (free chest via openChest),
  //      or an already-opened result { gold, cards:[...] }.
  function showChest(mainEl, nav, arg) {
    arg = arg || {};
    const s = S();
    let type = arg.type || 'wood', res = null;
    if (arg.cards) { res = arg; type = arg.type || type; }
    else if (arg.index != null && s.chests[arg.index]) { type = s.chests[arg.index].type; res = M().takeChest(arg.index); }
    else if (arg.type) res = M().openChest(arg.type);
    else if (s.chests.length) { type = s.chests[0].type; res = M().takeChest(0); }
    if (!res) return nav.go('home');
    const cards = res.cards.slice().sort((a, b) => RORD[(card(a.id) || {}).rarity] - RORD[(card(b.id) || {}).rarity]);
    const el = mount(mainEl, 'ms-chestwrap', '');
    const scr = document.createElement('div'); scr.className = 'ms-chestscr'; el.appendChild(scr);
    let step = -2, busy = false; // -2 closed, -1 gold, 0..n-1 cards, n summary
    const glowOf = r => ({ common: '#cfd8ea', rare: '#ff9f2e', epic: '#c27bff', legendary: '#ffe066' }[r] || '#fff');
    const left = () => `<div class="ms-left">${chestSVG(type, 74, true)}<b>${Math.max(0, cards.length - Math.max(0, step + 1))}</b></div>`;
    const draw = () => {
      if (step === -2) {
        scr.style.setProperty('--glow', (CHEST_COL[type] || CHEST_COL.wood)[2]); scr.classList.add('reveal');
        scr.innerHTML = `<div class="ms-rays" style="opacity:.14"></div><h2 class="ms-ctitle ms-t">${esc(res.name || chestName(type))}</h2><div class="ms-chestbig idle">${chestSVG(type, 220)}</div><div class="ms-tapmsg">Tap to open</div>`;
      } else if (step === -1) {
        scr.style.setProperty('--glow', '#ffd34d'); scr.classList.add('reveal');
        scr.innerHTML = `<div class="ms-rays"></div><div class="ms-reveal"><div class="ms-goldfly">${ICON.coin}+${res.gold}</div><div class="ms-rrar" style="--glow:#ffd34d">Gold</div></div>${left()}<div class="ms-tapmsg" style="position:absolute;bottom:120px">Tap</div>`;
      } else if (step < cards.length) {
        const x = cards[step], c = card(x.id) || { name: x.id, rarity: 'common' }, g = glowOf(c.rarity), lv = s.coll[x.id] ? s.coll[x.id].level : 1;
        scr.style.setProperty('--glow', g);
        scr.innerHTML = `<div class="ms-rays"></div>${c.rarity === 'legendary' || c.rarity === 'epic' ? '<div class="ms-flash"></div>' : ''}
          <div class="ms-reveal" style="--glow:${g}">
            <div class="ms-rc fly">${x.isNew ? '<i class="ms-newbig">NEW!</i>' : ''}${face(x.id, lv, { w: 190, h: 253 })}<span class="ms-cnt">x${x.count}</span></div>
            <h2 class="ms-rname ms-t">${esc(c.name)}</h2><div class="ms-rrar">${RNAME[c.rarity]}${x.isNew ? ' &middot; New card!' : ''}</div>${progBar(x.id)}
          </div>${left()}<div class="ms-tapmsg" style="position:absolute;top:calc(18px + env(safe-area-inset-top));font-size:14px">Tap for next</div>`;
      } else {
        scr.classList.remove('reveal');
        const more = S().chests.length;
        scr.innerHTML = `<div class="ms-summary">
          <h2 class="ms-ctitle ms-t">${esc(res.name || chestName(type))} loot</h2>
          <div class="ms-rw-row" style="justify-content:center">${ICON.coin}<b style="color:#ffd86b;font-size:24px">+${res.gold} gold</b></div>
          <div class="ms-grid">${cards.map((x, k) => { const lv = s.coll[x.id] ? s.coll[x.id].level : 1; return `<div class="ms-sumtile" style="animation-delay:${k * 0.05}s">${x.isNew ? '<i class="ms-new">NEW</i>' : ''}${face(x.id, lv, { w: 90, h: 120, small: true })}<span class="ms-x">x${x.count}</span></div>`; }).join('')}</div>
          <button class="ms-btn yellow wide" data-cont style="font-size:22px;min-height:60px">Continue</button>
          ${more ? `<button class="ms-btn green wide" data-next>Open next chest (${more})</button>` : ''}
          <button class="ms-btn grey wide" data-cards>See my cards</button></div>`;
        scr.querySelector('[data-cont]').addEventListener('click', e => { e.stopPropagation(); nav.go('home'); });
        const nx = scr.querySelector('[data-next]'); if (nx) nx.addEventListener('click', e => { e.stopPropagation(); nav.go('chest', { index: 0 }); });
        scr.querySelector('[data-cards]').addEventListener('click', e => { e.stopPropagation(); nav.go('collection'); });
      }
    };
    scr.addEventListener('click', () => {
      if (busy || step >= cards.length) return;
      if (step === -2) {
        busy = true;
        const cb = scr.querySelector('.ms-chestbig'); if (cb) { cb.classList.remove('idle'); cb.classList.add('shake'); }
        later(() => { busy = false; step = -1; draw(); }, 450);
        return;
      }
      step++; draw();
      busy = true; later(() => { busy = false; }, 280);
    });
    draw();
  }

  // ---------------------------------------------------------------- RESULT
  // arg: { stage, result /*battle result*/, rec /*HK.meta.recordResult output*/ }.
  // If rec is missing the screen records the result itself (exactly once per arg object).
  function showResult(mainEl, nav, arg) {
    arg = arg || {};
    const s = S();
    const result = arg.result || (arg.won != null && arg.how ? arg : {}) || {};
    let rec = arg.rec || arg.record || (arg.trophies != null && arg.how == null ? arg : null);
    const stage = arg.stage != null ? arg.stage : rec && rec.stage != null ? rec.stage : Math.max(0, s.stage - 1);
    if (!rec && arg.result && !arg._recorded) { rec = M().recordResult(stage, arg.result); arg._recorded = rec; }
    if (!rec) rec = arg._recorded || { won: !!result.won, trophies: 0, gold: 0, chest: null };
    const won = !!(rec.won != null ? rec.won : result.won);
    const st = stages()[stage];
    // stars: 1 for the win, +1 for flattening the base, +1 for keeping your own base above half
    const frac = v => (v == null ? 0 : result.myMax ? v / result.myMax : v <= 1 ? v : v / (arg.myMax || 3000));
    let nst = 0;
    if (won) { nst = 1 + (result.how === 'base' ? 1 : 0) + (frac(result.myHp) >= 0.5 ? 1 : 0); s.stars = s.stars || {}; if ((s.stars[stage] || 0) < nst) { s.stars[stage] = nst; M().save(); } }
    const rows = [];
    rows.push(`<div class="ms-rw-row">${ICON.trophy}<span>Trophies</span><b class="${rec.trophies >= 0 ? 'pos' : 'neg'}">${rec.trophies >= 0 ? '+' : ''}${rec.trophies}</b></div>`);
    rows.push(`<div class="ms-rw-row">${ICON.coin}<span>Gold</span><b class="pos">+${rec.gold}</b></div>`);
    if (rec.chest) rows.push(`<div class="ms-rw-row">${chestSVG(rec.chest, 48)}<span>Chest earned</span><b>${esc(chestName(rec.chest))}</b></div>`);
    else if (won) rows.push(`<div class="ms-rw-row"><span>Chest slots are full. Open some chests!</span></div>`);
    if (rec.unlocked) rows.push(`<div class="ms-rw-row">${ICON.road}<span>New stage unlocked</span><b class="pos">Stage ${stage + 2}</b></div>`);
    const el = mount(mainEl, 'ms-result', `
      <div class="ms-banner ${won ? 'win' : 'lose'}">${won ? 'VICTORY!' : 'DEFEAT'}</div>
      <div class="ms-vsline">${st ? `vs ${esc(st.name)}` : ''}${result.how && won ? ` &middot; ${{ base: 'Base destroyed', time: 'On time', sudden: 'Sudden death' }[result.how] || ''}` : ''}</div>
      <div class="ms-starrow">${[1, 2, 3].map((k, j) => `<span class="${k <= nst ? 'on' : ''}" style="animation-delay:${0.35 + j * 0.25}s">${ICON.star}</span>`).join('')}</div>
      ${!won ? `<p class="ms-quip" style="text-align:center;margin:0">${esc(['Tactical retreat. Very tactical.', 'They got lucky. Probably.', 'Upgrade some cards and show them who is boss.', 'Even legends lose. Usually not this hard.'][s.stats.losses % 4])}</p>` : ''}
      <div class="ms-rewards">${rows.map((r, k) => r.replace('class="ms-rw-row"', `class="ms-rw-row" style="animation-delay:${0.9 + k * 0.15}s"`)).join('')}</div>
      ${result.kills != null ? `<div class="ms-vsline ms-muted">Knockouts ${result.kills || 0} &middot; Lost ${result.lost || 0}</div>` : ''}
      <button class="ms-btn yellow wide" data-cont style="font-size:24px;min-height:64px;margin-top:6px">Continue</button>
      ${won && rec.chest ? '<button class="ms-btn green wide" data-open>Open chest now</button>' : ''}
      ${!won ? '<button class="ms-btn grey wide" data-retry>Try again</button>' : ''}`);
    el.querySelector('[data-cont]').addEventListener('click', () => nav.go('home'));
    const op = el.querySelector('[data-open]'); if (op) op.addEventListener('click', () => nav.go('chest', { index: S().chests.length - 1 }));
    const rt = el.querySelector('[data-retry]'); if (rt) rt.addEventListener('click', () => nav.play(stage));
  }

  // ---------------------------------------------------------------- entry
  const SCREENS = { home: showHome, collection: showCollection, cards: showCollection, deck: showDeck, road: showRoad, chest: showChest, result: showResult };
  function show(name, mainEl, nav, arg) {
    const s = S();
    if (!s.seen || !s.seen._base) { s.seen = s.seen || {}; Object.keys(s.coll).forEach(id => { s.seen[id] = 1; }); s.seen._base = 1; M().save(); }
    const fn = SCREENS[name] || showHome;
    fn(mainEl, nav || { go() {}, play() {} }, arg);
  }

  const api = { show, abilityText, spellText, statRows, chestSVG, CSS };
  HK.screens = api;
  if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
