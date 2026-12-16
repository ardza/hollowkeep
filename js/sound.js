/* Hollowkeep: tiny WebAudio synth blips. No audio files. Default OFF; toggle persisted in localStorage. */
(function (root) {
  'use strict';
  const HK = (root.HK = root.HK || {});
  const KEY = 'hollowkeep.sound';
  let ctx = null, master = null, lastAt = {}, gesture = false;
  if (root.document) root.document.addEventListener('pointerdown', () => { gesture = true; }, { capture: true, passive: true });

  // [type, startHz, endHz, seconds, gain, delay]
  const SOUNDS = {
    hit:   [['square', 220, 110, 0.07, 0.10, 0]],
    kill:  [['triangle', 330, 90, 0.16, 0.18, 0]],
    horn:  [['sawtooth', 130, 130, 0.5, 0.12, 0], ['sawtooth', 195, 195, 0.5, 0.08, 0.02]],
    brute: [['sawtooth', 70, 40, 0.4, 0.22, 0], ['square', 55, 35, 0.3, 0.12, 0]],
    win:   [['triangle', 392, 392, 0.14, 0.16, 0], ['triangle', 494, 494, 0.14, 0.16, 0.14], ['triangle', 587, 587, 0.35, 0.18, 0.28]],
    lose:  [['sawtooth', 220, 220, 0.3, 0.14, 0], ['sawtooth', 165, 165, 0.3, 0.14, 0.28], ['sawtooth', 110, 90, 0.6, 0.16, 0.56]],
    ui:    [['sine', 520, 600, 0.05, 0.10, 0]],
    coin:  [['square', 880, 880, 0.05, 0.07, 0], ['square', 1175, 1175, 0.12, 0.07, 0.05]]
  };
  // minimum ms between repeats so spam stays pleasant
  const GAP = { hit: 90, kill: 70, coin: 90, brute: 300 };

  function ensure() {
    if (ctx) { if (ctx.state === 'suspended' && ctx.resume) ctx.resume(); return ctx; }
    const AC = root.AudioContext || root.webkitAudioContext;
    if (!AC) return null;
    try { ctx = new AC(); master = ctx.createGain(); master.gain.value = 0.5; master.connect(ctx.destination); } catch (e) { ctx = null; }
    return ctx;
  }
  function play(name) {
    if (!snd.enabled || !gesture || !SOUNDS[name]) return;
    const c = ensure(); if (!c) return;
    const now = Date.now();
    if (GAP[name] && now - (lastAt[name] || 0) < GAP[name]) return;
    lastAt[name] = now;
    const t0 = c.currentTime;
    SOUNDS[name].forEach(([type, f0, f1, dur, g, delay]) => {
      const o = c.createOscillator(), gn = c.createGain(), t = t0 + delay;
      o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t + dur);
      gn.gain.setValueAtTime(0.0001, t); gn.gain.exponentialRampToValueAtTime(g, t + 0.01); gn.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(gn); gn.connect(master); o.start(t); o.stop(t + dur + 0.02);
    });
  }
  function setEnabled(b) {
    snd.enabled = !!b; gesture = true;
    try { localStorage.setItem(KEY, snd.enabled ? '1' : '0'); } catch (e) { /* ignore */ }
    if (snd.enabled) { ensure(); play('ui'); } // called from a tap, so the context may start
  }
  const snd = { enabled: false, setEnabled, play };
  try { snd.enabled = localStorage.getItem(KEY) === '1'; } catch (e) { /* default off */ }
  HK.sound = snd;
})(typeof window !== 'undefined' ? window : globalThis);
