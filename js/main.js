/* Hollowkeep: boot + offline support. */
(function () {
  'use strict';
  HK.ui.start();
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
  }
})();
