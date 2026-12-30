import type { BoxId, ExerciseId, KeyId, PatternId, ShapeId } from '../data/types.ts';

/** A date on the phone's own calendar, as YYYY-MM-DD. */
export type LocalDate = string;
export type Result = 'clean' | 'nearly' | 'notYet';

/** A Clean go at target with the shape hidden, in a key and on a date that weren't counted yet. */
export interface CleanKey {
  key: KeyId;
  date: LocalDate;
}

export interface ExerciseProgress {
  /** One tempo for every key. */
  nextTempo: number;
  /** Nearly results in a row: 0 or 1. The second one slows the tempo and resets this. */
  nearlies: number;
  /** Stops growing at three. Ones from version one can be in the same key. */
  cleanKeys: CleanKey[];
  /** Fastest Clean with the shape hidden. */
  bestClean: number | null;
}

export interface ShapeProgress {
  /** The player's setting: whether goes start with the shape showing. */
  showing: boolean;
  /** The song pattern for the next go. */
  pattern: PatternId;
  /** The keys it has been played in, and which go was the last in each, counting every go from 1. */
  keys: Record<KeyId, number>;
  /** An exercise is missing until it is played. */
  exercises: Partial<Record<ExerciseId, ExerciseProgress>>;
  /** Mastered in version one, which said it stays that way. It has fewer clean keys than version two asks for. */
  masteredBefore: boolean;
}

export interface PlayedGo {
  shape: ShapeId;
  key: KeyId;
  exercise: ExerciseId;
  /** It earned a clean key. */
  cleanKey: boolean;
}

export interface Practice {
  /** The day it started. A practice that runs past midnight stays one practice. */
  date: LocalDate;
  /** Today's key, for every part. */
  key: KeyId;
  /** The player picked the key, so the new shape uses it too, even with open strings. */
  pickedKey: boolean;
  /** The shape that goes with the main one. */
  shape: ShapeId;
  /** `shape` is a mastered one, back to keep it fresh. */
  visit: boolean;
  /** Practise this one was tapped, so its part comes before the main shape's. */
  shapeFirst: boolean;
  goes: PlayedGo[];
  /** The player tapped Done for today. */
  done: boolean;
}

/** Practice days in a row on the same new shape. */
export interface Run {
  shape: ShapeId;
  /** The practice it was last played in. */
  day: LocalDate;
  /** The phone's date then, which is later if that practice ran past midnight. */
  played: LocalDate;
  /** Days in a row without progress, before `day`. */
  quietDays: number;
  /** Something moved on `day`: a new clean key, or a faster best clean tempo. */
  moved: boolean;
}

export interface FinishedGo {
  box: BoxId;
  exercise: ExerciseId;
  tempo: number;
  /** True if the shape was on screen at any point in the go. */
  shapeShown: boolean;
  result: Result;
  /** The phone's date when the go was played. */
  date: LocalDate;
}

/** Things the app explains once. An exercise's first go also showed the shape. */
export type Topic = ExerciseId | 'sitsOnTheSix' | 'newNames';

/** Everything the app remembers. Saved as it is, so any change here needs a new version in storage/schema.ts. */
export interface Progress {
  explained: Topic[];
  /** These results came from version one, where the shapes had other names. */
  hadOldNames: boolean;
  goCount: number;
  /** Dates with at least one result. */
  practiceDays: number;
  lastPractised: LocalDate | null;
  /** A shape is missing until it is played or its setting is changed. */
  shapes: Record<ShapeId, ShapeProgress>;
  /** Filled keys on the key ring. They never empty. */
  filledKeys: KeyId[];
  /** The new shape, if the player picked or swapped one. It lasts until that shape is mastered. */
  chosenShape: ShapeId | null;
  /** Stalled shapes the player swapped out, newest last. They come back when the chosen one is mastered. */
  waitingShapes: ShapeId[];
  run: Run | null;
  practice: Practice | null;
  /** The last go and what it changed, so its result can be replaced. */
  last: {
    go: FinishedGo;
    before: Pick<Progress, 'practiceDays' | 'lastPractised' | 'filledKeys' | 'run'> & {
      practice: Practice;
      shape: ShapeProgress | null;
    };
  } | null;
}

export const noProgress = (): Progress => ({
  explained: [],
  hadOldNames: false,
  goCount: 0,
  practiceDays: 0,
  lastPractised: null,
  shapes: {},
  filledKeys: [],
  chosenShape: null,
  waitingShapes: [],
  run: null,
  practice: null,
  last: null,
});

export function localDate(at: Date = new Date()): LocalDate {
  const two = (n: number) => String(n).padStart(2, '0');
  return `${String(at.getFullYear()).padStart(4, '0')}-${two(at.getMonth() + 1)}-${two(at.getDate())}`;
}

/** Whole days from one date to another. */
export const daysBetween = (from: LocalDate, to: LocalDate): number =>
  Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);

export const addDays = (date: LocalDate, days: number): LocalDate =>
  new Date(Date.parse(`${date}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
