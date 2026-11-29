// Checks that leaving the page silences every sound and that only a tap brings it back: node tools/audiotest.js
const fs = require('fs'), vm = require('vm');
const src = fs.readFileSync(__dirname + '/../src/sound.inc', 'utf8');
const L = {}, D = {}, els = [];
class Audio { constructor(u) { this.src = u; this.paused = true; this.loop = false; els.push(this); } play() { this.paused = false; return Promise.resolve(); } pause() { this.paused = true; } addEventListener() {} removeAttribute() { this.src = ''; } load() {} }
const ctx = { state: 'running', suspend() { this.state = 'suspended'; return Promise.resolve(); }, resume() { this.state = 'running'; return Promise.resolve(); } };
const sb = { Audio, console, setTimeout: (f, ms) => { sb._t = f; return 1; }, clearTimeout: () => { sb._t = null; },
  navigator: { mediaSession: { metadata: {}, playbackState: 'playing' } },
  document: { hidden: false, addEventListener: (e, f) => (D[e] = f), getElementById: () => null },
  addEventListener: (e, f) => (L[e] = L[e] || []).push(f), URL: { createObjectURL: () => 'blob:x' }, Blob: class {},
  store: { get: (k, d) => d, set() {} }, $: () => ({}), };
sb.window = sb;
vm.createContext(sb);
vm.runInContext(src + `
;SND.music = { buf: {}, url: 'blob:music' }; SND.tap = { buf: {}, url: 'blob:tap' };
globalThis.T = { startMusic, play, holdMusic, get musicEl() { return musicEl; }, get asleep() { return asleep; } };`, sb); const T = sb.T;
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const fire = e => (L[e] || []).forEach(f => f());
const playing = () => els.filter(a => !a.paused);
fire('pointerdown');
ok(playing().length === 1 && T.musicEl && T.musicEl.loop, 'tap starts looping music');
T.play('tap'); ok(playing().length === 2, 'a sound effect plays alongside');
for (const ev of ['visibilitychange', 'pagehide', 'blur']) {
  fire('pointerdown'); T.play('tap'); ok(playing().length >= 1, ev + ': sound on before leaving');
  if (ev === 'visibilitychange') { sb.document.hidden = true; D.visibilitychange(); } else fire(ev);
  ok(playing().length === 0, ev + ': every sound stops');
  ok(sb.navigator.mediaSession.playbackState === 'none' && sb.navigator.mediaSession.metadata === null, ev + ': media session cleared');
  T.startMusic(); T.play('tap'); ok(playing().length === 0, ev + ': nothing restarts on its own');
  if (ev === 'visibilitychange') { fire('pointerdown'); ok(playing().length === 0, 'a tap while hidden does nothing'); sb.document.hidden = false; D.visibilitychange(); ok(playing().length === 0, 'coming back does not restart music without a tap'); }
}
fire('pointerdown'); T.holdMusic(5); fire('pagehide'); if (sb._t) sb._t(); ok(playing().length === 0, 'victory pause timer cannot restart music after leaving');
fire('pointerdown'); ok(playing().length === 1, 'next tap brings the music back');
console.log(fails ? fails + ' FAILED' : 'all audio checks passed'); process.exit(fails ? 1 : 0);
