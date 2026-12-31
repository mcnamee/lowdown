import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { curriculum as c } from '../data/curriculum.ts';
import { licks } from '../data/licks.ts';
import { lickLine } from '../music/lick.ts';
import { Beat, hitsAt, type DrumRequest, type LickRequest } from './beat.ts';
import { DRUMS, drumSamples } from './drums.ts';
import type { Kit } from './kit.ts';

/** An audio clock the test moves by hand, along with the timers. */
class FakeContext extends EventTarget {
  state = 'suspended';
  currentTime = 0;
  sampleRate = 48000;
  baseLatency = 0;
  outputLatency = 0;
  destination = {};
  stuck = false;
  hits: { at: number; stopped: number | null; length: number }[] = [];
  gain = { setTargetAtTime: vi.fn(), setValueAtTime() {}, linearRampToValueAtTime() {} };
  async resume() {
    if (!this.stuck) this.state = 'running';
  }
  async suspend() {
    this.change('suspended');
  }
  async close() {
    this.state = 'closed';
  }
  change(state: string) {
    this.state = state;
    this.dispatchEvent(new Event('statechange'));
  }
  createGain() {
    return { gain: this.gain, connect: (to: object) => to };
  }
  createWaveShaper() {
    return { connect() {} };
  }
  createBuffer(_: number, length: number) {
    return { length, copyToChannel() {} };
  }
  createBufferSource() {
    const hit = { at: -1, stopped: null as number | null, length: 0 };
    const { hits } = this;
    return {
      playbackRate: { value: 1, setValueAtTime() {}, exponentialRampToValueAtTime() {} },
      set buffer(b: { length: number }) {
        hit.length = b.length;
      },
      connect: (to: object) => to,
      start(at: number) {
        hit.at = at;
        hits.push(hit);
      },
      stop(at: number) {
        hit.stopped = at;
      },
    };
  }
}

let audio: FakeContext;
let made: FakeContext[];
let beat: Beat;

/** Moves the audio clock and the timers together, in small steps. */
async function pass(seconds: number, step = 0.02) {
  for (let t = 0; t < seconds - 1e-9; t += step) {
    if (audio.state === 'running' && !audio.stuck) audio.currentTime += step;
    await vi.advanceTimersByTimeAsync(step * 1000);
  }
}
async function begin(promise: Promise<void>) {
  await pass(0.1);
  await promise;
}

const drums = c.exercises[0]!.drums;
const request = (more: Partial<DrumRequest> = {}): DrumRequest => ({ tempo: 100, slots: 128, drums, restartEvery: 8, ...more });
const heard = () => audio.hits.filter((h) => h.stopped === null || h.stopped > h.at + 0.001);
const times = () => [...new Set(heard().map((h) => h.at))].sort((a, b) => a - b);

beforeEach(() => {
  vi.useFakeTimers();
  made = [];
  beat = new Beat(() => {
    audio = new FakeContext();
    made.push(audio);
    return audio as unknown as AudioContext;
  });
});
afterEach(() => vi.useRealTimers());

describe('time', () => {
  it.each([50, 70, 100, 130, 140])('has no drift over three minutes at %i BPM', async (tempo) => {
    const slot = 30 / tempo;
    const slots = Math.ceil(180 / slot);
    const started = beat.start(request({ tempo, slots }));
    await begin(started);
    // Uneven steps, like a phone doing other work.
    for (let i = 0; beat.state.status === 'running'; i++) await pass([0.02, 0.3, 0.06, 0.7][i % 4]!, 0.02 + (i % 3) * 0.013);
    const all = times();
    const zero = all[0]! + 8 * slot;
    const expected = [
      ...[0, 2, 4, 6].map((s) => zero + (s - 8) * slot),
      ...Array.from({ length: slots }, (_, s) => zero + s * slot),
    ];
    expect(all).toHaveLength(expected.length);
    const worst = Math.max(...all.map((t, i) => Math.abs(t - expected[i]!)));
    expect(worst).toBeLessThan(1e-6);
    expect(all.at(-1)! - zero).toBeGreaterThan(179);
  });

  it('says how much of the wait has gone, and is empty again from the count-in', async () => {
    expect(beat.waited()).toBe(0);
    await begin(beat.start(request(), 8));
    let last = 0;
    while (beat.position()!.phase === 'waiting') {
      expect(beat.waited()).toBeGreaterThanOrEqual(last);
      last = beat.waited();
      await pass(0.1);
    }
    expect(last).toBeGreaterThan(0.95);
    expect(beat.waited()).toBe(0);
  });

  it('books every hit before it is due', async () => {
    const late: number[] = [];
    await begin(beat.start(request()));
    const { push } = audio.hits;
    audio.hits.push = function (hit) {
      late.push(hit.at - audio.currentTime);
      return push.call(this, hit);
    };
    await pass(30, 0.09);
    expect(Math.min(...late)).toBeGreaterThan(0.5);
  });

  it('drops hits it missed instead of bunching them up', async () => {
    await begin(beat.start(request()));
    await pass(5);
    const before = audio.hits.length;
    audio.currentTime += 4;
    await pass(0.1);
    expect(audio.hits.slice(before).every((h) => h.at > audio.currentTime - 0.2)).toBe(true);
  });

  it('shows the slot being heard, allowing for headphone delay', async () => {
    await begin(beat.start(request()));
    audio.outputLatency = 0.2;
    const slot = 0.3;
    const zero = times()[0]! + 8 * slot;
    await pass(zero - audio.currentTime + 0.1, 0.01);
    expect(beat.position()).toMatchObject({ phase: 'countIn', slot: -1 });
    await pass(0.11, 0.01);
    expect(beat.position()).toMatchObject({ phase: 'playing', slot: 0 });
    await pass(slot * 20, 0.01);
    expect(beat.position()).toMatchObject({ phase: 'playing', slot: 20 });
  });
});

describe('count-in and drums', () => {
  it('is hi-hat on 1, 2, 3 and 4, then the exercise beat', () => {
    expect([-8, -7, -6, -5, -4, -3, -2, -1].map((s) => hitsAt(drums, s, 0).join())).toEqual(
      ['hat', '', 'hat', '', 'hat', '', 'hat', ''],
    );
    const song = c.exercises[2]!.drums;
    expect([0, 1, 2, 3, 4, 5, 6, 7].map((s) => hitsAt(song, s + 16, 0).join('+'))).toEqual(
      ['kick+hat', 'hat', 'snare+hat', 'kick+hat', 'kick+hat', 'hat', 'snare+hat', 'hat'],
    );
  });
  it('waits for the lead time first', async () => {
    await begin(beat.start(request(), 4));
    expect(beat.position()?.phase).toBe('waiting');
    await pass(3.5);
    expect(beat.position()?.phase).toBe('waiting');
    await pass(1);
    expect(beat.position()?.phase).toBe('countIn');
    expect(times()[0]).toBeGreaterThan(4);
  });
  it('finishes by itself', async () => {
    await begin(beat.start(request({ slots: 8 })));
    await pass(0.3 * 16 + 0.3);
    expect(beat.state.status).toBe('finished');
    expect(beat.position()).toBeNull();
  });
  it('has drum sounds that are not silent, too loud or broken', () => {
    for (const rate of [44100, 48000])
      for (const drum of DRUMS) {
        const peak = drumSamples(drum, rate).reduce((most, x) => Math.max(most, Math.abs(x)), 0);
        expect(peak).toBeGreaterThan(0.1);
        expect(peak).toBeLessThan(0.95);
      }
    // All three together stay under full volume.
    const [kick, snare, hat] = DRUMS.map((d) => drumSamples(d, 48000));
    const sum = kick!.reduce((most, x, i) => Math.max(most, Math.abs(x + (hat![i] ?? 0))), 0);
    const other = snare!.reduce((most, x, i) => Math.max(most, Math.abs(x + (hat![i] ?? 0))), 0);
    expect(Math.max(sum, other)).toBeLessThan(1);
  });
});

describe('pause and carry on', () => {
  const slot = 0.3;
  /** Runs until slot n is sounding. */
  const reach = async (n: number) => {
    while ((beat.position()?.slot ?? -99) < n) await pass(0.02);
  };

  it('goes quiet at once, then counts in and restarts the bar', async () => {
    await begin(beat.start(request()));
    await reach(21);
    beat.pause();
    const paused = audio.currentTime;
    expect(beat.state).toEqual({ status: 'paused', by: 'player' });
    expect(beat.position()).toMatchObject({ slot: 21 });
    expect(heard().every((h) => h.at <= paused + 0.05)).toBe(true);
    await pass(10);
    expect(beat.position()).toMatchObject({ slot: 21 });

    const before = audio.hits.length;
    await begin(beat.carryOn());
    expect(beat.position()).toMatchObject({ phase: 'waiting', from: 16 });
    await reach(17);
    const after = [...new Set(audio.hits.slice(before).map((h) => h.at))];
    // Four counts two slots apart, then every slot.
    expect(after.slice(1, 6).map((t, i) => Math.round((t - after[i]!) / slot))).toEqual([2, 2, 2, 2, 1]);
  });

  it.each([
    [21, 16],
    [31, 16],
    [32, 32],
    [47, 32],
  ])('goes back to the start of a two-bar run: paused at %i, back at %i', async (pausedAt, from) => {
    await begin(beat.start(request({ restartEvery: 16 })));
    await reach(pausedAt);
    beat.pause();
    const before = audio.hits.length;
    await begin(beat.carryOn());
    expect(beat.position()).toMatchObject({ phase: 'waiting', from });
    await reach(from);
    // Still one bar of count-in: four hits, then the run.
    const after = [...new Set(audio.hits.slice(before).map((h) => h.at))];
    expect(after.slice(1, 6).map((t, i) => Math.round((t - after[i]!) / slot))).toEqual([2, 2, 2, 2, 1]);
  });

  it('keeps its place when paused during the count-in', async () => {
    await begin(beat.start(request()));
    await reach(30);
    beat.pause();
    await begin(beat.carryOn());
    await reach(20);
    expect(beat.position()?.phase).toBe('countIn');
    beat.pause();
    await begin(beat.carryOn());
    expect(beat.position()).toMatchObject({ from: 24 });
  });

  it('pauses for a call and never carries on by itself', async () => {
    await begin(beat.start(request()));
    await reach(10);
    audio.change('interrupted');
    expect(beat.state).toEqual({ status: 'paused', by: 'interruption' });
    audio.change('running');
    await pass(5);
    expect(beat.state.status).toBe('paused');
    await begin(beat.carryOn());
    expect(beat.state.status).toBe('running');
  });

  it('pauses if the audio clock freezes without saying so', async () => {
    await begin(beat.start(request()));
    await reach(10);
    audio.stuck = true;
    await pass(1);
    expect(beat.state).toEqual({ status: 'paused', by: 'interruption' });
  });

  it('says when there is no sound, and a second tap tries a new context', async () => {
    const start = beat.start(request());
    audio.stuck = true;
    await pass(3);
    await start;
    expect(beat.state).toEqual({ status: 'paused', by: 'noSound' });
    await begin(beat.carryOn());
    expect(made).toHaveLength(2);
    expect(beat.state.status).toBe('running');
    expect(beat.position()).toMatchObject({ from: 0 });
  });

  it('obeys a stop or pause that lands while sound is starting', async () => {
    const start = beat.start(request());
    beat.stop();
    await pass(1);
    await start;
    expect(beat.state.status).toBe('stopped');
    expect(audio.hits).toHaveLength(0);

    const again = beat.start(request());
    beat.pause('interruption');
    await pass(1);
    await again;
    expect(beat.state).toEqual({ status: 'paused', by: 'interruption' });
    expect(audio.hits).toHaveLength(0);
  });

  it('only plays the newest of two quick starts', async () => {
    const first = beat.start(request({ tempo: 50 }));
    const second = beat.start(request({ tempo: 140 }));
    await pass(1);
    await Promise.all([first, second]);
    const [a, b] = times();
    expect(b! - a!).toBeCloseTo(60 / 140, 6);
  });
});

describe('a lick', () => {
  const take = { start: 0, length: 1.6, gain: 1 };
  const kit: Kit = { buffer: { length: 9 } as AudioBuffer, note: () => take, dead: () => take, drum: () => take };
  /** Slow Pour swings 62, so the "e" and "a" are 0.24 of a sixteenth late. */
  const slowPour = licks.find((l) => l.name === 'Slow Pour')!;
  const lick = (more: Partial<LickRequest> = {}, bar: number | null = null): LickRequest => ({
    tempo: 50,
    slots: 128,
    restartEvery: 16,
    line: lickLine(c, slowPour, 'D', { bar, bass: true }),
    kit,
    ...more,
  });
  const st = 0.3;

  it('shows sixteenths, and moves on with the swing', async () => {
    await begin(beat.start(lick()));
    const zero = Math.min(...audio.hits.map((h) => h.at)) + 0.004 + 16 * st;
    const at = async (slots: number) => {
      await pass(zero + slots * st - audio.currentTime, 0.01);
      return beat.position();
    };
    expect(await at(-8 + 0.1)).toMatchObject({ phase: 'countIn', slot: -8 });
    expect(await at(1.15)).toMatchObject({ phase: 'playing', slot: 0 });
    expect(await at(1.35)).toMatchObject({ slot: 1 });
    expect(await at(2.1)).toMatchObject({ slot: 2 });
    expect(await at(17.15)).toMatchObject({ slot: 16 });
    expect(await at(17.35)).toMatchObject({ slot: 17 });
  });

  it('plays a tapped note, damps it for the next, and does nothing during a go', async () => {
    const note = { midi: 40, play: 'pluck' as const };
    await begin(beat.hear(kit, note));
    expect(beat.state.status).toBe('stopped');
    await begin(beat.hear(kit, { ...note, play: 'dead' }));
    const [first, second] = audio.hits;
    expect(first!.stopped).toBeLessThan(second!.at + 0.05);
    await begin(beat.start(lick()));
    expect(second!.stopped).not.toBeNull();
    const booked = audio.hits.length;
    await beat.hear(kit, note);
    expect(audio.hits).toHaveLength(booked);
  });

  it('loops one bar until it is stopped, without drifting', async () => {
    await begin(beat.start(lick({ slots: Infinity }, 1)));
    await pass(4.8 * 11);
    const all = times();
    const kicks = all.filter((t) => Math.abs(((t - all[0]!) / (16 * st)) % 1) < 1e-6);
    expect(kicks.length).toBeGreaterThan(10);
    expect(beat.state.status).toBe('running');
    const before = audio.hits.length;
    beat.stop();
    await pass(5);
    expect(audio.hits).toHaveLength(before);
    expect(heard().every((h) => h.at <= audio.currentTime - 4.9)).toBe(true);
  });

  it('carries on from the start of the bar, after a count-in', async () => {
    await begin(beat.start(lick()));
    while (beat.position()!.slot < 21) await pass(0.02);
    beat.pause('interruption');
    await begin(beat.carryOn());
    expect(beat.position()).toMatchObject({ phase: 'waiting', from: 16, slot: 0 });
  });

  it('finishes by itself', async () => {
    await begin(beat.start(lick({ slots: 32 })));
    await pass(48 * st + 0.3);
    expect(beat.state.status).toBe('finished');
  });
});
