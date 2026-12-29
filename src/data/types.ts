/** Shapes of the curriculum data. The content itself is in curriculum.ts. */

export type StringName = 'E' | 'A' | 'D' | 'G';
export type Finger = 'index' | 'middle' | 'ring' | 'pinky';
export type KeyId = string;
export type ShapeId = string;
/** One shape in one key, such as "home:G". */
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
  /** Which note is the root, for chords whose number is not a label in this shape. */
  chordRoots: Readonly<Record<string, string>>;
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
  /** Open strings change the fingers: starts showing, and gets no head start. */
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
  /** Most goes in one practice. */
  maxGoes: number;
  drums: DrumBar;
}

export interface SongPattern {
  id: PatternId;
  chords: readonly string[];
  /** For each shape, the two walk notes that follow each chord. */
  walks: Readonly<Record<ShapeId, readonly (readonly [string, string])[]>>;
}

export interface Curriculum {
  strings: readonly { name: StringName; pitch: number }[];
  highestFret: number;
  /** In screen order. The only place key names are written. */
  keys: readonly Key[];
  shapes: readonly Shape[];
  boxes: readonly Box[];
  /** The order the app starts boxes in. Shapes open through this list, with no other locks. */
  practiceOrder: readonly BoxId[];
  /** Start another box when fewer than this many are being worked on. */
  boxesAtOnce: number;
  /** Every fifth practice day goes back to a mastered box, unless it was also the last box played. */
  returnVisitEvery: number;
  /** In practice order. The last one always ends the practice. */
  exercises: readonly Exercise[];
  barsPerGo: number;
  howThisWorks: {
    /** What the app is, in a few words. */
    app: string;
    /** For every demo, whatever tempo the go will use. */
    demoTempo: number;
    /** Any start's demo starts on this place in the shape, then calls `demoNextStart`. */
    demoStart: number;
    demoNextStart: string;
    demoCalls: readonly string[];
  };
  patterns: readonly SongPattern[];
  tempo: { min: number; max: number; step: number; headStartBelowTarget: number };
  cleanDaysToPass: number;
  anyOrder: {
    firstCall: string;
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
