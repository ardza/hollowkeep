/* Mashup Mayhem: Survivors. Router: hands off between menu screens (HK.screens) and the run screen (HK.runui). */
(function (root) {
  'use strict';
  const HK = (root.HK = root.HK || {});
  const main = document.getElementById('main');
  let stop = null, current = null, inRun = false;

  function clear() {
    if (stop) { const s = stop; stop = null; try { s(); } catch (e) { /* ignore */ } }
    main.innerHTML = '';
    // overlays (sheets, summon reveal, toasts) live on <body>; never let one sit on top of the next screen
    document.querySelectorAll('.ms-sheetwrap,.ms-sumscr,.ms-toast').forEach(n => n.remove());
  }
  function fail(msg) {
    main.innerHTML = '<div class="boot"><h1>Mashup Mayhem</h1>' + msg + '</div>';
  }

  const nav = {
    get current() { return current; },
    go(name, arg) {
      inRun = false;
      clear();
      current = name;
      try {
        const r = HK.screens.show(name, main, nav, arg);
        if (typeof r === 'function') stop = r;
      } catch (e) {
        if (root.console) console.error(e);
        if (name !== 'home') return nav.go('home');
        fail('Something went wrong drawing the menu. Pull to refresh, or reopen the page.');
      }
      main.scrollTop = 0;
    },
    play() {
      if (inRun) return;
      if (!HK.runui || !HK.runui.start || !HK.run) { nav.go('home'); return; }
      const opts = HK.meta.runOpts();
      clear();
      current = 'run'; inRun = true;
      let done = false;
      const finish = result => {
        if (done) return; done = true;
        const out = HK.meta.recordRun(result || { won: false, time: 0 }, opts);
        inRun = false;
        // let the run screen finish its own teardown before the menus come back
        setTimeout(() => nav.go('result', out), 0);
      };
      try {
        const s = HK.runui.start(main, opts, finish);
        if (typeof s === 'function') stop = s;
      } catch (e) {
        if (root.console) console.error(e);
        inRun = false; done = true;
        nav.go('home');
      }
    }
  };

  function boot() {
    const missing = ['cards', 'art', 'meta', 'screens'].filter(k => !HK[k]);
    if (missing.length) { fail('Something failed to load (' + missing.join(', ') + '). Pull to refresh, or reopen the page.'); return; }
    HK.meta.load();
    nav.go('home');
  }
  HK.ui = { nav, boot };
  boot();
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    root.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
  }
})(window);
