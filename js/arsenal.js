/* Mashup Mayhem: Survivors - v6 arsenal: 27 extra weapons with their own kinds (see docs/V6_SPEC.md section 1b).
   Loads after js/weapons.js and before js/survivor.js. Appends its data to HK.weapons and registers its kind handlers
   (HK.run.registerKind, or HK._kindQueue before the engine has loaded). Headless: no DOM. */
(function (root) {
  'use strict';
  const HK = (root.HK = root.HK || {});
  const api = { WEAPONS: [], EVOLUTIONS: [] };
  HK.arsenal = api;
  if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
