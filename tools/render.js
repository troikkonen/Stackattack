// Renders real frames of the game's canvas (no DOM, no browser) with @napi-rs/canvas:
// node render.js <index.html> <outdir> <path to node_modules/@napi-rs/canvas>
const fs = require('fs'), vm = require('vm'), path = require('path');
const NC = require(process.argv[4]);
const [htmlPath, out] = [process.argv[2], process.argv[3]];
fs.mkdirSync(out, { recursive: true });
const Wd = 400, Hd = 860, DPR = 2;
const html = fs.readFileSync(htmlPath, 'utf8');
const code = html.slice(html.lastIndexOf('<script>') + 8, html.lastIndexOf('</script>'));
const main = NC.createCanvas(Wd * DPR, Hd * DPR);
const els = {};
function el(id) {
  if (id === 'c') { main.clientWidth = Wd; main.clientHeight = Hd; main.addEventListener = () => {}; return main; }
  if (!els[id]) els[id] = { id, hidden: id.endsWith('Sheet'), textContent: '', innerHTML: '', style: {}, checked: false, addEventListener() {}, appendChild() {}, remove() {}, animate() {}, closest() { return null; } };
  return els[id];
}
const timers = [];
const sb = {
  document: { getElementById: el, createElement: () => { const c = NC.createCanvas(1, 1); c.remove = () => {}; c.style = {}; return c; }, addEventListener() {}, hidden: false, body: {} },
  localStorage: { getItem: () => null, setItem() {} }, location: { hash: '' }, navigator: {}, innerWidth: Wd, innerHeight: Hd, devicePixelRatio: DPR,
  addEventListener() {}, requestAnimationFrame() {}, setTimeout: (f, ms) => { timers.push([f, ms || 0]); return 0; }, clearTimeout() {},
  Image: NC.Image, DOMMatrix: NC.DOMMatrix, getComputedStyle: () => ({ getPropertyValue: () => '' }), console, URL: { createObjectURL: () => '' }, Blob: class {},
};
sb.window = sb; vm.createContext(sb);
vm.runInContext(code, sb);
const SA = sb.__SA, G = SA.G;
let now = 0;
function tick(sec, auto) {
  for (let t = 0; t < sec; t += 1 / 60) {
    now += 1 / 60;
    for (let i = timers.length - 1; i >= 0; i--) { timers[i][1] -= 1000 / 60; if (timers[i][1] <= 0) { const f = timers[i][0]; timers.splice(i, 1); f(); } }
    if (auto) auto();
    SA.step(1 / 60);
  }
}
function shot(name) { vm.runInContext('draw()', sb); fs.writeFileSync(path.join(out, name + '.png'), main.toBuffer('image/png')); }
function aimer(skill) {
  return () => {
    const c = G.cur; if (!c || c.phase !== 'swing' || G.mode !== 'play') return;
    const top = SA.topBlock();
    if (c.aimOff == null) c.aimOff = Math.random() < skill ? 0 : (Math.random() - 0.5) * top.w * 0.5;
    const e = c.x - (top.x + c.aimOff);
    if (c.lastE != null && Math.sign(e) !== Math.sign(c.lastE) && c.swingT > 0.4) SA.drop();
    c.lastE = e;
  };
}
(async () => {
  await new Promise(r => setTimeout(r, 300));
  // images load via onload; run the pending loadImages().then()
  await new Promise(r => setTimeout(r, 300));
  tick(0.8); shot('01-title');
  G.mode = 'play';
  tick(0.2);
  let auto = aimer(0.6);
  while (G.placed < 5) tick(1 / 60, auto);
  tick(0.15, auto); shot('02-early');
  // play until a jelly is hanging
  while (!(G.cur && G.cur.kind === 'jelly' && G.cur.phase === 'swing')) tick(1 / 60, auto);
  tick(0.5); shot('03-jelly-hanging');
  while (!(G.cur && G.cur.kind === 'anvil' && G.cur.phase === 'swing')) tick(1 / 60, auto);
  tick(0.3); shot('04-anvil-hanging');
  auto = aimer(1);
  while (G.cur && G.cur.kind === 'anvil') tick(1 / 60, auto);
  tick(0.06); shot('05-anvil-smash');
  let p0 = G.perfect; while (G.perfect < 3) tick(1 / 60, auto);
  tick(0.12); shot('06-perfect-combo');
  while (G.placed < 25) tick(1 / 60, auto);
  tick(0.5); shot('07-milestone-25');
  while (G.placed < 48) tick(1 / 60, aimer(0.5));
  tick(0.3); shot('08-sunset');
  while (G.placed < 80) tick(1 / 60, aimer(0.7));
  tick(0.3); shot('09-night');
  // now miss on purpose
  const missAuto = () => { const c = G.cur; if (!c || c.phase !== 'swing') return; const top = SA.topBlock(); if (Math.abs(c.x - top.x) > top.w * 0.98 && c.swingT > 0.5) SA.drop(); };
  while (G.mode === 'play') tick(1 / 60, missAuto);
  tick(0.5); shot('10-falling');
  tick(2.5); shot('11-over-zoomed');
  console.log('placed', G.placed, 'score', G.score, 'mode', G.mode);
})().catch(e => { console.error(e); process.exit(1); });
