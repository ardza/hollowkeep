/* Mashup Mayhem: router. Hands off between menu screens (HK.screens) and the battle (HK.battleui). */
(function (root) {
  'use strict';
  const HK = root.HK;
  const main = document.getElementById('main');
  let stop = null;

  function clear() { if (stop) { try { stop(); } catch (e) { /* ignore */ } stop = null; } main.innerHTML = ''; }

  const nav = {
    go(name, arg) {
      clear();
      const r = HK.screens.show(name, main, nav, arg);
      if (typeof r === 'function') stop = r;
      main.scrollTop = 0;
    },
    play(i) {
      const opts = HK.meta.battleOpts(i);
      if (!opts) return nav.go('home');
      clear();
      stop = HK.battleui.start(main, opts, (result) => {
        const out = HK.meta.recordResult(i, result || { won: false });
        nav.go('result', Object.assign({ result }, out));
      });
    }
  };

  function boot() {
    const missing = ['cards', 'battle', 'art', 'meta', 'battleui', 'screens'].filter(k => !HK || !HK[k]);
    if (missing.length) {
      main.innerHTML = '<div class="boot"><h1>Mashup Mayhem</h1>Something failed to load (' + missing.join(', ') + '). Pull to refresh, or reopen the page.</div>';
      return;
    }
    HK.meta.load();
    nav.go('home');
  }
  HK.ui = { nav, boot };
  boot();
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
  }
})(window);
