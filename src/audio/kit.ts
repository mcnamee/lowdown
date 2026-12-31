import index from './kit/index.json';
import file from './kit/kit.mp3';

/** The recorded bass and drums for licks: one file, cut and measured by scripts/kit.py. */

export type Drum = 'kick' | 'snare' | 'ghost' | 'hat' | 'softHat' | 'openHat';

export interface Take {
  /** Seconds into the buffer where the sound starts. */
  start: number;
  length: number;
  gain: number;
}

export interface Kit {
  buffer: AudioBuffer;
  /** A recording of this note, or one a fret away. Either can be moved to any pitch nearby. */
  note(midi: number): Take;
  dead(midi: number): Take;
  drum(drum: Drum, take: number): Take;
}

/** Each sound starts this long before its attack. Start it this much early and it lands on time. */
export const ATTACK = index.attack;
export const LOWEST = index.lowest;
export const HIGHEST = index.lowest + index.note.length - 1;

/**
 * Seconds to the click that opens the file. Phones differ in how much of an MP3's padding they leave at the
 * start, so everything is measured from here.
 */
export function findClick(samples: Float32Array, sampleRate: number): number {
  let at = 0;
  const end = Math.min(samples.length, Math.round(sampleRate * 0.2));
  for (let i = 1; i < end; i++) if (Math.abs(samples[i]!) > Math.abs(samples[at]!)) at = i;
  if (!(Math.abs(samples[at] ?? 0) > 0.5)) throw new Error('The recordings have no opening click');
  return at / sampleRate;
}

export function makeKit(buffer: AudioBuffer): Kit {
  const click = findClick(buffer.getChannelData(0), buffer.sampleRate);
  if (buffer.duration < click + index.seconds - 0.1) throw new Error('The recordings are cut short');
  const take = (takes: readonly Take[], i: number): Take => {
    const found = takes[i];
    if (!found) throw new Error(`No recording ${i}`);
    return { ...found, start: found.start + click };
  };
  return {
    buffer,
    note: (midi) => take(index.note, midi - LOWEST),
    dead: (midi) => take(index.dead, midi - LOWEST),
    drum: (drum, i) => take(index[drum], i % index[drum].length),
  };
}

export type KitState =
  | { status: 'idle' | 'failed' }
  /** `loaded` goes from 0 to 1. */
  | { status: 'loading'; loaded: number }
  | { status: 'ready'; kit: Kit };

/** Gives up when nothing has arrived for this long. A slow connection that keeps going is fine. */
const QUIET_MS = 15_000;

/** Downloads the file. The size is known from when it was made, as a server may not give it. */
export async function download(onLoaded: (loaded: number) => void): Promise<ArrayBuffer> {
  const giveUp = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const heard = () => {
    clearTimeout(timer);
    timer = setTimeout(() => giveUp.abort(), QUIET_MS);
  };
  heard();
  try {
    const response = await fetch(file, { signal: giveUp.signal });
    if (!response.ok || !response.body) throw new Error(`The recordings gave ${response.status}`);
    const bytes = new Uint8Array(index.bytes);
    const reader = response.body.getReader();
    let at = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      heard();
      bytes.set(value, at); // Throws if it is more than there should be.
      at += value.length;
      onLoaded(at / bytes.length);
    }
    if (at !== bytes.length) throw new Error('The recordings are cut short');
    return bytes.buffer;
  } finally {
    clearTimeout(timer);
  }
}

/** Needs no tap, unlike playing. 48,000 is the rate iPhones play at. */
const decode = (bytes: ArrayBuffer): Promise<AudioBuffer> => new OfflineAudioContext(1, 1, 48_000).decodeAudioData(bytes);

/**
 * Gets the recordings the first time a lick needs them, and holds on to them. The screen can follow the
 * state with useSyncExternalStore. Call `load` again after a failure to try again.
 */
export class KitLoader {
  #state: KitState = { status: 'idle' };
  #listeners = new Set<() => void>();
  readonly #get: (onLoaded: (loaded: number) => void) => Promise<Kit>;

  constructor(get: (onLoaded: (loaded: number) => void) => Promise<Kit> = async (onLoaded) => makeKit(await decode(await download(onLoaded)))) {
    this.#get = get;
  }

  getState = (): KitState => this.#state;

  subscribe = (listener: () => void): (() => void) => {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  };

  load = async (): Promise<void> => {
    if (this.#state.status === 'loading' || this.#state.status === 'ready') return;
    this.#set({ status: 'loading', loaded: 0 });
    try {
      this.#set({ status: 'ready', kit: await this.#get((loaded) => this.#set({ status: 'loading', loaded })) });
    } catch {
      this.#set({ status: 'failed' });
    }
  };

  #set(state: KitState): void {
    this.#state = state;
    for (const listener of this.#listeners) listener();
  }
}

/** One for the whole app. */
export const kitLoader = new KitLoader();
