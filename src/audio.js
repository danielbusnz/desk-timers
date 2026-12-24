let ctx, noise; export const audio = { on: true };
function ac() {
  if (!ctx) { ctx = new (window.AudioContext || window.webkitAudioContext)(); noise = ctx.createBuffer(1, ctx.sampleRate * 0.4, ctx.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}
export const unlock = () => { try { ac(); } catch {} };
function burst(freq, q, dur, vol, type = 'bandpass') {
  if (!audio.on) return; const c = ac(), t = c.currentTime, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
  s.buffer = noise; f.type = type; f.frequency.value = freq; f.Q.value = q; g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(f).connect(g).connect(c.destination); s.start(t, Math.random() * 0.2, dur + 0.02);
}
function tone(freq, at, dur, vol, type = 'sine', to = freq) {
  if (!audio.on) return; const c = ac(), t = c.currentTime + at, o = c.createOscillator(), g = c.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t); o.frequency.exponentialRampToValueAtTime(to, t + dur); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(c.destination); o.start(t); o.stop(t + dur + 0.05);
}
export const sfx = {
  detent() { burst(3800 + Math.random() * 500, 3, 0.022, 0.35); tone(1500, 0, 0.018, 0.03, 'triangle'); },
  press() { burst(2100, 2, 0.03, 0.45); tone(260, 0, 0.04, 0.09, 'sine', 150); },
  release() { burst(3000, 2.5, 0.02, 0.22); },
  thud(v = 1) { tone(130, 0, 0.13, 0.32 * v, 'sine', 52); burst(420, 0.8, 0.07, 0.35 * v, 'lowpass'); },
  tap(v = 1) { burst(900, 0.9, 0.035, 0.22 * v, 'lowpass'); tone(190, 0, 0.05, 0.08 * v, 'sine', 90); },
  chime() { [[784, 0], [1047, 0.2], [1319, 0.4], [1568, 0.75]].forEach(([f, t]) => { tone(f, t, 1.7, 0.13); tone(f * 2.76, t, 0.5, 0.02); }); },
  tones() { for (let k = 0; k < 2; k++) [[880, 0], [1109, 0.16], [1319, 0.32]].forEach(([f, t]) => tone(f, t + k * 0.9, 0.7, 0.13, 'triangle')); },
  buzz() { for (let k = 0; k < 3; k++) tone(92, k * 0.34, 0.24, 0.12, 'sawtooth', 88); },
};
