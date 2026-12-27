// All sound is synthesised in the browser; there are no audio files.
let ctx, master, engine, engineGain, noise, noiseGain, noiseFilter, clack = 0;

export function startAudio() {
  if (ctx) return ctx.resume();
  ctx = new AudioContext();
  master = ctx.createGain();
  master.gain.value = 0.5;
  master.connect(ctx.destination);
  engine = ctx.createOscillator();
  engine.type = 'sawtooth';
  const low = ctx.createBiquadFilter();
  low.type = 'lowpass';
  low.frequency.value = 420;
  engineGain = ctx.createGain();
  engineGain.gain.value = 0;
  engine.connect(low).connect(engineGain).connect(master);
  engine.start();
  const buf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  noise = ctx.createBufferSource();
  noise.buffer = buf;
  noise.loop = true;
  noiseFilter = ctx.createBiquadFilter();
  noiseFilter.type = 'lowpass';
  noiseFilter.frequency.value = 500;
  noiseGain = ctx.createGain();
  noiseGain.gain.value = 0.03;
  noise.connect(noiseFilter).connect(noiseGain).connect(master);
  noise.start();
}

export const setMuted = (muted) => master && (master.gain.value = muted ? 0 : 0.5);

function tone(freq, at, dur, type = 'square', vol = 0.12) {
  if (!ctx) return;
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type;
  o.frequency.value = freq;
  const t = ctx.currentTime + at;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.02);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(master);
  o.start(t);
  o.stop(t + dur + 0.05);
}

export function horn(mode) {
  const f = { bicycle: 1900, scooter: 520, auto: 390, car: 330, boat: 180, walk: 700 }[mode] || 400;
  tone(f, 0, 0.18);
  tone(f * 1.26, 0.22, 0.25);
}
export const chime = () => [523, 659, 784].forEach((f, i) => tone(f, i * 0.14, 0.4, 'sine', 0.2));
export const trainHorn = () => [311, 370].forEach((f) => tone(f, 0, 1.6, 'sawtooth', 0.07));

export function updateAudio(kind, speed, dt) {
  if (!ctx) return;
  const s = Math.abs(speed);
  const motor = { scooter: 70, auto: 48, car: 55, boat: 36, engine: 42 }[kind];
  engine.frequency.setTargetAtTime((motor || 50) + s * 5, ctx.currentTime, 0.1);
  engineGain.gain.setTargetAtTime(motor ? 0.05 + Math.min(s, 25) * 0.002 : 0, ctx.currentTime, 0.1);
  const jet = kind === 'jet';
  noiseFilter.frequency.setTargetAtTime(jet ? 1400 : kind === 'rail' ? 700 : 350 + s * 20, ctx.currentTime, 0.2);
  noiseGain.gain.setTargetAtTime(jet ? 0.22 : kind === 'rail' ? 0.1 : 0.025 + s * 0.002, ctx.currentTime, 0.2);
  if (kind === 'rail' && (clack -= dt) <= 0) {
    clack = 0.55;
    tone(90, 0, 0.07, 'square', 0.1);
    tone(75, 0.13, 0.07, 'square', 0.08);
  }
}
