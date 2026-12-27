// All sound is synthesised in the browser; there are no audio files.
let ctx, master, engine, engine2, engineFilter, engineGain, bed, bedGain, skidGain, rainGain, rainFilter, murmurGain, noiseBuffer, clack = 0, ambient = 2, rainLevel = 0;

export function startAudio() {
  if (ctx) return ctx.resume();
  ctx = new AudioContext();
  const squash = ctx.createDynamicsCompressor(); // keeps crashes loud without clipping
  squash.connect(ctx.destination);
  master = ctx.createGain();
  master.gain.value = 0.6;
  master.connect(squash);

  engineFilter = ctx.createBiquadFilter();
  engineFilter.type = 'lowpass';
  engineGain = ctx.createGain();
  engineGain.gain.value = 0;
  engineFilter.connect(engineGain).connect(master);
  engine = ctx.createOscillator();
  engine.type = 'sawtooth';
  engine2 = ctx.createOscillator();
  engine2.type = 'square';
  engine.connect(engineFilter);
  engine2.connect(engineFilter);
  engine.start();
  engine2.start();

  noiseBuffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const data = noiseBuffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  const loop = (type, frequency, gain, q = 1) => {
    const src = ctx.createBufferSource(), filter = ctx.createBiquadFilter(), g = ctx.createGain();
    src.buffer = noiseBuffer;
    src.loop = true;
    filter.type = type;
    filter.frequency.value = frequency;
    filter.Q.value = q;
    g.gain.value = gain;
    src.connect(filter).connect(g).connect(master);
    src.start();
    return [filter, g];
  };
  [bed, bedGain] = loop('lowpass', 500, 0.03);
  [, skidGain] = loop('bandpass', 1900, 0, 7);
  [rainFilter, rainGain] = loop('bandpass', 2600, 0, 0.45); // monsoon hiss, faded in updateAudio
  [, murmurGain] = loop('lowpass', 380, 0, 0.7); // market crowd bed
}

export const setMuted = (muted) => master && (master.gain.value = muted ? 0 : 0.6);

function tone(freq, at, dur, type = 'square', vol = 0.12, slideTo) {
  if (!ctx) return;
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type;
  const t = ctx.currentTime + at;
  o.frequency.setValueAtTime(freq, t);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(master);
  o.start(t);
  o.stop(t + dur + 0.05);
}

function burst(at, dur, type, freq, vol, q = 0.8) {
  if (!ctx) return;
  const src = ctx.createBufferSource(), filter = ctx.createBiquadFilter(), g = ctx.createGain();
  src.buffer = noiseBuffer;
  filter.type = type;
  filter.frequency.value = freq;
  filter.Q.value = q;
  const t = ctx.currentTime + at;
  g.gain.setValueAtTime(Math.max(0.0002, vol), t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(filter).connect(g).connect(master);
  src.start(t, Math.random());
  src.stop(t + dur + 0.02);
}

// thud, crunching metal, then glass, scaled by how hard the hit was
export function crashSound(speed) {
  const k = Math.min(1, speed / 25);
  tone(120, 0, 0.25 + k * 0.4, 'sine', 0.35 + k * 0.6, 32);
  burst(0, 0.12, 'lowpass', 900, 0.4 + k * 0.7);
  burst(0.02, 0.25 + k * 0.45, 'bandpass', 1500, 0.2 + k * 0.6, 1.2);
  if (k > 0.2) {
    for (let i = 0; i < 4 + k * 9; i++) {
      const at = 0.04 + Math.random() * 0.45 * k;
      burst(at, 0.06, 'bandpass', 700 + Math.random() * 2500, 0.3 * k, 9);
      tone(280 + Math.random() * 900, at, 0.12 + Math.random() * 0.2, 'triangle', 0.09 * k);
    }
  }
  if (k > 0.45) {
    for (let i = 0; i < 14; i++) tone(2800 + Math.random() * 4200, 0.08 + Math.random() * 0.7, 0.05 + Math.random() * 0.14, 'sine', 0.06);
    burst(0.1, 0.8, 'highpass', 5200, 0.2);
  }
}

// Horns with a throat, not a buzzer: a soft fundamental plus its fifth,
// a tiny pitch sag as the button is released, and the double peep-peep
// every Surti auto and scooter actually makes.
export function horn(mode, volume = 1) {
  const f = { bicycle: 1900, scooter: 540, auto: 410, car: 340, bus: 215, boat: 180, walk: 700 }[mode] || 400;
  const v = 0.11 * volume;
  if (mode === 'bicycle') { // a cycle bell: two bright dings
    for (const at of [0, 0.16]) { tone(f, at, 0.35, 'sine', v); tone(f * 1.5, at, 0.22, 'sine', v * 0.4); }
    return;
  }
  const peep = (at, dur) => {
    tone(f, at, dur, 'triangle', v, f * 0.94);
    tone(f * 1.5, at, dur, 'sine', v * 0.45, f * 1.41);
    if (mode === 'bus' || mode === 'boat') tone(f * 0.75, at, dur, 'triangle', v * 0.7, f * 0.71); // air-horn chord
  };
  if (mode === 'auto' || mode === 'scooter') { peep(0, 0.13); peep(0.19, 0.2); }
  else peep(0, mode === 'bus' ? 0.5 : 0.32);
}
// A person, not a siren: two syllables with a wobble, "arre—bhai!"
export const shout = () => {
  tone(430, 0, 0.11, 'triangle', 0.09, 610);
  tone(860, 0, 0.11, 'sine', 0.03, 1220);
  tone(620, 0.14, 0.2, 'triangle', 0.08, 340);
  tone(1240, 0.14, 0.16, 'sine', 0.025, 680);
};
export const chime = () => [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.11, 0.45, 'sine', 0.18));
export const sparkle = (big) => (big ? [1568, 2093, 2637, 3136] : [1760, 2637]).forEach((f, i) => tone(f, i * 0.06, 0.18, 'sine', 0.14));
export const trainHorn = () => [311, 370, 466].forEach((f) => tone(f, 0, 1.8, 'sawtooth', 0.06));

export function updateAudio(kind, speed, dt, { skid = false, night = false, rain = 0, market = 0 } = {}) {
  if (!ctx) return;
  const s = Math.abs(speed), now = ctx.currentTime;
  const motor = { scooter: 62, auto: 38, car: 48, boat: 32, engine: 36 }[kind];
  // fake gearbox: the pitch climbs and drops back at each gear change
  const gear = Math.min(3, Math.floor(s / 8));
  const revs = kind === 'boat' ? s * 3 : (s - gear * 8) * 7 + gear * 14;
  const f = (motor || 50) + revs;
  engine.frequency.setTargetAtTime(f, now, 0.06);
  engine2.frequency.setTargetAtTime(f * (kind === 'auto' ? 1.51 : 0.502), now, 0.06);
  engineFilter.frequency.setTargetAtTime(300 + s * 40, now, 0.1);
  // the putt-putt of a two-stroke at low revs, smoothing out as speed climbs;
  // a little human unevenness so it never sounds like a held synth note
  const putt = kind === 'auto' || kind === 'scooter'
    ? 1 - Math.max(0, 0.38 - s * 0.02) * (0.5 + 0.5 * Math.sin(now * (14 + s * 2.4)))
    : 1 + Math.sin(now * 7.3) * 0.03;
  engineGain.gain.setTargetAtTime(motor ? (0.045 + Math.min(s, 30) * 0.0016) * putt : 0, now, 0.03);
  skidGain.gain.setTargetAtTime(skid ? 0.22 : 0, now, 0.05);
  // monsoon: hiss that swells and eases like gusts, patter riding on top
  rainLevel += (rain - rainLevel) * Math.min(1, dt * 0.7);
  const gust = 0.82 + 0.18 * Math.sin(now * 0.6) * Math.sin(now * 0.23 + 1.7);
  rainGain.gain.setTargetAtTime(rainLevel * 0.16 * gust, now, 0.25);
  rainFilter.frequency.setTargetAtTime(2300 + 500 * Math.sin(now * 0.4), now, 0.4);
  if (rainLevel > 0.25 && Math.random() < dt * 7) burst(0, 0.05, 'highpass', 4200, 0.03 * rainLevel, 2);
  // textile-market crowd: a warm murmur that breathes, louder in the lanes
  murmurGain.gain.setTargetAtTime(market * 0.055 * (0.8 + 0.2 * Math.sin(now * 0.9)), now, 0.3);
  const jet = kind === 'jet';
  bed.frequency.setTargetAtTime(jet ? 1400 : kind === 'rail' ? 700 : 300 + s * 45, now, 0.2); // wind
  bedGain.gain.setTargetAtTime(jet ? 0.22 : kind === 'rail' ? 0.1 : 0.025 + s * 0.0035, now, 0.2);
  if (kind === 'rail' && (clack -= dt) <= 0) {
    clack = 0.55;
    tone(90, 0, 0.07, 'square', 0.1);
    tone(75, 0.13, 0.07, 'square', 0.08);
  }
  // city life: far-off horns, birds by day, crickets at night
  if (!jet && kind !== 'rail' && (ambient -= dt) <= 0) {
    ambient = 1 + Math.random() * 3.5;
    const roll = Math.random();
    if (market > 0.35 && roll < 0.3) { // a vendor calling out over the crowd, cloth snapping open
      const base = 520 + Math.random() * 220;
      tone(base, 0, 0.16, 'triangle', 0.045 * market, base * 1.35);
      tone(base * 1.2, 0.2, 0.22, 'triangle', 0.04 * market, base * 0.9);
      burst(0.45, 0.14, 'bandpass', 1600, 0.03 * market, 1.1);
    }
    else if (roll < 0.36) horn(['car', 'auto', 'scooter', 'bus'][(Math.random() * 4) | 0], 0.18);
    else if (roll < 0.42 && !night) { // a temple bell somewhere down the lane
      for (const [f, v] of [[660, 0.05], [990, 0.03], [1320, 0.018]]) tone(f, 0, 1.6, 'sine', v);
      tone(660, 0.55, 1.4, 'sine', 0.035);
    }
    else if (roll < 0.5) { // a chai stall: the hiss of the kettle, a glass set down
      burst(0, 0.9, 'bandpass', 5200, 0.028, 0.6);
      tone(2100, 0.75, 0.18, 'sine', 0.02);
      tone(3150, 0.75, 0.1, 'sine', 0.012);
    }
    else if (roll < 0.57) { // an auto putters past, pitch rising then falling away
      for (let i = 0; i < 9; i++) tone(150 + Math.sin((i / 8) * Math.PI) * 55, i * 0.11, 0.09, 'triangle', 0.035);
    }
    else if (roll < 0.63 && !night) horn('bicycle', 0.35); // a cycle bell behind you
    else if (night) for (let i = 0; i < 6; i++) tone(4200, i * 0.07, 0.03, 'sine', 0.025);
    else for (let i = 0; i < 3; i++) tone(2400 + Math.random() * 900, i * 0.13, 0.08, 'sine', 0.035, 3400);
  }
}
