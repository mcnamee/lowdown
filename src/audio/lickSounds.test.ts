import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { curriculum as c } from '../data/curriculum.ts';
import { licks } from '../data/licks.ts';
import { lickLine } from '../music/lick.ts';
import { ATTACK, download, findClick, HIGHEST, KitLoader, LOWEST, makeKit, type Kit } from './kit.ts';
import index from './kit/index.json';
import { playSound, soundsAt, swung, type DeadNote, type DrumHit, type LickSound, type Tone } from './lickSounds.ts';

const ZERO = 10;
const lickNamed = (name: string) => licks.find((l) => l.name === name)!;
interface Options {
  bar?: number | null;
  bass?: boolean;
  tempo?: number;
  rounds?: number;
  from?: number;
}
/** Everything a go books, count-in and all. */
function go(name: string, { bar = null, bass = true, tempo = 60, rounds = 1, from = 0 }: Options = {}) {
  const line = lickLine(c, lickNamed(name), 'D', { bar, bass });
  const slots = line.slots * rounds;
  const sounds: LickSound[] = [];
  for (let slot = from - 16; slot < slots; slot++) sounds.push(...soundsAt(line, slot, { from, slots, tempo, zero: ZERO }));
  const st = 15 / tempo;
  return {
    line,
    st,
    sounds,
    drums: (drum: DrumHit['drum']) => sounds.filter((s): s is DrumHit => s.kind === 'drum' && s.drum === drum && s.at >= ZERO + from * st),
    tones: sounds.filter((s): s is Tone => s.kind === 'tone'),
    dead: sounds.filter((s): s is DeadNote => s.kind === 'dead'),
    /** In sixteenths from the start. */
    slot: (at: number) => (at - ZERO) / st,
  };
}

describe('swing and late', () => {
  it('moves only the e and the a', () => {
    expect([0, 1, 2, 3, 4].map((n) => swung(n, 50))).toEqual([0, 1, 2, 3, 4]);
    expect([0, 1, 2, 3, 4, -1, -2].map((n) => Number(swung(n, 60).toFixed(6)))).toEqual([0, 1.2, 2, 3.2, 4, -0.8, -2]);
    // At two thirds, the "e" is two of three parts of the way: a full shuffle.
    expect(swung(1, 200 / 3) / 2).toBeCloseTo(2 / 3, 9);
  });

  it.each(licks)('$name: drums swing on the grid, and only the bass is late', (lick) => {
    const rounds = 3;
    const { line, sounds, st } = go(lick.name, { rounds, tempo: lick.targetTempo });
    const time = (slot: number) => ZERO + (slot + (slot % 2 ? lick.swing / 50 - 1 : 0)) * st;
    const every = (slots: readonly number[]) => Array.from({ length: rounds }, (_, r) => slots.map((s) => time(r * line.slots + s))).flat();
    const close = (got: number[], wanted: number[]) => {
      expect(got).toHaveLength(wanted.length);
      const sorted = [...wanted].sort((a, b) => a - b);
      got.sort((a, b) => a - b).forEach((t, i) => expect(t).toBeCloseTo(sorted[i]!, 9));
    };
    const drums = sounds.filter((s) => s.kind === 'drum' && s.at >= ZERO).map((s) => s.at);
    close(drums, Object.values(line.drums).flatMap(every));
    const bass = sounds.filter((s) => s.kind === 'dead' || (s.kind === 'tone' && !s.hammered)).map((s) => s.at - lick.late / 1000);
    close(bass, every(line.plucks.map(([first]) => first!.slot)));
  });

  it('counts in with four even hi-hats, from wherever the go carries on', () => {
    for (const from of [0, 16]) {
      const { sounds, slot } = go('Slow Pour', { from });
      expect(sounds.slice(0, 4)).toMatchObject(Array(4).fill({ kind: 'drum', drum: 'hat' }));
      expect(sounds.slice(0, 4).map((s) => slot(s.at))).toEqual([-16, -12, -8, -4].map((s) => s + from));
      expect(sounds[4]!.at).toBeGreaterThanOrEqual(ZERO + (from * 15) / 60);
    }
  });
});

describe('going round', () => {
  it('repeats exactly, with no gap at the seam', () => {
    const { tones, dead, line, st } = go('Early Bird', { rounds: 4 });
    const length = line.slots * st;
    const starts = [...tones, ...dead].map((s) => s.at).sort((a, b) => a - b);
    const each = starts.length / 4;
    for (let i = each; i < starts.length; i++) expect(starts[i]! - starts[i - each]!).toBeCloseTo(length, 9);
  });

  it('rings over the bar line, but not when one bar loops alone', () => {
    const pushed = ({ tones, slot }: ReturnType<typeof go>) => tones.map((t) => [slot(t.at), slot(t.until)]).find(([at]) => Math.floor(at!) === 15)!;
    // Early Bird: the "a" of 4, three sixteenths long, swung 54.
    expect(pushed(go('Early Bird'))[1]).toBeCloseTo(15.08 + 3 * 0.97, 6);
    expect(pushed(go('Early Bird', { bar: 0, rounds: 2 }))[1]).toBeCloseTo(16, 6);
  });

  it('lets nothing ring past the end', () => {
    for (const { name, late } of licks)
      for (const bar of [null, 0, 1]) {
        const { tones, line, st } = go(name, { bar, rounds: 2 });
        expect(Math.max(...tones.map((t) => t.until))).toBeLessThanOrEqual(ZERO + line.slots * 2 * st + late / 1000 + 1e-9);
      }
  });

  it('never has two notes at once', () => {
    for (const { name, targetTempo } of licks) {
      const { tones, dead } = go(name, { rounds: 2, tempo: targetTempo });
      const notes = [...tones, ...dead].sort((a, b) => a.at - b.at);
      notes.forEach((n, i) => n.kind === 'tone' && notes[i + 1] && expect(n.until).toBeLessThanOrEqual(notes[i + 1]!.at + 1e-9));
    }
  });

  it('never uses the same recording twice running for a drum or a repeated note', () => {
    const { drums, tones } = go('Two Storey', { rounds: 2 });
    for (const drum of ['kick', 'snare', 'hat'] as const) {
      const takes = drums(drum).map((d) => d.take % index[drum].length);
      takes.forEach((take, i) => i && expect(take).not.toBe(takes[i - 1]));
    }
    expect(tones[0]).toMatchObject({ midi: 38, recording: 38 });
    expect(tones[1]).toMatchObject({ midi: 38, recording: 39 });
  });
});

describe('how each note is played', () => {
  it('a slide is one sound that glides, and arrives on its own slot', () => {
    const { tones, slot, st } = go('Sunday Shoes');
    const tone = tones.find((t) => t.slides.length)!;
    expect([slot(tone.at), tone.midi, tone.handsOver]).toEqual([6, 41, false]);
    const [slide] = tone.slides;
    expect(slide!.midi).toBe(42);
    expect(slot(slide!.to)).toBeCloseTo(7, 9);
    expect(slide!.to - slide!.from).toBeCloseTo(Math.min(0.07, st * 0.6), 9);
    expect(slot(tone.until)).toBeCloseTo(7.97, 9);
    expect(tones.some((t) => Math.abs(slot(t.at) - 7) < 0.01)).toBe(false);
  });

  it('a hammer takes over on its own slot, late like the rest of the bass', () => {
    const { tones, slot, st } = go('Slow Pour');
    const i = tones.findIndex((t) => t.handsOver);
    const [before, after] = [tones[i]!, tones[i + 1]!];
    expect(slot(before.at)).toBeCloseTo(9.24 + 0.02 / st, 9);
    expect(before.until).toBe(after.at);
    expect(after).toMatchObject({ hammered: true, handsOver: false, midi: before.midi + 2 });
    expect(slot(after.at)).toBeCloseTo(10 + 0.02 / st, 9);
  });

  it('a dead note has no tone of its own', () => {
    const { dead, tones, slot } = go('Oil Stain');
    expect(dead.map((d) => slot(d.at))).toEqual([6]);
    expect(tones.some((t) => slot(t.at) === 6)).toBe(false);
  });

  it('ghost notes are their own soft recording', () => {
    const { drums, slot } = go('Early Bird');
    expect(drums('ghost').map((d) => Math.floor(slot(d.at)))).toEqual([7, 9, 25, 31]);
    expect(Math.max(...index.ghost.map((t) => t.gain))).toBeLessThan(0.25 * Math.min(...index.snare.map((t) => t.gain)));
  });

  it('a closed hi-hat cuts an open one, over the seam too, and nothing cuts the last', () => {
    const { drums, slot } = go('Early Bird', { rounds: 2 });
    expect(drums('openHat').map((d) => [slot(d.at), d.until === null ? null : slot(d.until)])).toEqual([
      [30, 32],
      [62, null],
    ]);
  });
});

/** Writes down what is asked of the phone's sound. */
function recorder() {
  const param = () => ({ value: 1, events: [] as [string, number, number][], setValueAtTime(v: number, t: number) { this.events.push(['set', v, t]); }, linearRampToValueAtTime(v: number, t: number) { this.events.push(['line', v, t]); }, exponentialRampToValueAtTime(v: number, t: number) { this.events.push(['glide', v, t]); } });
  const gain = param();
  const source = { buffer: null, playbackRate: param(), start: vi.fn(), stop: vi.fn(), connect: (to: object) => to };
  const context = { createBufferSource: () => source, createGain: () => ({ gain, connect: (to: object) => to }) } as unknown as BaseAudioContext;
  return { source, gain, context, output: { gain: null } as unknown as AudioNode };
}
const kit: Kit = {
  buffer: {} as AudioBuffer,
  note: (midi) => index.note[midi - LOWEST]!,
  dead: (midi) => index.dead[midi - LOWEST]!,
  drum: (drum, i) => index[drum][i % index[drum].length]!,
};
const play = (sound: LickSound) => {
  const { source, gain, context, output } = recorder();
  playSound(context, output, kit, sound);
  return { source, gain };
};

describe('playing it', () => {
  it('starts just early, so the attack lands on time', () => {
    const { tones, dead } = go('Oil Stain');
    for (const sound of [tones[0]!, dead[0]!]) {
      const { source } = play(sound);
      expect(source.start.mock.calls[0]![0]).toBeCloseTo(sound.at - ATTACK, 9);
    }
  });
  it('a slide bends one recording from pitch to pitch', () => {
    const tone = go('Sunday Shoes').tones.find((t) => t.slides.length)!;
    const { source } = play(tone);
    expect(source.start).toHaveBeenCalledTimes(1);
    const [set, glide] = source.playbackRate.events;
    expect(set![0]).toBe('set');
    expect(12 * Math.log2(glide![1] / source.playbackRate.value)).toBeCloseTo(1, 9);
    expect(glide![2]).toBe(tone.slides[0]!.to);
  });
  it('a hammer skips the pick and is a little softer', () => {
    const tone = go('Oil Stain').tones.find((t) => t.hammered)!;
    const { source, gain } = play(tone);
    const take = kit.note(tone.recording);
    expect(source.start.mock.calls[0]!.slice(0, 2)).toEqual([tone.at, take.start + 0.03]);
    expect(Math.max(...gain.events.map((e) => e[1]))).toBeCloseTo(take.gain * 0.85, 9);
  });
  it('the longest note at the slowest tempo fits its recording', () => {
    for (const { name } of licks)
      for (const t of go(name, { tempo: c.tempo.min, rounds: 2 }).tones) {
        const top = Math.max(t.midi, ...t.slides.map((s) => s.midi));
        const used = (t.until + 0.045 - t.at) * 2 ** ((top - t.recording) / 12) + (t.hammered ? 0.03 : ATTACK);
        expect(used).toBeLessThan(kit.note(t.recording).length);
      }
  });
  it('is never moved more than one fret, slides aside', () => {
    for (let midi = LOWEST; midi <= HIGHEST; midi++) expect(kit.note(midi)).toBeTruthy();
    for (const { name } of licks) for (const t of go(name, { rounds: 2 }).tones) expect(Math.abs(t.recording - t.midi)).toBeLessThanOrEqual(1);
  });
});

describe('the recordings', () => {
  const rate = 1000;
  const buffer = (padding: number, seconds = index.seconds + 0.1) => {
    const samples = new Float32Array(Math.round((seconds + padding) * rate));
    samples[Math.round((0.05 + padding) * rate)] = 0.85;
    return { duration: samples.length / rate, sampleRate: rate, getChannelData: () => samples } as unknown as AudioBuffer;
  };
  it.each([0, 0.026, 0.05, 0.1])('are found by the click, with %f seconds of padding', (padding) => {
    expect(makeKit(buffer(padding)).note(LOWEST).start).toBeCloseTo(index.note[0]!.start + 0.05 + padding, 9);
  });
  it('are refused with no click, or cut short', () => {
    expect(() => findClick(new Float32Array(rate), rate)).toThrow('no opening click');
    expect(() => makeKit(buffer(0, 20))).toThrow('cut short');
  });
  it('load once, say when they fail, and can be tried again', async () => {
    const get = vi
      .fn<(onLoaded: (loaded: number) => void) => Promise<Kit>>()
      .mockRejectedValueOnce(new Error('offline'))
      .mockImplementation(async (onLoaded) => (onLoaded(0.5), kit));
    const loader = new KitLoader(get);
    const seen: string[] = [];
    loader.subscribe(() => {
      const state = loader.getState();
      seen.push(state.status === 'loading' ? `loading ${state.loaded}` : state.status);
    });
    expect(loader.getState().status).toBe('idle');
    await Promise.all([loader.load(), loader.load()]);
    expect(seen).toEqual(['loading 0', 'failed']);
    await loader.load();
    await loader.load();
    expect(seen).toEqual(['loading 0', 'failed', 'loading 0', 'loading 0.5', 'ready']);
    expect(get).toHaveBeenCalledTimes(2);
    expect(loader.getState()).toEqual({ status: 'ready', kit });
  });

  describe('downloading', () => {
    /** Sends these pieces, `every` milliseconds apart, and then ends unless told to hang. */
    const serve = (sizes: number[], every = 1000, hang = false) =>
      vi.stubGlobal('fetch', async (_: string, { signal }: { signal: AbortSignal }) => {
        const pieces = [...sizes];
        return new Response(
          new ReadableStream({
            async pull(to) {
              await new Promise((resolve) => setTimeout(resolve, every));
              const size = pieces.shift();
              if (size) to.enqueue(new Uint8Array(size));
              else if (!hang) to.close();
              else await new Promise((_, reject) => signal.addEventListener('abort', () => reject(signal.reason)));
            },
          }),
        );
      });
    const get = async () => {
      const seen: number[] = [];
      const result = download((loaded) => seen.push(loaded)).then((bytes) => bytes.byteLength, (error: Error) => error);
      await vi.advanceTimersByTimeAsync(120_000);
      return { seen, result: await Promise.race([result, 'still going']) };
    };
    const part = Math.ceil(index.bytes / 4);
    const whole = [part, part, part, index.bytes - 3 * part];
    beforeEach(() => void vi.useFakeTimers());
    afterEach(() => {
      vi.useRealTimers();
      vi.unstubAllGlobals();
    });
    it('fills up as it arrives, however slowly', async () => {
      serve(whole, 14_000);
      const { seen, result } = await get();
      expect(result).toBe(index.bytes);
      expect(seen).toHaveLength(4);
      expect(seen.at(-1)).toBe(1);
    });
    it('gives up after 15 quiet seconds', async () => {
      serve(whole.slice(1), 1000, true);
      expect((await get()).result).toBeInstanceOf(Error);
    });
    it('refuses a file of the wrong size', async () => {
      serve(whole.slice(1));
      expect((await get()).result).toBeInstanceOf(Error);
      serve([...whole, 5]);
      expect((await get()).result).toBeInstanceOf(Error);
    });
    it('refuses a missing page', async () => {
      vi.stubGlobal('fetch', async () => new Response('no', { status: 404 }));
      expect((await get()).result).toBeInstanceOf(Error);
    });
  });
});
