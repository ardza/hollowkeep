/* Mashup Mayhem: Survivors. Menu screens: play (home), heroes, summon, arcade, shop, upgrades, stages, bet, settings, result.
   DOM only; state via HK.meta. All menu CSS lives here (one design system: tokens, type scale, spacing, components). */
(function (root) {
  'use strict';
  const HK = (root.HK = root.HK || {});

  // ---------------------------------------------------------------- helpers
  const M = () => HK.meta, C = () => HK.cards, A = () => HK.art, W = () => HK.weapons;
  const S = () => M().state || M().load();
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  const hero = id => (C() && C().byId && C().byId(id)) || (M() && M().byId(id)) || null;
  const heroes = () => (C() && C().CHARACTERS) || [];
  const RORD = { common: 0, rare: 1, epic: 2, legendary: 3, mythic: 4 };
  const RNAME = { common: 'Common', rare: 'Rare', epic: 'Epic', legendary: 'Legendary', mythic: 'Mythic' };
  const RCOL = { common: '#a3aec6', rare: '#ff9f2e', epic: '#b366ff', legendary: '#ffd34d', mythic: '#ff4fa0' };
  const ROLE = { tank: 'Tank', melee: 'Brawler', ranged: 'Shooter', support: 'Support', siege: 'Bomber', assassin: 'Speedster', swarm: 'Crowd' };
  const fmt = n => { n = Math.round(+n || 0); return n >= 10000 ? (n / 1000).toFixed(n >= 100000 ? 0 : 1) + 'k' : n.toLocaleString('en-US'); };
  const fmtT = s => M().fmtTime(s);
  const reduced = () => !!(root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches);
  let timers = [];
  const later = (fn, ms) => { const t = setTimeout(fn, reduced() ? Math.min(ms, 20) : ms); timers.push(t); return t; };
  function clearTimers() { timers.forEach(clearTimeout); timers = []; }

  function portrait(id, size) {
    try { if (A() && A().charSVG) return A().charSVG(id, size); } catch (e) { /* fall through */ }
    const c = hero(id), n = (c && c.name) || '?';
    return `<svg viewBox="0 0 64 64" width="${size}" height="${size}"><circle cx="32" cy="32" r="26" fill="#3a4470" stroke="#111" stroke-width="3"/><text x="32" y="41" text-anchor="middle" font-size="24" font-weight="900" fill="#fff">${esc(n[0])}</text></svg>`;
  }

  // framed portrait: zoom so small and big characters both fill a square frame without clipping
  function framed(id, size, base) {
    const c = hero(id), sz = (c && c.look && +c.look.size) || 1;
    const k = (base || 1.12) / Math.max(0.9, Math.min(1.08, sz));
    return `<span class="ms-fr-in" style="--s:${k.toFixed(3)}">${portrait(id, size)}</span>`;
  }

  // ---------------------------------------------------------------- weapon / stat lookups (engine data is optional)
  function weaponById(id) {
    const w = W(); if (!w || !id) return null;
    // signature weapons (sig_<hero>) and their evolutions live outside the generic lists; get() knows them all
    if (w.get) { try { const g = w.get(id); if (g) return g; } catch (e) { /* fall through */ } }
    return (w.WEAPONS || []).find(x => x.id === id) || (w.EVOLUTIONS || []).find(x => x.id === id) || (w.PASSIVES || []).find(x => x.id === id) || null;
  }
  const ICON_COLS = ['#ff7a4c', '#4fa3ff', '#62d36f', '#c27bff', '#ffcf3d', '#ff5fa2', '#3fd2cc'];
  function weaponIcon(id, size) {
    size = size || 40;
    try { if (HK.worldart && HK.worldart.iconSVG) { const s = HK.worldart.iconSVG(id, size); if (s) return s; } } catch (e) { /* fallback */ }
    const w = weaponById(id) || {}, ic = w.icon;
    if (typeof ic === 'string' && ic.trim().startsWith('<svg')) return ic;
    let h = 0; for (const ch of String(id)) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
    const col = ICON_COLS[h % ICON_COLS.length];
    const glyph = typeof ic === 'string' && ic && [...ic].length <= 2 ? ic : String(w.name || id || '?').replace(/^the\s+/i, '')[0].toUpperCase();
    return `<svg viewBox="0 0 40 40" width="${size}" height="${size}" class="ms-wico"><rect x="3" y="3" width="34" height="34" rx="10" fill="${col}" stroke="#141414" stroke-width="3"/><path d="M8 12q2-5 8-5" stroke="#fff" stroke-width="3" fill="none" stroke-linecap="round" opacity=".55"/><text x="20" y="27.5" text-anchor="middle" font-size="18" font-weight="900" fill="#fff" stroke="#141414" stroke-width="3" paint-order="stroke" font-family="system-ui,sans-serif">${esc(glyph)}</text></svg>`;
  }
  const STAT = {
    might: ['Damage', '%'], haste: ['Cooldown', '-%'], area: ['Area', '%'], speed: ['Move speed', '%'], maxhp: ['Max HP', ''], regen: ['Regen', '/s'],
    magnet: ['Pickup range', '%'], armor: ['Armor', ''], luck: ['Luck', '%'], growth: ['XP gain', '%'], amount: ['Projectiles', ''], revive: ['Revive', ''],
    duration: ['Duration', '%'], crit: ['Crit chance', '%'], greed: ['Gold gain', '%']
  };
  function bonusText(stat, v) {
    try { if (W() && W().bonusText) { const t = W().bonusText({ [stat]: v }); if (t && t !== stat) return t.replace(/^./, ch => ch.toUpperCase()); } } catch (e) { /* own text */ }
    const d = STAT[stat] || [String(stat).replace(/^\w/, c => c.toUpperCase()), ''];
    v = +v || 0;
    if (d[1] === '%' || d[1] === '-%') {
      const p = Math.round((Math.abs(v) < 3 ? v * 100 : v));
      return d[1] === '-%' ? `${d[0]} ${p > 0 ? '-' : '+'}${Math.abs(p)}%` : `${d[0]} ${p >= 0 ? '+' : ''}${p}%`;
    }
    if (d[1] === '/s') return `${d[0]} +${+v.toFixed(2)} HP/s`;
    return `${d[0]} ${v >= 0 ? '+' : ''}${+v.toFixed(2)}`;
  }
  function kit(id) { try { return W() && W().heroKit ? W().heroKit(id) : null; } catch (e) { return null; } }
  let KITR = null;
  function kitRange() {
    if (KITR) return KITR;
    let hp = [Infinity, -Infinity], sp = [Infinity, -Infinity];
    heroes().forEach(c => { const k = kit(c.id); if (!k) return; if (+k.hp) { hp[0] = Math.min(hp[0], k.hp); hp[1] = Math.max(hp[1], k.hp); } if (+k.speed) { sp[0] = Math.min(sp[0], k.speed); sp[1] = Math.max(sp[1], k.speed); } });
    KITR = { hp, sp }; return KITR;
  }
  const frac = (v, r) => (!isFinite(r[0]) || r[1] <= r[0]) ? 0.6 : 0.18 + 0.82 * (v - r[0]) / (r[1] - r[0]);

  // ---------------------------------------------------------------- icons
  const ICON = {
    token: '<svg viewBox="0 0 24 24" class="ms-ico"><circle cx="12" cy="12" r="9.6" fill="#b06cff" stroke="#2a0f4a" stroke-width="1.6"/><circle cx="12" cy="12" r="6.4" fill="#8a45e6" stroke="#e6ccff" stroke-width="1.2"/><path d="M12 8.2l1.2 2.5 2.7.3-2 1.9.5 2.7-2.4-1.3-2.4 1.3.5-2.7-2-1.9 2.7-.3z" fill="#ffe36b"/><path d="M6.4 9.4a6.4 6.4 0 0 1 3-3" stroke="#fff9" stroke-width="1.3" fill="none" stroke-linecap="round"/></svg>',
    slots: '<svg viewBox="0 0 24 24" class="ms-ico"><rect x="3" y="5" width="15" height="15" rx="3" fill="#ff5a6e" stroke="#3a0a14" stroke-width="1.6"/><rect x="5.4" y="8.6" width="10.2" height="6.4" rx="1.4" fill="#fff" stroke="#3a0a14" stroke-width="1.2"/><path d="M8.8 8.6v6.4M12.2 8.6v6.4" stroke="#3a0a14" stroke-width="1"/><circle cx="7.1" cy="11.8" r="1" fill="#ffb800"/><circle cx="10.5" cy="11.8" r="1" fill="#ffb800"/><circle cx="13.9" cy="11.8" r="1" fill="#ffb800"/><path d="M18 13h2.2V6.6" stroke="#3a0a14" stroke-width="1.6" fill="none"/><circle cx="20.2" cy="5.6" r="2" fill="#ffd34d" stroke="#3a0a14" stroke-width="1.4"/></svg>',
    trophy: '<svg viewBox="0 0 24 24" class="ms-ico"><path d="M7 3.5h10v5a5 5 0 0 1-10 0z" fill="#ffcf3d" stroke="#5a3a00" stroke-width="1.6" stroke-linejoin="round"/><path d="M7 5H4.2v1.6A3.4 3.4 0 0 0 7.6 10M17 5h2.8v1.6A3.4 3.4 0 0 1 16.4 10" fill="none" stroke="#5a3a00" stroke-width="1.6"/><path d="M10.4 13.2h3.2l.6 3.8h-4.4z" fill="#e0a000" stroke="#5a3a00" stroke-width="1.4"/><rect x="7" y="17" width="10" height="3.6" rx="1.2" fill="#ffcf3d" stroke="#5a3a00" stroke-width="1.6"/><path d="M9.4 5.6v2.6" stroke="#fff8" stroke-width="1.6" stroke-linecap="round"/></svg>',
    gear: '<svg viewBox="0 0 24 24" class="ms-ico"><path d="M10.2 2.5h3.6l.5 2.6 1.9.8 2.2-1.5 2.5 2.5-1.5 2.2.8 1.9 2.6.5v3.6l-2.6.5-.8 1.9 1.5 2.2-2.5 2.5-2.2-1.5-1.9.8-.5 2.6h-3.6l-.5-2.6-1.9-.8-2.2 1.5-2.5-2.5 1.5-2.2-.8-1.9-2.6-.5v-3.6l2.6-.5.8-1.9-1.5-2.2 2.5-2.5 2.2 1.5 1.9-.8z" fill="#b8c0d4" stroke="#16181d" stroke-width="1.5" stroke-linejoin="round"/><circle cx="12" cy="12" r="3.4" fill="#3a414e" stroke="#16181d" stroke-width="1.5"/></svg>',
    coin: '<svg viewBox="0 0 24 24" class="ms-ico"><circle cx="12" cy="12" r="9.5" fill="#ffcf3d" stroke="#7a4f00" stroke-width="1.6"/><circle cx="12" cy="12" r="6" fill="none" stroke="#e0a000" stroke-width="1.6"/><path d="M10 9.5h3.2M10 12h3.6M10 14.5h3.2" stroke="#a06a00" stroke-width="1.5" stroke-linecap="round"/></svg>',
    play: '<svg viewBox="0 0 24 24" class="ms-ico"><circle cx="12" cy="12" r="10" fill="#5fd86f" stroke="#0b2a10" stroke-width="1.6"/><path d="M10 7.5v9l7-4.5z" fill="#fff" stroke="#0b2a10" stroke-width="1.4" stroke-linejoin="round"/></svg>',
    heroes: '<svg viewBox="0 0 24 24" class="ms-ico"><circle cx="8" cy="9" r="4" fill="#ffb27a" stroke="#3a1400" stroke-width="1.5"/><path d="M1.5 21c0-4 3-6.5 6.5-6.5s6.5 2.5 6.5 6.5z" fill="#ff7a4c" stroke="#3a1400" stroke-width="1.5" stroke-linejoin="round"/><circle cx="16.5" cy="7.5" r="3.6" fill="#ffd9a8" stroke="#3a1400" stroke-width="1.5"/><path d="M11.5 19.5c0-3.8 2.3-6.3 5-6.3s5.5 2.3 5.5 6.3z" fill="#4f8fff" stroke="#10203f" stroke-width="1.5" stroke-linejoin="round"/><path d="M12.6 6.2q3.9-3.6 7.8 0" stroke="#3a1400" stroke-width="2" fill="none" stroke-linecap="round"/></svg>',
    summon: '<svg viewBox="0 0 24 24" class="ms-ico"><ellipse cx="12" cy="13" rx="9.5" ry="9" fill="#7a3fe0" stroke="#22073f" stroke-width="1.6"/><path d="M12 6.5a6.5 6.5 0 1 1-6.2 8.4 4.5 4.5 0 1 0 6.2-5.6 2.4 2.4 0 1 1-2 4" fill="none" stroke="#f0b0ff" stroke-width="1.8" stroke-linecap="round"/><path d="M18.5 1.8l.9 2 2 .9-2 .9-.9 2-.9-2-2-.9 2-.9z" fill="#ffd34d" stroke="#3a2600" stroke-width=".8"/></svg>',
    upgrades: '<svg viewBox="0 0 24 24" class="ms-ico"><rect x="2" y="9" width="4" height="9" rx="1.5" fill="#9aa7c0" stroke="#16181d" stroke-width="1.4"/><rect x="18" y="9" width="4" height="9" rx="1.5" fill="#9aa7c0" stroke="#16181d" stroke-width="1.4"/><rect x="5.5" y="12" width="13" height="3" fill="#cfd6ee" stroke="#16181d" stroke-width="1.2"/><path d="M12 1.5l5 5.5h-3v4h-4v-4H7z" fill="#5fd86f" stroke="#0b2a10" stroke-width="1.4" stroke-linejoin="round"/></svg>',
    lock: '<svg viewBox="0 0 24 24" class="ms-ico"><rect x="5" y="10" width="14" height="11" rx="2.5" fill="#6b7180" stroke="#16181d" stroke-width="1.6"/><path d="M8 10V7a4 4 0 0 1 8 0v3" fill="none" stroke="#16181d" stroke-width="2.2"/></svg>',
    check: '<svg viewBox="0 0 24 24" class="ms-ico"><path d="M5 12.5 10 17 19 7" fill="none" stroke="currentColor" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    star: '<svg viewBox="0 0 24 24" class="ms-ico"><path d="M12 2.5l2.9 6 6.6.8-4.9 4.6 1.3 6.6L12 17.3l-5.9 3.2 1.3-6.6L2.5 9.3l6.6-.8z" fill="currentColor" stroke="#3a2600" stroke-width="1.5" stroke-linejoin="round"/></svg>',
    clock: '<svg viewBox="0 0 24 24" class="ms-ico"><circle cx="12" cy="12" r="9.5" fill="#fff" stroke="#16181d" stroke-width="1.8"/><path d="M12 6.5V12l3.5 2.5" stroke="#16181d" stroke-width="2.2" fill="none" stroke-linecap="round"/></svg>',
    skull: '<svg viewBox="0 0 24 24" class="ms-ico"><path d="M12 3a8 8 0 0 0-8 8c0 3 1.5 4.5 3 5.5V20h10v-3.5c1.5-1 3-2.5 3-5.5a8 8 0 0 0-8-8z" fill="#fff" stroke="#200" stroke-width="1.5"/><circle cx="9" cy="11.5" r="2" fill="#200"/><circle cx="15" cy="11.5" r="2" fill="#200"/></svg>',
    level: '<svg viewBox="0 0 24 24" class="ms-ico"><path d="M12 2l3 3h4v4l3 3-3 3v4h-4l-3 3-3-3H5v-4l-3-3 3-3V5h4z" fill="#4fa3ff" stroke="#0a2040" stroke-width="1.5" stroke-linejoin="round"/><path d="M12 7.5l4 4.5h-2.5v4.5h-3V12H8z" fill="#fff"/></svg>',
    swap: '<svg viewBox="0 0 24 24" class="ms-ico"><path d="M4 8h13l-3.5-3.5M20 16H7l3.5 3.5" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    map: '<svg viewBox="0 0 24 24" class="ms-ico"><path d="M3 6l5.5-2.5 7 2.5L21 3.5v14.5l-5.5 2.5-7-2.5L3 20.5z" fill="#7fd36a" stroke="#16301a" stroke-width="1.5" stroke-linejoin="round"/><path d="M8.5 3.5v14.5M15.5 6v14.5" stroke="#16301a" stroke-width="1.4"/><path d="M11 10.5l2 2m0-2l-2 2" stroke="#e8483c" stroke-width="1.8" stroke-linecap="round"/></svg>',
    back: '<svg viewBox="0 0 24 24" class="ms-ico"><path d="M15 4l-8 8 8 8" fill="none" stroke="currentColor" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    gift: '<svg viewBox="0 0 24 24" class="ms-ico"><rect x="3" y="9" width="18" height="12" rx="2" fill="#ff5f7a" stroke="#3a0010" stroke-width="1.5"/><rect x="2" y="6.5" width="20" height="4.5" rx="1.5" fill="#ff7a90" stroke="#3a0010" stroke-width="1.5"/><path d="M12 6.5V21" stroke="#ffd34d" stroke-width="3"/><path d="M12 6.5C9 2 5.5 4 8 6.5M12 6.5c3-4.5 6.5-2.5 4 0" fill="none" stroke="#3a0010" stroke-width="1.5"/></svg>',
    shard: '<svg viewBox="0 0 24 24" class="ms-ico"><path d="M12 1.8 19.5 9 12 22.2 4.5 9z" fill="#c58bff" stroke="#2a0a4a" stroke-width="1.6" stroke-linejoin="round"/><path d="M12 1.8 15 9 12 22.2 9 9z" fill="#e2c4ff" stroke="#2a0a4a" stroke-width="1.1" stroke-linejoin="round"/><path d="M4.5 9h15" stroke="#2a0a4a" stroke-width="1.1"/><path d="M8.6 5.4l1.4-1.5" stroke="#fff" stroke-width="1.4" stroke-linecap="round"/></svg>',
    ticket: '<svg viewBox="0 0 24 24" class="ms-ico"><path d="M2.5 7.5a1 1 0 0 1 1-1h17a1 1 0 0 1 1 1v2.6a2 2 0 0 0 0 3.8v2.6a1 1 0 0 1-1 1h-17a1 1 0 0 1-1-1v-2.6a2 2 0 0 0 0-3.8z" fill="#ffd34d" stroke="#5a3a00" stroke-width="1.5" stroke-linejoin="round"/><path d="M8.5 7v10" stroke="#b8860b" stroke-width="1.4" stroke-dasharray="1.6 1.6"/><path d="M14.5 9.2l.9 1.9 2 .3-1.5 1.4.4 2-1.8-1-1.8 1 .4-2-1.5-1.4 2-.3z" fill="#ff7a2b" stroke="#5a3a00" stroke-width=".8" stroke-linejoin="round"/></svg>',
    up: '<svg viewBox="0 0 24 24" class="ms-ico"><circle cx="12" cy="12" r="10.5" fill="#46c35a" stroke="#0b2a10" stroke-width="1.6"/><path d="M12 5.5l5.5 6h-3.3v6.5h-4.4v-6.5H6.5z" fill="#fff" stroke="#0b2a10" stroke-width="1.3" stroke-linejoin="round"/></svg>',
    bolt: '<svg viewBox="0 0 24 24" class="ms-ico"><path d="M13.5 1.5 4 13.5h6.5L9.5 22.5 20 9.5h-6.8z" fill="#ffd34d" stroke="#4a2a00" stroke-width="1.6" stroke-linejoin="round"/><path d="M12 5.5 8 11" stroke="#fff" stroke-width="1.5" stroke-linecap="round" opacity=".8"/></svg>',
    pig: '<svg viewBox="0 0 24 24" class="ms-ico"><path d="M5 6.5 4 2.8l4.2 2.2M19 6.5l1-3.7-4.2 2.2" fill="#ff8fb0" stroke="#4a1020" stroke-width="1.4" stroke-linejoin="round"/><ellipse cx="12" cy="13" rx="9" ry="8" fill="#ffb3c7" stroke="#4a1020" stroke-width="1.6"/><path d="M4 10.5h16v3H4z" fill="#2b2b3a"/><circle cx="8.6" cy="12" r="1.3" fill="#fff"/><circle cx="15.4" cy="12" r="1.3" fill="#fff"/><ellipse cx="12" cy="16.6" rx="3.4" ry="2.4" fill="#ff8fb0" stroke="#4a1020" stroke-width="1.3"/><circle cx="10.8" cy="16.6" r=".7" fill="#4a1020"/><circle cx="13.2" cy="16.6" r=".7" fill="#4a1020"/></svg>',
    crown: '<svg viewBox="0 0 24 24" class="ms-ico"><path d="M3 18.5 2 7l5.5 4.5L12 4l4.5 7.5L22 7l-1 11.5z" fill="#ffd34d" stroke="#5a3a00" stroke-width="1.6" stroke-linejoin="round"/><path d="M3.2 18.5h17.6v2.6H3.2z" fill="#e0a000" stroke="#5a3a00" stroke-width="1.4" stroke-linejoin="round"/><circle cx="12" cy="14.5" r="1.7" fill="#ff4d5e" stroke="#5a3a00" stroke-width="1"/></svg>',
    fire: '<svg viewBox="0 0 24 24" class="ms-ico"><path d="M12 22c-4.5 0-7.5-3-7.5-7 0-3.4 2.3-5.4 3.6-8 .9 1.6 1.6 2.6 2.9 3.2C11 6.6 12.7 3.6 15.5 2c-.6 3 .8 5 2.4 7 1.2 1.6 1.6 3.4 1.6 5 0 4-3 8-7.5 8z" fill="#ff7a2b" stroke="#4a1400" stroke-width="1.6" stroke-linejoin="round"/><path d="M12 21c-2 0-3.4-1.4-3.4-3.3 0-1.9 1.5-3 2.5-4.6.6 1.2 1.3 1.6 2 1.8.3-1 .9-1.8 1.6-2.4.4 1.5 1 2.5 1 3.9 0 2.6-1.6 4.6-3.7 4.6z" fill="#ffd34d"/></svg>',
    dice: '<svg viewBox="0 0 24 24" class="ms-ico"><rect x="2.5" y="6.5" width="12" height="12" rx="3" transform="rotate(-12 8.5 12.5)" fill="#fff" stroke="#16181d" stroke-width="1.5"/><circle cx="6.4" cy="10" r="1.3" fill="#e2414a"/><circle cx="10.6" cy="15" r="1.3" fill="#e2414a"/><circle cx="8.5" cy="12.5" r="1.3" fill="#e2414a"/><circle cx="17" cy="9" r="5.6" fill="#ffcf3d" stroke="#7a4f00" stroke-width="1.5"/><circle cx="17" cy="9" r="3.3" fill="none" stroke="#e0a000" stroke-width="1.3"/><path d="M14.6 18.5a5 2 0 0 0 9 0" fill="none" stroke="#7a4f00" stroke-width="1.4"/><ellipse cx="19" cy="17.2" rx="4.3" ry="1.9" fill="#ffcf3d" stroke="#7a4f00" stroke-width="1.3"/></svg>',
    bag: '<svg viewBox="0 0 24 24" class="ms-ico"><path d="M4.2 8h15.6l-1.2 12.2a2 2 0 0 1-2 1.8H7.4a2 2 0 0 1-2-1.8z" fill="#ff7a4c" stroke="#3a1400" stroke-width="1.6" stroke-linejoin="round"/><path d="M8.5 10V6.5a3.5 3.5 0 0 1 7 0V10" fill="none" stroke="#3a1400" stroke-width="1.8" stroke-linecap="round"/><path d="M4.2 8h15.6l-.3 3.2H4.5z" fill="#ffa37a"/><circle cx="12" cy="15.6" r="3.3" fill="#ffcf3d" stroke="#7a4f00" stroke-width="1.3"/><path d="M12 13.9v3.4" stroke="#a06a00" stroke-width="1.3" stroke-linecap="round"/></svg>',
    info: '<svg viewBox="0 0 24 24" class="ms-ico"><circle cx="12" cy="12" r="10" fill="currentColor" opacity=".9"/><path d="M12 10.5v6.5" stroke="#151826" stroke-width="2.6" stroke-linecap="round"/><circle cx="12" cy="7.2" r="1.6" fill="#151826"/></svg>',
    upw: '<svg viewBox="0 0 24 24" class="ms-ico"><path d="M12 4.5l6.5 7h-4v8h-5v-8h-4z" fill="#fff" stroke="#0b2a10" stroke-width="1.2" stroke-linejoin="round"/></svg>',
    swords: '<svg viewBox="0 0 24 24" class="ms-ico"><path d="M4 3l9.5 9.5-2 2L2 5V3zM20 3l-9.5 9.5 2 2L22 5V3z" fill="#dfe6f2" stroke="#16181d" stroke-width="1.4" stroke-linejoin="round"/><path d="M5.5 14.5l4 4M18.5 14.5l-4 4M3.5 19.5l2.5 2.5M20.5 19.5 18 22" stroke="#a0522d" stroke-width="2.6" stroke-linecap="round"/></svg>'
  };
  const UPG_ICON = {
    might: '<svg viewBox="0 0 40 40"><rect x="3" y="3" width="34" height="34" rx="11" fill="#ff6a5a" stroke="#141414" stroke-width="3"/><path d="M11 26c0-6 3-9 7-9l2-5c1-2 4-1 3 1l-1 4h5c3 0 4 3 3 5l-2 6c-1 2-2 3-4 3H14c-2 0-3-2-3-5z" fill="#ffd9a8" stroke="#141414" stroke-width="2.2" stroke-linejoin="round"/></svg>',
    maxhp: '<svg viewBox="0 0 40 40"><rect x="3" y="3" width="34" height="34" rx="11" fill="#5fd86f" stroke="#141414" stroke-width="3"/><path d="M20 31S9 24 9 16.5A5.5 5.5 0 0 1 20 13a5.5 5.5 0 0 1 11 3.5C31 24 20 31 20 31z" fill="#ff4d5e" stroke="#141414" stroke-width="2.4" stroke-linejoin="round"/><path d="M13 16q1-3 4-3" stroke="#fff" stroke-width="2" fill="none" stroke-linecap="round" opacity=".7"/></svg>',
    speed: '<svg viewBox="0 0 40 40"><rect x="3" y="3" width="34" height="34" rx="11" fill="#4fa3ff" stroke="#141414" stroke-width="3"/><path d="M9 25l3-10 6 3 4-5 6 2 3 6v4H9z" fill="#fff" stroke="#141414" stroke-width="2.2" stroke-linejoin="round"/><path d="M9 28h22" stroke="#ff6a5a" stroke-width="3.5"/><path d="M5 14h5M4 19h4" stroke="#fff" stroke-width="2.2" stroke-linecap="round"/></svg>',
    magnet: '<svg viewBox="0 0 40 40"><rect x="3" y="3" width="34" height="34" rx="11" fill="#c27bff" stroke="#141414" stroke-width="3"/><path d="M11 11v9a9 9 0 0 0 18 0v-9h-6v9a3 3 0 0 1-6 0v-9z" fill="#ff4d5e" stroke="#141414" stroke-width="2.4" stroke-linejoin="round"/><path d="M11 11h6v4h-6zM23 11h6v4h-6z" fill="#dfe6f2" stroke="#141414" stroke-width="2"/></svg>',
    luck: '<svg viewBox="0 0 40 40"><rect x="3" y="3" width="34" height="34" rx="11" fill="#3fd2cc" stroke="#141414" stroke-width="3"/><path d="M16 8h9v13l4 7c1 2 0 4-2 4h-7c-3 0-5-2-5-4l1-7z" fill="#fff" stroke="#141414" stroke-width="2.2" stroke-linejoin="round"/><path d="M16 12h9M16 16h9" stroke="#ff6a5a" stroke-width="2.5"/><path d="M27 25l1.2 2.5 2.6.4-1.9 1.8.5 2.6-2.4-1.3-2.3 1.3.4-2.6-1.9-1.8 2.6-.4z" fill="#62d36f" stroke="#141414" stroke-width="1"/></svg>',
    growth: '<svg viewBox="0 0 40 40"><rect x="3" y="3" width="34" height="34" rx="11" fill="#ffcf3d" stroke="#141414" stroke-width="3"/><path d="M9 11c4-1.5 8-1 11 1 3-2 7-2.5 11-1v18c-4-1.5-8-1-11 1-3-2-7-2.5-11-1z" fill="#fff" stroke="#141414" stroke-width="2.2" stroke-linejoin="round"/><path d="M20 12v18" stroke="#141414" stroke-width="2"/><path d="M12 16h5M12 20h5M23 16h5M23 20h4" stroke="#4fa3ff" stroke-width="1.8" stroke-linecap="round"/></svg>',
    revive: '<svg viewBox="0 0 40 40"><rect x="3" y="3" width="34" height="34" rx="11" fill="#ff8ab0" stroke="#141414" stroke-width="3"/><path d="M20 32S9 25 9 17.5A5.5 5.5 0 0 1 20 14a5.5 5.5 0 0 1 11 3.5C31 25 20 32 20 32z" fill="#fff" stroke="#141414" stroke-width="2.4" stroke-linejoin="round"/><path d="M20 16v10M15 21h10" stroke="#ff4d5e" stroke-width="3.2" stroke-linecap="round"/><path d="M12 9q8-5 16 0" stroke="#ffd34d" stroke-width="3" fill="none" stroke-linecap="round"/></svg>'
  };

  // ---------------------------------------------------------------- supers and hero levels (engine / run-screen art is optional)
  const SUPER_GLYPH = {
    nova: '<circle cx="20" cy="20" r="6" fill="#fff"/><path d="M20 5v6M20 29v6M5 20h6M29 20h6M9.4 9.4l4.2 4.2M26.4 26.4l4.2 4.2M30.6 9.4l-4.2 4.2M13.6 26.4l-4.2 4.2" stroke="#fff" stroke-width="3.2" stroke-linecap="round"/>',
    dash: '<path d="M8 12l8 8-8 8M17 12l8 8-8 8M26 12l6 8-6 8" fill="none" stroke="#fff" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round"/>',
    freeze: '<path d="M20 6v28M8 13l24 14M32 13 8 27" stroke="#fff" stroke-width="3.2" stroke-linecap="round"/><path d="M16 8l4 4 4-4M16 32l4-4 4 4" fill="none" stroke="#fff" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>',
    barrage: '<path d="M9 30 22 17M15 32l13-13M7 24l13-13" stroke="#fff" stroke-width="3" stroke-linecap="round"/><path d="M22 10l6-1-1 6zM28 16l6-1-1 6zM20 4l6-1-1 6" fill="#fff" stroke="#fff" stroke-width="2" stroke-linejoin="round"/>',
    heal: '<path d="M20 32S8.5 25 8.5 17A5.5 5.5 0 0 1 20 14a5.5 5.5 0 0 1 11.5 3c0 8-11.5 15-11.5 15z" fill="#fff"/><path d="M20 17v9M15.5 21.5h9" stroke="#2fae46" stroke-width="3.2" stroke-linecap="round"/>',
    rage: '<path d="M20 34c-6 0-10-4-10-9.5 0-4.5 3-7.2 4.8-10.6 1.2 2.1 2.1 3.4 3.9 4.3.4-4.6 2.6-8.6 6.3-10.7-.8 4 1 6.6 3.2 9.3 1.6 2.1 2.1 4.5 2.1 6.7C30.3 29 26 34 20 34z" fill="#fff"/>',
    army: '<circle cx="12" cy="15" r="4.2" fill="#fff"/><circle cx="28" cy="15" r="4.2" fill="#fff"/><circle cx="20" cy="12" r="5" fill="#fff"/><path d="M5 31c0-5 3-8 7-8s7 3 7 8zM21 31c0-5 3-8 7-8s7 3 7 8z" fill="#fff"/><path d="M12.5 30c0-6 3.4-10 7.5-10s7.5 4 7.5 10z" fill="#fff" stroke="#0004" stroke-width="1.6"/>',
    vortex: '<path d="M20 20m-2 0a2 2 0 1 1 4 0 5 5 0 0 1-9 2.5 8 8 0 0 1 13-8 11 11 0 0 1-4 17 14 14 0 0 1-16-10" fill="none" stroke="#fff" stroke-width="3.2" stroke-linecap="round"/>',
    bubble: '<circle cx="20" cy="20" r="12.5" fill="#fff3" stroke="#fff" stroke-width="3.2"/><path d="M13.5 16a7.5 7.5 0 0 1 5-4.5" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round"/><circle cx="27" cy="26" r="2" fill="#fff"/>'
  };
  function heroSuper(id) {
    try { if (M() && M().heroSuper) return M().heroSuper(id); } catch (e) { /* fallback */ }
    return { type: 'nova', typeName: 'Super', name: 'Super Move', desc: 'A huge blast that clears the screen.', power: 1, color: '#ffb347' };
  }
  function hasArtIcon(id) {
    const wa = HK.worldart;
    if (!wa || !wa.iconSVG) return false;
    try { return wa.resolveIcon ? wa.resolveIcon(id).base === id : true; } catch (e) { return false; }
  }
  function superIcon(sp, size) {
    size = size || 40;
    const id = 'super_' + sp.type;
    if (hasArtIcon(id)) { try { const svg = HK.worldart.iconSVG(id, size); if (svg) return svg; } catch (e) { /* fallback */ } }
    const col = sp.color || '#ffb347';
    return `<svg viewBox="0 0 40 40" width="${size}" height="${size}"><circle cx="20" cy="20" r="18" fill="${esc(col)}" stroke="#141414" stroke-width="3"/><circle cx="20" cy="20" r="13.5" fill="#0002"/><g stroke-linejoin="round">${SUPER_GLYPH[sp.type] || SUPER_GLYPH.nova}</g></svg>`;
  }
  const hLevel = id => { try { return M().heroLevel ? M().heroLevel(id) : 1; } catch (e) { return 1; } };
  const canLevel = id => { try { return !!(M().canLevelUp && M().canLevelUp(id)); } catch (e) { return false; } };
  const pct = v => '+' + Math.round(v * 100) + '%';
  const MISSION_ICON = { kills: 'skull', killrun: 'swords', survive: 'clock', minutes: 'clock', level: 'level', evolve: 'star', supers: 'bolt', piggy: 'pig', miniboss: 'crown',
    gold: 'coin', rareplus: 'heroes', combo: 'fire', runs: 'play', summon: 'summon', levelup: 'up' };

  // ---------------------------------------------------------------- CSS (design system: tokens, type scale, spacing, components)
  const CSS = `
.ms,.ms-sheetwrap,.ms-sumscr,.ms-toast{
  --bg:#151826;--s1:#1c2033;--s2:#242a41;--s3:#2f3651;--s4:#3a4262;
  --line:rgba(255,255,255,.07);--line2:rgba(255,255,255,.13);
  --tx:#f6f3ec;--tx2:#b7bccf;--tx3:#80869d;
  --gold:#ffcd3c;--gold-ink:#3b2500;--tok:#b57cff;--ok:#3fcf6c;--bad:#ff5b61;--info:#5b9bff;--warn:#ffb02e;
  --r-common:#a3aec6;--r-rare:#ff9f2e;--r-epic:#b366ff;--r-legendary:#ffd34d;--r-mythic:#ff4fa0;
  --rad-s:10px;--rad-m:14px;--rad-l:20px;--rad-xl:26px;
  --sp1:4px;--sp2:8px;--sp3:12px;--sp4:16px;--sp5:20px;--sp6:24px;
  --t-cap:12px;--t-foot:13px;--t-body:15px;--t-head:17px;--t-t3:20px;--t-t2:24px;--t-t1:30px;
  --e1:inset 0 1px 0 rgba(255,255,255,.045),0 1px 2px rgba(0,0,0,.28),0 6px 16px -8px rgba(0,0,0,.45);
  --e2:inset 0 1px 0 rgba(255,255,255,.06),0 18px 40px -12px rgba(0,0,0,.6);
  --font:ui-rounded,"SF Pro Rounded",system-ui,-apple-system,"Segoe UI",Roboto,"Helvetica Neue",Arial,sans-serif;
  --tabh:64px;
  font-family:var(--font);-webkit-font-smoothing:antialiased}
.ms{position:relative;flex:1;min-height:0;height:100%;overflow-y:auto;overflow-x:hidden;-webkit-overflow-scrolling:touch;overscroll-behavior:contain;
  display:flex;flex-direction:column;gap:var(--sp3);padding:0 var(--sp4) calc(var(--tabh) + var(--sp6));background:var(--bg);color:var(--tx);
  font-size:var(--t-body);line-height:1.35;user-select:none;-webkit-user-select:none}
.ms.ms-notabs{padding-bottom:var(--sp6)}
.ms *,.ms-sheetwrap *,.ms-sumscr *{box-sizing:border-box}
.ms>*{flex-shrink:0}
.ms h1,.ms h2,.ms h3,.ms h4,.ms p,.ms-sheetwrap h2,.ms-sheetwrap h3,.ms-sheetwrap h4,.ms-sheetwrap p,.ms-sumscr h2,.ms-sumscr p{font-family:inherit;margin:0}
.ms-ico{width:1em;height:1em;display:inline-block;vertical-align:-.15em;flex:none}
.ms-fr-in{display:block;flex:none;width:calc(var(--s,1.25)*100%);aspect-ratio:1;margin-bottom:calc(var(--s,1.25)*-6%)}
.ms-fr-in svg{width:100%!important;height:100%!important;margin:0!important;display:block}
.ms-t{font-weight:800;letter-spacing:-.01em}
.ms-muted{color:var(--tx3)}
.r-common{--rc:var(--r-common)}.r-rare{--rc:var(--r-rare)}.r-epic{--rc:var(--r-epic)}.r-legendary{--rc:var(--r-legendary)}.r-mythic{--rc:var(--r-mythic)}
.ms-sr{position:absolute!important;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}
/* ---------- header */
.ms-top{position:sticky;top:0;z-index:20;display:flex;align-items:center;gap:6px;min-height:58px;margin:0 calc(-1*var(--sp4));padding:6px var(--sp4) 6px;
  background:rgba(21,24,38,.88);-webkit-backdrop-filter:blur(16px) saturate(1.4);backdrop-filter:blur(16px) saturate(1.4);box-shadow:0 1px 0 var(--line)}
.ms-top .ms-sp{flex:1;min-width:0}
.ms-ttl{font-size:var(--t-t2);font-weight:800;letter-spacing:-.015em;line-height:1.1;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0}
.ms-logo{white-space:nowrap;font-weight:900;font-size:15px;line-height:.95;text-transform:uppercase;letter-spacing:.01em;color:var(--gold);min-width:0}
.ms-logo small{display:block;font-size:10px;font-weight:800;color:#ff8a5c;letter-spacing:.2em;margin-top:2px}
.ms-cur{flex:none;appearance:none;border:0;background:none;padding:0;min-height:44px;display:flex;align-items:center;cursor:pointer;color:inherit;font:inherit;touch-action:manipulation}
.ms-pill{display:inline-flex;align-items:center;gap:5px;height:32px;padding:0 10px 0 5px;border-radius:16px;background:var(--s2);box-shadow:inset 0 0 0 1px var(--line);
  font-weight:800;font-size:15px;font-variant-numeric:tabular-nums;white-space:nowrap;color:var(--tx)}
.ms-pill .ms-ico{width:22px;height:22px}
.ms-cur:active .ms-pill{background:var(--s3)}
.ms-pill.gold .ms-n{color:#ffe08a}.ms-pill.tok .ms-n{color:#e2ccff}
.ms-pill.gain{box-shadow:inset 0 0 0 1px var(--line),0 0 0 3px rgba(255,205,60,.45)}
.ms-iconbtn,.ms-gear{flex:none;appearance:none;border:0;background:none;width:44px;height:44px;display:grid;place-items:center;padding:0;cursor:pointer;color:var(--tx);border-radius:50%;touch-action:manipulation}
.ms-iconbtn::before,.ms-gear::before{content:"";position:absolute;width:36px;height:36px;border-radius:50%;background:var(--s2);box-shadow:inset 0 0 0 1px var(--line);z-index:-1}
.ms-iconbtn,.ms-gear{position:relative;z-index:0}
.ms-iconbtn:active::before,.ms-gear:active::before{background:var(--s3)}
.ms-iconbtn .ms-ico{width:20px;height:20px}.ms-gear .ms-ico{width:22px;height:22px}
.ms-top .ms-iconbtn{margin-left:-6px}
.ms-bump{animation:ms-bump .45s}
/* ---------- type helpers */
.ms-label{font-size:var(--t-foot);font-weight:800;letter-spacing:.07em;text-transform:uppercase;color:var(--tx3);margin:var(--sp2) 2px 0;display:flex;align-items:baseline;gap:8px}
.ms-label small{margin-left:auto;font-size:var(--t-cap);letter-spacing:0;text-transform:none;font-weight:700;color:var(--tx3)}
.ms-sub{color:var(--tx2);font-size:var(--t-foot);font-weight:600;line-height:1.4}
.ms-hint{text-align:center;font-size:var(--t-foot);color:var(--tx3);font-weight:600;line-height:1.4}
.ms-hint .ms-ico{width:16px;height:16px}
.ms-h{display:flex;align-items:center;gap:8px;font-weight:800;font-size:var(--t-head);letter-spacing:-.005em}
.ms-h .ms-ico{width:22px;height:22px}
.ms-h small{font-size:var(--t-cap);color:var(--tx3);font-weight:700;margin-left:auto;text-align:right}
.ms-title{display:flex;align-items:center;gap:10px;font-size:var(--t-t2);font-weight:800;letter-spacing:-.015em}
.ms-title .ms-ico{width:30px;height:30px}
/* ---------- surfaces */
.ms-panel{background:var(--s1);border-radius:var(--rad-l);box-shadow:var(--e1),inset 0 0 0 1px var(--line);padding:var(--sp4)}
.ms-panel.tight{padding:var(--sp3) var(--sp4)}
.ms-box{background:var(--s1);border-radius:var(--rad-l);box-shadow:inset 0 0 0 1px var(--line);padding:var(--sp4)}
.ms-box h4{margin:0 0 var(--sp3);font-size:var(--t-cap);letter-spacing:.08em;text-transform:uppercase;color:var(--tx3);font-weight:800;display:flex;align-items:center;gap:6px}
.ms-box h4 small{margin-left:auto;letter-spacing:.02em;text-transform:none;font-size:var(--t-cap);color:var(--tx2);font-weight:700}
.ms-notice{display:flex;gap:10px;align-items:flex-start;padding:var(--sp3) var(--sp4);border-radius:var(--rad-m);background:rgba(91,155,255,.12);box-shadow:inset 0 0 0 1px rgba(91,155,255,.3);font-size:var(--t-foot);font-weight:700;line-height:1.4;color:#d6e4ff}
.ms-notice .ms-ico{width:20px;height:20px;margin-top:1px}
.ms-notice.warn{background:rgba(255,91,97,.1);box-shadow:inset 0 0 0 1px rgba(255,91,97,.35);color:#ffd9da}
.ms-notice b{color:#fff}
/* ---------- buttons */
.ms-btn{appearance:none;border:0;font:inherit;font-weight:800;font-size:16px;letter-spacing:.005em;color:#fff;min-height:48px;padding:0 18px;border-radius:var(--rad-m);
  display:inline-flex;align-items:center;justify-content:center;gap:8px;position:relative;cursor:pointer;touch-action:manipulation;text-shadow:none;line-height:1.15;
  background:var(--bb,linear-gradient(#64a2ff,#3b7cf0));box-shadow:inset 0 1px 0 rgba(255,255,255,.3),0 3px 0 var(--bs,#24529f),0 8px 16px -8px rgba(0,0,0,.7);
  transition:transform .08s,box-shadow .08s,background .15s,opacity .15s}
.ms-btn:active{transform:translateY(2px);box-shadow:inset 0 1px 0 rgba(255,255,255,.22),0 1px 0 var(--bs,#24529f)}
.ms-btn .ms-ico{width:20px;height:20px}
.ms-btn.yellow{--bb:linear-gradient(#ffdc5e,#ffb526);--bs:#b77400;color:var(--gold-ink)}
.ms-btn.green{--bb:linear-gradient(#53de7f,#25b056);--bs:#157a37}
.ms-btn.purple{--bb:linear-gradient(#bb8dff,#8a4ff0);--bs:#5626a6}
.ms-btn.red{--bb:linear-gradient(#ff7075,#e0404a);--bs:#97212c}
.ms-btn.red.armed{--bb:linear-gradient(#ffb547,#ff7a1e);--bs:#a04400;color:#2e1200}
.ms-btn.grey,.ms-btn.dark{--bb:var(--s3);--bs:#10131f;color:var(--tx);box-shadow:inset 0 0 0 1px var(--line2),0 3px 0 var(--bs),0 8px 16px -8px rgba(0,0,0,.7)}
.ms-btn.grey:active,.ms-btn.dark:active{box-shadow:inset 0 0 0 1px var(--line2),0 1px 0 var(--bs)}
.ms-btn.ghost{--bb:transparent;box-shadow:inset 0 0 0 1px var(--line2);color:var(--tx)}
.ms-btn.ghost:active{background:var(--s2);box-shadow:inset 0 0 0 1px var(--line2)}
.ms-btn:disabled,.ms-btn[aria-disabled=true]{opacity:.42;cursor:default;transform:none;box-shadow:inset 0 0 0 1px var(--line);filter:saturate(.5)}
.ms-btn.wide{width:100%}
.ms-btn.small{min-height:44px;font-size:14px;padding:0 14px;border-radius:12px}
.ms-btn.big{min-height:56px;font-size:18px;border-radius:16px}
.ms-btn .ms-cost{display:inline-flex;align-items:center;gap:4px;background:rgba(0,0,0,.2);border-radius:9px;padding:3px 8px;font-size:14px;font-variant-numeric:tabular-nums}
.ms-btn.yellow .ms-cost{background:rgba(255,255,255,.38)}
.ms-btn .ms-cost .ms-ico{width:16px;height:16px}
.ms-btn:focus-visible,.ms-tab:focus-visible,.ms-tile:focus-visible,.ms-stagecard:focus-visible,.ms-seg button:focus-visible,.ms-cur:focus-visible,.ms-iconbtn:focus-visible,.ms-gear:focus-visible,.ms-qa:focus-visible,.ms-opt:focus-visible{outline:3px solid #fff;outline-offset:2px}
.ms-link{appearance:none;border:0;background:none;color:var(--info);font:inherit;font-weight:800;font-size:var(--t-foot);min-height:44px;padding:0 6px;cursor:pointer}
/* ---------- segmented control, chips */
.ms-seg{display:grid;grid-auto-flow:column;grid-auto-columns:1fr;gap:4px;padding:4px;border-radius:14px;background:var(--s1);box-shadow:inset 0 0 0 1px var(--line)}
.ms-seg button{appearance:none;border:0;min-height:40px;border-radius:10px;background:none;color:var(--tx2);font:inherit;font-weight:800;font-size:15px;cursor:pointer;display:flex;align-items:center;justify-content:center;gap:6px;touch-action:manipulation}
.ms-seg button small{font-size:12px;font-weight:800;color:var(--tx3);font-variant-numeric:tabular-nums}
.ms-seg button.on{background:var(--s3);color:var(--tx);box-shadow:0 1px 0 rgba(255,255,255,.06) inset,0 2px 6px rgba(0,0,0,.3)}
.ms-seg button.on small{color:var(--tx2)}
.ms-tags{display:flex;gap:6px;flex-wrap:wrap;align-items:center}
.ms-tag{display:inline-flex;align-items:center;gap:4px;height:24px;font-size:var(--t-cap);font-weight:800;letter-spacing:.04em;text-transform:uppercase;border-radius:12px;padding:0 10px;background:rgba(255,255,255,.09);color:var(--tx);white-space:nowrap}
.ms-tag.rar{background:var(--rc);color:#1d1406}
.r-mythic .ms-tag.rar,.ms-tag.rar.r-mythic{background:linear-gradient(135deg,#ff4f9a,#8a3cff 55%,#2fd6ff);color:#fff}
.ms-tag.ok{background:rgba(63,207,108,.18);color:#8ff0ae}
.ms-tag .ms-ico{width:14px;height:14px}
/* ---------- tab bar */
.ms-tabs{position:fixed;z-index:40;left:50%;bottom:0;transform:translateX(-50%);width:100%;max-width:480px;display:flex;gap:2px;
  padding:6px 6px calc(6px + env(safe-area-inset-bottom));background:rgba(17,20,32,.92);-webkit-backdrop-filter:blur(18px) saturate(1.4);backdrop-filter:blur(18px) saturate(1.4);
  box-shadow:0 -1px 0 var(--line);font-family:var(--font)}
.ms-tab{flex:1;min-width:0;min-height:52px;border:0;background:none;color:var(--tx3);font:inherit;font-weight:700;font-size:11px;letter-spacing:.01em;
  display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px;cursor:pointer;position:relative;padding:0;touch-action:manipulation}
.ms-tab .ms-tic{position:relative;width:56px;height:30px;border-radius:15px;display:grid;place-items:center;transition:background .2s}
.ms-tab .ms-ico{width:26px;height:26px;filter:saturate(.7);opacity:.62;transition:filter .2s,opacity .2s,transform .2s}
.ms-tab.on{color:var(--tx)}
.ms-tab.on .ms-tic{background:rgba(255,205,60,.16)}
.ms-tab.on .ms-ico{filter:none;opacity:1;transform:scale(1.06)}
.ms-tab:active .ms-tic{background:rgba(255,255,255,.08)}
.ms-badge{position:absolute;top:-4px;right:4px;min-width:18px;height:18px;padding:0 5px;border-radius:9px;background:var(--bad);color:#fff;font-size:11px;font-weight:800;line-height:1;
  display:flex;align-items:center;justify-content:center;box-shadow:0 0 0 2px #111420;letter-spacing:0;font-style:normal}
.ms-badge.dot{min-width:10px;width:10px;height:10px;padding:0;top:0;right:12px}
.ms-badge.up{background:var(--ok)}
.ms-badge.up .ms-ico{width:12px;height:12px;filter:none;opacity:1;transform:none}
/* ---------- home */
.ms-scene{position:relative;height:clamp(290px,47vh,390px);border-radius:var(--rad-xl);overflow:hidden;box-shadow:var(--e2);isolation:isolate}
.ms-scene::before{content:"";position:absolute;inset:0;z-index:4;border-radius:inherit;box-shadow:inset 0 0 0 1px rgba(255,255,255,.1);pointer-events:none}
.ms-scene canvas,.ms-stagecard canvas{position:absolute;inset:0;width:100%;height:100%;display:block;z-index:-2}
.ms-scene::after{content:"";position:absolute;inset:0;z-index:-1;background:radial-gradient(ellipse 70% 55% at 50% 64%,rgba(255,255,255,.16),transparent 70%),linear-gradient(rgba(0,0,0,.5),transparent 28%,transparent 58%,rgba(0,0,0,.72))}
.ms-glass{background:rgba(10,12,22,.62);-webkit-backdrop-filter:blur(10px);backdrop-filter:blur(10px);box-shadow:inset 0 0 0 1px rgba(255,255,255,.12)}
.ms-stagechip{z-index:3;position:absolute;left:12px;top:12px;display:flex;flex-direction:column;gap:1px;border-radius:14px;padding:7px 12px;max-width:62%;border:0;color:var(--tx);font:inherit;text-align:left;cursor:pointer;min-height:44px}
.ms-stagechip b{font-size:15px;font-weight:800;line-height:1.15;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ms-stagechip span{font-size:11px;font-weight:800;letter-spacing:.1em;text-transform:uppercase;color:var(--gold)}
.ms-bestchip{z-index:3;position:absolute;right:12px;top:12px;display:flex;align-items:center;gap:6px;border-radius:14px;padding:7px 11px;font-weight:800;font-size:15px;font-variant-numeric:tabular-nums;min-height:44px}
.ms-bestchip .ms-ico{width:18px;height:18px}
.ms-bestchip small{font-size:10px;letter-spacing:.1em;color:#a9c9ff;display:block;line-height:1;font-weight:800}
.ms-scenebtns{z-index:3;position:absolute;left:12px;right:12px;top:72px;display:flex;justify-content:space-between;pointer-events:none}
.ms-sbtn{pointer-events:auto;appearance:none;border:0;color:var(--tx);font:inherit;font-weight:800;font-size:11px;letter-spacing:.04em;width:60px;min-height:60px;border-radius:16px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;cursor:pointer}
.ms-sbtn .ms-ico{width:26px;height:26px}
.ms-sbtn:active{transform:scale(.95)}
.ms-stand{position:absolute;left:50%;bottom:84px;width:230px;margin-left:-115px;display:flex;flex-direction:column;align-items:center}
.ms-glow{position:absolute;left:50%;top:44%;width:250px;height:250px;margin:-125px 0 0 -125px;border-radius:50%;z-index:-1;background:radial-gradient(circle,var(--rc) 0,transparent 62%);opacity:.45}
.ms-heroimg{position:relative;width:clamp(124px,23vh,190px);height:clamp(124px,23vh,190px);margin-bottom:-26px;z-index:2;filter:drop-shadow(0 6px 0 rgba(0,0,0,.3))}
.ms-heroimg svg{width:100%;height:100%;display:block}
.ms-ped{position:relative;width:168px;height:58px;z-index:1}
.ms-ped::before{content:"";position:absolute;left:0;right:0;top:0;height:40px;border-radius:50%;background:radial-gradient(ellipse at 50% 35%,#fff7d6,#ffd34d 40%,#d08a10 75%);border:4px solid #141414;z-index:2}
.ms-ped::after{content:"";position:absolute;left:4px;right:4px;top:18px;height:40px;border-radius:0 0 50% 50%/0 0 60% 60%;background:linear-gradient(90deg,#8a5a10,#c88a1a 35%,#a06810 70%,#6a4008);border:4px solid #141414;border-top:0;z-index:1}
.ms-ped i{position:absolute;left:50%;top:6px;width:120px;height:22px;margin-left:-60px;border-radius:50%;border:3px solid rgba(255,255,255,.45);z-index:3}
.ms-nameplate{position:absolute;left:0;right:0;bottom:10px;display:flex;flex-direction:column;align-items:center;gap:4px;padding:0 12px;z-index:3}
.ms-nameplate b.ms-t{font-size:24px;line-height:1.05;text-align:center;text-shadow:0 2px 0 rgba(0,0,0,.6),0 0 14px rgba(0,0,0,.7)}
.ms-nprow{display:flex;align-items:center;justify-content:center;gap:6px;flex-wrap:nowrap;max-width:100%;min-height:44px;border:0;background:none;padding:0 2px;font:inherit;color:inherit;cursor:pointer}
.ms-nprow:active{transform:scale(.97)}
.ms-lvtag{flex:none;display:inline-flex;align-items:center;gap:3px;height:28px;font-weight:800;font-size:12px;letter-spacing:.04em;text-transform:uppercase;border-radius:14px;padding:0 10px;background:var(--rc);color:#1d1406;line-height:1}
.ms-lvtag b{font-size:15px}
.ms-lvtag.up{background:linear-gradient(#5fe58a,#25b056);color:#fff;padding-left:5px}
.ms-lvtag.up .ms-ico{width:18px;height:18px}
.ms-superchip{min-width:0;display:inline-flex;align-items:center;gap:6px;height:28px;border-radius:14px;padding:0 10px 0 3px;font-weight:800;font-size:13px;line-height:1.1;color:#fff;
  background:rgba(10,12,22,.66);box-shadow:inset 0 0 0 1.5px var(--sc,#ffb347)}
.ms-superchip svg{width:22px!important;height:22px!important;flex:none}
.ms-superchip span{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ms-superchip em{font-style:normal;font-size:10px;letter-spacing:.1em;color:var(--sc,#ffb347);margin-right:2px}
.ms-play{display:flex;flex-direction:column;width:100%;font-size:30px;font-weight:900;min-height:76px;border-radius:22px;letter-spacing:.08em;gap:2px;line-height:1}
.ms-play small{display:block;font-size:13px;font-weight:700;letter-spacing:.01em;opacity:.8}
.ms-qas{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:var(--sp3)}
.ms-qa{position:relative;appearance:none;border:0;font:inherit;color:var(--tx);text-align:left;cursor:pointer;display:flex;align-items:center;gap:10px;min-height:64px;padding:10px 12px;border-radius:var(--rad-l);
  background:var(--s1);box-shadow:var(--e1),inset 0 0 0 1px var(--line);touch-action:manipulation}
.ms-qa:active{background:var(--s2);transform:scale(.985)}
.ms-qa .ms-qi{flex:none;width:38px;height:38px;border-radius:12px;display:grid;place-items:center;background:var(--qc,rgba(255,255,255,.08))}
.ms-qa .ms-qi .ms-ico{width:26px;height:26px}
.ms-qa div{min-width:0;flex:1}
.ms-qa b{display:block;font-size:15px;font-weight:800;line-height:1.15;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ms-qa span{display:block;font-size:12px;font-weight:700;color:var(--tx3);margin-top:2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ms-qa .ms-badge{top:6px;right:6px}
.ms-qa.ms-qawide{grid-column:1/-1}
.ms-qa .ms-qacount{font-style:normal;font-size:12px;font-weight:800;color:#ffcf3d;margin-left:6px;padding:1px 7px;border-radius:99px;background:rgba(255,207,61,.14)}
.ms-qa .ms-qamarks{flex:none;display:flex;align-items:center;gap:4px;font-size:12px;font-weight:800;color:var(--tx2);margin:0;padding:4px 9px;border-radius:99px;background:rgba(255,255,255,.06)}
.ms-qa .ms-qamarks .ms-ico{width:16px;height:16px}
.ms-qa.on{box-shadow:var(--e1),inset 0 0 0 1.5px rgba(255,205,60,.55);background:linear-gradient(135deg,rgba(255,205,60,.12),transparent 60%),var(--s1)}
.ms-qa.on span{color:#ffe08a}
.ms-betbar{display:flex;align-items:center;gap:12px;padding:10px 12px;border-radius:var(--rad-l);background:linear-gradient(120deg,rgba(255,205,60,.16),rgba(255,91,97,.1)),var(--s1);box-shadow:inset 0 0 0 1px rgba(255,205,60,.4)}
.ms-betbar .ms-bpic{flex:none;width:48px;height:48px;border-radius:14px;overflow:hidden;display:flex;align-items:flex-end;justify-content:center;background:linear-gradient(#3a4772,#232a48);box-shadow:inset 0 0 0 2px var(--rc)}
.ms-betbar div{flex:1;min-width:0}
.ms-betbar em{display:block;font-style:normal;font-size:11px;font-weight:800;letter-spacing:.08em;text-transform:uppercase;color:var(--gold)}
.ms-betbar b{display:block;font-size:15px;font-weight:800;line-height:1.2}
.ms-betbar p{font-size:12px;font-weight:600;color:var(--tx2);line-height:1.3;margin-top:1px}
.ms-goal{display:flex;align-items:center;gap:12px;font-size:var(--t-foot);font-weight:700;line-height:1.35;color:var(--tx2)}
.ms-goal .ms-ico{width:32px;height:32px}
.ms-goal em{font-style:normal;font-weight:800}
/* ---------- hero tiles */
.ms-prog{height:6px;border-radius:3px;background:var(--s2);overflow:hidden;position:relative}
.ms-prog>b{display:block;height:100%;background:linear-gradient(90deg,#3fcf6c,#9ff0a8);border-radius:3px}
.ms-herohead{display:flex;flex-direction:column;gap:10px}
.ms-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:14px 10px}
.ms-sec{grid-column:1/-1;font-weight:800;font-size:var(--t-foot);text-transform:uppercase;letter-spacing:.08em;color:var(--rc);display:flex;align-items:center;gap:8px;margin-top:10px}
.ms-sec::after{content:"";flex:1;height:1px;background:var(--rc);opacity:.3}
.ms-sec small{color:var(--tx3);font-size:var(--t-cap);letter-spacing:.02em;font-variant-numeric:tabular-nums}
.ms-sec.r-mythic{color:#ff7ab8}
.ms-tile{position:relative;border:0;padding:0;background:none;font:inherit;color:inherit;cursor:pointer;display:flex;flex-direction:column;align-items:stretch;gap:6px;min-height:48px;touch-action:manipulation}
.ms-tile:active .ms-tface{transform:scale(.95)}
.ms-tface{position:relative;aspect-ratio:1;border-radius:16px;box-shadow:inset 0 0 0 2px var(--rc),0 4px 10px -4px rgba(0,0,0,.6);
  background:radial-gradient(circle at 50% 36%,rgba(255,255,255,.2),transparent 60%),linear-gradient(#3a4772,#232a48);display:flex;align-items:flex-end;justify-content:center;overflow:hidden;transition:transform .12s}
.r-rare .ms-tface{background:radial-gradient(circle at 50% 36%,rgba(255,255,255,.2),transparent 60%),linear-gradient(#a8622a,#4a2a14)}
.r-epic .ms-tface{background:radial-gradient(circle at 50% 36%,rgba(255,255,255,.2),transparent 60%),linear-gradient(#7a3fc0,#33175a)}
.r-legendary .ms-tface{background:radial-gradient(circle at 50% 36%,rgba(255,255,255,.35),transparent 60%),linear-gradient(#e0a52a,#7a4a08)}
.r-mythic .ms-tface{background:radial-gradient(circle at 50% 36%,rgba(255,255,255,.4),transparent 60%),linear-gradient(160deg,#e0368a,#5a1fb0 55%,#0f6a9a)}
.ms-tface svg{width:128%;height:128%;margin-bottom:-14%;flex:none}
.ms-tname{font-size:12px;font-weight:700;line-height:1.15;text-align:center;height:28px;overflow:hidden;-webkit-hyphens:auto;hyphens:auto;overflow-wrap:anywhere;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;color:var(--tx)}
.ms-tile.locked .ms-tface{background:linear-gradient(#1f2436,#171b2a);box-shadow:inset 0 0 0 1px var(--line2)}
.ms-tile.locked .ms-tface svg{filter:brightness(0) opacity(.55)}
.ms-tile.locked .ms-tname{color:var(--tx3)}
.ms-q{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;font-size:26px;font-weight:900;color:rgba(255,255,255,.22)}
.ms-inuse{position:absolute;left:50%;top:-8px;transform:translateX(-50%);z-index:3;background:var(--ok);color:#fff;font-size:10px;font-weight:800;letter-spacing:.06em;border-radius:8px;padding:2px 7px;white-space:nowrap;font-style:normal;box-shadow:0 0 0 2px var(--bg)}
.ms-tile.sel .ms-tface{box-shadow:inset 0 0 0 2px var(--rc),0 0 0 3px var(--ok)}
.ms-new{position:absolute;top:-7px;right:-5px;z-index:3;background:var(--bad);color:#fff;font-size:10px;font-weight:800;border-radius:8px;padding:2px 6px;font-style:normal;box-shadow:0 0 0 2px var(--bg)}
.ms-lv{display:inline-flex;align-items:baseline;gap:2px;font-style:normal;font-weight:800;font-size:10px;letter-spacing:.02em;line-height:1;color:#fff;font-variant-numeric:tabular-nums;white-space:nowrap}
.ms-lv b{font-size:13px}
.ms-tface .ms-lv{position:absolute;left:4px;bottom:4px;z-index:2;padding:3px 6px;border-radius:8px;background:rgba(10,12,22,.72)}
.ms-tface .ms-lv.hi{background:var(--rc);color:#1d1406}
.ms-tup{position:absolute;left:-6px;top:-7px;z-index:3;width:24px;height:24px;border-radius:50%;box-shadow:0 0 0 2px var(--bg)}
.ms-tup .ms-ico{width:100%;height:100%}
.ms-tsh{position:absolute;left:6px;right:6px;bottom:2px;height:4px;border-radius:2px;background:rgba(0,0,0,.55);overflow:hidden;z-index:2}
.ms-tsh b{display:block;height:100%;background:linear-gradient(90deg,#b366ff,#e2c4ff)}
.ms-tile.canlv .ms-tface{box-shadow:inset 0 0 0 2px var(--rc),0 0 0 3px rgba(63,207,108,.6)}
.ms-tile.r-mythic .ms-tface{box-shadow:inset 0 0 0 2px #ff7ab8,0 0 16px -2px rgba(255,79,160,.6)}
.ms-empty{grid-column:1/-1;display:flex;flex-direction:column;align-items:center;gap:10px;padding:32px 16px;text-align:center;color:var(--tx2);font-weight:700}
/* ---------- sheets */
.ms-sheetwrap{position:fixed;inset:0;z-index:60;display:flex;align-items:flex-end;justify-content:center;background:rgba(6,8,16,.62);-webkit-backdrop-filter:blur(3px);backdrop-filter:blur(3px);animation:ms-fade .2s}
.ms-sheet{position:relative;width:100%;max-width:480px;max-height:92%;overflow-y:auto;overscroll-behavior:contain;background:var(--s1);border-radius:26px 26px 0 0;
  padding:22px var(--sp4) calc(var(--sp5) + env(safe-area-inset-bottom));box-shadow:0 -1px 0 var(--line2),0 -20px 50px rgba(0,0,0,.5);animation:ms-up .28s cubic-bezier(.2,.9,.3,1);color:var(--tx);font-size:var(--t-body);line-height:1.35}
.ms-sheet.tall{min-height:min(88%,760px)}
.ms-sheet::before{content:"";position:absolute;left:50%;top:8px;width:38px;height:5px;margin-left:-19px;border-radius:3px;background:rgba(255,255,255,.2)}
.ms-close{position:absolute;right:8px;top:10px;width:44px;height:44px;border-radius:50%;border:0;background:none;color:var(--tx2);font-size:22px;font-weight:700;cursor:pointer;z-index:5;display:grid;place-items:center;padding:0}
.ms-close::before{content:"";position:absolute;width:32px;height:32px;border-radius:50%;background:var(--s3);z-index:-1}
.ms-close{isolation:isolate}
.ms-close:active::before{background:var(--s4)}
.ms-shtitle{font-size:var(--t-t2);font-weight:800;letter-spacing:-.015em;line-height:1.15;padding-right:44px;display:flex;align-items:center;gap:10px}
.ms-shtitle .ms-ico{width:28px;height:28px}
.ms-shsub{margin-top:6px;color:var(--tx2);font-size:var(--t-foot);font-weight:600;line-height:1.45}
.ms-shsub b{color:var(--tx)}
.ms-sheet .ms-label{margin-top:var(--sp5);margin-bottom:var(--sp2)}
.ms-dact{display:flex;gap:10px;margin-top:var(--sp4)}
.ms-dact .ms-btn{flex:1}
.ms-sheet .ms-dact{position:sticky;bottom:calc(-1*var(--sp5) - env(safe-area-inset-bottom));z-index:4;margin:var(--sp4) calc(-1*var(--sp4)) calc(-1*var(--sp5) - env(safe-area-inset-bottom));
  padding:var(--sp3) var(--sp4) calc(var(--sp3) + env(safe-area-inset-bottom));background:linear-gradient(rgba(28,32,51,0),rgba(28,32,51,.96) 22%,var(--s1));flex-direction:column;gap:8px}
.ms-dact .ms-hint{margin:0}
/* ---------- list rows */
.ms-list{display:flex;flex-direction:column}
.ms-setrow{display:flex;justify-content:space-between;align-items:center;min-height:44px;padding:0 2px;border-top:1px solid var(--line);font-size:var(--t-body);color:var(--tx2)}
.ms-setrow:first-child{border-top:0}.ms-setrow b{color:var(--tx);font-variant-numeric:tabular-nums;font-weight:800}
.ms-setfoot{text-align:center;color:var(--tx3);font-size:var(--t-cap);font-weight:600;margin:var(--sp5) 0 0;line-height:1.5}
.ms-danger p{margin:0 0 var(--sp3);font-size:var(--t-foot);color:var(--tx2);line-height:1.45}
.ms-danger .ms-btn{width:100%}
.ms-code p{margin:0 0 var(--sp3);font-size:var(--t-foot);font-weight:600;color:var(--tx2);line-height:1.45}
.ms-coderow{display:flex;gap:8px}
.ms-codein{flex:1;min-width:0;min-height:48px;border-radius:12px;border:0;box-shadow:inset 0 0 0 1px var(--line2);background:var(--bg);color:var(--tx);font:inherit;font-size:16px;font-weight:800;letter-spacing:.1em;text-transform:uppercase;padding:0 14px;-webkit-user-select:text;user-select:text}
.ms-codein::placeholder{color:var(--tx3);letter-spacing:.04em;text-transform:none;font-weight:700}
.ms-codein:focus{outline:none;box-shadow:inset 0 0 0 2px var(--gold)}
.ms-coderow .ms-btn{min-height:48px;padding:0 18px;white-space:nowrap}
.ms-codemsg{min-height:20px;margin-top:10px;font-weight:700;font-size:var(--t-foot);line-height:1.4}
.ms-codemsg.good{color:#8ff0ae}.ms-codemsg.bad{color:#ff9a9d}
/* ---------- hero detail */
.ms-dhead{position:relative;display:flex;gap:14px;align-items:center;margin:-2px 0 0;padding-right:36px}
.ms-dpic{width:112px;height:112px;flex:none;position:relative;border-radius:24px;box-shadow:inset 0 0 0 2.5px var(--rc),0 10px 24px -10px rgba(0,0,0,.7);
  background:radial-gradient(circle at 50% 40%,rgba(255,255,255,.22),transparent 62%),linear-gradient(#3a4772,#232a48);display:flex;align-items:flex-end;justify-content:center;overflow:hidden}
.r-rare .ms-dpic{background:radial-gradient(circle at 50% 40%,rgba(255,255,255,.22),transparent 62%),linear-gradient(#a8622a,#4a2a14)}
.r-epic .ms-dpic{background:radial-gradient(circle at 50% 40%,rgba(255,255,255,.22),transparent 62%),linear-gradient(#7a3fc0,#33175a)}
.r-legendary .ms-dpic{background:radial-gradient(circle at 50% 40%,rgba(255,255,255,.4),transparent 62%),linear-gradient(#e0a52a,#7a4a08)}
.r-mythic .ms-dpic{background:radial-gradient(circle at 50% 40%,rgba(255,255,255,.45),transparent 62%),linear-gradient(160deg,#e0368a,#5a1fb0 55%,#0f6a9a)}
.ms-dpic svg{width:135%;height:135%;margin-bottom:-16%;flex:none}
.ms-dpic.locked svg{filter:brightness(0) opacity(.6)}
.ms-dinfo{flex:1;min-width:0;display:flex;flex-direction:column;gap:6px}
.ms-dname{font-size:clamp(20px,5.8vw,24px);font-weight:800;line-height:1.1;letter-spacing:-.015em}
.ms-fr{font-size:var(--t-foot);font-weight:600;color:var(--tx3)}
.ms-quip{margin-top:var(--sp3);font-style:italic;font-size:var(--t-foot);font-weight:600;color:var(--tx2);line-height:1.45;padding-left:12px;border-left:3px solid var(--rc)}
.ms-why{margin-top:var(--sp4);padding:var(--sp4);border-radius:var(--rad-l);background:linear-gradient(150deg,color-mix(in srgb,var(--rc) 16%,transparent),transparent 55%),var(--s2);box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--rc) 35%,transparent)}
.ms-why h4{margin:0;font-size:var(--t-cap);letter-spacing:.08em;text-transform:uppercase;color:var(--rc);font-weight:800;display:flex;align-items:center}
.ms-why h4 small{margin-left:auto;color:var(--tx2);letter-spacing:.02em;text-transform:none;font-size:var(--t-cap)}
.ms-why p{margin:6px 0 var(--sp3);font-size:var(--t-body);font-weight:700;line-height:1.4;color:var(--tx)}
.ms-rates{display:grid;grid-template-columns:52px 1fr 30px;gap:9px 10px;align-items:center}
.ms-rates span{font-size:var(--t-foot);font-weight:700;color:var(--tx2)}
.ms-rates i{position:relative;display:block;height:8px;border-radius:4px;background:rgba(0,0,0,.35);overflow:hidden}
.ms-rates i b{position:absolute;left:0;top:0;bottom:0;border-radius:4px;background:var(--rc)}
.r-mythic .ms-rates i b{background:linear-gradient(90deg,#ff4f9a,#8a3cff,#2fd6ff)}
.ms-rates em{font-style:normal;text-align:right;font-weight:800;font-size:var(--t-foot);font-variant-numeric:tabular-nums}
.ms-rnote2{margin-top:var(--sp3);font-size:var(--t-cap);color:var(--tx3);font-weight:600;line-height:1.4}
.ms-stats{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;margin-top:var(--sp3)}
.ms-stat{background:var(--s2);border-radius:var(--rad-m);box-shadow:inset 0 0 0 1px var(--line);padding:10px 10px 9px;min-width:0}
.ms-stat small{display:block;font-size:11px;font-weight:800;letter-spacing:.06em;text-transform:uppercase;color:var(--tx3);white-space:nowrap}
.ms-stat b{display:block;font-size:19px;font-weight:800;font-variant-numeric:tabular-nums;margin-top:2px;line-height:1.15;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ms-stat b i{font-style:normal;font-size:12px;color:#8ff0ae;margin-left:3px}
.ms-stat.wide{grid-column:1/-1}
.ms-bon{display:flex;flex-wrap:wrap;gap:6px;margin-top:3px}
.ms-bon span{background:rgba(63,207,108,.14);color:#9ff0b6;border-radius:10px;padding:3px 9px;font-weight:800;font-size:13px}
.ms-card2{margin-top:var(--sp3);background:var(--s2);border-radius:var(--rad-l);box-shadow:inset 0 0 0 1px var(--line);padding:var(--sp4)}
.ms-card2 h4{margin:0 0 10px;font-size:var(--t-cap);letter-spacing:.08em;text-transform:uppercase;color:var(--tx3);font-weight:800;display:flex;align-items:center;gap:6px}
.ms-card2 h4 small{margin-left:auto;letter-spacing:.02em;text-transform:none;color:var(--tx2);font-size:var(--t-cap)}
.ms-wrow{display:flex;gap:12px;align-items:center}
.ms-wrow b{font-size:var(--t-head);font-weight:800;display:block;line-height:1.2}
.ms-wrow p{font-size:var(--t-foot);line-height:1.4;color:var(--tx2);margin-top:2px;font-weight:600}
.ms-wbox{display:flex;align-items:center;justify-content:center;border-radius:14px;background:radial-gradient(circle at 50% 35%,#4a5888,#1e2438 75%);box-shadow:inset 0 0 0 1px var(--line2);overflow:visible}
.ms-wbox svg{width:84%!important;height:84%!important}
.ms-wrow .ms-wbox{width:52px;height:52px;flex:none}
.ms-wbox.sm{width:36px;height:36px;flex:none;border-radius:10px}
.ms-evorow{display:flex;align-items:center;gap:12px;margin-top:12px;padding-top:12px;border-top:1px solid var(--line);font-size:var(--t-foot);color:var(--tx2);line-height:1.35;font-weight:600}
.ms-evorow b{color:#ffd66b}.ms-evorow small{display:block;color:var(--tx3);font-size:var(--t-cap);margin-top:1px}
.ms-superbox h4{color:var(--sc)}
.ms-superbox h4 .ms-ico{width:14px;height:14px}
.ms-supic{width:52px;height:52px;flex:none;border-radius:50%;display:flex;align-items:center;justify-content:center;background:radial-gradient(circle,color-mix(in srgb,var(--sc) 45%,transparent),transparent 70%)}
.ms-supic svg{width:48px!important;height:48px!important}
.ms-lvhead{display:flex;align-items:center;gap:12px}
.ms-lvn{flex:none;width:52px;height:52px;border-radius:16px;background:linear-gradient(160deg,var(--rc),color-mix(in srgb,var(--rc) 35%,#000));display:flex;flex-direction:column;align-items:center;justify-content:center;font-weight:800;line-height:1;color:#fff;text-shadow:0 1px 2px rgba(0,0,0,.5)}
.ms-lvn small{font-size:10px;letter-spacing:.1em;opacity:.9}
.ms-lvn b{font-size:22px;font-variant-numeric:tabular-nums}
.ms-lvmid{flex:1;min-width:0}
.ms-shrow{display:flex;align-items:center;justify-content:space-between;font-size:var(--t-cap);font-weight:800;color:#dcc6ff;letter-spacing:.04em;text-transform:uppercase}
.ms-shrow span{display:inline-flex;align-items:center;gap:4px}
.ms-shrow .ms-ico{width:15px;height:15px}
.ms-shrow em{font-style:normal;font-variant-numeric:tabular-nums;color:var(--tx);text-transform:none;font-size:var(--t-foot)}
.ms-shbar{position:relative;height:8px;margin-top:6px;border-radius:4px;background:rgba(0,0,0,.35);overflow:hidden}
.ms-shbar b{position:absolute;left:0;top:0;bottom:0;border-radius:4px;background:linear-gradient(90deg,#9a4ff0,#e2c4ff);transition:width .6s cubic-bezier(.2,1,.4,1)}
.ms-shbar.full b{background:linear-gradient(90deg,#25b056,#8ff0ae)}
.ms-lvnext{margin-top:6px;font-size:var(--t-foot);font-weight:600;color:var(--tx2);line-height:1.35}
.ms-lvnext b{color:#9ff0b6}.ms-lvnext i{font-style:normal;color:var(--tx3)}
.ms-lvbtn{width:100%;margin-top:var(--sp3)}
.ms-lvwhy{text-align:center;font-size:var(--t-cap);font-weight:700;color:var(--tx3);margin-top:8px;line-height:1.4}
.ms-lvmax{margin-top:10px;text-align:center;font-weight:800;color:var(--gold);letter-spacing:.08em;text-transform:uppercase;font-size:var(--t-foot)}
.ms-lvbox{position:relative;overflow:hidden}
.ms-lvrib{position:absolute;left:50%;top:50%;z-index:4;transform:translate(-50%,-50%);font-weight:900;font-size:28px;color:var(--gold);-webkit-text-stroke:1px #3a1c00;text-shadow:0 3px 0 #000;white-space:nowrap;pointer-events:none;animation:ms-rib 1.3s cubic-bezier(.2,1.3,.4,1) both}
.ms-lvbox.pop .ms-lvn{animation:ms-pop .55s cubic-bezier(.2,1.4,.4,1)}
/* ---------- missions */
.ms-mis .ms-h{margin-bottom:4px}
.ms-mready{background:var(--bad);color:#fff;font-size:11px;font-weight:800;letter-spacing:.02em;border-radius:9px;padding:2px 8px}
.ms-mrow{display:grid;grid-template-columns:36px 1fr auto;align-items:center;gap:4px 12px;padding:10px 0;border-top:1px solid var(--line)}
.ms-mrow:first-of-type{border-top:0}
.ms-mic{width:36px;height:36px;border-radius:11px;background:var(--s2);display:flex;align-items:center;justify-content:center;color:var(--gold)}
.ms-mic .ms-ico{width:22px;height:22px}
.ms-mt{min-width:0}
.ms-mt b{display:block;font-size:14px;line-height:1.25;font-weight:700}
.ms-mprog{display:flex;align-items:center;gap:8px;margin-top:6px}
.ms-mprog>span{flex:none;font-size:11px;font-weight:700;font-variant-numeric:tabular-nums;color:var(--tx3)}
.ms-mbar{position:relative;flex:1;height:6px;border-radius:3px;background:var(--s3);overflow:hidden}
.ms-mbar>i{position:absolute;left:0;top:0;bottom:0;border-radius:3px;background:linear-gradient(90deg,#3b7cf0,#7fb8ff);transition:width .7s cubic-bezier(.2,1,.4,1)}
.ms-mrow.done .ms-mbar>i{background:linear-gradient(90deg,#25b056,#8ff0ae)}
.ms-mrow.claimed{opacity:.5}
.ms-mrow.claimed .ms-mt b{text-decoration:line-through;text-decoration-color:rgba(255,255,255,.4)}
.ms-rew{display:inline-flex;align-items:center;justify-content:center;gap:4px;font-weight:800;font-size:14px;color:#ffe08a;font-variant-numeric:tabular-nums;background:var(--s2);border-radius:10px;padding:0 8px;height:32px;min-width:64px}
.ms-rew .ms-ico{width:16px;height:16px}
.ms-rew.got{color:#8ff0ae}
.ms-claim{min-height:44px!important;min-width:72px;padding:2px 10px!important;font-size:14px!important;flex-direction:column;gap:0!important;line-height:1.1;border-radius:12px!important}
.ms-claim small{display:inline-flex;align-items:center;gap:2px;font-size:12px;letter-spacing:0;opacity:.9}
.ms-claim small .ms-ico{width:12px;height:12px}
.ms-mbonus{display:flex;align-items:center;gap:12px;margin-top:8px;padding:10px 12px;border-radius:var(--rad-m);background:rgba(255,205,60,.07);box-shadow:inset 0 0 0 1px rgba(255,205,60,.25)}
.ms-mbonus>.ms-ico{width:30px;height:30px;flex:none}
.ms-mbonus div{flex:1;min-width:0;font-size:var(--t-cap);font-weight:700;line-height:1.3;color:var(--tx2)}
.ms-mbonus div b{display:block;font-size:14px;color:#ffe08a}
.ms-mbonus .ms-dots{display:flex;gap:4px;margin-top:5px}
.ms-mbonus .ms-dots i{width:18px;height:5px;border-radius:3px;background:var(--s3)}
.ms-mbonus .ms-dots i.on{background:var(--gold)}
.ms-mbonus.ready{background:rgba(255,205,60,.15);box-shadow:inset 0 0 0 1.5px var(--gold)}
.ms-mbonus.got{background:rgba(63,207,108,.1);box-shadow:inset 0 0 0 1px rgba(63,207,108,.4)}
.ms-mall{display:flex;align-items:center;gap:12px;margin-top:8px;font-size:var(--t-foot);font-weight:600;color:var(--tx2);line-height:1.35}
.ms-mall>.ms-ico{width:34px;height:34px;flex:none;padding:7px;border-radius:50%;background:var(--ok);color:#fff}
.ms-mall b{display:block;color:var(--tx);font-size:15px}
.ms-mfoot{font-size:var(--t-cap);color:var(--tx3);font-weight:600;margin-top:8px;text-align:right}
.ms-flyc{position:fixed;z-index:90;left:0;top:0;width:26px;height:26px;margin:-13px 0 0 -13px;pointer-events:none;transition:transform .75s cubic-bezier(.5,-0.35,.7,.6),opacity .25s .6s}
.ms-flyc .ms-ico{width:100%;height:100%}
.ms-flyc.tk{width:40px;height:40px;margin:-20px 0 0 -20px;transition:transform .9s cubic-bezier(.4,-0.3,.6,1),opacity .3s .8s}
.ms-flyt{position:fixed;z-index:91;pointer-events:none;white-space:nowrap;font:900 22px var(--font,system-ui);color:#ffe08a;-webkit-text-stroke:1px #3a1c00;text-shadow:0 2px 0 #000;transform:translate(-50%,-50%);animation:ms-rise 1s ease-out both}
/* ---------- summon */
.ms-portalbox{position:relative;border-radius:var(--rad-xl);overflow:hidden;box-shadow:var(--e2),inset 0 0 0 1px rgba(255,255,255,.1);padding:var(--sp4) var(--sp4) var(--sp4);text-align:center;isolation:isolate;
  background:radial-gradient(circle at 50% 38%,#5a2aa8,#1d0f3a 72%)}
.ms-portalbox::before{content:"";position:absolute;inset:0;z-index:-1;background:repeating-conic-gradient(from 0deg at 50% 38%,rgba(255,255,255,.04) 0 10deg,transparent 10deg 20deg)}
.ms-portalbox .ms-h{justify-content:center;font-size:var(--t-cap);letter-spacing:.14em;text-transform:uppercase;color:#e2d4ff}
.ms-portal{position:relative;width:188px;height:188px;margin:18px auto 20px}
.ms-portal .ms-arch{position:absolute;inset:0;border-radius:50%;background:conic-gradient(#8a6a4a 0 10%,#6a4e34 10% 20%,#8a6a4a 20% 30%,#6a4e34 30% 40%,#8a6a4a 40% 50%,#6a4e34 50% 60%,#8a6a4a 60% 70%,#6a4e34 70% 80%,#8a6a4a 80% 90%,#6a4e34 90%);border:5px solid #141414;box-shadow:0 8px 0 rgba(0,0,0,.4)}
.ms-portal .ms-swirl{position:absolute;inset:20px;border-radius:50%;border:4px solid #141414;overflow:hidden;background:conic-gradient(from 0deg,var(--pc1,#b366ff),var(--pc2,#3fd2ff),var(--pc1,#b366ff),var(--pc2,#3fd2ff),var(--pc1,#b366ff))}
.ms-portal .ms-swirl::after{content:"";position:absolute;inset:0;border-radius:50%;background:radial-gradient(circle,#fff 0,rgba(255,255,255,.66) 14%,transparent 52%),repeating-radial-gradient(circle,transparent 0 9px,rgba(0,0,0,.19) 9px 14px)}
.ms-portal .ms-gemst{position:absolute;width:22px;height:22px;border-radius:6px;transform:rotate(45deg);background:#ffd34d;border:3px solid #141414}
.ms-portal .ms-peek{position:absolute;left:50%;top:50%;width:92px;height:92px;margin:-50px 0 0 -46px;z-index:2;filter:brightness(0) opacity(.5)}
.ms-portal .ms-peek svg{width:100%;height:100%}
.ms-sumbtns{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-top:var(--sp3)}
.ms-sumbtns .ms-btn{flex-direction:column;gap:5px;min-height:84px;font-size:17px;line-height:1;white-space:nowrap;padding:8px 6px}
.ms-sumbtns .ms-btn small{font-size:11px;font-weight:700;opacity:.85}
.ms-sumbtns .ms-btn.tk{--bb:linear-gradient(#ffdc5e,#ffb526);--bs:#b77400;color:var(--gold-ink)}
.ms-odds{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:6px;margin-top:var(--sp3)}
.ms-odd{min-width:0;overflow:hidden;border-radius:12px;background:var(--s2);box-shadow:inset 0 -3px 0 var(--rc);padding:8px 2px 9px;text-align:center;font-weight:800}
.ms-odd b{display:block;font-size:clamp(12.5px,3.7vw,15px);color:var(--rc);white-space:nowrap;font-variant-numeric:tabular-nums}
.ms-odd.r-mythic b{color:#ff7ab8}
.ms-odd span{display:block;font-size:clamp(8.5px,2.55vw,10px);text-transform:uppercase;letter-spacing:0;color:var(--tx2);white-space:nowrap;margin-top:1px}
.ms-odd small{display:flex;align-items:center;justify-content:center;gap:1px;font-size:11px;color:#dcc6ff;margin-top:4px}
.ms-odd small .ms-ico{width:13px;height:13px}
.ms-mile{display:flex;align-items:center;gap:12px;min-height:52px;padding:8px 0;border-top:1px solid var(--line);font-weight:700;font-size:14px;line-height:1.3}
.ms-mile:first-of-type{border-top:0}
.ms-mile .ms-mi{width:38px;height:38px;flex:none;border-radius:11px;background:var(--s2);box-shadow:inset 0 0 0 1.5px var(--rc);display:flex;align-items:flex-end;justify-content:center;overflow:hidden}
.ms-mile .ms-mi svg{width:135%;height:135%;flex:none;margin-top:12%}
.ms-mile .ms-mi .ms-ico{width:22px;height:22px;align-self:center}
.ms-mile span{flex:1}
.ms-mile em{font-style:normal;font-weight:800;color:var(--rc);font-size:var(--t-cap);text-transform:uppercase;letter-spacing:.05em}
.ms-mile.done{opacity:.55}.ms-mile.done em{color:#8ff0ae}
/* summon reveal overlay */
.ms-sumscr{position:fixed;inset:0;z-index:70;display:flex;flex-direction:column;align-items:center;justify-content:center;overflow:hidden;cursor:pointer;
  background:radial-gradient(circle at 50% 45%,#3a1d6a,#0d0a1a 72%);color:var(--tx);animation:ms-fade .2s}
.ms-sumscr .ms-rays{position:absolute;left:50%;top:44%;width:900px;height:900px;margin:-450px 0 0 -450px;border-radius:50%;opacity:0;transition:opacity .5s;
  background:repeating-conic-gradient(var(--glow,#fff) 0 8deg,transparent 8deg 22deg);-webkit-mask:radial-gradient(circle,#000 0,transparent 60%);mask:radial-gradient(circle,#000 0,transparent 60%)}
.ms-sumscr.reveal .ms-rays{opacity:.3}
.ms-sumscr .ms-portal{transition:transform .5s,opacity .4s}
.ms-sumscr.charge .ms-portal{transform:scale(1.15)}
.ms-sumscr.reveal .ms-portal{position:absolute;transform:scale(.2);opacity:0}
.ms-sumscr .ms-portal .ms-swirl{transition:background .4s}
.ms-sumcount{position:absolute;top:calc(14px + env(safe-area-inset-top));left:16px;font-weight:800;font-size:15px;border-radius:12px;padding:0 12px;height:36px;display:flex;align-items:center;background:rgba(0,0,0,.5)}
.ms-skip{position:absolute!important;top:calc(10px + env(safe-area-inset-top));right:12px}
.ms-reveal{position:relative;display:none;flex-direction:column;align-items:center;gap:6px;z-index:2;padding:0 16px;text-align:center}
.ms-sumscr.reveal .ms-reveal{display:flex}
.ms-rpic{position:relative;width:216px;height:216px;border-radius:34px;box-shadow:inset 0 0 0 4px var(--glow),0 0 48px var(--glow);background:radial-gradient(circle at 50% 40%,rgba(255,255,255,.4),transparent 62%),linear-gradient(#3a4772,#232a48);
  display:flex;align-items:flex-end;justify-content:center;overflow:visible}
.ms-rpic .ms-fr-in svg{filter:brightness(0);transition:filter .6s .35s}
.ms-sumscr.lit .ms-rpic .ms-fr-in svg{filter:none}
.r-rare .ms-rpic{background:radial-gradient(circle at 50% 40%,rgba(255,255,255,.4),transparent 62%),linear-gradient(#a8622a,#4a2a14)}.r-epic .ms-rpic{background:radial-gradient(circle at 50% 40%,rgba(255,255,255,.4),transparent 62%),linear-gradient(#7a3fc0,#33175a)}.r-legendary .ms-rpic{background:radial-gradient(circle at 50% 40%,rgba(255,255,255,.5),transparent 62%),linear-gradient(#e0a52a,#7a4a08)}.r-mythic .ms-rpic{background:radial-gradient(circle at 50% 40%,rgba(255,255,255,.55),transparent 62%),linear-gradient(160deg,#e0368a,#5a1fb0 55%,#0f6a9a)}
.ms-rpic.fly{animation:ms-fly .55s cubic-bezier(.2,1.3,.4,1) both}
.ms-rrar{font-weight:800;text-transform:uppercase;letter-spacing:.16em;color:var(--glow);font-size:15px;margin-top:12px;opacity:0;transition:opacity .3s .6s}
.ms-rname{font-size:28px;font-weight:800;line-height:1.1;max-width:340px;opacity:0;transition:opacity .3s .7s}
.ms-rfr{font-size:14px;font-weight:600;color:var(--tx2);opacity:0;transition:opacity .3s .75s}
.ms-sumscr.lit .ms-rrar,.ms-sumscr.lit .ms-rname,.ms-sumscr.lit .ms-rfr,.ms-sumscr.lit .ms-rnote{opacity:1}
.ms-newbig{position:absolute;left:-14px;top:-12px;z-index:3;background:var(--bad);color:#fff;font-weight:900;font-size:18px;border-radius:12px;padding:4px 12px;transform:rotate(-12deg);box-shadow:0 4px 10px rgba(0,0,0,.5);opacity:0;font-style:normal}
.ms-sumscr.lit .ms-newbig{opacity:1;animation:ms-stamp .45s .7s both}
.ms-rnote{margin-top:6px;display:flex;align-items:center;gap:8px;font-weight:800;font-size:16px;background:rgba(0,0,0,.45);border-radius:14px;padding:8px 14px;opacity:0;transition:opacity .3s .9s}
.ms-rnote .ms-ico{width:22px;height:22px}
.ms-rnote.dup{color:#ffe08a;flex-direction:column;gap:6px;padding:10px 14px 12px}
.ms-rnote .ms-rn1{display:flex;align-items:center;gap:8px;flex-wrap:wrap;justify-content:center}
.ms-rnote .ms-rn1 span{display:inline-flex;align-items:center;gap:3px}
.ms-rnote .ms-rn1 .sh{color:#e2c4ff}
.ms-rnote .ms-shbar{width:220px;margin-top:0;height:16px;border-radius:8px}
.ms-rnote .ms-shbar span{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;font-size:11px;color:#fff;text-shadow:0 1px 0 #000}
.ms-rnote .ms-rn2{font-size:14px;color:#8ff0ae;display:flex;align-items:center;gap:5px}
.ms-tapmsg{position:absolute;bottom:calc(28px + env(safe-area-inset-bottom));left:0;right:0;text-align:center;font-weight:800;font-size:14px;letter-spacing:.12em;text-transform:uppercase;color:#fff;opacity:.75}
.ms-sumgrid{position:relative;z-index:2;width:100%;max-width:440px;padding:16px;display:flex;flex-direction:column;gap:14px;cursor:default;max-height:100%;overflow-y:auto}
.ms-sumgrid .ms-grid{grid-template-columns:repeat(5,minmax(0,1fr));gap:16px 8px}
.ms-sumgrid .ms-tile{animation:ms-fly .4s both;cursor:default}
.ms-sumgrid .ms-tname{font-size:11px}
.ms-dupg{position:absolute;left:50%;bottom:30px;transform:translateX(-50%);background:#141414;color:#ffe08a;font-weight:800;font-size:11px;padding:1px 6px;border-radius:9px;white-space:nowrap;z-index:3;font-style:normal;box-shadow:inset 0 0 0 1.5px #ffe08a}
.ms-dupg .ms-ico{width:11px;height:11px;vertical-align:-1px;margin-left:1px}
.ms-dupg.sh{color:#e2c4ff;box-shadow:inset 0 0 0 1.5px #b366ff}
/* ---------- upgrades */
.ms-urow{display:flex;gap:12px;align-items:center;padding:12px 0;border-top:1px solid var(--line)}
.ms-urow:first-child{border-top:0;padding-top:2px}.ms-urow:last-child{padding-bottom:2px}
.ms-uic{width:46px;height:46px;flex:none}.ms-uic svg{width:100%;height:100%}
.ms-ut{flex:1;min-width:0}
.ms-ut b{display:block;font-size:var(--t-body);font-weight:800;line-height:1.2}
.ms-ut p{font-size:var(--t-cap);color:var(--tx3);line-height:1.3;margin:2px 0 5px;font-weight:600}
.ms-uv{font-size:var(--t-cap);font-weight:800;color:#9ff0b6;white-space:nowrap}
.ms-uv i{font-style:normal;color:var(--tx3)}
.ms-pips{display:flex;gap:3px;margin-top:6px}
.ms-pips i{width:16px;height:5px;border-radius:3px;background:var(--s3)}
.ms-pips i.on{background:var(--gold)}
.ms-urow .ms-btn{width:86px;flex:none;font-size:15px;padding:4px 8px;flex-direction:column;gap:2px;min-height:52px}
.ms-urow .ms-btn small{font-size:10px;letter-spacing:.06em;text-transform:uppercase;opacity:.85}
.ms-urow.pop .ms-uic{animation:ms-pop .5s}
/* ---------- stages */
.ms-stagebox{position:relative;border-radius:var(--rad-l);overflow:hidden;box-shadow:var(--e1),inset 0 0 0 1px var(--line);background:var(--s1)}
.ms-stagebox.sel{box-shadow:var(--e1),0 0 0 2px var(--ok)}
.ms-stagecard{position:relative;display:block;width:100%;height:156px;border:0;overflow:hidden;isolation:isolate;padding:0;font:inherit;color:inherit;text-align:left;cursor:pointer;background:#222}
.ms-stagecard::after{content:"";position:absolute;inset:0;z-index:-1;background:linear-gradient(90deg,rgba(0,0,0,.8),rgba(0,0,0,.35) 55%,transparent)}
.ms-stagecard:active{filter:brightness(1.08)}
.ms-stagecard.locked{cursor:default}
.ms-stagecard.locked canvas{filter:grayscale(.75) brightness(.45)}
.ms-stagecard.locked .ms-sci p{display:none}
.ms-sci{position:absolute;inset:0;padding:14px 16px;display:flex;flex-direction:column;gap:3px}
.ms-num{font-size:11px;font-weight:800;letter-spacing:.12em;text-transform:uppercase;color:var(--gold)}
.ms-sci b{font-size:20px;font-weight:800;line-height:1.1;text-shadow:0 2px 4px rgba(0,0,0,.6);max-width:66%}
.ms-sci p{font-size:var(--t-foot);font-weight:600;color:#e8e4da;text-shadow:0 1px 2px rgba(0,0,0,.7);max-width:60%;line-height:1.3;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.ms-diff{display:flex;gap:1px;color:#ff6a5a;margin-top:auto}
.ms-diff .ms-ico{width:16px;height:16px}.ms-diff .off{opacity:.25}
.ms-scbest{position:absolute;right:12px;bottom:12px;display:flex;flex-direction:column;align-items:flex-end;gap:6px}
.ms-scbest span{display:flex;align-items:center;gap:5px;background:rgba(10,12,22,.72);border-radius:10px;padding:4px 9px;font-weight:800;font-size:13px;font-variant-numeric:tabular-nums}
.ms-scbest span .ms-ico{width:16px;height:16px}
.ms-scbest .clr{background:var(--ok);color:#fff}
.ms-scbest .rw{color:#ffe08a;font-size:12px}
.ms-sclock{position:absolute;right:12px;top:50%;transform:translateY(-50%);width:124px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;font-weight:700;font-size:var(--t-cap);line-height:1.3;color:var(--tx);text-align:center;padding:10px 8px;z-index:2;background:rgba(10,12,22,.75);border-radius:14px;box-shadow:inset 0 0 0 1px var(--line2)}
.ms-sclock .ms-ico{width:30px;height:30px}
.ms-selbadge{position:absolute;right:12px;top:12px;background:var(--ok);color:#fff;font-weight:800;font-size:11px;letter-spacing:.06em;border-radius:9px;padding:3px 9px;text-transform:uppercase}
.ms-scx{display:flex;align-items:center;gap:12px;width:100%;min-height:60px;padding:8px 12px;background:var(--s1);border:0;border-top:1px solid var(--line);font:inherit;color:inherit;text-align:left;cursor:pointer}
.ms-scx:active{background:var(--s2)}
.ms-scx:focus-visible{outline:3px solid #fff;outline-offset:-3px}
.ms-sxg{display:flex;flex-direction:column;gap:3px;min-width:0}
.ms-sxg em{font-style:normal;font-size:10px;font-weight:800;letter-spacing:.1em;text-transform:uppercase;color:var(--tx3)}
.ms-sxg>div{display:flex;gap:4px;align-items:center}
.ms-sxb{width:32px;height:32px;border-radius:50%;overflow:hidden;background:#3b2140;box-shadow:inset 0 0 0 2px #c27bff;display:flex;align-items:flex-end;justify-content:center;flex:none}
.ms-sxb.fin{box-shadow:inset 0 0 0 2px #ffb347;background:#4a2a10}
.ms-sxl{position:relative;width:28px;height:28px;display:flex;align-items:center;justify-content:center;border-radius:8px;background:rgba(255,255,255,.07);flex:none}
.ms-sxl svg{width:24px;height:24px}
.ms-sxq{display:flex;width:100%;height:100%;align-items:center;justify-content:center;font-size:14px;color:var(--tx3)}
.ms-sxc{margin-left:auto;display:flex;align-items:center;gap:4px;background:var(--s2);border-radius:10px;padding:5px 9px;font-weight:800;font-size:14px;color:#ffe08a;flex:none;font-variant-numeric:tabular-nums}
.ms-sxc .ms-ico{width:17px;height:17px}
.ms-sxc.all{background:var(--ok);color:#fff}
.ms-stagebox.locked .ms-sxb .ms-fr-in svg{filter:brightness(0) opacity(.7)}
.ms-chh{margin:var(--sp5) 2px var(--sp2);font-size:var(--t-foot);font-weight:800;letter-spacing:.07em;text-transform:uppercase;color:var(--tx3)}
.ms-chh small{display:block;font-size:var(--t-cap);letter-spacing:0;text-transform:none;color:var(--tx3);font-weight:600;margin-top:2px}
.ms-chbosses{display:flex;flex-direction:column;gap:8px}
.ms-chboss,.ms-chloot{display:flex;align-items:center;gap:12px}
.ms-chboss .ms-sxb{width:44px;height:44px}
.ms-chboss em{display:block;font-style:normal;font-size:var(--t-cap);font-weight:700;color:var(--tx3)}
.ms-chboss b{font-weight:800}
.ms-chloot{padding:6px 0;border-top:1px solid var(--line)}.ms-chloot:first-child{border-top:0}
.ms-chloot .ms-sxl{width:40px;height:40px;border-radius:11px}.ms-chloot .ms-sxl svg{width:32px;height:32px}
.ms-chloot b{font-weight:800;font-size:14px}
.ms-chloot p{margin:1px 0 0;font-size:var(--t-cap);font-weight:600;color:var(--tx2);line-height:1.35}
.ms-chloot.lk p{color:#ffc27a}
.ms-chlist{display:flex;flex-direction:column;gap:8px}
.ms-chrow{display:flex;gap:12px;align-items:flex-start;background:var(--s2);border-radius:var(--rad-m);box-shadow:inset 0 0 0 1px var(--line);padding:12px}
.ms-chrow.done{background:rgba(63,207,108,.1);box-shadow:inset 0 0 0 1px rgba(63,207,108,.4)}
.ms-chchk{flex:none;width:30px;height:30px;border-radius:50%;background:var(--s3);display:flex;align-items:center;justify-content:center}
.ms-chchk .ms-ico{width:18px;height:18px}
.ms-chrow.done .ms-chchk{background:var(--ok)}
.ms-chrow b{font-weight:800}
.ms-chrow p{margin:2px 0 6px;font-size:var(--t-foot);font-weight:600;color:var(--tx2);line-height:1.35}
.ms-chrw{display:inline-flex;align-items:center;gap:5px;font-size:var(--t-cap);font-weight:800;color:#ffe08a;background:rgba(0,0,0,.3);border-radius:10px;padding:3px 9px 3px 5px}
.ms-chrw svg{width:18px;height:18px;flex:none}
/* ---------- arcade */
.ms-slot,.ms-scr{position:relative;border-radius:var(--rad-xl);box-shadow:var(--e2),inset 0 0 0 1px rgba(255,255,255,.14);padding:var(--sp4);background:linear-gradient(#e2364f,#a3162e);display:flex;flex-direction:column;gap:12px}
.ms-scr{background:linear-gradient(#2d8a5a,#17583a)}
.ms-slot.won,.ms-card.won{box-shadow:0 0 0 3px rgba(255,211,77,.6),var(--e2)}
.ms-slot.jp,.ms-card.jp{box-shadow:0 0 0 4px #ffd34d,0 0 28px rgba(255,211,77,.5)}
.ms-slottop{display:flex;align-items:baseline;justify-content:space-between;gap:8px;color:#fff}
.ms-slottop b{font-size:19px;font-weight:900;letter-spacing:.04em;white-space:nowrap}
.ms-slottop span{font-size:11px;text-align:right;font-weight:800;color:#ffe08a;text-transform:uppercase;letter-spacing:.06em}
.ms-reels{position:relative;display:grid;grid-template-columns:repeat(3,1fr);gap:8px;background:rgba(0,0,0,.45);border-radius:16px;padding:8px}
.ms-reel{height:86px;overflow:hidden;border-radius:11px;background:linear-gradient(#d8dde8,#fff 30%,#fff 70%,#d8dde8)}
.ms-strip{will-change:transform}
.ms-sym{height:86px;display:flex;align-items:center;justify-content:center}
.ms-sym svg,.ms-sym .ms-ico{width:56px;height:56px}
.ms-payline{position:absolute;left:4px;right:4px;top:50%;height:3px;margin-top:-1.5px;background:rgba(255,79,109,.4);pointer-events:none;border-radius:2px}
.ms-slotmsg{min-height:20px;text-align:center;font-weight:800;font-size:14px;color:#fff}
.ms-slotbtns{display:flex;gap:8px}
.ms-slotbtns .ms-btn[hidden]{display:none}
.ms-slotbtns .ms-btn{flex:1;min-height:52px;white-space:nowrap;padding-left:10px;padding-right:10px}
.ms-card{border-radius:16px;background:#fff4d6;padding:8px;min-height:120px}
.ms-cardempty{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;min-height:110px;color:#5b4a2a;font-weight:700;text-align:center;font-size:14px;padding:0 12px}
.ms-cardempty .ms-ico{width:36px;height:36px}
.ms-cells{display:grid;grid-template-columns:repeat(3,1fr);gap:6px}
.ms-cell{position:relative;height:72px;border-radius:10px;background:#fff;box-shadow:inset 0 0 0 2px #e0cfa0;overflow:hidden}
.ms-cell.hit{background:#ffe27a;box-shadow:inset 0 0 0 2px #e0a000}
.ms-cellin{position:absolute;inset:0;display:flex;align-items:center;justify-content:center}
.ms-cellin svg,.ms-cellin .ms-ico{width:40px;height:40px}
.ms-cell canvas{position:absolute;inset:0;width:100%;height:100%;touch-action:none;cursor:pointer}
.ms-scg{display:flex;align-items:center;gap:2px;font-weight:900;font-size:18px;color:#7a4f00}
.ms-scg .ms-ico{width:24px!important;height:24px!important}
.ms-earn ul{margin:var(--sp3) 0 var(--sp3);padding:0;list-style:none;display:flex;flex-direction:column}
.ms-earn li{display:flex;justify-content:space-between;align-items:center;min-height:36px;border-top:1px solid var(--line);font-weight:600;font-size:14px;color:var(--tx2)}
.ms-earn li:first-child{border-top:0}
.ms-earn em{font-style:normal;font-weight:800;color:#e2ccff}
.ms-earn .ms-row2{display:grid;grid-template-columns:1fr 1fr;gap:8px}
.ms-oddrow{display:grid;grid-template-columns:1fr auto 52px;gap:8px;align-items:center;min-height:36px;border-top:1px solid var(--line);font-weight:600;font-size:14px;color:var(--tx2)}
.ms-oddrow:first-child{border-top:0}
.ms-oddrow em{font-style:normal;color:#ffe08a;font-weight:800;font-size:var(--t-cap)}
.ms-oddrow b{text-align:right;color:var(--tx);font-variant-numeric:tabular-nums}
.ms-oddrow.jp span{color:var(--gold)}
/* ---------- shop */
.ms-shophero{position:relative;overflow:hidden;border-radius:var(--rad-xl);padding:var(--sp5) var(--sp4);background:radial-gradient(circle at 85% 20%,rgba(255,205,60,.35),transparent 50%),radial-gradient(circle at 10% 110%,rgba(181,124,255,.4),transparent 55%),linear-gradient(135deg,#2b2350,#1b1f38);
  box-shadow:var(--e2),inset 0 0 0 1px rgba(255,255,255,.1);display:flex;align-items:center;gap:var(--sp3)}
.ms-shophero div{flex:1;min-width:0}
.ms-shophero b{display:block;font-size:var(--t-t3);font-weight:800;line-height:1.15;letter-spacing:-.01em}
.ms-shophero p{margin-top:6px;font-size:var(--t-foot);color:var(--tx2);font-weight:600;line-height:1.45}
.ms-shophero svg{flex:none;width:96px;height:84px}
.ms-packs{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px}
.ms-packs.two{grid-template-columns:repeat(2,minmax(0,1fr))}
.ms-pack{position:relative;display:flex;flex-direction:column;align-items:center;gap:2px;padding:18px 8px 10px;border-radius:var(--rad-l);background:var(--s1);box-shadow:var(--e1),inset 0 0 0 1px var(--line);text-align:center;min-width:0}
.ms-pack.best{background:linear-gradient(180deg,rgba(255,205,60,.14),transparent 55%),var(--s1);box-shadow:var(--e1),inset 0 0 0 1.5px rgba(255,205,60,.6)}
.ms-pack.tok.best{background:linear-gradient(180deg,rgba(181,124,255,.18),transparent 55%),var(--s1);box-shadow:var(--e1),inset 0 0 0 1.5px rgba(181,124,255,.7)}
.ms-pack .ms-part{width:72px;height:58px;display:grid;place-items:center}
.ms-pack .ms-part svg{width:100%;height:100%}
.ms-pack b{font-size:19px;font-weight:800;font-variant-numeric:tabular-nums;line-height:1.1;margin-top:4px}
.ms-pack>span{font-size:var(--t-cap);font-weight:700;color:var(--tx3)}
.ms-pack .ms-bonus{margin-top:4px;font-size:11px;font-weight:800;color:#8ff0ae;background:rgba(63,207,108,.14);border-radius:8px;padding:2px 7px;min-height:18px}
.ms-pack .ms-bonus.none{visibility:hidden}
.ms-pack .ms-btn{width:100%;margin-top:10px;min-height:44px;font-size:15px;padding:0 6px}
.ms-ribbon{position:absolute;top:-9px;left:50%;transform:translateX(-50%);white-space:nowrap;font-size:10px;font-weight:800;letter-spacing:.06em;text-transform:uppercase;color:var(--gold-ink);background:var(--gold);border-radius:8px;padding:3px 8px}
.ms-pack.tok .ms-ribbon{background:var(--tok);color:#fff}
.ms-steps{margin:var(--sp3) 0 0;padding:0;list-style:none;counter-reset:st;display:flex;flex-direction:column;gap:10px}
.ms-steps li{counter-increment:st;display:flex;gap:12px;align-items:flex-start;font-size:14px;font-weight:600;color:var(--tx2);line-height:1.4}
.ms-steps li::before{content:counter(st);flex:none;width:24px;height:24px;border-radius:50%;background:var(--s3);color:var(--tx);font-weight:800;font-size:13px;display:grid;place-items:center;margin-top:-1px}
.ms-steps b{color:var(--tx)}
.ms-feat{position:relative;overflow:hidden;border-radius:var(--rad-xl);padding:var(--sp4);display:flex;flex-direction:column;gap:var(--sp3);isolation:isolate;
  background:radial-gradient(circle at 18% 8%,rgba(255,79,160,.45),transparent 45%),radial-gradient(circle at 100% 100%,rgba(47,214,255,.32),transparent 50%),linear-gradient(160deg,#3d1236,#1e1048 55%,#0b2a40);
  box-shadow:var(--e2),inset 0 0 0 1.5px rgba(255,122,184,.55)}
.ms-feat::before{content:"";position:absolute;inset:0;z-index:-1;background:repeating-conic-gradient(from 0deg at 20% 30%,rgba(255,255,255,.035) 0 9deg,transparent 9deg 18deg)}
.ms-feat:not(.r-mythic){background:radial-gradient(circle at 18% 8%,color-mix(in srgb,var(--rc) 40%,transparent),transparent 45%),linear-gradient(160deg,#2b2350,#1b1f38);box-shadow:var(--e2),inset 0 0 0 1.5px color-mix(in srgb,var(--rc) 60%,transparent)}
.ms-ftop{display:flex;gap:14px;align-items:center}
.ms-fpic{width:124px;height:124px;flex:none;border-radius:26px;overflow:hidden;display:flex;align-items:flex-end;justify-content:center;
  background:radial-gradient(circle at 50% 40%,rgba(255,255,255,.5),transparent 62%),linear-gradient(#3a4772,#232a48);box-shadow:inset 0 0 0 2.5px var(--rc),0 0 28px -4px var(--rc)}
.r-mythic .ms-fpic{background:radial-gradient(circle at 50% 40%,rgba(255,255,255,.5),transparent 62%),linear-gradient(160deg,#e0368a,#5a1fb0 55%,#0f6a9a);box-shadow:inset 0 0 0 2.5px #ff9ccb,0 0 28px -4px rgba(255,79,160,.7)}
.r-legendary .ms-fpic{background:radial-gradient(circle at 50% 40%,rgba(255,255,255,.5),transparent 62%),linear-gradient(#e0a52a,#7a4a08)}
.ms-fpic svg{width:135%;height:135%;margin-bottom:-16%;flex:none}
.ms-finfo{flex:1;min-width:0;display:flex;flex-direction:column;gap:6px}
.ms-feye{font-size:11px;font-weight:800;letter-spacing:.08em;text-transform:uppercase;color:#ffd6ea;display:flex;align-items:center;gap:4px}
.ms-feye .ms-ico{width:14px;height:14px}
.ms-fname{font-size:26px;font-weight:900;line-height:1.05;letter-spacing:-.015em}
.ms-fquip{font-size:var(--t-cap);font-style:italic;font-weight:600;color:var(--tx2);line-height:1.35}
.ms-feat .ms-rates{padding:12px;border-radius:var(--rad-m);background:rgba(0,0,0,.25)}
.ms-fwpn{display:flex;gap:12px;align-items:center;padding:10px 12px;border-radius:var(--rad-m);background:rgba(0,0,0,.25)}
.ms-fwpn div{min-width:0}
.ms-fwpn small{display:block;font-size:10px;font-weight:800;letter-spacing:.08em;text-transform:uppercase;color:var(--tx3)}
.ms-fwpn b{display:block;font-size:15px;font-weight:800;line-height:1.2}
.ms-fwpn p{font-size:var(--t-cap);color:var(--tx2);font-weight:600;line-height:1.35;margin-top:1px;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.ms-fowned{display:flex;align-items:center;justify-content:center;gap:8px;min-height:52px;border-radius:16px;background:rgba(63,207,108,.16);box-shadow:inset 0 0 0 1.5px rgba(63,207,108,.6);color:#bff5cf;font-weight:800;font-size:15px}
.ms-fowned .ms-ico{width:20px;height:20px}
.ms-ffoot{text-align:center;font-size:var(--t-cap);font-weight:600;color:var(--tx3);margin-top:-4px}
.ms-carousel{display:flex;gap:12px;overflow-x:auto;overflow-y:hidden;scroll-snap-type:x mandatory;margin:0 calc(-1*var(--sp4));padding:4px var(--sp4) 6px;scroll-padding:0 var(--sp4);scrollbar-width:none;-webkit-overflow-scrolling:touch;overscroll-behavior-x:contain}
.ms-carousel::-webkit-scrollbar{display:none}
.ms-carousel>.ms-feat{flex:0 0 calc(100% - 26px);scroll-snap-align:start;scroll-snap-stop:always}
.ms-feat>.ms-btn,.ms-feat>.ms-fowned{margin-top:auto}
.ms-dots{display:flex;justify-content:center;gap:0;margin:-14px 0 -8px}
.ms-dots button{appearance:none;border:0;background:none;width:30px;height:44px;padding:0;cursor:pointer;display:grid;place-items:center}
.ms-dots button::before{content:"";width:8px;height:8px;border-radius:4px;background:var(--s4);transition:width .2s,background .2s}
.ms-dots button.on::before{width:22px;background:var(--r-mythic)}
.ms-dots button:focus-visible{outline:3px solid #fff;outline-offset:-4px;border-radius:8px}
.ms-shoptag{position:absolute;top:-7px;right:-5px;z-index:3;background:var(--gold);color:var(--gold-ink);font-size:10px;font-weight:800;letter-spacing:.04em;border-radius:8px;padding:2px 6px;font-style:normal;box-shadow:0 0 0 2px var(--bg)}
.ms-tile.shoponly .ms-tface svg{filter:saturate(.55) brightness(.7)}
.ms-tlock{position:absolute;right:5px;bottom:5px;z-index:2;width:22px;height:22px;border-radius:50%;background:rgba(10,12,22,.75);display:grid;place-items:center;font-style:normal}
.ms-tlock .ms-ico{width:14px;height:14px}
.ms-tag.shop{background:rgba(255,205,60,.18);color:#ffe08a}
/* ---------- bet sheet */
.ms-amts{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px}
.ms-opt{appearance:none;border:0;font:inherit;color:var(--tx);cursor:pointer;min-height:48px;border-radius:12px;background:var(--s2);box-shadow:inset 0 0 0 1px var(--line);font-weight:800;font-size:15px;
  display:flex;align-items:center;justify-content:center;gap:4px;font-variant-numeric:tabular-nums;touch-action:manipulation;transition:background .12s,box-shadow .12s}
.ms-opt .ms-ico{width:16px;height:16px}
.ms-opt:active{background:var(--s3)}
.ms-opt.on{background:rgba(255,205,60,.16);box-shadow:inset 0 0 0 2px var(--gold);color:#ffe9a8}
.ms-opt:disabled{opacity:.35;cursor:default}
.ms-targets{display:grid;grid-template-columns:1fr 1fr;gap:10px}
.ms-targets .ms-opt{flex-direction:column;gap:2px;min-height:92px;border-radius:16px;padding:10px 6px}
.ms-targets .ms-opt b{font-size:26px;font-weight:900;letter-spacing:.01em;line-height:1}
.ms-targets .ms-opt small{font-size:var(--t-cap);font-weight:700;color:var(--tx2)}
.ms-targets .ms-opt em{font-style:normal;margin-top:4px;font-size:var(--t-foot);font-weight:800;color:#8ff0ae}
.ms-targets .ms-opt .ms-mult{position:absolute;top:8px;right:8px;font-size:11px;font-weight:900;background:var(--s4);border-radius:7px;padding:2px 6px;color:var(--tx)}
.ms-targets .ms-opt{position:relative}
.ms-targets .ms-opt.on .ms-mult{background:var(--gold);color:var(--gold-ink)}
.ms-risk{display:flex;gap:12px;align-items:center;padding:12px;border-radius:var(--rad-l);background:rgba(255,91,97,.08);box-shadow:inset 0 0 0 1px rgba(255,91,97,.4)}
.ms-risk .ms-rkpic{position:relative;flex:none;width:64px;height:64px;border-radius:16px;overflow:hidden;display:flex;align-items:flex-end;justify-content:center;background:linear-gradient(#3a4772,#232a48);box-shadow:inset 0 0 0 2px var(--rc)}
.ms-risk .ms-rkpic svg{width:128%;height:128%;margin-bottom:-14%;flex:none}
.ms-risk div{flex:1;min-width:0}
.ms-risk b{display:block;font-size:var(--t-head);font-weight:800;line-height:1.2}
.ms-risk .ms-tags{margin:4px 0}
.ms-risk p{font-size:var(--t-cap);color:#ffc9cb;font-weight:600;line-height:1.4}
.ms-betsum{display:flex;justify-content:space-between;align-items:center;margin-top:var(--sp4);padding:12px 14px;border-radius:var(--rad-m);background:var(--s2);font-size:14px;font-weight:700;color:var(--tx2)}
.ms-betsum b{color:var(--tx);font-size:var(--t-head);font-variant-numeric:tabular-nums}
.ms-betsum .win b{color:#8ff0ae}
/* ---------- toast */
.ms-toast{position:fixed;left:50%;bottom:calc(var(--tabh) + 14px + env(safe-area-inset-bottom));transform:translateX(-50%);z-index:95;width:max-content;max-width:min(92vw,420px);padding:12px 16px;border-radius:14px;
  background:#2f3651;box-shadow:inset 0 0 0 1px var(--line2),0 16px 36px -10px rgba(0,0,0,.7);font-size:14px;font-weight:700;line-height:1.4;color:var(--tx);text-align:center;animation:ms-toast .22s ease-out;pointer-events:none}
.ms-toast.out{opacity:0;transition:opacity .25s}
/* ---------- result */
.ms-result{padding-top:var(--sp5)}
.ms-banner{text-align:center;font-size:44px;line-height:1;font-weight:900;letter-spacing:.01em;-webkit-text-stroke:2px #1a0c00;text-shadow:0 5px 0 rgba(0,0,0,.5);animation:ms-slam .55s cubic-bezier(.2,1.5,.4,1) both;text-transform:uppercase}
.ms-banner.win{color:var(--gold)}.ms-banner.lose{color:#ff6a5a}
.ms-result .ms-sub{text-align:center;font-size:var(--t-body);margin-top:-4px}
.ms-rhero{position:relative;height:146px;margin-top:-14px;display:flex;justify-content:center;align-items:flex-end}
.ms-rhero .ms-heroimg{width:146px;height:146px;margin-bottom:-14px;z-index:2}
.ms-rhero .ms-ped{transform:scale(.72);transform-origin:50% 0;position:absolute;bottom:-32px;left:50%;margin-left:-84px}
.ms-rhero.lose{margin-top:-40px}
.ms-rhero.lose .ms-heroimg{transform:rotate(-80deg) translate(-30px,10px);filter:grayscale(.5)}
.ms-statgrid{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-top:22px}
.ms-statgrid.four{grid-template-columns:repeat(4,1fr);gap:6px}
.ms-st{background:var(--s1);box-shadow:inset 0 0 0 1px var(--line);border-radius:var(--rad-m);padding:10px 4px 9px;text-align:center;position:relative;animation:ms-fly .4s both}
.ms-st .ms-ico{width:24px;height:24px}
.ms-st b{display:block;font-size:20px;font-weight:800;font-variant-numeric:tabular-nums;line-height:1.1;margin-top:4px}
.ms-st span{font-size:10.5px;font-weight:800;text-transform:uppercase;letter-spacing:.05em;color:var(--tx3);white-space:nowrap}
.ms-st .ms-nb{position:absolute;top:-9px;left:50%;transform:translateX(-50%);background:var(--bad);color:#fff;font-size:10px;font-weight:800;border-radius:8px;padding:2px 7px;white-space:nowrap;font-style:normal}
.ms-xchips{display:flex;flex-wrap:wrap;justify-content:center;gap:6px}
.ms-xchips span{display:inline-flex;align-items:center;gap:5px;background:var(--s1);box-shadow:inset 0 0 0 1px var(--line);border-radius:12px;height:32px;padding:0 10px 0 7px;font-weight:700;font-size:13px;color:var(--tx2)}
.ms-xchips span .ms-ico{width:18px;height:18px}
.ms-xchips span b{color:var(--tx);font-variant-numeric:tabular-nums}
.ms-grow{display:flex;align-items:center;gap:8px;min-height:30px;font-weight:600;font-size:15px;color:var(--tx2)}
.ms-grow span{flex:1}.ms-grow b{font-variant-numeric:tabular-nums;color:#ffe08a;font-weight:800}
.ms-grow.tot{border-top:1px solid var(--line);padding-top:10px;margin-top:6px;font-size:19px;color:var(--tx);font-weight:800}
.ms-grow.tot .ms-ico{width:26px;height:26px}
.ms-grow.neg b{color:#ff9a9d}
.ms-unl{display:flex;align-items:center;gap:12px;background:var(--s1);box-shadow:inset 0 0 0 1px var(--line);border-radius:var(--rad-l);padding:12px 14px;font-weight:600;font-size:var(--t-foot);color:var(--tx2);line-height:1.35;animation:ms-fly .45s both}
.ms-unl>.ms-ico,.ms-unl>svg{width:34px;height:34px;flex:none}
.ms-unl .ms-upic{width:56px;height:56px;flex:none;border-radius:14px;box-shadow:inset 0 0 0 2px var(--rc);background:linear-gradient(#3a4772,#232a48);overflow:hidden;display:flex;align-items:flex-end;justify-content:center}
.ms-unl .ms-upic svg{width:130%;height:130%;margin-bottom:-15%;flex:none}
.ms-unl div{flex:1;min-width:0}
.ms-unl div b{display:block;font-size:var(--t-head);color:var(--tx);font-weight:800;line-height:1.2}
.ms-unl div em{display:block;font-style:normal;color:var(--rc,#8ff0ae);font-size:11px;font-weight:800;text-transform:uppercase;letter-spacing:.07em}
.ms-unl.r-common,.ms-unl.r-rare,.ms-unl.r-epic,.ms-unl.r-legendary,.ms-unl.r-mythic{box-shadow:inset 0 0 0 1.5px color-mix(in srgb,var(--rc) 60%,transparent)}
.ms-unltok{box-shadow:inset 0 0 0 1.5px rgba(181,124,255,.6)}.ms-unltok em{color:#e2ccff!important}
.ms-unlch{box-shadow:inset 0 0 0 1.5px rgba(255,205,60,.5)}.ms-unlch em{color:#ffe08a!important}
.ms-betres{display:flex;align-items:center;gap:12px;border-radius:var(--rad-l);padding:12px 14px;font-size:var(--t-foot);font-weight:600;line-height:1.4;animation:ms-fly .45s both}
.ms-betres.win{background:linear-gradient(120deg,rgba(63,207,108,.2),rgba(63,207,108,.05)),var(--s1);box-shadow:inset 0 0 0 1.5px rgba(63,207,108,.6);color:#c9f5d6}
.ms-betres.lose{background:linear-gradient(120deg,rgba(255,91,97,.18),rgba(255,91,97,.04)),var(--s1);box-shadow:inset 0 0 0 1.5px rgba(255,91,97,.55);color:#ffd2d4}
.ms-betres>.ms-ico{width:36px;height:36px;flex:none}
.ms-betres .ms-upic{width:56px;height:56px;flex:none;border-radius:14px;box-shadow:inset 0 0 0 2px var(--rc);background:linear-gradient(#3a4772,#232a48);overflow:hidden;display:flex;align-items:flex-end;justify-content:center}
.ms-betres .ms-upic svg{width:130%;height:130%;margin-bottom:-15%;flex:none;filter:grayscale(1) brightness(.75)}
.ms-betres div{flex:1;min-width:0}
.ms-betres em{display:block;font-style:normal;font-size:11px;font-weight:800;letter-spacing:.08em;text-transform:uppercase}
.ms-betres.win em{color:#8ff0ae}.ms-betres.lose em{color:#ff9a9d}
.ms-betres b{display:block;font-size:var(--t-head);font-weight:800;color:var(--tx);line-height:1.25}
.ms-wtab{display:flex;flex-direction:column;gap:10px;margin-top:var(--sp3)}
.ms-wt{display:grid;grid-template-columns:36px 1fr auto;gap:3px 10px;align-items:center}
.ms-wt .ms-wbox{grid-row:1/3;width:36px;height:36px;border-radius:10px}
.ms-wt b{font-size:14px;font-weight:700;line-height:1.15;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.ms-wt b i{font-style:normal;color:var(--tx3);font-size:12px;margin-left:4px}
.ms-wt em{font-style:normal;font-weight:800;font-size:14px;font-variant-numeric:tabular-nums;color:#ffe08a;text-align:right}
.ms-wt .ms-wbar{grid-column:2/4;height:6px;border-radius:3px;background:var(--s3);overflow:hidden}
.ms-wt .ms-wbar b{display:block;height:100%;background:linear-gradient(90deg,#ff8a4c,#ffd34d);border-radius:3px}
.ms-rbtns{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-top:var(--sp2)}
.ms-rbtns .ms-btn{min-height:56px;font-size:18px}
.ms-rbtns .ms-btn .ms-badge{top:-6px;right:-4px}
.ms-rmis .ms-tick{font-weight:800;font-size:var(--t-foot);color:#a9c9ff;font-variant-numeric:tabular-nums;white-space:nowrap}
.ms-rmis .ms-tick.ok{color:#8ff0ae}
.ms-shnote{display:flex;align-items:center;gap:12px;border-radius:var(--rad-l);padding:12px 14px;background:rgba(179,102,255,.1);box-shadow:inset 0 0 0 1.5px rgba(179,102,255,.55);font-weight:600;font-size:var(--t-foot);line-height:1.35;color:var(--tx2);animation:ms-fly .45s both}
.ms-shnote>.ms-ico{width:30px;height:30px}
.ms-shnote div{flex:1;min-width:0}
.ms-shnote b{display:block;color:#e2c4ff;font-size:15px;font-weight:800}
/* ---------- motion */
@keyframes ms-glowg{50%{box-shadow:0 0 0 4px rgba(63,207,108,.35)}}
@keyframes ms-rise{0%{transform:translate(-50%,-20%) scale(.6);opacity:0}20%{transform:translate(-50%,-60%) scale(1.1);opacity:1}100%{transform:translate(-50%,-170%) scale(1);opacity:0}}
@keyframes ms-rib{0%{transform:translate(-50%,-50%) scale(.3) rotate(-8deg);opacity:0}25%{transform:translate(-50%,-50%) scale(1.1) rotate(-4deg);opacity:1}75%{opacity:1}100%{transform:translate(-50%,-110%) scale(1) rotate(-4deg);opacity:0}}
@keyframes ms-fade{from{opacity:0}}
@keyframes ms-up{from{transform:translateY(48px);opacity:.4}}
@keyframes ms-toast{from{transform:translate(-50%,12px);opacity:0}}
@keyframes ms-bump{35%{transform:scale(1.14)}}
@keyframes ms-pop{0%{transform:scale(.4);opacity:0}60%{transform:scale(1.2)}100%{transform:scale(1);opacity:1}}
@keyframes ms-spin{to{transform:rotate(360deg)}}
@keyframes ms-bob{50%{transform:translateY(-7px)}}
@keyframes ms-fly{0%{transform:translateY(40px) scale(.9);opacity:0}100%{transform:none;opacity:1}}
@keyframes ms-stamp{0%{transform:scale(3) rotate(-12deg);opacity:0}100%{transform:scale(1) rotate(-12deg);opacity:1}}
@keyframes ms-slam{0%{transform:scale(2.2);opacity:0}100%{transform:scale(1);opacity:1}}
@keyframes ms-wob{0%,100%{transform:rotate(0)}25%{transform:rotate(-4deg) scale(1.04)}75%{transform:rotate(4deg) scale(1.04)}}
@keyframes ms-glowp{50%{opacity:.7;transform:scale(1.06)}}
@media (prefers-reduced-motion:no-preference){
  .ms-heroimg svg{animation:ms-bob 1.9s ease-in-out infinite;transform-origin:50% 100%}
  .ms-glow{animation:ms-glowp 2.8s ease-in-out infinite}
  .ms-portal .ms-swirl{animation:ms-spin 6s linear infinite}
  .ms-sumscr.charge .ms-portal .ms-swirl{animation-duration:.7s}
  .ms-sumscr.charge .ms-portal{animation:ms-wob .35s ease-in-out infinite}
  .ms-portal .ms-peek{animation:ms-bob 2.2s ease-in-out infinite}
  .ms-sumscr.reveal .ms-rays{animation:ms-spin 16s linear infinite}
  .ms-lvtag.up{animation:ms-glowg 1.8s ease-in-out infinite}
}
@media (prefers-reduced-motion:reduce){
  .ms *,.ms *::before,.ms *::after,.ms-sumscr,.ms-sumscr *,.ms-sheetwrap,.ms-sheetwrap *,.ms-toast{animation:none!important;transition:none!important}
  .ms-sumscr .ms-rrar,.ms-sumscr .ms-rname,.ms-sumscr .ms-rfr,.ms-sumscr .ms-rnote{opacity:1}
}
@media (max-width:370px){
  .ms-logo{font-size:13px}.ms-logo small{font-size:9px;letter-spacing:.14em}
  .ms-pill{font-size:14px;padding:0 8px 0 4px}.ms-pill .ms-ico{width:20px;height:20px}
  .ms-grid{gap:12px 8px}
  .ms-play{font-size:27px}
  .ms-fpic{width:96px;height:96px;border-radius:22px}
  .ms-fname{font-size:22px}
  .ms-ftop{gap:12px}
}
`;
  function injectCSS() {
    if (typeof document === 'undefined' || document.getElementById('screens-css')) return;
    const st = document.createElement('style'); st.id = 'screens-css'; st.textContent = CSS; document.head.appendChild(st);
  }

  // ---------------------------------------------------------------- shared chrome
  const tokensNow = () => { try { return M().tokens ? M().tokens() : (S().tokens || 0); } catch (e) { return 0; } };
  const has = k => { try { return typeof M()[k] === 'function'; } catch (e) { return false; } };
  // opts: { title, logo, back, gear }
  function header(opts) {
    opts = opts || {};
    const s = S(), tk = tokensNow();
    return `<header class="ms-top">
      ${opts.back ? `<button class="ms-iconbtn" data-back aria-label="Back">${ICON.back}</button>` : ''}
      ${opts.logo ? '<div class="ms-logo" aria-label="Mashup Mayhem: Survivors">Mashup Mayhem<small>Survivors</small></div>' : `<h1 class="ms-ttl">${esc(opts.title || '')}</h1>`}
      <div class="ms-sp"></div>
      <button class="ms-cur" data-k="tok" data-shop aria-label="Prize Tokens: ${tk}. Open the shop"><span class="ms-pill tok">${ICON.token}<span class="ms-n">${fmt(tk)}</span></span></button>
      <button class="ms-cur" data-k="gold" data-shop aria-label="Gold: ${fmt(s.gold)}. Open the shop"><span class="ms-pill gold">${ICON.coin}<span class="ms-n">${fmt(s.gold)}</span></span></button>
      ${opts.gear ? `<button class="ms-gear" data-settings aria-label="Settings">${ICON.gear}</button>` : ''}</header>`;
  }
  // wire the shared header + tab bar of a screen
  function wireChrome(el, nav, active, backTo) {
    wireTabs(el, nav, active);
    el.querySelectorAll('[data-shop]').forEach(b => b.addEventListener('click', () => { if (nav.current !== 'shop') nav.go('shop'); }));
    const bk = el.querySelector('[data-back]'); if (bk) bk.addEventListener('click', () => nav.go(backTo || 'home'));
    const st = el.querySelector('[data-settings]'); if (st) st.addEventListener('click', () => settingsSheet(nav));
  }
  function refreshGold(el) {
    el = el || document;
    const g = el.querySelector('[data-k=gold] .ms-n'), v = fmt(S().gold);
    if (g && g.textContent !== v) { g.textContent = v; bump(g.closest('.ms-pill')); }
    const t = el.querySelector('[data-k=tok] .ms-n'), tv = fmt(tokensNow());
    if (t && t.textContent !== tv) { t.textContent = tv; bump(t.closest('.ms-pill')); }
  }
  // count a number up (or down) in place; returns a cancel function. Reduced motion: jump straight to the end.
  function countUp(node, from, to, dur, fmtFn) {
    fmtFn = fmtFn || fmt;
    if (!node) return () => {};
    if (reduced() || from === to) { node.textContent = fmtFn(to); return () => {}; }
    const t0 = performance.now(); let raf = 0;
    const step = now => {
      const k = Math.min(1, (now - t0) / (dur || 700)), e = 1 - Math.pow(1 - k, 3);
      node.textContent = fmtFn(from + (to - from) * e);
      if (k < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => { cancelAnimationFrame(raf); node.textContent = fmtFn(to); };
  }
  // the gold pill counts from the old to the new total, after the coins land
  function goldTo(el, from, delay) {
    const btn = el && el.querySelector('[data-k=gold]'), pill = btn && btn.querySelector('.ms-pill'), sp = btn && btn.querySelector('.ms-n');
    if (!sp) return;
    const to = S().gold;
    if (reduced()) { sp.textContent = fmt(to); return; }
    later(() => { pill.classList.add('gain'); bump(pill); countUp(sp, from, to, 650); later(() => pill.classList.remove('gain'), 900); }, delay || 0);
  }
  // a little shower of coins from a button to the gold pill, plus a floating "+N"
  function coinBurst(fromEl, el, amount) {
    if (reduced() || !fromEl) return 0;
    const pill = el && el.querySelector('[data-k=gold] .ms-pill');
    const a = fromEl.getBoundingClientRect(), b = pill ? pill.getBoundingClientRect() : { left: a.left, top: 0, width: 0, height: 0 };
    const x0 = a.left + a.width / 2, y0 = a.top + a.height / 2, x1 = b.left + 16, y1 = b.top + b.height / 2;
    const tx = document.createElement('div'); tx.className = 'ms-flyt'; tx.textContent = '+' + fmt(amount);
    tx.style.left = x0 + 'px'; tx.style.top = y0 + 'px'; document.body.appendChild(tx);
    const n = Math.max(4, Math.min(9, Math.round(amount / 25)));
    for (let i = 0; i < n; i++) {
      const c = document.createElement('div'); c.className = 'ms-flyc'; c.innerHTML = ICON.coin;
      const jx = (i - n / 2) * 7, jy = (i % 3) * 6;
      c.style.transform = `translate(${x0 + jx}px,${y0 + jy}px) scale(.6)`; c.style.transitionDelay = (i * 45) + 'ms,' + (600 + i * 45) + 'ms';
      document.body.appendChild(c);
      requestAnimationFrame(() => requestAnimationFrame(() => { c.style.transform = `translate(${x1}px,${y1}px) scale(1)`; c.style.opacity = '0'; }));
      setTimeout(() => c.remove(), 1300 + i * 45);
    }
    setTimeout(() => tx.remove(), 1100);
    return 650 + n * 45;
  }
  function bump(el) { if (!el || reduced()) return; el.classList.remove('ms-bump'); void el.offsetWidth; el.classList.add('ms-bump'); }
  // a short message at the bottom of the screen (no flashing: fades in and out)
  let toastT = 0;
  function toast(msg, ms) {
    injectCSS();
    document.querySelectorAll('.ms-toast').forEach(n => n.remove());
    clearTimeout(toastT);
    const t = document.createElement('div'); t.className = 'ms-toast'; t.setAttribute('role', 'status'); t.setAttribute('aria-live', 'polite');
    t.textContent = msg;
    if (!document.querySelector('.ms-tabs')) t.style.bottom = 'calc(24px + env(safe-area-inset-bottom))';
    document.body.appendChild(t);
    toastT = setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 300); }, ms || 3200);
  }
  function upgradesAffordable() {
    const s = S();
    try { return M().UPGRADES.some(u => { const c = M().upgradeCost(u.id); return c != null && c <= s.gold; }); } catch (e) { return false; }
  }
  function badges() {
    const s = S(), b = {};
    const unseen = s.unlocked.filter(id => !(s.seen && s.seen[id]) && !M().starters().includes(id)).length;
    if (unseen) b.heroes = unseen;
    else if (M().anyCanLevel && M().anyCanLevel()) b.heroes = 'up';
    if (s.gold >= M().SUMMON_COST || s.tickets > 0) b.summon = 'dot';
    const mc = M().missionsClaimable ? M().missionsClaimable() : 0;
    if (mc) b.home = mc;
    try { if (M().freeSpinReady && M().freeSpinReady()) b.arcade = 'dot'; } catch (e) { /* older meta */ }
    return b;
  }
  const TABS = [['home', 'Play', 'play'], ['heroes', 'Heroes', 'heroes'], ['summon', 'Summon', 'summon'], ['arcade', 'Arcade', 'slots'], ['shop', 'Shop', 'bag']];
  function badgeHTML(v) {
    if (!v) return '';
    if (v === 'up') return `<i class="ms-badge up" aria-label="A hero can level up">${ICON.upw}</i>`;
    if (v === 'dot') return '<i class="ms-badge dot" aria-hidden="true"></i>';
    return `<i class="ms-badge">${v}</i>`;
  }
  function tabBar(active) {
    const b = badges();
    return `<nav class="ms-tabs" aria-label="Main">${TABS.map(([k, l, ic]) => `<button class="ms-tab${k === active ? ' on' : ''}" data-tab="${k}"${k === active ? ' aria-current="page"' : ''}><span class="ms-tic">${ICON[ic]}${k !== active ? badgeHTML(b[k]) : ''}</span><span>${l}</span></button>`).join('')}</nav>`;
  }
  function wireTabs(el, nav, active) {
    el.querySelectorAll('[data-tab]').forEach(b => b.addEventListener('click', () => { if (b.dataset.tab !== active || nav.current !== active) nav.go(b.dataset.tab); }));
  }
  function refreshTabBadges(el) {
    const old = el.querySelector('.ms-tabs'); if (!old) return;
    const b = badges();
    old.querySelectorAll('[data-tab]').forEach(t => {
      const ic = t.querySelector('.ms-tic'), o = ic && ic.querySelector('.ms-badge');
      if (o) o.remove();
      if (ic && !t.classList.contains('on') && b[t.dataset.tab]) ic.insertAdjacentHTML('beforeend', badgeHTML(b[t.dataset.tab]));
    });
  }
  function mount(mainEl, cls, html) {
    injectCSS();
    mainEl.innerHTML = `<div class="ms ${cls || ''}">${html}</div>`;
    return mainEl.firstChild;
  }
  // stage art: the arena painting, zoomed so the river sits at fy of the height
  function paintStage(cv, id, fy, zoom) {
    if (!cv || !A() || !A().drawArena) return;
    const w = cv.clientWidth || cv.parentNode.clientWidth, h = cv.clientHeight || cv.parentNode.clientHeight;
    if (!w || !h) return;
    const dpr = Math.min(2, root.devicePixelRatio || 1);
    cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
    const ctx = cv.getContext('2d'); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const s = Math.max(w / 360, h / 600) * (zoom || 1.15), aw = 360 * s, ah = 600 * s;
    let oy = h * fy - 300 * s; oy = Math.min(0, Math.max(h - ah, oy));
    ctx.fillStyle = '#222'; ctx.fillRect(0, 0, w, h);
    ctx.translate((w - aw) / 2, oy);
    try { A().drawArena(ctx, id, { w: aw, h: ah }); } catch (e) { /* art optional */ }
  }
  // bottom sheet; opts.tall for page-like sheets
  function sheet(html, rar, onClose, opts) {
    injectCSS();
    const wrap = document.createElement('div');
    wrap.className = 'ms-sheetwrap';
    wrap.innerHTML = `<div class="ms-sheet r-${rar || 'common'}${opts && opts.tall ? ' tall' : ''}" role="dialog" aria-modal="true"><button class="ms-close" aria-label="Close">&times;</button>${html}</div>`;
    let gone = false;
    const onKey = e => { if (e.key === 'Escape') close(); };
    const close = (silent) => { if (gone) return; gone = true; document.removeEventListener('keydown', onKey); wrap.remove(); if (onClose && silent !== true) onClose(); };
    wrap.addEventListener('click', e => { if (e.target === wrap) close(); });
    wrap.querySelector('.ms-close').addEventListener('click', () => close());
    document.addEventListener('keydown', onKey);
    document.body.appendChild(wrap);
    return { el: wrap.firstChild, close };
  }
  function markSeen(id) { const s = S(); s.seen = s.seen || {}; if (!s.seen[id]) { s.seen[id] = 1; M().save(); } }
  const stars = (n, max, ic) => { let h = ''; for (let i = 0; i < max; i++) h += `<span class="${i < n ? '' : 'off'}">${ic || ICON.skull}</span>`; return h; };
  const plural = (n, w, ws) => `${fmt(n)} ${n === 1 ? w : (ws || w + 's')}`;

  // ---------------------------------------------------------------- DAILY MISSIONS (home card)
  function untilMidnight() {
    const d = new Date(), m = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1) - d;
    const h = Math.floor(m / 3600000), mi = Math.floor(m / 60000) % 60;
    return h ? `${h}h ${mi}m` : `${mi}m`;
  }
  function missionIcon(id) { const k = MISSION_ICON[id] || 'star'; return (ICON[k] || ICON.star).replace('class="ms-ico"', 'class="ms-ico"' + (k === 'star' ? ' style="color:#ffd34d"' : '')); }
  function missionsHTML() {
    const M_ = M(); if (!M_.missionList) return '';
    const list = M_.missionList(), ms = M_.missions(), ready = M_.missionsClaimable();
    const claimedN = list.filter(m => m.claimed).length, bonusReady = M_.missionBonusReady();
    const rows = list.map(m => `<div class="ms-mrow${m.done ? ' done' : ''}${m.claimed ? ' claimed' : ''}" data-mi="${m.i}">
        <span class="ms-mic">${missionIcon(m.id)}</span>
        <div class="ms-mt"><b>${esc(m.text)}</b><div class="ms-mprog"><div class="ms-mbar"><i style="width:${(m.frac * 100).toFixed(1)}%"></i></div><span>${fmt(m.prog)}/${fmt(m.target)}</span></div></div>
        ${m.claimed ? `<span class="ms-rew got">${ICON.check}Done</span>`
          : m.done ? `<button class="ms-btn green ms-claim" data-claim="${m.i}">Claim<small>${ICON.coin}${m.reward}</small></button>`
          : `<span class="ms-rew">${ICON.coin}${m.reward}</span>`}</div>`).join('');
    const head = `<div class="ms-h">${ICON.star.replace('class="ms-ico"', 'class="ms-ico" style="color:#ffd34d"')}<span>Daily missions</span>${ready ? `<span class="ms-mready">${ready} ready</span>` : ''}<small>${ms.bonus ? '' : 'Resets in ' + untilMidnight()}</small></div>`;
    if (ms.bonus) {
      return `${head}<div class="ms-mall">${ICON.check}<div><b>All done for today!</b>New missions in ${untilMidnight()}.</div></div>
        ${S().tickets > 0 ? `<div class="ms-mbonus got">${ICON.ticket}<div><b>${plural(S().tickets, 'summon ticket')}</b>A free Summon x1 is waiting.</div><button class="ms-btn purple ms-claim" data-go="summon">Summon</button></div>` : ''}`;
    }
    const bonus = `<div class="ms-mbonus${bonusReady ? ' ready' : ''}">${ICON.ticket}<div><b>Finish all 3: free summon ticket</b><span class="ms-dots">${[0, 1, 2].map(k => `<i class="${k < claimedN ? 'on' : ''}"></i>`).join('')}</span></div>
          ${bonusReady ? '<button class="ms-btn yellow ms-claim" data-bonus>Claim<small>+1 ticket</small></button>' : ''}</div>`;
    return `${head}<div>${rows}</div>${bonus}`;
  }
  function wireMissions(el, nav) {
    const card = el.querySelector('[data-missions]'); if (!card) return;
    const redraw = () => { card.innerHTML = missionsHTML(); wire(); refreshTabBadges(el); };
    function wire() {
      card.querySelectorAll('[data-go]').forEach(b => b.addEventListener('click', () => nav.go(b.dataset.go)));
      card.querySelectorAll('[data-claim]').forEach(b => b.addEventListener('click', () => {
        const before = S().gold, got = M().claimMission(+b.dataset.claim);
        if (!got) return;
        b.style.pointerEvents = 'none'; b.setAttribute('aria-disabled', 'true');
        b.innerHTML = `${ICON.check}<small>+${got}</small>`;
        const t = coinBurst(b, el, got);
        goldTo(el, before, t ? t - 250 : 0);
        later(redraw, t ? t + 150 : 0);
      }));
      const bb = card.querySelector('[data-bonus]');
      if (bb) bb.addEventListener('click', () => {
        if (!M().claimMissionBonus()) return;
        bb.style.pointerEvents = 'none'; bb.innerHTML = `${ICON.check}<small>+1 ticket</small>`;
        if (!reduced()) {
          // the ticket floats down to the Summon tab
          const r = bb.getBoundingClientRect(), tab = el.querySelector('[data-tab=summon]'), tr = tab ? tab.getBoundingClientRect() : r;
          const f = document.createElement('div'); f.className = 'ms-flyt'; f.textContent = '+1 ticket!'; f.style.left = (r.left + r.width / 2) + 'px'; f.style.top = r.top + 'px'; document.body.appendChild(f);
          const t = document.createElement('div'); t.className = 'ms-flyc tk'; t.innerHTML = ICON.ticket; t.style.transform = `translate(${r.left + r.width / 2}px,${r.top + r.height / 2}px) scale(.6)`;
          document.body.appendChild(t);
          requestAnimationFrame(() => requestAnimationFrame(() => { t.style.transform = `translate(${tr.left + tr.width / 2}px,${tr.top + 18}px) scale(1) rotate(-12deg)`; t.style.opacity = '0'; }));
          setTimeout(() => { f.remove(); t.remove(); if (tab) bump(tab); }, 1150);
        }
        later(redraw, reduced() ? 0 : 1000);
      });
    }
    wire();
  }

  // ---------------------------------------------------------------- HOME
  function nextGoal() {
    const s = S();
    const m = M().MILESTONES.find(x => !s.milestones[x.id]);
    return m || null;
  }
  const curBet = () => { try { return has('currentBet') ? M().currentBet() : null; } catch (e) { return null; } };
  const tLabel = sec => { try { return M().fmtTime(sec); } catch (e) { return Math.floor(sec / 60) + ':00'; } };
  function betBarHTML(b) {
    const h = b.atRisk;
    return `<section class="ms-betbar" aria-label="Your bet on the next run">
      ${h ? `<span class="ms-bpic r-${h.rarity}">${framed(h.id, 48)}</span>` : `<span class="ms-qi">${ICON.dice}</span>`}
      <div><em>Bet placed</em><b>${fmt(b.amount)} gold on ${esc(b.label || tLabel(b.sec))}</b>
        <p>Reach ${esc(b.label || tLabel(b.sec))} to win ${fmt(b.amount * b.mult)}. Fall short and lose it${h ? ` plus ${esc(h.name)}` : ''}.</p></div>
      <button class="ms-btn grey small" data-betcancel>Cancel</button></section>`;
  }
  function showHome(mainEl, nav) {
    const s = S(), c = M().hero(), sg = M().stage(), best = M().bestTime(sg.index);
    const goal = nextGoal(), sp = heroSuper(c.id), lv = hLevel(c.id), up = canLevel(c.id);
    const bet = curBet(), canBetUI = has('betInfo');
    const upg = upgradesAffordable();
    const el = mount(mainEl, 'ms-home', `${header({ logo: true, gear: true })}
      <section class="ms-scene r-${c.rarity}">
        <canvas aria-hidden="true"></canvas>
        <button class="ms-stagechip ms-glass" data-go="stages" aria-label="Stage ${sg.index + 1}, ${esc(sg.name)}. Change stage"><span>Stage ${sg.index + 1}${M().isCleared(sg.index) ? ' &middot; cleared' : ''}</span><b>${esc(sg.name)}</b></button>
        <div class="ms-bestchip ms-glass">${ICON.clock}<div><small>BEST</small>${best ? fmtT(best) : '--:--'}</div></div>
        <div class="ms-scenebtns">
          <button class="ms-sbtn ms-glass" data-go="heroes" aria-label="Change hero">${ICON.heroes}Hero</button>
          <button class="ms-sbtn ms-glass" data-go="stages" aria-label="Change stage">${ICON.map}Stage</button>
        </div>
        <div class="ms-stand"><div class="ms-glow"></div><div class="ms-heroimg">${portrait(c.id, 200)}</div><div class="ms-ped"><i></i></div></div>
        <div class="ms-nameplate"><b class="ms-t">${esc(c.name)}</b>
          <button class="ms-nprow" data-sheet="${c.id}" aria-label="Hero details: level ${lv}${up ? ', can level up' : ''}, super ${esc(sp.name)}"><span class="ms-lvtag${up ? ' up' : ''}">${up ? ICON.upw : ''}Lv<b>${lv}</b></span>
            <span class="ms-superchip" style="--sc:${esc(sp.color)}">${superIcon(sp, 22)}<span><em>SUPER</em> ${esc(sp.name)}</span></span></button></div>
      </section>
      ${bet ? betBarHTML(bet) : ''}
      <button class="ms-btn yellow ms-play" data-play>PLAY<small>Survive 10:00 in ${esc(sg.short)}</small></button>
      <div class="ms-qas">
        ${canBetUI ? `<button class="ms-qa${bet ? ' on' : ''}" data-bet style="--qc:rgba(255,205,60,.14)"><span class="ms-qi">${ICON.dice}</span><div><b>${bet ? 'Your bet' : 'Place a bet'}</b><span>${bet ? `${fmt(bet.amount)} on ${esc(bet.label || tLabel(bet.sec))}` : 'Win up to 3x'}</span></div></button>` : ''}
        <button class="ms-qa" data-upg style="--qc:rgba(63,207,108,.14)"><span class="ms-qi">${ICON.upgrades}</span><div><b>Upgrades</b><span>${upg ? 'Ready to buy' : 'Boost every hero'}</span></div>${upg ? '<i class="ms-badge dot" aria-hidden="true"></i>' : ''}</button>
        ${canBetUI ? '' : `<button class="ms-qa" data-go="stages" style="--qc:rgba(91,155,255,.14)"><span class="ms-qi">${ICON.map}</span><div><b>Stages</b><span>Pick where to fight</span></div></button>`}
        ${chTileHTML(sg)}
      </div>
      ${M().missionList ? `<section class="ms-panel ms-mis" data-missions>${missionsHTML()}</section>` : ''}
      ${goal ? `<section class="ms-panel tight ms-goal r-${goal.reward}">${ICON.gift}<div>Free <em style="color:var(--rc)">${RNAME[goal.reward]}</em> hero: ${esc(goal.text)}</div></section>` : ''}
      ${tabBar('home')}`);
    wireChrome(el, nav, 'home');
    el.querySelector('[data-play]').addEventListener('click', () => nav.play());
    el.querySelectorAll('.ms-scene [data-go], .ms-qas [data-go]').forEach(b => b.addEventListener('click', () => nav.go(b.dataset.go)));
    el.querySelectorAll('[data-sheet]').forEach(b => b.addEventListener('click', () => heroSheet(b.dataset.sheet, nav, () => nav.go('home'))));
    el.querySelector('[data-upg]').addEventListener('click', () => nav.go('upgrades'));
    const cht = el.querySelector('[data-chtile]'); if (cht) cht.addEventListener('click', () => challengeSheet(sg.index));
    const bb = el.querySelector('[data-bet]'); if (bb) bb.addEventListener('click', () => betSheet(nav));
    const bc = el.querySelector('[data-betcancel]');
    if (bc) bc.addEventListener('click', () => {
      const b = curBet();
      if (has('clearBet') && M().clearBet()) { nav.go('home'); toast(`Bet cancelled. ${fmt(b ? b.amount : 0)} gold is back in your pocket.`); }
    });
    wireMissions(el, nav);
    const cv = el.querySelector('.ms-scene canvas');
    const paint = () => paintStage(cv, sg.id, 0.84, 1.2);
    paint();
    root.addEventListener('resize', paint);
    return () => root.removeEventListener('resize', paint);
  }

  // ---------------------------------------------------------------- BET (coins on the next run)
  const kShort = n => n >= 1000 ? (n / 1000) + 'k' : String(n);
  function betSheet(nav) {
    if (!has('betInfo')) return;
    const info = M().betInfo(), cur = curBet();
    const all = (info.allAmounts && info.allAmounts.length ? info.allAmounts : info.amounts) || [];
    const gold = S().gold, targets = info.targets || [];
    let amt = (info.amounts && info.amounts[0]) || 0, tgt = targets[0] ? targets[0].sec : 0, armed = false, tmr = 0;
    const h = info.atRisk;
    const riskHTML = (hc, sec) => hc ? `<div class="ms-risk r-${hc.rarity}"><span class="ms-rkpic">${framed(hc.id, 64)}</span>
        <div><b>${esc(hc.name)}</b><div class="ms-tags"><span class="ms-tag rar">${RNAME[hc.rarity]}</span>${hLevel(hc.id) > 1 ? `<span class="ms-tag">Lv ${hLevel(hc.id)}</span>` : ''}</div>
        <p>Relocked if you fall or give up before ${esc(tLabel(sec))}. Summon them again to get them back (level and shards are kept).</p></div></div>` : '';
    let html;
    if (cur) {
      html = `<h2 class="ms-shtitle">${ICON.dice}Your bet</h2>
        <p class="ms-shsub">It's riding on your next run.</p>
        <div class="ms-panel tight ms-list" style="margin-top:16px"><div class="ms-setrow"><span>Stake</span><b>${fmt(cur.amount)} gold</b></div>
          <div class="ms-setrow"><span>Survive until</span><b>${esc(cur.label || tLabel(cur.sec))}</b></div>
          <div class="ms-setrow"><span>Pays (${cur.mult}x)</span><b style="color:#8ff0ae">${fmt(cur.amount * cur.mult)} gold</b></div></div>
        ${cur.atRisk ? `<div class="ms-label">At risk if you lose</div>${riskHTML(cur.atRisk, cur.sec)}` : ''}
        <div class="ms-dact"><button class="ms-btn yellow big" data-close>Keep my bet</button><button class="ms-btn ghost" data-cancel>Cancel bet and get ${fmt(cur.amount)} gold back</button></div>`;
    } else if (!info.canBet) {
      html = `<h2 class="ms-shtitle">${ICON.dice}Bet on this run</h2>
        <p class="ms-shsub">Stake gold on how long you'll survive. Make it and you win 2x or 3x. Miss it and you lose the gold <b>and</b> your best hero.</p>
        <div class="ms-notice" style="margin-top:16px">${ICON.info}<div>${esc(info.reason || 'Betting is not available right now.')}</div></div>
        <div class="ms-dact"><button class="ms-btn grey big" data-close>OK</button></div>`;
    } else {
      html = `<h2 class="ms-shtitle">${ICON.dice}Bet on this run</h2>
        <p class="ms-shsub">Pick a stake and a time. Survive that long (dying after the mark still counts) and you win. Fall or give up before it and you lose the gold <b>and</b> the hero below.</p>
        <div class="ms-label">Stake<small>You have ${fmt(gold)} gold</small></div>
        <div class="ms-amts" role="radiogroup" aria-label="Stake">${all.map(a => `<button class="ms-opt" role="radio" data-amt="${a}" ${a > gold ? 'disabled' : ''}>${ICON.coin}${kShort(a)}</button>`).join('')}</div>
        <div class="ms-label">Survive until</div>
        <div class="ms-targets" role="radiogroup" aria-label="Target time">${targets.map(t => `<button class="ms-opt" role="radio" data-tgt="${t.sec}"><i class="ms-mult">${t.mult}x</i><b>${esc(t.label)}</b><small>Pays ${t.mult}x</small><em data-pay="${t.mult}"></em></button>`).join('')}</div>
        <div class="ms-label">At risk if you lose</div>
        <div data-risk>${riskHTML(h, tgt)}</div>
        <div class="ms-betsum"><span>You pay now<br><b data-pay-now></b></span><span class="win" style="text-align:right">You win<br><b data-win></b></span></div>
        <div class="ms-dact"><div class="ms-hint" data-confirm-hint></div><button class="ms-btn yellow big" data-place></button></div>`;
    }
    const sh = sheet(html, h ? h.rarity : 'common', null);
    const q = sel => sh.el.querySelector(sel);
    sh.el.querySelectorAll('[data-close]').forEach(b => b.addEventListener('click', () => sh.close(true)));
    const cn = q('[data-cancel]');
    if (cn) cn.addEventListener('click', () => { const a = cur.amount; if (M().clearBet()) { sh.close(true); nav.go('home'); toast(`Bet cancelled. ${fmt(a)} gold is back in your pocket.`); } });
    const place = q('[data-place]'); if (!place) return;
    const hint = q('[data-confirm-hint]');
    const tgtObj = () => targets.find(t => t.sec === tgt) || targets[0];
    const disarm = () => { armed = false; clearTimeout(tmr); place.classList.remove('red'); place.classList.add('yellow'); hint.textContent = ''; };
    function draw() {
      const t = tgtObj();
      sh.el.querySelectorAll('[data-amt]').forEach(b => { const on = +b.dataset.amt === amt; b.classList.toggle('on', on); b.setAttribute('aria-checked', on); });
      sh.el.querySelectorAll('[data-tgt]').forEach(b => { const on = +b.dataset.tgt === tgt; b.classList.toggle('on', on); b.setAttribute('aria-checked', on); });
      sh.el.querySelectorAll('[data-pay]').forEach(e => { e.textContent = 'Win ' + fmt(amt * +e.dataset.pay); });
      q('[data-pay-now]').textContent = fmt(amt) + ' gold';
      q('[data-win]').textContent = fmt(amt * t.mult) + ' gold';
      q('[data-risk]').innerHTML = riskHTML(h, t.sec);
      place.textContent = armed ? `Confirm: risk ${fmt(amt)} gold${h ? ' + ' + h.name : ''}` : `Place bet: ${fmt(amt)} gold on ${t.label}`;
    }
    sh.el.querySelectorAll('[data-amt]').forEach(b => b.addEventListener('click', () => { amt = +b.dataset.amt; disarm(); draw(); }));
    sh.el.querySelectorAll('[data-tgt]').forEach(b => b.addEventListener('click', () => { tgt = +b.dataset.tgt; disarm(); draw(); }));
    place.addEventListener('click', () => {
      const t = tgtObj();
      if (!armed) {
        armed = true; place.classList.remove('yellow'); place.classList.add('red');
        hint.textContent = `Tap again to confirm. Losing costs ${fmt(amt)} gold${h ? ' and relocks ' + h.name : ''}.`;
        draw();
        tmr = setTimeout(() => { disarm(); draw(); }, 6000);
        return;
      }
      clearTimeout(tmr);
      if (!M().placeBet(amt, t.sec)) { disarm(); draw(); toast("Couldn't place that bet. Check your gold and try again."); return; }
      sh.close(true);
      nav.go('home');
      toast(`Bet placed! Survive ${t.label} to win ${fmt(amt * t.mult)} gold.`);
    });
    draw();
  }

  // ---------------------------------------------------------------- SETTINGS
  function codeMessage(r) {
    if (r.ok) {
      const bits = [];
      const full = n => (+n || 0).toLocaleString('en-US');
      if (r.gold) bits.push(`+${full(r.gold)} gold`);
      if (r.tokens) bits.push(`+${full(r.tokens)} Prize Token${r.tokens === 1 ? '' : 's'}`);
      if (r.admin) return `Test code: all heroes unlocked${r.heroesAdded ? ' (' + r.heroesAdded + ' new)' : ''}. Reopen Heroes to see them.`;
      if (r.hero) return `${(hero(r.hero.id) || r.hero).name || 'A new hero'} unlocked!` + (bits.length ? ' Plus ' + bits.join(' and ') + '.' : '');
      return 'Code accepted! ' + (bits.join(' and ') || r.label || '');
    }
    switch (r.reason) {
      case 'used': return 'That code has already been used.';
      case 'empty': return 'Type a code first.';
      case 'storage': return 'Could not save on this device. Try again.';
      case 'toomany': return `This code only works for accounts with fewer than ${r.max != null ? r.max + 1 : 7} heroes.`;
      default: return "That code doesn't exist. Check the spelling and try again.";
    }
  }
  function settingsSheet(nav, focusCode) {
    const s = S(), st = s.stats || {};
    const mins = Math.floor((st.timePlayed || 0) / 60);
    const row = (k, v) => `<div class="ms-setrow"><span>${k}</span><b>${v}</b></div>`;
    const sh = sheet(`<h2 class="ms-shtitle">Settings</h2>
      <div class="ms-label">Locker codes</div>
      <div class="ms-panel ms-code">
        <p>Got a code from a friend or the Shop? Each code works once.</p>
        <form class="ms-coderow" data-codeform autocomplete="off">
          <input class="ms-codein" data-code type="text" inputmode="text" autocapitalize="characters" spellcheck="false" maxlength="24" placeholder="Enter code" aria-label="Locker code">
          <button class="ms-btn yellow" type="submit">Redeem</button>
        </form>
        <div class="ms-codemsg" data-codemsg aria-live="polite"></div>
      </div>
      <div class="ms-label">Your stats</div>
      <div class="ms-panel tight ms-list">
        ${row('Heroes unlocked', s.unlocked.length + ' / ' + heroes().length)}
        ${row('Runs played', fmt(st.runs || 0))}
        ${row('Baddies defeated', fmt(st.kills || 0))}
        ${row('Time played', mins >= 60 ? Math.floor(mins / 60) + 'h ' + (mins % 60) + 'm' : mins + 'm')}
        ${row('Gold earned', fmt(st.goldEarned || 0))}
        ${st.betsWon || st.betsLost ? row('Bets won / lost', fmt(st.betsWon || 0) + ' / ' + fmt(st.betsLost || 0)) : ''}
      </div>
      <div class="ms-label">Danger zone</div>
      <div class="ms-panel ms-danger">
        <p>Reset wipes all heroes, gold, levels, upgrades, stages and missions on this device. You keep nothing, and it can't be undone.</p>
        <button class="ms-btn red" data-reset>Reset account</button>
      </div>
      <p class="ms-setfoot">Mashup Mayhem: Survivors<br>Progress is saved on this device only.</p>`, 'common');
    const form = sh.el.querySelector('[data-codeform]'), cin = sh.el.querySelector('[data-code]'), cmsg = sh.el.querySelector('[data-codemsg]');
    form.addEventListener('submit', e => {
      e.preventDefault();
      const r = M().redeemCode ? M().redeemCode(cin.value) : { ok: false, reason: 'invalid' };
      cmsg.className = 'ms-codemsg ' + (r.ok ? 'good' : 'bad');
      cmsg.textContent = codeMessage(r);
      if (r.ok) {
        cin.value = ''; cin.blur(); refreshGold(document); refreshTabBadges(document);
        if (r.hero && r.hero.id) {
          // a hero code: celebrate like a summon, then redraw the screen underneath
          const hc = hero(r.hero.id) || r.hero;
          summonReveal({ results: [{ id: hc.id, name: hc.name, rarity: hc.rarity, isNew: true }] }, () => { sh.close(true); nav.go(nav.current === 'result' || nav.current === 'run' || !nav.current ? 'home' : nav.current); }, nav);
        }
      }
    });
    if (focusCode) setTimeout(() => { try { cin.focus(); } catch (e) { /* */ } }, 50);
    const btn = sh.el.querySelector('[data-reset]');
    let armed = false, tmr = 0;
    btn.addEventListener('click', () => {
      if (!armed) {
        armed = true; btn.textContent = 'Tap again to wipe everything'; btn.classList.add('armed');
        tmr = setTimeout(() => { armed = false; btn.textContent = 'Reset account'; btn.classList.remove('armed'); }, 4000);
        return;
      }
      clearTimeout(tmr);
      M().reset();
      try { localStorage.removeItem('mashup.surv.tut'); } catch (e) { /* storage blocked */ }
      sh.close(true);
      nav.go('home');
    });
  }

  // ---------------------------------------------------------------- HEROES
  const view = { filter: 'all' };
  function tileHTML(c) {
    const s = S(), own = s.unlocked.includes(c.id), sel = s.hero === c.id;
    const isNew = own && !(s.seen && s.seen[c.id]) && !M().starters().includes(c.id);
    const lv = own ? hLevel(c.id) : 0, up = own && canLevel(c.id);
    const shN = own && M().heroShards ? M().heroShards(c.id) : 0, shT = own && M().levelShards ? M().levelShards(lv) : 0;
    const shop = !own && c.shopOnly;
    return `<button class="ms-tile r-${c.rarity}${own ? '' : shop ? ' shoponly' : ' locked'}${sel ? ' sel' : ''}${up ? ' canlv' : ''}" data-id="${c.id}" aria-label="${esc(own ? c.name + ', ' + RNAME[c.rarity] + ', level ' + lv + (sel ? ', in use' : '') + (up ? ', can level up' : '') : shop ? c.name + ', shop exclusive ' + RNAME[c.rarity] + ' hero, locked' : 'Locked ' + RNAME[c.rarity] + ' hero')}">
      ${sel ? '<i class="ms-inuse">IN USE</i>' : ''}${isNew ? '<i class="ms-new">NEW</i>' : ''}${up ? `<i class="ms-tup" aria-hidden="true">${ICON.up}</i>` : ''}${shop ? '<i class="ms-shoptag">SHOP</i>' : ''}
      <div class="ms-tface">${framed(c.id, 80)}${own ? `${lv > 1 ? `<i class="ms-lv hi">Lv<b>${lv}</b></i>` : ''}${shN && shT ? `<i class="ms-tsh"><b style="width:${Math.min(100, shN / shT * 100).toFixed(0)}%"></b></i>` : ''}` : shop ? `<i class="ms-tlock">${ICON.lock}</i>` : '<div class="ms-q">?</div>'}</div>
      <div class="ms-tname">${own || shop ? esc(c.name) : '???'}</div></button>`;
  }
  function showHeroes(mainEl, nav) {
    const s = S(), all = heroes(), own = s.unlocked.length;
    if (view.filter !== 'owned') view.filter = 'all';
    const list = all.filter(c => view.filter === 'all' || s.unlocked.includes(c.id));
    let grid = '';
    ['common', 'rare', 'epic', 'legendary', 'mythic'].forEach(r => {
      const cs = list.filter(c => c.rarity === r).sort((a, b) => (s.unlocked.includes(b.id) - s.unlocked.includes(a.id)) || a.name.localeCompare(b.name));
      if (!cs.length) return;
      const have = cs.filter(c => s.unlocked.includes(c.id)).length, tot = all.filter(c => c.rarity === r).length;
      grid += `<div class="ms-sec r-${r}">${RNAME[r]} <small>${view.filter === 'all' ? `${have}/${cs.length}` : `${have}/${tot}`}</small></div>` + cs.map(tileHTML).join('');
    });
    const el = mount(mainEl, 'ms-heroes', `${header({ title: 'Heroes' })}
      <div class="ms-herohead">
        <div class="ms-seg" role="tablist" aria-label="Show heroes">
          <button role="tab" class="${view.filter === 'owned' ? 'on' : ''}" aria-selected="${view.filter === 'owned'}" data-f="owned">Unlocked <small>${own}</small></button>
          <button role="tab" class="${view.filter === 'all' ? 'on' : ''}" aria-selected="${view.filter === 'all'}" data-f="all">All <small>${all.length}</small></button>
        </div>
        <div class="ms-prog" role="progressbar" aria-label="Heroes unlocked" aria-valuemin="0" aria-valuemax="${all.length}" aria-valuenow="${own}"><b style="width:${(own / Math.max(1, all.length) * 100).toFixed(1)}%"></b></div>
        <div class="ms-sub" style="margin-top:-4px">${own} of ${all.length} heroes unlocked. Tap a hero for details.</div>
      </div>
      <div class="ms-grid">${grid || '<div class="ms-empty">Nobody here yet.</div>'}</div>
      ${tabBar('heroes')}`);
    wireChrome(el, nav, 'heroes');
    // NEW tags show for this visit; the tab badge clears once you've looked
    const sn = (s.seen = s.seen || {}); let ch = false;
    s.unlocked.forEach(id => { if (!sn[id]) { sn[id] = 1; ch = true; } });
    if (ch) { M().save(); refreshTabBadges(el); }
    el.querySelectorAll('[data-f]').forEach(b => b.addEventListener('click', () => {
      if (view.filter === b.dataset.f) return;
      view.filter = b.dataset.f; nav.go('heroes');
    }));
    el.querySelectorAll('.ms-tile[data-id]').forEach(b => b.addEventListener('click', () => heroSheet(b.dataset.id, nav, () => {
      const sc = el.scrollTop; nav.go('heroes'); if (mainEl.firstChild) mainEl.firstChild.scrollTop = sc;
    })));
  }
  function levelBoxHTML(id) {
    const M_ = M(); if (!M_.levelUpCost) return '';
    const lv = hLevel(id), cost = M_.levelUpCost(id), max = !cost;
    const sh = M_.heroShards(id), need = max ? 0 : cost.shards, f = max ? 1 : Math.min(1, sh / Math.max(1, need));
    const now = M_.levelBonus(lv), nxt = max ? now : M_.levelBonus(lv + 1);
    let btn = '', why = '';
    if (max) btn = `<div class="ms-lvmax">${ICON.star.replace('class="ms-ico"', 'class="ms-ico" style="color:#ffd34d"')} Max level reached</div>`;
    else {
      btn = `<button class="ms-btn ${cost.ok ? 'green' : 'grey'} ms-lvbtn" data-lvup ${cost.ok ? '' : 'disabled'}>${ICON.upw} Level up<span class="ms-cost">${ICON.coin}${fmt(cost.gold)}</span></button>`;
      if (sh < need) why = `Need ${plural(need - sh, 'more shard')}. Summon duplicates of this hero to get them.`;
      else if (S().gold < cost.gold) why = `Need ${fmt(cost.gold - S().gold)} more gold.`;
    }
    return `<div class="ms-card2 ms-lvbox" data-lvbox><h4>Level</h4>
      <div class="ms-lvhead"><div class="ms-lvn"><small>LV</small><b>${lv}</b></div>
        <div class="ms-lvmid"><div class="ms-shrow"><span>${ICON.shard}Shards</span><em>${max ? 'MAX' : `${sh} / ${need}`}</em></div>
          <div class="ms-shbar${f >= 1 ? ' full' : ''}"><b style="width:${(f * 100).toFixed(1)}%"></b></div>
          <div class="ms-lvnext">${max ? `<b>${pct(now)}</b> damage and HP` : `Lv ${lv + 1}: <b>${pct(nxt)}</b> damage and HP${lv > 1 ? ` <i>(now ${pct(now)})</i>` : ''}`}</div></div></div>
      ${btn}${why ? `<div class="ms-lvwhy">${why}</div>` : ''}</div>`;
  }
  const KIND_NAME = { projectile: 'Shooter', spread: 'Spread shot', orbit: 'Orbiter', aura: 'Aura', zone: 'Puddles', chain: 'Chain zap', boomerang: 'Boomerang',
    lob: 'Lobbed blast', beam: 'Beam', nova: 'Shockwave', summon: 'Helpers', whip: 'Melee swipe', rain: 'Sky drop', mine: 'Traps' };
  function weaponBoxHTML(w) {
    const evo = w.evolution && weaponById(w.evolution), need = w.evolvesWith && weaponById(w.evolvesWith);
    return `<div class="ms-card2 ms-wpnbox"><h4>Starting attack<small>${esc(KIND_NAME[w.kind] || '')}</small></h4>
      <div class="ms-wrow"><span class="ms-wbox">${weaponIcon(w.id, 52)}</span><div><b>${esc(w.name)}</b><p>${esc(w.desc || '')}</p></div></div>
      ${evo ? `<div class="ms-evorow"><span class="ms-wbox sm">${weaponIcon(evo.id, 32)}</span><div>Evolves into <b>${esc(evo.name)}</b><small>Max level + ${esc(need ? need.name : 'its partner item')}, then open a chest</small></div></div>` : ''}</div>`;
  }
  function superBoxHTML(id) {
    const sp = heroSuper(id);
    return `<div class="ms-card2 ms-superbox" style="--sc:${esc(sp.color)}"><h4>${ICON.bolt} Super move<small>${esc(sp.typeName || '')}</small></h4>
      <div class="ms-wrow"><span class="ms-supic">${superIcon(sp, 48)}</span><div><b>${esc(sp.name)}</b><p>${esc(sp.desc)}</p></div></div></div>`;
  }
  function ratingsOf(id, k) {
    try { if (W() && W().heroRatings) return W().heroRatings(id); } catch (e) { /* fall through */ }
    return (k && k.ratings) || null;
  }
  function whyHTML(c, rt) {
    if (!rt) return '';
    const reason = rt.reason || (W() && W().RARITY_REASON && W().RARITY_REASON[c.rarity]) || '';
    const bar = (l, v) => `<span>${l}</span><i role="img" aria-label="${l} ${v} out of 10"><b style="width:${Math.max(4, Math.min(100, v * 10)).toFixed(0)}%"></b></i><em>${(+v).toFixed(1).replace(/\.0$/, '')}</em>`;
    return `<div class="ms-why"><h4>Why ${RNAME[c.rarity]}?<small>Ratings out of 10</small></h4>
      ${reason ? `<p>${esc(reason)}</p>` : ''}
      <div class="ms-rates">${bar('Fame', rt.fame)}${bar('Power', rt.power)}${bar('Speed', rt.speed)}${bar('Skill', rt.skill)}</div>
      <div class="ms-rnote2">Power sets max HP, Speed sets move speed, Skill adds damage. Fame is how famous they are. Higher rarities rate higher in every stat.</div></div>`;
  }
  function heroSheet(id, nav, refresh) {
    const c = hero(id); if (!c) return;
    const s = S(), own = s.unlocked.includes(id);
    const k = kit(id), w = k && weaponById(k.startWeapon), rt = ratingsOf(id, k);
    if (own) markSeen(id);
    const bonusKeys = k && k.bonus ? Object.keys(k.bonus).filter(st => +k.bonus[st]) : [];
    const bon = bonusKeys.map(st => `<span>${esc(bonusText(st, k.bonus[st]))}</span>`).join('');
    const spd = k && k.speed;
    let dirty = false;
    const body = () => {
      const sel = S().hero === id, lv = own ? hLevel(id) : 0, lb = own ? M().levelBonus(lv) : 0;
      const hp = k && k.hp ? Math.round(k.hp * (1 + lb)) : 0;
      return `
      <div class="ms-dhead"><div class="ms-dpic${own || c.shopOnly ? '' : ' locked'}">${framed(id, 150, 1.12)}</div>
        <div class="ms-dinfo"><div class="ms-tags"><span class="ms-tag rar">${RNAME[c.rarity]}</span><span class="ms-tag">${esc(ROLE[c.role] || c.role || '')}</span></div>
          <h2 class="ms-dname">${own || c.shopOnly ? esc(c.name) : 'Mystery hero'}</h2>
          <div class="ms-fr">${esc(c.franchise || '')}</div>
          ${own ? `<div class="ms-tags">${sel ? `<span class="ms-tag ok">${ICON.check} In use</span>` : ''}<span class="ms-tag">Level ${lv}</span></div>` : `<div class="ms-tags"><span class="ms-tag">${ICON.lock} Locked</span>${c.shopOnly ? '<span class="ms-tag shop">Shop exclusive</span>' : ''}</div>`}</div></div>
      ${own && c.quip ? `<div class="ms-quip">&ldquo;${esc(c.quip)}&rdquo;</div>` : ''}
      ${whyHTML(c, rt)}
      ${k && (hp || spd) ? `<div class="ms-stats">
        ${hp ? `<div class="ms-stat"><small>Max HP</small><b>${hp}${lb ? `<i>+${Math.round(lb * 100)}%</i>` : ''}</b></div>` : ''}
        ${spd ? `<div class="ms-stat"><small>Speed</small><b>${spd < 5 ? 'x' + (+spd).toFixed(2) : Math.round(spd)}</b></div>` : ''}
        <div class="ms-stat"><small>Overall</small><b>${rt ? (+rt.total).toFixed(1).replace(/\.0$/, '') : '-'}<i style="color:var(--tx3)">/40</i></b></div>
        ${bon ? `<div class="ms-stat wide"><small>Hero bonuses</small><div class="ms-bon">${bon}</div></div>` : ''}</div>` : ''}
      ${w ? weaponBoxHTML(w) : ''}
      ${superBoxHTML(id)}
      ${own ? levelBoxHTML(id) : ''}
      ${own ? '' : c.shopOnly ? `<div class="ms-notice" style="margin-top:16px">${ICON.bag}<div><b>Shop exclusive: get it in the Shop.</b> ${esc(c.name)} can't be summoned, won or earned. The Shop is the only way in.</div></div>` : c.rarity === 'mythic' ? `<div class="ms-hint" style="margin-top:16px">Mythic is the rarest class there is: ${M().ODDS.mythic}% per summon, or a ${M().JACKPOT_ODDS.mythic}% share of Arcade jackpots. Stage rewards never give one.</div>` : `<div class="ms-hint" style="margin-top:16px">Summon heroes with gold (${RNAME[c.rarity]}: ${M().ODDS[c.rarity]}% per pull), or reach milestones for a free hero.</div>`}
      <div class="ms-dact">${own
        ? (sel ? `<button class="ms-btn yellow big" data-play>Play with ${esc(c.name.split(' ')[0])}</button>`
               : `<button class="ms-btn green big" data-sel>${ICON.check} Select hero</button>`)
        : c.shopOnly ? `<button class="ms-btn yellow big" data-toshop>${ICON.bag} Get it in the Shop</button>`
        : `<button class="ms-btn purple big" data-sum>${ICON.summon} Go to Summon</button>`}</div>`;
    };
    const sh = sheet(`<div data-body>${body()}</div>`, c.rarity, () => { if (dirty || own) { if (refresh) refresh(); } }, { tall: true });
    const holder = sh.el.querySelector('[data-body]');
    function wire() {
      const b1 = holder.querySelector('[data-sel]');
      if (b1) b1.addEventListener('click', () => { M().selectHero(id); dirty = true; sh.close(); toast(`${c.name} is ready to fight.`); });
      const b2 = holder.querySelector('[data-sum]');
      if (b2) b2.addEventListener('click', () => { sh.close(true); nav.go('summon'); });
      const b5 = holder.querySelector('[data-toshop]');
      if (b5) b5.addEventListener('click', () => { sh.close(true); nav.go('shop'); });
      const b3 = holder.querySelector('[data-play]');
      if (b3) b3.addEventListener('click', () => { sh.close(true); nav.play(); });
      const b4 = holder.querySelector('[data-lvup]');
      if (b4) b4.addEventListener('click', () => {
        const before = S().gold;
        if (!M().levelUpHero(id)) return;
        dirty = true;
        const sc = sh.el.scrollTop;
        holder.innerHTML = body(); wire(); sh.el.scrollTop = sc;
        const box = holder.querySelector('[data-lvbox]');
        if (box && !reduced()) {
          box.classList.add('pop');
          const rib = document.createElement('div'); rib.className = 'ms-lvrib'; rib.textContent = 'LEVEL ' + hLevel(id) + '!'; box.appendChild(rib);
          later(() => rib.remove(), 1400);
          const bar = box.querySelector('.ms-shbar b');
          if (bar) { const w = bar.style.width; bar.style.transition = 'none'; bar.style.width = '100%'; void bar.offsetWidth; bar.style.transition = ''; bar.style.width = w; }
        }
        // the screen under the sheet shows the new gold total
        const scr = document.querySelector('#main .ms');
        if (scr) goldTo(scr, before, 0);
      });
    }
    wire();
  }

  // ---------------------------------------------------------------- SUMMON
  const PORTAL_COL = { common: ['#7fb2ff', '#c8e0ff'], rare: ['#ff9f2e', '#ffe08a'], epic: ['#b366ff', '#ff8af0'], legendary: ['#ffd34d', '#ff7a2b'], mythic: ['#ff4fa0', '#2fd6ff'] };
  function portalHTML(peek) {
    const gems = [[50, -3], [97, 50], [50, 103], [3, 50]].map(([x, y]) => `<i class="ms-gemst" style="left:calc(${x}% - 11px);top:calc(${y}% - 11px)"></i>`).join('');
    return `<div class="ms-portal"><div class="ms-arch"></div><div class="ms-swirl"></div>${gems}${peek ? `<div class="ms-peek">${portrait(peek, 96)}</div>` : ''}</div>`;
  }
  function showSummon(mainEl, nav) {
    const s = S(), M_ = M();
    const locked = heroes().filter(c => !s.unlocked.includes(c.id) && !c.shopOnly);
    const peek = locked.length ? locked[(s.stats.summons * 7 + 3) % locked.length].id : null;
    const miles = M_.MILESTONES.map(m => {
      const done = s.milestones[m.id];
      return `<div class="ms-mile r-${m.reward}${done ? ' done' : ''}"><span class="ms-mi">${done ? framed(done, 40) : ICON.gift}</span><span>${esc(m.text)}</span><em>${done ? 'Got it' : RNAME[m.reward]}</em></div>`;
    }).join('');
    const tk = s.tickets || 0;
    const el = mount(mainEl, 'ms-summon', `${header({ title: 'Summon' })}
      <section class="ms-portalbox">
        <div class="ms-h">The Mayhem Portal${tk ? ` &middot; ${plural(tk, 'ticket')}` : ''}</div>
        ${portalHTML(peek)}
        <div class="ms-hint" style="color:#e2d4ff">Who's in there? Only one way to find out.</div>
        <div class="ms-sumbtns">
          ${tk ? `<button class="ms-btn tk" data-n="1" data-ticket>Summon x1<span class="ms-cost">${ICON.ticket}FREE</span><small>Uses 1 ticket</small></button>`
            : `<button class="ms-btn green" data-n="1" ${s.gold < M_.SUMMON_COST ? 'disabled' : ''}>Summon x1<span class="ms-cost">${ICON.coin}${fmt(M_.SUMMON_COST)}</span><small>1 hero</small></button>`}
          <button class="ms-btn purple" data-n="10" ${s.gold < M_.SUMMON10_COST ? 'disabled' : ''}>Summon x10<span class="ms-cost">${ICON.coin}${fmt(M_.SUMMON10_COST)}</span><small>Epic or better guaranteed</small></button>
        </div>
        ${s.gold < M_.SUMMON_COST && !tk ? `<div class="ms-hint" style="color:#ffe08a;margin-top:12px">Need ${fmt(M_.SUMMON_COST - s.gold)} more gold. Go survive something, or <button class="ms-link" data-shop style="min-height:0;padding:0;color:#ffe08a;text-decoration:underline">top up in the Shop</button>.</div>` : ''}
      </section>
      <section class="ms-panel"><div class="ms-h">Odds<small>${M_.DUP_SHARDS ? 'Duplicates give hero shards' : 'Duplicates turn into gold'}</small></div>
        <div class="ms-odds">${M_.RARITIES.map(r => `<div class="ms-odd r-${r}"><b>${M_.ODDS[r]}%</b><span>${RNAME[r]}</span><small>${M_.DUP_SHARDS ? `${ICON.shard}+${M_.DUP_SHARDS[r]}` : `dup +${M_.DUP_GOLD[r]}`}</small></div>`).join('')}</div>
        ${M_.DUP_SHARDS ? `<div class="ms-sub" style="margin-top:12px">Shards level a hero up: +6% damage and +6% HP per level, up to Lv ${M_.MAX_HERO_LEVEL}.</div>` : ''}</section>
      <section class="ms-panel"><div class="ms-h">${ICON.gift} Free heroes<small>Milestones</small></div><div style="margin-top:6px">${miles}</div></section>
      ${tabBar('summon')}`);
    wireChrome(el, nav, 'summon');
    el.querySelectorAll('[data-n]').forEach(b => b.addEventListener('click', () => {
      const res = M_.summon(+b.dataset.n, undefined, b.hasAttribute('data-ticket') ? { ticket: true } : null);
      if (!res) return;
      refreshGold(el);
      summonReveal(res, () => nav.go('summon'), nav);
    }));
  }
  function dupNote(x) {
    if (!x.shards) return `<div class="ms-rnote dup">Duplicate: +${x.gold} ${ICON.coin}</div>`;
    const need = x.shardsNeed || 0, f = need ? Math.min(1, x.shardsNow / need) : 1;
    return `<div class="ms-rnote dup"><div class="ms-rn1">Duplicate! <span class="sh">+${x.shards}${ICON.shard}</span><span>+${x.gold}${ICON.coin}</span></div>
      ${need ? `<div class="ms-shbar${f >= 1 ? ' full' : ''}"><b style="width:${(f * 100).toFixed(0)}%"></b><span>Lv ${x.level} &rarr; ${x.level + 1}: ${x.shardsNow} / ${need}</span></div>` : ''}
      ${x.canLevel ? `<div class="ms-rn2">${ICON.up} Ready to level up!</div>` : ''}</div>`;
  }
  function summonReveal(res, done, nav) {
    injectCSS();
    const list = res.results;
    const best = list.reduce((a, x) => (RORD[x.rarity] > RORD[a.rarity] ? x : a), list[0]);
    const scr = document.createElement('div');
    scr.className = 'ms-sumscr';
    scr.setAttribute('role', 'dialog'); scr.setAttribute('aria-label', 'Summon');
    document.body.appendChild(scr);
    let i = 0, phase = 'charge';
    const finish = () => { clearTimers(); scr.remove(); done && done(); };
    function charge() {
      phase = 'charge';
      const tellRar = list.length > 1 ? best.rarity : list[i].rarity;
      scr.className = 'ms-sumscr charge';
      scr.innerHTML = `<div class="ms-rays"></div>${portalHTML(null)}<div class="ms-tapmsg">Summoning...</div>`;
      // the portal shifts colour to hint the rarity (a slow tint, no flashing)
      later(() => { const sw = scr.querySelector('.ms-swirl'); if (sw) { const pc = PORTAL_COL[tellRar]; sw.style.setProperty('--pc1', pc[0]); sw.style.setProperty('--pc2', pc[1]); } }, 550);
      later(reveal, 1400);
    }
    function reveal() {
      clearTimers();
      phase = 'reveal';
      const x = list[i], c = hero(x.id) || { name: x.name, franchise: '' };
      const glow = RCOL[x.rarity] || '#fff';
      scr.className = 'ms-sumscr reveal';
      scr.style.setProperty('--glow', glow);
      scr.innerHTML = `<div class="ms-rays"></div>${list.length > 1 ? `<div class="ms-sumcount">${i + 1} / ${list.length}</div><button class="ms-btn grey small ms-skip" data-skip>Skip all</button>` : ''}
        <div class="ms-reveal r-${x.rarity}">
          <div class="ms-rpic fly">${x.isNew ? '<i class="ms-newbig">NEW!</i>' : ''}${framed(x.id, 240, 1.08)}</div>
          <div class="ms-rrar">${RNAME[x.rarity]}</div>
          <h2 class="ms-rname">${esc(c.name)}</h2>
          <div class="ms-rfr">${esc(c.franchise || '')}</div>
          ${x.isNew ? `<div class="ms-rnote">Unlocked! Ready to play.</div>` : dupNote(x)}
        </div>
        <div class="ms-tapmsg">Tap to ${i + 1 < list.length ? 'continue' : 'close'}</div>`;
      later(() => { scr.classList.add('lit'); phase = 'lit'; }, 250);
      const sk = scr.querySelector('[data-skip]');
      if (sk) sk.addEventListener('click', e => { e.stopPropagation(); summary(); });
    }
    function summary() {
      clearTimers();
      phase = 'summary';
      scr.className = 'ms-sumscr reveal lit';
      scr.style.setProperty('--glow', RCOL[best.rarity]);
      const news = list.filter(x => x.isNew).length;
      scr.innerHTML = `<div class="ms-rays"></div><div class="ms-sumgrid">
        <h2 class="ms-title" style="justify-content:center">Summon results</h2>
        <div class="ms-hint" style="color:#e2d4ff">${news} new hero${news === 1 ? '' : 'es'}${res.shards ? `, +${fmt(res.shards)} shards` : ''}${res.goldBack ? `, +${fmt(res.goldBack)} gold` : ''}</div>
        <div class="ms-grid">${list.map((x, k) => `<div class="ms-tile r-${x.rarity}${x.canLevel ? ' canlv' : ''}" style="animation-delay:${k * 60}ms">${x.isNew ? '<i class="ms-new">NEW</i>' : x.shards ? `<i class="ms-dupg sh">+${x.shards}${ICON.shard}</i>` : `<i class="ms-dupg">+${x.gold}</i>`}${x.canLevel ? `<i class="ms-tup">${ICON.up}</i>` : ''}<div class="ms-tface">${framed(x.id, 64)}</div><div class="ms-tname">${esc(x.name)}</div></div>`).join('')}</div>
        ${list.some(x => x.canLevel) ? `<div class="ms-hint" style="color:#9ff0b6">${ICON.up} Heroes with an arrow can level up in Heroes.</div>` : ''}
        <button class="ms-btn yellow wide big" data-ok>Nice!</button></div>`;
      scr.querySelector('[data-ok]').addEventListener('click', e => { e.stopPropagation(); finish(); });
    }
    scr.addEventListener('click', () => {
      if (phase === 'charge') return reveal();
      if (phase === 'reveal') { scr.classList.add('lit'); phase = 'lit'; return; }
      if (phase === 'lit') { i++; if (i < list.length) return reveal(); return list.length > 1 ? summary() : finish(); }
    });
    if (reduced()) reveal(); else charge();
  }

  // ---------------------------------------------------------------- UPGRADES (reached from Play)
  function showUpgrades(mainEl, nav, arg) {
    const s = S(), M_ = M();
    const rows = M_.UPGRADES.map(u => {
      const l = s.upgrades[u.id] || 0, cost = M_.upgradeCost(u.id), max = cost == null;
      let pips = ''; for (let k = 0; k < u.max; k++) pips += `<i class="${k < l ? 'on' : ''}"></i>`;
      return `<div class="ms-urow${arg && arg.pop === u.id ? ' pop' : ''}" data-u="${u.id}"><span class="ms-uic">${UPG_ICON[u.id] || ICON.upgrades}</span>
        <div class="ms-ut"><b>${esc(u.name)}</b><p>${esc(u.desc)}</p>
          <span class="ms-uv">${esc(u.stat)} ${l ? M_.fmtUpgrade(u.id, l) : '+0'}${max ? '' : ` <i>&rarr;</i> ${M_.fmtUpgrade(u.id, l + 1)}`}</span>
          <div class="ms-pips" aria-label="Level ${l} of ${u.max}">${pips}</div></div>
        ${max ? '<button class="ms-btn grey" disabled>MAX</button>'
              : `<button class="ms-btn ${s.gold >= cost ? 'green' : 'grey'}" data-buy="${u.id}" ${s.gold >= cost ? '' : 'disabled'}><small>Lv ${l + 1}</small><span class="ms-cost">${ICON.coin}${fmt(cost)}</span></button>`}</div>`;
    }).join('');
    const spent = M_.UPGRADES.some(u => s.upgrades[u.id] > 0);
    const el = mount(mainEl, 'ms-upgrades', `${header({ title: 'Upgrades', back: true })}
      <div class="ms-sub">Permanent boosts for every hero, every run.</div>
      <section class="ms-panel">${rows}</section>
      ${spent ? '<button class="ms-btn ghost small" data-refund style="align-self:center">Refund all upgrades</button>' : ''}
      ${tabBar('home')}`);
    wireChrome(el, nav, 'upgrades', 'home');
    el.querySelectorAll('[data-buy]').forEach(b => b.addEventListener('click', () => {
      if (!M_.buyUpgrade(b.dataset.buy)) return;
      const sc = el.scrollTop; nav.go('upgrades', { pop: b.dataset.buy }); if (mainEl.firstChild) mainEl.firstChild.scrollTop = sc;
    }));
    const rf = el.querySelector('[data-refund]');
    if (rf) rf.addEventListener('click', () => {
      if (rf.dataset.sure) { M_.refundUpgrades(); nav.go('upgrades'); toast('All upgrades refunded.'); return; }
      rf.dataset.sure = 1; rf.textContent = 'Tap again to refund everything'; rf.classList.remove('ghost'); rf.classList.add('yellow');
    });
  }

  // ---------------------------------------------------------------- STAGES
  // bosses for a stage (engine data optional: missing pieces just drop out)
  function stageBosses(i) {
    try { const P = HK.run && HK.run.stagePool && HK.run.stagePool(i); if (P) return P.mini.concat([P.boss]).filter(Boolean); } catch (e) { /* no engine */ }
    return [];
  }
  // the stage's landmarks, with found flags from the save (engine + save optional)
  function stageMarks(sg) { try { return M().landmarkList ? M().landmarkList(sg.id) : []; } catch (e) { return []; } }
  const poiIcon = (kind, size, dim) => { try { return HK.worldart.poiSVG(kind, size, dim); } catch (e) { return ''; } };
  const chList = i => { try { return M().challengeList ? M().challengeList(i) : []; } catch (e) { return []; } };
  // Play screen: the selected stage's challenges and landmarks, one tap away
  function chTileHTML(sg) {
    const ch = chList(sg.index), marks = stageMarks(sg);
    if (!ch.length && !marks.length) return '';
    const done = ch.filter(c => c.done).length, found = marks.filter(m => m.found).length;
    const next = ch.find(c => !c.done);
    return `<button class="ms-qa ms-qawide" data-chtile style="--qc:rgba(255,207,61,.14)" aria-label="Challenges for ${esc(sg.short)}: ${done} of ${ch.length} done, ${found} of ${marks.length} landmarks found">
      <span class="ms-qi">${ICON.trophy}</span><div><b>Challenges <em class="ms-qacount">${done}/${ch.length}</em></b><span>${next ? esc(next.name + ': ' + next.text) : 'All done here. Nice!'}</span></div>
      <span class="ms-qamarks" aria-hidden="true">${ICON.map}${found}/${marks.length}</span></button>`;
  }
  function stageStrip(sg) {
    const bosses = stageBosses(sg.index), marks = stageMarks(sg), ch = chList(sg.index);
    const done = ch.filter(c => c.done).length, found = marks.filter(m => m.found).length;
    const bh = bosses.map((c, k) => `<span class="ms-sxb${k === bosses.length - 1 ? ' fin' : ''}">${framed(c.id, 32)}</span>`).join('');
    const lh = marks.map(m => `<span class="ms-sxl${m.found ? '' : ' lk'}">${m.found ? poiIcon(m.kind, 24) : '<b class="ms-sxq">?</b>'}</span>`).join('');
    const label = `${sg.short}: bosses, landmarks (${found} of ${marks.length} found) and challenges, ${done} of ${ch.length} done`;
    return `<button class="ms-scx" data-ch="${sg.index}" aria-label="${esc(label)}">${bh ? `<div class="ms-sxg"><em>Bosses</em><div>${bh}</div></div>` : ''}${lh ? `<div class="ms-sxg"><em>Challenges &middot; landmarks ${found}/${marks.length}</em><div>${lh}</div></div>` : ''}
      ${ch.length ? `<div class="ms-sxc${done === ch.length ? ' all' : ''}">${ICON.trophy}<b>${done}/${ch.length}</b></div>` : ''}</button>`;
  }
  function challengeSheet(i) {
    const M_ = M(), sg = M_.STAGES[i], bosses = stageBosses(i), marks = stageMarks(sg), ch = chList(i);
    const bossRows = bosses.map((c, k) => `<div class="ms-chboss${k === 2 ? ' fin' : ''}"><span class="ms-sxb${k === 2 ? ' fin' : ''}">${framed(c.id, 44)}</span><div><em>${k === 2 ? 'Final boss &middot; 9:00' : 'Mini-boss &middot; ' + (k ? '6:00' : '3:00')}</em><b>${esc(c.name)}</b></div></div>`).join('');
    const dir = m => { const a = Math.atan2(m.y, m.x), k = Math.round(((a + Math.PI * 2) % (Math.PI * 2)) / (Math.PI / 4)) % 8; return ['east', 'south-east', 'south', 'south-west', 'west', 'north-west', 'north', 'north-east'][k]; };
    const lootRows = marks.map(m => `<div class="ms-chloot${m.found ? '' : ' lk'}"><span class="ms-sxl">${m.found ? poiIcon(m.kind, 32) : '<b class="ms-sxq">?</b>'}</span><div><b>${esc(m.found ? m.name : 'Undiscovered ' + ({ cache: 'cache', fountain: 'fountain', vault: 'vault', relic: 'relic' }[m.kind] || 'landmark'))}</b><p>${esc(m.desc)} &middot; ${Math.round(Math.hypot(m.x, m.y) / 10)}m ${dir(m)} of the start</p></div></div>`).join('');
    const chRows = ch.map(c => `<div class="ms-chrow${c.done ? ' done' : ''}"><span class="ms-chchk">${c.done ? ICON.check : ICON.trophy}</span><div><b>${esc(c.name)}</b><p>${esc(c.text)}</p>
      <span class="ms-chrw">${c.reward.tickets ? ICON.ticket : ICON.coin}${esc(c.rewardText)}${c.done ? ' &middot; claimed' : ''}</span></div></div>`).join('');
    const done = ch.filter(c => c.done).length;
    sheet(`<h2 class="ms-shtitle">${ICON.trophy}Challenges</h2><p class="ms-shsub">Stage ${i + 1} &middot; ${esc(sg.name)}</p>
      ${chRows ? `<h3 class="ms-chh">Goals <small>${done}/${ch.length} done &middot; checked when a run here ends</small></h3><div class="ms-chlist">${chRows}</div>` : ''}
      ${lootRows ? `<h3 class="ms-chh">Landmarks <small>${marks.filter(m => m.found).length}/${marks.length} found &middot; follow the arrows, stand in the ring to claim</small></h3><div class="ms-panel tight">${lootRows}</div>` : ''}
      ${bossRows ? `<h3 class="ms-chh">Bosses</h3><div class="ms-panel ms-chbosses">${bossRows}</div>` : ''}`, 'epic');
  }
  function showStages(mainEl, nav) {
    const s = S(), M_ = M();
    const cards = M_.STAGES.map(sg => {
      const open = M_.stageUnlocked(sg.index), sel = s.sel === sg.index, best = M_.bestTime(sg.index), clr = M_.isCleared(sg.index);
      const prev = M_.STAGES[sg.index - 1];
      return `<div class="ms-stagebox${open ? '' : ' locked'}${sel ? ' sel' : ''}"><button class="ms-stagecard${open ? '' : ' locked'}${sel ? ' sel' : ''}" data-st="${sg.index}" ${open ? '' : 'aria-disabled="true"'} aria-label="Stage ${sg.index + 1}, ${esc(sg.name)}${open ? (sel ? ', selected' : '') : ', locked'}"><canvas aria-hidden="true"></canvas>
        <div class="ms-sci"><span class="ms-num">Stage ${sg.index + 1}</span><b>${esc(sg.name)}</b><p>${esc(sg.desc)}</p>
          <span class="ms-diff" aria-label="Difficulty ${sg.stars} of 6">${stars(sg.stars, 6)}</span></div>
        ${open ? `<div class="ms-scbest">${clr ? `<span class="clr">${ICON.check} Cleared</span>` : `<span class="rw">${ICON.gift} Free ${RNAME[sg.reward]}</span>`}<span>${ICON.clock}${best ? fmtT(best) : '--:--'}</span></div>` : ''}
        ${sel ? '<span class="ms-selbadge">Selected</span>' : ''}
        ${open ? '' : `<div class="ms-sclock">${ICON.lock}Clear ${esc(prev ? prev.short : '')} to unlock</div>`}
        </button>${stageStrip(sg)}</div>`;
    }).join('');
    const el = mount(mainEl, 'ms-stages', `${header({ title: 'Stages', back: true })}
      <div class="ms-sub">Tap a stage to pick it. Tap the strip below a stage for its challenges, landmarks and bosses.</div>
      ${cards}
      ${tabBar('home')}`);
    wireChrome(el, nav, 'stages', 'home');
    el.querySelectorAll('[data-st]').forEach(b => b.addEventListener('click', () => { if (M_.selectStage(+b.dataset.st)) nav.go('home'); }));
    el.querySelectorAll('[data-ch]').forEach(b => b.addEventListener('click', () => challengeSheet(+b.dataset.ch)));
    const paint = () => el.querySelectorAll('.ms-stagecard').forEach((b, k) => paintStage(b.querySelector('canvas'), M_.STAGES[k].id, 0.55, 1.05));
    paint();
    root.addEventListener('resize', paint);
    return () => root.removeEventListener('resize', paint);
  }

  // ---------------------------------------------------------------- SHOP (real money through Venmo; delivered as a locker code)
  function coinStackSVG(stacks) {
    let g = '';
    stacks.forEach(([x, n, base]) => {
      for (let i = 0; i < n; i++) {
        const y = (base || 50) - i * 5;
        g += `<ellipse cx="${x}" cy="${y + 2.6}" rx="11" ry="4.6" fill="#b87800" stroke="#5a3a00" stroke-width="1.3"/><ellipse cx="${x}" cy="${y}" rx="11" ry="4.6" fill="#ffd34d" stroke="#5a3a00" stroke-width="1.3"/>`;
      }
      const ty = (base || 50) - (n - 1) * 5;
      g += `<ellipse cx="${x}" cy="${ty}" rx="6" ry="2.3" fill="none" stroke="#e0a000" stroke-width="1.3"/>`;
    });
    return g;
  }
  const SPARK = (x, y, s) => `<path transform="translate(${x} ${y}) scale(${s})" d="M0-6l1.6 4.4L6 0l-4.4 1.6L0 6l-1.6-4.4L-6 0l4.4-1.6z" fill="#fff6c8"/>`;
  function packArt(kind, tier) {
    if (kind === 'tokens') {
      const tok = (x, y, r) => `<g transform="translate(${x} ${y}) scale(${r / 12})"><circle r="11.5" fill="#b06cff" stroke="#2a0f4a" stroke-width="1.8"/><circle r="7.6" fill="#8a45e6" stroke="#e6ccff" stroke-width="1.4"/><path d="M0-4.5l1.4 3 3.2.3-2.4 2.2.7 3.2L0 2.6l-2.9 1.6.7-3.2-2.4-2.2 3.2-.3z" fill="#ffe36b"/></g>`;
      const sets = [[[30, 38, 14], [50, 30, 15]], [[24, 40, 13], [56, 40, 13], [40, 28, 15]], [[20, 44, 12], [60, 44, 12], [29, 26, 13], [51, 26, 13], [40, 38, 15]]];
      const t = sets[Math.min(2, tier)];
      return `<svg viewBox="0 0 80 64" aria-hidden="true">${t.map(a => tok(...a)).join('')}${tier >= 1 ? SPARK(66, 12, 0.9) : ''}${tier >= 2 ? SPARK(12, 16, 0.7) : ''}</svg>`;
    }
    const sets = [[[32, 5, 52], [50, 3, 54]], [[24, 4, 54], [40, 6, 54], [56, 3, 56]], [[16, 4, 56], [31, 7, 54], [48, 8, 54], [64, 5, 56]]];
    return `<svg viewBox="0 0 80 64" aria-hidden="true">${coinStackSVG(sets[Math.min(2, tier)])}${tier >= 1 ? SPARK(66, 14, 0.9) : ''}${tier >= 2 ? SPARK(12, 18, 0.8) : ''}</svg>`;
  }
  // the featured card for a shop-exclusive hero (everything read from the pack's heroId and the hero's card)
  function featureHTML(p) {
    const c = hero(p.heroId), own = S().unlocked.includes(c.id), k = kit(c.id), w = k && weaponById(k.startWeapon), rt = ratingsOf(c.id, k);
    const bar = (l, v) => `<span>${l}</span><i role="img" aria-label="${l} ${v} out of 10"><b style="width:${Math.max(4, Math.min(100, v * 10)).toFixed(0)}%"></b></i><em>${(+v).toFixed(1).replace(/\.0$/, '')}</em>`;
    const first = esc(String(c.name).split(' ')[0]);
    return `<section class="ms-feat r-${c.rarity}" aria-label="${esc(c.name)}, shop exclusive hero">
      <div class="ms-ftop"><div class="ms-fpic">${framed(c.id, 150, 1.12)}</div>
        <div class="ms-finfo"><span class="ms-feye">${ICON.star.replace('class="ms-ico"', 'class="ms-ico" style="color:#ffd34d"')} Shop exclusive &middot; ${RNAME[c.rarity]}</span>
          <b class="ms-fname">${esc(c.name)}</b>
          <div class="ms-tags"><span class="ms-tag rar">${RNAME[c.rarity]}</span><span class="ms-tag">${esc(ROLE[c.role] || c.role || '')}</span></div>
          ${c.quip ? `<p class="ms-fquip">&ldquo;${esc(c.quip)}&rdquo;</p>` : ''}</div></div>
      ${rt ? `<div class="ms-rates">${bar('Fame', rt.fame)}${bar('Power', rt.power)}${bar('Speed', rt.speed)}${bar('Skill', rt.skill)}</div>` : ''}
      ${w ? `<div class="ms-fwpn"><span class="ms-wbox sm">${weaponIcon(w.id, 32)}</span><div><small>Starting attack</small><b>${esc(w.name)}</b>${w.desc ? `<p>${esc(w.desc)}</p>` : ''}</div></div>` : ''}
      ${own ? `<div class="ms-fowned">${ICON.check} Owned. ${first} is on your team.</div>`
        : p.id && p.price ? `<button class="ms-btn yellow big wide" data-buy="${esc(p.id)}" aria-label="Buy ${esc(c.name)} for ${esc(p.price)}">Get ${first}<span class="ms-cost">${esc(p.price)}</span></button>`
        : '<button class="ms-btn grey big wide" disabled>Coming soon</button>'}
      <p class="ms-ffoot">${own ? 'Pick them in Heroes for your next run.' : "Shop only. Can't be summoned or won."}</p></section>`;
  }
  function showShop(mainEl, nav) {
    const M_ = M(), packs = Array.isArray(M_.SHOP) ? M_.SHOP : [], ready = !!M_.SHOP_READY && has('shopLink');
    const tierOf = (p, list) => { const ix = list.indexOf(p); return list.length >= 3 ? ix : ix * 2; };
    const packHTML = (p, list) => {
      const tok = p.kind === 'tokens';
      return `<div class="ms-pack${tok ? ' tok' : ''}${p.best ? ' best' : ''}">${p.best ? '<span class="ms-ribbon">Best value</span>' : ''}
        <span class="ms-part">${packArt(p.kind, tierOf(p, list))}</span>
        <b>${(+p.amount || 0).toLocaleString('en-US')}</b><span>${tok ? 'Prize Tokens' : 'Gold'}</span>
        <span class="ms-bonus${p.bonus ? '' : ' none'}">${esc(p.bonus || '-')}</span>
        <button class="ms-btn ${tok ? 'purple' : 'yellow'}" data-buy="${esc(p.id)}" aria-label="Buy ${esc(p.label || fmt(p.amount))} for ${esc(p.price)}">${esc(p.price)}</button></div>`;
    };
    const gold = packs.filter(p => p.kind === 'gold'), toks = packs.filter(p => p.kind === 'tokens');
    const heroPacks = packs.filter(p => p.kind === 'hero' && hero(p.heroId));
    // a shop-only hero with no pack yet still gets its card (marked "coming soon")
    heroes().filter(c => c.shopOnly && !heroPacks.some(p => p.heroId === c.id)).forEach(c => heroPacks.push({ id: '', kind: 'hero', heroId: c.id, price: '', label: c.name }));
    const el = mount(mainEl, 'ms-shop', `${header({ title: 'Shop' })}
      ${heroPacks.length > 1 ? `<h2 class="ms-label">Shop exclusives<small>${heroPacks.length} heroes &middot; swipe</small></h2>
      <div class="ms-carousel" data-car aria-label="Shop exclusive heroes">${heroPacks.map(featureHTML).join('')}</div>
      <div class="ms-dots" role="tablist" aria-label="Choose a hero">${heroPacks.map((p, i) => `<button role="tab" class="${i ? '' : 'on'}" data-dot="${i}" aria-label="${esc((hero(p.heroId) || {}).name || 'Hero ' + (i + 1))}" aria-selected="${!i}"></button>`).join('')}</div>`
      : heroPacks.map(featureHTML).join('')}
      <section class="ms-shophero"><div><b>Stock up on loot</b><p>Gold summons heroes and buys upgrades. Prize Tokens play the Arcade.</p></div>${packArt('gold', 2)}</section>
      ${ready ? '' : `<div class="ms-notice">${ICON.info}<div><b>Purchases open soon.</b> You can look around; buying isn't switched on yet.</div></div>`}
      ${gold.length ? `<h2 class="ms-label">Gold</h2><div class="ms-packs${gold.length === 2 ? ' two' : ''}">${gold.map(p => packHTML(p, gold)).join('')}</div>` : ''}
      ${toks.length ? `<h2 class="ms-label">Prize Tokens</h2><div class="ms-packs${toks.length === 2 ? ' two' : ''}">${toks.map(p => packHTML(p, toks)).join('')}</div>` : ''}
      ${packs.length ? '' : `<div class="ms-panel ms-empty">${ICON.bag}Packs are on their way. Check back soon!</div>`}
      <section class="ms-panel"><div class="ms-h">How buying works</div>
        <ol class="ms-steps"><li><span>Tap a pack. <b>Venmo opens</b> with the price filled in.</span></li><li><span>Send the payment in Venmo.</span></li>
          <li><span>After you pay, you'll get a code to redeem in <b>Settings &gt; Locker codes</b>.</span></li></ol>
        <button class="ms-btn grey wide" data-redeem style="margin-top:16px">${ICON.gift} Redeem a code</button></section>
      <p class="ms-setfoot">Payments are made in Venmo, outside the game. Codes are delivered by hand, so allow a little time.<br>Ask a parent or guardian before buying anything.</p>
      ${tabBar('shop')}`);
    wireChrome(el, nav, 'shop');
    el.querySelector('[data-redeem]').addEventListener('click', () => settingsSheet(nav, true));
    // featured carousel: dots follow the swipe, tapping a dot scrolls to that hero
    const car = el.querySelector('[data-car]');
    if (car) {
      const dots = [...el.querySelectorAll('[data-dot]')], cards = [...car.children];
      let raf = 0;
      const sync = () => { raf = 0; const x = car.scrollLeft; let best = 0, bd = Infinity; cards.forEach((c, i) => { const d = Math.abs(c.offsetLeft - car.offsetLeft - parseFloat(getComputedStyle(car).paddingLeft) - x); if (d < bd) { bd = d; best = i; } }); dots.forEach((d, i) => { d.classList.toggle('on', i === best); d.setAttribute('aria-selected', i === best); }); };
      car.addEventListener('scroll', () => { if (!raf) raf = requestAnimationFrame(sync); }, { passive: true });
      dots.forEach((d, i) => d.addEventListener('click', () => car.scrollTo({ left: cards[i].offsetLeft - cards[0].offsetLeft, behavior: reduced() ? 'auto' : 'smooth' })));
    }
    el.querySelectorAll('[data-buy]').forEach(b => b.addEventListener('click', () => {
      const id = b.dataset.buy;
      let link = '';
      try { link = ready ? M_.shopLink(id) : ''; } catch (e) { link = ''; }
      if (!link) { toast('Purchases open soon. Check back later!'); return; }
      let w = null;
      try { w = root.open(link, '_blank', 'noopener,noreferrer'); } catch (e) { w = null; }
      toast("Venmo is opening. After you pay, you'll get a code to redeem in Settings > Locker codes.", 5200);
      if (w === undefined) { /* noopener returns null in most browsers; nothing else to do */ }
    }));
  }

  // ---------------------------------------------------------------- RESULT
  function betResultHTML(b) {
    if (!b) return '';
    const lab = tLabel(b.sec);
    if (b.won) return `<section class="ms-betres win" style="animation-delay:.3s">${ICON.coin}<div><em>Bet won</em><b>+${fmt(b.payout)} gold</b>You made it to ${esc(lab)}: ${b.mult}x your ${fmt(b.amount)} gold bet.</div></section>`;
    const h = b.lostHero;
    return `<section class="ms-betres lose${h ? ' r-' + h.rarity : ''}" style="animation-delay:.3s">${h ? `<span class="ms-upic">${framed(h.id, 56)}</span>` : ICON.skull}
      <div><em>Bet lost</em><b>-${fmt(b.amount)} gold${h ? ` &middot; ${esc(h.name)} relocked` : ''}</b>You didn't reach ${esc(lab)}.${h ? ` Summon ${esc(h.name)} again to get them back (level and shards are kept).` : ''}</div></section>`;
  }
  function showResult(mainEl, nav, out) {
    if (!out) return showHome(mainEl, nav);
    const c = hero(out.heroId) || M().hero(), sg = out.stage || M().stage();
    const ws = (out.weapons || []).map(w => ({ id: w.id, name: w.name, evo: !!w.evo, level: w.level || 1, dmg: +(w.dmgDealt != null ? w.dmgDealt : w.dmg != null ? w.dmg : w.damage) || 0 }))
      .sort((a, b) => b.dmg - a.dmg);
    const top = Math.max(1, ...ws.map(w => w.dmg));
    const g = out.gold || { run: 0, time: 0, clear: 0, total: 0 };
    const title = out.won ? 'Stage clear!' : out.quit ? 'Gave up!' : 'You fell!';
    const sub = out.won ? `${esc(c.name)} survived ${esc(sg.short)}!` : out.quit ? 'Tactical retreat. Totally planned.' : `${esc(c.name)} needs a little lie down.`;
    const unl = [];
    if (out.unlockedStage) unl.push(`<div class="ms-unl" style="animation-delay:.5s">${ICON.map}<div><em style="color:#8ff0ae">New stage unlocked</em><b>${esc(out.unlockedStage.name)}</b></div></div>`);
    (out.heroes || []).forEach((h, k) => unl.push(`<div class="ms-unl r-${h.rarity}" style="animation-delay:${0.6 + k * 0.12}s">
      <span class="ms-upic">${framed(h.id, 64)}</span><div><em>${h.isNew ? 'New ' + RNAME[h.rarity] + ' hero!' : h.shards ? `Duplicate: +${h.shards} shards` : 'Duplicate +' + h.gold + ' gold'}</em><b>${esc(h.name)}</b>${esc(h.text)}</div></div>`));
    if (out.tokens > 0) unl.push(`<div class="ms-unl ms-unltok" style="animation-delay:.4s">${ICON.token}<div><em>Prize Tokens</em><b>+${plural(out.tokens, 'token')}</b>Spend them in the Arcade.</div></div>`);
    (out.challenges || []).forEach((ch, k) => {
      unl.push(`<div class="ms-unl ms-unlch" style="animation-delay:${0.45 + k * 0.12}s">${ICON.trophy}
        <div><em>Challenge complete: ${esc(ch.name)}</em><b>${esc(ch.rewardText)}</b>${esc(ch.text)}</div></div>`);
    });
    if (out.pois > 0 || (out.newPois || []).length) {
      const nm = (out.newPois || []).map(id => { const m = stageMarks(out.stage).find(x => x.id === id); return m ? m.name : ''; }).filter(Boolean);
      unl.push(`<div class="ms-unl ms-unlch" style="animation-delay:.42s">${poiIcon('relic', 34)}<div><em>Landmarks</em><b>${out.pois} claimed this run</b>${nm.length ? 'New: ' + esc(nm.join(', ')) : ''}</div></div>`);
    }
    const showCombo = out.comboBest > 0 || !!(HK.run && HK.run.useSuper);
    const xchips = [];
    if (out.supersUsed) xchips.push(`<span>${ICON.bolt}Supers <b>${fmt(out.supersUsed)}</b></span>`);
    if (out.piggies) xchips.push(`<span>${ICON.pig}Piggies <b>${fmt(out.piggies)}</b></span>`);
    if (out.minibossKills) xchips.push(`<span>${ICON.crown}Mini-bosses <b>${fmt(out.minibossKills)}</b></span>`);
    if (out.evolutions) xchips.push(`<span>${ICON.star.replace('class="ms-ico"', 'class="ms-ico" style="color:#ffd34d"')}Evolved <b>${fmt(out.evolutions)}</b></span>`);
    const claimN = out.missionsClaimable || 0;
    const misRows = (out.missions || []).map(m => {
      const from = reduced() ? m.frac : m.fracBefore;
      return `<div class="ms-mrow${m.done ? ' done' : ''}"><span class="ms-mic">${missionIcon(m.id)}</span>
        <div class="ms-mt"><b>${esc(m.text)}</b><div class="ms-mprog"><div class="ms-mbar"><i style="width:${(from * 100).toFixed(1)}%" data-to="${(m.frac * 100).toFixed(1)}"></i></div><span>${fmt(m.after)}/${fmt(m.target)}</span></div></div>
        <span class="ms-tick${m.done ? ' ok' : ''}">${m.newlyDone ? `${ICON.check} Done!` : m.done ? 'Done' : `+${fmt(m.after - m.before)}`}</span></div>`;
    }).join('');
    const hn = c.name;
    const nextLv = (out.heroLevel || 1) + 1;
    const shardNote = out.shards || out.canLevel ? `<div class="ms-shnote" style="animation-delay:.7s">${ICON.shard}<div>${out.shards
      ? `<b>Hero shards +${fmt(out.shards)}</b>${out.canLevel ? `${esc(hn)} can reach Lv ${nextLv}!` : 'From duplicate heroes this run.'}`
      : `<b>Ready for Lv ${nextLv}!</b>${esc(hn)}: +6% damage and HP.`}</div>
      ${out.canLevel ? `<button class="ms-btn green small" data-lvhero="${esc(out.heroId)}">${ICON.upw}Level up</button>` : ''}</div>` : '';
    const bet = out.bet || null;
    const el = mount(mainEl, 'ms-result ms-notabs', `
      <h1 class="ms-banner ${out.won ? 'win' : 'lose'}">${title}</h1>
      <div class="ms-sub">${sub}</div>
      <div class="ms-rhero ${out.won ? 'win' : 'lose'} r-${c.rarity}"><div class="ms-glow" style="top:50%"></div><div class="ms-heroimg">${portrait(c.id, 150)}</div><div class="ms-ped"><i></i></div></div>
      <div class="ms-statgrid${showCombo ? ' four' : ''}">
        <div class="ms-st" style="animation-delay:.1s">${out.newBest ? '<i class="ms-nb">NEW BEST!</i>' : ''}${ICON.clock}<b>${fmtT(out.time)}</b><span>Survived</span></div>
        <div class="ms-st" style="animation-delay:.18s">${ICON.skull}<b>${fmt(out.kills)}</b><span>Kills</span></div>
        <div class="ms-st" style="animation-delay:.26s">${ICON.level}<b>${out.level}</b><span>Level</span></div>
        ${showCombo ? `<div class="ms-st" style="animation-delay:.34s">${out.newBestCombo ? '<i class="ms-nb">RECORD!</i>' : ''}${ICON.fire}<b>${fmt(out.comboBest || 0)}</b><span>Best combo</span></div>` : ''}
      </div>
      ${xchips.length ? `<div class="ms-xchips">${xchips.join('')}</div>` : ''}
      ${betResultHTML(bet)}
      <section class="ms-panel ms-gold">
        <div class="ms-grow"><span>Gold collected</span><b>+${fmt(g.run)}</b></div>
        <div class="ms-grow"><span>Survival bonus</span><b>+${fmt(g.time)}</b></div>
        ${g.kills ? `<div class="ms-grow"><span>Knockout bonus</span><b>+${fmt(g.kills)}</b></div>` : ''}
        ${g.clear ? `<div class="ms-grow"><span>Stage clear bonus</span><b>+${fmt(g.clear)}</b></div>` : ''}
        ${bet && bet.won ? `<div class="ms-grow"><span>Bet payout (${bet.mult}x)</span><b>+${fmt(bet.payout)}</b></div>` : ''}
        <div class="ms-grow tot">${ICON.coin}<span>Run total</span><b data-count="${g.total}">+${fmt(g.total)}</b></div>
        <div class="ms-hint" style="text-align:right;margin-top:4px">You now have ${(+(out.totalGold != null ? out.totalGold : S().gold) || 0).toLocaleString('en-US')} gold</div>
      </section>
      ${misRows ? `<section class="ms-panel ms-rmis"><div class="ms-h">${ICON.star.replace('class="ms-ico"', 'class="ms-ico" style="color:#ffd34d"')} Missions<small>${claimN ? `${claimN} reward${claimN === 1 ? '' : 's'} on Play` : 'Progress this run'}</small></div><div style="margin-top:4px">${misRows}</div></section>` : ''}
      ${unl.join('')}
      ${shardNote}
      ${ws.length ? `<section class="ms-panel"><div class="ms-h">Damage dealt</div><div class="ms-wtab">${ws.map(w => {
        const d = weaponById(w.id) || { name: w.name || w.id };
        return `<div class="ms-wt"><span class="ms-wbox">${weaponIcon(w.id, 34)}</span><b>${esc(d.name)}<i>${w.evo || d.evo || d.from ? 'Evolved' : 'Lv ' + w.level}</i></b><em>${fmt(w.dmg)}</em><span class="ms-wbar"><b style="width:${(w.dmg / top * 100).toFixed(1)}%"></b></span></div>`;
      }).join('')}</div></section>` : ''}
      <div class="ms-rbtns"><button class="ms-btn green" data-retry>Retry</button><button class="ms-btn yellow" data-home>Home${claimN ? `<i class="ms-badge">${claimN}</i>` : ''}</button></div>`);
    el.querySelector('[data-retry]').addEventListener('click', () => nav.play());
    el.querySelector('[data-home]').addEventListener('click', () => nav.go('home'));
    const lvb = el.querySelector('[data-lvhero]');
    if (lvb) lvb.addEventListener('click', () => heroSheet(lvb.dataset.lvhero, nav, () => { if (!canLevel(lvb.dataset.lvhero)) lvb.remove(); }));
    // mission bars fill from where they were before the run
    if (!reduced()) {
      const bars = el.querySelectorAll('.ms-rmis .ms-mbar>i[data-to]');
      later(() => bars.forEach(b => { b.style.width = b.dataset.to + '%'; }), 700);
    }
    // count the gold total up
    const tc = el.querySelector('[data-count]');
    if (tc && !reduced() && g.total > 0) {
      const t0 = performance.now(), dur = 900; let raf = 0;
      const step = now => { const k = Math.min(1, (now - t0 - 300) / dur); tc.textContent = '+' + fmt(Math.max(0, k) * g.total); if (k < 1) raf = requestAnimationFrame(step); };
      raf = requestAnimationFrame(step);
      return () => cancelAnimationFrame(raf);
    }
  }

  // ---------------------------------------------------------------- ARCADE (Prize Tokens: slots + scratch cards)
  const glyph = (k, size) => { try { const g = HK.worldart && HK.worldart.glyphSVG && HK.worldart.glyphSVG(k, size); if (g) return g; } catch (e) { /* fallback */ } return ''; };
  function symSVG(k, size) {
    if (k === 'banana' || k === 'pizza') return glyph(k, size) || `<b>${k}</b>`;
    if (k === 'coin') return glyph('coin', size) || ICON.coin;
    if (k === 'shard') return ICON.shard;
    if (k === 'ticket') return ICON.ticket;
    if (k === 'crown') return ICON.crown;
    if (k[0] === 'g') return `<span class="ms-scg">${ICON.coin}<b>${k.slice(1)}</b></span>`;
    return '';
  }
  function prizeText(pz) {
    if (pz.hero) return pz.hero.isNew ? `JACKPOT! ${pz.hero.name} joins your squad!` : `JACKPOT! ${pz.hero.name}: +${pz.hero.shards} shards`;
    const bits = [];
    if (pz.gold) bits.push(`+${fmt(pz.gold)} gold`);
    if (pz.shards) { const h = hero(pz.shardHero); bits.push(`+${pz.shards} shards for ${h ? h.name : 'your hero'}`); }
    if (pz.tickets) bits.push(`+${pz.tickets} summon ticket`);
    return bits.join(', ') || 'No luck this time!';
  }
  function oddsSheet() {
    const M_ = M(), row = o => `<div class="ms-oddrow${o.hero ? ' jp' : ''}"><span>${esc(o.label)}</span><em>${o.hero ? 'a new hero' : o.gold ? fmt(o.gold) + ' gold' : o.shards ? o.shards + ' shards' : o.tickets ? o.tickets + ' ticket' : '-'}</em><b>${o.pct < 1 ? o.pct.toFixed(1) : Math.round(o.pct)}%</b></div>`;
    const jp = M_.JACKPOT_ODDS;
    sheet(`<h2 class="ms-shtitle">${ICON.token}Prize odds</h2>
      <h3 class="ms-chh">Mash-O-Matic slots <small>${M_.SLOT_COST} token per spin</small></h3><div class="ms-panel">${M_.slotOdds().map(row).join('')}</div>
      <h3 class="ms-chh">Scratch-n-Snack card <small>${M_.SCRATCH_COST} tokens per card &middot; find 3 alike</small></h3><div class="ms-panel">${M_.scratchOdds().map(row).join('')}</div>
      <h3 class="ms-chh">Jackpot hero <small>always one you don't own yet</small></h3><div class="ms-panel">${Object.keys(jp).map(k => `<div class="ms-oddrow"><span>${RNAME[k]}</span><em></em><b>${jp[k]}%</b></div>`).join('')}</div>
      <p class="ms-setfoot">Shard prizes go to your selected hero. Own every hero? A jackpot pays 1,000 gold instead.</p>`, 'epic');
  }
  function showArcade(mainEl, nav) {
    const M_ = M();
    const el = mount(mainEl, 'ms-arcade', `${header({ title: 'Prize Arcade' })}
      <section class="ms-slot" aria-label="Mash-O-Matic slot machine">
        <div class="ms-slottop"><b>MASH-O-MATIC</b><span>3 crowns = jackpot hero</span></div>
        <div class="ms-reels">${[0, 1, 2].map(i => `<div class="ms-reel" data-reel="${i}"><div class="ms-strip"><div class="ms-sym">${symSVG(M_.SLOT_SYMS[(i * 2 + 1) % 6], 56)}</div></div></div>`).join('')}<div class="ms-payline"></div></div>
        <div class="ms-slotmsg" data-slotmsg aria-live="polite">Match 3 to win. Any pair pays 10 gold.</div>
        <div class="ms-slotbtns"><button class="ms-btn yellow" data-spin></button></div>
      </section>
      <section class="ms-scr" aria-label="Scratch-n-Snack scratch cards">
        <div class="ms-slottop"><b>SCRATCH-N-SNACK</b><span>find 3 alike</span></div>
        <div class="ms-card" data-card><div class="ms-cardempty">${ICON.token}<p>Buy a card, then scratch the silver with your finger.</p></div></div>
        <div class="ms-slotmsg" data-scrmsg aria-live="polite"></div>
        <div class="ms-slotbtns"><button class="ms-btn yellow" data-buy>New card<span class="ms-cost">${ICON.token}${M_.SCRATCH_COST}</span></button><button class="ms-btn grey" data-reveal hidden>Reveal all</button></div>
      </section>
      <div class="ms-panel ms-earn"><div class="ms-h">${ICON.token} Earn Prize Tokens</div>
        <ul><li>Survive 3:00 in a run <em>+1</em></li><li>Each mini-boss defeated <em>+1</em></li><li>Clear a stage <em>+2</em></li><li>One free spin every day <em>Free</em></li></ul>
        <div class="ms-row2"><button class="ms-btn grey small" data-odds>See the odds</button><button class="ms-btn purple small" data-shop>Get tokens</button></div></div>
      ${tabBar('arcade')}`);
    wireChrome(el, nav, 'arcade');
    const tokEl = el.querySelector('[data-k=tok] .ms-n');
    const setTok = () => { const v = fmt(M_.tokens()); if (tokEl && tokEl.textContent !== v) { tokEl.textContent = v; bump(tokEl.closest('.ms-pill')); } };
    const spinBtn = el.querySelector('[data-spin]'), msg = el.querySelector('[data-slotmsg]');
    let spinning = false;
    const spinLabel = () => {
      const free = M_.freeSpinReady();
      spinBtn.innerHTML = free ? 'Free daily spin!' : `Spin<span class="ms-cost">${ICON.token}${M_.SLOT_COST}</span>`;
      spinBtn.disabled = spinning || (!free && M_.tokens() < M_.SLOT_COST);
    };
    spinLabel();
    el.querySelector('[data-odds]').addEventListener('click', oddsSheet);
    spinBtn.addEventListener('click', () => {
      if (spinning) return;
      const res = M_.spin({ free: M_.freeSpinReady() });
      if (!res) { spinLabel(); return; }
      spinning = true; spinLabel(); setTok();
      el.querySelector('.ms-slot').classList.remove('won', 'jp');
      msg.textContent = 'Spinning...';
      const rm = reduced();
      const strips = [...el.querySelectorAll('.ms-strip')];
      strips.forEach((st, i) => {
        // a strip of random symbols ending on the result; slide it up and let it settle
        const n = rm ? 1 : 12 + i * 5, syms = [];
        for (let k = 0; k < n; k++) syms.push(M_.SLOT_SYMS[Math.floor(Math.random() * 6)]);
        syms.push(res.reels[i]);
        st.style.transition = 'none'; st.style.transform = 'translateY(0)';
        st.innerHTML = syms.map(k => `<div class="ms-sym">${symSVG(k, 56)}</div>`).join('');
        void st.offsetHeight;
        st.style.transition = rm ? 'none' : `transform ${0.9 + i * 0.35}s cubic-bezier(.2,.7,.25,1.04)`;
        st.style.transform = `translateY(${-(syms.length - 1) * 100 / syms.length}%)`;
      });
      later(() => {
        spinning = false; spinLabel();
        const pz = res.prize;
        msg.textContent = (res.free ? 'Free spin: ' : '') + prizeText(pz);
        if (pz.win) el.querySelector('.ms-slot').classList.add(pz.hero ? 'jp' : 'won');
        refreshGold(el);
        if (pz.hero) summonReveal({ results: [pz.hero] }, () => {}, nav);
      }, rm ? 30 : 1700);
    });
    // scratch cards
    const card = el.querySelector('[data-card]'), smsg = el.querySelector('[data-scrmsg]'), buy = el.querySelector('[data-buy]'), rev = el.querySelector('[data-reveal]');
    let cur = null, left = 0;
    const buyState = () => { buy.disabled = !!cur || M_.tokens() < M_.SCRATCH_COST; };
    buyState();
    function finishCard() {
      if (!cur) return;
      const pz = cur.prize;
      card.querySelectorAll('.ms-cell').forEach(c => { if (cur.win && c.dataset.sym === cur.win) c.classList.add('hit'); });
      smsg.textContent = prizeText(pz);
      if (pz.win) card.classList.add(pz.hero ? 'jp' : 'won');
      refreshGold(el); rev.hidden = true;
      const h = pz.hero; cur = null; buyState(); spinLabel();
      if (h) summonReveal({ results: [h] }, () => {}, nav);
    }
    function clearCell(cell) {
      if (cell.classList.contains('open')) return;
      cell.classList.add('open'); const cv = cell.querySelector('canvas'); if (cv) cv.remove();
      if (--left <= 0) finishCard();
    }
    function coverCell(cell) {
      const cv = document.createElement('canvas'), dpr = Math.min(2, root.devicePixelRatio || 1), w = cell.clientWidth, h = cell.clientHeight;
      cv.width = Math.max(1, Math.round(w * dpr)); cv.height = Math.max(1, Math.round(h * dpr));
      const x = cv.getContext('2d'); x.scale(dpr, dpr);
      const g = x.createLinearGradient(0, 0, w, h); g.addColorStop(0, '#d9dee8'); g.addColorStop(0.5, '#aeb6c6'); g.addColorStop(1, '#c9cfdb');
      x.fillStyle = g; x.fillRect(0, 0, w, h);
      x.fillStyle = '#8a93a6'; x.font = '900 11px system-ui,sans-serif'; x.textAlign = 'center'; x.fillText('SCRATCH', w / 2, h / 2 + 4);
      cell.appendChild(cv);
      let scratched = 0;
      const rub = e => {
        const r = cv.getBoundingClientRect(), px = e.clientX - r.left, py = e.clientY - r.top;
        x.globalCompositeOperation = 'destination-out'; x.beginPath(); x.arc(px, py, 15, 0, Math.PI * 2); x.fill();
        if (++scratched > 9) clearCell(cell);
      };
      cv.addEventListener('pointerdown', e => { rub(e); });
      cv.addEventListener('pointermove', e => { if (e.buttons || e.pointerType === 'touch') rub(e); });
      cv.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') clearCell(cell); });
      cv.tabIndex = 0; cv.setAttribute('role', 'button'); cv.setAttribute('aria-label', 'Scratch this spot');
    }
    card.addEventListener('pointerdown', e => { if (e.target.tagName === 'CANVAS') e.preventDefault(); });
    buy.addEventListener('click', () => {
      if (cur) return;
      const res = M_.scratch();
      if (!res) { buyState(); return; }
      cur = res; left = 9; setTok(); buyState(); spinLabel();
      card.classList.remove('won', 'jp');
      card.innerHTML = `<div class="ms-cells">${res.cells.map(k => `<div class="ms-cell" data-sym="${k}"><div class="ms-cellin">${symSVG(k, 40)}</div></div>`).join('')}</div>`;
      card.querySelectorAll('.ms-cell').forEach(coverCell);
      smsg.textContent = 'Scratch all 9 spots. Three alike wins!';
      rev.hidden = false;
    });
    rev.addEventListener('click', () => { card.querySelectorAll('.ms-cell').forEach(clearCell); });
  }

  const SCREENS = { home: showHome, heroes: showHeroes, summon: showSummon, upgrades: showUpgrades, stages: showStages, result: showResult, arcade: showArcade, shop: showShop };
  function show(name, mainEl, nav, arg) {
    clearTimers();
    document.querySelectorAll('.ms-sheetwrap,.ms-sumscr,.ms-toast').forEach(n => n.remove());
    const fn = SCREENS[name] || showHome;
    const r = fn(mainEl, nav, arg);
    return () => { clearTimers(); if (typeof r === 'function') r(); };
  }

  HK.screens = { show, SCREENS: Object.keys(SCREENS), heroSheet, summonReveal, betSheet, settingsSheet, toast, weaponIcon, bonusText, portrait };
  if (typeof module !== 'undefined') module.exports = HK.screens;
})(typeof window !== 'undefined' ? window : globalThis);
