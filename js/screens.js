/* Mashup Mayhem: Survivors. Menu screens: home, heroes, summon, upgrades, stages, result. DOM only; state via HK.meta. */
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
  const RCOL = { common: '#9aa7c0', rare: '#ff9f2e', epic: '#b366ff', legendary: '#ffd34d', mythic: '#ff4fa0' };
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

  // ---------------------------------------------------------------- CSS
  const CSS = `
.ms{--r-common:#9aa7c0;--r-rare:#ff9f2e;--r-epic:#b366ff;--r-legendary:#ffd34d;--r-mythic:#ff4fa0;--blue:#3d8bff;--green:#46c35a;
  position:relative;flex:1;min-height:0;height:100%;overflow-y:auto;overflow-x:hidden;-webkit-overflow-scrolling:touch;overscroll-behavior:contain;
  display:flex;flex-direction:column;gap:12px;padding:0 12px 104px;color:var(--ink,#f2ead8);
  font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;user-select:none;-webkit-user-select:none}
.ms *{box-sizing:border-box}
.ms-fr-in{display:block;flex:none;width:calc(var(--s,1.25)*100%);aspect-ratio:1;margin-bottom:calc(var(--s,1.25)*-6%)}
.ms-fr-in svg{width:100%!important;height:100%!important;margin:0!important;display:block}
.ms>*{flex-shrink:0}
.ms h1,.ms h2,.ms h3,.ms p{font-family:inherit;margin:0}
.ms-ico{width:1em;height:1em;display:inline-block;vertical-align:-.15em;flex:none}
.ms-t{font-weight:900;letter-spacing:.02em;text-shadow:0 2px 0 #000a}
.ms-muted{color:var(--muted,#9aa0b8)}
.r-common{--rc:var(--r-common,#9aa7c0)}.r-rare{--rc:var(--r-rare,#ff9f2e)}.r-epic{--rc:var(--r-epic,#b366ff)}.r-legendary{--rc:var(--r-legendary,#ffd34d)}.r-mythic{--rc:var(--r-mythic,#ff4fa0)}
/* top bar */
.ms-top{position:sticky;top:0;z-index:20;display:flex;gap:8px;align-items:center;padding:8px 0 8px;margin:0 -2px;background:linear-gradient(var(--bg,#151826) 72%,#15182600)}
.ms-pill{display:flex;align-items:center;gap:6px;background:#0d1015;border:2px solid #2d3440;border-radius:999px;padding:4px 12px 4px 6px;font-weight:900;font-size:17px;font-variant-numeric:tabular-nums;box-shadow:inset 0 -3px 0 #0007;white-space:nowrap}
.ms-pill .ms-ico{width:26px;height:26px}
.ms-pill.gold{color:#ffd86b}
.ms-pill.small{font-size:clamp(13px,3.7vw,14px);color:#cfd6ee}.ms-pill.small .ms-ico{width:22px;height:22px}
.ms-top .ms-sp{flex:1;min-width:0}
.ms-top>.ms-pill{flex:none}
.ms-logo{white-space:nowrap;font-weight:900;font-size:clamp(9px,2.85vw,14px);line-height:.95;text-transform:uppercase;letter-spacing:.01em;color:#ffd34d;-webkit-text-stroke:1px #3a1c00;text-shadow:0 2px 0 #000;text-align:center}
.ms-logo small{display:block;font-size:11px;color:#ff8a5c;letter-spacing:.16em;-webkit-text-stroke:0}
.ms-bump{animation:ms-bump .5s}
/* buttons */
.ms-btn{appearance:none;border:0;font:inherit;font-weight:900;color:#fff;cursor:pointer;min-height:48px;padding:10px 16px;border-radius:16px;
  background:linear-gradient(#5a9dff,#2f6fe0);box-shadow:0 5px 0 #1b4a9a,0 7px 10px #0006;text-shadow:0 2px 0 #0006;letter-spacing:.03em;font-size:17px;position:relative;
  display:inline-flex;align-items:center;justify-content:center;gap:7px;transition:transform .08s,box-shadow .08s,filter .15s;touch-action:manipulation}
.ms-btn:active{transform:translateY(4px);box-shadow:0 1px 0 #1b4a9a,0 2px 4px #0006}
.ms-btn .ms-ico{width:22px;height:22px}
.ms-btn.yellow{background:linear-gradient(#ffe066,#ffb21e);color:#4a2a00;text-shadow:0 1px 0 #fff8;box-shadow:0 6px 0 #b86f00,0 8px 12px #0007}
.ms-btn.yellow:active{box-shadow:0 1px 0 #b86f00}
.ms-btn.green{background:linear-gradient(#6fe07f,#2fae46);box-shadow:0 5px 0 #1b6e2a,0 7px 10px #0006}
.ms-btn.green:active{box-shadow:0 1px 0 #1b6e2a}
.ms-btn.purple{background:linear-gradient(#c58bff,#8a3fe0);box-shadow:0 5px 0 #4a1a8a,0 7px 10px #0006}
.ms-btn.purple:active{box-shadow:0 1px 0 #4a1a8a}
.ms-gear{flex:none;appearance:none;border:2px solid #2d3440;background:#0d1015;border-radius:14px;width:44px;height:44px;display:grid;place-items:center;cursor:pointer;padding:0;box-shadow:inset 0 -3px 0 #0007}
.ms-gear .ms-ico{width:26px;height:26px}
.ms-gear:active{transform:translateY(2px)}
.ms-setstats{display:flex;flex-direction:column;gap:2px;margin-top:10px}
.ms-setrow{display:flex;justify-content:space-between;align-items:center;padding:7px 2px;border-bottom:1px solid #ffffff12;font-size:15px;color:#c9cfdd}
.ms-setrow:last-child{border-bottom:0}.ms-setrow b{color:#fff;font-variant-numeric:tabular-nums}
.ms-danger{margin-top:12px;border:2px solid #7a2630;background:linear-gradient(#3a1d24,#261519)}
.ms-danger>b{display:block;font-size:18px;color:#ff8a8a}.ms-danger p{margin:6px 0 12px;font-size:14px;color:#e8c9cc;line-height:1.35}
.ms-danger .ms-btn{width:100%}
.ms-btn.red{background:linear-gradient(#ff6b6b,#d63a3a);box-shadow:0 5px 0 #8a1f1f,0 7px 10px #0006}
.ms-btn.red:active{box-shadow:0 1px 0 #8a1f1f}
.ms-btn.red.armed{background:linear-gradient(#ffcf4d,#ff8a1e);color:#3a1400;text-shadow:none;box-shadow:0 5px 0 #a04a00,0 7px 10px #0006}
.ms-setfoot{text-align:center;color:#8a93a8;font-size:12.5px;margin:14px 0 4px}
.ms-btn.grey{background:#3a414e;box-shadow:0 5px 0 #20252e,0 7px 10px #0006;color:#d8dce6}
.ms-btn.grey:active{box-shadow:0 1px 0 #20252e}
.ms-btn.dark{background:#000a;box-shadow:0 4px 0 #0009;border:2px solid #ffffff30;font-size:14px;min-height:44px;padding:6px 12px}
.ms-btn.dark:active{box-shadow:0 0 0 #0009}
.ms-btn:disabled{filter:grayscale(.85) brightness(.7);cursor:default}
.ms-btn:disabled:active{transform:none}
.ms-btn.wide{width:100%}
.ms-btn .ms-cost{display:inline-flex;align-items:center;gap:4px;background:#0004;border-radius:10px;padding:2px 8px;font-size:15px}
.ms-btn .ms-cost .ms-ico{width:18px;height:18px}
.ms-btn:focus-visible,.ms-tab:focus-visible,.ms-tile:focus-visible,.ms-stagecard:focus-visible{outline:3px solid #fff;outline-offset:2px}
/* tab bar */
.ms-tabs{position:fixed;z-index:40;left:50%;bottom:0;transform:translateX(-50%);width:100%;max-width:480px;display:flex;gap:6px;
  padding:8px 8px calc(8px + env(safe-area-inset-bottom));background:linear-gradient(#1b2029,#101318);border-top:3px solid #000;box-shadow:0 -6px 16px #0008}
.ms-tab{flex:1;min-height:60px;border:0;border-radius:14px;background:#252b36;color:#b9bfcc;font:inherit;font-weight:900;font-size:12.5px;letter-spacing:.05em;text-transform:uppercase;
  display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;cursor:pointer;position:relative;box-shadow:0 4px 0 #0a0c10;transition:transform .12s,background .2s}
.ms-tab .ms-ico{width:30px;height:30px;transition:transform .2s}
.ms-tab.on{background:linear-gradient(#4f8fff,#2f63d8);color:#fff;box-shadow:0 4px 0 #173a86;transform:translateY(-4px)}
.ms-tab.on .ms-ico{transform:scale(1.15) rotate(-6deg)}
.ms-badge.up{background:none;border:0;box-shadow:none;padding:0;width:26px;height:26px;top:-8px}
.ms-badge.up .ms-ico{width:26px;height:26px;filter:drop-shadow(0 2px 0 #0008)}
.ms-badge{position:absolute;top:-6px;right:-3px;min-width:22px;height:22px;padding:0 6px;border-radius:11px;background:#ff3b3b;color:#fff;font-size:12px;font-weight:900;
  display:flex;align-items:center;justify-content:center;border:2px solid #14171c;box-shadow:0 2px 0 #0008;letter-spacing:0}
/* panels */
.ms-panel{background:linear-gradient(#232937,#1b202a);border:3px solid #0b0d11;border-radius:20px;box-shadow:0 5px 0 #0008;padding:12px}
.ms-h{display:flex;align-items:center;gap:8px;font-weight:900;font-size:18px;text-transform:uppercase;letter-spacing:.06em;text-shadow:0 2px 0 #000}
.ms-h .ms-ico{width:26px;height:26px}
.ms-h small{font-size:13px;color:var(--muted,#9aa0b8);letter-spacing:.02em;text-transform:none;font-weight:700;margin-left:auto;text-align:right}
.ms-title{display:flex;align-items:center;gap:10px;font-size:26px;font-weight:900;text-transform:uppercase;letter-spacing:.05em;text-shadow:0 3px 0 #000;margin-top:2px}
.ms-title .ms-ico{width:36px;height:36px}
.ms-back{min-height:44px;min-width:44px;padding:0 12px;border-radius:14px;border:0;background:#2a303c;color:#fff;box-shadow:0 4px 0 #0a0c10;display:inline-flex;align-items:center;gap:4px;font-weight:900;font-size:15px}
.ms-back:active{transform:translateY(3px);box-shadow:0 1px 0 #0a0c10}
.ms-back .ms-ico{width:20px;height:20px}
/* home scene */
.ms-scene{position:relative;height:clamp(300px,50vh,400px);border-radius:26px;border:4px solid #0b0d11;overflow:hidden;box-shadow:0 6px 0 #0009;isolation:isolate}
.ms-scene canvas,.ms-stagecard canvas{position:absolute;inset:0;width:100%;height:100%;display:block;z-index:-2}
.ms-scene::after{content:"";position:absolute;inset:0;z-index:-1;background:radial-gradient(ellipse 70% 55% at 50% 64%,#ffffff26,#0000 70%),linear-gradient(#0008,#0000 26%,#0000 62%,#000a)}
.ms-stagechip{z-index:3;position:absolute;left:10px;top:10px;display:flex;flex-direction:column;gap:1px;background:#000b;border:2px solid #ffffff22;border-radius:14px;padding:5px 11px;max-width:62%}
.ms-stagechip b{font-size:15px;line-height:1.1;text-shadow:0 2px 0 #000}
.ms-stagechip span{font-size:11px;font-weight:900;letter-spacing:.12em;text-transform:uppercase;color:#ffd34d}
.ms-bestchip{z-index:3;position:absolute;right:10px;top:10px;display:flex;align-items:center;gap:5px;background:#000b;border:2px solid #ffffff22;border-radius:14px;padding:5px 10px;font-weight:900;font-size:14px;font-variant-numeric:tabular-nums}
.ms-bestchip .ms-ico{width:18px;height:18px}
.ms-bestchip small{font-size:10.5px;letter-spacing:.1em;color:#9ac7ff;display:block;line-height:1}
.ms-stand{position:absolute;left:50%;bottom:80px;width:230px;margin-left:-115px;display:flex;flex-direction:column;align-items:center}
.ms-glow{position:absolute;left:50%;top:44%;width:250px;height:250px;margin:-125px 0 0 -125px;border-radius:50%;z-index:-1;
  background:radial-gradient(circle,var(--rc) 0,#0000 62%);opacity:.5}
.ms-heroimg{position:relative;width:clamp(128px,24vh,196px);height:clamp(128px,24vh,196px);margin-bottom:-26px;z-index:2;filter:drop-shadow(0 6px 0 #0005)}
.ms-heroimg svg{width:100%;height:100%;display:block}
.ms-ped{position:relative;width:168px;height:58px;z-index:1}
.ms-ped::before{content:"";position:absolute;left:0;right:0;top:0;height:40px;border-radius:50%;background:radial-gradient(ellipse at 50% 35%,#fff7d6,#ffd34d 40%,#d08a10 75%);border:4px solid #141414;z-index:2}
.ms-ped::after{content:"";position:absolute;left:4px;right:4px;top:18px;height:40px;border-radius:0 0 50% 50%/0 0 60% 60%;background:linear-gradient(90deg,#8a5a10,#c88a1a 35%,#a06810 70%,#6a4008);border:4px solid #141414;border-top:0;z-index:1}
.ms-ped i{position:absolute;left:50%;top:6px;width:120px;height:22px;margin-left:-60px;border-radius:50%;border:3px solid #ffffff70;z-index:3}
.ms-nameplate{position:absolute;left:0;right:0;bottom:6px;display:flex;flex-direction:column;align-items:center;gap:0;padding:0 10px}
.ms-nameplate b{font-size:23px;line-height:1.05;text-align:center;text-shadow:0 3px 0 #000,0 0 10px #000}
.ms-nameplate .ms-tags{justify-content:center;margin:0}
.ms-scenebtns{z-index:3;position:absolute;left:8px;right:8px;top:62px;display:flex;justify-content:space-between;pointer-events:none}
.ms-scenebtns .ms-btn{pointer-events:auto;flex-direction:column;gap:0;font-size:11px;padding:6px 8px;min-width:64px;min-height:58px;border-radius:16px;text-transform:uppercase;letter-spacing:.06em}
.ms-scenebtns .ms-btn .ms-ico{width:28px;height:28px}
.ms-play{display:flex;flex-direction:column;width:100%;font-size:38px;min-height:84px;border-radius:24px;letter-spacing:.1em;gap:0;line-height:1}
.ms-play small{display:block;font-size:13px;letter-spacing:.06em;opacity:.85;margin-top:4px}
.ms-kit{display:flex;gap:10px;align-items:center}
.ms-wbox{display:flex;align-items:center;justify-content:center;border-radius:14px;background:radial-gradient(circle at 50% 35%,#4a5888,#1e2438 75%);border:3px solid #0b0d11;box-shadow:0 3px 0 #0008;overflow:visible}
.ms-wbox svg{width:84%!important;height:84%!important}
.ms-wt .ms-wbox{border-radius:10px;border-width:2px}
.ms-kit .ms-wbox{width:54px;height:54px;flex:none}
.ms-kit div{flex:1;min-width:0;font-size:14px;line-height:1.25}
.ms-kit b{display:block;font-size:16px}
.ms-kit span{color:#9ac7ff;font-weight:800;font-size:12px;letter-spacing:.06em}
.ms-kit p{color:#cfd6ee;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}

.ms-goal{display:flex;align-items:center;gap:10px;font-size:14px;font-weight:800;line-height:1.25}
.ms-goal .ms-ico{width:34px;height:34px}
.ms-goal em{font-style:normal;font-weight:900}
/* tags */
.ms-tags{display:flex;gap:5px;flex-wrap:wrap;margin-top:7px}
.ms-tag{font-size:12px;font-weight:900;text-transform:uppercase;letter-spacing:.06em;border-radius:8px;padding:3px 8px;background:#000a;color:#dfe3ee;border:2px solid #0006}
.ms-tag.rar{background:var(--rc);color:#1a1206}
/* hero grid */
.ms-prog{height:16px;border-radius:9px;background:#0b0d11;border:2px solid #000;overflow:hidden;position:relative}
.ms-prog>b{display:block;height:100%;background:linear-gradient(#7ff08c,#2fae46);border-radius:6px;transition:width .6s cubic-bezier(.2,1.4,.4,1)}
.ms-prog>span{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;font-size:11px;font-weight:900;text-shadow:0 1px 0 #000,0 0 3px #000}
.ms-chips{display:flex;gap:6px;overflow-x:auto;padding:2px 2px 6px;margin:0 -12px;padding-left:12px;padding-right:12px;scrollbar-width:none}
.ms-chips::-webkit-scrollbar{display:none}
.ms-chip{flex:none;border:0;font:inherit;font-weight:900;font-size:14px;min-height:42px;padding:6px 14px;border-radius:14px;background:#2a303c;color:#c9cfdb;box-shadow:0 3px 0 #0a0c10;cursor:pointer}
.ms-chip.on{background:#ffd34d;color:#3a2600;box-shadow:0 3px 0 #a87a00}
.ms-chip:active{transform:translateY(2px);box-shadow:0 1px 0 #0a0c10}
.ms-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px 7px}
.ms-sec{grid-column:1/-1;font-weight:900;font-size:14px;text-transform:uppercase;letter-spacing:.08em;color:var(--rc);display:flex;align-items:center;gap:8px;margin-top:6px}
.ms-sec::after{content:"";flex:1;height:3px;border-radius:2px;background:var(--rc);opacity:.35}
.ms-sec small{color:#8b90a0;font-size:12px;letter-spacing:.04em}
.ms-tile{position:relative;border:0;padding:0;background:none;font:inherit;color:inherit;cursor:pointer;display:flex;flex-direction:column;align-items:stretch;gap:4px;min-height:48px;transition:transform .12s}
.ms-tile:active{transform:scale(.94)}
.ms-tface{position:relative;aspect-ratio:1;border-radius:16px;border:3px solid var(--rc);background:radial-gradient(circle at 50% 38%,#ffffff2e,#0000 60%),linear-gradient(#3a4772,#232a48);
  box-shadow:0 4px 0 #0009,inset 0 -6px 0 #0003;display:flex;align-items:flex-end;justify-content:center;overflow:hidden}
.r-rare .ms-tface{background:radial-gradient(circle at 50% 38%,#ffffff2e,#0000 60%),linear-gradient(#a8622a,#4a2a14)}
.r-epic .ms-tface{background:radial-gradient(circle at 50% 38%,#ffffff2e,#0000 60%),linear-gradient(#7a3fc0,#33175a)}
.r-legendary .ms-tface{background:radial-gradient(circle at 50% 38%,#fff6,#0000 60%),linear-gradient(#e0a52a,#7a4a08)}
.r-mythic .ms-tface{background:radial-gradient(circle at 50% 38%,#fff7,#0000 60%),linear-gradient(160deg,#e0368a,#5a1fb0 55%,#0f6a9a)}
.ms-tile.r-mythic{border-color:#ff4fa0;box-shadow:0 0 0 2px #2fd6ff88,0 0 14px #ff4fa088}
.ms-sec.r-mythic{background:linear-gradient(135deg,#ff4f9a,#8a3cff 55%,#2fd6ff);-webkit-background-clip:text;background-clip:text;color:transparent}
.ms-tface svg{width:128%;height:128%;margin-bottom:-14%;flex:none}
.ms-tname{font-size:12px;font-weight:800;line-height:1.12;text-align:center;height:27px;overflow:hidden;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;text-shadow:0 1px 0 #000}
.ms-tile.locked .ms-tface{background:linear-gradient(#1a1e27,#0f1217);border-color:#2b313c}
.ms-tile.locked .ms-tface svg{filter:brightness(0) opacity(.6)}
.ms-tile.locked .ms-tname{color:#5c6372}
.ms-q{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;font-size:32px;font-weight:900;color:#ffffff40;text-shadow:0 2px 0 #000}
.ms-inuse{position:absolute;left:50%;top:-7px;transform:translateX(-50%);z-index:2;background:#46c35a;color:#fff;font-size:10.5px;font-weight:900;letter-spacing:.06em;border-radius:7px;padding:1px 6px;border:2px solid #0b2a10;white-space:nowrap}
.ms-tile.sel .ms-tface{box-shadow:0 0 0 3px #46c35a,0 4px 0 #0009}
.ms-new{position:absolute;top:-6px;right:-5px;z-index:2;background:#ff3b3b;color:#fff;font-size:10.5px;font-weight:900;border-radius:7px;padding:1px 5px;border:2px solid #14171c;transform:rotate(8deg);box-shadow:0 2px 0 #0008}
/* sheet */
.ms-sheetwrap{position:fixed;inset:0;z-index:60;display:flex;align-items:flex-end;justify-content:center;background:#000b;animation:ms-fade .2s}
.ms-sheet{position:relative;width:100%;max-width:480px;max-height:94%;overflow-y:auto;background:linear-gradient(#262d3b,#191d25);border-top:5px solid var(--rc,#3a4250);
  border-radius:26px 26px 0 0;padding:16px 16px calc(20px + env(safe-area-inset-bottom));box-shadow:0 -10px 30px #000a;animation:ms-up .28s cubic-bezier(.2,1.2,.4,1);color:var(--ink,#f2ead8)}
.ms-close{position:absolute;right:10px;top:10px;width:48px;height:48px;border-radius:50%;border:0;background:#3a414e;color:#fff;font-size:24px;font-weight:900;box-shadow:0 4px 0 #1a1e26;cursor:pointer;z-index:3}
.ms-close:active{transform:translateY(3px);box-shadow:0 1px 0 #1a1e26}
.ms-dtop{display:flex;gap:12px;align-items:flex-end}
.ms-dpic{width:clamp(108px,32vw,132px);height:clamp(108px,32vw,132px);flex:none;position:relative;border-radius:24px;border:4px solid var(--rc);background:radial-gradient(circle at 50% 40%,#ffffff35,#0000 62%),linear-gradient(#3a4772,#232a48);display:flex;align-items:flex-end;justify-content:center;overflow:hidden;box-shadow:0 5px 0 #000a}
.r-rare .ms-dpic{background:radial-gradient(circle at 50% 40%,#ffffff35,#0000 62%),linear-gradient(#a8622a,#4a2a14)}
.r-epic .ms-dpic{background:radial-gradient(circle at 50% 40%,#ffffff35,#0000 62%),linear-gradient(#7a3fc0,#33175a)}
.r-legendary .ms-dpic{background:radial-gradient(circle at 50% 40%,#fff7,#0000 62%),linear-gradient(#e0a52a,#7a4a08)}
.r-mythic .ms-dpic{background:radial-gradient(circle at 50% 40%,#fff8,#0000 62%),linear-gradient(160deg,#e0368a,#5a1fb0 55%,#0f6a9a)}
.r-mythic .ms-tag.rar{background:linear-gradient(135deg,#ff4f9a,#8a3cff 55%,#2fd6ff);color:#fff}
.ms-dpic svg{width:135%;height:135%;margin-bottom:-16%;flex:none}
.ms-dpic.locked svg{filter:brightness(0) opacity(.65)}
.ms-rpic .ms-fr-in svg{filter:brightness(0);transition:filter .6s .35s}
.ms-sumscr.lit .ms-rpic .ms-fr-in svg{filter:none}
.ms-dinfo{flex:1;min-width:0;padding-right:40px;padding-bottom:4px}
.ms-dname{font-size:clamp(19px,5.6vw,23px);line-height:1.08}
.ms-fr{font-size:13px;font-weight:800;color:#9aa0b8;margin-top:3px}
.ms-quip{position:relative;margin-top:14px;background:#fff;color:#1b1b1b;font-weight:800;font-style:italic;font-size:15px;line-height:1.3;border-radius:16px;padding:9px 12px;border:3px solid #111;box-shadow:0 3px 0 #0007}
.ms-quip::before{content:"";position:absolute;left:40px;top:-14px;border:8px solid transparent;border-bottom-color:#111;border-top:0;border-width:0 9px 12px}
.ms-box{margin-top:12px;background:#0b0d1199;border-radius:16px;padding:10px 12px;border:2px solid #000}
.ms-box h4{margin:0 0 6px;font-size:12px;letter-spacing:.1em;text-transform:uppercase;color:#9aa0b8;font-weight:900}
.ms-wrow{display:flex;gap:10px;align-items:center}
.ms-wrow .ms-wbox{width:56px;height:56px;flex:none}
.ms-wrow b{font-size:17px;color:#ffd34d;display:block}
.ms-wrow p{font-size:14px;line-height:1.3;color:#dfe3ee}
.ms-bon{display:flex;flex-wrap:wrap;gap:6px}
.ms-bon span{background:#46c35a33;color:#9ff0a8;border:2px solid #46c35a88;border-radius:10px;padding:3px 9px;font-weight:900;font-size:14px}
.ms-bars{display:grid;grid-template-columns:auto 1fr auto;gap:6px 10px;align-items:center;font-weight:900;font-size:14px}
.ms-bars i{display:block;height:12px;border-radius:6px;background:#0b0d11;border:2px solid #000;overflow:hidden}
.ms-bars i b{display:block;height:100%;background:linear-gradient(#7ff08c,#2fae46)}
.ms-bars i.sp b{background:linear-gradient(#7fb8ff,#2f6fd8)}
.ms-bars em{font-style:normal;color:#cfd6ee;font-variant-numeric:tabular-nums}
.ms-dact{display:flex;gap:10px;margin-top:14px}
.ms-dact .ms-btn{flex:1}
.ms-hint{text-align:center;font-size:14px;color:var(--muted,#9aa0b8);margin-top:10px;font-weight:700;line-height:1.3}
/* summon */
.ms-portalbox{position:relative;border-radius:26px;border:4px solid #0b0d11;overflow:hidden;box-shadow:0 6px 0 #0009;padding:16px 14px 16px;text-align:center;isolation:isolate;
  background:radial-gradient(circle at 50% 42%,#5a2aa8,#1d0f3a 70%)}
.ms-portalbox::before{content:"";position:absolute;inset:0;z-index:-1;background:repeating-conic-gradient(from 0deg at 50% 42%,#ffffff0c 0 10deg,#0000 10deg 20deg)}
.ms-portal{position:relative;width:200px;height:200px;margin:22px auto 24px}
.ms-portal .ms-arch{position:absolute;inset:0;border-radius:50%;background:conic-gradient(#8a6a4a 0 10%,#6a4e34 10% 20%,#8a6a4a 20% 30%,#6a4e34 30% 40%,#8a6a4a 40% 50%,#6a4e34 50% 60%,#8a6a4a 60% 70%,#6a4e34 70% 80%,#8a6a4a 80% 90%,#6a4e34 90%);border:5px solid #141414;box-shadow:0 8px 0 #0008}
.ms-portal .ms-swirl{position:absolute;inset:20px;border-radius:50%;border:4px solid #141414;overflow:hidden;
  background:conic-gradient(from 0deg,var(--pc1,#b366ff),var(--pc2,#3fd2ff),var(--pc1,#b366ff),var(--pc2,#3fd2ff),var(--pc1,#b366ff))}
.ms-portal .ms-swirl::after{content:"";position:absolute;inset:0;border-radius:50%;background:radial-gradient(circle,#fff 0,#ffffffaa 14%,#0000 52%),repeating-radial-gradient(circle,#0000 0 9px,#00000030 9px 14px)}
.ms-portal .ms-gemst{position:absolute;width:22px;height:22px;border-radius:6px;transform:rotate(45deg);background:#ffd34d;border:3px solid #141414}
.ms-portal .ms-peek{position:absolute;left:50%;top:50%;width:96px;height:96px;margin:-52px 0 0 -48px;z-index:2;filter:brightness(0) opacity(.5)}
.ms-portal .ms-peek svg{width:100%;height:100%}
.ms-sumbtns{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-top:10px}
.ms-sumbtns .ms-btn{flex-direction:column;gap:4px;min-height:84px;font-size:18px;line-height:1;white-space:nowrap;padding:8px 6px}
.ms-sumbtns .ms-btn small{font-size:11px;letter-spacing:.04em;opacity:.9}
.ms-odds{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:4px}
.ms-odd{min-width:0;overflow:hidden;border-radius:12px;background:#0b0d11aa;border:2px solid var(--rc);padding:6px 2px;text-align:center;font-weight:900}
.ms-odd b{display:block;font-size:15px;color:var(--rc);white-space:nowrap}
.ms-odd.r-mythic{background:linear-gradient(160deg,#ff4fa033,#2fd6ff22),#0b0d11aa}
.ms-odd span{display:block;font-size:9.5px;text-transform:uppercase;letter-spacing:.02em;color:#cfd6ee;white-space:nowrap}
.ms-odd small{display:flex;align-items:center;justify-content:center;gap:1px;font-size:12px;color:#e2c4ff;margin-top:2px}
.ms-odd small .ms-ico{width:14px;height:14px}
.ms-hint .ms-ico{width:18px;height:18px}
.ms-mile{display:flex;align-items:center;gap:10px;padding:8px 0;border-top:2px solid #ffffff10;font-weight:800;font-size:14px}
.ms-mile:first-of-type{border-top:0}
.ms-mile .ms-mi{width:36px;height:36px;flex:none;border-radius:10px;background:#0b0d11;border:2px solid var(--rc);display:flex;align-items:flex-end;justify-content:center;overflow:hidden}
.ms-mile .ms-mi svg{width:135%;height:135%;flex:none;margin-top:12%}
.ms-mile .ms-mi .ms-ico{width:24px;height:24px}
.ms-mile span{flex:1}
.ms-mile em{font-style:normal;font-weight:900;color:var(--rc);font-size:13px;text-transform:uppercase;letter-spacing:.05em}
.ms-mile.done{opacity:.6}.ms-mile.done em{color:#7ff08c}
/* summon reveal overlay */
.ms-sumscr{position:fixed;inset:0;z-index:70;display:flex;flex-direction:column;align-items:center;justify-content:center;overflow:hidden;cursor:pointer;
  background:radial-gradient(circle at 50% 45%,#3a1d6a,#0d0a1a 72%);color:#f2ead8;font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;animation:ms-fade .2s}
.ms-sumscr .ms-rays{position:absolute;left:50%;top:44%;width:900px;height:900px;margin:-450px 0 0 -450px;border-radius:50%;opacity:0;transition:opacity .5s;
  background:repeating-conic-gradient(var(--glow,#fff) 0 8deg,transparent 8deg 22deg);-webkit-mask:radial-gradient(circle,#000 0,transparent 60%);mask:radial-gradient(circle,#000 0,transparent 60%)}
.ms-sumscr.reveal .ms-rays{opacity:.35}
.ms-sumscr .ms-portal{transition:transform .5s,opacity .4s}
.ms-sumscr.charge .ms-portal{transform:scale(1.15)}
.ms-sumscr.reveal .ms-portal{position:absolute;transform:scale(.2);opacity:0}
.ms-sumscr .ms-portal .ms-swirl{transition:background .4s}
.ms-sumcount{position:absolute;top:calc(16px + env(safe-area-inset-top));left:16px;font-weight:900;font-size:16px;background:#000a;border-radius:12px;padding:6px 12px}
.ms-skip{position:absolute;top:calc(12px + env(safe-area-inset-top));right:12px}
.ms-reveal{position:relative;display:none;flex-direction:column;align-items:center;gap:6px;z-index:2;padding:0 16px;text-align:center}
.ms-sumscr.reveal .ms-reveal{display:flex}
.ms-rpic{position:relative;width:220px;height:220px;border-radius:34px;border:5px solid var(--glow);background:radial-gradient(circle at 50% 40%,#fff6,#0000 62%),linear-gradient(#3a4772,#232a48);
  display:flex;align-items:flex-end;justify-content:center;overflow:visible;box-shadow:0 0 40px var(--glow),0 8px 0 #0009}
.ms-rpic svg{width:125%;height:125%;margin-bottom:-12%;flex:none;filter:brightness(0);transition:filter .6s .35s}
.r-rare .ms-rpic{background:radial-gradient(circle at 50% 40%,#fff6,#0000 62%),linear-gradient(#a8622a,#4a2a14)}.r-epic .ms-rpic{background:radial-gradient(circle at 50% 40%,#fff6,#0000 62%),linear-gradient(#7a3fc0,#33175a)}.r-legendary .ms-rpic{background:radial-gradient(circle at 50% 40%,#fff8,#0000 62%),linear-gradient(#e0a52a,#7a4a08)}.r-mythic .ms-rpic{background:radial-gradient(circle at 50% 40%,#fff9,#0000 62%),linear-gradient(160deg,#e0368a,#5a1fb0 55%,#0f6a9a)}
.ms-sumscr.lit .ms-rpic svg{filter:none}
.ms-rpic.fly{animation:ms-fly .55s cubic-bezier(.2,1.3,.4,1) both}
.ms-rrar{font-weight:900;text-transform:uppercase;letter-spacing:.16em;color:var(--glow);text-shadow:0 2px 0 #000;font-size:16px;margin-top:10px;opacity:0;transition:opacity .3s .6s}
.ms-rname{margin-top:-2px!important;font-size:28px;line-height:1.1;max-width:340px;opacity:0;transition:opacity .3s .7s}
.ms-rfr{font-size:14px;font-weight:800;color:#bfc5d6;opacity:0;transition:opacity .3s .75s}
.ms-sumscr.lit .ms-rrar,.ms-sumscr.lit .ms-rname,.ms-sumscr.lit .ms-rfr,.ms-sumscr.lit .ms-rnote{opacity:1}
.ms-newbig{position:absolute;left:-18px;top:-14px;z-index:3;background:#ff3b3b;color:#fff;font-weight:900;font-size:20px;border-radius:12px;padding:3px 12px;border:3px solid #000;transform:rotate(-12deg);box-shadow:0 3px 0 #000;opacity:0}
.ms-sumscr.lit .ms-newbig{opacity:1;animation:ms-stamp .45s .7s both}
.ms-rnote{margin-top:4px;display:flex;align-items:center;gap:8px;font-weight:900;font-size:18px;background:#000a;border-radius:14px;padding:6px 14px;opacity:0;transition:opacity .3s .9s}
.ms-rnote .ms-ico{width:26px;height:26px}
.ms-rnote.dup{color:#ffd86b}
.ms-tapmsg{position:absolute;bottom:calc(28px + env(safe-area-inset-bottom));left:0;right:0;text-align:center;font-weight:900;font-size:16px;letter-spacing:.12em;text-transform:uppercase;color:#fff;opacity:.85}
.ms-sumgrid{position:relative;z-index:2;width:100%;max-width:440px;padding:16px;display:flex;flex-direction:column;gap:12px;cursor:default;max-height:100%;overflow-y:auto}
.ms-sumgrid .ms-grid{grid-template-columns:repeat(5,minmax(0,1fr));gap:14px 6px}
.ms-sumgrid .ms-tile{animation:ms-fly .4s both;cursor:default}
.ms-sumgrid .ms-tname{font-size:11px}
.ms-sumgrid .ms-dupg .ms-ico{width:11px;height:11px;vertical-align:-1px;margin-left:1px}
.ms-sumgrid .ms-dupg{position:absolute;left:50%;bottom:30px;transform:translateX(-50%);background:#141414;color:#ffd86b;font-weight:900;font-size:11px;padding:1px 6px;border-radius:9px;border:2px solid #ffd86b;white-space:nowrap;z-index:2}
/* upgrades */
.ms-urow{display:flex;gap:10px;align-items:center;padding:10px 0;border-top:2px solid #ffffff10}
.ms-urow:first-child{border-top:0;padding-top:2px}
.ms-urow .ms-uic{width:clamp(44px,12.5vw,52px);height:clamp(44px,12.5vw,52px);flex:none}.ms-urow .ms-uic svg{width:100%;height:100%;filter:drop-shadow(0 3px 0 #0008)}
.ms-urow .ms-ut{flex:1;min-width:0}
.ms-urow b{display:block;font-size:16px;line-height:1.15}
.ms-urow p{font-size:clamp(12px,3.4vw,13px);color:#aeb4c6;line-height:1.25;margin:1px 0 4px}
.ms-urow .ms-uv{font-size:clamp(12px,3.4vw,13px);font-weight:900;color:#9ff0a8;white-space:nowrap}
.ms-urow .ms-uv i{font-style:normal;color:#6b7180}
.ms-pips{display:flex;gap:4px;margin-top:4px}
.ms-pips i{width:18px;height:10px;border-radius:4px;background:#0b0d11;border:2px solid #000}
.ms-pips i.on{background:linear-gradient(#ffe36b,#ffa21e)}
.ms-urow .ms-btn{min-width:clamp(82px,23vw,92px);width:clamp(82px,23vw,92px);flex:none;font-size:16px;padding:8px 10px;flex-direction:column;gap:1px;min-height:52px}
.ms-urow .ms-btn small{font-size:10.5px;letter-spacing:.08em;text-transform:uppercase}
.ms-urow.pop .ms-uic{animation:ms-pop .5s}
.ms-urow.pop .ms-pips i.on:last-of-type{animation:ms-pop .5s}
/* stages */
.ms-stagecard{position:relative;display:block;width:100%;height:164px;border-radius:22px;border:4px solid #0b0d11;overflow:hidden;box-shadow:0 5px 0 #0009;isolation:isolate;padding:0;font:inherit;color:inherit;text-align:left;cursor:pointer;background:#222}
.ms-stagecard::after{content:"";position:absolute;inset:0;z-index:-1;background:linear-gradient(90deg,#000c,#0006 55%,#0000)}
.ms-stagecard:active{transform:translateY(3px)}
.ms-stagecard.sel{border-color:#46c35a;box-shadow:0 0 0 3px #46c35a88,0 5px 0 #0009}
.ms-stagecard.locked{cursor:default}
.ms-stagecard.locked canvas{filter:grayscale(.75) brightness(.45)}
.ms-stagecard.locked .ms-sci p{display:none}
.ms-stagecard.locked:active{transform:none}
.ms-sci{position:absolute;inset:0;padding:12px 14px;display:flex;flex-direction:column;gap:3px}
.ms-sci .ms-num{font-size:12px;font-weight:900;letter-spacing:.14em;text-transform:uppercase;color:#ffd34d;text-shadow:0 2px 0 #000}
.ms-sci b{font-size:clamp(18px,5.3vw,21px);line-height:1.05;text-shadow:0 2px 0 #000;max-width:68%}
.ms-sci p{font-size:13px;font-weight:700;color:#e8e2d0;text-shadow:0 1px 0 #000;max-width:62%;line-height:1.25;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.ms-sci .ms-diff{display:flex;gap:1px;color:#ff6a5a;margin-top:auto}
.ms-sci .ms-diff .ms-ico{width:17px;height:17px}
.ms-sci .ms-diff .off{opacity:.25}
.ms-scbest{position:absolute;right:10px;bottom:10px;display:flex;flex-direction:column;align-items:flex-end;gap:4px}
.ms-scbest span{display:flex;align-items:center;gap:5px;background:#000b;border-radius:12px;padding:4px 9px;font-weight:900;font-size:14px;font-variant-numeric:tabular-nums}
.ms-scbest span .ms-ico{width:17px;height:17px}
.ms-scbest .clr{background:#46c35a;color:#fff;box-shadow:0 2px 0 #1b6e2a}
.ms-scbest .rw{background:#000b;color:#ffd86b;font-size:12px}
.ms-sclock{position:absolute;right:10px;top:50%;transform:translateY(-50%);width:128px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;font-weight:900;font-size:13px;line-height:1.2;color:#e8ecf6;text-align:center;padding:10px 8px;z-index:2;background:#000b;border-radius:16px;border:2px solid #ffffff22}
.ms-sclock .ms-ico{width:38px;height:38px}
.ms-stagebox{position:relative;border-radius:22px;border:4px solid #0b0d11;overflow:hidden;box-shadow:0 5px 0 #0009;background:#0b0d11}
.ms-stagebox.sel{border-color:#46c35a;box-shadow:0 0 0 3px #46c35a88,0 5px 0 #0009}
.ms-stagebox .ms-stagecard,.ms-stagebox .ms-stagecard.sel{border:0;border-radius:0;box-shadow:none}
.ms-scx{display:flex;align-items:center;gap:10px;width:100%;min-height:60px;padding:6px 10px;background:#12151c;border:0;border-top:3px solid #0b0d11;font:inherit;color:inherit;text-align:left;cursor:pointer}
.ms-scx:active{background:#1b1f29}
.ms-scx:focus-visible{outline:3px solid #fff;outline-offset:-3px}
.ms-sxg{display:flex;flex-direction:column;gap:2px;min-width:0}
.ms-sxg em{font-style:normal;font-size:10px;font-weight:900;letter-spacing:.12em;text-transform:uppercase;color:#a9b2c8}
.ms-sxg>div{display:flex;gap:4px;align-items:center}
.ms-sxb{width:34px;height:34px;border-radius:50%;overflow:hidden;background:#3b2140;border:2px solid #c27bff;display:flex;align-items:flex-end;justify-content:center;flex:none}
.ms-sxb.fin{border-color:#ffb347;background:#4a2a10}
.ms-sxl{position:relative;width:30px;height:30px;display:flex;align-items:center;justify-content:center;border-radius:9px;background:#ffffff14;flex:none}
.ms-sxl svg{width:26px;height:26px}
.ms-sxl.lk>svg:first-child{filter:grayscale(1) brightness(.55)}
.ms-sxl .ms-ico{position:absolute;right:-4px;bottom:-4px;width:15px!important;height:15px!important}
.ms-sxc{margin-left:auto;display:flex;align-items:center;gap:4px;background:#000;border:2px solid #ffcf3d66;border-radius:12px;padding:5px 8px;font-weight:900;font-size:14px;color:#ffd86b;flex:none}
.ms-sxc .ms-ico{width:18px;height:18px}
.ms-sxc.all{background:#46c35a;border-color:#1b6e2a;color:#fff}
.ms-stagebox.locked .ms-sxb .ms-fr-in svg{filter:brightness(0) opacity(.7)}
.ms-arhead{display:flex;align-items:center;justify-content:space-between;gap:10px}
.ms-pill.tok{color:#e6ccff}
.ms-slot,.ms-scr{position:relative;border-radius:22px;border:4px solid #0b0d11;box-shadow:0 5px 0 #0009;padding:12px;background:linear-gradient(#e2364f,#a3162e);display:flex;flex-direction:column;gap:10px}
.ms-scr{background:linear-gradient(#2d8a5a,#17583a)}
.ms-slot.won,.ms-scr .ms-card.won{box-shadow:0 0 0 4px #ffd34d88,0 5px 0 #0009}
.ms-slot.jp{box-shadow:0 0 0 5px #ffd34d,0 0 24px #ffd34d88,0 5px 0 #0009}
.ms-slottop{display:flex;align-items:baseline;justify-content:space-between;gap:8px;color:#fff;text-shadow:0 2px 0 #0008}
.ms-slottop b{font-size:clamp(16px,4.8vw,20px);letter-spacing:.04em;white-space:nowrap}
.ms-slottop span{font-size:10.5px;text-align:right;font-weight:900;color:#ffe08a;text-transform:uppercase;letter-spacing:.06em}
.ms-reels{position:relative;display:grid;grid-template-columns:repeat(3,1fr);gap:8px;background:#0b0d11;border-radius:14px;padding:8px}
.ms-reel{height:86px;overflow:hidden;border-radius:10px;background:linear-gradient(#d8dde8,#fff 30%,#fff 70%,#d8dde8)}
.ms-strip{will-change:transform}
.ms-sym{height:86px;display:flex;align-items:center;justify-content:center}
.ms-sym svg,.ms-sym .ms-ico{width:56px;height:56px}
.ms-payline{position:absolute;left:4px;right:4px;top:50%;height:3px;margin-top:-1.5px;background:#ff4f6d66;pointer-events:none;border-radius:2px}
.ms-slotmsg{min-height:20px;text-align:center;font-weight:900;font-size:15px;color:#fff;text-shadow:0 2px 0 #0008}
.ms-slotbtns{display:flex;gap:8px}
.ms-slotbtns .ms-btn[hidden]{display:none}
.ms-slotbtns .ms-btn{flex:1;min-height:52px;white-space:nowrap;padding-left:10px;padding-right:10px;display:flex;align-items:center;justify-content:center;gap:6px}
.ms-slotbtns .ms-btn .ms-ico{width:22px;height:22px}
.ms-btn:disabled{opacity:.5;filter:grayscale(.6);cursor:default}
.ms-card{border-radius:16px;background:#fff4d6;border:3px solid #0b0d11;padding:8px;min-height:120px}
.ms-card.jp{box-shadow:0 0 0 4px #ffd34d,0 0 20px #ffd34d88}
.ms-cardempty{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;min-height:110px;color:#5b4a2a;font-weight:800;text-align:center;font-size:14px}
.ms-cardempty .ms-ico{width:40px;height:40px}
.ms-cells{display:grid;grid-template-columns:repeat(3,1fr);gap:6px}
.ms-cell{position:relative;height:72px;border-radius:10px;background:#fff;border:2px solid #e0cfa0;overflow:hidden}
.ms-cell.hit{background:#ffe27a;border-color:#e0a000}
.ms-cellin{position:absolute;inset:0;display:flex;align-items:center;justify-content:center}
.ms-cellin svg,.ms-cellin .ms-ico{width:40px;height:40px}
.ms-cell canvas{position:absolute;inset:0;width:100%;height:100%;touch-action:none;cursor:pointer}
.ms-scg{display:flex;align-items:center;gap:2px;font-weight:900;font-size:18px;color:#7a4f00}
.ms-scg .ms-ico{width:24px!important;height:24px!important}
.ms-earn b{display:flex;align-items:center;gap:6px;font-size:16px}
.ms-earn b .ms-ico{width:24px;height:24px}
.ms-earn ul{margin:8px 0 10px;padding:0;list-style:none;display:flex;flex-direction:column;gap:4px;font-weight:700;font-size:14px;color:#d8deea}
.ms-earn li{display:flex;justify-content:space-between}
.ms-earn em{font-style:normal;font-weight:900;color:#e6ccff}
.ms-btn.small{min-height:44px;font-size:14px}
.ms-oddrow{display:grid;grid-template-columns:1fr auto 52px;gap:8px;align-items:center;padding:5px 0;border-bottom:1px solid #ffffff12;font-weight:700;font-size:13.5px}
.ms-oddrow:last-child{border-bottom:0}
.ms-oddrow em{font-style:normal;color:#ffd86b;font-weight:900;font-size:12.5px}
.ms-oddrow b{text-align:right}
.ms-oddrow.jp span{color:#ffd34d}
.ms-tab{min-width:0}
.ms-tab span{font-size:11px}
.ms-code b{display:flex;align-items:center;gap:6px;font-size:16px}
.ms-code b .ms-ico{width:22px;height:22px}
.ms-code p{margin:4px 0 8px;font-size:13px;font-weight:700;color:#b9bfcc}
.ms-coderow{display:flex;gap:8px}
.ms-codein{flex:1;min-width:0;min-height:48px;border-radius:12px;border:3px solid #0b0d11;background:#12151c;color:#fff;font:inherit;font-size:16px;font-weight:900;letter-spacing:.08em;text-transform:uppercase;padding:0 12px}
.ms-codein:focus{outline:3px solid #ffd34d;outline-offset:1px}
.ms-coderow .ms-btn{min-height:48px;padding:0 16px;white-space:nowrap}
.ms-codemsg{min-height:20px;margin-top:8px;font-weight:900;font-size:14px}
.ms-codemsg.good{color:#7ff08c}.ms-codemsg.bad{color:#ff8a7a}
.ms-sxq{display:flex;width:100%;height:100%;align-items:center;justify-content:center;font-size:16px;color:#8d93a8}
.ms-unltok{border-color:#b06cff!important;background:linear-gradient(90deg,#b06cff2a,#0000)!important}
.ms-unltok em{color:#e6ccff!important}
.ms-unlch{border-color:#ffcf3d!important;background:linear-gradient(90deg,#ffcf3d2a,#0000)!important}
.ms-unlch em{color:#ffd86b!important}
.ms-chh{margin:14px 0 6px;font-size:13px;font-weight:900;letter-spacing:.12em;text-transform:uppercase;color:#ffd34d}
.ms-chh small{display:block;font-size:11px;letter-spacing:0;text-transform:none;color:#a9b2c8;font-weight:700}
.ms-chbosses{display:flex;flex-direction:column;gap:6px}
.ms-chboss,.ms-chloot{display:flex;align-items:center;gap:10px}
.ms-chboss .ms-sxb{width:46px;height:46px}
.ms-chboss em{display:block;font-style:normal;font-size:11px;font-weight:800;color:#a9b2c8}
.ms-chloot{padding:4px 0}
.ms-chloot .ms-sxl{width:40px;height:40px}.ms-chloot .ms-sxl svg{width:34px;height:34px}
.ms-chloot p{margin:1px 0 0;font-size:12px;font-weight:700;color:#cfd6e6;line-height:1.25}
.ms-chloot.lk .ms-sxl svg{filter:grayscale(1) brightness(.55)}
.ms-chloot.lk p{color:#ffb347;display:flex;align-items:center;gap:4px}.ms-chloot.lk p .ms-ico{width:14px;height:14px}
.ms-chlist{display:flex;flex-direction:column;gap:8px}
.ms-chrow{display:flex;gap:10px;align-items:flex-start;background:#ffffff0d;border:2px solid #ffffff1a;border-radius:14px;padding:9px 10px}
.ms-chrow.done{background:#46c35a22;border-color:#46c35a88}
.ms-chchk{flex:none;width:30px;height:30px;border-radius:50%;background:#000;display:flex;align-items:center;justify-content:center}
.ms-chchk .ms-ico{width:20px;height:20px}
.ms-chrow.done .ms-chchk{background:#46c35a}
.ms-chrow p{margin:2px 0 5px;font-size:13px;font-weight:700;color:#e8e2d0;line-height:1.3}
.ms-chrw{display:inline-flex;align-items:center;gap:5px;font-size:12px;font-weight:900;color:#ffd86b;background:#000a;border-radius:10px;padding:3px 8px 3px 4px}
.ms-chrw svg{width:20px;height:20px;flex:none}
.ms-chrwh{width:22px;height:22px;border-radius:50%;overflow:hidden;background:#3b2140;display:flex;align-items:flex-end;flex:none}
.ms-chrwh svg{width:100%!important;height:100%!important}
.ms-selbadge{position:absolute;right:10px;top:10px;background:#46c35a;color:#fff;font-weight:900;font-size:12px;letter-spacing:.08em;border-radius:9px;padding:3px 9px;border:2px solid #0b2a10;text-transform:uppercase}
/* result */
.ms-result{padding-top:14px;padding-bottom:calc(24px + env(safe-area-inset-bottom))}
.ms-banner{text-align:center;font-size:52px;line-height:.95;font-weight:900;letter-spacing:.03em;-webkit-text-stroke:3px #1a0c00;text-shadow:0 6px 0 #0009;animation:ms-slam .6s cubic-bezier(.2,1.5,.4,1) both;text-transform:uppercase}
.ms-banner.win{color:#ffd34d}.ms-banner.lose{color:#ff6a5a}
.ms-sub{text-align:center;font-weight:800;color:#cfd6ee;font-size:15px;margin-top:-4px}
.ms-rhero{position:relative;height:150px;margin-top:-18px;display:flex;justify-content:center;align-items:flex-end}
.ms-rhero .ms-heroimg{width:150px;height:150px;margin-bottom:-14px;z-index:2}
.ms-rhero .ms-ped{transform:scale(.75);transform-origin:50% 0;position:absolute;bottom:-32px;left:50%;margin-left:-84px}
.ms-rhero.lose{margin-top:-46px}
.ms-rhero.lose .ms-heroimg{transform:rotate(-80deg) translate(-30px,10px);filter:grayscale(.5) drop-shadow(0 6px 0 #0005)}
.ms-statgrid{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-top:22px}
.ms-st{background:#0b0d11aa;border:2px solid #000;border-radius:16px;padding:8px 6px;text-align:center;position:relative;animation:ms-fly .4s both}
.ms-st .ms-ico{width:28px;height:28px}
.ms-st b{display:block;font-size:22px;font-variant-numeric:tabular-nums;line-height:1.1;margin-top:2px}
.ms-st span{font-size:11px;font-weight:900;text-transform:uppercase;letter-spacing:.08em;color:#9aa0b8}
.ms-st .ms-nb{position:absolute;top:-9px;left:50%;transform:translateX(-50%) rotate(-4deg);background:#ff3b3b;color:#fff;font-size:10.5px;font-weight:900;border-radius:7px;padding:1px 6px;border:2px solid #000;white-space:nowrap}
.ms-gold{display:flex;flex-direction:column;gap:4px}
.ms-grow{display:flex;align-items:center;gap:8px;font-weight:800;font-size:15px;color:#cfd6ee}
.ms-grow span{flex:1}.ms-grow b{font-variant-numeric:tabular-nums;color:#ffd86b}
.ms-grow.tot{border-top:2px solid #ffffff18;padding-top:8px;margin-top:4px;font-size:20px;color:#fff;font-weight:900}
.ms-grow.tot .ms-ico{width:30px;height:30px}
.ms-unl{display:flex;align-items:center;gap:12px;background:linear-gradient(90deg,#46c35a44,#0000);border:2px solid #46c35a;border-radius:16px;padding:8px 12px;font-weight:900;animation:ms-fly .45s both}
.ms-unl .ms-ico{width:34px;height:34px}
.ms-unl .ms-upic{width:64px;height:64px;flex:none;border-radius:14px;border:3px solid var(--rc);background:linear-gradient(#3a4772,#232a48);overflow:hidden;display:flex;align-items:flex-end;justify-content:center}
.ms-unl .ms-upic svg{width:130%;height:130%;margin-bottom:-15%;flex:none}
.ms-unl div{flex:1;min-width:0;font-size:14px;line-height:1.25}
.ms-unl div b{display:block;font-size:17px;color:#fff}
.ms-unl div em{font-style:normal;color:var(--rc);font-size:12px;text-transform:uppercase;letter-spacing:.08em}
.ms-wtab{display:flex;flex-direction:column;gap:7px}
.ms-wt{display:grid;grid-template-columns:38px 1fr auto;gap:2px 10px;align-items:center}
.ms-wt .ms-wbox{grid-row:1/3;width:38px;height:38px}
.ms-wt b{font-size:14px;line-height:1.1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.ms-wt b i{font-style:normal;color:#9ac7ff;font-size:12px;margin-left:4px}
.ms-wt em{font-style:normal;font-weight:900;font-size:14px;font-variant-numeric:tabular-nums;color:#ffd86b;text-align:right}
.ms-wt .ms-wbar{grid-column:2/4;height:8px;border-radius:4px;background:#0b0d11;overflow:hidden}
.ms-wt .ms-wbar b{display:block;height:100%;background:linear-gradient(90deg,#ff8a4c,#ffd34d);border-radius:4px}
.ms-rbtns{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-top:4px}
.ms-rbtns .ms-btn{min-height:64px;font-size:21px}
/* v2: hero levels */
.ms-lv{display:inline-flex;align-items:center;gap:2px;font-style:normal;font-weight:900;font-size:11px;letter-spacing:.04em;line-height:1;color:#fff;background:#141821;border:2px solid var(--rc,#9aa7c0);
  border-radius:8px;padding:2px 5px 2px;font-variant-numeric:tabular-nums;text-shadow:0 1px 0 #000;white-space:nowrap}
.ms-lv b{font-size:1.25em;line-height:.9}
.ms-tface .ms-lv{position:absolute;left:3px;bottom:3px;z-index:2;font-size:9px;padding:1px 4px 2px;border-width:1.5px;border-radius:7px;background:#141821d0;border-color:#ffffff30;color:#cfd6ee}
.ms-tface .ms-lv b{font-size:12px}
.ms-tface .ms-lv.hi{background:var(--rc);color:#1a1206;border-color:#000a;text-shadow:none;font-size:10px}
.ms-tface .ms-lv.hi b{font-size:14px}
.ms-twpn{position:absolute;right:-5px;bottom:-6px;z-index:3;width:30px;height:30px;border-radius:50%;display:grid;place-items:center;
  background:radial-gradient(circle at 40% 35%,#fff3,#0000 60%),var(--wc);border:2.5px solid #16181d;box-shadow:0 2px 0 #0009}
.ms-twpn svg{width:22px;height:22px;display:block}
.ms-wpnbox{border-color:color-mix(in srgb,var(--wc) 55%,#2d3440)}
.ms-wpnbox h4{display:flex;align-items:center;gap:6px}.ms-wpnbox h4 small{margin-left:auto;color:#cfd6ee;letter-spacing:.06em}
.ms-evorow{display:flex;align-items:center;gap:10px;margin-top:10px;padding-top:10px;border-top:1px dashed #ffffff22;font-size:13.5px;color:#cfd6ee;line-height:1.3}
.ms-evorow b{color:#ffcf5a}.ms-evorow small{display:block;color:#9aa3b8;font-size:12px}
.ms-wbox.sm{width:40px;height:40px;flex:none}
.ms-tup{position:absolute;left:-6px;top:-7px;z-index:3;width:26px;height:26px;filter:drop-shadow(0 2px 0 #0009)}
.ms-tup .ms-ico{width:100%;height:100%}
.ms-tsh{position:absolute;left:5px;right:5px;bottom:-1px;height:5px;border-radius:3px;background:#0009;overflow:hidden;z-index:2}
.ms-tsh b{display:block;height:100%;background:linear-gradient(90deg,#b366ff,#e2c4ff)}
.ms-tile.canlv .ms-tface{box-shadow:0 0 0 3px #46c35a99,0 4px 0 #0009}
.ms-tile.sel.canlv .ms-tface{box-shadow:0 0 0 3px #46c35a,0 4px 0 #0009}
/* v2: home nameplate */
.ms-nprow{display:flex;align-items:center;justify-content:center;gap:6px;flex-wrap:nowrap;max-width:100%;min-height:44px;border:0;background:none;padding:0 2px;font:inherit;color:inherit;cursor:pointer}
.ms-nprow:active{transform:scale(.96)}
.ms-nameplate .ms-lvtag b{font-size:15px;text-shadow:none;line-height:1}
.ms-lvtag.up{background:linear-gradient(#7ff08c,#2fae46);color:#fff;text-shadow:0 1px 0 #0006;border-color:#0b2a10;align-items:center;padding-left:3px}
.ms-lvtag.up .ms-ico{width:18px;height:18px}
.ms-lvtag{flex:none;display:inline-flex;align-items:baseline;gap:3px;font-weight:900;font-size:12px;letter-spacing:.06em;text-transform:uppercase;border-radius:9px;padding:3px 8px;
  background:var(--rc);color:#1a1206;border:2px solid #0006;line-height:1.1}
.ms-lvtag b{font-size:15px}
.ms-superchip{min-width:0;display:inline-flex;align-items:center;gap:5px;background:#000b;border:2px solid var(--sc,#ffb347);border-radius:12px;padding:2px 9px 2px 3px;font-weight:900;font-size:clamp(11.5px,3.4vw,13px);
  line-height:1.1;color:#fff;box-shadow:0 0 12px -2px var(--sc,#ffb347)}
.ms-superchip svg{width:24px!important;height:24px!important;flex:none}
.ms-superchip span{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ms-superchip em{font-style:normal;font-size:10px;letter-spacing:.12em;color:var(--sc,#ffb347);margin-right:1px}
/* v2: missions */
.ms-mis{padding:10px 12px 12px}
.ms-mis .ms-h{font-size:16px}
.ms-mis .ms-h .ms-ico{width:24px;height:24px}
.ms-mready{margin-left:6px;background:#ff3b3b;color:#fff;font-size:11px;letter-spacing:.06em;border-radius:9px;padding:2px 7px;border:2px solid #14171c;text-shadow:none}
.ms-mrow{display:grid;grid-template-columns:34px 1fr auto;align-items:center;gap:4px 10px;padding:8px 0;border-top:2px solid #ffffff0d}
.ms-mrow:first-of-type{border-top:0}
.ms-mrow .ms-mic{width:34px;height:34px;border-radius:11px;background:#0b0d11;border:2px solid #000;display:flex;align-items:center;justify-content:center;color:#ffd34d}
.ms-mrow .ms-mic .ms-ico{width:23px;height:23px}
.ms-mrow .ms-mt{min-width:0}
.ms-mrow .ms-mt b{display:block;font-size:14px;line-height:1.2;font-weight:800}
.ms-mbar{position:relative;height:14px;margin-top:4px;border-radius:7px;background:#0b0d11;border:2px solid #000;overflow:hidden}
.ms-mbar>i{position:absolute;left:0;top:0;bottom:0;border-radius:5px;background:linear-gradient(#7fb8ff,#2f6fd8);transition:width .7s cubic-bezier(.2,1,.4,1)}
.ms-mbar>i.old{background:#2f6fd8aa}
.ms-mbar>span{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;font-size:10.5px;font-weight:900;font-variant-numeric:tabular-nums;text-shadow:0 1px 0 #000,0 0 3px #000;color:#fff}
.ms-mrow.done .ms-mbar>i{background:linear-gradient(#7ff08c,#2fae46)}
.ms-mrow.claimed{opacity:.55}
.ms-mrow.claimed .ms-mt b{text-decoration:line-through;text-decoration-thickness:2px;text-decoration-color:#ffffff60}
.ms-rew{display:inline-flex;align-items:center;gap:3px;font-weight:900;font-size:14px;color:#ffd86b;font-variant-numeric:tabular-nums;background:#0b0d11;border-radius:10px;padding:5px 8px;border:2px solid #000;min-width:64px;justify-content:center}
.ms-rew .ms-ico{width:17px;height:17px}
.ms-rew.got{color:#7ff08c;border-color:#1b6e2a}
.ms-rew.got .ms-ico{width:15px;height:15px}
.ms-claim{min-height:44px!important;min-width:76px;padding:4px 10px!important;font-size:14px!important;flex-direction:column;gap:0!important;line-height:1.05;border-radius:13px!important}
.ms-claim small{display:inline-flex;align-items:center;gap:2px;font-size:12px;color:#fffbe0;letter-spacing:0}
.ms-claim small .ms-ico{width:13px;height:13px}
.ms-mbonus{display:flex;align-items:center;gap:10px;margin-top:6px;padding:8px 10px;border-radius:14px;background:linear-gradient(90deg,#ffd34d22,#0000 80%);border:2px dashed #ffd34d66}
.ms-mbonus>.ms-ico{width:32px;height:32px;flex:none}
.ms-mbonus div{flex:1;min-width:0;font-size:13px;font-weight:800;line-height:1.25;color:#e8e2d0}
.ms-mbonus div b{display:block;font-size:14px;color:#ffd86b}
.ms-mbonus .ms-dots{display:flex;gap:4px;margin-top:3px}
.ms-mbonus .ms-dots i{width:16px;height:7px;border-radius:4px;background:#0b0d11;border:1.5px solid #000}
.ms-mbonus .ms-dots i.on{background:linear-gradient(#ffe36b,#ffa21e)}
.ms-mbonus.ready{border-style:solid;border-color:#ffd34d;background:linear-gradient(90deg,#ffd34d40,#ffd34d10)}
.ms-mbonus.got{border-style:solid;border-color:#46c35a88;background:linear-gradient(90deg,#46c35a26,#0000)}
.ms-mall{display:flex;align-items:center;gap:10px;margin-top:8px;font-size:13px;font-weight:800;color:#aeb4c6;line-height:1.3}
.ms-mall>.ms-ico{width:34px;height:34px;flex:none;padding:6px;border-radius:50%;background:#46c35a;color:#fff;border:2px solid #0b2a10}
.ms-mall b{display:block;color:#fff;font-size:15px}
.ms-mfoot{font-size:12px;color:#8b90a0;font-weight:700;margin-top:6px;text-align:right}
.ms-flyc{position:fixed;z-index:90;left:0;top:0;width:26px;height:26px;margin:-13px 0 0 -13px;pointer-events:none;transition:transform .75s cubic-bezier(.5,-0.35,.7,.6),opacity .25s .6s}
.ms-flyc .ms-ico{width:100%;height:100%;filter:drop-shadow(0 2px 0 #0008)}
.ms-flyc.tk{width:40px;height:40px;margin:-20px 0 0 -20px;transition:transform .9s cubic-bezier(.4,-0.3,.6,1),opacity .3s .8s}
.ms-flyt{position:fixed;z-index:91;pointer-events:none;white-space:nowrap;font-weight:900;font-size:22px;color:#ffd86b;-webkit-text-stroke:1px #3a1c00;text-shadow:0 2px 0 #000;transform:translate(-50%,-50%);animation:ms-rise 1s ease-out both}
.ms-pill.gain{box-shadow:inset 0 -3px 0 #0007,0 0 0 3px #ffd34d88}
/* v2: hero sheet */
.ms-dpic .ms-lv{position:absolute;left:6px;top:6px;z-index:3;font-size:13px;padding:3px 7px;border-radius:10px}
.ms-lvbox{position:relative;overflow:hidden}
.ms-lvhead{display:flex;align-items:center;gap:10px}
.ms-lvn{flex:none;width:54px;height:54px;border-radius:16px;background:radial-gradient(circle at 50% 35%,#ffffff30,#0000 60%),linear-gradient(var(--rc),#000a 160%);border:3px solid #000;
  display:flex;flex-direction:column;align-items:center;justify-content:center;font-weight:900;line-height:1;text-shadow:0 2px 0 #000a;box-shadow:0 3px 0 #0008}
.ms-lvn small{font-size:10px;letter-spacing:.1em;opacity:.9}
.ms-lvn b{font-size:24px;font-variant-numeric:tabular-nums}
.ms-lvmid{flex:1;min-width:0}
.ms-lvmid .ms-shrow{display:flex;align-items:center;justify-content:space-between;font-size:12px;font-weight:900;color:#d9c4ff;letter-spacing:.04em;text-transform:uppercase}
.ms-lvmid .ms-shrow span{display:inline-flex;align-items:center;gap:3px}
.ms-lvmid .ms-shrow .ms-ico{width:16px;height:16px}
.ms-lvmid .ms-shrow em{font-style:normal;font-variant-numeric:tabular-nums;color:#fff;text-transform:none;font-size:13px}
.ms-shbar{position:relative;height:14px;margin-top:4px;border-radius:7px;background:#0b0d11;border:2px solid #000;overflow:hidden}
.ms-shbar b{position:absolute;left:0;top:0;bottom:0;border-radius:5px;background:linear-gradient(#e2c4ff,#9a4ff0);transition:width .6s cubic-bezier(.2,1,.4,1)}
.ms-shbar.full b{background:linear-gradient(#7ff08c,#2fae46)}
.ms-lvnext{margin-top:5px;font-size:13px;font-weight:800;color:#aeb4c6;line-height:1.25}
.ms-lvnext b{color:#9ff0a8}
.ms-lvnext i{font-style:normal;color:#6b7180}
.ms-lvbtn{width:100%;margin-top:10px;min-height:52px;font-size:17px}
.ms-lvbtn .ms-cost{margin-left:2px}
.ms-lvwhy{text-align:center;font-size:12.5px;font-weight:800;color:#9aa0b8;margin-top:7px;line-height:1.25}
.ms-lvmax{margin-top:8px;text-align:center;font-weight:900;color:#ffd34d;letter-spacing:.1em;text-transform:uppercase;font-size:14px}
.ms-lvrib{position:absolute;left:50%;top:50%;z-index:4;transform:translate(-50%,-50%);font-weight:900;font-size:30px;color:#ffd34d;-webkit-text-stroke:1.5px #3a1c00;text-shadow:0 3px 0 #000;
  white-space:nowrap;pointer-events:none;animation:ms-rib 1.3s cubic-bezier(.2,1.3,.4,1) both}
.ms-lvbox.pop .ms-lvn{animation:ms-pop .55s cubic-bezier(.2,1.4,.4,1)}
.ms-superbox{border-color:#000;background:radial-gradient(ellipse 80% 120% at 0% 0%,color-mix(in srgb,var(--sc) 30%,transparent),#0000 70%),#0b0d1199;box-shadow:inset 0 0 0 2px color-mix(in srgb,var(--sc) 45%,transparent)}
.ms-superbox h4{display:flex;align-items:center;gap:6px;color:var(--sc)}
.ms-superbox h4 .ms-ico{width:15px;height:15px}
.ms-superbox h4 small{margin-left:auto;color:#9aa0b8;letter-spacing:.06em;font-size:11px}
.ms-suprow{display:flex;gap:12px;align-items:center}
.ms-suprow .ms-supic{width:58px;height:58px;flex:none;border-radius:50%;display:flex;align-items:center;justify-content:center;background:radial-gradient(circle,color-mix(in srgb,var(--sc) 55%,transparent),#0000 70%)}
.ms-suprow .ms-supic svg{width:52px!important;height:52px!important}
.ms-suprow b{display:block;font-size:18px;line-height:1.1;color:#fff;text-shadow:0 2px 0 #000}
.ms-suprow p{font-size:13.5px;line-height:1.3;color:#dfe3ee;margin-top:3px}
.ms-sheet .ms-dact{position:sticky;bottom:calc(-20px - env(safe-area-inset-bottom));z-index:4;margin:12px -16px calc(-20px - env(safe-area-inset-bottom));
  padding:12px 16px calc(14px + env(safe-area-inset-bottom));background:linear-gradient(#191d2500,#191d25f2 28%,#191d25)}
.ms-box2{display:grid;grid-template-columns:1fr;gap:10px}
.ms-sheet .ms-box{margin-top:10px}
.ms-wrow p{display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden}
/* v2: result additions */
.ms-statgrid.four{grid-template-columns:repeat(4,1fr);gap:6px}
.ms-statgrid.four .ms-st{padding:8px 3px;border-radius:14px}
.ms-statgrid.four .ms-st b{font-size:19px}
.ms-statgrid.four .ms-st span{font-size:clamp(9px,2.6vw,10.5px);letter-spacing:.03em;white-space:nowrap}
.ms-statgrid.four .ms-st .ms-ico{width:24px;height:24px}
.ms-xchips{display:flex;flex-wrap:wrap;justify-content:center;gap:6px;margin-top:-4px}
.ms-xchips.n4{display:grid;grid-template-columns:1fr 1fr}
.ms-xchips.n4 span{justify-content:center}
.ms-xchips span{display:inline-flex;align-items:center;gap:5px;background:#0b0d11aa;border:2px solid #000;border-radius:12px;padding:4px 10px 4px 6px;font-weight:900;font-size:13px;color:#dfe3ee}
.ms-xchips span .ms-ico{width:18px;height:18px}
.ms-xchips span b{color:#fff;font-variant-numeric:tabular-nums}
.ms-rmis .ms-mrow{grid-template-columns:34px 1fr auto}
.ms-rmis .ms-tick{font-weight:900;font-size:13px;color:#9ac7ff;font-variant-numeric:tabular-nums;white-space:nowrap}
.ms-rmis .ms-tick.ok{color:#7ff08c}
.ms-shnote{display:flex;align-items:center;gap:10px;border-radius:16px;padding:8px 12px;background:linear-gradient(90deg,#b366ff33,#0000);border:2px solid #b366ff;font-weight:800;font-size:14px;line-height:1.25;animation:ms-fly .45s both}
.ms-shnote>.ms-ico{width:30px;height:30px}
.ms-shnote div{flex:1;min-width:0}
.ms-shnote b{display:block;color:#e2c4ff;font-size:15px}
.ms-shnote .ms-btn{min-height:44px;font-size:14px;padding:6px 12px}
.ms-rbtns .ms-btn .ms-badge{top:-8px;right:-6px}
/* v2: summon additions */
.ms-tkpill{color:#ffd86b}
.ms-tkpill .ms-ico{width:24px;height:24px}
.ms-sumbtns .ms-btn.tk{background:linear-gradient(#ffe066,#ffb21e);color:#4a2a00;text-shadow:0 1px 0 #fff8;box-shadow:0 5px 0 #b86f00,0 7px 10px #0006}
.ms-sumbtns .ms-btn.tk .ms-cost{background:#fff6}
.ms-rnote.dup{flex-direction:column;gap:6px;padding:8px 14px 10px}
.ms-rnote .ms-rn1{display:flex;align-items:center;gap:8px;flex-wrap:wrap;justify-content:center}
.ms-rnote .ms-rn1 span{display:inline-flex;align-items:center;gap:3px}
.ms-rnote .ms-rn1 .sh{color:#e2c4ff}
.ms-rnote .ms-shbar{width:220px;margin-top:0;height:16px}
.ms-rnote .ms-shbar span{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;font-size:11px;color:#fff;text-shadow:0 1px 0 #000}
.ms-rnote .ms-rn2{font-size:14px;color:#7ff08c;display:flex;align-items:center;gap:5px}
.ms-rnote .ms-rn2 .ms-ico{width:18px;height:18px}
.ms-rnote .ms-rn1 .ms-ico{width:22px;height:22px}
.ms-sumgrid .ms-dupg.sh{color:#e2c4ff;border-color:#b366ff}
/* animations */
@keyframes ms-glowg{50%{box-shadow:0 0 0 4px #46c35a55,0 0 14px #46c35a}}
@keyframes ms-rise{0%{transform:translate(-50%,-20%) scale(.6);opacity:0}20%{transform:translate(-50%,-60%) scale(1.1);opacity:1}100%{transform:translate(-50%,-170%) scale(1);opacity:0}}
@keyframes ms-rib{0%{transform:translate(-50%,-50%) scale(.3) rotate(-8deg);opacity:0}25%{transform:translate(-50%,-50%) scale(1.1) rotate(-4deg);opacity:1}75%{opacity:1}100%{transform:translate(-50%,-110%) scale(1) rotate(-4deg);opacity:0}}
@keyframes ms-fade{from{opacity:0}}
@keyframes ms-up{from{transform:translateY(40px);opacity:0}}
@keyframes ms-bump{30%{transform:scale(1.25)}}
@keyframes ms-pop{0%{transform:scale(.4);opacity:0}60%{transform:scale(1.25)}100%{transform:scale(1);opacity:1}}
@keyframes ms-spin{to{transform:rotate(360deg)}}
@keyframes ms-bob{50%{transform:translateY(-8px)}}
@keyframes ms-breathe{0%,100%{transform:scale(1,1)}50%{transform:scale(1.03,.97)}}
@keyframes ms-fly{0%{transform:translateY(120px) scale(.3) rotate(-14deg);opacity:0}100%{transform:none;opacity:1}}
@keyframes ms-stamp{0%{transform:scale(3) rotate(-12deg);opacity:0}100%{transform:scale(1) rotate(-12deg);opacity:1}}
@keyframes ms-slam{0%{transform:scale(2.6);opacity:0}100%{transform:scale(1);opacity:1}}
@keyframes ms-pulse{50%{transform:scale(1.03)}}
@keyframes ms-wob{0%,100%{transform:rotate(0)}25%{transform:rotate(-4deg) scale(1.04)}75%{transform:rotate(4deg) scale(1.04)}}
@keyframes ms-glowp{50%{opacity:.75;transform:scale(1.08)}}
@media (prefers-reduced-motion:no-preference){
  .ms-play{animation:ms-pulse 1.6s ease-in-out infinite}
  .ms-heroimg svg{animation:ms-bob 1.8s ease-in-out infinite;transform-origin:50% 100%}
  .ms-glow{animation:ms-glowp 2.6s ease-in-out infinite}
  .ms-portal .ms-swirl{animation:ms-spin 6s linear infinite}
  .ms-sumscr.charge .ms-portal .ms-swirl{animation-duration:.7s}
  .ms-sumscr.charge .ms-portal{animation:ms-wob .35s ease-in-out infinite}
  .ms-portal .ms-peek{animation:ms-bob 2.2s ease-in-out infinite}
  .ms-sumscr.reveal .ms-rays{animation:ms-spin 16s linear infinite}
  .ms-tab.badge-pulse .ms-badge{animation:ms-pulse 1.2s ease-in-out infinite}
  .ms-lvtag.up{animation:ms-glowg 1.8s ease-in-out infinite}
}
@media (prefers-reduced-motion:reduce){
  .ms *,.ms *::before,.ms *::after,.ms-sumscr,.ms-sumscr *,.ms-sheetwrap,.ms-sheetwrap *{animation:none!important;transition:none!important}
  .ms-sumscr .ms-rrar,.ms-sumscr .ms-rname,.ms-sumscr .ms-rfr,.ms-sumscr .ms-rnote{opacity:1}
}
`;
  function injectCSS() {
    if (typeof document === 'undefined' || document.getElementById('screens-css')) return;
    const st = document.createElement('style'); st.id = 'screens-css'; st.textContent = CSS; document.head.appendChild(st);
  }

  // ---------------------------------------------------------------- shared chrome
  function topBar(mid, gear) {
    const s = S(), tot = heroes().length;
    return `<div class="ms-top">
      <div class="ms-pill small" title="Heroes unlocked">${ICON.heroes}<span>${s.unlocked.length}/${tot}</span></div>
      <div class="ms-sp">${mid || ''}</div>
      <div class="ms-pill gold" data-k="gold">${ICON.coin}<span>${fmt(s.gold)}</span></div>${gear ? `<button class="ms-gear" data-settings aria-label="Settings">${ICON.gear}</button>` : ''}</div>`;
  }
  function refreshGold(el) {
    const g = el.querySelector('[data-k=gold] span'), v = fmt(S().gold);
    if (g && g.textContent !== v) { g.textContent = v; bump(g.parentNode); }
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
    const pill = el && el.querySelector('[data-k=gold]'), sp = pill && pill.querySelector('span');
    if (!sp) return;
    const to = S().gold;
    if (reduced()) { sp.textContent = fmt(to); return; }
    later(() => { pill.classList.add('gain'); bump(pill); countUp(sp, from, to, 650); later(() => pill.classList.remove('gain'), 900); }, delay || 0);
  }
  // a little shower of coins from a button to the gold pill, plus a floating "+N"
  function coinBurst(fromEl, el, amount) {
    if (reduced() || !fromEl) return 0;
    const pill = el && el.querySelector('[data-k=gold]');
    const a = fromEl.getBoundingClientRect(), b = pill ? pill.getBoundingClientRect() : { left: a.left, top: 0, width: 0, height: 0 };
    const x0 = a.left + a.width / 2, y0 = a.top + a.height / 2, x1 = b.left + 20, y1 = b.top + b.height / 2;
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
  function badges() {
    const s = S(), b = {};
    const unseen = s.unlocked.filter(id => !(s.seen && s.seen[id]) && !M().starters().includes(id)).length;
    if (unseen) b.heroes = unseen;
    else if (M().anyCanLevel && M().anyCanLevel()) b.heroes = 'up';
    if (s.gold >= M().SUMMON_COST || s.tickets > 0) b.summon = '!';
    const mc = M().missionsClaimable ? M().missionsClaimable() : 0;
    if (mc) b.home = mc;
    const canBuy = M().UPGRADES.some(u => { const c = M().upgradeCost(u.id); return c != null && c <= s.gold; });
    if (canBuy) b.upgrades = '!';
    try { if (M().freeSpinReady && M().freeSpinReady()) b.arcade = '!'; } catch (e) { /* older meta */ }
    return b;
  }
  function tabBar(active) {
    const tabs = [['home', 'Play', ICON.play], ['heroes', 'Heroes', ICON.heroes], ['summon', 'Summon', ICON.summon], ['arcade', 'Arcade', ICON.slots], ['upgrades', 'Upgrades', ICON.upgrades]];
    const b = badges();
    return `<nav class="ms-tabs" aria-label="Main">${tabs.map(([k, l, ic]) => `<button class="ms-tab${k === active ? ' on' : ''}${b[k] ? ' badge-pulse' : ''}" data-tab="${k}"${k === active ? ' aria-current="page"' : ''}>${ic}<span>${l}</span>${b[k] && k !== active ? (b[k] === 'up' ? `<i class="ms-badge up" aria-label="A hero can level up">${ICON.up}</i>` : `<i class="ms-badge">${b[k]}</i>`) : ''}</button>`).join('')}</nav>`;
  }
  function wireTabs(el, nav, active) {
    el.querySelectorAll('[data-tab]').forEach(b => b.addEventListener('click', () => { if (b.dataset.tab !== active) nav.go(b.dataset.tab); }));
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
  function sheet(html, rar, onClose) {
    const wrap = document.createElement('div');
    wrap.className = 'ms-sheetwrap';
    wrap.innerHTML = `<div class="ms-sheet r-${rar || 'common'}" role="dialog" aria-modal="true"><button class="ms-close" aria-label="Close">&times;</button>${html}</div>`;
    let gone = false;
    const close = (silent) => { if (gone) return; gone = true; wrap.remove(); if (onClose && silent !== true) onClose(); };
    wrap.addEventListener('click', e => { if (e.target === wrap) close(); });
    wrap.querySelector('.ms-close').addEventListener('click', () => close());
    const onKey = e => { if (e.key === 'Escape') { document.removeEventListener('keydown', onKey); close(); } };
    document.addEventListener('keydown', onKey);
    document.body.appendChild(wrap);
    return { el: wrap.firstChild, close };
  }
  function markSeen(id) { const s = S(); s.seen = s.seen || {}; if (!s.seen[id]) { s.seen[id] = 1; M().save(); } }
  const stars = (n, max, ic) => { let h = ''; for (let i = 0; i < max; i++) h += `<span class="${i < n ? '' : 'off'}">${ic || ICON.skull}</span>`; return h; };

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
        <div class="ms-mt"><b>${esc(m.text)}</b><div class="ms-mbar"><i style="width:${(m.frac * 100).toFixed(1)}%"></i><span>${fmt(m.prog)} / ${fmt(m.target)}</span></div></div>
        ${m.claimed ? `<span class="ms-rew got">${ICON.check}Done</span>`
          : m.done ? `<button class="ms-btn green ms-claim" data-claim="${m.i}">Claim<small>${ICON.coin}${m.reward}</small></button>`
          : `<span class="ms-rew">${ICON.coin}${m.reward}</span>`}</div>`).join('');
    const head = `<div class="ms-h">${ICON.star.replace('class="ms-ico"', 'class="ms-ico" style="color:#ffd34d"')}<span style="white-space:nowrap">Daily missions</span>${ready ? `<span class="ms-mready">${ready} ready</span>` : ''}</div>`;
    if (ms.bonus) {
      return `${head}<div class="ms-mall">${ICON.check}<div><b>All done for today!</b>New missions in ${untilMidnight()}.</div></div>
        ${S().tickets > 0 ? `<div class="ms-mbonus got">${ICON.ticket}<div><b>${S().tickets} summon ticket${S().tickets === 1 ? '' : 's'}</b>A free Summon x1 is waiting.</div><button class="ms-btn purple ms-claim" data-go="summon">Summon</button></div>` : ''}`;
    }
    const bonus = `<div class="ms-mbonus${bonusReady ? ' ready' : ''}">${ICON.ticket}<div><b>All 3 done: free summon ticket</b><span class="ms-dots">${[0, 1, 2].map(k => `<i class="${k < claimedN ? 'on' : ''}"></i>`).join('')}</span></div>
          ${bonusReady ? '<button class="ms-btn yellow ms-claim" data-bonus>Claim<small>+1 ticket</small></button>' : ''}</div>`;
    return `${head}<div style="margin-top:4px">${rows}</div>${bonus}<div class="ms-mfoot">New missions in ${untilMidnight()}</div>`;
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
  function refreshTabBadges(el) {
    const old = el.querySelector('.ms-tabs'); if (!old) return;
    const active = (old.querySelector('.ms-tab.on') || {}).dataset;
    const tmp = document.createElement('div'); tmp.innerHTML = tabBar(active ? active.tab : 'home');
    old.querySelectorAll('[data-tab]').forEach(b => {
      const nb = tmp.querySelector(`[data-tab="${b.dataset.tab}"]`); if (!nb) return;
      const o = b.querySelector('.ms-badge'), n = nb.querySelector('.ms-badge');
      if (o) o.remove(); if (n) b.appendChild(n);
      b.classList.toggle('badge-pulse', nb.classList.contains('badge-pulse'));
    });
  }

  // ---------------------------------------------------------------- HOME
  function nextGoal() {
    const s = S();
    const m = M().MILESTONES.find(x => !s.milestones[x.id]);
    return m || null;
  }
  function showHome(mainEl, nav) {
    const s = S(), c = M().hero(), sg = M().stage(), best = M().bestTime(sg.index);
    const k = kit(c.id), w = k && weaponById(k.startWeapon);
    const goal = nextGoal(), sp = heroSuper(c.id), lv = hLevel(c.id), up = canLevel(c.id);
    const el = mount(mainEl, 'ms-home', `${topBar('<div class="ms-logo">Mashup Mayhem<small>Survivors</small></div>', true)}
      <section class="ms-scene r-${c.rarity}">
        <canvas aria-hidden="true"></canvas>
        <div class="ms-stagechip"><span>Stage ${sg.index + 1}${M().isCleared(sg.index) ? ' &middot; cleared' : ''}</span><b>${esc(sg.name)}</b></div>
        <div class="ms-bestchip">${ICON.clock}<div><small>BEST</small>${best ? fmtT(best) : '--:--'}</div></div>
        <div class="ms-scenebtns">
          <button class="ms-btn dark" data-go="heroes" aria-label="Change hero">${ICON.heroes}Hero</button>
          <button class="ms-btn dark" data-go="stages" aria-label="Change stage">${ICON.map}Stage</button>
        </div>
        <div class="ms-stand"><div class="ms-glow"></div><div class="ms-heroimg">${portrait(c.id, 200)}</div><div class="ms-ped"><i></i></div></div>
        <div class="ms-nameplate"><b class="ms-t">${esc(c.name)}</b>
          <button class="ms-nprow" data-sheet="${c.id}" aria-label="Hero details: level ${lv}${up ? ', can level up' : ''}, super ${esc(sp.name)}"><span class="ms-lvtag${up ? ' up' : ''}">${up ? ICON.up : ''}Lv<b>${lv}</b></span>
            <span class="ms-superchip" style="--sc:${esc(sp.color)}">${superIcon(sp, 24)}<span><em>SUPER</em> ${esc(sp.name)}</span></span></button></div>
      </section>
      <button class="ms-btn yellow ms-play" data-play>PLAY<small>Survive 10:00 in ${esc(sg.short)}</small></button>
      ${M().missionList ? `<section class="ms-panel ms-mis" data-missions>${missionsHTML()}</section>` : ''}
      ${w ? `<section class="ms-panel ms-kit" data-sheet="${c.id}" style="cursor:pointer"><span class="ms-wbox">${weaponIcon(w.id, 48)}</span><div><span>STARTING WEAPON</span><b>${esc(w.name)}</b><p>${esc(w.desc || '')}</p></div></section>` : ''}
      ${goal ? `<section class="ms-panel ms-goal r-${goal.reward}">${ICON.gift}<div>Free <em style="color:var(--rc)">${RNAME[goal.reward]}</em> hero: ${esc(goal.text)}</div></section>` : ''}
      ${tabBar('home')}`);
    wireTabs(el, nav, 'home');
    el.querySelector('[data-play]').addEventListener('click', () => nav.play());
    el.querySelectorAll('.ms-scenebtns [data-go]').forEach(b => b.addEventListener('click', () => nav.go(b.dataset.go)));
    el.querySelectorAll('[data-sheet]').forEach(b => b.addEventListener('click', () => heroSheet(b.dataset.sheet, nav, () => nav.go('home'))));
    wireMissions(el, nav);
    el.querySelector('[data-settings]').addEventListener('click', () => settingsSheet(nav));
    const cv = el.querySelector('.ms-scene canvas');
    const paint = () => paintStage(cv, sg.id, 0.84, 1.2);
    paint();
    root.addEventListener('resize', paint);
    return () => root.removeEventListener('resize', paint);
  }

  // ---------------------------------------------------------------- SETTINGS
  function settingsSheet(nav) {
    const s = S(), st = s.stats || {};
    const mins = Math.floor((st.timePlayed || 0) / 60);
    const row = (k, v) => `<div class="ms-setrow"><span>${k}</span><b>${v}</b></div>`;
    const sh = sheet(`<h2 class="ms-title">${ICON.gear}Settings</h2>
      <div class="ms-panel ms-setstats">
        ${row('Heroes unlocked', s.unlocked.length + ' / ' + heroes().length)}
        ${row('Runs played', fmt(st.runs || 0))}
        ${row('Baddies defeated', fmt(st.kills || 0))}
        ${row('Time played', mins >= 60 ? Math.floor(mins / 60) + 'h ' + (mins % 60) + 'm' : mins + 'm')}
        ${row('Gold earned', fmt(st.goldEarned || 0))}
      </div>
      <div class="ms-panel ms-code">
        <b>${ICON.gift} Locker codes</b>
        <p>Got a code? Each one works once.</p>
        <form class="ms-coderow" data-codeform autocomplete="off">
          <input class="ms-codein" data-code type="text" inputmode="text" autocapitalize="characters" spellcheck="false" maxlength="24" placeholder="Enter code" aria-label="Locker code">
          <button class="ms-btn yellow" type="submit">Redeem</button>
        </form>
        <div class="ms-codemsg" data-codemsg aria-live="polite"></div>
      </div>
      <div class="ms-panel ms-danger">
        <b>Start over</b>
        <p>Wipes all heroes, gold, levels, upgrades, stages and missions on this device. You keep nothing. This can't be undone.</p>
        <button class="ms-btn red" data-reset>Reset account</button>
      </div>
      <p class="ms-setfoot">Mashup Mayhem: Survivors &middot; progress is saved on this device only</p>`, 'common');
    const form = sh.el.querySelector('[data-codeform]'), cin = sh.el.querySelector('[data-code]'), cmsg = sh.el.querySelector('[data-codemsg]');
    form.addEventListener('submit', e => {
      e.preventDefault();
      const r = M().redeemCode ? M().redeemCode(cin.value) : { ok: false, reason: 'invalid' };
      cmsg.className = 'ms-codemsg ' + (r.ok ? 'good' : 'bad');
      cmsg.textContent = r.ok ? `Code accepted! +${fmt(r.gold)} gold` : r.reason === 'used' ? 'That code has already been used.' : r.reason === 'empty' ? 'Type a code first.' : r.reason === 'storage' ? 'Could not save on this device. Try again.' : "That code doesn't exist.";
      if (r.ok) { cin.value = ''; cin.blur(); refreshGold(document); }
    });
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
  const FILTERS = [['all', 'All'], ['owned', 'Unlocked'], ['tank', 'Tank'], ['melee', 'Brawler'], ['ranged', 'Shooter'], ['support', 'Support'], ['siege', 'Bomber'], ['assassin', 'Speedster'], ['swarm', 'Crowd']];
  // the hero's starting weapon as a small badge on their tile
  function tileWeapon(id) {
    const k = kit(id), w = k && weaponById(k.startWeapon);
    if (!w) return '';
    let art = '';
    try { if (w.glyph && HK.worldart && HK.worldart.glyphSVG) art = HK.worldart.glyphSVG(w.glyph, 22); } catch (e) { art = ''; }
    if (!art) art = weaponIcon(w.id, 22);
    return `<i class="ms-twpn" style="--wc:${esc(w.color || '#3a4250')}" title="${esc(w.name)}">${art}</i>`;
  }
  function tileHTML(c) {
    const s = S(), own = s.unlocked.includes(c.id), sel = s.hero === c.id;
    const isNew = own && !(s.seen && s.seen[c.id]) && !M().starters().includes(c.id);
    const lv = own ? hLevel(c.id) : 0, up = own && canLevel(c.id);
    const shN = own && M().heroShards ? M().heroShards(c.id) : 0, shT = own && M().levelShards ? M().levelShards(lv) : 0;
    return `<button class="ms-tile r-${c.rarity}${own ? '' : ' locked'}${sel ? ' sel' : ''}${up ? ' canlv' : ''}" data-id="${c.id}" aria-label="${esc(own ? c.name + ', level ' + lv + (up ? ', can level up' : '') : 'Locked ' + RNAME[c.rarity] + ' hero')}">
      ${sel ? '<i class="ms-inuse">IN USE</i>' : ''}${isNew ? '<i class="ms-new">NEW</i>' : ''}${up ? `<i class="ms-tup" aria-hidden="true">${ICON.up}</i>` : ''}
      <div class="ms-tface">${framed(c.id, 80)}${own ? `<i class="ms-lv${lv > 1 ? ' hi' : ''}">Lv<b>${lv}</b></i>${tileWeapon(c.id)}${shN && shT ? `<i class="ms-tsh"><b style="width:${Math.min(100, shN / shT * 100).toFixed(0)}%"></b></i>` : ''}` : '<div class="ms-q">?</div>'}</div>
      <div class="ms-tname">${own ? esc(c.name) : '???'}</div></button>`;
  }
  function showHeroes(mainEl, nav) {
    const s = S(), all = heroes(), own = s.unlocked.length;
    const list = all.filter(c => view.filter === 'all' || (view.filter === 'owned' ? s.unlocked.includes(c.id) : c.role === view.filter));
    let grid = '';
    ['common', 'rare', 'epic', 'legendary', 'mythic'].forEach(r => {
      const cs = list.filter(c => c.rarity === r).sort((a, b) => (s.unlocked.includes(b.id) - s.unlocked.includes(a.id)) || a.name.localeCompare(b.name));
      if (!cs.length) return;
      const have = cs.filter(c => s.unlocked.includes(c.id)).length;
      grid += `<div class="ms-sec r-${r}">${RNAME[r]} <small>${have}/${cs.length}</small></div>` + cs.map(tileHTML).join('');
    });
    const el = mount(mainEl, 'ms-heroes', `${topBar()}
      <h1 class="ms-title">${ICON.heroes}Heroes</h1>
      <div class="ms-prog"><b style="width:${(own / Math.max(1, all.length) * 100).toFixed(1)}%"></b><span>${own} / ${all.length} unlocked</span></div>
      <div class="ms-chips" role="toolbar">${FILTERS.map(([k, l]) => `<button class="ms-chip${view.filter === k ? ' on' : ''}" data-f="${k}">${l}</button>`).join('')}</div>
      <div class="ms-grid">${grid || '<div class="ms-hint" style="grid-column:1/-1">Nobody here yet.</div>'}</div>
      ${tabBar('heroes')}`);
    wireTabs(el, nav, 'heroes');
    // NEW tags show for this visit; the tab badge clears once you've looked
    const sn = (s.seen = s.seen || {}); let ch = false;
    s.unlocked.forEach(id => { if (!sn[id]) { sn[id] = 1; ch = true; } });
    if (ch) { M().save(); const bd = el.querySelector('[data-tab=heroes] .ms-badge'); if (bd) bd.remove(); }
    el.querySelectorAll('[data-f]').forEach(b => b.addEventListener('click', () => {
      view.filter = b.dataset.f; const sc = el.scrollTop; nav.go('heroes');
      const ne = mainEl.firstChild; if (ne) ne.scrollTop = Math.min(sc, 120);
    }));
    el.querySelectorAll('.ms-tile[data-id]').forEach(b => b.addEventListener('click', () => heroSheet(b.dataset.id, nav, () => {
      const sc = el.scrollTop; nav.go('heroes'); if (mainEl.firstChild) mainEl.firstChild.scrollTop = sc;
    })));
  }
  function levelBoxHTML(id, c) {
    const M_ = M(); if (!M_.levelUpCost) return '';
    const lv = hLevel(id), cost = M_.levelUpCost(id), max = !cost;
    const sh = M_.heroShards(id), need = max ? 0 : cost.shards, f = max ? 1 : Math.min(1, sh / Math.max(1, need));
    const now = M_.levelBonus(lv), nxt = max ? now : M_.levelBonus(lv + 1);
    let btn = '', why = '';
    if (max) btn = `<div class="ms-lvmax">${ICON.star.replace('class="ms-ico"', 'class="ms-ico" style="color:#ffd34d"')} Max level reached</div>`;
    else {
      btn = `<button class="ms-btn ${cost.ok ? 'green' : 'grey'} ms-lvbtn" data-lvup ${cost.ok ? '' : 'disabled'}>${ICON.up} Level up<span class="ms-cost">${ICON.coin}${fmt(cost.gold)}</span></button>`;
      if (sh < need) why = `Need ${need - sh} more shard${need - sh === 1 ? '' : 's'}. Summon duplicates of this hero to get them.`;
      else if (S().gold < cost.gold) why = `Need ${fmt(cost.gold - S().gold)} more gold.`;
    }
    return `<div class="ms-box ms-lvbox" data-lvbox>
      <div class="ms-lvhead"><div class="ms-lvn"><small>LV</small><b>${lv}</b></div>
        <div class="ms-lvmid"><div class="ms-shrow"><span>${ICON.shard}Shards</span><em>${max ? 'MAX' : `${sh} / ${need}`}</em></div>
          <div class="ms-shbar${f >= 1 ? ' full' : ''}"><b style="width:${(f * 100).toFixed(1)}%"></b></div>
          <div class="ms-lvnext">${max ? `<b>${pct(now)}</b> damage &amp; HP` : `Next, Lv ${lv + 1}: <b>${pct(nxt)}</b> damage &amp; HP${lv > 1 ? ` <i>(now ${pct(now)})</i>` : ''}`}</div></div></div>
      ${btn}${why ? `<div class="ms-lvwhy">${why}</div>` : ''}</div>`;
  }
  function weaponBoxHTML(w) {
    const evo = w.evolution && weaponById(w.evolution), need = w.evolvesWith && weaponById(w.evolvesWith);
    return `<div class="ms-box ms-wpnbox" style="--wc:${esc(w.color || '#ffd34d')}"><h4>Starting attack<small>${esc(KIND_NAME[w.kind] || '')}</small></h4>
      <div class="ms-wrow"><span class="ms-wbox">${weaponIcon(w.id, 56)}</span><div><b>${esc(w.name)}</b><p>${esc(w.desc || '')}</p></div></div>
      ${evo ? `<div class="ms-evorow"><span class="ms-wbox sm">${weaponIcon(evo.id, 34)}</span><div>Evolves into <b>${esc(evo.name)}</b><small>Max level + ${esc(need ? need.name : 'its partner item')}, then open a chest</small></div></div>` : ''}</div>`;
  }
  const KIND_NAME = { projectile: 'Shooter', spread: 'Spread shot', orbit: 'Orbiter', aura: 'Aura', zone: 'Puddles', chain: 'Chain zap', boomerang: 'Boomerang',
    lob: 'Lobbed blast', beam: 'Beam', nova: 'Shockwave', summon: 'Helpers', whip: 'Melee swipe', rain: 'Sky drop', mine: 'Traps' };
  function superBoxHTML(id) {
    const sp = heroSuper(id);
    return `<div class="ms-box ms-superbox" style="--sc:${esc(sp.color)}"><h4>${ICON.bolt} Super move<small>${esc(sp.typeName || '')}</small></h4>
      <div class="ms-suprow"><span class="ms-supic">${superIcon(sp, 52)}</span><div><b>${esc(sp.name)}</b><p>${esc(sp.desc)}</p></div></div></div>`;
  }
  function heroSheet(id, nav, refresh) {
    const c = hero(id); if (!c) return;
    const s = S(), own = s.unlocked.includes(id);
    const k = kit(id), w = k && weaponById(k.startWeapon), r = kitRange();
    if (own) markSeen(id);
    const bon = k && k.bonus ? Object.keys(k.bonus).map(st => `<span>${esc(bonusText(st, k.bonus[st]))}</span>`).join('') : '';
    const spd = k && k.speed;
    let dirty = false;
    const body = () => {
      const sel = S().hero === id, lv = own ? hLevel(id) : 0;
      return `
      <div class="ms-dtop"><div class="ms-dpic${own ? '' : ' locked'}">${own ? `<i class="ms-lv">Lv<b>${lv}</b></i>` : ''}${framed(id, 150, 1.12)}</div>
        <div class="ms-dinfo"><h2 class="ms-dname ms-t">${own ? esc(c.name) : 'Mystery Hero'}</h2>
          <div class="ms-fr">${esc(c.franchise || '')}</div>
          <div class="ms-tags"><span class="ms-tag rar">${RNAME[c.rarity]}</span><span class="ms-tag">${esc(ROLE[c.role] || c.role || '')}</span></div></div></div>
      ${own && c.quip ? `<div class="ms-quip">&ldquo;${esc(c.quip)}&rdquo;</div>` : ''}
      ${own ? levelBoxHTML(id, c) : ''}
      ${w ? weaponBoxHTML(w) : ''}
      ${superBoxHTML(id)}
      ${(k && (k.hp || spd)) || bon ? `<div class="ms-box"><h4>Stats${own && lv > 1 ? ` <span style="color:#9ff0a8;letter-spacing:.02em;text-transform:none">(Lv ${lv}: ${pct(M().levelBonus(lv))} dmg and HP)</span>` : ''}</h4>
        ${k && (k.hp || spd) ? `<div class="ms-bars">
        ${k.hp ? `<span>HP</span><i><b style="width:${(frac(k.hp, r.hp) * 100).toFixed(0)}%"></b></i><em>${Math.round(k.hp * (1 + (own ? M().levelBonus(lv) : 0)))}</em>` : ''}
        ${spd ? `<span>Speed</span><i class="sp"><b style="width:${(frac(spd, r.sp) * 100).toFixed(0)}%"></b></i><em>${spd < 5 ? 'x' + (+spd).toFixed(2) : Math.round(spd)}</em>` : ''}</div>` : ''}
        ${bon ? `<div class="ms-bon" style="margin-top:${k && (k.hp || spd) ? 10 : 0}px">${bon}</div>` : ''}</div>` : ''}
      ${own ? '' : c.rarity === 'mythic' ? `<div class="ms-hint">Locked. Mythic is the rarest class there is: ${M().ODDS.mythic}% per summon, or a ${M().JACKPOT_ODDS.mythic}% share of Arcade jackpots. Stage rewards never give one.</div>` : `<div class="ms-hint">Locked. Summon heroes with gold (${RNAME[c.rarity]}: ${M().ODDS[c.rarity]}% per pull), or clear stages for a free Epic or Legendary.</div>`}
      <div class="ms-dact">${own
        ? (sel ? `<button class="ms-btn grey" disabled>${ICON.check} Selected</button><button class="ms-btn yellow" data-play>PLAY</button>`
               : `<button class="ms-btn green" data-sel>${ICON.check} Select hero</button>`)
        : `<button class="ms-btn purple" data-sum>${ICON.summon} Go to Summon</button>`}</div>`;
    };
    const sh = sheet(`<div data-body>${body()}</div>`, c.rarity, () => { if (dirty || own) { if (refresh) refresh(); } });
    const holder = sh.el.querySelector('[data-body]');
    function wire() {
      const b1 = holder.querySelector('[data-sel]');
      if (b1) b1.addEventListener('click', () => { M().selectHero(id); sh.close(); });
      const b2 = holder.querySelector('[data-sum]');
      if (b2) b2.addEventListener('click', () => { sh.close(true); nav.go('summon'); });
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
    const locked = heroes().filter(c => !s.unlocked.includes(c.id));
    const peek = locked.length ? locked[(s.stats.summons * 7 + 3) % locked.length].id : null;
    const miles = M_.MILESTONES.map(m => {
      const done = s.milestones[m.id];
      return `<div class="ms-mile r-${m.reward}${done ? ' done' : ''}"><span class="ms-mi">${done ? framed(done, 40) : ICON.gift}</span><span>${esc(m.text)}</span><em>${done ? 'Got it!' : RNAME[m.reward]}</em></div>`;
    }).join('');
    const tk = s.tickets || 0;
    const el = mount(mainEl, 'ms-summon', `${topBar(tk ? `<div class="ms-pill small ms-tkpill" style="width:max-content;margin:0 auto" title="Summon tickets">${ICON.ticket}<span>${tk}</span></div>` : '')}
      <h1 class="ms-title">${ICON.summon}Summon</h1>
      <section class="ms-portalbox">
        <div class="ms-h" style="justify-content:center">The Mayhem Portal</div>
        ${portalHTML(peek)}
        <div class="ms-hint" style="color:#e2d4ff;margin-top:4px">Who's in there? Only one way to find out.</div>
        <div class="ms-sumbtns">
          ${tk ? `<button class="ms-btn tk" data-n="1" data-ticket>Summon x1<span class="ms-cost">${ICON.ticket}FREE</span><small>${tk} ticket${tk === 1 ? '' : 's'}</small></button>`
            : `<button class="ms-btn green" data-n="1" ${s.gold < M_.SUMMON_COST ? 'disabled' : ''}>Summon x1<span class="ms-cost">${ICON.coin}${fmt(M_.SUMMON_COST)}</span><small>1 hero</small></button>`}
          <button class="ms-btn purple" data-n="10" ${s.gold < M_.SUMMON10_COST ? 'disabled' : ''}>Summon x10<span class="ms-cost">${ICON.coin}${fmt(M_.SUMMON10_COST)}</span><small>Epic+ guaranteed</small></button>
        </div>
        ${s.gold < M_.SUMMON_COST && !tk ? `<div class="ms-hint" style="color:#ffd86b">Need ${fmt(M_.SUMMON_COST - s.gold)} more gold. Go survive something!</div>` : ''}
      </section>
      <section class="ms-panel"><div class="ms-h">Odds <small>${M_.DUP_SHARDS ? 'Duplicates give hero shards' : 'Duplicates turn into gold'}</small></div>
        <div class="ms-odds" style="margin-top:8px">${M_.RARITIES.map(r => `<div class="ms-odd r-${r}"><b>${M_.ODDS[r]}%</b><span>${RNAME[r]}</span><small>${M_.DUP_SHARDS ? `${ICON.shard}+${M_.DUP_SHARDS[r]}` : `dup +${M_.DUP_GOLD[r]}`}</small></div>`).join('')}</div>
        ${M_.DUP_SHARDS ? `<div class="ms-hint" style="margin-top:8px;text-align:left;font-size:13px">${ICON.shard} Shards level a hero up: +6% damage and +6% HP per level, up to Lv ${M_.MAX_HERO_LEVEL}.</div>` : ''}</section>
      <section class="ms-panel"><div class="ms-h">${ICON.gift} Free heroes <small>Milestones</small></div><div style="margin-top:6px">${miles}</div></section>
      ${tabBar('summon')}`);
    wireTabs(el, nav, 'summon');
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
      scr.innerHTML = `<div class="ms-rays"></div>${list.length > 1 ? `<div class="ms-sumcount">${i + 1} / ${list.length}</div><button class="ms-btn grey ms-skip" data-skip>Skip all</button>` : ''}
        <div class="ms-reveal r-${x.rarity}">
          <div class="ms-rpic fly">${x.isNew ? '<i class="ms-newbig">NEW!</i>' : ''}${framed(x.id, 240, 1.08)}</div>
          <div class="ms-rrar">${RNAME[x.rarity]}</div>
          <h2 class="ms-rname ms-t">${esc(c.name)}</h2>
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
        <div class="ms-hint" style="color:#e2d4ff;margin:0">${news} new hero${news === 1 ? '' : 'es'}${res.shards ? `, +${fmt(res.shards)} shards` : ''}${res.goldBack ? `, +${fmt(res.goldBack)} gold` : ''}</div>
        <div class="ms-grid">${list.map((x, k) => `<div class="ms-tile r-${x.rarity}${x.canLevel ? ' canlv' : ''}" style="animation-delay:${k * 60}ms">${x.isNew ? '<i class="ms-new">NEW</i>' : x.shards ? `<i class="ms-dupg sh">+${x.shards}${ICON.shard}</i>` : `<i class="ms-dupg">+${x.gold}</i>`}${x.canLevel ? `<i class="ms-tup">${ICON.up}</i>` : ''}<div class="ms-tface">${framed(x.id, 64)}</div><div class="ms-tname">${esc(x.name)}</div></div>`).join('')}</div>
        ${list.some(x => x.canLevel) ? `<div class="ms-hint" style="color:#9ff0a8;margin:0">${ICON.up} Heroes with an arrow can level up in Heroes.</div>` : ''}
        <button class="ms-btn yellow wide" data-ok style="min-height:60px;font-size:20px">Nice!</button></div>`;
      scr.querySelector('[data-ok]').addEventListener('click', e => { e.stopPropagation(); finish(); });
    }
    scr.addEventListener('click', () => {
      if (phase === 'charge') return reveal();
      if (phase === 'reveal') { scr.classList.add('lit'); phase = 'lit'; return; }
      if (phase === 'lit') { i++; if (i < list.length) return reveal(); return list.length > 1 ? summary() : finish(); }
    });
    if (reduced()) reveal(); else charge();
  }

  // ---------------------------------------------------------------- UPGRADES
  function showUpgrades(mainEl, nav, arg) {
    const s = S(), M_ = M();
    const rows = M_.UPGRADES.map(u => {
      const l = s.upgrades[u.id] || 0, cost = M_.upgradeCost(u.id), max = cost == null;
      let pips = ''; for (let k = 0; k < u.max; k++) pips += `<i class="${k < l ? 'on' : ''}"></i>`;
      return `<div class="ms-urow${arg && arg.pop === u.id ? ' pop' : ''}" data-u="${u.id}"><span class="ms-uic">${UPG_ICON[u.id] || ICON.upgrades}</span>
        <div class="ms-ut"><b>${esc(u.name)}</b><p>${esc(u.desc)}</p>
          <span class="ms-uv">${esc(u.stat)} ${l ? M_.fmtUpgrade(u.id, l) : '+0'}${max ? '' : ` <i>&rarr;</i> ${M_.fmtUpgrade(u.id, l + 1)}`}</span>
          <div class="ms-pips">${pips}</div></div>
        ${max ? '<button class="ms-btn grey" disabled>MAX</button>'
              : `<button class="ms-btn ${s.gold >= cost ? 'green' : 'grey'}" data-buy="${u.id}" ${s.gold >= cost ? '' : 'disabled'}><small>Lv ${l + 1}</small><span class="ms-cost">${ICON.coin}${fmt(cost)}</span></button>`}</div>`;
    }).join('');
    const spent = M_.UPGRADES.some(u => s.upgrades[u.id] > 0);
    const el = mount(mainEl, 'ms-upgrades', `${topBar()}
      <h1 class="ms-title">${ICON.upgrades}Upgrades</h1>
      <div class="ms-hint" style="margin-top:-6px;text-align:left">Permanent boosts for every hero, every run.</div>
      <section class="ms-panel">${rows}</section>
      ${spent ? '<button class="ms-btn grey" data-refund style="align-self:center;font-size:14px;min-height:44px">Refund all upgrades</button>' : ''}
      ${tabBar('upgrades')}`);
    wireTabs(el, nav, 'upgrades');
    el.querySelectorAll('[data-buy]').forEach(b => b.addEventListener('click', () => {
      if (!M_.buyUpgrade(b.dataset.buy)) return;
      const sc = el.scrollTop; nav.go('upgrades', { pop: b.dataset.buy }); if (mainEl.firstChild) mainEl.firstChild.scrollTop = sc;
    }));
    const rf = el.querySelector('[data-refund]');
    if (rf) rf.addEventListener('click', () => {
      if (rf.dataset.sure) { M_.refundUpgrades(); nav.go('upgrades'); return; }
      rf.dataset.sure = 1; rf.textContent = 'Tap again to refund everything'; rf.classList.remove('grey'); rf.classList.add('yellow');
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
  function stageStrip(sg) {
    const bosses = stageBosses(sg.index), marks = stageMarks(sg), ch = chList(sg.index);
    const done = ch.filter(c => c.done).length, found = marks.filter(m => m.found).length;
    const bh = bosses.map((c, k) => `<span class="ms-sxb${k === bosses.length - 1 ? ' fin' : ''}">${framed(c.id, 34)}</span>`).join('');
    const lh = marks.map(m => `<span class="ms-sxl${m.found ? '' : ' lk'}">${m.found ? poiIcon(m.kind, 26) : '<b class="ms-sxq">?</b>'}</span>`).join('');
    const label = `${sg.short}: bosses, landmarks (${found} of ${marks.length} found) and challenges, ${done} of ${ch.length} done`;
    return `<button class="ms-scx" data-ch="${sg.index}" aria-label="${esc(label)}">${bh ? `<div class="ms-sxg"><em>Bosses</em><div>${bh}</div></div>` : ''}${lh ? `<div class="ms-sxg"><em>Landmarks ${found}/${marks.length}</em><div>${lh}</div></div>` : ''}
      ${ch.length ? `<div class="ms-sxc${done === ch.length ? ' all' : ''}">${ICON.trophy}<b>${done}/${ch.length}</b></div>` : ''}</button>`;
  }
  function challengeSheet(i) {
    const M_ = M(), sg = M_.STAGES[i], bosses = stageBosses(i), marks = stageMarks(sg), ch = chList(i);
    const bossRows = bosses.map((c, k) => `<div class="ms-chboss${k === 2 ? ' fin' : ''}"><span class="ms-sxb${k === 2 ? ' fin' : ''}">${framed(c.id, 44)}</span><div><em>${k === 2 ? 'Final boss &middot; 9:00' : 'Mini-boss &middot; ' + (k ? '6:00' : '3:00')}</em><b>${esc(c.name)}</b></div></div>`).join('');
    const dir = m => { const a = Math.atan2(m.y, m.x), k = Math.round(((a + Math.PI * 2) % (Math.PI * 2)) / (Math.PI / 4)) % 8; return ['east', 'south-east', 'south', 'south-west', 'west', 'north-west', 'north', 'north-east'][k]; };
    const lootRows = marks.map(m => `<div class="ms-chloot${m.found ? '' : ' lk'}"><span class="ms-sxl">${m.found ? poiIcon(m.kind, 34) : '<b class="ms-sxq">?</b>'}</span><div><b>${esc(m.found ? m.name : 'Undiscovered ' + ({ cache: 'cache', fountain: 'fountain', vault: 'vault', relic: 'relic' }[m.kind] || 'landmark'))}</b><p>${esc(m.desc)} &middot; ${Math.round(Math.hypot(m.x, m.y) / 10)}m ${dir(m)} of the start</p></div></div>`).join('');
    const chRows = ch.map(c => `<div class="ms-chrow${c.done ? ' done' : ''}"><span class="ms-chchk">${c.done ? ICON.check : ICON.trophy}</span><div><b>${esc(c.name)}</b><p>${esc(c.text)}</p>
      <span class="ms-chrw">${c.reward.tickets ? ICON.ticket : ICON.coin}${esc(c.rewardText)}${c.done ? ' &middot; claimed' : ''}</span></div></div>`).join('');
    const done = ch.filter(c => c.done).length;
    sheet(`<h2 class="ms-title">${ICON.map}${esc(sg.short)}</h2>
      ${bossRows ? `<h3 class="ms-chh">Bosses</h3><div class="ms-panel ms-chbosses">${bossRows}</div>` : ''}
      ${lootRows ? `<h3 class="ms-chh">Landmarks <small>${marks.filter(m => m.found).length}/${marks.length} found &middot; follow the arrows, stand in the ring to claim</small></h3><div class="ms-panel">${lootRows}</div>` : ''}
      ${chRows ? `<h3 class="ms-chh">Challenges <small>${done}/${ch.length} done &middot; checked when a run here ends</small></h3><div class="ms-chlist">${chRows}</div>` : ''}`, 'epic');
  }

  function showStages(mainEl, nav) {
    const s = S(), M_ = M();
    const cards = M_.STAGES.map(sg => {
      const open = M_.stageUnlocked(sg.index), sel = s.sel === sg.index, best = M_.bestTime(sg.index), clr = M_.isCleared(sg.index);
      const prev = M_.STAGES[sg.index - 1];
      return `<div class="ms-stagebox${open ? '' : ' locked'}${sel ? ' sel' : ''}"><button class="ms-stagecard${open ? '' : ' locked'}${sel ? ' sel' : ''}" data-st="${sg.index}" ${open ? '' : 'aria-disabled="true"'}><canvas aria-hidden="true"></canvas>
        <div class="ms-sci"><span class="ms-num">Stage ${sg.index + 1}</span><b>${esc(sg.name)}</b><p>${esc(sg.desc)}</p>
          <span class="ms-diff" aria-label="Difficulty ${sg.stars} of 6">${stars(sg.stars, 6)}</span></div>
        ${open ? `<div class="ms-scbest">${clr ? `<span class="clr">${ICON.check} Cleared</span>` : `<span class="rw">${ICON.gift} Free ${RNAME[sg.reward]}</span>`}<span>${ICON.clock}${best ? fmtT(best) : '--:--'}</span></div>` : ''}
        ${sel ? '<span class="ms-selbadge">Selected</span>' : ''}
        ${open ? '' : `<div class="ms-sclock">${ICON.lock}Clear ${esc(prev ? prev.short : '')} to unlock</div>`}
        </button>${stageStrip(sg)}</div>`;
    }).join('');
    const el = mount(mainEl, 'ms-stages', `${topBar()}
      <div style="display:flex;align-items:center;gap:10px"><button class="ms-back" data-back aria-label="Back">${ICON.back}</button><h1 class="ms-title" style="margin:0">${ICON.map}Stages</h1></div>
      ${cards}
      ${tabBar('home')}`);
    wireTabs(el, nav, 'stages');
    el.querySelector('[data-back]').addEventListener('click', () => nav.go('home'));
    el.querySelectorAll('[data-st]').forEach(b => b.addEventListener('click', () => { if (M_.selectStage(+b.dataset.st)) nav.go('home'); }));
    el.querySelectorAll('[data-ch]').forEach(b => b.addEventListener('click', () => challengeSheet(+b.dataset.ch)));
    const paint = () => el.querySelectorAll('.ms-stagecard').forEach((b, k) => paintStage(b.querySelector('canvas'), M_.STAGES[k].id, 0.55, 1.05));
    paint();
    root.addEventListener('resize', paint);
    return () => root.removeEventListener('resize', paint);
  }

  // ---------------------------------------------------------------- RESULT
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
    if (out.unlockedStage) unl.push(`<div class="ms-unl" style="animation-delay:.5s">${ICON.map}<div><em style="color:#7ff08c">New stage unlocked</em><b>${esc(out.unlockedStage.name)}</b></div></div>`);
    (out.heroes || []).forEach((h, k) => unl.push(`<div class="ms-unl r-${h.rarity}" style="animation-delay:${0.6 + k * 0.12}s;border-color:var(--rc);background:linear-gradient(90deg,#ffffff18,#0000)">
      <span class="ms-upic">${framed(h.id, 72)}</span><div><em>${h.isNew ? 'New ' + RNAME[h.rarity] + ' hero!' : h.shards ? `Duplicate: +${h.shards} shards` : 'Duplicate +' + h.gold + ' gold'}</em><b>${esc(h.name)}</b>${esc(h.text)}</div></div>`));
    if (out.tokens > 0) unl.push(`<div class="ms-unl ms-unltok" style="animation-delay:.4s">${ICON.token}<div><em>Prize Tokens</em><b>+${out.tokens} token${out.tokens > 1 ? 's' : ''}</b>Spend them in the Arcade tab.</div></div>`);
    (out.challenges || []).forEach((c, k) => {
      unl.push(`<div class="ms-unl ms-unlch" style="animation-delay:${0.45 + k * 0.12}s">${ICON.trophy}
        <div><em>Challenge complete: ${esc(c.name)}</em><b>${esc(c.rewardText)}</b>${esc(c.text)}</div></div>`);
    });
    if (out.pois > 0 || (out.newPois || []).length) {
      const nm = (out.newPois || []).map(id => { const m = stageMarks(out.stage).find(x => x.id === id); return m ? m.name : ''; }).filter(Boolean);
      unl.push(`<div class="ms-unl ms-unlch" style="animation-delay:.42s">${poiIcon('relic', 40)}<div><em>Landmarks</em><b>${out.pois} claimed this run</b>${nm.length ? 'New: ' + esc(nm.join(', ')) : ''}</div></div>`);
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
        <div class="ms-mt"><b>${esc(m.text)}</b><div class="ms-mbar"><i style="width:${(from * 100).toFixed(1)}%" data-to="${(m.frac * 100).toFixed(1)}"></i><span>${fmt(m.after)} / ${fmt(m.target)}</span></div></div>
        <span class="ms-tick${m.done ? ' ok' : ''}">${m.newlyDone ? `${ICON.check} Done!` : m.done ? 'Done' : `+${fmt(m.after - m.before)}`}</span></div>`;
    }).join('');
    const hn = c.name;
    const nextLv = (out.heroLevel || 1) + 1;
    const shardNote = out.shards || out.canLevel ? `<div class="ms-shnote" style="animation-delay:.7s">${ICON.shard}<div>${out.shards
      ? `<b>Hero shards +${fmt(out.shards)}</b>${out.canLevel ? `${esc(hn)} can reach Lv ${nextLv}!` : 'From duplicate heroes this run.'}`
      : `<b>Ready for Lv ${nextLv}!</b>${esc(hn)}: +6% damage and HP.`}</div>
      ${out.canLevel ? `<button class="ms-btn green" data-lvhero="${esc(out.heroId)}">${ICON.up}Level up</button>` : ''}</div>` : '';
    const el = mount(mainEl, 'ms-result', `
      <h1 class="ms-banner ${out.won ? 'win' : 'lose'}">${title}</h1>
      <div class="ms-sub">${sub}</div>
      <div class="ms-rhero ${out.won ? 'win' : 'lose'} r-${c.rarity}"><div class="ms-glow" style="top:50%"></div><div class="ms-heroimg">${portrait(c.id, 150)}</div><div class="ms-ped"><i></i></div></div>
      <div class="ms-statgrid${showCombo ? ' four' : ''}">
        <div class="ms-st" style="animation-delay:.1s">${out.newBest ? '<i class="ms-nb">NEW BEST!</i>' : ''}${ICON.clock}<b>${fmtT(out.time)}</b><span>Survived</span></div>
        <div class="ms-st" style="animation-delay:.18s">${ICON.skull}<b>${fmt(out.kills)}</b><span>Kills</span></div>
        <div class="ms-st" style="animation-delay:.26s">${ICON.level}<b>${out.level}</b><span>Level</span></div>
        ${showCombo ? `<div class="ms-st" style="animation-delay:.34s">${out.newBestCombo ? '<i class="ms-nb">RECORD!</i>' : ''}${ICON.fire}<b>${fmt(out.comboBest || 0)}</b><span>Best combo</span></div>` : ''}
      </div>
      ${xchips.length ? `<div class="ms-xchips${xchips.length === 4 ? ' n4' : ''}">${xchips.join('')}</div>` : ''}
      <section class="ms-panel ms-gold">
        <div class="ms-grow"><span>Gold collected</span><b>+${fmt(g.run)}</b></div>
        <div class="ms-grow"><span>Survival bonus</span><b>+${fmt(g.time)}</b></div>
        ${g.kills ? `<div class="ms-grow"><span>Knockout bonus</span><b>+${fmt(g.kills)}</b></div>` : ''}
        ${g.clear ? `<div class="ms-grow"><span>Stage clear bonus</span><b>+${fmt(g.clear)}</b></div>` : ''}
        <div class="ms-grow tot">${ICON.coin}<span>Total</span><b data-count="${g.total}">+${fmt(g.total)}</b></div>
        <div class="ms-hint" style="text-align:right;margin-top:2px">You now have ${fmt(out.totalGold)} gold</div>
      </section>
      ${misRows ? `<section class="ms-panel ms-rmis"><div class="ms-h">${ICON.star.replace('class="ms-ico"', 'class="ms-ico" style="color:#ffd34d"')} Missions<small>${claimN ? `${claimN} reward${claimN === 1 ? '' : 's'} on Home` : 'Progress this run'}</small></div><div style="margin-top:4px">${misRows}</div></section>` : ''}
      ${unl.join('')}
      ${shardNote}
      ${ws.length ? `<section class="ms-panel"><div class="ms-h">Damage dealt</div><div class="ms-wtab" style="margin-top:8px">${ws.map(w => {
        const d = weaponById(w.id) || { name: w.name || w.id };
        return `<div class="ms-wt"><span class="ms-wbox">${weaponIcon(w.id, 36)}</span><b>${esc(d.name)}<i>${w.evo || d.evo || d.from ? 'Evolved' : 'Lv ' + w.level}</i></b><em>${fmt(w.dmg)}</em><span class="ms-wbar"><b style="width:${(w.dmg / top * 100).toFixed(1)}%"></b></span></div>`;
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

  // ---------------------------------------------------------------- router entry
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
    sheet(`<h2 class="ms-title">${ICON.token}Prize odds</h2>
      <h3 class="ms-chh">Mash-O-Matic slots <small>${M_.SLOT_COST} token per spin</small></h3><div class="ms-panel">${M_.slotOdds().map(row).join('')}</div>
      <h3 class="ms-chh">Scratch-n-Snack card <small>${M_.SCRATCH_COST} tokens per card &middot; find 3 alike</small></h3><div class="ms-panel">${M_.scratchOdds().map(row).join('')}</div>
      <h3 class="ms-chh">Jackpot hero <small>always one you don't own yet</small></h3><div class="ms-panel">${Object.keys(jp).map(k => `<div class="ms-oddrow"><span>${RNAME[k]}</span><em></em><b>${jp[k]}%</b></div>`).join('')}</div>
      <p class="ms-setfoot">Shard prizes go to your selected hero. Own every hero? A jackpot pays 1,000 gold instead. Tokens are only ever earned in the game, never bought.</p>`, 'epic');
  }
  function showArcade(mainEl, nav) {
    const M_ = M();
    const el = mount(mainEl, 'ms-arcade', `${topBar()}
      <div class="ms-arhead"><h1 class="ms-title" style="margin:0">${ICON.slots}Prize Arcade</h1><div class="ms-pill tok" data-k="tok">${ICON.token}<span>${M_.tokens()}</span></div></div>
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
        <div class="ms-slotbtns"><button class="ms-btn yellow" data-buy>New card &middot; ${M_.SCRATCH_COST} ${ICON.token}</button><button class="ms-btn grey" data-reveal hidden>Reveal all</button></div>
      </section>
      <div class="ms-panel ms-earn"><b>${ICON.token} Earn Prize Tokens</b>
        <ul><li>Survive 3:00 in a run <em>+1</em></li><li>Each mini-boss defeated <em>+1</em></li><li>Clear a stage <em>+2</em></li><li>One free spin every day</li></ul>
        <button class="ms-btn grey small" data-odds>See the odds</button></div>
      ${tabBar('arcade')}`);
    wireTabs(el, nav, 'arcade');
    const tokEl = el.querySelector('[data-k=tok] span');
    const setTok = () => { const v = String(M_.tokens()); if (tokEl.textContent !== v) { tokEl.textContent = v; bump(tokEl.parentNode); } };
    const spinBtn = el.querySelector('[data-spin]'), msg = el.querySelector('[data-slotmsg]');
    let spinning = false;
    const spinLabel = () => {
      const free = M_.freeSpinReady();
      spinBtn.innerHTML = free ? 'FREE daily spin!' : `Spin &middot; ${M_.SLOT_COST} ${ICON.token}`;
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

  const SCREENS = { home: showHome, heroes: showHeroes, summon: showSummon, upgrades: showUpgrades, stages: showStages, result: showResult, arcade: showArcade };
  function show(name, mainEl, nav, arg) {
    clearTimers();
    document.querySelectorAll('.ms-sheetwrap,.ms-sumscr').forEach(n => n.remove());
    const fn = SCREENS[name] || showHome;
    const r = fn(mainEl, nav, arg);
    return () => { clearTimers(); if (typeof r === 'function') r(); };
  }

  HK.screens = { show, SCREENS: Object.keys(SCREENS), heroSheet, summonReveal, weaponIcon, bonusText, portrait };
  if (typeof module !== 'undefined') module.exports = HK.screens;
})(typeof window !== 'undefined' ? window : globalThis);
