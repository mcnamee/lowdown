import type { BoxId, ExerciseId, PatternId } from '../data/types.ts';

/** A date on the phone's own calendar, as YYYY-MM-DD. */
export type LocalDate = string;
export type Result = 'clean' | 'nearly' | 'notYet';

export interface ExerciseProgress {
  nextTempo: number;
  /** Nearly results in a row: 0 or 1. The second one slows the tempo and resets this. */
  nearlies: number;
  /** Different dates with a Clean go at target, shape hidden. Stops growing once passed. */
  cleanDays: LocalDate[];
  /** Fastest Clean with the shape hidden. */
  bestClean: number | null;
}

export interface BoxProgress {
  /** Whether the next go starts with the shape showing. */
  showing: boolean;
  /** Which go played this box last, counting every go from 1. 0 if it has only been set up. */
  lastGo: number;
  /** The song pattern for the next go. */
  pattern: PatternId;
  /** An exercise is missing until it is played. */
  exercises: Partial<Record<ExerciseId, ExerciseProgress>>;
}

export interface Practice {
  /** The day it started. A practice that runs past midnight stays one practice. */
  date: LocalDate;
  box: BoxId;
  goes: { exercise: ExerciseId; result: Result; /** Clean at target, shape hidden. */ countedClean: boolean }[];
  /** The player tapped Done for today. */
  done: boolean;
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

/** Everything the app remembers. Saved as it is, so any change here needs a new version in storage/schema.ts. */
export interface Progress {
  /** Exercises whose How this works has ended in I'm ready. Each one's first go showed the shape. */
  explained: ExerciseId[];
  goCount: number;
  /** Dates with at least one result. */
  practiceDays: number;
  lastPractised: LocalDate | null;
  boxes: Record<BoxId, BoxProgress>;
  practice: Practice | null;
  /** The last go and what it changed, so its result can be replaced. */
  last: {
    go: FinishedGo;
    before: Pick<Progress, 'practiceDays' | 'lastPractised' | 'practice'> & { box: BoxProgress | null };
  } | null;
}

export const noProgress = (): Progress => ({
  explained: [],
  goCount: 0,
  practiceDays: 0,
  lastPractised: null,
  boxes: {},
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
