/** Shapes of the curriculum data. The content itself is in curriculum.ts. */

export type StringName = 'E' | 'A' | 'D' | 'G';
export type Finger = 'index' | 'middle' | 'ring' | 'pinky';
export type KeyId = string;
export type ShapeId = string;
/** One shape in one key, such as "major:G". */
export type BoxId = `${ShapeId}:${KeyId}`;
export type ExerciseId = 'anyStart' | 'anyOrder' | 'inASong';
export type PatternId = string;

export interface Key {
  id: KeyId;
  /** Name on screen. */
  name: string;
  /** 0 is E, one per fret. */
  pitchClass: number;
}

export interface ShapeNote {
  /** Full label, such as "5" or "low 6". Unique within the shape. */
  label: string;
  /** Strings towards the thinnest, counted from the 1. */
  string: number;
  /** Frets towards the body, counted from the 1. */
  fret: number;
  finger: Finger;
}

export interface Shape {
  id: ShapeId;
  name: string;
  /** Lowest to highest. A note's index here is its "place". */
  notes: readonly ShapeNote[];
  /** What it is, in a line. */
  line: string;
  /** The note a song rests on in this shape. The first call in Any order, and the note to find on Get set. */
  sitsOn: string;
  /** Which note is the root, for chords whose number is not a label in this shape. */
  chordRoots: Readonly<Record<string, string>>;
  /** In a song plays these in turn. */
  patterns: readonly SongPattern[];
  /** The calls in Any order's demo. */
  demoCalls: readonly string[];
}

export interface Box {
  shape: ShapeId;
  key: KeyId;
  /** Where the 1 sits. */
  one: { string: StringName; fret: number };
  /** Open strings change the hand, so fingers go by fret instead of by note. */
  fingersByFret?: Readonly<Record<number, Finger>>;
  /** Notes played somewhere other than the shape's coordinate, as [string, fret] from the 1. */
  moved?: Readonly<Record<string, readonly [number, number]>>;
  /** Open strings change the fingers: shows for the first go there, and is kept clear of while the shape is new. */
  openStringBox?: true;
}

/** Eight slots, one per eighth. "x" is a hit. */
export interface DrumBar {
  kick: string;
  snare: string;
  hat: string;
}

export interface Exercise {
  id: ExerciseId;
  name: string;
  /** What to play, in one line. Shown before the count-in. */
  instruction: string;
  /** What to do, step by step. Shown on How this works. */
  steps: readonly string[];
  startTempo: number;
  targetTempo: number;
  drums: DrumBar;
}

export interface SongPattern {
  id: PatternId;
  chords: readonly string[];
  /** The two walk notes that follow each chord. */
  walks: readonly (readonly [string, string])[];
}

export interface Curriculum {
  strings: readonly { name: StringName; pitch: number }[];
  highestFret: number;
  /** In screen order. The only place key names are written. */
  keys: readonly Key[];
  /** In learning order. */
  shapes: readonly Shape[];
  boxes: readonly Box[];
  /** The shape in every practice. It fills the key ring, and is never the new shape. */
  mainShape: ShapeId;
  /** The exercise that fills a key. */
  fillsKey: ExerciseId;
  /** The order keys come round in. */
  keyOrder: readonly KeyId[];
  /** A new shape moves this many places along `keyOrder` when today's key has open strings. */
  openStringShift: number;
  /** Every fifth practice day goes back to a mastered shape. */
  returnVisitEvery: number;
  /** Practice days in a row on a shape without progress, before offering another. */
  stallAfter: number;
  /** In the order they are learnt. */
  exercises: readonly Exercise[];
  barsPerGo: number;
  howThisWorks: {
    /** What the app is, in a few words. */
    app: string;
    /** How each day goes, for a new player. */
    day: string;
    /** For every demo, whatever tempo the go will use. */
    demoTempo: number;
    /** Any start's demo starts on this place in the shape, then calls `demoNextStart`. */
    demoStart: number;
    demoNextStart: string;
  };
  /** The names version one used, to say once what each is called now. */
  oldNames: readonly { shape: ShapeId; was: string }[];
  /** For the shapes that sit on the 6. `{key}` is the name of the key. */
  sitsOnTheSix: { title: string; words: readonly string[] };
  tempo: { min: number; max: number; step: number };
  /** Clean keys each exercise needs, in different keys on different dates. */
  cleanKeysToFinish: number;
  anyOrder: {
    /** Below this tempo, jumps are limited to maxSlowJump places. */
    freeJumpTempo: number;
    maxSlowJump: number;
    timesEachNote: number;
    bigJump: number;
    minBigJumps: number;
    maxInScaleOrder: number;
    maxBackAndForth: number;
  };
}

export type LickId = string;

export interface LickNote {
  /** Sixteenth of the bar it starts on, from 0. */
  slot: number;
  /** In sixteenths. Can run past the bar line. */
  length: number;
  /** Counted from the 1 of the key, such as "low 6". */
  label: string;
  /** From the 1, like ShapeNote. */
  string: number;
  fret: number;
  finger: Finger;
  /** A slide or a hammer follows straight on from the note before, with no new pluck. A dead note has no pitch. */
  play: 'pluck' | 'slide' | 'hammer' | 'dead';
}

/** Sixteen slots, one per sixteenth. "x" is a hit. */
export interface LickDrums {
  kick: string;
  snare: string;
  /** Very soft snare hits. */
  ghost: string;
  /** Hi-hat. An open one rings until the next closed one. */
  closed: string;
  open: string;
}

export interface LickBar {
  /** Most bars have one, from slot 0. */
  chords: readonly { slot: number; chord: string }[];
  drums: LickDrums;
  notes: readonly LickNote[];
  /** Where the whole hand moves, for before this bar is learnt. */
  hint?: string;
  /** On its last note, when going round again moves the hand. */
  loopHint?: string;
}

export interface Lick {
  id: LickId;
  name: string;
  feel: string;
  /** Why it sounds good. */
  why: string;
  /** One thing to know before learning it. */
  tip: string;
  startTempo: number;
  targetTempo: number;
  /** Where the "e" and "a" land between the eighths on each side, as a percentage. 50 is straight. */
  swing: number;
  /** Milliseconds the bass sits behind the drums. */
  late: number;
  /** Where the 1 sits in each key. Not always where shape practice puts it. */
  ones: Readonly<Record<KeyId, { string: StringName; fret: number }>>;
  sitsOnTheSix?: true;
  bars: readonly LickBar[];
}
