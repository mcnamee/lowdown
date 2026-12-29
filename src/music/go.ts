import type { BoxId, Curriculum, DrumBar, ExerciseId, PatternId, Shape } from '../data/types.ts';
import { getExercise, getShape } from './neck.ts';
import { pick, shuffle, type Random } from './random.ts';

/** Time inside a go is counted in slots. One slot is one eighth. */
export const SLOTS_PER_BAR = 8;

/** A place is a note's index in its shape, lowest to highest. */
export interface PlayedNote {
  slot: number;
  /** In slots. */
  length: number;
  place: number;
}

/** Something the screen calls: a start note, a note, or a chord. */
export interface Cue {
  slot: number;
  /** The note to land on. For a chord, its root. */
  place: number;
  /** The chord number, in a song only. */
  chord?: string;
  /** Places of the two walk notes that end the bar, in a song only. The last bar has none. */
  walk?: readonly [number, number];
}

export interface Go {
  box: BoxId;
  exercise: ExerciseId;
  tempo: number;
  pattern?: PatternId;
  /** Total length, without the count-in. */
  slots: number;
  cues: readonly Cue[];
  notes: readonly PlayedNote[];
  drums: DrumBar;
  /** After a pause, the go comes back in at the start of the current stretch of this many slots. */
  restartEvery: number;
}

/** From the start note: up to the top, down to the bottom, back to the start. */
export function upAndDown(start: number, count: number): number[] {
  const top = count - 1;
  const places = [start];
  for (let p = start + 1; p <= top; p++) places.push(p);
  for (let p = top - 1; p >= 0; p--) places.push(p);
  for (let p = 1; p <= start; p++) places.push(p);
  return places;
}

type Score = Pick<Go, 'cues' | 'notes'>;

const RUN = 2 * SLOTS_PER_BAR;

function anyStart(shape: Shape, slots: number, random: Random): Score {
  const starts = shuffle(random, shape.notes.map((_, place) => place));
  if (starts.length * RUN !== slots) throw new Error('Any start needs two bars for each note in the shape');
  return runsFrom(starts, shape);
}

/** One two-bar run for each start. */
function runsFrom(starts: readonly number[], shape: Shape): Score {
  return {
    cues: starts.map((place, i) => ({ slot: i * RUN, place })),
    notes: starts.flatMap((start, i) =>
      upAndDown(start, shape.notes.length).map((place, j) => ({ slot: i * RUN + j, length: 1, place })),
    ),
  };
}

type AnyOrderRules = Curriculum['anyOrder'];

/** Whether `next` may follow the calls so far. */
function mayFollow(calls: readonly number[], next: number, maxJump: number, rules: AnyOrderRules): boolean {
  const jump = next - calls.at(-1)!;
  if (jump === 0 || Math.abs(jump) > maxJump) return false;

  const withNext = [...calls, next];
  const run = withNext.slice(-(rules.maxInScaleOrder + 1));
  if (
    run.length > rules.maxInScaleOrder &&
    Math.abs(jump) === 1 &&
    run.every((p, i) => i === 0 || p - run[i - 1]! === jump)
  )
    return false;

  const swaps = withNext.slice(-(rules.maxBackAndForth + 1));
  return !(swaps.length > rules.maxBackAndForth && swaps.every((p, i) => i < 2 || p === swaps[i - 2]));
}

/** A list of places that keeps every any order rule. */
export function anyOrderCalls(
  shape: Shape,
  count: number,
  tempo: number,
  rules: AnyOrderRules,
  random: Random,
): number[] {
  const places = shape.notes.map((_, place) => place);
  const first = shape.notes.findIndex((n) => n.label === rules.firstCall);
  const maxJump = tempo < rules.freeJumpTempo ? rules.maxSlowJump : places.length;
  for (let attempt = 0; attempt < 10_000; attempt++) {
    const calls = [first];
    while (calls.length < count) {
      const options = places.filter((p) => mayFollow(calls, p, maxJump, rules));
      if (options.length === 0) break;
      calls.push(pick(random, options));
    }
    const bigJumps = calls.filter((p, i) => i > 0 && Math.abs(p - calls[i - 1]!) >= rules.bigJump).length;
    if (
      calls.length === count &&
      bigJumps >= rules.minBigJumps &&
      places.every((p) => calls.filter((call) => call === p).length >= rules.timesEachNote)
    )
      return calls;
  }
  throw new Error('Could not build a list that keeps the any order rules');
}

function anyOrder(
  c: Curriculum,
  shape: Shape,
  slots: number,
  tempo: number,
  random: Random,
): Score {
  return twiceEach(anyOrderCalls(shape, slots / CALL, tempo, c.anyOrder, random));
}

const CALL = SLOTS_PER_BAR / 2;

function twiceEach(calls: readonly number[]): Score {
  return {
    cues: calls.map((place, i) => ({ slot: i * CALL, place })),
    // Each note is played twice: long, then short, then a gap to move the hand.
    notes: calls.flatMap((place, i) => [
      { slot: i * CALL, length: 2, place },
      { slot: i * CALL + 2, length: 1, place },
    ]),
  };
}

function placeOf(shape: Shape, label: string): number {
  const place = shape.notes.findIndex((n) => n.label === label);
  if (place < 0) throw new Error(`${shape.name} has no note ${label}`);
  return place;
}

function inASong(c: Curriculum, shape: Shape, slots: number, id: PatternId): Score {
  const pattern = c.patterns.find((p) => p.id === id);
  const walks = pattern?.walks[shape.id];
  if (!pattern || !walks) throw new Error(`No pattern ${id} for ${shape.name}`);
  const bars = slots / SLOTS_PER_BAR;
  const cues = Array.from({ length: bars }, (_, bar): Cue => {
    const chord = pattern.chords[bar % pattern.chords.length]!;
    const [first, second] = walks[bar % walks.length]!;
    const cue = { slot: bar * SLOTS_PER_BAR, place: placeOf(shape, shape.chordRoots[chord] ?? chord), chord };
    // No chord follows the last bar, so there is nothing to walk to.
    return bar === bars - 1 ? cue : { ...cue, walk: [placeOf(shape, first), placeOf(shape, second)] };
  });
  return {
    cues,
    notes: cues.flatMap(({ slot, place, walk }) =>
      [...Array<number>(6).fill(place), ...(walk ?? [place, place])].map((p, i) => ({ slot: slot + i, length: 1, place: p })),
    ),
  };
}

export interface GoRequest {
  box: BoxId;
  exercise: ExerciseId;
  tempo: number;
  /** For in a song. Defaults to the first pattern. */
  pattern?: PatternId;
}

/** Builds one go. Pass a fresh random source each time so goes differ. */
export function buildGo(c: Curriculum, { box, exercise, tempo, pattern }: GoRequest, random: Random): Go {
  const shape = getShape(c, box);
  const slots = c.barsPerGo * SLOTS_PER_BAR;
  const base = { box, exercise, tempo, slots, drums: getExercise(c, exercise).drums, restartEvery: SLOTS_PER_BAR };
  switch (exercise) {
    case 'anyStart':
      // Each run is two bars, and should always come in on its start note.
      return { ...base, restartEvery: RUN, ...anyStart(shape, slots, random) };
    case 'anyOrder':
      return { ...base, ...anyOrder(c, shape, slots, tempo, random) };
    case 'inASong': {
      const id = pattern ?? c.patterns[0]!.id;
      return { ...base, pattern: id, ...inASong(c, shape, slots, id) };
    }
  }
}

/**
 * The How this works demo, from section 7 of the curriculum. It is a go in every way, but short, slow
 * and the same each time. It ends on its last note, so there is nothing after it.
 */
export function buildDemo(c: Curriculum, box: BoxId, exercise: ExerciseId, pattern: PatternId): Go {
  const shape = getShape(c, box);
  const { demoTempo, demoStart, demoNextStart, demoCalls } = c.howThisWorks;
  const score = {
    anyStart: () => runsFrom([demoStart, placeOf(shape, demoNextStart)], shape),
    anyOrder: () => twiceEach(demoCalls.map((label) => placeOf(shape, label))),
    inASong: () => inASong(c, shape, 3 * SLOTS_PER_BAR, pattern),
  }[exercise]();
  const last = exercise === 'anyOrder' ? score.notes.at(-1)!.slot : 2 * SLOTS_PER_BAR;
  return {
    box,
    exercise,
    tempo: demoTempo,
    ...(exercise === 'inASong' && { pattern }),
    slots: last + 1,
    cues: score.cues,
    notes: score.notes.filter((note) => note.slot <= last),
    drums: getExercise(c, exercise).drums,
    restartEvery: last + 1,
  };
}

export interface GoMoment {
  now: Cue;
  /** Null means the go ends after this. */
  next: Cue | null;
  /** The note sounding right now, or null in a silence. */
  playing: PlayedNote | null;
}

/** What the screen shows at a slot, from 0. */
export function momentAt(go: Go, slot: number): GoMoment {
  const index = go.cues.findLastIndex((cue) => cue.slot <= slot);
  return {
    now: go.cues[index]!,
    next: go.cues[index + 1] ?? null,
    playing: go.notes.find((n) => n.slot <= slot && slot < n.slot + n.length) ?? null,
  };
}
