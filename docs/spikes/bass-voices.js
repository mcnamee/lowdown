// Throwaway: three bass voices with one interface. Every sound is booked on the audio clock.
//
// A note is { at, length, midi, muted?, level?, moves? }. `at` and `length` are seconds.
// `moves` are what the fretting hand does with no new pluck: { after, midi, how: 'slide' | 'hammer', takes? }.
// A slide glides for `takes` seconds and arrives at `after`, so it lands in time. A hammer jumps at `after`.

const hz = (midi) => 440 * 2 ** ((midi - 69) / 12);
const DAMP = 0.012; // The string stops this quickly (time constant), about 60 ms to silence.
const SLIDE = 0.09;

let noise;
function noiseBuffer(ctx) {
  if (noise?.sampleRate === ctx.sampleRate) return noise;
  noise = ctx.createBuffer(1, ctx.sampleRate / 5, ctx.sampleRate);
  const data = noise.getChannelData(0);
  let seed = 7;
  for (let i = 0; i < data.length; i++) data[i] = (((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1);
  return noise;
}

function gainAt(ctx, out, value) {
  const node = ctx.createGain();
  node.gain.value = value;
  node.connect(out);
  return node;
}

/** The finger or pick on the string. */
function click(ctx, out, at, level, frequency = 1800) {
  const source = ctx.createBufferSource();
  source.buffer = noiseBuffer(ctx);
  const band = ctx.createBiquadFilter();
  band.type = 'bandpass';
  band.frequency.value = frequency;
  band.Q.value = 0.8;
  const gain = gainAt(ctx, out, 0);
  gain.gain.setValueAtTime(level, at);
  gain.gain.setTargetAtTime(0, at + 0.002, 0.006);
  source.connect(band).connect(gain);
  source.start(at);
  source.stop(at + 0.06);
}

/** Pitch of a sound that can slide and jump: `set` and `ramp` act on the frequency or speed. */
function movePitch(param, note, base) {
  param.setValueAtTime(base(note.midi), note.at);
  let now = note.midi;
  for (const { after, midi, how, takes = SLIDE } of note.moves ?? []) {
    const t = note.at + after;
    param.setValueAtTime(base(now), how === 'slide' ? t - takes : t - 0.004);
    param.exponentialRampToValueAtTime(base(midi), t);
    now = midi;
  }
}

/** Loudness of a plucked string: quick start, slow fade, a lift at each hammer, damped at the end. */
function shape(param, note, level, fade) {
  const { at, length } = note;
  param.setValueAtTime(0, at);
  param.linearRampToValueAtTime(level, at + 0.004);
  param.setTargetAtTime(0, at + 0.004, fade);
  let peak = level, from = 0.004;
  for (const { after, how } of note.moves ?? []) {
    if (how !== 'hammer') continue;
    const now = peak * Math.exp(-(after - from) / fade);
    peak = Math.max(now, level * 0.55);
    from = after + 0.006;
    param.setValueAtTime(now, at + after);
    param.linearRampToValueAtTime(peak, at + from);
    param.setTargetAtTime(0, at + from, fade);
  }
  param.setTargetAtTime(0, at + Math.max(length, from + 0.01), DAMP);
}
const end = (note) => note.at + note.length + 0.12;

/** A muted note: a short thud with a hint of where the hand is. The same for each voice but for its tone. */
function muted(ctx, out, note, level) {
  const source = ctx.createOscillator();
  source.type = 'sawtooth';
  source.frequency.value = hz(note.midi);
  const low = ctx.createBiquadFilter();
  low.type = 'bandpass';
  low.frequency.value = 420;
  const gain = gainAt(ctx, out, 0);
  gain.gain.setValueAtTime(level * 0.8, note.at);
  gain.gain.setTargetAtTime(0, note.at + 0.004, 0.014);
  source.connect(low).connect(gain);
  source.start(note.at);
  source.stop(note.at + 0.15);
  click(ctx, out, note.at, level * 2, 900);
}

/** A soft-clipping curve. */
const curves = new Map();
function drive(amount) {
  if (!curves.has(amount)) {
    curves.set(amount, Float32Array.from({ length: 1025 }, (_, i) => Math.tanh((i / 512 - 1) * amount) / Math.tanh(amount)));
  }
  return curves.get(amount);
}

/** 1. Synth: a saw wave through a closing filter, then soft clipping. All live nodes. */
const synth = {
  name: 'Synth',
  prepare() {},
  play(ctx, out, note) {
    const level = note.level ?? 1;
    if (note.muted) return muted(ctx, out, note, 0.3 * level);
    const saw = ctx.createOscillator();
    saw.type = 'sawtooth';
    movePitch(saw.frequency, note, hz);
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.Q.value = 2;
    const cutoff = (t, from) => {
      filter.frequency.setValueAtTime(from, t);
      filter.frequency.setTargetAtTime(650, t, 0.12);
    };
    cutoff(note.at, 2600);
    for (const m of note.moves ?? []) if (m.how === 'hammer') cutoff(note.at + m.after, 1500);
    const clip = ctx.createWaveShaper();
    clip.curve = drive(2.5);
    const gain = gainAt(ctx, out, 0);
    shape(gain.gain, note, 0.24 * level, 0.9);
    saw.connect(filter).connect(clip).connect(gain);
    saw.start(note.at);
    saw.stop(end(note));
  },
};

/**
 * How strong each harmonic is, by where it falls and not by its number. So every note, low or high, is
 * strongest at 250 to 1200 Hz, where a phone speaker works, and still has its low end for headphones.
 * The phases are the best of 60 tries at keeping the peak down, so it can be loud without clipping.
 */
const tones = new Map();
function tone(midi, wide) {
  const key = `${midi}${wide}`;
  if (tones.has(key)) return tones.get(key);
  const f = hz(midi);
  const count = Math.min(64, Math.floor(6000 / f));
  const sizes = Array.from({ length: count }, (_, i) => {
    const at = (i + 1) * f;
    const low = 0.55 / (1 + (at / 180) ** 2);
    const middle = Math.exp(-((Math.log2(at / 520) / (wide ? 1.25 : 0.9)) ** 2)) * (wide ? 1 : 0.75);
    return (low + middle) / Math.sqrt(i + 1);
  });
  const power = Math.sqrt(sizes.reduce((sum, a) => sum + a * a, 0) / 2);
  let seed = 5, best = { peak: Infinity };
  for (let go = 0; go < 60; go++) {
    const phases = sizes.map(() => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 * Math.PI);
    let peak = 0;
    for (let i = 0; i < 256; i++) {
      let x = 0;
      for (let n = 0; n < count; n++) x += sizes[n] * Math.sin((2 * Math.PI * (n + 1) * i) / 256 + phases[n]);
      peak = Math.max(peak, Math.abs(x));
    }
    if (peak < best.peak) best = { peak, phases };
  }
  const made = sizes.map((a, n) => ({ size: a / power, phase: best.phases[n] }));
  tones.set(key, made);
  return made;
}

/** 2. String: a plucked string worked out sample by sample into a buffer, like the drums. */
const strings = new Map();
function stringSamples(midi, rate, seconds = 3) {
  const f = hz(midi);
  // Half a sample is the averaging filter's own delay. The rest is a whole delay and an all-pass.
  const period = rate / f - 0.5;
  let whole = Math.floor(period);
  let part = period - whole;
  if (part < 0.3) (part += 1), whole--;
  const tune = (1 - part) / (1 + part);
  const line = new Float32Array(whole);
  // Start from one turn of the tone below, not from noise, so each note has the same character.
  for (let i = 0; i < whole; i++) {
    tone(midi, true).forEach(({ size, phase }, n) => (line[i] += size * Math.sin((2 * Math.PI * (n + 1) * i) / whole + phase)));
  }
  const out = new Float32Array(Math.round(rate * seconds));
  const keep = 0.001 ** (1 / (f * 4.5)); // 4.5 seconds to fade away.
  let last = 0, allIn = 0, allOut = 0;
  for (let i = 0, p = 0; i < out.length; i++, p = (p + 1) % whole) {
    const x = line[p];
    out[i] = x;
    const soft = keep * 0.5 * (x + last);
    last = x;
    allOut = tune * soft + allIn - tune * allOut;
    allIn = soft;
    line[p] = allOut;
  }
  for (let i = 0; i < out.length; i++) out[i] = Math.tanh(out[i] * 0.42);
  return out;
}
const string = {
  name: 'String',
  prepare(ctx, midis) {
    for (const midi of midis) {
      const key = `${midi}@${ctx.sampleRate}`;
      if (strings.has(key)) continue;
      const samples = stringSamples(midi, ctx.sampleRate);
      const buffer = ctx.createBuffer(1, samples.length, ctx.sampleRate);
      buffer.copyToChannel(samples, 0);
      strings.set(key, buffer);
    }
  },
  play(ctx, out, note) {
    const level = note.level ?? 1;
    if (note.muted) return muted(ctx, out, note, 0.5 * level);
    // A hammer is a new string sound with the pluck skipped, joined on with a short cross-fade.
    const parts = [{ from: 0, midi: note.midi, moves: [] }];
    for (const m of note.moves ?? []) {
      if (m.how === 'hammer') parts.push({ from: m.after, midi: m.midi, moves: [] });
      else parts.at(-1).moves.push({ ...m, after: m.after - parts.at(-1).from });
    }
    parts.forEach((part, i) => {
      const at = note.at + part.from;
      const until = parts[i + 1] ? note.at + parts[i + 1].from : note.at + note.length;
      const source = ctx.createBufferSource();
      this.prepare(ctx, [part.midi]);
      source.buffer = strings.get(`${part.midi}@${ctx.sampleRate}`);
      movePitch(source.playbackRate, { ...part, at }, (midi) => hz(midi) / hz(part.midi));
      const gain = gainAt(ctx, out, 0);
      const loud = 0.4 * level * (i ? 0.7 : 1);
      gain.gain.setValueAtTime(0, at);
      gain.gain.linearRampToValueAtTime(loud, at + (i ? 0.006 : 0.001));
      gain.gain.setTargetAtTime(0, Math.max(until, at + 0.02), parts[i + 1] ? 0.004 : DAMP);
      source.connect(gain);
      if (!i) click(ctx, out, at, 0.12 * level);
      source.start(at, i ? 0.05 : 0);
      source.stop(until + 0.12);
    });
  },
};

/** 3. Growl: the same tone from two live oscillators. A bright one fades quickly over a darker one. */
const waves = new WeakMap();
function wave(ctx, midi, dark) {
  if (!waves.has(ctx)) waves.set(ctx, new Map());
  const made = waves.get(ctx);
  const key = `${midi}${dark}`;
  if (!made.has(key)) {
    // The same phases for both, so they add up and never cancel.
    const wide = tone(midi, true);
    const imag = new Float32Array(wide.length + 1), real = new Float32Array(wide.length + 1);
    tone(midi, !dark).forEach(({ size }, i) => {
      real[i + 1] = size * Math.sin(wide[i].phase);
      imag[i + 1] = size * Math.cos(wide[i].phase);
    });
    made.set(key, ctx.createPeriodicWave(real, imag, { disableNormalization: true }));
  }
  return made.get(key);
}
const growl = {
  name: 'Growl',
  prepare(ctx, midis) {
    for (const midi of midis) wave(ctx, midi, true), wave(ctx, midi, false);
  },
  play(ctx, out, note) {
    const level = note.level ?? 1;
    if (note.muted) return muted(ctx, out, note, 0.5 * level);
    for (const [dark, loud, fade] of [[true, 0.1, 1.1], [false, 0.08, 0.22]]) {
      const osc = ctx.createOscillator();
      osc.setPeriodicWave(wave(ctx, note.midi, dark));
      movePitch(osc.frequency, note, hz);
      const gain = gainAt(ctx, out, 0);
      shape(gain.gain, note, loud * level, fade);
      osc.connect(gain);
      osc.start(note.at);
      osc.stop(end(note));
    }
    click(ctx, out, note.at, 0.12 * level);
  },
};

const VOICES = { synth, string, growl };

// The test phrase, only to hear every kind of note. Not a lick, and not for the app.
// [sixteenth, length in sixteenths, string, fret, extra]
const OPEN = [28, 33, 38, 43];
const PHRASE = [
  [0, 3, 0, 3], [3, 1, 0, 3, { muted: true }], [4, 2, 1, 2], [6, 2, 1, 3, { moves: [{ after: 1, to: 5, how: 'hammer' }] }],
  [8, 1, 0, 3, { muted: true }], [9, 1, 0, 3, { muted: true }], [10, 4, 1, 5, { moves: [{ after: 2, to: 10, how: 'slide' }] }], [14, 2, 2, 5],
  [16, 6, 0, 0], [22, 1, 1, 0, { muted: true }], [23, 1, 1, 2], [24, 2, 2, 2, { moves: [{ after: 1, to: 4, how: 'hammer' }] }],
  [26, 2, 3, 12], [28, 4, 3, 14],
];
function phraseNotes(tempo, zero = 0) {
  const step = 15 / tempo;
  return PHRASE.map(([slot, length, on, fret, extra = {}]) => ({
    at: zero + slot * step,
    length: length * step * 0.94,
    midi: OPEN[on] + fret,
    muted: extra.muted,
    moves: extra.moves?.map((m) => ({ after: m.after * step, midi: OPEN[on] + m.to, how: m.how })),
  }));
}

/** The app's drums peak at almost full volume alone, so with a bass they need turning down. */
const DRUM_LEVEL = 0.65;
