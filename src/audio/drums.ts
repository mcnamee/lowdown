import { seededRandom } from '../music/random.ts';

export type Drum = 'kick' | 'snare' | 'hat';
export const DRUMS: readonly Drum[] = ['kick', 'snare', 'hat'];

function render(sampleRate: number, seconds: number, wave: (t: number) => number): Float32Array<ArrayBuffer> {
  const samples = new Float32Array(Math.round(seconds * sampleRate));
  const fade = 0.005;
  for (let i = 0; i < samples.length; i++) {
    const t = i / sampleRate;
    // A short fade at the end stops a click.
    samples[i] = wave(t) * Math.min(1, (seconds - t) / fade);
  }
  return samples;
}

/** White noise with the low end taken out twice, for the snare wires and the hi-hat. */
function brightNoise(cutoff: number, sampleRate: number): () => number {
  const random = seededRandom(7);
  const keep = 1 / (1 + (2 * Math.PI * cutoff) / sampleRate);
  let lastIn = 0;
  let once = 0;
  let twice = 0;
  return () => {
    const x = random() * 2 - 1;
    const y = keep * (once + x - lastIn);
    twice = keep * (twice + y - once);
    lastIn = x;
    once = y;
    return twice;
  };
}

/** Synthesised drum hits, so there are no sound files to load. */
export function drumSamples(drum: Drum, sampleRate: number): Float32Array<ArrayBuffer> {
  const { exp, sin, PI } = Math;
  switch (drum) {
    case 'kick': {
      // Falls from 160 Hz to 50 Hz. The knock and the octave help on a phone speaker.
      const knock = brightNoise(1500, sampleRate);
      return render(sampleRate, 0.32, (t) => {
        const phase = 2 * PI * (50 * t + (110 / 32) * (1 - exp(-32 * t)));
        return (0.55 * sin(phase) + 0.18 * sin(2 * phase)) * exp(-11 * t) + 0.24 * knock() * exp(-220 * t);
      });
    }
    case 'snare': {
      const wires = brightNoise(1200, sampleRate);
      return render(sampleRate, 0.2, (t) => 0.25 * sin(2 * PI * 190 * t) * exp(-28 * t) + 0.42 * wires() * exp(-20 * t));
    }
    case 'hat': {
      const sizzle = brightNoise(7000, sampleRate);
      return render(sampleRate, 0.06, (t) => 0.36 * sizzle() * exp(-70 * t));
    }
  }
}
