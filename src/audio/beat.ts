import type { DrumBar } from '../data/types.ts';
import { SLOTS_PER_BAR } from '../music/go.ts';
import { DRUMS, drumSamples, type Drum } from './drums.ts';

/** How far ahead hits are booked on the audio clock. Rides out a busy or slow phone. */
const BOOK_AHEAD = 1;
const TICK_MS = 100;
/** Time between a tap and the first sound. */
const SHORTEST_START = 0.12;
/** A hit this late is dropped, not played in a bunch. */
const TOO_LATE = 0.03;

export interface BeatRequest {
  tempo: number;
  /** Length in eighths, without the count-in. */
  slots: number;
  drums: DrumBar;
  /** Carry on goes back to the start of the current stretch of this many eighths. */
  restartEvery: number;
}

export type BeatState =
  | { status: 'stopped' | 'starting' | 'running' | 'finished' }
  /**
   * "interruption" is a call, screen lock or app switch. "noSound" is a tap that started nothing.
   * It never carries on by itself.
   */
  | { status: 'paused'; by: 'player' | 'interruption' | 'noSound' };

export interface BeatPosition {
  phase: 'waiting' | 'countIn' | 'playing';
  /** The eighth being heard now. Below `from` in a count-in. */
  slot: number;
  /** The slot the beat came in on, after its count-in. */
  from: number;
}

interface Run {
  request: BeatRequest;
  from: number;
  /** Audio clock time of slot 0. Every hit is worked out from here, so errors can't build up. */
  zero: number;
  /** The next slot to book. */
  next: number;
  /** Quiet seconds before the count-in. */
  lead: number;
  output: GainNode;
  sources: Set<AudioBufferSourceNode>;
}

const secondsPerSlot = (tempo: number): number => 60 / tempo / 2;
const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export class Beat {
  #context: AudioContext | null = null;
  #buffers = new Map<Drum, AudioBuffer>();
  #run: Run | null = null;
  /** Set while starting or paused: what Carry on plays, and what the screen shows until then. */
  #resume: { request: BeatRequest; from: number; position: BeatPosition } | null = null;
  #state: BeatState = { status: 'stopped' };
  #listeners = new Set<() => void>();
  #timer: ReturnType<typeof setInterval> | undefined;
  /** Goes up on every command, so a slow start knows it is out of date. */
  #command = 0;
  #clockCheck = { audio: -1, wall: 0 };
  readonly #createContext: () => AudioContext;

  constructor(createContext: () => AudioContext = newContext) {
    this.#createContext = createContext;
  }

  get state(): BeatState {
    return this.#state;
  }

  getState = (): BeatState => this.#state;

  subscribe = (listener: () => void): (() => void) => {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  };

  /** Starts from the top: `lead` quiet seconds, one bar of count-in, then the go. */
  start(request: BeatRequest, lead = 0): Promise<void> {
    return this.#begin(request, 0, lead);
  }

  pause(by: 'player' | 'interruption' = 'player'): void {
    if (this.#state.status === 'starting') {
      this.#command++;
      this.#set({ status: 'paused', by });
      return;
    }
    const position = this.position();
    if (this.#state.status !== 'running' || !this.#run || !position) return;
    this.#command++;
    const { request, from } = this.#run;
    const start = Math.floor(position.slot / request.restartEvery) * request.restartEvery;
    this.#resume = { request, position, from: position.phase === 'playing' ? start : from };
    this.#silence();
    this.#set({ status: 'paused', by });
  }

  /** One bar of count-in, then the bar or run that was paused, from its start. Call from a tap. */
  async carryOn(): Promise<void> {
    if (this.#state.status !== 'paused' || !this.#resume) return;
    await this.#begin(this.#resume.request, this.#resume.from, 0);
  }

  stop(): void {
    this.#command++;
    this.#silence();
    this.#resume = null;
    this.#set({ status: 'stopped' });
  }

  /** Stops and lets go of the phone's sound. Call when a practice ends. */
  async release(): Promise<void> {
    this.stop();
    if (this.#context?.state === 'running') await this.#context.suspend().catch(() => {});
  }

  /** What is being heard right now. Read it on every animation frame. Null when there is no go. */
  position(): BeatPosition | null {
    if (this.#resume) return this.#resume.position;
    if (!this.#run) return null;
    const { zero, from, request } = this.#run;
    const exact = (this.#heardTime() - zero) / secondsPerSlot(request.tempo);
    const slot = Math.min(Math.floor(exact + 1e-6), request.slots - 1);
    const first = from - SLOTS_PER_BAR;
    if (slot < first) return { phase: 'waiting', slot: first, from };
    return { phase: slot < from ? 'countIn' : 'playing', slot, from };
  }

  /** How much of the quiet before the count-in has gone, from 0 to 1. 0 again once the count-in begins. */
  waited(): number {
    if (!this.#run) return 0;
    const { zero, from, lead, request } = this.#run;
    const left = zero + (from - SLOTS_PER_BAR) * secondsPerSlot(request.tempo) - this.#heardTime();
    return left > 0 && lead > 0 ? Math.max(0, 1 - left / lead) : 0;
  }

  async #begin(request: BeatRequest, from: number, lead: number): Promise<void> {
    const command = ++this.#command;
    this.#silence();
    const first = from - SLOTS_PER_BAR;
    this.#resume = { request, from, position: { phase: 'waiting', slot: first, from } };
    this.#set({ status: 'starting' });

    const context = await this.#wake();
    if (command !== this.#command) return;
    if (!context) return this.#set({ status: 'paused', by: 'noSound' });

    const output = context.createGain();
    output.connect(context.destination);
    const begins = context.currentTime + SHORTEST_START + lead;
    const zero = begins - first * secondsPerSlot(request.tempo);
    this.#run = { request, from, zero, next: first, lead, output, sources: new Set() };
    this.#resume = null;
    this.#clockCheck = { audio: -1, wall: performance.now() };
    this.#set({ status: 'running' });
    this.#timer = setInterval(() => this.#tick(), TICK_MS);
    this.#tick();
  }

  /** Returns a context whose clock is really moving, or null. After a call, iOS can say "running" when it isn't. */
  async #wake(): Promise<AudioContext | null> {
    let context = this.#context;
    if (!context || context.state === 'closed') {
      const created = this.#createContext();
      created.addEventListener('statechange', () => {
        // While starting, the state can pass through others on its way to running.
        if (created === this.#context && created.state !== 'running' && this.#state.status === 'running')
          this.pause('interruption');
      });
      this.#context = context = created;
      this.#buffers.clear();
    }
    await Promise.race([context.resume().catch(() => {}), wait(1500)]);
    const before = context.currentTime;
    for (let i = 0; i < 25; i++) {
      if (context.state === 'running' && context.currentTime > before) return context;
      await wait(20);
    }
    // Drop it, so the next tap makes a new one.
    if (this.#context === context) this.#context = null;
    void context.close().catch(() => {});
    return null;
  }

  /** Audio clock time of what the player hears, allowing for the delay to the speaker or headphones. */
  #heardTime(): number {
    const context = this.#context!;
    return context.currentTime - (context.outputLatency || context.baseLatency || 0);
  }

  /** The timer only books hits early. The audio clock decides when they sound. */
  #tick(): void {
    const run = this.#run;
    const context = this.#context;
    if (!run || !context) return;

    const wall = performance.now();
    if (context.currentTime !== this.#clockCheck.audio) this.#clockCheck = { audio: context.currentTime, wall };
    else if (wall - this.#clockCheck.wall > 500) return this.pause('interruption');

    const { request, from, zero } = run;
    const slotLength = secondsPerSlot(request.tempo);
    while (run.next < request.slots) {
      const at = zero + run.next * slotLength;
      if (at > context.currentTime + BOOK_AHEAD) break;
      if (at > context.currentTime - TOO_LATE)
        for (const drum of hitsAt(request.drums, run.next, from)) this.#book(context, run, drum, at);
      run.next++;
    }
    if (this.#heardTime() >= zero + request.slots * slotLength) {
      clearInterval(this.#timer);
      this.#run = null; // The last hit rings out.
      this.#set({ status: 'finished' });
    }
  }

  #book(context: AudioContext, run: Run, drum: Drum, at: number): void {
    let buffer = this.#buffers.get(drum);
    if (!buffer) {
      const samples = drumSamples(drum, context.sampleRate);
      buffer = context.createBuffer(1, samples.length, context.sampleRate);
      buffer.copyToChannel(samples, 0);
      this.#buffers.set(drum, buffer);
    }
    const source = context.createBufferSource();
    source.buffer = buffer;
    source.connect(run.output);
    source.onended = () => run.sources.delete(source);
    source.start(at);
    run.sources.add(source);
  }

  #silence(): void {
    clearInterval(this.#timer);
    const run = this.#run;
    const context = this.#context;
    this.#run = null;
    if (!run || !context) return;
    const now = context.currentTime;
    run.output.gain.setTargetAtTime(0, now, 0.005);
    for (const source of run.sources) source.stop(now + 0.04);
  }

  #set(state: BeatState): void {
    this.#state = state;
    for (const listener of this.#listeners) listener();
  }
}

/** Which drums sound in a slot. The count-in is hi-hat on 1, 2, 3 and 4. */
export function hitsAt(drums: DrumBar, slot: number, from: number): Drum[] {
  const inBar = ((slot % SLOTS_PER_BAR) + SLOTS_PER_BAR) % SLOTS_PER_BAR;
  if (slot < from) return inBar % 2 === 0 ? ['hat'] : [];
  return DRUMS.filter((drum) => drums[drum][inBar] === 'x');
}

function newContext(): AudioContext {
  // Lets the beat play with the iPhone on silent, where iOS supports it.
  const { audioSession } = navigator as { audioSession?: { type: string } };
  if (audioSession) audioSession.type = 'playback';
  return new AudioContext({ latencyHint: 'interactive' });
}

/** Pauses the beat when the app goes out of sight. Returns a function that stops watching. */
export function pauseWhenHidden(beat: Beat): () => void {
  const onChange = () => {
    if (document.visibilityState === 'hidden') beat.pause('interruption');
  };
  const onHide = () => beat.pause('interruption');
  document.addEventListener('visibilitychange', onChange);
  window.addEventListener('pagehide', onHide);
  return () => {
    document.removeEventListener('visibilitychange', onChange);
    window.removeEventListener('pagehide', onHide);
  };
}
