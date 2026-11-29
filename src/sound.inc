// ---------- sound ----------
// Same engine as Gravsling: every sound is rendered once at load into a buffer, then played on demand.
// Phones only allow sound after a tap, so any tap unlocks audio; if Web Audio stays locked, the same
// sounds play through plain audio elements made from WAV blobs.
const AC = window.AudioContext || window.webkitAudioContext;
const OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
const SND = {};
const MUSIC_VOL = 0.26;
let musicOn = store.get('music', true), fxOn = store.get('fx', true), soundOn = store.get('sound', true);
let ac = null, master = null, musicSrc = null, musicGain = null, musicEl = null, musicHeld = false;
// every <audio> we make, so leaving the page can silence all of them; asleep = page left, wait for a tap
const ELS = new Set(); let asleep = false;
function track(a) { ELS.add(a); a.addEventListener('ended', () => ELS.delete(a)); return a; }
function kill(a) { try { a.pause(); a.loop = false; a.removeAttribute('src'); a.load(); } catch (e) {} ELS.delete(a); }

function envAt(g, t, a, peak, dec) { g.gain.value = 0.0001; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + dec); }
function noiseSrc(c, dur, seed) {
  const n = Math.ceil(c.sampleRate * dur), buf = c.createBuffer(1, n, c.sampleRate), d = buf.getChannelData(0); let s = seed || 99;
  for (let i = 0; i < n; i++) { s = (s * 16807) % 2147483647; d[i] = s / 1073741823.5 - 1; }
  const src = c.createBufferSource(); src.buffer = buf; return src;
}
function tone(c, out, type, f0, f1, t, a, peak, dec) {
  const o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t);
  if (f1 && f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + a + dec);
  envAt(g, t, a, peak, dec); o.connect(g).connect(out); o.start(t); o.stop(t + a + dec + 0.05);
}
function noiseHit(c, out, t, type, freq, q, a, peak, dec, seed) {
  const n = noiseSrc(c, a + dec + 0.05, seed), f = c.createBiquadFilter(), g = c.createGain();
  f.type = type; f.frequency.value = freq; f.Q.value = q || 1; envAt(g, t, a, peak, dec); n.connect(f).connect(g).connect(out); n.start(t);
}
const hz = m => 440 * Math.pow(2, (m - 69) / 12);
// a brass voice: three detuned saws through a filter that opens on the attack, with a little vibrato
function brass(c, out, m, t, dur, vol) {
  const f = c.createBiquadFilter(), g = c.createGain(); f.type = 'lowpass'; f.Q.value = 1.4;
  f.frequency.setValueAtTime(500, t); f.frequency.exponentialRampToValueAtTime(3400, t + 0.06); f.frequency.exponentialRampToValueAtTime(1500, t + 0.3);
  g.gain.value = 0.0001; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.035);
  g.gain.setValueAtTime(vol * 0.85, t + Math.max(0.06, dur - 0.08)); g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.12);
  const lfo = c.createOscillator(), lg = c.createGain(); lfo.frequency.value = 5.5; lg.gain.setValueAtTime(0, t); lg.gain.linearRampToValueAtTime(dur > 0.4 ? 9 : 0, t + Math.min(dur, 0.5));
  lfo.connect(lg); lfo.start(t); lfo.stop(t + dur + 0.2);
  for (const det of [-9, 0, 8]) { const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = hz(m); o.detune.value = det; lg.connect(o.detune); o.connect(f); o.start(t); o.stop(t + dur + 0.2); }
  f.connect(g).connect(out);
}
function snareRoll(c, out, t0, t1, v0, v1) {
  const step = 1 / 22; for (let t = t0, i = 0; t < t1; t += step, i++) noiseHit(c, out, t, 'bandpass', 2400, 0.8, 0.002, v0 + (v1 - v0) * (t - t0) / (t1 - t0), 0.06, 40 + i);
}
function cymbal(c, out, t, vol) { noiseHit(c, out, t, 'highpass', 6500, 0.7, 0.004, vol, 1.6, 77); }
function timp(c, out, t, m, vol) { tone(c, out, 'sine', hz(m) * 1.5, hz(m), t, 0.004, vol, 0.9); noiseHit(c, out, t, 'lowpass', 300, 1, 0.003, vol * 0.5, 0.15, 5); }
// rising chime for perfect drops: each step of the combo climbs the major pentatonic
const PENTA = [76, 79, 81, 84, 86, 88, 91, 93, 96];
function chime(c, o, m) {
  tone(c, o, 'sine', hz(m), 0, 0, 0.004, 0.26, 0.9); tone(c, o, 'sine', hz(m) * 2.01, 0, 0, 0.004, 0.06, 0.45);
  tone(c, o, 'triangle', hz(m + 12), 0, 0.06, 0.004, 0.05, 0.4);
  noiseHit(c, o, 0.01, 'highpass', 7000, 1, 0.01, 0.08, 0.3, 3);
}
const RECIPES = {
  tap: [0.1, 44100, (c, o) => tone(c, o, 'sine', 990, 880, 0, 0.003, 0.14, 0.06)],
  drop: [0.35, 44100, (c, o) => { noiseHit(c, o, 0, 'bandpass', 900, 1.5, 0.02, 0.18, 0.22, 8); tone(c, o, 'sine', 520, 260, 0, 0.01, 0.08, 0.2); }],
  land: [0.4, 44100, (c, o) => { // a wooden thock
    noiseHit(c, o, 0, 'lowpass', 1400, 1, 0.002, 0.55, 0.09, 12);
    tone(c, o, 'sine', 210, 120, 0, 0.002, 0.6, 0.16); tone(c, o, 'triangle', 620, 420, 0, 0.002, 0.12, 0.05);
  }],
  slice: [0.45, 44100, (c, o) => {
    const n = noiseSrc(c, 0.4, 21), f = c.createBiquadFilter(), g = c.createGain(); f.type = 'bandpass'; f.Q.value = 3;
    f.frequency.setValueAtTime(5200, 0); f.frequency.exponentialRampToValueAtTime(1600, 0.18); envAt(g, 0, 0.006, 0.5, 0.2); n.connect(f).connect(g).connect(o); n.start(0);
    tone(c, o, 'triangle', 1900, 1300, 0, 0.002, 0.05, 0.12);
  }],
  jelly: [0.8, 44100, (c, o) => { // boing
    const os = c.createOscillator(), g = c.createGain(), lfo = c.createOscillator(), lg = c.createGain();
    os.type = 'sine'; os.frequency.setValueAtTime(150, 0); os.frequency.exponentialRampToValueAtTime(420, 0.08); os.frequency.exponentialRampToValueAtTime(240, 0.6);
    lfo.frequency.setValueAtTime(18, 0); lfo.frequency.linearRampToValueAtTime(7, 0.6); lg.gain.setValueAtTime(60, 0); lg.gain.exponentialRampToValueAtTime(2, 0.65);
    lfo.connect(lg).connect(os.frequency); envAt(g, 0, 0.008, 0.4, 0.65); os.connect(g).connect(o); os.start(0); lfo.start(0); os.stop(0.75); lfo.stop(0.75);
    noiseHit(c, o, 0, 'lowpass', 500, 1, 0.003, 0.25, 0.12, 31);
  }],
  anvil: [1.6, 44100, (c, o) => { // clang plus a heavy thud and crunch
    for (const [r, v, d] of [[1, 0.22, 1.2], [2.76, 0.12, 0.8], [5.4, 0.08, 0.5], [8.9, 0.05, 0.3], [3.9, 0.07, 0.6]]) tone(c, o, 'sine', 420 * r, 0, 0, 0.002, v, d);
    tone(c, o, 'sine', 95, 38, 0, 0.003, 0.6, 0.5);
    noiseHit(c, o, 0, 'lowpass', 900, 1, 0.003, 0.5, 0.35, 44); noiseHit(c, o, 0.03, 'bandpass', 1800, 0.6, 0.004, 0.25, 0.25, 45);
  }],
  grow: [0.9, 44100, (c, o) => { [84, 88, 91, 96].forEach((m, i) => tone(c, o, 'triangle', hz(m), 0, i * 0.05, 0.004, 0.1, 0.4)); noiseHit(c, o, 0, 'highpass', 8000, 1, 0.05, 0.06, 0.5, 9); }],
  fall: [1.5, 44100, (c, o) => { // slide whistle down, then a far-off thud
    const os = c.createOscillator(), g = c.createGain(); os.type = 'sine'; os.frequency.setValueAtTime(1300, 0); os.frequency.exponentialRampToValueAtTime(180, 0.95);
    envAt(g, 0, 0.03, 0.2, 0.95); os.connect(g).connect(o); os.start(0); os.stop(1.05);
    tone(c, o, 'sine', 110, 40, 1.0, 0.004, 0.5, 0.35); noiseHit(c, o, 1.0, 'lowpass', 600, 1, 0.003, 0.4, 0.3, 61);
  }],
  // a brass call with a drum roll, for every 25 blocks
  milestone: [2.6, 44100, (c, o) => {
    const bus = c.createGain(); bus.gain.value = 0.9; bus.connect(o);
    snareRoll(c, bus, 0, 0.55, 0.05, 0.22);
    [[0.58, 67, 0.12], [0.72, 67, 0.12], [0.86, 67, 0.12], [1.0, 72, 1.1]].forEach(([t, m, d]) => { brass(c, bus, m, t, d, 0.09); brass(c, bus, m - 12, t, d, 0.05); });
    [64, 67].forEach(m => brass(c, bus, m, 1.0, 1.1, 0.06));
    cymbal(c, bus, 1.0, 0.25); timp(c, bus, 1.0, 36, 0.5); timp(c, bus, 0.58, 43, 0.3);
  }],
  // the big victory theme for a new best score
  best: [5.2, 44100, (c, o) => {
    const bus = c.createGain(); bus.gain.value = 0.85; bus.connect(o);
    const q = 0.21; snareRoll(c, bus, 0, 0.6, 0.04, 0.2);
    const mel = [[0, 67, 0.15], [1, 67, 0.15], [2, 67, 0.15], [3, 72, 0.6], [6, 69, 0.15], [7, 71, 0.15], [8, 72, 0.6], [11, 71, 0.15], [12, 72, 1.6]];
    for (const [b, m, d] of mel) { const t = 0.62 + b * q; brass(c, bus, m, t, d, 0.085); brass(c, bus, m - 12, t, d, 0.045); }
    const har = [[3, [64, 60]], [8, [65, 69]], [12, [64, 67, 60]]];
    for (const [b, ms] of har) for (const m of ms) brass(c, bus, m, 0.62 + b * q, b === 12 ? 1.6 : 0.6, 0.04);
    for (const b of [0, 3, 6, 8, 11, 12]) timp(c, bus, 0.62 + b * q, b === 12 ? 36 : 43, b === 12 ? 0.6 : 0.35);
    cymbal(c, bus, 0.62 + 3 * q, 0.18); cymbal(c, bus, 0.62 + 12 * q, 0.3);
    [84, 88, 91, 96, 100].forEach((m, i) => tone(c, bus, 'sine', hz(m), 0, 0.62 + 12 * q + 0.1 + i * 0.07, 0.004, 0.08, 0.7));
  }],
  // bright toy-box music, 120 BPM, C - Am - F - G, two bars each: a 16 second loop (rendered 18 s; the tail fades into the head)
  music: [18, 32000, (c, o) => {
    const B = 0.5, LOOP = 16, END = 18;
    const bus = c.createGain(); bus.gain.value = 1.5; bus.connect(o);
    const echo = c.createDelay(1), fb = c.createGain(), wet = c.createGain(), damp = c.createBiquadFilter();
    echo.delayTime.value = 0.375; fb.gain.value = 0.3; wet.gain.value = 0.35; damp.type = 'lowpass'; damp.frequency.value = 3000;
    echo.connect(damp).connect(fb).connect(echo); damp.connect(wet).connect(bus);
    const chords = [[36, 60, 64, 67, 72, 76], [33, 57, 60, 64, 69, 72], [29, 57, 60, 65, 69, 72], [31, 55, 59, 62, 67, 71]];
    const at = t => chords[Math.floor((t % LOOP) / 4)];
    // bass: bouncy octaves on eighth notes
    for (let k = 0; k * B / 2 < END; k++) {
      const t = k * B / 2, m = at(t)[0] + (k % 2 ? 12 : 0), g = c.createGain(), os = c.createOscillator();
      os.type = 'triangle'; os.frequency.value = hz(m); envAt(g, t, 0.004, k % 2 ? 0.07 : 0.12, 0.2); os.connect(g).connect(bus); os.start(t); os.stop(t + 0.25);
    }
    // drums: kick on 1 and 3, clap on 2 and 4, hats on the eighths
    for (let b = 0; b * B < END; b++) {
      const t = b * B;
      if (b % 2 === 0) tone(c, bus, 'sine', 140, 45, t, 0.002, 0.3, 0.2); else noiseHit(c, bus, t, 'bandpass', 1500, 0.9, 0.003, 0.12, 0.12, 200 + b % 32);
      noiseHit(c, bus, t + B / 2, 'highpass', 8000, 1, 0.002, 0.05, 0.04, 300 + b % 64); noiseHit(c, bus, t, 'highpass', 8000, 1, 0.002, 0.035, 0.03, 400 + b % 64);
    }
    // marimba arpeggio on the off-beats
    const shape = [1, 2, 3, 4, 3, 2, 4, 5];
    for (let k = 0; k * B / 2 < END; k++) {
      if (k % 2 === 0) continue;
      const t = k * B / 2, m = at(t)[shape[k % 8]], g = c.createGain(), os = c.createOscillator(), os2 = c.createOscillator(), g2 = c.createGain();
      os.type = 'sine'; os2.type = 'sine'; os.frequency.value = hz(m); os2.frequency.value = hz(m) * 4; g2.gain.value = 0.25;
      envAt(g, t, 0.003, 0.07, 0.3); os.connect(g); os2.connect(g2).connect(g); g.connect(bus); g.connect(echo); os.start(t); os2.start(t); os.stop(t + 0.35); os2.stop(t + 0.35);
    }
    // whistly melody, same every pass
    const mel = [[0, 79], [1, 76], [1.5, 79], [2, 84], [4, 81], [5, 79], [5.5, 76], [6, 72], [8, 77], [9, 81], [9.5, 84], [10, 81], [12, 79], [13, 83], [13.5, 86], [14, 83], [15, 79]];
    for (let p = 0; p * LOOP < END; p++) for (const [beat, m] of mel) {
      const t = p * LOOP + beat * B; if (t >= END) continue;
      const g = c.createGain(), os = c.createOscillator(), lfo = c.createOscillator(), lg = c.createGain();
      os.type = 'triangle'; os.frequency.value = hz(m); lfo.frequency.value = 6; lg.gain.value = 6; lfo.connect(lg).connect(os.detune);
      envAt(g, t, 0.02, 0.045, 0.42); os.connect(g); g.connect(bus); g.connect(echo); os.start(t); lfo.start(t); os.stop(t + 0.5); lfo.stop(t + 0.5);
    }
  }, (c, buf) => {
    const sr = buf.sampleRate, L = 16 * sr, X = 2 * sr, src = buf.getChannelData(0), out = c.createBuffer(1, L, sr), d = out.getChannelData(0);
    for (let i = 0; i < L; i++) { if (i < X) { const a = i / X; d[i] = src[i] * a + src[L + i] * (1 - a); } else d[i] = src[i]; }
    return out;
  }],
};
PENTA.forEach((m, i) => { RECIPES['perfect' + i] = [1.0, 44100, (c, o) => chime(c, o, m)]; });
function wavBlob(buf) {
  const d = buf.getChannelData(0), n = d.length, sr = buf.sampleRate, ab = new ArrayBuffer(44 + n * 2), v = new DataView(ab);
  const w = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
  w(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); w(8, 'WAVE'); w(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, sr, true); v.setUint32(28, sr * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, n * 2, true);
  for (let i = 0; i < n; i++) { const s = Math.max(-1, Math.min(1, d[i])); v.setInt16(44 + i * 2, s * 32767, true); }
  return new Blob([ab], { type: 'audio/wav' });
}
function renderSounds() {
  if (!OAC) return;
  for (const [name, [dur, rate, make, post]] of Object.entries(RECIPES)) {
    try {
      const c = new OAC(1, Math.ceil(dur * rate), rate); make(c, c.destination);
      const p = c.startRendering();
      if (p && p.then) p.then(buf => {
        if (post) buf = post(c, buf);
        SND[name] = { buf, url: null }; try { SND[name].url = URL.createObjectURL(wavBlob(buf)); } catch (e) {}
        if (name === 'music') startMusic();
      }).catch(() => {});
    } catch (e) {}
  }
}
function live() { return ac && ac.state === 'running'; }
function play(name, vol) {
  if (!soundOn || !fxOn) return; const s = SND[name]; if (!s) return; vol = vol == null ? 1 : vol;
  if (live()) { try { const src = ac.createBufferSource(), g = ac.createGain(); src.buffer = s.buf; g.gain.value = vol; src.connect(g).connect(master); src.start(); } catch (e) {} return; }
  if (asleep || document.hidden) return;
  if (s.url) { try { const a = track(new Audio(s.url)); a.volume = Math.min(1, vol); const pr = a.play(); if (pr && pr.catch) pr.catch(() => {}); } catch (e) {} }
}
function startMusic() {
  if (!soundOn || !musicOn || musicHeld || asleep || !SND.music || document.hidden) return;
  if (live()) {
    if (musicSrc) return;
    if (musicEl) { kill(musicEl); musicEl = null; }
    try {
      musicGain = ac.createGain(); musicGain.gain.setValueAtTime(0.0001, ac.currentTime); musicGain.gain.exponentialRampToValueAtTime(MUSIC_VOL, ac.currentTime + 2);
      musicSrc = ac.createBufferSource(); musicSrc.buffer = SND.music.buf; musicSrc.loop = true; musicSrc.connect(musicGain).connect(master); musicSrc.start();
    } catch (e) { musicSrc = null; }
  } else if (!musicEl && SND.music.url) {
    try { const el = track(new Audio(SND.music.url)); el.loop = true; el.volume = MUSIC_VOL; musicEl = el; const pr = el.play(); if (pr && pr.catch) pr.catch(() => { if (musicEl === el) musicEl = null; }); } catch (e) { musicEl = null; }
  }
}
function stopMusic() {
  if (musicSrc) { try { musicSrc.stop(); } catch (e) {} musicSrc = null; }
  if (musicEl) { kill(musicEl); musicEl = null; }
}
// the victory theme plays on its own: the music steps aside, then comes back
function holdMusic(sec) { musicHeld = true; stopMusic(); clearTimeout(holdMusic.t); holdMusic.t = setTimeout(() => { musicHeld = false; if (!asleep) startMusic(); }, sec * 1000); }
function unlock() {
  if (document.hidden) return;
  asleep = false;
  if (AC) {
    try {
      if (!ac) {
        ac = new AC(); master = ac.createGain(); master.gain.value = 0.9;
        const comp = ac.createDynamicsCompressor(); master.connect(comp).connect(ac.destination);
        ac.onstatechange = () => { if (live() && !asleep) startMusic(); };
      }
      if (ac.state !== 'running') { const pr = ac.resume(); if (pr && pr.catch) pr.catch(() => {}); }
      const b = ac.createBuffer(1, 1, 22050), s = ac.createBufferSource(); s.buffer = b; s.connect(ac.destination); s.start(0);
    } catch (e) {}
  }
  startMusic();
}
for (const ev of ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown']) addEventListener(ev, unlock, { capture: true, passive: true });
addEventListener('click', e => { const b = e.target && e.target.closest && e.target.closest('button'); if (b && b.id !== 'snd') play('tap', 0.7); }, true);
// leaving the page (app switch, tab hidden, browser closed) silences everything;
// the sound comes back on the next tap, never by itself
function hush() {
  asleep = true; clearTimeout(holdMusic.t); musicHeld = false; stopMusic();
  for (const a of [...ELS]) kill(a);
  if (ac && ac.state === 'running') { try { const pr = ac.suspend(); if (pr && pr.catch) pr.catch(() => {}); } catch (e) {} }
  const ms = navigator.mediaSession; if (ms) { try { ms.metadata = null; ms.playbackState = 'none'; } catch (e) {} }
}
document.addEventListener('visibilitychange', () => { if (document.hidden) hush(); });
addEventListener('pagehide', hush);
addEventListener('blur', hush);
addEventListener('freeze', hush);
renderSounds();
