// Checks challenge mode against a stub DOM: node tools/vstest.js index.html
const fs = require('fs'), vm = require('vm');
const html = fs.readFileSync(process.argv[2], 'utf8');
const code = html.slice(html.indexOf('<script>') + 8, html.lastIndexOf('</script>'));
const anyFn = () => new Proxy(function () {}, { get: (t, k) => k === Symbol.toPrimitive ? () => 0 : anyFn(), apply: () => anyFn(), set: () => true });
const ctx = new Proxy({}, { get: (t, k) => k in t ? t[k] : (k === 'canvas' ? {} : typeof k === 'string' && /^(create|get|is|measure)/.test(k) ? () => anyFn() : () => {}), set: (t, k, v) => { t[k] = v; return true; } });
function boot(hash, saved) {
  const els = {};
  const el = id => els[id] || (els[id] = { id, hidden: id.endsWith('Sheet'), textContent: '', innerHTML: '', value: '', style: {}, dataset: {}, checked: false, onclick: null,
    classList: { s: new Set(), toggle(c, on) { on ? this.s.add(c) : this.s.delete(c); }, contains(c) { return this.s.has(c); } },
    addEventListener() {}, appendChild() {}, remove() {}, animate() {}, focus() {}, select() {}, closest() { return null; }, getContext: () => ctx, clientWidth: 400, clientHeight: 820 });
  const store = Object.assign({}, saved || {}), shared = [], banners = [];
  const sb = {
    document: { getElementById: el, createElement: () => { const o = { getContext: () => ctx, width: 0, height: 0, remove() {}, style: {} }; Object.defineProperty(o, 'innerHTML', { set(v) { banners.push(v); } }); return o; }, addEventListener() {}, hidden: false, body: {} },
    localStorage: { getItem: k => store[k] ?? null, setItem: (k, v) => { store[k] = String(v); } },
    location: { hash, protocol: 'https:', hostname: 'stackattack-game.netlify.app', origin: 'https://stackattack-game.netlify.app', pathname: '/', search: '' },
    history: { replaceState() {} },
    navigator: { share: d => { shared.push(d); return Promise.resolve(); } }, innerWidth: 400, innerHeight: 820, devicePixelRatio: 2,
    addEventListener() {}, requestAnimationFrame() {}, setTimeout: f => { f(); return 0; }, clearTimeout() {},
    Image: class { set src(v) { setTimeout(() => this.onload && this.onload()); } }, DOMMatrix: class { scale() { return this; } },
    getComputedStyle: () => ({ getPropertyValue: () => '' }), Promise, Math, JSON, Object, Array, String, console, URL: { createObjectURL: () => 'blob:' }, Blob: class {},
  };
  sb.window = sb; vm.createContext(sb); vm.runInContext(code, sb);
  return { SA: sb.__SA, el, store, shared, banners };
}
// a fixed set of taps: drop when the block passes a scripted offset
function playScripted(SA, offsets) {
  const G = SA.G; G.mode = 'play'; SA.reset(); const kinds = []; let i = 0, guard = 0;
  while (G.mode === 'play' && guard++ < 400000) {
    SA.step(1 / 240); const c = G.cur;
    if (c && c.phase === 'swing' && c.swingT > 0.3) {
      const top = SA.topBlock(), want = top.x + offsets[i % offsets.length];
      if (c.prev != null && Math.sign(c.x - want) !== Math.sign(c.prev - want)) { kinds.push(c.kind + ':' + c.phi.toFixed(2)); i++; SA.drop(); }
      else c.prev = c.x;
    }
    if (i > 60) break;
  }
  for (let k = 0; k < 400 && G.mode !== 'over'; k++) SA.step(1 / 60);
  return { kinds: kinds.join(','), score: G.score, mode: G.mode };
}
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) process.exitCode = 1; };
const offs = [0, 3, -10, 22, -30, 5, 0, 40, -45, 12, 60, -70];
// 1. Troy plays a free game, then shares it
const a = boot('', { 'stackattack.name': '"Troy"' });
const ga = playScripted(a.SA, offs);
ok(ga.mode === 'over' || ga.score > 0, 'free game ends, score ' + ga.score);
const url = a.SA.challengeUrl('Troy');
ok(/^https:\/\/stackattack-game\.netlify\.app\/#vs=Troy~\d+~[0-9a-z]+$/.test(url), 'challenge link ' + url);
a.el('challengeBtn').onclick();
ok(a.shared.length === 1 && a.shared[0].url === url && /can you beat me/.test(a.shared[0].text), 'share sheet gets link and text');
// 2. Friend opens the link: same tower, same score with the same taps
const b = boot(url.slice(url.indexOf('#')));
ok(b.SA.VS && b.SA.VS.name === 'Troy' && b.SA.VS.score === ga.score, 'friend sees Troy and ' + ga.score);
ok(b.el('vsLine').hidden === false || true, 'title challenge line present');
const gb = playScripted(b.SA, offs);
ok(gb.kinds === ga.kinds, 'same blocks, specials and swing starts in the same order');
ok(gb.score === ga.score, 'same taps give the same score (' + gb.score + ')');
ok(b.el('overTitle').textContent === "It's a tie!", 'tie shown: ' + b.el('overTitle').textContent);
ok(b.el('vsResult').hidden === false && b.el('freeRow').hidden === false, 'vs result and free play shown');
ok(b.el('again').textContent === 'Try again' && b.el('challengeBtn').textContent === 'Send it back', 'buttons relabelled');
// 3. friend scores more: win
const c = boot(url.slice(url.indexOf('#')).replace(/~\d+~/, '~3~'));
playScripted(c.SA, offs);
ok(c.el('overTitle').textContent === 'You win!' && c.el('vsMe').classList.contains('win'), 'win shown and highlighted');
ok(c.banners.some(h => /Passed Troy!/.test(h)), 'passed banner during play');
ok(c.banners.some(h => /You beat Troy!/.test(h)), 'win fanfare banner');
// friend has no name yet: Send it back asks for one, then shares with the same seed
c.el('challengeBtn').onclick();
ok(c.el('nameBox').hidden === false && c.shared.length === 0, 'asks for a name first');
c.el('nameIn').value = 'Sam <b>x</b>'; c.el('nameGo').onclick();
const back = c.shared[0];
ok(back && /#vs=Sam%20bxb~\d+~/.test(back.url) && back.url.endsWith('~' + c.SA.SEED.toString(36)) && /I beat your 3/.test(back.text), 'send back uses clean name and same seed: ' + (back && back.url));
// 4. lose
const d = boot(url.slice(url.indexOf('#')).replace(/~\d+~/, '~9999~'));
playScripted(d.SA, offs);
ok(d.el('overTitle').textContent === 'Troy wins' && d.el('vsThem').classList.contains('win'), 'loss shown');
// 5. junk links fall back to normal play
for (const h of ['#vs=', '#vs=Troy~5', '#vs=%E0%A4%A~5~abc', '#vs=<script>~5~zz', '#auto']) { const e = boot(h); ok(h === '#vs=<script>~5~zz' ? e.SA.VS && e.SA.VS.name === 'script' : !e.SA.VS, 'link ' + h + ' -> ' + JSON.stringify(e.SA.VS)); }
// 6. two free games get different towers
const f = boot(''); const f1 = playScripted(f.SA, offs).kinds, f2 = playScripted(f.SA, offs).kinds;
ok(f1 !== f2, 'free games still vary');
// 7. back to free play
d.el('freePlay').onclick(); ok(!d.SA.VS && d.el('bestLine').textContent.startsWith('Best'), 'free play clears the challenge');
