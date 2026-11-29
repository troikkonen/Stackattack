// Renders every sound recipe with a real Web Audio engine and prints its length and peak:
// node soundtest.js <src/sound.inc> <path to node_modules/node-web-audio-api>
const fs = require('fs'), vm = require('vm');
const WA = require(process.argv[3]);
const src = fs.readFileSync(process.argv[2], 'utf8').split('function wavBlob')[0];
const sb = { window: {}, store: { get: (k, d) => d }, Math, console, Object, document: { hidden: false } };
sb.window.OfflineAudioContext = WA.OfflineAudioContext; sb.window.AudioContext = null;
vm.createContext(sb); vm.runInContext(src + '\nthis.RECIPES = RECIPES;', sb);
(async () => {
  for (const [name, [dur, rate, make, post]] of Object.entries(sb.RECIPES)) {
    const c = new WA.OfflineAudioContext(1, Math.ceil(dur * rate), rate); make(c, c.destination);
    let buf = await c.startRendering(); if (post) buf = post(c, buf);
    const d = buf.getChannelData(0); let pk = 0, rms = 0; for (const v of d) { pk = Math.max(pk, Math.abs(v)); rms += v * v; }
    console.log(name.padEnd(10), (d.length / rate).toFixed(2) + 's', 'peak', pk.toFixed(2), 'rms', Math.sqrt(rms / d.length).toFixed(3), pk > 1 ? 'CLIPS' : '');
  }
})();
