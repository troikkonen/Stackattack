// Plays Stack Attack against a stub DOM (no real browser): node harness.js ../index.html
const fs = require('fs'), vm = require('vm');
const html = fs.readFileSync(process.argv[2], 'utf8');
const code = html.slice(html.indexOf('<script>') + 8, html.lastIndexOf('</script>'));
const anyFn = () => new Proxy(function () {}, { get: (t, k) => k === Symbol.toPrimitive ? () => 0 : anyFn(), apply: () => anyFn(), set: () => true });
const ctx = new Proxy({}, { get: (t, k) => k in t ? t[k] : (k === 'canvas' ? {} : typeof k === 'string' && /^(create|get|is|measure)/.test(k) ? () => anyFn() : () => {}), set: (t, k, v) => { t[k] = v; return true; } });
const els = {};
function el(id) {
  if (!els[id]) els[id] = { id, hidden: id.endsWith('Sheet'), textContent: '', innerHTML: '', style: {}, dataset: {}, classList: { toggle() {}, add() {}, remove() {} }, checked: false, onclick: null,
    addEventListener() {}, appendChild() {}, remove() {}, animate() {}, closest() { return null; }, getContext: () => ctx, clientWidth: 400, clientHeight: 820 };
  return els[id];
}
const store = {};
const sandbox = {
  document: { getElementById: el, createElement: () => ({ getContext: () => ctx, width: 0, height: 0, remove() {}, style: {} }), addEventListener() {}, hidden: false, body: {} },
  window: {}, localStorage: { getItem: k => store[k] ?? null, setItem: (k, v) => { store[k] = String(v); } },
  location: { hash: '' }, navigator: {}, innerWidth: 400, innerHeight: 820, devicePixelRatio: 2,
  addEventListener() {}, requestAnimationFrame() {}, setTimeout: (f) => { f(); return 0; }, clearTimeout() {},
  Image: class { set src(v) { setTimeout(() => this.onload && this.onload()); } }, DOMMatrix: class { scale() { return this; } },
  getComputedStyle: () => ({ getPropertyValue: () => '' }), Promise, Math, JSON, Object, Array, console, URL: { createObjectURL: () => 'blob:' }, Blob: class {},
};
sandbox.window = sandbox; vm.createContext(sandbox);
vm.runInContext(code, sandbox);
const SA = sandbox.__SA, G = SA.G;
let errors = 0;
function run(sec) { for (let t = 0; t < sec; t += 1 / 60) { SA.step(1 / 60); try { sandbox.draw && sandbox.draw(); } catch (e) { errors++; if (errors < 3) console.log('draw error', e.message); } } }
// draw is a function declaration in the script, so it lives on the context
const kinds = {};
function playGame(skill, maxBlocks) {
  el('overSheet').hidden = true; G.mode = 'play'; SA.reset();
  let guard = 0;
  while (G.mode === 'play' && guard++ < 200000 && G.placed < maxBlocks) {
    SA.step(1 / 120);
    const c = G.cur;
    if (c && c.phase === 'swing') {
      const top = SA.topBlock();
      if (c.aimOff == null) { const reach = c.A * 300 - Math.abs(top.x - 200); c.aimOff = Math.random() < skill ? 0 : Math.random() < 0.06 ? Math.sign(Math.random() - 0.5) * Math.min(reach, top.w * 1.05) : (Math.random() - 0.5) * top.w * 0.7; }
      if (Math.abs(c.x - (top.x + c.aimOff)) < 2.5 && c.swingT > 0.3) { kinds[c.kind] = (kinds[c.kind] || 0) + 1; SA.drop(); }
    }
    if (guard % 8 === 0) try { sandbox.draw(); } catch (e) { errors++; if (errors < 3) console.log('draw error', e.stack); }
  }
  run(2.5);
  return { mode: G.mode, placed: G.placed, score: G.score, combo: G.bestCombo, best: G.best, w: Math.round(SA.topBlock().w) };
}
console.log('perfect player, 60 blocks:', playGame(1, 60));
console.log('milestone reached:', G.milestone);
const r = []; for (let i = 0; i < 8; i++) r.push(playGame(0.35, 400));
console.log('ordinary games:', r.map(x => `${x.mode}/${x.placed}b/${x.score}p`).join('  '));
console.log('blocks dropped by kind:', kinds, 'best saved:', store['stackattack.best'], 'draw errors:', errors);
// anvil check: crushes the block under it
SA.reset(); G.mode = 'play'; for (let i = 0; i < 3; i++) { while (G.cur.phase !== 'swing') SA.step(1/60); while (Math.abs(G.cur.x - SA.topBlock().x) > 2) SA.step(1/240); SA.drop(); while (G.cur) SA.step(1/60); while (!G.cur) SA.step(1/60); } G.nextSpecial = 1; G.specials = 1; SA.spawn(true); SA.step(0.01);
console.log('forced special kind:', G.cur.kind);
const before = SA.topBlock().h; while (G.cur.phase !== 'swing') SA.step(1/60);
while (Math.abs(G.cur.x - SA.topBlock().x) > 2) SA.step(1 / 240);
SA.drop(); for (let i = 0; i < 120; i++) SA.step(1 / 60);
const under = G.tower[G.tower.length - 2];
console.log('anvil landed:', SA.topBlock().kind, 'block under it h', before, '->', Math.round(under.h), 'crushed', under.crushed, 'score', G.score);
