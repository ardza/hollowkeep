// Data checks: node tests/data.test.js
const HK = (require('../js/config.js'), require('../js/petitions.js'), require('../js/decrees.js'), globalThis.HK);
const { FLAGS, PETITIONS } = HK.petitionData, C = HK.config;
let bad = 0; const fail = m => { bad++; console.log('FAIL', m); };
const ids = new Set(), kinds = ['yes', 'no', 'counter'], res = C.resources;
const fxOk = (fx, w) => { for (const k in (fx || {})) { if (!res.includes(k)) fail(w + ' bad resource ' + k); else if (typeof fx[k] !== 'number' || !isFinite(fx[k])) fail(w + ' non-number ' + k); } };
if (PETITIONS.length < 20) fail('need at least 20 petitions, have ' + PETITIONS.length);
for (const p of PETITIONS) {
  if (ids.has(p.id)) fail('duplicate id ' + p.id); ids.add(p.id);
  if (!p.who || !p.text || !p.look) fail(p.id + ' missing who/text/look');
  if (!p.choices || p.choices.length < 2) fail(p.id + ' needs >=2 choices');
  if (!(p.minDay >= 1 && p.maxDay <= C.days && p.minDay <= p.maxDay)) fail(p.id + ' bad day range');
  for (const f of ['requires', 'unless']) if (p[f] && !FLAGS[p[f]]) fail(p.id + ' unknown flag ' + p[f]);
  for (const c of p.choices) {
    if (!kinds.includes(c.kind)) fail(p.id + ' bad kind'); if (!c.label || !c.res) fail(p.id + ' choice missing label/res');
    fxOk(c.fx, p.id);
    for (const f of ['set', 'clear']) if (c[f] && !FLAGS[c[f]]) fail(p.id + ' unknown flag ' + c[f]);
  }
}
for (const [id, f] of Object.entries(FLAGS)) {
  if (!(f.due && f.due[0] >= 1 && f.due[1] >= f.due[0])) fail(id + ' bad due');
  const sum = f.outcomes.reduce((a, o) => a + o.p, 0); if (Math.abs(sum - 1) > 1e-9) fail(id + ' probabilities sum ' + sum);
  for (const o of f.outcomes) { fxOk(o.fx, id); if (o.set && !FLAGS[o.set]) fail(id + ' sets unknown ' + o.set);
    for (const r of ((o.night || {}).raid || [])) if (!C.enemies[r.type] || !(r.n > 0)) fail(id + ' bad raid'); }
}
if (C.lanesByDay.length !== C.days) fail('lanesByDay length');
for (const b of Object.values(C.buildings)) if (!(b.cost > 0 && b.hp > 0)) fail('building numbers');
console.log(bad ? bad + ' problems' : 'data ok: ' + PETITIONS.length + ' petitions, ' + Object.keys(FLAGS).length + ' flags');
process.exit(bad ? 1 : 0);
